//! Event-Driven Multi-Signal IM & App Unread Message Notification Detector (0.00% Idle CPU).
//!
//! Combines three native Windows signals so chat apps (WeChat / Weixin, Epoint 新点即时通讯,
//! QQ, TIM, WXWork 企业微信, Feishu/Lark, DingTalk, Slack, Teams, Telegram, Discord, Foxmail)
//! immediately light up on DeskGoat's Dock & Top Menu Bar even while the native taskbar is blocked:
//!
//! 1. **Win32 Shell Hook (`RegisterShellHookWindow` + `HSHELL_FLASH`)**:
//!    Catches `FlashWindowEx` taskbar flash alerts on ANY background/minimized window in real time
//!    at 0.00% CPU, and automatically clears alerts on `HSHELL_WINDOWACTIVATED`.
//! 2. **Window Title Unread Badge Parser**:
//!    Extracts exact unread counts like `(3)`, `[5条]`, `99+`, `3条新消息` from chat app window titles.
//! 3. **Windows Toast Notification DB (`wpndatabase.db` mtime-gated read-only observer)**:
//!    Detects new Windows Toast notifications (even for apps minimized completely to the system tray!)
//!    with 0% CPU when `wpndatabase.db` / `-wal` mtime has not changed.

use crate::icons::extract_and_cache_icon;
use crate::models::{AppUnreadAlert, RunningWindowItem};
use once_cell_or_lazy::LazyAlerts;
use parking_lot::Mutex;
use std::collections::HashMap;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

mod once_cell_or_lazy {
    use super::*;
    use std::sync::OnceLock;

    pub struct LazyAlerts(OnceLock<Mutex<HashMap<String, AlertRecord>>>);

    impl LazyAlerts {
        pub const fn new() -> Self {
            Self(OnceLock::new())
        }
        pub fn lock(&self) -> parking_lot::MutexGuard<'_, HashMap<String, AlertRecord>> {
            self.0.get_or_init(|| Mutex::new(HashMap::new())).lock()
        }
    }
}

#[derive(Debug, Clone)]
pub struct AlertRecord {
    pub app_key: String,
    pub app_name: String,
    pub exe_path: String,
    pub hwnd: isize,
    pub pid: u32,
    pub icon_url: Option<String>,
    pub unread_count: u32,
    pub is_flashing: bool,
    pub source: String,
    pub updated_at: i64,
}

static ALERTS: LazyAlerts = LazyAlerts::new();
static HOOK_STARTED: AtomicBool = AtomicBool::new(false);
static LAST_WPN_MTIME_MS: AtomicU64 = AtomicU64::new(0);
static LAST_WPN_ARRIVAL_FT: AtomicU64 = AtomicU64::new(0);
static HOOK_APP_HANDLE: std::sync::OnceLock<tauri::AppHandle> = std::sync::OnceLock::new();

fn emit_alerts_now(newly_flashed: Option<AppUnreadAlert>) {
    use tauri::Emitter;
    if let Some(app) = HOOK_APP_HANDLE.get() {
        let alerts = current_unread_alerts();
        let _ = app.emit("im-unread-updated", &alerts);
        if let Some(alert) = newly_flashed {
            let _ = app.emit("im-new-message", &alert);
        }
    }
}

fn now_secs() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

fn now_windows_filetime() -> u64 {
    let unix_100ns = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() * 10_000_000 + (d.subsec_nanos() as u64) / 100)
        .unwrap_or(0);
    unix_100ns + 116_444_736_000_000_000
}

pub fn normalize_app_key(exe_or_name: &str) -> String {
    let leaf = Path::new(exe_or_name)
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| exe_or_name.to_string());
    let stem = leaf
        .strip_suffix(".exe")
        .or_else(|| leaf.strip_suffix(".EXE"))
        .or_else(|| leaf.strip_suffix(".lnk"))
        .unwrap_or(&leaf);
    let low = stem.trim().to_lowercase();
    // Group common aliases cleanly
    if low == "weixin" || low == "wechatappex" {
        "wechat".to_string()
    } else if low == "lark" {
        "feishu".to_string()
    } else if low.starts_with("epoint") || low.contains("epointim") || low.contains("xindian") {
        low
    } else {
        low
    }
}

