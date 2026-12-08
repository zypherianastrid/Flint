use std::collections::HashMap;
use std::io::Write;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

use portable_pty::{Child, MasterPty};
use crate::commands::ext_host::ExtHostSession;
use crate::commands::lsp::LspProcessSession;

/// Holds an active workspace filesystem watcher handle until stopped or replaced.
pub struct ActiveWatcher(pub Box<dyn std::any::Any + Send + Sync>);

/// Active pseudo-terminal process and write/resize handles.
pub struct PtySession {
    pub master: Box<dyn MasterPty + Send>,
    pub writer: Box<dyn Write + Send>,
    pub child: Box<dyn Child + Send + Sync>,
}

/// Shared runtime state managed by Tauri across commands.
#[derive(Default)]
pub struct AppState {
    next_id: AtomicU64,
    search_tokens: Mutex<HashMap<String, Arc<AtomicBool>>>,
    watcher: Mutex<Option<ActiveWatcher>>,
    startup_paths: Mutex<Vec<String>>,
    pub pty_sessions: Mutex<HashMap<String, PtySession>>,
    pub lsp_sessions: Mutex<HashMap<String, Arc<LspProcessSession>>>,
    pub ext_host: Mutex<Option<Arc<ExtHostSession>>>,
}

impl std::fmt::Debug for AppState {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("AppState").finish_non_exhaustive()
    }
}

impl AppState {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn allocate_id(&self) -> u64 {
        self.next_id.fetch_add(1, Ordering::Relaxed) + 1
    }

    pub fn register_search(&self, search_id: &str) -> Arc<AtomicBool> {
        let token = Arc::new(AtomicBool::new(false));
        if let Ok(mut guard) = self.search_tokens.lock() {
            guard.insert(search_id.to_string(), Arc::clone(&token));
        }
        token
    }

    pub fn cancel_search(&self, search_id: &str) -> bool {
        if let Ok(guard) = self.search_tokens.lock() {
            if let Some(token) = guard.get(search_id) {
                token.store(true, Ordering::SeqCst);
                return true;
            }
        }
        false
    }

    pub fn finish_search(&self, search_id: &str) {
        if let Ok(mut guard) = self.search_tokens.lock() {
            guard.remove(search_id);
        }
    }

    pub fn set_watcher(&self, next: Option<ActiveWatcher>) {
        if let Ok(mut guard) = self.watcher.lock() {
            *guard = next;
        }
    }

    /// [QW-#2] Stores CLI startup file paths passed on cold launch and drains them once read.
    pub fn set_startup_paths(&self, paths: Vec<String>) {
        if let Ok(mut guard) = self.startup_paths.lock() {
            *guard = paths;
        }
    }

    pub fn take_startup_paths(&self) -> Vec<String> {
        if let Ok(mut guard) = self.startup_paths.lock() {
            return std::mem::take(&mut *guard);
        }
        Vec::new()
    }
}
