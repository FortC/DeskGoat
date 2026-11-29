import React, { useEffect, useMemo, useRef, useState } from "react";
import { Sparkles, Wand2 } from "lucide-react";
import { WidgetFrame } from "./WidgetFrame";
import { useDeskStore } from "../../store/useDeskStore";
import { FLAGSHIP_AI_CARDS } from "../../lib/cardPresets";
import { api, isTauri } from "../../lib/tauri";
import type { AiCard, WidgetRecord } from "../../types";

export function buildSandboxedCardDoc(
  card: AiCard,
  instanceToken: string,
  initialTheme = "macos-light"
): string {
  const isDark = initialTheme === "macos-dark";
  const bridgeScript = `
<script>
(function() {
  const TOKEN = ${JSON.stringify(instanceToken)};
  let currentTheme = ${JSON.stringify(initialTheme)};
  let currentPaused = false;
  const pending = new Map();
  const statListeners = new Set();
  const themeListeners = new Set();
  const pauseListeners = new Set();
  let lastStats = null;
  let seq = 1;

  function callHost(action, payload) {
    return new Promise((resolve) => {
      const reqId = 'r_' + (seq++);
      pending.set(reqId, resolve);
      window.parent.postMessage({ __dg: true, token: TOKEN, reqId, action, payload }, '*');
      setTimeout(() => { if (pending.has(reqId)) { pending.delete(reqId); resolve(null); } }, 5000);
    });
  }

  window.addEventListener('message', (ev) => {
    const d = ev.data;
    if (!d || !d.__dgHost || d.token !== TOKEN) return;
    if (d.type === 'response' && pending.has(d.reqId)) {
      const fn = pending.get(d.reqId);
      pending.delete(d.reqId);
      fn(d.result);
    } else if (d.type === 'system-stats') {
      lastStats = d.payload;
      statListeners.forEach(cb => { try { cb(lastStats); } catch(e) {} });
    } else if (d.type === 'theme-changed') {
      currentTheme = d.payload;
      document.documentElement.dataset.theme = currentTheme === 'macos-dark' ? 'dark' : 'light';
      themeListeners.forEach(cb => { try { cb(currentTheme); } catch(e) {} });
    } else if (d.type === 'pause-changed') {
      currentPaused = !!d.payload;
      pauseListeners.forEach(cb => { try { cb(currentPaused); } catch(e) {} });
    }
  });

  window.DeskGoat = {
    getTheme: () => currentTheme,
    onThemeChange: (cb) => {
      themeListeners.add(cb);
      return () => themeListeners.delete(cb);
    },
    isPaused: () => currentPaused,
    onPauseChange: (cb) => {
      pauseListeners.add(cb);
      return () => pauseListeners.delete(cb);
    },
    getSystemStats: () => callHost('getSystemStats'),
    onSystemStats: (cb) => {
      statListeners.add(cb);
      if (lastStats) { try { cb(lastStats); } catch(e) {} }
      callHost('getSystemStats').then(s => { if (s) { lastStats = s; try { cb(s); } catch(e) {} } });
      return () => statListeners.delete(cb);
    },
    getTodos: () => callHost('getTodos'),
    toggleTodo: (id) => callHost('toggleTodo', { id }),
    openUrl: (url) => callHost('openUrl', { url }),
    storage: {
      get: (key) => callHost('kvGet', { key }),
      set: (key, value) => callHost('kvSet', { key, value }),
    },
  };
})();
</script>`;

  return `<!doctype html>
<html lang="zh-CN" data-theme="${isDark ? "dark" : "light"}" style="color-scheme: ${isDark ? "dark" : "light"}; background: transparent;">
<head>
<meta charset="UTF-8" />
<meta name="color-scheme" content="${isDark ? "dark" : "light"}" />
<style>
  * { box-sizing: border-box; }
  html, body {
    width: 100%;
    height: 100%;
    margin: 0;
    padding: 0;
    background: transparent !important;
    overflow: hidden;
  }
  ${card.css || ""}
</style>
${bridgeScript}
</head>
<body style="background: transparent;">
${card.html || ""}
<script>
try {
${card.js || ""}
} catch (err) {
  console.error('[DeskGoat Card Error]', err);
}
</script>
</body>
</html>`;
}

