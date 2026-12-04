use std::path::PathBuf;

use crate::error::AppError;

/// Returns `true` only in debug/dev builds when `APP_E2E=1` is set.
/// Production release builds (`not(debug_assertions)`) always return `false`.
pub fn is_e2e_active() -> bool {
    #[cfg(debug_assertions)]
    {
        std::env::var("APP_E2E").as_deref() == Ok("1")
    }
    #[cfg(not(debug_assertions))]
    {
        false
    }
}

/// Returns the isolated temporary data directory for `APP_E2E=1` test runs.
/// Always `None` in production release builds.
pub fn e2e_data_dir() -> Option<PathBuf> {
    #[cfg(debug_assertions)]
    {
        if !is_e2e_active() {
            return None;
        }
        if let Ok(custom) = std::env::var("APP_E2E_DATA_DIR") {
            let trimmed = custom.trim();
            if !trimmed.is_empty() {
                return Some(PathBuf::from(trimmed));
            }
        }
        Some(std::env::temp_dir().join("notepadpeak-e2e-data"))
    }
    #[cfg(not(debug_assertions))]
    {
        None
    }
}

/// Resolves deterministic file/folder paths from `qa/fixtures/` or `dialog-override.json`
/// when `APP_E2E=1` is active in debug builds. Always `None` in production release builds.
pub fn resolve_dialog_override(kind: &str) -> Option<String> {
    #[cfg(debug_assertions)]
    {
        if !is_e2e_active() {
            return None;
        }
        if let Some(data_dir) = e2e_data_dir() {
            let override_file = data_dir.join("dialog-override.json");
            if let Ok(raw) = std::fs::read_to_string(&override_file) {
                if let Ok(serde_json::Value::Object(map)) = serde_json::from_str(&raw) {
                    if let Some(val) = map.get(kind) {
                        return match val {
                            serde_json::Value::Null => Some("__CANCEL__".to_string()),
                            serde_json::Value::String(s) => Some(s.clone()),
                            _ => None,
                        };
                    }
                }
            }
        }

        let env_key = match kind {
            "open_file" => "APP_E2E_OPEN_FILE",
            "save_file" => "APP_E2E_SAVE_FILE",
            "open_folder" => "APP_E2E_OPEN_FOLDER",
            "export_html" => "APP_E2E_EXPORT_HTML",
            _ => "",
        };
        if !env_key.is_empty() {
            if let Ok(val) = std::env::var(env_key) {
                let trimmed = val.trim();
                if !trimmed.is_empty() {
                    return Some(trimmed.to_string());
                }
            }
        }

        let fixtures_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .map(|p| p.join("qa").join("fixtures"))
            .unwrap_or_else(|| PathBuf::from("qa").join("fixtures"));
        let data_dir = e2e_data_dir().unwrap_or_else(|| std::env::temp_dir().join("notepadpeak-e2e-data"));
        let _ = std::fs::create_dir_all(&data_dir);

        match kind {
            "open_file" => Some(fixtures_dir.join("sample.ts").to_string_lossy().into_owned()),
            "open_folder" => Some(fixtures_dir.join("workspace").to_string_lossy().into_owned()),
            "save_file" => Some(data_dir.join("saved-output.txt").to_string_lossy().into_owned()),
            "export_html" => Some(data_dir.join("exported.html").to_string_lossy().into_owned()),
            _ => None,
        }
    }
    #[cfg(not(debug_assertions))]
    {
        let _ = kind;
        None
    }
}

/// Exposes whether E2E test harness mode is currently active (always `false` in release).
#[tauri::command]
#[specta::specta]
pub fn is_e2e_mode() -> Result<bool, AppError> {
    Ok(is_e2e_active())
}

/// Returns deterministic dialog override path for `APP_E2E=1` runs (always `None` in release).
#[tauri::command]
#[specta::specta]
pub fn get_e2e_dialog_override(kind: String) -> Result<Option<String>, AppError> {
    Ok(resolve_dialog_override(&kind))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn e2e_mode_respects_build_profile_and_env_guard() {
        // Without APP_E2E=1, E2E mode must never activate even in debug builds.
        let prev = std::env::var("APP_E2E").ok();
        std::env::remove_var("APP_E2E");
        assert!(!is_e2e_active());
        assert!(e2e_data_dir().is_none());
        assert!(resolve_dialog_override("open_file").is_none());

        std::env::set_var("APP_E2E", "1");
        if cfg!(debug_assertions) {
            assert!(is_e2e_active());
            assert!(e2e_data_dir().is_some());
            assert!(resolve_dialog_override("open_file").is_some());
        } else {
            // Production release build MUST disable E2E mode even if APP_E2E=1 is set.
            assert!(!is_e2e_active());
            assert!(e2e_data_dir().is_none());
            assert!(resolve_dialog_override("open_file").is_none());
        }

        match prev {
            Some(v) => std::env::set_var("APP_E2E", v),
            None => std::env::remove_var("APP_E2E"),
        }
    }
}
