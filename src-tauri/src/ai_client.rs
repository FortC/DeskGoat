//! OpenAI-Compatible AI Card Generator & Iterative Design Studio Engine.
//!
//! Supports DeepSeek, Qwen (通义千问), GLM (智谱), Kimi (Moonshot), OpenAI, OpenRouter/Claude,
//! and local Ollama models. Generates ultra-aesthetic, responsive HTML/CSS/JS DIY Desktop Cards
//! integrated with the sandboxed `window.DeskGoat` live SDK.

use crate::models::{
    AiGenerateRequest, AiGeneratedDraft, AiPetDraft, AiPetGenerateRequest, AiProviderConfig,
    PetChatRequest,
};
use futures_util::StreamExt;
use reqwest::Client;
use serde_json::Value;
use tauri::{AppHandle, Emitter};

const SYSTEM_PROMPT: &str = r#"你是 DeskGoat 桌面助手的首席工业设计师与前端交互大师（水准对标 Apple macOS Sonoma Widgets、Linear、Nothing OS 与 Dribbble 年度精选）。

你的唯一任务：根据用户的自然语言描述，生成一张【高设计感、高度美观、精致流畅、响应任意宽高缩放】的桌面 DIY 交互卡片。

### 严格输出格式
请**只输出一个合法的 JSON 对象**（不要包含任何额外解释文字），字段如下：
{
  "title": "卡片简短中文标题（2-10字）",
  "description": "一句话描述功能与美学亮点",
  "defaultW": 320,
  "defaultH": 220,
  "html": "<div class=\"card\">...</div>",
  "css": ":root { ... } html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; } ...",
  "js": "// 可选交互脚本，使用 window.DeskGoat SDK"
}

### 美学与工程硬性准则
1. **纯正 Apple macOS / iOS 高级克制美学（严禁廉价蓝紫赛博 AI 味！）**：
   - 坚决避免蓝紫渐变、霓虹青粉发光等“AI 模板味”配色！优先使用纯正苹果中性材质：
     - 浅色 macOS 毛玻璃：温润瓷白半透底色 `rgba(246,247,250,0.78)` + 深炭黑主字 `#1d1d1f` + 中性灰次字 `#6e6e73` + 克制的 Apple System Blue `#007AFF` / Apple Green `#34C759` / Apple Orange `#FF9500` 点缀。
     - 深色 macOS 深空灰：纯中性石墨灰 `rgba(34,34,37,0.78)`（不带蓝紫色偏）+ 柔白主字 `#f5f5f7` + 中性次字 `#a1a1a6`。
   - 卡片支持通过 `window.DeskGoat?.getTheme()`（返回 `"macos-light"` / `"macos-dark"` / `"macos-clear"`）与 `window.DeskGoat?.onThemeChange(cb)` 自动适配浅色与深色 macOS 主题！
   - 优雅的苹果字体栈（`-apple-system, "SF Pro Display", "PingFang SC", "Segoe UI Variable", "Microsoft YaHei UI", sans-serif`）与 `font-variant-numeric: tabular-nums` 等宽数字。
2. **完全自适应尺寸**：用户会自由拖拽放大/缩小卡片，务必使用 `width: 100%; height: 100%; box-sizing: border-box; display: flex/grid;` 与 `clamp(...)` 流式字号，严禁写死固定像素导致内容裁切或溢出！
3. **无外部网络依赖**：严禁引用外部 CDN 图片/字体/JS库；所有图标与数据可视化均用精致内联 SVG 或 Canvas 绘制。
4. **高性能微动效**：使用 Apple 风格弹性过渡 `cubic-bezier(0.34, 1.56, 0.64, 1)`，仅操作 GPU 友好的 `transform`、`opacity`。
5. **可调用的 DeskGoat 实时桌面 SDK (`window.DeskGoat`)**：
   - `DeskGoat.onSystemStats((stats) => { ... })`：接收实时系统硬件数据 `{ cpuUsage, memoryUsedGb, memoryTotalGb, memoryPercent, netRxKbps, netTxKbps, diskUsedPercent, batteryPercent, onBattery }`
   - `await DeskGoat.getTodos()`：获取用户桌面待办数组 `[{ id, title, done, priority, dueDate }]`
   - `DeskGoat.toggleTodo(id)`：切换指定待办的完成状态
   - `await DeskGoat.storage.get(key)` / `DeskGoat.storage.set(key, value)`：持久化保存卡片本地状态（重启电脑不丢失！）
   - `DeskGoat.openUrl(url)`：安全打开 http/https 链接
