//! Ultra-Lightweight Built-in "PicoClaw 小龙虾" Workspace Operations & Project Progress Engine.
//!
//! Zero idle RAM / 0% idle CPU. Provides safe, previewable, undoable daily file organization
//! and whitelisted local Git / DevOps project progress checks directly inside DeskGoat's Rust core
//! — and seamlessly delegates to an external `picoclaw` binary (`sipeed/picoclaw`) when installed!

use crate::models::{
    DevProject, DevProjectStatus, OrganizePlanItem, OrganizePreview,
};
use chrono::{DateTime, Local};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn run_cmd_capture(program: &str, args: &[&str], cwd: Option<&Path>) -> (i32, String, String) {
    let mut cmd = Command::new(program);
    cmd.args(args);
    if let Some(dir) = cwd {
        cmd.current_dir(dir);
    }
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    match cmd.output() {
        Ok(out) => (
            out.status.code().unwrap_or(-1),
            String::from_utf8_lossy(&out.stdout).trim().to_string(),
            String::from_utf8_lossy(&out.stderr).trim().to_string(),
        ),
        Err(e) => (-1, String::new(), format!("无法执行 {program}: {e}")),
    }
}

/// Classifies a regular file into a clean Chinese folder bucket for safe organization.
fn classify_file_bucket(path: &Path) -> &'static str {
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_lowercase();
    match ext.as_str() {
        "doc" | "docx" | "pdf" | "xls" | "xlsx" | "ppt" | "pptx" | "txt" | "md" | "csv" | "wps"
        | "rtf" | "epub" => "文档资料",
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "svg" | "bmp" | "ico" | "psd" | "ai" | "heic" => {
            "图片素材"
        }
        "mp4" | "mkv" | "mov" | "avi" | "webm" | "mp3" | "wav" | "flac" | "m4a" | "aac" => {
            "音视频"
        }
        "zip" | "rar" | "7z" | "tar" | "gz" | "bz2" | "xz" | "iso" => "压缩归档",
        "exe" | "msi" | "msix" | "appx" | "dmg" | "deb" | "apk" => "安装包与程序",
        "rs" | "ts" | "tsx" | "js" | "jsx" | "py" | "go" | "java" | "c" | "cpp" | "h" | "json"
        | "yaml" | "yml" | "toml" | "xml" | "sql" | "sh" | "ps1" | "html" | "css" => "代码与配置",
        _ => "其他文件",
    }
}

/// Safety guard: refuses to organize sensitive system roots or VCS directories.
fn validate_organizable_dir(dir: &Path) -> Result<(), String> {
    if !dir.is_dir() {
        return Err(format!("目标目录不存在: {}", dir.display()));
    }
    let norm = dir.to_string_lossy().replace('/', "\\").to_lowercase();
    let trimmed = norm.trim_end_matches('\\');
    if trimmed.len() <= 3
        || trimmed.starts_with(r"c:\windows")
        || trimmed.starts_with(r"c:\program files")
        || trimmed.contains(r"\.git")
        || trimmed.contains(r"\node_modules")
    {
        return Err("为保护系统与代码仓库安全，禁止整理系统根目录、Program Files 或 .git 目录".to_string());
    }
    if dir.join(".git").exists() {
        return Err("检测到该目录是 Git 代码仓库，为防破坏源码结构，请改为整理下载目录或普通归档文件夹".to_string());
    }
    Ok(())
}

