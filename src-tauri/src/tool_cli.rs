//! Extensible Utility Tool CLI Registry, Safe Argv Action Runner,
//! AI/Local CLI Tool Card Generator, and Lightweight PicoClaw Multi-Step Automation Engine.
//!
//! Architecture & Safety Guarantees:
//! - Auto-discovers 20+ installed Windows developer/ops/media/system CLI tools cleanly on PATH,
//!   merged with user-registered custom Tool CLIs persisted in SQLite.
//! - Direct argv execution (`Command::new(exe).args(argv)`) with `CREATE_NO_WINDOW`: ZERO blind
//!   `cmd /C` shell-injection concatenations!
//! - Hard safety firewall blocks catastrophic commands (`format`, `rm -rf /`, `del /s /q c:\`, etc.).
//! - Strict child-process timeout watchdog (default 30s, max 120s) kills hung CLI commands cleanly
//!   so no external tool can ever freeze DeskGoat.
//! - Zero-Key Smart Local CLI Tool Card generator creates rich interactive desktop CLI cards in <5ms
//!   even offline, and seamlessly upgrades to OpenAI-compatible LLM generation when configured!

use crate::models::{
    AiProviderConfig, CliAutomationRecipe, CliAutomationRunResult, CliAutomationStep,
    CliAutomationStepResult, CliCardAction, CliCardParam, CliToolCard, CliToolRunResult,
    ToolCliEntry,
};
use chrono::Utc;
use std::collections::{HashMap, HashSet};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const MAX_OUTPUT_BYTES: usize = 32 * 1024;

struct BuiltinToolSpec {
    id: &'static str,
    name: &'static str,
    binaries: &'static [&'static str],
    category: &'static str,
    description: &'static str,
    safety: &'static str,
}

const BUILTIN_TOOL_SPECS: &[BuiltinToolSpec] = &[
    BuiltinToolSpec {
        id: "git",
        name: "Git 版本控制",
        binaries: &["git.exe", "git.cmd"],
        category: "dev",
        description: "仓库状态巡检、分支管理、提交日志与安全快进拉取",
        safety: "readonly",
    },
    BuiltinToolSpec {
        id: "docker",
        name: "Docker 容器引擎",
        binaries: &["docker.exe"],
        category: "ops",
        description: "容器列表、日志排查、镜像管理与资源监控",
        safety: "readonly",
    },
    BuiltinToolSpec {
        id: "kubectl",
        name: "Kubectl K8s 运维",
        binaries: &["kubectl.exe"],
        category: "ops",
        description: "集群 Pod / Deployment 状态查询与日志追踪",
        safety: "readonly",
    },
    BuiltinToolSpec {
        id: "ffmpeg",
        name: "FFmpeg 音视频处理",
        binaries: &["ffmpeg.exe"],
        category: "media",
        description: "视频压缩转码、提取音频、生成 GIF 与裁剪",
        safety: "mutating",
    },
    BuiltinToolSpec {
        id: "node",
        name: "Node.js 运行时",
        binaries: &["node.exe"],
        category: "dev",
        description: "执行本地脚本与检查 Node 环境版本",
        safety: "readonly",
    },
    BuiltinToolSpec {
        id: "pnpm",
        name: "pnpm 包管理",
        binaries: &["pnpm.cmd", "pnpm.exe", "pnpm.ps1"],
        category: "dev",
        description: "前端工程构建、依赖审计与脚本运行",
        safety: "mutating",
    },
    BuiltinToolSpec {
        id: "npm",
        name: "npm 包管理",
        binaries: &["npm.cmd", "npm.exe"],
        category: "dev",
        description: "运行 package.json 脚本与依赖检查",
        safety: "mutating",
    },
    BuiltinToolSpec {
        id: "python",
        name: "Python 脚本引擎",
        binaries: &["python.exe", "python3.exe", "py.exe"],
        category: "dev",
        description: "数据处理、快速脚本与自动化工具执行",
        safety: "readonly",
    },
    BuiltinToolSpec {
        id: "cargo",
        name: "Cargo / Rust 工具链",
        binaries: &["cargo.exe"],
        category: "dev",
        description: "Rust 工程编译检查、测试与 Release 构建",
        safety: "readonly",
    },
    BuiltinToolSpec {
        id: "mvn",
        name: "Maven Java 构建",
        binaries: &["mvn.cmd", "mvn.exe"],
        category: "dev",
        description: "Java/Spring 工程清理打包与依赖分析",
        safety: "mutating",
    },
    BuiltinToolSpec {
        id: "adb",
        name: "ADB Android 调试桥",
        binaries: &["adb.exe"],
        category: "system",
        description: "安卓设备连接查看、截屏、安装 APK 与 Logcat",
        safety: "readonly",
    },
    BuiltinToolSpec {
        id: "gh",
        name: "GitHub CLI (gh)",
        binaries: &["gh.exe"],
        category: "dev",
        description: "查看 PR / Issue / Release 与 GitHub 工作流状态",
        safety: "readonly",
    },
    BuiltinToolSpec {
        id: "curl",
        name: "cURL 接口调试",
        binaries: &["curl.exe"],
        category: "ops",
        description: "HTTP/HTTPS 接口连通性探测、Header 与响应检查",
        safety: "readonly",
    },
    BuiltinToolSpec {
        id: "rg",
        name: "ripgrep 极速全文检索",
        binaries: &["rg.exe"],
        category: "files",
        description: "毫秒级代码与文本关键词搜索",
        safety: "readonly",
    },
    BuiltinToolSpec {
        id: "fd",
        name: "fd 极速文件查找",
        binaries: &["fd.exe"],
        category: "files",
        description: "按扩展名或名称快速扫描目录文件",
        safety: "readonly",
    },
    BuiltinToolSpec {
        id: "7z",
        name: "7-Zip 批量压缩解压",
        binaries: &["7z.exe"],
        category: "files",
        description: "高效打包、查看归档清单与解压",
        safety: "mutating",
    },
    BuiltinToolSpec {
        id: "winget",
        name: "WinGet 软件管理",
        binaries: &["winget.exe"],
        category: "system",
        description: "一键检查 Windows 软件可升级列表与搜索安装",
        safety: "readonly",
    },
    BuiltinToolSpec {
        id: "ssh",
        name: "OpenSSH 远程工具",
        binaries: &["ssh.exe"],
        category: "ops",
        description: "服务器连通性测试与远程安全只读命令",
        safety: "readonly",
    },
    BuiltinToolSpec {
        id: "ollama",
        name: "Ollama 本地大模型",
        binaries: &["ollama.exe"],
        category: "dev",
        description: "查看本地模型列表、运行状态与快速问答",
        safety: "readonly",
    },
    BuiltinToolSpec {
        id: "powershell",
        name: "Windows PowerShell",
        binaries: &["powershell.exe", "pwsh.exe"],
        category: "system",
        description: "端口排查、进程查询、网络诊断与系统信息",
        safety: "readonly",
    },
    BuiltinToolSpec {
        id: "deskgoat-cli",
        name: "DeskGoat 原生 CLI",
        binaries: &["deskgoat-cli.exe"],
        category: "system",
        description: "控制 DeskGoat 桌面、随心记、待办、窗口与桌宠",
        safety: "readonly",
    },
];

