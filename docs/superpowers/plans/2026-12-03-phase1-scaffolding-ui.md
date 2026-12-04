# NotepadPeak Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scaffold the Tauri v2 + React 18 + TypeScript NotepadPeak project, pin all dependencies, establish the design & motion token system matching `NotepadPeak UI-project`, and build the full accessible, animated, zero-native-interactive-elements UI component library (`src/ui/`) with `Presence` and Rust/tauri-specta scaffolding.

**Architecture:** Frontend uses CSS custom properties + CSS Modules driven by design tokens for Dark (`#0F1115`/`#12151A`/`#7C9CFF`), Light (`#FAFAFB`/`#F2F3F5`/`#4F6FE8`), and AMOLED (`#000000`/`#07090C`/`#7C9CFF`) themes. Every UI component wraps React Aria hooks (`react-aria`/`react-stately`), Radix `ContextMenu` (`asChild`), `@floating-ui/react`, `motion`, `@dnd-kit`, `react-resizable-panels`, `@tanstack/react-virtual`, `cmdk`, `overlayscrollbars-react`, or `lucide-react` on `div`/`span` elements. Backend uses Tauri v2 with `thiserror`-based `AppError`, `tracing` file logging, and `tauri-specta` typed IPC bindings.

**Tech Stack:** Tauri 2.13.0, React 18.3.1, TypeScript 5.9.3, Vite 6.4.6, Vitest 3.2.7, Zustand 5.1.0, React Aria 3.54.0, Motion 14.14.0, Floating UI 0.27.20, cmdk 1.1.1, OverlayScrollbars 2.17.1, Lucide 1.87.0.

## Global Constraints
- Pin exact versions in `package.json` and `Cargo.toml` (no `^` or `~`).
- Zero native interactive/form elements in rendered UI (`<button>`, `<input>`, `<select>`, `<textarea>`, `<dialog>`, `<details>`, `<datalist>`, `<option>`, `<progress>` forbidden; `TextInputPrimitive` uses encapsulated `div[contenteditable]`).
- Every interactive element and state transition uses motion tokens or CSS transitions; respect `prefers-reduced-motion` and in-app `animationSpeed` (`normal` | `reduced` | `off`).
- Visual design tokens and component styling match `NotepadPeak UI-project` artboards (`Main.dc.html`, `Light.dc.html`, `Settings.dc.html`, `Dialog.dc.html`, `Palette.dc.html`, `Diff.dc.html`, `Split.dc.html`, `Welcome.dc.html`).
- Must pass `tsc --noEmit`, `vitest run`, `cargo clippy --all-targets`, `cargo test`, Python syntax check, and Playwright end-to-end verification before stopping.

## Review Focus
- Rendered DOM contains zero native `<button>`, `<input>`, `<select>`, `<textarea>`, `<dialog>`, `<details>`, `<datalist>`, `<option>`, or `<progress>` elements even inside third-party wrappers (`cmdk`, Radix `ContextMenu`, `OverlayScrollbars`).
- `TextInputPrimitive` supports controlled/uncontrolled updates, keyboard input, paste sanitization (plain text only, no newlines in single-line mode), disabled/readonly states, and accessible `role="textbox"` semantics in both jsdom and Chromium.
- Theme switching between Dark, Light, and AMOLED + custom accent colors updates CSS custom properties immediately without unstyled flashes, preserving contrast and updating `color-scheme`.
- `Presence` and `MotionProvider` collapse durations to instant when `animationSpeed === 'off'` or `reduceAnimations === true`, without leaving exiting overlays stuck in the DOM.
- Overlays (`Modal`, `Menu`, `ContextMenu`, `Select`, `Popover`, `Tooltip`, `CommandPalette`) handle Escape dismissal, focus management, and outside clicks cleanly without trapping or losing focus.

---

### Task 1: Project Scaffolding & Exact Dependency Pinning
**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/test/setup.ts`
- Create: `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`, `src-tauri/build.rs`
- Create: `README.md`

- [x] **Step 1:** Write `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, and Tauri v2 manifests with exact pinned versions.
- [x] **Step 2:** Install all JS dependencies in a single `pnpm install` step and verify Cargo dependency resolution (`cargo fetch`).

### Task 2: Design Tokens, Themes, and Motion (`Presence`)
**Files:**
- Create: `src/ui/tokens/tokens.css`, `src/ui/tokens/index.ts`, `src/themes/themes.ts`, `src/themes/ThemeProvider.tsx`, `src/themes/index.ts`
- Create: `src/ui/motion/Presence.tsx`, `src/ui/motion/MotionProvider.tsx`, `src/ui/motion/index.ts`
- Test: `src/ui/tokens/tokens.test.tsx`, `src/ui/motion/Presence.test.tsx`

**Interfaces:**
- `ThemeId = 'dark' | 'light' | 'amoled' | 'system'`
- `AnimationSpeed = 'normal' | 'reduced' | 'off'`
- `ThemeProvider`: manages `data-theme`, `--ac`, `--ac-fg`, `--hv`, `--motion-scale`, and `MotionConfig`.
- `Presence`: wraps `AnimatePresence` with token-based enter/exit variants (`fadeScale`, `slideDown`, `slideUp`, `fade`, `collapse`).

