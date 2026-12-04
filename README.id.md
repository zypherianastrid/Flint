<div align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="Logo NotepadPeak" width="112" height="112" />
  <h1>NotepadPeak</h1>
  <p><strong>Editor teks dan kode desktop yang cepat, tenang, dan minimalis</strong></p>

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

**NotepadPeak** adalah editor teks dan kode desktop modern yang minimalis dan siap produksi, dibangun dengan **Tauri v2**, **React 18**, **TypeScript**, **CodeMirror 6**, dan **Rust**. Dirancang untuk kecepatan, kenyamanan visual, dan penggunaan memori yang rendah, NotepadPeak menggabungkan responsivitas editor teks native yang ringan dengan fitur lengkap untuk developer.

> **Unduh Installer Windows 64-bit:** Ambil `NotepadPeak-x64-setup.exe` di halaman [Releases](https://github.com/zypherianastrid/NotepadPeak/releases).

---

## Fitur Utama

### Editor & Alur Kerja Multi-Tab
- **Mesin CodeMirror 6**: Pengeditan mulus dengan pewarnaan sintaks untuk 20+ bahasa (TypeScript, JavaScript, Rust, Python, Go, C/C++, HTML, CSS, JSON, Markdown, SQL, Shell, PowerShell, dan lainnya).
- **Singkatan Emmet**: Ekspansi Emmet bawaan untuk HTML, CSS, SCSS, JSX/TSX, Vue, PHP, dan Markdown.
- **Minimap & Panduan Visual**: Minimap kode opsional, penanda indentasi, visualisasi spasi/whitespace, *word wrap*, dan *breadcrumb* simbol.
- **Manajemen Tab**: Pengaturan ulang tab secara *drag-and-drop*, pin tab, indikator perubahan belum tersimpan (*dirty state*), dialog konfirmasi sebelum menutup perubahan, serta tampilan editor terpisah (*Split View* `Group 1` / `Group 2`).
- **Utilitas Teks & Kode**: Konversi huruf (*case*), pengurutan baris, pemformatan JSON, pembuatan *hash*, dan ekspor ke HTML.

### Pencarian & Penggantian Cepat (Ripgrep)
- **Pencarian Streaming Seluruh Workspace**: Ditenagai oleh Rust dan Ripgrep untuk pencarian serta penggantian lintas berkas secara instan, lengkap dengan filter pengecualian (*exclude globs*).
- **Widget Cari Mengambang di Editor**: Mendukung *Regular Expression* (Regex), *Match Case*, *Whole Word*, *Extended Escapes* (`\n`, `\t`), pencarian multi-baris (*Multiline*), dan penggantian *Preserve Case*.

### Berkas, Pengodean & Inspeksi Biner
- **Dukungan Multi-Pengodean (Encoding)**: Deteksi otomatis dan konversi antar `UTF-8`, `UTF-8 with BOM`, `UTF-16 LE`, `UTF-16 BE`, `Windows-1252`, `ISO-8859-1`, `Shift_JIS`, `GBK`, dan `Windows-1251`, serta pergantian *line ending* (`LF`, `CRLF`, `CR`).
- **Berkas Besar & Hex Viewer**: Mode baca-saja (*read-only*) bertahap untuk berkas berukuran sangat besar (ambang batas MB dapat diatur) dan **Hex Viewer** bawaan dengan kolom offset, byte heksadesimal, dan ASCII untuk berkas biner.
- **Hot Exit & Pemulihan Sesi**: Menyimpan buffer terbuka dan status workspace secara otomatis saat aplikasi ditutup dan dibuka kembali.

### Workspace, Diff & Alat Terintegrasi
- **File Explorer Tervirtualisasi**: Pohon direktori cepat dengan filter berkas instan (`Ctrl+P`), daftar *Open Buffers*, dan sinkronisasi *file watcher* OS.
- **Diff Viewer**: Bandingkan berkas atau perubahan yang belum disimpan dalam mode **Berdampingan (Side-by-Side)** atau **Sebaris (Inline)**.
- **Terminal PTY Terintegrasi**: Terminal `xterm.js` berakselerasi WebGL yang terhubung ke Rust `portable-pty` (`powershell.exe` atau profil shell kustom).
- **Pratinjau Langsung Markdown**: Pratinjau *GitHub Flavored Markdown* (GFM) berdampingan lengkap dengan *task list*, tabel, dan blok kode berwarna.

### Kustomisasi, Aksesibilitas & Plugin
- **Command Palette & Pintasan Keyboard**: Command Palette berbasis `cmdk` (`Ctrl+Shift+P`), perekam pintasan interaktif dengan deteksi konflik, serta pengeditan `settings.json` dan `keybindings.json` yang divalidasi dengan Zod.
- **Tema & Antarmuka Dwibahasa**: Pergantian instan antara tema **Gelap (Dark)**, **Terang (Light)**, dan **AMOLED**, 4 pilihan warna aksen, pengaturan kecepatan animasi / kurangi animasi, serta antarmuka bawaan **Bahasa Inggris** & **Bahasa Indonesia**.
- **Sistem Plugin Terisolasi (Sandboxed)**: Plugin berjalan terisolasi di Web Worker dengan validasi manifest Zod.

---

## Tangkapan Layar (Screenshots)

### Editor Utama & Penjelajah Workspace
| Editor Kode (Tema Gelap) | Penjelajah Workspace & Buffer Terbuka |
| :---: | :---: |
| ![Editor Dark](docs/screenshots/editor-dark.png) | ![Workspace Explorer](docs/screenshots/workspace-explorer.png) |

### Pencarian & Command Palette
| Hasil Pencarian Ripgrep | Command Palette (`Ctrl+Shift+P`) |
| :---: | :---: |
| ![Search Results](docs/screenshots/search-results.png) | ![Command Palette](docs/screenshots/command-palette.png) |

### Tampilan Terpisah & Diff Berdampingan
| Split Editor View | Side-by-Side Diff Viewer |
| :---: | :---: |
| ![Split View](docs/screenshots/split-view.png) | ![Diff Side by Side](docs/screenshots/diff-side-by-side.png) |

### Terminal Terintegrasi, Pratinjau Markdown & Hex Viewer
| Terminal PTY Terintegrasi | Pratinjau Langsung Markdown |
| :---: | :---: |
| ![Integrated Terminal](docs/screenshots/terminal.png) | ![Markdown Preview](docs/screenshots/markdown-preview.png) |

| Hex Viewer (Inspeksi Biner) | |
| :---: | :---: |
| ![Hex Viewer](docs/screenshots/hex-viewer.png) | |

### Tema & Antarmuka Dwibahasa
| Tema Terang (Light) | Tema AMOLED Hitam |
| :---: | :---: |
| ![Light Theme](docs/screenshots/settings-light.png) | ![AMOLED Theme](docs/screenshots/settings-amoled.png) |

| Antarmuka Bahasa Indonesia | |
| :---: | :---: |
| ![Indonesian UI](docs/screenshots/settings-indonesian.png) | |

---

## Arsitektur & Teknologi

```text
NotepadPeak/
├── docs/screenshots/ # Tangkapan layar dokumentasi
├── src/
│   ├── app/          # Shell aplikasi dan entry utama
│   ├── ui/           # Pustaka komponen desain kustom yang aksesibel (React Aria + Motion)
│   ├── themes/       # Tema Dark, Light, AMOLED + pengubah aksen runtime
│   ├── core/         # Registri perintah, pintasan keyboard, i18n (en/id), host plugin, IPC
│   ├── features/     # Editor, tab, pencarian, diff, pratinjau, hex, pengaturan, shell, terminal
│   └── stores/       # State slice Zustand dengan Immer
└── src-tauri/
    └── src/
        ├── commands/ # Perintah IPC Tauri (fs, search, encoding, hash, watcher, terminal, git)
        ├── services/ # Layanan Rust (mesin ripgrep, file watcher, PTY, sesi)
        ├── state.rs  # State aplikasi thread-safe
        ├── error.rs  # AppError yang dapat diserialisasi
        └── lib.rs    # App builder, plugin, tracing, binding tauri-specta
```

| Komponen | Teknologi |
| --- | --- |
| Shell Desktop & Backend | Tauri v2, Rust, `tauri-specta` |
| Antarmuka Frontend | React 18, TypeScript, Vite |
| Editor Kode & Diff | CodeMirror 6, `@codemirror/merge`, Emmet |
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

# Jalankan mode pengembangan
pnpm tauri dev

# Bangun installer / binary produksi
pnpm tauri build
```