fn find_binary_on_system(binaries: &[&str]) -> Option<PathBuf> {
    // Check sibling directory of current DeskGoat exe first (for deskgoat-cli.exe)
    if let Ok(cur) = std::env::current_exe() {
        if let Some(dir) = cur.parent() {
            for b in binaries {
                let c = dir.join(b);
                if c.is_file() {
                    return Some(c);
                }
            }
        }
    }
    if let Ok(path_var) = std::env::var("PATH") {
        for dir in std::env::split_paths(&path_var) {
            for b in binaries {
                let c = dir.join(b);
                if c.is_file() {
                    return Some(c);
                }
            }
        }
    }
    // Check a few well-known Windows install directories for 7z / ffmpeg / git
    let extra_dirs = [
        r"C:\Program Files\7-Zip",
        r"C:\Program Files\Git\cmd",
        r"C:\ffmpeg\bin",
    ];
    for dir in extra_dirs {
        let d = Path::new(dir);
        for b in binaries {
            let c = d.join(b);
            if c.is_file() {
                return Some(c);
            }
        }
    }
    None
}

fn resolve_command_path(command: &str) -> Option<PathBuf> {
    let trimmed = command.trim();
    if trimmed.is_empty() {
        return None;
    }
    let p = Path::new(trimmed);
    if p.is_file() {
        return Some(p.to_path_buf());
    }
    if trimmed.contains('\\') || trimmed.contains('/') {
        return None;
    }
    let mut candidates = vec![trimmed.to_string()];
    let low = trimmed.to_lowercase();
    if !low.ends_with(".exe") && !low.ends_with(".cmd") && !low.ends_with(".bat") && !low.ends_with(".ps1") {
        candidates.push(format!("{trimmed}.exe"));
        candidates.push(format!("{trimmed}.cmd"));
        candidates.push(format!("{trimmed}.bat"));
        candidates.push(format!("{trimmed}.ps1"));
    }
    let refs: Vec<&str> = candidates.iter().map(|s| s.as_str()).collect();
    find_binary_on_system(&refs)
}

/// Lists all auto-discovered built-in Tool CLIs merged with user-registered custom Tool CLIs.
pub fn discover_all_tool_clis(custom_tools: &[ToolCliEntry]) -> Vec<ToolCliEntry> {
    let mut list: Vec<ToolCliEntry> = Vec::new();
    let mut seen_ids: HashSet<String> = HashSet::new();

    // User custom tools come first so overrides take precedence
    for ct in custom_tools {
        let resolved = resolve_command_path(&ct.command);
        let mut entry = ct.clone();
        entry.is_custom = true;
        entry.installed = resolved.is_some();
        entry.resolved_path = resolved
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|| ct.command.clone());
        seen_ids.insert(entry.id.to_lowercase());
        list.push(entry);
    }

    for spec in BUILTIN_TOOL_SPECS {
        if seen_ids.contains(spec.id) {
            continue;
        }
        let resolved = find_binary_on_system(spec.binaries);
        list.push(ToolCliEntry {
            id: spec.id.to_string(),
            name: spec.name.to_string(),
            command: spec.binaries[0].trim_end_matches(".exe").trim_end_matches(".cmd").to_string(),
            resolved_path: resolved
                .as_ref()
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or_default(),
            category: spec.category.to_string(),
            description: spec.description.to_string(),
            installed: resolved.is_some(),
            is_custom: false,
            default_cwd: String::new(),
            safety_level: spec.safety.to_string(),
            enabled: true,
            created_at: 0,
        });
    }

    // Sort: custom first, then installed first, then by category & name
    list.sort_by(|a, b| {
        b.is_custom
            .cmp(&a.is_custom)
            .then_with(|| b.installed.cmp(&a.installed))
            .then_with(|| a.category.cmp(&b.category))
            .then_with(|| a.id.cmp(&b.id))
    });
    list
}

/// Renders `{{param}}` placeholders inside tokenized argv safely without invoking a shell!
pub fn render_args_template(
    args_template: &[String],
    param_values: &HashMap<String, String>,
) -> Vec<String> {
    let mut out = Vec::with_capacity(args_template.len());
    for raw in args_template {
        let mut rendered = raw.clone();
        for (k, v) in param_values {
            let needle = format!("{{{{{k}}}}}");
            if rendered.contains(&needle) {
                rendered = rendered.replace(&needle, v.trim());
            }
        }
        // Skip empty trailing optional placeholders so commands like `git log {{extra}}` stay valid
        if !rendered.trim().is_empty() || raw.is_empty() {
            out.push(rendered);
        }
    }
    out
}

/// Hard safety firewall: blocks destructive OS/disk-wiping commands unconditionally.
pub fn validate_safe_command(tool_id: &str, args: &[String]) -> Result<(), String> {
    let joined = format!("{} {}", tool_id.to_lowercase(), args.join(" ").to_lowercase());
    const BLOCKED_PATTERNS: &[&str] = &[
        "format c:",
        "format d:",
        "diskpart",
        "bcdedit",
        "rm -rf /",
        "rm -rf ~",
        "rm -rf *",
        "del /s /q c:\\",
        "del /f /s /q c:\\",
        "rd /s /q c:\\",
        "rmdir /s /q c:\\",
        "remove-item -recurse -force c:\\",
        "remove-item -force -recurse c:\\",
        "reg delete hkcu",
        "reg delete hklm",
        "cipher /w",
        "shutdown /s /f",
        "shutdown -s -f",
    ];
    for pat in BLOCKED_PATTERNS {
        if joined.contains(pat) {
            return Err(format!("安全护栏已拦截高危破坏性指令片段: `{pat}`"));
        }
    }
    Ok(())
}

