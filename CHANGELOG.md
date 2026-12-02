# Changelog

All notable changes to **DeskGoat** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/lang/zh-CN/).

## [1.5.1] - 2026-12-02

### Added & Improved (Usability + Unified Easy-Series `DG` Brand Icon)
- **全新 Easy 系列统一品牌图标（`DG` · 钢蓝配色）**：
  - 使用 `easy-logo-generator` 规范全新设计 2048×2048 矢量母版（彩色钢蓝/天蓝/青蓝/深海蓝折纸几何色块叠加 + 中央黑色圆角方块 + 白色大写 `DG` + 终端光标下划线），零依赖导出全尺寸 Windows `.ico`（16–256px 7 档）、系统托盘 `.ico`、Tauri 全套 Retina PNG 与应用内品牌徽章（顶部菜单栏、系统偏好设置、关于页、快捷指南统一焕新），并同步登记至 Easy 系列色板档案。
- **使用易用性全面升级（高频功能触手可及，零记忆负担）**：
  - **全新「快捷使用指南与全局热键速查」面板（`F1` / 菜单栏 `?` 按钮 / Spotlight `快捷键`）**：一屏聚合 6 大高频一键入口、全部 7 组全局热键速查，以及**「一键归位全部桌面组件」**（外接显示器或 DPI 切换后组件跑出屏幕时一键找回）。
  - **Spotlight 全局搜索升级**：输入框正下方新增可点击**快捷指令标签栏**（`🛠️ 建 CLI 卡` / `📝 随心记` / `✅ 速记待办` / `📋 剪贴板` / `⏱️ 时间戳` / `🦞 工具中心` / `❓ 快捷键`），无需死记前缀；新增 `cli <需求>` / `工具卡 <需求>` 指令，回车直接生成并放上桌面 CLI 工具卡片。
  - **桌宠对话抽屉常驻高频快捷栏**：输入框上方常驻 `🛠️ 建 CLI 卡` / `🦞 自动化` / `📝 随心记` / `🧹 整理桌面` / `⚙️ 工具中心` 快捷按钮，高频操作一键直达。
  - **新建格子弹窗集成一键 CLI 工具卡**：点击 `+ 新建格子` 弹窗底部可直接一句话生成并上桌 CLI 工具卡片或一键放置已有卡片。
  - **多屏 / 分辨率变更防丢保护与布局保护**：监听窗口尺寸变化自动将越界桌面组件与桌宠轻柔拉回可视区；切换内置排版方案时自动保留已放置的桌面 CLI 工具卡片；Windows 原生系统托盘右键菜单补充「📝 随心记 (`Alt+M`)」与「🦞 工具 CLI 卡片与小龙虾自动化」入口。

## [1.5.0] - 2026-12-01

### Added
- **扩展「工具 CLI」接入注册中心 + 零进程开销桌面「CLI 工具卡片」**：
  - 自动探测本机已安装的 20+ 常用开发、容器运维、音视频与系统 CLI 工具（`git`、`docker`、`kubectl`、`ffmpeg`、`node`、`pnpm`、`npm`、`python`、`cargo`、`mvn`、`adb`、`gh`、`curl`、`rg`、`fd`、`7z`、`winget`、`ssh`、`ollama`、`powershell`、`deskgoat-cli`），同时支持**自定义接入任意本机 CLI 工具或脚本**（持久化至 SQLite `custom_tool_clis` 表）。
  - 全新原生零 iframe **「CLI 工具快捷卡片」（`CliToolCardWidget`）**：不增加任何 WebView2 进程与显存开销，支持动态参数输入（含本地文件/目录选择器）、工作目录切换、修改类命令安全二次确认护栏、超时自动强杀保护、Windows UTF-8/GBK 控制台输出无乱码解码，以及结果一键复制 / 写入随心记 / 转为桌面待办。
- **桌宠对话 / AI 对话一键生成 CLI 工具卡片**：
  - 在**桌宠对话抽屉**或**小龙虾控制中心**直接用自然语言提问（如「帮我生成一个 Docker 容器运维卡片」「用 ffmpeg 做一个视频压缩卡片」「生成一个 cURL 接口测试卡」），已配置大模型时结合本机已装 CLI 智能编排，未配置 API Key 时也可通过内置零 Key 引擎毫秒级生成并一键固定到桌面。