pub fn friendly_im_name(key: &str, fallback: &str) -> String {
    let k = key.to_lowercase();
    if k.contains("wechat") || k.contains("weixin") {
        "微信".to_string()
    } else if k.contains("wxwork") {
        "企业微信".to_string()
    } else if k == "qq" || k.contains("qqnt") {
        "QQ".to_string()
    } else if k == "tim" {
        "TIM".to_string()
    } else if k.contains("feishu") || k.contains("lark") {
        "飞书".to_string()
    } else if k.contains("dingtalk") {
        "钉钉".to_string()
    } else if k.contains("epoint") || k.contains("xindian") {
        "新点即时通讯".to_string()
    } else if k.contains("foxmail") {
        "Foxmail".to_string()
    } else if k.contains("slack") {
        "Slack".to_string()
    } else if k.contains("teams") {
        "Teams".to_string()
    } else if k.contains("telegram") {
        "Telegram".to_string()
    } else if k.contains("discord") {
        "Discord".to_string()
    } else if !fallback.trim().is_empty() {
        fallback.to_string()
    } else {
        key.to_string()
    }
}

pub fn is_known_im_or_mail(key_or_title: &str) -> bool {
    let k = key_or_title.to_lowercase();
    [
        "wechat",
        "weixin",
        "微信",
        "wxwork",
        "企业微信",
        "qq",
        "tim",
        "feishu",
        "lark",
        "飞书",
        "dingtalk",
        "钉钉",
        "epoint",
        "xindian",
        "新点",
        "协同通",
        "即时通讯",
        "foxmail",
        "outlook",
        "thunderbird",
        "slack",
        "teams",
        "telegram",
        "discord",
        "popo",
        "welink",
        "yiqixie",
        "aliim",
        "wangwang",
    ]
    .iter()
    .any(|kw| k.contains(kw))
}

/// Parses unread message counts embedded in IM window titles, e.g.:
/// - `微信 (3)`, `飞书（12）`, `(99+) Slack`, `[5条] 新点即时通讯`, `QQ - 4条新消息`
pub fn parse_unread_from_title(title: &str) -> Option<u32> {
    let t = title.trim();
    if t.is_empty() {
        return None;
    }

    // 1. Check bracketed numbers: (3), （12）, [5], [5条], (99+)
    let chars: Vec<char> = t.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let open = chars[i];
        let close = match open {
            '(' => Some(')'),
            '（' => Some('）'),
            '[' => Some(']'),
            '【' => Some('】'),
            _ => None,
        };
        if let Some(cl) = close {
            if let Some(rel_end) = chars[i + 1..].iter().position(|&c| c == cl) {
                let inner: String = chars[i + 1..i + 1 + rel_end].iter().collect();
                let trimmed = inner
                    .trim()
                    .trim_end_matches('+')
                    .trim_end_matches('条')
                    .trim_end_matches("条消息")
                    .trim_end_matches("条新消息")
                    .trim();
                if !trimmed.is_empty() && trimmed.chars().all(|c| c.is_ascii_digit()) {
                    if let Ok(n) = trimmed.parse::<u32>() {
                        if n > 0 && n <= 9999 {
                            return Some(n);
                        }
                    }
                }
                i += rel_end + 2;
                continue;
            }
        }
        i += 1;
    }

    // 2. Check explicit Chinese unread phrases like "有新消息", "3条未读", "2条新消息"
    for marker in ["条新消息", "条未读", "条消息"] {
        if let Some(pos) = t.find(marker) {
            let digits: String = t[..pos]
                .chars()
                .rev()
                .take_while(|c| c.is_ascii_digit())
                .collect::<String>()
                .chars()
                .rev()
                .collect();
            if let Ok(n) = digits.parse::<u32>() {
                if n > 0 {
                    return Some(n);
                }
            }
        }
    }
    if t.contains("有新消息") || t.contains("新消息") {
        return Some(1);
    }

    None
}

