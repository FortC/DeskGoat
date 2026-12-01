//! Native Windows 10 & Windows 11 (including 24H2 / 25H2 Build 26100+) Desktop Integration Engine.
//!
//! Responsibilities:
//! 1. Full-screen edge-to-edge Desktop Canvas embedding (`rcMonitor`, zero bottom gap!),
//!    pinned strictly to `HWND_BOTTOM`, hidden from Taskbar & Alt+Tab (`WS_EX_TOOLWINDOW`),
//!    resilient against `Win+D` (Show Desktop).
//! 2. Deep 4-Layer Windows 11 Taskbar Blocker (`"block"` mode):
//!    - `SetWindowRgn(CreateRectRgn(0,0,0,0))` + `EnableWindow(FALSE)` + `ShowWindow(SW_HIDE)`
//!    - `SHAppBarMessage(ABM_SETSTATE, ABS_AUTOHIDE)` + `SPI_SETWORKAREA` full monitor reclamation
//!    - Out-of-context `SetWinEventHook(EVENT_OBJECT_SHOW)` real-time sub-millisecond suppression
//!      (blocks Explorer from flashing/re-showing the taskbar on notifications or bottom mouse hover!)
//!    - Crash-proof kernel watchdog (`DeskGoat.exe --taskbar-guard <pid> <orig_state>`) sleeping at
//!      0.00% CPU on `WaitForSingleObject` -> 100% restores Windows taskbar even on `taskkill /F`!
//! 3. Live Running Application Window enumeration (`DWMWA_CLOAKED` aware) for Dock task switching.
//! 4. Zero-Occlusion Intelligent Dock Engine (`SW_HIDE` / `SW_SHOWNA` + bottom-center trigger).
//! 5. Native HKCU Run Registry auto-start and ShellExecuteW app launching.

use crate::models::RunningWindowItem;
use std::sync::atomic::{AtomicBool, AtomicI32, AtomicIsize, AtomicU64, Ordering};

static NATIVE_ICONS_HIDDEN_BY_US: AtomicBool = AtomicBool::new(false);
static DESKTOP_EMBEDDED_ACTIVE: AtomicBool = AtomicBool::new(false);
static NATIVE_STANDBY_MODE: AtomicBool = AtomicBool::new(false);
static DESKTOP_HWND_RAW: AtomicIsize = AtomicIsize::new(0);
static DOCK_HWND_RAW: AtomicIsize = AtomicIsize::new(0);
static SEARCH_HWND_RAW: AtomicIsize = AtomicIsize::new(0);

// Saved Windows Taskbar original state so exit/panic/watchdog ALWAYS restores it 100% cleanly!
static ORIGINAL_TASKBAR_STATE: AtomicIsize = AtomicIsize::new(-1);
static PRIMARY_TRAY_HWND_RAW: AtomicIsize = AtomicIsize::new(0);
static TASKBAR_BLOCK_MODE: AtomicBool = AtomicBool::new(false);
static TASKBAR_BLOCKING_IN_PROGRESS: AtomicBool = AtomicBool::new(false);
static TASKBAR_HIDE_ACTIVE: AtomicBool = AtomicBool::new(false);
static TRAY_PEEK_ACTIVE: AtomicBool = AtomicBool::new(false);
static TRAY_PEEK_GRACE_UNTIL_MS: AtomicU64 = AtomicU64::new(0);
static GUARD_SPAWNED: AtomicBool = AtomicBool::new(false);
static HOOK_STARTED: AtomicBool = AtomicBool::new(false);

// Physical bounding box of the floating Dock window for exact collision & hover-edge checks
static DOCK_RECT_L: AtomicI32 = AtomicI32::new(0);
static DOCK_RECT_T: AtomicI32 = AtomicI32::new(0);
static DOCK_RECT_R: AtomicI32 = AtomicI32::new(0);
static DOCK_RECT_B: AtomicI32 = AtomicI32::new(0);
static DOCK_DPI_X100: AtomicI32 = AtomicI32::new(100);
static DOCK_MENU_EXPANDED: AtomicBool = AtomicBool::new(false);

pub const DOCK_LOGICAL_WIDTH: i32 = 2200;
pub const DOCK_COMPACT_HEIGHT: i32 = 156;
pub const DOCK_MENU_EXPANDED_HEIGHT: i32 = 370;

fn now_millis() -> u64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[cfg(target_os = "windows")]
mod win_impl {
    use super::*;
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::path::Path;
    use std::ptr::null_mut;
    use windows::core::{Interface, PCWSTR, PWSTR};
    use windows::Win32::Foundation::{CloseHandle, BOOL, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::Graphics::Gdi::{
        CreateRectRgn, GetMonitorInfoW, MonitorFromWindow, SetWindowRgn, HRGN, MONITORINFO,
        MONITOR_DEFAULTTOPRIMARY,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, IPersistFile, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE, STGM_READ,
    };
    use windows::Win32::System::Memory::SetProcessWorkingSetSizeEx;
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    use windows::Win32::System::Threading::{
        AttachThreadInput, GetCurrentProcess, GetCurrentThreadId, OpenProcess,
        QueryFullProcessImageNameW, WaitForSingleObject, INFINITE, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SYNCHRONIZE,
    };
    use windows::Win32::UI::Accessibility::{SetWinEventHook, HWINEVENTHOOK};
    use windows::Win32::UI::HiDpi::GetDpiForWindow;
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        EnableWindow, IsWindowEnabled, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT,
        KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_LWIN,
    };
    use windows::Win32::UI::Shell::{
        DefSubclassProc, IShellLinkW, RemoveWindowSubclass, SHAppBarMessage,
        SHQueryUserNotificationState, SetWindowSubclass, ShellExecuteW, ShellLink, ABM_GETSTATE,
        ABM_SETSTATE, ABS_AUTOHIDE, APPBARDATA, QUNS_PRESENTATION_MODE,
        QUNS_RUNNING_D3D_FULL_SCREEN, SLGP_RAWPATH,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        AllowSetForegroundWindow, BringWindowToTop, DispatchMessageW, EnumWindows, FindWindowExW,
        FindWindowW, GetClassNameW, GetCursorPos, GetForegroundWindow, GetLastActivePopup,
        GetMessageW, GetWindow, GetWindowLongPtrW, GetWindowRect, GetWindowTextLengthW,
        GetWindowTextW, GetWindowThreadProcessId, IsHungAppWindow, IsIconic, IsWindow,
        IsWindowVisible, IsZoomed, PostMessageW, SendMessageTimeoutW, SetForegroundWindow,
        SetWindowLongPtrW, SetWindowPos, ShowWindow, ShowWindowAsync, SwitchToThisWindow,
        SystemParametersInfoW, TranslateMessage, ASFW_ANY, EVENT_OBJECT_SHOW, GWL_EXSTYLE,
        GWLP_HWNDPARENT, GW_OWNER, HWND_BOTTOM, HWND_NOTOPMOST, HWND_TOPMOST, MSG, SMTO_NORMAL,
        SPI_SETWORKAREA, SWP_ASYNCWINDOWPOS, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE,
        SWP_NOSIZE, SWP_SHOWWINDOW, SW_HIDE, SW_MINIMIZE, SW_RESTORE, SW_SHOW, SW_SHOWNA,
        SW_SHOWNORMAL, SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS, WINDOWPOS, WINEVENT_OUTOFCONTEXT,
        WM_CLOSE, WM_MOUSEACTIVATE, WM_WINDOWPOSCHANGING, WS_EX_APPWINDOW, WS_EX_TOOLWINDOW,
    };

    const SUBCLASS_ID: usize = 0xD60A_7001;

    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    unsafe fn get_window_class(hwnd: HWND) -> String {
        let mut buf = [0u16; 128];
        let len = GetClassNameW(hwnd, &mut buf) as usize;
        String::from_utf16_lossy(&buf[..len])
    }

    unsafe fn collect_all_taskbar_hwnds() -> Vec<HWND> {
        let mut out = Vec::new();
        let tray_cls = to_wide("Shell_TrayWnd");
        if let Ok(tray) = FindWindowW(PCWSTR(tray_cls.as_ptr()), PCWSTR::null()) {
            if !tray.0.is_null() {
                out.push(tray);
            }
        }
        let mut sec = HWND(null_mut());
        let sec_cls = to_wide("Shell_SecondaryTrayWnd");
        loop {
            sec = FindWindowExW(
                HWND(null_mut()),
                sec,
                PCWSTR(sec_cls.as_ptr()),
                PCWSTR::null(),
            )
            .unwrap_or(HWND(null_mut()));
            if sec.0.is_null() {
                break;
            }
            out.push(sec);
        }
        out
    }

    /// Applies zero-pixel region clipping + disable + SW_HIDE on a taskbar window with re-entrancy protection.
    unsafe fn block_single_taskbar_hwnd(hwnd: HWND) {
        if hwnd.0.is_null() {
            return;
        }
        if TASKBAR_BLOCKING_IN_PROGRESS.swap(true, Ordering::AcqRel) {
            return;
        }
        // Zero-area clipping region: even if Explorer calls ShowWindow/SetWindowPos internally,
        // DWM renders 0x0 pixels and processes 0 mouse hit-tests! (Windows owns HRGN on success)
        let rgn = CreateRectRgn(0, 0, 0, 0);
        let _ = SetWindowRgn(hwnd, rgn, true);
        let _ = EnableWindow(hwnd, false);
        let _ = ShowWindowAsync(hwnd, SW_HIDE);
        TASKBAR_BLOCKING_IN_PROGRESS.store(false, Ordering::Release);
    }

