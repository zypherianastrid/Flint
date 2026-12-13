use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{mpsc, Arc, Mutex};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{Emitter, Manager};

use crate::e2e;
use crate::error::AppError;
use crate::state::AppState;

#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq, Eq)]
pub struct LspServerStatus {
    pub language_id: String,
    pub server_name: String,
    pub command: String,
    pub available: bool,
    pub running: bool,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq, Eq)]
pub struct LspDiagnostic {
    pub start_line: u32,
    pub start_col: u32,
    pub end_line: u32,
    pub end_col: u32,
    pub severity: String,
    pub message: String,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct LspDiagnosticsEvent {
    pub language_id: String,
    pub uri: String,
    pub diagnostics: Vec<LspDiagnostic>,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct LspLogEvent {
    pub language_id: String,
    pub level: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq, Eq)]
pub struct LspCompletionItem {
    pub label: String,
    pub detail: Option<String>,
    pub kind: String,
    pub insert_text: Option<String>,
    pub documentation: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq, Eq)]
pub struct LspHoverResult {
    pub contents: String,
    pub start_line: Option<u32>,
    pub start_col: Option<u32>,
    pub end_line: Option<u32>,
    pub end_col: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq, Eq)]
pub struct LspLocation {
    pub uri: String,
    pub line: u32,
    pub column: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq, Eq)]
pub struct LspTextEdit {
    pub start_line: u32,
    pub start_col: u32,
    pub end_line: u32,
    pub end_col: u32,
    pub new_text: String,
}

type PendingRequests = Arc<Mutex<HashMap<i64, mpsc::Sender<Result<serde_json::Value, String>>>>>;

pub struct LspProcessSession {
    pub language_id: String,
    pub server_name: String,
    pub command: String,
    pub child: Mutex<Child>,
    pub stdin: Mutex<ChildStdin>,
    pub next_req_id: Mutex<i64>,
    pub pending: PendingRequests,
}

/// Converts a local filesystem path to a `file://` URI suitable for LSP servers.
pub fn path_to_file_uri(path: &str) -> String {
    if path.starts_with("file://") {
        return path.to_string();
    }
    let normalized = path.replace('\\', "/");
    if normalized.starts_with('/') {
        format!("file://{normalized}")
    } else {
        format!("file:///{normalized}")
    }
}

/// Converts a `file://` URI back into a host filesystem path string.
pub fn file_uri_to_path(uri: &str) -> String {
    let stripped = uri.strip_prefix("file:///").or_else(|| uri.strip_prefix("file://")).unwrap_or(uri);
    let decoded = stripped.replace("%20", " ").replace("%3A", ":").replace("%3a", ":");
    #[cfg(windows)]
    {
        decoded.replace('/', "\\")
    }
    #[cfg(not(windows))]
    {
        if uri.starts_with("file:///") {
            format!("/{decoded}")
        } else {
            decoded
        }
    }
}

/// Encodes a JSON-RPC 2.0 payload using LSP `Content-Length` framing.
pub fn encode_lsp_message(payload: &serde_json::Value) -> Result<Vec<u8>, AppError> {
    let body = serde_json::to_vec(payload)?;
    let header = format!("Content-Length: {}\r\n\r\n", body.len());
    let mut out = Vec::with_capacity(header.len() + body.len());
    out.extend_from_slice(header.as_bytes());
    out.extend_from_slice(&body);
    Ok(out)
}

/// Reads a single framed JSON-RPC message from an LSP stdout stream.
pub fn read_lsp_frame<R: BufRead>(reader: &mut R) -> Result<Option<serde_json::Value>, AppError> {
    let mut content_length: Option<usize> = None;
    loop {
        let mut line = String::new();
        let n = reader.read_line(&mut line)?;
        if n == 0 {
            return Ok(None);
        }
        let trimmed = line.trim_end_matches(['\r', '\n']);
        if trimmed.is_empty() {
            break;
        }
        if let Some((key, val)) = trimmed.split_once(':') {
            if key.trim().eq_ignore_ascii_case("Content-Length") {
                content_length = val.trim().parse::<usize>().ok();
            }
        }
    }

    let len = content_length.ok_or_else(|| AppError::Serialization("Missing Content-Length header".into()))?;
    if len > 16 * 1024 * 1024 {
        return Err(AppError::Serialization("LSP frame exceeds 16 MB limit".into()));
    }
    let mut buf = vec![0u8; len];
    reader.read_exact(&mut buf)?;
    let val: serde_json::Value = serde_json::from_slice(&buf)?;
    Ok(Some(val))
}

