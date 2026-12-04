# NotepadPeak QA Inventory & Test Scenarios

## 1. Inventaris Proyek (Fase 0)

### (a) Fitur yang Dijanjikan (README, UI, Rust & TS)
1. **Custom Window Shell & Titlebar**: Frameless window (`decorations: false`), drag region (`data-tauri-drag-region="deep"`), minimize, maximize/unmaximize, close (flushing session snapshot), single-instance CLI file forwarding (`app:open-paths` + `get_startup_paths`).
2. **Multi-Tab Management**: New tab, open file, save, save as, unsaved dirty indicator & confirmation modal, drag-and-drop reorder, pin/unpin, close, close others, close to right, close saved, middle-click close, tab overflow menu.
3. **CodeMirror 6 Editor**: Syntax highlighting (140+ languages via `@codemirror/language-data` + custom mappings), line numbers, active line highlight, fold gutter, bracket matching, close brackets, indentation markers, optional minimap, optional whitespace symbols, word wrap, zoom in/out/reset (`Ctrl+=`, `Ctrl+-`, `Ctrl+0`, `Ctrl+Wheel`), multi-cursor / selection stats, bookmarks (`Ctrl+F2` & gutter click), symbol breadcrumbs, Emmet expansion/wrap/mode/tag tools.
4. **File I/O, Encoding, EOL & Huge File Mode**: Auto-detect encoding (`UTF-8`, `UTF-8 BOM`, `UTF-16 LE/BE`, `Windows-1252`, `ISO-8859-1`, `Shift-JIS`, `GBK`, `Windows-1251`), EOL detection/conversion (`LF`, `CRLF`, `CR`), atomic temp-file save with fallback, huge file mmap read-only chunk viewer (`>= 500 MB` in Rust, chunk prev/next navigation), HTML export (`export_html_document`), auto-save on idle/blur when enabled.
5. **Text Tools, Line Operations & Hashing**: Sort ascending/descending/numeric, remove duplicate lines, remove empty lines, trim trailing whitespace, join/split lines, case conversions (UPPER, lower, camel, snake, kebab, Pascal), Base64/URL encode/decode, JSON pretty/minify, XML/HTML pretty, MD5/SHA-1/SHA-256 hash insertion, ISO timestamp insertion.
6. **In-Buffer Search & Replace (FindWidget)**: Find (`Ctrl+F`), Replace (`Ctrl+H`), match count (`X of Y` / `No results`), next/prev (`F3`/`Shift+F3`), Match case, Regex, Whole word, Extended escapes (`\n`, `\t`, `\x..`), Multiline, Mark all highlights, Preserve case, Search history, invalid regex error banner.
7. **Streaming Workspace Search & Replace in Files (Ripgrep Engine)**: `Ctrl+Shift+F` bottom panel (`Search Results`, `Find in Files`, `Output` tabs), scopes (`Current File`, `Open Tabs`, `Folder` with include/exclude globs & `.gitignore`), streaming progress & cancel (`search_cancel`), jump to hit (line/col), Replace in Files with confirmation modal.
8. **Command Palette & Quick Open**: `Ctrl+Shift+P` Command Palette with Fuse.js fuzzy ranking & recent commands; `Ctrl+P` Quick Open across open tabs, workspace files, and recent files.
9. **Settings & Keybindings Engine**: `settings.json` & `keybindings.json` persistence via Tauri config dir, Settings view (8 sections: Appearance, Editor, Keybindings, Files & Encoding, Search, Terminal, Plugins, About), live theme switching (Dark / Light / AMOLED), accent swatches, font size, animation speed / reduce animations, i18n (`en` / `id`), shortcut recorder with conflict badge, reset defaults, auto-close settings when switching tabs or running workspace actions.
10. **Workspace Explorer & File Watcher**: Virtualized `Tree` (Open Buffers + Workspace root), filter box, context menu (New File, New Folder, Rename, Delete to Trash, Open Folder), debounced recursive filesystem watcher (`workspace:changed`), Git branch detection (`get_git_branch`).
11. **Diff Viewer & Split View**: Side-by-side (`MergeView`) and inline (`unifiedMergeView`) diff comparing active file with saved state or comparing two tabs; horizontal/vertical split view (`Ctrl+\`), clone tab to split, switch secondary tab, close split.
12. **Undo History Panel**: Visual timeline of edits with timestamps and one-click restore.
13. **Integrated PTY Terminal**: `portable-pty` backend + `xterm.js` + `FitAddon` + `WebglAddon`, configurable shell profile & font size, resize sync, clean kill on close.
14. **Markdown Preview**: GFM + `rehype-highlight` live preview pane, sanitized URLs, zero-native task checkboxes.
15. **Hex Viewer**: Virtualized 16-byte-per-row hex + ASCII viewer reading bounded bytes from disk or buffer.
16. **Sandboxed Plugin System**: Zod-validated manifests running inside isolated Web Workers (network/storage APIs shadowed) with `Word Count & Reading Time` and `Line Reverser` built-in plugins.
17. **Session Restore (Hot Exit)**: Automatic debounced + unload save of tabs, dirty unsaved buffers, split layout, sidebar/toolbar visibility, workspace root, and recent files.
18. **Zero Native Form Elements & Accessibility**: Custom UI library (`src/ui/`) using zero `<button>`, `<input>`, `<select>`, `<textarea>`, `<dialog>`, `<details>`, `<datalist>`, `<option>`, `<progress>` (excluding third-party xterm internal `.xterm-helper-textarea` if applicable), full keyboard navigation, WAI-ARIA roles, `axe-core` compliance.

---

### (b) Semua Tauri Commands (`#[tauri::command]`)
Total **27** commands registered in `src-tauri/src/lib.rs`:
1. `get_app_info`
2. `get_startup_paths`
3. `read_file_text`
4. `read_huge_file_chunk`
5. `write_file_text`
6. `hash_text`
7. `export_html_document`
8. `search_start`
9. `search_cancel`
10. `replace_in_files`
11. `get_config_paths`
12. `read_config_file`
13. `write_config_file`
14. `list_directory_tree`
15. `create_fs_entry`
16. `rename_fs_entry`
17. `delete_fs_entry`
18. `get_git_branch`
19. `compute_diff_summary`
20. `watch_workspace_start`
21. `watch_workspace_stop`
22. `load_session_state`
23. `save_session_state`
24. `read_file_bytes`
25. `terminal_spawn`
26. `terminal_write`
27. `terminal_resize`
28. `terminal_kill`
*(Correction: 28 commands total!)*

---

### (c) Semua Rute / Halaman / Panel / Dialog UI
- **Main Shell (`AppShell`)**:
  - Custom Titlebar (`header`, MenuBar, centered document title, window controls)
  - Main Toolbar (collapsible, icon buttons + theme badge + accent popover)
  - Left Sidebar (`aside` Explorer: New File, Open Folder, Filter SearchField, Tree with context menu)
  - TabBar (`tablist` + overflow/actions popover + tab count badge)
  - BreadcrumbBar (path segments + symbol outline crumbs + Markdown Preview / Format JSON / Emmet pills)
  - Huge File Banner (when `isHugeFile === true`)
  - Main Workspace Area (switches between `WelcomeView`, `CodeMirrorEditor` single/split horizontal/vertical, `DiffViewer`, `HexViewer`, `MarkdownPreview` split, `UndoHistoryPanel` split, `SettingsView`)
  - Floating `FindWidget` (Find + collapsible Replace)
  - Bottom `SearchResultsPanel` (`Search Results`, `Find in Files`, `Output` tabs)
  - Bottom `TerminalPanel` (`xterm.js`)
  - `StatusBar` (branch, save state, size, cursor Ln/Col/selection, indent, Quick Actions menu, Encoding menu, EOL menu, Language menu, Zoom %)
- **Modals & Palettes**:
  - Command Palette (`Ctrl+Shift+P`)
  - Quick Open (`Ctrl+P`)
  - Emmet Wrap with Abbreviation Modal
  - Go to Line Modal (`Ctrl+G`)
  - Save Changes Confirmation Modal (closing dirty tab)
  - Filesystem Modal (New File / New Folder / Rename)
  - Confirm Replace in Files Modal
  - Settings Reset Confirmation Modal (in `SettingsView`)

---

### (d) Semua Shortcut & Menu
- **MenuBar**: `File`, `Edit`, `Search`, `View`, `Encoding`, `Language`, `Tools`, `Help` (all localized `en`/`id`).
- **Context Menus**: Editor context menu (Undo, Redo, Duplicate Line, Delete Line, Sort Asc, snake_case, Toggle Bookmark, Split Right, Compare with Saved) & Explorer context menu (New File, New Folder, Rename, Delete to Trash, Open Folder).
- **Default Keybindings (`COMMAND_REGISTRY`)**:
  - `Ctrl+N` (`file.new`), `Ctrl+O` (`file.open`), `Ctrl+S` (`file.save`), `Ctrl+Shift+S` (`file.saveAs`), `Ctrl+W` (`file.closeTab`)
  - `Ctrl+Z` (`edit.undo`), `Ctrl+Y` (`edit.redo`), `Ctrl+D` (`edit.duplicateLine`), `Ctrl+Shift+K` (`edit.deleteLine`), `Alt+ArrowUp` (`edit.moveLineUp`), `Alt+ArrowDown` (`edit.moveLineDown`)
  - `F9` (`line.sortAsc`), `Shift+F9` (`line.sortDesc`), `Ctrl+Alt+D` (`line.removeDuplicates`)
  - `Ctrl+F` (`search.find`), `Ctrl+H` (`search.replace`), `Ctrl+Shift+F` (`search.findInFiles`), `F3` (`search.findNext`), `Shift+F3` (`search.findPrev`)
  - `Ctrl+P` (`navigation.quickOpen`), `Ctrl+G` (`navigation.gotoLine`), `Ctrl+F2` (`navigation.toggleBookmark`)
  - `Ctrl+E` (`emmet.expand`), `Alt+E` (`emmet.enterMode`)
  - `Ctrl+Shift+P` (`view.commandPalette`), `Ctrl+B` (`view.toggleSidebar`), `Alt+Z` (`view.toggleWrap`)
  - `Ctrl+=` (`view.zoomIn`), `Ctrl+-` (`view.zoomOut`), `Ctrl+0` (`view.zoomReset`), `Ctrl+\` (`view.splitRight`)
  - ``Ctrl+` `` (`view.toggleTerminal`), `Ctrl+Shift+V` (`view.toggleMarkdownPreview`)
  - `Ctrl+,` (`settings.open`), `Ctrl+/` (`settings.openKeybindings`)

---

## 2. Skenario Uji (`qa/SCENARIOS.md`)

Setiap skenario dijalankan di app Tauri asli (dev & release) melalui CDP + Playwright, dengan verifikasi DOM, log console/Rust, screenshot, dan disk verification.

### S01 — Cold Start, Tauri Runtime Check & Performance Budget
- **Tujuan**: Verifikasi app Tauri berjalan (`window.__TAURI_INTERNALS__` ada), startup < 1 detik (atau ukur aktual), 0 console error, 0 CSP violation, 0 Rust panic.
- **Langkah**: Launch app dengan `APP_E2E=1`, connect CDP, ukur waktu render shell, cek `get_app_info`, periksa font (`Inter`, `JetBrains Mono`) dan CSS tokens (`dark` theme `#0F1115`).
- **Error/Edge**: Pastikan tidak ada error capability/permission saat startup.

### S02 — Happy Path End-to-End: New File → Edit → Save → Reopen → Verify Disk
- **Tujuan**: Alur utama membuat file baru, mengetik, menyimpan ke disk (`APP_E2E=1` fixture target), mengubah encoding/EOL, menutup tab, membuka kembali, dan verifikasi byte-for-byte di disk.
- **Error/Edge**: Tutup tab dirty memunculkan modal "Save changes?", klik Cancel mempertahankan tab, klik Save menulis ke disk dan menutup tab.

### S03 — Open File, Encoding & Line Ending Roundtrip + Error Path
- **Tujuan**: Buka file UTF-8, UTF-8 BOM, UTF-16 LE, Windows-1252 dari `qa/fixtures/`; verifikasi deteksi encoding & EOL di StatusBar; ubah EOL ke CRLF lalu Save dan cek bytes di disk.
- **Error/Edge**: Coba buka path tidak ada / folder via `read_file_text` -> pesan error jelas, app tidak crash. Buka file kosong 0 byte -> editor terbuka bersih.

### S04 — Multi-Tab Lifecycle, Pinning, Close Actions & Welcome View
- **Tujuan**: Buat 4 tab, pin tab pertama, gunakan overflow menu (`Close Others`, `Close to Right`, `Close Saved`), tutup semua tab hingga muncul `WelcomeView`, klik `New File` / `Open File` / `Open Folder` / `Recent`.
- **Error/Edge**: Tab ter-pin tidak ikut tertutup oleh `Close Others` / `Close Saved` / middle-click.

### S05 — CodeMirror Editor, Bookmarks, Breadcrumbs, Zoom & Go to Line
- **Tujuan**: Ketik kode JS/TS, verifikasi symbol breadcrumbs muncul dan bisa diklik untuk lompat baris; klik gutter bookmark & `Ctrl+F2`; uji `Ctrl+G` Go to Line modal (termasuk input angka tidak valid / melebihi jumlah baris); uji zoom in/out/reset (`Ctrl+=`, `Ctrl+-`, `Ctrl+0`); uji Word Wrap, Whitespace, Minimap.
- **Error/Edge**: Go to Line dengan baris > total baris ter-clamp ke baris akhir tanpa crash.

### S06 — Emmet & Language Switching (140+ Languages)
- **Tujuan**: Buka tab HTML, ketik `ul>li*3`, tekan `Ctrl+E` (expand); uji `Wrap with Abbreviation` modal; ganti bahasa via StatusBar / menu `Language` ke JSON, Python, Markdown; verifikasi pill breadcrumb `Format JSON` & `Preview MD` muncul kontekstual.
- **Error/Edge**: `Ctrl+E` pada Plain Text atau baris kosong menampilkan toast info, tidak crash. Wrap modal dengan input kosong menonaktifkan tombol Wrap.

### S07 — Line Operations, Text Tools & Crypto Hashing
- **Tujuan**: Uji menu `Edit` & `Tools` serta `Quick Actions` di StatusBar: Sort Asc/Desc/Numeric, Remove Duplicates, Remove Empty, Trim Whitespace, Case Conversions (`UPPER`, `camel`, `snake`), Base64 Encode/Decode, Format/Minify JSON, Format XML, Insert MD5/SHA-1/SHA-256 hash (via Rust `hash_text`), Insert Timestamp, Export HTML (`export_html_document`).
- **Error/Edge**: Format JSON pada teks non-JSON memunculkan toast danger yang jelas tanpa merusak isi editor. Base64 decode pada string invalid memunculkan toast error.

### S08 — In-Buffer Find & Replace (FindWidget) + Edge Cases
- **Tujuan**: Buka `Ctrl+F` dan `Ctrl+H`; cari kata dengan `Match case`, `Whole word`, `Regex`, `Extended escapes` (`\n`), `Multiline`, `Mark all`, `Preserve case`; navigasi Next/Prev (`F3`/`Shift+F3`); Replace satu & Replace All; uji Search History popover.
- **Error/Edge**: Regex invalid (`[abc`) menampilkan pesan error di widget tanpa crash; query tidak ditemukan menampilkan `No results` dan menonaktifkan tombol Replace/Replace All; karakter aneh/emoji (`🚀🎉`) ditemukan dengan akurat.

### S09 — Workspace Explorer, File Operations, File Watcher & Git Branch
- **Tujuan**: Buka folder `qa/fixtures/workspace` (`APP_E2E=1`), verifikasi tree muncul dan Git branch terbaca di StatusBar; filter file di sidebar; buat file baru & folder baru via modal; rename file; delete ke trash (`delete_fs_entry` di folder temp); uji external file change terdeteksi file watcher (`workspace:changed`).
- **Error/Edge**: Input nama kosong / path tidak valid / rename ke nama bentrok / hapus file non-existent menampilkan toast error yang jelas.

### S10 — Streaming Workspace Search & Replace in Files (Ripgrep)
- **Tujuan**: Buka `Ctrl+Shift+F`, cari di scope `Open Tabs` dan `Folder` (dengan include/exclude globs), verifikasi streaming hasil + summary + `Output` tab; klik hasil untuk lompat ke file & baris; uji `Replace in Files` dengan modal konfirmasi & verifikasi isi file di disk berubah; uji tombol `Cancel` saat search berjalan.
- **Error/Edge**: Search pada folder yang tidak ada menampilkan toast error dan menghentikan spinner (`isSearching = false`).

### S11 — Command Palette (`Ctrl+Shift+P`) & Quick Open (`Ctrl+P`)
- **Tujuan**: Buka Command Palette, filter dengan query fuzzy, navigasi ArrowUp/ArrowDown, jalankan perintah via Enter, verifikasi kategori `RECENT` muncul pada pembukaan berikutnya; buka Quick Open (`Ctrl+P`), buka file dari workspace/recent/open tabs.
- **Error/Edge**: Query tanpa hasil menampilkan empty state; `Esc` menutup palette tanpa mengeksekusi perintah.

### S12 — Settings, Themes, Accent, i18n (`en`↔`id`), Keybindings & Persistence
- **Tujuan**: Buka Settings (`Ctrl+,`), uji semua 8 section (Appearance, Editor, Keybindings, Files, Search, Terminal, Plugins, About); ganti tema Dark → Light → AMOLED; ubah accent color; ubah font size; ubah bahasa ke Indonesia (`id`) dan verifikasi UI (MenuBar, Settings, StatusBar, Explorer) berubah ke Bahasa Indonesia; rekam shortcut custom di Keybindings + uji deteksi konflik; buka `settings.json` & `keybindings.json` dan simpan JSON valid; uji auto-close Settings saat aksi workspace.
- **Error/Edge**: Simpan `settings.json` dengan JSON rusak/schema invalid ditolak dengan toast error dan tidak merusak state; Reset Settings & Reset Keybindings dengan modal konfirmasi; restart app memverifikasi tema, bahasa, dan keybinding custom persisten di disk.

### S13 — Split View, Diff Viewer, Undo History Panel
- **Tujuan**: Split Right (`Ctrl+\`) dan Split Down, Clone tab to split, Switch tab di secondary pane, edit di secondary pane, tutup split; buka `Compare with Saved` & `Compare Active & Split Tabs` (mode Side-by-side & Inline); buka Undo History panel, lakukan beberapa edit, restore ke snapshot sebelumnya.
- **Error/Edge**: Tutup tab yang aktif di split pane tidak menyisakan pane kosong/broken.

### S14 — Integrated PTY Terminal (`portable-pty` + `xterm.js`)
- **Tujuan**: Buka terminal (``Ctrl+` ``), tunggu prompt shell asli muncul, ketik perintah nyata (mis. `echo NOTEPADPEAK_PTY_OK`), verifikasi output terbaca, resize panel, tutup terminal dan pastikan proses PTY dibersihkan (`terminal_kill`).
- **Error/Edge**: Shell profile invalid menampilkan error jelas tanpa membekukan UI.

### S15 — Markdown Preview, Hex Viewer & Sandboxed Plugins
- **Tujuan**: Buka file Markdown dengan GFM table, task list, code block, dan link `javascript:alert(1)` -> verifikasi `MarkdownPreview` merender rapi, link berbahaya dinetralkan, task checkbox bukan `<input>`; buka `HexViewer` pada file biner/teks -> verifikasi offset hex + byte + ASCII; jalankan `Plugin: Word Count` & `Plugin: Reverse Lines` -> verifikasi toast & hasil; matikan plugin di Settings lalu jalankan plugin -> toast error "Plugins are disabled".

### S16 — Session Restore (Hot Exit) & Huge File Mode
- **Tujuan**: Buka beberapa tab termasuk 1 tab unsaved dirty dengan konten baru, restart app (`APP_E2E=1`), verifikasi tab dan konten unsaved terpulihkan (Hot Exit). Uji buka file besar / `read_huge_file_chunk` dan navigasi Previous/Next Chunk + read-only banner.

### S17 — Responsive Layout, Accessibility (`axe-core`), Keyboard-Only & Zero Native Tags
- **Tujuan**: Uji di ukuran jendela kecil (`820x540`), default (`1440x900`), dan besar (`1920x1080`) di semua 3 tema (`dark`, `light`, `amoled`); jalankan `axe-core` pada layar utama, Welcome, Settings, Command Palette, FindWidget, Search Panel -> target 0 pelanggaran `serious`/`critical`; jalankan DOM scanner (duplicate `id`, interactive elements without accessible name, `<button,input,select,textarea,dialog,...>`, target klik < 28px); uji alur keyboard-only (Tab, Enter, Esc, MenuBar arrows, TabBar arrows).

### S18 — Release Build Parity & Security Checks
- **Tujuan**: Jalankan skenario inti + CSP/capabilities/assets check di **release build** (`notepadpeak.exe`), bandingkan dengan dev build; periksa `tsc --noEmit`, `vitest`, `cargo test`, `cargo clippy -- -D warnings`, `pnpm audit`, ukuran bundle.
