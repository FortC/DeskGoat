//! Sub-millisecond Spotlight Quick Search Engine + Safe Arithmetic Calculator.
//! Indexes Windows Desktop items, Start Menu Programs (User + All Users), Todos, AI Cards,
//! and built-in DeskGoat quick actions.

use crate::icons::{build_entry_from_path, scan_desktop_entries};
use crate::models::{
    AiCard, ClipboardItem, DesktopEntry, RunningWindowItem, SearchResultItem, TodoItem,
};
use std::collections::HashSet;
use std::path::PathBuf;
use walkdir::WalkDir;

#[derive(Debug, Clone)]
pub struct IndexedApp {
    pub id: String,
    pub name: String,
    pub lower_name: String,
    pub path: String,
    pub kind: String,
    pub subtitle: String,
    pub icon_url: Option<String>,
}

pub struct SearchEngine {
    pub apps_and_files: Vec<IndexedApp>,
}

impl SearchEngine {
    pub fn new() -> Self {
        Self {
            apps_and_files: Vec::new(),
        }
    }

    /// Rebuilds the in-memory index of Desktop + Windows Start Menu applications.
    pub fn rebuild_index(&mut self) -> Vec<DesktopEntry> {
        let desktop_entries = scan_desktop_entries();
        let mut items = Vec::with_capacity(desktop_entries.len() + 180);
        let mut seen_paths = HashSet::new();

        for d in &desktop_entries {
            let key = d.path.to_lowercase();
            if seen_paths.insert(key) {
                items.push(IndexedApp {
                    id: format!("desk:{}", d.id),
                    name: d.name.clone(),
                    lower_name: d.name.to_lowercase(),
                    path: d.path.clone(),
                    kind: if d.is_dir {
                        "folder".to_string()
                    } else if d.ext == "lnk" || d.ext == "exe" {
                        "app".to_string()
                    } else {
                        "file".to_string()
                    },
                    subtitle: format!("桌面 · {}", d.path),
                    icon_url: d.icon_url.clone(),
                });
            }
        }

        // Scan Start Menu programs (both User & Machine-wide)
        let mut start_dirs: Vec<PathBuf> = Vec::new();
        if let Some(roaming) = dirs::data_dir() {
            start_dirs.push(roaming.join(r"Microsoft\Windows\Start Menu\Programs"));
        }
        start_dirs.push(PathBuf::from(
            r"C:\ProgramData\Microsoft\Windows\Start Menu\Programs",
        ));

        for dir in start_dirs {
            if !dir.exists() {
                continue;
            }
            for entry in WalkDir::new(dir).max_depth(3).into_iter().flatten() {
                let path = entry.path();
                if !path.is_file() {
                    continue;
                }
                let ext = path
                    .extension()
                    .map(|s| s.to_string_lossy().to_lowercase())
                    .unwrap_or_default();
                if ext != "lnk" && ext != "exe" && ext != "url" {
                    continue;
                }
                let fname = path
                    .file_stem()
                    .map(|s| s.to_string_lossy().to_string())
                    .unwrap_or_default();
                let lower = fname.to_lowercase();
                // Skip uninstallers and helper stubs for crisp search quality
                if lower.contains("uninstall")
                    || lower.contains("卸载")
                    || lower.contains("readme")
                    || lower.contains("help")
                {
                    continue;
                }
                let key = format!("name:{}", lower);
                if seen_paths.insert(key) {
                    if let Some(de) = build_entry_from_path(path) {
                        items.push(IndexedApp {
                            id: format!("start:{}", de.id),
                            name: de.name.clone(),
                            lower_name: de.name.to_lowercase(),
                            path: de.path.clone(),
                            kind: "app".to_string(),
                            subtitle: format!("开始菜单 · {}", de.path),
                            icon_url: de.icon_url,
                        });
                    }
                }
            }
        }

        self.apps_and_files = items;
        desktop_entries
    }

