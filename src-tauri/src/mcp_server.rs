//! Standard Model Context Protocol (MCP) JSON-RPC 2.0 Server over `stdio`.
//!
//! Enables Claude Code, Antigravity, Cursor, Codex, and any MCP-compatible AI agent to
//! inspect and control DeskGoat (Windows apps, tray resident apps, IM unread alerts, Spotlight,
//! todos, clipboard, volume, macOS glass themes, Native Windows mode, and live AI Desktop Pets!).
//!
//! Launch via:
//!   - `deskgoat-cli.exe mcp` (recommended console binary)
//!   - `DeskGoat.exe --mcp`

use crate::ipc_bridge::call_live_bridge;
use serde_json::{json, Value};
use std::io::{self, BufRead, Write};

const MCP_PROTOCOL_VERSION: &str = "2024-11-05";

fn tool_definitions() -> Value {
    json!([
        {
            "name": "deskgoat_get_status",
            "description": "获取 DeskGoat 运行状态、CPU/内存/电量遥测、当前主题、活跃桌宠、待办数与通讯软件未读数。",
            "inputSchema": { "type": "object", "properties": {}, "required": [] }
        },
        {
            "name": "deskgoat_list_windows",
            "description": "列出当前 Windows 正在运行的全部用户窗口（含 HWND、进程名、标题、是否最小化及未读消息状态）。",
            "inputSchema": { "type": "object", "properties": {}, "required": [] }
        },
        {
            "name": "deskgoat_focus_window",
            "description": "精准切出并置顶已有 Windows 应用窗口（支持传入 hwnd 或应用名/关键词，如「微信」「新点」「Edge」），不会重复打开新实例。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "hwnd": { "type": "integer", "description": "可选，窗口句柄 HWND" },
                    "query": { "type": "string", "description": "可选，应用名、exe 名或窗口标题关键词" }
                }
            }
        },
        {
            "name": "deskgoat_list_tray_apps",
            "description": "列出 Windows 系统托盘后台驻留应用（微信、新点即时通讯、QQ、企业微信、火绒、Everything 等）。",
            "inputSchema": { "type": "object", "properties": {}, "required": [] }
        },
        {
            "name": "deskgoat_activate_app",
            "description": "唤出后台托盘应用或智能打开本地应用（若已运行则直接切出原窗口，避免多开）。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "target": { "type": "string", "description": "应用名称、exe 路径、快捷方式或网址" }
                },
                "required": ["target"]
            }
        },
        {
            "name": "deskgoat_list_unread_alerts",
            "description": "获取微信、新点即时通讯、企业微信、QQ、飞书、钉钉等通讯软件的实时未读消息提醒列表。",
            "inputSchema": { "type": "object", "properties": {}, "required": [] }
        },
        {
            "name": "deskgoat_clear_unread_alerts",
            "description": "清除全部或指定通讯软件的未读红点提醒。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "appKey": { "type": "string", "description": "可选，留空表示清除全部未读红点" }
                }
            }
        },
        {
            "name": "deskgoat_spotlight_search",
            "description": "执行 DeskGoat 全局 Spotlight 模糊搜索（聚合运行中窗口、本机软件、桌面待办、剪贴板与计算器）。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "query": { "type": "string", "description": "搜索关键词（支持 cb 剪贴板、= 算术、ts 时间戳）" }
                },
                "required": ["query"]
            }
        },
        {
            "name": "deskgoat_list_todos",
            "description": "获取 DeskGoat 桌面待办组件中的所有待办事项。",
            "inputSchema": { "type": "object", "properties": {}, "required": [] }
        },
        {
            "name": "deskgoat_add_todo",
            "description": "在 DeskGoat 桌面待办组件中新增一条待办提醒并立即刷新桌面。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "title": { "type": "string", "description": "待办标题" },
                    "priority": { "type": "string", "enum": ["high", "medium", "low"], "description": "优先级" },
                    "tag": { "type": "string", "description": "标签，如 工作/AI/个人" },
                    "dueDate": { "type": "string", "description": "可选截止日期 YYYY-MM-DD" }
                },
                "required": ["title"]
            }
        },
        {
            "name": "deskgoat_toggle_todo",
            "description": "切换指定待办事项的完成状态。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "id": { "type": "string", "description": "待办 ID（支持前缀匹配）" }
                },
                "required": ["id"]
            }
        },
        {
            "name": "deskgoat_list_clipboard",
            "description": "读取 DeskGoat 事件驱动原生剪贴板历史记录。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "limit": { "type": "integer", "description": "返回条数（1-60，默认 20）" }
                }
            }
        },
        {
            "name": "deskgoat_copy_clipboard",
            "description": "将文本写入 Windows 系统剪贴板。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "text": { "type": "string", "description": "要复制的文本内容" }
                },
                "required": ["text"]
            }
        },
        {
            "name": "deskgoat_set_volume",
            "description": "通过 Windows Core Audio 硬件直连调节系统主音量或静音状态。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "volume": { "type": "integer", "description": "可选，目标音量 0-100" },
                    "muted": { "type": "boolean", "description": "可选，是否静音" }
                }
            }
        },
        {
            "name": "deskgoat_switch_mode",
            "description": "切换 DeskGoat 运行模式：desktop（桌面置底）、windowed（窗口预览）、native（一键退回原生 Windows 模式）、restore（丝滑恢复 DeskGoat）。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "mode": { "type": "string", "enum": ["desktop", "windowed", "native", "restore"] }
                },
                "required": ["mode"]
            }
        },
        {
            "name": "deskgoat_set_theme",
            "description": "切换 DeskGoat 桌面材质主题（macos-light 浅色毛玻璃 / macos-dark 深空灰 / macos-clear 极简通透）。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "theme": { "type": "string", "enum": ["macos-light", "macos-dark", "macos-clear"] }
                },
                "required": ["theme"]
            }
        },
        {
            "name": "deskgoat_list_pets",
            "description": "查看当前激活的 AI 桌面宠物及全部已保存的自定义矢量桌宠。",
            "inputSchema": { "type": "object", "properties": {}, "required": [] }
        },
        {
            "name": "deskgoat_pet_speak",
            "description": "让 DeskGoat 桌面宠物立即在桌面上弹出可爱气泡并播报指定消息。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "message": { "type": "string", "description": "桌宠要说的简短气泡内容" }
                },
                "required": ["message"]
            }
        },
        {
            "name": "deskgoat_create_pet",
            "description": "直接由 AI 大模型创作一个全新纯矢量 SVG 桌面宠物并立即召唤到 DeskGoat 桌面上（自动安全清洗 SVG，零额外进程占用）。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "name": { "type": "string", "description": "桌宠名字（2-8字）" },
                    "roleTitle": { "type": "string", "description": "身份定位（如 赛博代码橘猫）" },
                    "personality": { "type": "string", "description": "性格关键词" },
                    "greeting": { "type": "string", "description": "桌面打招呼气泡语" },
                    "systemPrompt": { "type": "string", "description": "该桌宠专属对话人设系统提示词" },
                    "accentColor": { "type": "string", "description": "主题色十六进制如 #FF9500" },
                    "svgMarkup": { "type": "string", "description": "完整合法的 <svg viewBox=\"0 0 128 128\" xmlns=\"http://www.w3.org/2000/svg\">...</svg> 纯矢量图形" },
                    "activate": { "type": "boolean", "description": "创建后是否立即召唤到桌面（默认 true）" }
                },
                "required": ["name", "svgMarkup"]
            }
        },
        {
            "name": "deskgoat_dock_pin",
            "description": "将本地应用、文件夹或常用网址固定到 DeskGoat 底部 Dock 栏。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "target": { "type": "string", "description": "本地路径或 https:// 网址" },
                    "name": { "type": "string", "description": "可选，显示名称" }
                },
                "required": ["target"]
            }
        },
        {
            "name": "deskgoat_list_memos",
            "description": "获取 DeskGoat 随心记（Quick Memo）全部灵感与笔记条目。",
            "inputSchema": { "type": "object", "properties": {}, "required": [] }
        },
        {
            "name": "deskgoat_add_memo",
            "description": "向 DeskGoat 随心记写入一条新笔记（自动解析 #标签，支持置顶）。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "content": { "type": "string", "description": "随心记正文，可包含 #项目 #运维 等标签" },
                    "pinned": { "type": "boolean", "description": "是否置顶（默认 false）" },
                    "color": { "type": "string", "enum": ["amber", "sky", "emerald", "rose", "violet"] }
                },
                "required": ["content"]
            }
        },
        {
            "name": "deskgoat_list_projects",
            "description": "列出在 DeskGoat 中登记的开发项目列表。",
            "inputSchema": { "type": "object", "properties": {}, "required": [] }
        },
        {
            "name": "deskgoat_project_progress",
            "description": "零配额巡检所有已登记开发项目的 Git 分支、未提交文件数、领先/落后提交数、技术栈与最近 5 条提交进度。",
            "inputSchema": { "type": "object", "properties": {}, "required": [] }
        },
        {
            "name": "deskgoat_run_ops",
            "description": "通过小龙虾 PicoClaw 引擎执行白名单安全运维巡检（disk_usage 磁盘空间 / port_scan 常见开发端口 / git_status / git_log / clean_temp 过期缓存清理）。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "op": { "type": "string", "enum": ["disk_usage", "port_scan", "git_status", "git_log", "clean_temp"] },
                    "projectPath": { "type": "string", "description": "可选，当 op 为 git_status 或 git_log 时传入项目目录路径" }
                },
                "required": ["op"]
            }
        },
        {
            "name": "deskgoat_list_tool_clis",
            "description": "列出本机自动探测到的工具 CLI（git/docker/ffmpeg/python/node/cargo/adb/curl/powershell 等）以及用户自定义注册的工具 CLI。",
            "inputSchema": { "type": "object", "properties": {}, "required": [] }
        },
        {
            "name": "deskgoat_run_tool_cli",
            "description": "安全执行一个已注册的本机工具 CLI 命令（带安全护栏与超时保护，直接 argv 调用零 Shell 注入）。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "toolId": { "type": "string", "description": "工具 CLI ID（如 git / docker / curl / powershell 或自定义 ID）" },
                    "args": { "type": "array", "items": { "type": "string" }, "description": "命令参数数组" },
                    "cwd": { "type": "string", "description": "可选工作目录" }
                },
                "required": ["toolId"]
            }
        },
        {
            "name": "deskgoat_generate_cli_card",
            "description": "根据自然语言描述生成一张桌面「CLI 工具快捷卡片」并保存到 DeskGoat（支持 Docker/Git/FFmpeg/ADB/cURL/端口排查/自定义 CLI）。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "prompt": { "type": "string", "description": "想要的 CLI 工具卡片需求描述" }
                },
                "required": ["prompt"]
            }
        },
        {
            "name": "deskgoat_list_automations",
            "description": "列出轻量化小龙虾 PicoClaw 多步 CLI 自动化流程列表。",
            "inputSchema": { "type": "object", "properties": {}, "required": [] }
        },
        {
            "name": "deskgoat_run_automation",
            "description": "运行指定的小龙虾 PicoClaw 多步 CLI 自动化流程（如 auto-daily-health / auto-git-review / auto-clean-cache 或自定义流程 ID）。",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "recipeId": { "type": "string", "description": "自动化流程 ID 或名称关键词" },
                    "cwd": { "type": "string", "description": "可选覆盖工作目录" }
                },
                "required": ["recipeId"]
            }
        }
    ])
}

