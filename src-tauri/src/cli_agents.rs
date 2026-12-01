//! 100% Compliant External AI CLI & MCP Connector (Google Antigravity `agy`, PicoClaw, Claude Code, Codex, Gemini CLI).
//!
//! Strict compliance & safety design:
//! - ONLY invokes officially installed CLI binaries owned by the user via standard documented flags.
//! - ZERO token scraping, ZERO undocumented private API calls, ZERO automated background LLM polling.
//! - Defaults `agy --print` to safe read-only `--mode plan` (never passes `--dangerously-skip-permissions`).
//! - All invocations are strictly user-initiated from DeskGoat's Pet / Project Hub dialog.

use crate::models::{ExternalCliRunResult, ExternalCliToolInfo};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Instant;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn find_in_path_or_candidates(names: &[&str], extra_paths: &[PathBuf]) -> Option<PathBuf> {
    for p in extra_paths {
        if p.is_file() {
            return Some(p.clone());
        }
    }
    if let Ok(path_var) = std::env::var("PATH") {
        for dir in std::env::split_paths(&path_var) {
            for name in names {
                let cand = dir.join(name);
                if cand.is_file() {
                    return Some(cand);
                }
            }
        }
    }
    None
}

fn quick_version_probe(exe: &Path, args: &[&str]) -> String {
    let ext = exe.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
    let mut cmd = if ext == "ps1" {
        let mut c = Command::new("powershell");
        c.args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-File"]);
        c.arg(exe);
        c
    } else if ext == "cmd" || ext == "bat" {
        let mut c = Command::new("cmd");
        c.args(["/C", &exe.to_string_lossy()]);
        c
    } else {
        Command::new(exe)
    };
    cmd.args(args);
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    match cmd.output() {
        Ok(out) => {
            let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
            let first = s.lines().next().unwrap_or("").trim();
            if !first.is_empty() {
                first.chars().take(60).collect()
            } else {
                let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
                err.lines().next().unwrap_or("已安装").chars().take(60).collect()
            }
        }
        Err(_) => "已安装".to_string(),
    }
}

fn resolve_deskgoat_cli_path() -> String {
    if let Ok(cur) = std::env::current_exe() {
        if let Some(dir) = cur.parent() {
            let sibling = dir.join("deskgoat-cli.exe");
            if sibling.is_file() {
                return sibling.to_string_lossy().to_string();
            }
        }
        return cur.to_string_lossy().to_string();
    }
    "deskgoat-cli.exe".to_string()
}