"#;

pub async fn generate_ai_card(
    app: &AppHandle,
    cfg: &AiProviderConfig,
    req: &AiGenerateRequest,
) -> Result<AiGeneratedDraft, String> {
    if cfg.base_url.trim().is_empty() {
        return Err("请先在设置或工坊顶部配置 AI 接口地址 (Base URL)".to_string());
    }
    let is_local = cfg.base_url.contains("localhost") || cfg.base_url.contains("127.0.0.1");
    if cfg.api_key.trim().is_empty() && !is_local {
        return Err("尚未填写 AI API Key。请点击右上角配置您的 DeepSeek / 通义千问 / OpenAI / Ollama 接口".to_string());
    }

    let style_hint = match req.style_preset.as_str() {
        "apple-glass" => "风格要求：Apple macOS Sonoma 液态磨砂玻璃风，通透微光、柔和渐变、极简高对比度留白。",
        "bento-geek" => "风格要求：Bento Grid 极客硬件仪表板风，深邃碳黑底色、精细网格分割、荧光青/紫微图表与等宽数字。",
        "nothing-dot" => "风格要求：Nothing OS 点阵工业极简风，高反差黑白灰点缀一抹醒目红(#ff3b30)，点阵排版与机械秩序感。",
        "cyber-neon" => "风格要求：精致克制的赛博霓虹 HUD 仪表风，微光扫描线、渐变青粉霓虹描边、未来感 SVG 弧形进度条。",
        "warm-journal" => "风格要求：日系暖光手账美学，奶油米白/焦糖暖橙渐变、温润圆角、优雅衬线与呼吸感排版。",
        _ => "风格要求：现代高端极简设计，层次分明、微动效丝滑、极高审美水准。",
    };

    let user_msg = if let Some(existing) = &req.existing_card {
        format!(
            "{style_hint}\n\n这是当前已有卡片的代码，请基于用户的迭代指令进行深度美化或功能升级，并返回完整的更新后 JSON：\n现有标题：{}\n现有 HTML：\n{}\n现有 CSS：\n{}\n现有 JS：\n{}\n\n用户的新修改要求：{}",
            existing.title, existing.html, existing.css, existing.js, req.prompt
        )
    } else {
        format!(
            "{style_hint}\n\n请为我设计并生成以下桌面 DIY 卡片：\n{}",
            req.prompt
        )
    };

    let endpoint = format!("{}/chat/completions", cfg.base_url.trim_end_matches('/'));
    let client = Client::builder()
        .timeout(std::time::Duration::from_secs(90))
        .build()
        .map_err(|e| format!("初始化 HTTP 客户端失败: {e}"))?;

    let body = serde_json::json!({
        "model": cfg.model,
        "temperature": cfg.temperature,
        "stream": true,
        "messages": [
            { "role": "system", "content": SYSTEM_PROMPT },
            { "role": "user", "content": user_msg }
        ]
    });

    let mut req_builder = client
        .post(&endpoint)
        .header("Content-Type", "application/json");
    if !cfg.api_key.trim().is_empty() {
        req_builder = req_builder.header("Authorization", format!("Bearer {}", cfg.api_key.trim()));
    }

    let resp = req_builder
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("请求 AI 接口失败（请检查网络与 Base URL）: {e}"))?;

    let status = resp.status();
    if !status.is_success() {
        let err_text = resp.text().await.unwrap_or_default();
        return Err(format!("AI 接口返回错误 ({}): {}", status.as_u16(), err_text));
    }

    // Stream SSE chunks cleanly and emit progress to AI Card Studio UI
    let mut full_content = String::new();
    let mut buffer = String::new();
    let mut stream = resp.bytes_stream();

    while let Some(chunk_res) = stream.next().await {
        let chunk = chunk_res.map_err(|e| format!("读取流式响应中断: {e}"))?;
        let text = String::from_utf8_lossy(&chunk);
        buffer.push_str(&text);

        while let Some(nl_idx) = buffer.find('\n') {
            let line = buffer[..nl_idx].trim().to_string();
            buffer.drain(..=nl_idx);

            if line.is_empty() || line.starts_with(':') {
                continue;
            }
            if let Some(data) = line.strip_prefix("data:").map(str::trim) {
                if data == "[DONE]" {
                    continue;
                }
                if let Ok(parsed) = serde_json::from_str::<Value>(data) {
                    if let Some(delta) = parsed
                        .pointer("/choices/0/delta/content")
                        .and_then(|v| v.as_str())
                    {
                        full_content.push_str(delta);
                        let _ = app.emit("ai-card-stream", delta);
                    } else if let Some(msg) = parsed
                        .pointer("/choices/0/message/content")
                        .and_then(|v| v.as_str())
                    {
                        full_content.push_str(msg);
                    }
                }
            } else if line.starts_with('{') {
                // Non-SSE direct JSON fallback (some custom endpoints ignore stream:true)
                if let Ok(parsed) = serde_json::from_str::<Value>(&line) {
                    if let Some(msg) = parsed
                        .pointer("/choices/0/message/content")
                        .and_then(|v| v.as_str())
                    {
                        full_content.push_str(msg);
                    }
                }
            }
        }
    }

    // Flush any remaining non-newline JSON body
    if full_content.is_empty() && !buffer.trim().is_empty() {
        if let Ok(parsed) = serde_json::from_str::<Value>(buffer.trim()) {
            if let Some(msg) = parsed
                .pointer("/choices/0/message/content")
                .and_then(|v| v.as_str())
            {
                full_content.push_str(msg);
            }
        }
    }

    parse_ai_card_json(&full_content)
}

