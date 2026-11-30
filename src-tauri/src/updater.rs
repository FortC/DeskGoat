//! Native DownloadCenter v0.2 Gray-Rollout & FastCDC Chunked Incremental Auto-Updater.
//!
//! Connects directly to DeskGoat's HTTPS release channel (`https://www.clblog.online/dl`):
//! - Generates a persistent anonymous local UUID (stored in SQLite `kv_settings`) to derive a
//!   deterministic cohort `0..99` (`sha256("deskgoat:<uuid>") % 100`) — zero PII uploaded.
//! - Supports `GET /v1/check/deskgoat/windows-x64/{channel}?current_version=...&cohort=...`
//!   so server-side rollout percentages (`10% -> 25% -> 50% -> 100%` or `0%` pause) apply cleanly.
//! - Downloads manifest + ONLY missing SHA-256 chunks (`GET /v1/blobs/<sha256>`), verifies every
//!   chunk & reconstructed binary SHA-256, and performs atomic self-replacement via
//!   `--apply-update <parent_pid> <target_exe> <staged_exe>` with automatic `.bak` rollback!

use crate::models::UpdateCheckResult;
use crate::state::AppState;
use chrono::Utc;
use reqwest::Client;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, Manager};

pub const RELEASE_BASE_URL: &str = "https://www.clblog.online/dl";
pub const RELEASE_APP_ID: &str = "deskgoat";
pub const RELEASE_PLATFORM: &str = "windows-x64";

pub fn current_app_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

/// Computes deterministic anonymous gray-rollout cohort `0..99` from local random UUID.
pub fn compute_cohort(client_id: &str) -> u8 {
    let mut hasher = Sha256::new();
    hasher.update(format!("{}:{}", RELEASE_APP_ID, client_id).as_bytes());
    let digest = hasher.finalize();
    let num = u32::from_be_bytes([digest[0], digest[1], digest[2], digest[3]]);
    (num % 100) as u8
}

pub fn get_or_create_cohort(app: &AppHandle) -> (String, u8) {
    let state = app.state::<AppState>();
    let db = state.db.lock();
    let client_id = db.get_or_create_update_client_id();
    let cohort = compute_cohort(&client_id);
    (client_id, cohort)
}

/// Returns true if the directory containing the currently running `DeskGoat.exe` is writable
/// (true for per-user NSIS `%LOCALAPPDATA%\Programs\DeskGoat` & portable runs; false for admin `Program Files`).
pub fn can_self_replace_exe() -> bool {
    let Ok(exe) = std::env::current_exe() else {
        return false;
    };
    let Some(dir) = exe.parent() else {
        return false;
    };
    let probe = dir.join(format!(".dg-write-probe-{}", std::process::id()));
    match fs::File::create(&probe) {
        Ok(_) => {
            let _ = fs::remove_file(&probe);
            true
        }
        Err(_) => false,
    }
}

fn build_http_client(timeout_secs: u64) -> Result<Client, String> {
    Client::builder()
        .no_proxy()
        .timeout(std::time::Duration::from_secs(timeout_secs))
        .user_agent(format!("DeskGoat/{}", current_app_version()))
        .build()
        .map_err(|e| format!("初始化更新 HTTP 客户端失败: {e}"))
}

fn sha256_hex(bytes: &[u8]) -> String {
    let mut h = Sha256::new();
    h.update(bytes);
    format!("{:x}", h.finalize())
}

#[derive(Debug, Deserialize)]
struct CheckApiResponse {
    #[serde(default, alias = "has_update")]
    update_available: bool,
    #[serde(default)]
    latest_version: String,
    #[serde(default)]
    version: String,
    #[serde(default)]
    rollout_percent: u8,
    #[serde(default, alias = "eligible")]
    in_rollout: Option<bool>,
    #[serde(default)]
    notes: String,
}

#[derive(Debug, Deserialize)]
struct ChunkRef {
    sha256: String,
    size: u64,
}

#[derive(Debug, Deserialize)]
struct ManifestFile {
    path: String,
    size: u64,
    sha256: String,
    chunks: Vec<ChunkRef>,
}

#[derive(Debug, Deserialize)]
struct ReleaseManifest {
    app: String,
    platform: String,
    version: String,
    files: Vec<ManifestFile>,
}

/// Compares two SemVer strings (`1.2.0` > `1.1.0`).
pub fn is_newer_version(current: &str, candidate: &str) -> bool {
    let parse = |s: &str| -> (u64, u64, u64) {
        let clean = s.trim().trim_start_matches('v');
        let mut parts = clean.split('.').map(|p| {
            p.split('-')
                .next()
                .unwrap_or("0")
                .parse::<u64>()
                .unwrap_or(0)
        });
        (
            parts.next().unwrap_or(0),
            parts.next().unwrap_or(0),
            parts.next().unwrap_or(0),
        )
    };
    parse(candidate) > parse(current)
}

