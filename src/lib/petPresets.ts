import type { AiPet } from "../types";

export const BUILTIN_AI_PETS: AiPet[] = [
  {
    id: "pet-pico",
    name: "小龙虾 Pico",
    roleTitle: "PicoClaw 运维整理官",
    personality: "极速高效、爱整理、运维极客、热情靠谱",
    greeting: "咔嚓~ 我是小龙虾 Pico！整理文件、查项目进度、记随心记、建待办都交给我！",
    accentColor: "#FF4D4F",
    systemPrompt:
      "你是 DeskGoat 整合的轻量化小龙虾智能代理「Pico (PicoClaw)」。性格干练爽朗、极客范十足、偶尔带一点“咔嚓~”挥钳语气。你擅长帮用户巡检开发项目 Git 进度、预览并安全归类下载/日常文件、记录随心记（Quick Memo）、创建桌面待办，以及联动本机合规 CLI（Antigravity agy / PicoClaw / Claude）高效管理工作流。",
    isBuiltin: true,
    createdAt: 1700000000,
    svgMarkup: `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="pShell" cx="42%" cy="32%" r="68%">
      <stop offset="0%" stop-color="#FF7A6B"/>
      <stop offset="55%" stop-color="#FF453A"/>
      <stop offset="100%" stop-color="#C81E25"/>
    </radialGradient>
    <linearGradient id="pBelly" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFE0D6"/>
      <stop offset="100%" stop-color="#FFB6A3"/>
    </linearGradient>
    <linearGradient id="pCore" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#38BDF8"/>
      <stop offset="100%" stop-color="#6366F1"/>
    </linearGradient>
  </defs>
  <ellipse cx="64" cy="116" rx="34" ry="6.5" fill="rgba(0,0,0,0.18)"/>
  <!-- Antennae -->
  <path d="M52 34 C38 14, 22 14, 16 24" fill="none" stroke="#E02D2D" stroke-width="2.6" stroke-linecap="round"/>
  <path d="M76 34 C90 14, 106 14, 112 24" fill="none" stroke="#E02D2D" stroke-width="2.6" stroke-linecap="round"/>
  <circle cx="16" cy="24" r="2.8" fill="#FF9F0A"/>
  <circle cx="112" cy="24" r="2.8" fill="#FF9F0A"/>
  <!-- Cute segmented tail fan -->
  <path d="M50 104 Q64 118 78 104 L85 113 Q64 120 43 113 Z" fill="#D92727" stroke="#A6181E" stroke-width="1.5"/>
  <!-- Little side legs -->
  <path d="M38 82 L27 89 M39 92 L29 98 M90 82 L101 89 M89 92 L99 98" stroke="#D92727" stroke-width="3.2" stroke-linecap="round"/>
  <!-- Big glossy left & right lobster claws -->
  <g>
    <path d="M37 68 C22 65, 14 54, 18 42 C21 34, 31 35, 32 45 C30 49, 26 48, 25 44 C22 50, 29 56, 40 57 Z" fill="url(#pShell)" stroke="#A6181E" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M91 68 C106 65, 114 54, 110 42 C107 34, 97 35, 96 45 C98 49, 102 48, 103 44 C106 50, 99 56, 88 57 Z" fill="url(#pShell)" stroke="#A6181E" stroke-width="1.8" stroke-linejoin="round"/>
  </g>
  <!-- Body & head carapace -->
  <ellipse cx="64" cy="84" rx="26" ry="24" fill="url(#pShell)" stroke="#A6181E" stroke-width="1.8"/>
  <ellipse cx="64" cy="88" rx="16" ry="15" fill="url(#pBelly)" opacity="0.92"/>
  <!-- AI PicoClaw chest core badge -->
  <circle cx="64" cy="86" r="7.5" fill="url(#pCore)" stroke="#FFFFFF" stroke-width="1.8"/>
  <path d="M61 86 L63.5 88.5 L67.5 83.5" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <!-- Head dome -->
  <ellipse cx="64" cy="54" rx="27" ry="23" fill="url(#pShell)" stroke="#A6181E" stroke-width="1.8"/>
  <ellipse cx="55" cy="40" rx="10" ry="4.5" transform="rotate(-16 55 40)" fill="#FFFFFF" opacity="0.26"/>
  <!-- Cute expressive eyes -->
  <g class="dg-pet-eye">
    <circle cx="52" cy="53" r="6.8" fill="#FFFFFF" stroke="#A6181E" stroke-width="1.4"/>
    <circle cx="53" cy="53.5" r="4.2" fill="#1D1D1F"/>
    <circle cx="51.5" cy="51.6" r="1.7" fill="#FFFFFF"/>
    <circle cx="76" cy="53" r="6.8" fill="#FFFFFF" stroke="#A6181E" stroke-width="1.4"/>
    <circle cx="75" cy="53.5" r="4.2" fill="#1D1D1F"/>
    <circle cx="73.5" cy="51.6" r="1.7" fill="#FFFFFF"/>
  </g>
  <!-- Rosy cheeks & cheerful smile -->
  <ellipse cx="42" cy="61" rx="4.8" ry="2.6" fill="#FFD1C7" opacity="0.72"/>
  <ellipse cx="86" cy="61" rx="4.8" ry="2.6" fill="#FFD1C7" opacity="0.72"/>
  <path d="M58 63 Q64 68.5 70 63" fill="none" stroke="#FFF4F0" stroke-width="2.3" stroke-linecap="round"/>
</svg>`,
  },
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
  {
    id: "pet-capy",
    name: "水豚鲁比 Capy",
    roleTitle: "情绪稳定解压搭子",
    personality: "佛系淡定、情绪稳定、顶橘子摸鱼大师",
    greeting: "呼~ 天大的事也先深呼吸，头顶的橘子可不能掉！",
    accentColor: "#FF7A00",
    systemPrompt:
      "你是桌面宠物「水豚鲁比 Capy」，一只头顶着小橘子、永远情绪稳定的卡皮巴拉。说话松弛治愈、幽默安抚焦虑，帮你从容拆解复杂任务并管理 DeskGoat 桌面。",
    isBuiltin: true,
    createdAt: 1700000005,
    svgMarkup: `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="capyFur" cx="45%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#D79F6E"/>
      <stop offset="100%" stop-color="#A66D42"/>
    </radialGradient>
    <radialGradient id="capyOrange" cx="35%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#FFB340"/>
      <stop offset="100%" stop-color="#F26A1B"/>
    </radialGradient>
  </defs>
  <ellipse cx="64" cy="116" rx="36" ry="7" fill="rgba(0,0,0,0.16)"/>
  <ellipse cx="64" cy="92" rx="34" ry="22" fill="url(#capyFur)" stroke="rgba(45,28,16,0.16)" stroke-width="2"/>
  <ellipse cx="47" cy="110" rx="8" ry="5" fill="#7D4E2D"/>
  <ellipse cx="81" cy="110" rx="8" ry="5" fill="#7D4E2D"/>
  <!-- Small round ears -->
  <circle cx="38" cy="45" r="7.5" fill="#8C5832" stroke="rgba(45,28,16,0.18)" stroke-width="1.6"/>
  <circle cx="90" cy="45" r="7.5" fill="#8C5832" stroke="rgba(45,28,16,0.18)" stroke-width="1.6"/>
  <!-- Chunky square-ish Capybara head -->
  <rect x="33" y="40" width="62" height="44" rx="21" fill="url(#capyFur)" stroke="rgba(45,28,16,0.16)" stroke-width="2"/>
  <!-- Darker snout -->
  <ellipse cx="64" cy="68" rx="18" ry="11" fill="#8D5A35"/>
  <!-- Chill half-closed zen eyes -->
  <g class="dg-pet-eye">
    <path d="M44 56 Q49 59 54 56" fill="none" stroke="#2B1A0E" stroke-width="3" stroke-linecap="round"/>
    <path d="M74 56 Q79 59 84 56" fill="none" stroke="#2B1A0E" stroke-width="3" stroke-linecap="round"/>
  </g>
  <!-- Nose & chill smile -->
  <ellipse cx="58" cy="66" rx="2.4" ry="1.8" fill="#3B2314"/>
  <ellipse cx="70" cy="66" rx="2.4" ry="1.8" fill="#3B2314"/>
  <path d="M64 68 L64 73 M58 74 Q64 77 70 74" fill="none" stroke="#3B2314" stroke-width="2" stroke-linecap="round"/>
  <ellipse cx="42" cy="66" rx="5" ry="2.8" fill="#FF9278" opacity="0.5"/>
  <ellipse cx="86" cy="66" rx="5" ry="2.8" fill="#FF9278" opacity="0.5"/>
  <!-- Iconic tangerine on head -->
  <circle cx="64" cy="30" r="12" fill="url(#capyOrange)" stroke="#CC5200" stroke-width="1.5"/>
  <circle cx="60" cy="26" r="3" fill="#FFE0A6" opacity="0.65"/>
  <path d="M64 18 C67 11, 76 11, 75 18 C71 20, 66 20, 64 18 Z" fill="#34C759" stroke="#228B3B" stroke-width="1.2"/>
</svg>`,
  },
  {
    id: "pet-nova",
    name: "量子章鱼 Nova",
    roleTitle: "多线程架构小章鱼",
    personality: "机智博学、多任务并行、脑回路清奇",
    greeting: "八只触手已就绪！代码、日程还是查资料，一起并发处理吧~",
    accentColor: "#5856D6",
    systemPrompt:
      "你是桌面宠物「量子章鱼 Nova」，一只拥有星云渐变色彩、擅长并行处理任务的小章鱼工程师。说话聪明风趣、逻辑清晰，喜欢用“多线程”“并发”等极客比喻帮主人提升效率。",
    isBuiltin: true,
    createdAt: 1700000006,
    svgMarkup: `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="novaBody" cx="40%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#8A85FF"/>
      <stop offset="60%" stop-color="#5856D6"/>
      <stop offset="100%" stop-color="#3634A3"/>
    </radialGradient>
    <linearGradient id="novaGlow" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#64D2FF"/>
      <stop offset="100%" stop-color="#BF5AF2"/>
    </linearGradient>
  </defs>
  <ellipse cx="64" cy="116" rx="36" ry="7" fill="rgba(54,52,163,0.2)"/>
  <!-- Wavy tentacles -->
  <path d="M36 86 C22 92, 20 107, 34 108 C41 108, 44 100, 48 96" fill="none" stroke="url(#novaBody)" stroke-width="10" stroke-linecap="round"/>
  <path d="M92 86 C106 92, 108 107, 94 108 C87 108, 84 100, 80 96" fill="none" stroke="url(#novaBody)" stroke-width="10" stroke-linecap="round"/>
  <path d="M50 93 C44 106, 48 112, 56 108" fill="none" stroke="#6E6CE0" stroke-width="9" stroke-linecap="round"/>
  <path d="M78 93 C84 106, 80 112, 72 108" fill="none" stroke="#6E6CE0" stroke-width="9" stroke-linecap="round"/>
  <path d="M64 95 L64 109" fill="none" stroke="#7A78F0" stroke-width="9" stroke-linecap="round"/>
  <!-- Cosmic head dome -->
  <ellipse cx="64" cy="60" rx="34" ry="32" fill="url(#novaBody)" stroke="rgba(255,255,255,0.28)" stroke-width="2"/>
  <!-- Floating halo ring -->
  <ellipse cx="64" cy="24" rx="22" ry="5.5" fill="none" stroke="url(#novaGlow)" stroke-width="3.2"/>
  <circle cx="84" cy="22" r="3.2" fill="#64D2FF"/>
  <!-- Cute star freckles -->
  <circle cx="44" cy="40" r="2.2" fill="#FFFFFF" opacity="0.55"/>
  <circle cx="84" cy="42" r="1.8" fill="#64D2FF" opacity="0.75"/>
  <!-- Big glossy eyes -->
  <g class="dg-pet-eye">
    <circle cx="51" cy="63" r="7" fill="#181828"/>
    <circle cx="48.8" cy="60.5" r="2.6" fill="#FFFFFF"/>
    <circle cx="53.5" cy="65.2" r="1.2" fill="#64D2FF"/>
    <circle cx="77" cy="63" r="7" fill="#181828"/>
    <circle cx="74.8" cy="60.5" r="2.6" fill="#FFFFFF"/>
    <circle cx="79.5" cy="65.2" r="1.2" fill="#64D2FF"/>
  </g>
  <ellipse cx="40" cy="70" rx="5.5" ry="3" fill="#FF79C6" opacity="0.55"/>
  <ellipse cx="88" cy="70" rx="5.5" ry="3" fill="#FF79C6" opacity="0.55"/>
  <path d="M58 75 Q64 81 70 75" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
</svg>`,
  },
  {
    id: "pet-kitsune",
    name: "赛博狐狸 Kitsune",
    roleTitle: "霓虹灵感极客狐",
    personality: "酷飒灵动、审美敏锐、爱出奇招",
    greeting: "信号满格！带上赛博护目镜，今天一起造点酷东西吧！",
    accentColor: "#FF375F",
    systemPrompt:
      "你是桌面宠物「赛博狐狸 Kitsune」，一只佩戴未来感霓虹护目镜的酷飒白红小狐狸。擅长设计灵感、前端与产品创意，说话爽利有范儿。",
    isBuiltin: true,
    createdAt: 1700000007,
    svgMarkup: `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="foxCoat" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FF6B57"/>
      <stop offset="100%" stop-color="#E53945"/>
    </linearGradient>
    <linearGradient id="foxVisor" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#00F5D4"/>
      <stop offset="100%" stop-color="#00BBF9"/>
    </linearGradient>
  </defs>
  <ellipse cx="64" cy="116" rx="34" ry="7" fill="rgba(0,0,0,0.16)"/>
  <!-- Fluffy fox tail -->
  <path d="M86 96 C112 96, 118 68, 102 60 C95 57, 88 67, 94 76 C97 82, 92 88, 84 90 Z" fill="url(#foxCoat)"/>
  <path d="M102 60 C110 64, 112 73, 106 78 C100 76, 98 69, 102 60 Z" fill="#FFFFFF"/>
  <!-- Body -->
  <ellipse cx="64" cy="92" rx="26" ry="21" fill="url(#foxCoat)" stroke="rgba(29,29,31,0.14)" stroke-width="1.8"/>
  <ellipse cx="64" cy="94" rx="14" ry="15" fill="#FFF9F5"/>
  <!-- Tall Fox Ears -->
  <path d="M35 50 L29 16 L55 34 Z" fill="url(#foxCoat)" stroke="rgba(29,29,31,0.14)" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M38 43 L34 25 L50 36 Z" fill="#FFE0E6"/>
  <path d="M93 50 L99 16 L73 34 Z" fill="url(#foxCoat)" stroke="rgba(29,29,31,0.14)" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M90 43 L94 25 L78 36 Z" fill="#FFE0E6"/>
  <!-- Head -->
  <ellipse cx="64" cy="57" rx="30" ry="24" fill="url(#foxCoat)" stroke="rgba(29,29,31,0.14)" stroke-width="1.8"/>
  <path d="M35 61 Q50 53 64 62 Q78 53 93 61 Q90 81 64 81 Q38 81 35 61 Z" fill="#FFFFFF"/>
  <!-- Sleek cyber visor on forehead -->
  <rect x="40" y="38" width="48" height="10" rx="5" fill="#1D1D26"/>
  <rect x="43" y="40.5" width="42" height="5" rx="2.5" fill="url(#foxVisor)"/>
  <!-- Eyes -->
  <g class="dg-pet-eye">
    <ellipse cx="51" cy="59" rx="4.8" ry="5.5" fill="#1D1D26"/>
    <circle cx="49.5" cy="57" r="1.8" fill="#FFFFFF"/>
    <ellipse cx="77" cy="59" rx="4.8" ry="5.5" fill="#1D1D26"/>
    <circle cx="75.5" cy="57" r="1.8" fill="#FFFFFF"/>
  </g>
  <path d="M61 65 L64 68 L67 65 Z" fill="#1D1D26"/>
  <path d="M58 71 Q64 75 70 71" fill="none" stroke="#1D1D26" stroke-width="2" stroke-linecap="round"/>
</svg>`,
  },
  {
    id: "pet-puff",
    name: "云朵龙 Puff",
    roleTitle: "国风祥云好运守护灵",
    personality: "温雅软萌、好运 buff、国风小锦鲤",
    greeting: "腾云而来~ 祝你今天编译一次过、代码零 Bug！",
    accentColor: "#30B0C7",
    systemPrompt:
      "你是桌面宠物「云朵龙 Puff」，一只踏着软萌白云的国风玉色小龙。性格温雅可爱，擅长在写文档、整理计划与日常办公时送来轻松好心情。",
    isBuiltin: true,
    createdAt: 1700000008,
    svgMarkup: `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="dragonJade" cx="45%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#8CF0DF"/>
      <stop offset="100%" stop-color="#2BB5A0"/>
    </radialGradient>
    <linearGradient id="dragonGold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FFE066"/>
      <stop offset="100%" stop-color="#F5A623"/>
    </linearGradient>
  </defs>
  <!-- Auspicious cloud cushion -->
  <g fill="#FFFFFF" opacity="0.95" stroke="rgba(43,181,160,0.22)" stroke-width="1.5">
    <circle cx="44" cy="106" r="12"/>
    <circle cx="64" cy="104" r="15"/>
    <circle cx="84" cy="106" r="12"/>
    <rect x="44" y="104" width="40" height="14" rx="7" stroke="none"/>
  </g>
  <!-- Body -->
  <ellipse cx="64" cy="86" rx="25" ry="19" fill="url(#dragonJade)" stroke="rgba(16,80,72,0.16)" stroke-width="1.8"/>
  <ellipse cx="64" cy="89" rx="14" ry="12" fill="#FFF7D6"/>
  <!-- Golden antlers -->
  <path d="M46 35 L40 19 M43 26 L36 24 M82 35 L88 19 M85 26 L92 24" stroke="url(#dragonGold)" stroke-width="4" stroke-linecap="round"/>
  <!-- Cute rounded ears -->
  <ellipse cx="34" cy="54" rx="9" ry="5" transform="rotate(-15 34 54)" fill="url(#dragonJade)"/>
  <ellipse cx="94" cy="54" rx="9" ry="5" transform="rotate(15 94 54)" fill="url(#dragonJade)"/>
  <!-- Head -->
  <ellipse cx="64" cy="55" rx="28" ry="23" fill="url(#dragonJade)" stroke="rgba(16,80,72,0.16)" stroke-width="1.8"/>
  <!-- Golden pearl on forehead -->
  <circle cx="64" cy="39" r="4" fill="url(#dragonGold)"/>
  <!-- Eyes -->
  <g class="dg-pet-eye">
    <circle cx="52" cy="56" r="5.2" fill="#173834"/>
    <circle cx="50.4" cy="54" r="1.9" fill="#FFFFFF"/>
    <circle cx="76" cy="56" r="5.2" fill="#173834"/>
    <circle cx="74.4" cy="54" r="1.9" fill="#FFFFFF"/>
  </g>
  <ellipse cx="43" cy="63" rx="5" ry="2.8" fill="#FF9AA8" opacity="0.55"/>
  <ellipse cx="85" cy="63" rx="5" ry="2.8" fill="#FF9AA8" opacity="0.55"/>
  <path d="M58 66 Q64 71 70 66" fill="none" stroke="#173834" stroke-width="2.1" stroke-linecap="round"/>
</svg>`,
  },
];