struct LspCandidateSpec {
    language_id: &'static str,
    server_name: &'static str,
    binaries: &'static [&'static str],
    args: &'static [&'static str],
}

const LSP_CATALOG: &[LspCandidateSpec] = &[
    LspCandidateSpec {
        language_id: "rust",
        server_name: "rust-analyzer",
        binaries: &["rust-analyzer"],
        args: &[],
    },
    LspCandidateSpec {
        language_id: "typescript",
        server_name: "TypeScript Language Server",
        binaries: &["typescript-language-server"],
        args: &["--stdio"],
    },
    LspCandidateSpec {
        language_id: "javascript",
        server_name: "TypeScript Language Server (JS)",
        binaries: &["typescript-language-server"],
        args: &["--stdio"],
    },
    LspCandidateSpec {
        language_id: "python",
        server_name: "Pyright / Pylsp",
        binaries: &["pyright-langserver", "pylsp"],
        args: &["--stdio"],
    },
    LspCandidateSpec {
        language_id: "go",
        server_name: "gopls",
        binaries: &["gopls"],
        args: &["serve"],
    },
    LspCandidateSpec {
        language_id: "cpp",
        server_name: "clangd",
        binaries: &["clangd"],
        args: &[],
    },
];

fn normalize_lsp_language(language_id: &str) -> &str {
    match language_id {
        "tsx" | "typescript" => "typescript",
        "jsx" | "javascript" => "javascript",
        "c" | "cpp" => "cpp",
        other => other,
    }
}

fn is_allowed_lsp_override(override_path: &Path, allowed_bins: &[&str]) -> bool {
    let Some(file_name) = override_path.file_name().and_then(|n| n.to_str()) else {
        return false;
    };
    let lower = file_name.to_ascii_lowercase();
    let stem = lower
        .strip_suffix(".exe")
        .or_else(|| lower.strip_suffix(".cmd"))
        .or_else(|| lower.strip_suffix(".bat"))
        .unwrap_or(&lower);
    allowed_bins
        .iter()
        .any(|allowed| stem == allowed.to_ascii_lowercase())
}

fn find_binary_in_path(bin_name: &str) -> Option<PathBuf> {
    let path_var = std::env::var_os("PATH")?;
    let cwd = std::env::current_dir().ok();
    let candidates: Vec<String> = if cfg!(windows) && !bin_name.ends_with(".exe") && !bin_name.ends_with(".cmd") {
        vec![
            format!("{bin_name}.exe"),
            format!("{bin_name}.cmd"),
            format!("{bin_name}.bat"),
            bin_name.to_string(),
        ]
    } else {
        vec![bin_name.to_string()]
    };

    for dir in std::env::split_paths(&path_var) {
        // Ignore empty, `.`, relative PATH segments, or current working directory to prevent CWD hijacking.
        if dir.as_os_str().is_empty() || !dir.is_absolute() || cwd.as_deref() == Some(dir.as_path()) {
            continue;
        }
        for cand in &candidates {
            let full = dir.join(cand);
            if full.is_file() {
                // Keep PATH entry as-is (do not canonicalize) so Windows rustup proxies
                // like `rust-analyzer.exe` preserve argv[0] and avoid `\\?\` UNC prefixes.
                return Some(full);
            }
        }
    }
    None
}