- **轻量化「小龙虾 PicoClaw」多步 CLI 自动化流水线**：
  - 新增本地持久化 `cli_automations` 多步自动化引擎，内置「每日系统健康巡检」「项目代码状态速览」「一键轻装瘦身」模板并支持可视化自定义串联任意已接入的工具 CLI 与小龙虾内置巡检，支持步骤输出回溯、日志审计、一键转存随心记及桌宠/CLI/MCP 触发。
- **原生 CLI & MCP Server 升级至 30 工具 + 9 类资源**：
  - `deskgoat-cli` 新增 `tools`、`tool-run`、`cli-cards`、`cli-card-gen`、`automations`、`automation-run` 命令；MCP Server 新增 `deskgoat_list_tool_clis`、`deskgoat_run_tool_cli`、`deskgoat_generate_cli_card`、`deskgoat_list_automations`、`deskgoat_run_automation` 工具与 `deskgoat://tool-clis`、`deskgoat://automations` 资源。
- **全新「性能节能与交互」精细配置中心**：
  - 新增 **极速炫彩 / 智能均衡 / 极致低耗省电** 三档性能模式、实时 Rust 核心内存诊断与**一键释放闲置工作集内存**；支持自定义硬件采样间隔（`1.5s–10s`）、遮挡自动内存裁剪、全局动效开关、Dock 悬停放大开关、Dock 右侧负载胶囊显隐、Dock 收起延迟（`150–1200ms`）、IM 横幅开关与停留时长（`3–12s`）、未读图标弹跳开关、双击桌面空白快捷动作与 CLI 修改类操作安全确认护栏。

### Improved (Stability & Lower Resource Footprint)
- **GPU / 内存与后台 CPU 占用大幅压低**：
  - 移除根视图与 Dock 30+ 图标上的常驻 `will-change: transform` 合成层保留，显著降低 WebView2 GPU 进程常驻显存/私有内存；极致低耗模式下跳过壁纸毛玻璃 Canvas 烘焙。
  - `tray_bridge.rs` 复用单一持久化 `sysinfo::System` 实例并将缓存 TTL 提升至 `12s`（Dock 托盘轮询降频至 `30s` 且隐藏时零触发）；`monitor.rs` 在 Dock 隐藏时深度降频窗口枚举并停止无效 IPC 推送，遮挡与原生待机自动触发 `SetProcessWorkingSetSizeEx` 回收闲置冷页。
  - SQLite 启用 `busy_timeout = 5000` + `cache_size = -2000` + `temp_store = MEMORY` 杜绝并发写入锁冲突；桌面所有组件接入 `WidgetErrorBoundary` 异常隔离保护。

## [1.4.1] - 2026-12-01

### Fixed (Critical Stability & Window-Restore Hotfix)
- **彻底根治最小化到 Dock 栏或后台托盘的应用再次打开时卡死 / 白屏 / 无法点击问题**：
  - **禁止跨进程强行 `ShowWindow(SW_SHOW)` 隐藏内部窗口**：现代应用（微信 4.0 Qt、QQNT、新点即时通讯、Electron/Chromium、VS Code、Antigravity、WPS 等）隐藏到托盘时会挂起 GPU/WebView 合成表面并保留不可见辅助窗口；现已全面禁止从外部强行显影 `!IsWindowVisible` 隐藏句柄，纯托盘后台应用改为通过规范 `ShellExecuteW` 触发应用自身单实例原生唤醒，零白屏、零假死。
  - **彻底消除跨进程同步 `ShowWindow` 与 `AttachThreadInput` 死锁**：全新 `activate_foreign_window` 引擎全面改用非阻塞 **`ShowWindowAsync`** + **`SwitchToThisWindow(..., true)`**（Windows 原生 Alt+Tab / 任务栏切换路径）+ **`IsHungAppWindow`** 假死免疫检测，完全移除跨进程 `AttachThreadInput` 输入队列锁定。
  - **模态弹窗感知（`GetLastActivePopup`）**：当应用存在未关闭的模态对话框（如保存/设置/确认弹窗）时，自动激活最顶层活跃弹窗而非被禁用的父窗口，彻底杜绝「窗口切出来却点击无响应」现象。
  - **全量 Win32 / Shell / Core Audio 命令异步化与后台线程零阻塞**：`toggle_running_window`、`minimize_running_window`、`close_running_window`、`open_safe_url`、`reveal_in_explorer`、`search_spotlight`、`get_audio_state`、`set_master_volume`、`set_master_mute`、`trigger_demo_unread_alert` 全部迁移至 `tokio::task::spawn_blocking`；后台监控与 Dock 避让线程全面升级为 `ShowWindowAsync` + `SWP_ASYNCWINDOWPOS`。
  - **原子唤出防二次还原竞争 + 离屏假隐藏过滤 + 工作目录与 STA COM 规范化 + Dock 防误触连点**：`activate_foreign_window` 单次原子调用 `SwitchToThisWindow(..., true)` 避免最小化自最大化窗口的双重还原竞争；窗口枚举自动过滤离屏隐藏句柄（如 `-32000, -32000`）与 `<60×40` 透明/浮层辅助窗口并优选主窗口；`ShellExecuteW` 线程执行前初始化 `COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE` 并自动传入目标程序所在目录作为 `lpDirectory`；点击失效或刚缩入托盘的 Dock 窗口自动降级走托盘安全唤醒；Dock 图标新增 `380ms` 防误触连点保护。

