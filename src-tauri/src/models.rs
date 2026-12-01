use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WallpaperConfig {
    /// "preset" | "image" | "video"
    pub mode: String,
    /// Built-in preset id (e.g. "aurora-night", "obsidian-mesh", "sakura-dusk", "cyber-deep")
    pub preset_id: String,
    /// Local absolute path to image or video
    pub file_path: Option<String>,
    /// "cover" | "contain" | "fill"
    pub fit: String,
    /// 0.0 - 1.0 dim overlay
    pub dim: f32,
    /// 0 - 30 px background blur
    pub blur: f32,
    /// Video volume 0.0 - 1.0 (default 0.0 muted)
    pub volume: f32,
    /// Playback speed 0.5 - 1.5
    pub playback_rate: f32,
    /// Auto-pause video & animation when foreground window is maximized/fullscreen
    pub auto_pause_fullscreen: bool,
    /// Auto-pause on battery power
    pub auto_pause_battery: bool,
}

impl Default for WallpaperConfig {
    fn default() -> Self {
        Self {
            mode: "preset".to_string(),
            preset_id: "macos-yosemite".to_string(),
            file_path: None,
            fit: "cover".to_string(),
            dim: 0.0,
            blur: 0.0,
            volume: 0.0,
            playback_rate: 1.0,
            auto_pause_fullscreen: true,
            auto_pause_battery: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiProviderConfig {
    pub provider: String,
    pub base_url: String,
    pub api_key: String,
    pub model: String,
    pub temperature: f32,
}

impl Default for AiProviderConfig {
    fn default() -> Self {
        Self {
            provider: "deepseek".to_string(),
            base_url: "https://api.deepseek.com/v1".to_string(),
            api_key: String::new(),
            model: "deepseek-chat".to_string(),
            temperature: 0.75,
        }
    }
}

fn default_theme_style() -> String { "macos-light".to_string() }
fn default_taskbar_mode() -> String { "block".to_string() }
fn default_glass_opacity() -> f32 { 0.78 }
fn default_glass_saturation() -> i32 { 165 }
fn default_widget_radius() -> i32 { 18 }
fn default_true() -> bool { true }
fn default_elevation() -> f32 { 1.0 }
fn default_pet_id() -> String { "pet-goaty".to_string() }
fn default_neg_one() -> f64 { -1.0 }
fn default_pet_scale() -> f32 { 1.0 }
fn default_dock_scale() -> f32 { 1.12 }
fn default_dock_max_running() -> i32 { 10 }
fn default_update_channel() -> String { "stable".to_string() }
fn default_performance_mode() -> String { "balanced".to_string() }
fn default_telemetry_interval() -> i32 { 2500 }
fn default_dock_hide_delay() -> i32 { 360 }
fn default_im_banner_sec() -> i32 { 6 }
fn default_dblclick_action() -> String { "none".to_string() }
fn default_cli_agent() -> String { "auto".to_string() }

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    /// "desktop" (embedded behind normal apps) | "windowed" (normal preview window)
    pub desktop_mode: String,
    /// Native Windows bottom taskbar strategy: "autohide" | "hide" | "show"
    #[serde(default = "default_taskbar_mode")]
    pub taskbar_mode: String,
    /// Hide native Windows Explorer SysListView32 desktop icons when DeskGoat is running
    pub hide_native_icons: bool,
    /// Snap dragged/resized widgets to grid
    pub snap_to_grid: bool,
    pub grid_size: i32,
    /// Global layout lock to avoid accidental drags
    pub layout_locked: bool,
    /// Launch automatically on Windows startup
    pub auto_start: bool,
    /// Show Dock floating bar
    pub dock_visible: bool,
    /// "bottom" | "top" | "left" | "right"
    pub dock_position: String,
    /// Auto-hide dock when maximized window covers screen
    pub dock_auto_hide: bool,
    /// Global shortcut for Spotlight Quick Search
    pub search_shortcut: String,
    /// Enable periodic automatic local backups
    pub auto_backup: bool,
    /// Glass blur intensity (0-36)
    pub glass_blur: i32,
    /// Accent hex color
    pub accent_color: String,
    /// Show subtle top status bar on desktop canvas
    pub show_top_bar: bool,
    /// Apple material preset: "spatial" | "obsidian" | "frost"
    #[serde(default = "default_theme_style")]
    pub theme_style: String,
    /// Glass tint opacity (0.20 - 0.80)
    #[serde(default = "default_glass_opacity")]
    pub glass_opacity: f32,
    /// Apple vibrancy color saturation (100 - 220%)
    #[serde(default = "default_glass_saturation")]
    pub glass_saturation: i32,
    /// Squircle widget corner radius (14 - 34px)
    #[serde(default = "default_widget_radius")]
    pub widget_radius: i32,
    /// Stage depth-of-field blur & recession when modal opens
    #[serde(default = "default_true")]
    pub depth_focus: bool,
    /// visionOS cursor-tracked specular glass rim highlight
    #[serde(default = "default_true")]
    pub specular_glow: bool,
    /// Physical frosted glass micro-grain texture
    #[serde(default = "default_true")]
    pub frosted_grain: bool,
    /// Shadow & 3D parallax elevation depth (0.0 - 1.5)
    #[serde(default = "default_elevation")]
    pub elevation_depth: f32,
    /// Auto-switch between macOS Light (day) and Space Gray Dark (night)
    #[serde(default)]
    pub auto_theme_schedule: bool,
    /// Show interactive AI Desktop Pet companion on canvas
    #[serde(default = "default_true")]
    pub pet_enabled: bool,
    /// Currently active desktop pet ID
    #[serde(default = "default_pet_id")]
    pub active_pet_id: String,
    /// Saved pet X coordinate (-1 means auto bottom-right)
    #[serde(default = "default_neg_one")]
    pub pet_x: f64,
    /// Saved pet Y coordinate (-1 means auto bottom-right)
    #[serde(default = "default_neg_one")]
    pub pet_y: f64,
    /// Pet display scale (0.75 - 1.35)
    #[serde(default = "default_pet_scale")]
    pub pet_scale: f32,
    /// Dock icon bar display scale (0.85 - 1.35, default 1.12 larger & crisper!)
    #[serde(default = "default_dock_scale")]
    pub dock_scale: f32,
    /// Low-spec / battery-saver visual mode (disables heavy blur/shadows & slows polling)
    #[serde(default)]
    pub low_spec_mode: bool,
    /// Maximum combined running + resident tray icons shown in Dock middle rail (4 - 24)
    #[serde(default = "default_dock_max_running")]
    pub dock_max_running: i32,
    /// Optional custom path to an external `picoclaw` binary (auto-detected if empty)
    #[serde(default)]
    pub picoclaw_path: String,
    /// Gray-rollout update channel: "stable" | "beta"
    #[serde(default = "default_update_channel")]
    pub update_channel: String,
    /// Silently check for gray-rollout updates shortly after startup
    #[serde(default = "default_true")]
    pub auto_check_updates: bool,
    /// Performance / power profile: "vivid" | "balanced" | "eco"
    #[serde(default = "default_performance_mode")]
    pub performance_mode: String,
    /// Hardware telemetry polling interval in ms (1500 - 10000)
    #[serde(default = "default_telemetry_interval")]
    pub telemetry_interval_ms: i32,
    /// Automatically trim idle Win32 working-set RAM when occluded or entering native Windows standby
    #[serde(default = "default_true")]
    pub auto_memory_trim: bool,
    /// Master switch for UI spring animations & micro-transitions
    #[serde(default = "default_true")]
    pub enable_animations: bool,
    /// Enable macOS Dock icon hover magnification effect
    #[serde(default = "default_true")]
    pub dock_magnify: bool,
    /// Show CPU/RAM live telemetry pill at the right side of Dock
    #[serde(default = "default_true")]
    pub dock_show_telemetry: bool,
    /// Delay (ms) before auto-hidden Dock retracts after pointer leaves (150 - 1200)
    #[serde(default = "default_dock_hide_delay")]
    pub dock_hide_delay_ms: i32,
    /// Show floating desktop banner when an IM app receives a new message
    #[serde(default = "default_true")]
    pub im_banner_enabled: bool,
    /// Seconds the IM floating banner stays visible (3 - 12)
    #[serde(default = "default_im_banner_sec")]
    pub im_banner_duration_sec: i32,
    /// Bounce animation on Dock icons with unread IM messages
    #[serde(default = "default_true")]
    pub im_badge_bounce: bool,
    /// Action when double-clicking empty desktop space: "none" | "spotlight" | "memo" | "toggle_widgets" | "native_mode" | "pet_chat"
    #[serde(default = "default_dblclick_action")]
    pub desktop_double_click_action: String,
    /// Require explicit confirmation before running mutating CLI tool commands
    #[serde(default = "default_true")]
    pub cli_confirm_mutating: bool,
    /// Default AI CLI agent ("auto" | "agy" | "picoclaw" | "claude" | "codex" | "gemini")
    #[serde(default = "default_cli_agent")]
    pub default_cli_agent: String,
    pub wallpaper: WallpaperConfig,
    pub ai: AiProviderConfig,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            desktop_mode: "desktop".to_string(),
            taskbar_mode: default_taskbar_mode(),
            hide_native_icons: false,
            snap_to_grid: true,
            grid_size: 12,
            layout_locked: false,
            auto_start: false,
            dock_visible: true,
            dock_position: "bottom".to_string(),
            dock_auto_hide: true,
            search_shortcut: "Alt+Space".to_string(),
            auto_backup: true,
            glass_blur: 16,
            accent_color: "#007AFF".to_string(),
            show_top_bar: true,
            theme_style: default_theme_style(),
            glass_opacity: default_glass_opacity(),
            glass_saturation: default_glass_saturation(),
            widget_radius: default_widget_radius(),
            depth_focus: true,
            specular_glow: true,
            frosted_grain: true,
            elevation_depth: 1.0,
            auto_theme_schedule: false,
            pet_enabled: true,
            active_pet_id: default_pet_id(),
            pet_x: -1.0,
            pet_y: -1.0,
            pet_scale: 1.0,
            dock_scale: default_dock_scale(),
            low_spec_mode: false,
            dock_max_running: default_dock_max_running(),
            picoclaw_path: String::new(),
            update_channel: default_update_channel(),
            auto_check_updates: true,
            performance_mode: default_performance_mode(),
            telemetry_interval_ms: default_telemetry_interval(),
            auto_memory_trim: true,
            enable_animations: true,
            dock_magnify: true,
            dock_show_telemetry: true,
            dock_hide_delay_ms: default_dock_hide_delay(),
            im_banner_enabled: true,
            im_banner_duration_sec: default_im_banner_sec(),
            im_badge_bounce: true,
            desktop_double_click_action: default_dblclick_action(),
            cli_confirm_mutating: true,
            default_cli_agent: default_cli_agent(),
            wallpaper: WallpaperConfig::default(),
            ai: AiProviderConfig::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LayoutPreset {
    pub id: String,
    pub name: String,
    pub description: String,
    pub created_at: i64,
    pub widgets: Vec<WidgetRecord>,
    pub wallpaper: Option<WallpaperConfig>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopEntry {
    pub id: String,
    pub name: String,
    pub path: String,
    pub ext: String,
    pub is_dir: bool,
    /// "apps" | "dev" | "docs" | "media" | "folders" | "web" | "custom"
    pub category: String,
    pub icon_url: Option<String>,
    pub size_bytes: u64,
    pub modified_ts: i64,
    /// "file" | "url" | "command"
    pub entry_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WidgetRecord {
    pub id: String,
    /// "fence" | "custom_box" | "folder_portal" | "todo" | "calendar" | "ai_card"
    pub widget_type: String,
    pub title: String,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    pub z_index: i32,
    pub collapsed: bool,
    pub locked: bool,
    pub visible: bool,
    /// Flexible widget-specific config JSON (accent color, opacity, category, folderPath, iconSize, cardId, etc.)
    pub config: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FenceItemLink {
    pub id: String,
    pub widget_id: String,
    pub name: String,
    pub target: String,
    /// "file" | "url" | "command"
    pub item_type: String,
    pub category: String,
    pub icon_url: Option<String>,
    pub sort_order: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TodoItem {
    pub id: String,
    pub title: String,
    pub note: String,
    pub done: bool,
    /// "high" | "medium" | "low"
    pub priority: String,
    /// Optional YYYY-MM-DD
    pub due_date: Option<String>,
    pub tag: String,
    pub created_at: i64,
    pub completed_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarEvent {
    pub id: String,
    /// YYYY-MM-DD
    pub date: String,
    pub title: String,
    pub time: Option<String>,
    pub color: String,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DockItem {
    pub id: String,
    pub name: String,
    pub target: String,
    /// "app" | "url" | "action"
    pub item_type: String,
    pub icon_url: Option<String>,
    pub badge_color: Option<String>,
    pub sort_order: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiCard {
    pub id: String,
    pub title: String,
    pub description: String,
    pub style_preset: String,
    pub prompt: String,
    pub html: String,
    pub css: String,
    pub js: String,
    pub default_w: f64,
    pub default_h: f64,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemTelemetry {
    pub cpu_usage: f32,
    pub memory_used_gb: f32,
    pub memory_total_gb: f32,
    pub memory_percent: f32,
    pub net_rx_kbps: f32,
    pub net_tx_kbps: f32,
    pub disk_used_percent: f32,
    pub battery_percent: Option<u8>,
    pub on_battery: bool,
    pub media_paused: bool,
    pub pause_reason: Option<String>,
    pub app_memory_mb: f32,
    pub uptime_secs: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResultItem {
    pub id: String,
    pub title: String,
    pub subtitle: String,
    /// "app" | "file" | "folder" | "todo" | "card" | "calc" | "web" | "action" | "create_todo"
    pub kind: String,
    pub target: String,
    pub icon_url: Option<String>,
    pub score: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiGenerateRequest {
    pub prompt: String,
    pub style_preset: String,
    pub existing_card: Option<AiCard>,
    pub provider_override: Option<AiProviderConfig>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiGeneratedDraft {
    pub title: String,
    pub description: String,
    pub html: String,
    pub css: String,
    pub js: String,
    pub default_w: f64,
    pub default_h: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FullWorkspaceState {
    pub settings: AppSettings,
    pub widgets: Vec<WidgetRecord>,
    pub fence_items: Vec<FenceItemLink>,
    pub todos: Vec<TodoItem>,
    pub calendar_events: Vec<CalendarEvent>,
    pub dock_items: Vec<DockItem>,
    pub ai_cards: Vec<AiCard>,
    pub card_kv: HashMap<String, HashMap<String, serde_json::Value>>,
    #[serde(default)]
    pub layout_presets: Vec<LayoutPreset>,
    #[serde(default)]
    pub ai_pets: Vec<AiPet>,
    #[serde(default)]
    pub memos: Vec<QuickMemo>,
    #[serde(default)]
    pub dev_projects: Vec<DevProject>,
    #[serde(default)]
    pub custom_tool_clis: Vec<ToolCliEntry>,
    #[serde(default)]
    pub cli_tool_cards: Vec<CliToolCard>,
    #[serde(default)]
    pub cli_automations: Vec<CliAutomationRecipe>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowsAccountInfo {
    pub username: String,
    pub computer_name: String,
    pub domain: String,
    pub os_name: String,
    pub uptime_secs: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiPet {
    pub id: String,
    pub name: String,
    pub role_title: String,
    pub personality: String,
    pub system_prompt: String,
    pub greeting: String,
    pub svg_markup: String,
    pub accent_color: String,
    pub is_builtin: bool,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiPetGenerateRequest {
    pub prompt: String,
    #[serde(default)]
    pub art_style: Option<String>,
    #[serde(default)]
    pub accessories: Option<Vec<String>>,
    #[serde(default)]
    pub refine_note: Option<String>,
    #[serde(default)]
    pub previous_svg: Option<String>,
    pub provider_override: Option<AiProviderConfig>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiPetDraft {
    pub name: String,
    pub role_title: String,
    pub personality: String,
    pub system_prompt: String,
    pub greeting: String,
    pub svg_markup: String,
    pub accent_color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PetChatMessage {
    pub id: String,
    pub pet_id: String,
    pub role: String,
    pub content: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PetChatRequest {
    pub request_id: String,
    pub pet: AiPet,
    pub history: Vec<PetChatMessage>,
    pub message: String,
    pub live_context: String,
    pub provider_override: Option<AiProviderConfig>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RunningWindowItem {
    pub hwnd: isize,
    pub pid: u32,
    pub title: String,
    pub app_name: String,
    pub exe_path: String,
    pub icon_url: Option<String>,
    pub is_active: bool,
    pub is_minimized: bool,
    #[serde(default)]
    pub has_unread: bool,
    #[serde(default)]
    pub unread_count: u32,
    #[serde(default)]
    pub is_flashing: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AppUnreadAlert {
    pub app_key: String,
    pub app_name: String,
    pub exe_path: String,
    pub hwnd: isize,
    pub pid: u32,
    pub icon_url: Option<String>,
    pub unread_count: u32,
    pub is_flashing: bool,
    pub source: String,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: String,
    pub channel: String,
    pub cohort: u8,
    pub rollout_percent: u8,
    pub in_rollout: bool,
    pub update_available: bool,
    pub notes: String,
    pub installer_url: String,
    pub can_self_replace: bool,
    pub checked_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardItem {
    pub id: String,
    pub content: String,
    pub preview: String,
    pub char_count: usize,
    pub pinned: bool,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioState {
    pub volume: u8,
    pub muted: bool,
    pub available: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupSnapshotInfo {
    pub filename: String,
    pub path: String,
    pub size_bytes: u64,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickMemo {
    pub id: String,
    pub content: String,
    pub tags: Vec<String>,
    pub pinned: bool,
    pub color: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DevProject {
    pub id: String,
    pub name: String,
    pub path: String,
    /// Preferred CLI assistant for this project: "agy" | "picoclaw" | "claude" | "codex" | "gemini"
    pub cli_tool: String,
    pub notes: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DevProjectStatus {
    pub id: String,
    pub name: String,
    pub path: String,
    pub cli_tool: String,
    pub exists: bool,
    pub is_git: bool,
    pub branch: String,
    pub dirty_count: usize,
    pub ahead: i32,
    pub behind: i32,
    pub last_commit: String,
    pub last_commit_time: String,
    pub tech_stack: Vec<String>,
    pub version_hint: String,
    pub recent_commits: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OrganizePlanItem {
    pub file_name: String,
    pub from_path: String,
    pub to_path: String,
    pub category: String,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OrganizePreview {
    pub target_dir: String,
    pub strategy: String,
    pub total_files: usize,
    pub total_bytes: u64,
    pub items: Vec<OrganizePlanItem>,
    pub summary_by_category: HashMap<String, usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentActionLog {
    pub id: String,
    pub kind: String,
    pub summary: String,
    pub detail: String,
    pub can_undo: bool,
    pub status: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExternalCliToolInfo {
    pub id: String,
    pub name: String,
    pub installed: bool,
    pub path: String,
    pub version: String,
    pub compliance_note: String,
    pub mcp_supported: bool,
    pub mcp_register_cmd: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExternalCliRunResult {
    pub tool_id: String,
    pub command_preview: String,
    pub cwd: String,
    pub exit_code: i32,
    pub stdout: String,
    pub stderr: String,
    pub elapsed_ms: u64,
}

/// Extensible Utility / Developer Tool CLI entry (auto-discovered or user-registered).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolCliEntry {
    pub id: String,
    pub name: String,
    /// Executable name on PATH or absolute path (e.g., "docker", "ffmpeg", "C:\\Tools\\mycli.exe")
    pub command: String,
    /// Resolved absolute path if installed on this machine
    #[serde(default)]
    pub resolved_path: String,
    /// "dev" | "ops" | "media" | "files" | "system" | "custom"
    pub category: String,
    pub description: String,
    #[serde(default)]
    pub installed: bool,
    #[serde(default)]
    pub is_custom: bool,
    #[serde(default)]
    pub default_cwd: String,
    /// Default safety classification: "readonly" | "mutating"
    #[serde(default = "default_tool_safety")]
    pub safety_level: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub created_at: i64,
}

fn default_tool_safety() -> String {
    "readonly".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliCardParam {
    pub name: String,
    pub label: String,
    #[serde(default)]
    pub placeholder: String,
    #[serde(default)]
    pub default_value: String,
    /// "text" | "path" | "folder" | "select"
    #[serde(default = "default_param_kind")]
    pub kind: String,
    #[serde(default)]
    pub options: Vec<String>,
}

fn default_param_kind() -> String {
    "text".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliCardAction {
    pub id: String,
    pub label: String,
    #[serde(default)]
    pub description: String,
    /// Optional override tool_id per action (defaults to parent card's tool_id)
    #[serde(default)]
    pub tool_id: String,
    /// Safe tokenized argv list with `{{param}}` placeholders (zero shell-injection!)
    pub args_template: Vec<String>,
    /// "readonly" | "mutating"
    #[serde(default = "default_tool_safety")]
    pub safety: String,
}

/// Zero-iframe native desktop interactive CLI Tool Card (AI-generated or template-created).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliToolCard {
    pub id: String,
    pub title: String,
    pub description: String,
    pub tool_id: String,
    #[serde(default)]
    pub icon: String,
    #[serde(default)]
    pub accent_color: String,
    #[serde(default)]
    pub default_cwd: String,
    #[serde(default)]
    pub params: Vec<CliCardParam>,
    #[serde(default)]
    pub actions: Vec<CliCardAction>,
    #[serde(default)]
    pub prompt: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliToolRunResult {
    pub tool_id: String,
    pub command_preview: String,
    pub cwd: String,
    pub exit_code: i32,
    pub stdout: String,
    pub stderr: String,
    pub elapsed_ms: u64,
    pub timed_out: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliAutomationStep {
    pub id: String,
    pub label: String,
    /// Tool CLI id (e.g., "git", "docker", "powershell") OR built-in PicoClaw op ("picoclaw:disk_usage" / "picoclaw:port_scan" / "picoclaw:clean_temp")
    pub tool_id: String,
    #[serde(default)]
    pub args: Vec<String>,
    #[serde(default)]
    pub cwd: String,
    #[serde(default = "default_tool_safety")]
    pub safety: String,
    #[serde(default)]
    pub continue_on_error: bool,
}

/// Reusable lightweight PicoClaw multi-step CLI automation recipe.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliAutomationRecipe {
    pub id: String,
    pub name: String,
    pub description: String,
    #[serde(default)]
    pub icon: String,
    #[serde(default)]
    pub default_cwd: String,
    #[serde(default)]
    pub steps: Vec<CliAutomationStep>,
    #[serde(default)]
    pub last_run_at: Option<i64>,
    #[serde(default)]
    pub last_status: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliAutomationStepResult {
    pub step_id: String,
    pub label: String,
    pub command_preview: String,
    pub exit_code: i32,
    pub stdout: String,
    pub stderr: String,
    pub elapsed_ms: u64,
    pub ok: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliAutomationRunResult {
    pub recipe_id: String,
    pub recipe_name: String,
    pub all_ok: bool,
    pub total_elapsed_ms: u64,
    pub steps: Vec<CliAutomationStepResult>,
}
