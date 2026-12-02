import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckSquare,
  Copy,
  EyeOff,
  FolderKanban,
  GitBranch,
  HardDrive,
  Heart,
  Loader2,
  MessageCircle,
  Pin,
  Plus,
  Send,
  Settings,
  Sparkles,
  StickyNote,
  Terminal,
  Trash2,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import { useDeskStore } from "../../store/useDeskStore";
import { BUILTIN_AI_PETS } from "../../lib/petPresets";
import { api, isTauri } from "../../lib/tauri";
import type { DevProjectStatus, PetChatMessage } from "../../types";

interface ParsedAction {
  type: string;
  arg: string;
  label: string;
}

const ACTION_REGEX = /\[\[ACTION:([A-Z_]+)(?::([^\]]+))?\]\]/g;

function parsePetActions(raw: string): { cleanText: string; actions: ParsedAction[] } {
  const actions: ParsedAction[] = [];
  const cleanText = raw
    .replace(ACTION_REGEX, (_match, type: string, arg?: string) => {
      const a = (arg || "").trim();
      let label = type;
      if (type === "ADD_TODO") label = `添加待办：${a}`;
      else if (type === "ADD_MEMO") label = `写入随心记：${a.slice(0, 26)}`;
      else if (type === "GEN_CLI_CARD") label = `生成并放置 CLI 工具卡片：${a.slice(0, 22)}`;
      else if (type === "RUN_AUTOMATION") label = `运行小龙虾自动化：${a || "系统健康巡检"}`;
      else if (type === "OPEN_TOOL_HUB") label = "打开工具 CLI & 自动化控制中心";
      else if (type === "PROJECT_STATUS") label = "巡检开发项目进度";
      else if (type === "ORGANIZE_DOWNLOADS") label = "打开小龙虾文件整理预览";
      else if (type === "RUN_OPS") {
        const ops: Record<string, string> = {
          disk_usage: "巡检磁盘空间",
          port_scan: "扫描开发端口",
          clean_temp: "清理过期缓存",
        };
        label = ops[a] || `执行运维：${a}`;
      } else if (type === "SET_THEME")
        label = a === "macos-dark" ? "切换深空灰外观" : "切换浅色毛玻璃";
      else if (type === "SET_VOLUME") label = `设置音量 ${a}%`;
      else if (type === "ORGANIZE_DESKTOP") label = "一键整理桌面";
      else if (type === "NATIVE_MODE") label = "退回原生 Windows 模式";
      else if (type === "OPEN_PANEL") {
        const names: Record<string, string> = {
          this_pc: "打开此电脑",
          taskmgr: "打开任务管理器",
          settings: "打开 Windows 设置",
          control: "打开控制面板",
          terminal: "打开终端",
          screenshot: "屏幕截图",
          calc: "打开计算器",
          lock: "立即锁屏",
        };
        label = names[a] || `执行 ${a}`;
      }
      actions.push({ type, arg: a, label });
      return "";
    })
    .trim();
  return { cleanText, actions };
}

