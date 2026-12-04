# Quick Wins, Expanded Language Support & Emmet Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the 6 Quick Wins from `OPTIMIZATION_REPORT.md`, substantially expand programming/markup/config file support (Markdown, JSON/JSONC/JSON5, YAML, TOML, XML/SVG, HTML, CSS/SCSS/LESS, JS/TS/JSX/TSX, Vue, Svelte, Astro, PHP, Python, Rust, Go, Java, C/C++, C#, Kotlin, Swift, Dart, GraphQL, Dockerfile, Makefile, `.env`/`.ini`, etc.), and integrate Emmet abbreviation expansion & commands cleanly across supported languages.

**Architecture:** All external libraries (`@emmetio/codemirror6-plugin@0.4.2`, `emmet@2.4.11`, `@codemirror/lang-css@6.3.1`, `@codemirror/lang-html@6.4.12`, `@codemirror/lang-javascript@6.2.5`) stay wrapped inside `src/features/editor/emmet.ts` and `src/features/editor/languages.ts`. Custom ARIA UI components (`div`/`span`, zero native `<input>/<button>/<select>/<textarea>`) preserve NotepadPeak's strict visual parity.

**Tech Stack:** Tauri v2 + Rust, React 18 + TypeScript, CodeMirror 6, `@emmetio/codemirror6-plugin` + `emmet`, Zustand, Zod, Vitest, Playwright.

## Global Constraints
- Zero native interactive elements (`<button>`, `<input>`, `<select>`, `<textarea>`, `<dialog>`). Always reuse `src/ui/*` primitives.
- Pin exact dependency versions in `package.json`.
- Wrap third-party engines behind `src/features/editor/*` or `src/core/*`.
- Do not break existing shortcuts, file formats, or session persistence schema.

## Review Focus
1. Emmet `abbreviationTracker` must NOT falsely trigger underlines/expansions inside Python/Rust/JSON/PlainText files, and `jsx`/`tsx` keeps JSX `<` prefix safety while `Ctrl+E` explicit expand works on demand.
2. Emmet `wrapWithAbbreviation` default plugin creates a native `<input>` element; we must implement Wrap with Abbreviation using our React ARIA `Modal` + `TextField` + `emmet` library instead.
3. Cold-start CLI file arguments (`arg[1+]`) must not duplicate tabs on webview reload or leak invalid/flag strings.
4. `autoSave` must only save dirty files with a disk `path` (never untitled buffers or huge read-only files) and avoid noisy toast spam on every keystroke.
5. Long Windows paths in `WelcomeView`, `SearchResultsPanel`, and `BreadcrumbBar` must truncate cleanly with `middleTruncatePath` + tooltip without horizontal overflow at `820x540`.

---

### Task 1: Expand File & Language Detection (`src/features/editor/languages.ts`) & Middle-Ellipsis Path Utility (`src/core/text/pathUtils.ts`)

**Files:**
- Modify: `src/features/editor/languages.ts`
- Create: `src/core/text/pathUtils.ts`
- Test: `src/features/editor/languages.test.ts`

- [ ] **Step 1: Write failing tests** for `.scss -> scss`, `.jsonc/.json5/.geojson -> json`, `.mdx/.rmd -> markdown`, `.svelte/.astro/.ejs/.twig -> html`, `.blade.php -> php`, `.env/.env.local/.gitignore/.ini -> properties files`, `Dockerfile`, `Makefile`, `svg -> xml`, JSON brace content heuristic on extensionless files, and `middleTruncatePath`.
- [ ] **Step 2: Implement `EXTRA_BASENAME_MAP`, `EXTRA_SUFFIX_MAP`, expanded `EXTRA_EXTENSION_MAP`, JSON content heuristic for extensionless files, language helper predicates, and `middleTruncatePath`.**
- [ ] **Step 3: Run `pnpm test src/features/editor/languages.test.ts`** and verify PASS.

### Task 2: Emmet Integration Wrapper (`src/features/editor/emmet.ts`), Settings Toggle & CodeMirror Wiring

**Files:**
- Create: `src/features/editor/emmet.ts`
- Modify: `src/core/config/schemas.ts` (`emmetEnabled: z.boolean()` default `true`)
- Modify: `src/features/settings/SettingsView.tsx`
- Modify: `src/features/editor/CodeMirrorEditor.tsx`
- Modify: `src/core/commands/registry.ts`
- Test: `src/features/editor/emmet.test.ts`