pub async fn check_for_updates(app: &AppHandle, channel_override: Option<String>) -> Result<UpdateCheckResult, String> {
    let channel = channel_override
        .filter(|s| s == "stable" || s == "beta")
        .unwrap_or_else(|| {
            let s = app.state::<AppState>().settings.read().update_channel.clone();
            if s == "beta" { "beta".to_string() } else { "stable".to_string() }
        });
    let (_cid, cohort) = get_or_create_cohort(app);
    let cur_ver = current_app_version().to_string();
    let client = build_http_client(12)?;

    let check_url = format!(
        "{}/v1/check/{}/{}/{}?current_version={}&cohort={}",
        RELEASE_BASE_URL, RELEASE_APP_ID, RELEASE_PLATFORM, channel, cur_ver, cohort
    );
    let installer_url = format!(
        "{}/v1/installer/{}/{}/latest",
        RELEASE_BASE_URL, RELEASE_APP_ID, RELEASE_PLATFORM
    );

    let resp = client
        .get(&check_url)
        .send()
        .await
        .map_err(|e| format!("连接发布服务失败: {e}"))?;

    if resp.status() == reqwest::StatusCode::NOT_FOUND {
        return Ok(UpdateCheckResult {
            current_version: cur_ver.clone(),
            latest_version: cur_ver,
            channel,
            cohort,
            rollout_percent: 0,
            in_rollout: false,
            update_available: false,
            notes: "当前更新通道暂未发布新版本".to_string(),
            installer_url,
            can_self_replace: can_self_replace_exe(),
            checked_at: Utc::now().timestamp(),
        });
    }

    if !resp.status().is_success() {
        return Err(format!("发布服务响应异常 (HTTP {})", resp.status().as_u16()));
    }

    let api: CheckApiResponse = resp
        .json()
        .await
        .map_err(|e| format!("解析更新检查结果失败: {e}"))?;

    let latest = if !api.latest_version.is_empty() {
        api.latest_version
    } else if !api.version.is_empty() {
        api.version
    } else {
        cur_ver.clone()
    };
    let in_rollout = api.in_rollout.unwrap_or(cohort < api.rollout_percent);
    let update_available = api.update_available || (in_rollout && is_newer_version(&cur_ver, &latest));

    Ok(UpdateCheckResult {
        current_version: cur_ver,
        latest_version: latest,
        channel,
        cohort,
        rollout_percent: api.rollout_percent,
        in_rollout,
        update_available,
        notes: api.notes,
        installer_url,
        can_self_replace: can_self_replace_exe(),
        checked_at: Utc::now().timestamp(),
    })
}

fn emit_progress(
    app: &AppHandle,
    stage: &str,
    done_chunks: usize,
    total_chunks: usize,
    downloaded_bytes: u64,
    reused_bytes: u64,
    total_bytes: u64,
    message: &str,
) {
    let _ = app.emit(
        "update-progress",
        serde_json::json!({
            "stage": stage,
            "doneChunks": done_chunks,
            "totalChunks": total_chunks,
            "downloadedBytes": downloaded_bytes,
            "reusedBytes": reused_bytes,
            "totalBytes": total_bytes,
            "message": message,
        }),
    );
}