fn find_binary_in_extensions(app: &tauri::AppHandle, bin_name: &str) -> Option<PathBuf> {
    let base = e2e::e2e_data_dir()
        .map(|d| d.join("extensions"))
        .or_else(|| app.path().app_data_dir().ok().map(|d| d.join("extensions")))?;
    if !base.exists() {
        return None;
    }
    let target_exe = if cfg!(windows) {
        format!("{bin_name}.exe")
    } else {
        bin_name.to_string()
    };
    for entry in walkdir::WalkDir::new(base).max_depth(5).into_iter().flatten() {
        if entry.file_type().is_file() {
            if let Some(fname) = entry.file_name().to_str() {
                if fname.eq_ignore_ascii_case(&target_exe) || fname.eq_ignore_ascii_case(bin_name) {
                    return Some(entry.into_path());
                }
            }
        }
    }
    None
}

fn resolve_server_command(app: &tauri::AppHandle, spec: &LspCandidateSpec) -> Option<(PathBuf, &'static str)> {
    for &bin in spec.binaries {
        if let Some(p) = find_binary_in_extensions(app, bin) {
            return Some((p, "vsix-bundle"));
        }
        if let Some(p) = find_binary_in_path(bin) {
            return Some((p, "system-path"));
        }
    }
    None
}

fn send_lsp_payload(session: &LspProcessSession, payload: &serde_json::Value) -> Result<(), AppError> {
    let bytes = encode_lsp_message(payload)?;
    let mut stdin = session
        .stdin
        .lock()
        .map_err(|_| AppError::Internal("LSP stdin lock poisoned".into()))?;
    stdin.write_all(&bytes)?;
    stdin.flush()?;
    Ok(())
}

fn request_lsp_sync(
    session: &LspProcessSession,
    method: &str,
    params: serde_json::Value,
    timeout_ms: u64,
) -> Result<serde_json::Value, AppError> {
    let req_id = {
        let mut guard = session
            .next_req_id
            .lock()
            .map_err(|_| AppError::Internal("LSP id lock poisoned".into()))?;
        *guard += 1;
        *guard
    };

    let (tx, rx) = mpsc::channel();
    if let Ok(mut pending) = session.pending.lock() {
        pending.insert(req_id, tx);
    }

    let msg = serde_json::json!({
        "jsonrpc": "2.0",
        "id": req_id,
        "method": method,
        "params": params,
    });
    if let Err(err) = send_lsp_payload(session, &msg) {
        if let Ok(mut pending) = session.pending.lock() {
            pending.remove(&req_id);
        }
        return Err(err);
    }

    match rx.recv_timeout(Duration::from_millis(timeout_ms)) {
        Ok(Ok(val)) => Ok(val),
        Ok(Err(err)) => Err(AppError::Internal(err)),
        Err(_) => {
            if let Ok(mut pending) = session.pending.lock() {
                pending.remove(&req_id);
            }
            Err(AppError::Internal(format!("LSP request `{method}` timed out")))
        }
    }
}

fn map_severity(code: u64) -> &'static str {
    match code {
        1 => "error",
        2 => "warning",
        3 => "info",
        _ => "hint",
    }
}

fn map_completion_kind(code: u64) -> &'static str {
    match code {
        2 | 3 => "function",
        4 => "constructor",
        5 | 6 | 10 => "variable",
        7 | 8 => "class",
        9 => "module",
        14 => "keyword",
        15 => "snippet",
        22 => "struct",
        _ => "text",
    }
}

pub fn parse_publish_diagnostics(params: &serde_json::Value) -> (String, Vec<LspDiagnostic>) {
    let uri = params.get("uri").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let mut out = Vec::new();
    if let Some(arr) = params.get("diagnostics").and_then(|v| v.as_array()) {
        for item in arr {
            let range = &item["range"];
            let start_line = range["start"]["line"].as_u64().unwrap_or(0) as u32;
            let start_col = range["start"]["character"].as_u64().unwrap_or(0) as u32;
            let end_line = range["end"]["line"].as_u64().unwrap_or(start_line as u64) as u32;
            let end_col = range["end"]["character"].as_u64().unwrap_or(start_col as u64) as u32;
            let sev_num = item.get("severity").and_then(|v| v.as_u64()).unwrap_or(1);
            let message = item.get("message").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let source = item.get("source").and_then(|v| v.as_str()).unwrap_or("lsp").to_string();
            if !message.is_empty() {
                out.push(LspDiagnostic {
                    start_line,
                    start_col,
                    end_line,
                    end_col,
                    severity: map_severity(sev_num).to_string(),
                    message,
                    source,
                });
            }
        }
    }
    (uri, out)
}