/// Robustly extracts and validates an `AiGeneratedDraft` JSON object even when wrapped in markdown fences.
pub fn parse_ai_card_json(raw: &str) -> Result<AiGeneratedDraft, String> {
    let trimmed = raw.trim();
    let candidate = if let Some(start) = trimmed.find('{') {
        if let Some(end) = trimmed.rfind('}') {
            &trimmed[start..=end]
        } else {
            trimmed
        }
    } else {
        trimmed
    };

    let val: Value = serde_json::from_str(candidate)
        .map_err(|e| format!("解析 AI 返回的卡片 JSON 失败: {e}\n原始内容片段: {}", &trimmed.chars().take(240).collect::<String>()))?;

    let title = val
        .get("title")
        .and_then(|v| v.as_str())
        .unwrap_or("AI 创意卡片")
        .to_string();
    let description = val
        .get("description")
        .and_then(|v| v.as_str())
        .unwrap_or("由 AI 生成的高设计感桌面卡片")
        .to_string();
    let html = val
        .get("html")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "AI 响应缺少 html 字段".to_string())?
        .to_string();
    let css = val
        .get("css")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let js = val
        .get("js")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let default_w = val
        .get("defaultW")
        .or_else(|| val.get("default_w"))
        .and_then(|v| v.as_f64())
        .unwrap_or(320.0)
        .clamp(180.0, 900.0);
    let default_h = val
        .get("defaultH")
        .or_else(|| val.get("default_h"))
        .and_then(|v| v.as_f64())
        .unwrap_or(220.0)
        .clamp(120.0, 700.0);

    Ok(AiGeneratedDraft {
        title,
        description,
        html,
        css,
        js,
        default_w,
        default_h,
    })
}

const PET_CREATOR_PROMPT: &str = r##"你是顶级 Apple / Pixar 风格角色设计师，负责为 DeskGoat Windows 桌面助手创作【超萌、高级、极简精致】的纯矢量 SVG 桌面宠物及其专属 AI 助手人设。

### 严格输出格式
请**只输出一个合法的 JSON 对象**（不要包含任何额外解释文字），字段如下：
{
  "name": "桌宠名字（2-6字，如 团子、小橘、Pixel）",
  "roleTitle": "身份定位（4-10字，如 毒舌暖心代码橘猫）",
  "personality": "性格关键词（8-18字）",
  "greeting": "桌面气泡打招呼语（10-24字，符合人设）",
  "accentColor": "#FF9500",
  "systemPrompt": "给大模型的完整中文角色扮演系统提示词（80-180字），要求回复简明实用、风趣陪伴、乐于协助用户处理电脑和日常事务",
  "svgMarkup": "<svg viewBox=\"0 0 128 128\" xmlns=\"http://www.w3.org/2000/svg\">...</svg>"
}

