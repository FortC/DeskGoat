import React, { useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  EyeOff,
  GripHorizontal,
  Lock,
  SlidersHorizontal,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { useDeskStore } from "../../store/useDeskStore";
import type { WidgetRecord } from "../../types";

interface WidgetFrameProps {
  widget: WidgetRecord;
  minW?: number;
  minH?: number;
  accentColor?: string;
  headerIcon?: React.ReactNode;
  headerExtra?: React.ReactNode;
  diyExtra?: React.ReactNode;
  frameless?: boolean;
  onInteractingChange?: (active: boolean) => void;
  children: React.ReactNode;
}

type ResizeDir = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

const SIZE_PRESETS = [
  { label: "S 小", w: 280, h: 200 },
  { label: "M 中", w: 372, h: 268 },
  { label: "L 大", w: 420, h: 372 },
  { label: "W 宽", w: 520, h: 220 },
];

const ACCENT_SWATCHES = [
  "#007AFF",
  "#34C759",
  "#FF9500",
  "#FF3B30",
  "#5856D6",
  "#5AC8FA",
  "#8E8E93",
];

export const WidgetFrame: React.FC<WidgetFrameProps> = ({
  widget,
  minW = 220,
  minH = 140,
  accentColor,
  headerIcon,
  headerExtra,
  diyExtra,
  frameless = false,
  onInteractingChange,
  children,
}) => {
  const updateWidget = useDeskStore((s) => s.updateWidget);
  const removeWidget = useDeskStore((s) => s.removeWidget);
  const bringToFront = useDeskStore((s) => s.bringToFront);
  const settings = useDeskStore((s) => s.settings);

  const frameRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [showDiy, setShowDiy] = useState(false);

  const isLocked = settings.layoutLocked || widget.locked;
  const gridSize = settings.gridSize || 12;
  const snap = (v: number) =>
    settings.snapToGrid ? Math.round(v / gridSize) * gridSize : Math.round(v);

  const startDrag = (e: React.PointerEvent) => {
    if (isLocked || e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button, input, select, textarea, a")) return;
    e.preventDefault();
    bringToFront(widget.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = widget.x;
    const origY = widget.y;
    let curX = origX;
    let curY = origY;
    let rafId = 0;

    setDragging(true);
    onInteractingChange?.(true);

    const onMove = (ev: PointerEvent) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      curX = Math.max(8, Math.min(vw - 88, origX + (ev.clientX - startX)));
      curY = Math.max(8, Math.min(vh - 46, origY + (ev.clientY - startY)));

      if (!rafId) {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          if (frameRef.current) {
            frameRef.current.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
            if (settings.wallpaper.mode !== "video") {
              frameRef.current.style.backgroundPosition = `0 0, ${-curX}px ${-curY}px`;
            }
          }
        });
      }
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (rafId) cancelAnimationFrame(rafId);
      setDragging(false);
      onInteractingChange?.(false);

      const finalX = Math.max(8, snap(curX));
      const finalY = Math.max(8, snap(curY));
      if (frameRef.current) {
        frameRef.current.style.transform = `translate3d(${finalX}px, ${finalY}px, 0)`;
        if (settings.wallpaper.mode !== "video") {
          frameRef.current.style.backgroundPosition = `0 0, ${-finalX}px ${-finalY}px`;
        }
      }
      if (finalX !== widget.x || finalY !== widget.y) {
        updateWidget(widget.id, { x: finalX, y: finalY });
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startResize = (dir: ResizeDir, e: React.PointerEvent) => {
    if (isLocked || widget.collapsed || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    bringToFront(widget.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = widget.x;
    const origY = widget.y;
    const origW = widget.w;
    const origH = widget.h;

    let nx = origX;
    let ny = origY;
    let nw = origW;
    let nh = origH;
    let rafId = 0;

    setDragging(true);
    onInteractingChange?.(true);

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      nx = origX;
      ny = origY;
      nw = origW;
      nh = origH;

      if (dir.includes("e")) nw = Math.max(minW, origW + dx);
      if (dir.includes("s")) nh = Math.max(minH, origH + dy);
      if (dir.includes("w")) {
        nw = Math.max(minW, origW - dx);
        nx = origX + (origW - nw);
      }
      if (dir.includes("n")) {
        nh = Math.max(minH, origH - dy);
        ny = origY + (origH - nh);
      }

      if (!rafId) {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          if (frameRef.current) {
            frameRef.current.style.transform = `translate3d(${nx}px, ${ny}px, 0)`;
            frameRef.current.style.width = `${nw}px`;
            frameRef.current.style.height = `${nh}px`;
            if (settings.wallpaper.mode !== "video") {
              frameRef.current.style.backgroundPosition = `0 0, ${-nx}px ${-ny}px`;
            }
          }
        });
      }
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (rafId) cancelAnimationFrame(rafId);
      setDragging(false);
      onInteractingChange?.(false);

      const fx = Math.max(8, snap(nx));
      const fy = Math.max(8, snap(ny));
      const fw = Math.max(minW, snap(nw));
      const fh = Math.max(minH, snap(nh));
      if (frameRef.current) {
        frameRef.current.style.transform = `translate3d(${fx}px, ${fy}px, 0)`;
        frameRef.current.style.width = `${fw}px`;
        frameRef.current.style.height = `${fh}px`;
        if (settings.wallpaper.mode !== "video") {
          frameRef.current.style.backgroundPosition = `0 0, ${-fx}px ${-fy}px`;
        }
      }
      updateWidget(widget.id, { x: fx, y: fy, w: fw, h: fh });
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  if (!widget.visible) return null;

  const isDark = settings.themeStyle === "macos-dark";
  const isVideoWallpaper = settings.wallpaper.mode === "video";
  const currentHeight = widget.collapsed ? 38 : widget.h;
  const radius = widget.collapsed ? 999 : settings.widgetRadius ?? 18;
  const blurPx = Math.max(0, Math.min(36, settings.glassBlur ?? 16));
  const satPct = Math.max(100, Math.min(220, settings.glassSaturation ?? 165));
  const customOpacity =
    typeof widget.config?.customOpacity === "number" ? widget.config.customOpacity : undefined;

  const effectiveTint = frameless
    ? "transparent"
    : customOpacity !== undefined
    ? isDark
      ? `rgba(34, 34, 37, ${customOpacity})`
      : `rgba(246, 247, 249, ${customOpacity})`
    : "var(--dg-glass-bg)";

  // Static photo/gradient wallpapers use the shared pre-blurred frosted wallpaper texture
  // (0 live GPU backdrop-filter passes -> ~160 MB GPU RAM saved + 144Hz drag smoothness!).
  // Video wallpapers automatically use real-time GPU backdrop-filter so live video shines through!
  const frostedStyle: React.CSSProperties = isVideoWallpaper
    ? {
        backgroundColor: effectiveTint,
        backdropFilter: `blur(${blurPx}px) saturate(${satPct}%)`,
        WebkitBackdropFilter: `blur(${blurPx}px) saturate(${satPct}%)`,
      }
    : {
        backgroundColor: effectiveTint,
        backgroundImage: `linear-gradient(${effectiveTint}, ${effectiveTint}), var(--dg-frosted-wall, none)`,
        backgroundSize: "100% 100%, 100vw 100vh",
        backgroundPosition: `0 0, ${-widget.x}px ${-widget.y}px`,
        backgroundRepeat: "no-repeat, no-repeat",
      };

  return (
    <div
      ref={frameRef}
      onPointerDown={() => bringToFront(widget.id)}
      className={`group absolute top-0 left-0 flex flex-col overflow-hidden transition-[border-radius,box-shadow] duration-250 dg-glass ${
        settings.frostedGrain ? "dg-grain" : ""
      } ${dragging ? "ring-2 ring-[var(--dg-accent)]" : ""}`}
      style={{
        transform: `translate3d(${widget.x}px, ${widget.y}px, 0)`,
        width: `${widget.w}px`,
        height: `${currentHeight}px`,
        borderRadius: `${radius}px`,
        zIndex: widget.zIndex,
        ...frostedStyle,
        willChange: dragging ? "transform, width, height" : "auto",
      }}
    >
      {frameless ? (
        <>
          <div
            onPointerDown={startDrag}
            className="absolute top-0 inset-x-4 z-30 h-3.5 cursor-grab active:cursor-grabbing"
            title="按住拖动卡片位置"
          />
          <div
            onPointerDown={startDrag}
            className="absolute bottom-2 left-1/2 -translate-x-1/2 z-40 px-2 py-1 rounded-full dg-pill-glass flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-all duration-200 translate-y-1 group-hover:translate-y-0 cursor-grab active:cursor-grabbing"
          >
            <span className="px-1 text-[var(--dg-fg-muted)]" title="按住此处拖动">
              <GripHorizontal className="w-3.5 h-3.5" />
            </span>
            {headerExtra}
            <button
              title="DIY 尺寸、外观与切换卡片"
              onClick={() => setShowDiy((v) => !v)}
              className={`w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--dg-hover)] transition-colors cursor-pointer ${
                showDiy ? "bg-[var(--dg-accent)] text-white" : "text-[var(--dg-fg-sec)]"
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
            </button>
            <button
              title={widget.locked ? "解锁" : "锁定"}
              onClick={() => updateWidget(widget.id, { locked: !widget.locked })}
              className={`w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--dg-hover)] cursor-pointer ${
                widget.locked ? "text-amber-500" : "text-[var(--dg-fg-sec)]"
              }`}
            >
              {widget.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            </button>
            <button
              title="移除卡片"
              onClick={() => removeWidget(widget.id)}
              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-rose-500/20 text-[var(--dg-fg-sec)] hover:text-rose-500 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </>
      ) : (
        <div
          onPointerDown={startDrag}
          onDoubleClick={() => updateWidget(widget.id, { collapsed: !widget.collapsed })}
          style={{ background: "var(--dg-header-bg)" }}
          className="relative z-10 shrink-0 h-[38px] px-3.5 flex items-center justify-between border-b border-[var(--dg-divider)] cursor-grab active:cursor-grabbing"
        >
          <div className="flex items-center gap-2 min-w-0">
            {headerIcon}
            <span className="text-[12.5px] font-semibold tracking-[-0.01em] text-[var(--dg-fg)] truncate">
              {widget.title}
            </span>
          </div>

          <div className="flex items-center gap-0.5 shrink-0 opacity-65 group-hover:opacity-100 transition-opacity duration-150">
            {headerExtra}
            <button
              title="DIY 尺寸、颜色与外观"
              onClick={() => setShowDiy((v) => !v)}
              className={`w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--dg-hover)] transition-colors cursor-pointer ${
                showDiy ? "bg-[var(--dg-accent)] text-white" : "text-[var(--dg-fg-sec)]"
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
            </button>
            <button
              title={widget.collapsed ? "展开" : "卷起收纳 (双击标题栏)"}
              onClick={() => updateWidget(widget.id, { collapsed: !widget.collapsed })}
              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
            >
              {widget.collapsed ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              title={widget.locked ? "解锁" : "锁定"}
              onClick={() => updateWidget(widget.id, { locked: !widget.locked })}
              className={`w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--dg-hover)] cursor-pointer ${
                widget.locked ? "text-amber-500" : "text-[var(--dg-fg-sec)]"
              }`}
            >
              {widget.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            </button>
            <button
              title="删除组件"
              onClick={() => removeWidget(widget.id)}
              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-rose-500/20 text-[var(--dg-fg-sec)] hover:text-rose-500 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Per-Widget Inline DIY Inspector */}
      {showDiy && !widget.collapsed && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute inset-2 z-50 rounded-[16px] dg-glass-strong backdrop-blur-2xl p-3.5 flex flex-col gap-2.5 overflow-y-auto dg-scroll text-xs text-[var(--dg-fg)]"
        >
          <div className="flex items-center justify-between pb-1.5 border-b border-[var(--dg-divider)]">
            <span className="font-semibold flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--dg-accent)]" />
              组件 DIY 定制
            </span>
            <button
              onClick={() => setShowDiy(false)}
              className="w-6 h-6 rounded-full bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div>
            <label className="block text-[10.5px] text-[var(--dg-fg-muted)] mb-1">组件标题</label>
            <input
              value={widget.title}
              onChange={(e) => updateWidget(widget.id, { title: e.target.value })}
              className="w-full bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)]"
            />
          </div>

          <div>
            <label className="block text-[10.5px] text-[var(--dg-fg-muted)] mb-1">
              预设尺寸（或直接拖拽四边缩放）
            </label>
            <div className="grid grid-cols-4 gap-1.5 mb-2">
              {SIZE_PRESETS.map((sp) => (
                <button
                  key={sp.label}
                  onClick={() => updateWidget(widget.id, { w: sp.w, h: sp.h })}
                  className="py-1 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white text-[10.5px] font-semibold transition-colors cursor-pointer"
                >
                  {sp.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center gap-1.5 bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2.5 py-1">
                <span className="text-[10px] text-[var(--dg-fg-muted)]">宽</span>
                <input
                  type="number"
                  min={minW}
                  max={1400}
                  value={Math.round(widget.w)}
                  onChange={(e) =>
                    updateWidget(widget.id, { w: Math.max(minW, Number(e.target.value) || minW) })
                  }
                  className="w-full bg-transparent text-xs text-[var(--dg-fg)] tabular outline-none"
                />
              </label>
              <label className="flex items-center gap-1.5 bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2.5 py-1">
                <span className="text-[10px] text-[var(--dg-fg-muted)]">高</span>
                <input
                  type="number"
                  min={minH}
                  max={1000}
                  value={Math.round(widget.h)}
                  onChange={(e) =>
                    updateWidget(widget.id, { h: Math.max(minH, Number(e.target.value) || minH) })
                  }
                  className="w-full bg-transparent text-xs text-[var(--dg-fg)] tabular outline-none"
                />
              </label>
            </div>
          </div>

          {!frameless && (
            <div className="flex flex-col gap-2">
              <label className="flex flex-col gap-1">
                <div className="flex justify-between text-[10.5px] text-[var(--dg-fg-sec)]">
                  <span>独立毛玻璃不透明度</span>
                  <span className="tabular text-[var(--dg-accent)] font-semibold">
                    {Math.round((customOpacity ?? settings.glassOpacity) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={0.95}
                  step={0.02}
                  value={customOpacity ?? settings.glassOpacity}
                  onChange={(e) =>
                    updateWidget(widget.id, {
                      config: { ...widget.config, customOpacity: Number(e.target.value) },
                    })
                  }
                  className="accent-[var(--dg-accent)]"
                />
              </label>

              {accentColor && (
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] text-[var(--dg-fg-sec)]">标识色</span>
                  <div className="flex gap-1.5">
                    {ACCENT_SWATCHES.map((c) => (
                      <button
                        key={c}
                        onClick={() =>
                          updateWidget(widget.id, { config: { ...widget.config, accent: c } })
                        }
                        className={`w-4.5 h-4.5 rounded-full cursor-pointer transition-transform ${
                          widget.config?.accent === c
                            ? "scale-115 ring-2 ring-[var(--dg-fg)]"
                            : "opacity-80 hover:opacity-100"
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {diyExtra}

          <div className="mt-auto pt-2 border-t border-[var(--dg-divider)] flex gap-2">
            <button
              onClick={() => {
                updateWidget(widget.id, { visible: false });
                setShowDiy(false);
              }}
              className="flex-1 py-1.5 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
            >
              <EyeOff className="w-3.5 h-3.5" /> 隐藏
            </button>
            <button
              onClick={() => removeWidget(widget.id)}
              className="flex-1 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> 删除
            </button>
          </div>
        </div>
      )}

      {!widget.collapsed && (
        <div className="relative z-10 flex-1 min-h-0 overflow-hidden">{children}</div>
      )}

      {/* 8-Direction Precision Resize Handles */}
      {!isLocked && !widget.collapsed && (
        <>
          <div onPointerDown={(e) => startResize("e", e)} className="absolute top-3 bottom-3 right-0 w-1.5 cursor-ew-resize z-40" />
          <div onPointerDown={(e) => startResize("w", e)} className="absolute top-3 bottom-3 left-0 w-1.5 cursor-ew-resize z-40" />
          <div onPointerDown={(e) => startResize("s", e)} className="absolute bottom-0 left-3 right-3 h-1.5 cursor-ns-resize z-40" />
          <div onPointerDown={(e) => startResize("n", e)} className="absolute top-0 left-3 right-3 h-1.5 cursor-ns-resize z-40" />
          <div
            onPointerDown={(e) => startResize("se", e)}
            className="absolute bottom-1 right-1 w-3.5 h-3.5 cursor-nwse-resize z-50 flex items-end justify-end p-0.5 opacity-0 group-hover:opacity-60 transition-opacity"
          >
            <span className="w-2 h-2 border-r-2 border-b-2 border-[var(--dg-fg-muted)] rounded-br-sm" />
          </div>
          <div onPointerDown={(e) => startResize("sw", e)} className="absolute bottom-0 left-0 w-3.5 h-3.5 cursor-nesw-resize z-50" />
          <div onPointerDown={(e) => startResize("ne", e)} className="absolute top-0 right-0 w-3.5 h-3.5 cursor-nesw-resize z-50" />
          <div onPointerDown={(e) => startResize("nw", e)} className="absolute top-0 left-0 w-3.5 h-3.5 cursor-nwse-resize z-50" />
        </>
      )}
    </div>
  );
};