pub fn parse_completions_response(result: &serde_json::Value) -> Vec<LspCompletionItem> {
    let items_val = if let Some(arr) = result.as_array() {
        arr.as_slice()
    } else if let Some(arr) = result.get("items").and_then(|v| v.as_array()) {
        arr.as_slice()
    } else {
        &[]
    };
    let mut out = Vec::with_capacity(items_val.len().min(64));
    for item in items_val.iter().take(64) {
        let Some(label) = item.get("label").and_then(|v| v.as_str()) else {
            continue;
        };
        let detail = item.get("detail").and_then(|v| v.as_str()).map(String::from);
        let kind_num = item.get("kind").and_then(|v| v.as_u64()).unwrap_or(1);
        let insert_text = item.get("insertText").and_then(|v| v.as_str()).map(String::from);
        let documentation = match item.get("documentation") {
            Some(serde_json::Value::String(s)) => Some(s.clone()),
            Some(serde_json::Value::Object(o)) => o.get("value").and_then(|v| v.as_str()).map(String::from),
            _ => None,
        };
        out.push(LspCompletionItem {
            label: label.to_string(),
            detail,
            kind: map_completion_kind(kind_num).to_string(),
            insert_text,
            documentation,
        });
    }
    out
}

pub fn parse_hover_response(result: &serde_json::Value) -> Option<LspHoverResult> {
    if result.is_null() {
        return None;
    }
    let contents_val = result.get("contents")?;
    let text = match contents_val {
        serde_json::Value::String(s) => s.clone(),
        serde_json::Value::Object(obj) => obj.get("value").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        serde_json::Value::Array(arr) => arr
            .iter()
            .filter_map(|item| match item {
                serde_json::Value::String(s) => Some(s.clone()),
                serde_json::Value::Object(obj) => obj.get("value").and_then(|v| v.as_str()).map(String::from),
                _ => None,
            })
            .collect::<Vec<_>>()
            .join("\n\n"),
        _ => String::new(),
    };
    if text.trim().is_empty() {
        return None;
    }
    let range = result.get("range");
    Some(LspHoverResult {
        contents: text,
        start_line: range.and_then(|r| r["start"]["line"].as_u64()).map(|v| v as u32),
        start_col: range.and_then(|r| r["start"]["character"].as_u64()).map(|v| v as u32),
        end_line: range.and_then(|r| r["end"]["line"].as_u64()).map(|v| v as u32),
        end_col: range.and_then(|r| r["end"]["character"].as_u64()).map(|v| v as u32),
    })
}

/// Detects available Language Servers in PATH or installed `.vsix` extensions.
#[tauri::command]
#[specta::specta]
pub fn lsp_detect_servers(app: tauri::AppHandle, state: tauri::State<'_, AppState>) -> Vec<LspServerStatus> {
    let running_langs: std::collections::HashSet<String> = state
        .lsp_sessions
        .lock()
        .map(|m| m.keys().cloned().collect())
        .unwrap_or_default();

    LSP_CATALOG
        .iter()
        .map(|spec| {
            let resolved = resolve_server_command(&app, spec);
            let running = running_langs.contains(spec.language_id);
            LspServerStatus {
                language_id: spec.language_id.to_string(),
                server_name: spec.server_name.to_string(),
                command: resolved
                    .as_ref()
                    .map(|(p, _)| p.to_string_lossy().to_string())
                    .unwrap_or_else(|| spec.binaries[0].to_string()),
                available: resolved.is_some(),
                running,
                source: resolved.map(|(_, s)| s.to_string()).unwrap_or_else(|| "missing".to_string()),
            }
        })
        .collect()
}