### SVG 设计与安全硬性准则
1. **必须是完整、自包含、合法的 `<svg viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">...</svg>`**，居中绘制在 128x128 画布内，四周留约 12px 呼吸边距。
2. **高颜值矢量插画感**：使用柔和圆润的几何造型、线性/径向渐变（`<defs><linearGradient>`）、可爱腮红、清晰生动的大眼睛（高光圆点）与小配饰（眼镜/围巾/天线/耳机等），整体通透干净，在浅色和深色 macOS 桌面壁纸上都同样清晰辨识（可给主体加柔和描边或底部椭圆微投影）。
3. **绝对安全纯净**：严禁包含 `<script>`、`<foreignObject>`、`<iframe>`、`<image>`、任何 `on*` 事件属性或外部链接。
"##;

/// Strips dangerous tags/attributes from AI-generated SVG so it can be rendered inline with zero XSS risk
/// and zero extra iframe/WebView2 process overhead!
pub fn sanitize_pet_svg(raw: &str) -> String {
    let mut s = raw.trim().to_string();
    // Extract <svg ...>...</svg> block if surrounded by noise
    if let (Some(start), Some(end)) = (s.find("<svg"), s.rfind("</svg>")) {
        s = s[start..end + 6].to_string();
    } else {
        return String::new();
    }

    // Strip forbidden container blocks (case-insensitive)
    for tag in ["script", "foreignObject", "iframe", "object", "embed", "style"] {
        loop {
            let lower = s.to_lowercase();
            let open = format!("<{}", tag.to_lowercase());
            let close = format!("</{}>", tag.to_lowercase());
            if let Some(a) = lower.find(&open) {
                if let Some(b_rel) = lower[a..].find(&close) {
                    s.replace_range(a..a + b_rel + close.len(), "");
                    continue;
                } else if let Some(b_rel) = lower[a..].find('>') {
                    s.replace_range(a..a + b_rel + 1, "");
                    continue;
                }
            }
            break;
        }
    }

    // Neutralize inline event handlers (`onload=`, `onclick=`, `onerror=`) & javascript: URLs
    let mut cleaned = String::with_capacity(s.len());
    let mut rest = s.as_str();
    while !rest.is_empty() {
        let lower = rest.to_lowercase();
        if let Some(idx) = lower.find("javascript:") {
            cleaned.push_str(&rest[..idx]);
            rest = &rest[idx + "javascript:".len()..];
        } else {
            cleaned.push_str(rest);
            break;
        }
    }

    // Remove on[a-z]+\s*= attributes safely
    let bytes = cleaned.as_bytes();
    let mut out = String::with_capacity(cleaned.len());
    let mut i = 0;
    while i < bytes.len() {
        if i + 3 < bytes.len()
            && (bytes[i] == b' ' || bytes[i] == b'\t' || bytes[i] == b'\n')
            && (bytes[i + 1] == b'o' || bytes[i + 1] == b'O')
            && (bytes[i + 2] == b'n' || bytes[i + 2] == b'N')
            && bytes[i + 3].is_ascii_alphabetic()
        {
            let mut j = i + 3;
            while j < bytes.len() && bytes[j].is_ascii_alphabetic() {
                j += 1;
            }
            while j < bytes.len() && bytes[j].is_ascii_whitespace() {
                j += 1;
            }
            if j < bytes.len() && bytes[j] == b'=' {
                j += 1;
                while j < bytes.len() && bytes[j].is_ascii_whitespace() {
                    j += 1;
                }
                if j < bytes.len() && (bytes[j] == b'"' || bytes[j] == b'\'') {
                    let quote = bytes[j];
                    j += 1;
                    while j < bytes.len() && bytes[j] != quote {
                        j += 1;
                    }
                    if j < bytes.len() {
                        j += 1;
                    }
                } else {
                    while j < bytes.len() && !bytes[j].is_ascii_whitespace() && bytes[j] != b'>' {
                        j += 1;
                    }
                }
                i = j;
                continue;
            }
        }
        // Advance one UTF-8 char
        let ch = cleaned[i..].chars().next().unwrap();
        out.push(ch);
        i += ch.len_utf8();
    }

    out
}

