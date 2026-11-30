import React, { useEffect, useMemo, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  ChevronUp,
  Cpu,
  ExternalLink,
  Film,
  FolderKanban,
  FolderOpen,
  Globe,
  HardDrive,
  LayoutGrid,
  LogOut,
  Minus,
  Monitor,
  Pin,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { api, isTauri } from "../../lib/tauri";
import type {
  AppSettings,
  DockItem,
  RunningWindowItem,
  SystemSpecialIcons,
  SystemTelemetry,
} from "../../types";

interface CoreAction {
  id: string;
  label: string;
  gradient: string;
  icon: React.ReactNode;
  onClick: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
}

function normBaseName(p: string): string {
  const leaf = p.replace(/\\/g, "/").split("/").pop() || "";
  return leaf.replace(/\.(exe|lnk)$/i, "").toLowerCase();
}

export const DockApp: React.FC = () => {
  const [dockItems, setDockItems] = useState<DockItem[]>([]);
  const [runningWindows, setRunningWindows] = useState<RunningWindowItem[]>([]);
  const [specialIcons, setSpecialIcons] = useState<SystemSpecialIcons>({
    thisPc: null,
    recycleBin: null,
  });
  const [themeStyle, setThemeStyle] = useState<string>("macos-light");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const [ctxItem, setCtxItem] = useState<{ item: DockItem; idx: number; x: number } | null>(null);
  const [ctxWin, setCtxWin] = useState<{ win: RunningWindowItem; x: number } | null>(null);
  const [pcMenuX, setPcMenuX] = useState<number | null>(null);
  const [dockTransition, setDockTransition] = useState<"idle" | "leaving" | "prepare_enter">(
    "idle"
  );
  const [dropActive, setDropActive] = useState(false);

  useEffect(() => {
    if (!isTauri()) return;
    api.getWorkspaceState().then((s) => {
      setDockItems(s.dockItems);
      if (s.settings?.themeStyle) setThemeStyle(s.settings.themeStyle);
    });
    api.getSystemSpecialIcons().then((ic) => setSpecialIcons(ic)).catch(() => {});
    api.listRunningWindows().then((rw) => setRunningWindows(rw)).catch(() => {});
    api.getSystemTelemetry().then((t) => setTelemetry(t));

    const unsubs: (() => void)[] = [];
    const bind = async () => {
      unsubs.push(
        await api.onEvent<DockItem[]>("dock-items-updated", (items) => setDockItems(items))
      );
      unsubs.push(
        await api.onEvent<RunningWindowItem[]>("dock-running-apps", (rw) => setRunningWindows(rw))
      );
      unsubs.push(
        await api.onEvent<AppSettings>("settings-updated", (s) => {
          if (s.themeStyle) setThemeStyle(s.themeStyle);
        })
      );
      unsubs.push(
        await api.onEvent<SystemTelemetry>("system-telemetry", (t) => setTelemetry(t))
      );
      unsubs.push(
        await api.onEvent<{ phase: string }>("desktop-transition", (ev) => {
          if (ev.phase === "leaving") setDockTransition("leaving");
          else if (ev.phase === "prepare_enter") setDockTransition("prepare_enter");
          else if (ev.phase === "entering") setDockTransition("idle");
        })
      );
      // Native Windows Explorer drag-and-drop directly onto Dock to pin apps/files/folders!
      const dropUnlisten = await getCurrentWindow()
        .onDragDropEvent(async (event) => {
          const payload = event.payload;
          if (payload.type === "enter" || payload.type === "over") {
            setDropActive(true);
          } else if (payload.type === "leave") {
            setDropActive(false);
          } else if (payload.type === "drop") {
            setDropActive(false);
            if (!payload.paths?.length) return;
            const cur = await api.getWorkspaceState().then((s) => s.dockItems).catch(() => []);
            const next = [...cur];
            let added = 0;
            for (const p of payload.paths) {
              if (next.some((d) => d.target.toLowerCase() === p.toLowerCase())) continue;
              try {
                const info = await api.inspectSingleFile(p);
                next.push({
                  id: crypto.randomUUID(),
                  name: info.name,
                  target: info.path,
                  itemType: "app",
                  iconUrl: info.iconUrl,
                  badgeColor: null,
                  sortOrder: next.length,
                });
                added += 1;
              } catch {}
            }
            if (added > 0) {
              setDockItems(next);
              await api.saveDockItems(next);
            }
          }
        })
        .catch(() => null);
      if (dropUnlisten) unsubs.push(dropUnlisten);
    };
    bind();
    const closeCtx = () => {
      setCtxItem(null);
      setCtxWin(null);
      setPcMenuX(null);
    };
    window.addEventListener("click", closeCtx);
    return () => {
      unsubs.forEach((u) => u());
      window.removeEventListener("click", closeCtx);
    };
  }, []);

  // Match running windows against pinned Dock apps so running pinned apps show a live Apple Blue dot
  // and unpinned running apps appear in their own macOS "Running Applications" section!
  const { pinnedRunningMap, extraRunning } = useMemo(() => {
    const map = new Map<string, RunningWindowItem>();
    const matchedHwnds = new Set<number>();

    for (const item of dockItems) {
      const targetKey = normBaseName(item.target);
      const nameKey = item.name.toLowerCase();
      const match = runningWindows.find((rw) => {
        const rwKey = normBaseName(rw.exePath);
        return (
          rwKey === targetKey ||
          rw.appName.toLowerCase() === nameKey ||
          (nameKey.length >= 3 && rwKey.includes(nameKey))
        );
      });
      if (match) {
        map.set(item.id, match);
        matchedHwnds.add(match.hwnd);
      }
    }

    const extra = runningWindows.filter((rw) => !matchedHwnds.has(rw.hwnd)).slice(0, 6);
    return { pinnedRunningMap: map, extraRunning: extra };
  }, [dockItems, runningWindows]);

  const coreActions: CoreAction[] = [
    {
      id: "core-search",
      label: "Spotlight 搜索 (Alt+Space)",
      gradient: "from-[#2196F3] to-[#007AFF]",
      icon: <Search className="w-5 h-5 text-white drop-shadow-xs" />,
      onClick: () => api.toggleSearchWindow(),
    },
    {
      id: "core-pet",
      label: "AI 桌面宠物对话 (Alt+P) · 右键 AI 造宠",
      gradient: "from-[#FF6B9D] to-[#AF52DE]",
      icon: <Bot className="w-5 h-5 text-white drop-shadow-xs" />,
      onClick: () => api.triggerDesktopAction("open_pet_chat"),
      onContextMenu: (e) => {
        e.preventDefault();
        api.triggerDesktopAction("open_pet_studio");
      },
    },
    {
      id: "core-ai",
      label: "AI 卡片工坊",
      gradient: "from-[#6E6CE0] to-[#5856D6]",
      icon: <Sparkles className="w-5 h-5 text-white drop-shadow-xs" />,
      onClick: () => api.triggerDesktopAction("open_ai_studio"),
    },
    {
      id: "core-box",
      label: "新建格子与组件",
      gradient: "from-[#4CD964] to-[#28A745]",
      icon: <Plus className="w-5 h-5 text-white drop-shadow-xs" />,
      onClick: () => api.triggerDesktopAction("create_box"),
    },
    {
      id: "core-org",
      label: "智能整理桌面",
      gradient: "from-[#5AC8FA] to-[#007AFF]",
      icon: <FolderKanban className="w-5 h-5 text-white drop-shadow-xs" />,
      onClick: () => api.triggerDesktopAction("auto_organize"),
    },
    {
      id: "core-wall",
      label: "壁纸中心",
      gradient: "from-[#FFB340] to-[#FF9500]",
      icon: <Film className="w-5 h-5 text-white drop-shadow-xs" />,
      onClick: () => api.triggerDesktopAction("open_wallpaper"),
    },
    {
      id: "core-tray",
      label: "呼出原生托盘 (Alt+T) · 右键网络音量",
      gradient: "from-[#64D2FF] to-[#0A84FF]",
      icon: <ChevronUp className="w-5 h-5 text-white drop-shadow-xs" />,
      onClick: () => api.triggerWindowsSystemPanel("tray"),
      onContextMenu: (e) => {
        e.preventDefault();
        api.triggerWindowsSystemPanel("quick_settings");
      },
    },
    {
      id: "core-native",
      label: "一键退回原生 Windows 模式 (Alt+Shift+W)",
      gradient: "from-[#5E5CE6] to-[#3634A3]",
      icon: <LogOut className="w-4.5 h-4.5 text-white drop-shadow-xs" />,
      onClick: () => api.enterNativeWindowsMode(),
    },
    {
      id: "core-set",
      label: "系统偏好设置",
      gradient: "from-[#A1A1A6] to-[#6E6E73]",
      icon: <Settings className="w-5 h-5 text-white drop-shadow-xs" />,
      onClick: () => api.triggerDesktopAction("open_settings"),
    },
  ];

  const getScale = (index: number) => {
    if (hoverIdx === null) return 1;
    const dist = Math.abs(index - hoverIdx);
    if (dist === 0) return 1.32;
    if (dist === 1) return 1.15;
    if (dist === 2) return 1.05;
    return 1;
  };

  const getLift = (index: number) => {
    if (hoverIdx === null) return 0;
    const dist = Math.abs(index - hoverIdx);
    if (dist === 0) return -10;
    if (dist === 1) return -5;
    if (dist === 2) return -2;
    return 0;
  };

  const handleMoveDockItem = async (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= dockItems.length) return;
    const copy = [...dockItems];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    const next = copy.map((d, i) => ({ ...d, sortOrder: i }));
    setDockItems(next);
    await api.saveDockItems(next);
    setCtxItem(null);
  };

  const handleRemoveDockItem = async (id: string) => {
    const next = dockItems
      .filter((d) => d.id !== id)
      .map((d, i) => ({ ...d, sortOrder: i }));
    setDockItems(next);
    await api.saveDockItems(next);
    setCtxItem(null);
  };

  const handlePinRunningApp = async (win: RunningWindowItem) => {
    if (dockItems.some((d) => d.target.toLowerCase() === win.exePath.toLowerCase())) {
      setCtxWin(null);
      return;
    }
    const next: DockItem[] = [
      ...dockItems,
      {
        id: crypto.randomUUID(),
        name: win.appName,
        target: win.exePath,
        itemType: "app",
        iconUrl: win.iconUrl,
        badgeColor: null,
        sortOrder: dockItems.length,
      },
    ];
    setDockItems(next);
    await api.saveDockItems(next);
    setCtxWin(null);
  };

  const handlePinAppDirect = async () => {
    const picked = await api.pickFile({
      title: "固定应用或快捷方式到 Dock 栏",
      filters: [{ name: "应用与快捷方式", extensions: ["exe", "lnk", "url", "bat"] }],
    });
    if (!picked) return;
    try {
      const info = await api.inspectSingleFile(picked);
      const next: DockItem[] = [
        ...dockItems,
        {
          id: crypto.randomUUID(),
          name: info.name,
          target: info.path,
          itemType: "app",
          iconUrl: info.iconUrl,
          badgeColor: null,
          sortOrder: dockItems.length,
        },
      ];
      setDockItems(next);
      await api.saveDockItems(next);
    } catch {}
  };

  const themeClass =
    themeStyle === "macos-dark"
      ? "dg-theme-macos-dark"
      : themeStyle === "macos-clear"
      ? "dg-theme-macos-clear"
      : "dg-theme-macos-light";

  const pcScale = getScale(0);
  const pcLift = getLift(0);
  const runningStartIdx = dockItems.length + 2;
  const coreStartIdx = runningStartIdx + extraRunning.length + (extraRunning.length > 0 ? 1 : 0);

  return (
    <div
      onMouseLeave={() => setHoverIdx(null)}
      className={`w-screen h-screen flex items-end justify-center pt-10 pb-2 px-3 bg-transparent overflow-visible ${themeClass}`}
    >
      <div
        className={`relative flex items-center gap-1.5 px-3 py-2 rounded-[20px] dg-dock-glass dg-dock-transition max-w-full ${
          dockTransition === "leaving"
            ? "dg-dock-leaving"
            : dockTransition === "prepare_enter"
            ? "dg-dock-prepare"
            : ""
        } ${dropActive ? "ring-2 ring-[var(--dg-accent)] scale-[1.02]" : ""}`}
      >
        {/* Slot #0 (macOS Finder Position): Dedicated "此电脑 (我的电脑)" Native Shortcut */}
        <div className="relative flex flex-col items-center">
          {hoverIdx === 0 && (
            <div className="absolute -top-9 px-2.5 py-1 rounded-lg dg-pill-glass text-[11px] font-medium text-[var(--dg-fg)] whitespace-nowrap shadow-lg pointer-events-none">
              此电脑（右键更多系统入口）
            </div>
          )}
          <button
            onMouseEnter={() => setHoverIdx(0)}
            onClick={() => api.launchTarget("shell:MyComputerFolder")}
            onContextMenu={(e) => {
              e.preventDefault();
              setCtxItem(null);
              setCtxWin(null);
              setPcMenuX(e.clientX);
            }}
            style={{
              transform: `translate3d(0, ${pcLift}px, 0) scale(${pcScale})`,
              transition: "transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1)",
            }}
            className="w-10 h-10 rounded-[11px] flex items-center justify-center cursor-pointer will-change-transform"
          >
            {specialIcons.thisPc ? (
              <img
                src={specialIcons.thisPc}
                alt="此电脑"
                draggable={false}
                className="w-9 h-9 object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.25)]"
              />
            ) : (
              <div className="w-10 h-10 rounded-[11px] bg-gradient-to-b from-[#42A5F5] to-[#007AFF] flex items-center justify-center shadow-md">
                <Monitor className="w-5 h-5 text-white" />
              </div>
            )}
          </button>
          <span className="mt-1 w-1.5 h-1 rounded-full bg-[var(--dg-accent)]" />
        </div>

        {/* Pinned Windows Applications — crisp 128x128 Retina icons + live running indicator! */}
        {dockItems.map((item, idx) => {
          const slot = idx + 1;
          const scale = getScale(slot);
          const lift = getLift(slot);
          const running = pinnedRunningMap.get(item.id);
          return (
            <div key={item.id} className="relative flex flex-col items-center">
              {hoverIdx === slot && (
                <div className="absolute -top-9 px-2.5 py-1 rounded-lg dg-pill-glass text-[11px] font-medium text-[var(--dg-fg)] whitespace-nowrap shadow-lg pointer-events-none max-w-[220px] truncate">
                  {running ? `${item.name} · 运行中` : item.name}
                </div>
              )}
              <button
                onMouseEnter={() => setHoverIdx(slot)}
                onClick={() =>
                  running ? api.toggleRunningWindow(running.hwnd) : api.launchTarget(item.target)
                }
                onContextMenu={(e) => {
                  e.preventDefault();
                  setPcMenuX(null);
                  setCtxWin(null);
                  setCtxItem({ item, idx, x: e.clientX });
                }}
                style={{
                  transform: `translate3d(0, ${lift}px, 0) scale(${scale})`,
                  transition: "transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1)",
                }}
                className="w-10 h-10 rounded-[11px] flex items-center justify-center cursor-pointer will-change-transform"
              >
                {item.iconUrl ? (
                  <img
                    src={item.iconUrl}
                    alt={item.name}
                    draggable={false}
                    className="w-9 h-9 object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.28)]"
                  />
                ) : item.itemType === "url" ? (
                  <Globe className="w-7 h-7 text-[var(--dg-accent)]" />
                ) : (
                  <LayoutGrid className="w-7 h-7 text-[var(--dg-fg-sec)]" />
                )}
              </button>
              <span
                className={`mt-1 h-1 rounded-full transition-all ${
                  running?.isActive
                    ? "w-3 bg-[var(--dg-accent)]"
                    : running
                    ? "w-1.5 bg-[var(--dg-fg)]"
                    : "w-1 bg-transparent"
                }`}
              />
            </div>
          );
        })}

        <button
          title="固定应用到 Dock 栏（左键打开应用库 · 右键选本地文件 · 也支持直接拖放）"
          onClick={() => api.triggerDesktopAction("open_dock_manager")}
          onContextMenu={(e) => {
            e.preventDefault();
            handlePinAppDirect();
          }}
          className="w-7 h-7 rounded-full bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-dashed border-[var(--dg-outline)] flex items-center justify-center text-[var(--dg-fg-sec)] transition-colors cursor-pointer mb-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>

        {/* Live Running Windows Applications (true macOS Dock taskbar replacement!) */}
        {extraRunning.length > 0 && (
          <>
            <div className="w-[1px] h-9 bg-[var(--dg-divider)] mx-0.5 mb-1.5" />
            {extraRunning.map((rw, idx) => {
              const slot = runningStartIdx + idx;
              const scale = getScale(slot);
              const lift = getLift(slot);
              return (
                <div key={rw.hwnd} className="relative flex flex-col items-center">
                  {hoverIdx === slot && (
                    <div className="absolute -top-9 px-2.5 py-1 rounded-lg dg-pill-glass text-[11px] font-medium text-[var(--dg-fg)] whitespace-nowrap shadow-lg pointer-events-none max-w-[240px] truncate">
                      {rw.title}
                    </div>
                  )}
                  <button
                    onMouseEnter={() => setHoverIdx(slot)}
                    onClick={() => api.toggleRunningWindow(rw.hwnd)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setPcMenuX(null);
                      setCtxItem(null);
                      setCtxWin({ win: rw, x: e.clientX });
                    }}
                    style={{
                      transform: `translate3d(0, ${lift}px, 0) scale(${scale})`,
                      transition: "transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1)",
                    }}
                    className={`w-10 h-10 rounded-[11px] flex items-center justify-center cursor-pointer will-change-transform ${
                      rw.isMinimized ? "opacity-65" : "opacity-100"
                    }`}
                  >
                    {rw.iconUrl ? (
                      <img
                        src={rw.iconUrl}
                        alt={rw.appName}
                        draggable={false}
                        className="w-9 h-9 object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.28)]"
                      />
                    ) : (
                      <LayoutGrid className="w-7 h-7 text-[var(--dg-fg-sec)]" />
                    )}
                  </button>
                  <span
                    className={`mt-1 h-1 rounded-full transition-all ${
                      rw.isActive ? "w-3 bg-[var(--dg-accent)]" : "w-1.5 bg-[var(--dg-fg)]/75"
                    }`}
                  />
                </div>
              );
            })}
          </>
        )}

        {/* Authentic macOS Dock Divider */}
        <div className="w-[1px] h-9 bg-[var(--dg-divider)] mx-0.5 mb-1.5" />

        {/* Restrained macOS System Utility Icons */}
        {coreActions.map((act, idx) => {
          const globalIdx = coreStartIdx + idx;
          const scale = getScale(globalIdx);
          const lift = getLift(globalIdx);
          return (
            <div key={act.id} className="relative flex flex-col items-center">
              {hoverIdx === globalIdx && (
                <div className="absolute -top-9 px-2.5 py-1 rounded-lg dg-pill-glass text-[11px] font-medium text-[var(--dg-fg)] whitespace-nowrap shadow-lg pointer-events-none">
                  {act.label}
                </div>
              )}
              <button
                onMouseEnter={() => setHoverIdx(globalIdx)}
                onClick={act.onClick}
                onContextMenu={act.onContextMenu}
                style={{
                  transform: `translate3d(0, ${lift}px, 0) scale(${scale})`,
                  transition: "transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1)",
                }}
                className={`w-9 h-9 rounded-[10px] bg-gradient-to-b ${act.gradient} flex items-center justify-center shadow-[0_4px_10px_rgba(0,0,0,0.22),inset_0_0.5px_0_rgba(255,255,255,0.45)] cursor-pointer will-change-transform mb-1.5`}
              >
                {act.icon}
              </button>
            </div>
          );
        })}

        {telemetry && (
          <>
            <div className="w-[1px] h-9 bg-[var(--dg-divider)] mx-0.5 mb-1.5" />
            <div className="px-2 py-1 mb-1.5 rounded-xl bg-[var(--dg-subtle)] flex flex-col items-end justify-center text-[10px] leading-tight text-[var(--dg-fg-sec)] tabular">
              <span className="flex items-center gap-1 text-[var(--dg-fg)] font-semibold">
                <Cpu className="w-2.5 h-2.5" /> {Math.round(telemetry.cpuUsage)}%
              </span>
              <span>RAM {Math.round(telemetry.memoryPercent)}%</span>
            </div>
          </>
        )}
      </div>

      {/* Right-click menu for pinned user apps */}
      {ctxItem && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ position: "fixed", left: Math.max(12, ctxItem.x - 84), bottom: 82 }}
          className="w-48 rounded-xl dg-pill-glass p-1 text-xs text-[var(--dg-fg)] shadow-xl z-50 flex flex-col gap-0.5"
        >
          <button
            onClick={() => {
              api.launchTarget(ctxItem.item.target);
              setCtxItem(null);
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" /> 打开「{ctxItem.item.name}」
          </button>
          {ctxItem.item.itemType !== "url" && (
            <button
              onClick={() => {
                api.revealInExplorer(ctxItem.item.target);
                setCtxItem(null);
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" /> 在资源管理器中显示
            </button>
          )}
          <div className="flex gap-1 px-1 py-0.5 border-t border-[var(--dg-divider)] mt-0.5 pt-1">
            <button
              disabled={ctxItem.idx === 0}
              onClick={() => handleMoveDockItem(ctxItem.idx, -1)}
              className="flex-1 flex items-center justify-center gap-1 py-1 rounded-md hover:bg-[var(--dg-hover)] disabled:opacity-35 cursor-pointer"
            >
              <ArrowLeft className="w-3 h-3" /> 左移
            </button>
            <button
              disabled={ctxItem.idx === dockItems.length - 1}
              onClick={() => handleMoveDockItem(ctxItem.idx, 1)}
              className="flex-1 flex items-center justify-center gap-1 py-1 rounded-md hover:bg-[var(--dg-hover)] disabled:opacity-35 cursor-pointer"
            >
              右移 <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <button
            onClick={() => handleRemoveDockItem(ctxItem.item.id)}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-rose-500 hover:text-white text-rose-500 text-left border-t border-[var(--dg-divider)] mt-0.5 pt-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> 从 Dock 移除
          </button>
        </div>
      )}

      {/* Right-click menu for live running windows */}
      {ctxWin && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ position: "fixed", left: Math.max(12, ctxWin.x - 68), bottom: 82 }}
          className="w-44 rounded-xl dg-pill-glass p-1 text-xs text-[var(--dg-fg)] shadow-xl z-50 flex flex-col gap-0.5"
        >
          <button
            onClick={() => {
              api.toggleRunningWindow(ctxWin.win.hwnd);
              setCtxWin(null);
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" /> 切换 / 还原窗口
          </button>
          <button
            onClick={() => {
              api.minimizeRunningWindow(ctxWin.win.hwnd);
              setCtxWin(null);
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" /> 最小化窗口
          </button>
          <button
            onClick={() => handlePinRunningApp(ctxWin.win)}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <Pin className="w-3.5 h-3.5" /> 固定到 Dock 栏
          </button>
          <button
            onClick={() => {
              api.closeRunningWindow(ctxWin.win.hwnd);
              setCtxWin(null);
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-rose-500 hover:text-white text-rose-500 text-left border-t border-[var(--dg-divider)] mt-0.5 pt-1.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" /> 关闭窗口
          </button>
        </div>
      )}

      {/* Right-click menu for "此电脑 (我的电脑)" */}
      {pcMenuX !== null && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ position: "fixed", left: Math.max(12, pcMenuX - 24), bottom: 82 }}
          className="w-44 rounded-xl dg-pill-glass p-1 text-xs text-[var(--dg-fg)] shadow-xl z-50 flex flex-col gap-0.5"
        >
          <button
            onClick={() => {
              api.launchTarget("shell:MyComputerFolder");
              setPcMenuX(null);
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <Monitor className="w-3.5 h-3.5" /> 打开「此电脑」
          </button>
          <button
            onClick={() => {
              api.launchTarget("shell:RecycleBinFolder");
              setPcMenuX(null);
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> 打开「回收站」
          </button>
          <button
            onClick={() => {
              api.launchTarget("diskmgmt.msc");
              setPcMenuX(null);
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <HardDrive className="w-3.5 h-3.5" /> 磁盘管理
          </button>
          <button
            onClick={() => {
              api.launchTarget("ms-settings:about");
              setPcMenuX(null);
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> 系统信息与属性
          </button>
        </div>
      )}
    </div>
  );
};
