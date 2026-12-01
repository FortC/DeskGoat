import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Box,
  Check,
  CheckSquare,
  Copy,
  Film,
  FolderOpen,
  GitBranch,
  Globe,
  Loader2,
  Network,
  Play,
  Search,
  ShieldAlert,
  Smartphone,
  StickyNote,
  Terminal,
  Wrench,
} from "lucide-react";
import { WidgetFrame } from "./WidgetFrame";
import { useDeskStore } from "../../store/useDeskStore";
import { api, isTauri } from "../../lib/tauri";
import type { CliCardAction, CliToolRunResult, WidgetRecord } from "../../types";

interface CliToolCardWidgetProps {
  widget: WidgetRecord;
}

const renderToolIcon = (icon: string, className = "w-3.5 h-3.5") => {
  switch (icon) {
    case "git":
      return <GitBranch className={className} />;
    case "box":
      return <Box className={className} />;
    case "film":
      return <Film className={className} />;
    case "network":
      return <Network className={className} />;
    case "globe":
      return <Globe className={className} />;
    case "search":
      return <Search className={className} />;
    case "smartphone":
      return <Smartphone className={className} />;
    case "wrench":
      return <Wrench className={className} />;
    default:
      return <Terminal className={className} />;
  }
};

/**
 * Zero-Iframe Native Desktop CLI Tool Card.
 * Runs registered Windows CLI tools directly via DeskGoat's safe argv runner with parameter inputs,
 * mutating-action confirmation guard, live output viewer, and 1-click Memo/Todo handoff.
 */
