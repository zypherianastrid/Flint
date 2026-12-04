# Phase 4: Command Palette, Keybindings Engine, Settings UI & `settings.json` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a fuzzy-ranked Command Palette (`cmdk` + `fuse.js`), a `tinykeys`-backed Keybindings Engine with live rebinding and conflict detection, `zod`-validated `settings.json`/`keybindings.json` persistence via Tauri IPC, i18n (`en`/`id`), and a full Settings view matching `Settings.dc.html`.

**Architecture:**
- Keep every external dependency behind project wrappers (`src/core/fuzzy`, `src/core/keybindings`, `src/core/i18n`, `src/core/config`) so `AppShell` and `features/*` never import `fuse.js` or `tinykeys` directly.
- Rust provides atomic `read_config_file` / `write_config_file` / `get_config_paths` IPC commands under `app_config_dir()`; frontend falls back cleanly to `localStorage` in Vite/Playwright browser mode.
- Opening and saving `settings.json` or `keybindings.json` inside a NotepadPeak editor tab validates with `zod` and live-applies changes across `ThemeProvider`, `CodeMirrorEditor`, `i18n`, and `keybindingEngine`.

**Tech Stack:** Rust (`tauri`, `specta`), TypeScript strict, `fuse.js`, `cmdk`, `tinykeys`, `zod`, `i18next`, `react-i18next`, Zustand + Immer.

## Global Constraints
- Zero native interactive/form HTML tags (`<button>`, `<input>`, `<select>`, `<textarea>`, `<dialog>`, `<details>`, `<datalist>`, `<option>`, `<progress>`) in rendered UI.
- Exact pinned versions in `package.json` and `src-tauri/Cargo.toml`.
- `cargo clippy --all-targets -- -D warnings` and `cargo test` clean; `tsc --noEmit && vite build`, `vitest run`, `check_syntax.py`, and Playwright `verify_phase4.py` passing with 0 errors.

---

### Task 1: Install `fuse.js`, Add `src/core/fuzzy`, and Rust Config File IPC
- Install `fuse.js` with exact version via `pnpm add -E fuse.js`.
- Create `src/core/fuzzy/fuzzySearch.ts` + unit tests.
- Create `src-tauri/src/commands/config.rs` (`read_config_file`, `write_config_file`, `get_config_paths`) using `app.path().app_config_dir()` and atomic temp+rename writes.
- Update `src-tauri/src/lib.rs` and `src/core/ipc/bindings.ts`.

### Task 2: Zod Config Schemas, `settingsStore`, and `i18n`
- Create `src/core/config/schemas.ts` (`SettingsSchema`, `KeybindingsSchema`, defaults, safe JSON parsers).
- Create `src/core/ipc/configService.ts` (Tauri IPC + browser `localStorage` fallback).
- Create `src/stores/settingsStore.ts` + unit tests.
- Create `src/core/i18n/i18n.ts` (`en` + `id` resources) + unit tests.

### Task 3: Central Command Registry & `tinykeys` Keybinding Engine
- Create `src/core/commands/registry.ts` defining all NotepadPeak commands (`FILE`, `EDIT`, `LINE OPERATIONS`, `TEXT TOOLS`, `SEARCH`, `NAVIGATION`, `VIEW`, `SETTINGS`).
- Create `src/core/keybindings/keybindingEngine.ts` wrapping `tinykeys`, chord conversion, conflict detection, and recent-command tracking + unit tests.

### Task 4: Upgrade Command Palette & Build Settings View (`Settings.dc.html`)
- Enhance `src/ui/CommandPalette/CommandPalette.tsx` to rank via `src/core/fuzzy` and recently-used order.
- Create `src/features/settings/SettingsView.tsx` & `SettingsView.module.css` with all 8 nav sections, accent swatches, font size slider, animation speed, language selector (`en`/`id`), keybindings recorder + conflict indicator, and "Open `settings.json`" / "Open `keybindings.json`" actions + tests.

### Task 5: Integrate into `AppShell` & Verify Phase 4 E2E
- Wire `AppShell.tsx`, `ThemeProvider` sync, `CodeMirrorEditor` (`baseFontSize`, `fontFamily`), global `keybindingEngine`, `Ctrl+,` / menu Settings tab, and live `zod` apply on saving `settings.json` / `keybindings.json`.
- Create `scripts/verify_phase4.py` and run full verification suite + inspect screenshot.