    pub fn query(
        &self,
        raw_query: &str,
        todos: &[TodoItem],
        cards: &[AiCard],
        running_windows: &[RunningWindowItem],
        clipboard: &[ClipboardItem],
    ) -> Vec<SearchResultItem> {
        let q = raw_query.trim();
        let mut results: Vec<SearchResultItem> = Vec::new();

        // Empty query -> show live running windows + curated quick actions + top desktop apps
        if q.is_empty() {
            for rw in running_windows.iter().take(3) {
                results.push(SearchResultItem {
                    id: format!("win:{}", rw.hwnd),
                    title: rw.title.clone(),
                    subtitle: format!("正在运行 · {}（回车直达窗口）", rw.app_name),
                    kind: "window".to_string(),
                    target: rw.hwnd.to_string(),
                    icon_url: rw.icon_url.clone(),
                    score: 260,
                });
            }
            results.extend(builtin_actions());
            for app in self.apps_and_files.iter().take(5) {
                results.push(SearchResultItem {
                    id: app.id.clone(),
                    title: app.name.clone(),
                    subtitle: app.subtitle.clone(),
                    kind: app.kind.clone(),
                    target: app.path.clone(),
                    icon_url: app.icon_url.clone(),
                    score: 100,
                });
            }
            return results;
        }

        let q_lower = q.to_lowercase();

        // 0. Clipboard History Filter Mode: "cb", "cb <keyword>", "剪贴板"
        if q_lower == "cb"
            || q_lower.starts_with("cb ")
            || q_lower == "剪贴板"
            || q_lower.starts_with("剪贴板 ")
        {
            let kw = q_lower
                .strip_prefix("cb")
                .or_else(|| q_lower.strip_prefix("剪贴板"))
                .unwrap_or("")
                .trim();
            for item in clipboard {
                if kw.is_empty() || item.content.to_lowercase().contains(kw) {
                    results.push(SearchResultItem {
                        id: format!("clip:{}", item.id),
                        title: item.preview.clone(),
                        subtitle: format!(
                            "{}{} 字符 · 按 Enter 立即复制到剪贴板",
                            if item.pinned { "★ 已收藏 · " } else { "" },
                            item.char_count
                        ),
                        kind: "clipboard".to_string(),
                        target: item.content.clone(),
                        icon_url: None,
                        score: if item.pinned { 10_200 } else { 10_100 },
                    });
                }
            }
            if results.is_empty() {
                results.push(SearchResultItem {
                    id: "clip:empty".to_string(),
                    title: "暂无匹配的剪贴板历史记录".to_string(),
                    subtitle: "平时按 Ctrl+C 复制文本后会自动安全记录至本地 SQLite".to_string(),
                    kind: "info".to_string(),
                    target: String::new(),
                    icon_url: None,
                    score: 100,
                });
            }
            results.truncate(16);
            return results;
        }

        // 0.5 Quick Timestamp / Date utility: "ts" or "时间戳"
        if q_lower == "ts" || q_lower == "time" || q_lower == "时间戳" {
            let now_secs = chrono::Utc::now().timestamp();
            let now_ms = chrono::Utc::now().timestamp_millis();
            results.push(SearchResultItem {
                id: "util:ts_sec".to_string(),
                title: format!("{}", now_secs),
                subtitle: "当前 Unix 时间戳（秒）· 按 Enter 复制".to_string(),
                kind: "calc".to_string(),
                target: now_secs.to_string(),
                icon_url: None,
                score: 9_950,
            });
            results.push(SearchResultItem {
                id: "util:ts_ms".to_string(),
                title: format!("{}", now_ms),
                subtitle: "当前 Unix 时间戳（毫秒）· 按 Enter 复制".to_string(),
                kind: "calc".to_string(),
                target: now_ms.to_string(),
                icon_url: None,
                score: 9_940,
            });
        }

        // 1. Instant Todo shortcut: "todo 买咖啡" or "待办 写周报"
        if let Some(rest) = q
            .strip_prefix("todo ")
            .or_else(|| q.strip_prefix("TODO "))
            .or_else(|| q.strip_prefix("待办 "))
        {
            let title = rest.trim();
            if !title.is_empty() {
                results.push(SearchResultItem {
                    id: "quick:create_todo".to_string(),
                    title: format!("新建待办：{}", title),
                    subtitle: "按 Enter 立即写入桌面待办组件".to_string(),
                    kind: "create_todo".to_string(),
                    target: title.to_string(),
                    icon_url: None,
                    score: 10_000,
                });
            }
        }

        // 1.2 Instant Quick Memo shortcut: "memo 明天发布灰度 #运维" or "随心记 灵感"
        if let Some(rest) = q
            .strip_prefix("memo ")
            .or_else(|| q.strip_prefix("MEMO "))
            .or_else(|| q.strip_prefix("随心记 "))
            .or_else(|| q.strip_prefix("记 "))
        {
            let body = rest.trim();
            if !body.is_empty() {
                results.push(SearchResultItem {
                    id: "quick:create_memo".to_string(),
                    title: format!("写入随心记：{}", body),
                    subtitle: "按 Enter 立即保存至 DeskGoat 随心记（支持 #标签 自动归类）".to_string(),
                    kind: "create_memo".to_string(),
                    target: body.to_string(),
                    icon_url: None,
                    score: 9_998,
                });
            }
        }

        // 1.25 Instant Desktop CLI Tool Card generator: "cli Docker 面板" or "工具卡 端口排查"
        if let Some(rest) = q
            .strip_prefix("cli ")
            .or_else(|| q.strip_prefix("CLI "))
            .or_else(|| q.strip_prefix("工具卡 "))
        {
            let prompt = rest.trim();
            if !prompt.is_empty() {
                results.push(SearchResultItem {
                    id: "quick:create_cli_card".to_string(),
                    title: format!("🛠️ 生成并放置桌面 CLI 工具卡：{}", prompt),
                    subtitle: "按 Enter 由 AI / 智能引擎生成原生工具卡片并立即放上桌面（0 额外进程）".to_string(),
                    kind: "create_cli_card".to_string(),
                    target: prompt.to_string(),
                    icon_url: None,
                    score: 9_996,
                });
            }
        }

        // 1.3 PicoClaw Ops & Dev Project Hub shortcut
        if q_lower == "ops"
            || q_lower == "pico"
            || q_lower == "picoclaw"
            || q == "小龙虾"
            || q == "项目进度"
        {
            results.push(SearchResultItem {
                id: "sys:picoclaw_hub".to_string(),
                title: "🦞 打开小龙虾 PicoClaw 运维与合规 CLI 项目中心".to_string(),
                subtitle: "巡检 Git 项目进度、安全整理日常文件、调用官方 Antigravity (agy) CLI"
                    .to_string(),
                kind: "action".to_string(),
                target: "open_picoclaw_hub".to_string(),
                icon_url: None,
                score: 9_990,
            });
        }

        // 2. Instant Math Calculator (either prefixed with '=' or pure math expression)
        let calc_expr = q.strip_prefix('=').map(|s| s.trim()).unwrap_or(q);
        if looks_like_math(calc_expr) {
            if let Some(val) = eval_math_expr(calc_expr) {
                let formatted = format_number(val);
                results.push(SearchResultItem {
                    id: "quick:calc".to_string(),
                    title: format!("= {}", formatted),
                    subtitle: format!("计算表达式：{} （按 Enter 复制结果）", calc_expr),
                    kind: "calc".to_string(),
                    target: formatted,
                    icon_url: None,
                    score: 9_900,
                });
            }
        }

        // 3. Explicit web search triggers: "bd ", "g ", "gh ", "bi "
        if let Some((engine, prefix_label, url_tpl, term)) = parse_web_shortcut(q) {
            results.push(SearchResultItem {
                id: format!("web:{}", engine),
                title: format!("{}搜索：{}", prefix_label, term),
                subtitle: url_tpl.replace("{q}", &urlencoding::encode(term)),
                kind: "web".to_string(),
                target: url_tpl.replace("{q}", &urlencoding::encode(term)),
                icon_url: None,
                score: 9_500,
            });
        }

        // 3.5 Live Running Windows (instant Alt+Tab style jump!)
        for rw in running_windows {
            if let Some(score) = fuzzy_score(&q_lower, &rw.title.to_lowercase())
                .or_else(|| fuzzy_score(&q_lower, &rw.app_name.to_lowercase()))
            {
                results.push(SearchResultItem {
                    id: format!("win:{}", rw.hwnd),
                    title: rw.title.clone(),
                    subtitle: format!("正在运行 · {}（回车立即切到该窗口）", rw.app_name),
                    kind: "window".to_string(),
                    target: rw.hwnd.to_string(),
                    icon_url: rw.icon_url.clone(),
                    score: score + 110,
                });
            }
        }

        // 4. Built-in DeskGoat & Windows System actions
        for action in builtin_actions() {
            if let Some(s) = fuzzy_score(&q_lower, &action.title.to_lowercase())
                .or_else(|| fuzzy_score(&q_lower, &action.subtitle.to_lowercase()))
            {
                let mut a = action;
                a.score = s + 60;
                results.push(a);
            }
        }

        // 5. Desktop & Start Menu Apps / Files / Folders
        for app in &self.apps_and_files {
            if let Some(score) = fuzzy_score(&q_lower, &app.lower_name) {
                results.push(SearchResultItem {
                    id: app.id.clone(),
                    title: app.name.clone(),
                    subtitle: app.subtitle.clone(),
                    kind: app.kind.clone(),
                    target: app.path.clone(),
                    icon_url: app.icon_url.clone(),
                    score: score + if app.kind == "app" { 40 } else { 15 },
                });
            }
        }

        // 6. Todos
        for todo in todos {
            if let Some(score) = fuzzy_score(&q_lower, &todo.title.to_lowercase()) {
                results.push(SearchResultItem {
                    id: format!("todo:{}", todo.id),
                    title: todo.title.clone(),
                    subtitle: format!(
                        "{} · {}",
                        if todo.done { "已办" } else { "待办" },
                        todo.due_date.as_deref().unwrap_or("无截止日期")
                    ),
                    kind: "todo".to_string(),
                    target: todo.id.clone(),
                    icon_url: None,
                    score,
                });
            }
        }

        // 7. AI DIY Cards
        for card in cards {
            if let Some(score) = fuzzy_score(&q_lower, &card.title.to_lowercase())
                .or_else(|| fuzzy_score(&q_lower, &card.description.to_lowercase()))
            {
                results.push(SearchResultItem {
                    id: format!("card:{}", card.id),
                    title: card.title.clone(),
                    subtitle: format!("AI 卡片 · {}", card.description),
                    kind: "card".to_string(),
                    target: card.id.clone(),
                    icon_url: None,
                    score: score + 20,
                });
            }
        }

        // 8. Matching Clipboard Snippets (top 2 matches inline even without `cb ` prefix!)
        let mut clip_hits = 0usize;
        for item in clipboard {
            if item.content.to_lowercase().contains(&q_lower) {
                results.push(SearchResultItem {
                    id: format!("clip:{}", item.id),
                    title: item.preview.clone(),
                    subtitle: format!("剪贴板历史 · {} 字符（回车复制）", item.char_count),
                    kind: "clipboard".to_string(),
                    target: item.content.clone(),
                    icon_url: None,
                    score: 360,
                });
                clip_hits += 1;
                if clip_hits >= 2 {
                    break;
                }
            }
        }

        results.sort_by(|a, b| b.score.cmp(&a.score));
        results.truncate(14);

        // Always append a convenient browser search fallback at the bottom
        let encoded = urlencoding::encode(q);
        results.push(SearchResultItem {
            id: "web:fallback".to_string(),
            title: format!("在默认浏览器中搜索 “{}”", q),
            subtitle: "使用 Bing 立即网页检索".to_string(),
            kind: "web".to_string(),
            target: format!("https://www.bing.com/search?q={}", encoded),
            icon_url: None,
            score: 1,
        });

        results
    }
}