/// Detects officially installed external AI CLI tools on the user's machine (fast local filesystem check).
pub fn detect_external_cli_tools(custom_picoclaw_path: &str) -> Vec<ExternalCliToolInfo> {
    let home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("."));
    let local_app = dirs::data_local_dir().unwrap_or_else(|| home.clone());
    let roaming_app = dirs::data_dir().unwrap_or_else(|| home.clone());
    let dg_cli = resolve_deskgoat_cli_path();
    let dg_is_cli = dg_cli.to_lowercase().ends_with("deskgoat-cli.exe");
    let mcp_arg = if dg_is_cli { "mcp" } else { "--mcp" };

    // 1. Google Antigravity official CLI (`agy`)
    let agy_path = find_in_path_or_candidates(
        &["agy.exe", "agy.cmd"],
        &[local_app.join("agy").join("bin").join("agy.exe")],
    );
    let agy_info = ExternalCliToolInfo {
        id: "agy".to_string(),
        name: "Google Antigravity CLI (agy)".to_string(),
        installed: agy_path.is_some(),
        path: agy_path
            .as_ref()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default(),
        version: agy_path
            .as_ref()
            .map(|_| "官方原版 CLI (合规只读 plan / 终端交互)".to_string())
            .unwrap_or_else(|| "未检测到".to_string()),
        compliance_note: "严格调用官方 agy --print --mode plan，零后台轮询、零越权抓取，合规安全".to_string(),
        mcp_supported: true,
        mcp_register_cmd: format!("agy mcp add deskgoat \"{dg_cli}\" {mcp_arg}"),
    };

    // 2. PicoClaw ultra-lightweight Go AI agent (`picoclaw`)
    let mut pico_candidates = vec![
        home.join(".picoclaw").join("bin").join("picoclaw.exe"),
        local_app.join("picoclaw").join("picoclaw.exe"),
    ];
    if !custom_picoclaw_path.trim().is_empty() {
        pico_candidates.insert(0, PathBuf::from(custom_picoclaw_path.trim()));
    }
    let pico_path = find_in_path_or_candidates(&["picoclaw.exe", "picoclaw.cmd"], &pico_candidates);
    let pico_info = ExternalCliToolInfo {
        id: "picoclaw".to_string(),
        name: "PicoClaw 小龙虾 CLI".to_string(),
        installed: pico_path.is_some(),
        path: pico_path
            .as_ref()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default(),
        version: pico_path
            .as_ref()
            .map(|p| quick_version_probe(p, &["version"]))
            .unwrap_or_else(|| "未安装（可使用内置 Rust 小龙虾内核）".to_string()),
        compliance_note: "官方 picoclaw agent -m 调用；未安装时自动无缝使用 DeskGoat 内置 Rust 小龙虾引擎".to_string(),
        mcp_supported: true,
        mcp_register_cmd: "picoclaw mcp add deskgoat".to_string(),
    };

    // 3. Claude Code official CLI (`claude`)
    let claude_path = find_in_path_or_candidates(
        &["claude.exe", "claude.cmd", "claude.ps1"],
        &[
            roaming_app.join("npm").join("claude.cmd"),
            roaming_app.join("npm").join("claude.ps1"),
        ],
    );
    let claude_info = ExternalCliToolInfo {
        id: "claude".to_string(),
        name: "Claude Code CLI".to_string(),
        installed: claude_path.is_some(),
        path: claude_path
            .as_ref()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default(),
        version: claude_path
            .as_ref()
            .map(|_| "官方 CLI 已就绪".to_string())
            .unwrap_or_else(|| "未检测到".to_string()),
        compliance_note: "仅在主动发送时调用官方 claude -p 非交互命令".to_string(),
        mcp_supported: true,
        mcp_register_cmd: format!("claude mcp add deskgoat -- \"{dg_cli}\" {mcp_arg}"),
    };

    // 4. Codex / Gemini official CLIs
    let codex_path = find_in_path_or_candidates(
        &["codex.exe", "codex.cmd", "codex.ps1"],
        &[roaming_app.join("npm").join("codex.cmd")],
    );
    let codex_info = ExternalCliToolInfo {
        id: "codex".to_string(),
        name: "OpenAI Codex CLI".to_string(),
        installed: codex_path.is_some(),
        path: codex_path
            .as_ref()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default(),
        version: codex_path
            .as_ref()
            .map(|_| "官方 CLI 已就绪".to_string())
            .unwrap_or_else(|| "未检测到".to_string()),
        compliance_note: "用户主动触发调用官方 codex exec".to_string(),
        mcp_supported: true,
        mcp_register_cmd: format!("codex mcp add deskgoat -- \"{dg_cli}\" {mcp_arg}"),
    };

    let gemini_path = find_in_path_or_candidates(
        &["gemini.exe", "gemini.cmd", "gemini.ps1"],
        &[roaming_app.join("npm").join("gemini.cmd")],
    );
    let gemini_info = ExternalCliToolInfo {
        id: "gemini".to_string(),
        name: "Gemini CLI".to_string(),
        installed: gemini_path.is_some(),
        path: gemini_path
            .as_ref()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default(),
        version: gemini_path
            .as_ref()
            .map(|_| "官方 CLI 已就绪".to_string())
            .unwrap_or_else(|| "未检测到".to_string()),
        compliance_note: "用户主动触发调用官方 gemini -p".to_string(),
        mcp_supported: true,
        mcp_register_cmd: format!("gemini mcp add deskgoat \"{dg_cli}\" {mcp_arg}"),
    };

    vec![agy_info, pico_info, claude_info, codex_info, gemini_info]
}

