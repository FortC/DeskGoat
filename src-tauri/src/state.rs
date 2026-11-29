use crate::db::Database;
use crate::models::{AppSettings, DesktopEntry, SystemTelemetry};
use crate::search::SearchEngine;
use parking_lot::{Mutex, RwLock};

pub struct AppState {
    pub db: Mutex<Database>,
    pub settings: RwLock<AppSettings>,
    pub search: RwLock<SearchEngine>,
    pub desktop_entries: RwLock<Vec<DesktopEntry>>,
    pub telemetry: RwLock<SystemTelemetry>,
}

impl AppState {
    /// Ultra-fast synchronous bootstrap (< 15ms).
    /// Heavy Start Menu & Shell icon extraction runs asynchronously after windows appear.
    pub fn initialize() -> Result<Self, String> {
        let db = Database::open_default()?;
        let mut settings = db.load_settings();
        settings.auto_start = crate::win32_desktop::is_autostart_enabled();

        let telemetry = SystemTelemetry {
            cpu_usage: 0.0,
            memory_used_gb: 0.0,
            memory_total_gb: 0.0,
            memory_percent: 0.0,
            net_rx_kbps: 0.0,
            net_tx_kbps: 0.0,
            disk_used_percent: 0.0,
            battery_percent: crate::win32_desktop::get_battery_percent(),
            on_battery: false,
            media_paused: false,
            pause_reason: None,
            app_memory_mb: 0.0,
            uptime_secs: 0,
        };

        Ok(Self {
            db: Mutex::new(db),
            settings: RwLock::new(settings),
            search: RwLock::new(SearchEngine::new()),
            desktop_entries: RwLock::new(Vec::new()),
            telemetry: RwLock::new(telemetry),
        })
    }
}
