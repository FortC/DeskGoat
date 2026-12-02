import { create } from "zustand";
import { api, isTauri } from "../lib/tauri";
import { FLAGSHIP_AI_CARDS } from "../lib/cardPresets";
import { BUILTIN_AI_PETS } from "../lib/petPresets";
import { formatDateKey } from "../lib/lunar";
import type {
  AiCard,
  AiPet,
  AppSettings,
  CalendarEvent,
  CliAutomationRecipe,
  CliToolCard,
  DesktopEntry,
  DevProject,
  DockItem,
  FenceItemLink,
  FullWorkspaceState,
  LayoutPreset,
  QuickMemo,
  SystemTelemetry,
  TodoItem,
  ToolCliEntry,
  WidgetRecord,
} from "../types";

export const CATEGORY_DEFINITIONS: Record<string, { title: string; accent: string }> = {
  apps: { title: "常用软件", accent: "#007AFF" },
  dev: { title: "开发工具", accent: "#5856D6" },
  docs: { title: "办公文档", accent: "#34C759" },
  media: { title: "影音设计", accent: "#FF9500" },
  folders: { title: "文件夹与归档", accent: "#5AC8FA" },
  web: { title: "快捷与网页", accent: "#8E8E93" },
};

const DEFAULT_SETTINGS: AppSettings = {
  desktopMode: "desktop",
  taskbarMode: "block",
  hideNativeIcons: false,
  snapToGrid: true,
  gridSize: 12,
  layoutLocked: false,
  autoStart: false,
  dockVisible: true,
  dockPosition: "bottom",
  dockAutoHide: true,
  searchShortcut: "Alt+Space",
  autoBackup: true,
  glassBlur: 16,
  accentColor: "#007AFF",
  showTopBar: true,
  themeStyle: "macos-light",
  glassOpacity: 0.78,
  glassSaturation: 165,
  widgetRadius: 18,
  depthFocus: true,
  specularGlow: true,
  frostedGrain: true,
  elevationDepth: 1.0,
  autoThemeSchedule: false,
  petEnabled: true,
  activePetId: "pet-goaty",
  petX: -1,
  petY: -1,
  petScale: 1.0,
  dockScale: 1.12,
  lowSpecMode: false,
  dockMaxRunning: 10,
  picoclawPath: "",
  updateChannel: "stable",
  autoCheckUpdates: true,
  performanceMode: "balanced",
  telemetryIntervalMs: 2500,
  autoMemoryTrim: true,
  enableAnimations: true,
  dockMagnify: true,
  dockShowTelemetry: true,
  dockHideDelayMs: 360,
  imBannerEnabled: true,
  imBannerDurationSec: 6,
  imBadgeBounce: true,
  desktopDoubleClickAction: "none",
  cliConfirmMutating: true,
  defaultCliAgent: "auto",
  wallpaper: {
    mode: "preset",
    presetId: "macos-yosemite",
    filePath: null,
    fit: "cover",
    dim: 0.0,
    blur: 0,
    volume: 0,
    playbackRate: 1.0,
    autoPauseFullscreen: true,
    autoPauseBattery: true,
  },
  ai: {
    provider: "deepseek",
    baseUrl: "https://api.deepseek.com/v1",
    apiKey: "",
    model: "deepseek-chat",
    temperature: 0.75,
  },
};

export type ActiveModal =
  | null
  | "ai_studio"
  | "wallpaper"
  | "settings"
  | "create_box"
  | "dock_manager"
  | "pet_studio"
  | "picoclaw_hub"
  | "quick_guide";

export type PetChatTab = "chat" | "ops" | "memo";

export type SettingsInitialTab =
  | "optics"
  | "performance"
  | "layouts"
  | "desktop"
  | "ai"
  | "backup"
  | "about";

interface DeskStore {
  initialized: boolean;
  settings: AppSettings;
  widgets: WidgetRecord[];
  fenceItems: FenceItemLink[];
  desktopEntries: DesktopEntry[];
  todos: TodoItem[];
  calendarEvents: CalendarEvent[];
  dockItems: DockItem[];
  aiCards: AiCard[];
  aiPets: AiPet[];
  memos: QuickMemo[];
  devProjects: DevProject[];
  cliToolCards: CliToolCard[];
  cliAutomations: CliAutomationRecipe[];
  toolClis: ToolCliEntry[];
  cardKv: Record<string, Record<string, any>>;
  layoutPresets: LayoutPreset[];
  telemetry: SystemTelemetry;
  mediaPaused: boolean;
  pauseReason: string | null;
  activeModal: ActiveModal;
  settingsInitialTab: SettingsInitialTab;
  editingCardId: string | null;
  petChatOpen: boolean;
  petChatTab: PetChatTab;
  toast: string | null;

  hydrate: () => Promise<void>;
  refreshDesktopEntries: () => Promise<void>;
  autoOrganizeDesktop: () => Promise<void>;

  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  updateWallpaper: (patch: Partial<AppSettings["wallpaper"]>) => Promise<void>;
  updateAiConfig: (patch: Partial<AppSettings["ai"]>) => Promise<void>;

  addWidget: (widget: WidgetRecord) => Promise<void>;
  updateWidget: (id: string, patch: Partial<WidgetRecord>) => Promise<void>;
  removeWidget: (id: string) => Promise<void>;
  bringToFront: (id: string) => Promise<void>;

  addFenceItem: (item: FenceItemLink) => Promise<void>;
  moveFenceItem: (itemId: string, targetWidgetId: string) => Promise<void>;
  removeFenceItem: (itemId: string) => Promise<void>;
  sortFenceItems: (widgetId: string, by: "name" | "type") => Promise<void>;

  addTodo: (title: string, priority?: string, dueDate?: string | null, tag?: string) => Promise<void>;
  toggleTodo: (id: string) => Promise<void>;
  deleteTodo: (id: string) => Promise<void>;
  clearDoneTodos: () => Promise<void>;

  addCalendarEvent: (ev: Omit<CalendarEvent, "id">) => Promise<void>;
  deleteCalendarEvent: (id: string) => Promise<void>;

  pinToDock: (item: Omit<DockItem, "id" | "sortOrder">) => Promise<void>;
  removeDockItem: (id: string) => Promise<void>;
  setDockItems: (items: DockItem[]) => Promise<void>;

  saveAiCard: (card: AiCard, placeOnDesktop?: boolean) => Promise<void>;
  deleteAiCard: (id: string) => Promise<void>;
  placeAiCardOnDesktop: (card: AiCard) => Promise<void>;
  setCardKv: (cardId: string, key: string, value: any) => Promise<void>;

