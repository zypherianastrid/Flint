use tauri::{AppHandle, Emitter, State};

use crate::error::AppError;
use crate::services::search::{
    execute_replace_in_files, execute_search, ReplaceInFilesResult, SearchOptions, SearchSummary,
};
use crate::state::AppState;

/// Streams search matches to the frontend via `search:hit`, `search:progress`, and `search:done`.
#[tauri::command]
#[specta::specta]
pub async fn search_start(
    app: AppHandle,
    state: State<'_, AppState>,
    search_id: String,
    options: SearchOptions,
) -> Result<SearchSummary, AppError> {
    let cancel = state.register_search(&search_id);
    let id_clone = search_id.clone();
    let app_hit = app.clone();
    let app_prog = app.clone();

    let summary = tauri::async_runtime::spawn_blocking(move || {
        execute_search(
            &id_clone,
            &options,
            &cancel,
            |hit| {
                let _ = app_hit.emit("search:hit", &hit);
            },
            |progress| {
                let _ = app_prog.emit("search:progress", &progress);
            },
        )
    })
    .await
    .map_err(|e| AppError::Internal(format!("Search worker panicked: {e}")))??;

    state.finish_search(&search_id);
    let _ = app.emit("search:done", &summary);
    Ok(summary)
}

#[tauri::command]
#[specta::specta]
pub fn search_cancel(state: State<'_, AppState>, search_id: String) -> Result<bool, AppError> {
    Ok(state.cancel_search(&search_id))
}

#[tauri::command]
#[specta::specta]
pub async fn replace_in_files(
    options: SearchOptions,
    replacement: String,
    preserve_case: bool,
) -> Result<ReplaceInFilesResult, AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        execute_replace_in_files(&options, &replacement, preserve_case)
    })
    .await
    .map_err(|e| AppError::Internal(format!("Replace worker panicked: {e}")))?
}
