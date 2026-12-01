//! DeskGoat Native CLI (`deskgoat-cli` / `DeskGoat.exe --cli ...`).
//!
//! Runs in fast-path BEFORE Tauri/WebView2 ever initializes (~2 MB RAM, <15ms startup),
//! talking over the authenticated loopback IPC bridge to a live DeskGoat instance (with clean
//! offline SQLite fallback for read/todo/pet/config commands).

use crate::db::Database;
use crate::ipc_bridge::call_live_bridge;
use crate::models::TodoItem;
use chrono::Utc;
use serde_json::{json, Value};
use std::fs;
use std::path::Path;

fn print_help() {
    println!(
        r#"DeskGoat CLI v{ver} — AI & 终端原生桌面控制工具

用法:
  deskgoat-cli <命令> [参数...] [--json]
  DeskGoat.exe --cli <命令> [参数...] [--json]

常用命令:
  status                             查看 DeskGoat 运行状态、硬件负载与未读消息数
  windows                            列出当前正在运行的应用窗口
  focus <hwnd|名称>                  切出并置顶已有窗口（绝不重复多开）
  tray                               列出当前 Windows 系统托盘驻留应用
  activate <名称|路径>               智能唤出托盘或已运行应用
  alerts                             查看通讯软件实时未读消息提醒（微信/新点/QQ/企微等）
  alerts-clear [appKey]              清除全部或指定应用未读红点提醒
  alerts-demo <应用名> [数量]        触发演示消息动效（便于测试红点与弹窗）
  search <关键词>                    执行 DeskGoat 全局 Spotlight 搜索
  todos                              列出桌面待办事项
  todo-add <标题> [--priority high]  新增一条桌面待办
  todo-toggle <id>                   切换待办完成状态
  clipboard                          查看最近剪贴板历史
  copy <文本>                        写入系统剪贴板
  volume [0-100|mute|unmute]         读取或设置 Windows 主音量
  theme <macos-light|macos-dark|macos-clear>   切换外观主题
  mode <desktop|windowed|native|restore>       切换桌面/窗口/原生 Windows 模式
  dock                               查看 Dock 固定应用列表
  dock-pin <路径|网址> [名称]        固定应用/文件夹/网址到 Dock 栏
  pets                               查看桌面宠物列表与当前激活桌宠
  pet-switch <petId>                 切换当前桌面宠物
  pet-speak <文本>                   让桌面宠物立即弹出气泡说话
  pet-create --name <名> --svg-file <文件> [--role <角色>] [--greeting <问候>]
                                     导入矢量 SVG 并在桌面召唤新桌宠
  launch <路径|网址>                 智能打开目标（若已运行则直接切出）
  spotlight [初始查询]               呼出 Spotlight 搜索框
  organize                           一键智能整理桌面
  tools                              列出本机探测与自定义注册的工具 CLI（git/docker/ffmpeg 等）
  tool-run <toolId> [args...]        安全执行已注册的本机工具 CLI 命令
  cli-cards                          列出桌面 CLI 工具快捷卡片
  cli-card-gen <自然语言需求>        根据自然语言生成桌面 CLI 工具快捷卡片
  automations                        列出轻量化小龙虾多步 CLI 自动化流程
  automation-run <id|名称> [目录]    运行指定的小龙虾多步自动化流程
  toast <文本>                       在 DeskGoat 桌面弹出轻提示
  mcp                                启动标准 MCP Server（JSON-RPC 2.0 stdio，供大模型接入）
  mcp-config                         输出可直接粘贴给 Antigravity / Claude / Cursor 的 MCP 配置 JSON
"#,
        ver = env!("CARGO_PKG_VERSION")
    );
}

pub fn build_mcp_client_config_json() -> Value {
    let exe = std::env::current_exe().unwrap_or_else(|_| std::path::PathBuf::from("DeskGoat.exe"));
    let dir = exe.parent().unwrap_or_else(|| Path::new("."));
    let cli_candidate = dir.join("deskgoat-cli.exe");
    let (cmd, args) = if cli_candidate.is_file() {
        (cli_candidate.to_string_lossy().to_string(), vec!["mcp"])
    } else {
        (exe.to_string_lossy().to_string(), vec!["--mcp"])
    };
    json!({
        "mcpServers": {
            "deskgoat": {
                "command": cmd,
                "args": args
            }
        }
    })
}

