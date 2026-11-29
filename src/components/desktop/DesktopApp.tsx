import React, { useEffect, useMemo, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Activity,
  Battery,
  BatteryCharging,
  Bell,
  ChevronUp,
  ClipboardList,
  Copy,
  Cpu,
  Film,
  FolderKanban,
  HardDrive,
  Layers,
  LayoutGrid,
  Leaf,
  Lock,
  Monitor,
  MonitorOff,
  Pin,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Moon,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useDeskStore } from "../../store/useDeskStore";
import { WallpaperLayer } from "./WallpaperLayer";
import { FenceWidget } from "./FenceWidget";
import { TodoWidget } from "./TodoWidget";
import { CalendarWidget } from "./CalendarWidget";
import { AiCardWidget } from "./AiCardWidget";
import { AiCardStudioModal } from "../modals/AiCardStudioModal";
import { WallpaperModal } from "../modals/WallpaperModal";
import { CreateBoxModal } from "../modals/CreateBoxModal";
import { SettingsBackupModal } from "../modals/SettingsBackupModal";
import { api, isTauri } from "../../lib/tauri";
import type {
  AppSettings,
  AudioState,
  ClipboardItem,
  FullWorkspaceState,
  SystemTelemetry,
  SystemTrayApp,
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
  const [fileDropHint, setFileDropHint] = useState<string | null>(null);
  const [quickLayoutName, setQuickLayoutName] = useState("");

  const closeAllPopovers = () => {
    setBlankMenu(null);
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
    const tid = setInterval(() => {
      if (!document.hidden && !useDeskStore.getState().mediaPaused) {
        refreshTrayApps();
      }
    }, 45000);
    return () => clearInterval(tid);
  }, [hydrate]);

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
        await api.onEvent<string>("desktop-action", (act) => {
          if (act === "open_ai_studio") openModal("ai_studio");
          else if (act === "open_wallpaper") openModal("wallpaper");
          else if (act === "open_settings") openModal("settings");
          else if (act === "create_box") openModal("create_box");
          else if (act === "auto_organize") autoOrganizeDesktop();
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
    autoOrganizeDesktop,
  ]);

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

  return (
    <div
      style={rootOpticalVars}
      onContextMenu={(e) => {
        if ((e.target as HTMLElement).dataset.blankCanvas === "true") {
          e.preventDefault();
          setBlankMenu({ x: e.clientX, y: e.clientY });
        }
      }}
      className={`relative w-screen h-screen overflow-hidden ${themeClass}`}
    >
      {/* Layer 0: Authentic macOS Scenic Photographic / Video Wallpaper */}
      <WallpaperLayer />

      {/* Layer 1: Authentic macOS Translucent Top Menu Bar (zero rainbow neon, pure Apple restraint!) */}
      {settings.showTopBar && (
        <header
          data-tauri-drag-region={settings.desktopMode === "windowed" ? "" : undefined}
          className="fixed top-0 inset-x-0 z-[900] h-[34px] px-4 dg-menubar flex items-center justify-between text-[12px] text-[var(--dg-fg)]"
        >
          {/* Left macOS Menu Items */}
          <div className="flex items-center gap-1">
            <div className="flex items-center gap-1.5 pr-2 font-bold tracking-[-0.02em]">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--dg-accent)]" />
              DeskGoat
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
                className={`hidden md:flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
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
              AI 卡片工坊
            </button>

            <button
              onClick={() => openModal("wallpaper")}
              className="hidden lg:flex items-center gap-1 px-2.5 py-1 rounded-md hover:bg-[var(--dg-hover)] font-medium transition-colors cursor-pointer"
            >
              <Film className="w-3.5 h-3.5 text-[var(--dg-fg-sec)]" />
              壁纸中心
            </button>
          </div>

          {/* Right macOS Menu Bar Status Icons + Windows System Tray Compatibility Cluster */}
          <div className="flex items-center gap-1">
            {/* Live Windows System Tray Mirrored Icons (top 4 promoted/active tray apps) */}
            {trayApps.length > 0 && (
              <div className="hidden lg:flex items-center gap-0.5 pr-1 mr-0.5 border-r border-[var(--dg-divider)]">
                {trayApps.slice(0, 4).map((ta) => (
                  <button
                    key={ta.id}
                    title={`${ta.tooltip}（点击切出窗口）`}
                    onClick={() => api.activateSystemTrayApp(ta.pid, ta.exePath)}
                    className="w-6 h-6 rounded-md hover:bg-[var(--dg-hover)] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {ta.iconUrl ? (
                      <img
                        src={ta.iconUrl}
                        alt={ta.name}
                        draggable={false}
                        className="w-4 h-4 object-contain"
                      />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-[var(--dg-accent)]" />
                    )}
                  </button>
                ))}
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
                <div className="absolute top-8 right-0 w-80 rounded-[16px] dg-glass-strong backdrop-blur-2xl p-3 shadow-2xl flex flex-col gap-2.5 z-[1200] text-[var(--dg-fg)]">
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
                      <div className="grid grid-cols-4 gap-1 max-h-52 overflow-y-auto dg-scroll">
                        {trayApps.map((ta) => (
                          <button
                            key={ta.id}
                            title={ta.tooltip}
                            onClick={() => {
                              api.activateSystemTrayApp(ta.pid, ta.exePath);
                              setTrayMenuOpen(false);
                            }}
                            className="flex flex-col items-center gap-1 p-1.5 rounded-xl hover:bg-[var(--dg-hover)] transition-colors cursor-pointer min-w-0"
                          >
                            <div className="w-7 h-7 flex items-center justify-center shrink-0">
                              {ta.iconUrl ? (
                                <img
                                  src={ta.iconUrl}
                                  alt={ta.name}
                                  draggable={false}
                                  className="w-6 h-6 object-contain drop-shadow-xs"
                                />
                              ) : (
                                <HardDrive className="w-5 h-5 text-[var(--dg-accent)]" />
                              )}
                            </div>
                            <span className="w-full text-center text-[10px] font-medium truncate">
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

            <div className="hidden md:flex items-center gap-1.5 px-1.5 py-0.5 rounded-md text-[11px] text-[var(--dg-fg-sec)] tabular">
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
                          ? "bg-amber-500/20 text-amber-600 dark:text-amber-300"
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
              title="Spotlight 快速搜索 (Alt+Space)"
              onClick={() => (isTauri() ? api.toggleSearchWindow() : showToast("Alt+Space 快速搜索"))}
              className="p-1.5 rounded-md hover:bg-[var(--dg-hover)] text-[var(--dg-fg)] cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
            </button>

            <button
              title={isDark ? "切换为 macOS 浅色毛玻璃" : "切换为 macOS 深空灰暗色"}
              onClick={() =>
                updateSettings({
                  themeStyle: isDark ? "macos-light" : "macos-dark",
                })
              }
              className="p-1.5 rounded-md hover:bg-[var(--dg-hover)] text-[var(--dg-fg)] cursor-pointer"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <button
              title="系统偏好设置与控制中心"
              onClick={() => openModal("settings")}
              className="p-1.5 rounded-md hover:bg-[var(--dg-hover)] text-[var(--dg-fg)] cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>

            <button
              title="打开 Windows 通知中心"
              onClick={() => api.triggerWindowsSystemPanel("notifications")}
              className="text-[12px] font-semibold tabular pl-1 pr-0.5 py-0.5 rounded-md hover:bg-[var(--dg-hover)] cursor-pointer"
            >
              {clockText}
            </button>
          </div>
        </header>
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
            if (
              w.widgetType === "fence" ||
              w.widgetType === "custom_box" ||
              w.widgetType === "folder_portal"
            ) {
              return <FenceWidget key={w.id} widget={w} />;
            }
            if (w.widgetType === "todo") {
              return <TodoWidget key={w.id} widget={w} />;
            }
            if (w.widgetType === "calendar") {
              return <CalendarWidget key={w.id} widget={w} />;
            }
            if (w.widgetType === "ai_card") {
              return <AiCardWidget key={w.id} widget={w} />;
            }
            return null;
          })}
      </main>

      {/* Blank Desktop macOS Context Menu */}
      {blankMenu && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ position: "fixed", left: blankMenu.x, top: blankMenu.y, zIndex: 1500 }}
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
              openModal("wallpaper");
              setBlankMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <Film className="w-3.5 h-3.5" /> 更换图片 / 视频壁纸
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
        </div>
      )}

      {/* Modals */}
      {activeModal === "ai_studio" && <AiCardStudioModal />}
      {activeModal === "wallpaper" && <WallpaperModal />}
      {activeModal === "create_box" && <CreateBoxModal />}
      {activeModal === "settings" && <SettingsBackupModal />}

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