## [1.4.0] - 2026-12-01

### Added
- **整合轻量化「小龙虾 PicoClaw」运维整理引擎 + 第 9 款旗舰桌宠「小龙虾 Pico」**：
  - 全新内置零空闲占用的 Rust 小龙虾引擎（同时支持自动探测并联动本机外置 `picoclaw` 二进制）：
    - **日常文件自动整理（先预览 · 后归类 · 随时一键撤销还原）**：支持按文件类型（文档/图片/音视频/压缩包/安装包/代码）或修改月份（`YYYY-MM`）整理下载目录、文档目录或任意自定义目录；内置安全护栏（禁止触碰系统根目录、`.git` 仓库、隐藏文件与下载中临时文件），完整落盘移动日志并支持一键原路还原。
    - **安全运维巡检与审计日志**：支持本机磁盘空间巡检、常见开发端口（`3000/5173/1420/8080/11434` 等）占用扫描、项目 Git 状态/提交记录/安全快进拉取（`git pull --ff-only`）以及过期临时缓存清理。
  - **与桌面宠物深度融合**：新增第 9 款 Retina 矢量萌宠 **「小龙虾 Pico (`pet-pico`)」**；桌宠对话抽屉全新升级为 **`💬 AI 对话` | `🦞 小龙虾运维` | `📝 随心记`** 三模合一面板，无论是否配置第三方 API Key，均可直接语音/文字指令触发记随心记、建待办、查项目进度、巡检磁盘端口与整理下载文件。
- **随心记（Quick Memo）全链路上线（`Alt + M`）**：
  - 新增本地 SQLite `quick_memos` 持久化表与独立桌面「随心记」毛玻璃小组件（支持自动解析 `#标签`、彩色标识条、置顶收藏、关键词与标签筛选、一键转为桌面待办、一键复制）；全面打通全局热键 `Alt + M`、桌宠抽屉、Spotlight（`memo <内容>`）、原生 CLI（`memos` / `memo-add`）与 MCP 工具。
- **合规外部 AI CLI & MCP 开发项目进度管理中心（Antigravity `agy` / PicoClaw / Claude Code / Codex / Gemini CLI）**：
  - **零配额本地 Git 进度总览**：登记任意开发项目目录，纯本地即时展示当前分支、未提交文件数、领先/落后提交数、技术栈标签、版本号与最近 5 条提交记录。
  - **100% 合规调用官方原生 CLI（绝不抓取 Token / 绝不后台刷接口 / 绝无封号风险）**：自动探测本机官方安装的 `agy`（Google Antigravity CLI）、`picoclaw`、`claude`、`codex`、`gemini`，仅在用户主动提问时以安全只读模式（`agy --print --mode plan`）分析项目进度，或一键打开 Windows Terminal 交互开发；支持将 AI 总结一键存入「随心记」或拆解为桌面待办。
  - **一键官方接入 Antigravity MCP**：内置执行官方 `agy mcp add deskgoat ...` 按钮；DeskGoat 原生 MCP Server 同步扩充至 **25 个工具 + 7 类桌面资源**（新增随心记读写、开发项目列表与 Git 进度巡检、安全运维巡检）。