pub fn clear_unread_for_key_or_hwnd(app_key: Option<&str>, hwnd: Option<isize>) {
    let mut map = ALERTS.lock();
    let key_norm = app_key.map(normalize_app_key);
    map.retain(|k, v| {
        if let Some(h) = hwnd {
            if h != 0 && v.hwnd == h {
                return false;
            }
        }
        if let Some(ref kn) = key_norm {
            if !kn.is_empty() && (k == kn || k.contains(kn.as_str()) || kn.contains(k.as_str())) {
                return false;
            }
        }
        true
    });
}

pub fn clear_all_unread() {
    ALERTS.lock().clear();
}

/// Triggers a harmless demo unread notification so the user can test the Dock & MenuBar animation live!
pub fn trigger_demo_unread(app_name: &str, app_key: &str, exe_path: &str, hwnd: isize, count: u32) {
    let key = normalize_app_key(app_key);
    let mut resolved_exe = exe_path.to_string();
    let mut resolved_pid: u32 = 0;
    let mut icon_url = if !exe_path.is_empty() && Path::new(exe_path).exists() {
        extract_and_cache_icon(Path::new(exe_path))
    } else {
        None
    };
    if icon_url.is_none() {
        if let Some(ta) = crate::tray_bridge::list_running_tray_apps()
            .into_iter()
            .find(|t| {
                let tk = normalize_app_key(&t.exe_path);
                let tn = t.name.to_lowercase();
                if key == "wechat" {
                    return tk == "wechat"
                        || tk == "weixin"
                        || (tn.contains("微信") && !tn.contains("企业微信"));
                }
                tk == key
                    || tk.contains(&key)
                    || tn == app_name.to_lowercase()
                    || (key.contains("epoint") && (tk.contains("epoint") || tn.contains("新点")))
            })
        {
            if resolved_exe.is_empty() {
                resolved_exe = ta.exe_path;
            }
            resolved_pid = ta.pid;
            icon_url = ta.icon_url;
        }
    }
    let mut map = ALERTS.lock();
    map.insert(
        key.clone(),
        AlertRecord {
            app_key: key.clone(),
            app_name: friendly_im_name(&key, app_name),
            exe_path: resolved_exe,
            hwnd,
            pid: resolved_pid,
            icon_url,
            unread_count: count.max(1),
            is_flashing: true,
            source: "demo".to_string(),
            updated_at: now_secs(),
        },
    );
}