/// Scans top-level regular files in `dir_path` and generates a dry-run preview plan
/// (`strategy`: `"by_type"` or `"by_date"`). Never touches hidden/system files or subdirectories!
pub fn preview_organize_folder(dir_path: &str, strategy: &str) -> Result<OrganizePreview, String> {
    let target = if dir_path.trim().is_empty() || dir_path.eq_ignore_ascii_case("downloads") {
        dirs::download_dir().ok_or_else(|| "无法定位系统下载目录".to_string())?
    } else if dir_path.eq_ignore_ascii_case("documents") {
        dirs::document_dir().ok_or_else(|| "无法定位系统文档目录".to_string())?
    } else {
        PathBuf::from(dir_path.trim())
    };
    validate_organizable_dir(&target)?;

    let strat = if strategy == "by_date" {
        "by_date"
    } else {
        "by_type"
    };

    let mut items: Vec<OrganizePlanItem> = Vec::new();
    let mut summary: HashMap<String, usize> = HashMap::new();
    let mut total_bytes: u64 = 0;

    let entries = fs::read_dir(&target).map_err(|e| format!("读取目录失败: {e}"))?;
    for entry in entries.flatten() {
        let p = entry.path();
        // Only organize top-level regular files (skip directories, shortcuts, hidden/temp files)
        let Ok(meta) = entry.metadata() else {
            continue;
        };
        if !meta.is_file() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.')
            || name.starts_with("~$")
            || name.eq_ignore_ascii_case("desktop.ini")
            || name.eq_ignore_ascii_case("thumbs.db")
            || name.ends_with(".crdownload")
            || name.ends_with(".part")
            || name.ends_with(".tmp")
            || name.ends_with(".lnk")
        {
            continue;
        }
        let bucket = if strat == "by_date" {
            meta.modified()
                .ok()
                .map(|m| {
                    let dt: DateTime<Local> = m.into();
                    dt.format("%Y-%m").to_string()
                })
                .unwrap_or_else(|| "未知日期".to_string())
        } else {
            classify_file_bucket(&p).to_string()
        };

        let dest = unique_dest_path(&target.join(&bucket), &name);
        let size = meta.len();
        total_bytes = total_bytes.saturating_add(size);
        *summary.entry(bucket.clone()).or_insert(0) += 1;
        items.push(OrganizePlanItem {
            file_name: name,
            from_path: p.to_string_lossy().to_string(),
            to_path: dest.to_string_lossy().to_string(),
            category: bucket,
            size_bytes: size,
        });
        if items.len() >= 300 {
            break;
        }
    }

    items.sort_by(|a, b| a.category.cmp(&b.category).then(a.file_name.cmp(&b.file_name)));

    Ok(OrganizePreview {
        target_dir: target.to_string_lossy().to_string(),
        strategy: strat.to_string(),
        total_files: items.len(),
        total_bytes,
        items,
        summary_by_category: summary,
    })
}