fn call_or_offline(method: &str, params: Value) -> Result<Value, String> {
    match call_live_bridge(method, params.clone()) {
        Ok(v) => Ok(v),
        Err(live_err) => offline_fallback(method, &params).ok_or(live_err),
    }
}

fn offline_fallback(method: &str, params: &Value) -> Option<Value> {
    match method {
        "status" => {
            let db = Database::open_default().ok()?;
            let s = db.load_settings();
            let todos = db.load_todos();
            Some(json!({
                "running": false,
                "version": env!("CARGO_PKG_VERSION"),
                "desktopMode": s.desktop_mode,
                "themeStyle": s.theme_style,
                "activePetId": s.active_pet_id,
                "todoPendingCount": todos.iter().filter(|t| !t.done).count(),
                "dockPinnedCount": db.load_dock_items().len(),
                "note": "DeskGoat GUI 未运行，当前为离线 SQLite 数据",
            }))
        }
        "todos.list" => {
            let db = Database::open_default().ok()?;
            serde_json::to_value(db.load_todos()).ok()
        }
        "todos.add" => {
            let db = Database::open_default().ok()?;
            let title = params.get("title")?.as_str()?.trim().to_string();
            if title.is_empty() {
                return None;
            }
            let item = TodoItem {
                id: uuid::Uuid::new_v4().to_string(),
                title,
                note: String::new(),
                done: false,
                priority: params
                    .get("priority")
                    .and_then(|v| v.as_str())
                    .unwrap_or("medium")
                    .to_string(),
                due_date: None,
                tag: "CLI".to_string(),
                created_at: Utc::now().timestamp(),
                completed_at: None,
            };
            db.upsert_todo(&item).ok()?;
            serde_json::to_value(item).ok()
        }
        "clipboard.list" => {
            let db = Database::open_default().ok()?;
            let limit = params.get("limit").and_then(|v| v.as_u64()).unwrap_or(20) as usize;
            serde_json::to_value(db.load_clipboard_history(limit.min(60))).ok()
        }
        "dock.list" => {
            let db = Database::open_default().ok()?;
            serde_json::to_value(db.load_dock_items()).ok()
        }
        "pets.list" => {
            let db = Database::open_default().ok()?;
            let s = db.load_settings();
            Some(json!({
                "activePetId": s.active_pet_id,
                "customPets": db.load_ai_pets(),
            }))
        }
        "windows.list" => serde_json::to_value(crate::win32_desktop::list_running_windows()).ok(),
        "tray.list" => serde_json::to_value(crate::tray_bridge::list_running_tray_apps()).ok(),
        "system.volume_get" => serde_json::to_value(crate::hardware_control::get_audio_state()).ok(),
        "memos.list" => {
            let db = Database::open_default().ok()?;
            serde_json::to_value(db.load_memos()).ok()
        }
        "memos.add" => {
            let db = Database::open_default().ok()?;
            let content = params.get("content")?.as_str()?.trim().to_string();
            if content.is_empty() {
                return None;
            }
            let tags: Vec<String> = content
                .split_whitespace()
                .filter_map(|w| w.strip_prefix('#'))
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect();
            let now = Utc::now().timestamp();
            let memo = crate::models::QuickMemo {
                id: uuid::Uuid::new_v4().to_string(),
                content,
                tags,
                pinned: false,
                color: "amber".to_string(),
                created_at: now,
                updated_at: now,
            };
            db.upsert_memo(&memo).ok()?;
            serde_json::to_value(memo).ok()
        }
        "projects.list" => {
            let db = Database::open_default().ok()?;
            serde_json::to_value(db.load_dev_projects()).ok()
        }
        "projects.status" => {
            let db = Database::open_default().ok()?;
            let statuses: Vec<_> = db
                .load_dev_projects()
                .iter()
                .map(crate::picoclaw_agent::inspect_dev_project)
                .collect();
            serde_json::to_value(statuses).ok()
        }
        "ops.run" => {
            let op = params.get("op").and_then(|v| v.as_str()).unwrap_or("disk_usage");
            let proj = params.get("projectPath").and_then(|v| v.as_str());
            let (summary, detail) = crate::picoclaw_agent::run_safe_ops_action(op, proj).ok()?;
            Some(json!({ "op": op, "summary": summary, "detail": detail }))
        }
        "tools.list" => {
            let db = Database::open_default().ok()?;
            let custom = db.load_custom_tool_clis();
            serde_json::to_value(crate::tool_cli::discover_all_tool_clis(&custom)).ok()
        }
        "cli_cards.list" => {
            let db = Database::open_default().ok()?;
            let mut list = db.load_cli_tool_cards();
            for b in crate::tool_cli::builtin_cli_tool_cards() {
                if !list.iter().any(|c| c.id == b.id) {
                    list.push(b);
                }
            }
            serde_json::to_value(list).ok()
        }
        "automations.list" => {
            let db = Database::open_default().ok()?;
            let mut list = db.load_cli_automations();
            for b in crate::tool_cli::builtin_cli_automations() {
                if !list.iter().any(|r| r.id == b.id) {
                    list.push(b);
                }
            }
            serde_json::to_value(list).ok()
        }
        _ => None,
    }
}