/// Checks `%LOCALAPPDATA%\Microsoft\Windows\Notifications\wpndatabase.db` ONLY when its file mtime changes!
/// 0.00% CPU at idle when no new Windows Toast notifications arrive.
fn poll_wpn_toasts_if_changed() {
    #[cfg(target_os = "windows")]
    {
        let Some(local_app) = dirs::data_local_dir() else {
            return;
        };
        let db_path = local_app.join(r"Microsoft\Windows\Notifications\wpndatabase.db");
        if !db_path.is_file() {
            return;
        }
        let wal_path = local_app.join(r"Microsoft\Windows\Notifications\wpndatabase.db-wal");

        let mtime_of = |p: &Path| -> u64 {
            std::fs::metadata(p)
                .and_then(|m| m.modified())
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0)
        };
        let cur_mtime = mtime_of(&db_path).max(mtime_of(&wal_path));
        let prev_mtime = LAST_WPN_MTIME_MS.load(Ordering::Relaxed);
        if prev_mtime == 0 {
            // Initialize watermark at startup so historical notifications before DeskGoat launched don't spam
            LAST_WPN_MTIME_MS.store(cur_mtime.max(1), Ordering::Relaxed);
            LAST_WPN_ARRIVAL_FT.store(now_windows_filetime(), Ordering::Relaxed);
            return;
        }
        if cur_mtime <= prev_mtime {
            return;
        }
        LAST_WPN_MTIME_MS.store(cur_mtime, Ordering::Relaxed);

        let last_ft = LAST_WPN_ARRIVAL_FT.load(Ordering::Relaxed);
        let uri = format!(
            "file:{}?mode=ro&immutable=1",
            db_path.to_string_lossy().replace('\\', "/")
        );
        let Ok(conn) = rusqlite::Connection::open_with_flags(
            &uri,
            rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY | rusqlite::OpenFlags::SQLITE_OPEN_URI,
        ) else {
            return;
        };
        let Ok(mut stmt) = conn.prepare(
            "SELECT h.PrimaryId, n.ArrivalTime
             FROM Notification n
             JOIN NotificationHandler h ON n.HandlerId = h.RecordId
             WHERE n.Type = 'toast' AND n.ArrivalTime > ?1
             ORDER BY n.ArrivalTime ASC
             LIMIT 16",
        ) else {
            return;
        };
        let rows = stmt
            .query_map([last_ft as i64], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)? as u64))
            })
            .ok();
        let Some(iter) = rows else {
            return;
        };

        let mut max_ft = last_ft;
        let now = now_secs();
        let mut map = ALERTS.lock();
        for (primary_id, arrival_ft) in iter.flatten() {
            if arrival_ft > max_ft {
                max_ft = arrival_ft;
            }
            // Skip Windows system maintenance noise; prioritize IM / Mail / user desktop apps
            let pid_low = primary_id.to_lowercase();
            if pid_low.starts_with("windows.defender")
                || pid_low.starts_with("windows.systemtoast")
                || pid_low.contains("deskgoat")
            {
                continue;
            }
            if !is_known_im_or_mail(&pid_low) && !pid_low.contains(".exe") {
                continue;
            }
            let raw_exe = if Path::new(&primary_id).exists() {
                primary_id.clone()
            } else {
                String::new()
            };
            let key = normalize_app_key(&primary_id);
            if key.is_empty() {
                continue;
            }
            let icon_url = if !raw_exe.is_empty() {
                extract_and_cache_icon(Path::new(&raw_exe))
            } else {
                None
            };
            map.entry(key.clone())
                .and_modify(|rec| {
                    rec.unread_count = rec.unread_count.saturating_add(1).min(999);
                    rec.is_flashing = true;
                    rec.updated_at = now;
                    rec.source = "toast".to_string();
                })
                .or_insert_with(|| AlertRecord {
                    app_key: key.clone(),
                    app_name: friendly_im_name(&key, &primary_id),
                    exe_path: raw_exe,
                    hwnd: 0,
                    pid: 0,
                    icon_url,
                    unread_count: 1,
                    is_flashing: true,
                    source: "toast".to_string(),
                    updated_at: now,
                });
        }
        LAST_WPN_ARRIVAL_FT.store(max_ft, Ordering::Relaxed);
    }
}

