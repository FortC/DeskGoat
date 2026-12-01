//! Lightweight Authenticated Loopback JSON-RPC Bridge for DeskGoat CLI & MCP Server.
//!
//! - Binds strictly to `127.0.0.1` (default port `19784`, automatic fallback to ephemeral port).
//! - Protected by a per-session 256-bit random Bearer token saved to `%APPDATA%\DeskGoat\bridge.json`.
//! - Uses a sleeping `TcpListener` thread: 0.00% CPU at idle, ~0.1 MB RAM, zero extra Cargo crates.

use crate::ai_client::sanitize_pet_svg;
use crate::models::{AiPet, DockItem, TodoItem};
use crate::state::AppState;
use crate::{commands, hardware_control, im_notify, tray_bridge, win32_desktop};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

const DEFAULT_BRIDGE_PORT: u16 = 19784;
const MAX_LINE_BYTES: usize = 1024 * 1024;

static BRIDGE_INFO: OnceLock<BridgeMetadata> = OnceLock::new();

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BridgeMetadata {
    pub port: u16,
    pub token: String,
    pub pid: u32,
    pub version: String,
}

#[derive(Debug, Deserialize)]
struct BridgeRequest {
    token: String,
    method: String,
    #[serde(default)]
    params: Value,
}

pub fn bridge_file_path() -> PathBuf {
    let base = dirs::config_dir()
        .or_else(dirs::data_local_dir)
        .unwrap_or_else(|| PathBuf::from("."));
    base.join("DeskGoat").join("bridge.json")
}

pub fn read_bridge_metadata() -> Option<BridgeMetadata> {
    let raw = fs::read_to_string(bridge_file_path()).ok()?;
    serde_json::from_str(&raw).ok()
}

pub fn current_bridge_port() -> Option<u16> {
    BRIDGE_INFO.get().map(|b| b.port)
}

pub fn cleanup_bridge_file() {
    let path = bridge_file_path();
    if let Some(meta) = read_bridge_metadata() {
        if meta.pid == std::process::id() {
            let _ = fs::remove_file(path);
        }
    }
}

fn generate_session_token() -> String {
    let mut h = Sha256::new();
    h.update(uuid::Uuid::new_v4().as_bytes());
    h.update(uuid::Uuid::new_v4().as_bytes());
    h.update(std::process::id().to_le_bytes());
    format!("{:x}", h.finalize())
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    let ab = a.as_bytes();
    let bb = b.as_bytes();
    if ab.len() != bb.len() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in ab.iter().zip(bb.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

pub fn start_ipc_bridge(app: AppHandle) {
    let listener = TcpListener::bind(("127.0.0.1", DEFAULT_BRIDGE_PORT))
        .or_else(|_| TcpListener::bind(("127.0.0.1", 0)));
    let Ok(listener) = listener else {
        return;
    };
    let Ok(addr) = listener.local_addr() else {
        return;
    };

    let meta = BridgeMetadata {
        port: addr.port(),
        token: generate_session_token(),
        pid: std::process::id(),
        version: env!("CARGO_PKG_VERSION").to_string(),
    };
    let _ = BRIDGE_INFO.set(meta.clone());

    let path = bridge_file_path();
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(json_str) = serde_json::to_string_pretty(&meta) {
        let _ = fs::write(&path, json_str);
    }

    let expected_token = meta.token.clone();
    std::thread::Builder::new()
        .name("deskgoat-ipc-bridge".to_string())
        .spawn(move || {
            for incoming in listener.incoming().flatten() {
                let app_c = app.clone();
                let tok_c = expected_token.clone();
                std::thread::spawn(move || {
                    handle_client(incoming, &app_c, &tok_c);
                });
            }
        })
        .ok();
}

fn handle_client(mut stream: TcpStream, app: &AppHandle, expected_token: &str) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(5)));

    let Ok(reader_stream) = stream.try_clone() else {
        return;
    };
    let mut reader = BufReader::new(reader_stream);
    let mut line = String::new();
    match reader.read_line(&mut line) {
        Ok(0) | Err(_) => return,
        Ok(n) if n > MAX_LINE_BYTES => {
            let _ = writeln!(stream, r#"{{"ok":false,"error":"request too large"}}"#);
            return;
        }
        Ok(_) => {}
    }

    let response = match serde_json::from_str::<BridgeRequest>(line.trim()) {
        Err(e) => json!({ "ok": false, "error": format!("invalid json request: {e}") }),
        Ok(req) => {
            if !constant_time_eq(&req.token, expected_token) {
                json!({ "ok": false, "error": "unauthorized bridge token" })
            } else {
                match dispatch_method(app, &req.method, &req.params) {
                    Ok(val) => json!({ "ok": true, "result": val }),
                    Err(err) => json!({ "ok": false, "error": err }),
                }
            }
        }
    };

    if let Ok(out) = serde_json::to_string(&response) {
        let _ = writeln!(stream, "{out}");
        let _ = stream.flush();
    }
}

