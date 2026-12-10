use std::io::{Read, Write};

use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use serde::Serialize;
use specta::Type;
use tauri::{Emitter, State};

use crate::error::AppError;
use crate::state::{AppState, PtySession};

#[derive(Debug, Clone, Serialize, Type)]
pub struct TerminalDataEvent {
    pub session_id: String,
    pub data: String,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct TerminalExitEvent {
    pub session_id: String,
}

fn is_allowed_shell_name(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    matches!(
        lower.as_str(),
        "pwsh"
            | "pwsh.exe"
            | "powershell"
            | "powershell.exe"
            | "cmd"
            | "cmd.exe"
            | "bash"
            | "bash.exe"
            | "sh"
            | "zsh"
            | "fish"
            | "nu"
            | "wsl"
            | "wsl.exe"
    )
}

pub fn resolve_default_shell(requested: Option<&str>) -> String {
    if let Some(s) = requested {
        let trimmed = s.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    if cfg!(windows) {
        std::env::var("COMSPEC").unwrap_or_else(|_| "powershell.exe".to_string())
    } else {
        std::env::var("SHELL").unwrap_or_else(|_| "/bin/sh".to_string())
    }
}

/// Validates requested shell program against an explicit allowlist and safe path rules.
pub fn validate_shell_program(requested: Option<&str>) -> Result<String, AppError> {
    let candidate = resolve_default_shell(requested);
    if candidate.contains('\0') {
        return Err(AppError::InvalidPath("Invalid NUL byte in shell name".to_string()));
    }
    let path = std::path::Path::new(&candidate);
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| AppError::InvalidPath(format!("Invalid shell executable: {candidate}")))?;
    if !is_allowed_shell_name(file_name) {
        return Err(AppError::InvalidPath(format!(
            "Unsupported or disallowed shell executable: {candidate}"
        )));
    }
    if path.components().count() > 1 {
        if !path.is_absolute() || !path.is_file() {
            return Err(AppError::InvalidPath(format!(
                "Shell path must be an existing absolute executable: {candidate}"
            )));
        }
        return Ok(path.to_string_lossy().into_owned());
    }
    // Bare allowlisted shell name: resolve from absolute PATH entries only (never CWD).
    if let Some(path_var) = std::env::var_os("PATH") {
        let cwd = std::env::current_dir().ok();
        for dir in std::env::split_paths(&path_var) {
            if !dir.is_absolute() || cwd.as_deref() == Some(dir.as_path()) {
                continue;
            }
            let full = dir.join(file_name);
            if full.is_file() {
                return Ok(full.to_string_lossy().into_owned());
            }
            if cfg!(windows) && !file_name.to_ascii_lowercase().ends_with(".exe") {
                let exe = dir.join(format!("{file_name}.exe"));
                if exe.is_file() {
                    return Ok(exe.to_string_lossy().into_owned());
                }
            }
        }
    }
    Ok(file_name.to_string())
}

/// Spawns a new interactive PTY shell session streaming output via `terminal:data`.
#[tauri::command]
#[specta::specta]
pub fn terminal_spawn(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    shell: Option<String>,
    cwd: Option<String>,
    cols: u16,
    rows: u16,
) -> Result<String, AppError> {
    let pty_system = native_pty_system();
    let pair = pty_system
        .openpty(PtySize {
            rows: rows.max(4),
            cols: cols.max(20),
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| AppError::Internal(format!("PTY open failed: {e}")))?;

    let shell_bin = validate_shell_program(shell.as_deref())?;
    let mut cmd = CommandBuilder::new(shell_bin);
    if let Some(dir) = cwd {
        if !dir.trim().is_empty() && std::path::Path::new(&dir).is_dir() {
            cmd.cwd(dir);
        }
    }

    let child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| AppError::Io(format!("Failed to spawn shell: {e}")))?;
    drop(pair.slave);

    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| AppError::Io(format!("Failed to clone PTY reader: {e}")))?;
    let writer = pair
        .master
        .take_writer()
        .map_err(|e| AppError::Io(format!("Failed to open PTY writer: {e}")))?;

    let session_id = format!("term-{}", state.allocate_id());
    {
        let mut guard = state
            .pty_sessions
            .lock()
            .map_err(|_| AppError::Internal("PTY state mutex poisoned".to_string()))?;
        guard.insert(
            session_id.clone(),
            PtySession {
                master: pair.master,
                writer,
                child,
            },
        );
    }

    let sid_reader = session_id.clone();
    std::thread::spawn(move || {
        let mut buf = [0u8; 4096];
        loop {
            match reader.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => {
                    let chunk = String::from_utf8_lossy(&buf[..n]).to_string();
                    let _ = app.emit(
                        "terminal:data",
                        TerminalDataEvent {
                            session_id: sid_reader.clone(),
                            data: chunk,
                        },
                    );
                }
                Err(_) => break,
            }
        }
        let _ = app.emit(
            "terminal:exit",
            TerminalExitEvent {
                session_id: sid_reader,
            },
        );
    });

    Ok(session_id)
}

/// Sends input bytes/keystrokes into an active PTY session.
#[tauri::command]
#[specta::specta]
pub fn terminal_write(
    state: State<'_, AppState>,
    session_id: String,
    data: String,
) -> Result<(), AppError> {
    let mut guard = state
        .pty_sessions
        .lock()
        .map_err(|_| AppError::Internal("PTY state mutex poisoned".to_string()))?;
    let session = guard
        .get_mut(&session_id)
        .ok_or_else(|| AppError::NotFound(format!("Terminal session not found: {session_id}")))?;
    session.writer.write_all(data.as_bytes())?;
    session.writer.flush()?;
    Ok(())
}

/// Resizes an active PTY session window dimensions.
#[tauri::command]
#[specta::specta]
pub fn terminal_resize(
    state: State<'_, AppState>,
    session_id: String,
    cols: u16,
    rows: u16,
) -> Result<(), AppError> {
    let guard = state
        .pty_sessions
        .lock()
        .map_err(|_| AppError::Internal("PTY state mutex poisoned".to_string()))?;
    let session = guard
        .get(&session_id)
        .ok_or_else(|| AppError::NotFound(format!("Terminal session not found: {session_id}")))?;
    session
        .master
        .resize(PtySize {
            rows: rows.max(4),
            cols: cols.max(20),
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| AppError::Internal(format!("PTY resize failed: {e}")))?;
    Ok(())
}

/// Terminates and removes an active PTY session.
#[tauri::command]
#[specta::specta]
pub fn terminal_kill(state: State<'_, AppState>, session_id: String) -> Result<bool, AppError> {
    let mut guard = state
        .pty_sessions
        .lock()
        .map_err(|_| AppError::Internal("PTY state mutex poisoned".to_string()))?;
    if let Some(mut session) = guard.remove(&session_id) {
        let _ = session.child.kill();
        return Ok(true);
    }
    Ok(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_default_shell_from_override_or_host() {
        assert_eq!(resolve_default_shell(Some("bash")), "bash");
        assert!(!resolve_default_shell(Some("   ")).is_empty());
        assert!(!resolve_default_shell(None).is_empty());
        assert!(validate_shell_program(Some("powershell.exe")).is_ok());
        assert!(validate_shell_program(Some("cmd.exe /c calc")).is_err());
        assert!(validate_shell_program(Some("./evil.exe")).is_err());
    }
}