    /// Fully restores region, input enablement, and visibility on a taskbar window.
    unsafe fn unblock_single_taskbar_hwnd(hwnd: HWND) {
        if hwnd.0.is_null() {
            return;
        }
        let _ = SetWindowRgn(hwnd, HRGN(null_mut()), true);
        let _ = EnableWindow(hwnd, true);
        let _ = ShowWindowAsync(hwnd, SW_SHOW);
    }

    /// Out-of-context WinEvent callback scoped strictly to `explorer.exe` + `EVENT_OBJECT_SHOW` only:
    /// 0.00% CPU at idle (zero global mouse/scroll wakeups, zero SetWindowRgn self-trigger loops!).
    unsafe extern "system" fn taskbar_winevent_proc(
        _hook: HWINEVENTHOOK,
        event: u32,
        hwnd: HWND,
        id_object: i32,
        _id_child: i32,
        _thread: u32,
        _time: u32,
    ) {
        if event != EVENT_OBJECT_SHOW || id_object != 0 || hwnd.0.is_null() {
            return;
        }
        if !TASKBAR_BLOCK_MODE.load(Ordering::Relaxed)
            || TRAY_PEEK_ACTIVE.load(Ordering::Relaxed)
            || TASKBAR_BLOCKING_IN_PROGRESS.load(Ordering::Relaxed)
        {
            return;
        }
        let raw = hwnd.0 as isize;
        let cached_primary = PRIMARY_TRAY_HWND_RAW.load(Ordering::Relaxed);
        let is_target = (cached_primary != 0 && raw == cached_primary)
            || matches!(
                get_window_class(hwnd).as_str(),
                "Shell_TrayWnd" | "Shell_SecondaryTrayWnd"
            );
        if is_target && IsWindowVisible(hwnd).as_bool() {
            block_single_taskbar_hwnd(hwnd);
        }
    }

    /// Starts the zero-CPU event-driven WinEventHook thread scoped STRICTLY to Explorer's PID!
    fn ensure_taskbar_hook_started(tray_hwnd: HWND) {
        if HOOK_STARTED.swap(true, Ordering::SeqCst) {
            return;
        }
        let mut explorer_pid: u32 = 0;
        unsafe {
            GetWindowThreadProcessId(tray_hwnd, Some(&mut explorer_pid));
        }
        std::thread::Builder::new()
            .name("deskgoat-taskbar-hook".to_string())
            .spawn(move || unsafe {
                let _hook_show = SetWinEventHook(
                    EVENT_OBJECT_SHOW,
                    EVENT_OBJECT_SHOW,
                    None,
                    Some(taskbar_winevent_proc),
                    explorer_pid, // Strictly Explorer only -> 0 wakeups from user apps!
                    0,
                    WINEVENT_OUTOFCONTEXT,
                );
                let mut msg = MSG::default();
                while GetMessageW(&mut msg, HWND(null_mut()), 0, 0).as_bool() {
                    let _ = TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
            })
            .ok();
    }

    /// Spawns a tiny ~1.2 MB, 0.00% CPU kernel watchdog child (`--taskbar-guard <pid> <orig_state>`)
    /// so even if DeskGoat is force-killed via Task Manager / `taskkill /F`, Windows taskbar &
    /// native desktop icons are 100% guaranteed to restore immediately!
    fn ensure_crash_safe_guard_spawned(orig_state: isize) {
        if GUARD_SPAWNED.swap(true, Ordering::SeqCst) {
            return;
        }
        if let Ok(exe) = std::env::current_exe() {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            let _ = std::process::Command::new(exe)
                .arg("--taskbar-guard")
                .arg(std::process::id().to_string())
                .arg(orig_state.to_string())
                .creation_flags(CREATE_NO_WINDOW)
                .spawn();
        }
    }

    /// Runs inside the lightweight `--taskbar-guard` helper process (BEFORE Tauri/WebView2 ever loads!).
    /// Sleeps in the Windows kernel at 0.00% CPU until the parent DeskGoat process exits for ANY reason,
    /// then unconditionally restores Windows Taskbar & native Explorer desktop icons.
    pub fn run_taskbar_restore_guard(parent_pid: u32, orig_state: isize) {
        unsafe {
            if let Ok(handle) = OpenProcess(PROCESS_SYNCHRONIZE, false, parent_pid) {
                let _ = WaitForSingleObject(handle, INFINITE);
                let _ = CloseHandle(handle);
            }
            // Parent exited (normally or force-killed!) -> unconditionally restore Windows shell!
            for hwnd in collect_all_taskbar_hwnds() {
                unblock_single_taskbar_hwnd(hwnd);
            }
            if orig_state >= 0 {
                let tray_cls = to_wide("Shell_TrayWnd");
                if let Ok(tray) = FindWindowW(PCWSTR(tray_cls.as_ptr()), PCWSTR::null()) {
                    if !tray.0.is_null() {
                        let mut set_abd = APPBARDATA {
                            cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                            hWnd: tray,
                            lParam: LPARAM(orig_state),
                            ..Default::default()
                        };
                        let _ = SHAppBarMessage(ABM_SETSTATE, &mut set_abd);
                    }
                }
            }
            // Also restore native Explorer desktop icons if they were hidden
            let _ = set_native_desktop_icons_visible(true);
        }
    }

    unsafe extern "system" fn desktop_subclass_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
        _uid_subclass: usize,
        _dw_ref_data: usize,
    ) -> LRESULT {
        if DESKTOP_EMBEDDED_ACTIVE.load(Ordering::Relaxed) {
            if msg == WM_WINDOWPOSCHANGING && lparam.0 != 0 {
                let wp = &mut *(lparam.0 as *mut WINDOWPOS);
                wp.hwndInsertAfter = HWND_BOTTOM;
            } else if msg == WM_MOUSEACTIVATE {
                let _ = SetWindowPos(
                    hwnd,
                    HWND_BOTTOM,
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
                );
            }
        }
        DefSubclassProc(hwnd, msg, wparam, lparam)
    }

    unsafe fn find_desktop_shell_handles() -> (HWND, HWND, HWND) {
        let progman_cls = to_wide("Progman");
        let progman = FindWindowW(PCWSTR(progman_cls.as_ptr()), PCWSTR::null())
            .unwrap_or(HWND(null_mut()));

        if !progman.0.is_null() {
            let mut result: usize = 0;
            let _ = SendMessageTimeoutW(
                progman,
                0x052C,
                WPARAM(0xD),
                LPARAM(0x1),
                SMTO_NORMAL,
                500,
                Some(&mut result),
            );
        }

        let defview_cls = to_wide("SHELLDLL_DefView");
        let listview_cls = to_wide("SysListView32");
        let mut defview = FindWindowExW(
            progman,
            HWND(null_mut()),
            PCWSTR(defview_cls.as_ptr()),
            PCWSTR::null(),
        )
        .unwrap_or(HWND(null_mut()));
        let mut owner_host = progman;

        if defview.0.is_null() {
            struct EnumCtx {
                defview: HWND,
                host: HWND,
            }
            let mut ctx = EnumCtx {
                defview: HWND(null_mut()),
                host: HWND(null_mut()),
            };

            unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
                let ctx = &mut *(lparam.0 as *mut EnumCtx);
                let def_cls: Vec<u16> = "SHELLDLL_DefView\0".encode_utf16().collect();
                let dv = FindWindowExW(
                    hwnd,
                    HWND(null_mut()),
                    PCWSTR(def_cls.as_ptr()),
                    PCWSTR::null(),
                )
                .unwrap_or(HWND(null_mut()));
                if !dv.0.is_null() {
                    ctx.defview = dv;
                    ctx.host = hwnd;
                    return BOOL(0);
                }
                BOOL(1)
            }

            let _ = EnumWindows(Some(enum_proc), LPARAM(&mut ctx as *mut EnumCtx as isize));
            if !ctx.defview.0.is_null() {
                defview = ctx.defview;
                owner_host = ctx.host;
            }
        }

        let listview = if !defview.0.is_null() {
            FindWindowExW(
                defview,
                HWND(null_mut()),
                PCWSTR(listview_cls.as_ptr()),
                PCWSTR::null(),
            )
            .unwrap_or(HWND(null_mut()))
        } else {
            HWND(null_mut())
        };

