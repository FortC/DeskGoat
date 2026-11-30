import React, { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import {
  Bug,
  CheckCircle2,
  CloudDownload,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  RefreshCw,
  Scale,
  Sparkles,
  User,
} from "lucide-react";
import pkg from "../../../package.json";
import { api, isTauri } from "../../lib/tauri";
import { useDeskStore } from "../../store/useDeskStore";
import type { UpdateCheckResult, UpdateCohortInfo, UpdateProgressEvent } from "../../types";

const AUTHOR_NAME = "Caoyuhao";
const AUTHOR_EMAIL = "1245507952@qq.com";
const HOMEPAGE_URL = "https://www.clblog.online";
const GITHUB_URL = "https://github.com/FortC/DeskGoat";
const GITEE_URL = "https://gitee.com/caoyuhao97/DeskGoat";
const ISSUES_URL = "https://github.com/FortC/DeskGoat/issues";

export const AboutPanel: React.FC = () => {
  const settings = useDeskStore((s) => s.settings);
  const updateSettings = useDeskStore((s) => s.updateSettings);
  const showToast = useDeskStore((s) => s.showToast);

  const [appVersion, setAppVersion] = useState<string>(pkg.version);
  const [cohortInfo, setCohortInfo] = useState<UpdateCohortInfo | null>(null);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [checkResult, setCheckResult] = useState<UpdateCheckResult | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [progress, setProgress] = useState<UpdateProgressEvent | null>(null);

  useEffect(() => {
    if (!isTauri()) return;
    getVersion()
      .then((v) => {
        if (v) setAppVersion(v);
      })
      .catch(() => {});
    api.getUpdateCohort().then(setCohortInfo).catch(() => {});

    let unsub: (() => void) | null = null;
    api
      .onEvent<UpdateProgressEvent>("update-progress", (ev) => setProgress(ev))
      .then((fn) => {
        unsub = fn;
      });
    return () => {
      if (unsub) unsub();
    };
  }, []);

  const handleCheckUpdates = async (explicitChannel?: string) => {
    if (!isTauri() || checking) return;
    setChecking(true);
    setCheckError(null);
    try {
      const ch = explicitChannel || settings.updateChannel || "stable";
      const res = await api.checkForUpdates(ch);
      setCheckResult(res);
      if (res.updateAvailable && res.inRollout) {
        showToast(`发现灰度新版本 v${res.latestVersion}！`);
      } else {
        showToast(`当前已是最新可用版本 v${res.currentVersion}`);
      }
    } catch (e: any) {
      setCheckError(String(e));
    } finally {
      setChecking(false);
    }
  };

  const handleApplyUpdate = async () => {
    if (!isTauri() || updating) return;
    setUpdating(true);
    setCheckError(null);
    try {
      const ch = settings.updateChannel || "stable";
      const msg = await api.downloadAndApplyUpdate(ch);
      showToast(msg);
    } catch (e: any) {
      setCheckError(String(e));
      setUpdating(false);
    }
  };

  const openExternal = (url: string) => {
    if (isTauri()) {
      api.openSafeUrl(url).catch(() => {});
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  const copyEmail = async () => {
    try {
      if (isTauri()) {
        await api.copyClipboardText(AUTHOR_EMAIL);
      } else {
        await navigator.clipboard?.writeText(AUTHOR_EMAIL);
      }
      showToast(`已复制邮箱：${AUTHOR_EMAIL}`);
    } catch {
      showToast(AUTHOR_EMAIL);
    }
  };

  const curChannel = settings.updateChannel === "beta" ? "beta" : "stable";
  const pct =
    progress && progress.totalChunks > 0
      ? Math.min(100, Math.round((progress.doneChunks / progress.totalChunks) * 100))
      : 0;

  return (
    <div className="flex flex-col gap-4">
      {/* macOS About Hero Card */}
      <div className="rounded-[16px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-5 flex items-center gap-4">
        <div className="w-14 h-14 rounded-[16px] bg-[#007AFF] flex items-center justify-center shadow-md shrink-0">
          <Sparkles className="w-7 h-7 text-white" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-[17px] font-bold tracking-[-0.02em] text-[var(--dg-fg)]">
              关于 DeskGoat
            </h3>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--dg-accent-soft)] text-[var(--dg-accent-fg)] tabular">
              v{appVersion}
            </span>
            <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-[var(--dg-input-bg)] border border-[var(--dg-divider)] text-[var(--dg-fg-sec)]">
              {pkg.license || "MIT"} License
            </span>
          </div>
          <p className="text-[11.5px] text-[var(--dg-fg-sec)] mt-1.5 leading-relaxed">
            基于 Rust + Tauri v2 + Win32 原生引擎打造的 Windows 10/11 macOS 风格桌面助手，集智能桌面格子、Core Audio 控制中心、通讯消息动效提醒、剪贴板历史、Spotlight 搜索、AI 桌面宠物与灰度增量更新于一体。
          </p>
        </div>
      </div>

      {/* Native DownloadCenter Gray-Rollout Incremental Auto-Updater Card */}
      <div
        data-testid="gray-updater-card"
        className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-4 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <CloudDownload className="w-4 h-4 text-[var(--dg-accent)]" />
            <span className="font-bold text-[12.5px] text-[var(--dg-fg)]">
              应用发布平台 · 灰度增量更新
            </span>
            {cohortInfo && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-[var(--dg-input-bg)] border border-[var(--dg-divider)] text-[var(--dg-fg-muted)]">
                匿名灰度分组 #{cohortInfo.cohort}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <div className="flex gap-0.5 bg-[var(--dg-input-bg)] p-0.5 rounded-lg border border-[var(--dg-divider)]">
              {(
                [
                  ["stable", "稳定版"],
                  ["beta", "尝鲜版"],
                ] as const
              ).map(([ch, lb]) => (
                <button
                  key={ch}
                  onClick={() => {
                    updateSettings({ updateChannel: ch });
                    handleCheckUpdates(ch);
                  }}
                  className={`px-2.5 py-0.5 rounded-md text-[10.5px] font-semibold cursor-pointer ${
                    curChannel === ch
                      ? "bg-[var(--dg-accent)] text-white"
                      : "text-[var(--dg-fg-sec)] hover:text-[var(--dg-fg)]"
                  }`}
                >
                  {lb}
                </button>
              ))}
            </div>
            <button
              data-testid="check-updates-btn"
              disabled={checking || updating}
              onClick={() => handleCheckUpdates()}
              className="px-3 py-1 rounded-lg bg-[var(--dg-accent)] text-white text-[11px] font-semibold hover:opacity-90 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
            >
              {checking ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              检查更新
            </button>
          </div>
        </div>

        <div className="text-[11px] text-[var(--dg-fg-muted)] flex items-center justify-between gap-2">
          <span>
            更新源：https://www.clblog.online/dl（FastCDC 差异块增量下载 · SHA-256 校验 · 自动回滚）
          </span>
          <label className="flex items-center gap-1.5 shrink-0 cursor-pointer text-[var(--dg-fg-sec)]">
            <input
              type="checkbox"
              checked={settings.autoCheckUpdates ?? true}
              onChange={(e) => updateSettings({ autoCheckUpdates: e.target.checked })}
              className="accent-[var(--dg-accent)]"
            />
            启动静默检查
          </label>
        </div>

        {checkError && (
          <div className="px-3 py-2 rounded-xl bg-rose-500/12 border border-rose-500/25 text-[11px] text-rose-500">
            {checkError}
          </div>
        )}

        {checkResult && (
          <div className="p-3 rounded-xl bg-[var(--dg-input-bg)] border border-[var(--dg-divider)] flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-[12px]">
                <CheckCircle2
                  className={`w-4 h-4 ${
                    checkResult.updateAvailable && checkResult.inRollout
                      ? "text-[var(--dg-accent)]"
                      : "text-[#34C759]"
                  }`}
                />
                {checkResult.updateAvailable && checkResult.inRollout
                  ? `发现灰度新版本 v${checkResult.latestVersion}（当前灰度放量 ${checkResult.rolloutPercent}%）`
                  : `已是最新可用版本 v${checkResult.currentVersion}（远端 v${checkResult.latestVersion} · 放量 ${checkResult.rolloutPercent}%）`}
              </div>
              {checkResult.updateAvailable && checkResult.inRollout && (
                <button
                  disabled={updating}
                  onClick={handleApplyUpdate}
                  className="px-3 py-1 rounded-lg bg-[#34C759] hover:opacity-90 text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {updating
                    ? "正在增量更新..."
                    : checkResult.canSelfReplace
                    ? "一键增量更新并重启"
                    : "下载校验安装包升级"}
                </button>
              )}
            </div>
            {checkResult.notes && (
              <div className="text-[11px] text-[var(--dg-fg-sec)] leading-relaxed">
                {checkResult.notes}
              </div>
            )}
          </div>
        )}

        {progress && (
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-[10.5px] text-[var(--dg-fg-sec)] tabular">
              <span>{progress.message}</span>
              <span>
                {pct}%（增量 {(progress.downloadedBytes / 1048576).toFixed(2)} MB · 复用{" "}
                {(progress.reusedBytes / 1048576).toFixed(2)} MB）
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--dg-hover)] overflow-hidden">
              <div
                className="h-full bg-[var(--dg-accent)] transition-all duration-150"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Author & Contact Card */}
      <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] divide-y divide-[var(--dg-divider)]">
        <div className="px-4 py-2.5 text-[11px] font-semibold text-[var(--dg-fg-muted)]">
          联系作者与项目主页
        </div>

        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <User className="w-4 h-4 text-[var(--dg-accent)] shrink-0" />
            <span className="font-semibold text-[var(--dg-fg)]">作者</span>
          </div>
          <span className="text-[var(--dg-fg-sec)] font-medium">{AUTHOR_NAME}</span>
        </div>

        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Mail className="w-4 h-4 text-[#34C759] shrink-0" />
            <span className="font-semibold text-[var(--dg-fg)]">联系邮箱</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11.5px] text-[var(--dg-fg-sec)]">{AUTHOR_EMAIL}</span>
            <button
              type="button"
              onClick={copyEmail}
              title="复制邮箱地址"
              className="px-2 py-1 rounded-md bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-[11px] text-[var(--dg-fg)] flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3 h-3" /> 复制
            </button>
          </div>
        </div>

        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Globe className="w-4 h-4 text-[#5AC8FA] shrink-0" />
            <span className="font-semibold text-[var(--dg-fg)]">个人主页</span>
          </div>
          <button
            type="button"
            onClick={() => openExternal(HOMEPAGE_URL)}
            className="text-[var(--dg-accent)] hover:underline font-medium flex items-center gap-1 cursor-pointer"
          >
            www.clblog.online <ExternalLink className="w-3 h-3" />
          </button>
        </div>

        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bug className="w-4 h-4 text-[#FF9500] shrink-0" />
            <span className="font-semibold text-[var(--dg-fg)]">开源仓库与问题反馈</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openExternal(GITHUB_URL)}
              className="px-2.5 py-1 rounded-md bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-[11px] font-medium text-[var(--dg-fg)] flex items-center gap-1 cursor-pointer"
            >
              GitHub <ExternalLink className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => openExternal(GITEE_URL)}
              className="px-2.5 py-1 rounded-md bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-[11px] font-medium text-[var(--dg-fg)] flex items-center gap-1 cursor-pointer"
            >
              Gitee <ExternalLink className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => openExternal(ISSUES_URL)}
              className="px-2.5 py-1 rounded-md bg-[var(--dg-accent-soft)] hover:bg-[var(--dg-accent)] text-[var(--dg-accent-fg)] hover:text-white text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer"
            >
              提交 Issue <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Scale className="w-4 h-4 text-[#5856D6] shrink-0" />
            <span className="font-semibold text-[var(--dg-fg)]">开源协议与版本</span>
          </div>
          <span className="text-[var(--dg-fg-sec)] tabular">
            v{appVersion} · {pkg.license || "MIT"} · Copyright © 2026 {AUTHOR_NAME}
          </span>
        </div>
      </div>
    </div>
  );
};
