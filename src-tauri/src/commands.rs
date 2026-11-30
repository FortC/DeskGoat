use crate::ai_client::{chat_with_pet, generate_ai_card, generate_ai_pet};
use crate::icons::{build_entry_from_path, scan_directory_entries};
use crate::models::{
    AiCard, AiGenerateRequest, AiGeneratedDraft, AiPet, AiPetDraft, AiPetGenerateRequest,
    AppSettings, BackupSnapshotInfo, CalendarEvent, DesktopEntry, DockItem, FenceItemLink,
    FullWorkspaceState, LayoutPreset, PetChatMessage, PetChatRequest, SearchResultItem,
    SystemTelemetry, TodoItem, WidgetRecord, WindowsAccountInfo,
};
use crate::state::AppState;
use crate::win32_desktop;
use std::fs;
use std::path::Path;
use tauri::{AppHandle, Emitter, Manager, State};

#[tauri::command]
pub fn get_workspace_state(state: State<'_, AppState>) -> FullWorkspaceState {
    let db = state.db.lock();
    let mut full = db.export_full_state();
    full.settings.auto_start = win32_desktop::is_autostart_enabled();

    // Auto-upgrade any legacy 32px cached icon URLs to crisp 128x128 Retina HD icons seamlessly!
    let mut dock_upgraded = false;
    for item in &mut full.dock_items {
        if !crate::icons::is_hd_icon_url(&item.icon_url) {
            let p = Path::new(&item.target);
            if p.exists() {
                if let Some(hd_url) = crate::icons::extract_and_cache_icon(p) {
                    item.icon_url = Some(hd_url);
                    dock_upgraded = true;
                }
            }
        }
    }
    if dock_upgraded {
        let _ = db.save_dock_items_bulk(&full.dock_items);
    }

    let mut fence_upgraded = false;
    for item in &mut full.fence_items {
        if !crate::icons::is_hd_icon_url(&item.icon_url) {
            let p = Path::new(&item.target);
            if p.exists() {
                if let Some(hd_url) = crate::icons::extract_and_cache_icon(p) {
                    item.icon_url = Some(hd_url);
                    fence_upgraded = true;
                }
            }
        }
    }
    if fence_upgraded {
        let _ = db.save_fence_items_bulk(&full.fence_items);
    }

    full
}

#[tauri::command]
pub fn save_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    settings: AppSettings,
) -> Result<(), String> {
    let prev = state.settings.read().clone();

    // 1. Sync Windows Registry Auto-Start
    if settings.auto_start != prev.auto_start {
        win32_desktop::set_autostart(settings.auto_start)?;
    }

    // 2. Sync Native Windows Bottom Taskbar Auto-Hide / Hide / Show
    if settings.taskbar_mode != prev.taskbar_mode {
        win32_desktop::apply_taskbar_mode(&settings.taskbar_mode);
        // Re-align desktop canvas cleanly to full monitor bounds after taskbar transition
        if settings.desktop_mode == "desktop" {
            if let Some(win) = app.get_webview_window("desktop") {
                #[cfg(target_os = "windows")]
                if let Ok(hwnd) = win.hwnd() {
                    win32_desktop::apply_desktop_embedded_mode(hwnd.0 as isize);
                }
            }
        }
    }

    // 3. Sync Native Windows Explorer Desktop Icon Visibility
    if settings.hide_native_icons != prev.hide_native_icons {
        let _ = win32_desktop::set_native_desktop_icons_visible(!settings.hide_native_icons);
    }

    // 4. Apply Desktop vs Windowed Mode
    if settings.desktop_mode != prev.desktop_mode {
        if let Some(win) = app.get_webview_window("desktop") {
            #[cfg(target_os = "windows")]
            if let Ok(hwnd) = win.hwnd() {
                if settings.desktop_mode == "desktop" {
                    win32_desktop::apply_desktop_embedded_mode(hwnd.0 as isize);
                } else {
                    win32_desktop::apply_windowed_mode(hwnd.0 as isize);
                }
            }
        }
    }

    // 5. Sync Dock Window visibility & edge position
    if let Some(dock) = app.get_webview_window("dock") {
        if settings.dock_visible {
            #[cfg(target_os = "windows")]
            if let Ok(hwnd) = dock.hwnd() {
                win32_desktop::position_dock_window(
                    hwnd.0 as isize,
                    &settings.dock_position,
                    win32_desktop::DOCK_LOGICAL_WIDTH,
                    win32_desktop::DOCK_COMPACT_HEIGHT,
                );
            }
            if !settings.dock_auto_hide || !win32_desktop::is_dock_occluded_by_app() {
                win32_desktop::show_dock_no_activate();
            } else {
                win32_desktop::hide_dock_native();
            }
        } else {
            win32_desktop::hide_dock_native();
        }
    }

    {
        let db = state.db.lock();
        db.save_settings(&settings)?;
    }
    *state.settings.write() = settings.clone();

    let _ = app.emit("settings-updated", &settings);
    Ok(())
}

