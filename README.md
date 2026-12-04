<div align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="NotepadPeak Logo" width="112" height="112" />
  <h1>NotepadPeak</h1>
  <p><strong>Fast, calm, minimalist desktop text and code editor</strong></p>

  <p>
    <a href="README.md">English</a> | <a href="README.id.md">Bahasa Indonesia</a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Tauri-v2-24C8D8?style=flat-square&logo=tauri&logoColor=white" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 18" />
    <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Rust-Backend-DEA584?style=flat-square&logo=rust&logoColor=black" alt="Rust" />
    <img src="https://img.shields.io/badge/CodeMirror-6-D30707?style=flat-square&logo=codemirror&logoColor=white" alt="CodeMirror 6" />
    <img src="https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/Zustand-Immer-443E38?style=flat-square" alt="Zustand + Immer" />
    <img src="https://img.shields.io/badge/xterm.js-PTY-000000?style=flat-square" alt="xterm.js" />
    <img src="https://img.shields.io/badge/Ripgrep-Search-333333?style=flat-square" alt="Ripgrep" />
    <a href="https://github.com/zypherianastrid/NotepadPeak/releases"><img src="https://img.shields.io/badge/Windows-x64%20Installer-0078D6?style=flat-square&logo=windows&logoColor=white" alt="Windows x64" /></a>
  </p>
</div>

**NotepadPeak** is a modern, minimalist, production-grade desktop text and code editor built with **Tauri v2**, **React 18**, **TypeScript**, **CodeMirror 6**, and **Rust**. Designed for speed, clarity, and low memory overhead, it combines the responsiveness of a lightweight native text editor with developer-grade tools.

