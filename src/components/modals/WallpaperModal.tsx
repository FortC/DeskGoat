import React, { useState } from "react";
import { Film, Image as ImageIcon, Leaf, Mountain, Volume2, VolumeX, X } from "lucide-react";
import { useDeskStore } from "../../store/useDeskStore";
import { WALLPAPER_PRESETS } from "../../lib/cardPresets";
import { api, isTauri } from "../../lib/tauri";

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

export const WallpaperModal: React.FC = () => {
  const wallpaper = useDeskStore((s) => s.settings.wallpaper);
  const telemetry = useDeskStore((s) => s.telemetry);
  const mediaPaused = useDeskStore((s) => s.mediaPaused);
  const pauseReason = useDeskStore((s) => s.pauseReason);
  const updateWallpaper = useDeskStore((s) => s.updateWallpaper);
  const openModal = useDeskStore((s) => s.openModal);
  const showToast = useDeskStore((s) => s.showToast);

  const [tab, setTab] = useState<"preset" | "image" | "video">(
    wallpaper.mode === "image" ? "image" : wallpaper.mode === "video" ? "video" : "preset"
  );

  const pickImage = async () => {
    if (!isTauri()) {
      showToast("请在桌面客户端中选择本地图片文件");
      return;
    }
    const path = await api.pickFile({
      title: "选择高清图片壁纸",
      filters: [{ name: "图片文件", extensions: ["png", "jpg", "jpeg", "webp", "bmp", "gif"] }],
    });
    if (path) {
      await updateWallpaper({ mode: "image", filePath: path });
      showToast("已应用高清静态图片壁纸");
    }
  };

  const pickVideo = async () => {
    if (!isTauri()) {
      showToast("请在桌面客户端中选择本地视频文件");
      return;
    }
    const path = await api.pickFile({
      title: "选择低占用硬件解码视频壁纸 (MP4 / WebM / MOV)",
      filters: [{ name: "视频文件", extensions: ["mp4", "webm", "mov", "m4v"] }],
    });
    if (path) {
      await updateWallpaper({ mode: "video", filePath: path });
      showToast("已启用 HTTP 206 流式硬件解码视频壁纸");
    }
  };

  return (
    <div
      onClick={() => openModal(null)}
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/25 backdrop-blur-sm p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[780px] rounded-[20px] dg-glass-strong backdrop-blur-2xl flex flex-col overflow-hidden text-[var(--dg-fg)]"
      >
        <div className="h-14 px-6 border-b border-[var(--dg-divider)] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-[10px] bg-[#007AFF] flex items-center justify-center shadow-sm">
              <Mountain className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold tracking-[-0.015em]">
                壁纸中心 · 自然风景与低占用视频壁纸
              </h2>
              <p className="text-[11px] text-[var(--dg-fg-muted)]">
                Rust HTTP 206 流式硬解 · 全屏/离电毫秒级自动暂停 (0% GPU)
              </p>
            </div>
          </div>
          <button
            onClick={() => openModal(null)}
            className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col gap-4 max-h-[76vh] overflow-y-auto dg-scroll">
          {/* Status Capsule */}
          <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#34C759]/12 border border-[#34C759]/25 text-xs">
            <div className="flex items-center gap-2 text-[var(--dg-fg)]">
              <Leaf className="w-4 h-4 text-[#28A745] shrink-0" />
              <span>
                {mediaPaused
                  ? `智能节能已触发：${pauseReason || "已暂停动态渲染"}`
                  : "低占用引擎运行中：前台最大化或全屏游戏时自动释放 GPU"}
              </span>
            </div>
            <span className="text-[11px] font-semibold text-[#28A745] tabular shrink-0">
              核心内存 {telemetry.appMemoryMb.toFixed(1)} MB
            </span>
          </div>

          {/* macOS Segmented Mode Switcher */}
          <div className="grid grid-cols-3 gap-1 bg-[var(--dg-subtle)] p-1 rounded-xl border border-[var(--dg-divider)]">
            <button
              onClick={() => setTab("preset")}
              className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                tab === "preset"
                  ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] shadow-xs"
                  : "text-[var(--dg-fg-sec)] hover:text-[var(--dg-fg)]"
              }`}
            >
              <Mountain className="w-3.5 h-3.5" />
              macOS 精选壁纸
            </button>
            <button
              onClick={() => setTab("image")}
              className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                tab === "image"
                  ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] shadow-xs"
                  : "text-[var(--dg-fg-sec)] hover:text-[var(--dg-fg)]"
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              本地图片壁纸
            </button>
            <button
              onClick={() => setTab("video")}
              className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                tab === "video"
                  ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] shadow-xs"
                  : "text-[var(--dg-fg-sec)] hover:text-[var(--dg-fg)]"
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              低占用视频壁纸
            </button>
          </div>

          {tab === "preset" && (
            <div className="grid grid-cols-3 gap-3">
              {WALLPAPER_PRESETS.map((p) => {
                const selected = wallpaper.mode === "preset" && wallpaper.presetId === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => updateWallpaper({ mode: "preset", presetId: p.id })}
                    className={`group rounded-[14px] overflow-hidden border text-left dg-spring hover:scale-[1.015] cursor-pointer ${
                      selected
                        ? "border-[var(--dg-accent)] ring-2 ring-[var(--dg-accent)]/35 shadow-md"
                        : "border-[var(--dg-divider)] hover:border-[var(--dg-fg-muted)]"
                    }`}
                  >
                    {"image" in p && p.image ? (
                      <img
                        src={p.image}
                        alt={p.name}
                        className="h-24 w-full object-cover block"
                      />
                    ) : (
                      <div className="h-24 w-full" style={{ background: p.preview }} />
                    )}
                    <div className="p-2.5 bg-[var(--dg-input-bg)] flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--dg-fg)] truncate">
                        {p.name}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--dg-subtle)] text-[var(--dg-fg-sec)] shrink-0">
                        {p.tag}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === "image" && (
            <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-6 flex flex-col items-center gap-3 text-center">
              <div className="w-11 h-11 rounded-[12px] bg-[#34C759]/15 flex items-center justify-center">
                <ImageIcon className="w-5 h-5 text-[#28A745]" />
              </div>
              <div className="text-[13px] font-semibold">
                选择本地 4K / 高清图片作为桌面壁纸（PNG / JPG / WebP / GIF）
              </div>
              {wallpaper.mode === "image" && wallpaper.filePath && (
                <div className="text-[11px] font-mono text-[var(--dg-accent-fg)] bg-[var(--dg-input-bg)] px-3 py-1 rounded-lg max-w-full truncate">
                  当前：{wallpaper.filePath}
                </div>
              )}
              <button
                onClick={pickImage}
                className="px-5 py-2 rounded-lg bg-[var(--dg-accent)] hover:opacity-90 text-white font-semibold text-xs shadow-sm cursor-pointer"
              >
                浏览本地图片并应用
              </button>
            </div>
          )}

          {tab === "video" && (
            <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-6 flex flex-col items-center gap-3 text-center">
              <div className="w-11 h-11 rounded-[12px] bg-[var(--dg-accent-soft)] flex items-center justify-center">
                <Film className="w-5 h-5 text-[var(--dg-accent)]" />
              </div>
              <div className="text-[13px] font-semibold">
                选择本地 MP4 / WebM / MOV 视频作为动态壁纸
              </div>
              <p className="text-[11.5px] text-[var(--dg-fg-muted)] max-w-md">
                Rust 底层 HTTP 206 分片流式推送至 GPU 硬件解码，不整文件载入内存；全屏/游戏自动暂停节能。
              </p>
              {wallpaper.mode === "video" && wallpaper.filePath && (
                <div className="text-[11px] font-mono text-[var(--dg-accent-fg)] bg-[var(--dg-input-bg)] px-3 py-1 rounded-lg max-w-full truncate">
                  当前视频：{wallpaper.filePath}
                </div>
              )}
              <button
                onClick={pickVideo}
                className="px-5 py-2 rounded-lg bg-[var(--dg-accent)] hover:opacity-90 text-white font-semibold text-xs shadow-sm cursor-pointer"
              >
                选择本地视频壁纸
              </button>
            </div>
          )}

          {/* Fine Tuning Card */}
          <div className="grid grid-cols-2 gap-4 rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-4 text-xs">
            <label className="flex flex-col gap-1.5">
              <div className="flex justify-between">
                <span>壁纸柔和暗化</span>
                <span className="tabular text-[var(--dg-accent-fg)] font-semibold">
                  {Math.round(wallpaper.dim * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.75}
                step={0.02}
                value={wallpaper.dim}
                onChange={(e) => updateWallpaper({ dim: Number(e.target.value) })}
                className="accent-[var(--dg-accent)]"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <div className="flex justify-between">
                <span>壁纸景深模糊</span>
                <span className="tabular text-[var(--dg-accent-fg)] font-semibold">
                  {wallpaper.blur} px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                step={1}
                value={wallpaper.blur}
                onChange={(e) => updateWallpaper({ blur: Number(e.target.value) })}
                className="accent-[var(--dg-accent)]"
              />
            </label>

            <div className="flex items-center justify-between">
              <span>填充方式</span>
              <div className="flex gap-0.5 bg-[var(--dg-subtle)] p-0.5 rounded-lg border border-[var(--dg-divider)]">
                {(
                  [
                    ["cover", "铺满"],
                    ["contain", "适应"],
                    ["fill", "拉伸"],
                  ] as const
                ).map(([v, lb]) => (
                  <button
                    key={v}
                    onClick={() => updateWallpaper({ fit: v })}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      wallpaper.fit === v
                        ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] shadow-xs"
                        : "text-[var(--dg-fg-sec)]"
                    }`}
                  >
                    {lb}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex flex-col gap-1.5">
              <div className="flex justify-between">
                <span className="flex items-center gap-1.5">
                  {wallpaper.volume <= 0.001 ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  视频音量（默认静音）
                </span>
                <span className="tabular text-[var(--dg-accent-fg)] font-semibold">
                  {Math.round(wallpaper.volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={wallpaper.volume}
                onChange={(e) => updateWallpaper({ volume: Number(e.target.value) })}
                className="accent-[var(--dg-accent)]"
              />
            </label>

            <div className="col-span-2 pt-3 border-t border-[var(--dg-divider)] flex items-center justify-between gap-4">
              <div>
                <div className="font-semibold">全屏 / 最大化窗口智能暂停视频壁纸</div>
                <div className="text-[11px] text-[var(--dg-fg-muted)]">
                  工作或游戏全屏时自动暂停解码，释放 100% GPU 性能
                </div>
              </div>
              <AppleSwitch
                checked={wallpaper.autoPauseFullscreen}
                onChange={(v) => updateWallpaper({ autoPauseFullscreen: v })}
              />
            </div>

            <div className="col-span-2 flex items-center justify-between gap-4">
              <div>
                <div className="font-semibold">电池供电时自动暂停视频壁纸</div>
                <div className="text-[11px] text-[var(--dg-fg-muted)]">
                  笔记本离电自动节能延长续航
                </div>
              </div>
              <AppleSwitch
                checked={wallpaper.autoPauseBattery}
                onChange={(v) => updateWallpaper({ autoPauseBattery: v })}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