pub fn run_cli(args: &[String]) -> i32 {
    let mut json_mode = false;
    let mut positional: Vec<String> = Vec::new();
    let mut flags: std::collections::HashMap<String, String> = std::collections::HashMap::new();

    let mut i = 0;
    while i < args.len() {
        let a = &args[i];
        if a == "--json" {
            json_mode = true;
        } else if a == "--help" || a == "-h" {
            print_help();
            return 0;
        } else if a == "--version" || a == "-V" {
            println!("deskgoat-cli {}", env!("CARGO_PKG_VERSION"));
            return 0;
        } else if a.starts_with("--") && i + 1 < args.len() {
            flags.insert(a.trim_start_matches("--").to_string(), args[i + 1].clone());
            i += 1;
        } else {
            positional.push(a.clone());
        }
        i += 1;
    }

    let Some(cmd) = positional.first().map(|s| s.as_str()) else {
        print_help();
        return 0;
    };

    if cmd == "mcp" {
        crate::mcp_server::run_mcp_stdio();
        return 0;
    }
    if cmd == "mcp-config" {
        println!(
            "{}",
            serde_json::to_string_pretty(&build_mcp_client_config_json()).unwrap_or_default()
        );
        return 0;
    }

    let res: Result<Value, String> = match cmd {
        "status" => call_or_offline("status", json!({})),
        "windows" => call_or_offline("windows.list", json!({})),
        "focus" => {
            let target = positional.get(1).cloned().unwrap_or_default();
            if let Ok(hwnd) = target.parse::<i64>() {
                call_live_bridge("windows.focus", json!({ "hwnd": hwnd }))
            } else {
                call_live_bridge("windows.focus", json!({ "query": target }))
            }
        }
        "tray" => call_or_offline("tray.list", json!({})),
        "activate" => {
            let target = positional[1..].join(" ");
            call_live_bridge("tray.activate", json!({ "target": target }))
        }
        "alerts" => call_live_bridge("alerts.list", json!({})),
        "alerts-clear" => {
            let key = positional.get(1).cloned().unwrap_or_default();
            call_live_bridge("alerts.clear", json!({ "appKey": key }))
        }
        "alerts-demo" => {
            let name = positional.get(1).cloned().unwrap_or_else(|| "微信".to_string());
            let cnt = positional
                .get(2)
                .and_then(|s| s.parse::<u32>().ok())
                .unwrap_or(3);
            call_live_bridge("alerts.demo", json!({ "appName": name, "appKey": name, "count": cnt }))
        }
        "search" => {
            let q = positional[1..].join(" ");
            call_live_bridge("search", json!({ "query": q }))
        }
        "todos" => call_or_offline("todos.list", json!({})),
        "todo-add" => {
            let title = positional[1..].join(" ");
            let priority = flags.get("priority").cloned().unwrap_or_else(|| "medium".to_string());
            call_or_offline("todos.add", json!({ "title": title, "priority": priority }))
        }
        "todo-toggle" => {
            let id = positional.get(1).cloned().unwrap_or_default();
            call_live_bridge("todos.toggle", json!({ "id": id }))
        }
        "clipboard" => call_or_offline("clipboard.list", json!({ "limit": 20 })),
        "copy" => {
            let text = positional[1..].join(" ");
            call_live_bridge("clipboard.copy", json!({ "text": text }))
        }
        "volume" => match positional.get(1).map(|s| s.as_str()) {
            None => call_or_offline("system.volume_get", json!({})),
            Some("mute") => call_live_bridge("system.mute", json!({ "muted": true })),
            Some("unmute") => call_live_bridge("system.mute", json!({ "muted": false })),
            Some(v) => match v.parse::<u32>() {
                Ok(n) => call_live_bridge("system.volume_set", json!({ "volume": n })),
                Err(_) => Err("音量参数需为 0-100 / mute / unmute".to_string()),
            },
        },
        "theme" => {
            let theme = positional.get(1).cloned().unwrap_or_else(|| "macos-light".to_string());
            call_live_bridge("system.theme", json!({ "theme": theme }))
        }
        "mode" => {
            let mode = positional.get(1).cloned().unwrap_or_else(|| "desktop".to_string());
            call_live_bridge("system.mode", json!({ "mode": mode }))
        }
        "dock" => call_or_offline("dock.list", json!({})),
        "dock-pin" => {
            let target = positional.get(1).cloned().unwrap_or_default();
            let name = positional.get(2).cloned().unwrap_or_default();
            call_live_bridge("dock.pin", json!({ "target": target, "name": name }))
        }
        "pets" => call_or_offline("pets.list", json!({})),
        "pet-switch" => {
            let id = positional.get(1).cloned().unwrap_or_default();
            call_live_bridge("pets.switch", json!({ "petId": id }))
        }
        "pet-speak" => {
            let msg = positional[1..].join(" ");
            call_live_bridge("pets.speak", json!({ "message": msg }))
        }
        "pet-create" => {
            let name = flags.get("name").cloned().unwrap_or_else(|| "CLI 灵宠".to_string());
            let role = flags.get("role").cloned().unwrap_or_else(|| "AI 桌面伙伴".to_string());
            let greeting = flags
                .get("greeting")
                .cloned()
                .unwrap_or_else(|| format!("你好呀，我是{}！", name));
            let svg = if let Some(path) = flags.get("svg-file") {
                fs::read_to_string(path).map_err(|e| format!("读取 SVG 失败: {e}"))
            } else if let Some(inline) = flags.get("svg") {
                Ok(inline.clone())
            } else {
                Err("请通过 --svg-file <路径> 或 --svg <代码> 提供 SVG 图形".to_string())
            };
            match svg {
                Ok(svg_markup) => call_live_bridge(
                    "pets.create_svg",
                    json!({
                        "name": name,
                        "roleTitle": role,
                        "greeting": greeting,
                        "svgMarkup": svg_markup,
                        "activate": true,
                    }),
                ),
                Err(e) => Err(e),
            }
        }
        "launch" => {
            let target = positional[1..].join(" ");
            call_live_bridge("system.launch", json!({ "target": target }))
        }
        "spotlight" => {
            let q = positional[1..].join(" ");
            call_live_bridge("system.spotlight", json!({ "query": q }))
        }
        "organize" => call_live_bridge("system.organize", json!({})),
        "toast" => {
            let msg = positional[1..].join(" ");
            call_live_bridge("system.toast", json!({ "message": msg }))
        }
        "memos" => call_or_offline("memos.list", json!({})),
        "memo-add" => {
            let content = positional[1..].join(" ");
            call_or_offline("memos.add", json!({ "content": content }))
        }
        "projects" => call_or_offline("projects.list", json!({})),
        "project-add" => {
            let path = positional.get(1).cloned().unwrap_or_default();
            let name = positional.get(2).cloned().unwrap_or_default();
            call_live_bridge("projects.add", json!({ "path": path, "name": name }))
        }
        "project-status" => call_or_offline("projects.status", json!({})),
        "ops" => {
            let op = positional.get(1).cloned().unwrap_or_else(|| "disk_usage".to_string());
            let proj = positional.get(2).cloned();
            call_or_offline("ops.run", json!({ "op": op, "projectPath": proj }))
        }
        "tools" => call_or_offline("tools.list", json!({})),
        "tool-run" => {
            let tid = positional.get(1).cloned().unwrap_or_default();
            let extra_args: Vec<String> = positional.iter().skip(2).cloned().collect();
            call_live_bridge("tools.run", json!({ "toolId": tid, "args": extra_args }))
        }
        "cli-cards" => call_or_offline("cli_cards.list", json!({})),
        "cli-card-gen" => {
            let prompt = positional[1..].join(" ");
            call_live_bridge("cli_cards.generate", json!({ "prompt": prompt }))
        }
        "automations" => call_or_offline("automations.list", json!({})),
        "automation-run" => {
            let rid = positional.get(1).cloned().unwrap_or_else(|| "auto-daily-health".to_string());
            let cwd = positional.get(2).cloned();
            call_live_bridge("automations.run", json!({ "recipeId": rid, "cwd": cwd }))
        }
        _ => {
            eprintln!("未知命令: {cmd}（运行 deskgoat-cli --help 查看全部命令）");
            return 2;
        }
    };

    match res {
        Ok(val) => {
            if json_mode || !pretty_print_human(cmd, &val) {
                println!(
                    "{}",
                    serde_json::to_string_pretty(&val).unwrap_or_else(|_| val.to_string())
                );
            }
            0
        }
        Err(err) => {
            if json_mode {
                println!("{}", json!({ "ok": false, "error": err }));
            } else {
                eprintln!("[ERROR] {err}");
            }
            1
        }
    }
}