fn dispatch_method(app: &AppHandle, method: &str, params: &Value) -> Result<Value, String> {
    let state = app.state::<AppState>();

    match method {
        "ping" => Ok(json!({
            "pong": true,
            "version": env!("CARGO_PKG_VERSION"),
            "pid": std::process::id(),
        })),

        "status" => {
            let telemetry = state.telemetry.read().clone();
            let settings = state.settings.read().clone();
            let alerts = im_notify::current_unread_alerts();
            let windows = win32_desktop::list_running_windows();
            let (todo_pending, pet_count, dock_count) = {
                let db = state.db.lock();
                let todos = db.load_todos();
                let pending = todos.iter().filter(|t| !t.done).count();
                let pets = db.load_ai_pets().len();
                let dock = db.load_dock_items().len();
                (pending, pets, dock)
            };
            Ok(json!({
                "running": true,
                "version": env!("CARGO_PKG_VERSION"),
                "pid": std::process::id(),
                "bridgePort": current_bridge_port(),
                "standbyMode": win32_desktop::is_native_standby(),
                "desktopMode": settings.desktop_mode,
                "themeStyle": settings.theme_style,
                "taskbarMode": settings.taskbar_mode,
                "activePetId": settings.active_pet_id,
                "petEnabled": settings.pet_enabled,
                "runningWindowCount": windows.len(),
                "unreadAlertCount": alerts.len(),
                "todoPendingCount": todo_pending,
                "customPetCount": pet_count,
                "dockPinnedCount": dock_count,
                "telemetry": telemetry,
            }))
        }

        "windows.list" => {
            let mut list = win32_desktop::list_running_windows();
            let _ = im_notify::enrich_windows_and_collect_alerts(&mut list);
            serde_json::to_value(list).map_err(|e| e.to_string())
        }

        "windows.focus" => {
            if let Some(hwnd) = params.get("hwnd").and_then(|v| v.as_i64()) {
                im_notify::clear_unread_for_key_or_hwnd(None, Some(hwnd as isize));
                let ok = win32_desktop::force_foreground_window(hwnd as isize);
                let _ = app.emit("im-unread-updated", im_notify::current_unread_alerts());
                return Ok(json!({ "focused": ok, "hwnd": hwnd }));
            }
            let query = params
                .get("query")
                .or_else(|| params.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            if query.is_empty() {
                return Err("missing hwnd or query".to_string());
            }
            let ok = win32_desktop::focus_app_by_pid_or_exe(0, query, query);
            if ok {
                im_notify::clear_unread_for_key_or_hwnd(Some(query), None);
                let _ = app.emit("im-unread-updated", im_notify::current_unread_alerts());
            }
            Ok(json!({ "focused": ok, "query": query }))
        }

        "windows.minimize" => {
            let hwnd = params
                .get("hwnd")
                .and_then(|v| v.as_i64())
                .ok_or_else(|| "missing hwnd".to_string())?;
            win32_desktop::minimize_window_by_hwnd(hwnd as isize);
            Ok(json!({ "minimized": true, "hwnd": hwnd }))
        }

        "windows.close" => {
            let hwnd = params
                .get("hwnd")
                .and_then(|v| v.as_i64())
                .ok_or_else(|| "missing hwnd".to_string())?;
            win32_desktop::close_window_by_hwnd(hwnd as isize);
            Ok(json!({ "closed": true, "hwnd": hwnd }))
        }

        "tray.list" => {
            let list = tray_bridge::list_running_tray_apps();
            serde_json::to_value(list).map_err(|e| e.to_string())
        }

        "tray.activate" => {
            let pid = params.get("pid").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
            let target = params
                .get("exePath")
                .or_else(|| params.get("target"))
                .or_else(|| params.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            if pid == 0 && target.is_empty() {
                return Err("missing pid or target/name".to_string());
            }
            im_notify::clear_unread_for_key_or_hwnd(Some(target), None);
            let _ = app.emit("im-unread-updated", im_notify::current_unread_alerts());
            if win32_desktop::focus_app_by_pid_or_exe(pid, target, target) {
                return Ok(json!({ "activated": true, "mode": "focused_existing" }));
            }
            // Search tray apps by friendly name
            let q_low = target.to_lowercase();
            if let Some(ta) = tray_bridge::list_running_tray_apps()
                .into_iter()
                .find(|t| t.name.to_lowercase().contains(&q_low) || t.exe_path.to_lowercase().contains(&q_low))
            {
                tray_bridge::activate_tray_app(ta.pid, &ta.exe_path)?;
                return Ok(json!({ "activated": true, "app": ta.name }));
            }
            tray_bridge::activate_tray_app(pid, target)?;
            Ok(json!({ "activated": true }))
        }

        "alerts.list" => {
            let mut wins = win32_desktop::list_running_windows();
            let (alerts, _) = im_notify::enrich_windows_and_collect_alerts(&mut wins);
            serde_json::to_value(alerts).map_err(|e| e.to_string())
        }

        "alerts.clear" => {
            let app_key = params.get("appKey").and_then(|v| v.as_str());
            if let Some(k) = app_key.filter(|s| !s.trim().is_empty()) {
                im_notify::clear_unread_for_key_or_hwnd(Some(k), None);
            } else {
                im_notify::clear_all_unread();
            }
            let alerts = im_notify::current_unread_alerts();
            let _ = app.emit("im-unread-updated", &alerts);
            Ok(json!({ "remaining": alerts.len() }))
        }

        "alerts.demo" => {
            let app_name = params.get("appName").and_then(|v| v.as_str()).unwrap_or("微信");
            let app_key = params.get("appKey").and_then(|v| v.as_str()).unwrap_or(app_name);
            let count = params.get("count").and_then(|v| v.as_u64()).unwrap_or(3) as u32;
            im_notify::trigger_demo_unread(app_name, app_key, "", 0, count);
            let alerts = im_notify::current_unread_alerts();
            serde_json::to_value(alerts).map_err(|e| e.to_string())
        }

        "search" => {
            let query = params.get("query").and_then(|v| v.as_str()).unwrap_or("");
            let (todos, cards, clip) = {
                let db = state.db.lock();
                (db.load_todos(), db.load_ai_cards(), db.load_clipboard_history(50))
            };
            let running = win32_desktop::list_running_windows();
            let res = state.search.read().query(query, &todos, &cards, &running, &clip);
            serde_json::to_value(res).map_err(|e| e.to_string())
        }

        "todos.list" => {
            let todos = state.db.lock().load_todos();
            serde_json::to_value(todos).map_err(|e| e.to_string())
        }

        "todos.add" => {
            let title = params
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            if title.is_empty() {
                return Err("todo title cannot be empty".to_string());
            }
            let priority = params
                .get("priority")
                .and_then(|v| v.as_str())
                .filter(|p| matches!(*p, "high" | "medium" | "low"))
                .unwrap_or("medium")
                .to_string();
            let tag = params
                .get("tag")
                .and_then(|v| v.as_str())
                .unwrap_or("AI")
                .to_string();
            let note = params
                .get("note")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let due_date = params
                .get("dueDate")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            let item = TodoItem {
                id: uuid::Uuid::new_v4().to_string(),
                title,
                note,
                done: false,
                priority,
                due_date,
                tag,
                created_at: Utc::now().timestamp(),
                completed_at: None,
            };
            {
                let db = state.db.lock();
                db.upsert_todo(&item)?;
            }
            let _ = app.emit("todos-updated", ());
            serde_json::to_value(item).map_err(|e| e.to_string())
        }

        "todos.toggle" => {
            let id = params
                .get("id")
                .and_then(|v| v.as_str())
                .ok_or_else(|| "missing todo id".to_string())?;
            let updated = {
                let db = state.db.lock();
                let mut todos = db.load_todos();
                let Some(found) = todos.iter_mut().find(|t| t.id == id || t.id.starts_with(id)) else {
                    return Err(format!("todo not found: {id}"));
                };
                found.done = !found.done;
                found.completed_at = if found.done { Some(Utc::now().timestamp()) } else { None };
                db.upsert_todo(found)?;
                found.clone()
            };
            let _ = app.emit("todos-updated", ());
            serde_json::to_value(updated).map_err(|e| e.to_string())
        }

        "todos.delete" => {
            let id = params
                .get("id")
                .and_then(|v| v.as_str())
                .ok_or_else(|| "missing todo id".to_string())?;
            {
                let db = state.db.lock();
                db.delete_todo(id)?;
            }
            let _ = app.emit("todos-updated", ());
            Ok(json!({ "deleted": id }))
        }

        "clipboard.list" => {
            let limit = params.get("limit").and_then(|v| v.as_u64()).unwrap_or(20) as usize;
            let items = state.db.lock().load_clipboard_history(limit.min(60));
            serde_json::to_value(items).map_err(|e| e.to_string())
        }

        "clipboard.copy" => {
            let text = params
                .get("text")
                .and_then(|v| v.as_str())
                .ok_or_else(|| "missing text".to_string())?;
            crate::clipboard::write_text_to_clipboard(text)?;
            Ok(json!({ "copied": true, "len": text.len() }))
        }

        "dock.list" => {
            let items = state.db.lock().load_dock_items();
            serde_json::to_value(items).map_err(|e| e.to_string())
        }

        "dock.pin" => {
            let target = params
                .get("target")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            if target.is_empty() {
                return Err("missing target path or url".to_string());
            }
            let name = params
                .get("name")
                .and_then(|v| v.as_str())
                .filter(|s| !s.trim().is_empty())
                .map(|s| s.trim().to_string())
                .unwrap_or_else(|| {
                    Path::new(&target)
                        .file_stem()
                        .map(|s| s.to_string_lossy().to_string())
                        .unwrap_or_else(|| target.clone())
                });
            let is_url = target.starts_with("http://") || target.starts_with("https://");
            let icon_url = if !is_url && Path::new(&target).exists() {
                crate::icons::extract_and_cache_icon(Path::new(&target))
            } else {
                None
            };
            let next_items = {
                let db = state.db.lock();
                let mut cur = db.load_dock_items();
                if !cur.iter().any(|d| d.target.eq_ignore_ascii_case(&target)) {
                    let item = DockItem {
                        id: uuid::Uuid::new_v4().to_string(),
                        name: name.clone(),
                        target: target.clone(),
                        item_type: if is_url { "url".to_string() } else { "app".to_string() },
                        icon_url,
                        badge_color: None,
                        sort_order: cur.len() as i32,
                    };
                    cur.push(item);
                    db.save_dock_items_bulk(&cur)?;
                }
                cur
            };
            let _ = app.emit("dock-items-updated", &next_items);
            Ok(json!({ "pinned": name, "count": next_items.len() }))
        }

        "pets.list" => {
            let active_id = state.settings.read().active_pet_id.clone();
            let custom = state.db.lock().load_ai_pets();
            Ok(json!({
                "activePetId": active_id,
                "customPets": custom,
            }))
        }

        "pets.switch" => {
            let pet_id = params
                .get("petId")
                .or_else(|| params.get("id"))
                .and_then(|v| v.as_str())
                .ok_or_else(|| "missing petId".to_string())?
                .trim()
                .to_string();
            let mut settings = state.settings.read().clone();
            settings.active_pet_id = pet_id.clone();
            settings.pet_enabled = true;
            commands::save_settings(app.clone(), state, settings)?;
            Ok(json!({ "activePetId": pet_id }))
        }

        "pets.speak" => {
            let text = params
                .get("message")
                .or_else(|| params.get("text"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            if text.is_empty() {
                return Err("missing message".to_string());
            }
            let _ = app.emit("pet-speak", json!({ "message": text }));
            Ok(json!({ "spoken": true, "message": text }))
        }

        "pets.create_svg" => {
            let name = params
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("AI 灵宠")
                .trim()
                .to_string();
            let role_title = params
                .get("roleTitle")
                .and_then(|v| v.as_str())
                .unwrap_or("AI 桌面伙伴")
                .trim()
                .to_string();
            let personality = params
                .get("personality")
                .and_then(|v| v.as_str())
                .unwrap_or("聪明活泼、贴心高效")
                .trim()
                .to_string();
            let greeting = params
                .get("greeting")
                .and_then(|v| v.as_str())
                .unwrap_or("你好呀！我是你的专属 AI 桌宠~")
                .trim()
                .to_string();
            let system_prompt = params
                .get("systemPrompt")
                .and_then(|v| v.as_str())
                .unwrap_or("你是用户的 DeskGoat 专属桌面宠物，回复简明、自然、有温度。")
                .trim()
                .to_string();
            let accent_color = params
                .get("accentColor")
                .and_then(|v| v.as_str())
                .filter(|c| c.starts_with('#') && (c.len() == 4 || c.len() == 7))
                .unwrap_or("#007AFF")
                .to_string();
            let raw_svg = params
                .get("svgMarkup")
                .and_then(|v| v.as_str())
                .ok_or_else(|| "missing svgMarkup".to_string())?;
            let clean_svg = sanitize_pet_svg(raw_svg);
            if clean_svg.is_empty() {
                return Err("svgMarkup is invalid or empty after sanitization".to_string());
            }
            let activate = params.get("activate").and_then(|v| v.as_bool()).unwrap_or(true);
            let pet = AiPet {
                id: format!("pet-mcp-{}", &uuid::Uuid::new_v4().to_string()[..8]),
                name,
                role_title,
                personality,
                system_prompt,
                greeting,
                svg_markup: clean_svg,
                accent_color,
                is_builtin: false,
                created_at: Utc::now().timestamp(),
            };
            {
                let db = state.db.lock();
                db.upsert_ai_pet(&pet)?;
            }
            let _ = app.emit("ai-pets-updated", &pet);
            if activate {
                let mut settings = state.settings.read().clone();
                settings.active_pet_id = pet.id.clone();
                settings.pet_enabled = true;
                commands::save_settings(app.clone(), state, settings)?;
            }
            serde_json::to_value(pet).map_err(|e| e.to_string())
        }

        "system.volume_get" => {
            let audio = hardware_control::get_audio_state();
            serde_json::to_value(audio).map_err(|e| e.to_string())
        }

        "system.volume_set" => {
            let vol = params
                .get("volume")
                .and_then(|v| v.as_u64())
                .ok_or_else(|| "missing volume (0-100)".to_string())?
                .min(100) as u8;
            let audio = hardware_control::set_master_volume(vol);
            serde_json::to_value(audio).map_err(|e| e.to_string())
        }

        "system.mute" => {
            let muted = params
                .get("muted")
                .and_then(|v| v.as_bool())
                .ok_or_else(|| "missing muted bool".to_string())?;
            let audio = hardware_control::set_master_mute(muted);
            serde_json::to_value(audio).map_err(|e| e.to_string())
        }

        "system.mode" => {
            let mode = params
                .get("mode")
                .and_then(|v| v.as_str())
                .ok_or_else(|| "missing mode (desktop|windowed|native|restore)".to_string())?;
            match mode {
                "native" => commands::enter_native_windows_mode(app.clone()),
                "restore" => commands::restore_deskgoat_mode(app.clone()),
                "desktop" | "windowed" => {
                    let mut settings = state.settings.read().clone();
                    settings.desktop_mode = mode.to_string();
                    commands::save_settings(app.clone(), state, settings)?;
                }
                _ => return Err(format!("unsupported mode: {mode}")),
            }
            Ok(json!({ "mode": mode }))
        }

        "system.theme" => {
            let theme = params
                .get("theme")
                .and_then(|v| v.as_str())
                .ok_or_else(|| "missing theme (macos-light|macos-dark|macos-clear)".to_string())?;
            if !matches!(theme, "macos-light" | "macos-dark" | "macos-clear") {
                return Err(format!("unsupported theme: {theme}"));
            }
            let mut settings = state.settings.read().clone();
            settings.theme_style = theme.to_string();
            commands::save_settings(app.clone(), state, settings)?;
            Ok(json!({ "theme": theme }))
        }

        "system.spotlight" => {
            let q = params.get("query").and_then(|v| v.as_str()).map(|s| s.to_string());
            commands::open_spotlight_with_query(app.clone(), q);
            Ok(json!({ "opened": true }))
        }

        "system.organize" => {
            commands::trigger_desktop_action(app.clone(), "auto_organize".to_string());
            Ok(json!({ "triggered": "auto_organize" }))
        }

        "system.launch" => {
            let target = params
                .get("target")
                .and_then(|v| v.as_str())
                .ok_or_else(|| "missing target".to_string())?;
            if !win32_desktop::focus_app_by_pid_or_exe(0, target, target) {
                win32_desktop::shell_open(target, false)?;
            }
            Ok(json!({ "launched": target }))
        }

        "system.toast" => {
            let msg = params
                .get("message")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let _ = app.emit("toast-message", &msg);
            Ok(json!({ "shown": true }))
        }

        "memos.list" => {
            let memos = state.db.lock().load_memos();
            serde_json::to_value(memos).map_err(|e| e.to_string())
        }

        "memos.add" => {
            let content = params
                .get("content")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            if content.is_empty() {
                return Err("随心记内容不能为空".to_string());
            }
            let mut tags: Vec<String> = params
                .get("tags")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|x| x.as_str().map(|s| s.trim().trim_start_matches('#').to_string()))
                        .filter(|s| !s.is_empty())
                        .collect()
                })
                .unwrap_or_default();
            for word in content.split_whitespace() {
                if let Some(tag) = word.strip_prefix('#') {
                    let t = tag.trim().to_string();
                    if !t.is_empty() && !tags.contains(&t) {
                        tags.push(t);
                    }
                }
            }
            let now = chrono::Utc::now().timestamp();
            let memo = crate::models::QuickMemo {
                id: uuid::Uuid::new_v4().to_string(),
                content,
                tags,
                pinned: params.get("pinned").and_then(|v| v.as_bool()).unwrap_or(false),
                color: params
                    .get("color")
                    .and_then(|v| v.as_str())
                    .unwrap_or("amber")
                    .to_string(),
                created_at: now,
                updated_at: now,
            };
            {
                let db = state.db.lock();
                db.upsert_memo(&memo)?;
            }
            let _ = app.emit("memos-updated", ());
            serde_json::to_value(memo).map_err(|e| e.to_string())
        }

        "memos.delete" => {
            let id = params.get("id").and_then(|v| v.as_str()).unwrap_or("");
            if id.is_empty() {
                return Err("missing memo id".to_string());
            }
            {
                let db = state.db.lock();
                db.delete_memo(id)?;
            }
            let _ = app.emit("memos-updated", ());
            Ok(json!({ "deleted": id }))
        }

        "projects.list" => {
            let list = state.db.lock().load_dev_projects();
            serde_json::to_value(list).map_err(|e| e.to_string())
        }

        "projects.add" => {
            let path = params
                .get("path")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            if path.is_empty() || !std::path::Path::new(&path).is_dir() {
                return Err(format!("项目目录不存在: {path}"));
            }
            let default_name = std::path::Path::new(&path)
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| "未命名项目".to_string());
            let proj = crate::models::DevProject {
                id: uuid::Uuid::new_v4().to_string(),
                name: params
                    .get("name")
                    .and_then(|v| v.as_str())
                    .filter(|s| !s.trim().is_empty())
                    .map(|s| s.trim().to_string())
                    .unwrap_or(default_name),
                path,
                cli_tool: params
                    .get("cliTool")
                    .and_then(|v| v.as_str())
                    .unwrap_or("agy")
                    .to_string(),
                notes: params
                    .get("notes")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string(),
                created_at: chrono::Utc::now().timestamp(),
            };
            {
                let db = state.db.lock();
                db.upsert_dev_project(&proj)?;
            }
            let _ = app.emit("projects-updated", ());
            serde_json::to_value(proj).map_err(|e| e.to_string())
        }

        "projects.status" => {
            let projects = state.db.lock().load_dev_projects();
            let statuses: Vec<_> = projects
                .iter()
                .map(crate::picoclaw_agent::inspect_dev_project)
                .collect();
            serde_json::to_value(statuses).map_err(|e| e.to_string())
        }

        "ops.run" => {
            let op = params.get("op").and_then(|v| v.as_str()).unwrap_or("disk_usage");
            let proj_path = params.get("projectPath").and_then(|v| v.as_str());
            let (title, detail) = crate::picoclaw_agent::run_safe_ops_action(op, proj_path)?;
            Ok(json!({ "op": op, "summary": title, "detail": detail }))
        }

        "tools.list" => {
            let custom = state.db.lock().load_custom_tool_clis();
            let list = crate::tool_cli::discover_all_tool_clis(&custom);
            serde_json::to_value(list).map_err(|e| e.to_string())
        }

        "tools.run" => {
            let tool_id = params
                .get("toolId")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            let args: Vec<String> = params
                .get("args")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|x| x.as_str().map(|s| s.to_string()))
                        .collect()
                })
                .unwrap_or_default();
            let cwd = params.get("cwd").and_then(|v| v.as_str());
            let custom = state.db.lock().load_custom_tool_clis();
            let res = crate::tool_cli::run_tool_cli(tool_id, &args, cwd, &custom, 30)?;
            serde_json::to_value(res).map_err(|e| e.to_string())
        }

        "cli_cards.list" => {
            let mut list = state.db.lock().load_cli_tool_cards();
            for b in crate::tool_cli::builtin_cli_tool_cards() {
                if !list.iter().any(|c| c.id == b.id) {
                    list.push(b);
                }
            }
            serde_json::to_value(list).map_err(|e| e.to_string())
        }

        "cli_cards.generate" => {
            let prompt = params
                .get("prompt")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            if prompt.is_empty() {
                return Err("missing prompt for cli tool card generation".to_string());
            }
            let custom = state.db.lock().load_custom_tool_clis();
            let card = crate::tool_cli::generate_local_cli_tool_card(prompt, &custom);
            {
                let db = state.db.lock();
                db.upsert_cli_tool_card(&card)?;
            }
            let _ = app.emit("cli-cards-updated", ());
            serde_json::to_value(card).map_err(|e| e.to_string())
        }

        "automations.list" => {
            let mut list = state.db.lock().load_cli_automations();
            for b in crate::tool_cli::builtin_cli_automations() {
                if !list.iter().any(|r| r.id == b.id) {
                    list.push(b);
                }
            }
            serde_json::to_value(list).map_err(|e| e.to_string())
        }

        "automations.run" => {
            let recipe_id = params
                .get("recipeId")
                .and_then(|v| v.as_str())
                .unwrap_or("auto-daily-health");
            let cwd = params.get("cwd").and_then(|v| v.as_str());
            let (recipes, custom) = {
                let db = state.db.lock();
                let mut r = db.load_cli_automations();
                for b in crate::tool_cli::builtin_cli_automations() {
                    if !r.iter().any(|x| x.id == b.id) {
                        r.push(b);
                    }
                }
                (r, db.load_custom_tool_clis())
            };
            let recipe = recipes
                .into_iter()
                .find(|r| r.id == recipe_id || r.name.contains(recipe_id))
                .ok_or_else(|| format!("automation recipe not found: {recipe_id}"))?;
            let res = crate::tool_cli::run_cli_automation_recipe(&recipe, cwd, &custom);
            let _ = app.emit("cli-automations-updated", ());
            serde_json::to_value(res).map_err(|e| e.to_string())
        }

        _ => Err(format!("unknown bridge method: {method}")),
    }
}

