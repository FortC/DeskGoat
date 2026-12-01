use crate::ai_client::{chat_with_pet, generate_ai_card, generate_ai_pet};
use crate::icons::{build_entry_from_path, scan_directory_entries};
use crate::models::{
    AgentActionLog, AiCard, AiGenerateRequest, AiGeneratedDraft, AiPet, AiPetDraft,
    AiPetGenerateRequest, AppSettings, BackupSnapshotInfo, CalendarEvent, CliAutomationRecipe,
    CliAutomationRunResult, CliToolCard, CliToolRunResult, DesktopEntry, DevProject,
    DevProjectStatus, DockItem, ExternalCliRunResult, ExternalCliToolInfo, FenceItemLink,
    FullWorkspaceState, LayoutPreset, OrganizePlanItem, OrganizePreview, PetChatMessage,
    PetChatRequest, QuickMemo, SearchResultItem, SystemTelemetry, TodoItem, ToolCliEntry,
    WidgetRecord, WindowsAccountInfo,
};
use crate::state::AppState;
use crate::win32_desktop;
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};

static LAST_SPOTLIGHT_SHOW_MS: AtomicU64 = AtomicU64::new(0);
static SPOTLIGHT_CREATING: AtomicBool = AtomicBool::new(false);

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Prevents the well-known Windows focus-loss race where Spotlight immediately receives
/// `Focused(false)` within milliseconds of being opened from an embedded `HWND_BOTTOM` desktop.
pub fn should_ignore_spotlight_blur() -> bool {
    let last = LAST_SPOTLIGHT_SHOW_MS.load(Ordering::Relaxed);
    now_ms().saturating_sub(last) < 380
}

/// Guaranteed non-hanging graceful shutdown: restores Windows taskbar & desktop icons, detaches
/// desktop Win32 subclass & Progman ownership, cleans up local IPC bridge token, requests Tauri exit,
/// and arms a 1200ms hard watchdog so WebView2 teardown can NEVER freeze or prevent exiting!
pub fn graceful_exit(app: AppHandle) {
    crate::ipc_bridge::cleanup_bridge_file();
    win32_desktop::cleanup_desktop_for_exit();
    std::thread::spawn(|| {
        std::thread::sleep(std::time::Duration::from_millis(1200));
        std::process::exit(0);
    });
    app.exit(0);
}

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
pub async fn scan_desktop_items(state: State<'_, AppState>) -> Result<Vec<DesktopEntry>, String> {
    let entries = tokio::task::spawn_blocking(crate::icons::scan_desktop_entries)
        .await
        .map_err(|e| e.to_string())?;
    *state.desktop_entries.write() = entries.clone();
    Ok(entries)
}