fn resource_definitions() -> Value {
    json!([
        { "uri": "deskgoat://status", "name": "DeskGoat Status", "mimeType": "application/json", "description": "DeskGoat live status and hardware telemetry" },
        { "uri": "deskgoat://windows", "name": "Running Windows", "mimeType": "application/json", "description": "Currently open Windows application windows" },
        { "uri": "deskgoat://alerts", "name": "IM Unread Alerts", "mimeType": "application/json", "description": "Live unread notifications from WeChat, Epoint, QQ, WXWork, Feishu, DingTalk, etc." },
        { "uri": "deskgoat://todos", "name": "Desktop Todos", "mimeType": "application/json", "description": "DeskGoat desktop todo items" },
        { "uri": "deskgoat://pets", "name": "AI Desktop Pets", "mimeType": "application/json", "description": "Active and custom AI desktop pets" },
        { "uri": "deskgoat://memos", "name": "Quick Memos", "mimeType": "application/json", "description": "DeskGoat Quick Memo notes and tags" },
        { "uri": "deskgoat://projects", "name": "Dev Projects Progress", "mimeType": "application/json", "description": "Live Git branch, dirty file count, and recent commit progress for registered dev projects" },
        { "uri": "deskgoat://tool-clis", "name": "Registered Tool CLIs", "mimeType": "application/json", "description": "Auto-discovered and user-registered Windows utility CLI tools" },
        { "uri": "deskgoat://automations", "name": "PicoClaw CLI Automations", "mimeType": "application/json", "description": "Reusable multi-step PicoClaw CLI automation recipes" }
    ])
}