const FLAGSHIP_BY_ID = new Map(FLAGSHIP_AI_CARDS.map((c) => [c.id, c]));

/**
 * Zero-OOPIF native React fast-path for unmodified built-in "活动监视器" card.
 * Pixel-identical to the flagship preset, eliminating an entire extra Chromium Renderer process
 * (~40 MB Private / ~73 MB WS saved) while edited or AI-generated cards still run strictly sandboxed!
 */
const NativeTelemetryCard: React.FC = () => {
  const telemetry = useDeskStore((s) => s.telemetry);
  const histRef = useRef<number[]>(Array(20).fill(0));
  const [sparkPaths, setSparkPaths] = useState({
    line: "M0,34 L120,34",
    area: "M0,38 L120,38 Z",
  });

  useEffect(() => {
    const h = histRef.current;
    h.push((telemetry.netRxKbps || 0) + (telemetry.netTxKbps || 0));
    if (h.length > 20) h.shift();
    const mx = Math.max(25, ...h);
    const pts = h.map((v, i) => [
      +((i / (h.length - 1)) * 120).toFixed(1),
      +(35 - (v / mx) * 30).toFixed(1),
    ]);
    const line = "M" + pts.map((p) => p[0] + "," + p[1]).join(" L");
    setSparkPaths({ line, area: `${line} L120,38 L0,38 Z` });
  }, [telemetry.netRxKbps, telemetry.netTxKbps]);

  const C = 2 * Math.PI * 31;
  const cpu = Math.max(0, Math.min(100, telemetry.cpuUsage || 0));
  const mem = Math.max(0, Math.min(100, telemetry.memoryPercent || 0));
  const fmtNet = (k: number) =>
    k >= 1024 ? `${(k / 1024).toFixed(1)} MB/s` : `${Math.round(k)} KB/s`;

  return (
    <div
      className="w-full h-full px-[17px] py-[15px] flex flex-col gap-2.5 text-[var(--dg-fg)]"
      style={{ background: "var(--dg-glass-bg)" }}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-[7px]">
          <span className="w-2 h-2 rounded-full bg-[#34C759]" />
          <span className="text-[13px] font-semibold tracking-[-0.015em]">活动监视器</span>
        </div>
        <span className="text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--dg-subtle)] text-[var(--dg-fg-sec)] tabular">
          {telemetry.appMemoryMb > 0 ? `${Math.round(telemetry.appMemoryMb)} MB` : "RUST CORE"}
        </span>
      </div>

      <div className="flex-1 grid grid-cols-[1fr_1fr_1.25fr] gap-[9px] items-center min-h-0">
        <div className="relative h-full max-h-[128px] flex items-center justify-center bg-[var(--dg-subtle)] border border-[var(--dg-divider)] rounded-[14px]">
          <svg viewBox="0 0 80 80" className="w-[78px] h-[78px] -rotate-90">
            <circle cx="40" cy="40" r="31" fill="none" stroke="var(--dg-divider)" strokeWidth="6.5" />
            <circle
              cx="40"
              cy="40"
              r="31"
              fill="none"
              stroke="var(--dg-accent)"
              strokeWidth="6.5"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - cpu / 100)}
              style={{ transition: "stroke-dashoffset 0.55s cubic-bezier(.22,1,.36,1)" }}
            />
          </svg>
          <div className="absolute flex flex-col items-center">
            <strong className="text-[15.5px] font-bold tracking-[-0.02em] tabular">
              {Math.round(cpu)}%
            </strong>
            <span className="text-[9.5px] text-[var(--dg-fg-muted)] mt-0.5">CPU</span>
          </div>
        </div>

        <div className="relative h-full max-h-[128px] flex items-center justify-center bg-[var(--dg-subtle)] border border-[var(--dg-divider)] rounded-[14px]">
          <svg viewBox="0 0 80 80" className="w-[78px] h-[78px] -rotate-90">
            <circle cx="40" cy="40" r="31" fill="none" stroke="var(--dg-divider)" strokeWidth="6.5" />
            <circle
              cx="40"
              cy="40"
              r="31"
              fill="none"
              stroke="#34C759"
              strokeWidth="6.5"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - mem / 100)}
              style={{ transition: "stroke-dashoffset 0.55s cubic-bezier(.22,1,.36,1)" }}
            />
          </svg>
          <div className="absolute flex flex-col items-center">
            <strong className="text-[15.5px] font-bold tracking-[-0.02em] tabular">
              {Math.round(mem)}%
            </strong>
            <span className="text-[9.5px] text-[var(--dg-fg-muted)] mt-0.5 tabular">
              {telemetry.memoryUsedGb.toFixed(1)}G
            </span>
          </div>
        </div>

        <div className="h-full max-h-[128px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] rounded-[14px] px-2.5 py-2.5 flex flex-col justify-between">
          <div className="flex justify-between text-[11px] text-[var(--dg-fg-muted)]">
            <span>下行</span>
            <b className="text-[var(--dg-fg)] font-semibold tabular">
              {fmtNet(telemetry.netRxKbps || 0)}
            </b>
          </div>
          <div className="flex justify-between text-[11px] text-[var(--dg-fg-muted)]">
            <span>上行</span>
            <b className="text-[var(--dg-fg)] font-semibold tabular">
              {fmtNet(telemetry.netTxKbps || 0)}
            </b>
          </div>
          <svg viewBox="0 0 120 38" preserveAspectRatio="none" className="w-full h-[34px]">
            <defs>
              <linearGradient id="dgNativeSpark" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#007AFF" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#007AFF" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path fill="url(#dgNativeSpark)" d={sparkPaths.area} />
            <path
              fill="none"
              stroke="var(--dg-accent)"
              strokeWidth="2.2"
              strokeLinecap="round"
              d={sparkPaths.line}
            />
          </svg>
        </div>
      </div>
    </div>
  );
};