/// Starts (or reuses) a native stdio LSP server for a given language.
#[tauri::command]
#[specta::specta]
pub async fn lsp_start(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    language_id: String,
    workspace_root: Option<String>,
    command_override: Option<String>,
) -> Result<LspServerStatus, AppError> {
    let norm_lang = normalize_lsp_language(&language_id).to_string();
    if let Ok(guard) = state.lsp_sessions.lock() {
        if let Some(existing) = guard.get(&norm_lang) {
            return Ok(LspServerStatus {
                language_id: norm_lang,
                server_name: existing.server_name.clone(),
                command: existing.command.clone(),
                available: true,
                running: true,
                source: "active".to_string(),
            });
        }
    }

    let spec = LSP_CATALOG
        .iter()
        .find(|s| s.language_id == norm_lang)
        .ok_or_else(|| AppError::NotFound(format!("No built-in LSP configuration for language `{norm_lang}`")))?;

    let (bin_path, args, source_tag) = if let Some(cmd_str) = command_override.as_deref().filter(|s| !s.trim().is_empty()) {
        let trimmed = cmd_str.trim();
        if trimmed.contains('\0') {
            return Err(AppError::InvalidPath("Invalid NUL byte in LSP command override".to_string()));
        }
        let override_path = PathBuf::from(trimmed);
        if !override_path.is_absolute() || !override_path.is_file() {
            return Err(AppError::InvalidPath(format!(
                "LSP command override must be an existing absolute executable path: {trimmed}"
            )));
        }
        if !is_allowed_lsp_override(&override_path, spec.binaries) {
            return Err(AppError::InvalidPath(format!(
                "Disallowed LSP executable override `{trimmed}`; expected one of: {}",
                spec.binaries.join(", ")
            )));
        }
        (override_path, spec.args.to_vec(), "override")
    } else if let Some((p, src)) = resolve_server_command(&app, spec) {
        (p, spec.args.to_vec(), src)
    } else {
        return Err(AppError::NotFound(format!(
            "Language server `{}` not found in PATH or extensions folder",
            spec.binaries[0]
        )));
    };

    let mut cmd = Command::new(&bin_path);
    cmd.args(&args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    if let Some(root) = workspace_root.as_deref().filter(|r| Path::new(r).exists()) {
        cmd.current_dir(root);
    }

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| AppError::Io(format!("Failed spawning `{}`: {e}", bin_path.display())))?;
    let stdin = child
        .stdin
        .take()
        .ok_or_else(|| AppError::Internal("Failed taking LSP stdin".into()))?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| AppError::Internal("Failed taking LSP stdout".into()))?;

    let pending: PendingRequests =
        Arc::new(Mutex::new(HashMap::new()));
    let pending_reader = Arc::clone(&pending);
    let app_handle = app.clone();
    let lang_for_thread = norm_lang.clone();

    std::thread::spawn(move || {
        let mut reader = BufReader::new(stdout);
        while let Ok(Some(msg)) = read_lsp_frame(&mut reader) {
            if let Some(id_val) = msg.get("id").and_then(|v| v.as_i64()) {
                if let Some(tx) = pending_reader.lock().ok().and_then(|mut m| m.remove(&id_val)) {
                    if let Some(err) = msg.get("error") {
                        let msg_str = err.get("message").and_then(|v| v.as_str()).unwrap_or("LSP error");
                        let _ = tx.send(Err(msg_str.to_string()));
                    } else {
                        let _ = tx.send(Ok(msg.get("result").cloned().unwrap_or(serde_json::Value::Null)));
                    }
                    continue;
                }
            }
            if let Some(method) = msg.get("method").and_then(|v| v.as_str()) {
                let params = msg.get("params").cloned().unwrap_or(serde_json::Value::Null);
                if method == "textDocument/publishDiagnostics" {
                    let (uri, diagnostics) = parse_publish_diagnostics(&params);
                    let _ = app_handle.emit(
                        "lsp:diagnostics",
                        LspDiagnosticsEvent {
                            language_id: lang_for_thread.clone(),
                            uri,
                            diagnostics,
                        },
                    );
                } else if method == "window/logMessage" || method == "window/showMessage" {
                    let msg_txt = params.get("message").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    if !msg_txt.is_empty() {
                        let _ = app_handle.emit(
                            "lsp:log",
                            LspLogEvent {
                                language_id: lang_for_thread.clone(),
                                level: "info".to_string(),
                                message: msg_txt,
                            },
                        );
                    }
                }
            }
        }
    });

    let cmd_display = bin_path.to_string_lossy().to_string();
    let session = Arc::new(LspProcessSession {
        language_id: norm_lang.clone(),
        server_name: spec.server_name.to_string(),
        command: cmd_display.clone(),
        child: Mutex::new(child),
        stdin: Mutex::new(stdin),
        next_req_id: Mutex::new(0),
        pending,
    });

    let root_uri = workspace_root
        .as_deref()
        .filter(|r| !r.trim().is_empty())
        .map(path_to_file_uri);

    let init_params = serde_json::json!({
        "processId": std::process::id(),
        "rootUri": root_uri,
        "capabilities": {
            "textDocument": {
                "synchronization": { "didSave": true, "dynamicRegistration": false },
                "completion": { "completionItem": { "snippetSupport": true } },
                "hover": { "contentFormat": ["markdown", "plaintext"] },
                "publishDiagnostics": { "relatedInformation": true }
            }
        },
        "clientInfo": { "name": "Flint", "version": env!("CARGO_PKG_VERSION") }
    });

    let session_clone = Arc::clone(&session);
    tauri::async_runtime::spawn_blocking(move || {
        request_lsp_sync(&session_clone, "initialize", init_params, 8000)?;
        let _ = send_lsp_payload(
            &session_clone,
            &serde_json::json!({ "jsonrpc": "2.0", "method": "initialized", "params": {} }),
        );
        Ok::<(), AppError>(())
    })
    .await
    .map_err(|e| AppError::Internal(format!("LSP init join error: {e}")))??;

    if let Ok(mut guard) = state.lsp_sessions.lock() {
        guard.insert(norm_lang.clone(), session);
    }

    Ok(LspServerStatus {
        language_id: norm_lang,
        server_name: spec.server_name.to_string(),
        command: cmd_display,
        available: true,
        running: true,
        source: source_tag.to_string(),
    })
}