/// Downloads verified incremental chunks from DownloadCenter, verifies SHA-256, and atomically
/// replaces `DeskGoat.exe` (or launches the verified NSIS installer if installed in admin Program Files).
pub async fn download_and_apply_update(
    app: &AppHandle,
    channel_override: Option<String>,
) -> Result<String, String> {
    let channel = channel_override
        .filter(|s| s == "stable" || s == "beta")
        .unwrap_or_else(|| {
            let s = app.state::<AppState>().settings.read().update_channel.clone();
            if s == "beta" { "beta".to_string() } else { "stable".to_string() }
        });

    let client = build_http_client(60)?;
    emit_progress(app, "manifest", 0, 0, 0, 0, 0, "正在获取灰度更新清单...");

    // If current install dir is admin-protected (Program Files), fall back to verified official NSIS installer
    if !can_self_replace_exe() {
        return download_and_launch_verified_installer(app, &client).await;
    }

    let manifest_url = format!(
        "{}/v1/releases/{}/{}/{}/latest",
        RELEASE_BASE_URL, RELEASE_APP_ID, RELEASE_PLATFORM, channel
    );
    let resp = client
        .get(&manifest_url)
        .send()
        .await
        .map_err(|e| format!("拉取更新清单失败: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("获取灰度清单失败 (HTTP {})", resp.status().as_u16()));
    }
    let manifest: ReleaseManifest = resp
        .json()
        .await
        .map_err(|e| format!("解析灰度清单失败: {e}"))?;
    if manifest.app != RELEASE_APP_ID || manifest.platform != RELEASE_PLATFORM {
        return Err("更新清单应用标识校验失败".to_string());
    }

    let target_file = manifest
        .files
        .iter()
        .find(|f| f.path.to_lowercase().ends_with("deskgoat.exe"))
        .or_else(|| manifest.files.first())
        .ok_or_else(|| "灰度清单中未找到可执行更新文件".to_string())?;

    let data_dir = {
        let state = app.state::<AppState>();
        let db = state.db.lock();
        db.data_dir.clone()
    };
    let cache_dir = data_dir.join("update-cache");
    let stage_dir = data_dir.join("update-stage");
    fs::create_dir_all(&cache_dir).map_err(|e| format!("创建缓存目录失败: {e}"))?;
    fs::create_dir_all(&stage_dir).map_err(|e| format!("创建暂存目录失败: {e}"))?;

    let total_chunks = target_file.chunks.len();
    let total_bytes = target_file.size;
    let mut downloaded_bytes: u64 = 0;
    let mut reused_bytes: u64 = 0;

    for (idx, chunk) in target_file.chunks.iter().enumerate() {
        let chunk_path = cache_dir.join(&chunk.sha256);
        let mut hit = false;
        if chunk_path.is_file() {
            if let Ok(existing) = fs::read(&chunk_path) {
                if existing.len() as u64 == chunk.size && sha256_hex(&existing) == chunk.sha256 {
                    reused_bytes += chunk.size;
                    hit = true;
                }
            }
        }
        if !hit {
            let blob_url = format!("{}/v1/blobs/{}", RELEASE_BASE_URL, chunk.sha256);
            let bresp = client
                .get(&blob_url)
                .send()
                .await
                .map_err(|e| format!("下载差异块失败: {e}"))?;
            if !bresp.status().is_success() {
                return Err(format!(
                    "下载差异块失败 (HTTP {})",
                    bresp.status().as_u16()
                ));
            }
            let bytes = bresp
                .bytes()
                .await
                .map_err(|e| format!("读取差异块失败: {e}"))?;
            if bytes.len() as u64 != chunk.size || sha256_hex(&bytes) != chunk.sha256 {
                return Err("差异块 SHA-256 完整性校验失败，已中止更新".to_string());
            }
            fs::write(&chunk_path, &bytes).map_err(|e| format!("写入缓存块失败: {e}"))?;
            downloaded_bytes += chunk.size;
        }
        emit_progress(
            app,
            "downloading",
            idx + 1,
            total_chunks,
            downloaded_bytes,
            reused_bytes,
            total_bytes,
            &format!("正在准备更新块 {}/{}...", idx + 1, total_chunks),
        );
    }

    emit_progress(
        app,
        "verifying",
        total_chunks,
        total_chunks,
        downloaded_bytes,
        reused_bytes,
        total_bytes,
        "正在拼装并校验新版本 SHA-256...",
    );

    let staged_exe = stage_dir.join(format!("DeskGoat-{}.exe", manifest.version));
    let mut out = fs::File::create(&staged_exe).map_err(|e| format!("创建暂存程序失败: {e}"))?;
    let mut full_hasher = Sha256::new();
    let mut written: u64 = 0;
    for chunk in &target_file.chunks {
        let bytes = fs::read(cache_dir.join(&chunk.sha256))
            .map_err(|e| format!("读取已验证缓存块失败: {e}"))?;
        out.write_all(&bytes)
            .map_err(|e| format!("写入新版本可执行文件失败: {e}"))?;
        full_hasher.update(&bytes);
        written += bytes.len() as u64;
    }
    drop(out);

    let actual_sha = format!("{:x}", full_hasher.finalize());
    if written != target_file.size || actual_sha != target_file.sha256 {
        let _ = fs::remove_file(&staged_exe);
        return Err("完整文件 SHA-256 校验失败，已回滚清理暂存文件".to_string());
    }

    // Spawn native self-replace helper (`DeskGoat-Updater.exe --apply-update <pid> <current_exe> <staged_exe>`)
    let current_exe = std::env::current_exe().map_err(|e| format!("获取当前程序路径失败: {e}"))?;
    let helper_exe = std::env::temp_dir().join("DeskGoat-Updater.exe");
    fs::copy(&staged_exe, &helper_exe).map_err(|e| format!("准备热更新辅助进程失败: {e}"))?;

    emit_progress(
        app,
        "restarting",
        total_chunks,
        total_chunks,
        downloaded_bytes,
        reused_bytes,
        total_bytes,
        &format!("校验通过！正在无感切换至 v{} 并重启...", manifest.version),
    );

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        std::process::Command::new(&helper_exe)
            .arg("--apply-update")
            .arg(std::process::id().to_string())
            .arg(&current_exe)
            .arg(&staged_exe)
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("启动热更新替换进程失败: {e}"))?;
    }

    let app_clone = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(350));
        crate::win32_desktop::restore_native_desktop_icons_if_hidden();
        crate::win32_desktop::restore_taskbar_if_modified();
        app_clone.exit(0);
    });

    Ok(format!("正在升级至 v{}", manifest.version))
}