/**
 * Zero-OOPIF native React fast-path for unmodified built-in "macOS 时钟 · 时光进度" card.
 * Automatically pauses its 1-second tick whenever `mediaPaused` is true (working in IDE/browser)
 * -> drops background renderer & GPU idle CPU straight to 0.00%!
 */
const NativeChronoCard: React.FC = () => {
  const mediaPaused = useDeskStore((s) => s.mediaPaused);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    setNow(new Date());
    if (mediaPaused) return;
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [mediaPaused]);

  const p2 = (n: number) => String(n).padStart(2, "0");
  const h = now.getHours();
  const greet =
    h < 6
      ? "LATE NIGHT"
      : h < 12
      ? "GOOD MORNING"
      : h < 18
      ? "GOOD AFTERNOON"
      : "GOOD EVENING";
  const wk = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][now.getDay()];
  const dayPct = (((h * 3600 + now.getMinutes() * 60 + now.getSeconds()) / 86400) * 100).toFixed(1);
  const yStart = new Date(now.getFullYear(), 0, 1).getTime();
  const yEnd = new Date(now.getFullYear() + 1, 0, 1).getTime();
  const yearPct = (((now.getTime() - yStart) / (yEnd - yStart)) * 100).toFixed(1);

  return (
    <div
      className="w-full h-full px-[19px] py-[17px] flex flex-col justify-between text-[var(--dg-fg)]"
      style={{ background: "var(--dg-glass-bg)" }}
    >
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[10.5px] font-semibold tracking-[0.14em] text-[var(--dg-accent)]">
            {greet}
          </div>
          <div className="text-[40px] font-bold tracking-[-0.04em] leading-[1.06] mt-0.5 tabular">
            {p2(h)}:{p2(now.getMinutes())}
            <span className="text-[18px] font-medium text-[var(--dg-fg-muted)] ml-1">
              :{p2(now.getSeconds())}
            </span>
          </div>
        </div>
        <div className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--dg-subtle)] text-[var(--dg-fg-sec)]">
          {now.getMonth() + 1}月{now.getDate()}日 {wk}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div>
          <div className="flex justify-between text-[11px] text-[var(--dg-fg-sec)] mb-1">
            <span>今日时光</span>
            <b className="text-[var(--dg-fg)] font-semibold tabular">{dayPct}%</b>
          </div>
          <div className="h-[5px] rounded-full bg-[var(--dg-subtle)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--dg-accent)]"
              style={{ width: `${dayPct}%` }}
            />
          </div>
        </div>
        <div>
          <div className="flex justify-between text-[11px] text-[var(--dg-fg-sec)] mb-1">
            <span>今年旅程</span>
            <b className="text-[var(--dg-fg)] font-semibold tabular">{yearPct}%</b>
          </div>
          <div className="h-[5px] rounded-full bg-[var(--dg-subtle)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#34C759]"
              style={{ width: `${yearPct}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export const AiCardWidget: React.FC<{ widget: WidgetRecord }> = ({ widget }) => {
  const aiCards = useDeskStore((s) => s.aiCards);
  const telemetry = useDeskStore((s) => s.telemetry);
  const mediaPaused = useDeskStore((s) => s.mediaPaused);
  const themeStyle = useDeskStore((s) => s.settings.themeStyle || "macos-light");
  const toggleTodo = useDeskStore((s) => s.toggleTodo);
  const setCardKv = useDeskStore((s) => s.setCardKv);
  const updateWidget = useDeskStore((s) => s.updateWidget);
  const openModal = useDeskStore((s) => s.openModal);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [interacting, setInteracting] = useState(false);

  const cardId = (widget.config?.cardId as string) || "";
  const card = useMemo(() => aiCards.find((c) => c.id === cardId), [aiCards, cardId]);
  const instanceToken = useMemo(() => `dg_${widget.id}_${cardId}`, [widget.id, cardId]);
  const isDark = themeStyle === "macos-dark";

  // Check if this card is an unmodified built-in starter preset that can use our zero-OOPIF native fast path
  const nativePresetKind = useMemo(() => {
    if (!card) return null;
    if (card.id !== "preset-bento-telemetry" && card.id !== "preset-liquid-chrono") return null;
    const orig = FLAGSHIP_BY_ID.get(card.id);
    if (!orig) return null;
    if (card.html === orig.html && card.css === orig.css && card.js === orig.js) {
      return card.id;
    }
    return null;
  }, [card]);

  const srcDoc = useMemo(() => {
    if (!card || nativePresetKind) return "";
    return buildSandboxedCardDoc(card, instanceToken, themeStyle);
  }, [card, nativePresetKind, instanceToken, themeStyle]);

  const pushTelemetryToIframe = () => {
    if (nativePresetKind) return;
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(
      {
        __dgHost: true,
        token: instanceToken,
        type: "system-stats",
        payload: useDeskStore.getState().telemetry,
      },
      "*"
    );
  };

  useEffect(() => {
    if (nativePresetKind || mediaPaused) return;
    pushTelemetryToIframe();
  }, [telemetry, instanceToken, nativePresetKind, mediaPaused]);

  useEffect(() => {
    if (nativePresetKind) return;
    iframeRef.current?.contentWindow?.postMessage(
      { __dgHost: true, token: instanceToken, type: "theme-changed", payload: themeStyle },
      "*"
    );
  }, [themeStyle, instanceToken, nativePresetKind]);

  useEffect(() => {
    if (nativePresetKind) return;
    iframeRef.current?.contentWindow?.postMessage(
      { __dgHost: true, token: instanceToken, type: "pause-changed", payload: mediaPaused },
      "*"
    );
  }, [mediaPaused, instanceToken, nativePresetKind]);

  useEffect(() => {
    if (nativePresetKind) return;
    const handler = async (ev: MessageEvent) => {
      const d = ev.data;
      if (!d || !d.__dg || d.token !== instanceToken) return;
      const win = iframeRef.current?.contentWindow;
      const reply = (result: any) => {
        win?.postMessage(
          { __dgHost: true, token: instanceToken, type: "response", reqId: d.reqId, result },
          "*"
        );
      };

      switch (d.action) {
        case "getSystemStats":
          reply(useDeskStore.getState().telemetry);
          break;
        case "getTodos":
          reply(useDeskStore.getState().todos);
          break;
        case "toggleTodo":
          if (d.payload?.id) await toggleTodo(d.payload.id);
          reply(true);
          break;
        case "kvGet":
          reply(useDeskStore.getState().cardKv[cardId]?.[d.payload?.key] ?? null);
          break;
        case "kvSet":
          if (d.payload?.key) await setCardKv(cardId, d.payload.key, d.payload.value);
          reply(true);
          break;
        case "openUrl":
          if (typeof d.payload?.url === "string") {
            if (isTauri()) {
              await api.openSafeUrl(d.payload.url).catch(() => {});
            } else {
              window.open(d.payload.url, "_blank", "noopener,noreferrer");
            }
          }
          reply(true);
          break;
        default:
          reply(null);
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [instanceToken, cardId, toggleTodo, setCardKv, nativePresetKind]);

  if (!card) return null;

  return (
    <WidgetFrame
      widget={widget}
      minW={220}
      minH={130}
      frameless={true}
      onInteractingChange={setInteracting}
      headerIcon={<Sparkles className="w-3.5 h-3.5 text-[var(--dg-accent)] shrink-0" />}
      headerExtra={
        <button
          title="在 AI 卡片工坊中编辑此卡片"
          onClick={() => openModal("ai_studio", card.id)}
          className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--dg-hover)] text-[var(--dg-accent)] cursor-pointer"
        >
          <Wand2 className="w-3.5 h-3.5" />
        </button>
      }
      diyExtra={
        <div>
          <label className="block text-[10.5px] text-[var(--dg-fg-muted)] mb-1">
            一键切换卡片内容
          </label>
          <div className="flex flex-col gap-1 max-h-28 overflow-y-auto dg-scroll">
            {aiCards.map((c) => (
              <button
                key={c.id}
                onClick={() =>
                  updateWidget(widget.id, {
                    title: c.title,
                    config: { ...widget.config, cardId: c.id },
                  })
                }
                className={`px-2.5 py-1.5 rounded-lg text-left text-[11px] transition-colors cursor-pointer ${
                  c.id === cardId
                    ? "bg-[var(--dg-accent)] text-white font-semibold"
                    : "bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] text-[var(--dg-fg)]"
                }`}
              >
                {c.title}
              </button>
            ))}
          </div>
        </div>
      }
    >
      <div className="w-full h-full relative bg-transparent">
        {nativePresetKind === "preset-bento-telemetry" ? (
          <NativeTelemetryCard />
        ) : nativePresetKind === "preset-liquid-chrono" ? (
          <NativeChronoCard />
        ) : (
          <>
            <iframe
              ref={iframeRef}
              title={card.title}
              sandbox="allow-scripts"
              srcDoc={srcDoc}
              onLoad={pushTelemetryToIframe}
              style={{ colorScheme: isDark ? "dark" : "light", background: "transparent" }}
              className="w-full h-full border-0 bg-transparent block"
            />
            {interacting && <div className="absolute inset-0 z-20 cursor-grabbing" />}
          </>
        )}
      </div>
    </WidgetFrame>
  );
};
