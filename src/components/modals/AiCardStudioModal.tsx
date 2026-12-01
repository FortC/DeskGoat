import React, { useEffect, useMemo, useState } from "react";
import {
  Code2,
  Download,
  Eye,
  Plus,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { useDeskStore } from "../../store/useDeskStore";
import { AI_PROVIDER_TEMPLATES, AI_STYLE_PRESETS } from "../../lib/cardPresets";
import { buildSandboxedCardDoc } from "../desktop/AiCardWidget";
import { api, isTauri } from "../../lib/tauri";
import type { AiCard } from "../../types";

export const AiCardStudioModal: React.FC = () => {
  const aiCards = useDeskStore((s) => s.aiCards);
  const aiConfig = useDeskStore((s) => s.settings.ai);
  const themeStyle = useDeskStore((s) => s.settings.themeStyle || "macos-light");
  const editingCardId = useDeskStore((s) => s.editingCardId);
  const telemetry = useDeskStore((s) => s.telemetry);
  const updateAiConfig = useDeskStore((s) => s.updateAiConfig);
  const saveAiCard = useDeskStore((s) => s.saveAiCard);
  const deleteAiCard = useDeskStore((s) => s.deleteAiCard);
  const placeAiCardOnDesktop = useDeskStore((s) => s.placeAiCardOnDesktop);
  const openModal = useDeskStore((s) => s.openModal);
  const showToast = useDeskStore((s) => s.showToast);

  const isDark = themeStyle === "macos-dark";

  const initialCard = useMemo(
    () => aiCards.find((c) => c.id === editingCardId) ?? aiCards[0],
    [aiCards, editingCardId]
  );

  const [selectedId, setSelectedId] = useState<string>(initialCard?.id ?? "");
  const [title, setTitle] = useState(initialCard?.title ?? "我的 AI 创意卡片");
  const [description, setDescription] = useState(initialCard?.description ?? "");
  const [stylePreset, setStylePreset] = useState(initialCard?.stylePreset ?? "apple-glass");
  const [prompt, setPrompt] = useState("");
  const [html, setHtml] = useState(initialCard?.html ?? "");
  const [css, setCss] = useState(initialCard?.css ?? "");
  const [js, setJs] = useState(initialCard?.js ?? "");
  const [defaultW, setDefaultW] = useState(initialCard?.defaultW ?? 340);
  const [defaultH, setDefaultH] = useState(initialCard?.defaultH ?? 215);

  const [codeTab, setCodeTab] = useState<"html" | "css" | "js">("html");
  const [showApiPanel, setShowApiPanel] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [streamChars, setStreamChars] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [iterateMode, setIterateMode] = useState(false);

  const previewRef = React.useRef<HTMLIFrameElement | null>(null);

  const loadCardIntoEditor = (c: AiCard) => {
    setSelectedId(c.id);
    setTitle(c.title);
    setDescription(c.description);
    setStylePreset(c.stylePreset || "apple-glass");
    setHtml(c.html);
    setCss(c.css);
    setJs(c.js);
    setDefaultW(c.defaultW || 340);
    setDefaultH(c.defaultH || 215);
    setErrorMsg(null);
  };

  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | null = null;
    api
      .onEvent<string>("ai-card-stream", (delta) => {
        setStreamChars((n) => n + delta.length);
      })
      .then((fn) => {
        unlisten = fn;
      });
    return () => {
      unlisten?.();
    };
  }, []);

  const previewCard: AiCard = useMemo(
    () => ({
      id: selectedId || "preview",
      title,
      description,
      stylePreset,
      prompt,
      html,
      css,
      js,
      defaultW,
      defaultH,
      createdAt: 0,
      updatedAt: 0,
    }),
    [selectedId, title, description, stylePreset, prompt, html, css, js, defaultW, defaultH]
  );

  const previewToken = "dg_studio_preview";
  const previewSrcDoc = useMemo(
    () => buildSandboxedCardDoc(previewCard, previewToken, themeStyle),
    [previewCard, themeStyle]
  );

  const pushPreviewStats = () => {
    const win = previewRef.current?.contentWindow;
    if (win) {
      win.postMessage(
        {
          __dgHost: true,
          token: previewToken,
          type: "system-stats",
          payload: useDeskStore.getState().telemetry,
        },
        "*"
      );
    }
  };

  useEffect(() => {
    pushPreviewStats();
  }, [telemetry, previewSrcDoc]);

  useEffect(() => {
    const handler = (ev: MessageEvent) => {
      const d = ev.data;
      if (!d || !d.__dg || d.token !== previewToken) return;
      const win = previewRef.current?.contentWindow;
      const reply = (result: any) =>
        win?.postMessage(
          { __dgHost: true, token: previewToken, type: "response", reqId: d.reqId, result },
          "*"
        );
      if (d.action === "getSystemStats") reply(useDeskStore.getState().telemetry);
      else if (d.action === "getTodos") reply(useDeskStore.getState().todos);
      else if (d.action === "kvGet") reply(null);
      else reply(true);
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, []);

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      setErrorMsg("请输入想生成的卡片创意描述");
      return;
    }
    if (!isTauri()) {
      setErrorMsg("AI 实时接口需在原生桌面客户端中运行");
      return;
    }
    setGenerating(true);
    setStreamChars(0);
    setErrorMsg(null);
    try {
      const draft = await api.aiGenerateCard({
        prompt: prompt.trim(),
        stylePreset,
        existingCard: iterateMode ? previewCard : null,
        providerOverride: aiConfig,
      });
      if (!iterateMode) {
        setSelectedId(`ai-${crypto.randomUUID().slice(0, 8)}`);
      }
      setTitle(draft.title);
      setDescription(draft.description);
      setHtml(draft.html);
      setCss(draft.css);
      setJs(draft.js);
      setDefaultW(draft.defaultW || 340);
      setDefaultH(draft.defaultH || 215);
      showToast(`AI 已生成桌面卡片「${draft.title}」`);
    } catch (e: any) {
      setErrorMsg(String(e));
      if (String(e).includes("API Key")) setShowApiPanel(true);
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async (place: boolean) => {
    const now = Math.floor(Date.now() / 1000);
    const id = selectedId || `ai-${crypto.randomUUID().slice(0, 8)}`;
    const card: AiCard = {
      id,
      title: title.trim() || "AI 创意卡片",
      description: description.trim(),
      stylePreset,
      prompt: prompt.trim(),
      html,
      css,
      js,
      defaultW: Math.max(200, Math.min(900, Number(defaultW) || 340)),
      defaultH: Math.max(120, Math.min(700, Number(defaultH) || 215)),
      createdAt: now,
      updatedAt: now,
    };
    setSelectedId(id);
    await saveAiCard(card, place);
    showToast(place ? `已保存并将「${card.title}」放置到桌面` : `已保存卡片「${card.title}」`);
    if (place) openModal(null);
  };

  const handleExportCard = () => {
    const blob = new Blob([JSON.stringify(previewCard, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title || "card"}.dgcard.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("已导出 .dgcard.json 卡片分享包");
  };

  const handleImportCard = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as AiCard;
      if (!data.html) throw new Error("缺少 html 内容");
      const imported: AiCard = {
        ...data,
        id: `ai-${crypto.randomUUID().slice(0, 8)}`,
        updatedAt: Math.floor(Date.now() / 1000),
      };
      await saveAiCard(imported, false);
      loadCardIntoEditor(imported);
      showToast(`已导入卡片「${imported.title}」`);
    } catch (err: any) {
      showToast(`导入失败：${err.message || err}`);
    }
    e.target.value = "";
  };

  const INSPIRATIONS = [
    "设计一张极简 macOS 倒数日卡片，计算距离元旦与下一次发薪日的天数，带 Apple 风格圆环进度",
    "做一张中性毛玻璃网速与内存监控卡，用苹果蓝细折线与等宽数字呈现",
  ];

  return (
    <div
      onClick={() => openModal(null)}
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/25 backdrop-blur-sm p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1220px] h-[86vh] max-h-[820px] rounded-[20px] dg-glass-strong backdrop-blur-2xl flex flex-col overflow-hidden text-[var(--dg-fg)]"
      >
        {/* Top Header */}
        <div className="shrink-0 h-14 px-5 border-b border-[var(--dg-divider)] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-[10px] bg-[#007AFF] flex items-center justify-center shadow-sm">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2 className="text-[14.5px] font-bold tracking-[-0.015em] leading-tight">
                AI 创意卡片工坊 · DIY Studio
              </h2>
              <p className="text-[11px] text-[var(--dg-fg-muted)]">
                macOS 浅色/深空灰自适应 · 自然语言直出高质感桌面组件 · 沙盒隔离
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => openModal("picoclaw_hub")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/12 hover:bg-emerald-500 text-emerald-600 hover:text-white border border-emerald-500/30 transition-colors cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              生成 CLI 工具卡片
            </button>
            <button
              onClick={() => setShowApiPanel((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                showApiPanel || !aiConfig.apiKey
                  ? "bg-[var(--dg-accent)] text-white border-[var(--dg-accent)]"
                  : "bg-[var(--dg-subtle)] border-[var(--dg-divider)] text-[var(--dg-fg)] hover:bg-[var(--dg-hover)]"
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              AI 模型 ({aiConfig.model || "未配置"})
            </button>

            <label className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              导入
              <input type="file" accept=".json" onChange={handleImportCard} className="hidden" />
            </label>

            <button
              onClick={handleExportCard}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              导出
            </button>

            <button
              onClick={() => openModal(null)}
              className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Collapsible AI Provider Config Drawer */}
        {showApiPanel && (
          <div className="shrink-0 px-5 py-3 bg-[var(--dg-subtle)] border-b border-[var(--dg-divider)] flex flex-col gap-2.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-[var(--dg-fg-muted)] mr-1">快捷接口模板：</span>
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
                  className={`px-2.5 py-1 rounded-md text-[11px] border transition-colors cursor-pointer ${
                    aiConfig.provider === tpl.id
                      ? "bg-[var(--dg-accent)] border-[var(--dg-accent)] text-white font-semibold"
                      : "bg-[var(--dg-input-bg)] border-[var(--dg-divider)] text-[var(--dg-fg-sec)] hover:bg-[var(--dg-hover)]"
                  }`}
                >
                  {tpl.name}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10px] text-[var(--dg-fg-muted)] mb-1">
                  API Base URL (OpenAI 兼容)
                </label>
                <input
                  value={aiConfig.baseUrl}
                  onChange={(e) => updateAiConfig({ baseUrl: e.target.value })}
                  placeholder="https://api.deepseek.com/v1"
                  className="w-full bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-3 py-1.5 text-xs text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[var(--dg-fg-muted)] mb-1">模型名称 (Model)</label>
                <input
                  value={aiConfig.model}
                  onChange={(e) => updateAiConfig({ model: e.target.value })}
                  placeholder="deepseek-chat / qwen-plus / gpt-4o"
                  className="w-full bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-3 py-1.5 text-xs text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[var(--dg-fg-muted)] mb-1">
                  API Key（仅存本地 SQLite，Ollama 可留空）
                </label>
                <input
                  type="password"
                  value={aiConfig.apiKey}
                  onChange={(e) => updateAiConfig({ apiKey: e.target.value })}
                  placeholder="sk-..."
                  className="w-full bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-3 py-1.5 text-xs text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)]"
                />
              </div>
            </div>
          </div>
        )}

        {/* Main 3-Column Studio Body */}
        <div className="flex-1 min-h-0 grid grid-cols-[224px_1fr_400px]">
          {/* Column 1: Card Library */}
          <div className="border-r border-[var(--dg-divider)] flex flex-col min-h-0 bg-[var(--dg-subtle)]">
            <div className="p-3 border-b border-[var(--dg-divider)] flex items-center justify-between">
              <span className="text-xs font-semibold">卡片画廊 ({aiCards.length})</span>
              <button
                onClick={() => {
                  setSelectedId("");
                  setTitle("新建 AI 卡片");
                  setDescription("");
                  setIterateMode(false);
                  setPrompt("");
                }}
                className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-[var(--dg-accent-soft)] text-[var(--dg-accent-fg)] font-semibold hover:bg-[var(--dg-accent)] hover:text-white transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3" /> 新建
              </button>
            </div>
            <div className="flex-1 overflow-y-auto dg-scroll p-2 flex flex-col gap-1.5">
              {aiCards.map((c) => {
                const active = c.id === selectedId;
                return (
                  <div
                    key={c.id}
                    onClick={() => loadCardIntoEditor(c)}
                    className={`group p-2.5 rounded-xl border transition-all cursor-pointer ${
                      active
                        ? "bg-[var(--dg-accent-soft)] border-[var(--dg-accent)]"
                        : "bg-[var(--dg-input-bg)] border-[var(--dg-divider)] hover:bg-[var(--dg-hover)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold truncate">{c.title}</span>
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          title="立即放到桌面"
                          onClick={(e) => {
                            e.stopPropagation();
                            placeAiCardOnDesktop(c);
                            showToast(`已将「${c.title}」放置到桌面`);
                          }}
                          className="p-1 rounded hover:bg-[var(--dg-accent)] text-[var(--dg-accent-fg)] hover:text-white cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        {!c.id.startsWith("preset-") && (
                          <button
                            title="删除卡片"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteAiCard(c.id);
                            }}
                            className="p-1 rounded hover:bg-rose-500/15 text-[#FF3B30] cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[10.5px] text-[var(--dg-fg-muted)] line-clamp-2 mt-1 leading-relaxed">
                      {c.description || "自定义 DIY 桌面卡片"}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Column 2: AI Prompt Composer & Live Code Editor */}
          <div className="border-r border-[var(--dg-divider)] flex flex-col min-h-0 p-4 gap-3 overflow-y-auto dg-scroll">
            {/* Aesthetic Style Chips */}
            <div>
              <div className="text-[11px] font-semibold text-[var(--dg-fg-sec)] mb-1.5">
                1. 选择视觉设计风格
              </div>
              <div className="flex flex-wrap gap-1.5">
                {AI_STYLE_PRESETS.map((st) => (
                  <button
                    key={st.id}
                    onClick={() => setStylePreset(st.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] border transition-colors cursor-pointer text-left ${
                      stylePreset === st.id
                        ? "bg-[var(--dg-accent)] border-[var(--dg-accent)] text-white"
                        : "bg-[var(--dg-subtle)] border-[var(--dg-divider)] text-[var(--dg-fg)] hover:bg-[var(--dg-hover)]"
                    }`}
                  >
                    <span className="font-semibold">{st.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Natural Language Prompt Box */}
            <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5 text-[var(--dg-accent)]" />
                  2. 描述想生成的卡片（自动遵循 macOS 高级中性美学）
                </span>
                <label className="flex items-center gap-1.5 text-[11px] text-[var(--dg-fg-sec)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={iterateMode}
                    onChange={(e) => setIterateMode(e.target.checked)}
                    className="accent-[var(--dg-accent)]"
                  />
                  基于当前卡片迭代
                </label>
              </div>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="例如：帮我做一张简洁的 macOS 风格倒数日卡片，显示距离周末和发薪日的天数，支持自动适配浅色与深空灰..."
                className="w-full bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-xl p-2.5 text-xs text-[var(--dg-fg)] placeholder:text-[var(--dg-fg-muted)] outline-none focus:border-[var(--dg-accent)] resize-none leading-relaxed"
              />
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex gap-1 flex-wrap">
                  {INSPIRATIONS.map((insp, i) => (
                    <button
                      key={i}
                      onClick={() => setPrompt(insp)}
                      className="text-[10px] px-2 py-1 rounded-md bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-[var(--dg-fg-sec)] truncate max-w-[180px] cursor-pointer"
                    >
                      {insp}
                    </button>
                  ))}
                </div>
                <button
                  disabled={generating}
                  onClick={handleGenerate}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--dg-accent)] hover:opacity-90 disabled:opacity-60 text-white font-semibold text-xs shadow-xs cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {generating ? `生成中 (${streamChars} 字)...` : iterateMode ? "AI 迭代优化" : "AI 一键生成"}
                </button>
              </div>
              {errorMsg && (
                <div className="text-[11px] text-[#FF3B30] bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-1.5">
                  {errorMsg}
                </div>
              )}
            </div>

            {/* Metadata + Live Source Code Tabs */}
            <div className="flex-1 min-h-[200px] flex flex-col gap-2">
              <div className="grid grid-cols-[1fr_68px_68px] gap-2">
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="卡片标题"
                  className="bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-3 py-1.5 text-xs font-semibold text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)]"
                />
                <input
                  type="number"
                  value={defaultW}
                  onChange={(e) => setDefaultW(Number(e.target.value))}
                  title="默认宽度 (px)"
                  className="bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2 py-1.5 text-xs text-center tabular outline-none"
                />
                <input
                  type="number"
                  value={defaultH}
                  onChange={(e) => setDefaultH(Number(e.target.value))}
                  title="默认高度 (px)"
                  className="bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2 py-1.5 text-xs text-center tabular outline-none"
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="flex gap-0.5 bg-[var(--dg-subtle)] p-0.5 rounded-lg">
                  {(["html", "css", "js"] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setCodeTab(t)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-mono uppercase cursor-pointer ${
                        codeTab === t
                          ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] font-bold shadow-xs"
                          : "text-[var(--dg-fg-sec)] hover:text-[var(--dg-fg)]"
                      }`}
                    >
                      <Code2 className="w-3 h-3 inline mr-1" />
                      {t}
                    </button>
                  ))}
                </div>
                <span className="text-[10px] text-[var(--dg-fg-muted)]">
                  SDK: <code className="text-[var(--dg-accent-fg)]">DeskGoat.getTheme / onSystemStats / storage</code>
                </span>
              </div>

              <textarea
                value={codeTab === "html" ? html : codeTab === "css" ? css : js}
                onChange={(e) => {
                  const v = e.target.value;
                  if (codeTab === "html") setHtml(v);
                  else if (codeTab === "css") setCss(v);
                  else setJs(v);
                }}
                spellCheck={false}
                className="flex-1 min-h-[140px] bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-xl p-3 font-mono text-[11.5px] leading-relaxed text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)] resize-none dg-scroll"
              />
            </div>
          </div>

          {/* Column 3: Live Sandboxed Preview Stage */}
          <div className="flex flex-col min-h-0 p-4 gap-3 bg-[var(--dg-subtle)]">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold">
                <Eye className="w-3.5 h-3.5 text-[#34C759]" />
                实时沙盒预览 ({defaultW} × {defaultH})
              </span>
              <span className="text-[10px] text-[#28A745] bg-[#34C759]/12 px-2 py-0.5 rounded-full font-medium">
                Sandboxed Safe
              </span>
            </div>

            <div
              className="flex-1 rounded-[16px] border border-[var(--dg-divider)] flex items-center justify-center p-4 overflow-hidden relative"
              style={{
                background: isDark
                  ? "url('/wallpapers/macos-yosemite.jpg') center / cover"
                  : "url('/wallpapers/macos-yosemite.jpg') center / cover",
              }}
            >
              <div
                className="rounded-[18px] overflow-hidden shadow-2xl border border-white/45 transition-all backdrop-blur-2xl"
                style={{
                  width: Math.min(362, Math.max(220, defaultW)),
                  height: Math.min(330, Math.max(140, defaultH)),
                }}
              >
                <iframe
                  ref={previewRef}
                  title="AI Card Preview"
                  sandbox="allow-scripts"
                  srcDoc={previewSrcDoc}
                  onLoad={pushPreviewStats}
                  style={{ colorScheme: isDark ? "dark" : "light", background: "transparent" }}
                  className="w-full h-full border-0 bg-transparent block"
                />
              </div>
            </div>

            <div className="text-[11px] text-[var(--dg-fg-sec)] leading-relaxed bg-[var(--dg-input-bg)] border border-[var(--dg-divider)] rounded-xl p-2.5">
              {description || "所有卡片放入桌面后均支持自由拖拽、八向缩放与卷起收纳，并自动响应式适配浅色/深空灰。"}
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => handleSave(false)}
                className="flex-1 py-2 rounded-xl bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-xs font-semibold cursor-pointer"
              >
                仅保存
              </button>
              <button
                onClick={() => handleSave(true)}
                className="flex-[1.6] py-2 rounded-xl bg-[var(--dg-accent)] hover:opacity-90 text-xs font-semibold text-white shadow-sm cursor-pointer"
              >
                保存并放到桌面
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