        (owner_host, defview, listview)
    }

    pub fn get_primary_monitor_bounds() -> (i32, i32, i32, i32) {
        unsafe {
            let desktop = FindWindowW(PCWSTR(to_wide("Progman").as_ptr()), PCWSTR::null())
                .unwrap_or(HWND(null_mut()));
            let monitor = MonitorFromWindow(desktop, MONITOR_DEFAULTTOPRIMARY);
            let mut info = MONITORINFO {
                cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                ..Default::default()
            };
            if GetMonitorInfoW(monitor, &mut info).as_bool() {
                let r = info.rcMonitor;
                return (r.left, r.top, r.right - r.left, r.bottom - r.top);
            }
            (0, 0, 1920, 1080)
        }
    }

    pub fn get_primary_work_area() -> (i32, i32, i32, i32) {
        unsafe {
            let desktop = FindWindowW(PCWSTR(to_wide("Progman").as_ptr()), PCWSTR::null())
                .unwrap_or(HWND(null_mut()));
            let monitor = MonitorFromWindow(desktop, MONITOR_DEFAULTTOPRIMARY);
            let mut info = MONITORINFO {
                cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                ..Default::default()
            };
            if GetMonitorInfoW(monitor, &mut info).as_bool() {
                let r = info.rcWork;
                return (r.left, r.top, r.right - r.left, r.bottom - r.top);
            }
            (0, 0, 1920, 1040)
        }
    }

    /// Applies Windows native taskbar strategy:
    /// - `"block"` / `"hide"` (**recommended default**): 4-layer deep Win11 blocker (`ABS_AUTOHIDE` +
    ///   `SPI_SETWORKAREA` full monitor + `SetWindowRgn(0,0,0,0)` + `EnableWindow(FALSE)` + `SW_HIDE` +
    ///   real-time `SetWinEventHook` + crash-proof `--taskbar-guard` watchdog!)
    /// - `"autohide"`: Windows native `ABS_AUTOHIDE` only
    /// - `"show"`: restores Windows native taskbar completely
    pub fn apply_taskbar_mode(mode: &str) {
        unsafe {
            let hwnds = collect_all_taskbar_hwnds();
            let Some(&tray) = hwnds.first() else {
                return;
            };
            PRIMARY_TRAY_HWND_RAW.store(tray.0 as isize, Ordering::SeqCst);

            // Record original Windows taskbar auto-hide state once
            let orig_state = if ORIGINAL_TASKBAR_STATE.load(Ordering::SeqCst) < 0 {
                let mut get_abd = APPBARDATA {
                    cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                    hWnd: tray,
                    ..Default::default()
                };
                let orig = SHAppBarMessage(ABM_GETSTATE, &mut get_abd) as isize;
                ORIGINAL_TASKBAR_STATE.store(orig, Ordering::SeqCst);
                orig
            } else {
                ORIGINAL_TASKBAR_STATE.load(Ordering::SeqCst)
            };

            match mode {
                "block" | "hide" => {
                    ensure_crash_safe_guard_spawned(orig_state);
                    ensure_taskbar_hook_started(tray);

                    // 1. Set ABS_AUTOHIDE so Explorer releases the 48px reserved bar cleanly
                    let mut set_abd = APPBARDATA {
                        cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                        hWnd: tray,
                        lParam: LPARAM(ABS_AUTOHIDE as isize),
                        ..Default::default()
                    };
                    let _ = SHAppBarMessage(ABM_SETSTATE, &mut set_abd);

                    // 2. Reclaim 100% of primary monitor work area for maximized windows
                    let (mx, my, mw, mh) = get_primary_monitor_bounds();
                    let mut full_rc = RECT {
                        left: mx,
                        top: my,
                        right: mx + mw,
                        bottom: my + mh,
                    };
                    // Use flags = 0 (NOT SPIF_SENDCHANGE!) so a frozen third-party window can NEVER deadlock DeskGoat!
                    let _ = SystemParametersInfoW(
                        SPI_SETWORKAREA,
                        0,
                        Some(&mut full_rc as *mut _ as *mut _),
                        SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
                    );

                    // 3. Zero-region clip + disable + SW_HIDE on primary & all secondary taskbars
                    TRAY_PEEK_ACTIVE.store(false, Ordering::SeqCst);
                    TASKBAR_BLOCK_MODE.store(true, Ordering::SeqCst);
                    TASKBAR_HIDE_ACTIVE.store(true, Ordering::SeqCst);
                    for h in hwnds {
                        block_single_taskbar_hwnd(h);
                    }
                }
                "autohide" => {
                    TASKBAR_BLOCK_MODE.store(false, Ordering::SeqCst);
                    TRAY_PEEK_ACTIVE.store(false, Ordering::SeqCst);
                    for h in hwnds {
                        unblock_single_taskbar_hwnd(h);
                    }
                    let mut set_abd = APPBARDATA {
                        cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                        hWnd: tray,
                        lParam: LPARAM(ABS_AUTOHIDE as isize),
                        ..Default::default()
                    };
                    let _ = SHAppBarMessage(ABM_SETSTATE, &mut set_abd);
                    TASKBAR_HIDE_ACTIVE.store(true, Ordering::SeqCst);
                }
                _ => {
                    restore_taskbar_if_modified();
                }
            }
        }
    }

    /// Periodic enforcement called from our lightweight 120ms monitor: if Explorer resurrected
    /// `Shell_TrayWnd` via an animation/timer that bypassed `EVENT_OBJECT_SHOW`, suppress it immediately.
    pub fn enforce_taskbar_block_if_active() {
        if !TASKBAR_BLOCK_MODE.load(Ordering::Relaxed) || TRAY_PEEK_ACTIVE.load(Ordering::Relaxed) {
            return;
        }
        unsafe {
            for h in collect_all_taskbar_hwnds() {
                if IsWindowVisible(h).as_bool() {
                    block_single_taskbar_hwnd(h);
                }
            }
        }
    }

    /// Always called on exit / panic so user's Windows taskbar returns 100% to its original state.
    pub fn restore_taskbar_if_modified() {
        TASKBAR_BLOCK_MODE.store(false, Ordering::SeqCst);
        TRAY_PEEK_ACTIVE.store(false, Ordering::SeqCst);
        TASKBAR_HIDE_ACTIVE.store(false, Ordering::SeqCst);
        unsafe {
            for h in collect_all_taskbar_hwnds() {
                unblock_single_taskbar_hwnd(h);
            }
            let orig = ORIGINAL_TASKBAR_STATE.swap(-1, Ordering::SeqCst);
            if orig >= 0 {
                let tray_cls = to_wide("Shell_TrayWnd");
                if let Ok(tray) = FindWindowW(PCWSTR(tray_cls.as_ptr()), PCWSTR::null()) {
                    if !tray.0.is_null() {
                        let mut set_abd = APPBARDATA {
                            cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                            hWnd: tray,
                            lParam: LPARAM(orig),
                            ..Default::default()
                        };
                        let _ = SHAppBarMessage(ABM_SETSTATE, &mut set_abd);
                    }
                }
            }
        }
    }

    /// Temporarily unblocks & shows Windows native taskbar when user clicks "原生托盘" or presses `Alt+T`,
    /// with a 2.2s grace period before auto-reblocking once focus leaves Windows tray/overflow/popup!
    pub fn peek_native_taskbar_temporarily() {
        unsafe {
            if TASKBAR_BLOCK_MODE.load(Ordering::SeqCst) {
                TRAY_PEEK_ACTIVE.store(true, Ordering::SeqCst);
                TRAY_PEEK_GRACE_UNTIL_MS.store(now_millis() + 2200, Ordering::SeqCst);
                for h in collect_all_taskbar_hwnds() {
                    unblock_single_taskbar_hwnd(h);
                }
            }
        }
    }

    /// Toggles temporary peek of Windows taskbar (used by global `Alt+T` shortcut!).
    pub fn toggle_native_taskbar_peek() {
        if !TASKBAR_BLOCK_MODE.load(Ordering::SeqCst) {
            send_win_chord(b'B');
            return;
        }
        if TRAY_PEEK_ACTIVE.load(Ordering::SeqCst) {
            TRAY_PEEK_ACTIVE.store(false, Ordering::SeqCst);
            unsafe {
                for h in collect_all_taskbar_hwnds() {
                    block_single_taskbar_hwnd(h);
                }
            }
        } else {
            peek_native_taskbar_temporarily();
            send_win_chord(b'B');
        }
    }

    pub fn check_tray_peek_auto_rehide() {
        if !TRAY_PEEK_ACTIVE.load(Ordering::Relaxed) {
            return;
        }
        if now_millis() < TRAY_PEEK_GRACE_UNTIL_MS.load(Ordering::Relaxed) {
            return;
        }
        unsafe {
            let fg = GetForegroundWindow();
            if fg.0.is_null() {
                return;
            }
            let cls_name = get_window_class(fg);
            let in_tray = matches!(
                cls_name.as_str(),
                "Shell_TrayWnd"
                    | "Shell_SecondaryTrayWnd"
                    | "NotifyIconOverflowWindow"
                    | "TopLevelWindowForOverflowXamlIsland"
                    | "ControlCenterWindow"
                    | "Windows.UI.Core.CoreWindow"
                    | "Xaml_WindowedPopupClass"
                    | "#32768"
            );
            if !in_tray && TASKBAR_BLOCK_MODE.load(Ordering::SeqCst) {
                TRAY_PEEK_ACTIVE.store(false, Ordering::SeqCst);
                for h in collect_all_taskbar_hwnds() {
                    block_single_taskbar_hwnd(h);
                }
            }
        }
    }

    pub fn register_window_hwnd(label: &str, hwnd_raw: isize) {
        match label {
            "desktop" => DESKTOP_HWND_RAW.store(hwnd_raw, Ordering::Relaxed),
            "dock" => DOCK_HWND_RAW.store(hwnd_raw, Ordering::Relaxed),
            "search" => SEARCH_HWND_RAW.store(hwnd_raw, Ordering::Relaxed),
            _ => {}
        }
    }

    pub fn apply_desktop_embedded_mode(hwnd_raw: isize) {
        DESKTOP_HWND_RAW.store(hwnd_raw, Ordering::Relaxed);
        DESKTOP_EMBEDDED_ACTIVE.store(true, Ordering::SeqCst);
        unsafe {
            let hwnd = HWND(hwnd_raw as *mut _);
            let (owner_host, _, _) = find_desktop_shell_handles();

            let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let new_ex = (ex_style | WS_EX_TOOLWINDOW.0 as isize) & !(WS_EX_APPWINDOW.0 as isize);
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, new_ex);

            if !owner_host.0.is_null() {
                SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, owner_host.0 as isize);
            }

            let _ = SetWindowSubclass(hwnd, Some(desktop_subclass_proc), SUBCLASS_ID, 0);

            let (x, y, w, h) = get_primary_monitor_bounds();
            let _ = SetWindowPos(
                hwnd,
                HWND_BOTTOM,
                x,
                y,
                w,
                h,
                SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW,
            );
        }
    }

    pub fn apply_windowed_mode(hwnd_raw: isize) {
        DESKTOP_EMBEDDED_ACTIVE.store(false, Ordering::SeqCst);
        unsafe {
            let hwnd = HWND(hwnd_raw as *mut _);
            let _ = RemoveWindowSubclass(hwnd, Some(desktop_subclass_proc), SUBCLASS_ID);
            SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, 0);

            let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let new_ex = (ex_style & !(WS_EX_TOOLWINDOW.0 as isize)) | WS_EX_APPWINDOW.0 as isize;
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, new_ex);

            let (x, y, w, h) = get_primary_work_area();
            let win_w = ((w as f32) * 0.88) as i32;
            let win_h = ((h as f32) * 0.86) as i32;
            let win_x = x + (w - win_w) / 2;
            let win_y = y + (h - win_h) / 2;
            let _ = SetWindowPos(
                hwnd,
                HWND_NOTOPMOST,
                win_x,
                win_y,
                win_w,
                win_h,
                SWP_FRAMECHANGED | SWP_SHOWWINDOW,
            );
        }
    }

    pub fn ensure_desktop_pinned() {
        if !DESKTOP_EMBEDDED_ACTIVE.load(Ordering::Relaxed)
            || NATIVE_STANDBY_MODE.load(Ordering::Relaxed)
        {
            return;
        }
        let raw = DESKTOP_HWND_RAW.load(Ordering::Relaxed);
        if raw == 0 {
            return;
        }
        unsafe {
            let hwnd = HWND(raw as *mut _);
            if !IsWindow(hwnd).as_bool() {
                return;
            }
            if IsIconic(hwnd).as_bool() {
                let _ = ShowWindowAsync(hwnd, SW_SHOWNORMAL);
            }
            let _ = SetWindowPos(
                hwnd,
                HWND_BOTTOM,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS,
            );
        }
    }

    unsafe fn get_dpi_scale(hwnd: HWND) -> f32 {
        let dpi = GetDpiForWindow(hwnd);
        if dpi >= 96 && dpi <= 480 {
            dpi as f32 / 96.0
        } else {
            1.0
        }
    }

    pub fn position_dock_window(hwnd_raw: isize, position: &str, logical_w: i32, logical_h: i32) {
        DOCK_HWND_RAW.store(hwnd_raw, Ordering::Relaxed);
        unsafe {
            let hwnd = HWND(hwnd_raw as *mut _);
            let scale = get_dpi_scale(hwnd);
            DOCK_DPI_X100.store((scale * 100.0).round() as i32, Ordering::Relaxed);

            let (wx, wy, ww, wh) = if TASKBAR_HIDE_ACTIVE.load(Ordering::Relaxed) {
                get_primary_monitor_bounds()
            } else {
                get_primary_work_area()
            };

            let phys_w = ((logical_w as f32) * scale).round() as i32;
            let phys_h = ((logical_h as f32) * scale).round() as i32;
            let margin = (6.0 * scale).round() as i32;

            let clamped_w = phys_w.min(ww - (16.0 * scale).round() as i32);
            let clamped_h = phys_h.min(wh - (16.0 * scale).round() as i32);

            let (x, y, final_w, final_h) = match position {
                "top" => (wx + (ww - clamped_w) / 2, wy + margin, clamped_w, clamped_h),
                "left" => (
                    wx + margin,
                    wy + (wh - clamped_w) / 2,
                    clamped_h,
                    clamped_w.min(wh - 32),
                ),
                "right" => (
                    wx + ww - clamped_h - margin,
                    wy + (wh - clamped_w) / 2,
                    clamped_h,
                    clamped_w.min(wh - 32),
                ),
                _ => (
                    wx + (ww - clamped_w) / 2,
                    wy + wh - clamped_h - margin,
                    clamped_w,
                    clamped_h,
                ),
            };

            DOCK_RECT_L.store(x, Ordering::Relaxed);
            DOCK_RECT_T.store(y, Ordering::Relaxed);
            DOCK_RECT_R.store(x + final_w, Ordering::Relaxed);
            DOCK_RECT_B.store(y + final_h, Ordering::Relaxed);

            let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let new_ex = (ex_style | WS_EX_TOOLWINDOW.0 as isize) & !(WS_EX_APPWINDOW.0 as isize);
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, new_ex);

            let _ = SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                x,
                y,
                final_w,
                final_h,
                SWP_NOACTIVATE | SWP_FRAMECHANGED,
            );
        }
    }

    pub fn set_dock_menu_expanded(hwnd_raw: isize, position: &str, expanded: bool) {
        DOCK_MENU_EXPANDED.store(expanded, Ordering::SeqCst);
        let h = if expanded {
            DOCK_MENU_EXPANDED_HEIGHT
        } else {
            DOCK_COMPACT_HEIGHT
        };
        position_dock_window(hwnd_raw, position, DOCK_LOGICAL_WIDTH, h);
    }

    pub fn is_native_standby() -> bool {
        NATIVE_STANDBY_MODE.load(Ordering::Relaxed)
    }

    pub fn set_native_standby(standby: bool) {
        NATIVE_STANDBY_MODE.store(standby, Ordering::SeqCst);
    }

    pub fn hide_desktop_native() {
        let raw = DESKTOP_HWND_RAW.load(Ordering::Relaxed);
        if raw == 0 {
            return;
        }
        unsafe {
            let hwnd = HWND(raw as *mut _);
            if IsWindow(hwnd).as_bool() {
                let _ = ShowWindowAsync(hwnd, SW_HIDE);
            }
        }
    }

    pub fn show_dock_no_activate() {
        let raw = DOCK_HWND_RAW.load(Ordering::Relaxed);
        if raw == 0 {
            return;
        }
        unsafe {
            let hwnd = HWND(raw as *mut _);
            if !IsWindow(hwnd).as_bool() {
                return;
            }
            let _ = ShowWindowAsync(hwnd, SW_SHOWNA);
            let _ = SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS,
            );
        }
    }

    pub fn hide_dock_native() {
        let raw = DOCK_HWND_RAW.load(Ordering::Relaxed);
        if raw == 0 {
            return;
        }
        unsafe {
            let hwnd = HWND(raw as *mut _);
            if IsWindow(hwnd).as_bool() {
                let _ = ShowWindowAsync(hwnd, SW_HIDE);
            }
        }
    }

    pub fn is_dock_occluded_by_app() -> bool {
        if DOCK_MENU_EXPANDED.load(Ordering::Relaxed) {
            return false;
        }
        unsafe {
            let fg = GetForegroundWindow();
            if fg.0.is_null() || !IsWindowVisible(fg).as_bool() || IsIconic(fg).as_bool() {
                return false;
            }

            let fg_raw = fg.0 as isize;
            if fg_raw == DESKTOP_HWND_RAW.load(Ordering::Relaxed)
                || fg_raw == DOCK_HWND_RAW.load(Ordering::Relaxed)
                || fg_raw == SEARCH_HWND_RAW.load(Ordering::Relaxed)
            {
                return false;
            }

            let cls_name = get_window_class(fg);
            if matches!(
                cls_name.as_str(),
                "Progman"
                    | "WorkerW"
                    | "Shell_TrayWnd"
                    | "Shell_SecondaryTrayWnd"
                    | "NotifyIconOverflowWindow"
                    | "TopLevelWindowForOverflowXamlIsland"
            ) {
                return false;
            }

            if let Ok(state) = SHQueryUserNotificationState() {
                if state == QUNS_RUNNING_D3D_FULL_SCREEN || state == QUNS_PRESENTATION_MODE {
                    return true;
                }
            }

            if IsZoomed(fg).as_bool() {
                return true;
            }

            let mut rect = RECT::default();
            if GetWindowRect(fg, &mut rect).is_ok() {
                let scale = (DOCK_DPI_X100.load(Ordering::Relaxed) as f32 / 100.0).max(1.0);
                let dl = DOCK_RECT_L.load(Ordering::Relaxed);
                let dr = DOCK_RECT_R.load(Ordering::Relaxed);
                let db = DOCK_RECT_B.load(Ordering::Relaxed);
                let pill_h = (78.0 * scale).round() as i32;
                let pill_top = (db - pill_h).max(DOCK_RECT_T.load(Ordering::Relaxed));

                let overlaps_x = rect.right > dl + (16.0 * scale) as i32
                    && rect.left < dr - (16.0 * scale) as i32;
                let overlaps_y = rect.bottom > pill_top && rect.top < db;
                if overlaps_x && overlaps_y {
                    return true;
                }
            }

            false
        }
    }

    pub fn is_cursor_triggering_dock(position: &str, currently_shown: bool) -> bool {
        unsafe {
            let mut pt = POINT::default();
            if GetCursorPos(&mut pt).is_err() {
                return false;
            }
            let (mx, my, mw, mh) = get_primary_monitor_bounds();
            let scale = (DOCK_DPI_X100.load(Ordering::Relaxed) as f32 / 100.0).max(1.0);
            let dl = DOCK_RECT_L.load(Ordering::Relaxed);
            let dt = DOCK_RECT_T.load(Ordering::Relaxed);
            let dr = DOCK_RECT_R.load(Ordering::Relaxed);
            let db = DOCK_RECT_B.load(Ordering::Relaxed);

            if currently_shown {
                let pad_x = (24.0 * scale).round() as i32;
                let pad_y = (18.0 * scale).round() as i32;
                return pt.x >= dl - pad_x
                    && pt.x <= dr + pad_x
                    && pt.y >= dt - pad_y
                    && pt.y <= db + pad_y;
            }

            let trigger_depth = (8.0 * scale).round() as i32;
            match position {
                "top" => {
                    pt.y <= my + trigger_depth
                        && pt.x >= mx + (mw / 6)
                        && pt.x <= mx + mw - (mw / 6)
                }
                _ => {
                    pt.y >= my + mh - trigger_depth
                        && pt.x >= mx + (mw / 6)
                        && pt.x <= mx + mw - (mw / 6)
                }
            }
        }
    }

    /// Enumerates real user running application windows (Alt+Tab / macOS Dock parity) with
    /// DWM cloaked filtering and 128x128 Retina icons — fully replacing Windows taskbar switching!
    pub fn list_running_windows() -> Vec<RunningWindowItem> {
        unsafe {
            let my_pid = std::process::id();
            let fg_raw = GetForegroundWindow().0 as isize;

            struct EnumState {
                my_pid: u32,
                fg_raw: isize,
                items: Vec<(isize, u32, String, String, bool, bool, i64)>,
            }
            let mut st = EnumState {
                my_pid,
                fg_raw,
                items: Vec::new(),
            };

            unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
                let st = &mut *(lparam.0 as *mut EnumState);
                if !IsWindowVisible(hwnd).as_bool() {
                    return BOOL(1);
                }

                let mut pid: u32 = 0;
                GetWindowThreadProcessId(hwnd, Some(&mut pid));
                if pid == 0 || pid == st.my_pid {
                    return BOOL(1);
                }

                let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
                let is_tool = (ex & WS_EX_TOOLWINDOW.0 as isize) != 0;
                let is_app = (ex & WS_EX_APPWINDOW.0 as isize) != 0;
                if is_tool && !is_app {
                    return BOOL(1);
                }

                // Skip owned helper windows unless explicitly marked WS_EX_APPWINDOW
                if !is_app {
                    if let Ok(owner) = GetWindow(hwnd, GW_OWNER) {
                        if !owner.0.is_null() {
                            return BOOL(1);
                        }
                    }
                }

                // Skip DWM-cloaked suspended UWP / hidden virtual-desktop windows
                let mut cloaked: u32 = 0;
                if DwmGetWindowAttribute(
                    hwnd,
                    DWMWA_CLOAKED,
                    &mut cloaked as *mut _ as *mut _,
                    std::mem::size_of::<u32>() as u32,
                )
                .is_ok()
                    && cloaked != 0
                {
                    return BOOL(1);
                }

                let title_len = GetWindowTextLengthW(hwnd);
                if title_len <= 0 {
                    return BOOL(1);
                }
                let mut tbuf = vec![0u16; (title_len as usize) + 1];
                let copied = GetWindowTextW(hwnd, &mut tbuf) as usize;
                let title = String::from_utf16_lossy(&tbuf[..copied]).trim().to_string();
                if title.is_empty() {
                    return BOOL(1);
                }

                let cls = get_window_class(hwnd);
                if matches!(
                    cls.as_str(),
                    "Progman"
                        | "WorkerW"
                        | "Shell_TrayWnd"
                        | "Shell_SecondaryTrayWnd"
                        | "Windows.UI.Core.CoreWindow"
                        | "Shell_InputSwitchTopLevelWindow"
                ) {
                    return BOOL(1);
                }

                // Query process full executable path
                let mut exe_path = String::new();
                if let Ok(proc_h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
                    let mut pbuf = vec![0u16; 520];
                    let mut plen = pbuf.len() as u32;
                    if QueryFullProcessImageNameW(
                        proc_h,
                        PROCESS_NAME_WIN32,
                        PWSTR(pbuf.as_mut_ptr()),
                        &mut plen,
                    )
                    .is_ok()
                        && plen > 0
                    {
                        exe_path = String::from_utf16_lossy(&pbuf[..plen as usize]);
                    }
                    let _ = CloseHandle(proc_h);
                }
                if exe_path.is_empty() {
                    return BOOL(1);
                }

                let leaf_lower = Path::new(&exe_path)
                    .file_name()
                    .map(|s| s.to_string_lossy().to_lowercase())
                    .unwrap_or_default();
                if matches!(
                    leaf_lower.as_str(),
                    "textinputhost.exe"
                        | "searchhost.exe"
                        | "startmenuexperiencehost.exe"
                        | "shellexperiencehost.exe"
                        | "lockapp.exe"
                        | "applicationframehost.exe"
                ) && title == "Program Manager"
                {
                    return BOOL(1);
                }

                let raw = hwnd.0 as isize;
                let is_active = raw == st.fg_raw;
                let is_minimized = IsIconic(hwnd).as_bool();
                let mut area: i64 = 0;
                if !is_minimized {
                    let mut rc = RECT::default();
                    if GetWindowRect(hwnd, &mut rc).is_ok() {
                        // Skip off-screen fake-hidden tray windows (e.g., moved to -32000,-32000)
                        if rc.right <= -10000
                            || rc.bottom <= -10000
                            || rc.left >= 30000
                            || rc.top >= 30000
                        {
                            return BOOL(1);
                        }
                        let rw = (rc.right - rc.left).max(0) as i64;
                        let rh = (rc.bottom - rc.top).max(0) as i64;
                        // Skip tiny invisible/overlay helper windows so we never pick them over real app windows!
                        if rw < 60 || rh < 40 {
                            return BOOL(1);
                        }
                        area = rw * rh;
                    }
                }
                st.items
                    .push((raw, pid, title, exe_path, is_active, is_minimized, area));
                BOOL(1)
            }

            let _ = EnumWindows(Some(enum_proc), LPARAM(&mut st as *mut EnumState as isize));

            // Rank real primary windows ahead of small/background windows per executable:
            // active > non-minimized larger window > minimized iconic window
            st.items.sort_by(|a, b| {
                b.4.cmp(&a.4)
                    .then_with(|| a.5.cmp(&b.5))
                    .then_with(|| b.6.cmp(&a.6))
            });

            let mut seen_exe = std::collections::HashSet::new();
            let mut results = Vec::new();
            for (hwnd, pid, title, exe_path, is_active, is_minimized, _area) in st.items {
                let exe_key = exe_path.to_lowercase();
                if !seen_exe.insert(exe_key) {
                    continue;
                }
                let app_name = Path::new(&exe_path)
                    .file_stem()
                    .map(|s| s.to_string_lossy().to_string())
                    .unwrap_or_else(|| title.clone());
                let icon_url = crate::icons::extract_and_cache_icon(Path::new(&exe_path));
                results.push(RunningWindowItem {
                    hwnd,
                    pid,
                    title,
                    app_name,
                    exe_path,
                    icon_url,
                    is_active,
                    is_minimized,
                    has_unread: false,
                    unread_count: 0,
                    is_flashing: false,
                });
                if results.len() >= 28 {
                    break;
                }
            }
            results
        }
    }

    /// Detaches desktop Win32 subclass & Progman ownership and restores Windows shell cleanly before
    /// process exit so `DestroyWindow` / WebView2 teardown can NEVER deadlock!
    pub fn cleanup_desktop_for_exit() {
        DESKTOP_EMBEDDED_ACTIVE.store(false, Ordering::SeqCst);
        let raw = DESKTOP_HWND_RAW.load(Ordering::Relaxed);
        if raw != 0 {
            unsafe {
                let hwnd = HWND(raw as *mut _);
                let _ = RemoveWindowSubclass(hwnd, Some(desktop_subclass_proc), SUBCLASS_ID);
                SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, 0);
            }
        }
        restore_native_desktop_icons_if_hidden();
        restore_taskbar_if_modified();
    }

    /// Safely restores & brings a **foreign process** visible/minimized window to the foreground
    /// WITHOUT synchronous `ShowWindow` (which deadlocks busy apps), WITHOUT cross-process
    /// `AttachThreadInput` (which locks Chromium/Electron/Qt input queues!), and WITHOUT ever
    /// forcing `SW_SHOW` on hidden internal/tray windows!
    pub fn activate_foreign_window(hwnd_raw: isize) -> bool {
        if hwnd_raw == 0 {
            return false;
        }
        unsafe {
            let hwnd = HWND(hwnd_raw as *mut _);
            if !IsWindow(hwnd).as_bool() || !IsWindowVisible(hwnd).as_bool() {
                return false;
            }
            if IsHungAppWindow(hwnd).as_bool() {
                // Never block on an already hung app; send an async restore & return immediately.
                if IsIconic(hwnd).as_bool() {
                    let _ = ShowWindowAsync(hwnd, SW_RESTORE);
                }
                return true;
            }

            // If the app has an open modal dialog (e.g., Save As / Settings / Confirm), activate the
            // active modal popup instead of the disabled parent so the app never appears "frozen"!
            let mut target = hwnd;
            let popup = GetLastActivePopup(hwnd);
            if !popup.0.is_null()
                && popup != hwnd
                && IsWindow(popup).as_bool()
                && IsWindowVisible(popup).as_bool()
                && IsWindowEnabled(popup).as_bool()
            {
                target = popup;
            }

            let _ = AllowSetForegroundWindow(ASFW_ANY);
            // If activating a modal popup whose disabled parent is minimized, restore parent first.
            if target != hwnd && IsIconic(hwnd).as_bool() {
                let _ = ShowWindowAsync(hwnd, SW_RESTORE);
            }

            // SwitchToThisWindow(..., true) is Windows' own Alt+Tab / Taskbar atomic activation path:
            // restores minimized (including previously-maximized) state cleanly and grants focus
            // in ONE non-blocking transition WITHOUT AttachThreadInput or double-restore races!
            SwitchToThisWindow(target, BOOL(1));

            // Rare custom-frame apps that ignore SC_RESTORE: verify after a tiny yield and nudge once.
            if IsIconic(target).as_bool() {
                std::thread::sleep(std::time::Duration::from_millis(35));
                if IsWindow(target).as_bool() && IsIconic(target).as_bool() {
                    let _ = ShowWindowAsync(target, SW_RESTORE);
                }
            }
            let _ = SetForegroundWindow(target);
            true
        }
    }

    /// Brings an HWND to the foreground: routes foreign-process windows strictly through zero-deadlock
    /// `activate_foreign_window` (no cross-process `AttachThreadInput` / sync `ShowWindow`), while
    /// giving DeskGoat's own in-process windows (Spotlight) immediate reliable focus.
    pub fn force_foreground_window(hwnd_raw: isize) -> bool {
        if hwnd_raw == 0 {
            return false;
        }
        unsafe {
            let hwnd = HWND(hwnd_raw as *mut _);
            if !IsWindow(hwnd).as_bool() {
                return false;
            }
            let mut pid: u32 = 0;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid != std::process::id() {
                return activate_foreign_window(hwnd_raw);
            }

            // Own-process window (e.g. Spotlight): safe in-process activation
            let _ = AllowSetForegroundWindow(ASFW_ANY);
            if !IsWindowVisible(hwnd).as_bool() {
                let _ = ShowWindow(hwnd, SW_SHOW);
            }
            if IsIconic(hwnd).as_bool() {
                let _ = ShowWindow(hwnd, SW_RESTORE);
            }
            let fg = GetForegroundWindow();
            let cur_tid = GetCurrentThreadId();
            let fg_tid = if !fg.0.is_null() && !IsHungAppWindow(fg).as_bool() {
                GetWindowThreadProcessId(fg, None)
            } else {
                0
            };
            let attached_fg = fg_tid != 0
                && fg_tid != cur_tid
                && AttachThreadInput(cur_tid, fg_tid, true).as_bool();

            let _ = BringWindowToTop(hwnd);
            let ok = SetForegroundWindow(hwnd).as_bool();

            if attached_fg {
                let _ = AttachThreadInput(cur_tid, fg_tid, false);
            }
            ok || GetForegroundWindow() == hwnd
        }
    }

    pub fn is_hwnd_foreground(hwnd_raw: isize) -> bool {
        if hwnd_raw == 0 {
            return false;
        }
        unsafe { GetForegroundWindow().0 as isize == hwnd_raw }
    }

    /// Resolves a Windows `.lnk` shortcut to its underlying executable path via COM `IShellLinkW`.
    pub fn resolve_shortcut_target(path: &str) -> Option<String> {
        if !path.to_lowercase().ends_with(".lnk") {
            return None;
        }
        unsafe {
            let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE);
            let link: IShellLinkW =
                CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).ok()?;
            let persist: IPersistFile = link.cast().ok()?;
            let wide_lnk = to_wide(path);
            persist.Load(PCWSTR(wide_lnk.as_ptr()), STGM_READ).ok()?;
            let mut out = vec![0u16; 520];
            if link
                .GetPath(&mut out, std::ptr::null_mut(), SLGP_RAWPATH.0 as u32)
                .is_ok()
            {
                let end = out.iter().position(|&c| c == 0).unwrap_or(out.len());
                let resolved = String::from_utf16_lossy(&out[..end]).trim().to_string();
                if !resolved.is_empty() {
                    return Some(resolved);
                }
            }
            None
        }
    }

    /// Clicking a running app on the Dock: restores/activates if background or minimized, minimizes
    /// asynchronously if already foreground! Returns `false` if HWND is stale or hidden to tray.
    pub fn toggle_window_by_hwnd(hwnd_raw: isize) -> bool {
        if hwnd_raw == 0 {
            return false;
        }
        unsafe {
            let hwnd = HWND(hwnd_raw as *mut _);
            if !IsWindow(hwnd).as_bool() || !IsWindowVisible(hwnd).as_bool() {
                return false;
            }
            let fg = GetForegroundWindow();
            if fg == hwnd && !IsIconic(hwnd).as_bool() {
                let _ = ShowWindowAsync(hwnd, SW_MINIMIZE);
                true
            } else {
                activate_foreign_window(hwnd_raw)
            }
        }
    }

    pub fn minimize_window_by_hwnd(hwnd_raw: isize) {
        if hwnd_raw == 0 {
            return;
        }
        unsafe {
            let hwnd = HWND(hwnd_raw as *mut _);
            if IsWindow(hwnd).as_bool() {
                let _ = ShowWindowAsync(hwnd, SW_MINIMIZE);
            }
        }
    }

    pub fn close_window_by_hwnd(hwnd_raw: isize) {
        if hwnd_raw == 0 {
            return;
        }
        unsafe {
            let _ = PostMessageW(HWND(hwnd_raw as *mut _), WM_CLOSE, WPARAM(0), LPARAM(0));
        }
    }

    pub fn position_search_window(hwnd_raw: isize, logical_w: i32, logical_h: i32) {
        SEARCH_HWND_RAW.store(hwnd_raw, Ordering::Relaxed);
        unsafe {
            let hwnd = HWND(hwnd_raw as *mut _);
            let scale = get_dpi_scale(hwnd);
            let (wx, wy, ww, wh) = get_primary_monitor_bounds();

            let phys_w = (((logical_w as f32) * scale).round() as i32).min(ww - 32);
            let phys_h = (((logical_h as f32) * scale).round() as i32).min(wh - 32);
            let x = wx + (ww - phys_w) / 2;
            let y = wy + ((wh as f32) * 0.14) as i32;

            let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let new_ex = (ex_style | WS_EX_TOOLWINDOW.0 as isize) & !(WS_EX_APPWINDOW.0 as isize);
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, new_ex);

            let _ = SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                x,
                y,
                phys_w,
                phys_h,
                SWP_NOACTIVATE | SWP_FRAMECHANGED,
            );
        }
    }

    pub fn set_native_desktop_icons_visible(visible: bool) -> bool {
        unsafe {
            let (_, _, listview) = find_desktop_shell_handles();
            if listview.0.is_null() {
                return false;
            }
            if visible {
                let _ = ShowWindowAsync(listview, SW_SHOW);
                NATIVE_ICONS_HIDDEN_BY_US.store(false, Ordering::SeqCst);
            } else {
                let _ = ShowWindowAsync(listview, SW_HIDE);
                NATIVE_ICONS_HIDDEN_BY_US.store(true, Ordering::SeqCst);
            }
            true
        }
    }

    pub fn restore_native_desktop_icons_if_hidden() {
        if NATIVE_ICONS_HIDDEN_BY_US.swap(false, Ordering::SeqCst) {
            let _ = set_native_desktop_icons_visible(true);
        }
    }

    pub fn detect_occlusion_and_power() -> (bool, bool, Option<String>) {
        unsafe {
            let mut on_battery = false;
            let mut power_status = SYSTEM_POWER_STATUS::default();
            if GetSystemPowerStatus(&mut power_status).is_ok() {
                if power_status.ACLineStatus == 0 {
                    on_battery = true;
                }
            }

            let fg = GetForegroundWindow();
            if !fg.0.is_null() && IsWindowVisible(fg).as_bool() {
                let fg_raw = fg.0 as isize;
                if fg_raw == DESKTOP_HWND_RAW.load(Ordering::Relaxed)
                    || fg_raw == DOCK_HWND_RAW.load(Ordering::Relaxed)
                    || fg_raw == SEARCH_HWND_RAW.load(Ordering::Relaxed)
                {
                    return (false, on_battery, None);
                }

                let cls_name = get_window_class(fg);
                if matches!(
                    cls_name.as_str(),
                    "Progman"
                        | "WorkerW"
                        | "Shell_TrayWnd"
                        | "Shell_SecondaryTrayWnd"
                        | "NotifyIconOverflowWindow"
                ) {
                    return (false, on_battery, None);
                }

                if let Ok(state) = SHQueryUserNotificationState() {
                    if state == QUNS_RUNNING_D3D_FULL_SCREEN || state == QUNS_PRESENTATION_MODE {
                        return (true, on_battery, Some("检测到全屏应用或演示模式".to_string()));
                    }
                }

                if IsZoomed(fg).as_bool() {
                    return (
                        true,
                        on_battery,
                        Some("前台窗口已最大化，视频壁纸自动暂停节能".to_string()),
                    );
                }

                let mut rect = RECT::default();
                if GetWindowRect(fg, &mut rect).is_ok() {
                    let monitor = MonitorFromWindow(fg, MONITOR_DEFAULTTOPRIMARY);
                    let mut mi = MONITORINFO {
                        cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                        ..Default::default()
                    };
                    if GetMonitorInfoW(monitor, &mut mi).as_bool() {
                        let mw = (mi.rcMonitor.right - mi.rcMonitor.left).max(1) as f32;
                        let mh = (mi.rcMonitor.bottom - mi.rcMonitor.top).max(1) as f32;
                        let fw = (rect.right - rect.left).max(0) as f32;
                        let fh = (rect.bottom - rect.top).max(0) as f32;
                        if (fw * fh) / (mw * mh) >= 0.90 {
                            return (
                                true,
                                on_battery,
                                Some("前台窗口覆满屏幕，视频壁纸自动暂停".to_string()),
                            );
                        }
                    }
                }
            }

            (false, on_battery, None)
        }
    }

    pub fn get_battery_percent() -> Option<u8> {
        unsafe {
            let mut power_status = SYSTEM_POWER_STATUS::default();
            if GetSystemPowerStatus(&mut power_status).is_ok()
                && power_status.BatteryLifePercent <= 100
            {
                return Some(power_status.BatteryLifePercent);
            }
            None
        }
    }

    pub fn set_autostart(enabled: bool) -> Result<(), String> {
        use winreg::enums::*;
        use winreg::RegKey;

        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let (key, _) = hkcu
            .create_subkey("Software\\Microsoft\\Windows\\CurrentVersion\\Run")
            .map_err(|e| format!("无法打开注册表启动项: {e}"))?;

        if enabled {
            let exe = std::env::current_exe().map_err(|e| format!("无法获取程序路径: {e}"))?;
            let cmd = format!("\"{}\" --autostart", exe.display());
            key.set_value("DeskGoat", &cmd)
                .map_err(|e| format!("写入开机自启失败: {e}"))?;
        } else {
            let _ = key.delete_value("DeskGoat");
        }
        Ok(())
    }

    pub fn is_autostart_enabled() -> bool {
        use winreg::enums::*;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        if let Ok(key) = hkcu.open_subkey("Software\\Microsoft\\Windows\\CurrentVersion\\Run") {
            return key.get_value::<String, _>("DeskGoat").is_ok();
        }
        false
    }

    pub fn send_win_chord(vk_ascii: u8) {
        unsafe {
            let make_key = |vk: VIRTUAL_KEY, up: bool| INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: vk,
                        dwFlags: if up {
                            KEYEVENTF_KEYUP
                        } else {
                            Default::default()
                        },
                        ..Default::default()
                    },
                },
            };
            let key = VIRTUAL_KEY(vk_ascii as u16);
            let inputs = [
                make_key(VK_LWIN, false),
                make_key(key, false),
                make_key(key, true),
                make_key(VK_LWIN, true),
            ];
            let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
        }
    }

    fn norm_exe_stem(p: &str) -> String {
        let leaf = Path::new(p)
            .file_name()
            .map(|s| s.to_string_lossy().to_lowercase())
            .unwrap_or_else(|| p.trim().to_lowercase());
        let stem = leaf
            .strip_suffix(".exe")
            .or_else(|| leaf.strip_suffix(".lnk"))
            .unwrap_or(&leaf)
            .to_string();
        if stem == "weixin" || stem == "wechatappex" {
            "wechat".to_string()
        } else if stem == "lark" {
            "feishu".to_string()
        } else {
            stem
        }
    }

    fn is_helper_hidden_title(title: &str) -> bool {
        let t = title.trim().to_lowercase();
        t.is_empty()
            || t == "default ime"
            || t == "msctfime ui"
            || t == "gdi+ window"
            || t == "program manager"
            || t.starts_with("dde server")
            || t.starts_with("olemainthread")
            || t.contains("broadcasteventwindow")
    }

    /// Smartly locates and activates an ALREADY RUNNING **visible or minimized (`IsIconic`)**
    /// top-level application window across ALL processes sharing the same exe/shortcut target.
    ///
    /// CRITICAL SAFETY DESIGN: Never forcibly calls `ShowWindow(SW_SHOW)` on invisible (`!IsWindowVisible`)
    /// foreign-process HWNDs! Apps hidden to the system tray (WeChat, QQNT, Epoint, Electron, Qt, CEF)
    /// suspend their GPU/compositor surfaces and own hidden helper windows; forcing them visible from
    /// outside freezes/blanks them. Returning `false` for pure tray-hidden apps lets callers invoke
    /// `shell_open(exe_path)`, which cleanly wakes the running single-instance app via its own UI thread!
    pub fn focus_app_by_pid_or_exe(target_pid: u32, target_or_exe: &str, app_name_hint: &str) -> bool {
        let resolved_target = resolve_shortcut_target(target_or_exe)
            .unwrap_or_else(|| target_or_exe.trim().to_string());
        let target_full_lower = resolved_target.to_lowercase();
        let target_stem = norm_exe_stem(&resolved_target);
        let hint_lower = app_name_hint.trim().to_lowercase();

        if target_pid == 0 && target_stem.is_empty() && hint_lower.is_empty() {
            return false;
        }

        unsafe {
            struct SearchCtx {
                my_pid: u32,
                target_pid: u32,
                target_full_lower: String,
                target_stem: String,
                hint_lower: String,
                /// (hwnd, is_not_minimized, area)
                candidates: Vec<(HWND, bool, i64)>,
            }
            let mut ctx = SearchCtx {
                my_pid: std::process::id(),
                target_pid,
                target_full_lower,
                target_stem,
                hint_lower,
                candidates: Vec::new(),
            };

            unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
                let ctx = &mut *(lparam.0 as *mut SearchCtx);
                // ONLY consider visible top-level windows (note: taskbar-minimized `IsIconic` windows
                // STILL have `IsWindowVisible == true` in Win32!). Never touch hidden internal windows!
                if !IsWindowVisible(hwnd).as_bool() {
                    return BOOL(1);
                }

                let mut pid: u32 = 0;
                GetWindowThreadProcessId(hwnd, Some(&mut pid));
                if pid == 0 || pid == ctx.my_pid {
                    return BOOL(1);
                }

                let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
                let is_tool = (ex & WS_EX_TOOLWINDOW.0 as isize) != 0;
                let is_app = (ex & WS_EX_APPWINDOW.0 as isize) != 0;
                if is_tool && !is_app {
                    return BOOL(1);
                }
                if !is_app {
                    if let Ok(owner) = GetWindow(hwnd, GW_OWNER) {
                        if !owner.0.is_null() {
                            return BOOL(1);
                        }
                    }
                }

                // Skip DWM-cloaked suspended UWP / virtual-desktop windows
                let mut cloaked: u32 = 0;
                if DwmGetWindowAttribute(
                    hwnd,
                    DWMWA_CLOAKED,
                    &mut cloaked as *mut _ as *mut _,
                    std::mem::size_of::<u32>() as u32,
                )
                .is_ok()
                    && cloaked != 0
                {
                    return BOOL(1);
                }

                let mut matched = ctx.target_pid != 0 && pid == ctx.target_pid;

                if !matched && (!ctx.target_stem.is_empty() || !ctx.target_full_lower.is_empty()) {
                    if let Ok(proc_h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
                        let mut pbuf = vec![0u16; 520];
                        let mut plen = pbuf.len() as u32;
                        if QueryFullProcessImageNameW(
                            proc_h,
                            PROCESS_NAME_WIN32,
                            PWSTR(pbuf.as_mut_ptr()),
                            &mut plen,
                        )
                        .is_ok()
                            && plen > 0
                        {
                            let proc_path = String::from_utf16_lossy(&pbuf[..plen as usize]);
                            let proc_low = proc_path.to_lowercase();
                            let proc_stem = norm_exe_stem(&proc_path);
                            if (!ctx.target_full_lower.is_empty() && proc_low == ctx.target_full_lower)
                                || (!ctx.target_stem.is_empty() && proc_stem == ctx.target_stem)
                                || (ctx.target_stem.len() >= 5
                                    && proc_stem.len() >= 5
                                    && (proc_stem.contains(&ctx.target_stem)
                                        || ctx.target_stem.contains(&proc_stem)))
                            {
                                matched = true;
                            }
                        }
                        let _ = CloseHandle(proc_h);
                    }
                }

                let tlen = GetWindowTextLengthW(hwnd);
                if tlen <= 0 {
                    return BOOL(1);
                }
                let mut tbuf = vec![0u16; (tlen as usize) + 1];
                let copied = GetWindowTextW(hwnd, &mut tbuf) as usize;
                let title = String::from_utf16_lossy(&tbuf[..copied]);
                if is_helper_hidden_title(&title) {
                    return BOOL(1);
                }

                if !matched && ctx.hint_lower.len() >= 2 {
                    if title.to_lowercase().contains(&ctx.hint_lower) {
                        matched = true;
                    }
                }

                if !matched {
                    return BOOL(1);
                }

                let is_iconic = IsIconic(hwnd).as_bool();
                let mut area: i64 = 0;
                if !is_iconic {
                    let mut rc = RECT::default();
                    if GetWindowRect(hwnd, &mut rc).is_ok() {
                        if rc.right <= -10000
                            || rc.bottom <= -10000
                            || rc.left >= 30000
                            || rc.top >= 30000
                        {
                            return BOOL(1);
                        }
                        let rw = (rc.right - rc.left).max(0) as i64;
                        let rh = (rc.bottom - rc.top).max(0) as i64;
                        if rw < 60 || rh < 40 {
                            return BOOL(1);
                        }
                        area = rw * rh;
                    }
                }

                ctx.candidates.push((hwnd, !is_iconic, area));
                BOOL(1)
            }

            let _ = EnumWindows(Some(enum_proc), LPARAM(&mut ctx as *mut SearchCtx as isize));

            if ctx.candidates.is_empty() {
                return false;
            }
            // Prefer non-minimized largest window, otherwise minimized main window
            ctx.candidates.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| b.2.cmp(&a.2)));
            activate_foreign_window(ctx.candidates[0].0 .0 as isize)
        }
    }

    pub fn shell_open(target: &str, run_as_admin: bool) -> Result<(), String> {
        unsafe {
            // Microsoft docs require STA COM initialization on worker threads before ShellExecuteW!
            let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE);
        }
        if target.starts_with("shell:") || target.starts_with("::{") {
            let verb_w = to_wide("open");
            let explorer_w = to_wide("explorer.exe");
            let params_w = to_wide(target);
            unsafe {
                let res = ShellExecuteW(
                    HWND(null_mut()),
                    PCWSTR(verb_w.as_ptr()),
                    PCWSTR(explorer_w.as_ptr()),
                    PCWSTR(params_w.as_ptr()),
                    PCWSTR::null(),
                    SW_SHOWNORMAL,
                );
                if (res.0 as isize) <= 32 {
                    return Err(format!("打开系统目录失败: {}", target));
                }
            }
            return Ok(());
        }

        let verb = if run_as_admin { "runas" } else { "open" };
        let verb_w = to_wide(verb);
        let target_w = to_wide(target);
        // Set working directory to the executable's own folder so apps loading relative DLLs/configs
        // or waking single-instance IPC sockets never inherit DeskGoat's working directory!
        let dir_w = Path::new(target)
            .is_file()
            .then(|| Path::new(target).parent().map(|p| to_wide(&p.to_string_lossy())))
            .flatten();
        let dir_ptr = dir_w
            .as_ref()
            .map(|v| PCWSTR(v.as_ptr()))
            .unwrap_or(PCWSTR::null());

        unsafe {
            let res = ShellExecuteW(
                HWND(null_mut()),
                PCWSTR(verb_w.as_ptr()),
                PCWSTR(target_w.as_ptr()),
                PCWSTR::null(),
                dir_ptr,
                SW_SHOWNORMAL,
            );
            if (res.0 as isize) <= 32 {
                return Err(format!("启动目标失败 (code={}): {}", res.0 as isize, target));
            }
        }
        Ok(())
    }

    /// Politely hints Windows Memory Manager to trim cold startup pages from DeskGoat's working set
    /// when occluded behind fullscreen apps, in Native Windows standby, or on explicit user click.
    pub fn trim_process_working_set() -> bool {
        unsafe {
            SetProcessWorkingSetSizeEx(
                GetCurrentProcess(),
                usize::MAX,
                usize::MAX,
                windows::Win32::System::Memory::SETPROCESSWORKINGSETSIZEEX_FLAGS(0),
            )
            .is_ok()
        }
    }

    pub fn reveal_in_explorer(path: &str) -> Result<(), String> {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE);
        }
        let verb_w = to_wide("open");
        let explorer_w = to_wide("explorer.exe");
        let params = format!("/select,\"{}\"", path);
        let params_w = to_wide(&params);
        unsafe {
            let res = ShellExecuteW(
                HWND(null_mut()),
                PCWSTR(verb_w.as_ptr()),
                PCWSTR(explorer_w.as_ptr()),
                PCWSTR(params_w.as_ptr()),
                PCWSTR::null(),
                SW_SHOWNORMAL,
            );
            if (res.0 as isize) <= 32 {
                return Err(format!("定位文件失败: {}", path));
            }
        }
        Ok(())
    }
}

