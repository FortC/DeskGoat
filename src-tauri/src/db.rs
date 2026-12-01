//! Embedded SQLite WAL Local Persistence + Rotating Backup Snapshot & Export/Import Engine.
//! Stored cleanly in `%APPDATA%\DeskGoat\deskgoat.db`.

use crate::models::{
    AgentActionLog, AiCard, AiPet, AppSettings, BackupSnapshotInfo, CalendarEvent,
    CliAutomationRecipe, CliToolCard, ClipboardItem, DevProject, DockItem, FenceItemLink,
    FullWorkspaceState, LayoutPreset, PetChatMessage, QuickMemo, TodoItem, ToolCliEntry,
    WidgetRecord,
};
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

pub struct Database {
    conn: Connection,
    pub data_dir: PathBuf,
}

impl Database {
    pub fn open_default() -> Result<Self, String> {
        let data_dir = dirs::data_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("DeskGoat");
        fs::create_dir_all(&data_dir).map_err(|e| format!("创建数据目录失败: {e}"))?;
        let db_path = data_dir.join("deskgoat.db");
        Self::open_at(&db_path, data_dir)
    }

    pub fn open_at(db_path: &Path, data_dir: PathBuf) -> Result<Self, String> {
        let conn = Connection::open(db_path).map_err(|e| format!("打开 SQLite 失败: {e}"))?;
        conn.pragma_update(None, "journal_mode", "WAL")
            .map_err(|e| format!("开启 WAL 失败: {e}"))?;
        conn.pragma_update(None, "synchronous", "NORMAL")
            .map_err(|e| format!("配置同步模式失败: {e}"))?;
        conn.pragma_update(None, "busy_timeout", 5000).ok();
        conn.pragma_update(None, "cache_size", -2000).ok();
        conn.pragma_update(None, "temp_store", "MEMORY").ok();
        conn.pragma_update(None, "foreign_keys", "ON").ok();

        let db = Self { conn, data_dir };
        db.init_schema()?;
        Ok(db)
    }