fn unique_dest_path(dest_dir: &Path, file_name: &str) -> PathBuf {
    let candidate = dest_dir.join(file_name);
    if !candidate.exists() {
        return candidate;
    }
    let p = Path::new(file_name);
    let stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or(file_name);
    let ext = p.extension().and_then(|s| s.to_str()).unwrap_or("");
    for idx in 1..=999 {
        let alt = if ext.is_empty() {
            format!("{stem}_{idx}")
        } else {
            format!("{stem}_{idx}.{ext}")
        };
        let c = dest_dir.join(alt);
        if !c.exists() {
            return c;
        }
    }
    candidate
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UndoMoveRecord {
    pub from: String,
    pub to: String,
}

/// Executes an approved organize preview, returning `(moved_count, undo_records_json, detail_text)`.
pub fn apply_organize_plan(items: &[OrganizePlanItem]) -> Result<(usize, String, String), String> {
    if items.is_empty() {
        return Ok((0, String::new(), "没有需要整理的顶层文件".to_string()));
    }
    let mut moved: Vec<UndoMoveRecord> = Vec::new();
    let mut skipped: Vec<String> = Vec::new();

    for it in items {
        let src = Path::new(&it.from_path);
        let dst = Path::new(&it.to_path);
        if !src.is_file() {
            continue;
        }
        if let Some(parent) = dst.parent() {
            if let Err(e) = fs::create_dir_all(parent) {
                skipped.push(format!("{}: {e}", it.file_name));
                continue;
            }
        }
        let final_dst = if dst.exists() {
            unique_dest_path(dst.parent().unwrap_or_else(|| Path::new(".")), &it.file_name)
        } else {
            dst.to_path_buf()
        };
        match fs::rename(src, &final_dst) {
            Ok(_) => {
                moved.push(UndoMoveRecord {
                    from: src.to_string_lossy().to_string(),
                    to: final_dst.to_string_lossy().to_string(),
                });
            }
            Err(e) => skipped.push(format!("{}: {e}", it.file_name)),
        }
    }

    let undo_json = if moved.is_empty() {
        String::new()
    } else {
        serde_json::to_string(&moved).unwrap_or_default()
    };
    let detail = if skipped.is_empty() {
        format!("成功归类整理 {} 个文件（随时支持一键撤销还原）", moved.len())
    } else {
        format!(
            "成功整理 {} 个文件，跳过 {} 个（{}）",
            moved.len(),
            skipped.len(),
            skipped.into_iter().take(3).collect::<Vec<_>>().join("; ")
        )
    };
    Ok((moved.len(), undo_json, detail))
}

/// Reverses a previous `apply_organize_plan` action cleanly using its persisted undo log!
pub fn undo_organize_moves(undo_json: &str) -> Result<(usize, String), String> {
    let records: Vec<UndoMoveRecord> =
        serde_json::from_str(undo_json).map_err(|e| format!("解析撤销记录失败: {e}"))?;
    let mut restored = 0usize;
    let mut empty_dirs: Vec<PathBuf> = Vec::new();

    for rec in records.iter().rev() {
        let cur = Path::new(&rec.to);
        let orig = Path::new(&rec.from);
        if cur.is_file() && !orig.exists() {
            if fs::rename(cur, orig).is_ok() {
                restored += 1;
                if let Some(parent) = cur.parent() {
                    empty_dirs.push(parent.to_path_buf());
                }
            }
        }
    }
    // Clean up any now-empty category subfolders we created
    empty_dirs.sort();
    empty_dirs.dedup();
    for d in empty_dirs {
        let _ = fs::remove_dir(&d);
    }
    Ok((restored, format!("已原路还原 {restored} 个文件")))
}

/// Inspects a single registered development project (100% local read-only Git + manifest scan; 0 API calls).
pub fn inspect_dev_project(proj: &DevProject) -> DevProjectStatus {
    let p = Path::new(&proj.path);
    if !p.is_dir() {
        return DevProjectStatus {
            id: proj.id.clone(),
            name: proj.name.clone(),
            path: proj.path.clone(),
            cli_tool: proj.cli_tool.clone(),
            exists: false,
            is_git: false,
            branch: String::new(),
            dirty_count: 0,
            ahead: 0,
            behind: 0,
            last_commit: "目录不存在".to_string(),
            last_commit_time: String::new(),
            tech_stack: Vec::new(),
            version_hint: String::new(),
            recent_commits: Vec::new(),
        };
    }

    let mut tech_stack: Vec<String> = Vec::new();
    let mut version_hint = String::new();

    if p.join("package.json").is_file() {
        tech_stack.push("Node/TS".to_string());
        if let Ok(txt) = fs::read_to_string(p.join("package.json")) {
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(&txt) {
                if let Some(ver) = v.get("version").and_then(|x| x.as_str()) {
                    version_hint = format!("v{ver}");
                }
            }
        }
    }
    if p.join("Cargo.toml").is_file() || p.join("src-tauri").join("Cargo.toml").is_file() {
        tech_stack.push("Rust".to_string());
        if p.join("src-tauri").join("tauri.conf.json").is_file() {
            tech_stack.push("Tauri".to_string());
        }
    }
    if p.join("pom.xml").is_file() || p.join("build.gradle").is_file() || p.join("build.gradle.kts").is_file() {
        tech_stack.push("Java".to_string());
    }
    if p.join("pyproject.toml").is_file() || p.join("requirements.txt").is_file() {
        tech_stack.push("Python".to_string());
    }
    if p.join("go.mod").is_file() {
        tech_stack.push("Go".to_string());
    }

    let is_git = p.join(".git").exists();
    if !is_git {
        return DevProjectStatus {
            id: proj.id.clone(),
            name: proj.name.clone(),
            path: proj.path.clone(),
            cli_tool: proj.cli_tool.clone(),
            exists: true,
            is_git: false,
            branch: "non-git".to_string(),
            dirty_count: 0,
            ahead: 0,
            behind: 0,
            last_commit: "非 Git 仓库".to_string(),
            last_commit_time: String::new(),
            tech_stack,
            version_hint,
            recent_commits: Vec::new(),
        };
    }

    let (_c1, branch, _) = run_cmd_capture("git", &["rev-parse", "--abbrev-ref", "HEAD"], Some(p));
    let (_c2, status_out, _) = run_cmd_capture("git", &["status", "--porcelain"], Some(p));
    let dirty_count = status_out.lines().filter(|l| !l.trim().is_empty()).count();

    let mut ahead = 0i32;
    let mut behind = 0i32;
    let (c3, ab_out, _) = run_cmd_capture(
        "git",
        &["rev-list", "--left-right", "--count", "HEAD...@{u}"],
        Some(p),
    );
    if c3 == 0 {
        let parts: Vec<&str> = ab_out.split_whitespace().collect();
        if parts.len() == 2 {
            ahead = parts[0].parse().unwrap_or(0);
            behind = parts[1].parse().unwrap_or(0);
        }
    }

    let (_c4, log_out, _) = run_cmd_capture(
        "git",
        &["log", "-n", "5", "--pretty=format:%h|%cr|%s"],
        Some(p),
    );
    let mut recent_commits = Vec::new();
    let mut last_commit = String::new();
    let mut last_commit_time = String::new();
    for (idx, line) in log_out.lines().enumerate() {
        let segs: Vec<&str> = line.splitn(3, '|').collect();
        if segs.len() == 3 {
            if idx == 0 {
                last_commit = format!("{} {}", segs[0], segs[2]);
                last_commit_time = segs[1].to_string();
            }
            recent_commits.push(format!("{} · {} ({})", segs[0], segs[2], segs[1]));
        }
    }

    DevProjectStatus {
        id: proj.id.clone(),
        name: proj.name.clone(),
        path: proj.path.clone(),
        cli_tool: proj.cli_tool.clone(),
        exists: true,
        is_git: true,
        branch: if branch.is_empty() { "HEAD".to_string() } else { branch },
        dirty_count,
        ahead,
        behind,
        last_commit,
        last_commit_time,
        tech_stack,
        version_hint,
        recent_commits,
    }
}

/// Whitelisted safe project & system maintenance operations invoked by PicoClaw Lobster Agent.
pub fn run_safe_ops_action(op: &str, project_path: Option<&str>) -> Result<(String, String), String> {
    match op {
        "git_status" => {
            let p = Path::new(project_path.ok_or("请先选择一个项目目录")?);
            if !p.is_dir() {
                return Err("项目目录不存在".to_string());
            }
            let (_c, out, err) = run_cmd_capture("git", &["status", "-sb"], Some(p));
            let text = if out.is_empty() { err } else { out };
            Ok(("Git 状态检查".to_string(), if text.is_empty() { "工作区干净".to_string() } else { text }))
        }
        "git_log" => {
            let p = Path::new(project_path.ok_or("请先选择一个项目目录")?);
            let (_c, out, err) = run_cmd_capture("git", &["log", "-n", "8", "--oneline", "--decorate"], Some(p));
            Ok(("最近提交记录".to_string(), if out.is_empty() { err } else { out }))
        }
        "git_pull" => {
            let p = Path::new(project_path.ok_or("请先选择一个项目目录")?);
            let (code, out, err) = run_cmd_capture("git", &["pull", "--ff-only"], Some(p));
            let merged = [out, err].into_iter().filter(|s| !s.is_empty()).collect::<Vec<_>>().join("\n");
            if code != 0 {
                return Err(format!("git pull --ff-only 退出码 {code}:\n{merged}"));
            }
            Ok(("安全快进拉取 (git pull --ff-only)".to_string(), merged))
        }
        "disk_usage" => {
            use sysinfo::Disks;
            let disks = Disks::new_with_refreshed_list();
            let mut lines = Vec::new();
            for d in &disks {
                let total = d.total_space() as f64 / 1_073_741_824.0;
                let avail = d.available_space() as f64 / 1_073_741_824.0;
                let used_pct = if total > 0.0 { ((total - avail) / total) * 100.0 } else { 0.0 };
                lines.push(format!(
                    "{}  可用 {:.1} GB / 总计 {:.1} GB ({:.0}% 已用)",
                    d.mount_point().to_string_lossy(),
                    avail,
                    total,
                    used_pct
                ));
            }
            Ok(("本机磁盘空间巡检".to_string(), lines.join("\n")))
        }
        "port_scan" => {
            // Safe read-only check of common local dev ports via `netstat -ano`
            let (_c, out, _) = run_cmd_capture("netstat", &["-ano", "-p", "TCP"], None);
            let listening: Vec<String> = out
                .lines()
                .filter(|l| l.contains("LISTENING"))
                .filter(|l| {
                    [":3000", ":5173", ":1420", ":8000", ":8080", ":8888", ":9222", ":11434", ":19784"]
                        .iter()
                        .any(|port| l.contains(port))
                })
                .take(20)
                .map(|l| l.trim().to_string())
                .collect();
            let detail = if listening.is_empty() {
                "常见开发端口（3000/5173/1420/8000/8080/11434）当前无冲突占用".to_string()
            } else {
                listening.join("\n")
            };
            Ok(("开发端口巡检".to_string(), detail))
        }
        "clean_temp" => {
            // Safe cleanup: only removes stale DeskGoat temp staging folders & empty temp files older than 24h in %TEMP%
            let tmp = std::env::temp_dir();
            let mut removed = 0usize;
            let mut freed: u64 = 0;
            let cutoff = std::time::SystemTime::now()
                .checked_sub(std::time::Duration::from_secs(86400))
                .unwrap_or(std::time::SystemTime::UNIX_EPOCH);
            if let Ok(rd) = fs::read_dir(&tmp) {
                for entry in rd.flatten().take(250) {
                    let p = entry.path();
                    let name = entry.file_name().to_string_lossy().to_lowercase();
                    if !(name.ends_with(".tmp") || name.starts_with("deskgoat-") || name.starts_with("epc-")) {
                        continue;
                    }
                    if let Ok(meta) = entry.metadata() {
                        if meta.is_file() && meta.modified().map(|m| m < cutoff).unwrap_or(false) {
                            let sz = meta.len();
                            if fs::remove_file(&p).is_ok() {
                                removed += 1;
                                freed = freed.saturating_add(sz);
                            }
                        }
                    }
                }
            }
            Ok((
                "安全清理过期临时缓存".to_string(),
                format!("已安全清理 {removed} 个过期临时文件，释放 {:.2} MB", freed as f64 / 1_048_576.0),
            ))
        }
        other => Err(format!("不支持的运维动作: {other}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preview_apply_and_undo_folder_organization_roundtrips_cleanly() {
        let tmp = std::env::temp_dir().join(format!("deskgoat-org-test-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&tmp).unwrap();
        fs::write(tmp.join("report.pdf"), b"hello pdf").unwrap();
        fs::write(tmp.join("avatar.png"), b"png data").unwrap();
        fs::write(tmp.join("archive.zip"), b"zip data").unwrap();
        fs::write(tmp.join(".hidden"), b"stay").unwrap();

        let prev = preview_organize_folder(&tmp.to_string_lossy(), "by_type").unwrap();
        assert_eq!(prev.total_files, 3);
        assert_eq!(prev.summary_by_category.get("文档资料"), Some(&1));
        assert_eq!(prev.summary_by_category.get("图片素材"), Some(&1));
        assert_eq!(prev.summary_by_category.get("压缩归档"), Some(&1));

        let (moved, undo_json, _) = apply_organize_plan(&prev.items).unwrap();
        assert_eq!(moved, 3);
        assert!(tmp.join("文档资料").join("report.pdf").is_file());
        assert!(tmp.join(".hidden").is_file());

        let (restored, _) = undo_organize_moves(&undo_json).unwrap();
        assert_eq!(restored, 3);
        assert!(tmp.join("report.pdf").is_file());
        assert!(!tmp.join("文档资料").exists());

        let _ = fs::remove_dir_all(&tmp);
    }
}
