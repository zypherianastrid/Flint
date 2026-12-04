# NotepadPeak Phase 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the production desktop shell (custom window titlebar + Welcome view + MenuBar + collapsible Toolbar + StatusBar), full multi-tab document lifecycle, CodeMirror 6 editor with 50+ lazy-loaded languages and core editing operations, and Rust-backed file open/save with encoding/EOL/huge-file support.

**Architecture:** Zustand (`immer`) editor store holds open documents, tab order, pinned tabs, recent files, cursor/selection telemetry, bookmarks, undo history snapshots, and editor toggles. `CodeMirrorEditor` wraps `@codemirror/state` + `@codemirror/view` directly with `Compartment`s for theme, lazy language packs, indent guides, minimap, word wrap, whitespace, and spellcheck. Rust `commands/fs.rs` and `services/encoding.rs` handle `chardetng` + `encoding_rs` decoding/encoding, EOL normalization, `memmap2` chunked reading for files `>= 500MB`, and `md-5`/`sha1`/`sha2` hashing, all exported via `tauri-specta`.

**Tech Stack:** CodeMirror 6 (`@codemirror/*`, `@lezer/highlight`, `@replit/codemirror-minimap`, `@replit/codemirror-indentation-markers`), `js-base64`, `change-case`, `js-beautify`, `date-fns`, Zustand + Immer, Rust `encoding_rs`, `chardetng`, `memmap2`, `sha1`, `sha2`, `md-5`, `tauri-specta`.

## Global Constraints
- Pin exact versions in `package.json` (no `^` or `~`).
- Zero native interactive/form elements in the UI (`button`, `input`, `select`, `textarea`, `dialog`, `details`, `datalist`, `option`, `progress`).
- Visual design matches `NotepadPeak UI-project` (`Main.dc.html`, `Welcome.dc.html`, `Dialog.dc.html`, `Light.dc.html`).
- Wrap external libraries cleanly (`src/features/editor/`, `src/core/text/`, `src/core/ipc/`).
- Must pass `tsc --noEmit`, `vitest run`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, Python syntax check, and Playwright Phase 2 E2E verification before stopping.

## Review Focus
- Opening a file with UTF-8 BOM, UTF-16 LE, or Windows-1252 preserves encoding metadata and round-trips cleanly on save without corrupting characters.
- Files >= 500MB enter read-only huge-file chunked mode via `memmap2` instead of loading the entire file into CodeMirror memory.
- Closing a dirty tab prompts the custom `Save changes to <filename>?` modal (`Save` / `Don't save` / `Cancel`) and never silently discards unsaved edits.
- Switching tabs, pinning, closing others/right/saved, and toggling editor options (`wordWrap`, `showWhitespace`, `showMinimap`, `spellCheck`, zoom) preserves per-tab scroll/cursor/content state.
- Line operations, case conversions, and text tools (Base64, URL, JSON/XML format, Rust hashes, timestamp) operate accurately on selections or full document without breaking undo history.

---

### Task 1: Install Phase 2 Dependencies & Update Vite Chunks
- [ ] **Step 1:** Add pinned Phase 2 packages to `package.json`, add `codemirror` chunk split in `vite.config.ts`, and run `pnpm install` + `pnpm peers check`.

### Task 2: Rust File I/O, Encoding Detection, Huge-File Mmap & Hashing
**Files:**
- Create: `src-tauri/src/services/encoding.rs`, `src-tauri/src/commands/fs.rs`
- Modify: `src-tauri/src/services/mod.rs`, `src-tauri/src/commands/mod.rs`, `src-tauri/src/lib.rs`, `src/core/ipc/bindings.ts`

- [ ] **Step 1:** Write Rust unit tests for `detect_and_decode`, `encode_text`, `detect_eol`, `normalize_eol`, `read_file_text`, `write_file_text`, `read_huge_file_chunk`, and `hash_text`.
- [ ] **Step 2:** Run `cargo test` to verify RED.
- [ ] **Step 3:** Implement encoding service and Tauri commands with `tauri-specta` annotations and export updated TS bindings.
- [ ] **Step 4:** Run `cargo test` and `cargo clippy --all-targets -- -D warnings` to verify GREEN.

### Task 3: Editor Store, Language Detection & Text Tools
**Files:**
- Create: `src/stores/editorStore.ts`, `src/core/text/textTools.ts`, `src/features/editor/languages.ts`
- Test: `src/stores/editorStore.test.ts`, `src/core/text/textTools.test.ts`

- [ ] **Step 1:** Write failing Vitest tests for tab lifecycle (new, open, dirty, pin, close others/right/saved, reorder), language detection (extension + shebang), line operations, case conversions, and format/encode tools.
- [ ] **Step 2:** Run Vitest to confirm RED.
- [ ] **Step 3:** Implement `editorStore`, `textTools`, and lazy `languages` loader (`@codemirror/language-data` + `@codemirror/legacy-modes`).
- [ ] **Step 4:** Run Vitest to confirm GREEN.

### Task 4: CodeMirror 6 Wrapper, Visual History Panel, Go-to-Line & Bookmarks
**Files:**
- Create: `src/features/editor/cmTheme.ts`, `src/features/editor/CodeMirrorEditor.tsx`, `src/features/editor/CodeMirrorEditor.module.css`, `src/features/editor/UndoHistoryPanel.tsx`
- Test: `src/features/editor/CodeMirrorEditor.test.tsx`

- [ ] **Step 1:** Write failing Vitest tests for mounting CodeMirror 6, editing text, bookmark toggle, line operations, and dynamic theme/wrap/minimap/whitespace compartment updates.
- [ ] **Step 2:** Run Vitest to confirm RED.
- [ ] **Step 3:** Implement `CodeMirrorEditor` wrapper and `UndoHistoryPanel`.
- [ ] **Step 4:** Run Vitest to confirm GREEN.

### Task 5: Custom Window Shell, TabBar, Welcome Screen & File Open/Save Wiring
**Files:**
- Create: `src/features/tabs/TabBar.tsx`, `src/features/shell/TitleBar.tsx`, `src/features/shell/Toolbar.tsx`, `src/features/shell/WelcomeView.tsx`, `src/features/shell/AppShell.tsx`, `src/features/shell/AppShell.module.css`, `src/core/ipc/fileService.ts`
- Modify: `src/app/App.tsx`, `scripts/verify_phase2.py`
- Test: `src/features/shell/AppShell.test.tsx`

- [ ] **Step 1:** Write failing Vitest tests for Welcome screen -> New File -> Tab creation -> Dirty prompt modal -> Close/Save flows -> StatusBar telemetry.
- [ ] **Step 2:** Implement `TitleBar`, `Toolbar`, `TabBar`, `WelcomeView`, `AppShell`, and `fileService` (with Tauri dialog/IPC + browser fallback for web preview).
- [ ] **Step 3:** Run `tsc --noEmit && vite build`, `vitest run`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, `check_syntax.py`, and Playwright `scripts/verify_phase2.py`.
