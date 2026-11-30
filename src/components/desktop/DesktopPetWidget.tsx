import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  EyeOff,
  Heart,
  MessageCircle,
  Send,
  Settings,
  Sparkles,
  Trash2,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import { useDeskStore } from "../../store/useDeskStore";
import { BUILTIN_AI_PETS } from "../../lib/petPresets";
import { api, isTauri } from "../../lib/tauri";
import type { PetChatMessage } from "../../types";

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
      else if (type === "SET_THEME")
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
  const telemetry = useDeskStore((s) => s.telemetry);
  const mediaPaused = useDeskStore((s) => s.mediaPaused);
  const petChatOpen = useDeskStore((s) => s.petChatOpen);

  const setPetChatOpen = useDeskStore((s) => s.setPetChatOpen);
  const updateSettings = useDeskStore((s) => s.updateSettings);
  const addTodo = useDeskStore((s) => s.addTodo);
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

  const [hopping, setHopping] = useState(false);
  const [speechBubble, setSpeechBubble] = useState<string | null>(null);
  const [messages, setMessages] = useState<PetChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamDraft, setStreamDraft] = useState("");
  const [needAiHint, setNeedAiHint] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [executedKeys, setExecutedKeys] = useState<Record<string, boolean>>({});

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

  // Load persisted messages when switching pets or opening chat
  useEffect(() => {
    if (!petChatOpen) return;
    if (isTauri()) {
      api
        .listPetMessages(activePet.id)
        .then((list) => setMessages(list))
        .catch(() => {});
    }
    setTimeout(() => inputRef.current?.focus(), 60);
  }, [petChatOpen, activePet.id]);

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
                    "我电脑现在卡不卡？",
                    "帮我记一条待办：整理本周工作总结",
                    "切换深空灰模式",
                    "打开终端",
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
        </div>
      )}
    </>
  );
};