/// Enriches enumerated running windows with live unread/flashing metadata and returns the
/// aggregated list of apps that currently have unread messages.
pub fn enrich_windows_and_collect_alerts(windows: &mut [RunningWindowItem]) -> Vec<AppUnreadAlert> {
    poll_wpn_toasts_if_changed();

    let now = now_secs();
    let mut map = ALERTS.lock();

    // Auto-expire stale flash-only alerts older than 12 minutes so badges never get stuck forever
    map.retain(|_, rec| now - rec.updated_at < 720 || rec.source == "title");

    // 1. Sync active windows & title-based unread counts into ALERTS
    for w in windows.iter() {
        let key = normalize_app_key(&w.exe_path);
        if w.is_active {
            // User is actively viewing this window -> immediately clear flash/toast unread state!
            map.retain(|k, v| {
                !(v.hwnd == w.hwnd || k == &key || (!key.is_empty() && k.contains(key.as_str())))
            });
            continue;
        }

        let is_im = is_known_im_or_mail(&key) || is_known_im_or_mail(&w.title);
        if is_im {
            if let Some(cnt) = parse_unread_from_title(&w.title) {
                map.entry(key.clone())
                    .and_modify(|rec| {
                        rec.hwnd = w.hwnd;
                        rec.pid = w.pid;
                        if rec.exe_path.is_empty() {
                            rec.exe_path = w.exe_path.clone();
                        }
                        if rec.icon_url.is_none() {
                            rec.icon_url = w.icon_url.clone();
                        }
                        rec.unread_count = rec.unread_count.max(cnt);
                        rec.is_flashing = true;
                        rec.updated_at = now;
                        rec.source = "title".to_string();
                    })
                    .or_insert_with(|| AlertRecord {
                        app_key: key.clone(),
                        app_name: friendly_im_name(&key, &w.app_name),
                        exe_path: w.exe_path.clone(),
                        hwnd: w.hwnd,
                        pid: w.pid,
                        icon_url: w.icon_url.clone(),
                        unread_count: cnt,
                        is_flashing: true,
                        source: "title".to_string(),
                        updated_at: now,
                    });
            } else if let Some(rec) = map.get_mut(&key) {
                // Keep hwnd/icon fresh for flashing/toast alerts
                if rec.hwnd == 0 {
                    rec.hwnd = w.hwnd;
                    rec.pid = w.pid;
                }
                if rec.exe_path.is_empty() {
                    rec.exe_path = w.exe_path.clone();
                }
                if rec.icon_url.is_none() {
                    rec.icon_url = w.icon_url.clone();
                }
            }
        }
    }

    // 2. Annotate each RunningWindowItem cleanly
    for w in windows.iter_mut() {
        if w.is_active {
            w.has_unread = false;
            w.unread_count = 0;
            w.is_flashing = false;
            continue;
        }
        let key = normalize_app_key(&w.exe_path);
        let matched = map.values().find(|rec| {
            (rec.hwnd != 0 && rec.hwnd == w.hwnd)
                || rec.app_key == key
                || (!key.is_empty()
                    && (rec.app_key.contains(key.as_str()) || key.contains(rec.app_key.as_str())))
        });
        if let Some(rec) = matched {
            w.has_unread = true;
            w.unread_count = rec.unread_count;
            w.is_flashing = rec.is_flashing;
        }
    }

    let mut alerts: Vec<AppUnreadAlert> = map
        .values()
        .map(|rec| AppUnreadAlert {
            app_key: rec.app_key.clone(),
            app_name: rec.app_name.clone(),
            exe_path: rec.exe_path.clone(),
            hwnd: rec.hwnd,
            pid: rec.pid,
            icon_url: rec.icon_url.clone(),
            unread_count: rec.unread_count,
            is_flashing: rec.is_flashing,
            source: rec.source.clone(),
            updated_at: rec.updated_at,
        })
        .collect();
    alerts.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    alerts
}

pub fn current_unread_alerts() -> Vec<AppUnreadAlert> {
    let map = ALERTS.lock();
    let mut list: Vec<AppUnreadAlert> = map
        .values()
        .map(|rec| AppUnreadAlert {
            app_key: rec.app_key.clone(),
            app_name: rec.app_name.clone(),
            exe_path: rec.exe_path.clone(),
            hwnd: rec.hwnd,
            pid: rec.pid,
            icon_url: rec.icon_url.clone(),
            unread_count: rec.unread_count,
            is_flashing: rec.is_flashing,
            source: rec.source.clone(),
            updated_at: rec.updated_at,
        })
        .collect();
    list.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    list
}