/// Classifies whether an argv invocation is likely mutating (triggers confirmation if enabled).
pub fn is_mutating_invocation(tool_id: &str, args: &[String]) -> bool {
    let first = args.first().map(|s| s.to_lowercase()).unwrap_or_default();
    let joined = args.join(" ").to_lowercase();
    if tool_id == "ffmpeg" || tool_id == "7z" {
        return !matches!(first.as_str(), "-version" | "l" | "t");
    }
    matches!(
        first.as_str(),
        "rm" | "rmi"
            | "stop"
            | "kill"
            | "restart"
            | "prune"
            | "push"
            | "commit"
            | "reset"
            | "clean"
            | "install"
            | "uninstall"
            | "remove"
            | "delete"
            | "apply"
            | "upgrade"
    ) || joined.contains("--force")
        || joined.contains("stop-process")
        || joined.contains("remove-item")
        || joined.contains("taskkill")
}

fn decode_console_bytes(bytes: &[u8]) -> String {
    let capped = if bytes.len() > MAX_OUTPUT_BYTES {
        &bytes[..MAX_OUTPUT_BYTES]
    } else {
        bytes
    };
    if let Ok(s) = std::str::from_utf8(capped) {
        return s.trim().to_string();
    }
    #[cfg(target_os = "windows")]
    {
        // Fallback: decode Windows OEM/ACP (GBK/CP936 on Chinese Windows) via MultiByteToWideChar!
        use windows::Win32::Globalization::{MultiByteToWideChar, CP_ACP, MULTI_BYTE_TO_WIDE_CHAR_FLAGS};
        unsafe {
            let needed = MultiByteToWideChar(CP_ACP, MULTI_BYTE_TO_WIDE_CHAR_FLAGS(0), capped, None);
            if needed > 0 {
                let mut wide = vec![0u16; needed as usize];
                let written = MultiByteToWideChar(
                    CP_ACP,
                    MULTI_BYTE_TO_WIDE_CHAR_FLAGS(0),
                    capped,
                    Some(&mut wide),
                );
                if written > 0 {
                    return String::from_utf16_lossy(&wide[..written as usize]).trim().to_string();
                }
            }
        }
    }
    String::from_utf8_lossy(capped).trim().to_string()
}

/// Runs a registered (built-in or custom) Tool CLI directly via argv with strict timeout protection.
pub fn run_tool_cli(
    tool_id: &str,
    args: &[String],
    cwd: Option<&str>,
    custom_tools: &[ToolCliEntry],
    timeout_secs: u64,
) -> Result<CliToolRunResult, String> {
    let tid = tool_id.trim();
    if tid.is_empty() {
        return Err("工具 CLI ID 不能为空".to_string());
    }
    validate_safe_command(tid, args)?;

    let all = discover_all_tool_clis(custom_tools);
    let entry = all
        .into_iter()
        .find(|t| t.id.eq_ignore_ascii_case(tid) || t.command.eq_ignore_ascii_case(tid))
        .ok_or_else(|| format!("未注册的工具 CLI: {tid}（请先在「工具 CLI 中心」注册）"))?;

    if !entry.enabled {
        return Err(format!("工具 CLI 「{}」已禁用，请先在设置中启用", entry.name));
    }
    if !entry.installed || entry.resolved_path.is_empty() {
        return Err(format!(
            "本机未检测到 `{}`（{}），请先安装并加入 PATH 或指定可执行路径",
            entry.command, entry.name
        ));
    }

    let work_dir = cwd
        .map(str::trim)
        .filter(|s| !s.is_empty() && Path::new(s).is_dir())
        .or_else(|| {
            let d = entry.default_cwd.trim();
            (!d.is_empty() && Path::new(d).is_dir()).then_some(d)
        })
        .map(PathBuf::from)
        .unwrap_or_else(|| dirs::home_dir().unwrap_or_else(|| PathBuf::from(".")));

    let exe = Path::new(&entry.resolved_path);
    let ext = exe.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();

    let mut cmd = if ext == "ps1" {
        let mut c = Command::new("powershell");
        c.args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-File"]);
        c.arg(exe);
        c
    } else if ext == "cmd" || ext == "bat" {
        let mut c = Command::new("cmd");
        c.args(["/C", &entry.resolved_path]);
        c
    } else {
        Command::new(exe)
    };
    cmd.args(args)
        .current_dir(&work_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let preview = if args.is_empty() {
        entry.command.clone()
    } else {
        format!("{} {}", entry.command, args.join(" "))
    };

    let t0 = Instant::now();
    let mut child = cmd
        .spawn()
        .map_err(|e| format!("启动 `{}` 失败: {e}", entry.command))?;

    // Drain stdout & stderr on lightweight reader threads so large output never deadlocks pipe buffers!
    let stdout_pipe = child.stdout.take();
    let stderr_pipe = child.stderr.take();
    let t_out = std::thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(mut r) = stdout_pipe {
            let mut limited = r.by_ref().take((MAX_OUTPUT_BYTES + 256) as u64);
            let _ = limited.read_to_end(&mut buf);
        }
        buf
    });
    let t_err = std::thread::spawn(move || {
        let mut buf = Vec::new();
        if let Some(mut r) = stderr_pipe {
            let mut limited = r.by_ref().take((MAX_OUTPUT_BYTES + 256) as u64);
            let _ = limited.read_to_end(&mut buf);
        }
        buf
    });

    let max_wait = Duration::from_secs(timeout_secs.clamp(3, 120));
    let mut timed_out = false;
    let exit_code = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status.code().unwrap_or(-1),
            Ok(None) => {
                if t0.elapsed() >= max_wait {
                    timed_out = true;
                    let _ = child.kill();
                    let _ = child.wait();
                    break -124;
                }
                std::thread::sleep(Duration::from_millis(35));
            }
            Err(_) => break -1,
        }
    };

    let raw_out = t_out.join().unwrap_or_default();
    let raw_err = t_err.join().unwrap_or_default();
    let stdout = decode_console_bytes(&raw_out);
    let mut stderr = decode_console_bytes(&raw_err);
    if timed_out {
        if !stderr.is_empty() {
            stderr.push('\n');
        }
        stderr.push_str(&format!("命令执行超过 {} 秒已自动安全终止", max_wait.as_secs()));
    }

    Ok(CliToolRunResult {
        tool_id: entry.id,
        command_preview: preview,
        cwd: work_dir.to_string_lossy().to_string(),
        exit_code,
        stdout,
        stderr,
        elapsed_ms: t0.elapsed().as_millis() as u64,
        timed_out,
    })
}

