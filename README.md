<div align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="Flint Logo" width="112" height="112" />
  <h1>Flint</h1>
  <p><strong>Fast, calm, minimalist desktop text and code editor</strong></p>

  <p>
    <a href="README.md">English</a> | <a href="README.id.md">Bahasa Indonesia</a>
  </p>

  <p>
    <a href="https://github.com/zypherianastrid/NotepadPeak/releases"><img src="https://img.shields.io/badge/Version-v0.2.0-D97706?style=flat-square" alt="Version v0.2.0" /></a>
    <img src="https://img.shields.io/badge/Tauri-v2-24C8D8?style=flat-square&logo=tauri&logoColor=white" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 18" />
    <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Rust-Backend-DEA584?style=flat-square&logo=rust&logoColor=black" alt="Rust" />
    <img src="https://img.shields.io/badge/CodeMirror-6-D30707?style=flat-square&logo=codemirror&logoColor=white" alt="CodeMirror 6" />
    <img src="https://img.shields.io/badge/Open%20VSX-Extensions-A855F7?style=flat-square" alt="Open VSX Extensions" />
    <img src="https://img.shields.io/badge/LSP-JSON--RPC-16A34A?style=flat-square" alt="Native LSP" />
    <img src="https://img.shields.io/badge/Ripgrep-Search-333333?style=flat-square" alt="Ripgrep" />
    <a href="https://github.com/zypherianastrid/NotepadPeak/releases"><img src="https://img.shields.io/badge/Windows-x64%20Installer-0078D6?style=flat-square&logo=windows&logoColor=white" alt="Windows x64" /></a>
  </p>
</div>

**Flint** (`v0.2.0`, formerly *NotepadPeak*) is a fast, calm, minimalist desktop text and code editor built with **Tauri v2**, **React 18**, **TypeScript**, **CodeMirror 6**, and **Rust**. Designed around a Graphite & Ember interface with single-color icons and IBM Plex typography, Flint combines the responsiveness of a lightweight native editor with Open VSX extensions, a native Rust LSP client, and a no-Electron Node.js sidecar extension host.

