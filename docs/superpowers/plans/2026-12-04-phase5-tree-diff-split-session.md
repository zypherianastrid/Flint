# Phase 5: Virtualized File Tree, Diff Viewer, Split View & Session Restore Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a virtualized Workspace File Tree with CRUD + OS Trash + Git branch + file watcher, an interactive `@codemirror/merge` Side-by-Side/Inline Diff Viewer (`Diff.dc.html`), Split View & Clone Document (`Split.dc.html`), and Hot Exit Session Restore.

**Architecture:**
- Install `@codemirror/merge` (exact pinned version) wrapped behind `src/features/diff/DiffViewer.tsx`.
- Rust (`src-tauri/src/commands/workspace.rs` & `services/workspace.rs`) adds `list_directory`, `create_fs_entry`, `rename_fs_entry`, `delete_fs_entry` (`trash`), `get_git_branch` (`git2`), `compute_diff_stats` (`similar`), `watch_workspace_start/stop` (`notify-debouncer-full`), and atomic `save_session` / `load_session`.
- Frontend `editorStore` gains split pane state (`splitMode`, `secondaryTabId`, `focusedPane`, `cloneTab`), Explorer actions (`openFolder`, refresh, rename/new/delete modals), and debounced Hot Exit session persistence.

**Tech Stack:** Rust (`walkdir`, `trash`, `git2`, `similar`, `notify-debouncer-full`, `specta`), React 18, `@codemirror/merge`, `@tanstack/react-virtual`, `react-resizable-panels`, Zustand + Immer.

## Global Constraints
- Zero native interactive/form HTML tags (`button`, `input`, `select`, `textarea`, `dialog`, `details`, `datalist`, `option`, `progress`) and zero native `prompt`/`confirm`/`alert`.
- Exact pinned versions in `package.json` and `Cargo.toml`.

---

### Task 1: Install `@codemirror/merge` & Rust Workspace / Git / Session IPC
- `pnpm add -E @codemirror/merge`.
- Create `src-tauri/src/services/workspace.rs` and `src-tauri/src/commands/workspace.rs` with unit tests (`list_directory`, `create/rename/delete` with temp dirs, `compute_diff_stats`, `save/load_session`).
- Register in `src-tauri/src/lib.rs`, `src/core/ipc/bindings.ts`, and `src/core/ipc/index.ts`.

### Task 2: DiffViewer (`@codemirror/merge`) Matching `Diff.dc.html`
- TDD tests + `src/features/diff/DiffViewer.tsx` & `DiffViewer.module.css` supporting `Side by side` (`MergeView`) and `Inline` (`unifiedMergeView`), theme sync, header chips, change counter (`N changes`), and `Compare with Saved` / `Compare Tabs`.

### Task 3: Virtualized Explorer Workspace + Context Menu + CRUD Modals
- `src/core/ipc/workspaceService.ts` (Tauri IPC + in-memory sample workspace fallback for browser/E2E preview).
- Update `AppShell.tsx` Explorer with Folder picker, lazy/virtualized `Tree` nodes (folders + files), right-click ContextMenu (`New File`, `New Folder`, `Rename`, `Move to Trash`, `Compare with Active`), and Modal prompts (zero native inputs/prompts).

### Task 4: Split View, Clone Document, Live Git Branch & Hot Exit Session Restore
- Extend `editorStore.ts` (`splitMode`, `secondaryTabId`, `focusedPane`, `toggleSplit`, `cloneTab`, `exportSessionSnapshot`, `hydrateSessionSnapshot`).
- Wire `Split.dc.html`-aligned 2-group split panes + StatusBar branch & `"Split view · 2 groups"` + Hot Exit debounced `session.json` save/restore.

### Task 5: Playwright Phase 5 E2E Verification
- Write & run `scripts/verify_phase5.py` testing: Explorer folder tree + Create File + Rename + Delete, Split View (`Split Right` & Clone Tab), Diff Viewer (`Side by side` <-> `Inline`), and Session Restore across reload (`page.reload()`). Capture screenshots and verify all builds/tests/clippy.