pub fn parse_ai_pet_json(raw: &str) -> Result<AiPetDraft, String> {
    let trimmed = raw.trim();
    let candidate = if let (Some(start), Some(end)) = (trimmed.find('{'), trimmed.rfind('}')) {
        &trimmed[start..=end]
    } else {
        trimmed
    };
    let val: Value = serde_json::from_str(candidate)
        .map_err(|e| format!("解析 AI 桌宠 JSON 失败: {e}"))?;

    let name = val
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("灵动萌宠")
        .trim()
        .to_string();
    let role_title = val
        .get("roleTitle")
        .or_else(|| val.get("role_title"))
        .and_then(|v| v.as_str())
        .unwrap_or("AI 桌面伙伴")
        .trim()
        .to_string();
    let personality = val
        .get("personality")
        .and_then(|v| v.as_str())
        .unwrap_or("聪明友善、幽默陪伴")
        .trim()
        .to_string();
    let greeting = val
        .get("greeting")
        .and_then(|v| v.as_str())
        .unwrap_or("嗨！点我随时聊天或控制电脑哦~")
        .trim()
        .to_string();
    let system_prompt = val
        .get("systemPrompt")
        .or_else(|| val.get("system_prompt"))
        .and_then(|v| v.as_str())
        .unwrap_or("你是用户的 DeskGoat 智能桌面宠物助手，回复简明、自然、有温度。")
        .trim()
        .to_string();
    let accent_color = val
        .get("accentColor")
        .or_else(|| val.get("accent_color"))
        .and_then(|v| v.as_str())
        .filter(|c| c.starts_with('#') && (c.len() == 4 || c.len() == 7))
        .unwrap_or("#007AFF")
        .to_string();
    let raw_svg = val
        .get("svgMarkup")
        .or_else(|| val.get("svg_markup"))
        .or_else(|| val.get("svg"))
        .and_then(|v| v.as_str())
        .ok_or_else(|| "AI 响应缺少 svgMarkup 矢量图形字段".to_string())?;

    let svg_markup = sanitize_pet_svg(raw_svg);
    if svg_markup.is_empty() {
        return Err("AI 生成的 SVG 图形无效，请重试或换一种描述".to_string());
    }

    Ok(AiPetDraft {
        name,
        role_title,
        personality,
        system_prompt,
        greeting,
        svg_markup,
        accent_color,
    })
}

pub async fn generate_ai_pet(
    cfg: &AiProviderConfig,
    req: &AiPetGenerateRequest,
) -> Result<AiPetDraft, String> {
    if cfg.base_url.trim().is_empty() {
        return Err("请先在「系统偏好设置 → AI 模型接口」配置 Base URL".to_string());
    }
    let is_local = cfg.base_url.contains("localhost") || cfg.base_url.contains("127.0.0.1");
    if cfg.api_key.trim().is_empty() && !is_local {
        return Err("尚未填写 AI API Key，请先在「系统偏好设置 → AI 模型接口」填入密钥（或使用本地 Ollama）".to_string());
    }

    let endpoint = format!("{}/chat/completions", cfg.base_url.trim_end_matches('/'));
    let mut builder = Client::builder().timeout(std::time::Duration::from_secs(90));
    if is_local {
        builder = builder.no_proxy();
    }
    let client = builder
        .build()
        .map_err(|e| format!("初始化 HTTP 客户端失败: {e}"))?;

    let mut user_spec = format!("请为我设计一只桌面宠物：{}", req.prompt.trim());
    if let Some(style) = req.art_style.as_deref().filter(|s| !s.trim().is_empty()) {
        user_spec.push_str(&format!("\n艺术画风要求：{}", style.trim()));
    }
    if let Some(acc) = req.accessories.as_ref().filter(|v| !v.is_empty()) {
        user_spec.push_str(&format!("\n必含精致配饰元素：{}", acc.join("、")));
    }
    if let Some(refine) = req.refine_note.as_deref().filter(|s| !s.trim().is_empty()) {
        user_spec.push_str(&format!("\n在已有设计基础上的迭代优化要求：{}", refine.trim()));
    }
    if let Some(prev) = req.previous_svg.as_deref().filter(|s| !s.trim().is_empty()) {
        let trimmed_prev: String = prev.chars().take(1800).collect();
        user_spec.push_str(&format!("\n参考原 SVG 结构（可保留主体轮廓并升级细节）：\n{}", trimmed_prev));
    }

    let body = serde_json::json!({
        "model": cfg.model,
        "temperature": cfg.temperature.clamp(0.45, 1.0),
        "stream": false,
        "messages": [
            { "role": "system", "content": PET_CREATOR_PROMPT },
            { "role": "user", "content": user_spec }
        ]
    });

    let mut req_builder = client.post(&endpoint).header("Content-Type", "application/json");
    if !cfg.api_key.trim().is_empty() {
        req_builder = req_builder.header("Authorization", format!("Bearer {}", cfg.api_key.trim()));
    }

    let resp = req_builder
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("请求 AI 接口失败: {e}"))?;
    let status = resp.status();
    if !status.is_success() {
        let err_text = resp.text().await.unwrap_or_default();
        return Err(format!("AI 接口返回错误 ({}): {}", status.as_u16(), err_text));
    }

    let json: Value = resp
        .json()
        .await
        .map_err(|e| format!("读取 AI 响应失败: {e}"))?;
    let content = json
        .pointer("/choices/0/message/content")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "AI 响应内容为空".to_string())?;

    parse_ai_pet_json(content)
}

