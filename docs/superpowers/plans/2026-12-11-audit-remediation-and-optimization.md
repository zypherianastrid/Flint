# Flint Audit Remediation & Optimization Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Resolve all P0 stability/security blockers, P1 architecture/UI/UX deficiencies, and P2 product-credibility/release-engineering gaps identified in `analisis_mendalam_aplikasi_flint_ui_ux_performa_arsitektur_keamanan.md`.

**Architecture:** Harden the Rust Tauri backend first (binary detection, atomic file writes, path canonicalization, PTY allowlisting/diagnostics, LSP CWD-hijacking prevention, ZIP symlink/size guards, Git HEAD diff), then decompose `src/features/shell/AppShell.tsx` (128 KB) into focused modules with granular Zustand selectors while upgrading design tokens (4-level surface elevation, WCAG-compliant Ember primary buttons, Light Mode tooltips), CodeMirror visual anchors, Terminal reconnect UX, DOMPurify + `<iframe sandbox="">` Markdown isolation, Hex Data Inspector, and Diff file/Git-HEAD picker.

**Tech Stack:** Rust (`tauri` v2, `portable-pty`, `git2`, `similar`, `zip`, `grep-searcher`), React 18, TypeScript, Zustand, CodeMirror 6, `@xterm/xterm`, `dompurify`, `vitest`, `playwright`, `cargo test`.

**Spec:** `analisis_mendalam_aplikasi_flint_ui_ux_performa_arsitektur_keamanan.md`

---

### Task 1: P0 Rust Backend Stability & Security Hardening
- **Files:** `src-tauri/src/commands/fs.rs`, `src-tauri/src/commands/terminal.rs`, `src-tauri/src/commands/workspace.rs`, `src-tauri/src/services/workspace.rs`, `src-tauri/src/commands/lsp.rs`, `src-tauri/src/commands/extensions.rs`, `src-tauri/src/commands/config.rs`, `src-tauri/src/services/search.rs`, `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`
- **Requirements:**
  1. `fs.rs`: Add `is_binary_bytes(bytes: &[u8]) -> bool` (NUL bytes in first 8 KB, magic signatures for PE/MZ, ELF, Mach-O, Windows `.lnk`, ZIP, PNG/JPG/GIF, PDF, SQLite, GZIP/7z/RAR, WASM, or >30% control chars excluding `\t\r\n`). Add `is_binary: bool` to `FileReadResult` and `force_text: Option<bool>` to `read_file_text` (or `read_file_text_force` command so existing signature stays clean and binary files return `content: ""` + `is_binary: true` without IPC OOM). Lower `HUGE_FILE_THRESHOLD_BYTES` to `10 * 1024 * 1024` (10 MB) for safe chunked read-only preview. Implement `atomic_write_bytes(target: &Path, bytes: &[u8])` using unique temp filenames in the same directory + `sync_all()` + atomic `rename` (never truncating target on failure), shared with `config.rs`, `workspace.rs`, and `search.rs`. Add canonical path normalization & validation across `read_huge_file_chunk`, `read_file_bytes`, `write_file_text`, `export_html_document`.
  2. `terminal.rs`: Add `validate_and_resolve_shell` with safe shell allowlist (`powershell.exe`, `pwsh.exe`, `cmd.exe`, `bash`, `zsh`, `sh`, `fish`, `wsl.exe`, or explicit executable without shell metacharacters), resolve from `PATH` excluding `.` / relative dirs, pass explicit program without shell string interpolation, and return clear error details when spawn fails.
  3. `lsp.rs`: Fix Windows CWD binary hijacking in `find_binary_in_path` (skip empty, `.`, relative, or workspace-dir entries; canonicalize resolved path) and validate `command_override`.
  4. `extensions.rs`: Skip ZIP symlink entries (`entry.is_symlink()`), enforce canonical containment inside `target_dir`, and cap total extracted size (`50 MB`) against zip bombs.
  5. `workspace.rs` & `services/workspace.rs`: Add `get_git_head_content(path: String)` command using `git2` to read file content at `HEAD` for Diff Viewer.
  6. `search.rs`: Skip known binary extensions in folder search in addition to NUL-byte check; use atomic write during `execute_replace_in_files`.
  7. `tauri.conf.json` & `lib.rs`: Set `"visible": false` on `main` window, strengthen CSP (`object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`), show window immediately in E2E or fallback timer if needed; prune unused `global-shortcut:default` from `capabilities/default.json`.
- **Verification:** `cargo test --manifest-path src-tauri/Cargo.toml` passes all existing + new unit tests (binary guard, atomic write, shell validation, CWD hijack prevention, zip-bomb/symlink guard, git HEAD diff).

### Task 2: P0 Frontend Guards, Isolation & Startup Flash Elimination
- **Files:** `src/core/ipc/bindings.ts`, `src/core/ipc/fileService.ts`, `src/core/ipc/workspaceService.ts`, `src/stores/editorStore.ts`, `src/features/terminal/TerminalPanel.tsx`, `src/features/terminal/TerminalPanel.module.css`, `src/features/preview/MarkdownPreview.tsx`, `src/features/preview/MarkdownPreview.module.css`, `src/features/extensions/ExtensionStoreView.tsx`, `src/main.tsx`
- **Requirements:**
  1. Startup reveal: Call `getCurrentWindow().show()` after first React paint (`requestAnimationFrame`) in `src/app/App.tsx` / `AppShell.tsx`.
  2. Binary file interstitial: Track `isBinary` on `DocumentTab` (`editorStore.ts`). Render `BinaryFileInterstitial` instead of CodeMirror when `isBinary` is true, offering **Open in Hex Inspector** and **Open Anyway as Text**.
  3. Terminal error & reconnect UX: Catch `spawnTerminalSession` failures in `TerminalPanel.tsx`, display diagnostic error banner with **Reconnect Shell** and **Switch to cmd.exe** buttons (using Flint `Button` with zero native `<button>`), plus **Restart** on exit.
  4. Markdown XSS isolation: Sanitize rendered HTML with `DOMPurify` (strict allowlist, no scripts/events/unsafe URIs) and render inside `<iframe sandbox="">` (`srcDoc`) with theme-matched CSS (`MarkdownPreview.tsx`).
  5. Manifest risk warning & Workspace Trust: Show explicit risk/SHA-256 banner in `ExtensionStoreView` manifest modal; add Workspace Trust store/gate before activating Node Extension Host on a workspace.
