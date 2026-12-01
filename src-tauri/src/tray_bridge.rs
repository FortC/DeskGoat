//! Windows 10 & Windows 11 (22H2 / 24H2 / 25H2) System Tray Compatibility Engine.
//!
//! Safely bridges Windows' native notification area into DeskGoat's macOS Menu Bar & Dock
//! without fragile Explorer DLL injection:
//! 1. Discovers live running Windows tray-resident apps by cross-referencing
//!    `HKCU\Control Panel\NotifyIconSettings` (Win11) + known tray apps (Win10/11) with
//!    running process paths, extracting crisp 128x128 Retina icons.
//! 2. Activates / restores minimized or tray-hidden app windows cleanly on click.
//! 3. Provides native one-click bridges (`Win+B` System Tray overflow peek with auto-rehide,
//!    `Win+A` Windows Quick Settings for Wi-Fi/Volume/Bluetooth/Brightness, `Win+N` Notifications).

use crate::icons::extract_and_cache_icon;
use crate::win32_desktop::{peek_native_taskbar_temporarily, send_win_chord, shell_open};
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{SystemTime, UNIX_EPOCH};
use sysinfo::{ProcessesToUpdate, System};

static TRAY_CACHE: OnceLock<Mutex<(u64, Vec<SystemTrayApp>)>> = OnceLock::new();
static TRAY_SYS: OnceLock<Mutex<System>> = OnceLock::new();

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemTrayApp {
    pub id: String,
    pub name: String,
    pub tooltip: String,
    pub exe_path: String,
    pub pid: u32,
    pub promoted: bool,
    pub icon_url: Option<String>,
}

/// System/shell helper processes that should not clutter the macOS menu bar tray mirror.
fn is_noise_process(leaf_lower: &str) -> bool {
    matches!(
        leaf_lower,
        "explorer.exe"
            | "powershell.exe"
            | "pwsh.exe"
            | "cmd.exe"
            | "conhost.exe"
            | "windowsterminal.exe"
            | "msedge.exe"
            | "msedgewebview2.exe"
            | "deskgoat.exe"
            | "monotificationux.exe"
            | "sihost.exe"
            | "shellexperiencehost.exe"
            | "startmenuexperiencehost.exe"
            | "searchhost.exe"
            | "textinputhost.exe"
            | "runtimebroker.exe"
            | "svchost.exe"
            | "ctfmon.exe"
            | "taskhostw.exe"
            | "applicationframehost.exe"
            | "lockapp.exe"
            | "systemsettings.exe"
    )
}

/// Well-known Windows tray-resident apps (ensures Windows 10 compatibility where NotifyIconSettings does not exist).
fn known_tray_fallback_label(leaf_lower: &str) -> Option<&'static str> {
    match leaf_lower {
        "wechat.exe" | "weixin.exe" => Some("微信"),
        "wxwork.exe" => Some("企业微信"),
        "feishu.exe" | "lark.exe" => Some("飞书"),
        "qq.exe" | "tim.exe" => Some("QQ"),
        "dingtalk.exe" => Some("钉钉"),
        "epointim.exe" | "epointmsg.exe" | "epoint.exe" | "newpoint.exe" => Some("新点即时通讯"),
        "foxmail.exe" => Some("Foxmail"),
        "hipstray.exe" => Some("火绒安全"),
        "todesk.exe" => Some("ToDesk"),
        "awesun.exe" | "sunloginclient.exe" => Some("向日葵远程"),
        "clash-verge.exe" | "clash for windows.exe" | "mihomo-party.exe" | "v2rayn.exe" => {
            Some("网络代理")
        }
        "easyconnect.exe" | "sangforpromote.exe" => Some("VPN 连接"),
        "snipaste.exe" => Some("Snipaste 截图"),
        "everything.exe" => Some("Everything 搜索"),
        "steam.exe" => Some("Steam"),
        "discord.exe" => Some("Discord"),
        "spotify.exe" => Some("Spotify"),
        "securityhealthsystray.exe" => Some("Windows 安全中心"),
        "baidunetdisk.exe" => Some("百度网盘"),
        "onedrive.exe" => Some("OneDrive"),
        "pclink.exe" => Some("PCLink"),
        _ => None,
    }
}