/// Client helper used by DeskGoat CLI & MCP server to talk to the live running DeskGoat instance.
pub fn call_live_bridge(method: &str, params: Value) -> Result<Value, String> {
    let meta = read_bridge_metadata().ok_or_else(|| {
        "DeskGoat 未运行或本地桥接未启动（请先启动 DeskGoat 桌面客户端）".to_string()
    })?;

    let mut stream = TcpStream::connect_timeout(
        &format!("127.0.0.1:{}", meta.port).parse().unwrap(),
        Duration::from_millis(800),
    )
    .map_err(|_| "无法连接正在运行的 DeskGoat 实例（请确认 DeskGoat 已启动）".to_string())?;
    let _ = stream.set_read_timeout(Some(Duration::from_secs(35)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(3)));

    let req = json!({
        "token": meta.token,
        "method": method,
        "params": params,
    });
    let line = serde_json::to_string(&req).map_err(|e| e.to_string())?;
    writeln!(stream, "{line}").map_err(|e| format!("发送请求失败: {e}"))?;
    stream.flush().map_err(|e| format!("刷新连接失败: {e}"))?;

    let mut reader = BufReader::new(stream);
    let mut resp_line = String::new();
    reader
        .read_line(&mut resp_line)
        .map_err(|e| format!("读取响应失败: {e}"))?;
    let parsed: Value = serde_json::from_str(resp_line.trim())
        .map_err(|e| format!("解析桥接响应失败: {e}"))?;

    if parsed.get("ok").and_then(|v| v.as_bool()).unwrap_or(false) {
        Ok(parsed.get("result").cloned().unwrap_or(Value::Null))
    } else {
        Err(parsed
            .get("error")
            .and_then(|v| v.as_str())
            .unwrap_or("未知错误")
            .to_string())
    }
}
