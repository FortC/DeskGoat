//! Zero-CPU Event-Driven Windows Clipboard History Listener (`AddClipboardFormatListener`).
//!
//! Uses a hidden message-only window (`HWND_MESSAGE`) listening strictly to `WM_CLIPBOARDUPDATE`
//! — 0.00% CPU when idle! Persists deduplicated text snippets into local SQLite WAL with pinning.

use crate::state::AppState;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Emitter, Manager};

const MAX_CLIPBOARD_BYTES: usize = 16 * 1024;
static IGNORE_NEXT_CLIPBOARD_EVENT: AtomicBool = AtomicBool::new(false);

#[cfg(target_os = "windows")]
mod win_clip {
    use super::*;
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::ptr::null_mut;
    use std::sync::OnceLock;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{HANDLE, HGLOBAL, HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::System::DataExchange::{
        AddClipboardFormatListener, CloseClipboard, EmptyClipboard, GetClipboardData,
        OpenClipboard, SetClipboardData,
    };
    use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, RegisterClassW,
        TranslateMessage, HWND_MESSAGE, MSG, WM_CLIPBOARDUPDATE, WNDCLASSW,
    };

    const CF_UNICODETEXT: u32 = 13;
    static CLIP_APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();

    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    unsafe fn read_clipboard_text() -> Option<String> {
        if OpenClipboard(HWND(null_mut())).is_err() {
            return None;
        }
        let mut result = None;
        if let Ok(handle) = GetClipboardData(CF_UNICODETEXT) {
            if !handle.is_invalid() {
                let ptr = GlobalLock(HGLOBAL(handle.0)) as *const u16;
                if !ptr.is_null() {
                    let mut len = 0usize;
                    while len < MAX_CLIPBOARD_BYTES && *ptr.add(len) != 0 {
                        len += 1;
                    }
                    if len > 0 {
                        let slice = std::slice::from_raw_parts(ptr, len);
                        let s = String::from_utf16_lossy(slice);
                        if !s.trim().is_empty() {
                            result = Some(s);
                        }
                    }
                    let _ = GlobalUnlock(HGLOBAL(handle.0));
                }
            }
        }
        let _ = CloseClipboard();
        result
    }

    pub fn write_text_to_clipboard(text: &str) -> Result<(), String> {
        let wide = to_wide(text);
        let byte_len = wide.len() * 2;
        IGNORE_NEXT_CLIPBOARD_EVENT.store(true, Ordering::SeqCst);
        unsafe {
            if OpenClipboard(HWND(null_mut())).is_err() {
                IGNORE_NEXT_CLIPBOARD_EVENT.store(false, Ordering::SeqCst);
                return Err("剪贴板正被其他程序占用，请重试".to_string());
            }
            let _ = EmptyClipboard();
            let hmem = GlobalAlloc(GMEM_MOVEABLE, byte_len)
                .map_err(|e| format!("分配剪贴板内存失败: {e}"))?;
            let dst = GlobalLock(hmem) as *mut u16;
            if dst.is_null() {
                let _ = CloseClipboard();
                IGNORE_NEXT_CLIPBOARD_EVENT.store(false, Ordering::SeqCst);
                return Err("锁定剪贴板内存失败".to_string());
            }
            std::ptr::copy_nonoverlapping(wide.as_ptr(), dst, wide.len());
            let _ = GlobalUnlock(hmem);
            let _ = SetClipboardData(CF_UNICODETEXT, HANDLE(hmem.0));
            let _ = CloseClipboard();
        }
        Ok(())
    }

    unsafe extern "system" fn clip_wnd_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if msg == WM_CLIPBOARDUPDATE {
            if IGNORE_NEXT_CLIPBOARD_EVENT.swap(false, Ordering::SeqCst) {
                return LRESULT(0);
            }
            if let Some(text) = read_clipboard_text() {
                if let Some(app) = CLIP_APP_HANDLE.get() {
                    let state = app.state::<AppState>();
                    let inserted = {
                        let db = state.db.lock();
                        db.push_clipboard_text(&text).ok()
                    };
                    if inserted.is_some() {
                        let _ = app.emit("clipboard-updated", ());
                    }
                }
            }
            return LRESULT(0);
        }
        DefWindowProcW(hwnd, msg, wparam, lparam)
    }

    pub fn start_clipboard_listener(app: AppHandle) {
        let _ = CLIP_APP_HANDLE.set(app);
        std::thread::Builder::new()
            .name("deskgoat-clipboard".to_string())
            .spawn(|| unsafe {
                let cls_name = to_wide("DeskGoatClipboardMsgWnd");
                let wc = WNDCLASSW {
                    lpfnWndProc: Some(clip_wnd_proc),
                    lpszClassName: PCWSTR(cls_name.as_ptr()),
                    ..Default::default()
                };
                RegisterClassW(&wc);
                if let Ok(hwnd) = CreateWindowExW(
                    Default::default(),
                    PCWSTR(cls_name.as_ptr()),
                    PCWSTR::null(),
                    Default::default(),
                    0,
                    0,
                    0,
                    0,
                    HWND_MESSAGE,
                    None,
                    None,
                    None,
                ) {
                    if !hwnd.0.is_null() {
                        let _ = AddClipboardFormatListener(hwnd);
                        let mut msg = MSG::default();
                        while GetMessageW(&mut msg, hwnd, 0, 0).as_bool() {
                            let _ = TranslateMessage(&msg);
                            DispatchMessageW(&msg);
                        }
                    }
                }
            })
            .ok();
    }
}

#[cfg(target_os = "windows")]
pub use win_clip::*;

#[cfg(not(target_os = "windows"))]
pub fn start_clipboard_listener(_app: AppHandle) {}
#[cfg(not(target_os = "windows"))]
pub fn write_text_to_clipboard(_text: &str) -> Result<(), String> {
    Ok(())
}