- **Verification:** Vitest unit tests for `MarkdownPreview` (XSS + sandbox), `TerminalPanel` (error/reconnect), `editorStore` (binary state).

### Task 3: P1 AppShell Decomposition & Unslop Design System Polish
- **Files:** `src/ui/tokens/tokens.css`, `src/ui/tokens/tokens.ts`, `src/ui/Button/Button.module.css`, `src/ui/Tooltip/Tooltip.module.css`, `src/ui/FileIcon/FileIcon.tsx`, `src/core/keybindings/keybindingEngine.ts`, `src/features/editor/cmTheme.ts`, `src/features/editor/CodeMirrorEditor.tsx`, `src/features/editor/BreadcrumbBar.tsx`, `src/features/shell/*`
- **Requirements:**
  1. Decompose `AppShell.tsx` into `TitleBar.tsx` (with standard Windows `MenuBar`: File, Edit, Selection, View, Terminal, Help), `ActivityBar.tsx`, `SidebarContainer.tsx` (with 200ms debounced live Ripgrep search), `EditorGroup.tsx`, `BottomDock.tsx` (hide duplicate Search tab unless Search Results active), `ShellStatusBar.tsx` (context-aware for Hex/Diff/Settings/Extensions/Welcome), `ModalHost.tsx`, and `useWorkspaceSession.ts`.
  2. Apply 4-level surface elevation in `tokens.css` (`--bg-rail`, `--pn`, `--bg`, `--rs`, `--el`), WCAG-compliant Ember primary buttons (`--prim: #d97706` / `#c2410c`), clean Light Mode tooltips (`--el: #ffffff` + soft shadow), and breadcrumb tooltip offset/placement so it doesn't cover itself.
  3. Upgrade `CodeMirrorEditor` + `cmTheme.ts`: richer syntax colors, visible active-line highlight, visible vertical indent guides, clear fold gutter markers (`▾`/`▸`), and subtle bracket pair colorization.
  4. Expand `FileIcon.tsx` with distinct monochrome SVG glyphs for `.lnk`, `.cfg`/`.ini`/`.conf`, `.exe`/`.dll`, `.json`, `.rs`, `.ts`, etc.
  5. Format arrow/special keys cleanly in `keybindingEngine.ts` (`Alt ↑`, `Alt ↓`, etc.).
- **Verification:** `tsc --noEmit`, `vitest run` across all shell, token, editor, icon, and keybinding tests.

### Task 4: P1/P2 Settings, Diff Picker, Hex Data Inspector, Extension Honesty & Repo Hygiene
- **Files:** `src/features/settings/SettingsView.tsx`, `src/features/settings/SettingsView.module.css`, `src/features/diff/DiffViewer.tsx`, `src/features/diff/DiffViewer.module.css`, `src/features/hex/HexViewer.tsx`, `src/features/hex/HexViewer.module.css`, `src/stores/extensionStore.ts`, `src/features/extensions/ExtensionStoreView.tsx`, `.gitignore`, `.github/workflows/ci.yml`
- **Requirements:**
  1. `SettingsView`: Remove `(No Electron)` jargon; merge redundant animation controls into one unified segmented control; add **Live Code Preview** in Appearance & Editor; expand responsive layout width (`max-width: 1040px`) with 2-column grid where appropriate; add actionable install command + Copy button for missing LSP servers (`Not in PATH`).
  2. `DiffViewer`: Add file picker dropdowns for Left & Right sources (Open Tabs, Browse Disk File, Saved Disk Version, Git HEAD) so Diff never silently compares a file to itself without options.
  3. `HexViewer`: Add **Data Inspector** sidebar decoding selected byte offset (Int8/UInt8, Int16/UInt16, Int32/UInt32, Int64/UInt64, Float32/Float64, Binary, UTF-8/ASCII, Endianness toggle), dim `00` null bytes, and add chunk pagination (`Prev`/`Next`).
  4. `ExtensionStoreView` & `extensionStore.ts`: Remove `eamodio.gitlens` (`GitLens`) and misleading Git category until native Git SCM exists; replace native `<button>`/`<input>`/`<textarea>` in `ExtensionStoreView` with zero-native Flint UI primitives so DOM scanner passes 100%; tone down card heights and contrast.
  5. Repo hygiene & CI: Delete `scripts/__pycache__/*.pyc`, update `.gitignore` with `__pycache__/`, `*.pyc`, `*.pyo`, remove unused `src-tauri/icons/android/` & `src-tauri/icons/ios/`, and add `.github/workflows/ci.yml`.
- **Verification:** Full `tsc --noEmit`, `vitest run`, `vite build`, `cargo test`, and Python + Playwright verification script checking all UI/UX/a11y/security invariants across viewports and themes.
