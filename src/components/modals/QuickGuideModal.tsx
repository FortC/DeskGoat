import React from "react";
import {
  Bot,
  FolderKanban,
  Gauge,
  HelpCircle,
  Keyboard,
  LayoutGrid,
  LogOut,
  StickyNote,
  Terminal,
  X,
  Zap,
} from "lucide-react";
import { useDeskStore } from "../../store/useDeskStore";
import { api, isTauri } from "../../lib/tauri";

const SHORTCUTS = [
  { keys: "Alt + Space", desc: "呼出 Spotlight 全局搜索（搜应用/窗口/剪贴板/算术/建CLI卡）" },
  { keys: "Alt + P", desc: "唤醒 AI 桌面宠物对话（支持自然语言生成桌面 CLI 工具卡片）" },
  { keys: "Alt + M", desc: "呼出「随心记」闪念记录（支持 #标签 自动分类与一键转待办）" },
  { keys: "Alt + V", desc: "打开事件驱动剪贴板历史（0% 空闲占用，置顶收藏永不丢）" },
  { keys: "Alt + T", desc: "临时呼出被阻断的原生 Windows 任务栏与系统托盘" },
  { keys: "Alt + Shift + W", desc: "一键丝滑退回原生 Windows 模式 / 切回 DeskGoat" },
  { keys: "F1", desc: "随时打开或关闭本快捷指南与快捷键速查卡片" },
];

