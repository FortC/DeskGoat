//! Standalone Console Binary (`deskgoat-cli.exe`) for DeskGoat CLI & MCP stdio server.
//!
//! Uses Windows console subsystem so PowerShell/CMD/Git Bash/MCP hosts get instant synchronous
//! stdout/stderr with zero GUI/WebView2 overhead (< 15ms startup, ~2 MB RAM).

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let code = deskgoat_lib::run_cli_main(&args);
    std::process::exit(code);
}
