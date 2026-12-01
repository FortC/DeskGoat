import React, { useEffect, useState } from "react";
import {
  Bot,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Gauge,
  HardDrive,
  Info,
  Layers,
  Monitor,
  Palette,
  Plus,
  Rocket,
  RotateCcw,
  Save,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  X,
  Zap,
} from "lucide-react";
import { useDeskStore } from "../../store/useDeskStore";
import { AI_PROVIDER_TEMPLATES } from "../../lib/cardPresets";
import { api, isTauri } from "../../lib/tauri";
import type { BackupSnapshotInfo, BridgeInfo } from "../../types";
import { AboutPanel } from "./AboutPanel";

const AppleSwitch: React.FC<{ checked: boolean; onChange: (v: boolean) => void }> = ({
  checked,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`relative w-10 h-6 rounded-full transition-colors duration-200 shrink-0 cursor-pointer ${
      checked ? "bg-[#34C759]" : "bg-[var(--dg-switch-off)]"
    }`}
  >
    <span
      className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out ${
        checked ? "translate-x-4" : "translate-x-0"
      }`}
    />
  </button>
);

type SettingsTab =
  | "optics"
  | "performance"
  | "layouts"
  | "desktop"
  | "ai"
  | "backup"
  | "about";

export const SettingsBackupModal: React.FC = () => {
  const settings = useDeskStore((s) => s.settings);
  const telemetry = useDeskStore((s) => s.telemetry);
  const widgets = useDeskStore((s) => s.widgets);
  const layoutPresets = useDeskStore((s) => s.layoutPresets);
  const updateSettings = useDeskStore((s) => s.updateSettings);
  const updateWallpaper = useDeskStore((s) => s.updateWallpaper);
  const updateAiConfig = useDeskStore((s) => s.updateAiConfig);
  const updateWidget = useDeskStore((s) => s.updateWidget);
  const removeWidget = useDeskStore((s) => s.removeWidget);
  const saveLayoutPreset = useDeskStore((s) => s.saveLayoutPreset);
  const applyLayoutPreset = useDeskStore((s) => s.applyLayoutPreset);
  const deleteLayoutPreset = useDeskStore((s) => s.deleteLayoutPreset);
  const applyBuiltinLayout = useDeskStore((s) => s.applyBuiltinLayout);
  const applyFullState = useDeskStore((s) => s.applyFullState);
  const openModal = useDeskStore((s) => s.openModal);
  const settingsInitialTab = useDeskStore((s) => s.settingsInitialTab);
  const showToast = useDeskStore((s) => s.showToast);

  const [tab, setTab] = useState<SettingsTab>(settingsInitialTab || "optics");
  const [snapshots, setSnapshots] = useState<BackupSnapshotInfo[]>([]);
  const [dataDir, setDataDir] = useState("");
  const [bridgeInfo, setBridgeInfo] = useState<BridgeInfo | null>(null);
  const [newLayoutName, setNewLayoutName] = useState("");
  const [newLayoutDesc, setNewLayoutDesc] = useState("");

  const loadBackupInfo = async () => {
    if (!isTauri()) return;
    const [list, dir, bridge] = await Promise.all([
      api.listLocalSnapshots(),
      api.getDataDirectory(),
      api.getBridgeInfo().catch(() => null),
    ]);
    setSnapshots(list);
    setDataDir(dir);
    setBridgeInfo(bridge);
  };

  useEffect(() => {
    loadBackupInfo();
  }, []);

  const handleCreateSnapshot = async () => {
    if (!isTauri()) return;
    try {
      const snap = await api.createLocalSnapshot("manual");
      await loadBackupInfo();
      showToast(`已创建本地快照：${snap.filename}`);
    } catch (e: any) {
      showToast(String(e));
    }
  };

  const handleExport = async () => {
    if (!isTauri()) return;
    const dest = await api.pickSaveFile({
      title: "导出 DeskGoat 完整备份文件",
      defaultPath: `DeskGoat-Backup-${new Date().toISOString().slice(0, 10)}.deskgoat.json`,
      filters: [{ name: "DeskGoat 备份文件", extensions: ["json"] }],
    });
    if (!dest) return;
    try {
      const bytes = await api.exportBackupToFile(dest);
      showToast(`导出成功 (${(bytes / 1024).toFixed(1)} KB)`);
    } catch (e: any) {
      showToast(String(e));
    }
  };

  const handleImport = async (explicitPath?: string) => {
    if (!isTauri()) return;
    const src =
      explicitPath ??
      (await api.pickFile({
        title: "选择 DeskGoat 备份文件进行恢复",
        filters: [{ name: "DeskGoat 备份文件", extensions: ["json"] }],
      }));
    if (!src) return;
    try {
      const restored = await api.importBackupFromFile(src);
      applyFullState(restored);
      await loadBackupInfo();
      showToast("已完整恢复备份配置与所有桌面数据");
    } catch (e: any) {
      showToast(String(e));
    }
  };

  const navItems: {
    id: SettingsTab;
    label: string;
    sub: string;
    badgeBg: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: "optics",
      label: "外观与毛玻璃",
      sub: "浅色 · 深空灰 · 景深",
      badgeBg: "bg-[#007AFF]",
      icon: <Palette className="w-3.5 h-3.5 text-white" />,
    },
    {
      id: "performance",
      label: "性能节能与交互",
      sub: "低耗档位 · 内存释放 · 细节",
      badgeBg: "bg-[#30D158]",
      icon: <Gauge className="w-3.5 h-3.5 text-white" />,
    },
    {
      id: "layouts",
      label: "布局方案与组件",
      sub: "保存切换 · 显隐删除",
      badgeBg: "bg-[#5856D6]",
      icon: <Layers className="w-3.5 h-3.5 text-white" />,
    },
    {
      id: "desktop",
      label: "桌面引擎与 Dock",
      sub: "置底 · 自启 · 交互",
      badgeBg: "bg-[#34C759]",
      icon: <Monitor className="w-3.5 h-3.5 text-white" />,
    },
    {
      id: "ai",
      label: "AI 模型接口",
      sub: "DeepSeek · Qwen · 本地",
      badgeBg: "bg-[#5AC8FA]",
      icon: <Bot className="w-3.5 h-3.5 text-white" />,
    },
    {
      id: "backup",
      label: "本地数据与快照",
      sub: "SQLite WAL · 备份",
      badgeBg: "bg-[#FF9500]",
      icon: <Database className="w-3.5 h-3.5 text-white" />,
    },
    {
      id: "about",
      label: "关于与灰度更新",
      sub: "版本 · 灰度更新 · 联系",
      badgeBg: "bg-[#8E8E93]",
      icon: <Info className="w-3.5 h-3.5 text-white" />,
    },
  ];

  const widgetTypeLabel = (t: string) => {
    const m: Record<string, string> = {
      fence: "分类格子",
      custom_box: "自定义格子",
      folder_portal: "文件夹映射",
      todo: "待办组件",
      calendar: "日历组件",
      ai_card: "AI 卡片",
      memo: "随心记",
      cli_tool_card: "CLI 工具卡",
    };
    return m[t] ?? t;
  };

  return (
    <div
      onClick={() => openModal(null)}
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/25 backdrop-blur-sm p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[900px] h-[82vh] max-h-[660px] rounded-[20px] dg-glass-strong backdrop-blur-2xl grid grid-cols-[224px_1fr] overflow-hidden text-[var(--dg-fg)]"
      >
        {/* Left macOS System Settings Sidebar */}
        <aside className="border-r border-[var(--dg-divider)] bg-[var(--dg-subtle)] p-3.5 flex flex-col gap-3">
          {/* Traffic lights & Brand */}
          <div className="px-1.5 pt-1 pb-1.5 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[10px] bg-[#007AFF] flex items-center justify-center shadow-sm">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="text-[13.5px] font-bold tracking-[-0.015em] text-[var(--dg-fg)]">
                系统偏好设置
              </div>
              <div className="text-[10.5px] text-[var(--dg-fg-muted)]">DeskGoat macOS UI</div>
            </div>
          </div>

          <nav className="flex-1 flex flex-col gap-1">
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`w-full px-2.5 py-2 rounded-[11px] flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--dg-accent)] text-white shadow-xs"
                      : "hover:bg-[var(--dg-hover)] text-[var(--dg-fg)]"
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0 ${
                      active ? "bg-white/22" : item.badgeBg
                    }`}
                  >
                    {item.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold truncate">{item.label}</div>
                    <div
                      className={`text-[10px] truncate ${
                        active ? "text-white/80" : "text-[var(--dg-fg-muted)]"
                      }`}
                    >
                      {item.sub}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>

          <button
            onClick={() =>
              updateSettings({
                themeStyle: "macos-light",
                glassOpacity: 0.78,
                glassBlur: 16,
                glassSaturation: 165,
                widgetRadius: 18,
                depthFocus: true,
                specularGlow: true,
                frostedGrain: true,
                elevationDepth: 1.0,
              })
            }
            className="w-full py-1.5 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-[11px] font-medium text-[var(--dg-fg-sec)] hover:text-[var(--dg-fg)] transition-colors cursor-pointer"
          >
            恢复 macOS 默认外观
          </button>
        </aside>

        {/* Right Detail Panel */}
        <section className="flex flex-col min-h-0">
          {/* Header */}
          <div className="shrink-0 h-14 px-6 border-b border-[var(--dg-divider)] flex items-center justify-between">
            <div>
              <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[var(--dg-fg)]">
                {navItems.find((n) => n.id === tab)?.label}
              </h2>
              <p className="text-[11px] text-[var(--dg-fg-muted)]">
                修改即时生效，自动保存至本地 SQLite WAL 数据库
              </p>
            </div>
            <button
              onClick={() => openModal(null)}
              className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] hover:text-[var(--dg-fg)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto dg-scroll p-6 flex flex-col gap-4 text-xs">
            {/* TAB 1: MACOS APPEARANCE & OPTICS */}
            {tab === "optics" && (
              <>
                {/* 3 Authentic macOS Material Presets */}
                <div>
                  <div className="text-[11.5px] font-semibold text-[var(--dg-fg-sec)] mb-2">
                    外观配色与毛玻璃材质
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {(
                      [
                        {
                          id: "macos-light",
                          name: "macOS 浅色毛玻璃",
                          desc: "经典瓷白半透，高级清爽（默认）",
                          bg: "url('/wallpapers/macos-yosemite.jpg') center / cover",
                          winBg: "rgba(246,247,249,0.86)",
                          winInk: "#1d1d1f",
                        },
                        {
                          id: "macos-dark",
                          name: "macOS 深空灰",
                          desc: "纯正中性石墨灰，零蓝紫偏色",
                          bg: "url('/wallpapers/macos-yosemite.jpg') center / cover",
                          winBg: "rgba(34,34,37,0.88)",
                          winInk: "#f5f5f7",
                        },
                        {
                          id: "macos-clear",
                          name: "macOS 极简通透",
                          desc: "高透冰晶质感，最佳呈现壁纸",
                          bg: "url('/wallpapers/macos-sonoma.jpg') center / cover",
                          winBg: "rgba(252,252,254,0.58)",
                          winInk: "#1d1d1f",
                        },
                      ] as const
                    ).map((m) => {
                      const active = (settings.themeStyle || "macos-light") === m.id;
                      return (
                        <button
                          key={m.id}
                          onClick={() => updateSettings({ themeStyle: m.id })}
                          className={`p-2.5 rounded-[14px] border text-left dg-spring cursor-pointer ${
                            active
                              ? "bg-[var(--dg-accent-soft)] border-[var(--dg-accent)] ring-1 ring-[var(--dg-accent)]"
                              : "bg-[var(--dg-subtle)] border-[var(--dg-divider)] hover:bg-[var(--dg-hover)]"
                          }`}
                        >
                          <div
                            className="h-14 rounded-[10px] mb-2 border border-black/10 flex items-center justify-center overflow-hidden"
                            style={{ background: m.bg }}
                          >
                            <div
                              className="w-24 h-8 rounded-[7px] shadow-md flex items-center gap-1 px-2 border border-white/40 backdrop-blur-md"
                              style={{ background: m.winBg, color: m.winInk }}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-[#FF5F56]" />
                              <span className="w-1.5 h-1.5 rounded-full bg-[#FFBD2E]" />
                              <span className="w-1.5 h-1.5 rounded-full bg-[#27C93F]" />
                              <span className="text-[8.5px] font-semibold ml-1 opacity-80">Aa</span>
                            </div>
                          </div>
                          <div className="text-xs font-bold text-[var(--dg-fg)]">{m.name}</div>
                          <div className="text-[10.5px] text-[var(--dg-fg-muted)] mt-0.5">
                            {m.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Optical Sliders */}
                <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-4 grid grid-cols-2 gap-x-6 gap-y-4">
                  <label className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-[var(--dg-fg)]">
                      <span>窗口毛玻璃不透明度</span>
                      <span className="tabular text-[var(--dg-accent-fg)] font-semibold">
                        {Math.round((settings.glassOpacity ?? 0.76) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.35}
                      max={0.92}
                      step={0.02}
                      value={settings.glassOpacity ?? 0.76}
                      onChange={(e) => updateSettings({ glassOpacity: Number(e.target.value) })}
                      className="accent-[var(--dg-accent)]"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-[var(--dg-fg)]">
                      <span>毛玻璃模糊半径 (Blur)</span>
                      <span className="tabular text-[var(--dg-accent-fg)] font-semibold">
                        {settings.glassBlur ?? 24} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={36}
                      step={2}
                      value={settings.glassBlur ?? 24}
                      onChange={(e) => updateSettings({ glassBlur: Number(e.target.value) })}
                      className="accent-[var(--dg-accent)]"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-[var(--dg-fg)]">
                      <span>色彩透光活力 (Vibrancy)</span>
                      <span className="tabular text-[var(--dg-accent-fg)] font-semibold">
                        {settings.glassSaturation ?? 180}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={100}
                      max={220}
                      step={5}
                      value={settings.glassSaturation ?? 180}
                      onChange={(e) => updateSettings({ glassSaturation: Number(e.target.value) })}
                      className="accent-[var(--dg-accent)]"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-[var(--dg-fg)]">
                      <span>窗口圆角曲率</span>
                      <span className="tabular text-[var(--dg-accent-fg)] font-semibold">
                        {settings.widgetRadius ?? 18} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={28}
                      step={2}
                      value={settings.widgetRadius ?? 18}
                      onChange={(e) => updateSettings({ widgetRadius: Number(e.target.value) })}
                      className="accent-[var(--dg-accent)]"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-[var(--dg-fg)]">
                      <span>空间景深投影强度</span>
                      <span className="tabular text-[var(--dg-accent-fg)] font-semibold">
                        {(settings.elevationDepth ?? 1.0).toFixed(1)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.1}
                      value={settings.elevationDepth ?? 1.0}
                      onChange={(e) => updateSettings({ elevationDepth: Number(e.target.value) })}
                      className="accent-[var(--dg-accent)]"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-[var(--dg-fg)]">
                      <span>壁纸远景虚化（前实后虚）</span>
                      <span className="tabular text-[var(--dg-accent-fg)] font-semibold">
                        {settings.wallpaper.blur ?? 0} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      step={1}
                      value={settings.wallpaper.blur ?? 0}
                      onChange={(e) => updateWallpaper({ blur: Number(e.target.value) })}
                      className="accent-[var(--dg-accent)]"
                    />
                  </label>
                </div>

                {/* Apple Optical Feature Toggles */}
                <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] divide-y divide-[var(--dg-divider)]">
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">
                        空间景深聚焦（Stage Focus）
                      </div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)] mt-0.5">
                        打开设置或卡片工坊时，背景桌面柔和退远虚化，凸显层次纵深
                      </div>
                    </div>
                    <AppleSwitch
                      checked={settings.depthFocus ?? true}
                      onChange={(v) => updateSettings({ depthFocus: v })}
                    />
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">边缘柔和光泽边框</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)] mt-0.5">
                        模拟 macOS 玻璃窗口的 1px 精致高光切边，零雾面遮挡
                      </div>
                    </div>
                    <AppleSwitch
                      checked={settings.specularGlow ?? true}
                      onChange={(v) => updateSettings({ specularGlow: v })}
                    />
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">物理磨砂微颗粒质感</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)] mt-0.5">
                        呈现细腻的物理磨砂玻璃光学纹理，提升高级感
                      </div>
                    </div>
                    <AppleSwitch
                      checked={settings.frostedGrain ?? true}
                      onChange={(v) => updateSettings({ frostedGrain: v })}
                    />
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">
                        日出浅色 / 日落深空灰自动切换
                      </div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)] mt-0.5">
                        白天 07:00–19:00 自动呈现 macOS 浅色毛玻璃，夜间自动切至护眼深空灰
                      </div>
                    </div>
                    <AppleSwitch
                      checked={settings.autoThemeSchedule ?? false}
                      onChange={(v) => {
                        if (v) {
                          const hour = new Date().getHours();
                          const target = hour >= 7 && hour < 19 ? "macos-light" : "macos-dark";
                          updateSettings({ autoThemeSchedule: true, themeStyle: target });
                        } else {
                          updateSettings({ autoThemeSchedule: false });
                        }
                      }}
                    />
                  </div>
                </div>
              </>
            )}

            {/* TAB 2: PERFORMANCE, POWER & GRANULAR INTERACTION */}
            {tab === "performance" && (
              <div className="flex flex-col gap-4">
                {/* 3-Tier Performance Profile Selector */}
                <div>
                  <div className="text-[11.5px] font-semibold text-[var(--dg-fg-sec)] mb-2">
                    性能与能耗运行档位（即时生效）
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(
                      [
                        {
                          id: "vivid",
                          name: "极速炫彩",
                          desc: "1.5s 实时遥测 + 全套弹簧动效与 Dock 放大",
                          patch: {
                            performanceMode: "vivid",
                            lowSpecMode: false,
                            telemetryIntervalMs: 1500,
                            enableAnimations: true,
                            dockMagnify: true,
                          },
                        },
                        {
                          id: "balanced",
                          name: "智能均衡（推荐）",
                          desc: "2.5s 采样 + 遮挡自动休眠与闲置内存回收",
                          patch: {
                            performanceMode: "balanced",
                            lowSpecMode: false,
                            telemetryIntervalMs: 2500,
                            enableAnimations: true,
                            dockMagnify: true,
                          },
                        },
                        {
                          id: "eco",
                          name: "极致低耗省电",
                          desc: "关闭实时模糊/烘培/弹簧缩放，5s 低频采样",
                          patch: {
                            performanceMode: "eco",
                            lowSpecMode: true,
                            telemetryIntervalMs: 5000,
                            enableAnimations: false,
                            dockMagnify: false,
                          },
                        },
                      ] as const
                    ).map((mode) => {
                      const cur = settings.lowSpecMode
                        ? "eco"
                        : settings.performanceMode || "balanced";
                      const active = cur === mode.id;
                      return (
                        <button
                          key={mode.id}
                          data-testid={`perf-mode-${mode.id}`}
                          onClick={() => updateSettings(mode.patch)}
                          className={`p-3 rounded-[14px] border text-left transition-colors cursor-pointer ${
                            active
                              ? "bg-[var(--dg-accent-soft)] border-[var(--dg-accent)] ring-1 ring-[var(--dg-accent)]"
                              : "bg-[var(--dg-subtle)] border-[var(--dg-divider)] hover:bg-[var(--dg-hover)]"
                          }`}
                        >
                          <div className="text-xs font-bold text-[var(--dg-fg)] flex items-center justify-between">
                            <span>{mode.name}</span>
                            {active && (
                              <span className="text-[9.5px] px-1.5 py-0.2 rounded-full bg-[var(--dg-accent)] text-white">
                                当前
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-[var(--dg-fg-muted)] mt-1 leading-snug">
                            {mode.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Memory Diagnostics + One-Click Working Set Trim */}
                <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-[var(--dg-fg)] flex items-center gap-2">
                      <Zap className="w-3.5 h-3.5 text-emerald-500" />
                      <span>
                        当前 Rust 核心占用约{" "}
                        <b className="tabular text-[var(--dg-accent-fg)]">
                          {telemetry.appMemoryMb > 0 ? `${telemetry.appMemoryMb.toFixed(1)} MB` : "—"}
                        </b>
                        （整机 CPU {Math.round(telemetry.cpuUsage)}% · RAM{" "}
                        {Math.round(telemetry.memoryPercent)}%）
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--dg-fg-muted)] mt-0.5">
                      遮挡窗口或切回原生 Windows 时自动回收闲置冷内存页，也可随时手动一键释放
                    </div>
                  </div>
                  <button
                    data-testid="trim-memory-btn"
                    onClick={async () => {
                      if (!isTauri()) return;
                      const ok = await api.trimAppMemory().catch(() => false);
                      showToast(ok ? "已通知 Windows 回收 DeskGoat 闲置工作集内存" : "内存释放完成");
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-600 hover:text-white text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                  >
                    立即释放闲置内存
                  </button>
                </div>

                {/* Granular Performance & Interaction Controls */}
                <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] divide-y divide-[var(--dg-divider)]">
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">硬件遥测刷新频率</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        延长采样间隔可进一步降低后台 CPU 唤醒次数
                      </div>
                    </div>
                    <div className="flex gap-0.5 bg-[var(--dg-subtle)] p-0.5 rounded-lg border border-[var(--dg-divider)] shrink-0">
                      {[1500, 2500, 5000, 10000].map((ms) => (
                        <button
                          key={ms}
                          onClick={() => updateSettings({ telemetryIntervalMs: ms })}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold tabular cursor-pointer ${
                            (settings.telemetryIntervalMs ?? 2500) === ms
                              ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] shadow-xs"
                              : "text-[var(--dg-fg-sec)]"
                          }`}
                        >
                          {ms / 1000}s
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">遮挡/待机自动回收闲置内存</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        全屏办公、游戏或退回原生 Windows 时自动调用 Win32 工作集裁剪
                      </div>
                    </div>
                    <AppleSwitch
                      checked={settings.autoMemoryTrim ?? true}
                      onChange={(v) => updateSettings({ autoMemoryTrim: v })}
                    />
                  </div>

                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">全局弹性微动效开关</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        关闭后彻底禁用界面过渡与红点弹跳，获得零帧率消耗的极速响应
                      </div>
                    </div>
                    <AppleSwitch
                      checked={settings.enableAnimations ?? true}
                      onChange={(v) => updateSettings({ enableAnimations: v })}
                    />
                  </div>

                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">Dock 悬停弹簧放大</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        关闭后 Dock 图标保持稳定尺寸，更适合精准快速点选
                      </div>
                    </div>
                    <AppleSwitch
                      checked={settings.dockMagnify ?? true}
                      onChange={(v) => updateSettings({ dockMagnify: v })}
                    />
                  </div>

                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">Dock 右侧 CPU/RAM 胶囊</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        宽屏下在 Dock 最右侧显示实时硬件负载（关闭可为应用图标腾出更多空间）
                      </div>
                    </div>
                    <AppleSwitch
                      checked={settings.dockShowTelemetry ?? true}
                      onChange={(v) => updateSettings({ dockShowTelemetry: v })}
                    />
                  </div>

                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">Dock 离开后自动收起延迟</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        鼠标滑离自动隐藏 Dock 后的缓冲时间（避免快速移动误收起）
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 w-44">
                      <input
                        type="range"
                        min={150}
                        max={1200}
                        step={50}
                        value={settings.dockHideDelayMs ?? 360}
                        onChange={(e) =>
                          updateSettings({ dockHideDelayMs: Number(e.target.value) })
                        }
                        className="flex-1 accent-[var(--dg-accent)]"
                      />
                      <span className="text-[11px] font-semibold tabular text-[var(--dg-accent-fg)] w-12 text-right">
                        {settings.dockHideDelayMs ?? 360}ms
                      </span>
                    </div>
                  </div>

                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">通讯软件新消息桌面浮窗横幅</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        可单独开关右上角消息弹窗，并自定义停留时长（关闭仍保留 Dock 红点）
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <select
                        value={settings.imBannerDurationSec ?? 6}
                        onChange={(e) =>
                          updateSettings({ imBannerDurationSec: Number(e.target.value) })
                        }
                        className="bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2 py-1 text-[11px] outline-none"
                      >
                        <option value={3}>3 秒</option>
                        <option value={6}>6 秒</option>
                        <option value={9}>9 秒</option>
                        <option value={12}>12 秒</option>
                      </select>
                      <AppleSwitch
                        checked={settings.imBannerEnabled ?? true}
                        onChange={(v) => updateSettings({ imBannerEnabled: v })}
                      />
                    </div>
                  </div>

                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">未读消息图标弹跳动效</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        关闭后仅以静态红点角标提示新消息，完全安静无干扰
                      </div>
                    </div>
                    <AppleSwitch
                      checked={settings.imBadgeBounce ?? true}
                      onChange={(v) => updateSettings({ imBadgeBounce: v })}
                    />
                  </div>

                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">双击桌面空白区域动作</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        自定义双击空白壁纸时的顺手快捷操作
                      </div>
                    </div>
                    <select
                      value={settings.desktopDoubleClickAction || "none"}
                      onChange={(e) =>
                        updateSettings({ desktopDoubleClickAction: e.target.value })
                      }
                      className="bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2.5 py-1.5 text-[11px] outline-none"
                    >
                      <option value="none">无动作</option>
                      <option value="toggle_widgets">收起 / 恢复全部桌面组件</option>
                      <option value="spotlight">呼出 Spotlight 全局搜索</option>
                      <option value="memo">快速记一条随心记</option>
                      <option value="pet_chat">唤醒 AI 桌宠对话</option>
                      <option value="native_mode">退回原生 Windows 模式</option>
                    </select>
                  </div>

                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">
                        CLI 工具修改类命令执行前二次确认（安全护栏）
                      </div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        在桌面 CLI 工具卡片点击重启容器、视频转码、Git 拉取等修改类操作前弹出内联确认
                      </div>
                    </div>
                    <AppleSwitch
                      checked={settings.cliConfirmMutating ?? true}
                      onChange={(v) => updateSettings({ cliConfirmMutating: v })}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: LAYOUT PROFILES & WIDGET MANAGER */}
            {tab === "layouts" && (
              <>
                <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-4 flex flex-col gap-3">
                  <div className="font-semibold text-[var(--dg-fg)]">一键空间排版预设</div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      onClick={() => applyBuiltinLayout("bento")}
                      className="p-3 rounded-[12px] bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-left cursor-pointer transition-colors"
                    >
                      <div className="font-bold text-[var(--dg-fg)]">经典 macOS Bento</div>
                      <div className="text-[10.5px] text-[var(--dg-fg-muted)] mt-0.5">
                        三列对称平衡，兼顾分类格子、卡片与日程
                      </div>
                    </button>
                    <button
                      onClick={() => applyBuiltinLayout("compact")}
                      className="p-3 rounded-[12px] bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] border border-emerald-500/35 text-left cursor-pointer transition-colors"
                    >
                      <div className="font-bold text-emerald-600">舒展低配防拥挤（小屏推荐）</div>
                      <div className="text-[10.5px] text-[var(--dg-fg-muted)] mt-0.5">
                        双列留白不挤占，隐藏重卡片降低 GPU/内存占用
                      </div>
                    </button>
                    <button
                      onClick={() => applyBuiltinLayout("minimal")}
                      className="p-3 rounded-[12px] bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-left cursor-pointer transition-colors"
                    >
                      <div className="font-bold text-[var(--dg-fg)]">极简壁纸沉浸</div>
                      <div className="text-[10.5px] text-[var(--dg-fg-muted)] mt-0.5">
                        中央大片留白，最佳展示风景与动态视频壁纸
                      </div>
                    </button>
                    <button
                      onClick={() => applyBuiltinLayout("productivity")}
                      className="p-3 rounded-[12px] bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-left cursor-pointer transition-colors"
                    >
                      <div className="font-bold text-[var(--dg-fg)]">全效办公三列</div>
                      <div className="text-[10.5px] text-[var(--dg-fg-muted)] mt-0.5">
                        最大化展开全部桌面分类格子与待办日历
                      </div>
                    </button>
                  </div>
                </div>

                <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-4 flex flex-col gap-3">
                  <div className="font-semibold text-[var(--dg-fg)]">保存与切换我的自定义布局方案</div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newLayoutName.trim()) return;
                      await saveLayoutPreset(newLayoutName, newLayoutDesc);
                      setNewLayoutName("");
                      setNewLayoutDesc("");
                    }}
                    className="flex gap-2"
                  >
                    <input
                      value={newLayoutName}
                      onChange={(e) => setNewLayoutName(e.target.value)}
                      placeholder="布局名称（如：深度编程 / 极简风景）"
                      className="flex-1 bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-3 py-1.5 text-xs text-[var(--dg-fg)] placeholder:text-[var(--dg-fg-muted)] outline-none focus:border-[var(--dg-accent)]"
                    />
                    <input
                      value={newLayoutDesc}
                      onChange={(e) => setNewLayoutDesc(e.target.value)}
                      placeholder="备注（可选）"
                      className="w-36 bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-3 py-1.5 text-xs text-[var(--dg-fg)] placeholder:text-[var(--dg-fg-muted)] outline-none focus:border-[var(--dg-accent)]"
                    />
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-lg bg-[var(--dg-accent)] hover:opacity-90 text-white font-semibold text-xs shrink-0 cursor-pointer"
                    >
                      保存当前布局
                    </button>
                  </form>

                  {layoutPresets.length === 0 ? (
                    <div className="text-center text-[var(--dg-fg-muted)] py-2.5 text-[11px]">
                      暂无已保存方案，调整好桌面组件大小位置后点击上方即可存档并随时一键切换
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {layoutPresets.map((lp) => (
                        <div
                          key={lp.id}
                          className="flex items-center justify-between px-3 py-2 rounded-[10px] bg-[var(--dg-input-bg)] border border-[var(--dg-divider)]"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--dg-fg)] truncate">{lp.name}</div>
                            <div className="text-[10.5px] text-[var(--dg-fg-muted)] truncate">
                              {lp.description}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => applyLayoutPreset(lp.id)}
                              className="px-3 py-1 rounded-md bg-[var(--dg-accent-soft)] hover:bg-[var(--dg-accent)] text-[var(--dg-accent-fg)] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              应用此布局
                            </button>
                            <button
                              onClick={() => deleteLayoutPreset(lp.id)}
                              className="p-1.5 rounded-md hover:bg-rose-500/15 text-[var(--dg-fg-muted)] hover:text-[#FF3B30] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--dg-fg)]">
                      桌面全部格子与组件管理 ({widgets.length})
                    </span>
                    <button
                      onClick={() => openModal("create_box")}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--dg-accent)] text-white text-[11px] font-semibold cursor-pointer hover:opacity-90"
                    >
                      <Plus className="w-3 h-3" /> 新建格子/组件
                    </button>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {widgets.map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center justify-between px-3 py-2 rounded-[10px] bg-[var(--dg-input-bg)] border border-[var(--dg-divider)]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[10px] px-2 py-0.5 rounded-md bg-[var(--dg-accent-soft)] text-[var(--dg-accent-fg)] font-medium shrink-0">
                            {widgetTypeLabel(w.widgetType)}
                          </span>
                          <span className="font-medium text-[var(--dg-fg)] truncate">{w.title}</span>
                          <span className="text-[10px] text-[var(--dg-fg-muted)] tabular shrink-0">
                            {Math.round(w.w)}×{Math.round(w.h)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            title={w.visible ? "隐藏组件" : "重新显示组件"}
                            onClick={() => updateWidget(w.id, { visible: !w.visible })}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                              w.visible
                                ? "bg-[#34C759]/15 text-[#28A745]"
                                : "bg-[var(--dg-subtle)] text-[var(--dg-fg-muted)] hover:text-[var(--dg-fg)]"
                            }`}
                          >
                            {w.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                            {w.visible ? "显示中" : "已隐藏"}
                          </button>
                          <button
                            title="删除组件"
                            onClick={() => removeWidget(w.id)}
                            className="p-1.5 rounded-md hover:bg-rose-500/15 text-[var(--dg-fg-muted)] hover:text-[#FF3B30] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* TAB 3: DESKTOP ENGINE & DOCK */}
            {tab === "desktop" && (
              <div className="flex flex-col gap-3">
                <div className="p-4 rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-[var(--dg-fg)]">桌面运行模式</div>
                    <div className="text-[11px] text-[var(--dg-fg-muted)] mt-0.5">
                      「桌面置底」常驻桌面底层并免疫 Win+D；「窗口预览」支持置顶拖动整理
                    </div>
                  </div>
                  <div className="flex gap-0.5 shrink-0 bg-[var(--dg-subtle)] p-0.5 rounded-lg border border-[var(--dg-divider)]">
                    <button
                      onClick={() => updateSettings({ desktopMode: "desktop" })}
                      className={`px-3 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        settings.desktopMode === "desktop"
                          ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] shadow-xs"
                          : "text-[var(--dg-fg-sec)]"
                      }`}
                    >
                      桌面置底
                    </button>
                    <button
                      onClick={() => updateSettings({ desktopMode: "windowed" })}
                      className={`px-3 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        settings.desktopMode === "windowed"
                          ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] shadow-xs"
                          : "text-[var(--dg-fg-sec)]"
                      }`}
                    >
                      窗口预览
                    </button>
                  </div>
                </div>

                <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] divide-y divide-[var(--dg-divider)]">
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                      <Rocket className="w-4 h-4 text-[#FF9500] shrink-0" />
                      <div>
                        <div className="font-semibold text-[var(--dg-fg)]">
                          开机极速自启动（Windows 注册表）
                        </div>
                        <div className="text-[11px] text-[var(--dg-fg-muted)]">
                          随系统登录静默秒开并驻留托盘
                        </div>
                      </div>
                    </div>
                    <AppleSwitch
                      checked={settings.autoStart}
                      onChange={(v) => updateSettings({ autoStart: v })}
                    />
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">Windows 底部任务栏策略</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        「深度阻断」采用 0px 区域裁剪 + WinEvent 拦截 + 独立内核守护（强杀亦 100% 恢复）；按 Alt+T 可随时临时呼出原生托盘
                      </div>
                    </div>
                    <div className="flex gap-0.5 shrink-0 bg-[var(--dg-subtle)] p-0.5 rounded-lg border border-[var(--dg-divider)]">
                      {(
                        [
                          ["block", "深度阻断"],
                          ["autohide", "自动隐藏"],
                          ["show", "保持显示"],
                        ] as const
                      ).map(([mode, label]) => {
                        const cur =
                          settings.taskbarMode === "hide"
                            ? "block"
                            : settings.taskbarMode || "block";
                        return (
                          <button
                            key={mode}
                            onClick={() => updateSettings({ taskbarMode: mode })}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                              cur === mode
                                ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] shadow-xs"
                                : "text-[var(--dg-fg-sec)]"
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">隐藏 Windows 原生桌面图标</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        非破坏性隐藏 Explorer 图标层，程序退出时 100% 自动恢复
                      </div>
                    </div>
                    <AppleSwitch
                      checked={settings.hideNativeIcons}
                      onChange={(v) => updateSettings({ hideNativeIcons: v })}
                    />
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">显示悬浮弹簧 Dock 栏</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        独立置顶 macOS 磨砂快捷托盘（大容量驻留应用 + Retina 高清图标）
                      </div>
                    </div>
                    <AppleSwitch
                      checked={settings.dockVisible}
                      onChange={(v) => updateSettings({ dockVisible: v })}
                    />
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">Dock 图标栏目大小缩放</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)] mt-0.5">
                        自由调节底部 Dock 图标整体大小（图标过多时自动开启鼠标滚轮丝滑横向滚动，绝不压扁图标）
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0 w-44">
                      <input
                        type="range"
                        min={0.85}
                        max={1.35}
                        step={0.03}
                        value={settings.dockScale ?? 1.12}
                        onChange={(e) => updateSettings({ dockScale: Number(e.target.value) })}
                        className="flex-1 accent-[var(--dg-accent)]"
                      />
                      <span className="text-[11px] font-semibold tabular text-[var(--dg-accent-fg)] w-10 text-right">
                        {Math.round((settings.dockScale ?? 1.12) * 100)}%
                      </span>
                    </div>
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">
                        Dock 中间运行/驻留应用数量上限
                      </div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)] mt-0.5">
                        防止打开太多软件导致 Dock 栏过长拥挤（默认 10 个，超出可滚轮横向滑动浏览）
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0 w-44">
                      <input
                        type="range"
                        min={4}
                        max={24}
                        step={1}
                        value={settings.dockMaxRunning ?? 10}
                        onChange={(e) =>
                          updateSettings({ dockMaxRunning: Number(e.target.value) })
                        }
                        className="flex-1 accent-[var(--dg-accent)]"
                      />
                      <span className="text-[11px] font-semibold tabular text-[var(--dg-accent-fg)] w-10 text-right">
                        {settings.dockMaxRunning ?? 10} 个
                      </span>
                    </div>
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">
                        低配电脑省电轻量模式（Low-Spec Mode）
                      </div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)] mt-0.5">
                        关闭高开销实时背景模糊与 Dock 弹簧缩放阴影，降低后台巡检频次，老旧轻薄本也能丝滑流畅
                      </div>
                    </div>
                    <AppleSwitch
                      checked={settings.lowSpecMode ?? false}
                      onChange={(v) => updateSettings({ lowSpecMode: v })}
                    />
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <span className="font-semibold text-[var(--dg-fg)]">Dock 停靠边缘</span>
                    <div className="flex gap-0.5 bg-[var(--dg-subtle)] p-0.5 rounded-lg border border-[var(--dg-divider)]">
                      {(
                        [
                          ["bottom", "底部"],
                          ["top", "顶部"],
                        ] as const
                      ).map(([pos, label]) => (
                        <button
                          key={pos}
                          onClick={() => updateSettings({ dockPosition: pos })}
                          className={`px-3 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                            settings.dockPosition === pos
                              ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] shadow-xs"
                              : "text-[var(--dg-fg-sec)]"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">
                        操作软件时智能隐藏 Dock（防遮挡）
                      </div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        任意窗口最大化或触及 Dock 区域时自动隐藏零遮挡，鼠标移至底边中央即唤出
                      </div>
                    </div>
                    <AppleSwitch
                      checked={settings.dockAutoHide}
                      onChange={(v) => updateSettings({ dockAutoHide: v })}
                    />
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <span className="font-semibold text-[var(--dg-fg)]">拖拽与缩放磁吸网格对齐</span>
                    <AppleSwitch
                      checked={settings.snapToGrid}
                      onChange={(v) => updateSettings({ snapToGrid: v })}
                    />
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <span className="font-semibold text-[var(--dg-fg)]">全局锁定桌面组件布局</span>
                    <AppleSwitch
                      checked={settings.layoutLocked}
                      onChange={(v) => updateSettings({ layoutLocked: v })}
                    />
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <span className="font-semibold text-[var(--dg-fg)]">显示顶部 macOS 菜单栏</span>
                    <AppleSwitch
                      checked={settings.showTopBar}
                      onChange={(v) => updateSettings({ showTopBar: v })}
                    />
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">显示 AI 桌面宠物与对话入口</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        零额外 WebView2 进程矢量桌宠，支持 AI 定制形象与 Alt+P 快捷对话
                      </div>
                    </div>
                    <AppleSwitch
                      checked={settings.petEnabled ?? true}
                      onChange={(v) => updateSettings({ petEnabled: v })}
                    />
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">
                        通讯软件未读消息红点与跳动提醒
                      </div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        原生任务栏阻断时，实时监听微信、新点、企微、QQ、飞书、钉钉等闪烁与通知，在 Dock 与顶部菜单栏弹出红点动效
                      </div>
                    </div>
                    <button
                      data-testid="demo-unread-btn"
                      onClick={async () => {
                        if (!isTauri()) return;
                        await api.triggerDemoUnreadAlert("微信", "wechat", "", 0, 3);
                        showToast("已在 Dock 与顶部菜单栏触发消息动效（点击红点即可消除）");
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/12 hover:bg-[#FF3B30] text-[#FF3B30] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                    >
                      预览消息动效
                    </button>
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold text-[var(--dg-fg)]">管理固定到 Dock 栏的应用</div>
                      <div className="text-[11px] text-[var(--dg-fg-muted)]">
                        搜索添加软件、文件夹或网址到 Dock，调整图标顺序
                      </div>
                    </div>
                    <button
                      onClick={() => openModal("dock_manager")}
                      className="px-3 py-1.5 rounded-lg bg-[var(--dg-accent-soft)] hover:bg-[var(--dg-accent)] text-[var(--dg-accent-fg)] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      打开 Dock 管理器
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: AI ENGINE */}
            {tab === "ai" && (
              <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-4 flex flex-col gap-4">
                <div>
                  <div className="font-semibold text-[var(--dg-fg)] mb-2">一键填入主流大模型接口</div>
                  <div className="flex flex-wrap gap-1.5">
                    {AI_PROVIDER_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        onClick={() =>
                          updateAiConfig({
                            provider: tpl.id,
                            baseUrl: tpl.baseUrl,
                            model: tpl.model,
                          })
                        }
                        className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                          settings.ai.provider === tpl.id
                            ? "bg-[var(--dg-accent)] text-white border-[var(--dg-accent)]"
                            : "bg-[var(--dg-input-bg)] border-[var(--dg-divider)] text-[var(--dg-fg)] hover:bg-[var(--dg-hover)]"
                        }`}
                      >
                        {tpl.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <div>
                    <label className="block text-[11px] text-[var(--dg-fg-sec)] mb-1">
                      OpenAI 兼容接口地址 (Base URL)
                    </label>
                    <input
                      value={settings.ai.baseUrl}
                      onChange={(e) => updateAiConfig({ baseUrl: e.target.value })}
                      className="w-full bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-3 py-2 text-xs text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-[var(--dg-fg-sec)] mb-1">
                        模型名称 (Model)
                      </label>
                      <input
                        value={settings.ai.model}
                        onChange={(e) => updateAiConfig({ model: e.target.value })}
                        className="w-full bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-3 py-2 text-xs text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--dg-fg-sec)] mb-1">
                        创意自由度 (Temperature: {settings.ai.temperature.toFixed(2)})
                      </label>
                      <input
                        type="range"
                        min={0.1}
                        max={1.2}
                        step={0.05}
                        value={settings.ai.temperature}
                        onChange={(e) => updateAiConfig({ temperature: Number(e.target.value) })}
                        className="w-full accent-[var(--dg-accent)] mt-2"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--dg-fg-sec)] mb-1">
                      API Key（严格存储于本地 SQLite，绝不上传第三方；本地 Ollama 可留空）
                    </label>
                    <input
                      type="password"
                      value={settings.ai.apiKey}
                      onChange={(e) => updateAiConfig({ apiKey: e.target.value })}
                      placeholder="sk-..."
                      className="w-full bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-3 py-2 text-xs text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)]"
                    />
                  </div>
                </div>

                {/* Native CLI & MCP Server Integration Card */}
                <div className="pt-3 border-t border-[var(--dg-divider)] flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Terminal className="w-4 h-4 text-[var(--dg-accent)]" />
                      <span className="font-bold text-[var(--dg-fg)]">
                        CLI & MCP 大模型工具接入（25 个原生能力 + 7 类资源）
                      </span>
                    </div>
                    <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-[#34C759]/15 text-[#248A3D] font-semibold tabular">
                      {bridgeInfo?.running
                        ? `本地桥接在线 127.0.0.1:${bridgeInfo.port}`
                        : "本地桥接待命"}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--dg-fg-muted)] leading-relaxed">
                    原生暴露 <b>25 个 MCP 工具 + 7 类桌面资源</b>（JSON-RPC stdio）与
                    <code className="font-mono mx-1">deskgoat-cli.exe</code>
                    ，支持在 <b>Google Antigravity (agy) / PicoClaw / Claude Code / Cursor / Codex</b> 中直接控制窗口、唤出托盘、读写待办/随心记/剪贴板、追踪开发项目进度、执行安全运维巡检或现场创作 AI 桌面宠物。
                  </p>
                  <pre className="p-2.5 rounded-xl bg-[var(--dg-input-bg)] border border-[var(--dg-divider)] text-[10.5px] font-mono text-[var(--dg-fg-sec)] overflow-x-auto max-h-32">
                    {bridgeInfo
                      ? JSON.stringify(bridgeInfo.mcpConfig, null, 2)
                      : JSON.stringify(
                          {
                            mcpServers: {
                              deskgoat: { command: "deskgoat-cli.exe", args: ["mcp"] },
                            },
                          },
                          null,
                          2
                        )}
                  </pre>
                  <div className="flex flex-wrap gap-2">
                    <button
                      data-testid="copy-mcp-config-btn"
                      onClick={() => {
                        const text = JSON.stringify(
                          bridgeInfo?.mcpConfig ?? {
                            mcpServers: {
                              deskgoat: { command: "deskgoat-cli.exe", args: ["mcp"] },
                            },
                          },
                          null,
                          2
                        );
                        api
                          .copyClipboardText(text)
                          .catch(() => navigator.clipboard?.writeText(text));
                        showToast("已复制 MCP 配置 JSON，可直接粘贴至 AI 客户端");
                      }}
                      className="flex-1 py-1.5 rounded-lg bg-[var(--dg-accent)] hover:opacity-90 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" /> 复制 MCP 配置 JSON
                    </button>
                    <button
                      onClick={() => openModal("picoclaw_hub")}
                      className="px-3 py-1.5 rounded-lg bg-[#FF4D4F]/12 hover:bg-[#FF4D4F] text-[#FF4D4F] hover:text-white text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      🦞 打开小龙虾 & 合规 CLI 中心
                    </button>
                    <button
                      onClick={() => {
                        const cmd = `"${bridgeInfo?.cliPath || "deskgoat-cli.exe"}" status --json`;
                        api
                          .copyClipboardText(cmd)
                          .catch(() => navigator.clipboard?.writeText(cmd));
                        showToast("已复制 CLI 测试命令");
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-[11px] font-medium cursor-pointer"
                    >
                      复制 CLI 命令
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: LOCAL STORAGE & BACKUP */}
            {tab === "backup" && (
              <div className="flex flex-col gap-3.5">
                <div className="p-4 rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-semibold text-[var(--dg-fg)]">
                      <HardDrive className="w-4 h-4 text-[#34C759]" />
                      本地 SQLite WAL 数据目录
                    </div>
                    <div className="text-[11px] font-mono text-[var(--dg-fg-muted)] truncate mt-1">
                      {dataDir || "%APPDATA%\\DeskGoat"}
                    </div>
                  </div>
                  {dataDir && (
                    <button
                      onClick={() => api.launchTarget(dataDir)}
                      className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-[var(--dg-fg)] font-medium cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" /> 打开目录
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    onClick={handleCreateSnapshot}
                    className="py-2 rounded-lg bg-[#34C759]/15 hover:bg-[#34C759]/25 border border-[#34C759]/30 text-[#248A3D] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    立即本地快照
                  </button>
                  <button
                    onClick={handleExport}
                    className="py-2 rounded-lg bg-[var(--dg-accent-soft)] hover:bg-[var(--dg-accent)] hover:text-white border border-[var(--dg-accent)]/30 text-[var(--dg-accent-fg)] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    导出完整备份
                  </button>
                  <button
                    onClick={() => handleImport()}
                    className="py-2 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-[var(--dg-fg)] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    导入恢复备份
                  </button>
                </div>

                <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--dg-fg)]">
                      滚动快照历史（自动保留最新 12 份）
                    </span>
                    <span className="text-[11px] text-[var(--dg-fg-muted)] tabular">
                      {snapshots.length} 份
                    </span>
                  </div>
                  {snapshots.length === 0 ? (
                    <div className="text-center text-[var(--dg-fg-muted)] py-6">暂无本地快照记录</div>
                  ) : (
                    <div className="flex flex-col gap-1.5 max-h-[210px] overflow-y-auto dg-scroll">
                      {snapshots.map((sn) => (
                        <div
                          key={sn.filename}
                          className="flex items-center justify-between px-3 py-2 rounded-[10px] bg-[var(--dg-input-bg)] border border-[var(--dg-divider)]"
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-[11px] text-[var(--dg-fg)] truncate">
                              {sn.filename}
                            </div>
                            <div className="text-[10px] text-[var(--dg-fg-muted)]">
                              {(sn.sizeBytes / 1024).toFixed(1)} KB ·{" "}
                              {new Date(sn.createdAt * 1000).toLocaleString("zh-CN")}
                            </div>
                          </div>
                          <button
                            onClick={() => handleImport(sn.path)}
                            className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--dg-accent-soft)] hover:bg-[var(--dg-accent)] text-[var(--dg-accent-fg)] hover:text-white font-semibold text-[11px] transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" /> 回滚恢复
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 6: ABOUT & CONTACT AUTHOR */}
            {tab === "about" && <AboutPanel />}
          </div>
        </section>
      </div>
    </div>
  );
};