#[tauri::command]
pub fn upsert_widget(
    app: AppHandle,
    state: State<'_, AppState>,
    widget: WidgetRecord,
) -> Result<(), String> {
    let db = state.db.lock();
    db.upsert_widget(&widget)?;
    let _ = app.emit("workspace-mutated", "widget");
    Ok(())
}

#[tauri::command]
pub fn delete_widget(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), String> {
    let db = state.db.lock();
    db.delete_widget(&id)?;
    let _ = app.emit("workspace-mutated", "widget");
    Ok(())
}

#[tauri::command]
pub fn save_fence_items(
    state: State<'_, AppState>,
    items: Vec<FenceItemLink>,
) -> Result<(), String> {
    let db = state.db.lock();
    db.save_fence_items_bulk(&items)
}

#[tauri::command]
pub fn scan_desktop_items(state: State<'_, AppState>) -> Vec<DesktopEntry> {
    let entries = crate::icons::scan_desktop_entries();
    *state.desktop_entries.write() = entries.clone();
    entries
}

#[tauri::command]
pub fn scan_folder_portal(dir_path: String) -> Result<Vec<DesktopEntry>, String> {
    scan_directory_entries(&dir_path)
}

#[tauri::command]
pub fn inspect_single_file(file_path: String) -> Result<DesktopEntry, String> {
    build_entry_from_path(Path::new(&file_path))
        .ok_or_else(|| format!("无法读取文件信息: {file_path}"))
}

#[tauri::command]
pub fn launch_target(target: String, run_as_admin: Option<bool>) -> Result<(), String> {
    let trimmed = target.trim();
    if trimmed.is_empty() {
        return Err("目标路径为空".to_string());
    }
    win32_desktop::shell_open(trimmed, run_as_admin.unwrap_or(false))
}

#[tauri::command]
pub fn open_safe_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    let lower = trimmed.to_lowercase();
    if !(lower.starts_with("https://")
        || lower.starts_with("http://")
        || lower.starts_with("ms-settings:"))
    {
        return Err("仅允许打开安全的 http/https 或系统设置链接".to_string());
    }
    win32_desktop::shell_open(trimmed, false)
}

#[tauri::command]
pub fn reveal_in_explorer(path: String) -> Result<(), String> {
    win32_desktop::reveal_in_explorer(&path)
}

#[tauri::command]
pub fn upsert_todo(
    app: AppHandle,
    state: State<'_, AppState>,
    todo: TodoItem,
) -> Result<(), String> {
    {
        let db = state.db.lock();
        db.upsert_todo(&todo)?;
    }
    let _ = app.emit("todos-updated", ());
    Ok(())
}

#[tauri::command]
pub fn delete_todo(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), String> {
    {
        let db = state.db.lock();
        db.delete_todo(&id)?;
    }
    let _ = app.emit("todos-updated", ());
    Ok(())
}

#[tauri::command]
pub fn upsert_calendar_event(
    state: State<'_, AppState>,
    event: CalendarEvent,
) -> Result<(), String> {
    let db = state.db.lock();
    db.upsert_calendar_event(&event)
}

#[tauri::command]
pub fn delete_calendar_event(state: State<'_, AppState>, id: String) -> Result<(), String> {
    let db = state.db.lock();
    db.delete_calendar_event(&id)
}