- [x] **Step 1:** Write failing tests for theme token application, accent overrides, `Presence` mount/unmount, and reduced motion behavior.
- [x] **Step 2:** Run Vitest to confirm failure.
- [x] **Step 3:** Implement tokens CSS/TS, `ThemeProvider`, `MotionProvider`, and `Presence`.
- [x] **Step 4:** Run Vitest to confirm pass.

### Task 3: Primitive & Feedback UI Components
**Files:**
- Create: `src/ui/Icon/Icon.tsx`, `src/ui/Button/Button.tsx`, `src/ui/IconButton/IconButton.tsx`, `src/ui/Badge/Badge.tsx`, `src/ui/Kbd/Kbd.tsx`, `src/ui/Divider/Divider.tsx`, `src/ui/Spinner/Spinner.tsx`, `src/ui/ProgressBar/ProgressBar.tsx`, `src/ui/Skeleton/Skeleton.tsx`, `src/ui/StatusBar/StatusBar.tsx` (plus CSS Modules)
- Test: `src/ui/Button/Button.test.tsx`, `src/ui/ProgressBar/ProgressBar.test.tsx`

- [x] **Step 1:** Write failing tests verifying `div[role="button"]` keyboard activation (Enter/Space), disabled `aria-disabled` blocking, zero native `<button>`/`<progress>`, and `ProgressBar` ARIA attributes.
- [x] **Step 2:** Run Vitest to confirm failure.
- [x] **Step 3:** Implement all primitive and feedback components using React Aria `useButton` (`elementType: 'div'`) and motion tokens.
- [x] **Step 4:** Run Vitest to confirm pass.

### Task 4: Text Input & Form Control Components
**Files:**
- Create: `src/ui/TextField/TextInputPrimitive.tsx`, `src/ui/TextField/TextField.tsx`, `src/ui/SearchField/SearchField.tsx`, `src/ui/NumberField/NumberField.tsx`, `src/ui/Checkbox/Checkbox.tsx`, `src/ui/Switch/Switch.tsx`, `src/ui/RadioGroup/RadioGroup.tsx`, `src/ui/Select/Select.tsx`, `src/ui/Combobox/Combobox.tsx`, `src/ui/Slider/Slider.tsx`
- Test: `src/ui/TextField/TextField.test.tsx`, `src/ui/Switch/Switch.test.tsx`, `src/ui/Select/Select.test.tsx`

- [x] **Step 1:** Write failing tests for `TextField`/`SearchField` input & clear, `Checkbox`/`Switch` toggle & ARIA state, `RadioGroup`/`SegmentedControl`, `Select` option selection, `Slider` value updates, and zero native form tags.
- [x] **Step 2:** Run Vitest to confirm failure.
- [x] **Step 3:** Implement all form controls using React Aria hooks + `TextInputPrimitive` + `@floating-ui/react` + `Presence`.
- [x] **Step 4:** Run Vitest to confirm pass.

### Task 5: Navigation, Layout, Data & Overlay Components
**Files:**
- Create: `src/ui/Tabs/Tabs.tsx`, `src/ui/Tree/Tree.tsx`, `src/ui/MenuBar/MenuBar.tsx`, `src/ui/Menu/Menu.tsx`, `src/ui/ContextMenu/ContextMenu.tsx`, `src/ui/Modal/Modal.tsx`, `src/ui/Popover/Popover.tsx`, `src/ui/Tooltip/Tooltip.tsx`, `src/ui/Toast/Toast.tsx`, `src/ui/CommandPalette/CommandPalette.tsx`, `src/ui/SplitPane/SplitPane.tsx`, `src/ui/ScrollArea/ScrollArea.tsx`, `src/ui/index.ts`
- Test: `src/ui/Tabs/Tabs.test.tsx`, `src/ui/Modal/Modal.test.tsx`, `src/ui/CommandPalette/CommandPalette.test.tsx`

- [x] **Step 1:** Write failing tests for `Tabs` selection & close, `Modal` open/Escape close/backdrop, `CommandPalette` filtering & item execution, `Tree` expand/collapse, and zero native elements.
- [x] **Step 2:** Run Vitest to confirm failure.
- [x] **Step 3:** Implement all navigation, layout, and overlay components and export barrel `src/ui/index.ts`.
- [x] **Step 4:** Run Vitest to confirm pass.

### Task 6: Rust Backend Scaffolding & `tauri-specta` IPC + Phase 1 Showcase
**Files:**
- Create: `src-tauri/src/error.rs`, `src-tauri/src/state.rs`, `src-tauri/src/commands/mod.rs`, `src-tauri/src/services/mod.rs`, `src-tauri/src/lib.rs`, `src-tauri/src/main.rs`
- Create: `src/core/ipc/bindings.ts`, `src/core/ipc/index.ts`, `src/app/App.tsx`, `src/main.tsx`
- Create: `scripts/verify_phase1_ui.py`

- [x] **Step 1:** Implement Rust `AppError`, `AppState`, `tracing` setup, `app_info` command, `tauri-specta` export, and Rust unit tests.
- [x] **Step 2:** Build Phase 1 UI Showcase in `src/app/App.tsx` mirroring `Main.dc.html` / `Settings.dc.html` / `Palette.dc.html` / `Dialog.dc.html` / `Light.dc.html` so every component is interactive and verifiable.
- [x] **Step 3:** Run `tsc --noEmit`, `vitest run`, `cargo clippy --all-targets`, `cargo test`, `check_syntax.py`, and Playwright `verify_phase1_ui.py` verification.
