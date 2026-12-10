use std::path::{Path, PathBuf};
use std::time::Duration;

use notify_debouncer_full::{new_debouncer, notify::RecursiveMode, DebounceEventResult};
use serde::Serialize;
use specta::Type;
use tauri::{Emitter, Manager, State};

use crate::error::AppError;
use crate::services::workspace::{
    atomic_write_bytes, create_entry_on_disk, diff_text_summary, discover_git_branch,
    get_git_head_file_content, list_directory_entries, move_entry_to_trash, rename_entry_on_disk,
    DiffSummary, WorkspaceEntry,
};
use crate::state::{ActiveWatcher, AppState};

#[derive(Debug, Clone, Serialize, Type)]
pub struct WorkspaceChangeEvent {
    pub root: String,
    pub paths: Vec<String>,
}

/// Lists directory contents up to `max_depth` respecting folder-first sorting.
#[tauri::command]
#[specta::specta]
pub fn list_directory_tree(root: String, max_depth: u32) -> Result<Vec<WorkspaceEntry>, AppError> {
    list_directory_entries(Path::new(&root), max_depth)
}

/// Creates a new file or folder on disk.
#[tauri::command]
#[specta::specta]
pub fn create_fs_entry(path: String, is_dir: bool) -> Result<(), AppError> {
    create_entry_on_disk(Path::new(&path), is_dir)
}

/// Renames or moves a file/folder on disk.
#[tauri::command]
#[specta::specta]
pub fn rename_fs_entry(old_path: String, new_path: String) -> Result<(), AppError> {
    rename_entry_on_disk(Path::new(&old_path), Path::new(&new_path))
}

/// Moves a file/folder to the OS recycle bin / trash.
#[tauri::command]
#[specta::specta]
pub fn delete_fs_entry(path: String) -> Result<(), AppError> {
    move_entry_to_trash(Path::new(&path))
}

/// Discovers the current Git branch or short SHA for a workspace/file path.
#[tauri::command]
#[specta::specta]
pub fn get_git_branch(path: String) -> Result<Option<String>, AppError> {
    Ok(discover_git_branch(Path::new(&path)))
}

/// Reads the tracked `HEAD` version of a file from Git history, if present.
#[tauri::command]
#[specta::specta]
pub fn get_git_head_content(path: String) -> Result<Option<String>, AppError> {
    get_git_head_file_content(Path::new(&path))
}

/// Computes diff summary & unified patch via the Rust `similar` crate.
#[tauri::command]
#[specta::specta]
pub fn compute_diff_summary(left: String, right: String) -> Result<DiffSummary, AppError> {
    Ok(diff_text_summary(&left, &right))
}

/// Starts a debounced file watcher on `root`, emitting `workspace:changed` events.
#[tauri::command]
#[specta::specta]
pub fn watch_workspace_start(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    root: String,
) -> Result<(), AppError> {
    let root_path = PathBuf::from(&root);
    if !root_path.exists() || !root_path.is_dir() {
        return Err(AppError::InvalidPath(format!(
            "Watch directory does not exist: {root}"
        )));
    }

    let app_handle = app.clone();
    let root_clone = root.clone();
    let mut debouncer = new_debouncer(
        Duration::from_millis(250),
        None,
        move |result: DebounceEventResult| {
            if let Ok(events) = result {
                let paths: Vec<String> = events
                    .into_iter()
                    .flat_map(|ev| ev.event.paths)
                    .map(|p| p.to_string_lossy().to_string())
                    .collect();
                if !paths.is_empty() {
                    let _ = app_handle.emit(
                        "workspace:changed",
                        WorkspaceChangeEvent {
                            root: root_clone.clone(),
                            paths,
                        },
                    );
                }
            }
        },
    )
    .map_err(|e| AppError::Io(e.to_string()))?;

    debouncer
        .watch(&root_path, RecursiveMode::Recursive)
        .map_err(|e| AppError::Io(e.to_string()))?;

    state.set_watcher(Some(ActiveWatcher(Box::new(debouncer))));
    Ok(())
}

/// Stops any active workspace filesystem watcher.
#[tauri::command]
#[specta::specta]
pub fn watch_workspace_stop(state: State<'_, AppState>) -> Result<(), AppError> {
    state.set_watcher(None);
    Ok(())
}

fn session_file_path(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    let dir = if let Some(e2e_dir) = crate::e2e::e2e_data_dir() {
        e2e_dir.join("config")
    } else {
        app.path()
            .app_config_dir()
            .map_err(|e| AppError::Io(e.to_string()))?
    };
    std::fs::create_dir_all(&dir)?;
    Ok(dir.join("session.json"))
}

/// Loads persisted hot-exit session JSON from the app config directory.
#[tauri::command]
#[specta::specta]
pub fn load_session_state(app: tauri::AppHandle) -> Result<Option<String>, AppError> {
    let path = session_file_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    let content = std::fs::read_to_string(&path)?;
    Ok(Some(content))
}

/// Atomically persists hot-exit session JSON (open tabs, unsaved buffers, split layout).
#[tauri::command]
#[specta::specta]
pub fn save_session_state(app: tauri::AppHandle, content: String) -> Result<(), AppError> {
    let _: serde_json::Value = serde_json::from_str(&content)?;
    let path = session_file_path(&app)?;
    atomic_write_bytes(&path, content.as_bytes())
}