### Fixed & Improved
- **彻底修复办公软件单条消息触发多条桌面提醒的 Bug**：
  - 统一规范化全部企业/办公 IM 应用键（如 `EpointIM.exe` / `Epoint.IM.Client` / `新点即时通讯` 统一归并至 `epoint`，`WeChat` / `Weixin` / `微信` 归并至 `wechat`），根除同一应用拆分成多条提醒的隐患。
  - 引入毫秒级多信号突发合并（`HSHELL_FLASH` 10 秒闪烁脉冲防重 + `wpndatabase.db` 2 秒同桶去重 + 跨信号 6.5 秒合并）与单源唯一浮窗推送门控，彻底确保 **1 条新消息 = 严格 1 个角标（`1`）+ 1 次浮窗横幅 + 1 次桌宠提示**。
- **低配置电脑与多应用 Dock 栏防拥挤深度优化**：
  - **Dock 栏数量上限 + 丝滑横向滚动轨道**：新增「Dock 中间运行/驻留应用上限」（默认 `10` 个，支持 `4–24` 自由调节）与更严格的跨区规范键去重（杜绝重复图标占位）；锁定 Dock 舒适图标尺寸绝不再压扁成超小图标，当固定与运行应用较多时中间轨道自动支持**鼠标滚轮丝滑横向滚动** + 左右轻巧滚动箭头 + 非裁剪悬浮提示。
  - **低配省电轻量模式（Low-Spec Mode）& 舒展防拥挤布局**：设置中新增「低配电脑省电轻量模式」一键关闭高开销实时模糊与 Dock 弹簧阴影并降低后台巡检频率；布局预设新增「舒展低配防拥挤（小屏推荐）」双列留白排版。

## [1.3.0] - 2026-11-30

### Added
- **原生命令行工具（`deskgoat-cli.exe`）与标准 MCP Server（20 个工具 + 5 类资源，支持大模型 Agent 深度接入）**：
  - 内置经过 256-bit 随机令牌鉴权的本地回环 IPC 桥接服务（`127.0.0.1:19784`，空闲 0.00% CPU），安全落盘至 `%APPDATA%\DeskGoat\bridge.json`（退出自动清理）。
  - 提供独立控制台二进制 `deskgoat-cli.exe`（启动 `<15ms`，同时支持 `DeskGoat.exe --cli` / `--mcp`），支持 `--json` 机器可读输出及运行中热控 + 离线 SQLite 降级查询，涵盖 `status`、`windows`、`tray`、`alerts`、`todo`、`clipboard`、`pet`、`dock`、`theme`、`volume`、`search`、`mcp`、`mcp-config` 全套子命令。
  - 完整实现 Model Context Protocol (`2024-11-05`) JSON-RPC 2.0 Stdio 服务端，原生暴露 **20 个可控桌面工具**（系统状态、窗口激活/最小化/关闭、托盘唤出、IM 未读查询/演示/清除、待办增删查切、剪贴板读取与写入、AI 桌宠气泡播报与自定义 SVG 桌宠创建、Dock 列表与智能启动、外观切换、音量调节、Spotlight 搜索、安全退出等）与 **5 类实时桌面资源**（`deskgoat://status`、`windows`、`alerts`、`todos`、`pets`），可直接接入 Claude Desktop、Cursor、Antigravity、Windsurf、Cline 等任意支持 MCP 的 AI 客户端。
  - 在「系统偏好设置 → AI 模型引擎」新增 **CLI & MCP 大模型工具接入卡片**，实时显示本地桥接状态并支持一键复制标准 MCP 配置 JSON 与 CLI 命令。
- **AI 桌面宠物工坊全面扩容（内置 8 款高精 Retina 矢量桌宠 + 风格与配饰定制 + 多轮迭代优化）**：
  - 新增 4 款全新多态微动画 Retina 矢量桌宠：**水豚鲁比 (Capy)**、**量子章鱼 (Nova)**、**赛博狐狸 (Kitsune)** 与 **云朵龙 (Puff)**（内置桌宠由 4 款扩充至 **8 款**，零额外 WebView2 进程）。
  - AI 造宠支持选择 **画风预设**（可爱萌系 / 赛博霓虹 / 像素复古 / 软萌流体 / 极简线条）、自由勾选 **配饰标签**（墨镜 / 耳机 / 皇冠 / 蝴蝶结 / 咖啡杯 / 魔法帽等），并支持对当前已生成桌宠进行**自然语言多轮微调迭代**；同时支持外部大模型通过 MCP `deskgoat_create_pet` 直接创造并部署新桌宠。