export const QuickGuideModal: React.FC = () => {
  const openModal = useDeskStore((s) => s.openModal);
  const setPetChatOpen = useDeskStore((s) => s.setPetChatOpen);
  const autoOrganizeDesktop = useDeskStore((s) => s.autoOrganizeDesktop);
  const widgets = useDeskStore((s) => s.widgets);
  const showToast = useDeskStore((s) => s.showToast);

  const recenterAllWidgets = async () => {
    const vw = Math.max(960, window.innerWidth || 1280);
    const vh = Math.max(600, window.innerHeight || 760);
    let moved = 0;
    const next = widgets.map((w) => {
      const maxX = Math.max(12, vw - Math.min(w.w, vw - 24) - 12);
      const maxY = Math.max(46, vh - 96);
      const nx = Math.max(12, Math.min(maxX, w.x));
      const ny = Math.max(46, Math.min(maxY, w.y));
      const nw = Math.min(w.w, vw - 24);
      const nh = Math.min(w.h, vh - 120);
      if (nx !== w.x || ny !== w.y || nw !== w.w || nh !== w.h || !w.visible) {
        moved += 1;
        return { ...w, x: nx, y: ny, w: nw, h: nh, visible: true };
      }
      return w;
    });
    useDeskStore.setState({ widgets: next });
    if (isTauri()) await api.replaceAllWidgets(next).catch(() => {});
    showToast(moved > 0 ? `已将 ${moved} 个组件安全归位至屏幕可视区域` : "所有桌面组件均在可视区域内");
    openModal(null);
  };

  const quickActions = [
    {
      label: "生成桌面 CLI 工具卡",
      sub: "Docker / FFmpeg / Git / 自定义 CLI",
      color: "from-[#007AFF] to-[#5856D6]",
      icon: <Terminal className="w-4 h-4 text-white" />,
      onClick: () => openModal("picoclaw_hub"),
    },
    {
      label: "唤醒 AI 桌宠对话",
      sub: "一句话记待办、建卡片、跑自动化",
      color: "from-[#FF6B9D] to-[#AF52DE]",
      icon: <Bot className="w-4 h-4 text-white" />,
      onClick: () => {
        openModal(null);
        setPetChatOpen(true, "chat");
      },
    },
    {
      label: "快速记随心记",
      sub: "随时记录灵感与常用命令",
      color: "from-[#FF9500] to-[#FF6B00]",
      icon: <StickyNote className="w-4 h-4 text-white" />,
      onClick: () => {
        openModal(null);
        setPetChatOpen(true, "memo");
      },
    },
    {
      label: "一键智能整理桌面",
      sub: "非破坏性按类别归集桌面图标",
      color: "from-[#34C759] to-[#248A3D]",
      icon: <FolderKanban className="w-4 h-4 text-white" />,
      onClick: () => {
        openModal(null);
        autoOrganizeDesktop();
      },
    },
    {
      label: "性能省电与内存释放",
      sub: "切换三档低耗模式 · 精细自定义",
      color: "from-[#30D158] to-[#0A84FF]",
      icon: <Gauge className="w-4 h-4 text-white" />,
      onClick: () => openModal("settings", null, "performance"),
    },
    {
      label: "退回原生 Windows",
      sub: "释放任务栏阻断 · 0% 托盘待机",
      color: "from-[#5E5CE6] to-[#3634A3]",
      icon: <LogOut className="w-4 h-4 text-white" />,
      onClick: () => {
        openModal(null);
        if (isTauri()) api.enterNativeWindowsMode();
      },
    },
  ];

  return (
    <div
      data-testid="quick-guide-modal"
      onClick={() => openModal(null)}
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/30 backdrop-blur-sm p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[740px] max-h-[84vh] rounded-[22px] dg-glass-strong backdrop-blur-2xl overflow-hidden flex flex-col text-[var(--dg-fg)] shadow-2xl"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--dg-divider)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <img
              src="/deskgoat-logo.png"
              alt="DeskGoat"
              className="w-8 h-8 rounded-[9px] shadow-sm shrink-0"
            />
            <div>
              <div className="text-[14.5px] font-bold flex items-center gap-1.5">
                <span>DeskGoat 快捷使用指南 & 全局热键</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--dg-accent-soft)] text-[var(--dg-accent-fg)] font-semibold">
                  按 F1 随时呼出
                </span>
              </div>
              <div className="text-[11px] text-[var(--dg-fg-muted)]">
                常用核心能力一键直达，不用在多层菜单里翻找
              </div>
            </div>
          </div>
          <button
            onClick={() => openModal(null)}
            className="w-7 h-7 rounded-full bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] flex items-center justify-center text-[var(--dg-fg-sec)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto dg-scroll p-5 flex flex-col gap-4">
          {/* 1-Click Core Actions */}
          <div>
            <div className="text-[11.5px] font-bold text-[var(--dg-fg-sec)] mb-2 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[#FF9500]" /> 高频功能一键直达
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {quickActions.map((act) => (
                <button
                  key={act.label}
                  onClick={act.onClick}
                  className="p-3 rounded-[14px] bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-left flex items-start gap-2.5 transition-colors cursor-pointer"
                >
                  <div
                    className={`w-8 h-8 rounded-[10px] bg-gradient-to-br ${act.color} flex items-center justify-center shrink-0 shadow-xs`}
                  >
                    {act.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[12px] font-bold truncate">{act.label}</div>
                    <div className="text-[10.5px] text-[var(--dg-fg-muted)] mt-0.5 leading-snug">
                      {act.sub}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Global Keyboard Shortcuts Table */}
          <div>
            <div className="text-[11.5px] font-bold text-[var(--dg-fg-sec)] mb-2 flex items-center gap-1.5">
              <Keyboard className="w-3.5 h-3.5 text-[var(--dg-accent)]" /> 全局快捷键速查
            </div>
            <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] divide-y divide-[var(--dg-divider)]">
              {SHORTCUTS.map((sc) => (
                <div
                  key={sc.keys}
                  className="px-3.5 py-2 flex items-center justify-between gap-4 text-[11.5px]"
                >
                  <span className="text-[var(--dg-fg)]">{sc.desc}</span>
                  <kbd className="px-2 py-0.5 rounded-md bg-[var(--dg-input-bg)] border border-[var(--dg-divider)] font-mono text-[10.5px] font-semibold text-[var(--dg-accent-fg)] shrink-0">
                    {sc.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>

          {/* Handy Recovery & Spotlight Tips */}
          <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-3.5 flex items-center justify-between gap-3">
            <div className="text-[11px] text-[var(--dg-fg-sec)] leading-relaxed">
              <div className="font-bold text-[var(--dg-fg)] flex items-center gap-1.5 mb-0.5">
                <HelpCircle className="w-3.5 h-3.5 text-emerald-500" />
                小贴士：切换外接显示器或分辨率后组件跑出屏幕？
              </div>
              点击右侧按钮可一键将所有桌面格子与卡片归位至当前屏幕可视区，并恢复隐藏组件。
            </div>
            <button
              onClick={recenterAllWidgets}
              className="px-3 py-1.5 rounded-xl bg-[var(--dg-accent)] hover:opacity-90 text-white text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              一键归位全部组件
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