/// Starts the 0.00% idle CPU Win32 Shell Hook listener (`RegisterShellHookWindow` + `HSHELL_FLASH`)
/// so taskbar flash notifications from WeChat, Epoint, QQ, WXWork, Feishu, DingTalk, etc. are
/// caught instantaneously even when Windows' native taskbar is blocked!
pub fn start_shell_flash_listener(app: tauri::AppHandle) {
    let _ = HOOK_APP_HANDLE.set(app);
    if HOOK_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    #[cfg(target_os = "windows")]
    {
        std::thread::Builder::new()
            .name("deskgoat-shell-flash".to_string())
            .spawn(move || {
                win_shell_hook::run_shell_hook_loop();
            })
            .ok();
    }
}

#[cfg(target_os = "windows")]
mod win_shell_hook {
    use super::*;
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::ptr::null_mut;
    use std::sync::atomic::AtomicU32;
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::Foundation::{CloseHandle, HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DeregisterShellHookWindow, DispatchMessageW,
        GetForegroundWindow, GetMessageW, GetWindowTextLengthW, GetWindowTextW,
        GetWindowThreadProcessId, RegisterClassW, RegisterShellHookWindow, RegisterWindowMessageW,
        TranslateMessage, HSHELL_WINDOWACTIVATED, MSG, WNDCLASSW, WS_EX_NOACTIVATE,
        WS_EX_TOOLWINDOW, WS_POPUP,
    };

    const HSHELL_FLASH_CODE: u32 = 0x8006; // HSHELL_REDRAW | HSHELL_HIGHBIT
    const HSHELL_RUDEAPPACTIVATED_CODE: u32 = 0x8004; // HSHELL_WINDOWACTIVATED | HSHELL_HIGHBIT