fn builtin_actions() -> Vec<SearchResultItem> {
    vec![
        SearchResultItem {
            id: "sys:this_pc".to_string(),
            title: "此电脑（我的电脑）".to_string(),
            subtitle: "打开 Windows 资源管理器与磁盘驱动器 (this pc / computer / 我的电脑)".to_string(),
            kind: "folder".to_string(),
            target: "shell:MyComputerFolder".to_string(),
            icon_url: crate::icons::extract_shell_special_icon("shell:MyComputerFolder", "this_pc"),
            score: 215,
        },
        SearchResultItem {
            id: "sys:recycle_bin".to_string(),
            title: "回收站".to_string(),
            subtitle: "打开 Windows 回收站 (recycle bin)".to_string(),
            kind: "folder".to_string(),
            target: "shell:RecycleBinFolder".to_string(),
            icon_url: crate::icons::extract_shell_special_icon("shell:RecycleBinFolder", "recycle_bin"),
            score: 165,
        },
        SearchResultItem {
            id: "act:ai_studio".to_string(),
            title: "打开 AI 创意卡片工坊".to_string(),
            subtitle: "使用 AI 一键生成高设计感 DIY 桌面卡片 (ai / studio)".to_string(),
            kind: "action".to_string(),
            target: "open_ai_studio".to_string(),
            icon_url: None,
            score: 200,
        },
        SearchResultItem {
            id: "act:organize".to_string(),
            title: "一键智能整理桌面图标".to_string(),
            subtitle: "自动按应用/开发/文档/影音分类归入桌面格子 (organize)".to_string(),
            kind: "action".to_string(),
            target: "auto_organize".to_string(),
            icon_url: None,
            score: 190,
        },
        SearchResultItem {
            id: "act:wallpaper".to_string(),
            title: "壁纸中心（图片 / 低占用视频壁纸）".to_string(),
            subtitle: "更换高清静态壁纸或硬件加速视频壁纸 (wallpaper)".to_string(),
            kind: "action".to_string(),
            target: "open_wallpaper".to_string(),
            icon_url: None,
            score: 180,
        },
        SearchResultItem {
            id: "act:settings".to_string(),
            title: "打开设置与本地备份中心".to_string(),
            subtitle: "开机自启动、桌面模式、AI密钥、快照导入导出 (settings)".to_string(),
            kind: "action".to_string(),
            target: "open_settings".to_string(),
            icon_url: None,
            score: 170,
        },
        SearchResultItem {
            id: "sys:lock".to_string(),
            title: "锁定 Windows 屏幕".to_string(),
            subtitle: "立即锁定当前系统会话 (lock / 锁屏)".to_string(),
            kind: "sys_action".to_string(),
            target: "lock".to_string(),
            icon_url: None,
            score: 155,
        },
        SearchResultItem {
            id: "sys:sleep_display".to_string(),
            title: "一键熄屏省电".to_string(),
            subtitle: "关闭显示器背光省电 (sleep / 息屏)".to_string(),
            kind: "sys_action".to_string(),
            target: "sleep_display".to_string(),
            icon_url: None,
            score: 150,
        },
        SearchResultItem {
            id: "sys:taskmgr".to_string(),
            title: "打开 Windows 任务管理器".to_string(),
            subtitle: "实时查看进程与系统资源 (taskmgr / 任务管理器)".to_string(),
            kind: "sys_action".to_string(),
            target: "taskmgr".to_string(),
            icon_url: None,
            score: 145,
        },
        SearchResultItem {
            id: "sys:tray".to_string(),
            title: "呼出 Windows 原生系统托盘".to_string(),
            subtitle: "临时展示任务栏与系统托盘区 (tray / Alt+T / 托盘)".to_string(),
            kind: "sys_action".to_string(),
            target: "tray".to_string(),
            icon_url: None,
            score: 140,
        },
        SearchResultItem {
            id: "act:picoclaw_hub".to_string(),
            title: "🦞 小龙虾自动化与工具 CLI 卡片中心".to_string(),
            subtitle: "管理 Docker/FFmpeg/Git/自定义工具 CLI、生成桌面卡片与运维自动化 (cli / ops / picoclaw)".to_string(),
            kind: "action".to_string(),
            target: "open_picoclaw_hub".to_string(),
            icon_url: None,
            score: 192,
        },
        SearchResultItem {
            id: "act:quick_guide".to_string(),
            title: "❓ DeskGoat 快捷指南与全局快捷键速查 (F1)".to_string(),
            subtitle: "查看全部全局快捷键、一键归位组件与高频快捷入口 (help / guide / 帮助 / 快捷键)".to_string(),
            kind: "action".to_string(),
            target: "open_quick_guide".to_string(),
            icon_url: None,
            score: 186,
        },
        SearchResultItem {
            id: "act:native_windows".to_string(),
            title: "一键退回原生 Windows 模式（退至托盘）".to_string(),
            subtitle: "释放任务栏阻断并恢复原生桌面，随时可切换回来 (windows / native / Alt+Shift+W)".to_string(),
            kind: "action".to_string(),
            target: "enter_native_windows".to_string(),
            icon_url: None,
            score: 185,
        },
        SearchResultItem {
            id: "act:pet_chat".to_string(),
            title: "唤醒 AI 桌面宠物对话".to_string(),
            subtitle: "与你的专属 AI 桌宠对话、控制电脑或 AI 创造新桌宠 (pet / ai / Alt+P)".to_string(),
            kind: "action".to_string(),
            target: "open_pet_chat".to_string(),
            icon_url: None,
            score: 188,
        },
        SearchResultItem {
            id: "act:dock_manager".to_string(),
            title: "固定应用与管理 Dock 栏".to_string(),
            subtitle: "快速搜索应用、添加文件或网址到 Dock 栏并排序 (dock / pin)".to_string(),
            kind: "action".to_string(),
            target: "open_dock_manager".to_string(),
            icon_url: None,
            score: 168,
        },
        SearchResultItem {
            id: "sys:screenshot".to_string(),
            title: "Windows 屏幕截图工具".to_string(),
            subtitle: "快速呼出系统区域截图 (screenshot / 截图)".to_string(),
            kind: "sys_action".to_string(),
            target: "screenshot".to_string(),
            icon_url: None,
            score: 138,
        },
        SearchResultItem {
            id: "sys:terminal".to_string(),
            title: "打开 Windows Terminal 终端".to_string(),
            subtitle: "在用户主目录打开终端命令行 (terminal / wt / cmd)".to_string(),
            kind: "sys_action".to_string(),
            target: "terminal".to_string(),
            icon_url: None,
            score: 136,
        },
        SearchResultItem {
            id: "sys:control".to_string(),
            title: "打开 Windows 控制面板".to_string(),
            subtitle: "经典 Windows 系统控制面板 (control / 控制面板)".to_string(),
            kind: "sys_action".to_string(),
            target: "control".to_string(),
            icon_url: None,
            score: 134,
        },
        SearchResultItem {
            id: "sys:settings".to_string(),
            title: "打开 Windows 系统设置".to_string(),
            subtitle: "打开 Windows 11 系统设置主页 (win settings / 系统设置)".to_string(),
            kind: "sys_action".to_string(),
            target: "settings".to_string(),
            icon_url: None,
            score: 132,
        },
        SearchResultItem {
            id: "sys:sleep_pc".to_string(),
            title: "系统睡眠（电脑休眠待机）".to_string(),
            subtitle: "让电脑进入低功耗睡眠状态 (sleep pc / 睡眠)".to_string(),
            kind: "action".to_string(),
            target: "confirm_power:sleep_pc".to_string(),
            icon_url: None,
            score: 128,
        },
        SearchResultItem {
            id: "sys:signout".to_string(),
            title: "注销当前 Windows 账号".to_string(),
            subtitle: "退出当前用户会话并返回登录界面 (signout / logoff / 注销)".to_string(),
            kind: "action".to_string(),
            target: "confirm_power:signout".to_string(),
            icon_url: None,
            score: 126,
        },
        SearchResultItem {
            id: "sys:restart".to_string(),
            title: "重新启动电脑".to_string(),
            subtitle: "安全还原桌面与任务栏后重启 Windows (restart / reboot / 重启)".to_string(),
            kind: "action".to_string(),
            target: "confirm_power:restart".to_string(),
            icon_url: None,
            score: 124,
        },
        SearchResultItem {
            id: "sys:shutdown".to_string(),
            title: "关闭电脑（关机）".to_string(),
            subtitle: "安全还原桌面与任务栏后关闭 Windows (shutdown / 关机)".to_string(),
            kind: "action".to_string(),
            target: "confirm_power:shutdown".to_string(),
            icon_url: None,
            score: 122,
        },
    ]
}