- **实时高频 IM 消息提醒引擎（`<5ms` 事件推送 + 顶部浮窗横幅 + 桌宠气泡联动）**：
  - Win32 `HSHELL_FLASH` 钩子事件直通即时广播 `im-unread-updated` 与 `im-new-message`（无需等待轮询），后端轮询节拍同步优化至 `480ms / 720ms`（空闲 0 IPC）。
  - 新增苹果风右上角 **实时消息提醒浮窗横幅**（点击直达对应聊天窗口并消除红点），桌面宠物自动弹出联动消息提示气泡并轻盈跳跃；Dock 栏红点角标扩容至醒目 `20px` 高对比度徽章。

### Fixed & Improved
- **全面放大 Dock 图标栏与顶部系统托盘图标尺寸，并新增缩放滑块**：
  - Dock 窗口净空扩大（最大宽度 `2200px`、常规高 `156px`、菜单展开 `370px`），默认 Dock 图标显著放大且支持视口自适应防裁剪（1280px 高分屏仍保持 `46–50px` 饱满图标与 0 右侧截断，1080p/2K/4K 屏可达 `56–62px`）；在「系统偏好设置 → 外观与质感」新增 `Dock 图标栏目大小缩放`（`85%–135%`）实时调节滑块。
  - 顶部菜单栏高度提升至 `38px`，系统托盘区直接展示更大更清晰的 `22px` Retina 应用图标（最多 6 个），点击展开的托盘弹窗加宽至 `360px` 并采用 `36px` 大图标网格，兼顾 1280px 高分屏的完整右侧时钟与工具展示。
- **彻底解决点击托盘或 Dock 重复新开已有软件的问题**：
  - 新增 Win32 COM `IShellLinkW` 快捷方式目标解析器与全进程/隐藏托盘窗口智能检索引擎（`focus_app_by_pid_or_exe`），支持跨子进程（如微信 / Weixin 4.0、新点即时通讯、企业微信、QQ、Chrome、VS Code 等）及最小化到系统托盘的隐藏窗口精准命中；通过 `AllowSetForegroundWindow` + `AttachThreadInput` + `SetForegroundWindow` 强制稳定切回前台，绝不重复新开实例（如需多开可通过 Dock 右键「新建独立窗口」）。
- **彻底修复右上角搜索等功能偶发失效与软件偶发卡死无法退出问题**：
  - 定位并根治 Tauri v2 Windows 平台在同步命令主 UI 线程中懒创建 `"search"` WebviewWindow 引发的消息循环死锁：将 Spotlight 窗口懒创建迁移至独立后台线程并加并发锁保护，所有重量级 Win32/磁盘/托盘命令统一改为异步 `spawn_blocking`（并引入 3 秒托盘枚举缓存）。
  - 消除顶部菜单栏拖动区事件遮挡（将 `data-tauri-drag-region` 精准限定于中部空白弹性区），提升菜单栏层级至 `z-[1100]`，并加入 380ms Spotlight 焦点防误关保护窗与前台状态智能切换。
  - 移除 `SPI_SETWORKAREA` 中易被第三方假死窗口阻塞的 `SPIF_SENDCHANGE` 同步广播，切换任务栏隐藏至非阻塞 `ShowWindowAsync`，新增 `cleanup_desktop_for_exit`（自动摘除 Win32 Subclass、解绑桌面宿主并恢复任务栏）与带 1200ms 兜底看门狗的 `graceful_exit` 安全退出机制（实测 `<120ms` 干净退出，绝不假死残留）。

## [1.2.1] - 2026-11-30

### Fixed & Improved
- **彻底修复全局右键菜单显示不全 / 被截断问题**：
  - **Dock 栏右键菜单动态扩高**：打开 Dock 任意右键菜单时原生动态扩展 Dock 窗口净空（`134px` ↔ `340px`），关闭 / 按 `Esc` / 失焦后瞬间回缩，零截断且平时零额外点击拦截；同步隐藏悬停提示避免重叠，并支持水平防溢出与顶部/底部双停靠方向自适应。
  - **桌面格子与空白桌面右键菜单全局 Portal + 视口防溢出**：新增通用 `ContextMenuPortal` 组件挂载至 `document.body`，彻底突破桌面格子 `transform` 与 `overflow: hidden` 裁剪限制，靠近屏幕底部或右侧右键时自动向上/向左翻转完整展示。
