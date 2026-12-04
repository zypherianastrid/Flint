# NotepadPeak Phase 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement Rust-powered ripgrep streaming search & replace (`grep-searcher` + `grep-regex` + `ignore` + `globset`), non-blocking floating Find/Replace widget, CodeMirror match/mark-all decorations, and a grouped bottom Search Results panel matching `Main.dc.html`.

**Architecture:** `src-tauri/src/services/search.rs` provides regex/literal/multiline compilation, extended escape decoding, preserve-case replacement, `.gitignore`-aware folder walking with include/exclude globs, streaming hit emission via Tauri events (`search:hit`, `search:progress`, `search:done`), and `AtomicBool` cancellation stored in `AppState`. Frontend `searchStore` manages query options, history, streaming state, grouped file hits, and in-buffer match ranges; `FindWidget` and `SearchResultsPanel` match `Main.dc.html` without native form elements.

**Tech Stack:** Rust `grep-searcher` 0.1.18, `grep-regex` 0.1.15, `grep-matcher` 0.1.10, `ignore` 0.4.35, `regex` 1.13.2, `globset` 0.4.22; React 18, Zustand + Immer, CodeMirror 6 `Decoration`, Floating/Bottom panels.

## Global Constraints
- Zero native interactive/form elements (`button`, `input`, `select`, `textarea`, `dialog`, `details`, `datalist`, `option`, `progress`).
- Rust must remain `cargo clippy --all-targets -- -D warnings` clean.
- Exact UI parity with `Main.dc.html` floating find widget and bottom results panel.

---

### Task 1: Rust Ripgrep Search & Replace Service + Streaming Tauri Commands
- [ ] **Step 1:** Implement `src-tauri/src/services/search.rs` with unit tests for extended escapes, preserve-case, regex/whole-word/multiline, `.gitignore` + glob filtering, cancellation, and file replacement.
- [ ] **Step 2:** Implement `src-tauri/src/commands/search.rs` (`search_start`, `search_cancel`, `replace_in_files`), update `state.rs` with cancellation registry, register in `lib.rs` and `src/core/ipc/bindings.ts`.
- [ ] **Step 3:** Run `cargo clippy --all-targets -- -D warnings` and `cargo test`.

### Task 2: Frontend Search Store & Buffer Search Engine (TDD)
- [ ] **Step 1:** Write failing tests `src/stores/searchStore.test.ts` and `src/features/search/bufferSearch.test.ts`.
- [ ] **Step 2:** Run Vitest to observe RED.
- [ ] **Step 3:** Implement `src/stores/searchStore.ts`, `src/features/search/bufferSearch.ts`, and `src/core/ipc/searchService.ts`.
- [ ] **Step 4:** Run Vitest to observe GREEN.

### Task 3: CodeMirror Mark-All Decorations, Floating FindWidget, SearchResultsPanel & AppShell Wiring (TDD)
- [ ] **Step 1:** Write failing tests `src/features/search/SearchWidgets.test.tsx`.
- [ ] **Step 2:** Run Vitest to observe RED.
- [ ] **Step 3:** Update `CodeMirrorEditor.tsx` with search highlight/active-match decorations, implement `FindWidget.tsx` + `SearchResultsPanel.tsx`, and integrate into `AppShell.tsx` (`Ctrl+F`, `Ctrl+H`, `Ctrl+Shift+F`, `F3`).
- [ ] **Step 4:** Run full verification (`tsc --noEmit && vite build`, `vitest run`, `cargo clippy`, `cargo test`, `check_syntax.py`, `scripts/verify_phase3.py`).
