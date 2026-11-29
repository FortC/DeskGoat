import React, { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import {
  Bug,
  Copy,
  ExternalLink,
  Globe,
  Mail,
  Scale,
  Sparkles,
  User,
} from "lucide-react";
import pkg from "../../../package.json";
import { api, isTauri } from "../../lib/tauri";
import { useDeskStore } from "../../store/useDeskStore";

const AUTHOR_NAME = "Caoyuhao";
const AUTHOR_EMAIL = "1245507952@qq.com";
const HOMEPAGE_URL = "https://www.clblog.online";
const GITHUB_URL = "https://github.com/FortC/DeskGoat";
const GITEE_URL = "https://gitee.com/caoyuhao97/DeskGoat";
const ISSUES_URL = "https://github.com/FortC/DeskGoat/issues";

export const AboutPanel: React.FC = () => {
  const showToast = useDeskStore((s) => s.showToast);
  const [appVersion, setAppVersion] = useState<string>(pkg.version);

  useEffect(() => {
    if (!isTauri()) return;
    getVersion()
      .then((v) => {
        if (v) setAppVersion(v);
      })
      .catch(() => {});
  }, []);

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
            基于 Rust + Tauri v2 + Win32 原生引擎打造的 Windows 10/11 macOS 风格桌面助手，集智能桌面格子、Core Audio 控制中心、剪贴板历史、Spotlight 搜索、AI 创意卡片与悬浮 Dock 于一体。
          </p>
        </div>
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