fn parse_web_shortcut(q: &str) -> Option<(&'static str, &'static str, &'static str, &str)> {
    if let Some(t) = q.strip_prefix("bd ").map(str::trim).filter(|s| !s.is_empty()) {
        return Some(("baidu", "百度", "https://www.baidu.com/s?wd={q}", t));
    }
    if let Some(t) = q.strip_prefix("g ").map(str::trim).filter(|s| !s.is_empty()) {
        return Some(("google", "Google ", "https://www.google.com/search?q={q}", t));
    }
    if let Some(t) = q.strip_prefix("gh ").map(str::trim).filter(|s| !s.is_empty()) {
        return Some(("github", "GitHub ", "https://github.com/search?q={q}", t));
    }
    if let Some(t) = q.strip_prefix("bi ").map(str::trim).filter(|s| !s.is_empty()) {
        return Some(("bilibili", "B站 ", "https://search.bilibili.com/all?keyword={q}", t));
    }
    None
}

/// Fast subsequence + prefix + word-boundary fuzzy matcher.
pub fn fuzzy_score(query: &str, candidate: &str) -> Option<i32> {
    if query.is_empty() {
        return Some(0);
    }
    if candidate == query {
        return Some(1000);
    }
    if candidate.starts_with(query) {
        return Some(850 - (candidate.len() as i32).min(200));
    }
    if let Some(pos) = candidate.find(query) {
        return Some(700 - (pos as i32) * 3);
    }

    // Subsequence match
    let mut q_chars = query.chars().peekable();
    let mut score = 400i32;
    let mut prev_matched = false;
    for (idx, c) in candidate.chars().enumerate() {
        if let Some(&qc) = q_chars.peek() {
            if c == qc {
                q_chars.next();
                if prev_matched {
                    score += 25;
                }
                if idx == 0 {
                    score += 30;
                }
                prev_matched = true;
            } else {
                prev_matched = false;
                score -= 2;
            }
        } else {
            break;
        }
    }

    if q_chars.peek().is_none() {
        Some(score.max(50))
    } else {
        None
    }
}