> **Download Windows 64-bit Installer:** Grab `NotepadPeak-x64-setup.exe` from the [Releases](https://github.com/zypherianastrid/NotepadPeak/releases) page.

---

## Features

### Editor & Multi-Tab Workflow
- **CodeMirror 6 Engine**: Smooth editing with syntax highlighting across 20+ languages (TypeScript, JavaScript, Rust, Python, Go, C/C++, HTML, CSS, JSON, Markdown, SQL, Shell, PowerShell, and more).
- **Emmet Abbreviations**: Built-in Emmet expansion across HTML, CSS, SCSS, JSX/TSX, Vue, PHP, and Markdown.
- **Minimap & Visual Guides**: Optional code minimap, indentation markers, whitespace visualization, word wrap, and symbol breadcrumbs.
- **Tab Management**: Drag-and-drop tab reordering, tab pinning, dirty-state indicators, unsaved-changes confirmation modal, and split editor groups (`Group 1` / `Group 2`).
- **Text & Code Utilities**: Case conversion, line sorting, JSON formatting, hash generation, and HTML export.

### Fast Search & Replace (Ripgrep)
- **Workspace-Wide Streaming Search**: Powered by Rust and Ripgrep for near-instant search and replace across large repositories, with configurable exclude globs.
- **Floating In-Editor Find Widget**: Supports Regular Expressions, Match Case, Whole Word, Extended Escapes (`\n`, `\t`), Multiline search, and Preserve Case replacement.

### Files, Encodings & Binary Inspection
- **Multi-Encoding Support**: Auto-detects and converts between `UTF-8`, `UTF-8 with BOM`, `UTF-16 LE`, `UTF-16 BE`, `Windows-1252`, `ISO-8859-1`, `Shift_JIS`, `GBK`, and `Windows-1251`, plus line ending switching (`LF`, `CRLF`, `CR`).
- **Huge File & Hex Viewer**: Chunked read-only mode for huge files (configurable threshold in MB) and a built-in **Hex Viewer** with offset, hex byte grid, and ASCII columns for binary files.
- **Hot Exit & Session Restore**: Automatically preserves open buffers and workspace state across restarts.

### Workspace, Diff & Integrated Tools
- **Virtualized File Explorer**: Fast directory tree with live file filtering (`Ctrl+P`), open-buffers list, and OS file-watcher synchronization.
- **Diff Viewer**: Compare files or unsaved changes in **Side-by-Side** or **Inline** diff modes.
- **Integrated PTY Terminal**: WebGL-accelerated `xterm.js` terminal backed by Rust `portable-pty` (`powershell.exe` or custom shell profile).
- **Markdown Live Preview**: Side-by-side GitHub Flavored Markdown (GFM) preview with task lists, tables, and syntax-highlighted code blocks.

### Customization, Accessibility & Plugins
- **Command Palette & Keybindings**: `cmdk`-powered Command Palette (`Ctrl+Shift+P`), interactive shortcut recorder with conflict detection, and `settings.json` / `keybindings.json` editing validated with Zod.
- **Themes & Bilingual UI**: Instant switching between **Dark**, **Light**, and **AMOLED** themes, 4 accent color swatches, configurable animation speed / reduced motion, and built-in **English** & **Bahasa Indonesia** interface.
- **Sandboxed Plugin System**: Web Worker–isolated plugins with Zod-validated manifests.

---

## Screenshots

### Main Editor & Workspace Explorer
| Code Editor (Dark Theme) | Workspace Explorer & Open Buffers |
| :---: | :---: |
| ![Editor Dark](docs/screenshots/editor-dark.png) | ![Workspace Explorer](docs/screenshots/workspace-explorer.png) |

### Search & Command Palette
| Ripgrep Search Results | Command Palette (`Ctrl+Shift+P`) |
| :---: | :---: |
| ![Search Results](docs/screenshots/search-results.png) | ![Command Palette](docs/screenshots/command-palette.png) |

### Split View & Side-by-Side Diff
| Split Editor View | Side-by-Side Diff Viewer |
| :---: | :---: |
| ![Split View](docs/screenshots/split-view.png) | ![Diff Side by Side](docs/screenshots/diff-side-by-side.png) |

### Integrated Terminal, Markdown Preview & Hex Viewer
| Integrated PTY Terminal | Markdown Live Preview |
| :---: | :---: |
| ![Integrated Terminal](docs/screenshots/terminal.png) | ![Markdown Preview](docs/screenshots/markdown-preview.png) |

| Hex Viewer (Binary Inspection) | |
| :---: | :---: |
| ![Hex Viewer](docs/screenshots/hex-viewer.png) | |

### Themes & Bilingual Interface
| Light Theme | AMOLED Black Theme |
| :---: | :---: |
| ![Light Theme](docs/screenshots/settings-light.png) | ![AMOLED Theme](docs/screenshots/settings-amoled.png) |

| Bahasa Indonesia UI | |
| :---: | :---: |
| ![Indonesian UI](docs/screenshots/settings-indonesian.png) | |

---

## Architecture & Tech Stack

```text
NotepadPeak/
├── docs/screenshots/ # Documentation screenshots
├── src/
│   ├── app/          # Application shell and root entry
│   ├── ui/           # Custom accessible design-system components (React Aria + Motion)
│   ├── themes/       # Dark, Light, and AMOLED themes + runtime accent switcher
│   ├── core/         # Command registry, keybindings, i18n (en/id), plugin host, typed IPC
│   ├── features/     # Editor, tabs, search, diff, preview, hex, settings, shell, terminal
│   └── stores/       # Zustand state slices with Immer
└── src-tauri/
    └── src/
        ├── commands/ # Tauri IPC commands (fs, search, encoding, hash, watcher, terminal, git)
        ├── services/ # Rust services (ripgrep engine, file watcher, PTY, session)
        ├── state.rs  # Thread-safe application state
        ├── error.rs  # Serializable AppError
        └── lib.rs    # App builder, plugins, tracing, tauri-specta bindings
```

| Concern | Technology |
| --- | --- |
| Desktop Shell & Backend | Tauri v2, Rust, `tauri-specta` |
| Frontend UI | React 18, TypeScript, Vite |
| Code Editor & Diff | CodeMirror 6, `@codemirror/merge`, Emmet |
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

# Run in development mode
pnpm tauri dev

# Build production installer / binary
pnpm tauri build
```