#[tauri::command]
pub fn save_dock_items(
    app: AppHandle,
    state: State<'_, AppState>,
    items: Vec<DockItem>,
) -> Result<(), String> {
    {
        let db = state.db.lock();
        db.save_dock_items_bulk(&items)?;
    }
    let _ = app.emit("dock-items-updated", &items);
    Ok(())
}

#[tauri::command]
pub fn upsert_ai_card(
    app: AppHandle,
    state: State<'_, AppState>,
    card: AiCard,
) -> Result<(), String> {
    {
        let db = state.db.lock();
        db.upsert_ai_card(&card)?;
    }
    let _ = app.emit("ai-cards-updated", ());
    Ok(())
}

#[tauri::command]
pub fn delete_ai_card(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), String> {
    {
        let db = state.db.lock();
        db.delete_ai_card(&id)?;
    }
    let _ = app.emit("ai-cards-updated", ());
    Ok(())
}

#[tauri::command]
pub fn set_card_kv(
    state: State<'_, AppState>,
    card_id: String,
    key: String,
    value: serde_json::Value,
) -> Result<(), String> {
    let db = state.db.lock();
    db.set_card_kv(&card_id, &key, &value)
}

#[tauri::command]
pub async fn ai_generate_card(
    app: AppHandle,
    state: State<'_, AppState>,
    request: AiGenerateRequest,
) -> Result<AiGeneratedDraft, String> {
    let cfg = request
        .provider_override
        .clone()
        .unwrap_or_else(|| state.settings.read().ai.clone());
    generate_ai_card(&app, &cfg, &request).await
}

#[tauri::command]
pub fn search_spotlight(
    state: State<'_, AppState>,
    query: String,
) -> Vec<SearchResultItem> {
    let (todos, cards, clipboard) = {
        let db = state.db.lock();
        (
            db.load_todos(),
            db.load_ai_cards(),
            db.load_clipboard_history(50),
        )
    };
    let running = win32_desktop::list_running_windows();
    let engine = state.search.read();
    engine.query(&query, &todos, &cards, &running, &clipboard)
}

#[tauri::command]
pub fn get_system_telemetry(state: State<'_, AppState>) -> SystemTelemetry {
    state.telemetry.read().clone()
}

pub fn open_spotlight_with_query(app: AppHandle, initial_query: Option<String>) {
    let init_q = initial_query.unwrap_or_default();
    let win = if let Some(existing) = app.get_webview_window("search") {
        existing
    } else {
        let url_str = if init_q.is_empty() {
            "index.html".to_string()
        } else {
            format!("index.html?q={}", urlencoding::encode(&init_q))
        };
        let Ok(created) = tauri::WebviewWindowBuilder::new(
            &app,
            "search",
            tauri::WebviewUrl::App(url_str.into()),
        )
        .title("DeskGoat Spotlight")
        .inner_size(680.0, 500.0)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .center()
        .visible(false)
        .build()
        else {
            return;
        };

        let search_clone = created.clone();
        created.on_window_event(move |ev| {
            if let tauri::WindowEvent::Focused(false) = ev {
                let _ = search_clone.hide();
            }
        });
        created
    };

    #[cfg(target_os = "windows")]
    if let Ok(hwnd) = win.hwnd() {
        win32_desktop::position_search_window(hwnd.0 as isize, 680, 490);
    }
    let _ = win.show();
    let _ = win.set_focus();
    let _ = win.emit("spotlight-opened", init_q);
}

#[tauri::command]
pub fn toggle_search_window(app: AppHandle) {
    if let Some(win) = app.get_webview_window("search") {
        if win.is_visible().unwrap_or(false) {
            let _ = win.hide();
            return;
        }
    }
    open_spotlight_with_query(app, None);
}

#[tauri::command]
pub fn hide_search_window(app: AppHandle) {
    if let Some(win) = app.get_webview_window("search") {
        let _ = win.hide();
    }
}

