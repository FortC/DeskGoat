export interface WallpaperConfig {
  mode: "preset" | "image" | "video" | string;
  presetId: string;
  filePath: string | null;
  fit: "cover" | "contain" | "fill" | string;
  dim: number;
  blur: number;
  volume: number;
  playbackRate: number;
  autoPauseFullscreen: boolean;
  autoPauseBattery: boolean;
}

export interface AiProviderConfig {
  provider: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
}

export interface AppSettings {
  desktopMode: "desktop" | "windowed" | string;
  taskbarMode: "block" | "autohide" | "show" | string;
  hideNativeIcons: boolean;
  snapToGrid: boolean;
  gridSize: number;
  layoutLocked: boolean;
  autoStart: boolean;
  dockVisible: boolean;
  dockPosition: "bottom" | "top" | "left" | "right" | string;
  dockAutoHide: boolean;
  searchShortcut: string;
  autoBackup: boolean;
  glassBlur: number;
  accentColor: string;
  showTopBar: boolean;
  themeStyle: "spatial" | "obsidian" | "frost" | string;
  glassOpacity: number;
  glassSaturation: number;
  widgetRadius: number;
  depthFocus: boolean;
  specularGlow: boolean;
  frostedGrain: boolean;
  elevationDepth: number;
  autoThemeSchedule?: boolean;
  petEnabled?: boolean;
  activePetId?: string;
  petX?: number;
  petY?: number;
  petScale?: number;
  dockScale?: number;
  lowSpecMode?: boolean;
  dockMaxRunning?: number;
  picoclawPath?: string;
  updateChannel?: "stable" | "beta" | string;
  autoCheckUpdates?: boolean;
  performanceMode?: "vivid" | "balanced" | "eco" | string;
  telemetryIntervalMs?: number;
  autoMemoryTrim?: boolean;
  enableAnimations?: boolean;
  dockMagnify?: boolean;
  dockShowTelemetry?: boolean;
  dockHideDelayMs?: number;
  imBannerEnabled?: boolean;
  imBannerDurationSec?: number;
  imBadgeBounce?: boolean;
  desktopDoubleClickAction?:
    | "none"
    | "spotlight"
    | "memo"
    | "toggle_widgets"
    | "native_mode"
    | "pet_chat"
    | string;
  cliConfirmMutating?: boolean;
  defaultCliAgent?: "auto" | "agy" | "picoclaw" | "claude" | "codex" | "gemini" | string;
  wallpaper: WallpaperConfig;
  ai: AiProviderConfig;
}

export interface DesktopEntry {
  id: string;
  name: string;
  path: string;
  ext: string;
  isDir: boolean;
  category: string;
  iconUrl: string | null;
  sizeBytes: number;
  modifiedTs: number;
  entryType: "file" | "url" | "command" | string;
}

export type WidgetType =
  | "fence"
  | "custom_box"
  | "folder_portal"
  | "todo"
  | "calendar"
  | "ai_card"
  | "memo"
  | "cli_tool_card";

export interface WidgetRecord {
  id: string;
  widgetType: WidgetType | string;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  zIndex: number;
  collapsed: boolean;
  locked: boolean;
  visible: boolean;
  config: Record<string, any>;
}

export interface FenceItemLink {
  id: string;
  widgetId: string;
  name: string;
  target: string;
  itemType: "file" | "url" | "command" | string;
  category: string;
  iconUrl: string | null;
  sortOrder: number;
}

export interface TodoItem {
  id: string;
  title: string;
  note: string;
  done: boolean;
  priority: "high" | "medium" | "low" | string;
  dueDate: string | null;
  tag: string;
  createdAt: number;
  completedAt: number | null;
}

export interface CalendarEvent {
  id: string;
  date: string;
  title: string;
  time: string | null;
  color: string;
  note: string;
}

export interface DockItem {
  id: string;
  name: string;
  target: string;
  itemType: "app" | "url" | "action" | string;
  iconUrl: string | null;
  badgeColor: string | null;
  sortOrder: number;
}

export interface AiCard {
  id: string;
  title: string;
  description: string;
  stylePreset: string;
  prompt: string;
  html: string;
  css: string;
  js: string;
  defaultW: number;
  defaultH: number;
  createdAt: number;
  updatedAt: number;
}

