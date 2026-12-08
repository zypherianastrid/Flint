<div align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="Logo Flint" width="112" height="112" />
  <h1>Flint</h1>
  <p><strong>Editor teks dan kode desktop yang cepat, tenang, dan minimalis</strong></p>

  <p>
    <a href="README.md">English</a> | <a href="README.id.md">Bahasa Indonesia</a>
  </p>

  <p>
    <a href="https://github.com/zypherianastrid/NotepadPeak/releases"><img src="https://img.shields.io/badge/Version-v0.2.0-D97706?style=flat-square" alt="Versi v0.2.0" /></a>
    <img src="https://img.shields.io/badge/Tauri-v2-24C8D8?style=flat-square&logo=tauri&logoColor=white" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 18" />
    <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Rust-Backend-DEA584?style=flat-square&logo=rust&logoColor=black" alt="Rust" />
    <img src="https://img.shields.io/badge/CodeMirror-6-D30707?style=flat-square&logo=codemirror&logoColor=white" alt="CodeMirror 6" />
    <img src="https://img.shields.io/badge/Open%20VSX-Extensions-A855F7?style=flat-square" alt="Ekstensi Open VSX" />
    <img src="https://img.shields.io/badge/LSP-JSON--RPC-16A34A?style=flat-square" alt="Native LSP" />
    <img src="https://img.shields.io/badge/Ripgrep-Search-333333?style=flat-square" alt="Ripgrep" />
    <a href="https://github.com/zypherianastrid/NotepadPeak/releases"><img src="https://img.shields.io/badge/Windows-x64%20Installer-0078D6?style=flat-square&logo=windows&logoColor=white" alt="Windows x64" /></a>
  </p>
</div>

**Flint** (`v0.2.0`, sebelumnya *NotepadPeak*) adalah editor teks dan kode desktop modern yang minimalis dan siap produksi, dibangun dengan **Tauri v2**, **React 18**, **TypeScript**, **CodeMirror 6**, dan **Rust**. Mengusung desain Graphite & Ember dengan ikon satu-warna dan tipografi IBM Plex, Flint menggabungkan responsivitas editor native yang ringan dengan dukungan ekstensi Open VSX, klien LSP Rust native, serta host ekstensi Node.js sidecar tanpa Electron.