/// Runs a single, strictly user-initiated, compliant one-shot prompt via an official installed CLI tool
/// inside `project_dir` (read-only `plan` mode for `agy`).
pub fn run_external_cli_prompt(
    tool_id: &str,
    project_dir: &str,
    prompt: &str,
    custom_picoclaw_path: &str,
) -> Result<ExternalCliRunResult, String> {
    let prompt_clean = prompt.trim();
    if prompt_clean.is_empty() {
        return Err("请输入要询问项目进度或分析的问题".to_string());
    }
    let tools = detect_external_cli_tools(custom_picoclaw_path);
    let tool = tools
        .into_iter()
        .find(|t| t.id == tool_id)
        .ok_or_else(|| format!("未知外部 CLI 工具: {tool_id}"))?;
    if !tool.installed || tool.path.is_empty() {
        return Err(format!("本机尚未安装 {}，请先通过官方渠道安装后再使用", tool.name));
    }

    let cwd = if !project_dir.trim().is_empty() && Path::new(project_dir.trim()).is_dir() {
        PathBuf::from(project_dir.trim())
    } else {
        dirs::home_dir().unwrap_or_else(|| PathBuf::from("."))
    };

    let exe = Path::new(&tool.path);
    let ext = exe.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();

    let (args, preview): (Vec<String>, String) = match tool_id {
        "agy" => (
            vec![
                "--print".to_string(),
                prompt_clean.to_string(),
                "--mode".to_string(),
                "plan".to_string(),
                "--print-timeout".to_string(),
                "120s".to_string(),
                "--output-format".to_string(),
                "text".to_string(),
            ],
            format!("agy --print \"{prompt_clean}\" --mode plan --print-timeout 120s"),
        ),
        "picoclaw" => (
            vec!["agent".to_string(), "-m".to_string(), prompt_clean.to_string()],
            format!("picoclaw agent -m \"{prompt_clean}\""),
        ),
        "claude" => (
            vec!["-p".to_string(), prompt_clean.to_string()],
            format!("claude -p \"{prompt_clean}\""),
        ),
        "codex" => (
            vec!["exec".to_string(), prompt_clean.to_string()],
            format!("codex exec \"{prompt_clean}\""),
        ),
        "gemini" => (
            vec!["-p".to_string(), prompt_clean.to_string()],
            format!("gemini -p \"{prompt_clean}\""),
        ),
        _ => return Err(format!("不支持的 CLI 工具: {tool_id}")),
    };

    let t0 = Instant::now();
    let mut cmd = if ext == "ps1" {
        let mut c = Command::new("powershell");
        c.args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-File"]);
        c.arg(exe);
        c
    } else if ext == "cmd" || ext == "bat" {
        let mut c = Command::new("cmd");
        c.args(["/C", &tool.path]);
        c
    } else {
        Command::new(exe)
    };
    cmd.args(&args).current_dir(&cwd);
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let output = cmd
        .output()
        .map_err(|e| format!("启动 {} 失败: {e}", tool.name))?;
    let elapsed_ms = t0.elapsed().as_millis() as u64;
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();

    Ok(ExternalCliRunResult {
        tool_id: tool_id.to_string(),
        command_preview: preview,
        cwd: cwd.to_string_lossy().to_string(),
        exit_code: output.status.code().unwrap_or(-1),
        stdout,
        stderr,
        elapsed_ms,
    })
}

/// Launches the official interactive CLI in Windows Terminal (or PowerShell) inside the target project directory.
pub fn launch_external_cli_terminal(
    tool_id: &str,
    project_dir: &str,
    custom_picoclaw_path: &str,
) -> Result<String, String> {
    let tools = detect_external_cli_tools(custom_picoclaw_path);
    let tool = tools
        .into_iter()
        .find(|t| t.id == tool_id)
        .ok_or_else(|| format!("未知工具: {tool_id}"))?;
    if !tool.installed {
        return Err(format!("未检测到 {}，请先官方安装", tool.name));
    }
    let cwd = if !project_dir.trim().is_empty() && Path::new(project_dir.trim()).is_dir() {
        project_dir.trim().to_string()
    } else {
        dirs::home_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .to_string_lossy()
            .to_string()
    };

    let cli_cmd = match tool_id {
        "agy" => "agy",
        "picoclaw" => "picoclaw agent",
        "claude" => "claude",
        "codex" => "codex",
        "gemini" => "gemini",
        _ => return Err("不支持的 CLI".to_string()),
    };

    // Prefer Windows Terminal (`wt.exe`), gracefully fall back to PowerShell window
    let wt_res = Command::new("wt.exe")
        .args(["-d", &cwd, "powershell", "-NoExit", "-Command", cli_cmd])
        .spawn();
    if wt_res.is_ok() {
        return Ok(format!("已在终端中打开 {}（目录：{cwd}）", tool.name));
    }
    Command::new("powershell")
        .args(["-NoExit", "-Command", &format!("Set-Location -LiteralPath '{cwd}'; {cli_cmd}")])
        .spawn()
        .map_err(|e| format!("打开终端失败: {e}"))?;
    Ok(format!("已在 PowerShell 中打开 {}", tool.name))
}

/// Officially registers DeskGoat's MCP server into Google Antigravity CLI via `agy mcp add deskgoat ...`.
pub fn register_deskgoat_mcp_in_agy() -> Result<String, String> {
    let tools = detect_external_cli_tools("");
    let agy = tools
        .into_iter()
        .find(|t| t.id == "agy" && t.installed)
        .ok_or_else(|| "未检测到本机安装的 Google Antigravity CLI (agy)".to_string())?;
    let dg_cli = resolve_deskgoat_cli_path();
    let mcp_arg = if dg_cli.to_lowercase().ends_with("deskgoat-cli.exe") {
        "mcp"
    } else {
        "--mcp"
    };

    let mut cmd = Command::new(&agy.path);
    cmd.args(["mcp", "add", "deskgoat", &dg_cli, mcp_arg]);
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let out = cmd.output().map_err(|e| format!("执行 agy mcp add 失败: {e}"))?;
    let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
    if out.status.success() {
        Ok(if stdout.is_empty() {
            format!("已通过官方命令将 DeskGoat MCP 注册到 Antigravity CLI（{dg_cli} {mcp_arg}）")
        } else {
            stdout
        })
    } else {
        Err(format!("agy mcp add 返回失败: {}", if stderr.is_empty() { stdout } else { stderr }))
    }
}
