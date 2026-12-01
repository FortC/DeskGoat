import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import type {
  AiCard,
  AiGeneratedDraft,
  AiGenerateRequest,
  AiPet,
  AiPetDraft,
  AiPetGenerateRequest,
  AppSettings,
  AppUnreadAlert,
  AudioState,
  BackupSnapshotInfo,
  CalendarEvent,
  ClipboardItem,
  DesktopEntry,
  DockItem,
  FenceItemLink,
  FullWorkspaceState,
  LayoutPreset,
  PetChatMessage,
  PetChatRequest,
  RunningWindowItem,
  SearchResultItem,
  SystemSpecialIcons,
  SystemTelemetry,
  SystemTrayApp,
  TodoItem,
  UpdateCheckResult,
  UpdateCohortInfo,
  WidgetRecord,
  WindowsAccountInfo,
} from "../types";

export const isTauri = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export function getWindowLabel(): string {
  if (!isTauri()) return "desktop";
  try {
    return getCurrentWindow().label;
  } catch {
    return "desktop";
  }
}

export function buildMediaUrl(localFilePath: string): string {
  return `http://dgmedia.localhost/?path=${encodeURIComponent(localFilePath)}`;
}

export const api = {
  getWorkspaceState: () => invoke<FullWorkspaceState>("get_workspace_state"),
  saveSettings: (settings: AppSettings) => invoke<void>("save_settings", { settings }),
  upsertWidget: (widget: WidgetRecord) => invoke<void>("upsert_widget", { widget }),
  deleteWidget: (id: string) => invoke<void>("delete_widget", { id }),
  saveFenceItems: (items: FenceItemLink[]) => invoke<void>("save_fence_items", { items }),
  scanDesktopItems: () => invoke<DesktopEntry[]>("scan_desktop_items"),
  scanFolderPortal: (dirPath: string) => invoke<DesktopEntry[]>("scan_folder_portal", { dirPath }),
  inspectSingleFile: (filePath: string) => invoke<DesktopEntry>("inspect_single_file", { filePath }),
  launchTarget: (target: string, runAsAdmin = false) =>
    invoke<void>("launch_target", { target, runAsAdmin }),
  activateOrLaunchDockApp: (
    target: string,
    appName?: string,
    hwndHint?: number | null,
    forceNew = false
  ) =>
    invoke<void>("activate_or_launch_dock_app", {
      target,
      appName: appName ?? null,
      hwndHint: hwndHint ?? null,
      forceNew,
    }),
  quitDeskgoat: () => invoke<void>("quit_deskgoat"),
  getBridgeInfo: () => invoke<import("../types").BridgeInfo>("get_bridge_info"),
  openSafeUrl: (url: string) => invoke<void>("open_safe_url", { url }),
  revealInExplorer: (path: string) => invoke<void>("reveal_in_explorer", { path }),
  upsertTodo: (todo: TodoItem) => invoke<void>("upsert_todo", { todo }),
  deleteTodo: (id: string) => invoke<void>("delete_todo", { id }),
  upsertCalendarEvent: (event: CalendarEvent) => invoke<void>("upsert_calendar_event", { event }),
  deleteCalendarEvent: (id: string) => invoke<void>("delete_calendar_event", { id }),
  saveDockItems: (items: DockItem[]) => invoke<void>("save_dock_items", { items }),
  upsertAiCard: (card: AiCard) => invoke<void>("upsert_ai_card", { card }),
  deleteAiCard: (id: string) => invoke<void>("delete_ai_card", { id }),
  setCardKv: (cardId: string, key: string, value: any) =>
    invoke<void>("set_card_kv", { cardId, key, value }),
  aiGenerateCard: (request: AiGenerateRequest) =>
    invoke<AiGeneratedDraft>("ai_generate_card", { request }),
  searchSpotlight: (query: string) => invoke<SearchResultItem[]>("search_spotlight", { query }),
  getSystemTelemetry: () => invoke<SystemTelemetry>("get_system_telemetry"),
  toggleSearchWindow: () => invoke<void>("toggle_search_window"),
  hideSearchWindow: () => invoke<void>("hide_search_window"),
  triggerDesktopAction: (action: string) => invoke<void>("trigger_desktop_action", { action }),
  createLocalSnapshot: (label?: string) =>
    invoke<BackupSnapshotInfo>("create_local_snapshot", { label: label ?? null }),
  listLocalSnapshots: () => invoke<BackupSnapshotInfo[]>("list_local_snapshots"),
  exportBackupToFile: (filePath: string) =>
    invoke<number>("export_backup_to_file", { filePath }),
  importBackupFromFile: (filePath: string) =>
    invoke<FullWorkspaceState>("import_backup_from_file", { filePath }),
  getDataDirectory: () => invoke<string>("get_data_directory"),
  setNativeDesktopIcons: (visible: boolean) =>
    invoke<boolean>("set_native_desktop_icons", { visible }),
  getWorkArea: () => invoke<[number, number, number, number]>("get_work_area"),
  upsertLayoutPreset: (preset: LayoutPreset) =>
    invoke<void>("upsert_layout_preset", { preset }),
  deleteLayoutPreset: (id: string) => invoke<void>("delete_layout_preset", { id }),
  replaceAllWidgets: (widgets: WidgetRecord[]) =>
    invoke<void>("replace_all_widgets", { widgets }),
  getSystemSpecialIcons: () => invoke<SystemSpecialIcons>("get_system_special_icons"),
  listSystemTrayApps: () => invoke<SystemTrayApp[]>("list_system_tray_apps"),
  activateSystemTrayApp: (pid: number, exePath: string) =>
    invoke<void>("activate_system_tray_app", { pid, exePath }),
  triggerWindowsSystemPanel: (
    panel: "tray" | "quick_settings" | "notifications" | "sound" | "network" | "this_pc" | "recycle_bin"
  ) => invoke<void>("trigger_windows_system_panel", { panel }),
  listRunningWindows: () => invoke<RunningWindowItem[]>("list_running_windows"),
  toggleRunningWindow: (hwnd: number, exePath?: string) =>
    invoke<void>("toggle_running_window", { hwnd, exePath: exePath ?? null }),
  minimizeRunningWindow: (hwnd: number) => invoke<void>("minimize_running_window", { hwnd }),
  closeRunningWindow: (hwnd: number) => invoke<void>("close_running_window", { hwnd }),
  getAudioState: () => invoke<AudioState>("get_audio_state"),
  setMasterVolume: (volume: number) => invoke<AudioState>("set_master_volume", { volume }),
  setMasterMute: (muted: boolean) => invoke<AudioState>("set_master_mute", { muted }),
  sendMediaKey: (action: "prev" | "play_pause" | "next") =>
    invoke<void>("send_media_key", { action }),
  runPowerAction: (
    action: "lock" | "sleep_display" | "taskmgr" | "settings" | "tray" | string
  ) => invoke<void>("run_power_action", { action }),
  openInTerminal: (dirPath: string) => invoke<void>("open_in_terminal", { dirPath }),
  listClipboardHistory: () => invoke<ClipboardItem[]>("list_clipboard_history"),
  copyClipboardText: (text: string) => invoke<void>("copy_clipboard_text", { text }),
  toggleClipboardPin: (id: string) => invoke<boolean>("toggle_clipboard_pin", { id }),
  deleteClipboardItem: (id: string) => invoke<void>("delete_clipboard_item", { id }),
  clearClipboardHistory: () => invoke<void>("clear_clipboard_history"),
  getStandbyState: () => invoke<boolean>("get_standby_state"),
  enterNativeWindowsMode: () => invoke<void>("enter_native_windows_mode"),
  restoreDeskgoatMode: () => invoke<void>("restore_deskgoat_mode"),
  toggleNativeWindowsMode: () => invoke<void>("toggle_native_windows_mode"),
  getWindowsAccountInfo: () => invoke<WindowsAccountInfo>("get_windows_account_info"),
  listAiPets: () => invoke<AiPet[]>("list_ai_pets"),
  upsertAiPet: (pet: AiPet) => invoke<void>("upsert_ai_pet", { pet }),
  deleteAiPet: (id: string) => invoke<void>("delete_ai_pet", { id }),
  listPetMessages: (petId: string) => invoke<PetChatMessage[]>("list_pet_messages", { petId }),
  savePetMessage: (message: PetChatMessage) => invoke<void>("save_pet_message", { message }),
  clearPetMessages: (petId: string) => invoke<void>("clear_pet_messages", { petId }),
  aiGeneratePet: (request: AiPetGenerateRequest) =>
    invoke<AiPetDraft>("ai_generate_pet", { request }),
  aiPetChat: (request: PetChatRequest) => invoke<string>("ai_pet_chat", { request }),
  listUnreadAlerts: () => invoke<AppUnreadAlert[]>("list_unread_alerts"),
  clearAppUnread: (appKey?: string | null, hwnd?: number | null) =>
    invoke<void>("clear_app_unread", { appKey: appKey ?? null, hwnd: hwnd ?? null }),
  clearAllUnreadAlerts: () => invoke<void>("clear_all_unread_alerts"),
  triggerDemoUnreadAlert: (
    appName: string,
    appKey: string,
    exePath: string,
    hwnd: number,
    count: number
  ) => invoke<void>("trigger_demo_unread_alert", { appName, appKey, exePath, hwnd, count }),
  getUpdateCohort: () => invoke<UpdateCohortInfo>("get_update_cohort"),
  checkForUpdates: (channel?: string | null) =>
    invoke<UpdateCheckResult>("check_for_updates", { channel: channel ?? null }),
  downloadAndApplyUpdate: (channel?: string | null) =>
    invoke<string>("download_and_apply_update", { channel: channel ?? null }),

  pickFile: async (options: {
    title?: string;
    directory?: boolean;
    filters?: { name: string; extensions: string[] }[];
  }): Promise<string | null> => {
    if (!isTauri()) return null;
    const res = await openDialog({
      title: options.title,
      directory: options.directory ?? false,
      multiple: false,
      filters: options.filters,
    });
    return typeof res === "string" ? res : null;
  },

  pickSaveFile: async (options: {
    title?: string;
    defaultPath?: string;
    filters?: { name: string; extensions: string[] }[];
  }): Promise<string | null> => {
    if (!isTauri()) return null;
    const res = await saveDialog({
      title: options.title,
      defaultPath: options.defaultPath,
      filters: options.filters,
    });
    return typeof res === "string" ? res : null;
  },

  onEvent: <T,>(event: string, cb: (payload: T) => void): Promise<UnlistenFn> => {
    if (!isTauri()) return Promise.resolve(() => {});
    return listen<T>(event, (e) => cb(e.payload));
  },

  setDockMenuExpanded: (expanded: boolean) =>
    isTauri() ? invoke<void>("set_dock_menu_expanded", { expanded }) : Promise.resolve(),

  // Quick Memos (随心记)
  listMemos: () => invoke<import("../types").QuickMemo[]>("list_memos"),
  upsertMemo: (memo: import("../types").QuickMemo) => invoke<void>("upsert_memo", { memo }),
  deleteMemo: (id: string) => invoke<void>("delete_memo", { id }),

  // Dev Projects & PicoClaw Operations
  listDevProjects: () => invoke<import("../types").DevProject[]>("list_dev_projects"),
  upsertDevProject: (project: import("../types").DevProject) =>
    invoke<void>("upsert_dev_project", { project }),
  deleteDevProject: (id: string) => invoke<void>("delete_dev_project", { id }),
  inspectDevProjects: () => invoke<import("../types").DevProjectStatus[]>("inspect_dev_projects"),
  previewOrganizeFolder: (dirPath: string, strategy: "by_type" | "by_date") =>
    invoke<import("../types").OrganizePreview>("preview_organize_folder", { dirPath, strategy }),
  applyOrganizeFolder: (targetDir: string, items: import("../types").OrganizePlanItem[]) =>
    invoke<import("../types").AgentActionLog>("apply_organize_folder", { targetDir, items }),
  undoAgentAction: (logId: string) => invoke<string>("undo_agent_action", { logId }),
  runProjectOps: (op: string, projectPath?: string) =>
    invoke<import("../types").AgentActionLog>("run_project_ops", { op, projectPath: projectPath ?? null }),
  listAgentLogs: (limit = 20) => invoke<import("../types").AgentActionLog[]>("list_agent_logs", { limit }),

  // Compliant External AI CLI & MCP Integration
  detectExternalCliTools: () =>
    invoke<import("../types").ExternalCliToolInfo[]>("detect_external_cli_tools"),
  runExternalCliPrompt: (toolId: string, projectDir: string, prompt: string) =>
    invoke<import("../types").ExternalCliRunResult>("run_external_cli_prompt", {
      toolId,
      projectDir,
      prompt,
    }),
  launchExternalCliTerminal: (toolId: string, projectDir: string) =>
    invoke<string>("launch_external_cli_terminal", { toolId, projectDir }),
  registerDeskgoatMcpInAgy: () => invoke<string>("register_deskgoat_mcp_in_agy"),

  // Extensible Utility Tool CLIs, Zero-Iframe CLI Tool Cards & PicoClaw Automations
  listToolClis: () => invoke<import("../types").ToolCliEntry[]>("list_tool_clis"),
  upsertCustomToolCli: (entry: import("../types").ToolCliEntry) =>
    invoke<import("../types").ToolCliEntry>("upsert_custom_tool_cli", { entry }),
  deleteCustomToolCli: (id: string) => invoke<void>("delete_custom_tool_cli", { id }),
  runToolCliAction: (
    toolId: string,
    argsTemplate: string[],
    paramValues?: Record<string, string>,
    cwd?: string | null,
    timeoutSecs?: number
  ) =>
    invoke<import("../types").CliToolRunResult>("run_tool_cli_action", {
      toolId,
      argsTemplate,
      paramValues: paramValues ?? null,
      cwd: cwd ?? null,
      timeoutSecs: timeoutSecs ?? null,
    }),
  listCliToolCards: () => invoke<import("../types").CliToolCard[]>("list_cli_tool_cards"),
  upsertCliToolCard: (card: import("../types").CliToolCard) =>
    invoke<import("../types").CliToolCard>("upsert_cli_tool_card", { card }),
  deleteCliToolCard: (id: string) => invoke<void>("delete_cli_tool_card", { id }),
  generateCliToolCard: (prompt: string, saveImmediately = true) =>
    invoke<import("../types").CliToolCard>("generate_cli_tool_card", {
      prompt,
      saveImmediately,
    }),
  listCliAutomations: () =>
    invoke<import("../types").CliAutomationRecipe[]>("list_cli_automations"),
  upsertCliAutomation: (recipe: import("../types").CliAutomationRecipe) =>
    invoke<import("../types").CliAutomationRecipe>("upsert_cli_automation", { recipe }),
  deleteCliAutomation: (id: string) => invoke<void>("delete_cli_automation", { id }),
  runCliAutomation: (recipeId: string, cwdOverride?: string | null) =>
    invoke<import("../types").CliAutomationRunResult>("run_cli_automation", {
      recipeId,
      cwdOverride: cwdOverride ?? null,
    }),
  trimAppMemory: () => invoke<boolean>("trim_app_memory"),
};
