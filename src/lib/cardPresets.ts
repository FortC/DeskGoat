import type { AiCard } from "../types";

export const WALLPAPER_PRESETS = [
  {
    id: "macos-yosemite",
    name: "优胜美地晨光 · Yosemite",
    tag: "经典推荐",
    image: "/wallpapers/macos-yosemite.jpg",
    preview: "url('/wallpapers/macos-yosemite.jpg') center / cover no-repeat",
  },
  {
    id: "macos-sonoma",
    name: "索诺玛山脊 · Sonoma Mist",
    tag: "自然通透",
    image: "/wallpapers/macos-sonoma.jpg",
    preview: "url('/wallpapers/macos-sonoma.jpg') center / cover no-repeat",
  },
  {
    id: "macos-silver",
    name: "阳极氧化银 · Studio Silver",
    tag: "极简浅色",
    preview: "linear-gradient(155deg, #e5eaf1 0%, #cbd4e1 55%, #b5c1d1 100%)",
  },
  {
    id: "macos-graphite",
    name: "深空石墨灰 · Space Gray",
    tag: "纯正深色",
    preview: "linear-gradient(155deg, #2b2c30 0%, #1e1f22 60%, #16171a 100%)",
  },
  {
    id: "macos-dusk",
    name: "暮色太平洋 · Pacific Dusk",
    tag: "莫兰迪灰",
    preview:
      "radial-gradient(circle at 75% 20%, rgba(214,179,149,0.55) 0%, transparent 60%), linear-gradient(155deg, #2b3644 0%, #3d4856 55%, #232a34 100%)",
  },
];

export const AI_STYLE_PRESETS = [
  { id: "apple-glass", label: "macOS 原生毛玻璃", desc: "中性瓷白/石墨灰与克制苹果蓝" },
  { id: "bento-geek", label: "Bento 极简仪表", desc: "高对比中性灰与精确数据可视化" },
  { id: "nothing-dot", label: "Nothing 点阵工业", desc: "纯粹黑白红点阵与机械秩序感" },
  { id: "warm-journal", label: "瑞士暖纸手账", desc: "温润纸感与杂志级呼吸排版" },
  { id: "cyber-neon", label: "精密仪器暗色", desc: "冷峻暗钛金属与精密刻度" },
];