/// Sends `didOpen`, `didChange`, or `didClose` notification to an active LSP session.
#[tauri::command]
#[specta::specta]
pub fn lsp_notify_document(
    state: tauri::State<'_, AppState>,
    language_id: String,
    file_path: String,
    version: u32,
    text: String,
    kind: String,
) -> Result<(), AppError> {
    let norm_lang = normalize_lsp_language(&language_id);
    let session = state
        .lsp_sessions
        .lock()
        .ok()
        .and_then(|g| g.get(norm_lang).cloned());
    let Some(session) = session else {
        return Ok(());
    };
    let uri = path_to_file_uri(&file_path);
    let payload = match kind.as_str() {
        "open" => serde_json::json!({
            "jsonrpc": "2.0",
            "method": "textDocument/didOpen",
            "params": {
                "textDocument": {
                    "uri": uri,
                    "languageId": norm_lang,
                    "version": version,
                    "text": text
                }
            }
        }),
        "close" => serde_json::json!({
            "jsonrpc": "2.0",
            "method": "textDocument/didClose",
            "params": { "textDocument": { "uri": uri } }
        }),
        _ => serde_json::json!({
            "jsonrpc": "2.0",
            "method": "textDocument/didChange",
            "params": {
                "textDocument": { "uri": uri, "version": version },
                "contentChanges": [{ "text": text }]
            }
        }),
    };
    send_lsp_payload(&session, &payload)
}

/// Requests autocomplete suggestions from the active LSP server at `(line, character)` (0-based).
#[tauri::command]
#[specta::specta]
pub async fn lsp_request_completion(
    state: tauri::State<'_, AppState>,
    language_id: String,
    file_path: String,
    line: u32,
    character: u32,
) -> Result<Vec<LspCompletionItem>, AppError> {
    let norm_lang = normalize_lsp_language(&language_id);
    let session = state
        .lsp_sessions
        .lock()
        .ok()
        .and_then(|g| g.get(norm_lang).cloned());
    let Some(session) = session else {
        return Ok(Vec::new());
    };
    let uri = path_to_file_uri(&file_path);
    let params = serde_json::json!({
        "textDocument": { "uri": uri },
        "position": { "line": line, "character": character }
    });
    let res = tauri::async_runtime::spawn_blocking(move || request_lsp_sync(&session, "textDocument/completion", params, 2500))
        .await
        .map_err(|e| AppError::Internal(format!("LSP completion task failed: {e}")))??;
    Ok(parse_completions_response(&res))
}

