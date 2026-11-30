import React, { useState } from "react";
import {
  Check,
  Loader2,
  RotateCcw,
  Settings,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { useDeskStore } from "../../store/useDeskStore";
import {
  AI_PET_PROMPT_IDEAS,
  PET_ACCESSORY_CHIPS,
  PET_ART_STYLES,
} from "../../lib/petPresets";
import { api, isTauri } from "../../lib/tauri";
import type { AiPet, AiPetDraft } from "../../types";

export const PetStudioModal: React.FC = () => {
  const settings = useDeskStore((s) => s.settings);
  const aiPets = useDeskStore((s) => s.aiPets);
  const saveAiPet = useDeskStore((s) => s.saveAiPet);
  const deleteAiPet = useDeskStore((s) => s.deleteAiPet);
  const setActivePet = useDeskStore((s) => s.setActivePet);
  const updateSettings = useDeskStore((s) => s.updateSettings);
  const setPetChatOpen = useDeskStore((s) => s.setPetChatOpen);
  const openModal = useDeskStore((s) => s.openModal);
  const showToast = useDeskStore((s) => s.showToast);

  const [prompt, setPrompt] = useState("");
  const [artStyle, setArtStyle] = useState<string>(PET_ART_STYLES[0].id);
  const [accessories, setAccessories] = useState<string[]>([]);
  const [refineNote, setRefineNote] = useState("");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<AiPetDraft | null>(null);

  const toggleAccessory = (acc: string) => {
    setAccessories((prev) =>
      prev.includes(acc) ? prev.filter((x) => x !== acc) : prev.length < 4 ? [...prev, acc] : prev
    );
  };

  const handleGenerate = async (isRefine = false) => {
    if (!prompt.trim() || generating) return;
    setGenerating(true);
    setError(null);
    try {
      if (!isTauri()) {
        throw new Error("请在桌面客户端中运行以调用 AI 接口生成专属矢量桌宠");
      }
      const res = await api.aiGeneratePet({
        prompt: prompt.trim(),
        artStyle,
        accessories: accessories.length > 0 ? accessories : undefined,
        refineNote: isRefine && refineNote.trim() ? refineNote.trim() : undefined,
        previousSvg: isRefine && draft?.svgMarkup ? draft.svgMarkup : undefined,
      });
      setDraft(res);
      if (isRefine) setRefineNote("");
      showToast(`AI 已为你创作出专属桌宠「${res.name}」！`);
    } catch (e: any) {
      setError(String(e));
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!draft) return;
    const newPet: AiPet = {
      id: `pet-ai-${Date.now().toString(36)}`,
      name: draft.name,
      roleTitle: draft.roleTitle,
      personality: draft.personality,
      systemPrompt: draft.systemPrompt,
      greeting: draft.greeting,
      svgMarkup: draft.svgMarkup,
      accentColor: draft.accentColor,
      isBuiltin: false,
      createdAt: Math.floor(Date.now() / 1000),
    };
    await saveAiPet(newPet, true);
    setDraft(null);
    setPrompt("");
    openModal(null);
    setPetChatOpen(true);
    showToast(`已召唤新桌宠「${newPet.name}」到桌面！`);
  };

  const hasAiKey =
    !!settings.ai.apiKey.trim() ||
    settings.ai.baseUrl.includes("localhost") ||
    settings.ai.baseUrl.includes("127.0.0.1");

  return (
    <div
      onClick={() => openModal(null)}
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/25 backdrop-blur-sm p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[860px] h-[82vh] max-h-[650px] rounded-[20px] dg-glass-strong backdrop-blur-2xl flex flex-col overflow-hidden text-[var(--dg-fg)]"
      >
        {/* Header */}
        <div className="shrink-0 h-14 px-6 border-b border-[var(--dg-divider)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[10px] bg-gradient-to-br from-[#007AFF] to-[#5856D6] flex items-center justify-center shadow-sm">
              <Wand2 className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold tracking-[-0.015em]">
                AI 桌面宠物工坊 · 创造你的专属桌面伙伴
              </h2>
              <p className="text-[11px] text-[var(--dg-fg-muted)]">
                纯矢量零进程架构（0 额外内存），支持一句话让 AI 创作新桌宠形象与人格，点击即对话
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

        <div className="flex-1 overflow-y-auto dg-scroll p-6 grid grid-cols-[1.05fr_1fr] gap-5 text-xs">
          {/* Left: Pet Gallery & Settings */}
          <div className="flex flex-col gap-4">
            <div>
              <div className="text-[12px] font-bold mb-2.5">
                我的桌面宠物 ({aiPets.length})
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {aiPets.map((pet) => {
                  const active = (settings.activePetId || "pet-goaty") === pet.id;
                  return (
                    <div
                      key={pet.id}
                      onClick={() => setActivePet(pet.id)}
                      className={`relative p-3 rounded-[14px] border transition-all cursor-pointer flex flex-col items-center text-center gap-1.5 ${
                        active
                          ? "bg-[var(--dg-accent-soft)] border-[var(--dg-accent)] ring-1 ring-[var(--dg-accent)]"
                          : "bg-[var(--dg-subtle)] border-[var(--dg-divider)] hover:bg-[var(--dg-hover)]"
                      }`}
                    >
                      {!pet.isBuiltin && (
                        <button
                          title="删除自定义桌宠"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteAiPet(pet.id);
                          }}
                          className="absolute top-2 right-2 p-1 rounded-md hover:bg-rose-500/15 text-[var(--dg-fg-muted)] hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                      {active && (
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-[var(--dg-accent)] text-white text-[9.5px] font-bold flex items-center gap-0.5">
                          <Check className="w-2.5 h-2.5" /> 陪伴中
                        </span>
                      )}
                      <div
                        className="w-16 h-16 mt-2"
                        dangerouslySetInnerHTML={{ __html: pet.svgMarkup }}
                      />
                      <div className="font-bold text-[12.5px]">{pet.name}</div>
                      <div className="text-[10.5px] text-[var(--dg-fg-muted)] line-clamp-1">
                        {pet.roleTitle}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Pet Display Controls */}
            <div className="rounded-[14px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-3.5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold">在桌面显示 AI 宠物</span>
                <button
                  type="button"
                  onClick={() => updateSettings({ petEnabled: !(settings.petEnabled ?? true) })}
                  className={`px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    (settings.petEnabled ?? true)
                      ? "bg-[#34C759] text-white"
                      : "bg-[var(--dg-hover)] text-[var(--dg-fg-sec)]"
                  }`}
                >
                  {(settings.petEnabled ?? true) ? "已开启" : "已隐藏"}
                </button>
              </div>
              <label className="flex flex-col gap-1">
                <div className="flex justify-between">
                  <span className="text-[var(--dg-fg-sec)]">桌宠尺寸缩放</span>
                  <span className="tabular font-semibold text-[var(--dg-accent-fg)]">
                    {Math.round((settings.petScale ?? 1.0) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.35}
                  step={0.05}
                  value={settings.petScale ?? 1.0}
                  onChange={(e) => updateSettings({ petScale: Number(e.target.value) })}
                  className="accent-[var(--dg-accent)]"
                />
              </label>
              <button
                onClick={() => {
                  updateSettings({ petX: -1, petY: -1, petEnabled: true });
                  showToast("已将桌宠归位至右下角默认位置");
                }}
                className="w-full py-1.5 rounded-lg bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> 重置桌宠默认位置
              </button>
            </div>
          </div>

          {/* Right: AI Pet Creator */}
          <div className="rounded-[16px] bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="font-bold text-[13px] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--dg-accent)]" /> AI 一句话创造新桌宠
              </div>
              <button
                onClick={() => openModal("settings", null, "ai")}
                className="text-[10.5px] text-[var(--dg-accent)] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Settings className="w-3 h-3" /> {settings.ai.model}
              </button>
            </div>

            {!hasAiKey && (
              <div className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/35 text-[11px] text-[var(--dg-fg)] flex items-center justify-between gap-2">
                <span>尚未配置 AI API Key（本地 Ollama 可免密钥）</span>
                <button
                  onClick={() => openModal("settings", null, "ai")}
                  className="text-[var(--dg-accent-fg)] underline font-semibold shrink-0 cursor-pointer"
                >
                  去配置
                </button>
              </div>
            )}

            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={2}
              placeholder="描述你想创造的桌宠外观、配饰与说话性格，例如：戴圆框眼镜的毒舌程序员橘猫，说话冷幽默但很关心主人..."
              className="w-full bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-xl p-2.5 text-xs text-[var(--dg-fg)] placeholder:text-[var(--dg-fg-muted)] outline-none focus:border-[var(--dg-accent)] resize-none"
            />

            {/* Art Style Selector */}
            <div>
              <div className="text-[10.5px] font-semibold text-[var(--dg-fg-muted)] mb-1.5">
                画风与材质风格
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PET_ART_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setArtStyle(st.id)}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold border transition-colors cursor-pointer ${
                      artStyle === st.id
                        ? "bg-[var(--dg-accent)] text-white border-[var(--dg-accent)]"
                        : "bg-[var(--dg-input-bg)] border-[var(--dg-divider)] text-[var(--dg-fg-sec)] hover:bg-[var(--dg-hover)]"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Accessory Quick-Mix Chips */}
            <div>
              <div className="text-[10.5px] font-semibold text-[var(--dg-fg-muted)] mb-1.5">
                自由叠加配饰元素（最多选 4 项）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PET_ACCESSORY_CHIPS.map((acc) => {
                  const picked = accessories.includes(acc);
                  return (
                    <button
                      key={acc}
                      type="button"
                      onClick={() => toggleAccessory(acc)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors cursor-pointer ${
                        picked
                          ? "bg-[#34C759]/18 border-[#34C759] text-[#248A3D]"
                          : "bg-[var(--dg-input-bg)] border-[var(--dg-divider)] text-[var(--dg-fg-sec)] hover:bg-[var(--dg-hover)]"
                      }`}
                    >
                      {picked ? "✓ " : "+ "}
                      {acc}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {AI_PET_PROMPT_IDEAS.map((idea) => (
                <button
                  key={idea}
                  onClick={() => setPrompt(idea)}
                  className="px-2.5 py-1 rounded-full bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-[10px] text-[var(--dg-fg-sec)] text-left cursor-pointer"
                >
                  {idea}
                </button>
              ))}
            </div>

            <button
              onClick={() => handleGenerate(false)}
              disabled={!prompt.trim() || generating}
              className="w-full py-2.5 rounded-xl bg-[var(--dg-accent)] text-white font-semibold text-xs flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-45 cursor-pointer shadow-sm"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> AI 正在绘制矢量形象与人设...
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" /> AI 立即创造专属桌宠
                </>
              )}
            </button>

            <div className="text-[10.5px] text-[var(--dg-fg-muted)] px-1">
              提示：亦可在 Claude / Antigravity / Cursor 中接入 DeskGoat MCP（<code className="font-mono">deskgoat_create_pet</code>）由外部大模型直接创作并召唤新桌宠！
            </div>

            {error && (
              <div className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-500/25 text-rose-500 text-[11px] break-all">
                {error}
              </div>
            )}

            {draft && (
              <div className="mt-1 p-3.5 rounded-[14px] bg-[var(--dg-input-bg)] border border-[var(--dg-accent)]/40 flex flex-col gap-2.5">
                <div className="flex items-center gap-3">
                  <div
                    className="w-20 h-20 shrink-0 dg-pet-breathe"
                    dangerouslySetInnerHTML={{ __html: draft.svgMarkup }}
                  />
                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <input
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      className="font-bold text-[13.5px] bg-transparent border-b border-[var(--dg-divider)] outline-none"
                    />
                    <input
                      value={draft.roleTitle}
                      onChange={(e) => setDraft({ ...draft, roleTitle: e.target.value })}
                      className="text-[11px] text-[var(--dg-fg-sec)] bg-transparent border-b border-transparent focus:border-[var(--dg-divider)] outline-none"
                    />
                    <div className="text-[10.5px] text-[var(--dg-fg-muted)]">
                      “{draft.greeting}”
                    </div>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={refineNote}
                    onChange={(e) => setRefineNote(e.target.value)}
                    placeholder="想继续微调？如：换一副酷墨镜、配色更清爽..."
                    className="flex-1 bg-[var(--dg-subtle)] border border-[var(--dg-divider)] rounded-lg px-2.5 py-1.5 text-[11px] outline-none focus:border-[var(--dg-accent)]"
                  />
                  <button
                    disabled={generating || !refineNote.trim()}
                    onClick={() => handleGenerate(true)}
                    className="px-3 py-1.5 rounded-lg bg-[var(--dg-accent-soft)] hover:bg-[var(--dg-accent)] text-[var(--dg-accent-fg)] hover:text-white text-[11px] font-semibold disabled:opacity-40 cursor-pointer shrink-0 transition-colors"
                  >
                    AI 微调
                  </button>
                </div>
                <button
                  onClick={handleSaveDraft}
                  className="w-full py-2 rounded-xl bg-[#34C759] hover:opacity-90 text-white font-semibold text-xs cursor-pointer"
                >
                  保存并召唤「{draft.name}」到桌面
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