- **大幅扩充底部中间 Dock「驻留应用」容量与自适应排版**：
  - Dock 窗口最大逻辑宽度由 `1200px` 提升至 `1860px`（按显示器宽度自动钳制不溢出）；运行中窗口上限由 `6` 个提升至 `18` 个（Rust 枚举上限 `12` → `28`）。
  - 底部中间区域新增**后台托盘驻留应用**展示（最多 `10` 个，去重后优先置前未读消息应用），微信、新点即时通讯、QQ、企业微信等最小化至托盘后仍常驻 Dock 底部中间，单击直达唤出、右键支持直接固定到 Dock；当图标超过 22 / 30 个时自动微调图标密度与间距，容纳更多驻留应用而不拥挤。

## [1.2.0] - 2026-11-30

### Added
- **通讯软件实时未读消息动效提醒（微信 / 新点即时通讯 / 企业微信 / QQ / 飞书 / 钉钉 / Slack / Teams / Foxmail 等）**：
  - 全原生 Rust 多信号零空闲 CPU 监听引擎：融合 Win32 `RegisterShellHookWindow`（捕获后台窗口 `HSHELL_FLASH` 任务栏闪烁事件，激活即自动消除）、通讯窗口标题未读数解析（支持 `(3)`、`（12）`、`[5条]`、`N条新消息` 等格式）以及 Windows 通知库 `wpndatabase.db` 只读增量变更监听（基于文件 mtime 门控，空闲 0% CPU）。
  - **Dock 栏 & 顶部菜单栏双通道动效**：收到新消息时，对应应用图标立即展示苹果风红色数字角标 + 脉冲扩散光环 + 柔和弹跳动效（无未读时 0% GPU 零重绘）；即使通讯软件最小化到系统托盘且未固定到 Dock，也会在 Dock 与顶部菜单栏实时弹出红点提醒胶囊，点击即可直达窗口并清除未读。
- **自建应用发布平台（DownloadCenter）原生灰度增量自动更新**：
  - 完整接入 `https://www.clblog.online/dl` 的 `stable` / `beta` 灰度更新通道：本地 SQLite 持久化生成匿名随机 UUID 并派生固定灰度分组 `0–99`（零 PII 上报），支持服务端在线动态调节 `0%–100%` 灰度放量。
  - 原生 Rust FastCDC 差异块增量下载器：仅下载缺失的 SHA-256 差异块、逐块与完整文件双重 SHA-256 校验、自动原子热替换并带 `.bak` 失败回滚（若安装于管理员权限目录则自动降级拉起 SHA-256 校验后的官方 NSIS 安装包）。
  - 在「系统偏好设置 → 关于与灰度更新」中集成匿名灰度分组显示、通道切换、启动静默检查开关、一键检查更新与实时增量下载进度条，命中灰度放量时在顶部菜单栏展示轻量化 `vX.Y.Z` 提示胶囊。

## [1.1.0] - 2026-11-30

### Added
- **一键退回原生 Windows 模式 & 双向丝滑切换（`Alt + Shift + W`）**：支持从顶部菜单栏、控制中心、Dock 栏、Spotlight 或系统托盘一键退回原生 Windows 桌面——触发 GPU 缩放淡出动画后完全释放任务栏阻断、还原原生桌面图标并退守系统托盘（0% 空闲 CPU 休眠）；单击系统托盘图标或按 `Alt + Shift + W` 即可丝滑动画切回 DeskGoat 桌面。
- **Windows 账号与电源管理 + 系统高频工具覆盖**：顶部左侧仿 macOS 系统菜单新增当前 Windows 账户与主机信息卡片，完整集成**锁屏、熄屏省电、系统睡眠、注销账号、重新启动、关机**（高危项均配备防误触确认弹窗且自动还原任务栏）以及 Windows 设置、控制面板、终端、屏幕截图、任务管理器、设备管理器等原生入口。
- **全方位「固定到 Dock」升级**：新增独立「固定应用与管理 Dock 栏」弹窗（支持搜索固定全部桌面/开始菜单及运行中软件、添加本地文件/文件夹/网址、排序与管理）；支持直接从 Windows 资源管理器把任意文件/文件夹拖放到 Dock 栏立即固定；右键已固定图标新增左移/右移/资源管理器定位。
- **AI 桌面宠物 & AI 智能对话入口（零额外 WebView2 进程）**：内置 4 款 Retina 纯矢量多态微动画桌宠（小山羊 Goaty / 星云猫 Mochi / 极客机器人 Byte / 元气柴犬 Kibo），支持自由拖拽、缩放、抚摸互动与全屏自动 0% GPU 休眠；支持接入任意大模型**一句话 AI 创造专属矢量桌宠与人设**（内置严格 SVG 安全清洗）；点击桌宠或按 `Alt + P` 展开毛玻璃流式多轮 AI 对话窗（SQLite 持久化），支持结合电脑实时硬件上下文问答并联动执行桌面操作（新建待办、切主题、调音量、整理桌面、打开系统工具等，未配置 API Key 时亦内置本地智能指令引擎）。

