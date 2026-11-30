# DeskGoat

**DeskGoat** 是一款基于 **Rust + Tauri v2 + Win32 原生引擎** 打造的 Windows 10 / 11（全面兼容 Windows 11 24H2 / 25H2）现代化 macOS 风格桌面助手，兼顾通透克制的毛玻璃质感、系统级效率工具与轻量化资源占用。

- **开源协议**：MIT
- **作者**：Caoyuhao（[个人主页](https://www.clblog.online)）
- **仓库地址**：[GitHub](https://github.com/FortC/DeskGoat) · [Gitee](https://gitee.com/caoyuhao97/DeskGoat)

---

## 核心功能

### 1. macOS 质感桌面与自适配外观
- 内置 **macOS 浅色瓷白毛玻璃**、**纯正中性深空灰暗色** 与 **极简通透** 三套材质，搭配高清实景壁纸。
- 支持窗口不透明度、模糊半径、圆角曲率、景深投影与壁纸远景虚化实时微调，支持 **07:00–19:00 日出浅色 / 夜间深空灰自动切换**。
- 静态与预设壁纸采用共享预烘焙毛玻璃底图技术，无需在每个窗口重复执行昂贵的 GPU 实时模糊，大幅压低显存与 GPU 占用。

### 2. 智能桌面格子 Pro & 磁盘文件夹映射
- **非破坏性智能归类**：扫描用户与公共桌面并提取 128×128 Retina 高清 Shell 图标，自动归入常用软件 / 开发工具 / 办公文档 / 影音设计等分类格子，**绝不挪动或删除原始磁盘文件**。
- **高效格子交互**：支持格子内**瞬时搜索过滤**、**按名称 A→Z / 按类型一键排序**、**从 Windows 资源管理器直接拖放文件入格**、高密度网格 / 紧凑列表切换、跨格子拖动、双击卷起收纳，以及多套桌面布局方案一键保存与切换。
- **文件夹映射格（Folder Portal）**：将任意本地目录映射为桌面格子，支持**可点击层级面包屑导航**与一键调用 **Windows Terminal** 打开当前目录。

### 3. 原生 macOS 控制中心 & Core Audio 硬件直连
- 通过 Win32 COM Core Audio (`IMMDeviceEnumerator` / `IAudioEndpointVolume`) 直接控制系统主音量：顶部菜单栏实时显示音量状态，**鼠标悬停滚轮 ±4% 直接调节音量**。
- 点击展开毛玻璃控制中心浮层，集成无极音量滑块与静音开关、全局媒体播放控制（上一曲 / 播放暂停 / 下一曲）、一键锁屏、熄屏省电、任务管理器、布局锁定与 Windows 原生 `Win+A` 控制中心入口。

### 4. 事件驱动剪贴板历史管理器（`Alt + V`）
- 基于隐藏 `HWND_MESSAGE` 消息窗口挂载 Win32 `AddClipboardFormatListener`，仅在复制文本时触发回调（**空闲 0% CPU**），自动去重并本地持久化至 SQLite（保留 60 条历史，收藏项永久保留）。
- 支持顶部菜单栏浮层与全局热键 `Alt + V` 双入口，提供关键词搜索、收藏置顶、一键复制、单条删除与清空未收藏。

### 5. 全局毫秒级 Spotlight 搜索（`Alt + Space`）
- 毫秒级聚合检索**正在运行的窗口**（回车直达切换）、桌面与开始菜单应用、待办事项、AI 卡片与历史剪贴板。
- 内置快捷指令：
  - `= 128 * 64`：内置算术计算器，回车复制结果
  - `cb <关键词>` 或 `Alt + V`：检索并复制剪贴板历史
  - `ts` / `时间戳`：快速复制秒 / 毫秒级 Unix 时间戳
  - `todo <内容>`：速记写入桌面待办组件
  - `lock` / `sleep` / `taskmgr` / `tray`：锁屏 / 熄屏 / 任务管理器 / 呼出原生托盘
  - `bd ` / `g ` / `gh ` / `bi `：直达百度 / Google / GitHub / B站搜索

### 6. 悬浮弹簧 Dock 栏、通讯消息红点动效与原生 Windows 双向切换
- **悬浮弹簧 Dock & 全方位固定**：内置原生「此电脑」快捷入口与运行中窗口实时切换；支持**从资源管理器直接拖放文件到 Dock 固定**、右键运行中窗口一键固定，或点击 `+` 打开「固定应用与管理 Dock」应用库自由搜索添加软件/文件夹/网址与调整顺序；全屏或窗口触边自动智能隐藏零遮挡。
- **通讯软件未读消息动效提醒（微信 / 新点 / 企微 / QQ / 飞书 / 钉钉等）**：即使在深度阻断 Windows 原生任务栏时，通过 Win32 `HSHELL_FLASH` 闪烁钩子 + 标题未读解析 + `wpndatabase.db` 通知增量监听（空闲 0% CPU / 0% GPU），在 Dock 图标与顶部菜单栏实时显示红点数字角标、脉冲光环与柔和弹跳动效，点击直达聊天窗口并自动消除提醒。
- **一键退回原生 Windows 模式（`Alt + Shift + W`）**：可随时通过顶部系统菜单、控制中心、Dock 或托盘丝滑动画退回原生 Windows 桌面，完整释放任务栏阻断与还原原生桌面图标并进入 0% CPU 托盘待机，单击托盘图标或再按 `Alt + Shift + W` 立即丝滑切回。
- **账号与电源管理 + Windows 高频工具**：顶部左侧 `DeskGoat` 菜单展示当前 Windows 账号与系统信息，集成锁屏、熄屏、睡眠、注销、重启、关机（带安全确认防误触）及 Windows 设置、控制面板、终端、屏幕截图、设备管理器等原生入口；按 **`Alt + T`** 可随时临时呼出原生托盘。

### 7. AI 桌面宠物与 AI 智能对话入口（零额外进程）
- **4 款内置 Retina 矢量桌宠**：内置小山羊 Goaty、星云猫 Mochi、极客机器人 Byte、元气柴犬 Kibo，采用纯内联矢量 SVG + GPU 微动画（零额外 WebView2 进程、全屏自动 0% GPU 休眠），支持自由拖拽、缩放与抚摸互动。
- **AI 一句话创造专属桌宠**：在「AI 桌面宠物工坊」中接入你的大模型，用自然语言描述外观与性格即可生成全新安全清洗后的矢量桌宠与人设并永久保存。
- **桌面级 AI 对话与控机助手（`Alt + P`）**：点击桌宠或按 `Alt + P` 展开毛玻璃流式对话窗，实时感知当前 CPU / 内存 / 电量与待办数，对话中可直接触发新建待办、调节音量、切换主题、整理桌面、打开系统工具或退回原生 Windows 模式（未配置 API Key 时也支持离线快捷指令）。

### 8. AI 创意卡片工坊、待办与离线农历日历
- **AI 卡片工坊**：内置 6 款旗舰级桌面卡片，兼容 DeepSeek / 通义千问 / OpenAI / 智谱 / Kimi / 本地 Ollama，支持自然语言生成、对话迭代、HTML/CSS/JS 热编辑与安全沙盒运行。
- **待办提醒与离线农历日历**：支持优先级、截止日期、1900–2100 年纯离线农历/干支/二十四节气/节假日与日程联动。
- **低占用图片 / 4K 视频壁纸 & 本地备份**：`dgmedia://` HTTP 206 流式播放 + 全屏/电池自动暂停节能；全量配置存储于 `%APPDATA%\DeskGoat\deskgoat.db`（SQLite WAL），支持自动滚动快照与 `.deskgoat.json` 一键导出恢复。

---

## 安装

### 方式一：直接下载 Windows 安装包（推荐，内置灰度增量自动更新）
- **高速直链（HTTPS）**：[DeskGoat_1.2.1_x64-setup.exe](https://www.clblog.online/dl/v1/installer/deskgoat/windows-x64/latest)
- **GitHub Releases**：前往 [Releases 页面](https://github.com/FortC/DeskGoat/releases) 下载 `DeskGoat_1.2.1_x64-setup.exe`（标准安装版）或便携压缩包。
- **应用内灰度增量更新**：安装后可在「系统偏好设置 → 关于与灰度更新」查看匿名灰度分组、切换 `stable` / `beta` 通道并一键差异块增量升级。

> 运行环境：Windows 10 (1903+) / Windows 11 x64（系统自带 Microsoft Edge WebView2 运行时即可开箱使用）。

### 方式二：从源码本地构建

前置依赖：Node.js 20+、`pnpm`、Rust 工具链（`stable` + MSVC）。

```powershell
# 1. 克隆仓库
git clone https://github.com/FortC/DeskGoat.git
cd DeskGoat

# 2. 安装前端依赖
pnpm install

# 3. 开发模式运行（热更新）
pnpm tauri dev

# 4. 构建生产级 Release 与 Windows NSIS 安装包
pnpm tauri build
```

> 若本机设置了未启动的系统代理导致 Cargo 下载失败，请先在当前 PowerShell 清理代理环境变量：
> `$env:NO_PROXY="*"; $env:HTTP_PROXY=""; $env:HTTPS_PROXY=""`

---

## 使用说明与常用快捷键

| 快捷键 / 操作 | 功能说明 |
|---|---|
| `Alt + Space` | 呼出 / 隐藏 Spotlight 全局搜索（支持窗口切换、应用、计算器、指令） |
| `Alt + P` | 召唤 AI 桌面宠物并直接聚焦 AI 对话窗 |
| `Alt + Shift + W` | 在 DeskGoat 桌面与原生 Windows 桌面之间丝滑双向切换 |
| `Alt + V` | 秒开 Spotlight 剪贴板历史搜索模式 |
| `Alt + T` | 临时呼出 / 收起 Windows 原生任务栏与系统托盘 |
| 菜单栏音量区滚动滚轮 | ±4% 实时调节 Windows 系统主音量 |
| 资源管理器拖放文件到格子 / Dock | 直接添加至目标桌面格子或固定到 Dock 栏 |
| 双击格子标题栏 | 卷起 / 展开格子收纳（Roll-Up） |
| 右键桌面空白处 | 快速打开「此电脑」、一键整理桌面、新建格子、打开 AI 卡片工坊或偏好设置 |

- **数据与备份路径**：`%APPDATA%\DeskGoat\deskgoat.db`（可在「系统偏好设置 → 本地数据与快照」一键导出 `.deskgoat.json` 或回滚历史快照）。

---

## 许可证 / License

本项目采用 [MIT License](LICENSE) 开源许可协议。

---

## 联系作者 / Contact

- **作者**：Caoyuhao
- **邮箱**：1245507952@qq.com
- **个人主页**：https://www.clblog.online
- **问题反馈**：[GitHub Issues](https://github.com/FortC/DeskGoat/issues)
