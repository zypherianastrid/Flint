use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::Manager;

use crate::error::AppError;

/// Configuration file identifier managed under NotepadPeak's config directory.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, Type, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ConfigFileKind {
    Settings,
    Keybindings,
}

impl ConfigFileKind {
    fn file_name(self) -> &'static str {
        match self {
            Self::Settings => "settings.json",
            Self::Keybindings => "keybindings.json",
        }
    }
}

/// Resolved filesystem paths for user configuration files.
#[derive(Debug, Clone, Serialize, Type, PartialEq, Eq)]
pub struct ConfigPaths {
    pub config_dir: String,
    pub settings_path: String,
    pub keybindings_path: String,
}

/// Result returned when reading a config JSON file.
#[derive(Debug, Clone, Serialize, Type, PartialEq, Eq)]
pub struct ConfigFileReadResult {
    pub path: String,
    pub exists: bool,
    pub content: String,
}

fn resolve_in_dir(base_dir: &Path, kind: ConfigFileKind) -> PathBuf {
    base_dir.join(kind.file_name())
}

pub fn read_config_in_dir(base_dir: &Path, kind: ConfigFileKind) -> Result<ConfigFileReadResult, AppError> {
    std::fs::create_dir_all(base_dir)?;
    let path = resolve_in_dir(base_dir, kind);
    if !path.exists() {
        return Ok(ConfigFileReadResult {
            path: path.to_string_lossy().to_string(),
            exists: false,
            content: String::new(),
        });
    }
    let content = std::fs::read_to_string(&path)?;
    Ok(ConfigFileReadResult {
        path: path.to_string_lossy().to_string(),
        exists: true,
        content,
    })
}

pub fn write_config_in_dir(
    base_dir: &Path,
    kind: ConfigFileKind,
    content: &str,
) -> Result<String, AppError> {
    let _: serde_json::Value = serde_json::from_str(content)?;
    std::fs::create_dir_all(base_dir)?;
    let target = resolve_in_dir(base_dir, kind);
    let tmp = base_dir.join(format!(".{}.tmp", kind.file_name()));
    std::fs::write(&tmp, content.as_bytes())?;
    if target.exists() {
        std::fs::remove_file(&target)?;
    }
    std::fs::rename(&tmp, &target)?;
    Ok(target.to_string_lossy().to_string())
}

fn app_config_dir_path(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    if let Some(e2e_dir) = crate::e2e::e2e_data_dir() {
        return Ok(e2e_dir.join("config"));
    }
    app.path()
        .app_config_dir()
        .map_err(|e| AppError::Io(e.to_string()))
}

/// Returns the resolved paths for `settings.json` and `keybindings.json`.
#[tauri::command]
#[specta::specta]
pub fn get_config_paths(app: tauri::AppHandle) -> Result<ConfigPaths, AppError> {
    let dir = app_config_dir_path(&app)?;
    std::fs::create_dir_all(&dir)?;
    Ok(ConfigPaths {
        config_dir: dir.to_string_lossy().to_string(),
        settings_path: resolve_in_dir(&dir, ConfigFileKind::Settings)
            .to_string_lossy()
            .to_string(),
        keybindings_path: resolve_in_dir(&dir, ConfigFileKind::Keybindings)
            .to_string_lossy()
            .to_string(),
    })
}

/// Reads `settings.json` or `keybindings.json` from the app config directory.
#[tauri::command]
#[specta::specta]
pub fn read_config_file(
    app: tauri::AppHandle,
    kind: ConfigFileKind,
) -> Result<ConfigFileReadResult, AppError> {
    let dir = app_config_dir_path(&app)?;
    read_config_in_dir(&dir, kind)
}

/// Validates JSON syntax and atomically writes `settings.json` or `keybindings.json`.
#[tauri::command]
#[specta::specta]
pub fn write_config_file(
    app: tauri::AppHandle,
    kind: ConfigFileKind,
    content: String,
) -> Result<String, AppError> {
    let dir = app_config_dir_path(&app)?;
    write_config_in_dir(&dir, kind, &content)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_missing_then_writes_and_reads_config_roundtrip() {
        let dir = std::env::temp_dir().join(format!("notepadpeak_cfg_test_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);

        let missing = read_config_in_dir(&dir, ConfigFileKind::Settings).expect("read missing");
        assert!(!missing.exists);
        assert!(missing.content.is_empty());

        let json = "{\n  \"theme\": \"amoled\"\n}\n";
        let path = write_config_in_dir(&dir, ConfigFileKind::Settings, json).expect("write json");
        assert!(Path::new(&path).exists());

        let loaded = read_config_in_dir(&dir, ConfigFileKind::Settings).expect("read written");
        assert!(loaded.exists);
        assert_eq!(loaded.content, json);

        let invalid = write_config_in_dir(&dir, ConfigFileKind::Keybindings, "{bad json");
        assert!(invalid.is_err());

        let _ = std::fs::remove_dir_all(&dir);
    }
}
