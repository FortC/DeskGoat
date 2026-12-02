import React, { useEffect, useRef, useState } from "react";
import {
  AppWindow,
  Calculator,
  CheckCircle2,
  Clipboard,
  CornerDownLeft,
  FileText,
  Folder,
  Globe,
  Monitor,
  PlusCircle,
  Power,
  Search,
  Sparkles,
  StickyNote,
  Terminal,
  Zap,
} from "lucide-react";
import { api, isTauri } from "../../lib/tauri";
import type { AppSettings, SearchResultItem } from "../../types";

export const SpotlightApp: React.FC = () => {
  const [query, setQuery] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("q") || "";
  });
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [copiedHint, setCopiedHint] = useState(false);
  const [themeStyle, setThemeStyle] = useState("macos-light");
  const inputRef = useRef<HTMLInputElement | null>(null);

  const runSearch = async (q: string) => {
    if (!isTauri()) return;
    const list = await api.searchSpotlight(q);
    setResults(list);
    setSelectedIdx(0);
  };

  useEffect(() => {
    const initialQ =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("q") || ""
        : "";
    runSearch(initialQ);
    inputRef.current?.focus();

    if (!isTauri()) return;
    api.getWorkspaceState().then((s) => {
      if (s.settings?.themeStyle) setThemeStyle(s.settings.themeStyle);
    });

    const unsubs: (() => void)[] = [];
    const bind = async () => {
      unsubs.push(
        await api.onEvent<string | null>("spotlight-opened", (initialQuery) => {
          const nextQ = typeof initialQuery === "string" ? initialQuery : "";
          setQuery(nextQ);
          setCopiedHint(false);
          runSearch(nextQ);
          setTimeout(() => {
            inputRef.current?.focus();
            inputRef.current?.setSelectionRange(nextQ.length, nextQ.length);
          }, 20);
        })
      );
      unsubs.push(
        await api.onEvent<AppSettings>("settings-updated", (s) => {
          if (s.themeStyle) setThemeStyle(s.themeStyle);
        })
      );
    };
    bind();
    return () => unsubs.forEach((u) => u());
  }, []);

  useEffect(() => {
    const t = setTimeout(() => runSearch(query), 15);
    return () => clearTimeout(t);
  }, [query]);

  const executeItem = async (item: SearchResultItem, reveal = false) => {
    if (!item || item.kind === "info") return;

    if (item.kind === "calc" || item.kind === "clipboard") {
      await api
        .copyClipboardText(item.target)
        .catch(() => navigator.clipboard?.writeText(item.target).catch(() => {}));
      setCopiedHint(true);
      setTimeout(() => {
        setCopiedHint(false);
        api.hideSearchWindow();
      }, 380);
      return;
    }

    if (item.kind === "window") {
      const hwnd = Number(item.target);
      if (Number.isFinite(hwnd) && hwnd !== 0) {
        await api.toggleRunningWindow(hwnd).catch(() => {});
      }
      await api.hideSearchWindow();
      return;
    }

    if (item.kind === "sys_action") {
      await api.runPowerAction(item.target).catch(() => {});
      await api.hideSearchWindow();
      return;
    }

    if (item.kind === "create_todo") {
      await api.upsertTodo({
        id: crypto.randomUUID(),
        title: item.target,
        note: "",
        done: false,
        priority: "medium",
        dueDate: null,
        tag: "速记",
        createdAt: Math.floor(Date.now() / 1000),
        completedAt: null,
      });
      await api.hideSearchWindow();
      return;
    }

    if (item.kind === "create_memo") {
      const now = Math.floor(Date.now() / 1000);
      const tags = Array.from(
        new Set(
          item.target
            .split(/\s+/)
            .filter((w) => w.startsWith("#") && w.length > 1)
            .map((w) => w.slice(1).trim())
        )
      );
      await api.upsertMemo({
        id: crypto.randomUUID(),
        content: item.target,
        tags,
        pinned: false,
        color: "amber",
        createdAt: now,
        updatedAt: now,
      });
      await api.hideSearchWindow();
      return;
    }

    if (item.kind === "create_cli_card") {
      try {
        const card = await api.generateCliToolCard(item.target, true);
        if (card?.id) {
          await api.triggerDesktopAction(`place_cli_card:${card.id}`);
        } else {
          await api.triggerDesktopAction("open_picoclaw_hub");
        }
      } catch {
        await api.triggerDesktopAction("open_picoclaw_hub");
      }
      await api.hideSearchWindow();
      return;
    }

    if (item.kind === "action") {
      await api.triggerDesktopAction(item.target);
      await api.hideSearchWindow();
      return;
    }

    if (item.kind === "card") {
      await api.triggerDesktopAction("open_ai_studio");
      await api.hideSearchWindow();
      return;
    }

    if (item.kind === "web") {
      await api.openSafeUrl(item.target).catch(() => {});
      await api.hideSearchWindow();
      return;
    }

    if (item.kind === "todo") {
      await api.hideSearchWindow();
      return;
    }

    if (reveal) {
      await api.revealInExplorer(item.target).catch(() => {});
    } else {
      await api.launchTarget(item.target).catch(() => {});
    }
    await api.hideSearchWindow();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      api.hideSearchWindow();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = results[selectedIdx];
      if (item) executeItem(item, e.ctrlKey);
    }
  };

  const renderIcon = (item: SearchResultItem, active: boolean) => {
    if (item.iconUrl) {
      return <img src={item.iconUrl} alt={item.title} className="w-6 h-6 object-contain shrink-0" />;
    }
    const cls = active ? "w-5 h-5 text-white shrink-0" : "w-5 h-5 text-[var(--dg-accent)] shrink-0";
    switch (item.kind) {
      case "calc":
        return <Calculator className={cls} />;
      case "clipboard":
        return <Clipboard className={cls} />;
      case "window":
        return <Monitor className={cls} />;
      case "sys_action":
        return <Power className={cls} />;
      case "create_todo":
        return <PlusCircle className={cls} />;
      case "create_memo":
        return <StickyNote className={cls} />;
      case "create_cli_card":
        return <Terminal className={cls} />;
      case "todo":
        return <CheckCircle2 className={cls} />;
      case "card":
        return <Sparkles className={cls} />;
      case "web":
        return <Globe className={cls} />;
      case "folder":
        return <Folder className={cls} />;
      case "action":
        return <Zap className={cls} />;
      case "app":
        return <AppWindow className={cls} />;
      default:
        return <FileText className={cls} />;
    }
  };

  const kindLabel = (k: string) => {
    const m: Record<string, string> = {
      window: "运行中",
      clipboard: "剪贴板",
      sys_action: "系统",
      info: "提示",
      app: "应用",
      folder: "目录",
      file: "文件",
      calc: "计算器",
      create_todo: "速记待办",
      create_memo: "随心记",
      create_cli_card: "CLI 工具卡",
      todo: "待办",
      card: "AI 卡片",
      web: "网页",
      action: "指令",
    };
    return m[k] ?? k;
  };

  const applyPrefixChip = (prefix: string) => {
    setQuery(prefix);
    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(prefix.length, prefix.length);
    }, 10);
  };

  const themeClass =
    themeStyle === "macos-dark"
      ? "dg-theme-macos-dark"
      : themeStyle === "macos-clear"
      ? "dg-theme-macos-clear"
      : "dg-theme-macos-light";

  return (
    <div className={`w-screen h-screen p-3.5 bg-transparent flex flex-col ${themeClass}`}>
      <div className="w-full max-h-full rounded-[18px] dg-glass-strong backdrop-blur-2xl flex flex-col overflow-hidden text-[var(--dg-fg)]">
        {/* Authentic macOS Spotlight Input */}
        <div className="h-14 px-4 border-b border-[var(--dg-divider)] flex items-center gap-3 shrink-0">
          <Search className="w-5 h-5 text-[var(--dg-fg-muted)] shrink-0" />
          <input
            ref={inputRef}
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="搜应用/窗口/待办，或点下方指令：cli 建工具卡 / memo 随心记 / cb 剪贴板..."
            className="flex-1 bg-transparent text-[15.5px] font-normal tracking-[-0.01em] text-[var(--dg-fg)] placeholder:text-[var(--dg-fg-muted)] outline-none"
          />
          {copiedHint ? (
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#34C759]/18 text-[#248A3D]">
              已复制
            </span>
          ) : (
            <kbd className="text-[10.5px] px-2 py-0.5 rounded-md bg-[var(--dg-subtle)] text-[var(--dg-fg-muted)] font-mono">
              ESC
            </kbd>
          )}
        </div>

        {/* 1-Click Quick Command Chips (Zero Prefix Memorization Needed!) */}
        <div className="px-3.5 py-1.5 border-b border-[var(--dg-divider)] bg-[var(--dg-subtle)]/75 flex items-center gap-1.5 overflow-x-auto dg-dock-scroll shrink-0">
          {(
            [
              { label: "🛠️ 建 CLI 卡", prefix: "cli " },
              { label: "📝 随心记", prefix: "memo " },
              { label: "✅ 速记待办", prefix: "todo " },
              { label: "📋 剪贴板", prefix: "cb " },
              { label: "⏱️ 时间戳", prefix: "ts" },
            ] as const
          ).map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => applyPrefixChip(chip.prefix)}
              className="px-2 py-0.5 rounded-full bg-[var(--dg-input-bg)] hover:bg-[var(--dg-accent)] hover:text-white border border-[var(--dg-divider)] text-[10.5px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0"
            >
              {chip.label}
            </button>
          ))}
          <button
            type="button"
            onClick={async () => {
              await api.triggerDesktopAction("open_picoclaw_hub");
              await api.hideSearchWindow();
            }}
            className="px-2 py-0.5 rounded-full bg-[var(--dg-input-bg)] hover:bg-[#FF4D4F] hover:text-white border border-[var(--dg-divider)] text-[10.5px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0"
          >
            🦞 工具中心
          </button>
          <button
            type="button"
            onClick={async () => {
              await api.triggerDesktopAction("open_quick_guide");
              await api.hideSearchWindow();
            }}
            className="px-2 py-0.5 rounded-full bg-[var(--dg-input-bg)] hover:bg-[var(--dg-accent)] hover:text-white border border-[var(--dg-divider)] text-[10.5px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0"
          >
            ❓ 快捷键
          </button>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto dg-scroll p-2 flex flex-col gap-0.5">
          {results.map((item, idx) => {
            const active = idx === selectedIdx;
            return (
              <button
                key={item.id}
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => executeItem(item)}
                className={`w-full px-3 py-2 rounded-[10px] flex items-center gap-3 text-left transition-colors cursor-pointer ${
                  active ? "bg-[var(--dg-accent)] text-white" : "hover:bg-[var(--dg-hover)]"
                }`}
              >
                <div className="w-7 h-7 flex items-center justify-center shrink-0">
                  {renderIcon(item, active)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[13.5px] font-semibold truncate">{item.title}</div>
                  <div
                    className={`text-[11px] truncate ${
                      active ? "text-white/80" : "text-[var(--dg-fg-muted)]"
                    }`}
                  >
                    {item.subtitle}
                  </div>
                </div>
                <span
                  className={`text-[10px] font-medium px-2 py-0.5 rounded-md shrink-0 ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-[var(--dg-subtle)] text-[var(--dg-fg-sec)]"
                  }`}
                >
                  {kindLabel(item.kind)}
                </span>
                {active && <CornerDownLeft className="w-3.5 h-3.5 text-white shrink-0" />}
              </button>
            );
          })}
        </div>

        <div className="h-8 px-4 border-t border-[var(--dg-divider)] bg-[var(--dg-subtle)] flex items-center justify-between text-[10.5px] text-[var(--dg-fg-muted)] shrink-0">
          <div className="flex items-center gap-3">
            <span>↑↓ 选择</span>
            <span>Enter 打开</span>
            <span>Ctrl+Enter 定位</span>
            <span>Alt+V 剪贴板</span>
          </div>
          <span className="font-semibold">DeskGoat Spotlight</span>
        </div>
      </div>
    </div>
  );
};