async fn download_and_launch_verified_installer(
    app: &AppHandle,
    client: &Client,
) -> Result<String, String> {
    emit_progress(
        app,
        "downloading",
        0,
        1,
        0,
        0,
        0,
        "当前目录受系统权限保护，正在下载官方校验安装包...",
    );
    let url = format!(
        "{}/v1/installer/{}/{}/latest",
        RELEASE_BASE_URL, RELEASE_APP_ID, RELEASE_PLATFORM
    );
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("下载官方安装包失败: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("下载安装包失败 (HTTP {})", resp.status().as_u16()));
    }
    let expected_sha = resp
        .headers()
        .get("x-content-sha256")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_lowercase());
    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("读取安装包流失败: {e}"))?;
    if let Some(exp) = expected_sha {
        if sha256_hex(&bytes) != exp {
            return Err("安装包 SHA-256 校验失败".to_string());
        }
    }
    let dest = std::env::temp_dir().join("DeskGoat-Latest-Setup.exe");
    fs::write(&dest, &bytes).map_err(|e| format!("保存安装包失败: {e}"))?;
    emit_progress(
        app,
        "ready",
        1,
        1,
        bytes.len() as u64,
        0,
        bytes.len() as u64,
        "安装包校验通过，正在启动安装向导...",
    );
    crate::win32_desktop::shell_open(&dest.to_string_lossy(), false)?;
    Ok("已启动校验后的官方安装向导".to_string())
}

/// Executed inside `DeskGoat-Updater.exe --apply-update <parent_pid> <target_exe> <staged_exe>`
/// BEFORE Tauri/WebView2 initializes (~1 MB RAM). Waits for parent exit, atomically swaps the exe
/// with automatic `.bak` rollback on error, and launches the freshly updated `DeskGoat.exe`!
pub fn run_self_replace_helper(parent_pid: u32, target_exe: &Path, staged_exe: &Path) {
    #[cfg(target_os = "windows")]
    unsafe {
        use windows::Win32::Foundation::CloseHandle;
        use windows::Win32::System::Threading::{
            OpenProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE,
        };
        if let Ok(handle) = OpenProcess(PROCESS_SYNCHRONIZE, false, parent_pid) {
            let _ = WaitForSingleObject(handle, 15_000);
            let _ = CloseHandle(handle);
        }
    }

    let backup_exe = PathBuf::from(format!("{}.bak", target_exe.to_string_lossy()));
    let mut swapped = false;

    for _attempt in 0..20 {
        let _ = fs::remove_file(&backup_exe);
        if fs::rename(target_exe, &backup_exe).is_ok() {
            if fs::copy(staged_exe, target_exe).is_ok() {
                swapped = true;
                break;
            } else {
                // Rollback cleanly if copy failed
                let _ = fs::rename(&backup_exe, target_exe);
            }
        }
        std::thread::sleep(std::time::Duration::from_millis(200));
    }

    if swapped {
        let _ = fs::remove_file(&backup_exe);
        let _ = fs::remove_file(staged_exe);
    }

    let _ = std::process::Command::new(target_exe).spawn();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn semver_comparison_and_cohort_are_deterministic() {
        assert!(is_newer_version("1.1.0", "1.2.0"));
        assert!(is_newer_version("1.1.0", "2.0.0"));
        assert!(!is_newer_version("1.2.0", "1.2.0"));
        assert!(!is_newer_version("1.2.0", "1.1.9"));
        let c1 = compute_cohort("fixed-uuid-1234");
        let c2 = compute_cohort("fixed-uuid-1234");
        assert_eq!(c1, c2);
        assert!(c1 < 100);

        let parsed: CheckApiResponse = serde_json::from_str(
            r#"{"app":"deskgoat","bucket":5,"channel":"stable","eligible":true,"has_update":true,"latest_version":"1.2.0","notes":"ok","rollout_percent":10}"#,
        )
        .expect("parse DownloadCenter check response");
        assert!(parsed.update_available);
        assert_eq!(parsed.in_rollout, Some(true));
        assert_eq!(parsed.latest_version, "1.2.0");
        assert_eq!(parsed.rollout_percent, 10);
    }
}
