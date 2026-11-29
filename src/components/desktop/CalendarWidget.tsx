import React, { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { WidgetFrame } from "./WidgetFrame";
import { useDeskStore } from "../../store/useDeskStore";
import { formatDateKey, getLunarInfo } from "../../lib/lunar";
import type { WidgetRecord } from "../../types";

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
const EVENT_COLORS = ["#007AFF", "#34C759", "#FF9500", "#FF3B30", "#5856D6"];

export const CalendarWidget: React.FC<{ widget: WidgetRecord }> = ({ widget }) => {
  const calendarEvents = useDeskStore((s) => s.calendarEvents);
  const todos = useDeskStore((s) => s.todos);
  const addCalendarEvent = useDeskStore((s) => s.addCalendarEvent);
  const deleteCalendarEvent = useDeskStore((s) => s.deleteCalendarEvent);

  const now = new Date();
  const todayKey = formatDateKey(now);

  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth() + 1);
  const [selectedKey, setSelectedKey] = useState(todayKey);
  const [evTitle, setEvTitle] = useState("");
  const [evTime, setEvTime] = useState("");
  const [evColor, setEvColor] = useState(EVENT_COLORS[0]);

  const cells = useMemo(() => {
    const first = new Date(viewYear, viewMonth - 1, 1);
    const startWeekday = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth - 1, 0).getDate();

    const result: {
      dateKey: string;
      year: number;
      month: number;
      day: number;
      inMonth: boolean;
    }[] = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const m = viewMonth === 1 ? 12 : viewMonth - 1;
      const y = viewMonth === 1 ? viewYear - 1 : viewYear;
      result.push({
        dateKey: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
        year: y,
        month: m,
        day: d,
        inMonth: false,
      });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      result.push({
        dateKey: `${viewYear}-${String(viewMonth).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
        year: viewYear,
        month: viewMonth,
        day: d,
        inMonth: true,
      });
    }
    const rem = (7 - (result.length % 7)) % 7;
    for (let d = 1; d <= rem; d++) {
      const m = viewMonth === 12 ? 1 : viewMonth + 1;
      const y = viewMonth === 12 ? viewYear + 1 : viewYear;
      result.push({
        dateKey: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
        year: y,
        month: m,
        day: d,
        inMonth: false,
      });
    }
    return result;
  }, [viewYear, viewMonth]);

  const dotMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const ev of calendarEvents) {
      if (!map[ev.date]) map[ev.date] = [];
      map[ev.date].push(ev.color);
    }
    for (const t of todos) {
      if (t.dueDate && !t.done) {
        if (!map[t.dueDate]) map[t.dueDate] = [];
        map[t.dueDate].push("#34C759");
      }
    }
    return map;
  }, [calendarEvents, todos]);

  const selectedLunar = useMemo(() => {
    const [y, m, d] = selectedKey.split("-").map(Number);
    return getLunarInfo(y, m, d);
  }, [selectedKey]);

  const selectedEvents = useMemo(
    () => calendarEvents.filter((e) => e.date === selectedKey),
    [calendarEvents, selectedKey]
  );

  const selectedTodos = useMemo(
    () => todos.filter((t) => t.dueDate === selectedKey),
    [todos, selectedKey]
  );

  const shiftMonth = (delta: number) => {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setViewYear(y);
    setViewMonth(m);
  };

  const goToday = () => {
    const d = new Date();
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth() + 1);
    setSelectedKey(formatDateKey(d));
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    await addCalendarEvent({
      date: selectedKey,
      title: evTitle.trim(),
      time: evTime.trim() || null,
      color: evColor,
      note: "",
    });
    setEvTitle("");
    setEvTime("");
  };

  return (
    <WidgetFrame
      widget={widget}
      minW={280}
      minH={300}
      accentColor="#FF3B30"
      headerIcon={<CalendarDays className="w-3.5 h-3.5 text-[#FF3B30] shrink-0" />}
      headerExtra={
        <button
          onClick={goToday}
          className="text-[10.5px] font-semibold px-2 py-0.5 rounded-md bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] text-[var(--dg-fg)] mr-1 cursor-pointer"
        >
          今天
        </button>
      }
    >
      <div className="h-full flex flex-col px-3 py-2 gap-1.5">
        {/* Month Header & Lunar */}
        <div className="flex items-center justify-between shrink-0">
          <div className="flex items-center gap-0.5">
            <button
              onClick={() => shiftMonth(-1)}
              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-[13.5px] font-bold tracking-[-0.02em] text-[var(--dg-fg)] tabular px-1">
              {viewYear}年 {viewMonth}月
            </span>
            <button
              onClick={() => shiftMonth(1)}
              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <span className="text-[10px] font-medium text-[var(--dg-fg-sec)] bg-[var(--dg-subtle)] px-2 py-0.5 rounded-full truncate">
            {selectedLunar.ganZhiYear}{selectedLunar.zodiac} · {selectedLunar.monthText}
            {selectedLunar.dayText}
          </span>
        </div>

        {/* Weekdays */}
        <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-[var(--dg-fg-muted)] shrink-0">
          {WEEKDAYS.map((w, i) => (
            <div key={w} className={i >= 5 ? "text-[#FF3B30]/80" : ""}>
              {w}
            </div>
          ))}
        </div>

        {/* macOS Calendar Days Grid */}
        <div className="grid grid-cols-7 gap-0.5 shrink-0">
          {cells.map((c) => {
            const lunar = getLunarInfo(c.year, c.month, c.day);
            const isToday = c.dateKey === todayKey;
            const isSelected = c.dateKey === selectedKey;
            const dots = dotMap[c.dateKey] ?? [];
            const isSpecial = Boolean(lunar.festival || lunar.solarTerm);

            return (
              <button
                key={c.dateKey}
                onClick={() => setSelectedKey(c.dateKey)}
                className={`relative flex flex-col items-center justify-center py-0.5 rounded-[10px] transition-colors cursor-pointer ${
                  isToday
                    ? "bg-[#FF3B30] text-white font-bold shadow-sm"
                    : isSelected
                    ? "bg-[var(--dg-accent-soft)] ring-1 ring-[var(--dg-accent)] text-[var(--dg-accent-fg)] font-semibold"
                    : c.inMonth
                    ? "hover:bg-[var(--dg-hover)] text-[var(--dg-fg)]"
                    : "text-[var(--dg-fg-muted)]/45 hover:bg-[var(--dg-subtle)]"
                }`}
              >
                <span className="text-[11.5px] leading-tight tabular">{c.day}</span>
                <span
                  className={`text-[8.5px] leading-tight truncate max-w-full px-0.5 ${
                    isToday
                      ? "text-white/90 font-medium"
                      : isSpecial
                      ? "text-[#FF3B30] font-medium"
                      : "text-[var(--dg-fg-muted)]"
                  }`}
                >
                  {lunar.displayBadge}
                </span>
                {dots.length > 0 && (
                  <div className="absolute top-1 right-1 flex gap-0.5">
                    {dots.slice(0, 2).map((col, idx) => (
                      <span
                        key={idx}
                        className="w-1 h-1 rounded-full"
                        style={{ backgroundColor: isToday ? "#ffffff" : col }}
                      />
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Selected Date Agenda */}
        <div className="flex-1 min-h-0 flex flex-col border-t border-[var(--dg-divider)] pt-1.5 gap-1.5">
          <form onSubmit={handleAddEvent} className="flex items-center gap-1 shrink-0">
            <input
              value={evTime}
              onChange={(e) => setEvTime(e.target.value)}
              placeholder="09:30"
              className="w-12 bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-1.5 py-1 text-[10.5px] text-[var(--dg-fg)] text-center outline-none focus:border-[var(--dg-accent)] tabular"
            />
            <input
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder={`添加 ${selectedKey.slice(5)} 日程...`}
              className="flex-1 bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2.5 py-1 text-[10.5px] text-[var(--dg-fg)] placeholder:text-[var(--dg-fg-muted)] outline-none focus:border-[var(--dg-accent)]"
            />
            <button
              type="button"
              onClick={() =>
                setEvColor(
                  EVENT_COLORS[(EVENT_COLORS.indexOf(evColor) + 1) % EVENT_COLORS.length]
                )
              }
              className="w-4.5 h-4.5 rounded-full border border-[var(--dg-outline)] shrink-0 cursor-pointer"
              style={{ backgroundColor: evColor }}
              title="切换标记色"
            />
            <button
              type="submit"
              className="w-6 h-6 rounded-lg bg-[var(--dg-accent)] hover:opacity-90 text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
          </form>

          <div className="flex-1 overflow-y-auto dg-scroll flex flex-col gap-1">
            {selectedEvents.length === 0 && selectedTodos.length === 0 ? (
              <div className="text-[10.5px] text-[var(--dg-fg-muted)] text-center py-1">
                {selectedKey} 暂无日程
              </div>
            ) : (
              <>
                {selectedEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="group/ev flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-[var(--dg-subtle)] text-[11px]"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: ev.color }}
                      />
                      {ev.time && (
                        <span className="text-[var(--dg-fg-muted)] tabular">{ev.time}</span>
                      )}
                      <span className="truncate text-[var(--dg-fg)] font-medium">{ev.title}</span>
                    </div>
                    <button
                      onClick={() => deleteCalendarEvent(ev.id)}
                      className="opacity-0 group-hover/ev:opacity-100 text-[var(--dg-fg-muted)] hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                {selectedTodos.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#34C759]/12 text-[11px] text-[var(--dg-fg)]"
                  >
                    <span className="text-[9.5px] font-semibold px-1.5 rounded bg-[#34C759]/20 text-[#248A3D]">
                      待办
                    </span>
                    <span className={`truncate ${t.done ? "line-through opacity-55" : ""}`}>
                      {t.title}
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </div>
    </WidgetFrame>
  );
};