#[tauri::command]
pub async fn scan_folder_portal(dir_path: String) -> Result<Vec<DesktopEntry>, String> {
    tokio::task::spawn_blocking(move || scan_directory_entries(&dir_path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn inspect_single_file(file_path: String) -> Result<DesktopEntry, String> {
    build_entry_from_path(Path::new(&file_path))
        .ok_or_else(|| format!("无法读取文件信息: {file_path}"))
}

#[tauri::command]
pub async fn launch_target(target: String, run_as_admin: Option<bool>) -> Result<(), String> {
    let trimmed = target.trim().to_string();
    if trimmed.is_empty() {
        return Err("目标路径为空".to_string());
    }
    let admin = run_as_admin.unwrap_or(false);
    tokio::task::spawn_blocking(move || win32_desktop::shell_open(&trimmed, admin))
        .await
        .map_err(|e| e.to_string())?
}

/// Smart Dock click handler: resolves `.lnk` shortcuts & activates an ALREADY RUNNING window across
/// all child PIDs (including tray-minimized windows) instead of spawning duplicate instances!
#[tauri::command]
pub async fn activate_or_launch_dock_app(
    app: AppHandle,
    target: String,
    app_name: Option<String>,
    hwnd_hint: Option<isize>,
    force_new: Option<bool>,
) -> Result<(), String> {
    let trimmed = target.trim().to_string();
    if trimmed.is_empty() {
        return Err("目标路径为空".to_string());
    }
    let name = app_name.unwrap_or_default();
    let hwnd = hwnd_hint.unwrap_or(0);
    let force = force_new.unwrap_or(false);

    crate::im_notify::clear_unread_for_key_or_hwnd(
        Some(&trimmed),
        if hwnd != 0 { Some(hwnd) } else { None },
    );
    if !name.is_empty() {
        crate::im_notify::clear_unread_for_key_or_hwnd(Some(&name), None);
    }
    let alerts = crate::im_notify::current_unread_alerts();
    let _ = app.emit("im-unread-updated", &alerts);

    tokio::task::spawn_blocking(move || {
        if !force {
            let lower = trimmed.to_lowercase();
            let is_url_or_shell = lower.starts_with("http://")
                || lower.starts_with("https://")
                || lower.starts_with("shell:")
                || lower.starts_with("ms-settings:");
            if !is_url_or_shell {
                if hwnd != 0 && win32_desktop::toggle_window_by_hwnd(hwnd) {
                    return Ok(());
                }
                if win32_desktop::focus_app_by_pid_or_exe(0, &trimmed, &name) {
                    return Ok(());
                }
            }
        }
        win32_desktop::shell_open(&trimmed, false)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn quit_deskgoat(app: AppHandle) {
    graceful_exit(app);
}

#[tauri::command]
pub async fn open_safe_url(url: String) -> Result<(), String> {
    let trimmed = url.trim().to_string();
    let lower = trimmed.to_lowercase();
    if !(lower.starts_with("https://")
        || lower.starts_with("http://")
        || lower.starts_with("ms-settings:"))
    {
        return Err("仅允许打开安全的 http/https 或系统设置链接".to_string());
    }
    tokio::task::spawn_blocking(move || win32_desktop::shell_open(&trimmed, false))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn reveal_in_explorer(path: String) -> Result<(), String> {
    tokio::task::spawn_blocking(move || win32_desktop::reveal_in_explorer(&path))
        .await
        .map_err(|e| e.to_string())?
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
pub async fn search_spotlight(
    state: State<'_, AppState>,
    query: String,
) -> Result<Vec<SearchResultItem>, String> {
    let (todos, cards, clipboard) = {
        let db = state.db.lock();
        (
            db.load_todos(),
            db.load_ai_cards(),
            db.load_clipboard_history(50),
        )
    };
    let running = tokio::task::spawn_blocking(win32_desktop::list_running_windows)
        .await
        .unwrap_or_default();
    let engine = state.search.read();
    Ok(engine.query(&query, &todos, &cards, &running, &clipboard))
}

#[tauri::command]
pub fn get_system_telemetry(state: State<'_, AppState>) -> SystemTelemetry {
    state.telemetry.read().clone()
}

/// Always safe to invoke from ANY thread (sync tray callback, global shortcut, IPC command, or
/// loopback bridge): creates the lazy `"search"` WebviewWindow strictly off the Win32 UI thread
/// so Tauri v2's `WebviewWindowBuilder::build()` can NEVER deadlock the main event loop!
pub fn open_spotlight_with_query(app: AppHandle, initial_query: Option<String>) {
    let init_q = initial_query.unwrap_or_default();

    let show_existing = |win: tauri::WebviewWindow, q: String| {
        LAST_SPOTLIGHT_SHOW_MS.store(now_ms(), Ordering::SeqCst);
        #[cfg(target_os = "windows")]
        if let Ok(hwnd) = win.hwnd() {
            let raw = hwnd.0 as isize;
            win32_desktop::position_search_window(raw, 680, 490);
            let _ = win.show();
            let _ = win32_desktop::force_foreground_window(raw);
        } else {
            let _ = win.show();
            let _ = win.set_focus();
        }
        #[cfg(not(target_os = "windows"))]
        {
            let _ = win.show();
            let _ = win.set_focus();
        }
        let _ = win.emit("spotlight-opened", q);
    };

    if let Some(existing) = app.get_webview_window("search") {
        show_existing(existing, init_q);
        return;
    }

    // Prevent concurrent double-clicks from racing to build "search" twice
    if SPOTLIGHT_CREATING.swap(true, Ordering::SeqCst) {
        return;
    }

    std::thread::spawn(move || {
        let url_str = if init_q.is_empty() {
            "index.html".to_string()
        } else {
            format!("index.html?q={}", urlencoding::encode(&init_q))
        };
        let built = tauri::WebviewWindowBuilder::new(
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
        .build();

        SPOTLIGHT_CREATING.store(false, Ordering::SeqCst);

        if let Ok(created) = built {
            let search_clone = created.clone();
            created.on_window_event(move |ev| {
                if let tauri::WindowEvent::Focused(false) = ev {
                    if !should_ignore_spotlight_blur() {
                        let _ = search_clone.hide();
                    }
                }
            });
            show_existing(created, init_q);
        }
    });
}

pub fn toggle_search_window_sync(app: AppHandle) {
    if let Some(win) = app.get_webview_window("search") {
        let visible = win.is_visible().unwrap_or(false);
        #[cfg(target_os = "windows")]
        let is_fg = win
            .hwnd()
            .map(|h| win32_desktop::is_hwnd_foreground(h.0 as isize))
            .unwrap_or(false);
        #[cfg(not(target_os = "windows"))]
        let is_fg = visible;

        if visible && is_fg {
            let _ = win.hide();
            return;
        }
    }
    open_spotlight_with_query(app, None);
}

#[tauri::command]
pub async fn toggle_search_window(app: AppHandle) {
    toggle_search_window_sync(app);
}

#[tauri::command]
pub async fn hide_search_window(app: AppHandle) {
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
pub async fn list_system_tray_apps() -> Vec<crate::tray_bridge::SystemTrayApp> {
    tokio::task::spawn_blocking(crate::tray_bridge::list_running_tray_apps)
        .await
        .unwrap_or_default()
}

#[tauri::command]
pub async fn activate_system_tray_app(
    app: AppHandle,
    pid: u32,
    exe_path: String,
) -> Result<(), String> {
    crate::im_notify::clear_unread_for_key_or_hwnd(Some(&exe_path), None);
    let alerts = crate::im_notify::current_unread_alerts();
    let _ = app.emit("im-unread-updated", &alerts);
    tokio::task::spawn_blocking(move || crate::tray_bridge::activate_tray_app(pid, &exe_path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn trigger_windows_system_panel(panel: String) -> Result<(), String> {
    tokio::task::spawn_blocking(move || crate::tray_bridge::trigger_windows_system_panel(&panel))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn list_running_windows() -> Vec<crate::models::RunningWindowItem> {
    tokio::task::spawn_blocking(|| {
        let mut list = win32_desktop::list_running_windows();
        let _ = crate::im_notify::enrich_windows_and_collect_alerts(&mut list);
        list
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
pub async fn toggle_running_window(app: AppHandle, hwnd: isize, exe_path: Option<String>) {
    crate::im_notify::clear_unread_for_key_or_hwnd(exe_path.as_deref(), Some(hwnd));
    let fallback_exe = exe_path.unwrap_or_default();
    let _ = tokio::task::spawn_blocking(move || {
        if !win32_desktop::toggle_window_by_hwnd(hwnd) && !fallback_exe.trim().is_empty() {
            // Window was closed or just hid itself into the system tray -> wake cleanly via tray bridge!
            let _ = crate::tray_bridge::activate_tray_app(0, &fallback_exe);
        }
    })
    .await;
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
pub async fn trigger_demo_unread_alert(
    app: AppHandle,
    app_name: String,
    app_key: String,
    exe_path: String,
    hwnd: isize,
    count: u32,
) {
    let wins = tokio::task::spawn_blocking(move || {
        crate::im_notify::trigger_demo_unread(&app_name, &app_key, &exe_path, hwnd, count);
        let mut wins = win32_desktop::list_running_windows();
        let _ = crate::im_notify::enrich_windows_and_collect_alerts(&mut wins);
        wins
    })
    .await
    .unwrap_or_default();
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
pub async fn minimize_running_window(hwnd: isize) {
    let _ = tokio::task::spawn_blocking(move || {
        win32_desktop::minimize_window_by_hwnd(hwnd);
    })
    .await;
}

#[tauri::command]
pub async fn close_running_window(hwnd: isize) {
    let _ = tokio::task::spawn_blocking(move || {
        win32_desktop::close_window_by_hwnd(hwnd);
    })
    .await;
}

#[tauri::command]
pub async fn get_audio_state() -> crate::models::AudioState {
    tokio::task::spawn_blocking(crate::hardware_control::get_audio_state)
        .await
        .unwrap_or(crate::models::AudioState {
            volume: 50,
            muted: false,
            available: false,
        })
}

#[tauri::command]
pub async fn set_master_volume(volume: u8) -> crate::models::AudioState {
    tokio::task::spawn_blocking(move || crate::hardware_control::set_master_volume(volume))
        .await
        .unwrap_or(crate::models::AudioState {
            volume,
            muted: false,
            available: false,
        })
}

#[tauri::command]
pub async fn set_master_mute(muted: bool) -> crate::models::AudioState {
    tokio::task::spawn_blocking(move || crate::hardware_control::set_master_mute(muted))
        .await
        .unwrap_or(crate::models::AudioState {
            volume: 50,
            muted,
            available: false,
        })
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

#[tauri::command]
pub fn get_bridge_info() -> serde_json::Value {
    let exe = std::env::current_exe().unwrap_or_default();
    let dir = exe.parent().unwrap_or_else(|| Path::new("."));
    let cli_path = dir.join("deskgoat-cli.exe");
    serde_json::json!({
        "running": crate::ipc_bridge::current_bridge_port().is_some(),
        "port": crate::ipc_bridge::current_bridge_port(),
        "exePath": exe.to_string_lossy().to_string(),
        "cliPath": if cli_path.is_file() { cli_path.to_string_lossy().to_string() } else { exe.to_string_lossy().to_string() },
        "mcpConfig": crate::cli::build_mcp_client_config_json(),
    })
}

// ---------- Quick Memos (随心记) ----------

#[tauri::command]
pub fn list_memos(state: State<'_, AppState>) -> Vec<QuickMemo> {
    let db = state.db.lock();
    db.load_memos()
}

#[tauri::command]
pub fn upsert_memo(app: AppHandle, state: State<'_, AppState>, memo: QuickMemo) -> Result<(), String> {
    {
        let db = state.db.lock();
        db.upsert_memo(&memo)?;
    }
    let _ = app.emit("memos-updated", ());
    Ok(())
}

#[tauri::command]
pub fn delete_memo(app: AppHandle, state: State<'_, AppState>, id: String) -> Result<(), String> {
    {
        let db = state.db.lock();
        db.delete_memo(&id)?;
    }
    let _ = app.emit("memos-updated", ());
    Ok(())
}

// ---------- Dev Projects & PicoClaw Operations ----------

#[tauri::command]
pub fn list_dev_projects(state: State<'_, AppState>) -> Vec<DevProject> {
    let db = state.db.lock();
    db.load_dev_projects()
}

#[tauri::command]
pub fn upsert_dev_project(
    app: AppHandle,
    state: State<'_, AppState>,
    project: DevProject,
) -> Result<(), String> {
    {
        let db = state.db.lock();
        db.upsert_dev_project(&project)?;
    }
    let _ = app.emit("projects-updated", ());
    Ok(())
}

#[tauri::command]
pub fn delete_dev_project(app: AppHandle, state: State<'_, AppState>, id: String) -> Result<(), String> {
    {
        let db = state.db.lock();
        db.delete_dev_project(&id)?;
    }
    let _ = app.emit("projects-updated", ());
    Ok(())
}

#[tauri::command]
pub async fn inspect_dev_projects(state: State<'_, AppState>) -> Result<Vec<DevProjectStatus>, String> {
    let projects = {
        let db = state.db.lock();
        db.load_dev_projects()
    };
    tauri::async_runtime::spawn_blocking(move || {
        projects
            .iter()
            .map(crate::picoclaw_agent::inspect_dev_project)
            .collect::<Vec<_>>()
    })
    .await
    .map_err(|e| format!("巡检项目进度失败: {e}"))
}

#[tauri::command]
pub async fn preview_organize_folder(
    dir_path: String,
    strategy: String,
) -> Result<OrganizePreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        crate::picoclaw_agent::preview_organize_folder(&dir_path, &strategy)
    })
    .await
    .map_err(|e| format!("预览文件整理失败: {e}"))?
}

#[tauri::command]
pub async fn apply_organize_folder(
    app: AppHandle,
    state: State<'_, AppState>,
    target_dir: String,
    items: Vec<OrganizePlanItem>,
) -> Result<AgentActionLog, String> {
    let (moved, undo_json, detail) =
        tauri::async_runtime::spawn_blocking(move || crate::picoclaw_agent::apply_organize_plan(&items))
            .await
            .map_err(|e| format!("执行文件整理失败: {e}"))??;
    let id = uuid::Uuid::new_v4().to_string();
    let summary = format!("小龙虾整理「{}」({moved} 个文件)", target_dir);
    let can_undo = !undo_json.is_empty();
    {
        let db = state.db.lock();
        let _ = db.insert_agent_log(&id, "organize", &summary, &detail, &undo_json);
    }
    let _ = app.emit("agent-logs-updated", ());
    Ok(AgentActionLog {
        id,
        kind: "organize".to_string(),
        summary,
        detail,
        can_undo,
        status: "done".to_string(),
        created_at: chrono::Utc::now().timestamp(),
    })
}

#[tauri::command]
pub async fn undo_agent_action(
    app: AppHandle,
    state: State<'_, AppState>,
    log_id: String,
) -> Result<String, String> {
    let undo_json = {
        let db = state.db.lock();
        db.get_agent_log_undo_json(&log_id)
            .ok_or_else(|| "该记录不支持撤销或已被还原".to_string())?
    };
    let (_cnt, msg) =
        tauri::async_runtime::spawn_blocking(move || crate::picoclaw_agent::undo_organize_moves(&undo_json))
            .await
            .map_err(|e| format!("撤销整理失败: {e}"))??;
    {
        let db = state.db.lock();
        let _ = db.mark_agent_log_status(&log_id, "undone");
    }
    let _ = app.emit("agent-logs-updated", ());
    Ok(msg)
}

#[tauri::command]
pub async fn run_project_ops(
    app: AppHandle,
    state: State<'_, AppState>,
    op: String,
    project_path: Option<String>,
) -> Result<AgentActionLog, String> {
    let op_clone = op.clone();
    let p_clone = project_path.clone();
    let (title, detail) = tauri::async_runtime::spawn_blocking(move || {
        crate::picoclaw_agent::run_safe_ops_action(&op_clone, p_clone.as_deref())
    })
    .await
    .map_err(|e| format!("执行运维巡检失败: {e}"))??;
    let id = uuid::Uuid::new_v4().to_string();
    {
        let db = state.db.lock();
        let _ = db.insert_agent_log(&id, "ops", &title, &detail, "");
    }
    let _ = app.emit("agent-logs-updated", ());
    Ok(AgentActionLog {
        id,
        kind: "ops".to_string(),
        summary: title,
        detail,
        can_undo: false,
        status: "done".to_string(),
        created_at: chrono::Utc::now().timestamp(),
    })
}

#[tauri::command]
pub fn list_agent_logs(state: State<'_, AppState>, limit: Option<usize>) -> Vec<AgentActionLog> {
    let db = state.db.lock();
    db.load_agent_logs(limit.unwrap_or(20).min(60))
}

// ---------- Compliant External AI CLI & MCP Connectors ----------

#[tauri::command]
pub async fn detect_external_cli_tools(
    state: State<'_, AppState>,
) -> Result<Vec<ExternalCliToolInfo>, String> {
    let custom_pico = state.settings.read().picoclaw_path.clone();
    tauri::async_runtime::spawn_blocking(move || {
        crate::cli_agents::detect_external_cli_tools(&custom_pico)
    })
    .await
    .map_err(|e| format!("检测本机 CLI 工具失败: {e}"))
}

#[tauri::command]
pub async fn run_external_cli_prompt(
    app: AppHandle,
    state: State<'_, AppState>,
    tool_id: String,
    project_dir: String,
    prompt: String,
) -> Result<ExternalCliRunResult, String> {
    let custom_pico = state.settings.read().picoclaw_path.clone();
    let tool_for_log = tool_id.clone();
    let res = tauri::async_runtime::spawn_blocking(move || {
        crate::cli_agents::run_external_cli_prompt(&tool_id, &project_dir, &prompt, &custom_pico)
    })
    .await
    .map_err(|e| format!("调用外部 CLI 失败: {e}"))??;
    {
        let db = state.db.lock();
        let id = uuid::Uuid::new_v4().to_string();
        let summary = format!("CLI 调度 [{}] ({}ms)", tool_for_log, res.elapsed_ms);
        let preview = if !res.stdout.is_empty() {
            res.stdout.chars().take(400).collect::<String>()
        } else {
            res.stderr.chars().take(400).collect::<String>()
        };
        let _ = db.insert_agent_log(&id, "cli", &summary, &preview, "");
    }
    let _ = app.emit("agent-logs-updated", ());
    Ok(res)
}

#[tauri::command]
pub async fn launch_external_cli_terminal(
    state: State<'_, AppState>,
    tool_id: String,
    project_dir: String,
) -> Result<String, String> {
    let custom_pico = state.settings.read().picoclaw_path.clone();
    tauri::async_runtime::spawn_blocking(move || {
        crate::cli_agents::launch_external_cli_terminal(&tool_id, &project_dir, &custom_pico)
    })
    .await
    .map_err(|e| format!("打开终端失败: {e}"))?
}

#[tauri::command]
pub async fn register_deskgoat_mcp_in_agy() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(crate::cli_agents::register_deskgoat_mcp_in_agy)
        .await
        .map_err(|e| format!("注册 MCP 失败: {e}"))?
}

// ---------- Extensible Tool CLI Registry, CLI Tool Cards & PicoClaw Automations ----------

#[tauri::command]
pub async fn list_tool_clis(state: State<'_, AppState>) -> Result<Vec<ToolCliEntry>, String> {
    let custom = state.db.lock().load_custom_tool_clis();
    tauri::async_runtime::spawn_blocking(move || crate::tool_cli::discover_all_tool_clis(&custom))
        .await
        .map_err(|e| format!("探测工具 CLI 失败: {e}"))
}

#[tauri::command]
pub fn upsert_custom_tool_cli(
    app: AppHandle,
    state: State<'_, AppState>,
    mut entry: ToolCliEntry,
) -> Result<ToolCliEntry, String> {
    if entry.id.trim().is_empty() {
        entry.id = format!("custom-{}", &uuid::Uuid::new_v4().simple().to_string()[..8]);
    }
    if entry.command.trim().is_empty() {
        return Err("工具 CLI 命令或可执行路径不能为空".to_string());
    }
    if entry.name.trim().is_empty() {
        entry.name = entry.command.clone();
    }
    if entry.created_at == 0 {
        entry.created_at = chrono::Utc::now().timestamp();
    }
    entry.is_custom = true;
    {
        let db = state.db.lock();
        db.upsert_custom_tool_cli(&entry)?;
    }
    let _ = app.emit("tool-clis-updated", ());
    Ok(entry)
}

#[tauri::command]
pub fn delete_custom_tool_cli(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), String> {
    {
        let db = state.db.lock();
        db.delete_custom_tool_cli(&id)?;
    }
    let _ = app.emit("tool-clis-updated", ());
    Ok(())
}

#[tauri::command]
pub async fn run_tool_cli_action(
    app: AppHandle,
    state: State<'_, AppState>,
    tool_id: String,
    args_template: Vec<String>,
    param_values: Option<std::collections::HashMap<String, String>>,
    cwd: Option<String>,
    timeout_secs: Option<u64>,
) -> Result<CliToolRunResult, String> {
    let custom = state.db.lock().load_custom_tool_clis();
    let params_map = param_values.unwrap_or_default();
    let rendered = crate::tool_cli::render_args_template(&args_template, &params_map);
    let tid = tool_id.clone();
    let timeout = timeout_secs.unwrap_or(30);
    let res = tauri::async_runtime::spawn_blocking(move || {
        crate::tool_cli::run_tool_cli(&tid, &rendered, cwd.as_deref(), &custom, timeout)
    })
    .await
    .map_err(|e| format!("执行工具 CLI 失败: {e}"))??;

    {
        let db = state.db.lock();
        let id = uuid::Uuid::new_v4().to_string();
        let summary = format!(
            "工具 CLI [{}] ({}ms, code={})",
            res.tool_id, res.elapsed_ms, res.exit_code
        );
        let preview = if !res.stdout.is_empty() {
            res.stdout.chars().take(400).collect::<String>()
        } else {
            res.stderr.chars().take(400).collect::<String>()
        };
        let _ = db.insert_agent_log(&id, "tool_cli", &summary, &preview, "");
    }
    let _ = app.emit("agent-logs-updated", ());
    Ok(res)
}

#[tauri::command]
pub fn list_cli_tool_cards(state: State<'_, AppState>) -> Vec<CliToolCard> {
    let saved = state.db.lock().load_cli_tool_cards();
    let mut out = saved.clone();
    for b in crate::tool_cli::builtin_cli_tool_cards() {
        if !out.iter().any(|c| c.id == b.id) {
            out.push(b);
        }
    }
    out
}

#[tauri::command]
pub fn upsert_cli_tool_card(
    app: AppHandle,
    state: State<'_, AppState>,
    mut card: CliToolCard,
) -> Result<CliToolCard, String> {
    let now = chrono::Utc::now().timestamp();
    if card.id.trim().is_empty() {
        card.id = format!("cli-card-{}", &uuid::Uuid::new_v4().simple().to_string()[..8]);
    }
    if card.created_at == 0 {
        card.created_at = now;
    }
    card.updated_at = now;
    {
        let db = state.db.lock();
        db.upsert_cli_tool_card(&card)?;
    }
    let _ = app.emit("cli-cards-updated", ());
    Ok(card)
}

#[tauri::command]
pub fn delete_cli_tool_card(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), String> {
    {
        let db = state.db.lock();
        db.delete_cli_tool_card(&id)?;
    }
    let _ = app.emit("cli-cards-updated", ());
    Ok(())
}

#[tauri::command]
pub async fn generate_cli_tool_card(
    app: AppHandle,
    state: State<'_, AppState>,
    prompt: String,
    save_immediately: Option<bool>,
) -> Result<CliToolCard, String> {
    let ai_cfg = state.settings.read().ai.clone();
    let custom = state.db.lock().load_custom_tool_clis();
    let card = crate::tool_cli::generate_cli_tool_card_smart(&ai_cfg, &prompt, &custom).await;
    if save_immediately.unwrap_or(true) {
        let db = state.db.lock();
        db.upsert_cli_tool_card(&card)?;
        let _ = app.emit("cli-cards-updated", ());
    }
    Ok(card)
}

#[tauri::command]
pub fn list_cli_automations(state: State<'_, AppState>) -> Vec<CliAutomationRecipe> {
    let saved = state.db.lock().load_cli_automations();
    let mut out = saved.clone();
    for b in crate::tool_cli::builtin_cli_automations() {
        if !out.iter().any(|r| r.id == b.id) {
            out.push(b);
        }
    }
    out
}

#[tauri::command]
pub fn upsert_cli_automation(
    app: AppHandle,
    state: State<'_, AppState>,
    mut recipe: CliAutomationRecipe,
) -> Result<CliAutomationRecipe, String> {
    if recipe.id.trim().is_empty() {
        recipe.id = format!("auto-{}", &uuid::Uuid::new_v4().simple().to_string()[..8]);
    }
    if recipe.created_at == 0 {
        recipe.created_at = chrono::Utc::now().timestamp();
    }
    {
        let db = state.db.lock();
        db.upsert_cli_automation(&recipe)?;
    }
    let _ = app.emit("cli-automations-updated", ());
    Ok(recipe)
}

#[tauri::command]
pub fn delete_cli_automation(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), String> {
    {
        let db = state.db.lock();
        db.delete_cli_automation(&id)?;
    }
    let _ = app.emit("cli-automations-updated", ());
    Ok(())
}

#[tauri::command]
pub async fn run_cli_automation(
    app: AppHandle,
    state: State<'_, AppState>,
    recipe_id: String,
    cwd_override: Option<String>,
) -> Result<CliAutomationRunResult, String> {
    let (all_recipes, custom) = {
        let db = state.db.lock();
        let mut r = db.load_cli_automations();
        for b in crate::tool_cli::builtin_cli_automations() {
            if !r.iter().any(|x| x.id == b.id) {
                r.push(b);
            }
        }
        (r, db.load_custom_tool_clis())
    };
    let recipe = all_recipes
        .into_iter()
        .find(|r| r.id == recipe_id || r.name.contains(&recipe_id))
        .ok_or_else(|| format!("未找到小龙虾自动化流程: {recipe_id}"))?;

    let recipe_for_run = recipe.clone();
    let res = tauri::async_runtime::spawn_blocking(move || {
        crate::tool_cli::run_cli_automation_recipe(&recipe_for_run, cwd_override.as_deref(), &custom)
    })
    .await
    .map_err(|e| format!("执行自动化流程失败: {e}"))?;

    {
        let db = state.db.lock();
        let status = if res.all_ok { "ok" } else { "partial_fail" };
        let _ = db.update_cli_automation_run_status(&res.recipe_id, status);
        let id = uuid::Uuid::new_v4().to_string();
        let summary = format!(
            "小龙虾自动化「{}」({}步 · {}ms)",
            res.recipe_name,
            res.steps.len(),
            res.total_elapsed_ms
        );
        let detail = res
            .steps
            .iter()
            .map(|s| {
                format!(
                    "[{}] {}: {}",
                    if s.ok { "OK" } else { "ERR" },
                    s.label,
                    s.stdout
                        .lines()
                        .next()
                        .unwrap_or(s.stderr.lines().next().unwrap_or("完成"))
                )
            })
            .collect::<Vec<_>>()
            .join("\n");
        let _ = db.insert_agent_log(&id, "automation", &summary, &detail, "");
    }
    let _ = app.emit("cli-automations-updated", ());
    let _ = app.emit("agent-logs-updated", ());
    Ok(res)
}

#[tauri::command]
pub async fn trim_app_memory() -> bool {
    tokio::task::spawn_blocking(win32_desktop::trim_process_working_set)
        .await
        .unwrap_or(false)
}