export const AI_PROVIDER_TEMPLATES = [
  { id: "deepseek", name: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
  { id: "qwen", name: "通义千问 (Qwen)", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-plus" },
  { id: "glm", name: "智谱 GLM", baseUrl: "https://open.bigmodel.cn/api/paas/v4", model: "glm-4-plus" },
  { id: "kimi", name: "Kimi (Moonshot)", baseUrl: "https://api.moonshot.cn/v1", model: "moonshot-v1-8k" },
  { id: "openai", name: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4o" },
  { id: "openrouter", name: "OpenRouter / Claude", baseUrl: "https://openrouter.ai/api/v1", model: "anthropic/claude-3.7-sonnet" },
  { id: "ollama", name: "Ollama 本地模型", baseUrl: "http://127.0.0.1:11434/v1", model: "qwen2.5:14b" },
];

const now = Math.floor(Date.now() / 1000);

const THEME_SYNC_JS = `function applyTheme(t){document.documentElement.dataset.theme=(t==='macos-dark')?'dark':'light';}
applyTheme(window.DeskGoat?.getTheme?.());
window.DeskGoat?.onThemeChange?.(applyTheme);`;

export const FLAGSHIP_AI_CARDS: AiCard[] = [
  {
    id: "preset-bento-telemetry",
    title: "macOS 硬件监视仪",
    description: "纯正 Apple 中性毛玻璃仪表盘，自动适配浅色瓷白与深空灰，实时联动 Rust sysinfo",
    stylePreset: "apple-glass",
    prompt: "制作一张纯正 macOS 浅色/深空灰自适应毛玻璃实时硬件监控卡片，展示 CPU、内存环形仪表与上下行网速曲线",
    defaultW: 416,
    defaultH: 196,
    createdAt: now,
    updatedAt: now,
    html: `<div class="bento">
  <div class="header">
    <div class="title-wrap"><span class="dot"></span><span class="title">活动监视器</span></div>
    <span class="badge" id="appRam">RUST CORE</span>
  </div>
  <div class="grid">
    <div class="gauge-box">
      <svg viewBox="0 0 80 80" class="ring">
        <circle cx="40" cy="40" r="31" class="bg"/>
        <circle cx="40" cy="40" r="31" class="fg cpu" id="cpuRing"/>
      </svg>
      <div class="gauge-val"><strong id="cpuTxt">0%</strong><span>CPU</span></div>
    </div>
    <div class="gauge-box">
      <svg viewBox="0 0 80 80" class="ring">
        <circle cx="40" cy="40" r="31" class="bg"/>
        <circle cx="40" cy="40" r="31" class="fg mem" id="memRing"/>
      </svg>
      <div class="gauge-val"><strong id="memTxt">0%</strong><span id="memSub">内存</span></div>
    </div>
    <div class="spark-box">
      <div class="net-row"><span>下行</span><b id="rxTxt">0 KB/s</b></div>
      <div class="net-row"><span>上行</span><b id="txTxt">0 KB/s</b></div>
      <svg viewBox="0 0 120 38" preserveAspectRatio="none" class="spark">
        <defs>
          <linearGradient id="sg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#007AFF" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="#007AFF" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <path id="sparkArea" fill="url(#sg)" d="M0,38 L120,38 Z"/>
        <path id="sparkLine" fill="none" stroke="var(--blue)" stroke-width="2.2" stroke-linecap="round" d="M0,34 L120,34"/>
      </svg>
    </div>
  </div>
</div>`,
    css: `:root { --bg:rgba(246,247,249,0.78); --fg:#1d1d1f; --sec:#6e6e73; --tile:rgba(0,0,0,0.042); --bd:rgba(0,0,0,0.075); --track:rgba(0,0,0,0.09); --blue:#007AFF; --green:#34C759; --pill:rgba(0,0,0,0.06); }
:root[data-theme="dark"] { --bg:rgba(34,34,37,0.78); --fg:#f5f5f7; --sec:#98989d; --tile:rgba(255,255,255,0.06); --bd:rgba(255,255,255,0.09); --track:rgba(255,255,255,0.12); --blue:#0A84FF; --green:#30D158; --pill:rgba(255,255,255,0.09); }
html, body { width:100%; height:100%; margin:0; overflow:hidden; font-family:-apple-system,"SF Pro Display","PingFang SC","Segoe UI Variable","Microsoft YaHei UI",sans-serif; color:var(--fg); }
.bento { width:100%; height:100%; box-sizing:border-box; padding:15px 17px; display:flex; flex-direction:column; gap:10px; background:var(--bg); }
.header { display:flex; align-items:center; justify-content:space-between; }
.title-wrap { display:flex; align-items:center; gap:7px; }
.dot { width:8px; height:8px; border-radius:99px; background:var(--green); }
.title { font-size:13px; letter-spacing:-0.015em; font-weight:600; }
.badge { font-size:10.5px; font-weight:600; padding:2.5px 9px; border-radius:999px; background:var(--pill); color:var(--sec); font-variant-numeric:tabular-nums; }
.grid { flex:1; display:grid; grid-template-columns:1fr 1fr 1.25fr; gap:9px; align-items:center; min-height:0; }
.gauge-box { position:relative; height:100%; max-height:128px; display:flex; align-items:center; justify-content:center; background:var(--tile); border:1px solid var(--bd); border-radius:14px; }
.ring { width:min(80%, 88px); height:min(80%, 88px); transform:rotate(-90deg); }
.ring circle { fill:none; stroke-width:6.5; stroke-linecap:round; }
.ring .bg { stroke:var(--track); }
.ring .fg { stroke-dasharray:195; stroke-dashoffset:195; transition:stroke-dashoffset 0.7s cubic-bezier(.22,1,.36,1); }
.ring .cpu { stroke:var(--blue); }
.ring .mem { stroke:var(--green); }
.gauge-val { position:absolute; text-align:center; display:flex; flex-direction:column; line-height:1.15; }
.gauge-val strong { font-size:clamp(13px, 3.6vw, 17px); font-weight:700; font-variant-numeric:tabular-nums; }
.gauge-val span { font-size:9.5px; color:var(--sec); margin-top:2px; font-weight:500; }
.spark-box { height:100%; max-height:128px; padding:10px 11px; box-sizing:border-box; display:flex; flex-direction:column; justify-content:space-between; background:var(--tile); border:1px solid var(--bd); border-radius:14px; }
.net-row { display:flex; justify-content:space-between; align-items:center; font-size:11px; }
.net-row span { color:var(--sec); }
.net-row b { font-weight:600; font-variant-numeric:tabular-nums; color:var(--fg); }
.spark { width:100%; height:38px; overflow:visible; }`,
    js: `${THEME_SYNC_JS}
const hist = Array(18).fill(8);
const C = 2 * Math.PI * 31;
function fmtNet(kb) { return kb >= 1024 ? (kb/1024).toFixed(1) + ' MB/s' : Math.round(kb) + ' KB/s'; }
function render(s) {
  if (!s) return;
  const cpu = Math.max(0, Math.min(100, s.cpuUsage || 0));
  const mem = Math.max(0, Math.min(100, s.memoryPercent || 0));
  document.getElementById('cpuTxt').textContent = Math.round(cpu) + '%';
  document.getElementById('memTxt').textContent = Math.round(mem) + '%';
  document.getElementById('memSub').textContent = (s.memoryUsedGb || 0).toFixed(1) + 'G';
  document.getElementById('cpuRing').style.strokeDashoffset = C * (1 - cpu / 100);
  document.getElementById('memRing').style.strokeDashoffset = C * (1 - mem / 100);
  document.getElementById('rxTxt').textContent = fmtNet(s.netRxKbps || 0);
  document.getElementById('txTxt').textContent = fmtNet(s.netTxKbps || 0);
  if (s.appMemoryMb) document.getElementById('appRam').textContent = Math.round(s.appMemoryMb) + ' MB';
  hist.push(Math.max(4, cpu)); if (hist.length > 18) hist.shift();
  const pts = hist.map((v, i) => [ (i / 17) * 120, 36 - (v / 100) * 32 ]);
  const d = 'M' + pts.map(p => p[0].toFixed(1)+','+p[1].toFixed(1)).join(' L');
  document.getElementById('sparkLine').setAttribute('d', d);
  document.getElementById('sparkArea').setAttribute('d', d + ' L120,38 L0,38 Z');
}
window.DeskGoat?.onSystemStats(render);`,
  },
  {
    id: "preset-liquid-chrono",
    title: "macOS 时钟 · 时光进度",
    description: "Apple 瑞士排版极简大时钟，自动随浅色/深色主题切换，呈现今日与今年进度",
    stylePreset: "apple-glass",
    prompt: "设计一款 Apple 瑞士极简风格的大数字时钟与时间进度条卡片，自动适配浅色瓷白与深空灰主题",
    defaultW: 416,
    defaultH: 186,
    createdAt: now,
    updatedAt: now,
    html: `<div class="chrono">
  <div class="row-top">
    <div>
      <div class="greet" id="greet">GOOD EVENING</div>
      <div class="clock" id="clock">00:00<span class="sec">:00</span></div>
    </div>
    <div class="date-pill" id="dateStr">--/--</div>
  </div>
  <div class="bars">
    <div class="b-item"><div class="b-hd"><span>今日时光</span><b id="pDay">0%</b></div><div class="track"><i id="fDay"></i></div></div>
    <div class="b-item"><div class="b-hd"><span>今年旅程</span><b id="pYear">0%</b></div><div class="track"><i id="fYear" class="yr"></i></div></div>
  </div>
</div>`,
    css: `:root { --bg:rgba(246,247,249,0.78); --fg:#1d1d1f; --sec:#6e6e73; --pill:rgba(0,0,0,0.055); --bd:rgba(0,0,0,0.08); --track:rgba(0,0,0,0.09); --blue:#007AFF; --green:#34C759; }
:root[data-theme="dark"] { --bg:rgba(34,34,37,0.78); --fg:#f5f5f7; --sec:#98989d; --pill:rgba(255,255,255,0.08); --bd:rgba(255,255,255,0.1); --track:rgba(255,255,255,0.12); --blue:#0A84FF; --green:#30D158; }
html,body{width:100%;height:100%;margin:0;overflow:hidden;font-family:-apple-system,"SF Pro Display","PingFang SC","Segoe UI Variable",sans-serif;color:var(--fg);}
.chrono{width:100%;height:100%;box-sizing:border-box;padding:17px 19px;display:flex;flex-direction:column;justify-content:space-between;background:var(--bg);}
.row-top{display:flex;justify-content:space-between;align-items:flex-start;}
.greet{font-size:10px;letter-spacing:0.14em;color:var(--blue);font-weight:700;margin-bottom:3px;}
.clock{font-size:clamp(34px, 11vw, 46px);font-weight:700;line-height:1.05;font-variant-numeric:tabular-nums;letter-spacing:-0.03em;}
.sec{font-size:0.44em;color:var(--sec);font-weight:500;margin-left:3px;}
.date-pill{font-size:11px;font-weight:600;padding:4px 11px;border-radius:999px;background:var(--pill);border:1px solid var(--bd);color:var(--fg);}
.bars{display:flex;flex-direction:column;gap:8px;}
.b-hd{display:flex;justify-content:space-between;font-size:11px;color:var(--sec);margin-bottom:4px;}
.b-hd b{color:var(--fg);font-variant-numeric:tabular-nums;font-weight:600;}
.track{height:6px;border-radius:999px;background:var(--track);overflow:hidden;}
.track i{display:block;height:100%;border-radius:999px;background:var(--blue);transition:width .6s ease;}
.track i.yr{background:var(--green);}`,
    js: `${THEME_SYNC_JS}
const wk=['日','一','二','三','四','五','六'];
function tick(){
  const d=new Date(), h=d.getHours(), m=d.getMinutes(), s=d.getSeconds();
  document.getElementById('greet').textContent = h<6?'LATE NIGHT':h<12?'GOOD MORNING':h<18?'GOOD AFTERNOON':'GOOD EVENING';
  document.getElementById('clock').innerHTML = String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+'<span class="sec">:'+String(s).padStart(2,'0')+'</span>';
  document.getElementById('dateStr').textContent = (d.getMonth()+1)+'月'+d.getDate()+'日 周'+wk[d.getDay()];
  const dayPct = ((h*3600+m*60+s)/86400)*100;
  const startY = new Date(d.getFullYear(),0,1).getTime(), endY = new Date(d.getFullYear()+1,0,1).getTime();
  const yrPct = ((d.getTime()-startY)/(endY-startY))*100;
  document.getElementById('pDay').textContent = dayPct.toFixed(1)+'%';
  document.getElementById('fDay').style.width = dayPct+'%';
  document.getElementById('pYear').textContent = yrPct.toFixed(1)+'%';
  document.getElementById('fYear').style.width = yrPct+'%';
}
tick(); setInterval(tick, 1000);`,
  },
  {
    id: "preset-zen-pomodoro",
    title: "专注番茄计时器",
    description: "纯正 Apple 极简专注计时卡片，自动持久化今日专注次数",
    stylePreset: "apple-glass",
    prompt: "做一个纯正 macOS 浅色/深色自适应专注番茄钟卡片",
    defaultW: 300,
    defaultH: 210,
    createdAt: now,
    updatedAt: now,
    html: `<div class="pomo">
  <div class="top">
    <div class="tabs">
      <button class="tab active" id="btnFocus">专注 25m</button>
      <button class="tab" id="btnBreak">休息 5m</button>
    </div>
    <span class="streak" id="streak">🍅 0</span>
  </div>
  <div class="center">
    <div class="time" id="timer">25:00</div>
    <div class="bar"><div class="fill" id="fill"></div></div>
  </div>
  <div class="actions">
    <button class="primary" id="toggleBtn">开始专注</button>
    <button class="ghost" id="resetBtn">重置</button>
  </div>
</div>`,
    css: `:root{--bg:rgba(246,247,249,0.8);--fg:#1d1d1f;--sec:#6e6e73;--track:rgba(0,0,0,0.08);--seg:rgba(0,0,0,0.06);--act:#fff;--accent:#007AFF;--bd:rgba(0,0,0,0.1);}
:root[data-theme="dark"]{--bg:rgba(34,34,37,0.8);--fg:#f5f5f7;--sec:#98989d;--track:rgba(255,255,255,0.12);--seg:rgba(255,255,255,0.08);--act:rgba(255,255,255,0.2);--accent:#0A84FF;--bd:rgba(255,255,255,0.14);}
html,body{width:100%;height:100%;margin:0;overflow:hidden;font-family:-apple-system,"SF Pro Display","PingFang SC","Segoe UI Variable",sans-serif;color:var(--fg);}
.pomo{width:100%;height:100%;box-sizing:border-box;padding:17px 19px;display:flex;flex-direction:column;justify-content:space-between;background:var(--bg);}
.top{display:flex;justify-content:space-between;align-items:center;}
.tabs{display:flex;gap:2px;background:var(--seg);padding:3px;border-radius:999px;}
.tab{border:none;background:transparent;color:var(--sec);font-size:11px;font-weight:600;padding:4px 11px;border-radius:999px;cursor:pointer;}
.tab.active{background:var(--act);color:var(--fg);box-shadow:0 1px 4px rgba(0,0,0,0.12);}
.streak{font-size:11.5px;font-weight:600;color:var(--sec);background:var(--seg);padding:3.5px 10px;border-radius:999px;}
.center{text-align:center;margin:2px 0;}
.time{font-size:clamp(34px, 14vw, 48px);font-weight:700;letter-spacing:-0.02em;font-variant-numeric:tabular-nums;}
.bar{height:5px;border-radius:999px;background:var(--track);overflow:hidden;margin-top:8px;}
.fill{height:100%;width:100%;border-radius:999px;background:var(--accent);transition:width .5s ease;}
.actions{display:flex;gap:8px;}
.primary{flex:1;border:none;border-radius:999px;padding:8px 14px;font-size:12px;font-weight:600;color:#fff;background:var(--accent);cursor:pointer;}
.ghost{border:1px solid var(--bd);background:var(--seg);color:var(--fg);border-radius:999px;padding:8px 14px;font-size:12px;font-weight:600;cursor:pointer;}`,
    js: `${THEME_SYNC_JS}
let mode = 'focus', total = 1500, left = 1500, running = false, timer = null, count = 0;
const todayKey = 'pomo_' + new Date().toISOString().slice(0,10);
const $t = document.getElementById('timer'), $f = document.getElementById('fill'), $s = document.getElementById('streak'), $btn = document.getElementById('toggleBtn');
function paint() {
  const m = String(Math.floor(left/60)).padStart(2,'0'), s = String(left%60).padStart(2,'0');
  $t.textContent = m + ':' + s;
  $f.style.width = ((left / total) * 100) + '%';
  $s.textContent = '🍅 ' + count;
  $btn.textContent = running ? '暂停' : (mode === 'focus' ? '开始专注' : '开始休息');
}
window.DeskGoat?.storage.get(todayKey).then(v => { if (typeof v === 'number') { count = v; paint(); } });
function setMode(m) {
  clearInterval(timer); running = false; mode = m; total = m === 'focus' ? 1500 : 300; left = total;
  document.getElementById('btnFocus').classList.toggle('active', m === 'focus');
  document.getElementById('btnBreak').classList.toggle('active', m === 'break');
  paint();
}
document.getElementById('btnFocus').onclick = () => setMode('focus');
document.getElementById('btnBreak').onclick = () => setMode('break');
document.getElementById('resetBtn').onclick = () => setMode(mode);
$btn.onclick = () => {
  if (running) { clearInterval(timer); running = false; paint(); return; }
  running = true; paint();
  timer = setInterval(() => {
    left--;
    if (left <= 0) {
      clearInterval(timer); running = false;
      if (mode === 'focus') { count++; window.DeskGoat?.storage.set(todayKey, count); }
      left = total;
    }
    paint();
  }, 1000);
};
paint();`,
  },
  {
    id: "preset-habit-studio",
    title: "每日微习惯打卡仪",
    description: "Apple 健康风格每日习惯打卡卡片，自动按天持久化",
    stylePreset: "apple-glass",
    prompt: "做一张 Apple 健康风格的每日微习惯打卡卡片",
    defaultW: 320,
    defaultH: 200,
    createdAt: now,
    updatedAt: now,
    html: `<div class="hab">
  <div class="hd"><div><div class="sub">DAILY RITUALS</div><div class="ttl">每日微习惯</div></div><div class="pct" id="pct">0 / 4</div></div>
  <div class="grid" id="list"></div>
</div>`,
    css: `:root{--bg:rgba(246,247,249,0.8);--fg:#1d1d1f;--sec:#6e6e73;--tile:rgba(0,0,0,0.045);--bd:rgba(0,0,0,0.08);--on-bg:rgba(52,199,89,0.16);--on-bd:#34C759;--blue:#007AFF;}
:root[data-theme="dark"]{--bg:rgba(34,34,37,0.8);--fg:#f5f5f7;--sec:#98989d;--tile:rgba(255,255,255,0.06);--bd:rgba(255,255,255,0.1);--on-bg:rgba(48,209,88,0.22);--on-bd:#30D158;--blue:#0A84FF;}
html,body{width:100%;height:100%;margin:0;overflow:hidden;font-family:-apple-system,"SF Pro Display","PingFang SC","Segoe UI Variable",sans-serif;color:var(--fg);}
.hab{width:100%;height:100%;box-sizing:border-box;padding:17px 19px;display:flex;flex-direction:column;gap:11px;background:var(--bg);}
.hd{display:flex;justify-content:space-between;align-items:center;}
.sub{font-size:9.5px;letter-spacing:.14em;color:var(--blue);font-weight:700;}
.ttl{font-size:14.5px;font-weight:700;margin-top:2px;}
.pct{font-size:11.5px;font-weight:600;padding:3.5px 10px;border-radius:999px;background:var(--tile);color:var(--fg);font-variant-numeric:tabular-nums;}
.grid{flex:1;display:grid;grid-template-columns:1fr 1fr;gap:8px;}
.pill{border:1px solid var(--bd);background:var(--tile);border-radius:14px;padding:8px 11px;display:flex;align-items:center;gap:8px;cursor:pointer;color:var(--fg);transition:all .18s;}
.pill.on{background:var(--on-bg);border-color:var(--on-bd);}
.ic{font-size:16px;} .nm{font-size:12px;font-weight:600;}`,
    js: `${THEME_SYNC_JS}
const items=[{id:'water',ic:'💧',nm:'饮水 2000ml'},{id:'read',ic:'📖',nm:'深度阅读 30m'},{id:'move',ic:'🏃',nm:'拉伸运动'},{id:'sleep',ic:'🌙',nm:'23:30 休眠'}];
const key='habits_'+new Date().toISOString().slice(0,10);
let state={};
function render(){
  const list=document.getElementById('list'); list.innerHTML='';
  let done=0;
  items.forEach(it=>{
    const on=!!state[it.id]; if(on) done++;
    const btn=document.createElement('button');
    btn.className='pill'+(on?' on':'');
    btn.innerHTML='<span class="ic">'+it.ic+'</span><span class="nm">'+it.nm+'</span>';
    btn.onclick=()=>{ state[it.id]=!state[it.id]; window.DeskGoat?.storage.set(key, state); render(); };
    list.appendChild(btn);
  });
  document.getElementById('pct').textContent = done + ' / ' + items.length;
}
window.DeskGoat?.storage.get(key).then(v=>{ if(v && typeof v==='object') state=v; render(); });
render();`,
  },
  {
    id: "preset-nothing-todos",
    title: "Nothing 点阵待办速览",
    description: "极简黑白红点阵美学，实时双向联动桌面待办数据",
    stylePreset: "nothing-dot",
    prompt: "以 Nothing OS 工业黑白红点阵风格制作与 DeskGoat 待办数据同步的快捷卡片",
    defaultW: 320,
    defaultH: 215,
    createdAt: now,
    updatedAt: now,
    html: `<div class="nd">
  <div class="bar"><span class="logo">DESKGOAT // TASKS</span><span class="red-dot" id="cnt">00</span></div>
  <div class="items" id="items"></div>
</div>`,
    css: `html,body{width:100%;height:100%;margin:0;overflow:hidden;font-family:"Consolas","Segoe UI",monospace;color:#f5f5f5;}
.nd{width:100%;height:100%;box-sizing:border-box;padding:17px 19px;display:flex;flex-direction:column;gap:10px;
  background:radial-gradient(rgba(255,255,255,0.09) 1px, transparent 1px), #161618; background-size:14px 14px;}
.bar{display:flex;justify-content:space-between;align-items:center;border-bottom:1px dashed rgba(255,255,255,0.16);padding-bottom:8px;}
.logo{font-size:11px;letter-spacing:0.16em;font-weight:700;}
.red-dot{font-size:11px;font-weight:700;background:#ff3b30;color:#fff;padding:2.5px 9px;border-radius:999px;}
.items{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:6px;}
.row{display:flex;align-items:center;gap:9px;padding:7px 11px;border-radius:999px;background:rgba(255,255,255,0.06);cursor:pointer;font-size:12px;}
.row:hover{background:rgba(255,255,255,0.12);}
.chk{width:15px;height:15px;border-radius:999px;border:1.5px solid rgba(255,255,255,0.45);display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:10px;}
.row.done .chk{background:#ff3b30;border-color:#ff3b30;}
.row.done .tx{text-decoration:line-through;opacity:.48;}
.tx{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.empty{color:#737373;font-size:12px;text-align:center;margin:auto;}`,
    js: `async function load(){
  const todos = (await window.DeskGoat?.getTodos()) || [];
  const open = todos.filter(t => !t.done);
  document.getElementById('cnt').textContent = String(open.length).padStart(2,'0');
  const box = document.getElementById('items');
  if (!todos.length) { box.innerHTML = '<div class="empty">NO ACTIVE TASKS</div>'; return; }
  box.innerHTML = '';
  todos.slice(0,5).forEach(t => {
    const el = document.createElement('div');
    el.className = 'row' + (t.done ? ' done' : '');
    el.innerHTML = '<span class="chk">'+(t.done?'✓':'')+'</span><span class="tx"></span>';
    el.querySelector('.tx').textContent = t.title;
    el.onclick = () => { window.DeskGoat?.toggleTodo(t.id); setTimeout(load, 220); };
    box.appendChild(el);
  });
}
load(); setInterval(load, 3000);`,
  },
  {
    id: "preset-cyber-launchpad",
    title: "Safari 快捷书签板",
    description: "Apple Safari 极简风格网页直达面板，支持浅色/深色自适应",
    stylePreset: "apple-glass",
    prompt: "做一个 macOS Safari 极简风格的快捷网页启动面板",
    defaultW: 332,
    defaultH: 185,
    createdAt: now,
    updatedAt: now,
    html: `<div class="lp">
  <div class="hd"><span>QUICK BOOKMARKS</span><span class="tag">WEB</span></div>
  <div class="links">
    <button class="lk" data-url="https://github.com"><b>GitHub</b><span>代码托管</span></button>
    <button class="lk" data-url="https://chat.deepseek.com"><b>DeepSeek</b><span>AI 助手</span></button>
    <button class="lk" data-url="https://www.bilibili.com"><b>Bilibili</b><span>知识与影音</span></button>
    <button class="lk" data-url="https://developer.mozilla.org"><b>MDN Docs</b><span>开发手册</span></button>
  </div>
</div>`,
    css: `:root{--bg:rgba(246,247,249,0.8);--fg:#1d1d1f;--sec:#6e6e73;--tile:rgba(0,0,0,0.045);--bd:rgba(0,0,0,0.08);--blue:#007AFF;}
:root[data-theme="dark"]{--bg:rgba(34,34,37,0.8);--fg:#f5f5f7;--sec:#98989d;--tile:rgba(255,255,255,0.06);--bd:rgba(255,255,255,0.1);--blue:#0A84FF;}
html,body{width:100%;height:100%;margin:0;overflow:hidden;font-family:-apple-system,"SF Pro Display","PingFang SC","Segoe UI Variable",sans-serif;color:var(--fg);}
.lp{width:100%;height:100%;box-sizing:border-box;padding:17px 19px;display:flex;flex-direction:column;gap:10px;background:var(--bg);}
.hd{display:flex;justify-content:space-between;align-items:center;font-size:10px;letter-spacing:.14em;font-weight:700;color:var(--blue);}
.tag{padding:2px 8px;border-radius:999px;background:var(--tile);color:var(--sec);font-size:9px;}
.links{flex:1;display:grid;grid-template-columns:1fr 1fr;gap:8px;}
.lk{border:1px solid var(--bd);background:var(--tile);border-radius:14px;padding:8px 12px;text-align:left;cursor:pointer;display:flex;flex-direction:column;justify-content:center;transition:all .16s;}
.lk b{font-size:12.5px;color:var(--fg);} .lk span{font-size:10.5px;color:var(--sec);margin-top:2px;}
.lk:hover{border-color:var(--blue);}`,
    js: `${THEME_SYNC_JS}
document.querySelectorAll('.lk').forEach(b=>{ b.onclick=()=>window.DeskGoat?.openUrl(b.dataset.url); });`,
  },
];