#[tauri::command]
pub fn trigger_desktop_action(app: AppHandle, action: String) {
    if action == "enter_native_windows" {
        enter_native_windows_mode(app);
        return;
    }
    if win32_desktop::is_native_standby() {
        restore_deskgoat_mode(app.clone());
    }
    // Ensure desktop window is visible & notify it to open modal / perform action
    if let Some(desk) = app.get_webview_window("desktop") {
        let _ = desk.show();
        let _ = desk.emit("desktop-action", action);
    }
}

#[tauri::command]
pub fn get_standby_state() -> bool {
    win32_desktop::is_native_standby()
}

#[tauri::command]
pub fn enter_native_windows_mode(app: AppHandle) {
    if win32_desktop::is_native_standby() {
        return;
    }
    // Trigger smooth GPU CSS exit transition on desktop & dock before hiding HWNDs
    let _ = app.emit("desktop-transition", serde_json::json!({ "phase": "leaving" }));

    let app_clone = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(260));
        win32_desktop::set_native_standby(true);
        win32_desktop::restore_taskbar_if_modified();
        win32_desktop::restore_native_desktop_icons_if_hidden();
        win32_desktop::hide_dock_native();
        win32_desktop::hide_desktop_native();
        if let Some(search_win) = app_clone.get_webview_window("search") {
            let _ = search_win.hide();
        }
        if let Some(tray) = app_clone.tray_by_id("deskgoat-tray") {
            let _ = tray.set_tooltip(Some("DeskGoat（原生 Windows 模式 · 单击恢复桌面）"));
        }
        let _ = app_clone.emit(
            "standby-mode-changed",
            serde_json::json!({ "standby": true }),
        );
    });
}

#[tauri::command]
pub fn restore_deskgoat_mode(app: AppHandle) {
    if !win32_desktop::is_native_standby() {
        if let Some(desk) = app.get_webview_window("desktop") {
            let _ = desk.show();
        }
        return;
    }
    let settings = app.state::<AppState>().settings.read().clone();

    // Stage entering frame (scale down + opacity 0) before compositor reveals window
    let _ = app.emit(
        "desktop-transition",
        serde_json::json!({ "phase": "prepare_enter" }),
    );
    win32_desktop::set_native_standby(false);

    if settings.taskbar_mode != "show" {
        win32_desktop::apply_taskbar_mode(&settings.taskbar_mode);
    }
    if settings.hide_native_icons {
        let _ = win32_desktop::set_native_desktop_icons_visible(false);
    }

    if let Some(desk) = app.get_webview_window("desktop") {
        let _ = desk.show();
        #[cfg(target_os = "windows")]
        if let Ok(hwnd) = desk.hwnd() {
            let raw = hwnd.0 as isize;
            if settings.desktop_mode == "desktop" {
                win32_desktop::apply_desktop_embedded_mode(raw);
            } else {
                win32_desktop::apply_windowed_mode(raw);
            }
        }
    }
    if settings.dock_visible
        && (!settings.dock_auto_hide || !win32_desktop::is_dock_occluded_by_app())
    {
        win32_desktop::show_dock_no_activate();
    }

    if let Some(tray) = app.tray_by_id("deskgoat-tray") {
        let _ = tray.set_tooltip(Some("DeskGoat 极致桌面助手"));
    }

    let app_clone = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(35));
        let _ = app_clone.emit(
            "desktop-transition",
            serde_json::json!({ "phase": "entering" }),
        );
        let _ = app_clone.emit(
            "standby-mode-changed",
            serde_json::json!({ "standby": false }),
        );
        let _ = app_clone.emit("toast-message", "已丝滑切回 DeskGoat 桌面模式");
    });
}

#[tauri::command]
pub fn toggle_native_windows_mode(app: AppHandle) {
    if win32_desktop::is_native_standby() {
        restore_deskgoat_mode(app);
    } else {
        enter_native_windows_mode(app);
    }
}

#[tauri::command]
pub fn get_windows_account_info() -> WindowsAccountInfo {
    crate::hardware_control::get_windows_account_info()
}

#[tauri::command]
pub fn create_local_snapshot(
    state: State<'_, AppState>,
    label: Option<String>,
) -> Result<BackupSnapshotInfo, String> {
    let db = state.db.lock();
    db.create_snapshot(label.as_deref().unwrap_or("manual"))
}