- [ ] **Step 1: Write failing tests** verifying language-to-Emmet-syntax resolution (`html`, `css`, `scss`, `sass`, `less`, `jsx`, `javascript`, `tsx`, `typescript`, `vue`, `php`, `markdown`, `xml`, `svelte`/`astro` mapped cleanly, `python`/`rust`/`json`/`plaintext` disabled for auto-tracking), `expandAbbreviationAtCursor`, and `wrapContentWithEmmetAbbreviation` for HTML/JSX/CSS/SCSS/Vue/PHP/Markdown.
- [ ] **Step 2: Implement `src/features/editor/emmet.ts`** wrapping `@emmetio/codemirror6-plugin` + `emmet`, registering `emmetConfig` + `abbreviationTracker` + CSS/Markup `emmetCompletionSource` + high-precedence `Tab`/`Ctrl+E` keymaps, plus helper `wrapWithEmmetAbbreviation(text, abbr, languageId, indentUnit)` with zero native `<input>`.
- [ ] **Step 3: Wire `emmetEnabled` compartment and imperative Emmet handles into `CodeMirrorEditor.tsx` & `SettingsView.tsx` & `COMMAND_REGISTRY`.**
- [ ] **Step 4: Run `pnpm test src/features/editor/emmet.test.ts`** and verify PASS.

### Task 3: Quick Win #1 (Quick Open `Ctrl+P`) & Quick Win #2 (Cold-Start CLI Args + `bundle.fileAssociations`)

**Files:**
- Modify: `src-tauri/src/state.rs`, `src-tauri/src/commands/mod.rs`, `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`
- Modify: `src/core/ipc/bindings.ts`, `src/core/ipc/fileService.ts`
- Modify: `src/core/commands/registry.ts`, `src/ui/CommandPalette/CommandPalette.tsx`, `src/features/shell/AppShell.tsx`
- Test: `cargo test`, `src/features/shell/AppShell.test.tsx`

- [ ] **Step 1: Add `startup_paths` to `AppState` & `get_startup_paths` command in Rust + `bundle.fileAssociations` in `tauri.conf.json` + unit test for path filtering.**
- [ ] **Step 2: Add `getStartupPaths()` in `bindings.ts` & invoke during `AppShell` mount.**
- [ ] **Step 3: Add `navigation.quickOpen` (`Ctrl+P`) in `COMMAND_REGISTRY` & `CommandPalette` Quick Open mode over open tabs, recent files, and workspace entries.**

### Task 4: Quick Win #3 (Breadcrumbs Bar), Quick Win #4 (Quick Actions Popover), Quick Win #5 (Middle-Ellipsis Paths), Quick Win #6 (`autoSave`)

**Files:**
- Create: `src/features/editor/breadcrumbs.ts`, `src/features/editor/BreadcrumbBar.tsx`, `src/features/editor/BreadcrumbBar.module.css`
- Modify: `src/features/editor/CodeMirrorEditor.tsx` (cursor/symbol breadcrumb emission)
- Modify: `src/features/shell/WelcomeView.tsx`, `src/features/search/SearchResultsPanel.tsx`, `src/features/shell/AppShell.tsx` (Breadcrumbs, StatusBar Quick Actions popover, Wrap-with-Emmet custom Modal, Markdown/JSON quick toggles, `autoSave` debounce + blur flush)
- Test: `src/features/editor/breadcrumbs.test.ts`, `src/features/shell/AppShell.test.tsx`

- [ ] **Step 1: Write unit tests for `extractSymbolBreadcrumbs` (Markdown headings, JSON keys, JS/TS functions/classes, HTML tags) & `AppShell` Quick Open / Wrap Modal / StatusBar Quick Actions.**
- [ ] **Step 2: Implement `breadcrumbs.ts` & `BreadcrumbBar.tsx` with `middleTruncatePath`, Markdown Preview & Format JSON shortcuts, and Emmet badge.**
- [ ] **Step 3: Wire StatusBar `Quick Actions` popover, `Wrap with Emmet` modal, `WelcomeView` & `SearchResultsPanel` middle-ellipsis paths, and quiet `autoSave` in `AppShell.tsx`.**

### Task 5: End-to-End Verification

- [ ] Run `python C:\Users\Administrator\.gemini\config\scripts\check_syntax.py` on all Python verification scripts.
- [ ] Run `pnpm build`, `pnpm test`, `cargo clippy --manifest-path src-tauri\Cargo.toml --all-targets -- -D warnings`, and `cargo test --manifest-path src-tauri\Cargo.toml`.
- [ ] Run Playwright multi-DPI & interaction verification (Quick Open `Ctrl+P`, Markdown/JSON/HTML language detection, Emmet `ul>li*3` + `Ctrl+E`/Tab expansion, Breadcrumbs symbol display, StatusBar Quick Actions, zero native interactive elements, zero overflow at `820x540`).
