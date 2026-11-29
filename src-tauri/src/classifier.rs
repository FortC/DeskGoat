//! Smart rule-based desktop icon classifier.
//! Categorizes files, folders, shortcuts, and applications into clean visual fences.

use std::path::Path;

pub fn classify_entry(name: &str, ext: &str, is_dir: bool) -> &'static str {
    if is_dir {
        return "folders";
    }

    let lower_name = name.to_lowercase();
    let lower_ext = ext.to_lowercase();

    // 1. Direct document extensions
    if matches!(
        lower_ext.as_str(),
        "doc" | "docx" | "xls" | "xlsx" | "ppt" | "pptx" | "pdf" | "txt" | "md"
            | "csv" | "rtf" | "wps" | "et" | "dps" | "epub" | "xmind" | "mmap"
    ) {
        return "docs";
    }

    // 2. Media & design assets
    if matches!(
        lower_ext.as_str(),
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "bmp" | "svg" | "ico" | "psd"
            | "ai" | "fig" | "sketch" | "mp4" | "mkv" | "mov" | "avi" | "webm"
            | "mp3" | "wav" | "flac" | "aac" | "ogg" | "prproj" | "aep"
    ) {
        return "media";
    }

    // 3. Archives
    if matches!(
        lower_ext.as_str(),
        "zip" | "rar" | "7z" | "tar" | "gz" | "bz2" | "xz" | "iso" | "cab"
    ) {
        return "folders";
    }

    // 4. Web links
    if matches!(lower_ext.as_str(), "url" | "webloc" | "html" | "htm") {
        return "web";
    }

    // 5. Dev source files or dev tools by shortcut/executable name
    if matches!(
        lower_ext.as_str(),
        "rs" | "ts" | "tsx" | "js" | "jsx" | "py" | "go" | "java" | "c" | "cpp"
            | "h" | "cs" | "json" | "toml" | "yaml" | "yml" | "sql" | "sh" | "ps1" | "bat"
    ) {
        return "dev";
    }

    let dev_keywords = [
        "code", "vscode", "visual studio", "cursor", "windsurf", "antigravity",
        "idea", "pycharm", "webstorm", "goland", "clion", "datagrip", "rider",
        "android studio", "arduino", "git", "github", "docker", "postman", "apifox",
        "navicat", "dbeaver", "xshell", "finalshell", "mobaxterm", "terminal",
        "powershell", "wsl", "node", "python", "rust", "cargo", "redis", "mysql",
        "vmware", "virtualbox", "wireshark", "fiddler", "charles", "sublime",
        "notepad++", "trae", "zed", "putty", "winscp", "remote", "mstsc",
    ];
    if lower_ext == "rdp" || dev_keywords.iter().any(|k| lower_name.contains(k)) {
        return "dev";
    }

    let media_keywords = [
        "photoshop", "illustrator", "premiere", "after effects", "figma", "blender",
        "剪映", "capcut", "obs", "potplayer", "vlc", "网易云", "qq音乐", "spotify",
        "steam", "epic", "wegame", "哔哩哔哩", "bilibili", "爱奇艺", "腾讯视频",
        "优酷", "美图", "醒图", "davinci", "audition", "lightroom",
    ];
    if media_keywords.iter().any(|k| lower_name.contains(k)) {
        return "media";
    }

    let web_keywords = [
        "chrome", "edge", "firefox", "brave", "arc", "opera", "浏览器", "clash",
        "v2ray", "vpn", "向日葵", "todesk", "teamviewer", "网盘", "百度网盘", "阿里云盘",
    ];
    if web_keywords.iter().any(|k| lower_name.contains(k)) {
        return "web";
    }

    let docs_keywords = [
        "wps", "word", "excel", "powerpoint", "notion", "obsidian", "typora",
        "飞书", "钉钉", "企业微信", "语雀", "印象笔记", "onenote", "xmind", "福昕", "acrobat",
    ];
    if docs_keywords.iter().any(|k| lower_name.contains(k)) {
        return "docs";
    }

    // 6. Executables & Shortcuts default to "apps"
    if matches!(lower_ext.as_str(), "lnk" | "exe" | "msi" | "appref-ms") {
        return "apps";
    }

    "apps"
}

pub fn display_name_from_path(path: &Path) -> String {
    let fname = path
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    if let Some(stripped) = fname.strip_suffix(".lnk").or_else(|| fname.strip_suffix(".LNK")) {
        return stripped.to_string();
    }
    if let Some(stripped) = fname.strip_suffix(".url").or_else(|| fname.strip_suffix(".URL")) {
        return stripped.to_string();
    }
    fname
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_common_desktop_items_accurately() {
        assert_eq!(classify_entry("Visual Studio Code", "lnk", false), "dev");
        assert_eq!(classify_entry("项目季度汇报.docx", "docx", false), "docs");
        assert_eq!(classify_entry("封面设计.psd", "psd", false), "media");
        assert_eq!(classify_entry("我的工作资料", "", true), "folders");
        assert_eq!(classify_entry("backup.zip", "zip", false), "folders");
        assert_eq!(classify_entry("Google Chrome", "lnk", false), "web");
        assert_eq!(classify_entry("微信", "lnk", false), "apps");
    }
}