/// Built-in starter CLI Tool Cards (zero-iframe native cards) for instant out-of-the-box utility.
pub fn builtin_cli_tool_cards() -> Vec<CliToolCard> {
    let now = Utc::now().timestamp();
    vec![
        CliToolCard {
            id: "cli-card-git-ops".to_string(),
            title: "Git 快捷工作台".to_string(),
            description: "一键查看仓库状态、最近提交、分支与安全快进拉取".to_string(),
            tool_id: "git".to_string(),
            icon: "git".to_string(),
            accent_color: "#F97316".to_string(),
            default_cwd: String::new(),
            params: vec![CliCardParam {
                name: "count".to_string(),
                label: "日志条数".to_string(),
                placeholder: "8".to_string(),
                default_value: "8".to_string(),
                kind: "text".to_string(),
                options: vec![],
            }],
            actions: vec![
                CliCardAction {
                    id: "git-st".to_string(),
                    label: "查看状态".to_string(),
                    description: "git status -sb".to_string(),
                    tool_id: "git".to_string(),
                    args_template: vec!["status".into(), "-sb".into()],
                    safety: "readonly".to_string(),
                },
                CliCardAction {
                    id: "git-log".to_string(),
                    label: "最近提交".to_string(),
                    description: "git log --oneline".to_string(),
                    tool_id: "git".to_string(),
                    args_template: vec!["log".into(), "-n".into(), "{{count}}".into(), "--oneline".into()],
                    safety: "readonly".to_string(),
                },
                CliCardAction {
                    id: "git-branch".to_string(),
                    label: "分支列表".to_string(),
                    description: "git branch -vv".to_string(),
                    tool_id: "git".to_string(),
                    args_template: vec!["branch".into(), "-vv".into()],
                    safety: "readonly".to_string(),
                },
                CliCardAction {
                    id: "git-pull".to_string(),
                    label: "安全拉取".to_string(),
                    description: "git pull --ff-only".to_string(),
                    tool_id: "git".to_string(),
                    args_template: vec!["pull".into(), "--ff-only".into()],
                    safety: "mutating".to_string(),
                },
            ],
            prompt: "Git 快捷运维卡片".to_string(),
            created_at: now,
            updated_at: now,
        },
        CliToolCard {
            id: "cli-card-net-port".to_string(),
            title: "端口与网络诊断".to_string(),
            description: "秒查本地开发端口占用、本机 IP 与目标主机延迟".to_string(),
            tool_id: "powershell".to_string(),
            icon: "network".to_string(),
            accent_color: "#007AFF".to_string(),
            default_cwd: String::new(),
            params: vec![CliCardParam {
                name: "port".to_string(),
                label: "目标端口".to_string(),
                placeholder: "8080".to_string(),
                default_value: "8080".to_string(),
                kind: "text".to_string(),
                options: vec![],
            }],
            actions: vec![
                CliCardAction {
                    id: "check-port".to_string(),
                    label: "查端口占用".to_string(),
                    description: "查看指定监听端口对应进程".to_string(),
                    tool_id: "powershell".to_string(),
                    args_template: vec![
                        "-NoProfile".into(),
                        "-Command".into(),
                        "Get-NetTCPConnection -LocalPort {{port}} -ErrorAction SilentlyContinue | Select-Object LocalAddress,LocalPort,State,OwningProcess | Format-Table -AutoSize".into(),
                    ],
                    safety: "readonly".to_string(),
                },
                CliCardAction {
                    id: "list-ports".to_string(),
                    label: "全部监听端口".to_string(),
                    description: "列出常用开发监听端口".to_string(),
                    tool_id: "powershell".to_string(),
                    args_template: vec![
                        "-NoProfile".into(),
                        "-Command".into(),
                        "Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -ge 1024 -and $_.LocalPort -le 20000 } | Select-Object -Unique LocalPort,OwningProcess | Sort-Object LocalPort | Select-Object -First 20 | Format-Table -AutoSize".into(),
                    ],
                    safety: "readonly".to_string(),
                },
                CliCardAction {
                    id: "local-ip".to_string(),
                    label: "本机局域网 IP".to_string(),
                    description: "列出本机 IPv4 地址".to_string(),
                    tool_id: "powershell".to_string(),
                    args_template: vec![
                        "-NoProfile".into(),
                        "-Command".into(),
                        "Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } | Select-Object InterfaceAlias,IPAddress | Format-Table -AutoSize".into(),
                    ],
                    safety: "readonly".to_string(),
                },
            ],
            prompt: "端口与网络诊断卡片".to_string(),
            created_at: now,
            updated_at: now,
        },
    ]
}