#[tauri::command]
pub fn list_local_snapshots(state: State<'_, AppState>) -> Vec<BackupSnapshotInfo> {
    let db = state.db.lock();
    db.list_snapshots()
}

#[tauri::command]
pub fn export_backup_to_file(
    state: State<'_, AppState>,
    file_path: String,
) -> Result<u64, String> {
    let db = state.db.lock();
    let full = db.export_full_state();
    let json = serde_json::to_string_pretty(&full).map_err(|e| e.to_string())?;
    fs::write(&file_path, json.as_bytes()).map_err(|e| format!("写入备份文件失败: {e}"))?;
    Ok(json.len() as u64)
}

#[tauri::command]
pub fn import_backup_from_file(
    app: AppHandle,
    state: State<'_, AppState>,
    file_path: String,
) -> Result<FullWorkspaceState, String> {
    let content =
        fs::read_to_string(&file_path).map_err(|e| format!("读取备份文件失败: {e}"))?;
    let parsed: FullWorkspaceState =
        serde_json::from_str(&content).map_err(|e| format!("备份文件格式无效: {e}"))?;
    {
        let db = state.db.lock();
        // Safety snapshot before overwrite
        let _ = db.create_snapshot("pre-restore");
        db.import_full_state(&parsed)?;
    }
    *state.settings.write() = parsed.settings.clone();
    let _ = app.emit("full-state-restored", &parsed);
    Ok(parsed)
}

#[tauri::command]
pub fn get_data_directory(state: State<'_, AppState>) -> String {
    let db = state.db.lock();
    db.data_dir.to_string_lossy().to_string()
}

#[tauri::command]
pub fn set_native_desktop_icons(visible: bool) -> bool {
    win32_desktop::set_native_desktop_icons_visible(visible)
}

#[tauri::command]
pub fn get_work_area() -> (i32, i32, i32, i32) {
    win32_desktop::get_primary_work_area()
}

#[tauri::command]
pub fn upsert_layout_preset(
    state: State<'_, AppState>,
    preset: LayoutPreset,
) -> Result<(), String> {
    let db = state.db.lock();
    db.upsert_layout_preset(&preset)
}

#[tauri::command]
pub fn delete_layout_preset(state: State<'_, AppState>, id: String) -> Result<(), String> {
    let db = state.db.lock();
    db.delete_layout_preset(&id)
}

#[tauri::command]
pub fn get_system_special_icons() -> serde_json::Value {
    serde_json::json!({
        "thisPc": crate::icons::extract_shell_special_icon("shell:MyComputerFolder", "this_pc"),
        "recycleBin": crate::icons::extract_shell_special_icon("shell:RecycleBinFolder", "recycle_bin"),
    })
}

#[tauri::command]
pub fn list_system_tray_apps() -> Vec<crate::tray_bridge::SystemTrayApp> {
    crate::tray_bridge::list_running_tray_apps()
}

#[tauri::command]
pub fn activate_system_tray_app(pid: u32, exe_path: String) -> Result<(), String> {
    crate::im_notify::clear_unread_for_key_or_hwnd(Some(&exe_path), None);
    crate::tray_bridge::activate_tray_app(pid, &exe_path)
}

#[tauri::command]
pub fn trigger_windows_system_panel(panel: String) -> Result<(), String> {
    crate::tray_bridge::trigger_windows_system_panel(&panel)
}

#[tauri::command]
pub fn list_running_windows() -> Vec<crate::models::RunningWindowItem> {
    let mut list = win32_desktop::list_running_windows();
    let _ = crate::im_notify::enrich_windows_and_collect_alerts(&mut list);
    list
}

#[tauri::command]
pub fn toggle_running_window(app: AppHandle, hwnd: isize) {
    crate::im_notify::clear_unread_for_key_or_hwnd(None, Some(hwnd));
    win32_desktop::toggle_window_by_hwnd(hwnd);
    let alerts = crate::im_notify::current_unread_alerts();
    let _ = app.emit("im-unread-updated", &alerts);
}

