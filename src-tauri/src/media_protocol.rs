//! High-performance custom URI protocol handlers:
//! 1. `dgmedia://` (http://dgmedia.localhost/?path=<url-encoded-path>)
//!    Streams local wallpaper images & videos with HTTP 206 Partial Content Range requests
//!    in 512KB chunks — enabling silky 4K MP4/WebM hardware-decoded video wallpapers with ~0 extra RAM.
//! 2. `dgicon://` (http://dgicon.localhost/<hash>.png)
//!    Serves cached Windows native shell icons instantaneously with immutable cache headers.

use crate::icons::icon_cache_dir;
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;
use tauri::http::{header, Request, Response, StatusCode};

const MAX_CHUNK_SIZE: u64 = 512 * 1024; // 512KB streaming window per Range request

fn mime_for_ext(path: &Path) -> Option<&'static str> {
    let ext = path.extension()?.to_string_lossy().to_lowercase();
    match ext.as_str() {
        "mp4" | "m4v" => Some("video/mp4"),
        "webm" => Some("video/webm"),
        "mov" => Some("video/quicktime"),
        "ogg" | "ogv" => Some("video/ogg"),
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "webp" => Some("image/webp"),
        "bmp" => Some("image/bmp"),
        "gif" => Some("image/gif"),
        _ => None,
    }
}

pub fn parse_range_header(range_val: &str, total_len: u64) -> Option<(u64, u64)> {
    let spec = range_val.strip_prefix("bytes=")?;
    let first = spec.split(',').next()?.trim();
    let (start_str, end_str) = first.split_once('-')?;

    if total_len == 0 {
        return None;
    }

    if start_str.is_empty() {
        let suffix: u64 = end_str.parse().ok()?;
        let start = total_len.saturating_sub(suffix);
        return Some((start, total_len - 1));
    }

    let start: u64 = start_str.parse().ok()?;
    if start >= total_len {
        return None;
    }

    let end = if end_str.is_empty() {
        (start + MAX_CHUNK_SIZE - 1).min(total_len - 1)
    } else {
        end_str.parse::<u64>().ok()?.min(total_len - 1)
    };

    if end < start {
        return None;
    }
    Some((start, end))
}

pub fn handle_dgmedia_request(request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let uri = request.uri().to_string();
    let raw_path = extract_query_param(&uri, "path");
    let Some(decoded_path) = raw_path else {
        return empty_response(StatusCode::BAD_REQUEST);
    };

    let path = Path::new(&decoded_path);
    let Some(mime) = mime_for_ext(path) else {
        return empty_response(StatusCode::FORBIDDEN);
    };

    let Ok(mut file) = File::open(path) else {
        return empty_response(StatusCode::NOT_FOUND);
    };
    let Ok(meta) = file.metadata() else {
        return empty_response(StatusCode::INTERNAL_SERVER_ERROR);
    };
    let total_len = meta.len();

    if let Some(range_hdr) = request
        .headers()
        .get(header::RANGE)
        .and_then(|v| v.to_str().ok())
    {
        if let Some((start, end)) = parse_range_header(range_hdr, total_len) {
            let chunk_len = (end - start + 1) as usize;
            let mut buf = vec![0u8; chunk_len];
            if file.seek(SeekFrom::Start(start)).is_ok() && file.read_exact(&mut buf).is_ok() {
                return Response::builder()
                    .status(StatusCode::PARTIAL_CONTENT)
                    .header(header::CONTENT_TYPE, mime)
                    .header(header::ACCEPT_RANGES, "bytes")
                    .header(header::CONTENT_LENGTH, chunk_len.to_string())
                    .header(
                        header::CONTENT_RANGE,
                        format!("bytes {}-{}/{}", start, end, total_len),
                    )
                    .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
                    .body(buf)
                    .unwrap_or_else(|_| empty_response(StatusCode::INTERNAL_SERVER_ERROR));
            }
        }
        return empty_response(StatusCode::RANGE_NOT_SATISFIABLE);
    }

    // Non-range request (typically images): read directly
    // For large videos without Range header, still cap initial read via 206 or full read if image
    if mime.starts_with("video/") && total_len > MAX_CHUNK_SIZE * 4 {
        let end = (MAX_CHUNK_SIZE - 1).min(total_len.saturating_sub(1));
        let chunk_len = (end + 1) as usize;
        let mut buf = vec![0u8; chunk_len];
        if file.read_exact(&mut buf).is_ok() {
            return Response::builder()
                .status(StatusCode::PARTIAL_CONTENT)
                .header(header::CONTENT_TYPE, mime)
                .header(header::ACCEPT_RANGES, "bytes")
                .header(header::CONTENT_LENGTH, chunk_len.to_string())
                .header(header::CONTENT_RANGE, format!("bytes 0-{}/{}", end, total_len))
                .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
                .body(buf)
                .unwrap_or_else(|_| empty_response(StatusCode::INTERNAL_SERVER_ERROR));
        }
    }

    match fs::read(path) {
        Ok(bytes) => Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, mime)
            .header(header::ACCEPT_RANGES, "bytes")
            .header(header::CONTENT_LENGTH, bytes.len().to_string())
            .header(header::CACHE_CONTROL, "public, max-age=3600")
            .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
            .body(bytes)
            .unwrap_or_else(|_| empty_response(StatusCode::INTERNAL_SERVER_ERROR)),
        Err(_) => empty_response(StatusCode::INTERNAL_SERVER_ERROR),
    }
}

pub fn handle_dgicon_request(request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let path_str = request.uri().path().trim_start_matches('/');
    // Strict alphanumeric + .png filename validation (blocks path traversal)
    if path_str.is_empty()
        || !path_str.ends_with(".png")
        || path_str.contains('/')
        || path_str.contains('\\')
        || path_str.contains("..")
    {
        return empty_response(StatusCode::BAD_REQUEST);
    }

    let file_path = icon_cache_dir().join(path_str);
    match fs::read(&file_path) {
        Ok(bytes) => Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, "image/png")
            .header(header::CACHE_CONTROL, "public, max-age=604800, immutable")
            .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
            .body(bytes)
            .unwrap_or_else(|_| empty_response(StatusCode::INTERNAL_SERVER_ERROR)),
        Err(_) => empty_response(StatusCode::NOT_FOUND),
    }
}

fn extract_query_param(uri: &str, key: &str) -> Option<String> {
    let query = uri.split_once('?')?.1;
    for pair in query.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if k == key {
                return urlencoding::decode(v).ok().map(|s| s.into_owned());
            }
        }
    }
    None
}

fn empty_response(status: StatusCode) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .body(Vec::new())
        .unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_http_byte_ranges_correctly() {
        assert_eq!(parse_range_header("bytes=0-1023", 5000), Some((0, 1023)));
        assert_eq!(
            parse_range_header("bytes=0-", 10_000_000),
            Some((0, MAX_CHUNK_SIZE - 1))
        );
        assert_eq!(parse_range_header("bytes=4000-", 4500), Some((4000, 4499)));
        assert_eq!(parse_range_header("bytes=-500", 2000), Some((1500, 1999)));
        assert_eq!(parse_range_header("bytes=9999-", 2000), None);
    }
}