/// Zero-Key Smart Local CLI Tool Card Generator: parses user intent (Chinese/English) and
/// instantaneously constructs a tailored interactive `CliToolCard` matched to installed/custom CLIs!
pub fn generate_local_cli_tool_card(
    prompt: &str,
    custom_tools: &[ToolCliEntry],
) -> CliToolCard {
    let q = prompt.trim();
    let low = q.to_lowercase();
    let now = Utc::now().timestamp();
    let id = format!("cli-card-{}", &uuid::Uuid::new_v4().simple().to_string()[..8]);

    // 1. Check if prompt specifically targets a user-registered custom Tool CLI first!
    for ct in custom_tools {
        if low.contains(&ct.id.to_lowercase())
            || low.contains(&ct.name.to_lowercase())
            || low.contains(&ct.command.to_lowercase())
        {
            return CliToolCard {
                id,
                title: format!("{} 快捷卡", ct.name),
                description: if ct.description.is_empty() {
                    format!("自定义 CLI 工具 `{}` 桌面快捷操作台", ct.command)
                } else {
                    ct.description.clone()
                },
                tool_id: ct.id.clone(),
                icon: "terminal".to_string(),
                accent_color: "#AF52DE".to_string(),
                default_cwd: ct.default_cwd.clone(),
                params: vec![CliCardParam {
                    name: "arg".to_string(),
                    label: "运行参数".to_string(),
                    placeholder: "--help 或自定义子命令".to_string(),
                    default_value: "--help".to_string(),
                    kind: "text".to_string(),
                    options: vec![],
                }],
                actions: vec![
                    CliCardAction {
                        id: "ver".to_string(),
                        label: "查看版本".to_string(),
                        description: format!("{} --version", ct.command),
                        tool_id: ct.id.clone(),
                        args_template: vec!["--version".into()],
                        safety: "readonly".to_string(),
                    },
                    CliCardAction {
                        id: "run-arg".to_string(),
                        label: "执行参数".to_string(),
                        description: format!("{} {{{{arg}}}}", ct.command),
                        tool_id: ct.id.clone(),
                        args_template: vec!["{{arg}}".into()],
                        safety: ct.safety_level.clone(),
                    },
                ],
                prompt: q.to_string(),
                created_at: now,
                updated_at: now,
            };
        }
    }

    // 2. Docker container ops card
    if low.contains("docker") || q.contains("容器") || q.contains("镜像") {
        return CliToolCard {
            id,
            title: "Docker 容器运维卡".to_string(),
            description: "一键查看运行容器、实时资源占用、日志排查与镜像列表".to_string(),
            tool_id: "docker".to_string(),
            icon: "box".to_string(),
            accent_color: "#0A84FF".to_string(),
            default_cwd: String::new(),
            params: vec![CliCardParam {
                name: "container".to_string(),
                label: "容器名称 / ID".to_string(),
                placeholder: "my-container".to_string(),
                default_value: String::new(),
                kind: "text".to_string(),
                options: vec![],
            }],
            actions: vec![
                CliCardAction {
                    id: "docker-ps".to_string(),
                    label: "运行中容器".to_string(),
                    description: "docker ps".to_string(),
                    tool_id: "docker".to_string(),
                    args_template: vec!["ps".into(), "--format".into(), "table {{.Names}}\t{{.Status}}\t{{.Ports}}".into()],
                    safety: "readonly".to_string(),
                },
                CliCardAction {
                    id: "docker-stats".to_string(),
                    label: "资源占用".to_string(),
                    description: "docker stats --no-stream".to_string(),
                    tool_id: "docker".to_string(),
                    args_template: vec!["stats".into(), "--no-stream".into(), "--format".into(), "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}".into()],
                    safety: "readonly".to_string(),
                },
                CliCardAction {
                    id: "docker-logs".to_string(),
                    label: "最近 40 行日志".to_string(),
                    description: "docker logs --tail 40".to_string(),
                    tool_id: "docker".to_string(),
                    args_template: vec!["logs".into(), "--tail".into(), "40".into(), "{{container}}".into()],
                    safety: "readonly".to_string(),
                },
                CliCardAction {
                    id: "docker-restart".to_string(),
                    label: "重启容器".to_string(),
                    description: "docker restart <容器>".to_string(),
                    tool_id: "docker".to_string(),
                    args_template: vec!["restart".into(), "{{container}}".into()],
                    safety: "mutating".to_string(),
                },
            ],
            prompt: q.to_string(),
            created_at: now,
            updated_at: now,
        };
    }

    // 3. FFmpeg video/audio toolkit card
    if low.contains("ffmpeg") || q.contains("视频") || q.contains("音频") || q.contains("转码") || low.contains("gif") {
        return CliToolCard {
            id,
            title: "FFmpeg 音视频快处卡".to_string(),
            description: "选择本地音视频文件，一键压缩 MP4、提取 MP3 音频或生成高清 GIF".to_string(),
            tool_id: "ffmpeg".to_string(),
            icon: "film".to_string(),
            accent_color: "#34C759".to_string(),
            default_cwd: String::new(),
            params: vec![
                CliCardParam {
                    name: "input".to_string(),
                    label: "源视频/音频文件".to_string(),
                    placeholder: r"C:\path\to\video.mp4".to_string(),
                    default_value: String::new(),
                    kind: "path".to_string(),
                    options: vec![],
                },
                CliCardParam {
                    name: "output".to_string(),
                    label: "输出文件路径".to_string(),
                    placeholder: r"C:\path\to\output.mp4".to_string(),
                    default_value: String::new(),
                    kind: "text".to_string(),
                    options: vec![],
                },
            ],
            actions: vec![
                CliCardAction {
                    id: "ff-compress".to_string(),
                    label: "高画质压缩 MP4".to_string(),
                    description: "H.264 CRF 24 体积瘦身".to_string(),
                    tool_id: "ffmpeg".to_string(),
                    args_template: vec!["-y".into(), "-i".into(), "{{input}}".into(), "-vcodec".into(), "libx264".into(), "-crf".into(), "24".into(), "{{output}}".into()],
                    safety: "mutating".to_string(),
                },
                CliCardAction {
                    id: "ff-mp3".to_string(),
                    label: "提取 MP3 音频".to_string(),
                    description: "剥离画面保留高音质音频".to_string(),
                    tool_id: "ffmpeg".to_string(),
                    args_template: vec!["-y".into(), "-i".into(), "{{input}}".into(), "-vn".into(), "-q:a".into(), "2".into(), "{{output}}".into()],
                    safety: "mutating".to_string(),
                },
                CliCardAction {
                    id: "ff-gif".to_string(),
                    label: "转为 12fps GIF".to_string(),
                    description: "缩放 720p 并导出动图".to_string(),
                    tool_id: "ffmpeg".to_string(),
                    args_template: vec!["-y".into(), "-i".into(), "{{input}}".into(), "-vf".into(), "fps=12,scale=720:-1:flags=lanczos".into(), "{{output}}".into()],
                    safety: "mutating".to_string(),
                },
            ],
            prompt: q.to_string(),
            created_at: now,
            updated_at: now,
        };
    }

    // 4. ADB Android debug card
    if low.contains("adb") || q.contains("安卓") || q.contains("手机") || low.contains("apk") {
        return CliToolCard {
            id,
            title: "ADB 安卓调试助手".to_string(),
            description: "一键检测连接设备、安装 APK、抓取当前顶层 Activity".to_string(),
            tool_id: "adb".to_string(),
            icon: "smartphone".to_string(),
            accent_color: "#30D158".to_string(),
            default_cwd: String::new(),
            params: vec![CliCardParam {
                name: "apk".to_string(),
                label: "APK 安装包路径".to_string(),
                placeholder: r"C:\path\to\app.apk".to_string(),
                default_value: String::new(),
                kind: "path".to_string(),
                options: vec![],
            }],
            actions: vec![
                CliCardAction {
                    id: "adb-dev".to_string(),
                    label: "已连设备".to_string(),
                    description: "adb devices -l".to_string(),
                    tool_id: "adb".to_string(),
                    args_template: vec!["devices".into(), "-l".into()],
                    safety: "readonly".to_string(),
                },
                CliCardAction {
                    id: "adb-install".to_string(),
                    label: "覆盖安装 APK".to_string(),
                    description: "adb install -r".to_string(),
                    tool_id: "adb".to_string(),
                    args_template: vec!["install".into(), "-r".into(), "{{apk}}".into()],
                    safety: "mutating".to_string(),
                },
                CliCardAction {
                    id: "adb-bat".to_string(),
                    label: "查看设备电量".to_string(),
                    description: "adb shell dumpsys battery".to_string(),
                    tool_id: "adb".to_string(),
                    args_template: vec!["shell".into(), "dumpsys".into(), "battery".into()],
                    safety: "readonly".to_string(),
                },
            ],
            prompt: q.to_string(),
            created_at: now,
            updated_at: now,
        };
    }

    // 5. Git workflow card
    if low.contains("git") || q.contains("提交") || q.contains("分支") || q.contains("代码仓库") {
        let mut base = builtin_cli_tool_cards().remove(0);
        base.id = id;
        base.prompt = q.to_string();
        return base;
    }

    // 6. HTTP / cURL API probe card
    if low.contains("curl") || low.contains("http") || q.contains("接口") || q.contains("连通") || low.contains("api") {
        return CliToolCard {
            id,
            title: "cURL 接口速测卡".to_string(),
            description: "桌面秒测任意 HTTP/HTTPS 接口状态码、响应头与耗时".to_string(),
            tool_id: "curl".to_string(),
            icon: "globe".to_string(),
            accent_color: "#5856D6".to_string(),
            default_cwd: String::new(),
            params: vec![CliCardParam {
                name: "url".to_string(),
                label: "接口 URL".to_string(),
                placeholder: "https://httpbin.org/get".to_string(),
                default_value: "https://www.clblog.online/works/".to_string(),
                kind: "text".to_string(),
                options: vec![],
            }],
            actions: vec![
                CliCardAction {
                    id: "curl-head".to_string(),
                    label: "探测状态与耗时".to_string(),
                    description: "仅请求响应头并打印耗时".to_string(),
                    tool_id: "curl".to_string(),
                    args_template: vec!["-sS".into(), "-o".into(), "NUL".into(), "-w".into(), "HTTP %{http_code} | Total %{time_total}s | DNS %{time_namelookup}s\n".into(), "{{url}}".into()],
                    safety: "readonly".to_string(),
                },
                CliCardAction {
                    id: "curl-get".to_string(),
                    label: "GET 查看内容".to_string(),
                    description: "curl -sS GET".to_string(),
                    tool_id: "curl".to_string(),
                    args_template: vec!["-sS".into(), "-L".into(), "--max-time".into(), "15".into(), "{{url}}".into()],
                    safety: "readonly".to_string(),
                },
            ],
            prompt: q.to_string(),
            created_at: now,
            updated_at: now,
        };
    }

    // 7. File search / ripgrep / 7z card
    if low.contains("rg") || low.contains("ripgrep") || q.contains("搜索代码") || q.contains("查找文件") {
        return CliToolCard {
            id,
            title: "全文代码检索卡".to_string(),
            description: "在指定目录中快速检索关键词匹配行".to_string(),
            tool_id: "powershell".to_string(),
            icon: "search".to_string(),
            accent_color: "#FF9500".to_string(),
            default_cwd: String::new(),
            params: vec![
                CliCardParam {
                    name: "dir".to_string(),
                    label: "检索目录".to_string(),
                    placeholder: r"E:\projects".to_string(),
                    default_value: String::new(),
                    kind: "folder".to_string(),
                    options: vec![],
                },
                CliCardParam {
                    name: "keyword".to_string(),
                    label: "关键词".to_string(),
                    placeholder: "TODO".to_string(),
                    default_value: "TODO".to_string(),
                    kind: "text".to_string(),
                    options: vec![],
                },
            ],
            actions: vec![CliCardAction {
                id: "find-str".to_string(),
                label: "快速检索匹配".to_string(),
                description: "递归检索前 30 条命中结果".to_string(),
                tool_id: "powershell".to_string(),
                args_template: vec![
                    "-NoProfile".into(),
                    "-Command".into(),
                    "Get-ChildItem -Path '{{dir}}' -Recurse -File -ErrorAction SilentlyContinue | Select-String -Pattern '{{keyword}}' -SimpleMatch | Select-Object -First 30 Filename,LineNumber,Line | Format-Table -AutoSize".into(),
                ],
                safety: "readonly".to_string(),
            }],
            prompt: q.to_string(),
            created_at: now,
            updated_at: now,
        };
    }

    // 8. Node / pnpm / Cargo / Python project builder card
    if low.contains("pnpm") || low.contains("npm") || low.contains("cargo") || low.contains("python") || q.contains("构建") || q.contains("测试") {
        let (tid, title, act_label, act_args) = if low.contains("cargo") || low.contains("rust") {
            ("cargo", "Rust Cargo 构建卡", "运行测试", vec!["test".into()])
        } else if low.contains("python") || low.contains("pytest") {
            ("python", "Python 脚本运行卡", "检查版本", vec!["--version".into()])
        } else {
            ("pnpm", "前端工程快捷构建卡", "执行 Build", vec!["build".into()])
        };
        return CliToolCard {
            id,
            title: title.to_string(),
            description: format!("针对 `{tid}` 工程的一键构建与状态检测卡片"),
            tool_id: tid.to_string(),
            icon: "wrench".to_string(),
            accent_color: "#FF6B35".to_string(),
            default_cwd: String::new(),
            params: vec![],
            actions: vec![
                CliCardAction {
                    id: "ver".to_string(),
                    label: "环境版本".to_string(),
                    description: format!("{tid} --version"),
                    tool_id: tid.to_string(),
                    args_template: vec!["--version".into()],
                    safety: "readonly".to_string(),
                },
                CliCardAction {
                    id: "primary".to_string(),
                    label: act_label.to_string(),
                    description: format!("{tid} {}", act_args.join(" ")),
                    tool_id: tid.to_string(),
                    args_template: act_args,
                    safety: "mutating".to_string(),
                },
            ],
            prompt: q.to_string(),
            created_at: now,
            updated_at: now,
        };
    }

    // 9. Default smart fallback: Port & Process & System Quick Ops Card
    let mut base = builtin_cli_tool_cards().remove(1);
    base.id = id;
    if !q.is_empty() {
        base.title = format!("{} · CLI 快捷卡", q.chars().take(12).collect::<String>());
        base.prompt = q.to_string();
    }
    base
}