fn looks_like_math(s: &str) -> bool {
    if s.is_empty() {
        return false;
    }
    let has_op = s.chars().any(|c| matches!(c, '+' | '-' | '*' | '/' | '^' | '%'));
    let has_digit = s.chars().any(|c| c.is_ascii_digit());
    let all_valid = s.chars().all(|c| {
        c.is_ascii_digit() || matches!(c, '+' | '-' | '*' | '/' | '^' | '%' | '(' | ')' | '.' | ' ')
    });
    has_op && has_digit && all_valid
}

fn format_number(v: f64) -> String {
    if (v - v.round()).abs() < 1e-10 && v.abs() < 1e15 {
        format!("{}", v.round() as i64)
    } else {
        let s = format!("{:.6}", v);
        s.trim_end_matches('0').trim_end_matches('.').to_string()
    }
}

/// Safe recursive-descent arithmetic evaluator supporting +, -, *, /, %, ^, unary -, and parentheses.
pub fn eval_math_expr(input: &str) -> Option<f64> {
    let tokens: Vec<char> = input.chars().filter(|c| !c.is_whitespace()).collect();
    if tokens.is_empty() {
        return None;
    }
    let mut pos = 0usize;
    let val = parse_add_sub(&tokens, &mut pos)?;
    if pos == tokens.len() && val.is_finite() {
        Some(val)
    } else {
        None
    }
}

