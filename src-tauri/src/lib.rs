mod ai_client;
mod classifier;
mod cli;
mod cli_agents;
mod clipboard;
mod commands;
mod db;
mod hardware_control;
mod icons;
mod im_notify;
mod ipc_bridge;
mod mcp_server;
mod media_protocol;
mod models;
mod monitor;
mod picoclaw_agent;
mod search;
mod state;
mod tool_cli;
mod tray_bridge;
mod updater;
mod watcher;
mod win32_desktop;

pub fn run_cli_main(args: &[String]) -> i32 {
    cli::run_cli(args)
}

use state::AppState;
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, RunEvent,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, ShortcutState};

fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    let toggle_native = MenuItem::with_id(
        app,
        "tray_native_toggle",
        "🪟 切换 原生 Windows / DeskGoat 桌面 (Alt+Shift+W)",
        true,
        None::<&str>,
    )?;
    let open_pet = MenuItem::with_id(app, "tray_pet", "🐾 唤醒 AI 桌面宠物对话 (Alt+P)", true, None::<&str>)?;
    let open_memo = MenuItem::with_id(app, "tray_memo", "📝 随心记闪念记录 (Alt+M)", true, None::<&str>)?;
    let open_picoclaw = MenuItem::with_id(app, "tray_picoclaw", "🦞 工具 CLI 卡片与小龙虾自动化", true, None::<&str>)?;
    let open_search = MenuItem::with_id(app, "tray_search", "🔍 快速搜索 (Alt+Space)", true, None::<&str>)?;
    let open_ai = MenuItem::with_id(app, "tray_ai", "✨ AI 创意卡片工坊", true, None::<&str>)?;
    let organize = MenuItem::with_id(app, "tray_organize", "🗂️ 一键智能整理桌面", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let toggle_mode = MenuItem::with_id(app, "tray_toggle_mode", "🖥️ 切换 桌面置底 / 窗口预览模式", true, None::<&str>)?;
    let toggle_dock = MenuItem::with_id(app, "tray_toggle_dock", "🎯 显示 / 隐藏 Dock 栏", true, None::<&str>)?;
    let toggle_taskbar = MenuItem::with_id(app, "tray_toggle_taskbar", "📌 深度阻断 / 恢复 Windows 任务栏", true, None::<&str>)?;
    let restore_icons = MenuItem::with_id(app, "tray_restore_icons", "♻️ 还原原生桌面图标", true, None::<&str>)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let backup_now = MenuItem::with_id(app, "tray_backup", "💾 立即创建本地备份快照", true, None::<&str>)?;
    let open_settings = MenuItem::with_id(app, "tray_settings", "⚙️ 设置与备份中心", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "tray_quit", "🚪 退出 DeskGoat", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &toggle_native,
            &open_pet,
            &open_memo,
            &open_picoclaw,
            &open_search,
            &open_ai,
            &organize,
            &sep1,
            &toggle_mode,
            &toggle_dock,
            &toggle_taskbar,
            &restore_icons,
            &sep2,
            &backup_now,
            &open_settings,
            &quit,
        ],
    )?;

    let icon = app.default_window_icon().cloned();
    let mut builder = TrayIconBuilder::with_id("deskgoat-tray")
        .menu(&menu)
        .tooltip("DeskGoat 极致桌面助手");
    if let Some(ic) = icon {
        builder = builder.icon(ic);
    }

    builder
        .on_menu_event(|app_handle, event| match event.id.as_ref() {
            "tray_native_toggle" => {
                commands::toggle_native_windows_mode(app_handle.clone());
            }
            "tray_pet" => {
                commands::trigger_desktop_action(app_handle.clone(), "open_pet_chat".to_string());
            }
            "tray_memo" => {
                commands::trigger_desktop_action(app_handle.clone(), "open_quick_memo".to_string());
            }
            "tray_picoclaw" => {
                commands::trigger_desktop_action(app_handle.clone(), "open_picoclaw_hub".to_string());
            }
            "tray_search" => {
                commands::toggle_search_window_sync(app_handle.clone());
            }
            "tray_ai" => {
                commands::trigger_desktop_action(app_handle.clone(), "open_ai_studio".to_string());
            }
            "tray_organize" => {
                commands::trigger_desktop_action(app_handle.clone(), "auto_organize".to_string());
            }
            "tray_toggle_mode" => {
                let state = app_handle.state::<AppState>();
                let mut settings = state.settings.read().clone();
                settings.desktop_mode = if settings.desktop_mode == "desktop" {
                    "windowed".to_string()
                } else {
                    "desktop".to_string()
                };
                let _ = commands::save_settings(app_handle.clone(), state, settings);
            }
            "tray_toggle_dock" => {
                let state = app_handle.state::<AppState>();
                let mut settings = state.settings.read().clone();
                settings.dock_visible = !settings.dock_visible;
                let _ = commands::save_settings(app_handle.clone(), state, settings);
            }
            "tray_toggle_taskbar" => {
                let state = app_handle.state::<AppState>();
                let mut settings = state.settings.read().clone();
                settings.taskbar_mode = if settings.taskbar_mode == "show" {
                    "block".to_string()
                } else {
                    "show".to_string()
                };
                let _ = commands::save_settings(app_handle.clone(), state, settings);
            }
            "tray_restore_icons" => {
                win32_desktop::set_native_desktop_icons_visible(true);
                let state = app_handle.state::<AppState>();
                let mut settings = state.settings.read().clone();
                settings.hide_native_icons = false;
                let _ = commands::save_settings(app_handle.clone(), state, settings);
            }
            "tray_backup" => {
                let state = app_handle.state::<AppState>();
                let db = state.db.lock();
                let _ = db.create_snapshot("tray");
                let _ = app_handle.emit("toast-message", "已创建本地备份快照");
            }
            "tray_settings" => {
                commands::trigger_desktop_action(app_handle.clone(), "open_settings".to_string());
            }
            "tray_quit" => {
                commands::graceful_exit(app_handle.clone());
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                if win32_desktop::is_native_standby() {
                    commands::restore_deskgoat_mode(tray.app_handle().clone());
                } else {
                    commands::toggle_search_window_sync(tray.app_handle().clone());
                }
            }
        })
        .build(app)?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Fast-path lightweight kernel watchdog (--taskbar-guard <pid> <orig_state>):
    // Runs BEFORE Tauri/WebView2 initializes (~1.2 MB RAM, 0.00% CPU) and unconditionally restores
    // the Windows native taskbar even if DeskGoat is force-killed via Task Manager!
    let args: Vec<String> = std::env::args().collect();
    if args.len() >= 4 && args[1] == "--taskbar-guard" {
        if let (Ok(parent_pid), Ok(orig_tb_state)) =
            (args[2].parse::<u32>(), args[3].parse::<isize>())
        {
            win32_desktop::run_taskbar_restore_guard(parent_pid, orig_tb_state);
            return;
        }
    }
    // Fast-path lightweight atomic self-updater (--apply-update <parent_pid> <target_exe> <staged_exe>)
    if args.len() >= 5 && args[1] == "--apply-update" {
        if let Ok(parent_pid) = args[2].parse::<u32>() {
            updater::run_self_replace_helper(
                parent_pid,
                std::path::Path::new(&args[3]),
                std::path::Path::new(&args[4]),
            );
            return;
        }
    }
    // Fast-path MCP JSON-RPC stdio server (`DeskGoat.exe --mcp`, zero GUI/WebView2 overhead!)
    if args.len() >= 2 && args[1] == "--mcp" {
        mcp_server::run_mcp_stdio();
        return;
    }
    // Fast-path native CLI (`DeskGoat.exe --cli <cmd> ...`, zero GUI/WebView2 overhead!)
    if args.len() >= 2 && args[1] == "--cli" {
        let code = cli::run_cli(&args[2..]);
        std::process::exit(code);
    }

    // Lean WebView2 runtime defaults (disables unused Edge PDF/SmartScreen/telemetry subsystems
    // inside DeskGoat's embedded WebView2 to trim RAM without touching rendering quality!)
    if std::env::var_os("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").is_none() {
        std::env::set_var(
            "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
            "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,msEdgeTelemetry,Translate --renderer-process-limit=2",
        );
    }

    // Panic safety net: always restore Windows taskbar & native desktop icons if an unexpected panic occurs
    let prev_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        win32_desktop::restore_native_desktop_icons_if_hidden();
        win32_desktop::restore_taskbar_if_modified();
        prev_hook(info);
    }));

    let app_state = AppState::initialize().expect("Failed to initialize DeskGoat state");

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_single_instance::init(|app_handle, _args, _cwd| {
            // Focus Spotlight search when a second instance is triggered
            commands::toggle_search_window_sync(app_handle.clone());
        }))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app_handle, shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        if shortcut.key == Code::KeyT {
                            win32_desktop::toggle_native_taskbar_peek();
                        } else if shortcut.key == Code::KeyV {
                            commands::open_spotlight_with_query(
                                app_handle.clone(),
                                Some("cb ".to_string()),
                            );
                        } else if shortcut.key == Code::KeyW {
                            commands::toggle_native_windows_mode(app_handle.clone());
                        } else if shortcut.key == Code::KeyP {
                            commands::trigger_desktop_action(
                                app_handle.clone(),
                                "open_pet_chat".to_string(),
                            );
                        } else if shortcut.key == Code::KeyM {
                            commands::trigger_desktop_action(
                                app_handle.clone(),
                                "open_quick_memo".to_string(),
                            );
                        } else {
                            commands::toggle_search_window_sync(app_handle.clone());
                        }
                    }
                })
                .build(),
        )
        .register_uri_scheme_protocol("dgmedia", |_ctx, req| {
            media_protocol::handle_dgmedia_request(req)
        })
        .register_uri_scheme_protocol("dgicon", |_ctx, req| {
            media_protocol::handle_dgicon_request(req)
        })
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            commands::get_workspace_state,
            commands::save_settings,
            commands::upsert_widget,
            commands::delete_widget,
            commands::save_fence_items,
            commands::scan_desktop_items,
            commands::scan_folder_portal,
            commands::inspect_single_file,
            commands::launch_target,
            commands::activate_or_launch_dock_app,
            commands::quit_deskgoat,
            commands::get_bridge_info,
            commands::open_safe_url,
            commands::reveal_in_explorer,
            commands::upsert_todo,
            commands::delete_todo,
            commands::upsert_calendar_event,
            commands::delete_calendar_event,
            commands::save_dock_items,
            commands::upsert_ai_card,
            commands::delete_ai_card,
            commands::set_card_kv,
            commands::ai_generate_card,
            commands::search_spotlight,
            commands::get_system_telemetry,
            commands::toggle_search_window,
            commands::hide_search_window,
            commands::trigger_desktop_action,
            commands::create_local_snapshot,
            commands::list_local_snapshots,
            commands::export_backup_to_file,
            commands::import_backup_from_file,
            commands::get_data_directory,
            commands::set_native_desktop_icons,
            commands::get_work_area,
            commands::upsert_layout_preset,
            commands::delete_layout_preset,
            commands::replace_all_widgets,
            commands::get_system_special_icons,
            commands::list_system_tray_apps,
            commands::activate_system_tray_app,
            commands::trigger_windows_system_panel,
            commands::list_running_windows,
            commands::toggle_running_window,
            commands::minimize_running_window,
            commands::close_running_window,
            commands::get_audio_state,
            commands::set_master_volume,
            commands::set_master_mute,
            commands::send_media_key,
            commands::run_power_action,
            commands::open_in_terminal,
            commands::list_clipboard_history,
            commands::copy_clipboard_text,
            commands::toggle_clipboard_pin,
            commands::delete_clipboard_item,
            commands::clear_clipboard_history,
            commands::get_standby_state,
            commands::enter_native_windows_mode,
            commands::restore_deskgoat_mode,
            commands::toggle_native_windows_mode,
            commands::get_windows_account_info,
            commands::list_ai_pets,
            commands::upsert_ai_pet,
            commands::delete_ai_pet,
            commands::list_pet_messages,
            commands::save_pet_message,
            commands::clear_pet_messages,
            commands::ai_generate_pet,
            commands::ai_pet_chat,
            commands::list_unread_alerts,
            commands::clear_app_unread,
            commands::clear_all_unread_alerts,
            commands::set_dock_menu_expanded,
            commands::trigger_demo_unread_alert,
            commands::get_update_cohort,
            commands::check_for_updates,
            commands::download_and_apply_update,
            commands::list_memos,
            commands::upsert_memo,
            commands::delete_memo,
            commands::list_dev_projects,
            commands::upsert_dev_project,
            commands::delete_dev_project,
            commands::inspect_dev_projects,
            commands::preview_organize_folder,
            commands::apply_organize_folder,
            commands::undo_agent_action,
            commands::run_project_ops,
            commands::list_agent_logs,
            commands::detect_external_cli_tools,
            commands::run_external_cli_prompt,
            commands::launch_external_cli_terminal,
            commands::register_deskgoat_mcp_in_agy,
            commands::list_tool_clis,
            commands::upsert_custom_tool_cli,
            commands::delete_custom_tool_cli,
            commands::run_tool_cli_action,
            commands::list_cli_tool_cards,
            commands::upsert_cli_tool_card,
            commands::delete_cli_tool_card,
            commands::generate_cli_tool_card,
            commands::list_cli_automations,
            commands::upsert_cli_automation,
            commands::delete_cli_automation,
            commands::run_cli_automation,
            commands::trim_app_memory,
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            let settings = app.state::<AppState>().settings.read().clone();

            // 0. Apply Windows Taskbar Auto-Hide / Hide BEFORE positioning Desktop & Dock
            if settings.taskbar_mode != "show" {
                win32_desktop::apply_taskbar_mode(&settings.taskbar_mode);
            }

            // 1. Configure Desktop Canvas window (show first so tao doesn't overwrite our Win32 ExStyle)
            if let Some(desktop_win) = app.get_webview_window("desktop") {
                let _ = desktop_win.show();
                #[cfg(target_os = "windows")]
                if let Ok(hwnd) = desktop_win.hwnd() {
                    let raw = hwnd.0 as isize;
                    win32_desktop::register_window_hwnd("desktop", raw);
                    if settings.desktop_mode == "desktop" {
                        win32_desktop::apply_desktop_embedded_mode(raw);
                    } else {
                        win32_desktop::apply_windowed_mode(raw);
                    }
                }
            }

            // 2. Configure Floating Spring Dock window (adaptive wide HiDPI logical 1860 x 134)
            if let Some(dock_win) = app.get_webview_window("dock") {
                #[cfg(target_os = "windows")]
                if let Ok(hwnd) = dock_win.hwnd() {
                    win32_desktop::position_dock_window(
                        hwnd.0 as isize,
                        &settings.dock_position,
                        win32_desktop::DOCK_LOGICAL_WIDTH,
                        win32_desktop::DOCK_COMPACT_HEIGHT,
                    );
                }
                if settings.dock_visible
                    && (!settings.dock_auto_hide || !win32_desktop::is_dock_occluded_by_app())
                {
                    win32_desktop::show_dock_no_activate();
                } else {
                    win32_desktop::hide_dock_native();
                }
            }

            // 3. Configure Spotlight Quick Search window (HiDPI logical 680 x 490)
            if let Some(search_win) = app.get_webview_window("search") {
                #[cfg(target_os = "windows")]
                if let Ok(hwnd) = search_win.hwnd() {
                    win32_desktop::position_search_window(hwnd.0 as isize, 680, 490);
                }
                let search_clone = search_win.clone();
                search_win.on_window_event(move |ev| {
                    if let tauri::WindowEvent::Focused(false) = ev {
                        if !commands::should_ignore_spotlight_blur() {
                            let _ = search_clone.hide();
                        }
                    }
                });
            }

            // 4. Optional hide native Explorer desktop icons if user opted in
            if settings.hide_native_icons {
                let _ = win32_desktop::set_native_desktop_icons_visible(false);
            }

            // 5. Register Global Shortcuts:
            //    Alt+Space (Spotlight), Alt+T (Taskbar Peek), Alt+V (Clipboard),
            //    Alt+Shift+W (Native Windows <-> DeskGoat smooth toggle), Alt+P (AI Desktop Pet Chat)
            let shortcut = if settings.search_shortcut.trim().is_empty() {
                "Alt+Space"
            } else {
                settings.search_shortcut.as_str()
            };
            let _ = app.global_shortcut().register(shortcut);
            let _ = app.global_shortcut().register("Alt+T");
            let _ = app.global_shortcut().register("Alt+V");
            let _ = app.global_shortcut().register("Alt+Shift+W");
            let _ = app.global_shortcut().register("Alt+P");
            let _ = app.global_shortcut().register("Alt+M");

            // 6. Setup System Tray
            let _ = setup_tray(app);

            // 7. Start Native Desktop FS Watcher, Clipboard History Listener, Shell Flash IM Listener,
            //    Loopback CLI/MCP IPC Bridge, Telemetry Monitor, and Indexer
            watcher::start_desktop_watcher(handle.clone());
            clipboard::start_clipboard_listener(handle.clone());
            im_notify::start_shell_flash_listener(handle.clone());
            ipc_bridge::start_ipc_bridge(handle.clone());
            monitor::start_telemetry_monitor(handle.clone());
            {
                let idx_handle = handle.clone();
                std::thread::Builder::new()
                    .name("deskgoat-indexer".to_string())
                    .spawn(move || {
                        let mut engine = search::SearchEngine::new();
                        let entries = engine.rebuild_index();
                        let state = idx_handle.state::<AppState>();
                        *state.search.write() = engine;
                        *state.desktop_entries.write() = entries;
                        let _ = idx_handle.emit("desktop-index-ready", ());
                    })
                    .ok();
            }

            // 8. Automatic startup backup snapshot if enabled
            if settings.auto_backup {
                let state = app.state::<AppState>();
                let db = state.db.lock();
                if db.list_snapshots().is_empty() {
                    let _ = db.create_snapshot("auto");
                }
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Error while building DeskGoat application");

    app.run(|_app_handle, event| {
        if let RunEvent::Exit | RunEvent::ExitRequested { .. } = event {
            // Always guarantee native Explorer desktop icons, Windows Taskbar & bridge file clean up on exit!
            ipc_bridge::cleanup_bridge_file();
            win32_desktop::cleanup_desktop_for_exit();
        }
    });
}
