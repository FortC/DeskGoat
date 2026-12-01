import React, { useMemo, useState } from "react";
import {
  CheckSquare,
  Copy,
  Pin,
  Plus,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { WidgetFrame } from "./WidgetFrame";
import { useDeskStore } from "../../store/useDeskStore";
import { api, isTauri } from "../../lib/tauri";
import type { QuickMemo, WidgetRecord } from "../../types";

const MEMO_COLORS: { id: QuickMemo["color"]; dot: string; tint: string }[] = [
  { id: "amber", dot: "bg-amber-400", tint: "border-l-amber-400" },
  { id: "sky", dot: "bg-sky-400", tint: "border-l-sky-400" },
  { id: "emerald", dot: "bg-emerald-400", tint: "border-l-emerald-400" },
  { id: "rose", dot: "bg-rose-400", tint: "border-l-rose-400" },
  { id: "violet", dot: "bg-violet-400", tint: "border-l-violet-400" },
];

export const MemoWidget: React.FC<{ widget: WidgetRecord }> = ({ widget }) => {
  const memos = useDeskStore((s) => s.memos);
  const addMemo = useDeskStore((s) => s.addMemo);
  const updateMemo = useDeskStore((s) => s.updateMemo);
  const deleteMemo = useDeskStore((s) => s.deleteMemo);
  const addTodo = useDeskStore((s) => s.addTodo);
  const setPetChatOpen = useDeskStore((s) => s.setPetChatOpen);
  const showToast = useDeskStore((s) => s.showToast);

  const [draft, setDraft] = useState("");
  const [color, setColor] = useState<QuickMemo["color"]>("amber");
  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const m of memos) {
      for (const t of m.tags || []) set.add(t);
    }
    return Array.from(set).slice(0, 8);
  }, [memos]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return memos.filter((m) => {
      if (activeTag && !(m.tags || []).includes(activeTag)) return false;
      if (q && !m.content.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [memos, query, activeTag]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!draft.trim()) return;
    await addMemo(draft, color);
    setDraft("");
  };

  return (
    <WidgetFrame
      widget={widget}
      accentColor="#FF9500"
      headerExtra={
        <div className="flex items-center gap-1">
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#FF9500]/15 text-[#FF9500] font-semibold tabular">
            {memos.length} 条
          </span>
          <button
            title="呼出桌宠随心记面板 (Alt+M)"
            onClick={() => setPetChatOpen(true, "memo")}
            className="p-1 rounded-md hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FF9500]" />
          </button>
        </div>
      }
    >
      <div className="h-full flex flex-col gap-2 p-2.5">
        {/* Quick Entry Box */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-1.5 shrink-0">
          <div className="flex items-start gap-1.5 rounded-xl bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] px-2.5 py-1.5 focus-within:border-[var(--dg-accent)] transition-colors">
            <textarea
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="随手记一条灵感、命令或进度… 支持 #标签（回车保存）"
              className="flex-1 bg-transparent text-[11.5px] leading-snug text-[var(--dg-fg)] placeholder:text-[var(--dg-fg-muted)] outline-none resize-none"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              title="保存随心记"
              className="mt-0.5 p-1.5 rounded-lg bg-[var(--dg-accent)] text-white disabled:opacity-40 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-1.5">
              {MEMO_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setColor(c.id)}
                  className={`w-3.5 h-3.5 rounded-full ${c.dot} cursor-pointer transition-transform ${
                    color === c.id ? "ring-2 ring-[var(--dg-fg)]/45 scale-110" : "opacity-65 hover:opacity-100"
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--dg-subtle)] text-[10.5px] max-w-[140px]">
              <Search className="w-3 h-3 text-[var(--dg-fg-muted)] shrink-0" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="筛选…"
                className="w-full bg-transparent outline-none text-[var(--dg-fg)] placeholder:text-[var(--dg-fg-muted)]"
              />
              {query && (
                <button type="button" onClick={() => setQuery("")} className="cursor-pointer">
                  <X className="w-2.5 h-2.5 text-[var(--dg-fg-muted)]" />
                </button>
              )}
            </div>
          </div>
        </form>

        {/* Tag Filter Pills */}
        {allTags.length > 0 && (
          <div className="flex items-center gap-1 overflow-x-auto dg-dock-scroll shrink-0 pb-0.5">
            <button
              onClick={() => setActiveTag(null)}
              className={`px-2 py-0.5 rounded-full text-[10px] font-medium cursor-pointer shrink-0 ${
                activeTag === null
                  ? "bg-[var(--dg-accent)] text-white"
                  : "bg-[var(--dg-subtle)] text-[var(--dg-fg-sec)] hover:bg-[var(--dg-hover)]"
              }`}
            >
              全部
            </button>
            {allTags.map((t) => (
              <button
                key={t}
                onClick={() => setActiveTag(activeTag === t ? null : t)}
                className={`px-2 py-0.5 rounded-full text-[10px] font-medium cursor-pointer shrink-0 ${
                  activeTag === t
                    ? "bg-[var(--dg-accent)] text-white"
                    : "bg-[var(--dg-subtle)] text-[var(--dg-fg-sec)] hover:bg-[var(--dg-hover)]"
                }`}
              >
                #{t}
              </button>
            ))}
          </div>
        )}

        {/* Memo Cards */}
        <div className="flex-1 min-h-0 overflow-y-auto dg-scroll flex flex-col gap-1.5 pr-0.5">
          {filtered.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-6 text-[var(--dg-fg-muted)] gap-1.5">
              <StickyNote className="w-6 h-6 opacity-45" />
              <span className="text-[11px]">
                {memos.length === 0
                  ? "随手记录灵感、备忘或项目进展，支持 #标签 自动分类"
                  : "没有匹配的随心记"}
              </span>
            </div>
          ) : (
            filtered.map((m) => {
              const tint =
                MEMO_COLORS.find((c) => c.id === m.color)?.tint || "border-l-amber-400";
              return (
                <div
                  key={m.id}
                  className={`group rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] border-l-[3px] ${tint} px-2.5 py-2 transition-colors`}
                >
                  <div className="text-[11.5px] leading-[1.45] text-[var(--dg-fg)] whitespace-pre-wrap break-words">
                    {m.content}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 flex-wrap min-w-0">
                      {m.pinned && (
                        <span className="text-[9.5px] font-semibold text-amber-500">★ 置顶</span>
                      )}
                      {(m.tags || []).slice(0, 3).map((t) => (
                        <span
                          key={t}
                          className="text-[9.5px] px-1.5 py-0.2 rounded bg-[var(--dg-input-bg)] text-[var(--dg-fg-sec)]"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100 shrink-0">
                      <button
                        title={m.pinned ? "取消置顶" : "置顶"}
                        onClick={() => updateMemo(m.id, { pinned: !m.pinned })}
                        className={`p-1 rounded hover:bg-[var(--dg-input-bg)] cursor-pointer ${
                          m.pinned ? "text-amber-500" : "text-[var(--dg-fg-muted)]"
                        }`}
                      >
                        <Pin className="w-3 h-3" />
                      </button>
                      <button
                        title="一键转为桌面待办"
                        onClick={async () => {
                          await addTodo(m.content.replace(/#\S+/g, "").trim() || m.content, "medium", null, "随心记");
                        }}
                        className="p-1 rounded hover:bg-[var(--dg-input-bg)] text-[var(--dg-fg-muted)] hover:text-emerald-500 cursor-pointer"
                      >
                        <CheckSquare className="w-3 h-3" />
                      </button>
                      <button
                        title="复制内容"
                        onClick={async () => {
                          if (isTauri()) await api.copyClipboardText(m.content);
                          else await navigator.clipboard?.writeText(m.content);
                          showToast("已复制随心记内容");
                        }}
                        className="p-1 rounded hover:bg-[var(--dg-input-bg)] text-[var(--dg-fg-muted)] hover:text-[var(--dg-fg)] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        title="删除"
                        onClick={() => deleteMemo(m.id)}
                        className="p-1 rounded hover:bg-rose-500/15 text-[var(--dg-fg-muted)] hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </WidgetFrame>
  );
};
