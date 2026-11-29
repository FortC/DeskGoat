//! Real-time Windows Desktop Filesystem Watcher (`ReadDirectoryChangesW` via `notify`).
//! Emits debounced `desktop-fs-changed` events whenever files/shortcuts are added, renamed, or removed.

use crate::icons::get_desktop_directories;
use notify::{Config, RecommendedWatcher, RecursiveMode, Watcher};
use std::sync::mpsc::channel;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

pub fn start_desktop_watcher(app: AppHandle) {
    std::thread::Builder::new()
        .name("deskgoat-fs-watcher".to_string())
        .spawn(move || {
            let (tx, rx) = channel();
            let Ok(mut watcher) = RecommendedWatcher::new(tx, Config::default()) else {
                return;
            };

            for dir in get_desktop_directories() {
                let _ = watcher.watch(&dir, RecursiveMode::NonRecursive);
            }

            let mut last_emit = Instant::now() - Duration::from_secs(5);
            while let Ok(res) = rx.recv() {
                if res.is_ok() && last_emit.elapsed() >= Duration::from_millis(650) {
                    last_emit = Instant::now();
                    let _ = app.emit("desktop-fs-changed", ());
                }
            }
        })
        .ok();
}
