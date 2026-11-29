//! OpenAI-Compatible AI Card Generator & Iterative Design Studio Engine.
//!
//! Supports DeepSeek, Qwen (通义千问), GLM (智谱), Kimi (Moonshot), OpenAI, OpenRouter/Claude,
//! and local Ollama models. Generates ultra-aesthetic, responsive HTML/CSS/JS DIY Desktop Cards
//! integrated with the sandboxed `window.DeskGoat` live SDK.

use crate::models::{AiGenerateRequest, AiGeneratedDraft, AiProviderConfig};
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
}
