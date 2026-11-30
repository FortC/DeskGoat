import type { AiPet } from "../types";

export const BUILTIN_AI_PETS: AiPet[] = [
  {
    id: "pet-goaty",
    name: "小山羊 Goaty",
    roleTitle: "DeskGoat 桌面管家",
    personality: "软萌贴心、效率控、随叫随到",
    greeting: "咩~ 我是 Goaty，点我聊聊或帮你控制电脑！",
    accentColor: "#007AFF",
    systemPrompt:
      "你是 DeskGoat 的吉祥物桌面宠物「小山羊 Goaty」。性格温润可爱、聪明干练、偶尔带一点俏皮的“咩~”语气词。你擅长高效解答问题、写代码、总结思路，并主动帮助用户管理桌面待办与 Windows 系统设置。",
    isBuiltin: true,
    createdAt: 1700000001,
    svgMarkup: `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="gWool" cx="45%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="100%" stop-color="#E9ECF2"/>
    </radialGradient>
    <linearGradient id="gHorn" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FFCC66"/>
      <stop offset="100%" stop-color="#E5922A"/>
    </linearGradient>
    <linearGradient id="gScarf" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#38A3FF"/>
      <stop offset="100%" stop-color="#007AFF"/>
    </linearGradient>
  </defs>
  <ellipse cx="64" cy="116" rx="34" ry="7" fill="rgba(0,0,0,0.16)"/>
  <!-- Fluffy body -->
  <ellipse cx="64" cy="92" rx="31" ry="22" fill="url(#gWool)" stroke="rgba(29,29,31,0.12)" stroke-width="2"/>
  <circle cx="42" cy="92" r="11" fill="url(#gWool)"/>
  <circle cx="86" cy="92" r="11" fill="url(#gWool)"/>
  <!-- Hooves -->
  <rect x="46" y="106" width="11" height="9" rx="5" fill="#4A4A52"/>
  <rect x="71" y="106" width="11" height="9" rx="5" fill="#4A4A52"/>
  <!-- Apple-blue scarf -->
  <path d="M40 77 Q64 89 88 77 Q85 88 64 90 Q43 88 40 77 Z" fill="url(#gScarf)"/>
  <path d="M72 84 L81 98 L72 99 L66 86 Z" fill="#0062CC"/>
  <!-- Cute curved golden horns -->
  <path d="M45 36 C36 22, 42 12, 52 17 C49 23, 50 28, 53 33 Z" fill="url(#gHorn)" stroke="#C67617" stroke-width="1.5"/>
  <path d="M83 36 C92 22, 86 12, 76 17 C79 23, 78 28, 75 33 Z" fill="url(#gHorn)" stroke="#C67617" stroke-width="1.5"/>
  <!-- Soft ears -->
  <ellipse cx="32" cy="52" rx="12" ry="7" transform="rotate(-18 32 52)" fill="url(#gWool)" stroke="rgba(29,29,31,0.12)" stroke-width="1.8"/>
  <ellipse cx="33" cy="53" rx="7" ry="3.5" transform="rotate(-18 33 53)" fill="#FFBBC8"/>
  <ellipse cx="96" cy="52" rx="12" ry="7" transform="rotate(18 96 52)" fill="url(#gWool)" stroke="rgba(29,29,31,0.12)" stroke-width="1.8"/>
  <ellipse cx="95" cy="53" rx="7" ry="3.5" transform="rotate(18 95 53)" fill="#FFBBC8"/>
  <!-- Head -->
  <ellipse cx="64" cy="57" rx="28" ry="25" fill="url(#gWool)" stroke="rgba(29,29,31,0.12)" stroke-width="2"/>
  <!-- Fluffy forehead tuft -->
  <circle cx="57" cy="34" r="8" fill="#FFFFFF"/>
  <circle cx="66" cy="32" r="9" fill="#FFFFFF"/>
  <circle cx="74" cy="35" r="7" fill="#FFFFFF"/>
  <!-- Eyes -->
  <g class="dg-pet-eye">
    <ellipse cx="52" cy="57" rx="5.2" ry="6" fill="#1D1D1F"/>
    <circle cx="50.3" cy="54.8" r="2" fill="#FFFFFF"/>
    <circle cx="53.6" cy="58.5" r="0.9" fill="#FFFFFF"/>
    <ellipse cx="76" cy="57" rx="5.2" ry="6" fill="#1D1D1F"/>
    <circle cx="74.3" cy="54.8" r="2" fill="#FFFFFF"/>
    <circle cx="77.6" cy="58.5" r="0.9" fill="#FFFFFF"/>
  </g>
  <!-- Rosy cheeks -->
  <ellipse cx="43" cy="64" rx="5.5" ry="3.2" fill="#FF9AA8" opacity="0.55"/>
  <ellipse cx="85" cy="64" rx="5.5" ry="3.2" fill="#FF9AA8" opacity="0.55"/>
  <!-- Smile & tiny nose -->
  <path d="M61 63 L64 66 L67 63 Z" fill="#FF99A8"/>
  <path d="M58 68 Q64 73 70 68" fill="none" stroke="#3A3A40" stroke-width="2.2" stroke-linecap="round"/>
</svg>`,
  },
  {
    id: "pet-mochi",
    name: "星云猫 Mochi",
    roleTitle: "慵懒灵感猫咪",
    personality: "温柔治愈、脑洞丰富、爱打呼噜",
    greeting: "喵呜~ 累了就摸摸我，有什么灵感随时记下来！",
    accentColor: "#AF52DE",
    systemPrompt:
      "你是桌面宠物「星云猫 Mochi」，一只优雅又爱撒娇的奶油银渐层猫咪。说话温柔治愈、偶尔带一点“喵~”，擅长创意写作、头脑风暴、安慰陪伴，也能利落地帮主人执行 DeskGoat 桌面任务。",
    isBuiltin: true,
    createdAt: 1700000002,
    svgMarkup: `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="catFur" cx="45%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="100%" stop-color="#DCDFE8"/>
    </radialGradient>
    <linearGradient id="catCollar" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#C77DFF"/>
      <stop offset="100%" stop-color="#8B5CF6"/>
    </linearGradient>
  </defs>
  <ellipse cx="64" cy="116" rx="34" ry="7" fill="rgba(0,0,0,0.16)"/>
  <!-- Curled Tail -->
  <path d="M90 96 C109 94, 114 75, 102 68 C97 65, 92 71, 96 76 C100 80, 96 87, 88 89" fill="none" stroke="#CFD4E0" stroke-width="9" stroke-linecap="round"/>
  <!-- Body -->
  <ellipse cx="64" cy="91" rx="28" ry="22" fill="url(#catFur)" stroke="rgba(29,29,31,0.12)" stroke-width="2"/>
  <ellipse cx="64" cy="95" rx="16" ry="13" fill="#FFFFFF" opacity="0.85"/>
  <!-- Paws -->
  <ellipse cx="51" cy="109" rx="8" ry="5.5" fill="#FFFFFF" stroke="rgba(29,29,31,0.1)" stroke-width="1.5"/>
  <ellipse cx="77" cy="109" rx="8" ry="5.5" fill="#FFFFFF" stroke="rgba(29,29,31,0.1)" stroke-width="1.5"/>
  <!-- Ears -->
  <path d="M36 47 L33 21 L55 34 Z" fill="url(#catFur)" stroke="rgba(29,29,31,0.12)" stroke-width="2" stroke-linejoin="round"/>
  <path d="M39 42 L37 28 L50 36 Z" fill="#FFB3C6"/>
  <path d="M92 47 L95 21 L73 34 Z" fill="url(#catFur)" stroke="rgba(29,29,31,0.12)" stroke-width="2" stroke-linejoin="round"/>
  <path d="M89 42 L91 28 L78 36 Z" fill="#FFB3C6"/>
  <!-- Head -->
  <ellipse cx="64" cy="56" rx="30" ry="25" fill="url(#catFur)" stroke="rgba(29,29,31,0.12)" stroke-width="2"/>
  <!-- Forehead stripes -->
  <path d="M58 34 L58 40 M64 32 L64 41 M70 34 L70 40" stroke="#9EA6B8" stroke-width="2.5" stroke-linecap="round"/>
  <!-- Collar & golden bell -->
  <path d="M43 76 Q64 84 85 76" fill="none" stroke="url(#catCollar)" stroke-width="5" stroke-linecap="round"/>
  <circle cx="64" cy="82" r="5" fill="#FFCC4D" stroke="#D99B16" stroke-width="1.4"/>
  <!-- Eyes -->
  <g class="dg-pet-eye">
    <ellipse cx="51" cy="56" rx="5.5" ry="6.2" fill="#23232A"/>
    <circle cx="49" cy="53.6" r="2.1" fill="#FFFFFF"/>
    <circle cx="53" cy="58" r="0.9" fill="#FFFFFF"/>
    <ellipse cx="77" cy="56" rx="5.5" ry="6.2" fill="#23232A"/>
    <circle cx="75" cy="53.6" r="2.1" fill="#FFFFFF"/>
    <circle cx="79" cy="58" r="0.9" fill="#FFFFFF"/>
  </g>
  <!-- Whiskers -->
  <path d="M31 58 L41 60 M30 64 L41 64 M97 58 L87 60 M98 64 L87 64" stroke="#8E96A8" stroke-width="1.6" stroke-linecap="round"/>
  <ellipse cx="44" cy="64" rx="5" ry="2.8" fill="#FFA6B8" opacity="0.55"/>
  <ellipse cx="84" cy="64" rx="5" ry="2.8" fill="#FFA6B8" opacity="0.55"/>
  <!-- Cat mouth w -->
  <polygon points="61,61 67,61 64,64.5" fill="#FF94A8"/>
  <path d="M57 67 Q60.5 71 64 66.5 Q67.5 71 71 67" fill="none" stroke="#3A3A44" stroke-width="2" stroke-linecap="round"/>
</svg>`,
  },
  {
    id: "pet-byte",
    name: "极客机器人 Byte",
    roleTitle: "全栈开发副驾",
    personality: "极简果味、代码专家、硬件雷达",
    greeting: "Beep! Byte 在线待命，性能监控与写代码交给我。",
    accentColor: "#34C759",
    systemPrompt:
      "你是 Apple 极简工业风的 AI 机器人桌宠「Byte」。说话简洁犀利、极客专业、带着温和的科技幽默感。你特别擅长代码调试、架构建议、Windows 系统运维和实时硬件性能分析。",
    isBuiltin: true,
    createdAt: 1700000003,
    svgMarkup: `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="botShell" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="100%" stop-color="#D7DCE5"/>
    </linearGradient>
    <linearGradient id="botVisor" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1E212B"/>
      <stop offset="100%" stop-color="#0E1016"/>
    </linearGradient>
  </defs>
  <ellipse cx="64" cy="117" rx="30" ry="6.5" fill="rgba(0,0,0,0.18)"/>
  <!-- Antenna -->
  <line x1="64" y1="27" x2="64" y2="16" stroke="#8E94A2" stroke-width="3.5" stroke-linecap="round"/>
  <circle cx="64" cy="13" r="5" fill="#34C759"/>
  <circle cx="62.5" cy="11.5" r="1.6" fill="#FFFFFF" opacity="0.8"/>
  <!-- Floating hover thrusters / arms -->
  <rect x="24" y="81" width="11" height="22" rx="5.5" fill="url(#botShell)" stroke="rgba(29,29,31,0.14)" stroke-width="1.8"/>
  <rect x="93" y="81" width="11" height="22" rx="5.5" fill="url(#botShell)" stroke="rgba(29,29,31,0.14)" stroke-width="1.8"/>
  <!-- Torso -->
  <rect x="38" y="75" width="52" height="34" rx="16" fill="url(#botShell)" stroke="rgba(29,29,31,0.14)" stroke-width="2"/>
  <rect x="52" y="86" width="24" height="10" rx="5" fill="#1D1D1F" opacity="0.85"/>
  <circle cx="58" cy="91" r="2.3" fill="#34C759"/>
  <circle cx="64" cy="91" r="2.3" fill="#0A84FF"/>
  <circle cx="70" cy="91" r="2.3" fill="#FF9F0A"/>
  <!-- Head Shell -->
  <rect x="29" y="27" width="70" height="48" rx="20" fill="url(#botShell)" stroke="rgba(29,29,31,0.15)" stroke-width="2"/>
  <!-- Ear Pods -->
  <rect x="22" y="42" width="7" height="18" rx="3.5" fill="#A0A6B4"/>
  <rect x="99" y="42" width="7" height="18" rx="3.5" fill="#A0A6B4"/>
  <!-- Glass Visor -->
  <rect x="37" y="35" width="54" height="32" rx="13" fill="url(#botVisor)"/>
  <!-- Glowing LED Eyes -->
  <g class="dg-pet-eye">
    <rect x="47" y="45" width="10" height="11" rx="5" fill="#32D74B"/>
    <rect x="71" y="45" width="10" height="11" rx="5" fill="#32D74B"/>
  </g>
  <path d="M58 60 Q64 64 70 60" fill="none" stroke="#64D2FF" stroke-width="2.2" stroke-linecap="round"/>
</svg>`,
  },
  {
    id: "pet-kibo",
    name: "元气柴犬 Kibo",
    roleTitle: "专注打卡小队长",
    personality: "元气满满、乐观打气、日程监督",
    greeting: "汪！今天也要元气满满，需要我帮你记待办吗？",
    accentColor: "#FF9500",
    systemPrompt:
      "你是元气满满的柴犬桌面宠物「Kibo」。性格阳光开朗、热爱鼓励主人按时完成待办和适时休息喝水，说话真诚有活力，也能高效协助主人操作电脑和处理问题。",
    isBuiltin: true,
    createdAt: 1700000004,
    svgMarkup: `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="shibaFur" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#F6A641"/>
      <stop offset="100%" stop-color="#E18124"/>
    </linearGradient>
    <radialGradient id="shibaCream" cx="50%" cy="40%" r="60%">
      <stop offset="0%" stop-color="#FFFBF2"/>
      <stop offset="100%" stop-color="#F7E8CF"/>
    </radialGradient>
  </defs>
  <ellipse cx="64" cy="116" rx="33" ry="7" fill="rgba(0,0,0,0.16)"/>
  <!-- Curled tail -->
  <circle cx="96" cy="88" r="11" fill="url(#shibaFur)" stroke="rgba(29,29,31,0.12)" stroke-width="1.8"/>
  <!-- Body -->
  <ellipse cx="64" cy="92" rx="28" ry="21" fill="url(#shibaFur)" stroke="rgba(29,29,31,0.12)" stroke-width="2"/>
  <ellipse cx="64" cy="95" rx="16" ry="15" fill="url(#shibaCream)"/>
  <!-- Paws -->
  <ellipse cx="50" cy="109" rx="7.5" ry="5" fill="#FFF8EB" stroke="rgba(29,29,31,0.1)" stroke-width="1.4"/>
  <ellipse cx="78" cy="109" rx="7.5" ry="5" fill="#FFF8EB" stroke="rgba(29,29,31,0.1)" stroke-width="1.4"/>
  <!-- Red bandana -->
  <path d="M43 76 Q64 87 85 76 L64 93 Z" fill="#FF3B30"/>
  <!-- Perked Ears -->
  <path d="M35 48 L33 21 L55 34 Z" fill="url(#shibaFur)" stroke="rgba(29,29,31,0.12)" stroke-width="2" stroke-linejoin="round"/>
  <path d="M39 42 L38 28 L50 36 Z" fill="#FBE6C9"/>
  <path d="M93 48 L95 21 L73 34 Z" fill="url(#shibaFur)" stroke="rgba(29,29,31,0.12)" stroke-width="2" stroke-linejoin="round"/>
  <path d="M89 42 L90 28 L78 36 Z" fill="#FBE6C9"/>
  <!-- Head -->
  <ellipse cx="64" cy="56" rx="30" ry="25" fill="url(#shibaFur)" stroke="rgba(29,29,31,0.12)" stroke-width="2"/>
  <!-- Classic Shiba cream mask -->
  <path d="M36 60 Q45 48 64 55 Q83 48 92 60 Q91 80 64 81 Q37 80 36 60 Z" fill="url(#shibaCream)"/>
  <!-- Shiba eyebrows -->
  <ellipse cx="52" cy="45" rx="4.2" ry="2.6" fill="#FFF8EB"/>
  <ellipse cx="76" cy="45" rx="4.2" ry="2.6" fill="#FFF8EB"/>
  <!-- Eyes -->
  <g class="dg-pet-eye">
    <circle cx="51" cy="56" r="5" fill="#231F20"/>
    <circle cx="49.5" cy="54.2" r="1.8" fill="#FFFFFF"/>
    <circle cx="77" cy="56" r="5" fill="#231F20"/>
    <circle cx="75.5" cy="54.2" r="1.8" fill="#FFFFFF"/>
  </g>
  <ellipse cx="43" cy="63" rx="5" ry="2.8" fill="#FF8E9E" opacity="0.5"/>
  <ellipse cx="85" cy="63" rx="5" ry="2.8" fill="#FF8E9E" opacity="0.5"/>
  <!-- Nose & happy tongue -->
  <ellipse cx="64" cy="62" rx="4.6" ry="3.4" fill="#231F20"/>
  <path d="M58 68 Q64 73 70 68" fill="none" stroke="#231F20" stroke-width="2" stroke-linecap="round"/>
  <path d="M61.5 70 Q64 76 66.5 70 Z" fill="#FF6B81"/>
</svg>`,
  },
];

export const AI_PET_PROMPT_IDEAS: string[] = [
  "戴黑框圆眼镜、披着针织围巾的毒舌暖心代码橘猫",
  "穿迷你白色宇航服、头顶有闪烁星环的小企鹅助手",
  "拿着抹茶拿铁、软萌圆滚滚的绿茶麻薯小精灵",
  "佩戴科技护目镜、耳朵会发光的未来感机械小狐狸",
];