#[tauri::command]
pub fn list_unread_alerts() -> Vec<crate::models::AppUnreadAlert> {
    crate::im_notify::current_unread_alerts()
}

#[tauri::command]
pub fn clear_app_unread(app: AppHandle, app_key: Option<String>, hwnd: Option<isize>) {
    crate::im_notify::clear_unread_for_key_or_hwnd(app_key.as_deref(), hwnd);
    let alerts = crate::im_notify::current_unread_alerts();
    let _ = app.emit("im-unread-updated", &alerts);
}

#[tauri::command]
pub fn clear_all_unread_alerts(app: AppHandle) {
    crate::im_notify::clear_all_unread();
    let _ = app.emit("im-unread-updated", Vec::<crate::models::AppUnreadAlert>::new());
}

#[tauri::command]
pub fn trigger_demo_unread_alert(
    app: AppHandle,
    app_name: String,
    app_key: String,
    exe_path: String,
    hwnd: isize,
    count: u32,
) {
    crate::im_notify::trigger_demo_unread(&app_name, &app_key, &exe_path, hwnd, count);
    let alerts = crate::im_notify::current_unread_alerts();
    let _ = app.emit("im-unread-updated", &alerts);
    let mut wins = win32_desktop::list_running_windows();
    let _ = crate::im_notify::enrich_windows_and_collect_alerts(&mut wins);
    if let Some(dock_win) = app.get_webview_window("dock") {
        let _ = dock_win.emit("dock-running-apps", &wins);
    }
}

#[tauri::command]
pub fn get_update_cohort(app: AppHandle) -> serde_json::Value {
    let (_cid, cohort) = crate::updater::get_or_create_cohort(&app);
    let channel = app.state::<AppState>().settings.read().update_channel.clone();
    serde_json::json!({
        "version": crate::updater::current_app_version(),
        "cohort": cohort,
        "channel": channel,
        "canSelfReplace": crate::updater::can_self_replace_exe(),
        "serverUrl": crate::updater::RELEASE_BASE_URL,
    })
}

#[tauri::command]
pub async fn check_for_updates(
    app: AppHandle,
    channel: Option<String>,
) -> Result<crate::models::UpdateCheckResult, String> {
    crate::updater::check_for_updates(&app, channel).await
}

#[tauri::command]
pub async fn download_and_apply_update(
    app: AppHandle,
    channel: Option<String>,
) -> Result<String, String> {
    crate::updater::download_and_apply_update(&app, channel).await
}

#[tauri::command]
pub fn minimize_running_window(hwnd: isize) {
    win32_desktop::minimize_window_by_hwnd(hwnd);
}

#[tauri::command]
pub fn close_running_window(hwnd: isize) {
    win32_desktop::close_window_by_hwnd(hwnd);
}

#[tauri::command]
pub fn get_audio_state() -> crate::models::AudioState {
    crate::hardware_control::get_audio_state()
}

#[tauri::command]
pub fn set_master_volume(volume: u8) -> crate::models::AudioState {
    crate::hardware_control::set_master_volume(volume)
}

#[tauri::command]
pub fn set_master_mute(muted: bool) -> crate::models::AudioState {
    crate::hardware_control::set_master_mute(muted)
}

#[tauri::command]
pub fn send_media_key(action: String) {
    crate::hardware_control::send_media_key(&action);
}

#[tauri::command]
pub fn run_power_action(action: String) -> Result<(), String> {
    if action == "tray" {
        return crate::tray_bridge::trigger_windows_system_panel("tray");
    }
    crate::hardware_control::run_power_action(&action)
}

#[tauri::command]
pub fn open_in_terminal(dir_path: String) -> Result<(), String> {
    crate::hardware_control::open_in_terminal(&dir_path)
}

#[tauri::command]
pub fn list_clipboard_history(state: State<'_, AppState>) -> Vec<crate::models::ClipboardItem> {
    let db = state.db.lock();
    db.load_clipboard_history(60)
}

#[tauri::command]
pub fn copy_clipboard_text(text: String) -> Result<(), String> {
    crate::clipboard::write_text_to_clipboard(&text)
}