fn dispatch_tool(name: &str, args: &Value) -> Result<Value, String> {
    match name {
        "deskgoat_get_status" => call_live_bridge("status", json!({})),
        "deskgoat_list_windows" => call_live_bridge("windows.list", json!({})),
        "deskgoat_focus_window" => call_live_bridge("windows.focus", args.clone()),
        "deskgoat_list_tray_apps" => call_live_bridge("tray.list", json!({})),
        "deskgoat_activate_app" => call_live_bridge("tray.activate", args.clone()),
        "deskgoat_list_unread_alerts" => call_live_bridge("alerts.list", json!({})),
        "deskgoat_clear_unread_alerts" => call_live_bridge("alerts.clear", args.clone()),
        "deskgoat_spotlight_search" => call_live_bridge("search", args.clone()),
        "deskgoat_list_todos" => call_live_bridge("todos.list", json!({})),
        "deskgoat_add_todo" => call_live_bridge("todos.add", args.clone()),
        "deskgoat_toggle_todo" => call_live_bridge("todos.toggle", args.clone()),
        "deskgoat_list_clipboard" => call_live_bridge("clipboard.list", args.clone()),
        "deskgoat_copy_clipboard" => call_live_bridge("clipboard.copy", args.clone()),
        "deskgoat_set_volume" => {
            if let Some(muted) = args.get("muted").and_then(|v| v.as_bool()) {
                call_live_bridge("system.mute", json!({ "muted": muted }))
            } else if let Some(vol) = args.get("volume").and_then(|v| v.as_u64()) {
                call_live_bridge("system.volume_set", json!({ "volume": vol }))
            } else {
                call_live_bridge("system.volume_get", json!({}))
            }
        }
        "deskgoat_switch_mode" => call_live_bridge("system.mode", args.clone()),
        "deskgoat_set_theme" => call_live_bridge("system.theme", args.clone()),
        "deskgoat_list_pets" => call_live_bridge("pets.list", json!({})),
        "deskgoat_pet_speak" => call_live_bridge("pets.speak", args.clone()),
        "deskgoat_create_pet" => call_live_bridge("pets.create_svg", args.clone()),
        "deskgoat_dock_pin" => call_live_bridge("dock.pin", args.clone()),
        "deskgoat_list_memos" => call_live_bridge("memos.list", json!({})),
        "deskgoat_add_memo" => call_live_bridge("memos.add", args.clone()),
        "deskgoat_list_projects" => call_live_bridge("projects.list", json!({})),
        "deskgoat_project_progress" => call_live_bridge("projects.status", json!({})),
        "deskgoat_run_ops" => call_live_bridge("ops.run", args.clone()),
        "deskgoat_list_tool_clis" => call_live_bridge("tools.list", json!({})),
        "deskgoat_run_tool_cli" => call_live_bridge("tools.run", args.clone()),
        "deskgoat_generate_cli_card" => call_live_bridge("cli_cards.generate", args.clone()),
        "deskgoat_list_automations" => call_live_bridge("automations.list", json!({})),
        "deskgoat_run_automation" => call_live_bridge("automations.run", args.clone()),
        _ => Err(format!("Unknown DeskGoat MCP tool: {name}")),
    }
}

