pub mod commands;
pub mod e2e;
pub mod error;
pub mod services;
pub mod state;

use state::AppState;
use tauri::{Emitter, Manager};
use tauri_specta::{collect_commands, Builder};
use tracing_subscriber::{fmt, layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

fn init_tracing(app: &tauri::AppHandle) {
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
    let log_dir_opt = e2e::e2e_data_dir()
        .map(|d| d.join("logs"))
        .or_else(|| app.path().app_log_dir().ok());
    if let Some(log_dir) = log_dir_opt {
        if std::fs::create_dir_all(&log_dir).is_ok() {
            let file_appender = tracing_appender::rolling::daily(&log_dir, "notepadpeak.log");
            let _ = tracing_subscriber::registry()
                .with(filter)
                .with(fmt::layer().with_ansi(false).with_writer(file_appender))
                .with(fmt::layer())
                .try_init();
            return;
        }
    }
    let _ = tracing_subscriber::registry()
        .with(filter)
        .with(fmt::layer())
        .try_init();
}

/// Builds the `tauri-specta` command registry for typed IPC and bindings generation.
pub fn specta_builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new().commands(collect_commands![
        commands::get_app_info,
        commands::get_startup_paths,
        commands::fs::read_file_text,
        commands::fs::read_huge_file_chunk,
        commands::fs::write_file_text,
        commands::fs::hash_text,
        commands::fs::export_html_document,
        commands::search::search_start,
        commands::search::search_cancel,
        commands::search::replace_in_files,
        commands::config::get_config_paths,
        commands::config::read_config_file,
        commands::config::write_config_file,
        commands::workspace::list_directory_tree,
        commands::workspace::create_fs_entry,
        commands::workspace::rename_fs_entry,
        commands::workspace::delete_fs_entry,
        commands::workspace::get_git_branch,
        commands::workspace::compute_diff_summary,
        commands::workspace::watch_workspace_start,
        commands::workspace::watch_workspace_stop,
        commands::workspace::load_session_state,
        commands::workspace::save_session_state,
        commands::fs::read_file_bytes,
        commands::terminal::terminal_spawn,
        commands::terminal::terminal_write,
        commands::terminal::terminal_resize,
        commands::terminal::terminal_kill,
        e2e::is_e2e_mode,
        e2e::get_e2e_dialog_override
    ])
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = specta_builder();

    #[cfg(debug_assertions)]
    {
        if let Err(err) = builder.export(
            specta_typescript::Typescript::default(),
            "gen/bindings.ts",
        ) {
            eprintln!("Failed to export TypeScript IPC bindings: {err}");
        }
    }

    let mut tauri_builder = tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_store::Builder::default().build());

    if !e2e::is_e2e_active() {
        tauri_builder = tauri_builder.plugin(tauri_plugin_window_state::Builder::default().build());
    }

    tauri_builder
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            // [OPTIMASI-#2] Forward CLI file arguments when focusing an existing instance.
            let files = commands::collect_cli_file_paths(args);
            if !files.is_empty() {
                let _ = app.emit("app:open-paths", files);
            }
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::new())
        .invoke_handler(builder.invoke_handler())
        .setup(move |app| {
            init_tracing(app.handle());
            let startup_files = commands::collect_cli_file_paths(std::env::args());
            if !startup_files.is_empty() {
                app.state::<AppState>().set_startup_paths(startup_files);
            }
            builder.mount_events(app);
            tracing::info!("NotepadPeak initialized");
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running NotepadPeak");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn specta_exports_typescript_without_bigint_error() {
        let tmp = std::env::temp_dir().join(format!("notepadpeak_specta_{}.ts", std::process::id()));
        let res = specta_builder().export(specta_typescript::Typescript::default(), &tmp);
        let _ = std::fs::remove_file(&tmp);
        assert!(res.is_ok(), "Specta export failed: {:?}", res.err());
    }
}