## [1.0.0] - 2026-11-29

### Added
- **macOS 级桌面视觉与外观体系**：内置浅色瓷白毛玻璃、纯正中性深空灰暗色与极简通透三套材质，搭配优胜美地 / 索诺玛实景壁纸，支持景深虚化、圆角曲率、不透明度实时微调，以及日出浅色 / 日落深空灰自动切换。
- **非破坏性智能桌面格子（Pro）**：自动扫描本机与公共桌面并通过 `IShellItemImageFactory` 提取 128×128 高清图标；支持高密度网格/紧凑列表切换、格子内瞬时搜索、按名称 A→Z / 按类型一键排序、资源管理器原生文件拖放、跨格子拖动、双击标题栏卷起收纳与自定义多套布局方案存档切换。
- **磁盘文件夹映射格（Folder Portal）**：将任意本地目录直接映射为桌面格子，支持可点击层级面包屑导航与一键调用 Windows Terminal (`wt.exe`) 打开当前目录。
- **原生 macOS 控制中心 & Windows Core Audio 硬件直连**：顶部菜单栏实时展示系统音量与静音状态，鼠标悬停滚轮直接 ±4% 调节主音量；点击展开控制中心浮层，支持无极音量滑块、全局媒体播放控制（上一曲/播放暂停/下一曲）、立即锁屏、熄屏省电、任务管理器与 Win+A 原生控制中心直达。
- **事件驱动原生剪贴板历史管理器（`Alt+V`）**：基于 Win32 `AddClipboardFormatListener` 隐藏消息窗口实现零轮询捕获（空闲 0% CPU），SQLite 自动去重保留 60 条历史记录，支持收藏置顶、搜索过滤、一键复制、单条删除与清空未收藏。
- **全局毫秒级 Spotlight 搜索（`Alt+Space`）**：融合运行中窗口直达、桌面与开始菜单应用模糊检索、历史剪贴板搜索（`cb`）、算术计算器（`=`）、Unix 时间戳工具（`ts`）、速记待办（`todo`）、网页快捷检索（`bd`/`g`/`gh`/`bi`）与系统电源指令（`lock`/`sleep`/`taskmgr`/`tray`）。
- **悬浮弹簧 Dock 栏 & Win11 24H2 深度任务栏阻断**：独立置顶无边框 Dock 栏内置「此电脑」快捷入口、运行中窗口实时切换与全屏/触边防遮挡自动隐藏；4 层任务栏深度阻断配合独立 `--taskbar-guard` 内核守护进程（强杀亦可 100% 恢复原生任务栏）及 `Alt+T` 临时呼出原生托盘，顶部菜单栏原生镜像显示 Windows 系统托盘应用。
- **AI 创意卡片工坊**：内置 6 款旗舰级桌面卡片，原生直连 DeepSeek / 通义千问 / OpenAI / 本地 Ollama 等兼容接口，支持自然语言生成、对话迭代与 `<iframe sandbox="allow-scripts">` 安全沙盒运行；内置性能监控与数字时钟卡片采用原生零 OOPIF 快路径大幅降低内存占用。
- **待办提醒与离线农历日历**：待办 / 今日 / 已办三视图与 1900–2100 年纯离线农历、干支生肖、二十四节气、日程圆点双向联动。
- **低占用图片 / 4K 视频壁纸与本地 SQLite 备份**：Rust `dgmedia://` 协议支持 HTTP 206 分片流式播放与全屏/电池自动暂停省电；支持共享预烘焙毛玻璃贴图降低 GPU 占用；全量数据落盘 `%APPDATA%\DeskGoat\deskgoat.db`，支持滚动快照与 `.deskgoat.json` 一键导出恢复。
- **系统偏好设置内「关于 DeskGoat / 联系作者」模块**：动态读取应用版本号并展示作者信息、个人主页、问题反馈入口与 MIT 协议。
