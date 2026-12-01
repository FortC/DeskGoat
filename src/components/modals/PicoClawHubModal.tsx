import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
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
  Wrench,
  X,
} from "lucide-react";
import { useDeskStore } from "../../store/useDeskStore";
import { api, isTauri } from "../../lib/tauri";
import type {
  AgentActionLog,
  DevProjectStatus,
  ExternalCliRunResult,
  ExternalCliToolInfo,
  OrganizePreview,
} from "../../types";

type HubTab = "projects" | "organizer" | "ops";

const QUICK_CLI_PROMPTS = [
  "总结这个项目当前分支的开发进度、未提交改动和下一步待办",
  "检查最近几次提交，梳理一份精简的版本更新要点",
  "排查当前工作区是否有遗漏的测试或潜在风险点",
];

export const PicoClawHubModal: React.FC = () => {
  const openModal = useDeskStore((s) => s.openModal);
  const devProjects = useDeskStore((s) => s.devProjects);
  const addDevProject = useDeskStore((s) => s.addDevProject);
  const deleteDevProject = useDeskStore((s) => s.deleteDevProject);
  const addMemo = useDeskStore((s) => s.addMemo);
  const addTodo = useDeskStore((s) => s.addTodo);
  const setActivePet = useDeskStore((s) => s.setActivePet);
  const showToast = useDeskStore((s) => s.showToast);

  const [tab, setTab] = useState<HubTab>("projects");
  const [statuses, setStatuses] = useState<DevProjectStatus[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [cliTools, setCliTools] = useState<ExternalCliToolInfo[]>([]);
  const [selectedTool, setSelectedTool] = useState<string>("agy");
  const [selectedProjPath, setSelectedProjPath] = useState<string>("");
  const [cliPrompt, setCliPrompt] = useState("");
  const [cliRunning, setCliRunning] = useState(false);
  const [cliOutput, setCliOutput] = useState<ExternalCliRunResult | null>(null);
  const [registeringMcp, setRegisteringMcp] = useState(false);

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
      const [st, tools, lg] = await Promise.all([
        api.inspectDevProjects().catch(() => []),
        api.detectExternalCliTools().catch(() => []),
        api.listAgentLogs(25).catch(() => []),
      ]);
      setStatuses(st);
      setCliTools(tools);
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
          <div className="flex items-center gap-1 bg-[var(--dg-subtle)] p-1 rounded-xl">
            {(
              [
                ["projects", "开发项目进度 & 合规 CLI", <GitBranch className="w-3.5 h-3.5" />],
                ["organizer", "日常文件自动整理（可撤销）", <FolderKanban className="w-3.5 h-3.5" />],
                ["ops", "安全运维巡检 & 审计日志", <Wrench className="w-3.5 h-3.5" />],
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