    fn init_schema(&self) -> Result<(), String> {
        self.conn
            .execute_batch(
                r#"
                CREATE TABLE IF NOT EXISTS kv_settings (
                    key TEXT PRIMARY KEY,
                    value_json TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS widgets (
                    id TEXT PRIMARY KEY,
                    widget_type TEXT NOT NULL,
                    title TEXT NOT NULL,
                    x REAL NOT NULL,
                    y REAL NOT NULL,
                    w REAL NOT NULL,
                    h REAL NOT NULL,
                    z_index INTEGER NOT NULL DEFAULT 1,
                    collapsed INTEGER NOT NULL DEFAULT 0,
                    locked INTEGER NOT NULL DEFAULT 0,
                    visible INTEGER NOT NULL DEFAULT 1,
                    config_json TEXT NOT NULL DEFAULT '{}'
                );

                CREATE TABLE IF NOT EXISTS fence_items (
                    id TEXT PRIMARY KEY,
                    widget_id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    target TEXT NOT NULL,
                    item_type TEXT NOT NULL,
                    category TEXT NOT NULL,
                    icon_url TEXT,
                    sort_order INTEGER NOT NULL DEFAULT 0
                );

                CREATE TABLE IF NOT EXISTS todos (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    note TEXT NOT NULL DEFAULT '',
                    done INTEGER NOT NULL DEFAULT 0,
                    priority TEXT NOT NULL DEFAULT 'medium',
                    due_date TEXT,
                    tag TEXT NOT NULL DEFAULT '',
                    created_at INTEGER NOT NULL,
                    completed_at INTEGER
                );

                CREATE TABLE IF NOT EXISTS calendar_events (
                    id TEXT PRIMARY KEY,
                    date TEXT NOT NULL,
                    title TEXT NOT NULL,
                    time TEXT,
                    color TEXT NOT NULL DEFAULT '#38bdf8',
                    note TEXT NOT NULL DEFAULT ''
                );

                CREATE TABLE IF NOT EXISTS dock_items (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    target TEXT NOT NULL,
                    item_type TEXT NOT NULL,
                    icon_url TEXT,
                    badge_color TEXT,
                    sort_order INTEGER NOT NULL DEFAULT 0
                );

                CREATE TABLE IF NOT EXISTS ai_cards (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    style_preset TEXT NOT NULL DEFAULT 'glass',
                    prompt TEXT NOT NULL DEFAULT '',
                    html TEXT NOT NULL,
                    css TEXT NOT NULL,
                    js TEXT NOT NULL DEFAULT '',
                    default_w REAL NOT NULL DEFAULT 320,
                    default_h REAL NOT NULL DEFAULT 220,
                    created_at INTEGER NOT NULL,
                    updated_at INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS card_kv (
                    card_id TEXT NOT NULL,
                    kv_key TEXT NOT NULL,
                    value_json TEXT NOT NULL,
                    PRIMARY KEY (card_id, kv_key)
                );

                CREATE TABLE IF NOT EXISTS layout_presets (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    created_at INTEGER NOT NULL,
                    payload_json TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS clipboard_history (
                    id TEXT PRIMARY KEY,
                    content TEXT NOT NULL UNIQUE,
                    preview TEXT NOT NULL,
                    char_count INTEGER NOT NULL DEFAULT 0,
                    pinned INTEGER NOT NULL DEFAULT 0,
                    created_at INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS ai_pets (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    role_title TEXT NOT NULL DEFAULT '',
                    personality TEXT NOT NULL DEFAULT '',
                    system_prompt TEXT NOT NULL DEFAULT '',
                    greeting TEXT NOT NULL DEFAULT '',
                    svg_markup TEXT NOT NULL,
                    accent_color TEXT NOT NULL DEFAULT '#007AFF',
                    is_builtin INTEGER NOT NULL DEFAULT 0,
                    created_at INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS pet_chat_messages (
                    id TEXT PRIMARY KEY,
                    pet_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    created_at INTEGER NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_pet_chat_pet_time
                    ON pet_chat_messages (pet_id, created_at ASC);

                CREATE TABLE IF NOT EXISTS quick_memos (
                    id TEXT PRIMARY KEY,
                    content TEXT NOT NULL,
                    tags_json TEXT NOT NULL DEFAULT '[]',
                    pinned INTEGER NOT NULL DEFAULT 0,
                    color TEXT NOT NULL DEFAULT 'amber',
                    created_at INTEGER NOT NULL,
                    updated_at INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS dev_projects (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    path TEXT NOT NULL UNIQUE,
                    cli_tool TEXT NOT NULL DEFAULT 'agy',
                    notes TEXT NOT NULL DEFAULT '',
                    created_at INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS agent_action_logs (
                    id TEXT PRIMARY KEY,
                    kind TEXT NOT NULL,
                    summary TEXT NOT NULL,
                    detail TEXT NOT NULL DEFAULT '',
                    undo_json TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'done',
                    created_at INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS custom_tool_clis (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    command TEXT NOT NULL,
                    category TEXT NOT NULL DEFAULT 'custom',
                    description TEXT NOT NULL DEFAULT '',
                    default_cwd TEXT NOT NULL DEFAULT '',
                    safety_level TEXT NOT NULL DEFAULT 'readonly',
                    enabled INTEGER NOT NULL DEFAULT 1,
                    created_at INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS cli_tool_cards (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    tool_id TEXT NOT NULL,
                    icon TEXT NOT NULL DEFAULT 'terminal',
                    accent_color TEXT NOT NULL DEFAULT '#007AFF',
                    default_cwd TEXT NOT NULL DEFAULT '',
                    params_json TEXT NOT NULL DEFAULT '[]',
                    actions_json TEXT NOT NULL DEFAULT '[]',
                    prompt TEXT NOT NULL DEFAULT '',
                    created_at INTEGER NOT NULL,
                    updated_at INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS cli_automations (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    icon TEXT NOT NULL DEFAULT '🦞',
                    default_cwd TEXT NOT NULL DEFAULT '',
                    steps_json TEXT NOT NULL DEFAULT '[]',
                    last_run_at INTEGER,
                    last_status TEXT NOT NULL DEFAULT '',
                    created_at INTEGER NOT NULL
                );
                "#,
            )
            .map_err(|e| format!("初始化表结构失败: {e}"))?;
        Ok(())
    }

    pub fn load_settings(&self) -> AppSettings {
        let row: Option<String> = self
            .conn
            .query_row(
                "SELECT value_json FROM kv_settings WHERE key = 'app_settings'",
                [],
                |r| r.get(0),
            )
            .optional()
            .unwrap_or(None);

        match row {
            Some(json) => serde_json::from_str(&json).unwrap_or_default(),
            None => AppSettings::default(),
        }
    }

    pub fn save_settings(&self, settings: &AppSettings) -> Result<(), String> {
        let json = serde_json::to_string(settings).map_err(|e| e.to_string())?;
        self.conn
            .execute(
                "INSERT INTO kv_settings (key, value_json) VALUES ('app_settings', ?1)
                 ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json",
                params![json],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_or_create_update_client_id(&self) -> String {
        let row: Option<String> = self
            .conn
            .query_row(
                "SELECT value_json FROM kv_settings WHERE key = 'update_client_id'",
                [],
                |r| r.get(0),
            )
            .optional()
            .unwrap_or(None);
        if let Some(existing) = row {
            let clean = existing.trim().trim_matches('"').to_string();
            if !clean.is_empty() {
                return clean;
            }
        }
        let fresh = uuid::Uuid::new_v4().to_string();
        let _ = self.conn.execute(
            "INSERT INTO kv_settings (key, value_json) VALUES ('update_client_id', ?1)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json",
            params![fresh],
        );
        fresh
    }

    pub fn load_widgets(&self) -> Vec<WidgetRecord> {
        let mut stmt = match self.conn.prepare(
            "SELECT id, widget_type, title, x, y, w, h, z_index, collapsed, locked, visible, config_json
             FROM widgets ORDER BY z_index ASC",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let rows = stmt
            .query_map([], |r| {
                let cfg_str: String = r.get(11)?;
                let config = serde_json::from_str(&cfg_str).unwrap_or(serde_json::json!({}));
                Ok(WidgetRecord {
                    id: r.get(0)?,
                    widget_type: r.get(1)?,
                    title: r.get(2)?,
                    x: r.get(3)?,
                    y: r.get(4)?,
                    w: r.get(5)?,
                    h: r.get(6)?,
                    z_index: r.get(7)?,
                    collapsed: r.get::<_, i32>(8)? != 0,
                    locked: r.get::<_, i32>(9)? != 0,
                    visible: r.get::<_, i32>(10)? != 0,
                    config,
                })
            })
            .ok();

        rows.map(|it| it.flatten().collect()).unwrap_or_default()
    }

    pub fn upsert_widget(&self, w: &WidgetRecord) -> Result<(), String> {
        let cfg = serde_json::to_string(&w.config).unwrap_or_else(|_| "{}".to_string());
        self.conn
            .execute(
                "INSERT INTO widgets (id, widget_type, title, x, y, w, h, z_index, collapsed, locked, visible, config_json)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
                 ON CONFLICT(id) DO UPDATE SET
                   widget_type=excluded.widget_type, title=excluded.title,
                   x=excluded.x, y=excluded.y, w=excluded.w, h=excluded.h,
                   z_index=excluded.z_index, collapsed=excluded.collapsed,
                   locked=excluded.locked, visible=excluded.visible,
                   config_json=excluded.config_json",
                params![
                    w.id,
                    w.widget_type,
                    w.title,
                    w.x,
                    w.y,
                    w.w,
                    w.h,
                    w.z_index,
                    w.collapsed as i32,
                    w.locked as i32,
                    w.visible as i32,
                    cfg
                ],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_widget(&self, id: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM widgets WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        self.conn
            .execute("DELETE FROM fence_items WHERE widget_id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn load_fence_items(&self) -> Vec<FenceItemLink> {
        let mut stmt = match self.conn.prepare(
            "SELECT id, widget_id, name, target, item_type, category, icon_url, sort_order
             FROM fence_items ORDER BY sort_order ASC, name ASC",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        stmt.query_map([], |r| {
            Ok(FenceItemLink {
                id: r.get(0)?,
                widget_id: r.get(1)?,
                name: r.get(2)?,
                target: r.get(3)?,
                item_type: r.get(4)?,
                category: r.get(5)?,
                icon_url: r.get(6)?,
                sort_order: r.get(7)?,
            })
        })
        .ok()
        .map(|it| it.flatten().collect())
        .unwrap_or_default()
    }

    pub fn save_fence_items_bulk(&self, items: &[FenceItemLink]) -> Result<(), String> {
        let tx = self.conn.unchecked_transaction().map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM fence_items", [])
            .map_err(|e| e.to_string())?;
        for item in items {
            tx.execute(
                "INSERT INTO fence_items (id, widget_id, name, target, item_type, category, icon_url, sort_order)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    item.id,
                    item.widget_id,
                    item.name,
                    item.target,
                    item.item_type,
                    item.category,
                    item.icon_url,
                    item.sort_order
                ],
            )
            .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn load_todos(&self) -> Vec<TodoItem> {
        let mut stmt = match self.conn.prepare(
            "SELECT id, title, note, done, priority, due_date, tag, created_at, completed_at
             FROM todos ORDER BY done ASC, created_at DESC",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        stmt.query_map([], |r| {
            Ok(TodoItem {
                id: r.get(0)?,
                title: r.get(1)?,
                note: r.get(2)?,
                done: r.get::<_, i32>(3)? != 0,
                priority: r.get(4)?,
                due_date: r.get(5)?,
                tag: r.get(6)?,
                created_at: r.get(7)?,
                completed_at: r.get(8)?,
            })
        })
        .ok()
        .map(|it| it.flatten().collect())
        .unwrap_or_default()
    }

    pub fn upsert_todo(&self, t: &TodoItem) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO todos (id, title, note, done, priority, due_date, tag, created_at, completed_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
                 ON CONFLICT(id) DO UPDATE SET
                   title=excluded.title, note=excluded.note, done=excluded.done,
                   priority=excluded.priority, due_date=excluded.due_date,
                   tag=excluded.tag, completed_at=excluded.completed_at",
                params![
                    t.id,
                    t.title,
                    t.note,
                    t.done as i32,
                    t.priority,
                    t.due_date,
                    t.tag,
                    t.created_at,
                    t.completed_at
                ],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_todo(&self, id: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM todos WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn load_calendar_events(&self) -> Vec<CalendarEvent> {
        let mut stmt = match self.conn.prepare(
            "SELECT id, date, title, time, color, note FROM calendar_events ORDER BY date ASC, time ASC",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        stmt.query_map([], |r| {
            Ok(CalendarEvent {
                id: r.get(0)?,
                date: r.get(1)?,
                title: r.get(2)?,
                time: r.get(3)?,
                color: r.get(4)?,
                note: r.get(5)?,
            })
        })
        .ok()
        .map(|it| it.flatten().collect())
        .unwrap_or_default()
    }

    pub fn upsert_calendar_event(&self, ev: &CalendarEvent) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO calendar_events (id, date, title, time, color, note)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)
                 ON CONFLICT(id) DO UPDATE SET
                   date=excluded.date, title=excluded.title, time=excluded.time,
                   color=excluded.color, note=excluded.note",
                params![ev.id, ev.date, ev.title, ev.time, ev.color, ev.note],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_calendar_event(&self, id: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM calendar_events WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn load_dock_items(&self) -> Vec<DockItem> {
        let mut stmt = match self.conn.prepare(
            "SELECT id, name, target, item_type, icon_url, badge_color, sort_order
             FROM dock_items ORDER BY sort_order ASC",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        stmt.query_map([], |r| {
            Ok(DockItem {
                id: r.get(0)?,
                name: r.get(1)?,
                target: r.get(2)?,
                item_type: r.get(3)?,
                icon_url: r.get(4)?,
                badge_color: r.get(5)?,
                sort_order: r.get(6)?,
            })
        })
        .ok()
        .map(|it| it.flatten().collect())
        .unwrap_or_default()
    }

    pub fn save_dock_items_bulk(&self, items: &[DockItem]) -> Result<(), String> {
        let tx = self.conn.unchecked_transaction().map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM dock_items", [])
            .map_err(|e| e.to_string())?;
        for item in items {
            tx.execute(
                "INSERT INTO dock_items (id, name, target, item_type, icon_url, badge_color, sort_order)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![
                    item.id,
                    item.name,
                    item.target,
                    item.item_type,
                    item.icon_url,
                    item.badge_color,
                    item.sort_order
                ],
            )
            .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn load_ai_cards(&self) -> Vec<AiCard> {
        let mut stmt = match self.conn.prepare(
            "SELECT id, title, description, style_preset, prompt, html, css, js, default_w, default_h, created_at, updated_at
             FROM ai_cards ORDER BY updated_at DESC",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        stmt.query_map([], |r| {
            Ok(AiCard {
                id: r.get(0)?,
                title: r.get(1)?,
                description: r.get(2)?,
                style_preset: r.get(3)?,
                prompt: r.get(4)?,
                html: r.get(5)?,
                css: r.get(6)?,
                js: r.get(7)?,
                default_w: r.get(8)?,
                default_h: r.get(9)?,
                created_at: r.get(10)?,
                updated_at: r.get(11)?,
            })
        })
        .ok()
        .map(|it| it.flatten().collect())
        .unwrap_or_default()
    }

    pub fn upsert_ai_card(&self, c: &AiCard) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO ai_cards (id, title, description, style_preset, prompt, html, css, js, default_w, default_h, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
                 ON CONFLICT(id) DO UPDATE SET
                   title=excluded.title, description=excluded.description,
                   style_preset=excluded.style_preset, prompt=excluded.prompt,
                   html=excluded.html, css=excluded.css, js=excluded.js,
                   default_w=excluded.default_w, default_h=excluded.default_h,
                   updated_at=excluded.updated_at",
                params![
                    c.id,
                    c.title,
                    c.description,
                    c.style_preset,
                    c.prompt,
                    c.html,
                    c.css,
                    c.js,
                    c.default_w,
                    c.default_h,
                    c.created_at,
                    c.updated_at
                ],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_ai_card(&self, id: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM ai_cards WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        self.conn
            .execute("DELETE FROM card_kv WHERE card_id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn load_all_card_kv(&self) -> HashMap<String, HashMap<String, serde_json::Value>> {
        let mut map: HashMap<String, HashMap<String, serde_json::Value>> = HashMap::new();
        let Ok(mut stmt) = self
            .conn
            .prepare("SELECT card_id, kv_key, value_json FROM card_kv")
        else {
            return map;
        };
        if let Ok(rows) = stmt.query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
            ))
        }) {
            for (cid, key, vjson) in rows.flatten() {
                if let Ok(val) = serde_json::from_str(&vjson) {
                    map.entry(cid).or_default().insert(key, val);
                }
            }
        }
        map
    }

    pub fn set_card_kv(&self, card_id: &str, key: &str, value: &serde_json::Value) -> Result<(), String> {
        let vjson = serde_json::to_string(value).map_err(|e| e.to_string())?;
        self.conn
            .execute(
                "INSERT INTO card_kv (card_id, kv_key, value_json) VALUES (?1, ?2, ?3)
                 ON CONFLICT(card_id, kv_key) DO UPDATE SET value_json = excluded.value_json",
                params![card_id, key, vjson],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn load_layout_presets(&self) -> Vec<LayoutPreset> {
        let Ok(mut stmt) = self
            .conn
            .prepare("SELECT payload_json FROM layout_presets ORDER BY created_at DESC")
        else {
            return Vec::new();
        };
        stmt.query_map([], |r| r.get::<_, String>(0))
            .ok()
            .map(|rows| {
                rows.flatten()
                    .filter_map(|s| serde_json::from_str::<LayoutPreset>(&s).ok())
                    .collect()
            })
            .unwrap_or_default()
    }

    pub fn upsert_layout_preset(&self, preset: &LayoutPreset) -> Result<(), String> {
        let json = serde_json::to_string(preset).map_err(|e| e.to_string())?;
        self.conn
            .execute(
                "INSERT INTO layout_presets (id, name, description, created_at, payload_json)
                 VALUES (?1, ?2, ?3, ?4, ?5)
                 ON CONFLICT(id) DO UPDATE SET
                   name=excluded.name, description=excluded.description,
                   created_at=excluded.created_at, payload_json=excluded.payload_json",
                params![
                    preset.id,
                    preset.name,
                    preset.description,
                    preset.created_at,
                    json
                ],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_layout_preset(&self, id: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM layout_presets WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn export_full_state(&self) -> FullWorkspaceState {
        FullWorkspaceState {
            settings: self.load_settings(),
            widgets: self.load_widgets(),
            fence_items: self.load_fence_items(),
            todos: self.load_todos(),
            calendar_events: self.load_calendar_events(),
            dock_items: self.load_dock_items(),
            ai_cards: self.load_ai_cards(),
            card_kv: self.load_all_card_kv(),
            layout_presets: self.load_layout_presets(),
            ai_pets: self.load_ai_pets(),
            memos: self.load_memos(),
            dev_projects: self.load_dev_projects(),
            custom_tool_clis: self.load_custom_tool_clis(),
            cli_tool_cards: self.load_cli_tool_cards(),
            cli_automations: self.load_cli_automations(),
        }
    }

    pub fn import_full_state(&self, data: &FullWorkspaceState) -> Result<(), String> {
        self.save_settings(&data.settings)?;
        let tx = self.conn.unchecked_transaction().map_err(|e| e.to_string())?;
        tx.execute_batch(
            "DELETE FROM widgets; DELETE FROM fence_items; DELETE FROM todos;
             DELETE FROM calendar_events; DELETE FROM dock_items;
             DELETE FROM ai_cards; DELETE FROM card_kv;",
        )
        .map_err(|e| e.to_string())?;

        for w in &data.widgets {
            let cfg = serde_json::to_string(&w.config).unwrap_or_else(|_| "{}".to_string());
            tx.execute(
                "INSERT INTO widgets (id, widget_type, title, x, y, w, h, z_index, collapsed, locked, visible, config_json)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)",
                params![w.id, w.widget_type, w.title, w.x, w.y, w.w, w.h, w.z_index, w.collapsed as i32, w.locked as i32, w.visible as i32, cfg],
            ).map_err(|e| e.to_string())?;
        }
        for fi in &data.fence_items {
            tx.execute(
                "INSERT INTO fence_items (id, widget_id, name, target, item_type, category, icon_url, sort_order)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
                params![fi.id, fi.widget_id, fi.name, fi.target, fi.item_type, fi.category, fi.icon_url, fi.sort_order],
            ).map_err(|e| e.to_string())?;
        }
        for t in &data.todos {
            tx.execute(
                "INSERT INTO todos (id, title, note, done, priority, due_date, tag, created_at, completed_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
                params![t.id, t.title, t.note, t.done as i32, t.priority, t.due_date, t.tag, t.created_at, t.completed_at],
            ).map_err(|e| e.to_string())?;
        }
        for ev in &data.calendar_events {
            tx.execute(
                "INSERT INTO calendar_events (id, date, title, time, color, note)
                 VALUES (?1,?2,?3,?4,?5,?6)",
                params![ev.id, ev.date, ev.title, ev.time, ev.color, ev.note],
            ).map_err(|e| e.to_string())?;
        }
        for di in &data.dock_items {
            tx.execute(
                "INSERT INTO dock_items (id, name, target, item_type, icon_url, badge_color, sort_order)
                 VALUES (?1,?2,?3,?4,?5,?6,?7)",
                params![di.id, di.name, di.target, di.item_type, di.icon_url, di.badge_color, di.sort_order],
            ).map_err(|e| e.to_string())?;
        }
        for c in &data.ai_cards {
            tx.execute(
                "INSERT INTO ai_cards (id, title, description, style_preset, prompt, html, css, js, default_w, default_h, created_at, updated_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)",
                params![c.id, c.title, c.description, c.style_preset, c.prompt, c.html, c.css, c.js, c.default_w, c.default_h, c.created_at, c.updated_at],
            ).map_err(|e| e.to_string())?;
        }
        for (cid, kv_map) in &data.card_kv {
            for (k, v) in kv_map {
                let vjson = serde_json::to_string(v).unwrap_or_else(|_| "null".to_string());
                tx.execute(
                    "INSERT INTO card_kv (card_id, kv_key, value_json) VALUES (?1,?2,?3)",
                    params![cid, k, vjson],
                ).map_err(|e| e.to_string())?;
            }
        }
        tx.execute("DELETE FROM layout_presets", []).ok();
        for lp in &data.layout_presets {
            if let Ok(json) = serde_json::to_string(lp) {
                tx.execute(
                    "INSERT INTO layout_presets (id, name, description, created_at, payload_json) VALUES (?1,?2,?3,?4,?5)",
                    params![lp.id, lp.name, lp.description, lp.created_at, json],
                ).map_err(|e| e.to_string())?;
            }
        }
        if !data.ai_pets.is_empty() {
            tx.execute("DELETE FROM ai_pets", []).ok();
            for p in &data.ai_pets {
                tx.execute(
                    "INSERT INTO ai_pets (id, name, role_title, personality, system_prompt, greeting, svg_markup, accent_color, is_builtin, created_at)
                     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
                    params![
                        p.id,
                        p.name,
                        p.role_title,
                        p.personality,
                        p.system_prompt,
                        p.greeting,
                        p.svg_markup,
                        p.accent_color,
                        p.is_builtin as i32,
                        p.created_at
                    ],
                )
                .map_err(|e| e.to_string())?;
            }
        }
        if !data.memos.is_empty() {
            tx.execute("DELETE FROM quick_memos", []).ok();
            for m in &data.memos {
                let tags_json = serde_json::to_string(&m.tags).unwrap_or_else(|_| "[]".to_string());
                tx.execute(
                    "INSERT INTO quick_memos (id, content, tags_json, pinned, color, created_at, updated_at)
                     VALUES (?1,?2,?3,?4,?5,?6,?7)",
                    params![m.id, m.content, tags_json, m.pinned as i32, m.color, m.created_at, m.updated_at],
                )
                .map_err(|e| e.to_string())?;
            }
        }
        if !data.dev_projects.is_empty() {
            tx.execute("DELETE FROM dev_projects", []).ok();
            for dp in &data.dev_projects {
                tx.execute(
                    "INSERT INTO dev_projects (id, name, path, cli_tool, notes, created_at)
                     VALUES (?1,?2,?3,?4,?5,?6)",
                    params![dp.id, dp.name, dp.path, dp.cli_tool, dp.notes, dp.created_at],
                )
                .map_err(|e| e.to_string())?;
            }
        }
        if !data.custom_tool_clis.is_empty() {
            tx.execute("DELETE FROM custom_tool_clis", []).ok();
            for t in &data.custom_tool_clis {
                tx.execute(
                    "INSERT INTO custom_tool_clis (id, name, command, category, description, default_cwd, safety_level, enabled, created_at)
                     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
                    params![t.id, t.name, t.command, t.category, t.description, t.default_cwd, t.safety_level, t.enabled as i32, t.created_at],
                )
                .map_err(|e| e.to_string())?;
            }
        }
        if !data.cli_tool_cards.is_empty() {
            tx.execute("DELETE FROM cli_tool_cards", []).ok();
            for c in &data.cli_tool_cards {
                let pj = serde_json::to_string(&c.params).unwrap_or_else(|_| "[]".to_string());
                let aj = serde_json::to_string(&c.actions).unwrap_or_else(|_| "[]".to_string());
                tx.execute(
                    "INSERT INTO cli_tool_cards (id, title, description, tool_id, icon, accent_color, default_cwd, params_json, actions_json, prompt, created_at, updated_at)
                     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)",
                    params![c.id, c.title, c.description, c.tool_id, c.icon, c.accent_color, c.default_cwd, pj, aj, c.prompt, c.created_at, c.updated_at],
                )
                .map_err(|e| e.to_string())?;
            }
        }
        if !data.cli_automations.is_empty() {
            tx.execute("DELETE FROM cli_automations", []).ok();
            for r in &data.cli_automations {
                let sj = serde_json::to_string(&r.steps).unwrap_or_else(|_| "[]".to_string());
                tx.execute(
                    "INSERT INTO cli_automations (id, name, description, icon, default_cwd, steps_json, last_run_at, last_status, created_at)
                     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
                    params![r.id, r.name, r.description, r.icon, r.default_cwd, sj, r.last_run_at, r.last_status, r.created_at],
                )
                .map_err(|e| e.to_string())?;
            }
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    // ---------- AI Desktop Pets & Chat History ----------

    pub fn load_ai_pets(&self) -> Vec<AiPet> {
        let mut stmt = match self.conn.prepare(
            "SELECT id, name, role_title, personality, system_prompt, greeting, svg_markup, accent_color, is_builtin, created_at
             FROM ai_pets ORDER BY is_builtin DESC, created_at DESC",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let rows = stmt
            .query_map([], |r| {
                Ok(AiPet {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    role_title: r.get(2)?,
                    personality: r.get(3)?,
                    system_prompt: r.get(4)?,
                    greeting: r.get(5)?,
                    svg_markup: r.get(6)?,
                    accent_color: r.get(7)?,
                    is_builtin: r.get::<_, i32>(8)? != 0,
                    created_at: r.get(9)?,
                })
            })
            .ok();
        rows.map(|it| it.flatten().collect()).unwrap_or_default()
    }

    pub fn upsert_ai_pet(&self, pet: &AiPet) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO ai_pets (id, name, role_title, personality, system_prompt, greeting, svg_markup, accent_color, is_builtin, created_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)
                 ON CONFLICT(id) DO UPDATE SET
                   name=excluded.name, role_title=excluded.role_title,
                   personality=excluded.personality, system_prompt=excluded.system_prompt,
                   greeting=excluded.greeting, svg_markup=excluded.svg_markup,
                   accent_color=excluded.accent_color, is_builtin=excluded.is_builtin",
                params![
                    pet.id,
                    pet.name,
                    pet.role_title,
                    pet.personality,
                    pet.system_prompt,
                    pet.greeting,
                    pet.svg_markup,
                    pet.accent_color,
                    pet.is_builtin as i32,
                    pet.created_at
                ],
            )
            .map_err(|e| format!("保存桌宠失败: {e}"))?;
        Ok(())
    }

    pub fn delete_ai_pet(&self, id: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM ai_pets WHERE id = ?1", params![id])
            .map_err(|e| format!("删除桌宠失败: {e}"))?;
        let _ = self.conn.execute(
            "DELETE FROM pet_chat_messages WHERE pet_id = ?1",
            params![id],
        );
        Ok(())
    }

    pub fn load_pet_messages(&self, pet_id: &str, limit: usize) -> Vec<PetChatMessage> {
        let mut stmt = match self.conn.prepare(
            "SELECT id, pet_id, role, content, created_at
             FROM (
                 SELECT id, pet_id, role, content, created_at
                 FROM pet_chat_messages
                 WHERE pet_id = ?1
                 ORDER BY created_at DESC
                 LIMIT ?2
             )
             ORDER BY created_at ASC",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let rows = stmt
            .query_map(params![pet_id, limit as i64], |r| {
                Ok(PetChatMessage {
                    id: r.get(0)?,
                    pet_id: r.get(1)?,
                    role: r.get(2)?,
                    content: r.get(3)?,
                    created_at: r.get(4)?,
                })
            })
            .ok();
        rows.map(|it| it.flatten().collect()).unwrap_or_default()
    }

    pub fn save_pet_message(&self, msg: &PetChatMessage) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO pet_chat_messages (id, pet_id, role, content, created_at)
                 VALUES (?1,?2,?3,?4,?5)
                 ON CONFLICT(id) DO UPDATE SET content=excluded.content",
                params![msg.id, msg.pet_id, msg.role, msg.content, msg.created_at],
            )
            .map_err(|e| format!("保存桌宠消息失败: {e}"))?;
        // Cap per-pet chat history at 40 messages to keep SQLite compact
        let _ = self.conn.execute(
            "DELETE FROM pet_chat_messages WHERE pet_id = ?1 AND id NOT IN (
                SELECT id FROM pet_chat_messages WHERE pet_id = ?1 ORDER BY created_at DESC LIMIT 40
            )",
            params![msg.pet_id],
        );
        Ok(())
    }

    pub fn clear_pet_messages(&self, pet_id: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM pet_chat_messages WHERE pet_id = ?1", params![pet_id])
            .map_err(|e| format!("清空对话失败: {e}"))?;
        Ok(())
    }

    // ---------- Clipboard History ----------

    pub fn push_clipboard_text(&self, content: &str) -> Result<ClipboardItem, String> {
        let trimmed = content.trim();
        if trimmed.is_empty() {
            return Err("空剪贴板内容".to_string());
        }
        let now = Utc::now().timestamp();
        let char_count = content.chars().count();
        let preview: String = trimmed
            .replace(['\r', '\n', '\t'], " ")
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
            .chars()
            .take(120)
            .collect();

        // Deduplicate: bump existing item's timestamp if identical text was copied again
        let existing: Option<(String, bool)> = self
            .conn
            .query_row(
                "SELECT id, pinned FROM clipboard_history WHERE content = ?1",
                params![content],
                |r| Ok((r.get::<_, String>(0)?, r.get::<_, i32>(1)? != 0)),
            )
            .optional()
            .unwrap_or(None);

        let item = if let Some((id, pinned)) = existing {
            self.conn
                .execute(
                    "UPDATE clipboard_history SET created_at = ?1, preview = ?2 WHERE id = ?3",
                    params![now, preview, id],
                )
                .map_err(|e| format!("更新剪贴板记录失败: {e}"))?;
            ClipboardItem {
                id,
                content: content.to_string(),
                preview,
                char_count,
                pinned,
                created_at: now,
            }
        } else {
            let id = format!("cb-{}", uuid::Uuid::new_v4().simple());
            self.conn
                .execute(
                    "INSERT INTO clipboard_history (id, content, preview, char_count, pinned, created_at)
                     VALUES (?1, ?2, ?3, ?4, 0, ?5)",
                    params![id, content, preview, char_count as i64, now],
                )
                .map_err(|e| format!("写入剪贴板历史失败: {e}"))?;

            // Cap unpinned history cleanly at 60 items so SQLite DB stays ultra-lean
            let _ = self.conn.execute(
                "DELETE FROM clipboard_history WHERE pinned = 0 AND id NOT IN (
                    SELECT id FROM clipboard_history WHERE pinned = 0 ORDER BY created_at DESC LIMIT 60
                )",
                [],
            );

            ClipboardItem {
                id,
                content: content.to_string(),
                preview,
                char_count,
                pinned: false,
                created_at: now,
            }
        };

        Ok(item)
    }

    pub fn load_clipboard_history(&self, limit: usize) -> Vec<ClipboardItem> {
        let mut stmt = match self.conn.prepare(
            "SELECT id, content, preview, char_count, pinned, created_at
             FROM clipboard_history
             ORDER BY pinned DESC, created_at DESC
             LIMIT ?1",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };

        let rows = stmt.query_map(params![limit as i64], |r| {
            Ok(ClipboardItem {
                id: r.get(0)?,
                content: r.get(1)?,
                preview: r.get(2)?,
                char_count: r.get::<_, i64>(3)? as usize,
                pinned: r.get::<_, i32>(4)? != 0,
                created_at: r.get(5)?,
            })
        });

        match rows {
            Ok(iter) => iter.flatten().collect(),
            Err(_) => Vec::new(),
        }
    }

    pub fn toggle_clipboard_pin(&self, id: &str) -> Result<bool, String> {
        let cur: Option<i32> = self
            .conn
            .query_row(
                "SELECT pinned FROM clipboard_history WHERE id = ?1",
                params![id],
                |r| r.get(0),
            )
            .optional()
            .unwrap_or(None);
        let next = if cur.unwrap_or(0) == 0 { 1 } else { 0 };
        self.conn
            .execute(
                "UPDATE clipboard_history SET pinned = ?1 WHERE id = ?2",
                params![next, id],
            )
            .map_err(|e| format!("更新收藏状态失败: {e}"))?;
        Ok(next != 0)
    }

    pub fn delete_clipboard_entry(&self, id: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM clipboard_history WHERE id = ?1", params![id])
            .map_err(|e| format!("删除剪贴板记录失败: {e}"))?;
        Ok(())
    }

    pub fn clear_unpinned_clipboard(&self) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM clipboard_history WHERE pinned = 0", [])
            .map_err(|e| format!("清空剪贴板失败: {e}"))?;
        Ok(())
    }

    // ---------- Quick Memos (随心记) ----------

    pub fn load_memos(&self) -> Vec<QuickMemo> {
        let mut stmt = match self.conn.prepare(
            "SELECT id, content, tags_json, pinned, color, created_at, updated_at
             FROM quick_memos
             ORDER BY pinned DESC, updated_at DESC",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let rows = stmt
            .query_map([], |r| {
                let tags_str: String = r.get(2)?;
                let tags: Vec<String> = serde_json::from_str(&tags_str).unwrap_or_default();
                Ok(QuickMemo {
                    id: r.get(0)?,
                    content: r.get(1)?,
                    tags,
                    pinned: r.get::<_, i32>(3)? != 0,
                    color: r.get(4)?,
                    created_at: r.get(5)?,
                    updated_at: r.get(6)?,
                })
            })
            .ok();
        rows.map(|it| it.flatten().collect()).unwrap_or_default()
    }

    pub fn upsert_memo(&self, memo: &QuickMemo) -> Result<(), String> {
        let tags_json = serde_json::to_string(&memo.tags).unwrap_or_else(|_| "[]".to_string());
        self.conn
            .execute(
                "INSERT INTO quick_memos (id, content, tags_json, pinned, color, created_at, updated_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7)
                 ON CONFLICT(id) DO UPDATE SET
                   content=excluded.content, tags_json=excluded.tags_json,
                   pinned=excluded.pinned, color=excluded.color, updated_at=excluded.updated_at",
                params![
                    memo.id,
                    memo.content,
                    tags_json,
                    memo.pinned as i32,
                    memo.color,
                    memo.created_at,
                    memo.updated_at
                ],
            )
            .map_err(|e| format!("保存随心记失败: {e}"))?;
        Ok(())
    }

    pub fn delete_memo(&self, id: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM quick_memos WHERE id = ?1", params![id])
            .map_err(|e| format!("删除随心记失败: {e}"))?;
        Ok(())
    }

    // ---------- Dev Projects (开发项目进度) ----------

    pub fn load_dev_projects(&self) -> Vec<DevProject> {
        let mut stmt = match self.conn.prepare(
            "SELECT id, name, path, cli_tool, notes, created_at
             FROM dev_projects
             ORDER BY created_at DESC",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let rows = stmt
            .query_map([], |r| {
                Ok(DevProject {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    path: r.get(2)?,
                    cli_tool: r.get(3)?,
                    notes: r.get(4)?,
                    created_at: r.get(5)?,
                })
            })
            .ok();
        rows.map(|it| it.flatten().collect()).unwrap_or_default()
    }

    pub fn upsert_dev_project(&self, project: &DevProject) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO dev_projects (id, name, path, cli_tool, notes, created_at)
                 VALUES (?1,?2,?3,?4,?5,?6)
                 ON CONFLICT(path) DO UPDATE SET
                   name=excluded.name, cli_tool=excluded.cli_tool, notes=excluded.notes",
                params![
                    project.id,
                    project.name,
                    project.path,
                    project.cli_tool,
                    project.notes,
                    project.created_at
                ],
            )
            .map_err(|e| format!("保存开发项目失败: {e}"))?;
        Ok(())
    }

    pub fn delete_dev_project(&self, id: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM dev_projects WHERE id = ?1", params![id])
            .map_err(|e| format!("删除开发项目失败: {e}"))?;
        Ok(())
    }

    // ---------- PicoClaw Agent Action Audit & Undo Logs ----------

    pub fn insert_agent_log(
        &self,
        id: &str,
        kind: &str,
        summary: &str,
        detail: &str,
        undo_json: &str,
    ) -> Result<(), String> {
        let now = Utc::now().timestamp();
        self.conn
            .execute(
                "INSERT INTO agent_action_logs (id, kind, summary, detail, undo_json, status, created_at)
                 VALUES (?1,?2,?3,?4,?5,'done',?6)",
                params![id, kind, summary, detail, undo_json, now],
            )
            .map_err(|e| format!("记录运维日志失败: {e}"))?;
        // Cap log table at 60 recent entries
        let _ = self.conn.execute(
            "DELETE FROM agent_action_logs WHERE id NOT IN (
                SELECT id FROM agent_action_logs ORDER BY created_at DESC LIMIT 60
            )",
            [],
        );
        Ok(())
    }

    pub fn load_agent_logs(&self, limit: usize) -> Vec<AgentActionLog> {
        let mut stmt = match self.conn.prepare(
            "SELECT id, kind, summary, detail, undo_json, status, created_at
             FROM agent_action_logs
             ORDER BY created_at DESC
             LIMIT ?1",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let rows = stmt
            .query_map(params![limit as i64], |r| {
                let undo_json: String = r.get(4)?;
                let status: String = r.get(5)?;
                Ok(AgentActionLog {
                    id: r.get(0)?,
                    kind: r.get(1)?,
                    summary: r.get(2)?,
                    detail: r.get(3)?,
                    can_undo: !undo_json.trim().is_empty() && status == "done",
                    status,
                    created_at: r.get(6)?,
                })
            })
            .ok();
        rows.map(|it| it.flatten().collect()).unwrap_or_default()
    }

    pub fn get_agent_log_undo_json(&self, id: &str) -> Option<String> {
        self.conn
            .query_row(
                "SELECT undo_json FROM agent_action_logs WHERE id = ?1 AND status = 'done'",
                params![id],
                |r| r.get(0),
            )
            .optional()
            .unwrap_or(None)
            .filter(|s: &String| !s.trim().is_empty())
    }

    pub fn mark_agent_log_status(&self, id: &str, status: &str) -> Result<(), String> {
        self.conn
            .execute(
                "UPDATE agent_action_logs SET status = ?1 WHERE id = ?2",
                params![status, id],
            )
            .map_err(|e| format!("更新日志状态失败: {e}"))?;
        Ok(())
    }

    // ---------- Custom Tool CLIs, CLI Tool Cards & PicoClaw Automations ----------

    pub fn load_custom_tool_clis(&self) -> Vec<ToolCliEntry> {
        let mut stmt = match self.conn.prepare(
            "SELECT id, name, command, category, description, default_cwd, safety_level, enabled, created_at
             FROM custom_tool_clis ORDER BY created_at DESC",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let rows = stmt
            .query_map([], |r| {
                Ok(ToolCliEntry {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    command: r.get(2)?,
                    resolved_path: String::new(),
                    category: r.get(3)?,
                    description: r.get(4)?,
                    installed: false,
                    is_custom: true,
                    default_cwd: r.get(5)?,
                    safety_level: r.get(6)?,
                    enabled: r.get::<_, i32>(7)? != 0,
                    created_at: r.get(8)?,
                })
            })
            .ok();
        rows.map(|it| it.flatten().collect()).unwrap_or_default()
    }

    pub fn upsert_custom_tool_cli(&self, t: &ToolCliEntry) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO custom_tool_clis (id, name, command, category, description, default_cwd, safety_level, enabled, created_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)
                 ON CONFLICT(id) DO UPDATE SET
                   name=excluded.name, command=excluded.command, category=excluded.category,
                   description=excluded.description, default_cwd=excluded.default_cwd,
                   safety_level=excluded.safety_level, enabled=excluded.enabled",
                params![
                    t.id,
                    t.name,
                    t.command,
                    t.category,
                    t.description,
                    t.default_cwd,
                    t.safety_level,
                    t.enabled as i32,
                    t.created_at
                ],
            )
            .map_err(|e| format!("保存自定义工具 CLI 失败: {e}"))?;
        Ok(())
    }

    pub fn delete_custom_tool_cli(&self, id: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM custom_tool_clis WHERE id = ?1", params![id])
            .map_err(|e| format!("删除自定义工具 CLI 失败: {e}"))?;
        Ok(())
    }

    pub fn load_cli_tool_cards(&self) -> Vec<CliToolCard> {
        let mut stmt = match self.conn.prepare(
            "SELECT id, title, description, tool_id, icon, accent_color, default_cwd, params_json, actions_json, prompt, created_at, updated_at
             FROM cli_tool_cards ORDER BY updated_at DESC",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let rows = stmt
            .query_map([], |r| {
                let pj: String = r.get(7)?;
                let aj: String = r.get(8)?;
                Ok(CliToolCard {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    description: r.get(2)?,
                    tool_id: r.get(3)?,
                    icon: r.get(4)?,
                    accent_color: r.get(5)?,
                    default_cwd: r.get(6)?,
                    params: serde_json::from_str(&pj).unwrap_or_default(),
                    actions: serde_json::from_str(&aj).unwrap_or_default(),
                    prompt: r.get(9)?,
                    created_at: r.get(10)?,
                    updated_at: r.get(11)?,
                })
            })
            .ok();
        rows.map(|it| it.flatten().collect()).unwrap_or_default()
    }

    pub fn upsert_cli_tool_card(&self, c: &CliToolCard) -> Result<(), String> {
        let pj = serde_json::to_string(&c.params).unwrap_or_else(|_| "[]".to_string());
        let aj = serde_json::to_string(&c.actions).unwrap_or_else(|_| "[]".to_string());
        self.conn
            .execute(
                "INSERT INTO cli_tool_cards (id, title, description, tool_id, icon, accent_color, default_cwd, params_json, actions_json, prompt, created_at, updated_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)
                 ON CONFLICT(id) DO UPDATE SET
                   title=excluded.title, description=excluded.description, tool_id=excluded.tool_id,
                   icon=excluded.icon, accent_color=excluded.accent_color, default_cwd=excluded.default_cwd,
                   params_json=excluded.params_json, actions_json=excluded.actions_json,
                   prompt=excluded.prompt, updated_at=excluded.updated_at",
                params![
                    c.id,
                    c.title,
                    c.description,
                    c.tool_id,
                    c.icon,
                    c.accent_color,
                    c.default_cwd,
                    pj,
                    aj,
                    c.prompt,
                    c.created_at,
                    c.updated_at
                ],
            )
            .map_err(|e| format!("保存 CLI 工具卡片失败: {e}"))?;
        Ok(())
    }

    pub fn delete_cli_tool_card(&self, id: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM cli_tool_cards WHERE id = ?1", params![id])
            .map_err(|e| format!("删除 CLI 工具卡片失败: {e}"))?;
        Ok(())
    }

    pub fn load_cli_automations(&self) -> Vec<CliAutomationRecipe> {
        let mut stmt = match self.conn.prepare(
            "SELECT id, name, description, icon, default_cwd, steps_json, last_run_at, last_status, created_at
             FROM cli_automations ORDER BY created_at DESC",
        ) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let rows = stmt
            .query_map([], |r| {
                let sj: String = r.get(5)?;
                Ok(CliAutomationRecipe {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    description: r.get(2)?,
                    icon: r.get(3)?,
                    default_cwd: r.get(4)?,
                    steps: serde_json::from_str(&sj).unwrap_or_default(),
                    last_run_at: r.get(6)?,
                    last_status: r.get(7)?,
                    created_at: r.get(8)?,
                })
            })
            .ok();
        rows.map(|it| it.flatten().collect()).unwrap_or_default()
    }

    pub fn upsert_cli_automation(&self, r: &CliAutomationRecipe) -> Result<(), String> {
        let sj = serde_json::to_string(&r.steps).unwrap_or_else(|_| "[]".to_string());
        self.conn
            .execute(
                "INSERT INTO cli_automations (id, name, description, icon, default_cwd, steps_json, last_run_at, last_status, created_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)
                 ON CONFLICT(id) DO UPDATE SET
                   name=excluded.name, description=excluded.description, icon=excluded.icon,
                   default_cwd=excluded.default_cwd, steps_json=excluded.steps_json,
                   last_run_at=excluded.last_run_at, last_status=excluded.last_status",
                params![
                    r.id,
                    r.name,
                    r.description,
                    r.icon,
                    r.default_cwd,
                    sj,
                    r.last_run_at,
                    r.last_status,
                    r.created_at
                ],
            )
            .map_err(|e| format!("保存小龙虾自动化流程失败: {e}"))?;
        Ok(())
    }

    pub fn delete_cli_automation(&self, id: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM cli_automations WHERE id = ?1", params![id])
            .map_err(|e| format!("删除自动化流程失败: {e}"))?;
        Ok(())
    }

    pub fn update_cli_automation_run_status(
        &self,
        id: &str,
        status: &str,
    ) -> Result<(), String> {
        let now = Utc::now().timestamp();
        let _ = self.conn.execute(
            "UPDATE cli_automations SET last_run_at = ?1, last_status = ?2 WHERE id = ?3",
            params![now, status, id],
        );
        Ok(())
    }

    pub fn backups_dir(&self) -> PathBuf {
        let dir = self.data_dir.join("backups");
        let _ = fs::create_dir_all(&dir);
        dir
    }

    pub fn create_snapshot(&self, prefix: &str) -> Result<BackupSnapshotInfo, String> {
        let state = self.export_full_state();
        let json = serde_json::to_string_pretty(&state).map_err(|e| e.to_string())?;
        let now = Utc::now();
        let filename = format!("{}-{}.deskgoat.json", prefix, now.format("%Y%m%d-%H%M%S"));
        let path = self.backups_dir().join(&filename);
        fs::write(&path, json.as_bytes()).map_err(|e| format!("写入快照失败: {e}"))?;

        // Rotate: keep latest 12 snapshots
        let mut snaps = self.list_snapshots();
        if snaps.len() > 12 {
            for old in snaps.drain(12..) {
                let _ = fs::remove_file(&old.path);
            }
        }

        Ok(BackupSnapshotInfo {
            filename,
            path: path.to_string_lossy().to_string(),
            size_bytes: json.len() as u64,
            created_at: now.timestamp(),
        })
    }

    pub fn list_snapshots(&self) -> Vec<BackupSnapshotInfo> {
        let mut list = Vec::new();
        if let Ok(entries) = fs::read_dir(self.backups_dir()) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.extension().and_then(|s| s.to_str()) == Some("json") {
                    if let Ok(meta) = entry.metadata() {
                        let created = meta
                            .modified()
                            .ok()
                            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                            .map(|d| d.as_secs() as i64)
                            .unwrap_or(0);
                        list.push(BackupSnapshotInfo {
                            filename: entry.file_name().to_string_lossy().to_string(),
                            path: p.to_string_lossy().to_string(),
                            size_bytes: meta.len(),
                            created_at: created,
                        });
                    }
                }
            }
        }
        list.sort_by(|a, b| b.created_at.cmp(&a.created_at));
        list
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_sqlite_persistence_and_backup_restore() {
        let tmp = std::env::temp_dir().join(format!("deskgoat-test-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&tmp).unwrap();
        let db = Database::open_at(&tmp.join("test.db"), tmp.clone()).unwrap();

        let todo = TodoItem {
            id: "t1".to_string(),
            title: "完成 DeskGoat 核心引擎".to_string(),
            note: "Rust + Win32".to_string(),
            done: false,
            priority: "high".to_string(),
            due_date: Some("2026-12-01".to_string()),
            tag: "开发".to_string(),
            created_at: 1700000000,
            completed_at: None,
        };
        db.upsert_todo(&todo).unwrap();
        db.set_card_kv("card1", "streak", &serde_json::json!(7)).unwrap();

        let snap = db.create_snapshot("unit").unwrap();
        assert!(Path::new(&snap.path).exists());

        db.delete_todo("t1").unwrap();
        assert!(db.load_todos().is_empty());

        let restored: FullWorkspaceState =
            serde_json::from_str(&fs::read_to_string(&snap.path).unwrap()).unwrap();
        db.import_full_state(&restored).unwrap();
        assert_eq!(db.load_todos().len(), 1);
        assert_eq!(db.load_todos()[0].title, "完成 DeskGoat 核心引擎");
        assert_eq!(
            db.load_all_card_kv().get("card1").unwrap().get("streak").unwrap(),
            &serde_json::json!(7)
        );

        // Verify clipboard dedup, pin preservation, and clear unpinned
        let c1 = db.push_clipboard_text("cargo build --release").unwrap();
        let c2 = db.push_clipboard_text("https://deskgoat.local").unwrap();
        let c1_dup = db.push_clipboard_text("cargo build --release").unwrap();
        assert_eq!(c1.id, c1_dup.id);
        assert_eq!(db.load_clipboard_history(20).len(), 2);
        assert!(db.toggle_clipboard_pin(&c1.id).unwrap());
        db.clear_unpinned_clipboard().unwrap();
        let remaining = db.load_clipboard_history(20);
        assert_eq!(remaining.len(), 1);
        assert_eq!(remaining[0].id, c1.id);
        assert_ne!(remaining[0].id, c2.id);

        // Verify AI Pet & Pet Chat persistence
        let pet = AiPet {
            id: "pet-custom-1".to_string(),
            name: "小橘".to_string(),
            role_title: "极客橘猫".to_string(),
            personality: "慵懒暖心".to_string(),
            system_prompt: "你是一只桌面橘猫".to_string(),
            greeting: "喵~ 今天也要加油".to_string(),
            svg_markup: "<svg viewBox=\"0 0 128 128\"><circle cx=\"64\" cy=\"64\" r=\"40\"/></svg>".to_string(),
            accent_color: "#FF9500".to_string(),
            is_builtin: false,
            created_at: 1700000001,
        };
        db.upsert_ai_pet(&pet).unwrap();
        assert_eq!(db.load_ai_pets().len(), 1);
        let m1 = PetChatMessage {
            id: "m1".to_string(),
            pet_id: pet.id.clone(),
            role: "user".to_string(),
            content: "你好".to_string(),
            created_at: 1700000002,
        };
        db.save_pet_message(&m1).unwrap();
        assert_eq!(db.load_pet_messages(&pet.id, 20).len(), 1);
        db.clear_pet_messages(&pet.id).unwrap();
        assert!(db.load_pet_messages(&pet.id, 20).is_empty());

        let _ = fs::remove_dir_all(&tmp);
    }
}