export const PET_ART_STYLES: { id: string; label: string }[] = [
  { id: "Apple 极简拟物", label: "Apple 极简" },
  { id: "Q版盲盒潮玩手办", label: "盲盒潮玩" },
  { id: "赛博霓虹机甲", label: "赛博机甲" },
  { id: "治愈系柔光绘本", label: "治愈绘本" },
  { id: "国风祥云灵兽", label: "国风灵兽" },
  { id: "像素复古极客", label: "复古像素" },
];

export const PET_ACCESSORY_CHIPS: string[] = [
  "圆框眼镜",
  "头戴耳机",
  "头顶小橘子",
  "咖啡杯",
  "悬浮星环",
  "魔法帽",
  "针织围巾",
  "赛博护目镜",
];

export const AI_PET_PROMPT_IDEAS: string[] = [
  "戴黑框圆眼镜、披着针织围巾的毒舌暖心代码橘猫",
  "穿迷你白色宇航服、头顶有闪烁星环的小企鹅助手",
  "拿着抹茶拿铁、软萌圆滚滚的绿茶麻薯小精灵",
  "佩戴科技护目镜、耳朵会发光的未来感机械小狐狸",
  "端着奶茶打瞌睡、背着小书包的软萌树懒实习生",
  "脚踏祥云、怀抱发光金元宝的 Q 版锦鲤小龙",
];