export const CliToolCardWidget: React.FC<CliToolCardWidgetProps> = ({ widget }) => {
  const cliToolCards = useDeskStore((s) => s.cliToolCards);
  const settings = useDeskStore((s) => s.settings);
  const addMemo = useDeskStore((s) => s.addMemo);
  const addTodo = useDeskStore((s) => s.addTodo);
  const openModal = useDeskStore((s) => s.openModal);
  const showToast = useDeskStore((s) => s.showToast);

  const card = useMemo(
    () => cliToolCards.find((c) => c.id === widget.config?.cliCardId),
    [cliToolCards, widget.config?.cliCardId]
  );

  const [cwd, setCwd] = useState<string>(card?.defaultCwd || "");
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [runningId, setRunningId] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<CliCardAction | null>(null);
  const [lastResult, setLastResult] = useState<CliToolRunResult | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!card) return;
    if (card.defaultCwd && !cwd) setCwd(card.defaultCwd);
    setParamValues((prev) => {
      const next = { ...prev };
      for (const p of card.params) {
        if (next[p.name] === undefined) {
          next[p.name] = p.defaultValue || "";
        }
      }
      return next;
    });
  }, [card?.id]);

  const executeAction = async (act: CliCardAction, bypassConfirm = false) => {
    if (!card) return;
    if (
      !bypassConfirm &&
      act.safety === "mutating" &&
      settings.cliConfirmMutating !== false
    ) {
      setPendingConfirm(act);
      return;
    }
    setPendingConfirm(null);
    setRunningId(act.id);
    setLastError(null);
    try {
      if (!isTauri()) {
        setLastError("需在 DeskGoat 客户端中运行本机 CLI 工具");
        return;
      }
      const tid = act.toolId || card.toolId;
      const res = await api.runToolCliAction(
        tid,
        act.argsTemplate,
        paramValues,
        cwd.trim() || null,
        45
      );
      setLastResult(res);
      if (res.exitCode !== 0 && !res.stdout && res.stderr) {
        showToast(`CLI 返回码 ${res.exitCode}`);
      }
    } catch (e: any) {
      setLastError(String(e));
    } finally {
      setRunningId(null);
    }
  };

  const handlePickParamPath = async (name: string, kind: string) => {
    const picked = await api.pickFile({
      title: kind === "folder" ? "选择目录" : "选择本地文件",
      directory: kind === "folder",
    });
    if (picked) {
      setParamValues((prev) => ({ ...prev, [name]: picked }));
    }
  };

  const handlePickCwd = async () => {
    const dir = await api.pickFile({ title: "选择 CLI 运行工作目录", directory: true });
    if (dir) setCwd(dir);
  };

  const outputText = lastResult
    ? [lastResult.stdout, lastResult.stderr].filter(Boolean).join("\n") || "（命令执行完成，无标准输出）"
    : "";

  const handleCopyOutput = async () => {
    if (!outputText) return;
    if (isTauri()) {
      await api.copyClipboardText(outputText).catch(() => {});
    } else {
      navigator.clipboard?.writeText(outputText).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  if (!card) {
    return (
      <WidgetFrame widget={widget} minW={280} minH={170} headerIcon={<Terminal className="w-3.5 h-3.5" />}>
        <div className="h-full flex flex-col items-center justify-center p-4 text-center gap-2 text-xs text-[var(--dg-fg-muted)]">
          <div>未找到对应的 CLI 工具卡片配置</div>
          <button
            onClick={() => openModal("picoclaw_hub")}
            className="px-3 py-1 rounded-lg bg-[var(--dg-accent)] text-white text-[11px] font-semibold cursor-pointer"
          >
            打开工具 CLI 中心
          </button>
        </div>
      </WidgetFrame>
    );
  }

  return (
    <WidgetFrame
      widget={widget}
      minW={300}
      minH={200}
      accentColor={card.accentColor || "#007AFF"}
      headerIcon={renderToolIcon(card.icon, "w-3.5 h-3.5")}
      headerExtra={
        <div className="flex items-center gap-1">
          <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-[var(--dg-subtle)] text-[var(--dg-fg-sec)]">
            {card.toolId}
          </span>
          <button
            title={cwd ? `工作目录: ${cwd}` : "设置工作目录"}
            onClick={handlePickCwd}
            className="p-1 rounded hover:bg-[var(--dg-hover)] text-[var(--dg-fg-muted)] hover:text-[var(--dg-fg)] cursor-pointer"
          >
            <FolderOpen className="w-3 h-3" />
          </button>
        </div>
      }
    >
      <div
        data-testid="cli-tool-card-widget"
        className="h-full flex flex-col p-2.5 gap-2 text-[11.5px] min-h-0"
      >
        {card.description && (
          <div className="text-[10.5px] text-[var(--dg-fg-muted)] leading-snug shrink-0 flex items-center justify-between gap-2">
            <span className="truncate">{card.description}</span>
            {cwd && (
              <span
                title={cwd}
                className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-[var(--dg-subtle)] text-[var(--dg-fg-sec)] max-w-[120px] truncate shrink-0"
              >
                {cwd.split(/[\\/]/).pop()}
              </span>
            )}
          </div>
        )}

        {/* Dynamic Parameter Inputs */}
        {card.params.length > 0 && (
          <div className="flex flex-col gap-1.5 shrink-0">
            {card.params.map((p) => (
              <div key={p.name} className="flex items-center gap-1.5">
                <span className="text-[10.5px] text-[var(--dg-fg-sec)] w-20 truncate shrink-0">
                  {p.label}
                </span>
                <input
                  value={paramValues[p.name] ?? ""}
                  onChange={(e) =>
                    setParamValues((prev) => ({ ...prev, [p.name]: e.target.value }))
                  }
                  placeholder={p.placeholder || p.name}
                  className="flex-1 min-w-0 bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2 py-1 text-[11px] text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)] font-mono"
                />
                {(p.kind === "path" || p.kind === "folder") && (
                  <button
                    type="button"
                    title={p.kind === "folder" ? "选择目录" : "选择文件"}
                    onClick={() => handlePickParamPath(p.name, p.kind)}
                    className="px-2 py-1 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-[10.5px] cursor-pointer shrink-0"
                  >
                    浏览
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* 1-Click Action Buttons */}
        <div className="flex flex-wrap gap-1.5 shrink-0">
          {card.actions.map((act) => {
            const busy = runningId === act.id;
            const isMut = act.safety === "mutating";
            return (
              <button
                key={act.id}
                type="button"
                disabled={runningId !== null}
                title={act.description || act.argsTemplate.join(" ")}
                onClick={() => executeAction(act)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer disabled:opacity-50 ${
                  isMut
                    ? "bg-amber-500/12 hover:bg-amber-500 text-amber-600 dark:text-amber-400 hover:text-white border-amber-500/30"
                    : "bg-[var(--dg-accent-soft)] hover:bg-[var(--dg-accent)] text-[var(--dg-accent-fg)] hover:text-white border-[var(--dg-accent)]/25"
                }`}
              >
                {busy ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : isMut ? (
                  <ShieldAlert className="w-3 h-3" />
                ) : (
                  <Play className="w-3 h-3" />
                )}
                <span>{act.label}</span>
              </button>
            );
          })}
        </div>

        {/* Inline Safety Confirmation for Mutating CLI Commands */}
        {pendingConfirm && (
          <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 px-2.5 py-2 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5 text-[10.5px] text-amber-700 dark:text-amber-300 min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                确认执行修改操作「{pendingConfirm.label}」？
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => executeAction(pendingConfirm, true)}
                className="px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10.5px] font-semibold cursor-pointer"
              >
                确认
              </button>
              <button
                onClick={() => setPendingConfirm(null)}
                className="px-2 py-0.5 rounded-md bg-[var(--dg-subtle)] text-[var(--dg-fg-sec)] text-[10.5px] cursor-pointer"
              >
                取消
              </button>
            </div>
          </div>
        )}

        {/* Inline Result Output Viewer */}
        {lastError && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-2 text-[10.5px] text-rose-500 whitespace-pre-wrap break-all overflow-y-auto dg-scroll flex-1 min-h-[48px]">
            {lastError}
          </div>
        )}

        {lastResult && !lastError && (
          <div className="flex-1 min-h-[60px] flex flex-col rounded-xl bg-[var(--dg-input-bg)] border border-[var(--dg-divider)] overflow-hidden">
            <div className="px-2 py-1 border-b border-[var(--dg-divider)] flex items-center justify-between gap-1 text-[10px] shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`px-1.5 py-0.2 rounded font-mono font-bold ${
                    lastResult.exitCode === 0
                      ? "bg-emerald-500/15 text-emerald-600"
                      : "bg-rose-500/15 text-rose-500"
                  }`}
                >
                  code {lastResult.exitCode}
                </span>
                <span className="text-[var(--dg-fg-muted)] tabular">{lastResult.elapsedMs}ms</span>
                <span className="text-[var(--dg-fg-muted)] font-mono truncate">
                  {lastResult.commandPreview}
                </span>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  title="复制输出"
                  onClick={handleCopyOutput}
                  className="p-1 rounded hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                </button>
                <button
                  title="写入随心记"
                  onClick={() =>
                    addMemo(`[${card.title}] ${outputText.slice(0, 320)} #CLI`, "sky")
                  }
                  className="p-1 rounded hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
                >
                  <StickyNote className="w-3 h-3" />
                </button>
                <button
                  title="转为待办"
                  onClick={() =>
                    addTodo(
                      `${card.title}: ${outputText.split("\n")[0]?.slice(0, 60) || "处理结果"}`,
                      "medium",
                      null,
                      "CLI"
                    )
                  }
                  className="p-1 rounded hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
                >
                  <CheckSquare className="w-3 h-3" />
                </button>
              </div>
            </div>
            <pre className="flex-1 overflow-auto dg-scroll p-2 m-0 text-[10.5px] leading-relaxed font-mono text-[var(--dg-fg)] whitespace-pre-wrap break-all select-text">
              {outputText}
            </pre>
          </div>
        )}
      </div>
    </WidgetFrame>
  );
};