fn pretty_print_human(cmd: &str, val: &Value) -> bool {
    match cmd {
        "status" => {
            let running = val.get("running").and_then(|v| v.as_bool()).unwrap_or(false);
            let ver = val.get("version").and_then(|v| v.as_str()).unwrap_or("?");
            let theme = val.get("themeStyle").and_then(|v| v.as_str()).unwrap_or("?");
            let pet = val.get("activePetId").and_then(|v| v.as_str()).unwrap_or("?");
            let wins = val.get("runningWindowCount").and_then(|v| v.as_u64()).unwrap_or(0);
            let alerts = val.get("unreadAlertCount").and_then(|v| v.as_u64()).unwrap_or(0);
            let todos = val.get("todoPendingCount").and_then(|v| v.as_u64()).unwrap_or(0);
            println!(
                "DeskGoat v{ver} [{}] | 主题: {theme} | 桌宠: {pet} | 运行窗口: {wins} | 未读消息: {alerts} | 待办: {todos}",
                if running { "在线" } else { "离线" }
            );
            true
        }
        "windows" => {
            if let Some(arr) = val.as_array() {
                for w in arr {
                    let hwnd = w.get("hwnd").and_then(|v| v.as_i64()).unwrap_or(0);
                    let app = w.get("appName").and_then(|v| v.as_str()).unwrap_or("");
                    let title = w.get("title").and_then(|v| v.as_str()).unwrap_or("");
                    let unread = w.get("unreadCount").and_then(|v| v.as_u64()).unwrap_or(0);
                    let badge = if unread > 0 { format!(" [未读:{unread}]") } else { String::new() };
                    println!("  [{hwnd}] {app} — {title}{badge}");
                }
                return true;
            }
            false
        }
        "todos" => {
            if let Some(arr) = val.as_array() {
                for t in arr {
                    let done = t.get("done").and_then(|v| v.as_bool()).unwrap_or(false);
                    let id = t.get("id").and_then(|v| v.as_str()).unwrap_or("");
                    let title = t.get("title").and_then(|v| v.as_str()).unwrap_or("");
                    let short_id: String = id.chars().take(8).collect();
                    println!("  [{}] ({short_id}) {title}", if done { "x" } else { " " });
                }
                return true;
            }
            false
        }
        _ => false,
    }
}