/// Lists currently running Windows system-tray applications with their crisp 128x128 Retina icons.
/// Reuses a single `sysinfo::System` instance + 12-second TTL cache so Dock + MenuBar + CLI
/// queries never repeatedly allocate OS process tables!
pub fn list_running_tray_apps() -> Vec<SystemTrayApp> {
    let cache = TRAY_CACHE.get_or_init(|| Mutex::new((0, Vec::new())));
    let now = now_ms();
    {
        let guard = cache.lock();
        if now.saturating_sub(guard.0) < 12_000 && !guard.1.is_empty() {
            return guard.1.clone();
        }
    }

    // Reuse persistent sysinfo::System instance to avoid repeated kernel table allocations
    let mut running_by_leaf: HashMap<String, (u32, PathBuf)> = HashMap::new();
    {
        let sys_lock = TRAY_SYS.get_or_init(|| Mutex::new(System::new()));
        let mut sys = sys_lock.lock();
        sys.refresh_processes(ProcessesToUpdate::All, true);

        // Map lowercase executable filename -> (pid, full_path)
        for (pid, proc_info) in sys.processes() {
            if let Some(exe) = proc_info.exe() {
                if let Some(leaf) = exe.file_name().map(|s| s.to_string_lossy().to_lowercase()) {
                    if !is_noise_process(&leaf) {
                        running_by_leaf
                            .entry(leaf)
                            .or_insert_with(|| (pid.as_u32(), exe.to_path_buf()));
                    }
                }
            }
        }
    }

    let mut found: HashMap<String, SystemTrayApp> = HashMap::new();

    // 1. Primary source (Windows 11 22H2 / 23H2 / 24H2 / 25H2): HKCU\Control Panel\NotifyIconSettings
    #[cfg(target_os = "windows")]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;

        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        if let Ok(root) = hkcu.open_subkey("Control Panel\\NotifyIconSettings") {
            for sub_name in root.enum_keys().flatten() {
                let Ok(sub) = root.open_subkey(&sub_name) else {
                    continue;
                };
                let Ok(raw_exe) = sub.get_value::<String, _>("ExecutablePath") else {
                    continue;
                };
                let leaf = Path::new(&raw_exe)
                    .file_name()
                    .map(|s| s.to_string_lossy().to_lowercase())
                    .unwrap_or_default();
                if leaf.is_empty() || is_noise_process(&leaf) {
                    continue;
                }
                let Some((pid, real_path)) = running_by_leaf.get(&leaf) else {
                    continue;
                };

                let tooltip = sub
                    .get_value::<String, _>("InitialTooltip")
                    .unwrap_or_default()
                    .trim()
                    .to_string();
                let promoted = sub.get_value::<u32, _>("IsPromoted").unwrap_or(0) != 0;

                let stem = real_path
                    .file_stem()
                    .map(|s| s.to_string_lossy().to_string())
                    .unwrap_or_else(|| leaf.clone());
                let friendly_name = if !tooltip.is_empty() {
                    tooltip
                        .lines()
                        .next()
                        .unwrap_or(&stem)
                        .trim()
                        .to_string()
                } else {
                    known_tray_fallback_label(&leaf)
                        .map(|s| s.to_string())
                        .unwrap_or(stem)
                };

                let key = real_path.to_string_lossy().to_lowercase();
                let replace = match found.get(&key) {
                    None => true,
                    Some(prev) => {
                        (promoted && !prev.promoted)
                            || (prev.tooltip.is_empty() && !tooltip.is_empty())
                    }
                };
                if replace {
                    let icon_url = extract_and_cache_icon(real_path);
                    found.insert(
                        key.clone(),
                        SystemTrayApp {
                            id: format!("tray:{}", leaf),
                            name: friendly_name.clone(),
                            tooltip: if tooltip.is_empty() {
                                friendly_name
                            } else {
                                tooltip
                            },
                            exe_path: real_path.to_string_lossy().to_string(),
                            pid: *pid,
                            promoted,
                            icon_url,
                        },
                    );
                }
            }
        }
    }

    // 2. Supplement with well-known running tray apps (Windows 10 & newly launched apps)
    let mut seen_leaves: HashSet<String> = found
        .values()
        .filter_map(|t| {
            Path::new(&t.exe_path)
                .file_name()
                .map(|s| s.to_string_lossy().to_lowercase())
        })
        .collect();

    for (leaf, (pid, real_path)) in &running_by_leaf {
        if seen_leaves.contains(leaf) {
            continue;
        }
        if let Some(label) = known_tray_fallback_label(leaf) {
            seen_leaves.insert(leaf.clone());
            let icon_url = extract_and_cache_icon(real_path);
            let key = real_path.to_string_lossy().to_lowercase();
            found.insert(
                key,
                SystemTrayApp {
                    id: format!("tray:{}", leaf),
                    name: label.to_string(),
                    tooltip: label.to_string(),
                    exe_path: real_path.to_string_lossy().to_string(),
                    pid: *pid,
                    promoted: false,
                    icon_url,
                },
            );
        }
    }

    let mut list: Vec<SystemTrayApp> = found.into_values().collect();
    list.sort_by(|a, b| {
        b.promoted
            .cmp(&a.promoted)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    list.truncate(28);
    {
        let cache = TRAY_CACHE.get_or_init(|| Mutex::new((0, Vec::new())));
        let mut guard = cache.lock();
        *guard = (now_ms(), list.clone());
    }
    list
}

/// Restores & brings a tray application window to the foreground across ALL processes sharing the
/// same exe (including multi-process Electron/WeChat/Epoint apps and hidden tray windows),
/// avoiding accidental duplicate launches!
pub fn activate_tray_app(pid: u32, exe_path: &str) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        if crate::win32_desktop::focus_app_by_pid_or_exe(pid, exe_path, "") {
            return Ok(());
        }
    }
    // Only fall back to invoking exe when no visible/hidden main HWND existed (e.g. pure single-instance
    // tray apps like WeChat/WXWork/QQ/Epoint that signal their running instance to reopen via launcher).
    if !exe_path.trim().is_empty() && Path::new(exe_path).exists() {
        return shell_open(exe_path, false);
    }
    Ok(())
}

/// Opens native Windows System Tray / Quick Settings / Notification Center cleanly,
/// temporarily peeking the native taskbar even when DeskGoat has set taskbarMode = "hide".
pub fn trigger_windows_system_panel(panel: &str) -> Result<(), String> {
    match panel {
        "tray" => {
            peek_native_taskbar_temporarily();
            std::thread::sleep(std::time::Duration::from_millis(120));
            // Win+B focuses the Windows System Tray chevron cleanly after taskbar unblocks
            send_win_chord(b'B');
            Ok(())
        }
        "quick_settings" => {
            // Win+A opens Windows 11 Quick Settings (Wi-Fi, Bluetooth, Volume, Brightness)
            send_win_chord(b'A');
            Ok(())
        }
        "notifications" => {
            // Win+N opens Windows 11 Notification Center
            send_win_chord(b'N');
            Ok(())
        }
        "sound" => shell_open("ms-settings:sound", false),
        "network" => shell_open("ms-settings:network", false),
        "this_pc" => shell_open("shell:MyComputerFolder", false),
        "recycle_bin" => shell_open("shell:RecycleBinFolder", false),
        _ => Ok(()),
    }
}
