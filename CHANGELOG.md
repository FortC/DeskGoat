# Changelog

All notable changes to **DeskGoat** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/lang/zh-CN/).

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
