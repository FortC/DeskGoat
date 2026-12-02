import React, { useEffect, useMemo, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Activity,
  Battery,
  BatteryCharging,
  Bell,
  Bot,
  Camera,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Copy,
  Cpu,
  Download,
  Film,
  FolderKanban,
  HardDrive,
  HelpCircle,
  Info,
  Layers,
  LayoutGrid,
  Leaf,
  Lock,
  LogOut,
  MessageCircle,
  Monitor,
  MonitorOff,
  Pin,
  Play,
  Plus,
  Power,
  RefreshCw,
  RotateCw,
  Search,
  Settings,
  SkipBack,
  SkipForward,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Sun,
  Moon,
  Terminal,
  Trash2,
  Unlock,
  User,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from "lucide-react";
import { useDeskStore } from "../../store/useDeskStore";
import { WallpaperLayer } from "./WallpaperLayer";
import { ContextMenuPortal } from "../common/ContextMenuPortal";
import { FenceWidget } from "./FenceWidget";
import { TodoWidget } from "./TodoWidget";
import { CalendarWidget } from "./CalendarWidget";
import { AiCardWidget } from "./AiCardWidget";
import { CliToolCardWidget } from "./CliToolCardWidget";
import { MemoWidget } from "./MemoWidget";
import { DesktopPetWidget } from "./DesktopPetWidget";
import { WidgetErrorBoundary } from "../common/WidgetErrorBoundary";
import { AiCardStudioModal } from "../modals/AiCardStudioModal";
import { WallpaperModal } from "../modals/WallpaperModal";
import { CreateBoxModal } from "../modals/CreateBoxModal";
import { SettingsBackupModal } from "../modals/SettingsBackupModal";
import { DockManagerModal } from "../modals/DockManagerModal";
import { PetStudioModal } from "../modals/PetStudioModal";
import { PicoClawHubModal } from "../modals/PicoClawHubModal";
import { QuickGuideModal } from "../modals/QuickGuideModal";
import { api, isTauri } from "../../lib/tauri";
import { BUILTIN_AI_PETS } from "../../lib/petPresets";
import type {
  AppSettings,
  AppUnreadAlert,
  AudioState,
  ClipboardItem,
  FullWorkspaceState,
  SystemTelemetry,
  SystemTrayApp,
  UpdateCheckResult,
  WindowsAccountInfo,
} from "../../types";

export const DesktopApp: React.FC = () => {
  const initialized = useDeskStore((s) => s.initialized);
  const settings = useDeskStore((s) => s.settings);
  const widgets = useDeskStore((s) => s.widgets);
  const telemetry = useDeskStore((s) => s.telemetry);
  const mediaPaused = useDeskStore((s) => s.mediaPaused);
  const activeModal = useDeskStore((s) => s.activeModal);
  const toast = useDeskStore((s) => s.toast);

  const hydrate = useDeskStore((s) => s.hydrate);
  const autoOrganizeDesktop = useDeskStore((s) => s.autoOrganizeDesktop);
  const refreshDesktopEntries = useDeskStore((s) => s.refreshDesktopEntries);
  const addFenceItem = useDeskStore((s) => s.addFenceItem);
  const updateSettings = useDeskStore((s) => s.updateSettings);
  const openModal = useDeskStore((s) => s.openModal);
  const setPetChatOpen = useDeskStore((s) => s.setPetChatOpen);
  const placeMemoWidgetOnDesktop = useDeskStore((s) => s.placeMemoWidgetOnDesktop);
  const placeCliToolCardOnDesktop = useDeskStore((s) => s.placeCliToolCardOnDesktop);
  const setTelemetry = useDeskStore((s) => s.setTelemetry);
  const setMediaPaused = useDeskStore((s) => s.setMediaPaused);
  const showToast = useDeskStore((s) => s.showToast);
  const applyFullState = useDeskStore((s) => s.applyFullState);
  const layoutPresets = useDeskStore((s) => s.layoutPresets);
  const saveLayoutPreset = useDeskStore((s) => s.saveLayoutPreset);
  const applyLayoutPreset = useDeskStore((s) => s.applyLayoutPreset);
  const applyBuiltinLayout = useDeskStore((s) => s.applyBuiltinLayout);

  const [clockText, setClockText] = useState("");
  const [blankMenu, setBlankMenu] = useState<{ x: number; y: number } | null>(null);
  const [systemMenuOpen, setSystemMenuOpen] = useState(false);
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const [trayMenuOpen, setTrayMenuOpen] = useState(false);
  const [clipMenuOpen, setClipMenuOpen] = useState(false);
  const [ccMenuOpen, setCcMenuOpen] = useState(false);
  const [trayApps, setTrayApps] = useState<SystemTrayApp[]>([]);
  const [trayRefreshing, setTrayRefreshing] = useState(false);
  const [clipItems, setClipItems] = useState<ClipboardItem[]>([]);
  const [clipFilter, setClipFilter] = useState("");
  const [audio, setAudio] = useState<AudioState>({
    volume: 50,
    muted: false,
    available: false,
  });
  const [accountInfo, setAccountInfo] = useState<WindowsAccountInfo>({
    username: "Windows 用户",
    computerName: "Local PC",
    domain: "",
    osName: "Windows 11",
    uptimeSecs: 0,
  });
  const [modeTransition, setModeTransition] = useState<"idle" | "leaving" | "prepare_enter">(
    "idle"
  );
  const [powerConfirm, setPowerConfirm] = useState<
    null | "sleep_pc" | "signout" | "restart" | "shutdown"
  >(null);
  const [fileDropHint, setFileDropHint] = useState<string | null>(null);
  const [quickLayoutName, setQuickLayoutName] = useState("");
  const [unreadAlerts, setUnreadAlerts] = useState<AppUnreadAlert[]>([]);
  const [imBanner, setImBanner] = useState<AppUnreadAlert | null>(null);
  const [availUpdate, setAvailUpdate] = useState<UpdateCheckResult | null>(null);

  const closeAllPopovers = () => {
    setBlankMenu(null);
    setSystemMenuOpen(false);
    setLayoutMenuOpen(false);
    setTrayMenuOpen(false);
    setClipMenuOpen(false);
    setCcMenuOpen(false);
  };

  const refreshTrayApps = async () => {
    if (!isTauri()) return;
    setTrayRefreshing(true);
    try {
      const list = await api.listSystemTrayApps();
      setTrayApps(list);
    } catch {
      // ignore transient errors
    } finally {
      setTrayRefreshing(false);
    }
  };

  const refreshClipboard = async () => {
    if (!isTauri()) return;
    try {
      const list = await api.listClipboardHistory();
      setClipItems(list);
    } catch {
      // ignore transient errors
    }
  };

  const refreshAudio = async () => {
    if (!isTauri()) return;
    try {
      const state = await api.getAudioState();
      setAudio(state);
    } catch {
      // ignore transient errors
    }
  };

  const handleVolumeWheel = (e: React.WheelEvent) => {
    if (!isTauri() || !audio.available) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 4 : -4;
    const next = Math.max(0, Math.min(100, audio.volume + delta));
    setAudio((prev) => ({ ...prev, volume: next, muted: next === 0 ? prev.muted : false }));
    api.setMasterVolume(next).then(setAudio).catch(() => {});
  };

  const filteredClipItems = useMemo(() => {
    const q = clipFilter.trim().toLowerCase();
    if (!q) return clipItems;
    return clipItems.filter((it) => it.content.toLowerCase().includes(q));
  }, [clipItems, clipFilter]);

  useEffect(() => {
    hydrate();
    refreshTrayApps();
    refreshClipboard();
    refreshAudio();
    if (isTauri()) {
      api.getWindowsAccountInfo().then(setAccountInfo).catch(() => {});
      api.listUnreadAlerts().then(setUnreadAlerts).catch(() => {});
    }
    const tid = setInterval(() => {
      if (!document.hidden && !useDeskStore.getState().mediaPaused) {
        refreshTrayApps();
      }
    }, 45000);
    return () => clearInterval(tid);
  }, [hydrate]);

  // Silent one-shot gray-rollout update check 12s after startup (zero polling!)
  useEffect(() => {
    if (!isTauri() || settings.autoCheckUpdates === false) return;
    const ch = settings.updateChannel || "stable";
    const timer = setTimeout(() => {
      api
        .checkForUpdates(ch)
        .then((res) => {
          if (res.updateAvailable && res.inRollout) {
            setAvailUpdate(res);
          } else {
            setAvailUpdate(null);
          }
        })
        .catch(() => {});
    }, 12000);
    return () => clearTimeout(timer);
  }, [settings.autoCheckUpdates, settings.updateChannel]);

  // Optional sunrise/sunset automatic macOS Light <-> Space Gray Dark appearance schedule
  useEffect(() => {
    if (!settings.autoThemeSchedule) return;
    const syncSchedule = () => {
      const hour = new Date().getHours();
      const desired = hour >= 7 && hour < 19 ? "macos-light" : "macos-dark";
      const cur = useDeskStore.getState().settings.themeStyle;
      if (cur !== desired) {
        updateSettings({ themeStyle: desired });
      }
    };
    syncSchedule();
    const id = setInterval(syncSchedule, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [settings.autoThemeSchedule, updateSettings]);

  // Native Windows Explorer drag-and-drop directly into any DeskGoat Fence or Custom Box!
  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | null = null;
    getCurrentWindow()
      .onDragDropEvent(async (event) => {
        const payload = event.payload;
        const dpr = window.devicePixelRatio || 1;
        const findTargetBox = (px: number, py: number) => {
          const lx = px / dpr;
          const ly = py / dpr;
          const boxes = [...useDeskStore.getState().widgets]
            .filter(
              (w) =>
                w.visible &&
                (w.widgetType === "fence" || w.widgetType === "custom_box")
            )
            .sort((a, b) => b.zIndex - a.zIndex);
          return (
            boxes.find(
              (w) =>
                !w.collapsed &&
                lx >= w.x &&
                lx <= w.x + w.w &&
                ly >= w.y &&
                ly <= w.y + w.h
            ) ?? boxes[0]
          );
        };

        if (payload.type === "enter" || payload.type === "over") {
          const hit = findTargetBox(payload.position.x, payload.position.y);
          setFileDropHint(hit ? `松开即可添加到「${hit.title}」` : null);
        } else if (payload.type === "leave") {
          setFileDropHint(null);
        } else if (payload.type === "drop") {
          setFileDropHint(null);
          const targetBox = findTargetBox(payload.position.x, payload.position.y);
          if (!targetBox || !payload.paths?.length) return;
          let added = 0;
          for (const p of payload.paths) {
            try {
              const info = await api.inspectSingleFile(p);
              await addFenceItem({
                id: crypto.randomUUID(),
                widgetId: targetBox.id,
                name: info.name,
                target: info.path,
                itemType: info.isDir ? "folder" : info.entryType || "file",
                category: info.category,
                iconUrl: info.iconUrl,
                sortOrder: useDeskStore.getState().fenceItems.length,
              });
              added += 1;
            } catch {
              // ignore unreadable files
            }
          }
          if (added > 0) {
            showToast(`已拖入 ${added} 个项目到「${targetBox.title}」`);
          }
        }
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      if (unlisten) unlisten();
    };
  }, [addFenceItem, showToast]);

  useEffect(() => {
    const updateClock = () => {
      const d = new Date();
      const wk = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][d.getDay()];
      setClockText(
        `${d.getMonth() + 1}月${d.getDate()}日 ${wk} ${d.toLocaleTimeString("zh-CN", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })}`
      );
    };
    updateClock();
    if (mediaPaused) return;
    const id = setInterval(updateClock, 15000);
    return () => clearInterval(id);
  }, [mediaPaused]);

  useEffect(() => {
    const close = () => {
      closeAllPopovers();
    };
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, []);

  useEffect(() => {
    if (!isTauri()) return;
    const unsubs: (() => void)[] = [];

    const setup = async () => {
      unsubs.push(
        await api.onEvent<SystemTelemetry>("system-telemetry", (t) => setTelemetry(t))
      );
      unsubs.push(
        await api.onEvent<{ paused: boolean; reason: string | null }>(
          "media-pause-changed",
          (p) => setMediaPaused(p.paused, p.reason)
        )
      );
      unsubs.push(
        await api.onEvent<void>("desktop-fs-changed", () => refreshDesktopEntries())
      );
      unsubs.push(
        await api.onEvent<void>("desktop-index-ready", () => refreshDesktopEntries())
      );
      unsubs.push(
        await api.onEvent<void>("todos-updated", async () => {
          const full = await api.getWorkspaceState();
          useDeskStore.setState({ todos: full.todos });
        })
      );
      unsubs.push(
        await api.onEvent<void>("memos-updated", async () => {
          const memos = await api.listMemos().catch(() => null);
          if (memos) useDeskStore.setState({ memos });
        })
      );
      unsubs.push(
        await api.onEvent<void>("projects-updated", async () => {
          const devProjects = await api.listDevProjects().catch(() => null);
          if (devProjects) useDeskStore.setState({ devProjects });
        })
      );
      unsubs.push(
        await api.onEvent<void>("cli-cards-updated", async () => {
          const cliToolCards = await api.listCliToolCards().catch(() => null);
          if (cliToolCards) useDeskStore.setState({ cliToolCards });
        })
      );
      unsubs.push(
        await api.onEvent<void>("cli-automations-updated", async () => {
          const cliAutomations = await api.listCliAutomations().catch(() => null);
          if (cliAutomations) useDeskStore.setState({ cliAutomations });
        })
      );
      unsubs.push(
        await api.onEvent<void>("tool-clis-updated", async () => {
          const toolClis = await api.listToolClis().catch(() => null);
          if (toolClis) useDeskStore.setState({ toolClis });
        })
      );
      unsubs.push(
        await api.onEvent<AppSettings>("settings-updated", (s) => {
          useDeskStore.setState({ settings: s });
        })
      );
      unsubs.push(
        await api.onEvent<FullWorkspaceState>("full-state-restored", (full) => {
          applyFullState(full);
        })
      );
      unsubs.push(
        await api.onEvent<string>("toast-message", (m) => showToast(m))
      );
      unsubs.push(
        await api.onEvent<void>("clipboard-updated", () => refreshClipboard())
      );
      unsubs.push(
        await api.onEvent<AppUnreadAlert[]>("im-unread-updated", (alerts) =>
          setUnreadAlerts(alerts)
        )
      );
      unsubs.push(
        await api.onEvent<AppUnreadAlert>("im-new-message", (alert) => {
          if (useDeskStore.getState().settings.imBannerEnabled !== false) {
            setImBanner(alert);
          }
        })
      );
      unsubs.push(
        await api.onEvent<void>("ai-pets-updated", async () => {
          const full = await api.getWorkspaceState().catch(() => null);
          if (full?.aiPets) {
            const merged = [
              ...BUILTIN_AI_PETS,
              ...full.aiPets.filter((p) => !BUILTIN_AI_PETS.some((b) => b.id === p.id)),
            ];
            useDeskStore.setState({ aiPets: merged });
          }
        })
      );
      unsubs.push(
        await api.onEvent<{ phase: string }>("desktop-transition", (ev) => {
          if (ev.phase === "leaving") setModeTransition("leaving");
          else if (ev.phase === "prepare_enter") setModeTransition("prepare_enter");
          else if (ev.phase === "entering") setModeTransition("idle");
        })
      );
      unsubs.push(
        await api.onEvent<string>("desktop-action", (act) => {
          if (act === "open_ai_studio") openModal("ai_studio");
          else if (act === "open_wallpaper") openModal("wallpaper");
          else if (act === "open_settings") openModal("settings");
          else if (act === "create_box") openModal("create_box");
          else if (act === "open_dock_manager") openModal("dock_manager");
          else if (act === "open_pet_studio") openModal("pet_studio");
          else if (act === "open_picoclaw_hub") openModal("picoclaw_hub");
          else if (act === "open_quick_guide") openModal("quick_guide");
          else if (act.startsWith("place_cli_card:")) {
            const cardId = act.replace("place_cli_card:", "").trim();
            if (cardId) {
              api
                .listCliToolCards()
                .then((cards) => {
                  useDeskStore.setState({ cliToolCards: cards });
                  const found = cards.find((c) => c.id === cardId);
                  if (found) placeCliToolCardOnDesktop(found);
                })
                .catch(() => {});
            }
          } else if (act === "open_quick_memo") {
            updateSettings({ petEnabled: true });
            setPetChatOpen(true, "memo");
          } else if (act === "open_pet_chat") {
            updateSettings({ petEnabled: true });
            setPetChatOpen(true, "chat");
          } else if (act === "auto_organize") autoOrganizeDesktop();
          else if (act.startsWith("confirm_power:")) {
            const p = act.replace("confirm_power:", "") as
              | "sleep_pc"
              | "signout"
              | "restart"
              | "shutdown";
            setPowerConfirm(p);
          }
        })
      );
    };

    setup();
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [
    setTelemetry,
    setMediaPaused,
    refreshDesktopEntries,
    applyFullState,
    showToast,
    openModal,
    setPetChatOpen,
    placeCliToolCardOnDesktop,
    updateSettings,
    autoOrganizeDesktop,
  ]);

  // Press F1 anywhere on the desktop canvas to toggle the Quick Guide & Shortcuts overlay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault();
        const cur = useDeskStore.getState().activeModal;
        openModal(cur === "quick_guide" ? null : "quick_guide");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openModal]);

  // Automatic viewport safety clamp on display/DPI resize so widgets never strand off-screen
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onResize = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 760;
        if (vw < 640 || vh < 400) return;
        const cur = useDeskStore.getState().widgets;
        let changed = false;
        const clamped = cur.map((w) => {
          const maxX = Math.max(12, vw - Math.min(w.w, vw - 24) - 12);
          const maxY = Math.max(46, vh - 96);
          const nx = Math.max(12, Math.min(maxX, w.x));
          const ny = Math.max(46, Math.min(maxY, w.y));
          if (nx !== w.x || ny !== w.y) {
            changed = true;
            return { ...w, x: nx, y: ny };
          }
          return w;
        });
        if (changed) {
          useDeskStore.setState({ widgets: clamped });
          if (isTauri()) api.replaceAllWidgets(clamped).catch(() => {});
        }
      }, 420);
    };
    window.addEventListener("resize", onResize);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  // Auto-dismiss floating IM notification banner after user-configured duration (0% idle GPU!)
  useEffect(() => {
    if (!imBanner) return;
    const ms = Math.max(3, Math.min(12, settings.imBannerDurationSec ?? 6)) * 1000;
    const t = setTimeout(() => setImBanner(null), ms);
    return () => clearTimeout(t);
  }, [imBanner, settings.imBannerDurationSec]);

  const handleBlankDoubleClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).dataset.blankCanvas !== "true") return;
    const act = settings.desktopDoubleClickAction || "none";
    if (act === "spotlight") api.toggleSearchWindow();
    else if (act === "memo") {
      updateSettings({ petEnabled: true });
      setPetChatOpen(true, "memo");
    } else if (act === "pet_chat") {
      updateSettings({ petEnabled: true });
      setPetChatOpen(true, "chat");
    } else if (act === "native_mode") {
      if (isTauri()) api.enterNativeWindowsMode();
    } else if (act === "toggle_widgets") {
      const anyVisible = widgets.some((w) => w.visible);
      const next = widgets.map((w) => ({ ...w, visible: !anyVisible }));
      useDeskStore.setState({ widgets: next });
      if (isTauri()) api.replaceAllWidgets(next).catch(() => {});
      showToast(anyVisible ? "已临时收起全部桌面组件（再次双击恢复）" : "已恢复显示桌面组件");
    }
  };

  const themeClass =
    settings.themeStyle === "macos-dark"
      ? "dg-theme-macos-dark"
      : settings.themeStyle === "macos-clear"
      ? "dg-theme-macos-clear"
      : "dg-theme-macos-light";

  const rootOpticalVars = {
    "--dg-glass-opacity": String(settings.glassOpacity ?? 0.76),
    "--dg-glass-blur": `${settings.glassBlur ?? 24}px`,
    "--dg-glass-sat": `${settings.glassSaturation ?? 180}%`,
    "--dg-depth": String(settings.elevationDepth ?? 1.0),
  } as React.CSSProperties;

  const isDark = settings.themeStyle === "macos-dark";

  const isEco = Boolean(settings.lowSpecMode) || settings.performanceMode === "eco";
  const animOff = settings.enableAnimations === false;

  return (
    <div
      style={rootOpticalVars}
      onDoubleClick={handleBlankDoubleClick}
      onContextMenu={(e) => {
        if ((e.target as HTMLElement).dataset.blankCanvas === "true") {
          e.preventDefault();
          setBlankMenu({ x: e.clientX, y: e.clientY });
        }
      }}
      className={`relative w-screen h-screen overflow-hidden dg-mode-transition ${themeClass} ${
        isEco ? "dg-low-spec" : ""
      } ${animOff ? "dg-no-anim" : ""} ${
        modeTransition === "leaving"
          ? "dg-mode-leaving"
          : modeTransition === "prepare_enter"
          ? "dg-mode-prepare"
          : ""
      }`}
    >
      {/* Layer 0: Authentic macOS Scenic Photographic / Video Wallpaper */}
      <WallpaperLayer />

      {/* Layer 1: Authentic macOS Translucent Top Menu Bar (38px crisp single-line height, z-1100 above all widgets!) */}
      {settings.showTopBar && (
        <header
          className="fixed top-0 inset-x-0 z-[1100] h-[38px] px-3.5 dg-menubar flex items-center justify-between text-[12px] text-[var(--dg-fg)] whitespace-nowrap"
        >
          {/* Left macOS Menu Items */}
          <div className="flex items-center gap-0.5 shrink-0">
            {/* macOS Apple-style System, Account & Power Menu */}
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                data-testid="system-menu-trigger"
                title="系统账户、电源管理与一键退回原生 Windows 模式"
                onClick={() => {
                  const next = !systemMenuOpen;
                  closeAllPopovers();
                  setSystemMenuOpen(next);
                  if (next && isTauri()) {
                    api.getWindowsAccountInfo().then(setAccountInfo).catch(() => {});
                  }
                }}
                className={`flex items-center gap-1.5 px-2 py-1 rounded-md font-bold tracking-[-0.02em] transition-colors cursor-pointer ${
                  systemMenuOpen
                    ? "bg-[var(--dg-accent)] text-white"
                    : "hover:bg-[var(--dg-hover)]"
                }`}
              >
                <img
                  src="/deskgoat-logo.png"
                  alt="DeskGoat"
                  className="w-4 h-4 rounded-[4px] shadow-xs shrink-0"
                />
                DeskGoat
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>

              {systemMenuOpen && (
                <div className="absolute top-8 left-0 w-[308px] max-h-[calc(100vh-46px)] overflow-y-auto dg-scroll rounded-[16px] dg-glass-strong backdrop-blur-2xl p-2.5 shadow-2xl flex flex-col gap-2 z-[1300] text-[var(--dg-fg)]">
                  {/* Account Header Card */}
                  <div className="px-2.5 py-2 rounded-[12px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#007AFF] to-[#5856D6] flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-xs">
                      {accountInfo.username.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-bold truncate flex items-center gap-1.5">
                        {accountInfo.username}
                        <span className="text-[9.5px] font-medium px-1.5 py-0.2 rounded bg-[var(--dg-input-bg)] text-[var(--dg-fg-muted)]">
                          {accountInfo.computerName}
                        </span>
                      </div>
                      <div className="text-[10px] text-[var(--dg-fg-muted)] truncate">
                        {accountInfo.osName}
                      </div>
                    </div>
                  </div>

                  {/* Primary: One-click smooth switch to Native Windows Mode */}
                  <button
                    data-testid="enter-native-windows-btn"
                    onClick={() => {
                      setSystemMenuOpen(false);
                      if (isTauri()) api.enterNativeWindowsMode();
                    }}
                    className="w-full px-3 py-2 rounded-[11px] bg-[var(--dg-accent)] hover:opacity-92 text-white font-semibold text-xs flex items-center justify-between gap-2 whitespace-nowrap shadow-sm cursor-pointer transition-opacity"
                  >
                    <span className="flex items-center gap-1.5 whitespace-nowrap">
                      <LogOut className="w-3.5 h-3.5 shrink-0" /> 退回原生 Windows 模式
                    </span>
                    <kbd className="text-[9.5px] px-1.5 py-0.5 rounded bg-white/20 font-mono shrink-0">
                      Alt+Shift+W
                    </kbd>
                  </button>

                  {/* DeskGoat Core Entries */}
                  <div className="flex flex-col gap-0.5 border-t border-[var(--dg-divider)] pt-1.5">
                    <button
                      onClick={() => {
                        setSystemMenuOpen(false);
                        openModal("quick_guide");
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white flex items-center justify-between gap-2 text-left text-xs cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <HelpCircle className="w-3.5 h-3.5 text-[#007AFF]" /> 快捷指南与全局快捷键
                      </span>
                      <kbd className="text-[9.5px] px-1.5 py-0.5 rounded bg-[var(--dg-subtle)] font-mono opacity-80">
                        F1
                      </kbd>
                    </button>
                    <button
                      onClick={() => {
                        setSystemMenuOpen(false);
                        openModal("settings", null, "about");
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white flex items-center gap-2 text-left text-xs cursor-pointer"
                    >
                      <Info className="w-3.5 h-3.5" /> 关于与灰度更新
                    </button>
                    <button
                      onClick={() => {
                        setSystemMenuOpen(false);
                        openModal("pet_studio");
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white flex items-center gap-2 text-left text-xs cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" /> AI 桌面宠物工坊
                    </button>
                    <button
                      data-testid="menu-picoclaw-hub-btn"
                      onClick={() => {
                        setSystemMenuOpen(false);
                        openModal("picoclaw_hub");
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white flex items-center gap-2 text-left text-xs cursor-pointer"
                    >
                      <Terminal className="w-3.5 h-3.5 text-[#FF4D4F]" /> 🦞 小龙虾运维 & 合规 CLI 项目中心
                    </button>
                    <button
                      onClick={() => {
                        setSystemMenuOpen(false);
                        placeMemoWidgetOnDesktop();
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white flex items-center gap-2 text-left text-xs cursor-pointer"
                    >
                      <StickyNote className="w-3.5 h-3.5 text-[#FF9500]" /> 添加「随心记」组件到桌面
                    </button>
                    <button
                      onClick={() => {
                        setSystemMenuOpen(false);
                        openModal("dock_manager");
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white flex items-center gap-2 text-left text-xs cursor-pointer"
                    >
                      <Pin className="w-3.5 h-3.5" /> 固定应用与管理 Dock 栏
                    </button>
                  </div>

                  {/* Windows Native Tools 2x3 Grid */}
                  <div className="border-t border-[var(--dg-divider)] pt-2">
                    <div className="text-[10px] text-[var(--dg-fg-muted)] px-1 mb-1.5">
                      Windows 原生系统工具
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          ["settings", "系统设置", <Sliders className="w-3.5 h-3.5" />],
                          ["control", "控制面板", <LayoutGrid className="w-3.5 h-3.5" />],
                          ["terminal", "终端", <Terminal className="w-3.5 h-3.5" />],
                          ["screenshot", "屏幕截图", <Camera className="w-3.5 h-3.5" />],
                          ["taskmgr", "任务管理器", <Activity className="w-3.5 h-3.5" />],
                          ["devmgmt", "设备管理", <HardDrive className="w-3.5 h-3.5" />],
                        ] as const
                      ).map(([act, label, icon]) => (
                        <button
                          key={act}
                          onClick={() => {
                            setSystemMenuOpen(false);
                            api.runPowerAction(act).catch((e) => showToast(String(e)));
                          }}
                          className="flex flex-col items-center gap-1 py-1.5 px-1 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white text-[10px] font-medium transition-colors cursor-pointer"
                        >
                          {icon}
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Account & Power Management */}
                  <div className="border-t border-[var(--dg-divider)] pt-1.5 flex flex-col gap-0.5">
                    <div className="text-[10px] text-[var(--dg-fg-muted)] px-1 mb-0.5">
                      账号与电源管理
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        onClick={() => {
                          setSystemMenuOpen(false);
                          api.runPowerAction("lock");
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white flex items-center gap-1.5 text-[11px] font-medium cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" /> 锁定屏幕
                      </button>
                      <button
                        onClick={() => {
                          setSystemMenuOpen(false);
                          setPowerConfirm("sleep_pc");
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white flex items-center gap-1.5 text-[11px] font-medium cursor-pointer"
                      >
                        <Moon className="w-3.5 h-3.5" /> 系统睡眠
                      </button>
                      <button
                        onClick={() => {
                          setSystemMenuOpen(false);
                          setPowerConfirm("signout");
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--dg-subtle)] hover:bg-amber-500 hover:text-white flex items-center gap-1.5 text-[11px] font-medium cursor-pointer"
                      >
                        <User className="w-3.5 h-3.5" /> 注销账号
                      </button>
                      <button
                        onClick={() => {
                          setSystemMenuOpen(false);
                          setPowerConfirm("restart");
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--dg-subtle)] hover:bg-amber-500 hover:text-white flex items-center gap-1.5 text-[11px] font-medium cursor-pointer"
                      >
                        <RotateCw className="w-3.5 h-3.5" /> 重新启动
                      </button>
                    </div>
                    <button
                      onClick={() => {
                        setSystemMenuOpen(false);
                        setPowerConfirm("shutdown");
                      }}
                      className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-rose-500/12 hover:bg-rose-500 text-rose-500 hover:text-white flex items-center justify-center gap-1.5 text-[11.5px] font-semibold transition-colors cursor-pointer"
                    >
                      <Power className="w-3.5 h-3.5" /> 关机...
                    </button>
                    <button
                      data-testid="quit-deskgoat-btn"
                      onClick={() => {
                        setSystemMenuOpen(false);
                        if (isTauri()) api.quitDeskgoat();
                      }}
                      className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] hover:text-[var(--dg-fg)] flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors cursor-pointer border border-[var(--dg-divider)]"
                    >
                      <X className="w-3.5 h-3.5" /> 安全退出 DeskGoat（自动还原任务栏）
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => autoOrganizeDesktop()}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-md hover:bg-[var(--dg-hover)] font-medium transition-colors cursor-pointer"
            >
              <FolderKanban className="w-3.5 h-3.5 text-[var(--dg-fg-sec)]" />
              整理桌面
            </button>

            <button
              onClick={() => openModal("create_box")}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-md hover:bg-[var(--dg-hover)] font-medium transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--dg-fg-sec)]" />
              新建格子
            </button>

            {/* Quick Layout Profile Switcher */}
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={() => {
                  const next = !layoutMenuOpen;
                  closeAllPopovers();
                  setLayoutMenuOpen(next);
                }}
                className={`hidden 2xl:flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  layoutMenuOpen
                    ? "bg-[var(--dg-accent)] text-white"
                    : "hover:bg-[var(--dg-hover)]"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                布局方案
              </button>

              {layoutMenuOpen && (
                <div className="absolute top-8 left-0 w-72 rounded-[16px] dg-glass-strong backdrop-blur-2xl p-3 shadow-2xl flex flex-col gap-2.5 z-[1200] text-[var(--dg-fg)]">
                  <div className="text-[11px] font-semibold text-[var(--dg-fg-muted)] px-1">
                    一键空间排版预设
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() => {
                        applyBuiltinLayout("bento");
                        setLayoutMenuOpen(false);
                      }}
                      className="py-1.5 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      经典 Bento
                    </button>
                    <button
                      onClick={() => {
                        applyBuiltinLayout("minimal");
                        setLayoutMenuOpen(false);
                      }}
                      className="py-1.5 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      极简壁纸
                    </button>
                    <button
                      onClick={() => {
                        applyBuiltinLayout("productivity");
                        setLayoutMenuOpen(false);
                      }}
                      className="py-1.5 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      全效办公
                    </button>
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!quickLayoutName.trim()) return;
                      await saveLayoutPreset(quickLayoutName);
                      setQuickLayoutName("");
                    }}
                    className="flex gap-1.5 pt-2 border-t border-[var(--dg-divider)]"
                  >
                    <input
                      value={quickLayoutName}
                      onChange={(e) => setQuickLayoutName(e.target.value)}
                      placeholder="保存当前布局名称..."
                      className="flex-1 bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2.5 py-1 text-[11px] text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)]"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1 rounded-lg bg-[var(--dg-accent)] text-white text-[11px] font-semibold cursor-pointer"
                    >
                      保存
                    </button>
                  </form>

                  {layoutPresets.length > 0 && (
                    <div className="flex flex-col gap-1 max-h-36 overflow-y-auto dg-scroll pt-1 border-t border-[var(--dg-divider)]">
                      <div className="text-[10.5px] text-[var(--dg-fg-muted)] px-1">
                        我的已保存布局
                      </div>
                      {layoutPresets.map((lp) => (
                        <button
                          key={lp.id}
                          onClick={() => {
                            applyLayoutPreset(lp.id);
                            setLayoutMenuOpen(false);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left flex items-center justify-between cursor-pointer"
                        >
                          <span className="text-xs font-medium truncate">{lp.name}</span>
                          <span className="text-[10px] opacity-65 shrink-0">
                            {lp.widgets.length} 项
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              onClick={() => openModal("ai_studio")}
              className="flex items-center gap-1 px-2.5 py-1 rounded-md hover:bg-[var(--dg-hover)] font-medium transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--dg-accent)]" />
              AI 卡片
            </button>

            <button
              data-testid="menubar-pet-btn"
              onClick={() => {
                updateSettings({ petEnabled: true });
                setPetChatOpen(true);
              }}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-md hover:bg-[var(--dg-hover)] font-medium transition-colors cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5 text-[#AF52DE]" />
              AI 桌宠
            </button>

            <button
              onClick={() => openModal("wallpaper")}
              className="hidden 2xl:flex items-center gap-1 px-2 py-1 rounded-md hover:bg-[var(--dg-hover)] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Film className="w-3.5 h-3.5 text-[var(--dg-fg-sec)]" />
              壁纸中心
            </button>
          </div>

          {/* Dedicated Window Drag Spacer (only active in windowed mode — never blocks left/right buttons!) */}
          <div
            className="flex-1 h-full min-w-[8px]"
            data-tauri-drag-region={settings.desktopMode === "windowed" ? "" : undefined}
          />

          {/* Right macOS Menu Bar Status Icons + Live IM Unread Pill + Windows System Tray Cluster */}
          <div className="flex items-center gap-0.5 shrink-0 whitespace-nowrap">
            {/* Real-time IM Unread Message Pill (shows which chat apps got new messages!) */}
            {unreadAlerts.length > 0 && (
              <button
                data-testid="menubar-unread-pill"
                title="点击直达新消息窗口 · 右键清除全部红点提醒"
                onClick={() => {
                  const first = unreadAlerts[0];
                  if (!first) return;
                  api.clearAppUnread(first.appKey, first.hwnd || undefined);
                  if (first.hwnd) {
                    api.toggleRunningWindow(first.hwnd, first.exePath);
                  } else if (first.pid > 0 || first.exePath) {
                    api.activateSystemTrayApp(first.pid, first.exePath);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  api.clearAllUnreadAlerts();
                  showToast("已清除所有未读消息红点提醒");
                }}
                className="flex items-center gap-1.5 px-2.5 py-0.5 mr-1 rounded-full bg-[#FF3B30]/14 hover:bg-[#FF3B30] text-[#FF3B30] hover:text-white border border-[#FF3B30]/35 text-[11px] font-semibold transition-colors cursor-pointer shadow-xs"
              >
                <span className="relative flex w-2 h-2 shrink-0">
                  <span className="absolute inset-0 rounded-full bg-[#FF3B30] dg-unread-sonar" />
                  <span className="relative w-2 h-2 rounded-full bg-[#FF3B30]" />
                </span>
                <MessageCircle className="w-3 h-3 shrink-0" />
                <span className="max-w-[200px] truncate">
                  {unreadAlerts
                    .slice(0, 2)
                    .map((a) => (a.unreadCount > 0 ? `${a.appName} ${a.unreadCount}` : a.appName))
                    .join(" · ")}
                  {unreadAlerts.length > 2 ? ` +${unreadAlerts.length - 2}` : ""}
                </span>
              </button>
            )}

            {/* Silent Gray-Rollout Update Available Pill */}
            {availUpdate?.updateAvailable && availUpdate.inRollout && (
              <button
                data-testid="menubar-update-pill"
                title={`发现新版本 v${availUpdate.latestVersion}（已命中灰度放量），点击查看增量更新`}
                onClick={() => openModal("settings", null, "about")}
                className="hidden sm:flex items-center gap-1 px-2 py-0.5 mr-1 rounded-full bg-[#007AFF]/14 hover:bg-[#007AFF] text-[#007AFF] hover:text-white border border-[#007AFF]/30 text-[10.5px] font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>v{availUpdate.latestVersion}</span>
              </button>
            )}

            {/* Live Windows System Tray Mirrored Icons (larger 22px crisp Retina icons, top 6 apps!) */}
            {trayApps.length > 0 && (
              <div className="hidden lg:flex items-center gap-1 pr-1.5 mr-1 border-r border-[var(--dg-divider)]">
                {trayApps.slice(0, 6).map((ta) => {
                  const taExe = ta.exePath.toLowerCase();
                  const taName = ta.name.toLowerCase();
                  const taUnread = unreadAlerts.find(
                    (a) =>
                      (a.appKey && taExe.includes(a.appKey.toLowerCase())) ||
                      (a.appName && taName.includes(a.appName.toLowerCase())) ||
                      ((a.appKey === "wechat" || a.appKey === "weixin") &&
                        (taName.includes("微信") || taExe.includes("wechat") || taExe.includes("weixin"))) ||
                      (a.appKey.includes("epoint") &&
                        (taName.includes("新点") || taExe.includes("epoint")))
                  );
                  return (
                    <button
                      key={ta.id}
                      data-testid="menubar-tray-icon"
                      title={
                        taUnread
                          ? `${ta.name} · ${
                              taUnread.unreadCount > 0
                                ? `有 ${taUnread.unreadCount} 条新消息`
                                : "收到新消息"
                            }（点击直达）`
                          : `${ta.tooltip}（点击切出已有窗口）`
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        if (taUnread) {
                          api.clearAppUnread(taUnread.appKey, taUnread.hwnd || undefined);
                        }
                        api.activateSystemTrayApp(ta.pid, ta.exePath);
                      }}
                      className={`relative w-8 h-8 rounded-lg hover:bg-[var(--dg-hover)] flex items-center justify-center transition-colors cursor-pointer ${
                        taUnread ? "dg-unread-bounce" : ""
                      }`}
                    >
                      {ta.iconUrl ? (
                        <img
                          src={ta.iconUrl}
                          alt={ta.name}
                          draggable={false}
                          className="w-5.5 h-5.5 object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.18)]"
                        />
                      ) : (
                        <span className="w-2.5 h-2.5 rounded-full bg-[var(--dg-accent)]" />
                      )}
                      {taUnread && (
                        <span className="pointer-events-none absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-[#FF3B30] ring-1 ring-white shadow-xs" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Windows System Tray Overflow Popover (^ Tray Bridge) */}
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                title="Windows 系统托盘与原生控制中心"
                onClick={() => {
                  const next = !trayMenuOpen;
                  closeAllPopovers();
                  setTrayMenuOpen(next);
                  if (next) refreshTrayApps();
                }}
                className={`flex items-center gap-1 px-1.5 py-1 rounded-md transition-colors cursor-pointer ${
                  trayMenuOpen
                    ? "bg-[var(--dg-accent)] text-white"
                    : "hover:bg-[var(--dg-hover)] text-[var(--dg-fg)]"
                }`}
              >
                <ChevronUp
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    trayMenuOpen ? "rotate-180" : ""
                  }`}
                />
                {trayApps.length > 0 && (
                  <span className="text-[10px] font-semibold tabular opacity-80">
                    {trayApps.length}
                  </span>
                )}
              </button>

              {trayMenuOpen && (
                <div className="absolute top-9 right-0 w-[360px] rounded-[16px] dg-glass-strong backdrop-blur-2xl p-3.5 shadow-2xl flex flex-col gap-2.5 z-[1200] text-[var(--dg-fg)]">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11.5px] font-bold">
                      Windows 系统托盘 ({trayApps.length})
                    </span>
                    <button
                      title="刷新运行中的托盘应用"
                      onClick={() => refreshTrayApps()}
                      className="p-1 rounded-md hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${trayRefreshing ? "animate-spin" : ""}`} />
                    </button>
                  </div>

                  {/* Quick Native Windows System Panels (Wi-Fi / Sound / Native Tray / Notifications) */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() => {
                        api.triggerWindowsSystemPanel("tray");
                        setTrayMenuOpen(false);
                      }}
                      className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white transition-colors cursor-pointer"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span className="text-[10.5px] font-semibold">原生托盘 Alt+T</span>
                    </button>
                    <button
                      onClick={() => {
                        api.triggerWindowsSystemPanel("quick_settings");
                        setTrayMenuOpen(false);
                      }}
                      className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white transition-colors cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span className="text-[10.5px] font-semibold">网络与音量</span>
                    </button>
                    <button
                      onClick={() => {
                        api.triggerWindowsSystemPanel("notifications");
                        setTrayMenuOpen(false);
                      }}
                      className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white transition-colors cursor-pointer"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span className="text-[10.5px] font-semibold">通知中心</span>
                    </button>
                  </div>

                  {/* Running Tray Applications Grid */}
                  <div className="border-t border-[var(--dg-divider)] pt-2">
                    <div className="text-[10px] text-[var(--dg-fg-muted)] px-1 mb-1.5">
                      正在托盘运行的应用（点击直达主界面）
                    </div>
                    {trayApps.length === 0 ? (
                      <div className="py-4 text-center text-[11px] text-[var(--dg-fg-muted)]">
                        暂未检测到托盘常驻应用
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 gap-1.5 max-h-64 overflow-y-auto dg-scroll">
                        {trayApps.map((ta) => (
                          <button
                            key={ta.id}
                            title={ta.tooltip}
                            onClick={() => {
                              api.activateSystemTrayApp(ta.pid, ta.exePath);
                              setTrayMenuOpen(false);
                            }}
                            className="flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-[var(--dg-hover)] transition-colors cursor-pointer min-w-0"
                          >
                            <div className="w-11 h-11 flex items-center justify-center shrink-0">
                              {ta.iconUrl ? (
                                <img
                                  src={ta.iconUrl}
                                  alt={ta.name}
                                  draggable={false}
                                  className="w-9 h-9 object-contain drop-shadow-sm"
                                />
                              ) : (
                                <HardDrive className="w-7 h-7 text-[var(--dg-accent)]" />
                              )}
                            </div>
                            <span className="w-full text-center text-[11px] font-medium truncate">
                              {ta.name}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quick Taskbar Blocking Switch */}
                  <div className="border-t border-[var(--dg-divider)] pt-2 flex items-center justify-between px-1 text-[11px]">
                    <span className="text-[var(--dg-fg-sec)]">Windows 任务栏</span>
                    <div className="flex gap-1 bg-[var(--dg-subtle)] p-0.5 rounded-lg">
                      {(
                        [
                          ["block", "深度阻断"],
                          ["autohide", "自动隐藏"],
                          ["show", "显示"],
                        ] as const
                      ).map(([m, lb]) => {
                        const curMode =
                          settings.taskbarMode === "hide"
                            ? "block"
                            : settings.taskbarMode || "block";
                        return (
                          <button
                            key={m}
                            onClick={() => updateSettings({ taskbarMode: m })}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer ${
                              curMode === m
                                ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] shadow-xs"
                                : "text-[var(--dg-fg-sec)]"
                            }`}
                          >
                            {lb}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="hidden 2xl:flex items-center gap-1.5 px-1.5 py-0.5 rounded-md text-[11px] text-[var(--dg-fg-sec)] tabular">
              <span className="flex items-center gap-1">
                <Cpu className="w-3 h-3" />
                {Math.round(telemetry.cpuUsage)}%
              </span>
              <span className="opacity-35">|</span>
              <span>内存 {Math.round(telemetry.memoryPercent)}%</span>
              {telemetry.batteryPercent !== null && telemetry.batteryPercent !== undefined && (
                <>
                  <span className="opacity-35">|</span>
                  <span className="flex items-center gap-0.5" title={telemetry.onBattery ? "电池供电" : "已接通电源"}>
                    {telemetry.onBattery ? (
                      <Battery className="w-3.5 h-3.5" />
                    ) : (
                      <BatteryCharging className="w-3.5 h-3.5 text-[#34C759]" />
                    )}
                    {telemetry.batteryPercent}%
                  </span>
                </>
              )}
              {mediaPaused && (
                <span title="全屏/省电自动暂停视频壁纸" className="flex items-center gap-0.5 text-[#28A745]">
                  <Leaf className="w-3 h-3" />
                </span>
              )}
            </div>

            {/* Event-Driven Native Clipboard History Popover (Alt+V) */}
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                data-testid="clipboard-trigger"
                title="原生剪贴板历史管理器 (Alt+V)"
                onClick={() => {
                  const next = !clipMenuOpen;
                  closeAllPopovers();
                  setClipMenuOpen(next);
                  if (next) refreshClipboard();
                }}
                className={`flex items-center gap-1 px-1.5 py-1 rounded-md transition-colors cursor-pointer ${
                  clipMenuOpen
                    ? "bg-[var(--dg-accent)] text-white"
                    : "hover:bg-[var(--dg-hover)] text-[var(--dg-fg)]"
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                {clipItems.length > 0 && (
                  <span className="text-[10px] font-semibold tabular opacity-80">
                    {clipItems.length}
                  </span>
                )}
              </button>

              {clipMenuOpen && (
                <div className="absolute top-8 right-0 w-80 rounded-[16px] dg-glass-strong backdrop-blur-2xl p-3 shadow-2xl flex flex-col gap-2.5 z-[1200] text-[var(--dg-fg)]">
                  <div className="flex items-center justify-between px-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12px] font-bold">剪贴板历史</span>
                      <kbd className="text-[9.5px] px-1.5 py-0.5 rounded bg-[var(--dg-subtle)] text-[var(--dg-fg-muted)] font-mono">
                        Alt+V
                      </kbd>
                    </div>
                    {clipItems.some((it) => !it.pinned) && (
                      <button
                        onClick={async () => {
                          await api.clearClipboardHistory();
                          refreshClipboard();
                          showToast("已清空未收藏的剪贴板记录");
                        }}
                        className="text-[10.5px] text-[var(--dg-fg-muted)] hover:text-rose-500 transition-colors cursor-pointer"
                      >
                        清空未收藏
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)]">
                    <Search className="w-3.5 h-3.5 text-[var(--dg-fg-muted)] shrink-0" />
                    <input
                      value={clipFilter}
                      onChange={(e) => setClipFilter(e.target.value)}
                      placeholder="搜索历史文本片段..."
                      className="flex-1 bg-transparent text-[11.5px] text-[var(--dg-fg)] placeholder:text-[var(--dg-fg-muted)] outline-none min-w-0"
                    />
                    {clipFilter && (
                      <button
                        onClick={() => setClipFilter("")}
                        className="text-[var(--dg-fg-muted)] hover:text-[var(--dg-fg)] cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col gap-1 max-h-72 overflow-y-auto dg-scroll">
                    {filteredClipItems.length === 0 ? (
                      <div className="py-7 text-center text-[11px] text-[var(--dg-fg-muted)]">
                        {clipFilter.trim()
                          ? "未找到匹配的剪贴板片段"
                          : "按 Ctrl+C 复制任意文字后将自动安全保存在本地"}
                      </div>
                    ) : (
                      filteredClipItems.map((it) => (
                        <div
                          key={it.id}
                          onClick={async () => {
                            await api.copyClipboardText(it.content);
                            showToast("已复制到剪贴板");
                            setClipMenuOpen(false);
                          }}
                          className="group px-2.5 py-2 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-transparent hover:border-[var(--dg-divider)] transition-colors cursor-pointer flex items-start gap-2"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="text-[11.5px] font-medium leading-[1.35] line-clamp-2 break-all text-[var(--dg-fg)]">
                              {it.preview}
                            </div>
                            <div className="flex items-center gap-2 mt-1 text-[10px] text-[var(--dg-fg-muted)] tabular">
                              {it.pinned && (
                                <span className="text-[var(--dg-accent)] font-semibold">★ 已收藏</span>
                              )}
                              <span>{it.charCount} 字符</span>
                            </div>
                          </div>
                          <div
                            className="flex items-center gap-0.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              title={it.pinned ? "取消收藏" : "收藏置顶"}
                              onClick={async () => {
                                await api.toggleClipboardPin(it.id);
                                refreshClipboard();
                              }}
                              className={`p-1 rounded-md hover:bg-[var(--dg-hover)] cursor-pointer ${
                                it.pinned ? "text-[var(--dg-accent)]" : "text-[var(--dg-fg-muted)]"
                              }`}
                            >
                              <Pin className="w-3 h-3" />
                            </button>
                            <button
                              title="复制"
                              onClick={async () => {
                                await api.copyClipboardText(it.content);
                                showToast("已复制到剪贴板");
                                setClipMenuOpen(false);
                              }}
                              className="p-1 rounded-md hover:bg-[var(--dg-hover)] text-[var(--dg-fg-muted)] hover:text-[var(--dg-fg)] cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              title="删除记录"
                              onClick={async () => {
                                await api.deleteClipboardItem(it.id);
                                refreshClipboard();
                              }}
                              className="p-1 rounded-md hover:bg-rose-500/15 text-[var(--dg-fg-muted)] hover:text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Authentic macOS Control Center Popover + Mouse-Wheel Live Core Audio Volume */}
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                data-testid="cc-trigger"
                title={`macOS 控制中心（当前音量 ${audio.muted ? "静音" : `${audio.volume}%`} · 滚轮直接调音量）`}
                onWheel={handleVolumeWheel}
                onClick={() => {
                  const next = !ccMenuOpen;
                  closeAllPopovers();
                  setCcMenuOpen(next);
                  if (next) refreshAudio();
                }}
                className={`flex items-center gap-1 px-1.5 py-1 rounded-md transition-colors cursor-pointer ${
                  ccMenuOpen
                    ? "bg-[var(--dg-accent)] text-white"
                    : "hover:bg-[var(--dg-hover)] text-[var(--dg-fg)]"
                }`}
              >
                {audio.muted || audio.volume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
                {audio.available && (
                  <span className="hidden sm:inline text-[10px] font-semibold tabular opacity-80">
                    {audio.muted ? "静音" : `${audio.volume}%`}
                  </span>
                )}
                <SlidersHorizontal className="w-3 h-3 opacity-80 ml-0.5" />
              </button>

              {ccMenuOpen && (
                <div className="absolute top-8 right-0 w-[312px] rounded-[18px] dg-glass-strong backdrop-blur-2xl p-3.5 shadow-2xl flex flex-col gap-2.5 z-[1200] text-[var(--dg-fg)]">
                  {/* Native Windows Core Audio Volume Slider */}
                  <div className="rounded-[13px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="font-semibold">声音输出 (Core Audio)</span>
                      <span className="tabular font-semibold text-[var(--dg-accent-fg)]">
                        {!audio.available
                          ? "未检测设备"
                          : audio.muted
                          ? "已静音"
                          : `${audio.volume}%`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <button
                        title={audio.muted ? "取消静音" : "静音"}
                        disabled={!audio.available}
                        onClick={async () => {
                          const next = await api.setMasterMute(!audio.muted);
                          setAudio(next);
                        }}
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          audio.muted
                            ? "bg-rose-500/18 text-rose-500"
                            : "bg-[var(--dg-accent)] text-white"
                        }`}
                      >
                        {audio.muted || audio.volume === 0 ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <input
                        data-testid="cc-volume-slider"
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        disabled={!audio.available}
                        value={audio.muted ? 0 : audio.volume}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setAudio((prev) => ({ ...prev, volume: v, muted: false }));
                          api.setMasterVolume(v).then(setAudio).catch(() => {});
                        }}
                        className="flex-1 accent-[var(--dg-accent)] cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Global Media Transport Control */}
                  <div className="rounded-[13px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] px-3 py-2 flex items-center justify-between">
                    <span className="text-[11.5px] font-semibold">媒体播放</span>
                    <div className="flex items-center gap-1">
                      <button
                        title="上一曲"
                        onClick={() => api.sendMediaKey("prev")}
                        className="w-7 h-7 rounded-full hover:bg-[var(--dg-hover)] flex items-center justify-center cursor-pointer"
                      >
                        <SkipBack className="w-3.5 h-3.5" />
                      </button>
                      <button
                        title="播放 / 暂停"
                        onClick={() => api.sendMediaKey("play_pause")}
                        className="w-8 h-8 rounded-full bg-[var(--dg-accent)] text-white hover:opacity-90 flex items-center justify-center shadow-xs cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 ml-0.5" />
                      </button>
                      <button
                        title="下一曲"
                        onClick={() => api.sendMediaKey("next")}
                        className="w-7 h-7 rounded-full hover:bg-[var(--dg-hover)] flex items-center justify-center cursor-pointer"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* 2x3 macOS Quick Action Tiles */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() =>
                        updateSettings({
                          themeStyle: isDark ? "macos-light" : "macos-dark",
                        })
                      }
                      className={`flex flex-col items-center gap-1 py-2.5 px-1 rounded-[12px] transition-colors cursor-pointer ${
                        isDark
                          ? "bg-[var(--dg-accent)] text-white"
                          : "bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)]"
                      }`}
                    >
                      {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                      <span className="text-[10.5px] font-semibold">
                        {isDark ? "深空灰" : "浅色外观"}
                      </span>
                    </button>

                    <button
                      onClick={() => {
                        api.runPowerAction("lock");
                        setCcMenuOpen(false);
                      }}
                      className="flex flex-col items-center gap-1 py-2.5 px-1 rounded-[12px] bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white transition-colors cursor-pointer"
                    >
                      <Lock className="w-4 h-4" />
                      <span className="text-[10.5px] font-semibold">立即锁屏</span>
                    </button>

                    <button
                      onClick={() => {
                        api.runPowerAction("sleep_display");
                        setCcMenuOpen(false);
                      }}
                      className="flex flex-col items-center gap-1 py-2.5 px-1 rounded-[12px] bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white transition-colors cursor-pointer"
                    >
                      <MonitorOff className="w-4 h-4" />
                      <span className="text-[10.5px] font-semibold">熄屏省电</span>
                    </button>

                    <button
                      onClick={() => {
                        api.runPowerAction("taskmgr");
                        setCcMenuOpen(false);
                      }}
                      className="flex flex-col items-center gap-1 py-2.5 px-1 rounded-[12px] bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white transition-colors cursor-pointer"
                    >
                      <Activity className="w-4 h-4" />
                      <span className="text-[10.5px] font-semibold">任务管理器</span>
                    </button>

                    <button
                      onClick={() => updateSettings({ layoutLocked: !settings.layoutLocked })}
                      className={`flex flex-col items-center gap-1 py-2.5 px-1 rounded-[12px] transition-colors cursor-pointer ${
                        settings.layoutLocked
                          ? "bg-[#FF9500] text-white"
                          : "bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)]"
                      }`}
                    >
                      {settings.layoutLocked ? (
                        <Lock className="w-4 h-4" />
                      ) : (
                        <Unlock className="w-4 h-4" />
                      )}
                      <span className="text-[10.5px] font-semibold">
                        {settings.layoutLocked ? "布局已锁" : "锁定布局"}
                      </span>
                    </button>

                    <button
                      onClick={() =>
                        updateSettings({
                          desktopMode: settings.desktopMode === "desktop" ? "windowed" : "desktop",
                        })
                      }
                      className="flex flex-col items-center gap-1 py-2.5 px-1 rounded-[12px] bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] transition-colors cursor-pointer"
                    >
                      <Monitor className="w-4 h-4" />
                      <span className="text-[10.5px] font-semibold">
                        {settings.desktopMode === "desktop" ? "桌面置底" : "窗口预览"}
                      </span>
                    </button>
                  </div>

                  {/* One-click Native Windows Mode + Account/Power Quick Row */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => {
                        setCcMenuOpen(false);
                        if (isTauri()) api.enterNativeWindowsMode();
                      }}
                      className="py-2 px-2.5 rounded-[11px] bg-[var(--dg-accent)] hover:opacity-92 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" /> 退回原生 Windows
                    </button>
                    <button
                      onClick={() => {
                        setCcMenuOpen(false);
                        setPowerConfirm("shutdown");
                      }}
                      className="py-2 px-2.5 rounded-[11px] bg-rose-500/14 hover:bg-rose-500 text-rose-500 hover:text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Power className="w-3.5 h-3.5" /> 电源 / 关机
                    </button>
                  </div>

                  {/* System Health + Native Windows Quick Settings Bridge */}
                  <div className="pt-2 border-t border-[var(--dg-divider)] flex items-center justify-between text-[10.5px] text-[var(--dg-fg-muted)] tabular">
                    <span>
                      CPU {Math.round(telemetry.cpuUsage)}% · RAM{" "}
                      {Math.round(telemetry.memoryPercent)}% · 内核{" "}
                      {telemetry.appMemoryMb.toFixed(0)}MB
                    </span>
                    <button
                      onClick={() => {
                        api.triggerWindowsSystemPanel("quick_settings");
                        setCcMenuOpen(false);
                      }}
                      className="text-[var(--dg-accent)] font-semibold hover:underline cursor-pointer"
                    >
                      原生 Win+A
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              data-testid="menubar-guide-btn"
              title="快捷指南与全局快捷键速查 (F1)"
              onClick={(e) => {
                e.stopPropagation();
                closeAllPopovers();
                openModal("quick_guide");
              }}
              className="w-7.5 h-7.5 rounded-lg hover:bg-[var(--dg-hover)] flex items-center justify-center text-[var(--dg-fg)] cursor-pointer transition-colors"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <button
              data-testid="menubar-search-btn"
              title="Spotlight 快速搜索 (Alt+Space)"
              onClick={(e) => {
                e.stopPropagation();
                closeAllPopovers();
                if (isTauri()) api.toggleSearchWindow();
                else showToast("Alt+Space 快速搜索");
              }}
              className="w-7.5 h-7.5 rounded-lg hover:bg-[var(--dg-hover)] flex items-center justify-center text-[var(--dg-fg)] cursor-pointer transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              data-testid="menubar-theme-btn"
              title={isDark ? "切换为 macOS 浅色毛玻璃" : "切换为 macOS 深空灰暗色"}
              onClick={(e) => {
                e.stopPropagation();
                closeAllPopovers();
                updateSettings({
                  themeStyle: isDark ? "macos-light" : "macos-dark",
                });
              }}
              className="w-7.5 h-7.5 rounded-lg hover:bg-[var(--dg-hover)] flex items-center justify-center text-[var(--dg-fg)] cursor-pointer transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              data-testid="menubar-settings-btn"
              title="系统偏好设置与控制中心"
              onClick={(e) => {
                e.stopPropagation();
                closeAllPopovers();
                openModal("settings");
              }}
              className="w-7.5 h-7.5 rounded-lg hover:bg-[var(--dg-hover)] flex items-center justify-center text-[var(--dg-fg)] cursor-pointer transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              title="打开 Windows 通知中心"
              onClick={(e) => {
                e.stopPropagation();
                closeAllPopovers();
                api.triggerWindowsSystemPanel("notifications");
              }}
              className="text-[12.5px] font-semibold tabular pl-1.5 pr-1 py-1 rounded-lg hover:bg-[var(--dg-hover)] cursor-pointer"
            >
              {clockText}
            </button>
          </div>
        </header>
      )}

      {/* Instant Floating macOS IM Notification Banner (pops <5ms on new WeChat/Epoint/QQ message, 0% idle GPU!) */}
      {imBanner && (
        <div
          data-testid="im-floating-banner"
          className="fixed top-[48px] right-4 z-[1400] w-[320px] rounded-[16px] dg-glass-strong backdrop-blur-2xl p-3 shadow-2xl border border-[#FF3B30]/35 flex items-center gap-3 text-[var(--dg-fg)] animate-[fadeIn_160ms_ease-out]"
        >
          <div className="relative w-11 h-11 rounded-[12px] bg-[var(--dg-subtle)] flex items-center justify-center shrink-0">
            {imBanner.iconUrl ? (
              <img
                src={imBanner.iconUrl}
                alt={imBanner.appName}
                draggable={false}
                className="w-9 h-9 object-contain drop-shadow-sm"
              />
            ) : (
              <MessageCircle className="w-6 h-6 text-[#34C759]" />
            )}
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF3B30] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white tabular">
              {imBanner.unreadCount > 99 ? "99+" : imBanner.unreadCount || "!"}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[12.5px] font-bold truncate flex items-center gap-1.5">
              <span>{imBanner.appName}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#FF3B30]/14 text-[#FF3B30] font-semibold">
                新消息
              </span>
            </div>
            <div className="text-[11px] text-[var(--dg-fg-muted)] mt-0.5 truncate">
              {imBanner.unreadCount > 0
                ? `收到 ${imBanner.unreadCount} 条未读消息，点击直达窗口`
                : "窗口闪烁提醒，点击立即查看"}
            </div>
          </div>
          <div className="flex flex-col gap-1 shrink-0">
            <button
              onClick={() => {
                const target = imBanner;
                setImBanner(null);
                api.clearAppUnread(target.appKey, target.hwnd || undefined);
                if (target.hwnd) {
                  api.toggleRunningWindow(target.hwnd, target.exePath);
                } else {
                  api.activateSystemTrayApp(target.pid, target.exePath || target.appName);
                }
              }}
              className="px-2.5 py-1 rounded-lg bg-[#007AFF] hover:opacity-90 text-white text-[11px] font-semibold cursor-pointer"
            >
              查看
            </button>
            <button
              onClick={() => setImBanner(null)}
              className="px-2.5 py-0.5 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] text-[10px] text-[var(--dg-fg-muted)] cursor-pointer"
            >
              忽略
            </button>
          </div>
        </div>
      )}

      {/* Layer 2: Interactive Desktop Widgets Canvas with macOS Stage Depth-of-Field */}
      <main
        data-blank-canvas="true"
        className={`relative z-10 w-full h-full dg-stage-depth ${
          activeModal && settings.depthFocus ? "dg-stage-receded" : ""
        }`}
      >
        {initialized &&
          widgets.map((w) => {
            let content: React.ReactNode = null;
            if (
              w.widgetType === "fence" ||
              w.widgetType === "custom_box" ||
              w.widgetType === "folder_portal"
            ) {
              content = <FenceWidget widget={w} />;
            } else if (w.widgetType === "todo") {
              content = <TodoWidget widget={w} />;
            } else if (w.widgetType === "calendar") {
              content = <CalendarWidget widget={w} />;
            } else if (w.widgetType === "ai_card") {
              content = <AiCardWidget widget={w} />;
            } else if (w.widgetType === "memo") {
              content = <MemoWidget widget={w} />;
            } else if (w.widgetType === "cli_tool_card") {
              content = <CliToolCardWidget widget={w} />;
            }
            if (!content) return null;
            return (
              <WidgetErrorBoundary key={w.id} title={w.title}>
                {content}
              </WidgetErrorBoundary>
            );
          })}
      </main>

      {/* Blank Desktop macOS Context Menu (viewport-clamped, zero bottom/right clipping!) */}
      {blankMenu && (
        <ContextMenuPortal
          x={blankMenu.x}
          y={blankMenu.y}
          onClose={() => setBlankMenu(null)}
          zIndex={1500}
          className="w-52 rounded-[14px] dg-glass-strong backdrop-blur-2xl p-1.5 text-xs text-[var(--dg-fg)] shadow-2xl"
        >
          <button
            onClick={() => {
              api.launchTarget("shell:MyComputerFolder");
              setBlankMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <HardDrive className="w-3.5 h-3.5" /> 打开「此电脑」
          </button>
          <button
            onClick={() => {
              autoOrganizeDesktop();
              setBlankMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <FolderKanban className="w-3.5 h-3.5" /> 一键智能整理桌面
          </button>
          <button
            onClick={() => {
              openModal("create_box");
              setBlankMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5" /> 新建自定义格子 / 组件
          </button>
          <button
            onClick={() => {
              openModal("ai_studio");
              setBlankMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> 打开 AI 创意卡片工坊
          </button>
          <button
            onClick={() => {
              openModal("picoclaw_hub");
              setBlankMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <Terminal className="w-3.5 h-3.5" /> 工具 CLI 卡片与小龙虾自动化
          </button>
          <button
            onClick={() => {
              openModal("wallpaper");
              setBlankMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <Film className="w-3.5 h-3.5" /> 更换图片 / 视频壁纸
          </button>
          <button
            onClick={() => {
              updateSettings({ petEnabled: true });
              setPetChatOpen(true);
              setBlankMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <Bot className="w-3.5 h-3.5" /> 唤醒 AI 桌面宠物对话
          </button>
          <button
            onClick={() => {
              openModal("picoclaw_hub");
              setBlankMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <Terminal className="w-3.5 h-3.5 text-[#FF4D4F]" /> 🦞 小龙虾运维 & CLI 项目中心
          </button>
          <button
            onClick={() => {
              placeMemoWidgetOnDesktop();
              setBlankMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <StickyNote className="w-3.5 h-3.5 text-[#FF9500]" /> 添加「随心记」小组件
          </button>
          <button
            onClick={() => {
              openModal("dock_manager");
              setBlankMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <Pin className="w-3.5 h-3.5" /> 固定应用与管理 Dock 栏
          </button>
          <button
            onClick={() => {
              setBlankMenu(null);
              if (isTauri()) api.enterNativeWindowsMode();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> 一键退回原生 Windows 模式
          </button>
          <div className="my-1 border-t border-[var(--dg-divider)]" />
          <button
            onClick={() => {
              updateSettings({ layoutLocked: !settings.layoutLocked });
              setBlankMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            {settings.layoutLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            {settings.layoutLocked ? "解锁桌面布局" : "锁定桌面布局"}
          </button>
          <button
            onClick={() => {
              openModal("settings");
              setBlankMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" /> 系统偏好设置与备份
          </button>
        </ContextMenuPortal>
      )}

      {/* Zero-Extra-Process AI Desktop Pet Companion */}
      {initialized && <DesktopPetWidget />}

      {/* Modals */}
      {activeModal === "ai_studio" && <AiCardStudioModal />}
      {activeModal === "wallpaper" && <WallpaperModal />}
      {activeModal === "create_box" && <CreateBoxModal />}
      {activeModal === "settings" && <SettingsBackupModal />}
      {activeModal === "dock_manager" && <DockManagerModal />}
      {activeModal === "pet_studio" && <PetStudioModal />}
      {activeModal === "picoclaw_hub" && <PicoClawHubModal />}
      {activeModal === "quick_guide" && <QuickGuideModal />}

      {/* Safe macOS Power & Account Action Confirmation Dialog */}
      {powerConfirm && (
        <div
          onClick={() => setPowerConfirm(null)}
          className="fixed inset-0 z-[2400] flex items-center justify-center bg-black/30 backdrop-blur-sm p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-[20px] dg-glass-strong backdrop-blur-2xl p-5 shadow-2xl text-[var(--dg-fg)] flex flex-col gap-3.5"
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-11 h-11 rounded-[14px] flex items-center justify-center text-white shrink-0 ${
                  powerConfirm === "shutdown"
                    ? "bg-rose-500"
                    : powerConfirm === "restart" || powerConfirm === "signout"
                    ? "bg-amber-500"
                    : "bg-[#007AFF]"
                }`}
              >
                {powerConfirm === "shutdown" ? (
                  <Power className="w-5 h-5" />
                ) : powerConfirm === "restart" ? (
                  <RotateCw className="w-5 h-5" />
                ) : powerConfirm === "signout" ? (
                  <User className="w-5 h-5" />
                ) : (
                  <Moon className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="text-[15px] font-bold">
                  {powerConfirm === "shutdown"
                    ? "确定要关闭电脑吗？"
                    : powerConfirm === "restart"
                    ? "确定要重新启动电脑吗？"
                    : powerConfirm === "signout"
                    ? `确定要注销「${accountInfo.username}」吗？`
                    : "确定要让电脑进入睡眠吗？"}
                </h3>
                <p className="text-[11.5px] text-[var(--dg-fg-muted)] mt-0.5 leading-snug">
                  DeskGoat 会先自动还原 Windows 原生任务栏与桌面图标，并安全保存所有数据。
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                onClick={() => setPowerConfirm(null)}
                className="px-4 py-1.5 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] text-xs font-semibold cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={() => {
                  const act = powerConfirm;
                  setPowerConfirm(null);
                  if (isTauri()) api.runPowerAction(act).catch((e) => showToast(String(e)));
                }}
                className={`px-4 py-1.5 rounded-xl text-white text-xs font-semibold cursor-pointer ${
                  powerConfirm === "shutdown"
                    ? "bg-rose-500 hover:opacity-90"
                    : powerConfirm === "restart" || powerConfirm === "signout"
                    ? "bg-amber-500 hover:opacity-90"
                    : "bg-[var(--dg-accent)] hover:opacity-90"
                }`}
              >
                {powerConfirm === "shutdown"
                  ? "立即关机"
                  : powerConfirm === "restart"
                  ? "立即重启"
                  : powerConfirm === "signout"
                  ? "立即注销"
                  : "进入睡眠"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Native Explorer Drag-and-Drop Overlay Hint */}
      {fileDropHint && (
        <div className="fixed top-11 left-1/2 -translate-x-1/2 z-[2900] px-4 py-1.5 rounded-full bg-[var(--dg-accent)] text-white text-xs font-semibold shadow-2xl pointer-events-none">
          {fileDropHint}
        </div>
      )}

      {/* Top Centered Toast */}
      {toast && (
        <div className="fixed top-10 left-1/2 -translate-x-1/2 z-[3000] px-4 py-1.5 rounded-full dg-pill-glass text-xs font-semibold text-[var(--dg-fg)] shadow-xl pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
};