  saveAiPet: (pet: AiPet, activate?: boolean) => Promise<void>;
  deleteAiPet: (id: string) => Promise<void>;
  setActivePet: (id: string) => Promise<void>;
  setPetChatOpen: (open: boolean, tab?: PetChatTab) => void;

  addMemo: (content: string, color?: QuickMemo["color"]) => Promise<QuickMemo | null>;
  updateMemo: (id: string, patch: Partial<QuickMemo>) => Promise<void>;
  deleteMemo: (id: string) => Promise<void>;
  placeMemoWidgetOnDesktop: () => Promise<void>;

  addDevProject: (name: string, path: string, cliTool?: string, notes?: string) => Promise<void>;
  deleteDevProject: (id: string) => Promise<void>;

  refreshToolCliWorkspace: () => Promise<void>;
  saveCliToolCard: (card: CliToolCard, placeOnDesktop?: boolean) => Promise<CliToolCard>;
  deleteCliToolCard: (id: string) => Promise<void>;
  placeCliToolCardOnDesktop: (card: CliToolCard) => Promise<void>;
  generateCliToolCardFromPrompt: (prompt: string, placeOnDesktop?: boolean) => Promise<CliToolCard | null>;
  saveCliAutomation: (recipe: CliAutomationRecipe) => Promise<void>;
  deleteCliAutomation: (id: string) => Promise<void>;

  saveLayoutPreset: (name: string, description?: string) => Promise<void>;
  applyLayoutPreset: (id: string) => Promise<void>;
  deleteLayoutPreset: (id: string) => Promise<void>;
  applyBuiltinLayout: (mode: "bento" | "minimal" | "productivity" | "compact") => Promise<void>;

  setTelemetry: (t: SystemTelemetry) => void;
  setMediaPaused: (paused: boolean, reason: string | null) => void;
  openModal: (modal: ActiveModal, editingCardId?: string | null, settingsTab?: SettingsInitialTab) => void;
  showToast: (msg: string) => void;
  applyFullState: (full: FullWorkspaceState) => void;
}