pub async fn chat_with_pet(
    app: &AppHandle,
    cfg: &AiProviderConfig,
    req: &PetChatRequest,
) -> Result<String, String> {
    if cfg.base_url.trim().is_empty() {
        return Err("NO_AI_CONFIG".to_string());
    }
    let is_local = cfg.base_url.contains("localhost") || cfg.base_url.contains("127.0.0.1");
    if cfg.api_key.trim().is_empty() && !is_local {
        return Err("NO_AI_CONFIG".to_string());
    }

    let action_instructions = format!(
        "{}\n\n---\n你是 DeskGoat Windows 桌面助手的智能桌宠「{}」（{}），融合了轻量化小龙虾（PicoClaw）运维、工具 CLI 调度与日常整理能力。\n当前电脑实时状态：{}\n\n回答准则：\n1. 回答自然、简练、有温度，像贴心桌面伙伴；技术/运维/项目进度问题直接给清晰方案。\n2. 如果用户明确要求你操作电脑、记随心记、建待办、生成工具 CLI 快捷卡片、运行小龙虾自动化、整理文件或巡检项目，可在回复末尾附带最多 1–2 个动作标签（界面会自动转为一键执行卡片，不要向用户解释标签语法）：\n   - 添加桌面待办：[[ACTION:ADD_TODO:待办内容]]\n   - 写入随心记（可带 #标签）：[[ACTION:ADD_MEMO:随心记内容 #灵感]]\n   - 生成并放置桌面 CLI 工具快捷卡片（支持 Docker/Git/FFmpeg/ADB/cURL/端口排查/自定义 CLI）：[[ACTION:GEN_CLI_CARD:用户想要的 CLI 工具卡片描述]]\n   - 运行轻量化小龙虾多步自动化流程（auto-daily-health / auto-git-review / auto-clean-cache）：[[ACTION:RUN_AUTOMATION:auto-daily-health]]\n   - 打开工具 CLI 与小龙虾自动化控制中心：[[ACTION:OPEN_TOOL_HUB]]\n   - 汇总已登记开发项目 Git 进度：[[ACTION:PROJECT_STATUS]]\n   - 预览安全整理下载目录：[[ACTION:ORGANIZE_DOWNLOADS]]\n   - 运行安全系统巡检(disk_usage/port_scan/clean_temp)：[[ACTION:RUN_OPS:disk_usage]]\n   - 切换浅色/深空灰主题：[[ACTION:SET_THEME:macos-light]] 或 [[ACTION:SET_THEME:macos-dark]]\n   - 调整系统音量(0-100)：[[ACTION:SET_VOLUME:50]]\n   - 一键智能整理桌面：[[ACTION:ORGANIZE_DESKTOP]]\n   - 打开系统工具(this_pc/taskmgr/settings/control/terminal/screenshot/calc)：[[ACTION:OPEN_PANEL:taskmgr]]\n   - 锁屏：[[ACTION:OPEN_PANEL:lock]]\n   - 退回原生 Windows 模式：[[ACTION:NATIVE_MODE]]",
        req.pet.system_prompt, req.pet.name, req.pet.role_title, req.live_context
    );

    let mut messages = Vec::with_capacity(req.history.len() + 2);
    messages.push(serde_json::json!({ "role": "system", "content": action_instructions }));
    for h in req.history.iter().rev().take(12).rev() {
        if h.role == "user" || h.role == "assistant" {
            messages.push(serde_json::json!({ "role": h.role, "content": h.content }));
        }
    }
    messages.push(serde_json::json!({ "role": "user", "content": req.message }));

    let endpoint = format!("{}/chat/completions", cfg.base_url.trim_end_matches('/'));
    let mut cb = Client::builder().timeout(std::time::Duration::from_secs(75));
    if is_local {
        cb = cb.no_proxy();
    }
    let client = cb
        .build()
        .map_err(|e| format!("初始化 HTTP 客户端失败: {e}"))?;

    let body = serde_json::json!({
        "model": cfg.model,
        "temperature": cfg.temperature.clamp(0.2, 1.0),
        "stream": true,
        "messages": messages
    });

    let mut req_builder = client.post(&endpoint).header("Content-Type", "application/json");
    if !cfg.api_key.trim().is_empty() {
        req_builder = req_builder.header("Authorization", format!("Bearer {}", cfg.api_key.trim()));
    }

    let resp = req_builder
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("连接 AI 模型失败: {e}"))?;
    let status = resp.status();
    if !status.is_success() {
        let err_text = resp.text().await.unwrap_or_default();
        return Err(format!("AI 接口返回错误 ({}): {}", status.as_u16(), err_text));
    }

    let mut full_content = String::new();
    let mut buffer = String::new();
    let mut stream = resp.bytes_stream();

    while let Some(chunk_res) = stream.next().await {
        let chunk = chunk_res.map_err(|e| format!("流式对话中断: {e}"))?;
        let text = String::from_utf8_lossy(&chunk);
        buffer.push_str(&text);

        while let Some(nl_idx) = buffer.find('\n') {
            let line = buffer[..nl_idx].trim().to_string();
            buffer.drain(..=nl_idx);
            if line.is_empty() || line.starts_with(':') {
                continue;
            }
            if let Some(data) = line.strip_prefix("data:").map(str::trim) {
                if data == "[DONE]" {
                    continue;
                }
                if let Ok(parsed) = serde_json::from_str::<Value>(data) {
                    if let Some(delta) = parsed
                        .pointer("/choices/0/delta/content")
                        .and_then(|v| v.as_str())
                    {
                        full_content.push_str(delta);
                        let _ = app.emit(
                            "ai-pet-stream",
                            serde_json::json!({ "requestId": req.request_id, "delta": delta }),
                        );
                    } else if let Some(msg) = parsed
                        .pointer("/choices/0/message/content")
                        .and_then(|v| v.as_str())
                    {
                        full_content.push_str(msg);
                    }
                }
            } else if line.starts_with('{') {
                if let Ok(parsed) = serde_json::from_str::<Value>(&line) {
                    if let Some(msg) = parsed
                        .pointer("/choices/0/message/content")
                        .and_then(|v| v.as_str())
                    {
                        full_content.push_str(msg);
                    }
                }
            }
        }
    }

    if full_content.is_empty() && !buffer.trim().is_empty() {
        if let Ok(parsed) = serde_json::from_str::<Value>(buffer.trim()) {
            if let Some(msg) = parsed
                .pointer("/choices/0/message/content")
                .and_then(|v| v.as_str())
            {
                full_content.push_str(msg);
            }
        }
    }

    Ok(full_content)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_markdown_wrapped_ai_card_json() {
        let raw = r#"
Here is your card:
```json
{
  "title": "极简倒数日",
  "description": "Apple 磨砂玻璃风格",
  "defaultW": 340,
  "defaultH": 200,
  "html": "<div class='card'>Hello</div>",
  "css": ".card { color: white; }",
  "js": "console.log('ok');"
}
```
"#;
        let parsed = parse_ai_card_json(raw).unwrap();
        assert_eq!(parsed.title, "极简倒数日");
        assert_eq!(parsed.default_w, 340.0);
        assert!(parsed.html.contains("Hello"));
    }

    #[test]
    fn sanitizes_ai_pet_svg_safely() {
        let dirty = r#"<svg viewBox="0 0 128 128" onload="alert(1)"><script>evil()</script><circle cx="64" cy="64" r="30" onclick="bad()"/></svg>"#;
        let clean = sanitize_pet_svg(dirty);
        assert!(clean.starts_with("<svg"));
        assert!(!clean.contains("<script"));
        assert!(!clean.contains("onload"));
        assert!(!clean.contains("onclick"));
        assert!(clean.contains("<circle"));
    }
}