#[cfg(target_os = "windows")]
pub use win_impl::*;

#[cfg(not(target_os = "windows"))]
pub fn run_taskbar_restore_guard(_parent_pid: u32, _orig_state: isize) {}
#[cfg(not(target_os = "windows"))]
pub fn register_window_hwnd(_label: &str, _hwnd_raw: isize) {}
#[cfg(not(target_os = "windows"))]
pub fn apply_desktop_embedded_mode(_hwnd_raw: isize) {}
#[cfg(not(target_os = "windows"))]
pub fn apply_windowed_mode(_hwnd_raw: isize) {}
#[cfg(not(target_os = "windows"))]
pub fn ensure_desktop_pinned() {}
#[cfg(not(target_os = "windows"))]
pub fn position_dock_window(_hwnd_raw: isize, _position: &str, _width: i32, _height: i32) {}
#[cfg(not(target_os = "windows"))]
pub fn set_dock_menu_expanded(_hwnd_raw: isize, _position: &str, _expanded: bool) {}
#[cfg(not(target_os = "windows"))]
pub fn show_dock_no_activate() {}
#[cfg(not(target_os = "windows"))]
pub fn hide_dock_native() {}
#[cfg(not(target_os = "windows"))]
pub fn is_native_standby() -> bool {
    false
}
#[cfg(not(target_os = "windows"))]
pub fn set_native_standby(_standby: bool) {}
#[cfg(not(target_os = "windows"))]
pub fn hide_desktop_native() {}
#[cfg(not(target_os = "windows"))]
pub fn is_dock_occluded_by_app() -> bool {
    false
}
#[cfg(not(target_os = "windows"))]
pub fn is_cursor_triggering_dock(_position: &str, _currently_shown: bool) -> bool {
    false
}
#[cfg(not(target_os = "windows"))]
pub fn list_running_windows() -> Vec<RunningWindowItem> {
    Vec::new()
}
#[cfg(not(target_os = "windows"))]
pub fn toggle_window_by_hwnd(_hwnd_raw: isize) -> bool {
    false
}
#[cfg(not(target_os = "windows"))]
pub fn activate_foreign_window(_hwnd_raw: isize) -> bool {
    false
}
#[cfg(not(target_os = "windows"))]
pub fn cleanup_desktop_for_exit() {}
#[cfg(not(target_os = "windows"))]
pub fn force_foreground_window(_hwnd_raw: isize) -> bool {
    false
}
#[cfg(not(target_os = "windows"))]
pub fn is_hwnd_foreground(_hwnd_raw: isize) -> bool {
    false
}
#[cfg(not(target_os = "windows"))]
pub fn resolve_shortcut_target(_path: &str) -> Option<String> {
    None
}
#[cfg(not(target_os = "windows"))]
pub fn focus_app_by_pid_or_exe(_pid: u32, _target: &str, _hint: &str) -> bool {
    false
}
#[cfg(not(target_os = "windows"))]
pub fn minimize_window_by_hwnd(_hwnd_raw: isize) {}
#[cfg(not(target_os = "windows"))]
pub fn close_window_by_hwnd(_hwnd_raw: isize) {}
#[cfg(not(target_os = "windows"))]
pub fn position_search_window(_hwnd_raw: isize, _width: i32, _height: i32) {}
#[cfg(not(target_os = "windows"))]
pub fn apply_taskbar_mode(_mode: &str) {}
#[cfg(not(target_os = "windows"))]
pub fn enforce_taskbar_block_if_active() {}
#[cfg(not(target_os = "windows"))]
pub fn restore_taskbar_if_modified() {}
#[cfg(not(target_os = "windows"))]
pub fn set_native_desktop_icons_visible(_visible: bool) -> bool {
    false
}
#[cfg(not(target_os = "windows"))]
pub fn restore_native_desktop_icons_if_hidden() {}
#[cfg(not(target_os = "windows"))]
pub fn detect_occlusion_and_power() -> (bool, bool, Option<String>) {
    (false, false, None)
}
#[cfg(not(target_os = "windows"))]
pub fn get_battery_percent() -> Option<u8> {
    None
}
#[cfg(not(target_os = "windows"))]
pub fn set_autostart(_enabled: bool) -> Result<(), String> {
    Ok(())
}
#[cfg(not(target_os = "windows"))]
pub fn is_autostart_enabled() -> bool {
    false
}
#[cfg(not(target_os = "windows"))]
pub fn shell_open(_target: &str, _run_as_admin: bool) -> Result<(), String> {
    Ok(())
}
#[cfg(not(target_os = "windows"))]
pub fn reveal_in_explorer(_path: &str) -> Result<(), String> {
    Ok(())
}
#[cfg(not(target_os = "windows"))]
pub fn get_primary_work_area() -> (i32, i32, i32, i32) {
    (0, 0, 1920, 1040)
}
#[cfg(not(target_os = "windows"))]
pub fn get_primary_monitor_bounds() -> (i32, i32, i32, i32) {
    (0, 0, 1920, 1080)
}
#[cfg(not(target_os = "windows"))]
pub fn peek_native_taskbar_temporarily() {}
#[cfg(not(target_os = "windows"))]
pub fn toggle_native_taskbar_peek() {}
#[cfg(not(target_os = "windows"))]
pub fn check_tray_peek_auto_rehide() {}
#[cfg(not(target_os = "windows"))]
pub fn send_win_chord(_vk_ascii: u8) {}
#[cfg(not(target_os = "windows"))]
pub fn trim_process_working_set() -> bool {
    false
}
#[cfg(not(target_os = "windows"))]
pub fn focus_process_window(_target_pid: u32) -> bool {
    false
}