pub fn handle_mcp_request(req: &Value) -> Option<Value> {
    let id = req.get("id").cloned();
    let method = req.get("method").and_then(|v| v.as_str()).unwrap_or("");
    let params = req.get("params").cloned().unwrap_or_else(|| json!({}));

    // Notifications (no id) require no response
    if id.is_none() || method.starts_with("notifications/") {
        return None;
    }
    let id = id.unwrap();

    let resp = match method {
        "initialize" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": {
                "protocolVersion": MCP_PROTOCOL_VERSION,
                "capabilities": {
                    "tools": { "listChanged": false },
                    "resources": { "subscribe": false, "listChanged": false }
                },
                "serverInfo": {
                    "name": "deskgoat-mcp",
                    "version": env!("CARGO_PKG_VERSION")
                }
            }
        }),
        "ping" => json!({ "jsonrpc": "2.0", "id": id, "result": {} }),
        "tools/list" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": { "tools": tool_definitions() }
        }),
        "tools/call" => {
            let tool_name = params.get("name").and_then(|v| v.as_str()).unwrap_or("");
            let arguments = params.get("arguments").cloned().unwrap_or_else(|| json!({}));
            match dispatch_tool(tool_name, &arguments) {
                Ok(data) => {
                    let pretty = serde_json::to_string_pretty(&data).unwrap_or_else(|_| data.to_string());
                    json!({
                        "jsonrpc": "2.0",
                        "id": id,
                        "result": {
                            "content": [{ "type": "text", "text": pretty }],
                            "isError": false
                        }
                    })
                }
                Err(err) => json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "result": {
                        "content": [{ "type": "text", "text": err }],
                        "isError": true
                    }
                }),
            }
        }
        "resources/list" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": { "resources": resource_definitions() }
        }),
        "resources/read" => {
            let uri = params.get("uri").and_then(|v| v.as_str()).unwrap_or("");
            let bridge_method = match uri {
                "deskgoat://status" => Some("status"),
                "deskgoat://windows" => Some("windows.list"),
                "deskgoat://alerts" => Some("alerts.list"),
                "deskgoat://todos" => Some("todos.list"),
                "deskgoat://pets" => Some("pets.list"),
                "deskgoat://memos" => Some("memos.list"),
                "deskgoat://projects" => Some("projects.status"),
                "deskgoat://tool-clis" => Some("tools.list"),
                "deskgoat://automations" => Some("automations.list"),
                _ => None,
            };
            match bridge_method {
                Some(m) => match call_live_bridge(m, json!({})) {
                    Ok(data) => {
                        let pretty = serde_json::to_string_pretty(&data).unwrap_or_default();
                        json!({
                            "jsonrpc": "2.0",
                            "id": id,
                            "result": {
                                "contents": [{
                                    "uri": uri,
                                    "mimeType": "application/json",
                                    "text": pretty
                                }]
                            }
                        })
                    }
                    Err(e) => json!({
                        "jsonrpc": "2.0",
                        "id": id,
                        "error": { "code": -32000, "message": e }
                    }),
                },
                None => json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "error": { "code": -32602, "message": format!("Unknown resource URI: {uri}") }
                }),
            }
        }
        _ => json!({
            "jsonrpc": "2.0",
            "id": id,
            "error": { "code": -32601, "message": format!("Method not found: {method}") }
        }),
    };

    Some(resp)
}