fn parse_add_sub(t: &[char], pos: &mut usize) -> Option<f64> {
    let mut left = parse_mul_div(t, pos)?;
    while *pos < t.len() {
        match t[*pos] {
            '+' => {
                *pos += 1;
                left += parse_mul_div(t, pos)?;
            }
            '-' => {
                *pos += 1;
                left -= parse_mul_div(t, pos)?;
            }
            _ => break,
        }
    }
    Some(left)
}

fn parse_mul_div(t: &[char], pos: &mut usize) -> Option<f64> {
    let mut left = parse_pow(t, pos)?;
    while *pos < t.len() {
        match t[*pos] {
            '*' => {
                *pos += 1;
                left *= parse_pow(t, pos)?;
            }
            '/' => {
                *pos += 1;
                let r = parse_pow(t, pos)?;
                if r.abs() < f64::EPSILON {
                    return None;
                }
                left /= r;
            }
            '%' => {
                *pos += 1;
                let r = parse_pow(t, pos)?;
                if r.abs() < f64::EPSILON {
                    return None;
                }
                left %= r;
            }
            _ => break,
        }
    }
    Some(left)
}

fn parse_pow(t: &[char], pos: &mut usize) -> Option<f64> {
    let base = parse_unary(t, pos)?;
    if *pos < t.len() && t[*pos] == '^' {
        *pos += 1;
        let exp = parse_pow(t, pos)?;
        return Some(base.powf(exp));
    }
    Some(base)
}

