import React, { useEffect, useState } from "react";
import {
  Box,
  CheckCircle2,
  Cpu,
  FolderKanban,
  FolderPlus,
  GitBranch,
  HardDrive,
  History,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Terminal,
  Trash2,
  Wand2,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { useDeskStore } from "../../store/useDeskStore";
import { api, isTauri } from "../../lib/tauri";
import type {
  AgentActionLog,
  CliAutomationRecipe,
  CliAutomationRunResult,
  CliAutomationStep,
  CliToolCard,
  DevProjectStatus,
  ExternalCliRunResult,
  ExternalCliToolInfo,
  OrganizePreview,
  ToolCliEntry,
} from "../../types";

type HubTab = "projects" | "tools" | "automations" | "organizer" | "ops";

const QUICK_CLI_PROMPTS = [
  "总结这个项目当前分支的开发进度、未提交改动和下一步待办",
  "检查最近几次提交，梳理一份精简的版本更新要点",
  "排查当前工作区是否有遗漏的测试或潜在风险点",
];

export const PicoClawHubModal: React.FC = () => {
  const openModal = useDeskStore((s) => s.openModal);
  const devProjects = useDeskStore((s) => s.devProjects);
  const cliToolCards = useDeskStore((s) => s.cliToolCards);
  const cliAutomations = useDeskStore((s) => s.cliAutomations);
  const addDevProject = useDeskStore((s) => s.addDevProject);
  const deleteDevProject = useDeskStore((s) => s.deleteDevProject);
  const placeCliToolCardOnDesktop = useDeskStore((s) => s.placeCliToolCardOnDesktop);
  const deleteCliToolCard = useDeskStore((s) => s.deleteCliToolCard);
  const generateCliToolCardFromPrompt = useDeskStore((s) => s.generateCliToolCardFromPrompt);
  const saveCliAutomation = useDeskStore((s) => s.saveCliAutomation);
  const deleteCliAutomation = useDeskStore((s) => s.deleteCliAutomation);
  const refreshToolCliWorkspace = useDeskStore((s) => s.refreshToolCliWorkspace);
  const addMemo = useDeskStore((s) => s.addMemo);
  const addTodo = useDeskStore((s) => s.addTodo);
  const setActivePet = useDeskStore((s) => s.setActivePet);
  const showToast = useDeskStore((s) => s.showToast);

  const [tab, setTab] = useState<HubTab>("projects");
  const [statuses, setStatuses] = useState<DevProjectStatus[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [cliTools, setCliTools] = useState<ExternalCliToolInfo[]>([]);
  const [toolClis, setToolClis] = useState<ToolCliEntry[]>([]);
  const [selectedTool, setSelectedTool] = useState<string>("agy");
  const [selectedProjPath, setSelectedProjPath] = useState<string>("");
  const [cliPrompt, setCliPrompt] = useState("");
  const [cliRunning, setCliRunning] = useState(false);
  const [cliOutput, setCliOutput] = useState<ExternalCliRunResult | null>(null);
  const [registeringMcp, setRegisteringMcp] = useState(false);

  // Tool CLI Registry & Card Generator state
  const [cardPrompt, setCardPrompt] = useState("");
  const [genCardBusy, setGenCardBusy] = useState(false);
  const [showAddTool, setShowAddTool] = useState(false);
  const [newToolName, setNewToolName] = useState("");
  const [newToolCmd, setNewToolCmd] = useState("");
  const [newToolDesc, setNewToolDesc] = useState("");
  const [newToolCat, setNewToolCat] = useState("custom");
  const [newToolSafety, setNewToolSafety] = useState<"readonly" | "mutating">("readonly");

  // PicoClaw Automation state
  const [autoRunningId, setAutoRunningId] = useState<string | null>(null);
  const [autoResult, setAutoResult] = useState<CliAutomationRunResult | null>(null);
  const [autoCwd, setAutoCwd] = useState("");
  const [showAddAuto, setShowAddAuto] = useState(false);
  const [newAutoName, setNewAutoName] = useState("");
  const [newAutoDesc, setNewAutoDesc] = useState("");
  const [newAutoSteps, setNewAutoSteps] = useState<CliAutomationStep[]>([
    {
      id: "st-1",
      label: "巡检磁盘空间",
      toolId: "picoclaw:disk_usage",
      args: [],
      cwd: "",
      safety: "readonly",
      continueOnError: true,
    },
  ]);

  // Organizer state
  const [orgDir, setOrgDir] = useState("downloads");
  const [orgStrategy, setOrgStrategy] = useState<"by_type" | "by_date">("by_type");
  const [orgPreview, setOrgPreview] = useState<OrganizePreview | null>(null);
  const [orgBusy, setOrgBusy] = useState(false);

  // Ops & Audit Logs state
  const [logs, setLogs] = useState<AgentActionLog[]>([]);
  const [opsBusy, setOpsBusy] = useState<string | null>(null);

  const refreshAll = async () => {
    if (!isTauri()) return;
    setLoadingProjects(true);
    try {
      const [st, tools, lg, tClis] = await Promise.all([
        api.inspectDevProjects().catch(() => []),
        api.detectExternalCliTools().catch(() => []),
        api.listAgentLogs(25).catch(() => []),
        api.listToolClis().catch(() => []),
      ]);
      await refreshToolCliWorkspace();
      setStatuses(st);
      setCliTools(tools);
      setToolClis(tClis);
      setLogs(lg);
      if (!selectedProjPath && st.length > 0) {
        setSelectedProjPath(st[0].path);
      }
      const firstInstalled = tools.find((t) => t.installed);
      if (firstInstalled && !tools.some((t) => t.id === selectedTool && t.installed)) {
        setSelectedTool(firstInstalled.id);
      }
    } finally {
      setLoadingProjects(false);
    }
  };

  const handleGenerateCliCard = async (overridePrompt?: string) => {
    const q = (overridePrompt ?? cardPrompt).trim();
    if (!q) return;
    setGenCardBusy(true);
    try {
      const card = await generateCliToolCardFromPrompt(q, true);
      if (card) {
        setCardPrompt("");
        showToast(`已生成并放置桌面 CLI 工具卡「${card.title}」`);
      }
    } catch (e) {
      showToast(String(e));
    } finally {
      setGenCardBusy(false);
    }
  };

  const handleRegisterCustomTool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newToolCmd.trim()) return;
    try {
      const id = (newToolName.trim() || newToolCmd.trim())
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-|-$/g, "") || `tool-${Date.now().toString(36)}`;
      await api.upsertCustomToolCli({
        id,
        name: newToolName.trim() || newToolCmd.trim(),
        command: newToolCmd.trim(),
        resolvedPath: "",
        category: newToolCat,
        description: newToolDesc.trim() || `自定义工具 CLI (${newToolCmd.trim()})`,
        installed: false,
        isCustom: true,
        defaultCwd: "",
        safetyLevel: newToolSafety,
        enabled: true,
        createdAt: Math.floor(Date.now() / 1000),
      });
      setNewToolName("");
      setNewToolCmd("");
      setNewToolDesc("");
      setShowAddTool(false);
      await refreshAll();
      showToast("已注册自定义工具 CLI，可直接用于生成卡片或小龙虾自动化");
    } catch (err) {
      showToast(String(err));
    }
  };

  const handleRunAutomation = async (recipeId: string) => {
    setAutoRunningId(recipeId);
    setAutoResult(null);
    try {
      const res = await api.runCliAutomation(recipeId, autoCwd.trim() || selectedProjPath || null);
      setAutoResult(res);
      api.listAgentLogs(25).then(setLogs).catch(() => {});
      await refreshToolCliWorkspace();
      showToast(`小龙虾自动化「${res.recipeName}」${res.allOk ? "执行成功" : "部分步骤异常"}`);
    } catch (e) {
      showToast(String(e));
    } finally {
      setAutoRunningId(null);
    }
  };

  const handleCreateAutomation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAutoName.trim() || newAutoSteps.length === 0) return;
    const recipe: CliAutomationRecipe = {
      id: `auto-${Date.now().toString(36)}`,
      name: newAutoName.trim(),
      description: newAutoDesc.trim() || "用户自定义轻量化小龙虾多步 CLI 自动化流程",
      icon: "🦞",
      defaultCwd: autoCwd.trim(),
      steps: newAutoSteps,
      lastRunAt: null,
      lastStatus: "",
      createdAt: Math.floor(Date.now() / 1000),
    };
    await saveCliAutomation(recipe);
    setNewAutoName("");
    setNewAutoDesc("");
    setShowAddAuto(false);
  };

  useEffect(() => {
    refreshAll();
  }, [devProjects.length]);

  const handleAddProjectFolder = async () => {
    const dir = await api.pickFile({
      title: "选择要追踪的开发项目目录（Git 仓库或工程根目录）",
      directory: true,
    });
    if (!dir) return;
    await addDevProject("", dir, selectedTool);
    setSelectedProjPath(dir);
    setTimeout(refreshAll, 120);
  };

  const handleRunCliPrompt = async (overridePrompt?: string) => {
    const q = (overridePrompt ?? cliPrompt).trim();
    if (!q) return;
    setCliRunning(true);
    setCliOutput(null);
    try {
      const res = await api.runExternalCliPrompt(selectedTool, selectedProjPath, q);
      setCliOutput(res);
      api.listAgentLogs(25).then(setLogs).catch(() => {});
      if (res.exitCode !== 0 && res.stderr) {
        showToast(`CLI 返回退出码 ${res.exitCode}`);
      }
    } catch (e) {
      showToast(String(e));
    } finally {
      setCliRunning(false);
    }
  };

  const handleRegisterAgyMcp = async () => {
    setRegisteringMcp(true);
    try {
      const msg = await api.registerDeskgoatMcpInAgy();
      showToast(msg);
    } catch (e) {
      showToast(String(e));
    } finally {
      setRegisteringMcp(false);
    }
  };

  const handlePreviewOrganize = async (dirOverride?: string, stratOverride?: "by_type" | "by_date") => {
    setOrgBusy(true);
    try {
      const prev = await api.previewOrganizeFolder(
        dirOverride ?? orgDir,
        stratOverride ?? orgStrategy
      );
      setOrgPreview(prev);
      if (prev.totalFiles === 0) {
        showToast("该目录顶层已经很整洁，暂无待归类文件");
      }
    } catch (e) {
      showToast(String(e));
    } finally {
      setOrgBusy(false);
    }
  };

  const handleApplyOrganize = async () => {
    if (!orgPreview || orgPreview.items.length === 0) return;
    setOrgBusy(true);
    try {
      const log = await api.applyOrganizeFolder(orgPreview.targetDir, orgPreview.items);
      showToast(log.detail);
      setOrgPreview(null);
      api.listAgentLogs(25).then(setLogs).catch(() => {});
    } catch (e) {
      showToast(String(e));
    } finally {
      setOrgBusy(false);
    }
  };

  const handleRunOp = async (op: string) => {
    setOpsBusy(op);
    try {
      const log = await api.runProjectOps(op, selectedProjPath || undefined);
      showToast(`${log.summary} 完成`);
      setLogs((prev) => [log, ...prev]);
    } catch (e) {
      showToast(String(e));
    } finally {
      setOpsBusy(null);
    }
  };

  const handleUndoLog = async (logId: string) => {
    try {
      const msg = await api.undoAgentAction(logId);
      showToast(msg);
      api.listAgentLogs(25).then(setLogs).catch(() => {});
    } catch (e) {
      showToast(String(e));
    }
  };

  const activeToolObj = cliTools.find((t) => t.id === selectedTool);

  return (
    <div
      data-testid="picoclaw-hub-modal"
      className="fixed inset-0 z-[1500] flex items-center justify-center bg-black/40 backdrop-blur-md p-4"
      onClick={() => openModal(null)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[920px] h-[82vh] max-h-[690px] rounded-[24px] dg-glass-strong shadow-2xl border border-[var(--dg-border)] flex flex-col overflow-hidden text-[var(--dg-fg)]"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--dg-divider)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#FF5E57] to-[#FF3B30] flex items-center justify-center text-white text-lg shadow-sm shrink-0">
              🦞
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-bold flex items-center gap-2">
                <span>小龙虾 PicoClaw 运维整理 & 合规 CLI 项目中心</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 font-semibold">
                  0 后台配额 · 本地直连
                </span>
              </div>
              <div className="text-[11px] text-[var(--dg-fg-muted)] truncate">
                整合轻量化小龙虾运维引擎 + 官方 Antigravity (agy) / PicoClaw / Claude CLI 合规项目进度调度
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={async () => {
                await setActivePet("pet-pico");
                showToast("已召唤「小龙虾 Pico」桌宠驻守桌面");
              }}
              className="px-2.5 py-1.5 rounded-xl bg-[#FF4D4F]/12 hover:bg-[#FF4D4F] text-[#FF4D4F] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
            >
              召唤小龙虾桌宠
            </button>
            <button
              onClick={() => openModal(null)}
              className="p-1.5 rounded-xl hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-2.5 pb-2 border-b border-[var(--dg-divider)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1 bg-[var(--dg-subtle)] p-1 rounded-xl flex-wrap">
            {(
              [
                ["projects", "项目 & AI 智能体", <GitBranch className="w-3.5 h-3.5" />],
                ["tools", "工具 CLI & 卡片", <Terminal className="w-3.5 h-3.5" />],
                ["automations", "小龙虾自动化流", <Zap className="w-3.5 h-3.5" />],
                ["organizer", "文件自动整理", <FolderKanban className="w-3.5 h-3.5" />],
                ["ops", "运维与审计", <Wrench className="w-3.5 h-3.5" />],
              ] as const
            ).map(([id, label, icon]) => (
              <button
                key={id}
                data-testid={`picoclaw-tab-${id}`}
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded-lg text-[11.5px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  tab === id
                    ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] shadow-xs"
                    : "text-[var(--dg-fg-sec)] hover:text-[var(--dg-fg)]"
                }`}
              >
                {icon}
                {label}
              </button>
            ))}
          </div>

          <button
            onClick={refreshAll}
            className="px-2.5 py-1.5 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] text-[11px] font-medium flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingProjects ? "animate-spin" : ""}`} />
            刷新状态
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto dg-scroll p-5">
          {tab === "projects" && (
            <div className="grid grid-cols-12 gap-4 h-full">
              {/* Left Column: Registered Dev Projects (0-quota local Git status!) */}
              <div className="col-span-5 flex flex-col gap-2.5 min-h-0">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-bold">
                    已追踪开发项目 ({statuses.length})
                  </span>
                  <button
                    data-testid="add-dev-project-btn"
                    onClick={handleAddProjectFolder}
                    className="px-2.5 py-1 rounded-lg bg-[var(--dg-accent)] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer hover:opacity-90"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    登记项目目录
                  </button>
                </div>

                {statuses.length === 0 ? (
                  <div className="rounded-2xl bg-[var(--dg-subtle)] border border-dashed border-[var(--dg-divider)] p-6 text-center flex flex-col items-center gap-2">
                    <GitBranch className="w-7 h-7 text-[var(--dg-fg-muted)]" />
                    <div className="text-[12px] font-semibold">暂未登记开发项目</div>
                    <div className="text-[11px] text-[var(--dg-fg-muted)] leading-relaxed">
                      登记后将纯本地 0 配额展示 Git 分支、未提交文件数、技术栈与最近提交，并支持一键呼叫 Antigravity / PicoClaw CLI 管理进度。
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 overflow-y-auto dg-scroll max-h-[450px] pr-0.5">
                    {statuses.map((st) => {
                      const active = selectedProjPath === st.path;
                      return (
                        <div
                          key={st.id}
                          onClick={() => setSelectedProjPath(st.path)}
                          className={`rounded-2xl p-3 border transition-colors cursor-pointer ${
                            active
                              ? "bg-[var(--dg-accent)]/10 border-[var(--dg-accent)]"
                              : "bg-[var(--dg-subtle)] border-[var(--dg-divider)] hover:bg-[var(--dg-hover)]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="font-bold text-[12.5px] truncate flex items-center gap-1.5">
                              <span>{st.name}</span>
                              {st.versionHint && (
                                <span className="text-[10px] px-1.5 py-0.2 rounded bg-[var(--dg-input-bg)] text-[var(--dg-fg-sec)] font-mono">
                                  {st.versionHint}
                                </span>
                              )}
                            </div>
                            <button
                              title="移除项目追踪（不删磁盘文件）"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteDevProject(st.id);
                              }}
                              className="p-1 rounded hover:bg-rose-500/15 text-[var(--dg-fg-muted)] hover:text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>

                          <div className="mt-1 flex items-center gap-1.5 flex-wrap text-[10.5px]">
                            <span className="px-1.5 py-0.5 rounded bg-[var(--dg-input-bg)] font-mono font-semibold text-[var(--dg-accent)]">
                              {st.branch || "non-git"}
                            </span>
                            {st.dirtyCount > 0 ? (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 font-semibold">
                                {st.dirtyCount} 处未提交
                              </span>
                            ) : st.isGit ? (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 font-semibold">
                                工作区干净
                              </span>
                            ) : null}
                            {st.ahead > 0 && (
                              <span className="text-[10px] text-sky-500 font-mono">↑{st.ahead}</span>
                            )}
                            {st.behind > 0 && (
                              <span className="text-[10px] text-rose-500 font-mono">↓{st.behind}</span>
                            )}
                            {st.techStack.map((ts) => (
                              <span
                                key={ts}
                                className="px-1.5 py-0.2 rounded bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] text-[9.5px]"
                              >
                                {ts}
                              </span>
                            ))}
                          </div>

                          {st.lastCommit && (
                            <div className="mt-1.5 text-[10.5px] text-[var(--dg-fg-sec)] truncate">
                              最近：{st.lastCommit}{" "}
                              {st.lastCommitTime && (
                                <span className="opacity-65">({st.lastCommitTime})</span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Column: Compliant External AI CLI + Official MCP Registration */}
              <div className="col-span-7 flex flex-col gap-3 min-h-0">
                {/* Official Compliance Banner + Tool Selector */}
                <div className="rounded-2xl bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-3 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11.5px] font-bold">
                      <ShieldCheck className="w-4 h-4 text-emerald-500" />
                      <span>官方合规 CLI 引擎接入（绝不抓取 Token / 绝不后台刷接口）</span>
                    </div>
                    <button
                      onClick={handleRegisterAgyMcp}
                      disabled={registeringMcp || !cliTools.some((t) => t.id === "agy" && t.installed)}
                      className="px-2.5 py-1 rounded-lg bg-[#007AFF]/12 hover:bg-[#007AFF] text-[#007AFF] hover:text-white disabled:opacity-45 text-[10.5px] font-semibold transition-colors cursor-pointer shrink-0"
                    >
                      {registeringMcp ? "注册中..." : "一键把 DeskGoat MCP 接入 agy"}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {cliTools.map((t) => (
                      <button
                        key={t.id}
                        data-testid={`cli-tool-${t.id}`}
                        onClick={() => setSelectedTool(t.id)}
                        className={`p-2 rounded-xl border text-left transition-colors cursor-pointer ${
                          selectedTool === t.id
                            ? "border-[var(--dg-accent)] bg-[var(--dg-accent)]/10"
                            : "border-[var(--dg-divider)] bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-bold truncate">{t.id.toUpperCase()}</span>
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              t.installed ? "bg-emerald-500" : "bg-zinc-400/50"
                            }`}
                          />
                        </div>
                        <div className="text-[9.5px] text-[var(--dg-fg-muted)] truncate mt-0.5">
                          {t.installed ? "已官方安装" : "未安装"}
                        </div>
                      </button>
                    ))}
                  </div>

                  {activeToolObj && (
                    <div className="text-[10.5px] text-[var(--dg-fg-sec)] flex items-center justify-between gap-2 bg-[var(--dg-input-bg)] rounded-xl px-2.5 py-1.5">
                      <span className="truncate">{activeToolObj.complianceNote}</span>
                      <button
                        disabled={!activeToolObj.installed}
                        onClick={async () => {
                          try {
                            const msg = await api.launchExternalCliTerminal(
                              activeToolObj.id,
                              selectedProjPath
                            );
                            showToast(msg);
                          } catch (e) {
                            showToast(String(e));
                          }
                        }}
                        className="px-2 py-1 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white disabled:opacity-40 text-[10px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Terminal className="w-3 h-3" />
                        终端交互打开
                      </button>
                    </div>
                  )}
                </div>

                {/* User-Initiated One-Shot Project Progress Prompt Box */}
                <div className="rounded-2xl bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-3 flex flex-col gap-2">
                  <div className="text-[11px] font-semibold text-[var(--dg-fg-sec)] flex items-center justify-between">
                    <span>
                      当前目标目录：
                      <span className="font-mono text-[var(--dg-fg)]">
                        {selectedProjPath || "未选择（可在左侧登记项目目录）"}
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {QUICK_CLI_PROMPTS.map((qp) => (
                      <button
                        key={qp}
                        onClick={() => setCliPrompt(qp)}
                        className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] text-[var(--dg-fg-sec)] cursor-pointer truncate max-w-full"
                      >
                        {qp}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      value={cliPrompt}
                      onChange={(e) => setCliPrompt(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleRunCliPrompt();
                      }}
                      placeholder={`向 ${selectedTool.toUpperCase()} 提问项目进度、代码改动或发布计划（只读安全 plan 模式）...`}
                      className="flex-1 px-3 py-2 rounded-xl bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] text-[11.5px] outline-none focus:border-[var(--dg-accent)]"
                    />
                    <button
                      disabled={cliRunning || !cliPrompt.trim() || !activeToolObj?.installed}
                      onClick={() => handleRunCliPrompt()}
                      className="px-3.5 py-2 rounded-xl bg-[var(--dg-accent)] text-white text-[11.5px] font-semibold flex items-center gap-1.5 disabled:opacity-45 cursor-pointer shrink-0"
                    >
                      {cliRunning ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      提问
                    </button>
                  </div>
                </div>

                {/* CLI Output Box */}
                {cliOutput && (
                  <div className="flex-1 min-h-[140px] rounded-2xl bg-[var(--dg-input-bg)] border border-[var(--dg-divider)] p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2 text-[10.5px]">
                      <span className="font-mono text-[var(--dg-fg-muted)] truncate">
                        {cliOutput.commandPreview} ({cliOutput.elapsedMs}ms · exit {cliOutput.exitCode})
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={async () => {
                            const txt = cliOutput.stdout || cliOutput.stderr;
                            if (txt) await addMemo(`${txt.slice(0, 600)} #项目进度`, "sky");
                          }}
                          className="px-2 py-0.5 rounded-md bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white text-[10px] font-medium flex items-center gap-1 cursor-pointer"
                        >
                          <StickyNote className="w-3 h-3" /> 存随心记
                        </button>
                        <button
                          onClick={async () => {
                            const firstLine = (cliOutput.stdout || "").split("\n").find((l) => l.trim());
                            if (firstLine) await addTodo(firstLine.slice(0, 120), "medium", null, "项目进度");
                          }}
                          className="px-2 py-0.5 rounded-md bg-[var(--dg-subtle)] hover:bg-emerald-500 hover:text-white text-[10px] font-medium flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> 建待办
                        </button>
                      </div>
                    </div>
                    <pre className="flex-1 overflow-y-auto dg-scroll text-[11px] leading-relaxed whitespace-pre-wrap break-words font-mono text-[var(--dg-fg)] max-h-[190px]">
                      {cliOutput.stdout || cliOutput.stderr || "（无文本输出）"}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "organizer" && (
            <div className="flex flex-col gap-4">
              <div className="rounded-2xl bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="text-[12.5px] font-bold flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#FF4D4F]" />
                    <span>小龙虾安全文件整理（先预览 · 再移动 · 随时一键撤销还原）</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        setOrgDir("downloads");
                        handlePreviewOrganize("downloads", orgStrategy);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] text-[11px] font-medium cursor-pointer"
                    >
                      下载目录
                    </button>
                    <button
                      onClick={() => {
                        setOrgDir("documents");
                        handlePreviewOrganize("documents", orgStrategy);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] text-[11px] font-medium cursor-pointer"
                    >
                      文档目录
                    </button>
                    <button
                      onClick={async () => {
                        const d = await api.pickFile({ title: "选择需要整理的文件夹", directory: true });
                        if (d) {
                          setOrgDir(d);
                          handlePreviewOrganize(d, orgStrategy);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] text-[11px] font-medium cursor-pointer"
                    >
                      自选文件夹...
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <input
                    value={orgDir}
                    onChange={(e) => setOrgDir(e.target.value)}
                    placeholder="输入目录路径，或填写 downloads / documents"
                    className="flex-1 min-w-[240px] px-3 py-1.5 rounded-xl bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] text-[11.5px] outline-none"
                  />
                  <select
                    value={orgStrategy}
                    onChange={(e) => setOrgStrategy(e.target.value as "by_type" | "by_date")}
                    className="px-3 py-1.5 rounded-xl bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] text-[11.5px] outline-none"
                  >
                    <option value="by_type">按文件类型智能归类（文档/图片/音视频/压缩包/安装包/代码）</option>
                    <option value="by_date">按修改月份归档（YYYY-MM）</option>
                  </select>
                  <button
                    disabled={orgBusy}
                    onClick={() => handlePreviewOrganize()}
                    className="px-3.5 py-1.5 rounded-xl bg-[var(--dg-accent)] text-white text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {orgBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    预览整理方案
                  </button>
                </div>

                <div className="text-[10.5px] text-[var(--dg-fg-muted)]">
                  安全护栏：自动忽略子文件夹、隐藏文件、快捷方式、正在下载中的临时文件，且严格禁止整理系统根目录与 Git 代码仓库。
                </div>
              </div>

              {orgPreview && (
                <div className="rounded-2xl bg-[var(--dg-subtle)] border border-[var(--dg-accent)]/45 p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[12.5px] font-bold">
                        预览方案：{orgPreview.targetDir}（共 {orgPreview.totalFiles} 个文件，
                        {(orgPreview.totalBytes / 1048576).toFixed(1)} MB）
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {Object.entries(orgPreview.summaryByCategory).map(([cat, cnt]) => (
                          <span
                            key={cat}
                            className="text-[10.5px] px-2 py-0.5 rounded-full bg-[var(--dg-input-bg)] font-semibold"
                          >
                            {cat}：{cnt}
                          </span>
                        ))}
                      </div>
                    </div>
                    {orgPreview.totalFiles > 0 && (
                      <button
                        disabled={orgBusy}
                        onClick={handleApplyOrganize}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-[12px] font-bold flex items-center gap-1.5 shadow-sm cursor-pointer shrink-0"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        确认执行整理
                      </button>
                    )}
                  </div>

                  {orgPreview.items.length > 0 && (
                    <div className="max-h-[240px] overflow-y-auto dg-scroll flex flex-col gap-1 pr-1">
                      {orgPreview.items.slice(0, 80).map((it) => (
                        <div
                          key={it.fromPath}
                          className="px-2.5 py-1.5 rounded-lg bg-[var(--dg-input-bg)] text-[11px] flex items-center justify-between gap-2"
                        >
                          <span className="truncate font-medium">{it.fileName}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--dg-accent)]/12 text-[var(--dg-accent)] font-semibold shrink-0">
                            → {it.category}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === "tools" && (
            <div className="flex flex-col gap-4">
              {/* Conversational AI CLI Tool Card Generator */}
              <div className="rounded-2xl bg-gradient-to-br from-[#007AFF]/10 via-[var(--dg-subtle)] to-[#AF52DE]/10 border border-[var(--dg-accent)]/30 p-3.5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[12.5px] font-bold">
                    <Wand2 className="w-4 h-4 text-[var(--dg-accent)]" />
                    <span>对话生成桌面「CLI 工具快捷卡片」（零额外进程 · 支持离线与大模型）</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--dg-input-bg)] text-[var(--dg-fg-sec)]">
                    已探测 {toolClis.filter((t) => t.installed).length}/{toolClis.length} 个本机工具
                  </span>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleGenerateCliCard();
                  }}
                  className="flex gap-2"
                >
                  <input
                    data-testid="cli-card-prompt-input"
                    value={cardPrompt}
                    onChange={(e) => setCardPrompt(e.target.value)}
                    placeholder="描述你想要的快捷工具卡片，如：Docker 容器日志与重启卡 / FFmpeg 视频压缩转 GIF / cURL 接口速测…"
                    className="flex-1 bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-xl px-3 py-2 text-[12px] text-[var(--dg-fg)] outline-none focus:border-[var(--dg-accent)]"
                  />
                  <button
                    data-testid="cli-card-generate-btn"
                    type="submit"
                    disabled={genCardBusy || !cardPrompt.trim()}
                    className="px-4 py-2 rounded-xl bg-[var(--dg-accent)] hover:opacity-90 text-white text-[11.5px] font-semibold flex items-center gap-1.5 disabled:opacity-45 cursor-pointer shrink-0"
                  >
                    {genCardBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    生成并放到桌面
                  </button>
                </form>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "Docker 容器运维与日志排查卡",
                    "FFmpeg 视频压缩与提取音频卡",
                    "ADB 安卓设备与安装 APK 卡",
                    "cURL 接口状态与延迟速测卡",
                    "全文代码关键词检索卡",
                  ].map((preset) => (
                    <button
                      key={preset}
                      disabled={genCardBusy}
                      onClick={() => handleGenerateCliCard(preset)}
                      className="px-2.5 py-1 rounded-lg bg-[var(--dg-input-bg)] hover:bg-[var(--dg-accent)] hover:text-white border border-[var(--dg-divider)] text-[10.5px] transition-colors cursor-pointer"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Saved & Built-in CLI Tool Cards Gallery */}
              <div className="flex flex-col gap-2">
                <div className="text-[12px] font-bold flex items-center justify-between">
                  <span>我的桌面 CLI 工具卡片库 ({cliToolCards.length})</span>
                  <span className="text-[10.5px] font-normal text-[var(--dg-fg-muted)]">
                    原生 React 毛玻璃直出 · 0 额外 WebView2 进程
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {cliToolCards.map((card: CliToolCard) => (
                    <div
                      key={card.id}
                      data-testid="cli-card-gallery-item"
                      className="rounded-2xl bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-3 flex flex-col gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-bold flex items-center gap-1.5 truncate">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: card.accentColor || "#007AFF" }}
                            />
                            <span className="truncate">{card.title}</span>
                            <span className="text-[9.5px] font-mono px-1.5 py-0.2 rounded bg-[var(--dg-input-bg)] text-[var(--dg-fg-sec)] shrink-0">
                              {card.toolId}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-[var(--dg-fg-muted)] mt-0.5 line-clamp-1">
                            {card.description}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => {
                              placeCliToolCardOnDesktop(card);
                              openModal(null);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[var(--dg-accent)] hover:opacity-90 text-white text-[10.5px] font-semibold cursor-pointer"
                          >
                            放到桌面
                          </button>
                          {!card.id.startsWith("cli-card-git-ops") &&
                            !card.id.startsWith("cli-card-net-port") && (
                              <button
                                title="删除卡片"
                                onClick={() => deleteCliToolCard(card.id)}
                                className="p-1 rounded-lg hover:bg-rose-500/15 text-[var(--dg-fg-muted)] hover:text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {card.actions.map((a) => (
                          <span
                            key={a.id}
                            className="text-[10px] px-2 py-0.5 rounded-md bg-[var(--dg-input-bg)] text-[var(--dg-fg-sec)] border border-[var(--dg-divider)]"
                          >
                            {a.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Extensible Tool CLI Registry (Auto-discovered + Custom) */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-bold">
                    本机工具 CLI 接入注册表 ({toolClis.filter((t) => t.installed).length} 已安装 / 共{" "}
                    {toolClis.length})
                  </span>
                  <button
                    data-testid="add-custom-tool-cli-btn"
                    onClick={() => setShowAddTool((v) => !v)}
                    className="px-2.5 py-1 rounded-lg bg-[var(--dg-accent-soft)] hover:bg-[var(--dg-accent)] text-[var(--dg-accent-fg)] hover:text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {showAddTool ? "收起表单" : "接入自定义工具 CLI"}
                  </button>
                </div>

                {showAddTool && (
                  <form
                    onSubmit={handleRegisterCustomTool}
                    className="rounded-2xl bg-[var(--dg-subtle)] border border-[var(--dg-accent)]/35 p-3 grid grid-cols-2 gap-2.5 text-[11.5px]"
                  >
                    <input
                      value={newToolName}
                      onChange={(e) => setNewToolName(e.target.value)}
                      placeholder="工具名称（如：MySQL CLI / yt-dlp / 内部部署工具）"
                      className="bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2.5 py-1.5 text-[11.5px] outline-none focus:border-[var(--dg-accent)]"
                    />
                    <div className="flex gap-1">
                      <input
                        value={newToolCmd}
                        onChange={(e) => setNewToolCmd(e.target.value)}
                        placeholder="命令名或 .exe/.cmd/.ps1 绝对路径"
                        className="flex-1 bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2.5 py-1.5 text-[11.5px] font-mono outline-none focus:border-[var(--dg-accent)]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const p = await api.pickFile({
                            title: "选择自定义 CLI 可执行文件或脚本",
                            filters: [{ name: "CLI 可执行程序", extensions: ["exe", "cmd", "bat", "ps1"] }],
                          });
                          if (p) setNewToolCmd(p);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-[11px] cursor-pointer shrink-0"
                      >
                        浏览
                      </button>
                    </div>
                    <input
                      value={newToolDesc}
                      onChange={(e) => setNewToolDesc(e.target.value)}
                      placeholder="用途说明（供 AI 桌宠自动理解和生成卡片）"
                      className="bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2.5 py-1.5 text-[11.5px] outline-none focus:border-[var(--dg-accent)]"
                    />
                    <div className="flex items-center gap-2">
                      <select
                        value={newToolCat}
                        onChange={(e) => setNewToolCat(e.target.value)}
                        className="bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2 py-1.5 text-[11px] outline-none"
                      >
                        <option value="custom">自定义工具</option>
                        <option value="dev">开发构建</option>
                        <option value="ops">容器运维</option>
                        <option value="media">音视频</option>
                        <option value="files">文件处理</option>
                        <option value="system">系统工具</option>
                      </select>
                      <select
                        value={newToolSafety}
                        onChange={(e) =>
                          setNewToolSafety(e.target.value as "readonly" | "mutating")
                        }
                        className="bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2 py-1.5 text-[11px] outline-none"
                      >
                        <option value="readonly">只读查询</option>
                        <option value="mutating">修改操作（需确认）</option>
                      </select>
                      <button
                        type="submit"
                        disabled={!newToolCmd.trim()}
                        className="ml-auto px-3 py-1.5 rounded-lg bg-[var(--dg-accent)] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-45"
                      >
                        保存接入
                      </button>
                    </div>
                  </form>
                )}

                <div className="grid grid-cols-3 gap-2">
                  {toolClis.map((t) => (
                    <div
                      key={t.id}
                      className={`p-2.5 rounded-xl border flex flex-col gap-1 ${
                        t.installed
                          ? "bg-[var(--dg-subtle)] border-[var(--dg-divider)]"
                          : "bg-[var(--dg-subtle)]/50 border-[var(--dg-divider)]/60 opacity-65"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11.5px] font-bold truncate flex items-center gap-1">
                          <Box className="w-3 h-3 text-[var(--dg-accent)] shrink-0" />
                          {t.name}
                        </span>
                        <span
                          className={`text-[9.5px] px-1.5 py-0.2 rounded-full font-semibold shrink-0 ${
                            t.installed
                              ? "bg-emerald-500/15 text-emerald-600"
                              : "bg-[var(--dg-input-bg)] text-[var(--dg-fg-muted)]"
                          }`}
                        >
                          {t.installed ? "已就绪" : "未安装"}
                        </span>
                      </div>
                      <div className="text-[10px] text-[var(--dg-fg-muted)] truncate">
                        {t.description}
                      </div>
                      <div className="flex items-center justify-between gap-1 pt-0.5">
                        <span className="text-[9.5px] font-mono text-[var(--dg-fg-sec)] truncate">
                          {t.command}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {t.installed && (
                            <button
                              onClick={() => handleGenerateCliCard(`为 ${t.name} (${t.command}) 生成快捷工具卡片`)}
                              className="text-[10px] px-2 py-0.5 rounded bg-[var(--dg-accent-soft)] hover:bg-[var(--dg-accent)] text-[var(--dg-accent-fg)] hover:text-white font-semibold cursor-pointer transition-colors"
                            >
                              建卡
                            </button>
                          )}
                          {t.isCustom && (
                            <button
                              title="移除自定义工具"
                              onClick={async () => {
                                await api.deleteCustomToolCli(t.id);
                                await refreshAll();
                              }}
                              className="p-0.5 rounded hover:bg-rose-500/15 text-[var(--dg-fg-muted)] hover:text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "automations" && (
            <div className="flex flex-col gap-4">
              <div className="rounded-2xl bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-bold flex items-center gap-1.5">
                    <Cpu className="w-4 h-4 text-[#FF9500]" />
                    <span>轻量化小龙虾多步 CLI 自动化流水线</span>
                  </div>
                  <div className="text-[10.5px] text-[var(--dg-fg-muted)] mt-0.5">
                    串联多个已接入工具 CLI 与小龙虾内置巡检，按步骤自动执行并输出完整日志；也可直接通过桌宠对话或 MCP 触发
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={async () => {
                      const dir = await api.pickFile({
                        title: "选择自动化执行默认工作目录",
                        directory: true,
                      });
                      if (dir) setAutoCwd(dir);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-[10.5px] cursor-pointer max-w-[160px] truncate"
                  >
                    {autoCwd ? `目录: ${autoCwd.split(/[\\/]/).pop()}` : "指定工作目录"}
                  </button>
                  <button
                    data-testid="new-automation-btn"
                    onClick={() => setShowAddAuto((v) => !v)}
                    className="px-3 py-1.5 rounded-lg bg-[var(--dg-accent)] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {showAddAuto ? "取消新建" : "新建自动化流程"}
                  </button>
                </div>
              </div>

              {showAddAuto && (
                <form
                  onSubmit={handleCreateAutomation}
                  className="rounded-2xl bg-[var(--dg-subtle)] border border-[var(--dg-accent)]/35 p-3.5 flex flex-col gap-2.5 text-[11.5px]"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={newAutoName}
                      onChange={(e) => setNewAutoName(e.target.value)}
                      placeholder="流程名称（如：下班前项目构建与提交状态巡检）"
                      className="bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2.5 py-1.5 outline-none focus:border-[var(--dg-accent)]"
                    />
                    <input
                      value={newAutoDesc}
                      onChange={(e) => setNewAutoDesc(e.target.value)}
                      placeholder="流程说明（可选）"
                      className="bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2.5 py-1.5 outline-none focus:border-[var(--dg-accent)]"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {newAutoSteps.map((st, idx) => (
                      <div key={st.id} className="grid grid-cols-[140px_140px_1fr_auto] gap-1.5 items-center">
                        <input
                          value={st.label}
                          onChange={(e) =>
                            setNewAutoSteps((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x))
                            )
                          }
                          placeholder={`步骤 ${idx + 1} 名称`}
                          className="bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2 py-1 text-[11px] outline-none"
                        />
                        <select
                          value={st.toolId}
                          onChange={(e) =>
                            setNewAutoSteps((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, toolId: e.target.value } : x))
                            )
                          }
                          className="bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2 py-1 text-[11px] outline-none"
                        >
                          <option value="picoclaw:disk_usage">小龙虾: 磁盘巡检</option>
                          <option value="picoclaw:port_scan">小龙虾: 端口扫描</option>
                          <option value="picoclaw:clean_temp">小龙虾: 清理缓存</option>
                          {toolClis
                            .filter((t) => t.installed)
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                CLI: {t.id} ({t.name})
                              </option>
                            ))}
                        </select>
                        <input
                          value={st.args.join(" ")}
                          onChange={(e) =>
                            setNewAutoSteps((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? {
                                      ...x,
                                      args: e.target.value
                                        .trim()
                                        .split(/\s+/)
                                        .filter(Boolean),
                                    }
                                  : x
                              )
                            )
                          }
                          placeholder="参数（空格分隔，如 status -sb；小龙虾内置巡检可留空）"
                          className="bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-lg px-2 py-1 text-[11px] font-mono outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setNewAutoSteps((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1 rounded hover:bg-rose-500/15 text-[var(--dg-fg-muted)] hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setNewAutoSteps((prev) => [
                          ...prev,
                          {
                            id: `st-${Date.now()}`,
                            label: `步骤 ${prev.length + 1}`,
                            toolId: "git",
                            args: ["status", "-sb"],
                            cwd: "",
                            safety: "readonly",
                            continueOnError: true,
                          },
                        ])
                      }
                      className="px-2.5 py-1 rounded-lg bg-[var(--dg-input-bg)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-[11px] font-semibold cursor-pointer"
                    >
                      + 添加一步
                    </button>
                    <button
                      type="submit"
                      disabled={!newAutoName.trim() || newAutoSteps.length === 0}
                      className="px-4 py-1.5 rounded-lg bg-[var(--dg-accent)] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-45"
                    >
                      保存自动化流程
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-2 gap-3">
                {cliAutomations.map((rec) => {
                  const busy = autoRunningId === rec.id;
                  return (
                    <div
                      key={rec.id}
                      data-testid="automation-recipe-card"
                      className="rounded-2xl bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-3.5 flex flex-col gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-bold truncate">
                            {rec.icon || "🦞"} {rec.name}
                          </div>
                          <div className="text-[10.5px] text-[var(--dg-fg-muted)] mt-0.5">
                            {rec.description}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            disabled={autoRunningId !== null}
                            onClick={() => handleRunAutomation(rec.id)}
                            className="px-3 py-1 rounded-lg bg-[#FF9500] hover:opacity-90 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            {busy ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Play className="w-3 h-3" />
                            )}
                            执行
                          </button>
                          {!rec.id.startsWith("auto-daily-") &&
                            !rec.id.startsWith("auto-git-") &&
                            !rec.id.startsWith("auto-clean-") && (
                              <button
                                onClick={() => deleteCliAutomation(rec.id)}
                                className="p-1 rounded hover:bg-rose-500/15 text-[var(--dg-fg-muted)] hover:text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                        </div>
                      </div>
                      <div className="flex flex-col gap-1">
                        {rec.steps.map((s, idx) => (
                          <div
                            key={s.id}
                            className="text-[10.5px] px-2 py-1 rounded-lg bg-[var(--dg-input-bg)] flex items-center justify-between gap-2"
                          >
                            <span className="truncate">
                              <b className="text-[var(--dg-accent)] mr-1">{idx + 1}.</b>
                              {s.label}
                            </span>
                            <span className="font-mono text-[9.5px] text-[var(--dg-fg-muted)] shrink-0">
                              {s.toolId} {s.args.join(" ")}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {autoResult && (
                <div className="rounded-2xl bg-[var(--dg-input-bg)] border border-[var(--dg-divider)] p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[12px] font-bold flex items-center gap-2">
                      <CheckCircle2
                        className={`w-4 h-4 ${
                          autoResult.allOk ? "text-emerald-500" : "text-amber-500"
                        }`}
                      />
                      <span>
                        {autoResult.recipeName} · 耗时 {autoResult.totalElapsedMs}ms
                      </span>
                    </div>
                    <button
                      onClick={() =>
                        addMemo(
                          `[小龙虾自动化 · ${autoResult.recipeName}]\n` +
                            autoResult.steps
                              .map((s) => `${s.label}: ${(s.stdout || s.stderr).slice(0, 140)}`)
                              .join("\n") +
                            " #自动化",
                          "emerald"
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <StickyNote className="w-3 h-3 text-[#FF9500]" /> 存入随心记
                    </button>
                  </div>
                  <div className="flex flex-col gap-2">
                    {autoResult.steps.map((sr) => (
                      <div
                        key={sr.stepId}
                        className="rounded-xl bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-2.5"
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold mb-1">
                          <span>
                            [{sr.ok ? "OK" : "ERR"}] {sr.label}
                          </span>
                          <span className="text-[10px] font-mono text-[var(--dg-fg-muted)]">
                            {sr.commandPreview} · {sr.elapsedMs}ms
                          </span>
                        </div>
                        <pre className="m-0 text-[10.5px] font-mono text-[var(--dg-fg-sec)] whitespace-pre-wrap break-words max-h-32 overflow-y-auto dg-scroll">
                          {sr.stdout || sr.stderr || "（完成）"}
                        </pre>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "ops" && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["disk_usage", "本机磁盘空间巡检", "查看各分区剩余空间", <HardDrive className="w-4 h-4 text-sky-500" />],
                    ["port_scan", "常见开发端口扫描", "检查 3000/5173/1420/8080 等占用", <Terminal className="w-4 h-4 text-violet-500" />],
                    ["clean_temp", "安全清理过期缓存", "仅清理 >24h 临时缓存文件", <Sparkles className="w-4 h-4 text-emerald-500" />],
                    ["git_status", "当前项目 Git 状态", "检查选中项目未提交变更", <GitBranch className="w-4 h-4 text-amber-500" />],
                    ["git_log", "当前项目最近提交", "查看选中项目近 8 条 commit", <History className="w-4 h-4 text-indigo-500" />],
                    ["git_pull", "安全快进拉取 (ff-only)", "绝不产生冲突合并提交", <RefreshCw className="w-4 h-4 text-rose-500" />],
                  ] as const
                ).map(([op, title, sub, icon]) => (
                  <button
                    key={op}
                    disabled={opsBusy !== null}
                    onClick={() => handleRunOp(op)}
                    className="p-3 rounded-2xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-left flex items-start gap-2.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <div className="mt-0.5 shrink-0">
                      {opsBusy === op ? <Loader2 className="w-4 h-4 animate-spin" /> : icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12px] font-bold">{title}</div>
                      <div className="text-[10.5px] text-[var(--dg-fg-muted)] mt-0.5">{sub}</div>
                    </div>
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-2">
                <div className="text-[12px] font-bold">小龙虾操作审计与撤销历史 ({logs.length})</div>
                {logs.length === 0 ? (
                  <div className="py-8 text-center text-[11.5px] text-[var(--dg-fg-muted)] rounded-2xl bg-[var(--dg-subtle)]">
                    暂无操作记录，点击上方按钮或让小龙虾桌宠帮你执行运维与整理即可记录。
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {logs.map((lg) => (
                      <div
                        key={lg.id}
                        className="rounded-2xl bg-[var(--dg-subtle)] border border-[var(--dg-divider)] p-3 flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-[var(--dg-input-bg)] font-semibold">
                              {lg.kind}
                            </span>
                            <span className="text-[12px] font-bold truncate">{lg.summary}</span>
                            {lg.status === "undone" && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 font-semibold">
                                已撤销还原
                              </span>
                            )}
                          </div>
                          {lg.canUndo && (
                            <button
                              onClick={() => handleUndoLog(lg.id)}
                              className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500 text-amber-600 hover:text-white text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <RotateCcw className="w-3 h-3" /> 一键撤销还原
                            </button>
                          )}
                        </div>
                        {lg.detail && (
                          <pre className="text-[10.5px] text-[var(--dg-fg-sec)] whitespace-pre-wrap break-words font-mono bg-[var(--dg-input-bg)] rounded-xl p-2 max-h-36 overflow-y-auto dg-scroll">
                            {lg.detail}
                          </pre>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
