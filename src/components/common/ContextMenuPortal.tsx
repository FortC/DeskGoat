import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface ContextMenuPortalProps {
  x: number;
  y: number;
  onClose: () => void;
  className?: string;
  zIndex?: number;
  children: React.ReactNode;
}

/**
 * Bulletproof viewport-clamped macOS context menu rendered via React Portal directly into
 * `document.body`, escaping any ancestor `transform` / `backdrop-filter` / `overflow: hidden`
 * containers (e.g. `WidgetFrame`) and auto-flipping when near screen bottom/right edges.
 */
export const ContextMenuPortal: React.FC<ContextMenuPortalProps> = ({
  x,
  y,
  onClose,
  className = "",
  zIndex = 9999,
  children,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; ready: boolean }>({
    left: x,
    top: y,
    ready: false,
  });

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const padX = 10;
    const padTop = 38;
    const padBottom = 14;

    let left = x;
    let top = y;

    if (left + rect.width > vw - padX) {
      left = Math.max(padX, x - rect.width);
    }
    left = Math.max(padX, Math.min(vw - rect.width - padX, left));

    if (top + rect.height > vh - padBottom) {
      // Flip upward from click point if it fits better, otherwise clamp cleanly inside viewport
      const flipped = y - rect.height;
      top = flipped >= padTop ? flipped : Math.max(padTop, vh - rect.height - padBottom);
    }
    top = Math.max(padTop, Math.min(vh - rect.height - padBottom, top));

    setPos({ left: Math.round(left), top: Math.round(top), ready: true });
  }, [x, y]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      ref={menuRef}
      data-testid="viewport-context-menu"
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        position: "fixed",
        left: pos.left,
        top: pos.top,
        zIndex,
        visibility: pos.ready ? "visible" : "hidden",
      }}
      className={`max-h-[calc(100vh-56px)] overflow-y-auto dg-scroll ${className}`}
    >
      {children}
    </div>,
    document.body
  );
};