#[tauri::command]
pub fn toggle_clipboard_pin(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<bool, String> {
    let pinned = {
        let db = state.db.lock();
        db.toggle_clipboard_pin(&id)?
    };
    let _ = app.emit("clipboard-updated", ());
    Ok(pinned)
}

#[tauri::command]
pub fn delete_clipboard_item(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), String> {
    {
        let db = state.db.lock();
        db.delete_clipboard_entry(&id)?;
    }
    let _ = app.emit("clipboard-updated", ());
    Ok(())
}

#[tauri::command]
pub fn clear_clipboard_history(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), String> {
    {
        let db = state.db.lock();
        db.clear_unpinned_clipboard()?;
    }
    let _ = app.emit("clipboard-updated", ());
    Ok(())
}

#[tauri::command]
pub fn replace_all_widgets(
    state: State<'_, AppState>,
    widgets: Vec<WidgetRecord>,
) -> Result<(), String> {
    let db = state.db.lock();
    for existing in db.load_widgets() {
        if !widgets.iter().any(|w| w.id == existing.id) {
            // Preserve fence items only for widgets still present; hide or remove neatly
            let _ = db.delete_widget(&existing.id);
        }
    }
    for w in &widgets {
        db.upsert_widget(w)?;
    }
    Ok(())
}

#[tauri::command]
pub fn list_ai_pets(state: State<'_, AppState>) -> Vec<AiPet> {
    let db = state.db.lock();
    db.load_ai_pets()
}

#[tauri::command]
pub fn upsert_ai_pet(
    app: AppHandle,
    state: State<'_, AppState>,
    pet: AiPet,
) -> Result<(), String> {
    let mut sanitized = pet;
    let clean_svg = crate::ai_client::sanitize_pet_svg(&sanitized.svg_markup);
    if !clean_svg.is_empty() {
        sanitized.svg_markup = clean_svg;
    }
    {
        let db = state.db.lock();
        db.upsert_ai_pet(&sanitized)?;
    }
    let _ = app.emit("ai-pets-updated", ());
    Ok(())
}

#[tauri::command]
pub fn delete_ai_pet(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), String> {
    {
        let db = state.db.lock();
        db.delete_ai_pet(&id)?;
    }
    let _ = app.emit("ai-pets-updated", ());
    Ok(())
}

#[tauri::command]
pub fn list_pet_messages(state: State<'_, AppState>, pet_id: String) -> Vec<PetChatMessage> {
    let db = state.db.lock();
    db.load_pet_messages(&pet_id, 40)
}

#[tauri::command]
pub fn save_pet_message(
    state: State<'_, AppState>,
    message: PetChatMessage,
) -> Result<(), String> {
    let db = state.db.lock();
    db.save_pet_message(&message)
}

#[tauri::command]
pub fn clear_pet_messages(state: State<'_, AppState>, pet_id: String) -> Result<(), String> {
    let db = state.db.lock();
    db.clear_pet_messages(&pet_id)
}

#[tauri::command]
pub async fn ai_generate_pet(
    state: State<'_, AppState>,
    request: AiPetGenerateRequest,
) -> Result<AiPetDraft, String> {
    let cfg = if let Some(ov) = request.provider_override.clone() {
        ov
    } else {
        state.settings.read().ai.clone()
    };
    generate_ai_pet(&cfg, &request).await
}

#[tauri::command]
pub async fn ai_pet_chat(
    app: AppHandle,
    state: State<'_, AppState>,
    request: PetChatRequest,
) -> Result<String, String> {
    let cfg = if let Some(ov) = request.provider_override.clone() {
        ov
    } else {
        state.settings.read().ai.clone()
    };
    chat_with_pet(&app, &cfg, &request).await
}

#[tauri::command]
pub fn set_dock_menu_expanded(app: AppHandle, state: State<'_, AppState>, expanded: bool) {
    if let Some(dock) = app.get_webview_window("dock") {
        let pos = state.settings.read().dock_position.clone();
        #[cfg(target_os = "windows")]
        if let Ok(hwnd) = dock.hwnd() {
            win32_desktop::set_dock_menu_expanded(hwnd.0 as isize, &pos, expanded);
        }
    }
}
