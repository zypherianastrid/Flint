use std::collections::{HashMap, HashSet};
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{mpsc, Arc, Mutex};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{Emitter, Manager};

use crate::commands::lsp::{LspCompletionItem, LspDiagnosticsEvent, LspTextEdit};
use crate::e2e;
use crate::error::AppError;
use crate::state::AppState;

const SHIM_SCRIPT_SOURCE: &str = include_str!("ext_host_shim.cjs");

#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq, Eq)]
pub struct ExtHostStatus {
    pub available: bool,
    pub running: bool,
    pub runtime_name: String,
    pub runtime_path: Option<String>,
    pub activated_ids: Vec<String>,
    pub registered_commands: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type, PartialEq, Eq)]
pub struct ExtHostActivateResult {
    pub extension_id: String,
    pub commands: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct ExtHostMessageEvent {
    pub level: String,
    pub message: String,
    pub extension_id: String,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct ExtHostLogEvent {
    pub extension_id: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct ExtHostEditEvent {
    pub uri: String,
    pub new_text: String,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct ExtHostWebviewEvent {
    pub id: String,
    pub view_type: String,
    pub title: String,
    pub html: String,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct ExtHostStatusBarEvent {
    pub id: String,
    pub text: Option<String>,
    pub tooltip: Option<String>,
    pub command: Option<String>,
    pub visible: bool,
}

type PendingRequests = Arc<Mutex<HashMap<i64, mpsc::Sender<Result<serde_json::Value, String>>>>>;

pub struct ExtHostSession {
    pub runtime_path: String,
    pub child: Mutex<Child>,
    pub stdin: Mutex<ChildStdin>,
    pub next_req_id: Mutex<i64>,
    pub pending: PendingRequests,
    pub activated_ids: Mutex<HashSet<String>>,
    pub registered_commands: Mutex<Vec<String>>,
}

fn find_node_binary() -> Option<PathBuf> {
    let path_var = std::env::var_os("PATH")?;
    let cwd = std::env::current_dir().ok();
    let candidates = if cfg!(windows) {
        vec!["node.exe", "node.cmd", "node"]
    } else {
        vec!["node"]
    };
    for dir in std::env::split_paths(&path_var) {
        if dir.as_os_str().is_empty() || !dir.is_absolute() || cwd.as_deref() == Some(dir.as_path()) {
            continue;
        }
        for cand in &candidates {
            let full = dir.join(cand);
            if full.is_file() {
                // Keep resolved PATH entry without canonicalize() to avoid `\\?\` UNC prefixes on Windows.
                return Some(full);
            }
        }
    }
    None
}

fn resolve_entry_file(install_dir: &str, main_entry: &str) -> Option<String> {
    let clean = main_entry.trim().trim_start_matches("./").replace('\\', "/");
    let root = Path::new(install_dir);
    let canonical_root = std::fs::canonicalize(root).ok()?;
    let ensure_contained = |cand: PathBuf| -> Option<String> {
        if !cand.is_file() {
            return None;
        }
        let canon = std::fs::canonicalize(&cand).ok()?;
        if canon.starts_with(&canonical_root) {
            Some(canon.to_string_lossy().to_string())
        } else {
            None
        }
    };
    if let Some(hit) = ensure_contained(root.join("extension").join(&clean)) {
        return Some(hit);
    }
    if let Some(hit) = ensure_contained(root.join(&clean)) {
        return Some(hit);
    }
    if !clean.ends_with(".js") && !clean.ends_with(".cjs") {
        if let Some(hit) = ensure_contained(root.join("extension").join(format!("{clean}.js"))) {
            return Some(hit);
        }
        if let Some(hit) = ensure_contained(root.join(format!("{clean}.js"))) {
            return Some(hit);
        }
    }
    None
}

fn send_host_request(
    session: &ExtHostSession,
    method: &str,
    params: serde_json::Value,
    timeout_ms: u64,
) -> Result<serde_json::Value, AppError> {
    let req_id = {
        let mut g = session
            .next_req_id
            .lock()
            .map_err(|_| AppError::Internal("Extension host id lock poisoned".into()))?;
        *g += 1;
        *g
    };

    let (tx, rx) = mpsc::channel();
    if let Ok(mut pending) = session.pending.lock() {
        pending.insert(req_id, tx);
    }

    let line = serde_json::json!({
        "id": req_id,
        "method": method,
        "params": params,
    });
    let serialized = format!("{}\n", serde_json::to_string(&line)?);

    {
        let mut stdin = session
            .stdin
            .lock()
            .map_err(|_| AppError::Internal("Extension host stdin lock poisoned".into()))?;
        if let Err(err) = stdin.write_all(serialized.as_bytes()).and_then(|_| stdin.flush()) {
            if let Ok(mut pending) = session.pending.lock() {
                pending.remove(&req_id);
            }
            return Err(AppError::Io(format!("Failed writing to extension host: {err}")));
        }
    }

    match rx.recv_timeout(Duration::from_millis(timeout_ms)) {
        Ok(Ok(val)) => Ok(val),
        Ok(Err(err)) => Err(AppError::Internal(err)),
        Err(_) => {
            if let Ok(mut pending) = session.pending.lock() {
                pending.remove(&req_id);
            }
            Err(AppError::Internal(format!("Extension host `{method}` timed out")))
        }
    }
}

fn host_dir(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    let base = e2e::e2e_data_dir()
        .or_else(|| app.path().app_data_dir().ok())
        .ok_or_else(|| AppError::Internal("App data directory unavailable".into()))?;
    let dir = base.join("extensions").join(".flint-host");
    std::fs::create_dir_all(&dir)?;
    Ok(dir)
}

fn spawn_host_session<F>(
    node_path: &Path,
    shim_file: &Path,
    on_event: F,
) -> Result<Arc<ExtHostSession>, AppError>
where
    F: Fn(&str, serde_json::Value) + Send + Sync + 'static,
{
    std::fs::write(shim_file, SHIM_SCRIPT_SOURCE)?;

    let mut cmd = Command::new(node_path);
    cmd.arg(shim_file)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| AppError::Io(format!("Failed starting Node Extension Host: {e}")))?;
    let stdin = child
        .stdin
        .take()
        .ok_or_else(|| AppError::Internal("Missing ext host stdin".into()))?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| AppError::Internal("Missing ext host stdout".into()))?;

    let pending: PendingRequests =
        Arc::new(Mutex::new(HashMap::new()));
    let pending_reader = Arc::clone(&pending);

    std::thread::spawn(move || {
        let mut reader = BufReader::new(stdout);
        let mut line = String::new();
        while let Ok(n) = reader.read_line(&mut line) {
            if n == 0 {
                break;
            }
            let trimmed = line.trim();
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(trimmed) {
                match val.get("type").and_then(|v| v.as_str()) {
                    Some("response") => {
                        if let Some(id_val) = val.get("id").and_then(|v| v.as_i64()) {
                            if let Some(tx) = pending_reader.lock().ok().and_then(|mut m| m.remove(&id_val)) {
                                if let Some(err) = val.get("error").and_then(|v| v.as_str()) {
                                    let _ = tx.send(Err(err.to_string()));
                                } else {
                                    let _ = tx.send(Ok(val.get("result").cloned().unwrap_or(serde_json::Value::Null)));
                                }
                            }
                        }
                    }
                    Some("event") => {
                        if let Some(ev_name) = val.get("event").and_then(|v| v.as_str()) {
                            let payload = val.get("payload").cloned().unwrap_or(serde_json::Value::Null);
                            on_event(ev_name, payload);
                        }
                    }
                    _ => {}
                }
            }
            line.clear();
        }
    });

    let session = Arc::new(ExtHostSession {
        runtime_path: node_path.to_string_lossy().to_string(),
        child: Mutex::new(child),
        stdin: Mutex::new(stdin),
        next_req_id: Mutex::new(0),
        pending,
        activated_ids: Mutex::new(HashSet::new()),
        registered_commands: Mutex::new(Vec::new()),
    });

    send_host_request(&session, "ping", serde_json::json!({}), 5000)?;
    Ok(session)
}

fn build_status(state: &AppState) -> ExtHostStatus {
    let detected = find_node_binary();
    if let Ok(guard) = state.ext_host.lock() {
        if let Some(sess) = guard.as_ref() {
            let mut activated: Vec<String> = sess
                .activated_ids
                .lock()
                .map(|s| s.iter().cloned().collect())
                .unwrap_or_default();
            activated.sort();
            let cmds = sess
                .registered_commands
                .lock()
                .map(|c| c.clone())
                .unwrap_or_default();
            return ExtHostStatus {
                available: true,
                running: true,
                runtime_name: "Node.js".to_string(),
                runtime_path: Some(sess.runtime_path.clone()),
                activated_ids: activated,
                registered_commands: cmds,
            };
        }
    }
    ExtHostStatus {
        available: detected.is_some(),
        running: false,
        runtime_name: "Node.js".to_string(),
        runtime_path: detected.map(|p| p.to_string_lossy().to_string()),
        activated_ids: Vec::new(),
        registered_commands: Vec::new(),
    }
}

/// Checks Node.js sidecar runtime availability and active VS Code extension host state.
#[tauri::command]
#[specta::specta]
pub fn ext_host_status(state: tauri::State<'_, AppState>) -> ExtHostStatus {
    build_status(&state)
}

/// Starts the Node.js VS Code Extension Host sidecar (if not already running).
#[tauri::command]
#[specta::specta]
pub async fn ext_host_start(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    workspace_root: Option<String>,
) -> Result<ExtHostStatus, AppError> {
    {
        if let Ok(guard) = state.ext_host.lock() {
            if guard.is_some() {
                return Ok(build_status(&state));
            }
        }
    }

    let node_path = find_node_binary().ok_or_else(|| {
        AppError::NotFound("Node.js binary (`node`) not found in PATH for Extension Host sidecar".into())
    })?;
    let dir = host_dir(&app)?;
    let shim_file = dir.join("extension-host.cjs");
    let app_handle = app.clone();

    let session = tauri::async_runtime::spawn_blocking(move || {
        spawn_host_session(&node_path, &shim_file, move |ev_name, payload| match ev_name {
            "message" => {
                let _ = app_handle.emit(
                    "ext-host:message",
                    ExtHostMessageEvent {
                        level: payload.get("level").and_then(|v| v.as_str()).unwrap_or("info").to_string(),
                        message: payload.get("message").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                        extension_id: payload.get("extensionId").and_then(|v| v.as_str()).unwrap_or("vscode").to_string(),
                    },
                );
            }
            "log" => {
                let _ = app_handle.emit(
                    "ext-host:log",
                    ExtHostLogEvent {
                        extension_id: payload.get("extensionId").and_then(|v| v.as_str()).unwrap_or("host").to_string(),
                        message: payload.get("message").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    },
                );
            }
            "diagnostics" => {
                let uri = payload.get("uri").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let diagnostics = payload
                    .get("diagnostics")
                    .and_then(|v| serde_json::from_value(v.clone()).ok())
                    .unwrap_or_default();
                let _ = app_handle.emit(
                    "ext-host:diagnostics",
                    LspDiagnosticsEvent {
                        language_id: "vscode-host".to_string(),
                        uri,
                        diagnostics,
                    },
                );
            }
            "edit" => {
                let _ = app_handle.emit(
                    "ext-host:edit",
                    ExtHostEditEvent {
                        uri: payload.get("uri").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                        new_text: payload.get("newText").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    },
                );
            }
            "webview" => {
                let _ = app_handle.emit(
                    "ext-host:webview",
                    ExtHostWebviewEvent {
                        id: payload.get("id").and_then(|v| v.as_str()).unwrap_or("wv").to_string(),
                        view_type: payload.get("viewType").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                        title: payload.get("title").and_then(|v| v.as_str()).unwrap_or("Extension Webview").to_string(),
                        html: payload.get("html").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    },
                );
            }
            "statusBar" => {
                let _ = app_handle.emit(
                    "ext-host:status-bar",
                    ExtHostStatusBarEvent {
                        id: payload.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                        text: payload.get("text").and_then(|v| v.as_str()).map(String::from),
                        tooltip: payload.get("tooltip").and_then(|v| v.as_str()).map(String::from),
                        command: payload.get("command").and_then(|v| v.as_str()).map(String::from),
                        visible: payload.get("visible").and_then(|v| v.as_bool()).unwrap_or(false),
                    },
                );
            }
            _ => {}
        })
    })
    .await
    .map_err(|e| AppError::Internal(format!("Join error starting ext host: {e}")))??;

    if let Some(root) = workspace_root.filter(|r| !r.trim().is_empty()) {
        let sess_clone = Arc::clone(&session);
        let _ = tauri::async_runtime::spawn_blocking(move || {
            send_host_request(&sess_clone, "setWorkspace", serde_json::json!({ "workspaceRoot": root }), 2000)
        })
        .await;
    }

    if let Ok(mut guard) = state.ext_host.lock() {
        *guard = Some(session);
    }

    Ok(build_status(&state))
}

/// Activates an extracted `.vsix` JS/TS extension inside the running Node sidecar Extension Host.
#[tauri::command]
#[specta::specta]
pub async fn ext_host_activate_extension(
    state: tauri::State<'_, AppState>,
    extension_id: String,
    install_dir: String,
    main_entry: String,
) -> Result<ExtHostActivateResult, AppError> {
    let session = state
        .ext_host
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .ok_or_else(|| AppError::NotFound("Extension Host sidecar is not running".into()))?;

    let resolved_entry = resolve_entry_file(&install_dir, &main_entry).ok_or_else(|| {
        AppError::NotFound(format!("Extension main entry `{main_entry}` not found under `{install_dir}`"))
    })?;

    let ext_id = extension_id.clone();
    let sess_clone = Arc::clone(&session);
    let res = tauri::async_runtime::spawn_blocking(move || {
        send_host_request(
            &sess_clone,
            "activateExtension",
            serde_json::json!({
                "extensionId": ext_id,
                "installDir": install_dir,
                "mainPath": resolved_entry,
            }),
            8000,
        )
    })
    .await
    .map_err(|e| AppError::Internal(format!("Join error activating extension: {e}")))??;

    let commands: Vec<String> = res
        .get("commands")
        .and_then(|v| v.as_array())
        .map(|arr| arr.iter().filter_map(|v| v.as_str().map(String::from)).collect())
        .unwrap_or_default();

    if let Ok(mut set) = session.activated_ids.lock() {
        set.insert(extension_id.clone());
    }
    if let Ok(mut cmds) = session.registered_commands.lock() {
        *cmds = commands.clone();
    }

    Ok(ExtHostActivateResult {
        extension_id,
        commands,
    })
}

/// Executes a command registered by a VS Code extension inside the Node sidecar host.
#[tauri::command]
#[specta::specta]
pub async fn ext_host_execute_command(
    state: tauri::State<'_, AppState>,
    command_id: String,
) -> Result<String, AppError> {
    let session = state
        .ext_host
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .ok_or_else(|| AppError::NotFound("Extension Host sidecar is not running".into()))?;

    let res = tauri::async_runtime::spawn_blocking(move || {
        send_host_request(
            &session,
            "executeCommand",
            serde_json::json!({ "commandId": command_id, "args": [] }),
            5000,
        )
    })
    .await
    .map_err(|e| AppError::Internal(format!("Join error running command: {e}")))??;

    Ok(serde_json::to_string(&res)?)
}

/// Synchronizes the open editor buffer into the Extension Host's `workspace.textDocuments`.
#[tauri::command]
#[specta::specta]
pub fn ext_host_sync_document(
    state: tauri::State<'_, AppState>,
    file_path: String,
    language_id: String,
    text: String,
    version: u32,
) -> Result<(), AppError> {
    let session = state.ext_host.lock().ok().and_then(|g| g.clone());
    let Some(session) = session else {
        return Ok(());
    };
    let uri = crate::commands::lsp::path_to_file_uri(&file_path);
    send_host_request(
        &session,
        "syncDocument",
        serde_json::json!({
            "uri": uri,
            "languageId": language_id,
            "text": text,
            "version": version,
        }),
        1500,
    )?;
    Ok(())
}

/// Queries completion items from extension host `languages.registerCompletionItemProvider`.
#[tauri::command]
#[specta::specta]
pub async fn ext_host_request_completions(
    state: tauri::State<'_, AppState>,
    file_path: String,
    line: u32,
    character: u32,
) -> Result<Vec<LspCompletionItem>, AppError> {
    let session = state.ext_host.lock().ok().and_then(|g| g.clone());
    let Some(session) = session else {
        return Ok(Vec::new());
    };
    let uri = crate::commands::lsp::path_to_file_uri(&file_path);
    let res = tauri::async_runtime::spawn_blocking(move || {
        send_host_request(
            &session,
            "provideCompletions",
            serde_json::json!({ "uri": uri, "line": line, "character": character }),
            2000,
        )
    })
    .await
    .map_err(|e| AppError::Internal(format!("Join error providing completions: {e}")))??;

    let items: Vec<LspCompletionItem> = serde_json::from_value(res).unwrap_or_default();
    Ok(items)
}

/// Requests document formatting edits from any registered `DocumentFormattingEditProvider`.
#[tauri::command]
#[specta::specta]
pub async fn ext_host_request_format(
    state: tauri::State<'_, AppState>,
    file_path: String,
    tab_size: u32,
    insert_spaces: bool,
) -> Result<Vec<LspTextEdit>, AppError> {
    let session = state.ext_host.lock().ok().and_then(|g| g.clone());
    let Some(session) = session else {
        return Ok(Vec::new());
    };
    let uri = crate::commands::lsp::path_to_file_uri(&file_path);
    let res = tauri::async_runtime::spawn_blocking(move || {
        send_host_request(
            &session,
            "formatDocument",
            serde_json::json!({ "uri": uri, "tabSize": tab_size, "insertSpaces": insert_spaces }),
            2500,
        )
    })
    .await
    .map_err(|e| AppError::Internal(format!("Join error formatting via ext host: {e}")))??;

    let edits: Vec<LspTextEdit> = serde_json::from_value(res).unwrap_or_default();
    Ok(edits)
}

/// Cleanly stops the running Node.js Extension Host sidecar.
#[tauri::command]
#[specta::specta]
pub fn ext_host_stop(state: tauri::State<'_, AppState>) -> Result<bool, AppError> {
    let removed = state.ext_host.lock().ok().and_then(|mut g| g.take());
    if let Some(session) = removed {
        let _ = send_host_request(&session, "shutdown", serde_json::json!({}), 1000);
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
    use std::sync::mpsc;

    #[test]
    fn resolves_extension_main_entry_inside_vsix_folder() {
        let tmp = std::env::temp_dir().join(format!("flint_ext_entry_{}", std::process::id()));
        let dist = tmp.join("extension").join("dist");
        std::fs::create_dir_all(&dist).unwrap();
        let entry = dist.join("extension.js");
        std::fs::write(&entry, "exports.activate = () => {};").unwrap();

        let resolved = resolve_entry_file(&tmp.to_string_lossy(), "./dist/extension")
            .expect("resolves .js extensionless entry");
        assert!(resolved.ends_with("extension.js"));
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn runs_real_vscode_extension_inside_node_sidecar_shim_without_electron() {
        let Some(node_bin) = find_node_binary() else {
            // Skip cleanly on environments without Node.js in PATH
            return;
        };
        let tmp = std::env::temp_dir().join(format!("flint_node_sidecar_test_{}", std::process::id()));
        let ext_dir = tmp.join("extension");
        std::fs::create_dir_all(&ext_dir).unwrap();
        let shim_path = tmp.join("extension-host.cjs");

        // Write a genuine CommonJS VS Code extension calling `require('vscode')`
        std::fs::write(
            ext_dir.join("main.js"),
            r#"
const vscode = require('vscode');
exports.activate = function(context) {
  const diags = vscode.languages.createDiagnosticCollection('mockLint');
  const disp = vscode.commands.registerCommand('mock.sayHello', () => {
    const ed = vscode.window.activeTextEditor;
    if (ed) {
      diags.set(ed.document.uri, [new vscode.Diagnostic(new vscode.Range(0, 0, 0, 5), 'Mock Warning', vscode.DiagnosticSeverity.Warning)]);
    }
    vscode.window.showInformationMessage('Hello from Sidecar!');
    return { greeted: true, lineCount: ed ? ed.document.lineCount : 0 };
  });
  context.subscriptions.push(disp, diags);
};
"#,
        )
        .unwrap();

        let (ev_tx, ev_rx) = mpsc::channel::<(String, serde_json::Value)>();
        let session = spawn_host_session(&node_bin, &shim_path, move |ev, payload| {
            let _ = ev_tx.send((ev.to_string(), payload));
        })
        .expect("spawns Node extension host cleanly");

        let act = send_host_request(
            &session,
            "activateExtension",
            serde_json::json!({
                "extensionId": "test.mock-ext",
                "installDir": tmp.to_string_lossy(),
                "mainPath": ext_dir.join("main.js").to_string_lossy(),
            }),
            5000,
        )
        .expect("activates extension");
        assert!(act["commands"].as_array().unwrap().iter().any(|c| c == "mock.sayHello"));

        send_host_request(
            &session,
            "syncDocument",
            serde_json::json!({
                "uri": "file:///C:/repo/demo.ts",
                "languageId": "typescript",
                "text": "const x = 1;\nconst y = 2;",
                "version": 1,
            }),
            2000,
        )
        .expect("syncs document");

        let cmd_res = send_host_request(
            &session,
            "executeCommand",
            serde_json::json!({ "commandId": "mock.sayHello", "args": [] }),
            3000,
        )
        .expect("executes extension command");
        assert_eq!(cmd_res["greeted"], true);
        assert_eq!(cmd_res["lineCount"], 2);

        // Verify diagnostic & message events arrived from Node sidecar
        let mut saw_msg = false;
        let mut saw_diag = false;
        while let Ok((ev, payload)) = ev_rx.recv_timeout(Duration::from_millis(500)) {
            if ev == "message" && payload["message"] == "Hello from Sidecar!" {
                saw_msg = true;
            }
            if ev == "diagnostics" && payload["diagnostics"].as_array().map(|a| !a.is_empty()).unwrap_or(false) {
                saw_diag = true;
            }
        }
        assert!(saw_msg, "expected showInformationMessage event");
        assert!(saw_diag, "expected DiagnosticCollection event");

        if let Ok(mut ch) = session.child.lock() {
            let _ = ch.kill();
            let _ = ch.wait();
        }
        let _ = std::fs::remove_dir_all(&tmp);
    }
}