/// Requests hover documentation/type info from the active LSP server at `(line, character)` (0-based).
#[tauri::command]
#[specta::specta]
pub async fn lsp_request_hover(
    state: tauri::State<'_, AppState>,
    language_id: String,
    file_path: String,
    line: u32,
    character: u32,
) -> Result<Option<LspHoverResult>, AppError> {
    let norm_lang = normalize_lsp_language(&language_id);
    let session = state
        .lsp_sessions
        .lock()
        .ok()
        .and_then(|g| g.get(norm_lang).cloned());
    let Some(session) = session else {
        return Ok(None);
    };
    let uri = path_to_file_uri(&file_path);
    let params = serde_json::json!({
        "textDocument": { "uri": uri },
        "position": { "line": line, "character": character }
    });
    let res = tauri::async_runtime::spawn_blocking(move || request_lsp_sync(&session, "textDocument/hover", params, 2500))
        .await
        .map_err(|e| AppError::Internal(format!("LSP hover task failed: {e}")))??;
    Ok(parse_hover_response(&res))
}

/// Requests go-to-definition target location(s) from the active LSP server.
#[tauri::command]
#[specta::specta]
pub async fn lsp_request_definition(
    state: tauri::State<'_, AppState>,
    language_id: String,
    file_path: String,
    line: u32,
    character: u32,
) -> Result<Vec<LspLocation>, AppError> {
    let norm_lang = normalize_lsp_language(&language_id);
    let session = state
        .lsp_sessions
        .lock()
        .ok()
        .and_then(|g| g.get(norm_lang).cloned());
    let Some(session) = session else {
        return Ok(Vec::new());
    };
    let uri = path_to_file_uri(&file_path);
    let params = serde_json::json!({
        "textDocument": { "uri": uri },
        "position": { "line": line, "character": character }
    });
    let res = tauri::async_runtime::spawn_blocking(move || request_lsp_sync(&session, "textDocument/definition", params, 2500))
        .await
        .map_err(|e| AppError::Internal(format!("LSP definition task failed: {e}")))??;

    let mut locations = Vec::new();
    let arr = match res {
        serde_json::Value::Array(items) => items,
        serde_json::Value::Object(_) => vec![res],
        _ => Vec::new(),
    };
    for item in arr {
        let uri_str = item
            .get("uri")
            .or_else(|| item.get("targetUri"))
            .and_then(|v| v.as_str());
        let range = item.get("range").or_else(|| item.get("targetSelectionRange"));
        if let (Some(u), Some(r)) = (uri_str, range) {
            locations.push(LspLocation {
                uri: file_uri_to_path(u),
                line: r["start"]["line"].as_u64().unwrap_or(0) as u32 + 1,
                column: r["start"]["character"].as_u64().unwrap_or(0) as u32 + 1,
            });
        }
    }
    Ok(locations)
}

