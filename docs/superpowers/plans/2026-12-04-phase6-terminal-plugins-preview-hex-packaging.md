# Phase 6: Integrated PTY Terminal, Plugin System, Markdown Preview, Hex Viewer & Packaging Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver an integrated `portable-pty` + `xterm.js` terminal panel, live `react-markdown` preview, virtualized `@tanstack/react-virtual` Hex Viewer, sandboxed Web Worker Plugin API with Zod manifests, and verified production packaging.

**Architecture:**
- Install exact pinned dependencies: `@xterm/xterm`, `@xterm/addon-fit`, `@xterm/addon-webgl`, `react-markdown`, `remark-gfm`, `rehype-highlight`.
- Rust adds `src-tauri/src/commands/terminal.rs` (`terminal_spawn`, `terminal_write`, `terminal_resize`, `terminal_kill` backed by `portable-pty` streaming `terminal:data` / `terminal:exit` events) and `read_binary_bytes` (in `commands/fs.rs` or `terminal.rs`) for Hex inspection.
- Frontend isolates third-party libraries cleanly:
  - `src/features/terminal/TerminalPanel.tsx`: wraps `@xterm/xterm` + fit/webgl addons, zero native form controls, with browser mock echo/command shell fallback when outside Tauri.
  - `src/features/preview/MarkdownPreview.tsx`: wraps `react-markdown` + `remark-gfm` + `rehype-highlight` styled with NotepadPeak tokens and live sync.
  - `src/features/hex/HexViewer.tsx`: virtualized 16-byte-per-row hex + ASCII inspector built on `@tanstack/react-virtual`.
  - `src/core/plugins/`: `PluginManifestSchema` (`zod`) + `PluginHost` spawning sandboxed Web Workers executing contribution actions safely.

## Global Constraints
- Zero native interactive/form HTML tags (`button`, `input`, `select`, `textarea`, `dialog`, `details`, `datalist`, `option`, `progress`) in rendered UI.
- Exact pinned versions in `package.json` and `Cargo.toml`.

---

### Task 1: Dependencies & Rust PTY Terminal (`portable-pty`) + Binary Read IPC
- Install `@xterm/xterm`, `@xterm/addon-fit`, `@xterm/addon-webgl`, `react-markdown`, `remark-gfm`, `rehype-highlight` with `-E`.
- Implement `src-tauri/src/commands/terminal.rs` (`terminal_spawn`, `terminal_write`, `terminal_resize`, `terminal_kill`) and `read_file_bytes` in `commands/fs.rs`, update `state.rs` & `lib.rs` & `bindings.ts`.

### Task 2: Markdown Preview & Virtualized Hex Viewer
- TDD tests + `src/features/preview/MarkdownPreview.tsx` & `.module.css`.
- TDD tests + `src/features/hex/HexViewer.tsx` & `.module.css` using `@tanstack/react-virtual`.

### Task 3: Integrated Terminal Panel (`xterm.js`)
- TDD tests + `src/features/terminal/TerminalPanel.tsx` & `.module.css` + `src/core/ipc/terminalService.ts`.

### Task 4: Sandboxed Web Worker Plugin System (`zod` manifests)
- TDD tests + `src/core/plugins/pluginManifest.ts` & `src/core/plugins/pluginHost.ts` + sample built-in plugin (`Word Count & Reading Time`) runnable from Command Palette!

### Task 5: Wire `AppShell.tsx`, Verify Packaging & Full E2E (`verify_phase6.py`)
- Add Terminal tab in bottom panel, Markdown Preview & Hex Viewer toggles in Toolbar/View menu/Palette, Plugin runner & Plugin list in Settings -> Plugins, release/bundle check, and `scripts/verify_phase6.py` + screenshots.