> **Download Windows 64-bit Installer:** Grab `Flint-x64-setup.exe` (`v0.2.0`) from the [Releases](https://github.com/zypherianastrid/NotepadPeak/releases) page.

---

## What's New in v0.2.0

- **Graphite & Ember UI Redesign**: Rebuilt layout with a 48px Activity Rail, Quick Open header trigger (`Ctrl+P`), monochrome Lucide icons, IBM Plex Sans/Mono typography, and refreshed Welcome onboarding.
- **Open VSX Extension Store & Visual Previews**: Browse live Open VSX extensions alongside sandboxed Web Worker plugins. Every entry shows a category icon, capability summary, interactive vector preview screenshot, and an aligned 36px search bar + runtime scope filter (`All`, `.vsix`, `Worker`, `Sidecar`).
- **VS Code `.vsix` Engine (Zero Electron)**: Supports JSONC + UTF-8 BOM parsing, `"include"` theme inheritance, `package.nls.json` localization strings, semantic token colors, multi-variant Light/Dark theme packs, and language-alias snippet expansion.
- **Native Rust Language Server (LSP) Client**: Auto-detects `rust-analyzer`, `typescript-language-server`, `pyright-langserver`/`pylsp`, `gopls`, and `clangd`, surfacing live CodeMirror diagnostics (`@codemirror/lint`), hover docs, completions, Go to Definition (`F12`), StatusBar counters, and a **Problems** dock tab.
- **Node.js Sidecar VS Code Extension Host**: Runs real `.vsix` JavaScript extensions via a lightweight `require('vscode')` compatibility shim (`ext_host_shim.cjs`) and sandboxed Webview modals without bundling Electron.

---

## Features

### Editor & Multi-Tab Workflow
- **CodeMirror 6 Engine**: Smooth editing with syntax highlighting across 20+ languages (TypeScript, JavaScript, Rust, Python, Go, C/C++, HTML, CSS, JSON, Markdown, SQL, Shell, PowerShell, and more).
- **Emmet & Snippets**: Built-in Emmet expansion plus installed VS Code `.vsix` TextMate snippets matched by language alias.
- **Diagnostics & Intelligence**: Native Rust LSP integration (`hover`, completions, Go to Definition, live diagnostics) paired with a docked **Problems** panel.
- **Minimap & Visual Guides**: Optional code minimap, indentation markers, whitespace visualization, word wrap, and symbol breadcrumbs.
- **Tab Management & Split View**: Drag-and-drop tab reordering, tab pinning, dirty-state indicators, save confirmation dialogs, and split editor groups (`Group 1` / `Group 2`).
- **Text & Code Utilities**: Case conversion, line sorting, JSON formatting, hash generation, and HTML export.

### Extensions & Plugin Ecosystem
- **Extension Store (`Ctrl+Shift+X`)**: Searches Open VSX online or offline cache, with `.vsix` theme/snippet extraction, multi-variant theme selectors, manifest inspector, and Zod-validated Web Worker plugins.
- **VS Code Sidecar Host**: Start/stop Node sidecar directly from **Settings → Plugins**, run extension commands, and view sandboxed Webviews.

### Fast Search & Replace (Ripgrep)
- **Workspace-Wide Streaming Search**: Powered by Rust and Ripgrep for near-instant search and replace across large repositories, with configurable exclude globs.
- **Floating In-Editor Find Widget**: Supports Regular Expressions, Match Case, Whole Word, Extended Escapes (`\n`, `\t`), Multiline search, and Preserve Case replacement.

### Files, Encodings & Binary Inspection
- **Multi-Encoding Support**: Auto-detects and converts between `UTF-8`, `UTF-8 with BOM`, `UTF-16 LE`, `UTF-16 BE`, `Windows-1252`, `ISO-8859-1`, `Shift_JIS`, `GBK`, and `Windows-1251`, plus line ending switching (`LF`, `CRLF`, `CR`).
- **Huge File & Hex Viewer**: Chunked read-only mode for huge files and a built-in **Hex Viewer** with offset, hex byte grid, and ASCII columns for binary files.
- **Hot Exit & Session Restore**: Automatically preserves open buffers and workspace state across restarts.

### Workspace, Diff & Integrated Tools
- **Virtualized File Explorer**: Fast directory tree with live file filtering (`Ctrl+P`), open-buffers list, and OS file-watcher synchronization.
- **Diff Viewer**: Compare files or unsaved changes in **Side-by-Side** or **Inline** diff modes.
- **Integrated PTY Terminal**: WebGL-accelerated `xterm.js` terminal backed by Rust `portable-pty` (`powershell.exe` or custom shell profile).
- **Markdown Live Preview**: Side-by-side GitHub Flavored Markdown (GFM) preview with task lists, tables, and syntax-highlighted code blocks.

---

## Screenshots

### Workspace Editor & Welcome Onboarding
| Editor Workspace (Dark) | Welcome Onboarding |
| :---: | :---: |
| ![Editor Dark](docs/screenshots/editor-dark.png) | ![Welcome Onboarding](docs/screenshots/welcome-onboarding.png) |

### Open VSX Extension Store & Visual Previews
| Extension Store (Dark) | Extension Store (Light) |
| :---: | :---: |
| ![Extension Store Dark](docs/screenshots/extension-store-dark.png) | ![Extension Store Light](docs/screenshots/extension-store-light.png) |

| Extension Detail & Preview | Settings (Plugins, LSP & About v0.2.0) |
| :---: | :---: |
| ![Extension Detail](docs/screenshots/extension-detail.png) | ![Settings Dark](docs/screenshots/settings-dark.png) |

### Command Palette, Diff, Terminal & Hex Viewer
| Command Palette (`Ctrl+Shift+P`) | Side-by-Side Diff Viewer |
| :---: | :---: |
| ![Command Palette](docs/screenshots/command-palette.png) | ![Diff Side by Side](docs/screenshots/diff-side-by-side.png) |

| Integrated PTY Terminal | Markdown Live Preview |
| :---: | :---: |
| ![Integrated Terminal](docs/screenshots/terminal.png) | ![Markdown Preview](docs/screenshots/markdown-preview.png) |

| Hex Viewer (Binary Inspection) | Split Editor View |
| :---: | :---: |
| ![Hex Viewer](docs/screenshots/hex-viewer.png) | ![Split View](docs/screenshots/split-view.png) |

---

## Architecture & Tech Stack

```text
Flint/
├── docs/screenshots/       # Documentation screenshots
├── src/
│   ├── app/                # Application shell and root entry
│   ├── ui/                 # Custom Graphite design-system components (React Aria + Motion)
│   ├── themes/             # Graphite Dark, Light, AMOLED + VS Code .vsix theme override runtime
│   ├── core/               # Command registry, keybindings, i18n (en/id), plugin host, typed IPC
│   ├── features/           # Editor, extensions, settings, search, diff, preview, hex, shell, terminal
│   └── stores/             # Zustand slices (editor, extension, extHost, lsp, search, settings)
└── src-tauri/
    └── src/
        ├── commands/       # Tauri IPC commands (fs, search, encoding, lsp, extensions, ext_host, terminal)
        ├── services/       # Rust services (ripgrep engine, file watcher, PTY, session)
        ├── resources/      # Node.js VS Code API shim (ext_host_shim.cjs)
        ├── state.rs        # Thread-safe application state
        ├── error.rs        # Serializable AppError
        └── lib.rs          # App builder, plugins, tracing, tauri-specta bindings
```

| Concern | Technology |
| --- | --- |
| Desktop Shell & Backend | Tauri v2, Rust, `tauri-specta` |
| Frontend UI | React 18, TypeScript, Vite |
| Code Editor, Lint & Diff | CodeMirror 6, `@codemirror/lint`, `@codemirror/merge`, Emmet |
| Extensions & Language Intelligence | Open VSX Registry, `.vsix` parser, Native Rust LSP, Node.js Sidecar (`require('vscode')` shim) |
| Accessibility & Primitives | `react-aria`, `react-stately`, `@radix-ui/react-context-menu`, `@floating-ui/react` |
| Motion & Layout | `motion`, `react-resizable-panels`, `@tanstack/react-virtual`, `@dnd-kit` |
| Search & Terminal | Ripgrep (Rust), `@xterm/xterm` + WebGL addon, `portable-pty` |
| State, i18n & Validation | Zustand + Immer, `i18next`, `zod` |

---

## Development & Build

### Prerequisites
- **Node.js 20+** and **pnpm**
- **Rust toolchain** (`rustup`, `cargo`)
- **Tauri v2 system prerequisites** (WebView2 on Windows, `webkit2gtk` on Linux, Xcode CLT on macOS)

### Commands
```bash
# Install dependencies
pnpm install

# Typecheck & run unit tests
pnpm typecheck
pnpm test
cargo test --manifest-path src-tauri/Cargo.toml --lib

# Run in development mode
pnpm tauri dev

# Build production Windows 64-bit NSIS installer (outputs to dist-installer/Flint-x64-setup.exe)
.\build-installer-x64.bat
```