const uid = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useDeskStore = create<DeskStore>((set, get) => ({
  initialized: false,
  settings: DEFAULT_SETTINGS,
  widgets: [],
  fenceItems: [],
  desktopEntries: [],
  todos: [],
  calendarEvents: [],
  dockItems: [],
  aiCards: FLAGSHIP_AI_CARDS,
  aiPets: BUILTIN_AI_PETS,
  memos: [],
  devProjects: [],
  cliToolCards: [],
  cliAutomations: [],
  toolClis: [],
  cardKv: {},
  layoutPresets: [],
  telemetry: {
    cpuUsage: 0,
    memoryUsedGb: 0,
    memoryTotalGb: 16,
    memoryPercent: 0,
    netRxKbps: 0,
    netTxKbps: 0,
    diskUsedPercent: 0,
    batteryPercent: null,
    onBattery: false,
    mediaPaused: false,
    pauseReason: null,
    appMemoryMb: 0,
    uptimeSecs: 0,
  },
  mediaPaused: false,
  pauseReason: null,
  activeModal: null,
  settingsInitialTab: "optics",
  editingCardId: null,
  petChatOpen: false,
  petChatTab: "chat",
  toast: null,

  showToast: (msg: string) => {
    set({ toast: msg });
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => set({ toast: null }), 2800);
  },

  openModal: (modal, editingCardId = null, settingsTab = "optics") =>
    set({ activeModal: modal, editingCardId, settingsInitialTab: settingsTab }),

  setPetChatOpen: (open, tab) =>
    set((s) => ({ petChatOpen: open, petChatTab: tab ?? s.petChatTab })),

  addMemo: async (content, color = "amber") => {
    const trimmed = content.trim();
    if (!trimmed) return null;
    const tags = Array.from(
      new Set(
        trimmed
          .split(/\s+/)
          .filter((w) => w.startsWith("#") && w.length > 1)
          .map((w) => w.slice(1).trim())
      )
    );
    const now = Math.floor(Date.now() / 1000);
    const memo: QuickMemo = {
      id: uid(),
      content: trimmed,
      tags,
      pinned: false,
      color,
      createdAt: now,
      updatedAt: now,
    };
    set({ memos: [memo, ...get().memos] });
    if (isTauri()) await api.upsertMemo(memo);
    get().showToast("已保存到随心记");
    return memo;
  },

  updateMemo: async (id, patch) => {
    const existing = get().memos.find((m) => m.id === id);
    if (!existing) return;
    const nextContent = patch.content !== undefined ? patch.content : existing.content;
    const tags =
      patch.tags !== undefined
        ? patch.tags
        : Array.from(
            new Set(
              nextContent
                .split(/\s+/)
                .filter((w) => w.startsWith("#") && w.length > 1)
                .map((w) => w.slice(1).trim())
            )
          );
    const updated: QuickMemo = {
      ...existing,
      ...patch,
      tags,
      updatedAt: Math.floor(Date.now() / 1000),
    };
    const next = get()
      .memos.map((m) => (m.id === id ? updated : m))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
    set({ memos: next });
    if (isTauri()) await api.upsertMemo(updated);
  },

  deleteMemo: async (id) => {
    set({ memos: get().memos.filter((m) => m.id !== id) });
    if (isTauri()) await api.deleteMemo(id);
  },

  placeMemoWidgetOnDesktop: async () => {
    const existing = get().widgets.find((w) => w.widgetType === "memo");
    if (existing) {
      await get().updateWidget(existing.id, { visible: true, collapsed: false });
      await get().bringToFront(existing.id);
      return;
    }
    const vw = Math.max(1024, window.innerWidth || 1280);
    await get().addWidget({
      id: "widget-memo-main",
      widgetType: "memo",
      title: "随心记",
      x: Math.max(24, Math.round(vw / 2 - 175)),
      y: 56,
      w: 350,
      h: 300,
      zIndex: 12,
      collapsed: false,
      locked: false,
      visible: true,
      config: { accent: "#FF9500" },
    });
    get().showToast("已将「随心记」组件添加到桌面");
  },

  addDevProject: async (name, path, cliTool = "agy", notes = "") => {
    const cleanPath = path.trim();
    if (!cleanPath) return;
    const defaultName = cleanPath.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || "未命名项目";
    const proj: DevProject = {
      id: uid(),
      name: name.trim() || defaultName,
      path: cleanPath,
      cliTool,
      notes: notes.trim(),
      createdAt: Math.floor(Date.now() / 1000),
    };
    const existing = get().devProjects.filter(
      (p) => p.path.toLowerCase() !== cleanPath.toLowerCase()
    );
    set({ devProjects: [proj, ...existing] });
    if (isTauri()) await api.upsertDevProject(proj);
    get().showToast(`已登记开发项目「${proj.name}」`);
  },

  deleteDevProject: async (id) => {
    set({ devProjects: get().devProjects.filter((p) => p.id !== id) });
    if (isTauri()) await api.deleteDevProject(id);
  },

  refreshToolCliWorkspace: async () => {
    if (!isTauri()) return;
    const [tools, cards, autos] = await Promise.all([
      api.listToolClis().catch(() => []),
      api.listCliToolCards().catch(() => []),
      api.listCliAutomations().catch(() => []),
    ]);
    set({ toolClis: tools, cliToolCards: cards, cliAutomations: autos });
  },

  saveCliToolCard: async (card, placeOnDesktop = false) => {
    const saved = isTauri() ? await api.upsertCliToolCard(card) : card;
    const next = [saved, ...get().cliToolCards.filter((c) => c.id !== saved.id)];
    set({ cliToolCards: next });
    if (placeOnDesktop) {
      await get().placeCliToolCardOnDesktop(saved);
    }
    return saved;
  },

  deleteCliToolCard: async (id) => {
    set({ cliToolCards: get().cliToolCards.filter((c) => c.id !== id) });
    if (isTauri()) await api.deleteCliToolCard(id);
    // Also remove any desktop widgets bound to this CLI card
    const bound = get().widgets.filter(
      (w) => w.widgetType === "cli_tool_card" && w.config?.cliCardId === id
    );
    for (const w of bound) {
      await get().removeWidget(w.id);
    }
  },

  placeCliToolCardOnDesktop: async (card) => {
    const existing = get().widgets.find(
      (w) => w.widgetType === "cli_tool_card" && w.config?.cliCardId === card.id
    );
    if (existing) {
      await get().updateWidget(existing.id, { visible: true, collapsed: false, title: card.title });
      await get().bringToFront(existing.id);
      return;
    }
    const vw = Math.max(1024, window.innerWidth || 1280);
    const maxZ = get().widgets.reduce((m, w) => Math.max(m, w.zIndex), 1);
    const offset = (get().widgets.filter((w) => w.widgetType === "cli_tool_card").length % 4) * 26;
    await get().addWidget({
      id: `w-clicard-${uid().slice(0, 8)}`,
      widgetType: "cli_tool_card",
      title: card.title,
      x: Math.max(24, Math.round(vw / 2 - 190 + offset)),
      y: 66 + offset,
      w: 380,
      h: 290,
      zIndex: maxZ + 1,
      collapsed: false,
      locked: false,
      visible: true,
      config: { cliCardId: card.id, accent: card.accentColor || "#007AFF" },
    });
    get().showToast(`已将 CLI 工具卡片「${card.title}」放到桌面`);
  },

  generateCliToolCardFromPrompt: async (prompt, placeOnDesktop = true) => {
    const q = prompt.trim();
    if (!q || !isTauri()) return null;
    const card = await api.generateCliToolCard(q, true);
    const next = [card, ...get().cliToolCards.filter((c) => c.id !== card.id)];
    set({ cliToolCards: next });
    if (placeOnDesktop) {
      await get().placeCliToolCardOnDesktop(card);
    }
    return card;
  },

  saveCliAutomation: async (recipe) => {
    const saved = isTauri() ? await api.upsertCliAutomation(recipe) : recipe;
    const next = [saved, ...get().cliAutomations.filter((r) => r.id !== saved.id)];
    set({ cliAutomations: next });
    get().showToast(`已保存小龙虾自动化流程「${saved.name}」`);
  },

  deleteCliAutomation: async (id) => {
    set({ cliAutomations: get().cliAutomations.filter((r) => r.id !== id) });
    if (isTauri()) await api.deleteCliAutomation(id);
  },

  saveAiPet: async (pet, activate = true) => {
    const existing = get().aiPets.filter((p) => p.id !== pet.id);
    const next = [...existing, pet];
    set({ aiPets: next });
    if (isTauri()) await api.upsertAiPet(pet);
    if (activate) {
      await get().updateSettings({ activePetId: pet.id, petEnabled: true });
    }
  },

  deleteAiPet: async (id) => {
    const target = get().aiPets.find((p) => p.id === id);
    if (!target || target.isBuiltin) return;
    const next = get().aiPets.filter((p) => p.id !== id);
    set({ aiPets: next });
    if (isTauri()) await api.deleteAiPet(id);
    if (get().settings.activePetId === id) {
      await get().updateSettings({ activePetId: BUILTIN_AI_PETS[0].id });
    }
    get().showToast(`已删除自定义桌宠「${target.name}」`);
  },

  setActivePet: async (id) => {
    await get().updateSettings({ activePetId: id, petEnabled: true });
  },

  applyFullState: (full) => {
    const customPets = (full.aiPets ?? []).filter(
      (p) => !BUILTIN_AI_PETS.some((b) => b.id === p.id)
    );
    set({
      settings: { ...DEFAULT_SETTINGS, ...full.settings },
      widgets: full.widgets,
      fenceItems: full.fenceItems,
      todos: full.todos,
      calendarEvents: full.calendarEvents,
      dockItems: full.dockItems,
      aiCards: full.aiCards.length > 0 ? full.aiCards : FLAGSHIP_AI_CARDS,
      aiPets: [...BUILTIN_AI_PETS, ...customPets],
      memos: full.memos ?? [],
      devProjects: full.devProjects ?? [],
      cliToolCards: full.cliToolCards ?? get().cliToolCards,
      cliAutomations: full.cliAutomations ?? get().cliAutomations,
      cardKv: full.cardKv ?? {},
      layoutPresets: full.layoutPresets ?? [],
    });
  },

  hydrate: async () => {
    if (!isTauri()) {
      // Browser standalone preview seed
      const today = formatDateKey(new Date());
      set({
        initialized: true,
        aiCards: FLAGSHIP_AI_CARDS,
        widgets: [
          {
            id: "w-fence-apps",
            widgetType: "fence",
            title: "常用软件",
            x: 28,
            y: 56,
            w: 360,
            h: 270,
            zIndex: 2,
            collapsed: false,
            locked: false,
            visible: true,
            config: { category: "apps", accent: "#38bdf8", iconSize: "md", opacity: 0.62 },
          },
          {
            id: "w-todo",
            widgetType: "todo",
            title: "待办与已办",
            x: 1020,
            y: 56,
            w: 330,
            h: 340,
            zIndex: 3,
            collapsed: false,
            locked: false,
            visible: true,
            config: { accent: "#34d399" },
          },
          {
            id: "w-calendar",
            widgetType: "calendar",
            title: "日历与日程",
            x: 1020,
            y: 412,
            w: 330,
            h: 350,
            zIndex: 4,
            collapsed: false,
            locked: false,
            visible: true,
            config: { accent: "#38bdf8" },
          },
          {
            id: "w-card-tele",
            widgetType: "ai_card",
            title: "Bento 极客性能仪表盘",
            x: 410,
            y: 56,
            w: 360,
            h: 215,
            zIndex: 5,
            collapsed: false,
            locked: false,
            visible: true,
            config: { cardId: "preset-bento-telemetry" },
          },
          {
            id: "w-card-chrono",
            widgetType: "ai_card",
            title: "液态数字时钟 · 时光进度",
            x: 410,
            y: 288,
            w: 360,
            h: 205,
            zIndex: 6,
            collapsed: false,
            locked: false,
            visible: true,
            config: { cardId: "preset-liquid-chrono" },
          },
        ],
        todos: [
          {
            id: "demo-1",
            title: "体验 Alt+Space 全局快速搜索",
            note: "",
            done: false,
            priority: "high",
            dueDate: today,
            tag: "上手",
            createdAt: Date.now(),
            completedAt: null,
          },
          {
            id: "demo-2",
            title: "在 AI 卡片工坊定制我的第一张高颜值桌面卡片",
            note: "",
            done: false,
            priority: "medium",
            dueDate: today,
            tag: "AI",
            createdAt: Date.now(),
            completedAt: null,
          },
        ],
      });
      return;
    }

    const [full, entries, telemetry] = await Promise.all([
      api.getWorkspaceState(),
      api.scanDesktopItems(),
      api.getSystemTelemetry(),
    ]);

    // First launch bootstrap: seed flagship AI cards, welcome todos, smart categorized fences, and dock shortcuts!
    let aiCards = full.aiCards;
    if (aiCards.length === 0) {
      aiCards = FLAGSHIP_AI_CARDS;
      for (const c of aiCards) {
        await api.upsertAiCard(c);
      }
    }

    let widgets = full.widgets;
    let fenceItems = full.fenceItems;
    let todos = full.todos;
    let dockItems = full.dockItems;

    if (widgets.length === 0) {
      // Exact viewport-aware symmetrical 3-column Bento layout with safe top/Dock margins!
      const vw = Math.max(1024, window.innerWidth || 1280);
      const vh = Math.max(620, window.innerHeight || 752);
      const padX = 20;
      const gap = 14;
      const topY = 48;
      const dockSafe = 82; // Open breathing sanctuary for the floating macOS Dock
      const availH = Math.max(500, vh - topY - dockSafe);

      const leftW = Math.min(372, Math.max(296, Math.floor((vw - padX * 2 - gap * 2) * 0.305)));
      const rightW = Math.min(346, Math.max(296, Math.floor((vw - padX * 2 - gap * 2) * 0.285)));
      const midW = Math.min(440, Math.max(320, vw - padX * 2 - gap * 2 - leftW - rightW));
      const midX = Math.round(padX + leftW + (vw - padX * 2 - leftW - rightW - midW) / 2);
      const rightX = vw - padX - rightW;

      // Group ALL real desktop entries into clean starter fences (sort largest categories first!)
      const buckets: Record<string, DesktopEntry[]> = {};
      for (const entry of entries) {
        const cat = CATEGORY_DEFINITIONS[entry.category] ? entry.category : "apps";
        if (!buckets[cat]) buckets[cat] = [];
        buckets[cat].push(entry);
      }

      const sortedCats = Object.keys(buckets).sort(
        (a, b) => (buckets[b]?.length ?? 0) - (buckets[a]?.length ?? 0)
      );
      if (sortedCats.length === 0) sortedCats.push("apps");

      let z = 1;
      const leftH = Math.floor((availH - gap) / 2);

      // Left column: top 2 largest categories fit symmetrically [topY .. topY + availH]
      sortedCats.slice(0, 2).forEach((cat, idx) => {
        const meta = CATEGORY_DEFINITIONS[cat] ?? { title: "常用软件", accent: "#007AFF" };
        const wId = `fence-${cat}`;
        widgets.push({
          id: wId,
          widgetType: "fence",
          title: meta.title,
          x: padX,
          y: topY + idx * (leftH + gap),
          w: leftW,
          h: leftH,
          zIndex: z++,
          collapsed: false,
          locked: false,
          visible: true,
          config: { category: cat, accent: meta.accent, iconSize: "md" },
        });
        (buckets[cat] ?? []).forEach((e, i) => {
          fenceItems.push({
            id: uid(),
            widgetId: wId,
            name: e.name,
            target: e.path,
            itemType: e.entryType || "file",
            category: cat,
            iconUrl: e.iconUrl,
            sortOrder: i,
          });
        });
      });

      // Center column: 2 flagship Apple Liquid Glass AI DIY Cards + optional 3rd fence below!
      const extraCats = sortedCats.slice(2);
      const card1H = extraCats.length > 0 ? Math.min(204, Math.floor(availH * 0.34)) : Math.floor((availH - gap) * 0.5);
      const card2H = extraCats.length > 0 ? Math.min(190, Math.floor(availH * 0.32)) : availH - gap - card1H;

      widgets.push({
        id: "widget-card-telemetry",
        widgetType: "ai_card",
        title: "Bento 极客性能仪表盘",
        x: midX,
        y: topY,
        w: midW,
        h: card1H,
        zIndex: z++,
        collapsed: false,
        locked: false,
        visible: true,
        config: { cardId: "preset-bento-telemetry" },
      });

      widgets.push({
        id: "widget-card-chrono",
        widgetType: "ai_card",
        title: "液态数字时钟 · 时光进度",
        x: midX,
        y: topY + card1H + gap,
        w: midW,
        h: card2H,
        zIndex: z++,
        collapsed: false,
        locked: false,
        visible: true,
        config: { cardId: "preset-liquid-chrono" },
      });

      if (extraCats.length > 0) {
        const thirdY = topY + card1H + gap + card2H + gap;
        const thirdH = Math.max(150, topY + availH - thirdY);
        const primaryExtra = extraCats[0];
        const meta =
          extraCats.length === 1
            ? CATEGORY_DEFINITIONS[primaryExtra] ?? { title: "更多文件", accent: "#5856D6" }
            : { title: "开发与影音资料", accent: "#5856D6" };
        const wId = `fence-${primaryExtra}`;
        widgets.push({
          id: wId,
          widgetType: "fence",
          title: meta.title,
          x: midX,
          y: thirdY,
          w: midW,
          h: thirdH,
          zIndex: z++,
          collapsed: false,
          locked: false,
          visible: true,
          config: { category: primaryExtra, accent: meta.accent, iconSize: "sm" },
        });
        let order = 0;
        for (const cat of extraCats) {
          for (const e of buckets[cat] ?? []) {
            fenceItems.push({
              id: uid(),
              widgetId: wId,
              name: e.name,
              target: e.path,
              itemType: e.entryType || "file",
              category: cat,
              iconUrl: e.iconUrl,
              sortOrder: order++,
            });
          }
        }
      }

      // Right column: Reminders (Todo) + Offline Lunar Calendar aligned seamlessly to topY + availH
      const todoH = Math.floor((availH - gap) * 0.41);
      const calH = availH - gap - todoH;

      widgets.push({
        id: "widget-todo-main",
        widgetType: "todo",
        title: "提醒与待办",
        x: rightX,
        y: topY,
        w: rightW,
        h: todoH,
        zIndex: z++,
        collapsed: false,
        locked: false,
        visible: true,
        config: { accent: "#34d399" },
      });

      widgets.push({
        id: "widget-calendar-main",
        widgetType: "calendar",
        title: "日历与日程",
        x: rightX,
        y: topY + todoH + gap,
        w: rightW,
        h: calH,
        zIndex: z++,
        collapsed: false,
        locked: false,
        visible: true,
        config: { accent: "#60a5fa" },
      });

      for (const w of widgets) {
        await api.upsertWidget(w);
      }
      if (fenceItems.length > 0) {
        await api.saveFenceItems(fenceItems);
      }
    }

    if (todos.length === 0) {
      const today = formatDateKey(new Date());
      const starterTodos: TodoItem[] = [
        {
          id: uid(),
          title: "按 Alt + Space 体验毫秒级全局快速搜索与计算器",
          note: "支持搜索应用、文件、输入 = 运算、输入 todo 快速添加",
          done: false,
          priority: "high",
          dueDate: today,
          tag: "指南",
          createdAt: Math.floor(Date.now() / 1000),
          completedAt: null,
        },
        {
          id: uid(),
          title: "打开「AI 卡片工坊」生成一张你的专属高设计感桌面卡片",
          note: "支持 DeepSeek / 通义千问 / OpenAI / 本地 Ollama",
          done: false,
          priority: "medium",
          dueDate: today,
          tag: "AI",
          createdAt: Math.floor(Date.now() / 1000) - 10,
          completedAt: null,
        },
        {
          id: uid(),
          title: "在壁纸中心尝试导入低占用视频壁纸（全屏自动暂停）",
          note: "",
          done: false,
          priority: "low",
          dueDate: null,
          tag: "美化",
          createdAt: Math.floor(Date.now() / 1000) - 20,
          completedAt: null,
        },
      ];
      for (const t of starterTodos) {
        await api.upsertTodo(t);
      }
      todos = starterTodos;
    }

    if (dockItems.length === 0 && entries.length > 0) {
      const pinnedApps: DockItem[] = entries
        .filter((e) => !e.isDir && (e.ext === "lnk" || e.ext === "exe"))
        .slice(0, 10)
        .map((e, idx) => ({
          id: uid(),
          name: e.name,
          target: e.path,
          itemType: "app",
          iconUrl: e.iconUrl,
          badgeColor: null,
          sortOrder: idx,
        }));
      if (pinnedApps.length > 0) {
        await api.saveDockItems(pinnedApps);
        dockItems = pinnedApps;
      }
    }

    const customPets = (full.aiPets ?? []).filter(
      (p) => !BUILTIN_AI_PETS.some((b) => b.id === p.id)
    );
    const [cliCards, cliAutos] = await Promise.all([
      api.listCliToolCards().catch(() => []),
      api.listCliAutomations().catch(() => []),
    ]);
    set({
      initialized: true,
      settings: { ...DEFAULT_SETTINGS, ...full.settings },
      widgets,
      fenceItems,
      desktopEntries: entries,
      todos,
      calendarEvents: full.calendarEvents,
      dockItems,
      aiCards,
      aiPets: [...BUILTIN_AI_PETS, ...customPets],
      cliToolCards: cliCards,
      cliAutomations: cliAutos,
      memos: full.memos ?? [],
      devProjects: full.devProjects ?? [],
      cardKv: full.cardKv ?? {},
      layoutPresets: full.layoutPresets ?? [],
      telemetry,
      mediaPaused: telemetry.mediaPaused,
      pauseReason: telemetry.pauseReason,
    });
  },

  refreshDesktopEntries: async () => {
    if (!isTauri()) return;
    const entries = await api.scanDesktopItems();
    set({ desktopEntries: entries });
  },

  autoOrganizeDesktop: async () => {
    const entries = isTauri() ? await api.scanDesktopItems() : get().desktopEntries;
    const { widgets, fenceItems } = get();

    // Group desktop entries by intelligent category
    const grouped: Record<string, DesktopEntry[]> = {};
    for (const entry of entries) {
      const cat = CATEGORY_DEFINITIONS[entry.category] ? entry.category : "apps";
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(entry);
    }

    const existingWidgets = [...widgets];
    const nonFenceItems = fenceItems.filter(
      (fi) => !existingWidgets.find((w) => w.id === fi.widgetId && w.widgetType === "fence")
    );
    const nextFenceItems: FenceItemLink[] = [...nonFenceItems];

    let maxZ = existingWidgets.reduce((m, w) => Math.max(m, w.zIndex), 1);
    const cats = Object.keys(grouped).sort(
      (a, b) => (grouped[b]?.length ?? 0) - (grouped[a]?.length ?? 0)
    );

    const vh = Math.max(620, window.innerHeight || 752);
    const topY = 48;
    const dockSafe = 82;
    const gap = 14;
    const availH = Math.max(480, vh - topY - dockSafe);
    const rowsPerCol = 2;
    const boxH = Math.floor((availH - gap * (rowsPerCol - 1)) / rowsPerCol);

    cats.forEach((cat, idx) => {
      const meta = CATEGORY_DEFINITIONS[cat] ?? { title: cat, accent: "#007AFF" };
      let fence = existingWidgets.find(
        (w) => w.widgetType === "fence" && w.config?.category === cat
      );
      if (!fence) {
        const col = Math.floor(idx / rowsPerCol);
        const row = idx % rowsPerCol;
        fence = {
          id: `fence-${cat}`,
          widgetType: "fence",
          title: meta.title,
          x: 20 + col * 376,
          y: topY + row * (boxH + gap),
          w: 360,
          h: boxH,
          zIndex: ++maxZ,
          collapsed: false,
          locked: false,
          visible: true,
          config: { category: cat, accent: meta.accent, iconSize: "md" },
        };
        existingWidgets.push(fence);
      } else {
        fence.visible = true;
      }

      grouped[cat].forEach((entry, i) => {
        nextFenceItems.push({
          id: uid(),
          widgetId: fence!.id,
          name: entry.name,
          target: entry.path,
          itemType: entry.entryType || "file",
          category: cat,
          iconUrl: entry.iconUrl,
          sortOrder: i,
        });
      });
    });

    set({ desktopEntries: entries, widgets: existingWidgets, fenceItems: nextFenceItems });
    if (isTauri()) {
      for (const w of existingWidgets) {
        await api.upsertWidget(w);
      }
      await api.saveFenceItems(nextFenceItems);
    }
    get().showToast(`已完成智能整理：${entries.length} 个桌面项目归入 ${cats.length} 个分类格子`);
  },

  updateSettings: async (patch) => {
    const next = { ...get().settings, ...patch };
    set({ settings: next });
    if (isTauri()) await api.saveSettings(next);
  },

  updateWallpaper: async (patch) => {
    const cur = get().settings;
    const next: AppSettings = { ...cur, wallpaper: { ...cur.wallpaper, ...patch } };
    set({ settings: next });
    if (isTauri()) await api.saveSettings(next);
  },

  updateAiConfig: async (patch) => {
    const cur = get().settings;
    const next: AppSettings = { ...cur, ai: { ...cur.ai, ...patch } };
    set({ settings: next });
    if (isTauri()) await api.saveSettings(next);
  },

  addWidget: async (widget) => {
    const maxZ = get().widgets.reduce((m, w) => Math.max(m, w.zIndex), 1);
    const w = { ...widget, zIndex: maxZ + 1 };
    set({ widgets: [...get().widgets, w] });
    if (isTauri()) await api.upsertWidget(w);
  },

  updateWidget: async (id, patch) => {
    let updated: WidgetRecord | null = null;
    const next = get().widgets.map((w) => {
      if (w.id === id) {
        updated = { ...w, ...patch };
        return updated;
      }
      return w;
    });
    set({ widgets: next });
    if (updated && isTauri()) await api.upsertWidget(updated);
  },

  removeWidget: async (id) => {
    set({
      widgets: get().widgets.filter((w) => w.id !== id),
      fenceItems: get().fenceItems.filter((fi) => fi.widgetId !== id),
    });
    if (isTauri()) await api.deleteWidget(id);
  },

  bringToFront: async (id) => {
    const widgets = get().widgets;
    const target = widgets.find((w) => w.id === id);
    if (!target) return;
    const maxZ = widgets.reduce((m, w) => Math.max(m, w.zIndex), 1);
    if (target.zIndex >= maxZ) return;
    const nextZ = maxZ + 1;
    await get().updateWidget(id, { zIndex: nextZ });
  },

  addFenceItem: async (item) => {
    const existing = get().fenceItems;
    const dup = existing.some(
      (fi) =>
        fi.widgetId === item.widgetId &&
        fi.target.toLowerCase() === item.target.toLowerCase()
    );
    if (dup) return;
    const next = [...existing, item];
    set({ fenceItems: next });
    if (isTauri()) await api.saveFenceItems(next);
  },

  moveFenceItem: async (itemId, targetWidgetId) => {
    const next = get().fenceItems.map((fi) =>
      fi.id === itemId ? { ...fi, widgetId: targetWidgetId } : fi
    );
    set({ fenceItems: next });
    if (isTauri()) await api.saveFenceItems(next);
  },

  removeFenceItem: async (itemId) => {
    const next = get().fenceItems.filter((fi) => fi.id !== itemId);
    set({ fenceItems: next });
    if (isTauri()) await api.saveFenceItems(next);
  },

  sortFenceItems: async (widgetId, by) => {
    const all = get().fenceItems;
    const others = all.filter((fi) => fi.widgetId !== widgetId);
    const mine = all.filter((fi) => fi.widgetId === widgetId);
    if (mine.length <= 1) return;

    const extOf = (target: string) => {
      const idx = target.lastIndexOf(".");
      return idx > 0 ? target.slice(idx + 1).toLowerCase() : "";
    };

    const sorted = [...mine]
      .sort((a, b) => {
        if (by === "type") {
          const ka = `${a.itemType}:${extOf(a.target)}`;
          const kb = `${b.itemType}:${extOf(b.target)}`;
          const cmp = ka.localeCompare(kb);
          if (cmp !== 0) return cmp;
        }
        return a.name.localeCompare(b.name, "zh-CN", { numeric: true, sensitivity: "base" });
      })
      .map((fi, idx) => ({ ...fi, sortOrder: idx }));

    const next = [...others, ...sorted];
    set({ fenceItems: next });
    if (isTauri()) await api.saveFenceItems(next);
    get().showToast(by === "type" ? "已按文件类型整理排序" : "已按名称 A→Z 排序");
  },

  addTodo: async (title, priority = "medium", dueDate = null, tag = "") => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const todo: TodoItem = {
      id: uid(),
      title: trimmed,
      note: "",
      done: false,
      priority,
      dueDate,
      tag,
      createdAt: Math.floor(Date.now() / 1000),
      completedAt: null,
    };
    set({ todos: [todo, ...get().todos] });
    if (isTauri()) await api.upsertTodo(todo);
  },

  toggleTodo: async (id) => {
    let target: TodoItem | null = null;
    const next = get().todos.map((t) => {
      if (t.id === id) {
        const done = !t.done;
        target = { ...t, done, completedAt: done ? Math.floor(Date.now() / 1000) : null };
        return target;
      }
      return t;
    });
    set({ todos: next });
    if (target && isTauri()) await api.upsertTodo(target);
  },

  deleteTodo: async (id) => {
    set({ todos: get().todos.filter((t) => t.id !== id) });
    if (isTauri()) await api.deleteTodo(id);
  },

  clearDoneTodos: async () => {
    const doneIds = get().todos.filter((t) => t.done).map((t) => t.id);
    set({ todos: get().todos.filter((t) => !t.done) });
    if (isTauri()) {
      for (const id of doneIds) await api.deleteTodo(id);
    }
  },

  addCalendarEvent: async (ev) => {
    const full: CalendarEvent = { ...ev, id: uid() };
    set({ calendarEvents: [...get().calendarEvents, full] });
    if (isTauri()) await api.upsertCalendarEvent(full);
  },

  deleteCalendarEvent: async (id) => {
    set({ calendarEvents: get().calendarEvents.filter((e) => e.id !== id) });
    if (isTauri()) await api.deleteCalendarEvent(id);
  },

  pinToDock: async (item) => {
    const cur = get().dockItems;
    if (cur.some((d) => d.target.toLowerCase() === item.target.toLowerCase())) {
      get().showToast(`「${item.name}」已在 Dock 栏中`);
      return;
    }
    const next: DockItem[] = [
      ...cur,
      { ...item, id: uid(), sortOrder: cur.length },
    ];
    set({ dockItems: next });
    if (isTauri()) await api.saveDockItems(next);
    get().showToast(`已固定「${item.name}」到 Dock 栏`);
  },

  removeDockItem: async (id) => {
    const next = get().dockItems
      .filter((d) => d.id !== id)
      .map((d, i) => ({ ...d, sortOrder: i }));
    set({ dockItems: next });
    if (isTauri()) await api.saveDockItems(next);
  },

  setDockItems: async (items) => {
    set({ dockItems: items });
    if (isTauri()) await api.saveDockItems(items);
  },

  saveAiCard: async (card, placeOnDesktop = false) => {
    const exists = get().aiCards.some((c) => c.id === card.id);
    const next = exists
      ? get().aiCards.map((c) => (c.id === card.id ? card : c))
      : [card, ...get().aiCards];
    set({ aiCards: next });
    if (isTauri()) await api.upsertAiCard(card);
    if (placeOnDesktop) {
      await get().placeAiCardOnDesktop(card);
    }
  },

  deleteAiCard: async (id) => {
    const widgetsToRemove = get()
      .widgets.filter((w) => w.widgetType === "ai_card" && w.config?.cardId === id)
      .map((w) => w.id);
    set({
      aiCards: get().aiCards.filter((c) => c.id !== id),
      widgets: get().widgets.filter((w) => !widgetsToRemove.includes(w.id)),
    });
    if (isTauri()) {
      await api.deleteAiCard(id);
      for (const wid of widgetsToRemove) await api.deleteWidget(wid);
    }
  },

  placeAiCardOnDesktop: async (card) => {
    const existing = get().widgets.find(
      (w) => w.widgetType === "ai_card" && w.config?.cardId === card.id
    );
    if (existing) {
      await get().updateWidget(existing.id, {
        title: card.title,
        visible: true,
        collapsed: false,
      });
      await get().bringToFront(existing.id);
      return;
    }
    const offset = (get().widgets.length % 5) * 26;
    await get().addWidget({
      id: `w-card-${uid().slice(0, 8)}`,
      widgetType: "ai_card",
      title: card.title,
      x: 420 + offset,
      y: 96 + offset,
      w: card.defaultW || 340,
      h: card.defaultH || 215,
      zIndex: 10,
      collapsed: false,
      locked: false,
      visible: true,
      config: { cardId: card.id },
    });
  },

  setCardKv: async (cardId, key, value) => {
    const cur = get().cardKv;
    const cardMap = { ...(cur[cardId] ?? {}), [key]: value };
    set({ cardKv: { ...cur, [cardId]: cardMap } });
    if (isTauri()) await api.setCardKv(cardId, key, value);
  },

  saveLayoutPreset: async (name, description = "") => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const preset: LayoutPreset = {
      id: `layout-${uid().slice(0, 8)}`,
      name: trimmed,
      description:
        description.trim() ||
        `${get().widgets.filter((w) => w.visible).length} 个组件 · ${new Date().toLocaleDateString("zh-CN")}`,
      createdAt: Math.floor(Date.now() / 1000),
      widgets: JSON.parse(JSON.stringify(get().widgets)),
      wallpaper: JSON.parse(JSON.stringify(get().settings.wallpaper)),
    };
    set({ layoutPresets: [preset, ...get().layoutPresets] });
    if (isTauri()) await api.upsertLayoutPreset(preset);
    get().showToast(`已保存桌面布局方案「${trimmed}」`);
  },

  applyLayoutPreset: async (id) => {
    const preset = get().layoutPresets.find((p) => p.id === id);
    if (!preset) return;
    const nextWidgets: WidgetRecord[] = JSON.parse(JSON.stringify(preset.widgets));
    set({ widgets: nextWidgets });
    if (isTauri()) {
      await api.replaceAllWidgets(nextWidgets);
    }
    if (preset.wallpaper) {
      await get().updateWallpaper(preset.wallpaper);
    }
    get().showToast(`已切换至布局「${preset.name}」`);
  },

  deleteLayoutPreset: async (id) => {
    set({ layoutPresets: get().layoutPresets.filter((p) => p.id !== id) });
    if (isTauri()) await api.deleteLayoutPreset(id);
    get().showToast("已删除布局方案");
  },

  applyBuiltinLayout: async (mode) => {
    const vw = Math.max(1024, window.innerWidth || 1280);
    const vh = Math.max(620, window.innerHeight || 752);
      const padX = 20;
      const gap = 14;
      const topY = 48;
      const dockSafe = 82;
      const availH = Math.max(500, vh - topY - dockSafe);

    const cur = get().widgets;
    const fences = cur.filter(
      (w) => w.widgetType === "fence" || w.widgetType === "custom_box" || w.widgetType === "folder_portal"
    );
    const cards = cur.filter((w) => w.widgetType === "ai_card");
    const todos = cur.filter((w) => w.widgetType === "todo");
    const cals = cur.filter((w) => w.widgetType === "calendar");
    const memoWs = cur.filter((w) => w.widgetType === "memo");
    const cliCardWs = cur.filter((w) => w.widgetType === "cli_tool_card");

    const next: WidgetRecord[] = [];
    let z = 1;

    if (mode === "compact") {
      // Low-Spec / Anti-Crowd Spacious 2-Column Layout: generous margins, fewer simultaneously open widgets!
      const sideW = Math.min(360, Math.max(290, Math.floor((vw - padX * 2 - gap * 2) * 0.34)));
      const rightX = vw - padX - sideW;
      const halfH = Math.floor((availH - gap) / 2);
      fences.forEach((f, i) => {
        next.push({
          ...f,
          x: padX,
          y: topY + (i === 0 ? 0 : halfH + gap),
          w: sideW,
          h: fences.length === 1 ? availH : halfH,
          visible: i < 2,
          collapsed: false,
          zIndex: z++,
        });
      });
      todos.forEach((t) =>
        next.push({
          ...t,
          x: rightX,
          y: topY,
          w: sideW,
          h: memoWs.length > 0 ? halfH : Math.floor(availH * 0.56),
          visible: true,
          collapsed: false,
          zIndex: z++,
        })
      );
      memoWs.forEach((m) =>
        next.push({
          ...m,
          x: rightX,
          y: topY + halfH + gap,
          w: sideW,
          h: halfH,
          visible: true,
          collapsed: false,
          zIndex: z++,
        })
      );
      // Keep heavy cards & calendar cleanly hidden in compact low-spec mode to free space & GPU
      cards.forEach((c) => next.push({ ...c, visible: false, zIndex: z++ }));
      cals.forEach((c) =>
        next.push({
          ...c,
          x: rightX,
          y: topY + Math.floor(availH * 0.56) + gap,
          w: sideW,
          h: Math.max(180, availH - Math.floor(availH * 0.56) - gap),
          visible: memoWs.length === 0,
          collapsed: false,
          zIndex: z++,
        })
      );
    } else if (mode === "minimal") {
      // Minimal Wallpapers Showcase: sleek thin side columns, wide open center canvas!
      const sideW = 310;
      const halfH = Math.floor((availH - gap) / 2);
      fences.forEach((f, i) => {
        next.push({
          ...f,
          x: padX,
          y: topY + (i % 2) * (halfH + gap),
          w: sideW,
          h: halfH,
          visible: i < 2,
          collapsed: false,
          zIndex: z++,
        });
      });
      cards.forEach((c, i) => {
        next.push({
          ...c,
          x: vw - padX - sideW,
          y: topY + i * 212,
          w: sideW,
          h: 196,
          visible: i === 0,
          collapsed: false,
          zIndex: z++,
        });
      });
      todos.forEach((t) =>
        next.push({
          ...t,
          x: vw - padX - sideW,
          y: topY + 212,
          w: sideW,
          h: Math.max(220, availH - 212),
          visible: true,
          collapsed: false,
          zIndex: z++,
        })
      );
      cals.forEach((c) => next.push({ ...c, visible: false, zIndex: z++ }));
    } else if (mode === "productivity") {
      // Max Productivity: 3 dense columns showing ALL fences + Todo + Calendar!
      const colW = Math.floor((vw - padX * 2 - gap * 2) / 3);
      const halfH = Math.floor((availH - gap) / 2);
      fences.forEach((f, i) => {
        const col = Math.floor(i / 2) % 2;
        const row = i % 2;
        next.push({
          ...f,
          x: padX + col * (colW + gap),
          y: topY + row * (halfH + gap),
          w: colW,
          h: halfH,
          visible: true,
          collapsed: false,
          zIndex: z++,
        });
      });
      const rX = padX + (colW + gap) * 2;
      const tH = Math.floor((availH - gap) * 0.43);
      todos.forEach((t) =>
        next.push({ ...t, x: rX, y: topY, w: colW, h: tH, visible: true, collapsed: false, zIndex: z++ })
      );
      cals.forEach((c) =>
        next.push({
          ...c,
          x: rX,
          y: topY + tH + gap,
          w: colW,
          h: availH - gap - tH,
          visible: true,
          collapsed: false,
          zIndex: z++,
        })
      );
      cards.forEach((c, i) =>
        next.push({
          ...c,
          x: padX + colW + gap,
          y: topY + i * 210,
          w: colW,
          h: 194,
          visible: fences.length <= 2 && i < 2,
          collapsed: false,
          zIndex: z++,
        })
      );
    } else {
      // Classic Symmetrical 3-Column Bento
      const leftW = Math.min(372, Math.max(296, Math.floor((vw - padX * 2 - gap * 2) * 0.305)));
      const rightW = Math.min(346, Math.max(296, Math.floor((vw - padX * 2 - gap * 2) * 0.285)));
      const midW = Math.min(440, Math.max(320, vw - padX * 2 - gap * 2 - leftW - rightW));
      const midX = Math.round(padX + leftW + (vw - padX * 2 - leftW - rightW - midW) / 2);
      const rightX = vw - padX - rightW;
      const leftH = Math.floor((availH - gap) / 2);

      fences.slice(0, 2).forEach((f, i) =>
        next.push({
          ...f,
          x: padX,
          y: topY + i * (leftH + gap),
          w: leftW,
          h: leftH,
          visible: true,
          collapsed: false,
          zIndex: z++,
        })
      );

      const hasThird = fences.length > 2;
      const c1H = hasThird ? Math.min(204, Math.floor(availH * 0.34)) : Math.floor((availH - gap) * 0.5);
      const c2H = hasThird ? Math.min(190, Math.floor(availH * 0.32)) : availH - gap - c1H;

      cards.forEach((c, i) =>
        next.push({
          ...c,
          x: midX,
          y: i === 0 ? topY : topY + c1H + gap,
          w: midW,
          h: i === 0 ? c1H : c2H,
          visible: i < 2,
          collapsed: false,
          zIndex: z++,
        })
      );

      fences.slice(2).forEach((f, i) => {
        const ty = topY + c1H + gap + c2H + gap;
        next.push({
          ...f,
          x: midX,
          y: ty,
          w: midW,
          h: Math.max(150, topY + availH - ty),
          visible: i === 0,
          collapsed: false,
          zIndex: z++,
        });
      });

      const todoH = Math.floor((availH - gap) * 0.41);
      todos.forEach((t) =>
        next.push({ ...t, x: rightX, y: topY, w: rightW, h: todoH, visible: true, collapsed: false, zIndex: z++ })
      );
      cals.forEach((c) =>
        next.push({
          ...c,
          x: rightX,
          y: topY + todoH + gap,
          w: rightW,
          h: availH - gap - todoH,
          visible: true,
          collapsed: false,
          zIndex: z++,
        })
      );
    }

    // Preserve any memo & CLI tool card widgets not yet placed in non-compact layouts
    for (const m of [...memoWs, ...cliCardWs]) {
      if (!next.some((w) => w.id === m.id)) {
        next.push({ ...m, zIndex: z++ });
      }
    }

    set({ widgets: next });
    if (isTauri()) await api.replaceAllWidgets(next);
    const label =
      mode === "compact"
        ? "舒展低配防拥挤布局"
        : mode === "minimal"
        ? "极简壁纸沉浸布局"
        : mode === "productivity"
        ? "全效办公三列布局"
        : "经典 Apple Bento 布局";
    get().showToast(`已一键应用「${label}」`);
  },

  setTelemetry: (t) => set({ telemetry: t }),
  setMediaPaused: (paused, reason) => set({ mediaPaused: paused, pauseReason: reason }),
}));