export interface LayoutPreset {
  id: string;
  name: string;
  description: string;
  createdAt: number;
  widgets: WidgetRecord[];
  wallpaper?: WallpaperConfig | null;
}

export interface SystemTelemetry {
  cpuUsage: number;
  memoryUsedGb: number;
  memoryTotalGb: number;
  memoryPercent: number;
  netRxKbps: number;
  netTxKbps: number;
  diskUsedPercent: number;
  batteryPercent: number | null;
  onBattery: boolean;
  mediaPaused: boolean;
  pauseReason: string | null;
  appMemoryMb: number;
  uptimeSecs: number;
}

export interface SearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  kind:
    | "app"
    | "file"
    | "folder"
    | "todo"
    | "card"
    | "calc"
    | "web"
    | "action"
    | "create_todo"
    | "window"
    | "clipboard"
    | "sys_action"
    | "info"
    | string;
  target: string;
  iconUrl: string | null;
  score: number;
}

export interface AiGenerateRequest {
  prompt: string;
  stylePreset: string;
  existingCard?: AiCard | null;
  providerOverride?: AiProviderConfig | null;
}

export interface AiGeneratedDraft {
  title: string;
  description: string;
  html: string;
  css: string;
  js: string;
  defaultW: number;
  defaultH: number;
}

export interface FullWorkspaceState {
  settings: AppSettings;
  widgets: WidgetRecord[];
  fenceItems: FenceItemLink[];
  todos: TodoItem[];
  calendarEvents: CalendarEvent[];
  dockItems: DockItem[];
  aiCards: AiCard[];
  cardKv: Record<string, Record<string, any>>;
  layoutPresets?: LayoutPreset[];
  aiPets?: AiPet[];
  memos?: QuickMemo[];
  devProjects?: DevProject[];
  customToolClis?: ToolCliEntry[];
  cliToolCards?: CliToolCard[];
  cliAutomations?: CliAutomationRecipe[];
}

export interface BackupSnapshotInfo {
  filename: string;
  path: string;
  sizeBytes: number;
  createdAt: number;
}

export interface SystemTrayApp {
  id: string;
  name: string;
  tooltip: string;
  exePath: string;
  pid: number;
  promoted: boolean;
  iconUrl: string | null;
}

export interface SystemSpecialIcons {
  thisPc: string | null;
  recycleBin: string | null;
}

export interface RunningWindowItem {
  hwnd: number;
  pid: number;
  title: string;
  appName: string;
  exePath: string;
  iconUrl: string | null;
  isActive: boolean;
  isMinimized: boolean;
  hasUnread?: boolean;
  unreadCount?: number;
  isFlashing?: boolean;
}

export interface AppUnreadAlert {
  appKey: string;
  appName: string;
  exePath: string;
  hwnd: number;
  pid: number;
  iconUrl: string | null;
  unreadCount: number;
  isFlashing: boolean;
  source: string;
  updatedAt: number;
}

export interface UpdateCohortInfo {
  version: string;
  cohort: number;
  channel: string;
  canSelfReplace: boolean;
  serverUrl: string;
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  channel: string;
  cohort: number;
  rolloutPercent: number;
  inRollout: boolean;
  updateAvailable: boolean;
  notes: string;
  installerUrl: string;
  canSelfReplace: boolean;
  checkedAt: number;
}

export interface UpdateProgressEvent {
  stage: string;
  doneChunks: number;
  totalChunks: number;
  downloadedBytes: number;
  reusedBytes: number;
  totalBytes: number;
  message: string;
}

export interface ClipboardItem {
  id: string;
  content: string;
  preview: string;
  charCount: number;
  pinned: boolean;
  createdAt: number;
}

export interface AudioState {
  volume: number;
  muted: boolean;
  available: boolean;
}

export interface WindowsAccountInfo {
  username: string;
  computerName: string;
  domain: string;
  osName: string;
  uptimeSecs: number;
}

export interface AiPet {
  id: string;
  name: string;
  roleTitle: string;
  personality: string;
  systemPrompt: string;
  greeting: string;
  svgMarkup: string;
  accentColor: string;
  isBuiltin: boolean;
  createdAt: number;
}

export interface AiPetGenerateRequest {
  prompt: string;
  artStyle?: string;
  accessories?: string[];
  refineNote?: string;
  previousSvg?: string;
  providerOverride?: AiProviderConfig | null;
}