> **Unduh Installer Windows 64-bit:** Ambil `Flint-x64-setup.exe` (`v0.2.0`) di halaman [Releases](https://github.com/zypherianastrid/NotepadPeak/releases).

---

## Yang Baru di v0.2.0

- **Redesign UI Graphite & Ember**: Tata letak baru dengan Activity Rail 48px, pemicu Quick Open di header (`Ctrl+P`), ikon Lucide satu-warna (`currentColor`), font IBM Plex Sans/Mono, dan halaman Welcome baru.
- **Open VSX Extension Store & Pratinjau Visual**: Jelajahi katalog langsung Open VSX beserta plugin Web Worker sandbox. Setiap ekstensi dilengkapi ikon kategori, penjelasan fungsi, screenshot pratinjau visual interaktif, search bar `36px` hasil redesign `/unslop`, dan filter chip runtime (`All`, `.vsix`, `Worker`, `Sidecar`).
- **Mesin `.vsix` VS Code (Tanpa Electron)**: Mendukung JSONC + UTF-8 BOM, pewarisan tema `"include"`, terjemahan `package.nls.json`, *semantic token colors*, paket tema multi-varian Light/Dark, serta pencocokan alias snippet.
- **Klien Language Server (LSP) Rust Native**: Mendeteksi otomatis `rust-analyzer`, `typescript-language-server`, `pyright-langserver`/`pylsp`, `gopls`, dan `clangd`, lengkap dengan diagnostik CodeMirror (`@codemirror/lint`), *hover docs*, *autocomplete*, *Go to Definition* (`F12`), indikator StatusBar, dan tab dock **Problems**.
- **VS Code Extension Host Node.js Sidecar**: Menjalankan ekstensi `.vsix` berbasis JS melalui shim `require('vscode')` ringan (`ext_host_shim.cjs`) serta modal Webview terisolasi tanpa membundel Electron.

---

## Fitur Utama

### Editor & Alur Kerja Multi-Tab
- **Mesin CodeMirror 6**: Pengeditan mulus dengan pewarnaan sintaks untuk 20+ bahasa (TypeScript, JavaScript, Rust, Python, Go, C/C++, HTML, CSS, JSON, Markdown, SQL, Shell, PowerShell, dan lainnya).
- **Emmet & Snippet**: Ekspansi Emmet bawaan sekaligus dukungan snippet TextMate dari ekstensi `.vsix`.
- **Diagnostik & IntelliSense**: Integrasi LSP Rust native dengan panel **Problems** di dock bawah.
- **Minimap & Panduan Visual**: Minimap kode opsional, penanda indentasi, visualisasi spasi/whitespace, *word wrap*, dan *breadcrumb* simbol.
- **Manajemen Tab & Split View**: Urutkan tab dengan *drag-and-drop*, pin tab, indikator perubahan belum tersimpan, dialog konfirmasi simpan, dan split editor (`Group 1` / `Group 2`).
- **Utilitas Teks & Kode**: Konversi huruf (*case*), pengurutan baris, pemformatan JSON, pembuatan *hash*, dan ekspor ke HTML.

### Ekstensi & Ekosistem Plugin
- **Extension Store (`Ctrl+Shift+X`)**: Pencarian registri Open VSX online maupun cache offline, ekstraksi tema/snippet `.vsix`, pemilih varian tema, inspektor manifest, dan plugin Web Worker tervalidasi Zod.
- **Host Sidecar VS Code**: Kontrol Start/Stop sidecar Node langsung di **Settings → Plugins**, eksekusi perintah ekstensi, dan pratinjau Webview terisolasi.

### Pencarian & Penggantian Cepat (Ripgrep)
- **Pencarian Streaming Seluruh Workspace**: Ditenagai oleh Rust dan Ripgrep untuk pencarian serta penggantian lintas berkas secara instan dengan filter pengecualian (*exclude globs*).
- **Widget Cari Mengambang di Editor**: Mendukung *Regular Expression* (Regex), *Match Case*, *Whole Word*, *Extended Escapes* (`\n`, `\t`), pencarian multi-baris, dan *Preserve Case*.

### Berkas, Pengodean & Inspeksi Biner
- **Dukungan Multi-Pengodean (Encoding)**: Deteksi otomatis dan konversi antar `UTF-8`, `UTF-8 with BOM`, `UTF-16 LE`, `UTF-16 BE`, `Windows-1252`, `ISO-8859-1`, `Shift_JIS`, `GBK`, dan `Windows-1251`, serta pergantian *line ending* (`LF`, `CRLF`, `CR`).
- **Berkas Besar & Hex Viewer**: Mode baca-saja bertahap untuk berkas raksasa dan **Hex Viewer** bawaan dengan kolom offset, byte heksadesimal, dan ASCII.
- **Hot Exit & Pemulihan Sesi**: Menyimpan buffer terbuka dan status workspace secara otomatis antar sesi.

### Workspace, Diff & Alat Terintegrasi
- **File Explorer Tervirtualisasi**: Pohon direktori cepat dengan filter instan (`Ctrl+P`), daftar *Open Buffers*, dan sinkronisasi *file watcher* OS.
- **Diff Viewer**: Bandingkan berkas atau perubahan yang belum disimpan dalam mode **Berdampingan (Side-by-Side)** atau **Sebaris (Inline)**.
- **Terminal PTY Terintegrasi**: Terminal `xterm.js` berakselerasi WebGL yang terhubung ke Rust `portable-pty` (`powershell.exe` atau profil shell kustom).
- **Pratinjau Langsung Markdown**: Pratinjau GFM berdampingan lengkap dengan *task list*, tabel, dan blok kode berwarna.

---

## Tangkapan Layar (Screenshots)

### Editor Workspace & Welcome Onboarding
| Editor Workspace (Dark) | Welcome Onboarding |
| :---: | :---: |
| ![Editor Dark](docs/screenshots/editor-dark.png) | ![Welcome Onboarding](docs/screenshots/welcome-onboarding.png) |

### Open VSX Extension Store & Pratinjau Visual
| Extension Store (Dark) | Extension Store (Light) |
| :---: | :---: |
| ![Extension Store Dark](docs/screenshots/extension-store-dark.png) | ![Extension Store Light](docs/screenshots/extension-store-light.png) |

| Detail & Pratinjau Ekstensi | Pengaturan (Plugins, LSP & About v0.2.0) |
| :---: | :---: |
| ![Extension Detail](docs/screenshots/extension-detail.png) | ![Settings Dark](docs/screenshots/settings-dark.png) |

### Command Palette, Diff, Terminal & Hex Viewer
| Command Palette (`Ctrl+Shift+P`) | Side-by-Side Diff Viewer |
| :---: | :---: |
| ![Command Palette](docs/screenshots/command-palette.png) | ![Diff Side by Side](docs/screenshots/diff-side-by-side.png) |

| Terminal PTY Terintegrasi | Pratinjau Langsung Markdown |
| :---: | :---: |
| ![Integrated Terminal](docs/screenshots/terminal.png) | ![Markdown Preview](docs/screenshots/markdown-preview.png) |

| Hex Viewer (Inspeksi Biner) | Split Editor View |
| :---: | :---: |
| ![Hex Viewer](docs/screenshots/hex-viewer.png) | ![Split View](docs/screenshots/split-view.png) |

---

## Arsitektur & Teknologi

```text
Flint/
├── docs/screenshots/       # Tangkapan layar dokumentasi
├── src/
│   ├── app/                # Shell aplikasi dan entry utama
│   ├── ui/                 # Pustaka komponen Graphite yang aksesibel (React Aria + Motion)
│   ├── themes/             # Tema Dark, Light, AMOLED + runtime override tema .vsix
│   ├── core/               # Registri perintah, pintasan keyboard, i18n (en/id), host plugin, IPC
│   ├── features/           # Editor, ekstensi, pengaturan, pencarian, diff, pratinjau, hex, shell, terminal
│   └── stores/             # State slice Zustand (editor, extension, extHost, lsp, search, settings)
└── src-tauri/
    └── src/
        ├── commands/       # Perintah IPC Tauri (fs, search, encoding, lsp, extensions, ext_host, terminal)
        ├── services/       # Layanan Rust (mesin ripgrep, file watcher, PTY, sesi)
        ├── resources/      # Shim API VS Code berbasis Node.js (ext_host_shim.cjs)
        ├── state.rs        # State aplikasi thread-safe
        ├── error.rs        # AppError yang dapat diserialisasi
        └── lib.rs          # App builder, plugin, tracing, binding tauri-specta
```

| Komponen | Teknologi |
| --- | --- |
| Shell Desktop & Backend | Tauri v2, Rust, `tauri-specta` |
| Antarmuka Frontend | React 18, TypeScript, Vite |
| Editor Kode, Lint & Diff | CodeMirror 6, `@codemirror/lint`, `@codemirror/merge`, Emmet |
| Ekstensi & Kecerdasan Kode | Open VSX Registry, parser `.vsix`, LSP Rust Native, Sidecar Node.js (`require('vscode')`) |
| Aksesibilitas & Primitif UI | `react-aria`, `react-stately`, `@radix-ui/react-context-menu`, `@floating-ui/react` |
| Animasi & Tata Letak | `motion`, `react-resizable-panels`, `@tanstack/react-virtual`, `@dnd-kit` |
| Pencarian & Terminal | Ripgrep (Rust), `@xterm/xterm` + WebGL addon, `portable-pty` |
| State, i18n & Validasi | Zustand + Immer, `i18next`, `zod` |

---

## Pengembangan & Build

### Prasyarat
- **Node.js 20+** dan **pnpm**
- **Toolchain Rust** (`rustup`, `cargo`)
- **Prasyarat sistem Tauri v2** (WebView2 di Windows, `webkit2gtk` di Linux, Xcode CLT di macOS)

### Perintah
```bash
# Pasang dependensi
pnpm install

# Cek tipe & jalankan unit test
pnpm typecheck
pnpm test
cargo test --manifest-path src-tauri/Cargo.toml --lib

# Jalankan mode pengembangan
pnpm tauri dev

# Bangun installer Windows 64-bit produksi (output: dist-installer/Flint-x64-setup.exe)
.\build-installer-x64.bat
```
