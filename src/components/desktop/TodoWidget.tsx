import React, { useMemo, useState } from "react";
import { Calendar as CalIcon, Check, CheckCircle2, Flag, Plus, Trash2 } from "lucide-react";
import { WidgetFrame } from "./WidgetFrame";
import { useDeskStore } from "../../store/useDeskStore";
import { formatDateKey } from "../../lib/lunar";
import type { WidgetRecord } from "../../types";

const PRIORITY_META: Record<string, { label: string; color: string; bg: string }> = {
  high: { label: "紧急", color: "text-[#FF3B30]", bg: "bg-rose-500/12 border-rose-500/25" },
  medium: { label: "普通", color: "text-[var(--dg-accent-fg)]", bg: "bg-[var(--dg-accent-soft)] border-[var(--dg-accent)]/25" },
  low: { label: "低优", color: "text-[var(--dg-fg-muted)]", bg: "bg-[var(--dg-subtle)] border-[var(--dg-divider)]" },
};

export const TodoWidget: React.FC<{ widget: WidgetRecord }> = ({ widget }) => {
  const todos = useDeskStore((s) => s.todos);
  const addTodo = useDeskStore((s) => s.addTodo);
  const toggleTodo = useDeskStore((s) => s.toggleTodo);
  const deleteTodo = useDeskStore((s) => s.deleteTodo);
  const clearDoneTodos = useDeskStore((s) => s.clearDoneTodos);

  const [tab, setTab] = useState<"todo" | "today" | "done">("todo");
  const [input, setInput] = useState("");
  const [priority, setPriority] = useState<"high" | "medium" | "low">("medium");
  const [dueDate, setDueDate] = useState<string>("");

  const todayStr = formatDateKey(new Date());

  const stats = useMemo(() => {
    const total = todos.length;
    const doneCount = todos.filter((t) => t.done).length;
    const openCount = total - doneCount;
    const pct = total === 0 ? 0 : Math.round((doneCount / total) * 100);
    return { total, doneCount, openCount, pct };
  }, [todos]);

  const filtered = useMemo(() => {
    if (tab === "done") return todos.filter((t) => t.done);
    if (tab === "today") return todos.filter((t) => !t.done && t.dueDate === todayStr);
    return todos.filter((t) => !t.done);
  }, [todos, tab, todayStr]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    await addTodo(input, priority, dueDate || null, "");
    setInput("");
    setDueDate("");
  };

  return (
    <WidgetFrame
      widget={widget}
      minW={260}
      minH={220}
      accentColor="#34C759"
      headerIcon={<CheckCircle2 className="w-3.5 h-3.5 text-[#34C759] shrink-0" />}
      headerExtra={
        <span className="text-[10.5px] font-semibold text-[var(--dg-fg-sec)] bg-[var(--dg-subtle)] px-2 py-0.5 rounded-full tabular mr-1">
          {stats.doneCount}/{stats.total} · {stats.pct}%
        </span>
      }
    >
      <div className="h-full flex flex-col p-3 gap-2">
        {/* Progress bar */}
        <div className="h-1 rounded-full bg-[var(--dg-subtle)] overflow-hidden shrink-0">
          <div
            className="h-full rounded-full bg-[#34C759] transition-all duration-500"
            style={{ width: `${stats.pct}%` }}
          />
        </div>

        {/* macOS Segmented Control */}
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex bg-[var(--dg-subtle)] p-0.5 rounded-lg">
            {(
              [
                ["todo", `待办 ${stats.openCount}`],
                ["today", "今日"],
                ["done", `已办 ${stats.doneCount}`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                  tab === k
                    ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] shadow-xs"
                    : "text-[var(--dg-fg-sec)] hover:text-[var(--dg-fg)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === "done" && stats.doneCount > 0 && (
            <button
              onClick={clearDoneTodos}
              className="text-[11px] text-rose-500 hover:opacity-80 px-2 py-0.5 rounded-md hover:bg-rose-500/10 cursor-pointer"
            >
              清空已办
            </button>
          )}
        </div>

        {/* Quick Add */}
        {tab !== "done" && (
          <form onSubmit={handleAdd} className="flex flex-col gap-1.5 shrink-0">
            <div className="flex items-center gap-1.5 bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-xl p-1 pl-3 focus-within:border-[var(--dg-accent)] transition-colors">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="新建提醒事项，回车添加..."
                className="flex-1 bg-transparent text-xs text-[var(--dg-fg)] placeholder:text-[var(--dg-fg-muted)] outline-none"
              />
              <button
                type="submit"
                className="w-6 h-6 rounded-lg bg-[var(--dg-accent)] hover:opacity-90 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              </button>
            </div>

            <div className="flex items-center justify-between text-[10.5px] px-0.5">
              <div className="flex items-center gap-1">
                {(["high", "medium", "low"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-medium transition-all cursor-pointer ${
                      priority === p
                        ? PRIORITY_META[p].bg + " " + PRIORITY_META[p].color
                        : "border-transparent text-[var(--dg-fg-muted)] hover:text-[var(--dg-fg)]"
                    }`}
                  >
                    <Flag className="w-2.5 h-2.5 inline mr-0.5" />
                    {PRIORITY_META[p].label}
                  </button>
                ))}
              </div>
              <label className="relative flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer">
                <CalIcon className="w-3 h-3 shrink-0" />
                <span className="text-[10px] tabular">
                  {dueDate ? dueDate.slice(5) : "截止日"}
                </span>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
              </label>
            </div>
          </form>
        )}

        {/* Reminders List */}
        <div className="flex-1 overflow-y-auto dg-scroll flex flex-col gap-1.5 pr-0.5">
          {filtered.length === 0 ? (
            <div className="my-auto text-center text-xs text-[var(--dg-fg-muted)] py-6">
              {tab === "done" ? "暂无已完成事项" : "今日清单已清空"}
            </div>
          ) : (
            filtered.map((item) => {
              const pMeta = PRIORITY_META[item.priority] ?? PRIORITY_META.medium;
              return (
                <div
                  key={item.id}
                  className="group/row flex items-start gap-2.5 px-2.5 py-2 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] transition-colors"
                >
                  <button
                    onClick={() => toggleTodo(item.id)}
                    className={`mt-0.5 w-4 h-4 rounded-full border-[1.5px] flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                      item.done
                        ? "bg-[#34C759] border-[#34C759] text-white"
                        : "border-[var(--dg-fg-muted)] hover:border-[var(--dg-accent)]"
                    }`}
                  >
                    {item.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div
                      className={`text-xs leading-snug break-words ${
                        item.done
                          ? "line-through text-[var(--dg-fg-muted)]"
                          : "text-[var(--dg-fg)] font-medium"
                      }`}
                    >
                      {item.title}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <span
                        className={`text-[9.5px] px-1.5 py-0.2 rounded border ${pMeta.bg} ${pMeta.color}`}
                      >
                        {pMeta.label}
                      </span>
                      {item.dueDate && (
                        <span
                          className={`text-[10px] tabular ${
                            !item.done && item.dueDate < todayStr
                              ? "text-rose-500 font-medium"
                              : "text-[var(--dg-fg-muted)]"
                          }`}
                        >
                          {item.dueDate}
                        </span>
                      )}
                      {item.tag && (
                        <span className="text-[10px] text-[var(--dg-accent-fg)] bg-[var(--dg-accent-soft)] px-1.5 rounded">
                          #{item.tag}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => deleteTodo(item.id)}
                    className="opacity-0 group-hover/row:opacity-100 w-5 h-5 rounded-full flex items-center justify-center hover:bg-rose-500/15 text-[var(--dg-fg-muted)] hover:text-rose-500 transition-all cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </WidgetFrame>
  );
};