export interface BridgeInfo {
  running: boolean;
  port: number | null;
  exePath: string;
  cliPath: string;
  mcpConfig: Record<string, any>;
}

export interface AiPetDraft {
  name: string;
  roleTitle: string;
  personality: string;
  systemPrompt: string;
  greeting: string;
  svgMarkup: string;
  accentColor: string;
}

export interface PetChatMessage {
  id: string;
  petId: string;
  role: "user" | "assistant" | string;
  content: string;
  createdAt: number;
}

export interface PetChatRequest {
  requestId: string;
  pet: AiPet;
  history: PetChatMessage[];
  message: string;
  liveContext: string;
  providerOverride?: AiProviderConfig | null;
}

export interface QuickMemo {
  id: string;
  content: string;
  tags: string[];
  pinned: boolean;
  color: "amber" | "sky" | "emerald" | "rose" | "violet" | string;
  createdAt: number;
  updatedAt: number;
}

export interface DevProject {
  id: string;
  name: string;
  path: string;
  cliTool: "agy" | "picoclaw" | "claude" | "codex" | "gemini" | string;
  notes: string;
  createdAt: number;
}

export interface DevProjectStatus {
  id: string;
  name: string;
  path: string;
  cliTool: string;
  exists: boolean;
  isGit: boolean;
  branch: string;
  dirtyCount: number;
  ahead: number;
  behind: number;
  lastCommit: string;
  lastCommitTime: string;
  techStack: string[];
  versionHint: string;
  recentCommits: string[];
}

export interface OrganizePlanItem {
  fileName: string;
  fromPath: string;
  toPath: string;
  category: string;
  sizeBytes: number;
}

export interface OrganizePreview {
  targetDir: string;
  strategy: string;
  totalFiles: number;
  totalBytes: number;
  items: OrganizePlanItem[];
  summaryByCategory: Record<string, number>;
}

export interface AgentActionLog {
  id: string;
  kind: string;
  summary: string;
  detail: string;
  canUndo: boolean;
  status: string;
  createdAt: number;
}

export interface ExternalCliToolInfo {
  id: string;
  name: string;
  installed: boolean;
  path: string;
  version: string;
  complianceNote: string;
  mcpSupported: boolean;
  mcpRegisterCmd: string;
}

export interface ExternalCliRunResult {
  toolId: string;
  commandPreview: string;
  cwd: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  elapsedMs: number;
}

export interface ToolCliEntry {
  id: string;
  name: string;
  command: string;
  resolvedPath: string;
  category: "dev" | "ops" | "media" | "files" | "system" | "custom" | string;
  description: string;
  installed: boolean;
  isCustom: boolean;
  defaultCwd: string;
  safetyLevel: "readonly" | "mutating" | string;
  enabled: boolean;
  createdAt: number;
}

export interface CliCardParam {
  name: string;
  label: string;
  placeholder: string;
  defaultValue: string;
  kind: "text" | "path" | "folder" | "select" | string;
  options: string[];
}

export interface CliCardAction {
  id: string;
  label: string;
  description: string;
  toolId: string;
  argsTemplate: string[];
  safety: "readonly" | "mutating" | string;
}

export interface CliToolCard {
  id: string;
  title: string;
  description: string;
  toolId: string;
  icon: string;
  accentColor: string;
  defaultCwd: string;
  params: CliCardParam[];
  actions: CliCardAction[];
  prompt: string;
  createdAt: number;
  updatedAt: number;
}

export interface CliToolRunResult {
  toolId: string;
  commandPreview: string;
  cwd: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  elapsedMs: number;
  timedOut: boolean;
}

export interface CliAutomationStep {
  id: string;
  label: string;
  toolId: string;
  args: string[];
  cwd: string;
  safety: "readonly" | "mutating" | string;
  continueOnError: boolean;
}

export interface CliAutomationRecipe {
  id: string;
  name: string;
  description: string;
  icon: string;
  defaultCwd: string;
  steps: CliAutomationStep[];
  lastRunAt: number | null;
  lastStatus: string;
  createdAt: number;
}

export interface CliAutomationStepResult {
  stepId: string;
  label: string;
  commandPreview: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  elapsedMs: number;
  ok: boolean;
}

export interface CliAutomationRunResult {
  recipeId: string;
  recipeName: string;
  allOk: boolean;
  totalElapsedMs: number;
  steps: CliAutomationStepResult[];
}
