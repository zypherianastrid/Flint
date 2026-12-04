pub mod config;
pub mod fs;
pub mod search;
pub mod terminal;
pub mod workspace;

use serde::Serialize;
use specta::Type;

use crate::error::AppError;
use crate::state::AppState;

/// Extracts candidate file path arguments from CLI argv (ignoring executable and `--flag` args).
pub fn collect_cli_file_paths<I>(args: I) -> Vec<String>
where
    I: IntoIterator<Item = String>,
{
    args.into_iter()
        .skip(1)
        .filter(|arg| {
            let trimmed = arg.trim();
            !trimmed.is_empty() && !trimmed.starts_with('-')
        })
        .collect()
}

/// Basic application metadata exposed to the frontend shell.
#[derive(Debug, Clone, Serialize, Type, PartialEq, Eq)]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub os: String,
    pub arch: String,
}

/// Returns application name, version, and host platform metadata.
#[tauri::command]
#[specta::specta]
pub fn get_app_info() -> Result<AppInfo, AppError> {
    Ok(AppInfo {
        name: "NotepadPeak".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
    })
}

/// Returns any file paths supplied on the command line at cold launch (draining once read).
#[tauri::command]
#[specta::specta]
pub fn get_startup_paths(state: tauri::State<'_, AppState>) -> Result<Vec<String>, AppError> {
    Ok(state.take_startup_paths())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn app_info_returns_notepadpeak_metadata() {
        let info = get_app_info().expect("get_app_info should succeed");
        assert_eq!(info.name, "NotepadPeak");
        assert_eq!(info.version, "0.1.0");
        assert!(!info.os.is_empty());
        assert!(!info.arch.is_empty());
    }

    #[test]
    fn collect_cli_file_paths_skips_binary_and_flags() {
        let paths = collect_cli_file_paths([
            "notepadpeak.exe".to_string(),
            "--new-window".to_string(),
            "".to_string(),
            "notes.md".to_string(),
            "C:\\work\\config.json".to_string(),
        ]);
        assert_eq!(
            paths,
            vec!["notes.md".to_string(), "C:\\work\\config.json".to_string()]
        );
    }
}