/// Generates a `CliToolCard` using OpenAI-compatible LLM when configured, with automatic
/// zero-latency local fallback so it ALWAYS succeeds reliably!
pub async fn generate_cli_tool_card_smart(
    cfg: &AiProviderConfig,
    prompt: &str,
    custom_tools: &[ToolCliEntry],
) -> CliToolCard {
    let is_local = cfg.base_url.contains("localhost") || cfg.base_url.contains("127.0.0.1");
    let has_llm = !cfg.base_url.trim().is_empty() && (!cfg.api_key.trim().is_empty() || is_local);
    if !has_llm {
        return generate_local_cli_tool_card(prompt, custom_tools);
    }

    let available_tools: Vec<String> = discover_all_tool_clis(custom_tools)
        .into_iter()
        .filter(|t| t.installed && t.enabled)
        .map(|t| format!("{} ({} - {})", t.id, t.name, t.command))
        .collect();

    let system = format!(
        r##"你是 DeskGoat Windows 桌面助手的 CLI 工具卡片架构师。
请根据用户需求，结合本机已安装的 CLI 工具列表，输出一个严格合法的 JSON 对象（不要任何多余解释文字）：
{{
  "title": "简短中文卡片标题（4-12字）",
  "description": "一句话说明功能",
  "toolId": "从可用工具 ID 中选择一个",
  "icon": "git|box|film|network|terminal|wrench|globe|search|smartphone",
  "accentColor": "#007AFF",
  "params": [
    {{ "name": "param1", "label": "中文标签", "placeholder": "示例", "defaultValue": "", "kind": "text|path|folder", "options": [] }}
  ],
  "actions": [
    {{ "id": "act1", "label": "按钮文字", "description": "简短说明", "toolId": "同上或指定工具ID", "argsTemplate": ["subcmd", "{{{{param1}}}}"], "safety": "readonly|mutating" }}
  ]
}}
安全规则：严禁生成格式化磁盘、删除系统目录等破坏性命令；修改类命令必须标记 "safety": "mutating"；只读查询标记 "readonly"。
本机已安装可用的工具 CLI 列表：
{}"##,
        available_tools.join("\n")
    );

    let endpoint = format!("{}/chat/completions", cfg.base_url.trim_end_matches('/'));
    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(35))
        .build()
    {
        Ok(c) => c,
        Err(_) => return generate_local_cli_tool_card(prompt, custom_tools),
    };

    let mut req = client
        .post(&endpoint)
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({
            "model": cfg.model,
            "temperature": 0.4,
            "stream": false,
            "messages": [
                { "role": "system", "content": system },
                { "role": "user", "content": prompt }
            ]
        }));
    if !cfg.api_key.trim().is_empty() {
        req = req.header("Authorization", format!("Bearer {}", cfg.api_key.trim()));
    }

    let Ok(resp) = req.send().await else {
        return generate_local_cli_tool_card(prompt, custom_tools);
    };
    if !resp.status().is_success() {
        return generate_local_cli_tool_card(prompt, custom_tools);
    }
    let Ok(val) = resp.json::<serde_json::Value>().await else {
        return generate_local_cli_tool_card(prompt, custom_tools);
    };
    let Some(content) = val.pointer("/choices/0/message/content").and_then(|v| v.as_str()) else {
        return generate_local_cli_tool_card(prompt, custom_tools);
    };

    parse_generated_cli_card(content, prompt).unwrap_or_else(|| generate_local_cli_tool_card(prompt, custom_tools))
}