pub fn run_mcp_stdio() {
    let stdin = io::stdin();
    let stdout = io::stdout();
    let mut out = stdout.lock();

    for line in stdin.lock().lines().flatten() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let Ok(req) = serde_json::from_str::<Value>(trimmed) else {
            continue;
        };
        if let Some(resp) = handle_mcp_request(&req) {
            if let Ok(s) = serde_json::to_string(&resp) {
                let _ = writeln!(out, "{s}");
                let _ = out.flush();
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mcp_initialize_and_tools_list_are_spec_compliant() {
        let init = handle_mcp_request(&json!({
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": { "protocolVersion": "2024-11-05" }
        }))
        .expect("init response");
        assert_eq!(init["result"]["serverInfo"]["name"], "deskgoat-mcp");

        let tools = handle_mcp_request(&json!({
            "jsonrpc": "2.0",
            "id": 2,
            "method": "tools/list"
        }))
        .expect("tools response");
        let list = tools["result"]["tools"].as_array().expect("tools array");
        assert!(list.len() >= 30);
        assert!(list.iter().any(|t| t["name"] == "deskgoat_create_pet"));
        assert!(list.iter().any(|t| t["name"] == "deskgoat_list_unread_alerts"));
        assert!(list.iter().any(|t| t["name"] == "deskgoat_focus_window"));
        assert!(list.iter().any(|t| t["name"] == "deskgoat_add_memo"));
        assert!(list.iter().any(|t| t["name"] == "deskgoat_project_progress"));
        assert!(list.iter().any(|t| t["name"] == "deskgoat_list_tool_clis"));
        assert!(list.iter().any(|t| t["name"] == "deskgoat_generate_cli_card"));
        assert!(list.iter().any(|t| t["name"] == "deskgoat_run_automation"));

        let res = handle_mcp_request(&json!({
            "jsonrpc": "2.0",
            "id": 3,
            "method": "resources/list"
        }))
        .expect("resources response");
        assert_eq!(res["result"]["resources"].as_array().unwrap().len(), 9);
    }
}
