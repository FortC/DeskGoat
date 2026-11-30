import React, { useEffect, useMemo, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ArrowLeft,
  ArrowRight,
  BellOff,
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
  MessageCircle,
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
  AppUnreadAlert,
  DockItem,
  RunningWindowItem,
  SystemSpecialIcons,
  SystemTelemetry,
  SystemTrayApp,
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

function matchesAlertToApp(
  alert: AppUnreadAlert,
  targetOrExe: string,
  name: string,
  hwnd?: number
): boolean {
  if (hwnd && alert.hwnd && alert.hwnd === hwnd) return true;
  const aKey = alert.appKey.toLowerCase();
  const aExe = normBaseName(alert.exePath || "");
  const aName = alert.appName.toLowerCase();
  const bExe = normBaseName(targetOrExe || "");
  const bName = name.toLowerCase();
  if (aKey && bExe && (aKey === bExe || bExe.includes(aKey) || aKey.includes(bExe))) return true;
  if (aExe && bExe && aExe === bExe) return true;
  if (aName && bName && (aName === bName || bName.includes(aName) || aName.includes(bName)))
    return true;
  // Common Chinese / English IM aliases (WeChat / 微信, Epoint / 新点, WXWork / 企业微信, QQ)
  if (
    (aKey.includes("wechat") || aKey.includes("weixin")) &&
    (bName.includes("微信") || bExe.includes("wechat") || bExe.includes("weixin"))
  ) {
    return true;
  }
  if (
    (aKey.includes("epoint") || aName.includes("新点")) &&
    (bName.includes("新点") || bExe.includes("epoint") || bName.includes("协同通"))
  ) {
    return true;
  }
  if (
    (aKey.includes("wxwork") || aName.includes("企业微信")) &&
    (bName.includes("企业微信") || bExe.includes("wxwork"))
  ) {
    return true;
  }
  return false;
}

const UnreadBadge: React.FC<{ count: number }> = ({ count }) => (
  <span
    data-testid="dock-unread-badge"
    className="pointer-events-none absolute -top-1.5 -right-1.5 z-20 flex items-center justify-center"
  >
    <span className="absolute inset-0 rounded-full bg-[#FF3B30]/80 dg-unread-sonar" />
    {count > 0 ? (
      <span className="relative min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#FF3B30] text-white text-[10.5px] font-bold leading-none flex items-center justify-center shadow-[0_2px_8px_rgba(255,59,48,0.65)] ring-[1.8px] ring-white/95 tabular">
        {count > 99 ? "99+" : count}
      </span>
    ) : (
      <span className="relative w-3.5 h-3.5 rounded-full bg-[#FF3B30] shadow-[0_2px_8px_rgba(255,59,48,0.65)] ring-[1.8px] ring-white/95" />
    )}
  </span>
);

export const DockApp: React.FC = () => {
  const [dockItems, setDockItems] = useState<DockItem[]>([]);
  const [runningWindows, setRunningWindows] = useState<RunningWindowItem[]>([]);
  const [trayApps, setTrayApps] = useState<SystemTrayApp[]>([]);
  const [unreadAlerts, setUnreadAlerts] = useState<AppUnreadAlert[]>([]);
  const [specialIcons, setSpecialIcons] = useState<SystemSpecialIcons>({
    thisPc: null,
    recycleBin: null,
  });
  const [themeStyle, setThemeStyle] = useState<string>("macos-light");
  const [dockPosition, setDockPosition] = useState<string>("bottom");
  const [dockScale, setDockScale] = useState<number>(1.12);
  const [vpWidth, setVpWidth] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 1600
  );
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const [ctxItem, setCtxItem] = useState<{ item: DockItem; idx: number; x: number } | null>(null);
  const [ctxWin, setCtxWin] = useState<{ win: RunningWindowItem; x: number } | null>(null);
  const [ctxTray, setCtxTray] = useState<{ app: SystemTrayApp; x: number } | null>(null);
  const [pcMenuX, setPcMenuX] = useState<number | null>(null);
  const [dockTransition, setDockTransition] = useState<"idle" | "leaving" | "prepare_enter">(
    "idle"
  );
  const [dropActive, setDropActive] = useState(false);

  const hasCtxMenu = Boolean(ctxItem || ctxWin || ctxTray || pcMenuX !== null);

  // Dynamically expand OS Dock window headroom while a context menu is open (0 clipping, 0 idle click capture!)
  useEffect(() => {
    if (!isTauri()) return;
    api.setDockMenuExpanded(hasCtxMenu).catch(() => {});
    if (hasCtxMenu) setHoverIdx(null);
  }, [hasCtxMenu]);

  useEffect(() => {
    if (!isTauri()) return;
    api.getWorkspaceState().then((s) => {
      setDockItems(s.dockItems);
      if (s.settings?.themeStyle) setThemeStyle(s.settings.themeStyle);
      if (s.settings?.dockPosition) setDockPosition(s.settings.dockPosition);
      if (typeof s.settings?.dockScale === "number") setDockScale(s.settings.dockScale);
    });
    api.getSystemSpecialIcons().then((ic) => setSpecialIcons(ic)).catch(() => {});
    api.listRunningWindows().then((rw) => setRunningWindows(rw)).catch(() => {});
    api.listSystemTrayApps().then((ta) => setTrayApps(ta)).catch(() => {});
    api.listUnreadAlerts().then((al) => setUnreadAlerts(al)).catch(() => {});
    api.getSystemTelemetry().then((t) => setTelemetry(t));

    const trayTimer = setInterval(() => {
      api.listSystemTrayApps().then((ta) => setTrayApps(ta)).catch(() => {});
    }, 15000);

    const unsubs: (() => void)[] = [];
    const bind = async () => {
      unsubs.push(
        await api.onEvent<DockItem[]>("dock-items-updated", (items) => setDockItems(items))
      );
      unsubs.push(
        await api.onEvent<RunningWindowItem[]>("dock-running-apps", (rw) => setRunningWindows(rw))
      );
      unsubs.push(
        await api.onEvent<AppUnreadAlert[]>("im-unread-updated", (alerts) =>
          setUnreadAlerts(alerts)
        )
      );
      unsubs.push(
        await api.onEvent<AppSettings>("settings-updated", (s) => {
          if (s.themeStyle) setThemeStyle(s.themeStyle);
          if (s.dockPosition) setDockPosition(s.dockPosition);
          if (typeof s.dockScale === "number") setDockScale(s.dockScale);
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
      setCtxTray(null);
      setPcMenuX(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCtx();
    };
    const onResize = () => setVpWidth(window.innerWidth);
    window.addEventListener("click", closeCtx);
    window.addEventListener("blur", closeCtx);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      clearInterval(trayTimer);
      unsubs.forEach((u) => u());
      window.removeEventListener("click", closeCtx);
      window.removeEventListener("blur", closeCtx);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  // Match running windows & resident tray apps against pinned Dock apps so running pinned apps
  // show a live Apple Blue dot, while unpinned running windows + background tray resident apps
  // populate the expanded bottom-middle "驻留应用" section!
  const {
    pinnedRunningMap,
    pinnedUnreadMap,
    extraRunning,
    extraUnreadMap,
    residentTrayApps,
    trayUnreadMap,
    trayOnlyUnreads,
  } = useMemo(() => {
    const map = new Map<string, RunningWindowItem>();
    const pinnedUnread = new Map<string, AppUnreadAlert>();
    const matchedHwnds = new Set<number>();
    const matchedExeKeys = new Set<string>();
    const matchedAlertKeys = new Set<string>();

    for (const item of dockItems) {
      const targetKey = normBaseName(item.target);
      const nameKey = item.name.toLowerCase();
      if (targetKey) matchedExeKeys.add(targetKey);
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
        const mk = normBaseName(match.exePath);
        if (mk) matchedExeKeys.add(mk);
      }
      const alertMatch = unreadAlerts.find((al) =>
        matchesAlertToApp(al, item.target, item.name, match?.hwnd)
      );
      if (alertMatch) {
        pinnedUnread.set(item.id, alertMatch);
        matchedAlertKeys.add(alertMatch.appKey);
      } else if (match?.hasUnread) {
        pinnedUnread.set(item.id, {
          appKey: normBaseName(match.exePath) || item.id,
          appName: item.name,
          exePath: match.exePath,
          hwnd: match.hwnd,
          pid: match.pid,
          iconUrl: match.iconUrl ?? item.iconUrl,
          unreadCount: match.unreadCount || 0,
          isFlashing: Boolean(match.isFlashing),
          source: "window",
          updatedAt: 0,
        });
      }
    }

    // Expanded capacity: up to 18 unpinned running windows (was 6!)
    const extra = runningWindows.filter((rw) => !matchedHwnds.has(rw.hwnd)).slice(0, 18);
    const extraUnread = new Map<number, AppUnreadAlert>();
    for (const rw of extra) {
      const rk = normBaseName(rw.exePath);
      if (rk) matchedExeKeys.add(rk);
      const alertMatch = unreadAlerts.find((al) =>
        matchesAlertToApp(al, rw.exePath, rw.appName, rw.hwnd)
      );
      if (alertMatch) {
        extraUnread.set(rw.hwnd, alertMatch);
        matchedAlertKeys.add(alertMatch.appKey);
      } else if (rw.hasUnread) {
        extraUnread.set(rw.hwnd, {
          appKey: rk,
          appName: rw.appName,
          exePath: rw.exePath,
          hwnd: rw.hwnd,
          pid: rw.pid,
          iconUrl: rw.iconUrl,
          unreadCount: rw.unreadCount || 0,
          isFlashing: Boolean(rw.isFlashing),
          source: "window",
          updatedAt: 0,
        });
      }
    }

    // Resident background tray apps (e.g. WeChat / Epoint / QQ / DingTalk minimized to tray!)
    const trayUnread = new Map<string, AppUnreadAlert>();
    const residentCandidates: SystemTrayApp[] = [];
    for (const ta of trayApps) {
      const tk = normBaseName(ta.exePath);
      if (!tk || matchedExeKeys.has(tk)) continue;
      if (
        dockItems.some((d) => d.name.toLowerCase() === ta.name.toLowerCase()) ||
        extra.some((rw) => rw.appName.toLowerCase() === ta.name.toLowerCase())
      ) {
        continue;
      }
      matchedExeKeys.add(tk);
      const alertMatch = unreadAlerts.find((al) => matchesAlertToApp(al, ta.exePath, ta.name));
      if (alertMatch) {
        trayUnread.set(ta.id, alertMatch);
        matchedAlertKeys.add(alertMatch.appKey);
      }
      residentCandidates.push(ta);
    }
    // Prioritize tray apps that have unread messages first, then keep up to 10 resident tray apps
    residentCandidates.sort((a, b) => {
      const au = trayUnread.has(a.id) ? 1 : 0;
      const bu = trayUnread.has(b.id) ? 1 : 0;
      return bu - au;
    });
    const isCompactVp = vpWidth < 1450;
    const maxTraySlots = isCompactVp
      ? Math.max(4, Math.min(7, 16 - extra.length))
      : Math.max(5, Math.min(10, 22 - extra.length));
    const residentTray = residentCandidates.slice(0, maxTraySlots);

    const trayUnreads = unreadAlerts
      .filter((al) => !matchedAlertKeys.has(al.appKey))
      .slice(0, 8);

    return {
      pinnedRunningMap: map,
      pinnedUnreadMap: pinnedUnread,
      extraRunning: extra,
      extraUnreadMap: extraUnread,
      residentTrayApps: residentTray,
      trayUnreadMap: trayUnread,
      trayOnlyUnreads: trayUnreads,
    };
  }, [dockItems, runningWindows, trayApps, unreadAlerts, vpWidth]);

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

  const handlePinTrayApp = async (ta: SystemTrayApp) => {
    if (!ta.exePath || dockItems.some((d) => d.target.toLowerCase() === ta.exePath.toLowerCase())) {
      setCtxTray(null);
      return;
    }
    const next: DockItem[] = [
      ...dockItems,
      {
        id: crypto.randomUUID(),
        name: ta.name,
        target: ta.exePath,
        itemType: "app",
        iconUrl: ta.iconUrl,
        badgeColor: null,
        sortOrder: dockItems.length,
      },
    ];
    setDockItems(next);
    await api.saveDockItems(next);
    setCtxTray(null);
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

  const isTopDocked = dockPosition === "top";
  const pcScale = getScale(0);
  const pcLift = isTopDocked ? -getLift(0) : getLift(0);
  const runningStartIdx = dockItems.length + 2;
  const residentTrayStartIdx = runningStartIdx + extraRunning.length;
  const trayUnreadStartIdx = residentTrayStartIdx + residentTrayApps.length;
  const hasRunningOrTray =
    extraRunning.length > 0 || residentTrayApps.length > 0 || trayOnlyUnreads.length > 0;
  const coreStartIdx =
    trayUnreadStartIdx + trayOnlyUnreads.length + (hasRunningOrTray ? 1 : 0);

  // Larger, crisper macOS Dock sizing driven by user `dockScale` (default 1.12 -> ~50–58px icons!)
  // AND viewport-aware math so ALL icons stay big & bold while fitting 100% edge-to-edge (zero right-edge clipping!).
  const appSlots =
    1 +
    dockItems.length +
    extraRunning.length +
    residentTrayApps.length +
    trayOnlyUnreads.length;
  const totalSlots = appSlots + coreActions.length;
  const showDockTelemetry = Boolean(telemetry) && vpWidth >= 1480;
  const clampedScale = Math.max(0.85, Math.min(1.35, dockScale || 1.12));
  const desiredBoxPx = Math.max(42, Math.min(62, Math.round(50 * clampedScale)));
  const gapPx = vpWidth < 1400 || totalSlots > 22 ? 4 : 6;
  const fixedOverhead =
    28 + // outer horizontal padding
    (showDockTelemetry ? 84 : 0) +
    34 + // '+' button
    (hasRunningOrTray ? 28 : 18) + // dividers
    totalSlots * gapPx;
  const effectiveSlotUnits = appSlots + coreActions.length * 0.84;
  const maxFitBoxPx = Math.floor(
    Math.max(36, (vpWidth - 16 - fixedOverhead) / Math.max(1, effectiveSlotUnits))
  );
  const boxPx = Math.max(36, Math.min(desiredBoxPx, maxFitBoxPx));
  const imgPx = Math.round(boxPx * 0.88);
  const corePx = Math.round(boxPx * 0.84);
  const boxStyle: React.CSSProperties = { width: boxPx, height: boxPx };
  const imgStyle: React.CSSProperties = { width: imgPx, height: imgPx };
  const coreStyle: React.CSSProperties = { width: corePx, height: corePx };
  const dockGap = gapPx <= 4 ? "gap-1 px-2.5" : "gap-1.5 px-3.5";
  const tipPosClass = isTopDocked ? "-bottom-10" : "-top-10";

  const clampMenuX = (rawX: number, menuW: number) => {
    const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
    return Math.max(12, Math.min(vw - menuW - 12, Math.round(rawX - menuW / 2)));
  };
  const menuOffset = Math.round(boxPx + 36);
  const menuVertStyle: React.CSSProperties = isTopDocked
    ? { top: menuOffset }
    : { bottom: menuOffset };

  return (
    <div
      onMouseLeave={() => setHoverIdx(null)}
      className={`w-screen h-screen flex ${
        isTopDocked ? "items-start pt-2 pb-12" : "items-end pt-12 pb-2"
      } justify-center px-3 bg-transparent overflow-visible ${themeClass}`}
    >
      <div
        data-testid="dock-bar"
        className={`relative flex items-center ${dockGap} py-2.5 rounded-[24px] dg-dock-glass dg-dock-transition max-w-full ${
          dockTransition === "leaving"
            ? "dg-dock-leaving"
            : dockTransition === "prepare_enter"
            ? "dg-dock-prepare"
            : ""
        } ${dropActive ? "ring-2 ring-[var(--dg-accent)] scale-[1.02]" : ""}`}
      >
        {/* Slot #0 (macOS Finder Position): Dedicated "此电脑 (我的电脑)" Native Shortcut */}
        <div className="relative flex flex-col items-center">
          {hoverIdx === 0 && !hasCtxMenu && (
            <div
              className={`absolute ${tipPosClass} px-2.5 py-1 rounded-lg dg-pill-glass text-[11.5px] font-medium text-[var(--dg-fg)] whitespace-nowrap shadow-lg pointer-events-none z-40`}
            >
              此电脑（右键更多系统入口）
            </div>
          )}
          <button
            onMouseEnter={() => !hasCtxMenu && setHoverIdx(0)}
            onClick={() => api.launchTarget("shell:MyComputerFolder")}
            onContextMenu={(e) => {
              e.preventDefault();
              setCtxItem(null);
              setCtxWin(null);
              setCtxTray(null);
              setPcMenuX(e.clientX);
            }}
            style={{
              ...boxStyle,
              transform: `translate3d(0, ${pcLift}px, 0) scale(${pcScale})`,
              transition: "transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1)",
            }}
            className="rounded-[13px] flex items-center justify-center cursor-pointer will-change-transform"
          >
            {specialIcons.thisPc ? (
              <img
                src={specialIcons.thisPc}
                alt="此电脑"
                draggable={false}
                style={imgStyle}
                className="object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.25)]"
              />
            ) : (
              <div
                style={boxStyle}
                className="rounded-[13px] bg-gradient-to-b from-[#42A5F5] to-[#007AFF] flex items-center justify-center shadow-md"
              >
                <Monitor className="w-6 h-6 text-white" />
              </div>
            )}
          </button>
          <span className="mt-1 w-1.5 h-1 rounded-full bg-[var(--dg-accent)]" />
        </div>

        {/* Pinned Windows Applications — large crisp 128x128 Retina icons + smart focus-existing click! */}
        {dockItems.map((item, idx) => {
          const slot = idx + 1;
          const scale = getScale(slot);
          const lift = isTopDocked ? -getLift(slot) : getLift(slot);
          const running = pinnedRunningMap.get(item.id);
          const unread = pinnedUnreadMap.get(item.id);
          const tooltipText = unread
            ? `${item.name} · ${
                unread.unreadCount > 0 ? `有 ${unread.unreadCount} 条新消息` : "收到新消息"
              }`
            : running
            ? `${item.name} · 运行中`
            : item.name;
          return (
            <div key={item.id} className="relative flex flex-col items-center">
              {hoverIdx === slot && !hasCtxMenu && (
                <div
                  className={`absolute ${tipPosClass} px-2.5 py-1 rounded-lg dg-pill-glass text-[11.5px] font-medium text-[var(--dg-fg)] whitespace-nowrap shadow-lg pointer-events-none max-w-[240px] truncate z-40`}
                >
                  {tooltipText}
                </div>
              )}
              <div
                style={{
                  transform: `translate3d(0, ${lift}px, 0) scale(${scale})`,
                  transition: "transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1)",
                }}
                className="relative will-change-transform"
              >
                <button
                  data-testid="dock-pinned-item"
                  onMouseEnter={() => !hasCtxMenu && setHoverIdx(slot)}
                  onClick={() => {
                    if (unread) {
                      api.clearAppUnread(unread.appKey, running?.hwnd ?? (unread.hwnd || undefined));
                    }
                    if (unread && unread.pid > 0 && !running) {
                      api.activateSystemTrayApp(unread.pid, unread.exePath || item.target);
                    } else {
                      api.activateOrLaunchDockApp(
                        item.target,
                        item.name,
                        running?.hwnd ?? null,
                        false
                      );
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setPcMenuX(null);
                    setCtxWin(null);
                    setCtxTray(null);
                    setCtxItem({ item, idx, x: e.clientX });
                  }}
                  style={boxStyle}
                  className={`relative rounded-[13px] flex items-center justify-center cursor-pointer ${
                    unread ? "dg-unread-bounce" : ""
                  }`}
                >
                  {item.iconUrl ? (
                    <img
                      src={item.iconUrl}
                      alt={item.name}
                      draggable={false}
                      style={imgStyle}
                      className="object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.28)]"
                    />
                  ) : item.itemType === "url" ? (
                    <Globe className="w-8 h-8 text-[var(--dg-accent)]" />
                  ) : (
                    <LayoutGrid className="w-8 h-8 text-[var(--dg-fg-sec)]" />
                  )}
                  {unread && <UnreadBadge count={unread.unreadCount} />}
                </button>
              </div>
              <span
                className={`mt-1 h-1 rounded-full transition-all ${
                  unread
                    ? "w-2.5 bg-[#FF3B30] shadow-[0_0_6px_rgba(255,59,48,0.8)]"
                    : running?.isActive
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
          className="w-8 h-8 rounded-full bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-dashed border-[var(--dg-outline)] flex items-center justify-center text-[var(--dg-fg-sec)] transition-colors cursor-pointer mb-1.5 shrink-0"
        >
          <Plus className="w-4 h-4" />
        </button>

        {/* Live Running Windows & Background Resident Tray Apps (Expanded macOS Dock middle section!) */}
        {hasRunningOrTray && (
          <>
            <div className="w-[1px] h-10 bg-[var(--dg-divider)] mx-0.5 mb-1.5 shrink-0" />
            {extraRunning.map((rw, idx) => {
              const slot = runningStartIdx + idx;
              const scale = getScale(slot);
              const lift = isTopDocked ? -getLift(slot) : getLift(slot);
              const unread = extraUnreadMap.get(rw.hwnd);
              return (
                <div
                  key={rw.hwnd}
                  data-testid="dock-running-item"
                  className="relative flex flex-col items-center"
                >
                  {hoverIdx === slot && !hasCtxMenu && (
                    <div
                      className={`absolute ${tipPosClass} px-2.5 py-1 rounded-lg dg-pill-glass text-[11.5px] font-medium text-[var(--dg-fg)] whitespace-nowrap shadow-lg pointer-events-none max-w-[260px] truncate z-40`}
                    >
                      {unread
                        ? `${rw.appName} · ${
                            unread.unreadCount > 0
                              ? `有 ${unread.unreadCount} 条新消息`
                              : "收到新消息"
                          }`
                        : rw.title}
                    </div>
                  )}
                  <div
                    style={{
                      transform: `translate3d(0, ${lift}px, 0) scale(${scale})`,
                      transition: "transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1)",
                    }}
                    className="relative will-change-transform"
                  >
                    <button
                      onMouseEnter={() => !hasCtxMenu && setHoverIdx(slot)}
                      onClick={() => {
                        if (unread) api.clearAppUnread(unread.appKey, rw.hwnd);
                        api.toggleRunningWindow(rw.hwnd);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setPcMenuX(null);
                        setCtxItem(null);
                        setCtxTray(null);
                        setCtxWin({ win: rw, x: e.clientX });
                      }}
                      style={boxStyle}
                      className={`relative rounded-[13px] flex items-center justify-center cursor-pointer ${
                        unread ? "dg-unread-bounce" : ""
                      } ${rw.isMinimized && !unread ? "opacity-75" : "opacity-100"}`}
                    >
                      {rw.iconUrl ? (
                        <img
                          src={rw.iconUrl}
                          alt={rw.appName}
                          draggable={false}
                          style={imgStyle}
                          className="object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.28)]"
                        />
                      ) : (
                        <LayoutGrid className="w-8 h-8 text-[var(--dg-fg-sec)]" />
                      )}
                      {unread && <UnreadBadge count={unread.unreadCount} />}
                    </button>
                  </div>
                  <span
                    className={`mt-1 h-1 rounded-full transition-all ${
                      unread
                        ? "w-2.5 bg-[#FF3B30] shadow-[0_0_6px_rgba(255,59,48,0.8)]"
                        : rw.isActive
                        ? "w-3 bg-[var(--dg-accent)]"
                        : "w-1.5 bg-[var(--dg-fg)]/75"
                    }`}
                  />
                </div>
              );
            })}

            {/* Background resident tray apps (WeChat / Epoint / QQ / DingTalk etc. minimized to tray!) */}
            {residentTrayApps.map((ta, idx) => {
              const slot = residentTrayStartIdx + idx;
              const scale = getScale(slot);
              const lift = isTopDocked ? -getLift(slot) : getLift(slot);
              const unread = trayUnreadMap.get(ta.id);
              return (
                <div
                  key={`tray-${ta.id}`}
                  data-testid="dock-resident-tray-item"
                  className="relative flex flex-col items-center"
                >
                  {hoverIdx === slot && !hasCtxMenu && (
                    <div
                      className={`absolute ${tipPosClass} px-2.5 py-1 rounded-lg dg-pill-glass text-[11.5px] font-medium text-[var(--dg-fg)] whitespace-nowrap shadow-lg pointer-events-none max-w-[260px] truncate z-40`}
                    >
                      {unread
                        ? `${ta.name} · ${
                            unread.unreadCount > 0
                              ? `有 ${unread.unreadCount} 条新消息`
                              : "收到新消息"
                          }`
                        : `${ta.name} · 后台驻留（点击唤出）`}
                    </div>
                  )}
                  <div
                    style={{
                      transform: `translate3d(0, ${lift}px, 0) scale(${scale})`,
                      transition: "transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1)",
                    }}
                    className="relative will-change-transform"
                  >
                    <button
                      onMouseEnter={() => !hasCtxMenu && setHoverIdx(slot)}
                      onClick={() => {
                        if (unread) api.clearAppUnread(unread.appKey, unread.hwnd || undefined);
                        api.activateSystemTrayApp(ta.pid, ta.exePath);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setPcMenuX(null);
                        setCtxItem(null);
                        setCtxWin(null);
                        setCtxTray({ app: ta, x: e.clientX });
                      }}
                      style={boxStyle}
                      className={`relative rounded-[13px] flex items-center justify-center cursor-pointer ${
                        unread ? "dg-unread-bounce" : "opacity-95 hover:opacity-100"
                      }`}
                    >
                      {ta.iconUrl ? (
                        <img
                          src={ta.iconUrl}
                          alt={ta.name}
                          draggable={false}
                          style={imgStyle}
                          className="object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.26)]"
                        />
                      ) : (
                        <LayoutGrid className="w-8 h-8 text-[var(--dg-fg-sec)]" />
                      )}
                      {unread && <UnreadBadge count={unread.unreadCount} />}
                    </button>
                  </div>
                  <span
                    className={`mt-1 h-1 rounded-full transition-all ${
                      unread
                        ? "w-2.5 bg-[#FF3B30] shadow-[0_0_6px_rgba(255,59,48,0.8)]"
                        : "w-1.5 bg-[#34C759]/85"
                    }`}
                  />
                </div>
              );
            })}

            {/* Fallback unread IM alerts not matched to any pinned, running, or tray app */}
            {trayOnlyUnreads.map((al, idx) => {
              const slot = trayUnreadStartIdx + idx;
              const scale = getScale(slot);
              const lift = isTopDocked ? -getLift(slot) : getLift(slot);
              return (
                <div
                  key={`unread-${al.appKey}`}
                  data-testid="dock-tray-unread-item"
                  className="relative flex flex-col items-center"
                >
                  {hoverIdx === slot && !hasCtxMenu && (
                    <div
                      className={`absolute ${tipPosClass} px-2.5 py-1 rounded-lg dg-pill-glass text-[11.5px] font-medium text-[var(--dg-fg)] whitespace-nowrap shadow-lg pointer-events-none max-w-[240px] truncate z-40`}
                    >
                      {al.appName} ·{" "}
                      {al.unreadCount > 0 ? `有 ${al.unreadCount} 条新消息` : "收到新消息"}（右键可消除）
                    </div>
                  )}
                  <div
                    style={{
                      transform: `translate3d(0, ${lift}px, 0) scale(${scale})`,
                      transition: "transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1)",
                    }}
                    className="relative will-change-transform"
                  >
                    <button
                      onMouseEnter={() => !hasCtxMenu && setHoverIdx(slot)}
                      onClick={() => {
                        api.clearAppUnread(al.appKey, al.hwnd || undefined);
                        if (al.hwnd) {
                          api.toggleRunningWindow(al.hwnd);
                        } else if (al.pid > 0 || al.exePath) {
                          api.activateSystemTrayApp(al.pid, al.exePath);
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        api.clearAppUnread(al.appKey, al.hwnd || undefined);
                      }}
                      style={boxStyle}
                      className="relative rounded-[13px] flex items-center justify-center cursor-pointer dg-unread-bounce"
                    >
                      {al.iconUrl ? (
                        <img
                          src={al.iconUrl}
                          alt={al.appName}
                          draggable={false}
                          style={imgStyle}
                          className="object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.28)]"
                        />
                      ) : (
                        <div
                          style={imgStyle}
                          className="rounded-[12px] bg-gradient-to-b from-[#34C759] to-[#248A3D] flex items-center justify-center shadow-md"
                        >
                          <MessageCircle className="w-6 h-6 text-white" />
                        </div>
                      )}
                      <UnreadBadge count={al.unreadCount} />
                    </button>
                  </div>
                  <span className="mt-1 w-2.5 h-1 rounded-full bg-[#FF3B30] shadow-[0_0_6px_rgba(255,59,48,0.8)]" />
                </div>
              );
            })}
          </>
        )}

        {/* Authentic macOS Dock Divider */}
        <div className="w-[1px] h-10 bg-[var(--dg-divider)] mx-0.5 mb-1.5 shrink-0" />

        {/* Restrained macOS System Utility Icons */}
        {coreActions.map((act, idx) => {
          const globalIdx = coreStartIdx + idx;
          const scale = getScale(globalIdx);
          const lift = isTopDocked ? -getLift(globalIdx) : getLift(globalIdx);
          return (
            <div key={act.id} className="relative flex flex-col items-center">
              {hoverIdx === globalIdx && !hasCtxMenu && (
                <div
                  className={`absolute ${tipPosClass} px-2.5 py-1 rounded-lg dg-pill-glass text-[11.5px] font-medium text-[var(--dg-fg)] whitespace-nowrap shadow-lg pointer-events-none z-40`}
                >
                  {act.label}
                </div>
              )}
              <button
                onMouseEnter={() => !hasCtxMenu && setHoverIdx(globalIdx)}
                onClick={act.onClick}
                onContextMenu={act.onContextMenu}
                style={{
                  ...coreStyle,
                  transform: `translate3d(0, ${lift}px, 0) scale(${scale})`,
                  transition: "transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1)",
                }}
                className={`rounded-[12px] bg-gradient-to-b ${act.gradient} flex items-center justify-center shadow-[0_4px_10px_rgba(0,0,0,0.22),inset_0_0.5px_0_rgba(255,255,255,0.45)] cursor-pointer will-change-transform mb-1.5`}
              >
                {act.icon}
              </button>
            </div>
          );
        })}

        {showDockTelemetry && telemetry && (
          <>
            <div className="w-[1px] h-10 bg-[var(--dg-divider)] mx-0.5 mb-1.5 shrink-0" />
            <div className="px-2.5 py-1.5 mb-1.5 rounded-xl bg-[var(--dg-subtle)] flex flex-col items-end justify-center text-[11px] leading-tight text-[var(--dg-fg-sec)] tabular shrink-0">
              <span className="flex items-center gap-1 text-[var(--dg-fg)] font-semibold">
                <Cpu className="w-3 h-3" /> {Math.round(telemetry.cpuUsage)}%
              </span>
              <span>RAM {Math.round(telemetry.memoryPercent)}%</span>
            </div>
          </>
        )}
      </div>

      {/* Right-click menu for pinned user apps (dynamically expanded OS Dock headroom -> zero clipping!) */}
      {ctxItem && (
        <div
          data-testid="dock-context-menu"
          onClick={(e) => e.stopPropagation()}
          style={{ position: "fixed", left: clampMenuX(ctxItem.x, 200), ...menuVertStyle }}
          className="w-[200px] rounded-xl dg-glass-strong backdrop-blur-2xl p-1 text-xs text-[var(--dg-fg)] shadow-2xl z-50 flex flex-col gap-0.5"
        >
          <button
            onClick={() => {
              const running = pinnedRunningMap.get(ctxItem.item.id);
              api.activateOrLaunchDockApp(
                ctxItem.item.target,
                ctxItem.item.name,
                running?.hwnd ?? null,
                false
              );
              setCtxItem(null);
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" /> 切出 / 打开「{ctxItem.item.name}」
          </button>
          <button
            onClick={() => {
              api.launchTarget(ctxItem.item.target);
              setCtxItem(null);
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> 新建独立窗口
          </button>
          {pinnedUnreadMap.get(ctxItem.item.id) && (
            <button
              onClick={() => {
                const u = pinnedUnreadMap.get(ctxItem.item.id);
                if (u) api.clearAppUnread(u.appKey, u.hwnd || undefined);
                setCtxItem(null);
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[#FF3B30] hover:text-white text-[#FF3B30] text-left cursor-pointer"
            >
              <BellOff className="w-3.5 h-3.5" /> 清除未读提醒
            </button>
          )}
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
          data-testid="dock-context-menu"
          onClick={(e) => e.stopPropagation()}
          style={{ position: "fixed", left: clampMenuX(ctxWin.x, 180), ...menuVertStyle }}
          className="w-[180px] rounded-xl dg-glass-strong backdrop-blur-2xl p-1 text-xs text-[var(--dg-fg)] shadow-2xl z-50 flex flex-col gap-0.5"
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
          {extraUnreadMap.get(ctxWin.win.hwnd) && (
            <button
              onClick={() => {
                const u = extraUnreadMap.get(ctxWin.win.hwnd);
                if (u) api.clearAppUnread(u.appKey, ctxWin.win.hwnd);
                setCtxWin(null);
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[#FF3B30] hover:text-white text-[#FF3B30] text-left cursor-pointer"
            >
              <BellOff className="w-3.5 h-3.5" /> 清除未读提醒
            </button>
          )}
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

      {/* Right-click menu for background resident tray apps */}
      {ctxTray && (
        <div
          data-testid="dock-context-menu"
          onClick={(e) => e.stopPropagation()}
          style={{ position: "fixed", left: clampMenuX(ctxTray.x, 184), ...menuVertStyle }}
          className="w-[184px] rounded-xl dg-glass-strong backdrop-blur-2xl p-1 text-xs text-[var(--dg-fg)] shadow-2xl z-50 flex flex-col gap-0.5"
        >
          <button
            onClick={() => {
              const u = trayUnreadMap.get(ctxTray.app.id);
              if (u) api.clearAppUnread(u.appKey, u.hwnd || undefined);
              api.activateSystemTrayApp(ctxTray.app.pid, ctxTray.app.exePath);
              setCtxTray(null);
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" /> 唤出「{ctxTray.app.name}」
          </button>
          {ctxTray.app.exePath && (
            <button
              onClick={() => handlePinTrayApp(ctxTray.app)}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
            >
              <Pin className="w-3.5 h-3.5" /> 固定到 Dock 栏
            </button>
          )}
          {ctxTray.app.exePath && (
            <button
              onClick={() => {
                api.revealInExplorer(ctxTray.app.exePath);
                setCtxTray(null);
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--dg-accent)] hover:text-white text-left cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" /> 在资源管理器中显示
            </button>
          )}
          {trayUnreadMap.get(ctxTray.app.id) && (
            <button
              onClick={() => {
                const u = trayUnreadMap.get(ctxTray.app.id);
                if (u) api.clearAppUnread(u.appKey, u.hwnd || undefined);
                setCtxTray(null);
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[#FF3B30] hover:text-white text-[#FF3B30] text-left border-t border-[var(--dg-divider)] mt-0.5 pt-1.5 cursor-pointer"
            >
              <BellOff className="w-3.5 h-3.5" /> 清除未读提醒
            </button>
          )}
        </div>
      )}

      {/* Right-click menu for "此电脑 (我的电脑)" */}
      {pcMenuX !== null && (
        <div
          data-testid="dock-context-menu"
          onClick={(e) => e.stopPropagation()}
          style={{ position: "fixed", left: clampMenuX(pcMenuX, 180), ...menuVertStyle }}
          className="w-[180px] rounded-xl dg-glass-strong backdrop-blur-2xl p-1 text-xs text-[var(--dg-fg)] shadow-2xl z-50 flex flex-col gap-0.5"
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