export const DesktopPetWidget: React.FC = () => {
  const settings = useDeskStore((s) => s.settings);
  const aiPets = useDeskStore((s) => s.aiPets);
  const todos = useDeskStore((s) => s.todos);
  const memos = useDeskStore((s) => s.memos);
  const telemetry = useDeskStore((s) => s.telemetry);
  const mediaPaused = useDeskStore((s) => s.mediaPaused);
  const petChatOpen = useDeskStore((s) => s.petChatOpen);
  const petChatTab = useDeskStore((s) => s.petChatTab);

  const setPetChatOpen = useDeskStore((s) => s.setPetChatOpen);
  const updateSettings = useDeskStore((s) => s.updateSettings);
  const addTodo = useDeskStore((s) => s.addTodo);
  const addMemo = useDeskStore((s) => s.addMemo);
  const updateMemo = useDeskStore((s) => s.updateMemo);
  const deleteMemo = useDeskStore((s) => s.deleteMemo);
  const placeMemoWidgetOnDesktop = useDeskStore((s) => s.placeMemoWidgetOnDesktop);
  const generateCliToolCardFromPrompt = useDeskStore((s) => s.generateCliToolCardFromPrompt);
  const cliAutomations = useDeskStore((s) => s.cliAutomations);
  const autoOrganizeDesktop = useDeskStore((s) => s.autoOrganizeDesktop);
  const openModal = useDeskStore((s) => s.openModal);
  const showToast = useDeskStore((s) => s.showToast);

  const activePet = useMemo(() => {
    const id = settings.activePetId || "pet-goaty";
    return (
      aiPets.find((p) => p.id === id) ||
      BUILTIN_AI_PETS.find((p) => p.id === id) ||
      BUILTIN_AI_PETS[0]
    );
  }, [aiPets, settings.activePetId]);

  const scale = Math.min(1.35, Math.max(0.75, settings.petScale ?? 1.0));
  const petSize = Math.round(86 * scale);

  const computeDefaultPos = () => {
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    return {
      x: Math.max(24, vw - petSize - 28),
      y: Math.max(52, vh - petSize - 94),
    };
  };

  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (
      typeof settings.petX === "number" &&
      settings.petX >= 0 &&
      typeof settings.petY === "number" &&
      settings.petY >= 0
    ) {
      return { x: settings.petX, y: settings.petY };
    }
    return computeDefaultPos();
  });

  useEffect(() => {
    if (
      typeof settings.petX === "number" &&
      settings.petX >= 0 &&
      typeof settings.petY === "number" &&
      settings.petY >= 0
    ) {
      setPos({ x: settings.petX, y: settings.petY });
    } else {
      setPos(computeDefaultPos());
    }
  }, [settings.petX, settings.petY]);

  useEffect(() => {
    const clampToViewport = () => {
      const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
      const vh = typeof window !== "undefined" ? window.innerHeight : 800;
      setPos((prev) => {
        const nx = Math.max(8, Math.min(vw - petSize - 8, prev.x));
        const ny = Math.max(44, Math.min(vh - petSize - 68, prev.y));
        return nx === prev.x && ny === prev.y ? prev : { x: nx, y: ny };
      });
    };
    clampToViewport();
    window.addEventListener("resize", clampToViewport);
    return () => window.removeEventListener("resize", clampToViewport);
  }, [petSize]);

  const [hopping, setHopping] = useState(false);
  const [speechBubble, setSpeechBubble] = useState<string | null>(null);
  const [messages, setMessages] = useState<PetChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamDraft, setStreamDraft] = useState("");
  const [needAiHint, setNeedAiHint] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [executedKeys, setExecutedKeys] = useState<Record<string, boolean>>({});
  const [memoDraft, setMemoDraft] = useState("");
  const [opsResult, setOpsResult] = useState<string>("");
  const [opsBusy, setOpsBusy] = useState(false);
  const [projectStatuses, setProjectStatuses] = useState<DevProjectStatus[]>([]);

  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const activeReqIdRef = useRef<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const bubbleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showBubble = (text: string, ms = 3600) => {
    setSpeechBubble(text);
    if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
    bubbleTimerRef.current = setTimeout(() => setSpeechBubble(null), ms);
  };

  const triggerHop = (text?: string) => {
    setHopping(true);
    setTimeout(() => setHopping(false), 450);
    if (text) showBubble(text);
  };

  // Load persisted messages & project statuses when opening drawer
  useEffect(() => {
    if (!petChatOpen) return;
    if (isTauri()) {
      api
        .listPetMessages(activePet.id)
        .then((list) => setMessages(list))
        .catch(() => {});
      if (petChatTab === "ops") {
        api.inspectDevProjects().then(setProjectStatuses).catch(() => {});
      }
    }
    setTimeout(() => inputRef.current?.focus(), 60);
  }, [petChatOpen, activePet.id, petChatTab]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamDraft, petChatOpen]);

  // Listen to live AI streaming chunks, external CLI/MCP `pet-speak`, and real-time IM message alerts!
  useEffect(() => {
    if (!isTauri()) return;
    const unsubs: (() => void)[] = [];
    const bind = async () => {
      unsubs.push(
        await api.onEvent<{ requestId: string; delta: string }>("ai-pet-stream", (ev) => {
          if (ev.requestId && ev.requestId === activeReqIdRef.current) {
            setStreamDraft((prev) => prev + ev.delta);
          }
        })
      );
      unsubs.push(
        await api.onEvent<{ message: string }>("pet-speak", (ev) => {
          if (!ev?.message) return;
          setHopping(true);
          setTimeout(() => setHopping(false), 550);
          setSpeechBubble(ev.message);
          setTimeout(() => setSpeechBubble((cur) => (cur === ev.message ? null : cur)), 5500);
        })
      );
      unsubs.push(
        await api.onEvent<{ appName: string; unreadCount: number }>("im-new-message", (al) => {
          if (!al?.appName) return;
          const msg =
            al.unreadCount > 0
              ? `${al.appName} 来了 ${al.unreadCount} 条新消息，快看看~`
              : `${al.appName} 收到新消息啦~`;
          setHopping(true);
          setTimeout(() => setHopping(false), 550);
          setSpeechBubble(msg);
          setTimeout(() => setSpeechBubble((cur) => (cur === msg ? null : cur)), 4200);
        })
      );
    };
    bind();
    return () => {
      unsubs.forEach((u) => u());
    };
  }, []);

  if (settings.petEnabled === false) return null;

  const executePetAction = async (act: ParsedAction, key: string) => {
    try {
      if (act.type === "ADD_TODO" && act.arg) {
        await addTodo(act.arg, "medium", null, "桌宠");
        showToast(`桌宠已帮你添加待办：${act.arg}`);
      } else if (act.type === "ADD_MEMO" && act.arg) {
        await addMemo(act.arg, "amber");
      } else if (act.type === "GEN_CLI_CARD" && act.arg) {
        const card = await generateCliToolCardFromPrompt(act.arg, true);
        if (card) {
          showToast(`已生成并放置 CLI 工具卡片「${card.title}」到桌面`);
        }
      } else if (act.type === "RUN_AUTOMATION") {
        if (isTauri()) {
          setOpsBusy(true);
          setPetChatOpen(true, "ops");
          try {
            const res = await api.runCliAutomation(act.arg || "auto-daily-health");
            setOpsResult(
              `🦞 ${res.recipeName} (${res.allOk ? "全部成功" : "部分步骤异常"} · ${res.totalElapsedMs}ms)\n` +
                res.steps
                  .map(
                    (s) =>
                      `• [${s.ok ? "OK" : "ERR"}] ${s.label} (${s.elapsedMs}ms)\n${(
                        s.stdout ||
                        s.stderr ||
                        "完成"
                      ).slice(0, 300)}`
                  )
                  .join("\n\n")
            );
            showToast(`小龙虾自动化「${res.recipeName}」执行完成`);
          } finally {
            setOpsBusy(false);
          }
        }
      } else if (act.type === "OPEN_TOOL_HUB") {
        openModal("picoclaw_hub");
      } else if (act.type === "PROJECT_STATUS") {
        setPetChatOpen(true, "ops");
        if (isTauri()) {
          const st = await api.inspectDevProjects();
          setProjectStatuses(st);
          setOpsResult(
            st.length === 0
              ? "尚未登记开发项目，点击「完整控制台」添加项目目录即可巡检进度。"
              : st
                  .map(
                    (p) =>
                      `• ${p.name} [${p.branch}] ${
                        p.dirtyCount > 0 ? `${p.dirtyCount} 处未提交` : "干净"
                      } · ${p.lastCommit || "无提交"}`
                  )
                  .join("\n")
          );
        }
      } else if (act.type === "ORGANIZE_DOWNLOADS") {
        openModal("picoclaw_hub");
      } else if (act.type === "RUN_OPS" && act.arg) {
        if (isTauri()) {
          const log = await api.runProjectOps(act.arg);
          setOpsResult(`${log.summary}\n${log.detail}`);
          setPetChatOpen(true, "ops");
          showToast(`${log.summary} 完成`);
        }
      } else if (act.type === "SET_THEME") {
        const nextTheme = act.arg === "macos-dark" ? "macos-dark" : "macos-light";
        await updateSettings({ themeStyle: nextTheme });
      } else if (act.type === "SET_VOLUME") {
        const vol = Math.max(0, Math.min(100, Number(act.arg) || 50));
        if (isTauri()) await api.setMasterVolume(vol);
        showToast(`已将系统音量调节至 ${vol}%`);
      } else if (act.type === "ORGANIZE_DESKTOP") {
        await autoOrganizeDesktop();
      } else if (act.type === "NATIVE_MODE") {
        if (isTauri()) await api.enterNativeWindowsMode();
      } else if (act.type === "OPEN_PANEL" && act.arg) {
        if (isTauri()) await api.runPowerAction(act.arg);
      }
      setExecutedKeys((prev) => ({ ...prev, [key]: true }));
    } catch (e: any) {
      showToast(String(e));
    }
  };

  // Smart built-in offline responder so the pet is IMMEDIATELY useful even before an API key is configured!
  const buildLocalSmartReply = (text: string): { reply: string; suggestAiConfig: boolean } => {
    const q = text.trim();
    const low = q.toLowerCase();

    if (
      q.includes("电脑") ||
      q.includes("性能") ||
      q.includes("卡") ||
      low.includes("cpu") ||
      low.includes("ram") ||
      q.includes("内存") ||
      q.includes("电量")
    ) {
      const bat =
        telemetry.batteryPercent !== null && telemetry.batteryPercent !== undefined
          ? `，电量 ${telemetry.batteryPercent}%（${telemetry.onBattery ? "电池供电" : "已接电源"}）`
          : "";
      const verdict =
        telemetry.cpuUsage < 35 && telemetry.memoryPercent < 75
          ? "整体运行很轻快！"
          : "当前负载略高，需要帮你打开任务管理器排查吗？[[ACTION:OPEN_PANEL:taskmgr]]";
      return {
        reply: `当前 CPU 占用 ${Math.round(telemetry.cpuUsage)}%，内存 ${telemetry.memoryUsedGb.toFixed(1)}/${telemetry.memoryTotalGb.toFixed(0)} GB（${Math.round(telemetry.memoryPercent)}%）${bat}，DeskGoat 主内核仅 ${telemetry.appMemoryMb.toFixed(1)} MB。${verdict}`,
        suggestAiConfig: false,
      };
    }

    const memoMatch = q.match(/(?:帮我)?(?:随心记|记一下|记录灵感|备忘)[：:\s]*(.+)/);
    if (memoMatch && memoMatch[1]?.trim()) {
      const content = memoMatch[1].trim();
      return {
        reply: `咔嚓~ 已为你整理好这条随心记，点下方一键落库（支持 #标签 自动分类）！[[ACTION:ADD_MEMO:${content}]]`,
        suggestAiConfig: false,
      };
    }

    if (
      (q.includes("卡片") || q.includes("工具卡") || low.includes("cli")) &&
      (q.includes("生成") ||
        q.includes("做") ||
        q.includes("建") ||
        q.includes("创建") ||
        low.includes("docker") ||
        low.includes("ffmpeg") ||
        low.includes("git") ||
        low.includes("adb") ||
        low.includes("curl") ||
        q.includes("端口") ||
        q.includes("视频") ||
        q.includes("工具"))
    ) {
      return {
        reply: `没问题！我已根据你的需求与本机已接入的工具 CLI 规划好一张桌面交互式「CLI 工具卡片」，点击下方按钮即可一键生成并直接放到桌面使用~ [[ACTION:GEN_CLI_CARD:${q}]]`,
        suggestAiConfig: false,
      };
    }

    if (q.includes("自动化") || (q.includes("小龙虾") && (q.includes("巡检") || q.includes("清理") || q.includes("运行")))) {
      const recipeId = q.includes("清理") || q.includes("瘦身")
        ? "auto-clean-cache"
        : q.includes("git") || q.includes("代码")
        ? "auto-git-review"
        : "auto-daily-health";
      return {
        reply: `小龙虾 PicoClaw 轻量化自动化流水线已就绪！点击下方即可按步骤自动执行并生成完整审计报告。[[ACTION:RUN_AUTOMATION:${recipeId}]]`,
        suggestAiConfig: false,
      };
    }

    if (q.includes("工具箱") || q.includes("工具中心") || q.includes("接入cli")) {
      return {
        reply: "为你打开「工具 CLI & 小龙虾自动化控制中心」，可以注册任意本机 CLI 工具或一键生成桌面工具卡！[[ACTION:OPEN_TOOL_HUB]]",
        suggestAiConfig: false,
      };
    }

    if (q.includes("项目进度") || q.includes("开发进度") || low.includes("git")) {
      return {
        reply: "好咧！小龙虾马上帮你零配额巡检所有已登记项目的 Git 分支与最近提交进度！[[ACTION:PROJECT_STATUS]]",
        suggestAiConfig: false,
      };
    }

    if (q.includes("整理下载") || q.includes("整理文件")) {
      return {
        reply: "小龙虾已就绪！点击下方打开「文件自动整理预览」（先预览再归类，随时可一键撤销还原）。[[ACTION:ORGANIZE_DOWNLOADS]]",
        suggestAiConfig: false,
      };
    }

    if (q.includes("磁盘") || q.includes("硬盘空间")) {
      return {
        reply: "马上巡检本机各磁盘分区空间占用情况！[[ACTION:RUN_OPS:disk_usage]]",
        suggestAiConfig: false,
      };
    }

    if (q.includes("端口")) {
      return {
        reply: "这就扫描常见本地开发端口（3000/5173/1420/8080 等）占用状态！[[ACTION:RUN_OPS:port_scan]]",
        suggestAiConfig: false,
      };
    }

    const todoMatch = q.match(/(?:帮我)?(?:记|添加|新建|加)(?:一个|一条|个|条)?(?:待办|提醒)[：:\s]*(.+)/);
    if (todoMatch && todoMatch[1]?.trim()) {
      const item = todoMatch[1].trim();
      return {
        reply: `收到！已经为你准备好这条待办事项，点击下方按钮即可写入桌面待办组件哦~ [[ACTION:ADD_TODO:${item}]]`,
        suggestAiConfig: false,
      };
    }

    if (q.includes("深色") || q.includes("暗色") || q.includes("深空灰") || q.includes("护眼")) {
      return {
        reply: "好呀，马上为你切换到纯正 macOS 深空灰护眼主题！[[ACTION:SET_THEME:macos-dark]]",
        suggestAiConfig: false,
      };
    }
    if (q.includes("浅色") || q.includes("亮色") || q.includes("白天")) {
      return {
        reply: "没问题，一键切回清爽的 macOS 浅色毛玻璃外观！[[ACTION:SET_THEME:macos-light]]",
        suggestAiConfig: false,
      };
    }

    const volMatch = q.match(/音量[^\d]*(\d{1,3})/);
    if (volMatch) {
      const v = Math.max(0, Math.min(100, Number(volMatch[1])));
      return {
        reply: `好的，马上帮你把 Windows 系统主音量调到 ${v}%！[[ACTION:SET_VOLUME:${v}]]`,
        suggestAiConfig: false,
      };
    }

    if (q.includes("整理桌面") || q.includes("整理图标")) {
      return {
        reply: "马上帮你按应用、文档与工具一键整理桌面格子！[[ACTION:ORGANIZE_DESKTOP]]",
        suggestAiConfig: false,
      };
    }
    if (q.includes("原生") && (q.includes("windows") || q.includes("桌面") || q.includes("托盘") || q.includes("退回"))) {
      return {
        reply: "没问题！点击下方即可丝滑退回原生 Windows 模式（随时单击托盘图标或按 Alt+Shift+W 回来）。[[ACTION:NATIVE_MODE]]",
        suggestAiConfig: false,
      };
    }
    if (q.includes("任务管理器")) {
      return {
        reply: "这就帮你打开 Windows 任务管理器！[[ACTION:OPEN_PANEL:taskmgr]]",
        suggestAiConfig: false,
      };
    }
    if (q.includes("此电脑") || q.includes("我的电脑")) {
      return {
        reply: "马上为你打开「此电脑」！[[ACTION:OPEN_PANEL:this_pc]]",
        suggestAiConfig: false,
      };
    }
    if (q.includes("终端") || low.includes("terminal")) {
      return {
        reply: "这就帮你呼出 Windows Terminal 终端！[[ACTION:OPEN_PANEL:terminal]]",
        suggestAiConfig: false,
      };
    }
    if (q.includes("截图")) {
      return {
        reply: "准备好啦，点击下方立即启动 Windows 屏幕截图！[[ACTION:OPEN_PANEL:screenshot]]",
        suggestAiConfig: false,
      };
    }

    return {
      reply: `我是「${activePet.name}」~ 目前我已内置本地快捷控制（可以让我查电脑性能、记待办、调音量、切深浅色、开终端/任务管理器或退回原生 Windows）。配置你的 DeepSeek / 通义千问 / OpenAI / Ollama 密钥后，我还能陪你自由 AI 深度对话与写代码哦！`,
      suggestAiConfig: true,
    };
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || streaming) return;
    setInput("");
    setNeedAiHint(false);

    const nowSec = Math.floor(Date.now() / 1000);
    const userMsg: PetChatMessage = {
      id: crypto.randomUUID(),
      petId: activePet.id,
      role: "user",
      content: text,
      createdAt: nowSec,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (isTauri()) api.savePetMessage(userMsg).catch(() => {});

    const liveContext = `CPU ${Math.round(telemetry.cpuUsage)}%, 内存 ${telemetry.memoryUsedGb.toFixed(1)}/${telemetry.memoryTotalGb.toFixed(0)}GB (${Math.round(telemetry.memoryPercent)}%), 电量 ${telemetry.batteryPercent ?? "未知"}%, 未完成待办 ${todos.filter((t) => !t.done).length} 项, 当前时间 ${new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}`;

    const reqId = crypto.randomUUID();
    activeReqIdRef.current = reqId;
    setStreaming(true);
    setStreamDraft("");

    try {
      let replyText: string;
      if (!isTauri()) {
        const local = buildLocalSmartReply(text);
        replyText = local.reply;
        setNeedAiHint(local.suggestAiConfig);
      } else {
        try {
          replyText = await api.aiPetChat({
            requestId: reqId,
            pet: activePet,
            history: messages.slice(-10),
            message: text,
            liveContext,
          });
        } catch (err: any) {
          const msg = String(err);
          if (msg.includes("NO_AI_CONFIG")) {
            const local = buildLocalSmartReply(text);
            replyText = local.reply;
            setNeedAiHint(local.suggestAiConfig);
          } else {
            replyText = `连接大模型时遇到小状况：${msg}`;
          }
        }
      }

      const aiMsg: PetChatMessage = {
        id: crypto.randomUUID(),
        petId: activePet.id,
        role: "assistant",
        content: replyText.trim() || "我在听呢~",
        createdAt: Math.floor(Date.now() / 1000),
      };
      setMessages((prev) => [...prev, aiMsg]);
      if (isTauri()) api.savePetMessage(aiMsg).catch(() => {});
      triggerHop();
    } finally {
      activeReqIdRef.current = null;
      setStreaming(false);
      setStreamDraft("");
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      d.moved = true;
    }
    if (!d.moved) return;
    const maxX = Math.max(20, window.innerWidth - petSize - 12);
    const maxY = Math.max(48, window.innerHeight - petSize - 18);
    setPos({
      x: Math.max(12, Math.min(maxX, Math.round(d.origX + dx))),
      y: Math.max(44, Math.min(maxY, Math.round(d.origY + dy))),
    });
  };

  const handlePointerUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    if (d.moved) {
      updateSettings({ petX: pos.x, petY: pos.y });
    } else {
      triggerHop();
      setPetChatOpen(!petChatOpen);
    }
  };

  // Smart drawer positioning so the AI chat panel never overflows screen edges
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const chatW = 356;
  const chatH = 444;
  const chatLeft =
    pos.x + petSize / 2 > vw / 2
      ? Math.max(16, pos.x - chatW - 14)
      : Math.min(vw - chatW - 16, pos.x + petSize + 14);
  const chatTop = Math.max(46, Math.min(vh - chatH - 20, pos.y + petSize - chatH + 12));

  return (
    <>
      {/* Draggable Zero-Process Retina SVG Desktop Pet */}
      <div
        data-testid="desktop-pet"
        style={{
          position: "fixed",
          left: pos.x,
          top: pos.y,
          width: petSize,
          height: petSize,
          zIndex: 820,
        }}
        className={`group select-none ${mediaPaused ? "dg-pet-paused" : ""}`}
      >
        {/* Subtle Hover Quick Toolbar */}
        <div className="absolute -top-9 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex items-center gap-0.5 px-1.5 py-1 rounded-full dg-pill-glass shadow-lg whitespace-nowrap pointer-events-auto">
          <button
            data-testid="pet-chat-btn"
            title="AI 对话 (Alt+P)"
            onClick={(e) => {
              e.stopPropagation();
              setPetChatOpen(!petChatOpen);
            }}
            className="w-6 h-6 rounded-full hover:bg-[var(--dg-accent)] hover:text-white flex items-center justify-center text-[var(--dg-fg)] cursor-pointer transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5" />
          </button>
          <button
            title="摸摸头"
            onClick={(e) => {
              e.stopPropagation();
              const lines = [
                activePet.greeting,
                `当前 CPU ${Math.round(telemetry.cpuUsage)}%，电脑状态稳稳哒~`,
                `还有 ${todos.filter((t) => !t.done).length} 条待办等着你，加油哦！`,
                "按 Alt+P 随时在任何软件里召唤我聊天！",
              ];
              triggerHop(lines[Math.floor(Math.random() * lines.length)]);
            }}
            className="w-6 h-6 rounded-full hover:bg-rose-500 hover:text-white flex items-center justify-center text-rose-500 cursor-pointer transition-colors"
          >
            <Heart className="w-3.5 h-3.5" />
          </button>
          <button
            data-testid="pet-studio-btn"
            title="AI 创造新桌宠 / 切换形象"
            onClick={(e) => {
              e.stopPropagation();
              openModal("pet_studio");
            }}
            className="w-6 h-6 rounded-full hover:bg-[var(--dg-accent)] hover:text-white flex items-center justify-center text-[var(--dg-accent)] cursor-pointer transition-colors"
          >
            <Wand2 className="w-3.5 h-3.5" />
          </button>
          <button
            title="暂时隐藏桌宠"
            onClick={(e) => {
              e.stopPropagation();
              setPetChatOpen(false);
              updateSettings({ petEnabled: false });
              showToast("桌宠已隐藏，可在顶部「DeskGoat」菜单或设置中随时唤回");
            }}
            className="w-6 h-6 rounded-full hover:bg-[var(--dg-hover)] flex items-center justify-center text-[var(--dg-fg-muted)] cursor-pointer"
          >
            <EyeOff className="w-3 h-3" />
          </button>
        </div>

        {/* Transient Companion Speech Bubble */}
        {speechBubble && !petChatOpen && (
          <div className="absolute -top-12 right-0 max-w-[230px] px-3 py-1.5 rounded-2xl dg-glass-strong text-[11px] font-medium text-[var(--dg-fg)] shadow-xl pointer-events-none leading-snug">
            {speechBubble}
          </div>
        )}

        {/* Interactive Animated Pet Body */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          title={`${activePet.name}（单击开启 AI 对话 · 拖动自由摆放）`}
          className={`w-full h-full cursor-grab active:cursor-grabbing ${
            hopping ? "dg-pet-hopping" : "dg-pet-breathe"
          }`}
          dangerouslySetInnerHTML={{ __html: activePet.svgMarkup }}
        />

        {/* Subtle Name Tag on Hover */}
        <div className="absolute -bottom-3.5 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity px-2 py-0.5 rounded-full dg-pill-glass text-[9.5px] font-semibold text-[var(--dg-fg)] whitespace-nowrap pointer-events-none">
          {activePet.name}
        </div>
      </div>

      {/* macOS Frosted Glass AI Pet Chat Drawer */}
      {petChatOpen && (
        <div
          data-testid="pet-chat-drawer"
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "fixed",
            left: chatLeft,
            top: chatTop,
            width: chatW,
            height: chatH,
            zIndex: 1350,
          }}
          className="rounded-[20px] dg-glass-strong backdrop-blur-2xl flex flex-col overflow-hidden text-[var(--dg-fg)] shadow-2xl"
        >
          {/* Chat Header */}
          <div className="shrink-0 px-3.5 py-2.5 border-b border-[var(--dg-divider)] bg-[var(--dg-subtle)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="w-8 h-8 rounded-full bg-[var(--dg-input-bg)] border border-[var(--dg-divider)] p-0.5 shrink-0"
                dangerouslySetInnerHTML={{ __html: activePet.svgMarkup }}
              />
              <div className="min-w-0">
                <div className="text-[12.5px] font-bold truncate flex items-center gap-1.5">
                  {activePet.name}
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: activePet.accentColor || "#34C759" }}
                  />
                </div>
                <div className="text-[10px] text-[var(--dg-fg-muted)] truncate">
                  {activePet.roleTitle} · AI 桌面伙伴
                </div>
              </div>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                title="AI 创造新桌宠 / 切换角色"
                onClick={() => openModal("pet_studio")}
                className="px-2 py-1 rounded-lg bg-[var(--dg-accent-soft)] hover:bg-[var(--dg-accent)] text-[var(--dg-accent-fg)] hover:text-white text-[10.5px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3 h-3" /> 造宠
              </button>
              <button
                title="清空对话记录"
                onClick={async () => {
                  setMessages([]);
                  if (isTauri()) await api.clearPetMessages(activePet.id).catch(() => {});
                  showToast("已清空当前桌宠对话记录");
                }}
                className="w-6.5 h-6.5 rounded-lg hover:bg-[var(--dg-hover)] flex items-center justify-center text-[var(--dg-fg-muted)] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                title="收起对话"
                onClick={() => setPetChatOpen(false)}
                className="w-6.5 h-6.5 rounded-lg hover:bg-[var(--dg-hover)] flex items-center justify-center text-[var(--dg-fg-sec)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 3-Mode Integrated Switcher: AI Chat | PicoClaw Ops | Quick Memo */}
          <div className="shrink-0 px-3 py-1.5 border-b border-[var(--dg-divider)] bg-[var(--dg-input-bg)]/50 flex items-center gap-1">
            {(
              [
                ["chat", "💬 AI 对话"],
                ["ops", "🦞 小龙虾运维"],
                ["memo", `📝 随心记 (${memos.length})`],
              ] as const
            ).map(([t, label]) => (
              <button
                key={t}
                data-testid={`pet-tab-${t}`}
                onClick={() => setPetChatOpen(true, t)}
                className={`flex-1 py-1 rounded-lg text-[10.5px] font-semibold transition-colors cursor-pointer ${
                  petChatTab === t
                    ? "bg-[var(--dg-active-pill-bg)] text-[var(--dg-active-pill-fg)] shadow-xs"
                    : "text-[var(--dg-fg-sec)] hover:bg-[var(--dg-hover)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {petChatTab === "ops" ? (
            <div className="flex-1 overflow-y-auto dg-scroll p-3 flex flex-col gap-2.5 text-[11.5px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[12px]">🦞 小龙虾 PicoClaw 快捷运维</span>
                <button
                  onClick={() => openModal("picoclaw_hub")}
                  className="px-2 py-1 rounded-lg bg-[#FF4D4F]/12 hover:bg-[#FF4D4F] text-[#FF4D4F] hover:text-white text-[10px] font-semibold transition-colors cursor-pointer"
                >
                  打开完整控制台
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  disabled={opsBusy}
                  onClick={async () => {
                    setOpsBusy(true);
                    try {
                      const st = await api.inspectDevProjects();
                      setProjectStatuses(st);
                      setOpsResult(
                        st.length === 0
                          ? "暂未登记项目，点右上角「打开完整控制台」添加项目目录即可实时追踪 Git 进度。"
                          : st
                              .map(
                                (p) =>
                                  `• ${p.name} [${p.branch}] ${
                                    p.dirtyCount > 0 ? `${p.dirtyCount}未提交` : "干净"
                                  }\n  ${p.lastCommit || ""}`
                              )
                              .join("\n")
                      );
                    } finally {
                      setOpsBusy(false);
                    }
                  }}
                  className="p-2 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-left flex items-center gap-2 cursor-pointer"
                >
                  <GitBranch className="w-3.5 h-3.5 text-[var(--dg-accent)] shrink-0" />
                  <span className="font-semibold text-[11px]">巡检项目进度</span>
                </button>
                <button
                  onClick={() => openModal("picoclaw_hub")}
                  className="p-2 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-left flex items-center gap-2 cursor-pointer"
                >
                  <FolderKanban className="w-3.5 h-3.5 text-[#FF4D4F] shrink-0" />
                  <span className="font-semibold text-[11px]">整理日常文件</span>
                </button>
                <button
                  disabled={opsBusy}
                  onClick={async () => {
                    setOpsBusy(true);
                    try {
                      const log = await api.runProjectOps("disk_usage");
                      setOpsResult(`${log.summary}\n${log.detail}`);
                    } finally {
                      setOpsBusy(false);
                    }
                  }}
                  className="p-2 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-left flex items-center gap-2 cursor-pointer"
                >
                  <HardDrive className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  <span className="font-semibold text-[11px]">磁盘空间巡检</span>
                </button>
                <button
                  disabled={opsBusy}
                  onClick={async () => {
                    setOpsBusy(true);
                    try {
                      const log = await api.runProjectOps("port_scan");
                      setOpsResult(`${log.summary}\n${log.detail}`);
                    } finally {
                      setOpsBusy(false);
                    }
                  }}
                  className="p-2 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] text-left flex items-center gap-2 cursor-pointer"
                >
                  <Terminal className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                  <span className="font-semibold text-[11px]">扫描开发端口</span>
                </button>
              </div>

              {opsBusy && (
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--dg-fg-muted)] px-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> 小龙虾正在执行安全巡检...
                </div>
              )}

              {projectStatuses.length > 0 && (
                <div className="flex flex-col gap-1">
                  <div className="text-[10px] font-semibold text-[var(--dg-fg-muted)]">
                    已登记项目 ({projectStatuses.length}) · 点击用 agy 终端打开
                  </div>
                  {projectStatuses.slice(0, 4).map((ps) => (
                    <button
                      key={ps.id}
                      onClick={() =>
                        api
                          .launchExternalCliTerminal(ps.cliTool || "agy", ps.path)
                          .then(showToast)
                          .catch((e) => showToast(String(e)))
                      }
                      className="px-2.5 py-1.5 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[11px] truncate">{ps.name}</div>
                        <div className="text-[9.5px] text-[var(--dg-fg-muted)] truncate">
                          {ps.branch} · {ps.dirtyCount > 0 ? `${ps.dirtyCount} 处待提交` : "干净"}
                        </div>
                      </div>
                      <Terminal className="w-3.5 h-3.5 text-[var(--dg-accent)] shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {cliAutomations.length > 0 && (
                <div className="flex flex-col gap-1">
                  <div className="text-[10px] font-semibold text-[var(--dg-fg-muted)]">
                    小龙虾多步自动化 ({cliAutomations.length})
                  </div>
                  {cliAutomations.slice(0, 3).map((rec) => (
                    <button
                      key={rec.id}
                      disabled={opsBusy}
                      onClick={async () => {
                        setOpsBusy(true);
                        try {
                          const res = await api.runCliAutomation(rec.id);
                          setOpsResult(
                            `${rec.icon || "🦞"} ${res.recipeName} (${res.allOk ? "OK" : "部分异常"} · ${res.totalElapsedMs}ms)\n` +
                              res.steps
                                .map((s) => `[${s.ok ? "OK" : "ERR"}] ${s.label}: ${(s.stdout || s.stderr || "完成").split("\n")[0]}`)
                                .join("\n")
                          );
                          showToast(`自动化「${res.recipeName}」完成`);
                        } catch (e) {
                          showToast(String(e));
                        } finally {
                          setOpsBusy(false);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-[var(--dg-subtle)] hover:bg-[var(--dg-hover)] border border-[var(--dg-divider)] flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-50"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[11px] truncate">
                          {rec.icon || "🦞"} {rec.name}
                        </div>
                        <div className="text-[9.5px] text-[var(--dg-fg-muted)] truncate">
                          {rec.steps.length} 个步骤 · 一键自动执行
                        </div>
                      </div>
                      <Zap className="w-3.5 h-3.5 text-[#FF9500] shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {opsResult && (
                <pre className="rounded-xl bg-[var(--dg-input-bg)] border border-[var(--dg-divider)] p-2.5 text-[10.5px] font-mono whitespace-pre-wrap break-words text-[var(--dg-fg-sec)] max-h-40 overflow-y-auto dg-scroll">
                  {opsResult}
                </pre>
              )}
            </div>
          ) : petChatTab === "memo" ? (
            <div className="flex-1 flex flex-col min-h-0 p-3 gap-2 text-[11.5px]">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[12px] flex items-center gap-1.5">
                  <StickyNote className="w-3.5 h-3.5 text-[#FF9500]" />
                  随心记 (Alt+M)
                </span>
                <button
                  onClick={() => placeMemoWidgetOnDesktop()}
                  className="px-2 py-0.5 rounded-lg bg-[#FF9500]/15 hover:bg-[#FF9500] text-[#FF9500] hover:text-white text-[10px] font-semibold transition-colors cursor-pointer"
                >
                  贴到桌面
                </button>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!memoDraft.trim()) return;
                  await addMemo(memoDraft, "amber");
                  setMemoDraft("");
                }}
                className="flex gap-1.5 shrink-0"
              >
                <input
                  value={memoDraft}
                  onChange={(e) => setMemoDraft(e.target.value)}
                  placeholder="闪念灵感、命令或会议要点… 支持 #标签"
                  className="flex-1 px-2.5 py-1.5 rounded-xl bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] text-[11.5px] outline-none focus:border-[var(--dg-accent)]"
                />
                <button
                  type="submit"
                  disabled={!memoDraft.trim()}
                  className="px-2.5 py-1.5 rounded-xl bg-[#FF9500] text-white font-semibold disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </form>
              <div className="flex-1 overflow-y-auto dg-scroll flex flex-col gap-1.5 pr-0.5">
                {memos.length === 0 ? (
                  <div className="my-auto text-center text-[11px] text-[var(--dg-fg-muted)] py-6">
                    还没有随心记，随时按 Alt+M 记下一闪而过的想法~
                  </div>
                ) : (
                  memos.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl bg-[var(--dg-subtle)] border border-[var(--dg-divider)] px-2.5 py-2 flex flex-col gap-1"
                    >
                      <div className="text-[11.5px] whitespace-pre-wrap break-words leading-snug">
                        {m.content}
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex gap-1 flex-wrap">
                          {(m.tags || []).map((tg) => (
                            <span
                              key={tg}
                              className="text-[9.5px] px-1.5 rounded bg-[var(--dg-input-bg)] text-[var(--dg-fg-sec)]"
                            >
                              #{tg}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            title="置顶"
                            onClick={() => updateMemo(m.id, { pinned: !m.pinned })}
                            className={`p-1 rounded hover:bg-[var(--dg-hover)] cursor-pointer ${
                              m.pinned ? "text-amber-500" : "text-[var(--dg-fg-muted)]"
                            }`}
                          >
                            <Pin className="w-3 h-3" />
                          </button>
                          <button
                            title="转为桌面待办"
                            onClick={() => addTodo(m.content.replace(/#\S+/g, "").trim() || m.content, "medium", null, "随心记")}
                            className="p-1 rounded hover:bg-[var(--dg-hover)] text-[var(--dg-fg-muted)] hover:text-emerald-500 cursor-pointer"
                          >
                            <CheckSquare className="w-3 h-3" />
                          </button>
                          <button
                            title="删除"
                            onClick={() => deleteMemo(m.id)}
                            className="p-1 rounded hover:bg-rose-500/15 text-[var(--dg-fg-muted)] hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
          <>
          {/* Message Stream */}
          <div className="flex-1 overflow-y-auto dg-scroll p-3 flex flex-col gap-2.5 text-[12px]">
            {messages.length === 0 && !streaming && (
              <div className="my-auto flex flex-col items-center text-center gap-2.5 px-3">
                <div
                  className="w-16 h-16"
                  dangerouslySetInnerHTML={{ __html: activePet.svgMarkup }}
                />
                <div className="text-[12.5px] font-semibold text-[var(--dg-fg)]">
                  {activePet.greeting}
                </div>
                <div className="text-[10.5px] text-[var(--dg-fg-muted)] leading-relaxed">
                  可直接问我代码、查电脑状态、记待办、切主题、调音量或打开系统工具
                </div>
                <div className="flex flex-wrap justify-center gap-1.5 mt-1">
                  {[
                    "生成 Docker 容器运维卡片",
                    "生成 FFmpeg 视频压缩卡片",
                    "运行小龙虾每日系统健康巡检",
                    "我电脑现在卡不卡？",
                    "帮我记一条待办：整理本周工作总结",
                  ].map((chip) => (
                    <button
                      key={chip}
                      onClick={() => handleSend(chip)}
                      className="px-2.5 py-1 rounded-full bg-[var(--dg-subtle)] hover:bg-[var(--dg-accent)] hover:text-white border border-[var(--dg-divider)] text-[10.5px] font-medium transition-colors cursor-pointer"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => {
              const isUser = m.role === "user";
              const { cleanText, actions } = isUser
                ? { cleanText: m.content, actions: [] }
                : parsePetActions(m.content);
              return (
                <div
                  key={m.id}
                  className={`flex flex-col gap-1 ${isUser ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[88%] px-3 py-2 rounded-[14px] leading-relaxed whitespace-pre-wrap break-words select-text ${
                      isUser
                        ? "bg-[var(--dg-accent)] text-white rounded-br-sm"
                        : "bg-[var(--dg-subtle)] border border-[var(--dg-divider)] text-[var(--dg-fg)] rounded-bl-sm"
                    }`}
                  >
                    {cleanText}
                  </div>
                  {!isUser && actions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-0.5">
                      {actions.map((act, idx) => {
                        const key = `${m.id}-${idx}`;
                        const done = !!executedKeys[key];
                        return (
                          <button
                            key={key}
                            onClick={() => executePetAction(act, key)}
                            className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                              done
                                ? "bg-[#34C759]/18 text-[#248A3D]"
                                : "bg-[var(--dg-accent-soft)] hover:bg-[var(--dg-accent)] text-[var(--dg-accent-fg)] hover:text-white"
                            }`}
                          >
                            {done ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Zap className="w-3 h-3" />
                            )}
                            {done ? `已执行：${act.label}` : act.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {!isUser && (
                    <button
                      onClick={() => {
                        if (isTauri()) api.copyClipboardText(cleanText).catch(() => {});
                        else navigator.clipboard?.writeText(cleanText).catch(() => {});
                        setCopiedMsgId(m.id);
                        setTimeout(() => setCopiedMsgId(null), 1500);
                      }}
                      className="text-[10px] text-[var(--dg-fg-muted)] hover:text-[var(--dg-fg)] flex items-center gap-1 px-1 cursor-pointer"
                    >
                      {copiedMsgId === m.id ? (
                        <>
                          <Check className="w-2.5 h-2.5 text-[#34C759]" /> 已复制
                        </>
                      ) : (
                        <>
                          <Copy className="w-2.5 h-2.5" /> 复制
                        </>
                      )}
                    </button>
                  )}
                </div>
              );
            })}

            {streaming && (
              <div className="flex items-start">
                <div className="max-w-[88%] px-3 py-2 rounded-[14px] rounded-bl-sm bg-[var(--dg-subtle)] border border-[var(--dg-divider)] text-[var(--dg-fg)] leading-relaxed whitespace-pre-wrap break-words">
                  {streamDraft
                    ? parsePetActions(streamDraft).cleanText
                    : `${activePet.name} 正在思考...`}
                </div>
              </div>
            )}

            {needAiHint && (
              <button
                onClick={() => openModal("settings", null, "ai")}
                className="self-start px-3 py-1.5 rounded-xl bg-[var(--dg-accent-soft)] hover:bg-[var(--dg-accent)] text-[var(--dg-accent-fg)] hover:text-white text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" /> 配置 AI 模型接口（DeepSeek / 通义 / Ollama）
              </button>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Persistent 1-Click Usability Quick Bar above Chat Input */}
          <div className="shrink-0 px-2.5 py-1.5 border-t border-[var(--dg-divider)] bg-[var(--dg-subtle)]/70 flex items-center gap-1 overflow-x-auto dg-dock-scroll">
            <button
              type="button"
              onClick={() => {
                setInput("生成 CLI 工具卡片：");
                setTimeout(() => inputRef.current?.focus(), 10);
              }}
              className="px-2 py-0.5 rounded-full bg-[var(--dg-input-bg)] hover:bg-[#5856D6] hover:text-white border border-[var(--dg-divider)] text-[10px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0"
            >
              🛠️ 建 CLI 卡
            </button>
            <button
              type="button"
              onClick={() => setPetChatOpen(true, "ops")}
              className="px-2 py-0.5 rounded-full bg-[var(--dg-input-bg)] hover:bg-[#FF4D4F] hover:text-white border border-[var(--dg-divider)] text-[10px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0"
            >
              🦞 自动化
            </button>
            <button
              type="button"
              onClick={() => setPetChatOpen(true, "memo")}
              className="px-2 py-0.5 rounded-full bg-[var(--dg-input-bg)] hover:bg-[#FF9500] hover:text-white border border-[var(--dg-divider)] text-[10px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0"
            >
              📝 随心记
            </button>
            <button
              type="button"
              onClick={() => autoOrganizeDesktop()}
              className="px-2 py-0.5 rounded-full bg-[var(--dg-input-bg)] hover:bg-[#34C759] hover:text-white border border-[var(--dg-divider)] text-[10px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0"
            >
              🧹 整理桌面
            </button>
            <button
              type="button"
              onClick={() => openModal("picoclaw_hub")}
              className="px-2 py-0.5 rounded-full bg-[var(--dg-input-bg)] hover:bg-[var(--dg-accent)] hover:text-white border border-[var(--dg-divider)] text-[10px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0"
            >
              ⚙️ 工具中心
            </button>
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="shrink-0 p-2.5 border-t border-[var(--dg-divider)] bg-[var(--dg-subtle)] flex items-center gap-2"
          >
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={streaming}
              placeholder={`和 ${activePet.name} 聊聊或下达桌面指令...`}
              className="flex-1 bg-[var(--dg-input-bg)] border border-[var(--dg-input-border)] rounded-xl px-3 py-1.5 text-xs text-[var(--dg-fg)] placeholder:text-[var(--dg-fg-muted)] outline-none focus:border-[var(--dg-accent)]"
            />
            <button
              type="submit"
              disabled={!input.trim() || streaming}
              className="w-8 h-8 rounded-xl bg-[var(--dg-accent)] text-white flex items-center justify-center hover:opacity-90 disabled:opacity-40 shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
          </>
          )}
        </div>
      )}
    </>
  );
};
