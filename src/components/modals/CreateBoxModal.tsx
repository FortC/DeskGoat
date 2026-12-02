import React, { useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  FolderOpen,
  LayoutGrid,
  Loader2,
  Plus,
  StickyNote,
  Terminal,
  X,
} from "lucide-react";
import { useDeskStore } from "../../store/useDeskStore";
import { api, isTauri } from "../../lib/tauri";

const ACCENTS = ["#007AFF", "#34C759", "#FF9500", "#FF3B30", "#5856D6", "#5AC8FA", "#8E8E93"];

export const CreateBoxModal: React.FC = () => {
  const addWidget = useDeskStore((s) => s.addWidget);
  const widgets = useDeskStore((s) => s.widgets);
  const cliToolCards = useDeskStore((s) => s.cliToolCards);
  const placeCliToolCardOnDesktop = useDeskStore((s) => s.placeCliToolCardOnDesktop);
  const generateCliToolCardFromPrompt = useDeskStore((s) => s.generateCliToolCardFromPrompt);
  const openModal = useDeskStore((s) => s.openModal);
  const showToast = useDeskStore((s) => s.showToast);

  const [kind, setKind] = useState<"custom_box" | "folder_portal">("custom_box");
  const [title, setTitle] = useState("我的快捷格子");
  const [accent, setAccent] = useState(ACCENTS[0]);
  const [folderPath, setFolderPath] = useState("");
  const [cliPrompt, setCliPrompt] = useState("");
  const [cliGenerating, setCliGenerating] = useState(false);

  const handleQuickCliCard = async () => {
    const q = cliPrompt.trim();
    if (!q || cliGenerating) return;
    if (!isTauri()) {
      showToast("请在桌面端生成 CLI 工具卡片");
      return;
    }
    setCliGenerating(true);
    try {
      const card = await generateCliToolCardFromPrompt(q, true);
      if (card) {
        setCliPrompt("");
        openModal(null);
      }
    } catch (err: any) {
      showToast(`生成 CLI 工具卡失败：${String(err)}`);
    } finally {
      setCliGenerating(false);
    }
  };

  const pickFolder = async () => {
    if (!isTauri()) {
      showToast("请在客户端中选择本地磁盘目录");
      return;
    }
    const dir = await api.pickFile({ title: "选择要映射到桌面的文件夹", directory: true });
    if (dir) {
      setFolderPath(dir);
      const parts = dir.replace(/[\\/]+$/, "").split(/[\\/]/);
      const leaf = parts[parts.length - 1];
      if (leaf) setTitle(leaf);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (kind === "folder_portal" && !folderPath.trim()) {
      showToast("请先选择一个本地文件夹路径");
      return;
    }
    const offset = (widgets.length % 6) * 24;
    await addWidget({
      id: `${kind}-${crypto.randomUUID().slice(0, 8)}`,
      widgetType: kind,
      title: title.trim() || (kind === "folder_portal" ? "文件夹映射" : "自定义格子"),
      x: 120 + offset,
      y: 72 + offset,
      w: 368,
      h: 248,
      zIndex: 20,
      collapsed: false,
      locked: false,
      visible: true,
      config:
        kind === "folder_portal"
          ? { folderPath: folderPath.trim(), accent, iconSize: "md" }
          : { accent, iconSize: "md" },
    });
    showToast(`已创建「${title.trim()}」`);
    openModal(null);
  };

  const addBuiltinWidget = async (type: "todo" | "calendar" | "memo") => {
    const offset = (widgets.length % 5) * 24;
    await addWidget({
      id: `w-${type}-${crypto.randomUUID().slice(0, 6)}`,
      widgetType: type,
      title: type === "todo" ? "提醒与待办" : type === "memo" ? "随心记" : "日历与日程",
      x: 520 + offset,
      y: 72 + offset,
      w: 342,
      h: type === "todo" ? 336 : type === "memo" ? 310 : 360,
      zIndex: 25,
      collapsed: false,
      locked: false,
      visible: true,
      config: { accent: type === "todo" ? "#34C759" : type === "memo" ? "#FF9500" : "#FF3B30" },
    });
    openModal(null);
  };

  return (
    <div
      onClick={() => openModal(null)}
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/25 backdrop-blur-sm p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[520px] rounded-[20px] dg-glass-strong backdrop-blur-2xl overflow-hidden text-[var(--dg-fg)]"
      >
        <div className="h-14 px-6 border-b border-[var(--dg-divider)] flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-[15px] font-bold tracking-[-0.015em]">
            <div className="w-7 h-7 rounded-[8px] bg-[#007AFF] flex items-center justify-center">
              <LayoutGrid className="w-4 h-4 text-white" />
            </div>
            新建自定义格子 / 桌面组件
          </div>
          <button
            onClick={() => openModal(null)}
            className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="p-6 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setKind("custom_box")}
              className={`p-3.5 rounded-[14px] border text-left transition-all cursor-pointer ${
                kind === "custom_box"
                  ? "bg-[var(--dg-accent-soft)] border-[var(--dg-accent)] ring-1 ring-[var(--dg-accent)]"
                  : "bg-[var(--dg-subtle)] border-[var(--dg-divider)] hover:bg-[var(--dg-hover)]"
              }`}
            >
              <LayoutGrid className="w-5 h-5 text-[var(--dg-accent)] mb-2" />
              <div className="text-[13px] font-bold">自由自定义格子</div>
              <div className="text-[11px] text-[var(--dg-fg-muted)] mt-1">
                自由归集程序、文件、常用网址与命令
              </div>
            </button>
            <button
              type="button"
              onClick={() => setKind("folder_portal")}
              className={`p-3.5 rounded-[14px] border text-left transition-all cursor-pointer ${
                kind === "folder_portal"
                  ? "bg-[var(--dg-accent-soft)] border-[var(--dg-accent)] ring-1 ring-[var(--dg-accent)]"
                  : "bg-[var(--dg-subtle)] border-[var(--dg-divider)] hover:bg-[var(--dg-hover)]"
              }`}
            >
              <FolderOpen className="w-5 h-5 text-[#FF9500] mb-2" />
              <div className="text-[13px] font-bold">磁盘文件夹映射格</div>
              <div className="text-[11px] text-[var(--dg-fg-muted)] mt-1">
                将电脑任意目录实时映射到桌面浏览
              </div>
            </button>
          </div>

          <div>
            <label className="block text-[11.5px] text-[var(--dg-fg-sec)] font-medium mb-1.5">
              格子名称
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：当前项目 / 常用工具"
              className="w-full bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-3.5 py-2 text-xs text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)]"
            />
          </div>

          {kind === "folder_portal" && (
            <div>
              <label className="block text-[11.5px] text-[var(--dg-fg-sec)] font-medium mb-1.5">
                映射磁盘目录路径
              </label>
              <div className="flex gap-2">
                <input
                  value={folderPath}
                  onChange={(e) => setFolderPath(e.target.value)}
                  placeholder="例如：D:\Projects"
                  className="flex-1 bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-3.5 py-2 text-xs text-[var(--dg-fg)] font-mono outline-none focus:border-[var(--dg-accent)]"
                />
                <button
                  type="button"
                  onClick={pickFolder}
                  className="px-3.5 py-2 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-xs font-semibold cursor-pointer"
                >
                  选择目录
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11.5px] text-[var(--dg-fg-sec)] font-medium mb-2">
              标题圆点标识色
            </label>
            <div className="flex gap-2.5">
              {ACCENTS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setAccent(c)}
                  className={`w-6 h-6 rounded-full dg-spring cursor-pointer ${
                    accent === c ? "scale-115 ring-2 ring-[var(--dg-fg)] ring-offset-2" : "opacity-80 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[var(--dg-accent)] hover:opacity-90 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-sm dg-spring active:scale-[0.98] cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" /> 创建并放置到桌面
          </button>

          <div className="pt-3.5 border-t border-[var(--dg-divider)]">
            <div className="text-[11px] text-[var(--dg-fg-muted)] mb-2">或者添加内置原生桌面组件</div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => addBuiltinWidget("todo")}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-xs font-semibold cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-[#34C759]" />
                待办已办
              </button>
              <button
                type="button"
                onClick={() => addBuiltinWidget("memo")}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-xs font-semibold cursor-pointer"
              >
                <StickyNote className="w-4 h-4 text-[#FF9500]" />
                随心记
              </button>
              <button
                type="button"
                onClick={() => addBuiltinWidget("calendar")}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-xs font-semibold cursor-pointer"
              >
                <CalendarDays className="w-4 h-4 text-[#FF3B30]" />
                农历日历
              </button>
            </div>
          </div>

          <div className="pt-3.5 border-t border-[var(--dg-divider)] flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[var(--dg-fg-sec)] flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-[#5856D6]" />
                一句话生成桌面 CLI 工具卡片（0 额外进程）
              </span>
              <button
                type="button"
                onClick={() => openModal("picoclaw_hub")}
                className="text-[10.5px] font-semibold text-[var(--dg-accent)] hover:underline cursor-pointer"
              >
                打开工具中心 →
              </button>
            </div>
            <div className="flex gap-2">
              <input
                value={cliPrompt}
                onChange={(e) => setCliPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleQuickCliCard();
                  }
                }}
                placeholder="例如：Docker 容器面板 / FFmpeg 转码 / Git 巡检"
                className="flex-1 bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-3 py-1.5 text-xs text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)]"
              />
              <button
                type="button"
                disabled={!cliPrompt.trim() || cliGenerating}
                onClick={handleQuickCliCard}
                className="px-3 py-1.5 rounded-lg bg-[#5856D6] hover:opacity-90 disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
              >
                {cliGenerating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Terminal className="w-3.5 h-3.5" />
                )}
                生成上桌
              </button>
            </div>
            {cliToolCards.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {cliToolCards.slice(0, 4).map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={async () => {
                      await placeCliToolCardOnDesktop(card);
                      openModal(null);
                    }}
                    className="px-2 py-1 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white border border-[var(--dg-divider)] text-[10.5px] font-medium transition-colors cursor-pointer"
                  >
                    {card.icon || "🛠️"} {card.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