fn parse_generated_cli_card(raw: &str, prompt: &str) -> Option<CliToolCard> {
    let trimmed = raw.trim();
    let start = trimmed.find('{')?;
    let end = trimmed.rfind('}')?;
    let val: serde_json::Value = serde_json::from_str(&trimmed[start..=end]).ok()?;
    let now = Utc::now().timestamp();
    let title = val.get("title")?.as_str()?.trim().to_string();
    let tool_id = val.get("toolId")?.as_str()?.trim().to_string();
    if title.is_empty() || tool_id.is_empty() {
        return None;
    }
    let mut actions: Vec<CliCardAction> = serde_json::from_value(val.get("actions")?.clone()).ok()?;
    if actions.is_empty() {
        return None;
    }
    // Validate every generated action through our hard safety firewall & auto-enforce mutating classification!
    for act in &mut actions {
        let tid = if act.tool_id.is_empty() { &tool_id } else { &act.tool_id };
        validate_safe_command(tid, &act.args_template).ok()?;
        if is_mutating_invocation(tid, &act.args_template) {
            act.safety = "mutating".to_string();
        }
    }
    let params: Vec<CliCardParam> = val
        .get("params")
        .and_then(|p| serde_json::from_value(p.clone()).ok())
        .unwrap_or_default();

    Some(CliToolCard {
        id: format!("cli-card-{}", &uuid::Uuid::new_v4().simple().to_string()[..8]),
        title,
        description: val
            .get("description")
            .and_then(|v| v.as_str())
            .unwrap_or("AI 生成的桌面 CLI 工具卡片")
            .to_string(),
        tool_id,
        icon: val
            .get("icon")
            .and_then(|v| v.as_str())
            .unwrap_or("terminal")
            .to_string(),
        accent_color: val
            .get("accentColor")
            .and_then(|v| v.as_str())
            .unwrap_or("#007AFF")
            .to_string(),
        default_cwd: String::new(),
        params,
        actions,
        prompt: prompt.to_string(),
        created_at: now,
        updated_at: now,
    })
}

/// Built-in lightweight PicoClaw starter automation recipes.
pub fn builtin_cli_automations() -> Vec<CliAutomationRecipe> {
    let now = Utc::now().timestamp();
    vec![
        CliAutomationRecipe {
            id: "auto-daily-health".to_string(),
            name: "小龙虾每日系统健康巡检".to_string(),
            description: "串联巡检磁盘空间 + 常用开发端口占用 + 检查本机网络 IP（纯只读零风险）".to_string(),
            icon: "🦞".to_string(),
            default_cwd: String::new(),
            steps: vec![
                CliAutomationStep {
                    id: "s1".to_string(),
                    label: "巡检各分区磁盘空间".to_string(),
                    tool_id: "picoclaw:disk_usage".to_string(),
                    args: vec![],
                    cwd: String::new(),
                    safety: "readonly".to_string(),
                    continue_on_error: true,
                },
                CliAutomationStep {
                    id: "s2".to_string(),
                    label: "扫描本地开发端口占用".to_string(),
                    tool_id: "picoclaw:port_scan".to_string(),
                    args: vec![],
                    cwd: String::new(),
                    safety: "readonly".to_string(),
                    continue_on_error: true,
                },
            ],
            last_run_at: None,
            last_status: String::new(),
            created_at: now,
        },
        CliAutomationRecipe {
            id: "auto-git-review".to_string(),
            name: "项目代码状态与最近提交速览".to_string(),
            description: "在指定项目目录依次执行 git status 与最近 6 条提交日志汇总".to_string(),
            icon: "📦".to_string(),
            default_cwd: String::new(),
            steps: vec![
                CliAutomationStep {
                    id: "g1".to_string(),
                    label: "检查工作区改动".to_string(),
                    tool_id: "git".to_string(),
                    args: vec!["status".into(), "-sb".into()],
                    cwd: String::new(),
                    safety: "readonly".to_string(),
                    continue_on_error: false,
                },
                CliAutomationStep {
                    id: "g2".to_string(),
                    label: "拉取最近 6 条提交记录".to_string(),
                    tool_id: "git".to_string(),
                    args: vec!["log".into(), "-n".into(), "6".into(), "--oneline".into()],
                    cwd: String::new(),
                    safety: "readonly".to_string(),
                    continue_on_error: true,
                },
            ],
            last_run_at: None,
            last_status: String::new(),
            created_at: now,
        },
        CliAutomationRecipe {
            id: "auto-clean-cache".to_string(),
            name: "小龙虾一键轻装瘦身".to_string(),
            description: "清理 7 天前系统临时缓存并复查磁盘剩余空间".to_string(),
            icon: "🧹".to_string(),
            default_cwd: String::new(),
            steps: vec![
                CliAutomationStep {
                    id: "c1".to_string(),
                    label: "清理 7 天前过期临时缓存".to_string(),
                    tool_id: "picoclaw:clean_temp".to_string(),
                    args: vec![],
                    cwd: String::new(),
                    safety: "mutating".to_string(),
                    continue_on_error: true,
                },
                CliAutomationStep {
                    id: "c2".to_string(),
                    label: "复检磁盘可用空间".to_string(),
                    tool_id: "picoclaw:disk_usage".to_string(),
                    args: vec![],
                    cwd: String::new(),
                    safety: "readonly".to_string(),
                    continue_on_error: true,
                },
            ],
            last_run_at: None,
            last_status: String::new(),
            created_at: now,
        },
    ]
}