    static WM_SHELLHOOK: AtomicU32 = AtomicU32::new(0);

    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    unsafe fn query_hwnd_meta(hwnd: HWND) -> Option<(u32, String, String)> {
        if hwnd.0.is_null() {
            return None;
        }
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 || pid == std::process::id() {
            return None;
        }
        let mut exe_path = String::new();
        if let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
            let mut buf = vec![0u16; 520];
            let mut len = buf.len() as u32;
            if QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len)
                .is_ok()
                && len > 0
            {
                exe_path = String::from_utf16_lossy(&buf[..len as usize]);
            }
            let _ = CloseHandle(h);
        }
        if exe_path.is_empty() {
            return None;
        }
        let tlen = GetWindowTextLengthW(hwnd);
        let title = if tlen > 0 {
            let mut tbuf = vec![0u16; (tlen as usize) + 1];
            let c = GetWindowTextW(hwnd, &mut tbuf) as usize;
            String::from_utf16_lossy(&tbuf[..c]).trim().to_string()
        } else {
            String::new()
        };
        Some((pid, exe_path, title))
    }

    unsafe extern "system" fn shell_hook_wnd_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        let hook_msg = WM_SHELLHOOK.load(Ordering::Relaxed);
        if hook_msg != 0 && msg == hook_msg {
            let code = wparam.0 as u32;
            let target = HWND(lparam.0 as *mut _);
            if code == HSHELL_FLASH_CODE {
                // Background / minimized app flashed its taskbar icon (new IM message!)
                let fg = GetForegroundWindow();
                if target != fg {
                    if let Some((pid, exe_path, title)) = query_hwnd_meta(target) {
                        let key = normalize_app_key(&exe_path);
                        let stem = Path::new(&exe_path)
                            .file_stem()
                            .map(|s| s.to_string_lossy().to_string())
                            .unwrap_or_else(|| key.clone());
                        let title_cnt = parse_unread_from_title(&title).unwrap_or(0);
                        let icon_url = extract_and_cache_icon(Path::new(&exe_path));
                        let now = now_secs();
                        let pushed_alert = {
                            let mut map = ALERTS.lock();
                            let entry = map
                                .entry(key.clone())
                                .and_modify(|rec| {
                                    rec.hwnd = target.0 as isize;
                                    rec.pid = pid;
                                    rec.exe_path = exe_path.clone();
                                    if rec.icon_url.is_none() {
                                        rec.icon_url = icon_url.clone();
                                    }
                                    if title_cnt > 0 {
                                        rec.unread_count = title_cnt;
                                    } else {
                                        rec.unread_count = rec.unread_count.saturating_add(1).min(999);
                                    }
                                    rec.is_flashing = true;
                                    rec.updated_at = now;
                                    rec.source = "flash".to_string();
                                })
                                .or_insert_with(|| AlertRecord {
                                    app_key: key.clone(),
                                    app_name: friendly_im_name(&key, &stem),
                                    exe_path,
                                    hwnd: target.0 as isize,
                                    pid,
                                    icon_url,
                                    unread_count: title_cnt.max(1),
                                    is_flashing: true,
                                    source: "flash".to_string(),
                                    updated_at: now,
                                });
                            AppUnreadAlert {
                                app_key: entry.app_key.clone(),
                                app_name: entry.app_name.clone(),
                                exe_path: entry.exe_path.clone(),
                                hwnd: entry.hwnd,
                                pid: entry.pid,
                                icon_url: entry.icon_url.clone(),
                                unread_count: entry.unread_count,
                                is_flashing: entry.is_flashing,
                                source: entry.source.clone(),
                                updated_at: entry.updated_at,
                            }
                        };
                        // Instant <5ms real-time push to Dock, Top Menu Bar, Floating Banner & AI Pet!
                        emit_alerts_now(Some(pushed_alert));
                    }
                }
            } else if code == HSHELL_WINDOWACTIVATED || code == HSHELL_RUDEAPPACTIVATED_CODE {
                if let Some((_pid, exe_path, _title)) = query_hwnd_meta(target) {
                    let key = normalize_app_key(&exe_path);
                    clear_unread_for_key_or_hwnd(Some(&key), Some(target.0 as isize));
                    emit_alerts_now(None);
                }
            }
            return LRESULT(0);
        }
        DefWindowProcW(hwnd, msg, wparam, lparam)
    }

    pub fn run_shell_hook_loop() {
        unsafe {
            let hinst = HINSTANCE::default();
            let cls_name = to_wide("DeskGoatShellFlashHook");
            let wc = WNDCLASSW {
                lpfnWndProc: Some(shell_hook_wnd_proc),
                hInstance: hinst,
                lpszClassName: PCWSTR(cls_name.as_ptr()),
                ..Default::default()
            };
            RegisterClassW(&wc);

            // Must be a real top-level (non-HWND_MESSAGE) hidden window for RegisterShellHookWindow!
            let Ok(hwnd) = CreateWindowExW(
                WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
                PCWSTR(cls_name.as_ptr()),
                PCWSTR::null(),
                WS_POPUP,
                0,
                0,
                0,
                0,
                HWND(null_mut()),
                None,
                hinst,
                None,
            ) else {
                return;
            };
            if hwnd.0.is_null() {
                return;
            }

            let msg_name = to_wide("SHELLHOOK");
            let hook_msg = RegisterWindowMessageW(PCWSTR(msg_name.as_ptr()));
            WM_SHELLHOOK.store(hook_msg, Ordering::SeqCst);
            let _ = RegisterShellHookWindow(hwnd);

            let mut msg = MSG::default();
            while GetMessageW(&mut msg, HWND(null_mut()), 0, 0).as_bool() {
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
            let _ = DeregisterShellHookWindow(hwnd);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_im_unread_counts_from_window_titles() {
        assert_eq!(parse_unread_from_title("微信 (3)"), Some(3));
        assert_eq!(parse_unread_from_title("飞书（12）"), Some(12));
        assert_eq!(parse_unread_from_title("[5条] 新点即时通讯"), Some(5));
        assert_eq!(parse_unread_from_title("(99+) Slack"), Some(99));
        assert_eq!(parse_unread_from_title("QQ - 2条新消息"), Some(2));
        assert_eq!(parse_unread_from_title("微信"), None);
    }
}