/// Requests formatting edits from the active LSP server.
#[tauri::command]
#[specta::specta]
pub async fn lsp_request_format(
    state: tauri::State<'_, AppState>,
    language_id: String,
    file_path: String,
    tab_size: u32,
    insert_spaces: bool,
) -> Result<Vec<LspTextEdit>, AppError> {
    let norm_lang = normalize_lsp_language(&language_id);
    let session = state
        .lsp_sessions
        .lock()
        .ok()
        .and_then(|g| g.get(norm_lang).cloned());
    let Some(session) = session else {
        return Ok(Vec::new());
    };
    let uri = path_to_file_uri(&file_path);
    let params = serde_json::json!({
        "textDocument": { "uri": uri },
        "options": { "tabSize": tab_size, "insertSpaces": insert_spaces }
    });
    let res = tauri::async_runtime::spawn_blocking(move || request_lsp_sync(&session, "textDocument/formatting", params, 3500))
        .await
        .map_err(|e| AppError::Internal(format!("LSP formatting task failed: {e}")))??;

    let mut edits = Vec::new();
    if let Some(arr) = res.as_array() {
        for ed in arr {
            let range = &ed["range"];
            if let Some(new_text) = ed.get("newText").and_then(|v| v.as_str()) {
                edits.push(LspTextEdit {
                    start_line: range["start"]["line"].as_u64().unwrap_or(0) as u32,
                    start_col: range["start"]["character"].as_u64().unwrap_or(0) as u32,
                    end_line: range["end"]["line"].as_u64().unwrap_or(0) as u32,
                    end_col: range["end"]["character"].as_u64().unwrap_or(0) as u32,
                    new_text: new_text.to_string(),
                });
            }
        }
    }
    Ok(edits)
}

/// Shuts down and terminates an active LSP server session.
#[tauri::command]
#[specta::specta]
pub fn lsp_stop(state: tauri::State<'_, AppState>, language_id: String) -> Result<bool, AppError> {
    let norm_lang = normalize_lsp_language(&language_id).to_string();
    let removed = state.lsp_sessions.lock().ok().and_then(|mut g| g.remove(&norm_lang));
    if let Some(session) = removed {
        let _ = send_lsp_payload(
            &session,
            &serde_json::json!({ "jsonrpc": "2.0", "method": "exit", "params": null }),
        );
        if let Ok(mut child) = session.child.lock() {
            let _ = child.kill();
            let _ = child.wait();
        }
        return Ok(true);
    }
    Ok(false)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    #[test]
    fn roundtrips_lsp_content_length_framing() {
        let msg = serde_json::json!({
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": { "label": "Flint LSP" }
        });
        let wire = encode_lsp_message(&msg).expect("encode LSP message");
        let text = String::from_utf8_lossy(&wire);
        assert!(text.starts_with("Content-Length: "));

        let mut reader = BufReader::new(Cursor::new(wire));
        let decoded = read_lsp_frame(&mut reader)
            .expect("read LSP frame")
            .expect("frame present");
        assert_eq!(decoded["id"], 1);
        assert_eq!(decoded["method"], "initialize");
    }

    #[test]
    fn parses_lsp_diagnostics_completions_and_hover_cleanly() {
        let diag_payload = serde_json::json!({
            "uri": "file:///C:/repo/main.rs",
            "diagnostics": [
                {
                    "range": { "start": { "line": 4, "character": 8 }, "end": { "line": 4, "character": 15 } },
                    "severity": 1,
                    "source": "rust-analyzer",
                    "message": "cannot find value `missing` in this scope"
                },
                {
                    "range": { "start": { "line": 1, "character": 0 }, "end": { "line": 1, "character": 10 } },
                    "severity": 2,
                    "source": "rustc",
                    "message": "unused import"
                }
            ]
        });
        let (uri, diags) = parse_publish_diagnostics(&diag_payload);
        assert_eq!(uri, "file:///C:/repo/main.rs");
        assert_eq!(diags.len(), 2);
        assert_eq!(diags[0].severity, "error");
        assert_eq!(diags[1].severity, "warning");

        let comp_payload = serde_json::json!({
            "isIncomplete": false,
            "items": [
                { "label": "println!", "kind": 3, "detail": "macro_rules!", "insertText": "println!(\"{}\", $1)" }
            ]
        });
        let items = parse_completions_response(&comp_payload);
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].kind, "function");

        let hover_payload = serde_json::json!({
            "contents": { "kind": "markdown", "value": "```rust\nfn main()\n```" },
            "range": { "start": { "line": 0, "character": 3 }, "end": { "line": 0, "character": 7 } }
        });
        let hover = parse_hover_response(&hover_payload).expect("hover parsed");
        assert!(hover.contents.contains("fn main()"));
        assert_eq!(hover.start_line, Some(0));
    }
}