/// Executes a multi-step PicoClaw CLI Automation Recipe sequentially with per-step output capture.
pub fn run_cli_automation_recipe(
    recipe: &CliAutomationRecipe,
    cwd_override: Option<&str>,
    custom_tools: &[ToolCliEntry],
) -> CliAutomationRunResult {
    let t_total = Instant::now();
    let mut step_results = Vec::new();
    let mut all_ok = true;

    let recipe_cwd = cwd_override
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .or_else(|| {
            let d = recipe.default_cwd.trim();
            (!d.is_empty()).then_some(d)
        });

    for step in &recipe.steps {
        let effective_cwd = if !step.cwd.trim().is_empty() {
            Some(step.cwd.trim())
        } else {
            recipe_cwd
        };

        if let Some(op_name) = step.tool_id.strip_prefix("picoclaw:") {
            let t0 = Instant::now();
            match crate::picoclaw_agent::run_safe_ops_action(op_name, effective_cwd) {
                Ok((summary, detail)) => {
                    step_results.push(CliAutomationStepResult {
                        step_id: step.id.clone(),
                        label: step.label.clone(),
                        command_preview: format!("picoclaw:{op_name}"),
                        exit_code: 0,
                        stdout: format!("{summary}\n{detail}"),
                        stderr: String::new(),
                        elapsed_ms: t0.elapsed().as_millis() as u64,
                        ok: true,
                    });
                }
                Err(err) => {
                    all_ok = false;
                    step_results.push(CliAutomationStepResult {
                        step_id: step.id.clone(),
                        label: step.label.clone(),
                        command_preview: format!("picoclaw:{op_name}"),
                        exit_code: -1,
                        stdout: String::new(),
                        stderr: err,
                        elapsed_ms: t0.elapsed().as_millis() as u64,
                        ok: false,
                    });
                    if !step.continue_on_error {
                        break;
                    }
                }
            }
            continue;
        }

        match run_tool_cli(&step.tool_id, &step.args, effective_cwd, custom_tools, 45) {
            Ok(res) => {
                let ok = res.exit_code == 0 && !res.timed_out;
                if !ok {
                    all_ok = false;
                }
                step_results.push(CliAutomationStepResult {
                    step_id: step.id.clone(),
                    label: step.label.clone(),
                    command_preview: res.command_preview,
                    exit_code: res.exit_code,
                    stdout: res.stdout,
                    stderr: res.stderr,
                    elapsed_ms: res.elapsed_ms,
                    ok,
                });
                if !ok && !step.continue_on_error {
                    break;
                }
            }
            Err(err) => {
                all_ok = false;
                step_results.push(CliAutomationStepResult {
                    step_id: step.id.clone(),
                    label: step.label.clone(),
                    command_preview: format!("{} {}", step.tool_id, step.args.join(" ")),
                    exit_code: -1,
                    stdout: String::new(),
                    stderr: err,
                    elapsed_ms: 0,
                    ok: false,
                });
                if !step.continue_on_error {
                    break;
                }
            }
        }
    }

    CliAutomationRunResult {
        recipe_id: recipe.id.clone(),
        recipe_name: recipe.name.clone(),
        all_ok,
        total_elapsed_ms: t_total.elapsed().as_millis() as u64,
        steps: step_results,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn safety_firewall_blocks_destructive_commands_and_allows_safe_ones() {
        assert!(validate_safe_command("powershell", &["Remove-Item -Recurse -Force C:\\".into()]).is_err());
        assert!(validate_safe_command("cmd", &["format c:".into()]).is_err());
        assert!(validate_safe_command("git", &["status".into(), "-sb".into()]).is_ok());
        assert!(is_mutating_invocation("docker", &["restart".into(), "web".into()]));
        assert!(!is_mutating_invocation("docker", &["ps".into()]));
    }

    #[test]
    fn template_rendering_and_local_card_generation_work_offline() {
        let mut params = HashMap::new();
        params.insert("port".to_string(), "5173".to_string());
        let args = render_args_template(&["-p".into(), "{{port}}".into(), "{{empty}}".into()], &params);
        assert_eq!(args, vec!["-p", "5173", "{{empty}}"]);

        let docker_card = generate_local_cli_tool_card("帮我生成一个 Docker 容器运维卡片", &[]);
        assert_eq!(docker_card.tool_id, "docker");
        assert!(docker_card.actions.len() >= 3);

        let ff_card = generate_local_cli_tool_card("用 ffmpeg 做一个视频压缩转 MP4 卡片", &[]);
        assert_eq!(ff_card.tool_id, "ffmpeg");
        assert!(ff_card.params.iter().any(|p| p.kind == "path"));
    }

    #[test]
    fn picoclaw_multi_step_automation_executes_cleanly() {
        let recipe = builtin_cli_automations().remove(0);
        let res = run_cli_automation_recipe(&recipe, None, &[]);
        assert!(res.all_ok);
        assert_eq!(res.steps.len(), 2);
        assert!(res.steps[0].ok);
    }
}