fn parse_unary(t: &[char], pos: &mut usize) -> Option<f64> {
    if *pos < t.len() && t[*pos] == '-' {
        *pos += 1;
        return Some(-parse_unary(t, pos)?);
    }
    if *pos < t.len() && t[*pos] == '+' {
        *pos += 1;
        return parse_unary(t, pos);
    }
    parse_primary(t, pos)
}

fn parse_primary(t: &[char], pos: &mut usize) -> Option<f64> {
    if *pos >= t.len() {
        return None;
    }
    if t[*pos] == '(' {
        *pos += 1;
        let val = parse_add_sub(t, pos)?;
        if *pos < t.len() && t[*pos] == ')' {
            *pos += 1;
            return Some(val);
        }
        return None;
    }

    let start = *pos;
    let mut dot_seen = false;
    while *pos < t.len() && (t[*pos].is_ascii_digit() || (t[*pos] == '.' && !dot_seen)) {
        if t[*pos] == '.' {
            dot_seen = true;
        }
        *pos += 1;
    }
    if *pos == start {
        return None;
    }
    let s: String = t[start..*pos].iter().collect();
    s.parse::<f64>().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evaluates_math_expressions_safely() {
        assert_eq!(eval_math_expr("2 + 3 * 4"), Some(14.0));
        assert_eq!(eval_math_expr("(500 + 250) / 3"), Some(250.0));
        assert_eq!(eval_math_expr("2^10"), Some(1024.0));
        assert_eq!(eval_math_expr("-12.5 * 2"), Some(-25.0));
        assert_eq!(eval_math_expr("10 / 0"), None);
    }

    #[test]
    fn fuzzy_matcher_ranks_exact_and_prefix_highest() {
        let exact = fuzzy_score("vscode", "vscode").unwrap();
        let prefix = fuzzy_score("vs", "vscode").unwrap();
        let sub = fuzzy_score("vc", "vscode").unwrap();
        assert!(exact > prefix);
        assert!(prefix > sub);
        assert!(fuzzy_score("xyz", "vscode").is_none());
    }
}
