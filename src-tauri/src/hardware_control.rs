//! Native Windows Core Audio Master Volume, Media Transport, Power Controls & Developer Terminal Bridge.
//!
//! Uses official Win32 COM Core Audio (`IMMDeviceEnumerator` + `IAudioEndpointVolume`) for zero-latency
//! real system volume & mute control, `SendInput` for media keys, and `LockWorkStation` / `SC_MONITORPOWER`
//! for macOS-style Control Center session actions.

use crate::models::{AudioState, WindowsAccountInfo};

pub fn get_windows_account_info() -> WindowsAccountInfo {
    let username = std::env::var("USERNAME")
        .or_else(|_| std::env::var("USER"))
        .unwrap_or_else(|_| "Windows 用户".to_string());
    let computer_name = std::env::var("COMPUTERNAME")
        .unwrap_or_else(|_| "Local PC".to_string());
    let domain = std::env::var("USERDOMAIN").unwrap_or_default();
    let os_name = sysinfo::System::long_os_version()
        .unwrap_or_else(|| "Windows 11".to_string());
    WindowsAccountInfo {
        username,
        computer_name,
        domain,
        os_name,
        uptime_secs: sysinfo::System::uptime(),
    }
}

#[cfg(target_os = "windows")]
mod win_hw {
    use super::*;
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::ptr::null_mut;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{eConsole, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::System::Shutdown::LockWorkStation;
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, VIRTUAL_KEY,
        VK_MEDIA_NEXT_TRACK, VK_MEDIA_PLAY_PAUSE, VK_MEDIA_PREV_TRACK,
    };
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::{
        PostMessageW, HWND_BROADCAST, SC_MONITORPOWER, SW_SHOWNORMAL, WM_SYSCOMMAND,
    };

    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect()
    }

    unsafe fn with_default_endpoint_volume<F, R>(f: F) -> Option<R>
    where
        F: FnOnce(&IAudioEndpointVolume) -> Option<R>,
    {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        let device = enumerator.GetDefaultAudioEndpoint(eRender, eConsole).ok()?;
        let vol: IAudioEndpointVolume = device.Activate(CLSCTX_ALL, None).ok()?;
        f(&vol)
    }

    pub fn get_audio_state() -> AudioState {
        unsafe {
            with_default_endpoint_volume(|vol| {
                let scalar = vol.GetMasterVolumeLevelScalar().ok()?;
                let muted = vol.GetMute().ok()?.as_bool();
                Some(AudioState {
                    volume: (scalar.clamp(0.0, 1.0) * 100.0).round() as u8,
                    muted,
                    available: true,
                })
            })
            .unwrap_or(AudioState {
                volume: 50,
                muted: false,
                available: false,
            })
        }
    }

    pub fn set_master_volume(volume_pct: u8) -> AudioState {
        let clamped = (volume_pct.min(100) as f32) / 100.0;
        unsafe {
            let _ = with_default_endpoint_volume(|vol| {
                let _ = vol.SetMasterVolumeLevelScalar(clamped, std::ptr::null());
                if volume_pct > 0 {
                    let _ = vol.SetMute(false, std::ptr::null());
                }
                Some(())
            });
        }
        get_audio_state()
    }

    pub fn set_master_mute(muted: bool) -> AudioState {
        unsafe {
            let _ = with_default_endpoint_volume(|vol| {
                let _ = vol.SetMute(muted, std::ptr::null());
                Some(())
            });
        }
        get_audio_state()
    }

    pub fn send_media_key(action: &str) {
        let vk = match action {
            "prev" => VK_MEDIA_PREV_TRACK,
            "next" => VK_MEDIA_NEXT_TRACK,
            _ => VK_MEDIA_PLAY_PAUSE,
        };
        unsafe {
            let make = |k: VIRTUAL_KEY, up: bool| INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: k,
                        dwFlags: if up {
                            KEYEVENTF_KEYUP
                        } else {
                            Default::default()
                        },
                        ..Default::default()
                    },
                },
            };
            let inputs = [make(vk, false), make(vk, true)];
            let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
        }
    }

    pub fn run_power_action(action: &str) -> Result<(), String> {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;

        unsafe {
            match action {
                "lock" => {
                    LockWorkStation().map_err(|e| format!("锁屏失败: {e}"))?;
                    Ok(())
                }
                "sleep_display" => {
                    // Turn off display cleanly without putting PC into deep suspend
                    let _ = PostMessageW(
                        HWND_BROADCAST,
                        WM_SYSCOMMAND,
                        WPARAM(SC_MONITORPOWER as usize),
                        LPARAM(2),
                    );
                    Ok(())
                }
                "sleep_pc" => {
                    // Use native Win32 PowrProf SetSuspendState(FALSE, FALSE, FALSE) via rundll32
                    std::process::Command::new("rundll32.exe")
                        .args(["powrprof.dll,SetSuspendState", "0,1,0"])
                        .creation_flags(CREATE_NO_WINDOW)
                        .spawn()
                        .map_err(|e| format!("进入睡眠失败: {e}"))?;
                    Ok(())
                }
                "signout" => {
                    // Always restore Windows taskbar & desktop icons cleanly before signing out!
                    crate::win32_desktop::restore_native_desktop_icons_if_hidden();
                    crate::win32_desktop::restore_taskbar_if_modified();
                    std::process::Command::new("shutdown.exe")
                        .args(["/l"])
                        .creation_flags(CREATE_NO_WINDOW)
                        .spawn()
                        .map_err(|e| format!("注销当前账号失败: {e}"))?;
                    Ok(())
                }
                "restart" => {
                    crate::win32_desktop::restore_native_desktop_icons_if_hidden();
                    crate::win32_desktop::restore_taskbar_if_modified();
                    std::process::Command::new("shutdown.exe")
                        .args(["/r", "/t", "0"])
                        .creation_flags(CREATE_NO_WINDOW)
                        .spawn()
                        .map_err(|e| format!("重启电脑失败: {e}"))?;
                    Ok(())
                }
                "shutdown" => {
                    crate::win32_desktop::restore_native_desktop_icons_if_hidden();
                    crate::win32_desktop::restore_taskbar_if_modified();
                    std::process::Command::new("shutdown.exe")
                        .args(["/s", "/t", "0"])
                        .creation_flags(CREATE_NO_WINDOW)
                        .spawn()
                        .map_err(|e| format!("关机失败: {e}"))?;
                    Ok(())
                }
                "taskmgr" => crate::win32_desktop::shell_open("taskmgr.exe", false),
                "settings" => crate::win32_desktop::shell_open("ms-settings:", false),
                "control" => crate::win32_desktop::shell_open("control.exe", false),
                "screenshot" => crate::win32_desktop::shell_open("ms-screenclip:", false),
                "calc" => crate::win32_desktop::shell_open("calc.exe", false),
                "devmgmt" => crate::win32_desktop::shell_open("devmgmt.msc", false),
                "services" => crate::win32_desktop::shell_open("services.msc", false),
                "this_pc" => crate::win32_desktop::shell_open("shell:MyComputerFolder", false),
                "recycle_bin" => crate::win32_desktop::shell_open("shell:RecycleBinFolder", false),
                "terminal" => {
                    let home = dirs::home_dir()
                        .map(|p| p.to_string_lossy().to_string())
                        .unwrap_or_else(|| "C:\\".to_string());
                    open_in_terminal(&home)
                }
                _ => Ok(()),
            }
        }
    }

    pub fn open_in_terminal(dir_path: &str) -> Result<(), String> {
        let trimmed = dir_path.trim();
        if trimmed.is_empty() {
            return Err("目录路径为空".to_string());
        }
        // Prefer Windows Terminal (`wt.exe -d "<path>"`), cleanly falling back to `cmd.exe`
        let verb_w = to_wide("open");
        let wt_w = to_wide("wt.exe");
        let wt_args = format!("-d \"{}\"", trimmed);
        let wt_args_w = to_wide(&wt_args);
        unsafe {
            let res = ShellExecuteW(
                HWND(null_mut()),
                PCWSTR(verb_w.as_ptr()),
                PCWSTR(wt_w.as_ptr()),
                PCWSTR(wt_args_w.as_ptr()),
                PCWSTR::null(),
                SW_SHOWNORMAL,
            );
            if (res.0 as isize) > 32 {
                return Ok(());
            }
            let cmd_w = to_wide("cmd.exe");
            let dir_w = to_wide(trimmed);
            let res2 = ShellExecuteW(
                HWND(null_mut()),
                PCWSTR(verb_w.as_ptr()),
                PCWSTR(cmd_w.as_ptr()),
                PCWSTR::null(),
                PCWSTR(dir_w.as_ptr()),
                SW_SHOWNORMAL,
            );
            if (res2.0 as isize) <= 32 {
                return Err(format!("无法在目录打开终端: {}", trimmed));
            }
        }
        Ok(())
    }
}

#[cfg(target_os = "windows")]
pub use win_hw::*;

#[cfg(not(target_os = "windows"))]
pub fn get_audio_state() -> AudioState {
    AudioState {
        volume: 50,
        muted: false,
        available: false,
    }
}
#[cfg(not(target_os = "windows"))]
pub fn set_master_volume(_volume_pct: u8) -> AudioState {
    get_audio_state()
}
#[cfg(not(target_os = "windows"))]
pub fn set_master_mute(_muted: bool) -> AudioState {
    get_audio_state()
}
#[cfg(not(target_os = "windows"))]
pub fn send_media_key(_action: &str) {}
#[cfg(not(target_os = "windows"))]
pub fn run_power_action(_action: &str) -> Result<(), String> {
    Ok(())
}
#[cfg(not(target_os = "windows"))]
pub fn open_in_terminal(_dir_path: &str) -> Result<(), String> {
    Ok(())
}
