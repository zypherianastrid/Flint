"""Fallback UI-only runner using Vite dev/preview + @tauri-apps/api/mocks mockIPC.

Used when native WebView2 cannot create a window in sandboxed Win32 desktops (e.g. exebox-*
returning HRESULT 0x80070578). Reports partial coverage clearly (no live Rust WebView2 IPC).
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import socket
import subprocess
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from playwright.sync_api import Browser, Page, Playwright, sync_playwright

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
MOCKS_JS_PATH = ROOT_DIR / "node_modules" / "@tauri-apps" / "api" / "mocks.js"
TAURI_CONF_PATH = ROOT_DIR / "src-tauri" / "tauri.conf.json"


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _wait_for_port(host: str, port: int, timeout_s: float = 25.0) -> None:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            with socket.create_connection((host, port), timeout=0.4):
                return
        except OSError:
            time.sleep(0.2)
    raise RuntimeError(f"Server did not open {host}:{port} within {timeout_s}s")


def _kill_tree(proc: subprocess.Popen[Any]) -> None:
    if proc.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(
            ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
    else:
        proc.terminate()
    try:
        proc.wait(timeout=6)
    except subprocess.TimeoutExpired:
        proc.kill()


def _detect_encoding_and_decode(raw: bytes) -> tuple[str, str, str]:
    if raw.startswith(b"\xef\xbb\xbf"):
        text = raw[3:].decode("utf-8")
        enc = "utf8_bom"
    elif raw.startswith(b"\xff\xfe"):
        text = raw[2:].decode("utf-16-le")
        enc = "utf16_le"
    elif raw.startswith(b"\xfe\xff"):
        text = raw[2:].decode("utf-16-be")
        enc = "utf16_be"
    else:
        try:
            text = raw.decode("utf-8")
            enc = "utf8"
        except UnicodeDecodeError:
            text = raw.decode("cp1252", errors="replace")
            enc = "windows1252"

    eol = "CRLF" if "\r\n" in text else ("CR" if "\r" in text else "LF")
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    return normalized, enc, eol


def _encode_and_write(path: Path, content: str, encoding: str, eol: str) -> int:
    lf = content.replace("\r\n", "\n").replace("\r", "\n")
    if eol == "CRLF":
        norm = lf.replace("\n", "\r\n")
    elif eol == "CR":
        norm = lf.replace("\n", "\r")
    else:
        norm = lf

    if encoding == "utf8_bom":
        data = b"\xef\xbb\xbf" + norm.encode("utf-8")
    elif encoding == "utf16_le":
        data = b"\xff\xfe" + norm.encode("utf-16-le")
    elif encoding == "utf16_be":
        data = b"\xfe\xff" + norm.encode("utf-16-be")
    elif encoding in ("windows1252", "iso88591"):
        data = norm.encode("cp1252", errors="replace")
    else:
        data = norm.encode("utf-8")

    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return len(data)


class MockIpcBackend:
    """Implements Tauri IPC handlers backed by real qa/fixtures and temp e2e_data_dir."""

    def __init__(self, data_dir: Path) -> None:
        self.data_dir = data_dir
        self.config_dir = data_dir / "config"
        self.config_dir.mkdir(parents=True, exist_ok=True)
        self.dialog_overrides: dict[str, str | None] = {
            "open_file": str(ROOT_DIR / "qa" / "fixtures" / "sample.ts"),
            "open_folder": str(ROOT_DIR / "qa" / "fixtures" / "workspace"),
            "save_file": str(self.data_dir / "saved-output.txt"),
            "export_html": str(self.data_dir / "exported.html"),
        }
        self.startup_paths: list[str] = []
        self.window_actions: list[str] = []
        self.pty_counter = 0

    def handle(self, cmd: str, args: dict[str, Any] | None) -> Any:
        args = args or {}
        if cmd == "get_app_info":
            return {"name": "NotepadPeak", "version": "0.1.0", "os": "windows", "arch": "x86_64"}
        if cmd == "get_startup_paths":
            out = list(self.startup_paths)
            self.startup_paths.clear()
            return out
        if cmd == "is_e2e_mode":
            return True
        if cmd == "get_e2e_dialog_override":
            kind = str(args.get("kind", ""))
            val = self.dialog_overrides.get(kind)
            return "__CANCEL__" if val is None and kind in self.dialog_overrides else val

        # Window / dialog plugin mocks
        if cmd.startswith("plugin:window|"):
            self.window_actions.append(cmd)
            return None
        if cmd == "plugin:dialog|open":
            is_dir = bool((args.get("options") or {}).get("directory", False))
            return self.dialog_overrides["open_folder" if is_dir else "open_file"]
        if cmd == "plugin:dialog|save":
            return self.dialog_overrides["save_file"]

        if cmd == "read_file_text":
            p = Path(str(args["path"]))
            if not p.exists():
                raise RuntimeError(f"File not found: {p}")
            if p.is_dir():
                raise RuntimeError(f"Cannot open directory as file: {p}")
            raw = p.read_bytes()
            text, enc, eol = _detect_encoding_and_decode(raw)
            return {
                "path": str(p),
                "content": text,
                "encoding": enc,
                "eol": eol,
                "size_bytes": len(raw),
                "is_huge_file": False,
            }

        if cmd == "read_file_bytes":
            p = Path(str(args["path"]))
            if not p.exists():
                raise RuntimeError(f"File not found: {p}")
            raw = p.read_bytes()
            offset = int(args.get("offset", 0))
            max_bytes = int(args.get("maxBytes", 65536))
            slice_bytes = list(raw[offset : offset + max_bytes])
            return {"bytes": slice_bytes, "offset": offset, "total_bytes": len(raw)}

        if cmd == "read_huge_file_chunk":
            p = Path(str(args["path"]))
            raw = p.read_bytes()
            offset = int(args.get("offset", 0))
            max_bytes = int(args.get("maxBytes", 262144))
            chunk = raw[offset : offset + max_bytes]
            text, _, _ = _detect_encoding_and_decode(chunk)
            return {"content": text, "offset": offset, "bytes_read": len(chunk), "total_bytes": len(raw)}

        if cmd == "write_file_text":
            p = Path(str(args["path"]))
            return _encode_and_write(
                p,
                str(args.get("content", "")),
                str(args.get("encoding", "utf8")),
                str(args.get("eol", "LF")),
            )

        if cmd == "hash_text":
            algo = str(args.get("algorithm", "sha256"))
            data = str(args.get("text", "")).encode("utf-8")
            if algo == "md5":
                return hashlib.md5(data).hexdigest()
            if algo == "sha1":
                return hashlib.sha1(data).hexdigest()
            return hashlib.sha256(data).hexdigest()

        if cmd == "export_html_document":
            p = Path(str(args["path"]))
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(str(args.get("html", "")), encoding="utf-8")
            return None

        if cmd == "get_config_paths":
            return {
                "config_dir": str(self.config_dir),
                "settings_path": str(self.config_dir / "settings.json"),
                "keybindings_path": str(self.config_dir / "keybindings.json"),
            }

        if cmd == "read_config_file":
            kind = str(args.get("kind", "settings"))
            fname = "settings.json" if kind == "settings" else "keybindings.json"
            p = self.config_dir / fname
            if not p.exists():
                return {"path": str(p), "exists": False, "content": ""}
            return {"path": str(p), "exists": True, "content": p.read_text(encoding="utf-8")}

        if cmd == "write_config_file":
            kind = str(args.get("kind", "settings"))
            content = str(args.get("content", ""))
            json.loads(content)
            fname = "settings.json" if kind == "settings" else "keybindings.json"
            p = self.config_dir / fname
            p.write_text(content, encoding="utf-8")
            return str(p)

        if cmd == "load_session_state":
            p = self.config_dir / "session.json"
            return p.read_text(encoding="utf-8") if p.exists() else None

        if cmd == "save_session_state":
            content = str(args.get("content", ""))
            json.loads(content)
            (self.config_dir / "session.json").write_text(content, encoding="utf-8")
            return None

        if cmd == "list_directory_tree":
            root = Path(str(args["root"]))
            max_depth = int(args.get("maxDepth", 4))
            if not root.exists() or not root.is_dir():
                raise RuntimeError(f"Directory does not exist: {root}")
            entries = []
            for p in sorted(root.rglob("*"), key=lambda x: (not x.is_dir(), str(x).lower())):
                rel = p.relative_to(root)
                if any(part in (".git", "node_modules", "target") for part in rel.parts):
                    continue
                if len(rel.parts) > max_depth:
                    continue
                entries.append(
                    {
                        "path": str(p),
                        "parent_path": str(p.parent),
                        "name": p.name,
                        "is_dir": p.is_dir(),
                        "depth": len(rel.parts),
                    }
                )
            return entries

        if cmd == "create_fs_entry":
            p = Path(str(args["path"]))
            is_dir = bool(args.get("isDir", False))
            if is_dir:
                p.mkdir(parents=True, exist_ok=True)
            else:
                p.parent.mkdir(parents=True, exist_ok=True)
                if not p.exists():
                    p.write_text("", encoding="utf-8")
            return None

        if cmd == "rename_fs_entry":
            old_p = Path(str(args["oldPath"]))
            new_p = Path(str(args["newPath"]))
            if not old_p.exists():
                raise RuntimeError(f"Source does not exist: {old_p}")
            old_p.rename(new_p)
            return None

        if cmd == "delete_fs_entry":
            p = Path(str(args["path"]))
            if not p.exists():
                raise RuntimeError(f"Path does not exist: {p}")
            if p.is_dir():
                shutil.rmtree(p)
            else:
                p.unlink()
            return None

        if cmd == "get_git_branch":
            return "main"

        if cmd in ("watch_workspace_start", "watch_workspace_stop"):
            return None

        if cmd == "compute_diff_summary":
            return {"changes": 1, "insertions": 1, "deletions": 1, "unified": ""}

        if cmd == "search_start":
            sid = str(args.get("searchId", "s1"))
            opts = args.get("options") or {}
            query = str(opts.get("query", ""))
            scope = opts.get("scope") or {}
            kind = scope.get("kind")
            flags = 0 if opts.get("match_case") else re.IGNORECASE
            pat = query if opts.get("regex") else re.escape(query)
            if opts.get("whole_word"):
                pat = rf"\b(?:{pat})\b"
            rx = re.compile(pat, flags)
            hits: list[dict[str, Any]] = []
            files_scanned = 0
            files_matched = 0
            if kind == "folder":
                root = Path(str(scope.get("root", ".")))
                if not root.exists():
                    raise RuntimeError(f"Folder not found: {root}")
                for p in sorted(root.rglob("*")):
                    if not p.is_file() or p.name == "ignored.txt":
                        continue
                    files_scanned += 1
                    txt = p.read_text(encoding="utf-8", errors="replace")
                    file_hit = False
                    for ln_no, line in enumerate(txt.splitlines(), start=1):
                        for m in rx.finditer(line):
                            file_hit = True
                            hits.append(
                                {
                                    "search_id": sid,
                                    "file_path": str(p),
                                    "display_name": str(p.relative_to(root)),
                                    "line": ln_no,
                                    "column": m.start() + 1,
                                    "match_len": len(m.group(0)),
                                    "line_text": line,
                                    "match_text": m.group(0),
                                }
                            )
                    if file_hit:
                        files_matched += 1
            elif kind == "open_tabs":
                for tab in scope.get("tabs", []):
                    files_scanned += 1
                    txt = str(tab.get("content", ""))
                    file_hit = False
                    for ln_no, line in enumerate(txt.splitlines(), start=1):
                        for m in rx.finditer(line):
                            file_hit = True
                            hits.append(
                                {
                                    "search_id": sid,
                                    "file_path": str(tab.get("path") or tab.get("id")),
                                    "display_name": str(tab.get("title", "")),
                                    "line": ln_no,
                                    "column": m.start() + 1,
                                    "match_len": len(m.group(0)),
                                    "line_text": line,
                                    "match_text": m.group(0),
                                }
                            )
                    if file_hit:
                        files_matched += 1
            return {
                "__emit_hits": hits,
                "summary": {
                    "search_id": sid,
                    "total_matches": len(hits),
                    "files_matched": files_matched,
                    "files_scanned": files_scanned,
                    "elapsed_ms": 2,
                    "cancelled": False,
                },
            }

        if cmd == "search_cancel":
            return True

        if cmd == "replace_in_files":
            opts = args.get("options") or {}
            replacement = str(args.get("replacement", ""))
            scope = opts.get("scope") or {}
            root = Path(str(scope.get("root", ".")))
            query = str(opts.get("query", ""))
            flags = 0 if opts.get("match_case") else re.IGNORECASE
            pat = query if opts.get("regex") else re.escape(query)
            rx = re.compile(pat, flags)
            files_modified = 0
            replacements_made = 0
            for p in sorted(root.rglob("*")):
                if not p.is_file() or p.name == "ignored.txt":
                    continue
                txt = p.read_text(encoding="utf-8")
                new_txt, count = rx.subn(replacement, txt)
                if count > 0:
                    p.write_text(new_txt, encoding="utf-8")
                    files_modified += 1
                    replacements_made += count
            return {"files_modified": files_modified, "replacements_made": replacements_made, "elapsed_ms": 3}

        if cmd == "terminal_spawn":
            self.pty_counter += 1
            return f"mock-term-{self.pty_counter}"
        if cmd in ("terminal_write", "terminal_resize"):
            return None
        if cmd == "terminal_kill":
            return True

        raise RuntimeError(f"Unhandled mockIPC command: {cmd}")


@dataclass
class FallbackBrowserSession:
    mode: str
    proc: subprocess.Popen[Any]
    url: str
    e2e_data_dir: Path
    backend: MockIpcBackend
    playwright: Playwright
    browser: Browser
    page: Page
    startup_ms: float
    startup_errors: list[str]

    def reload_page(self) -> None:
        self.page.goto(self.url, wait_until="networkidle")
        self.page.wait_for_selector('[data-testid="notepadpeak-shell"]', timeout=15000)

    def close(self) -> None:
        try:
            self.browser.close()
        except Exception:
            pass
        try:
            self.playwright.stop()
        except Exception:
            pass
        _kill_tree(self.proc)


def _build_mock_init_script() -> str:
    raw = MOCKS_JS_PATH.read_text(encoding="utf-8")
    # Convert ESM export line to attach helpers on window.__QA_TAURI_MOCKS__
    body = re.sub(
        r"export\s*\{\s*([^}]+)\s*\};?\s*$",
        r"window.__QA_TAURI_MOCKS__ = { \1 };",
        raw.strip(),
    )
    return f"""
(() => {{
  {body}
  const {{ mockIPC: qaMockIPC, mockWindows: qaMockWindows, mockConvertFileSrc: qaMockConvertFileSrc }} = window.__QA_TAURI_MOCKS__;
  qaMockWindows('main');
  qaMockConvertFileSrc('windows');
  const listeners = new Map();
  qaMockIPC(async (cmd, args) => {{
    if (cmd === 'plugin:event|listen') {{
      const list = listeners.get(args.event) || [];
      list.push(args.handler);
      listeners.set(args.event, list);
      return args.handler;
    }}
    if (cmd === 'plugin:event|unlisten') {{
      const list = listeners.get(args.event) || [];
      const idx = list.indexOf(args.eventId);
      if (idx !== -1) list.splice(idx, 1);
      return null;
    }}
    if (cmd === 'plugin:event|emit') {{
      const list = listeners.get(args.event) || [];
      for (const hid of [...list]) {{
        window.__TAURI_INTERNALS__.runCallback(hid, {{ event: args.event, id: hid, payload: args.payload }});
      }}
      return null;
    }}
    const res = await window.__qaMockDispatch(cmd, args || {{}});
    if (res && typeof res === 'object' && '__error' in res) {{
      throw {{ kind: 'Io', message: String(res.__error) }};
    }}
    if (res && typeof res === 'object' && '__emit_hits' in res) {{
      const hitHandlers = listeners.get('search:hit') || [];
      for (const hit of res.__emit_hits) {{
        for (const hid of [...hitHandlers]) {{
          window.__TAURI_INTERNALS__.runCallback(hid, {{ event: 'search:hit', id: hid, payload: hit }});
        }}
      }}
      return res.summary;
    }}
    if (cmd === 'terminal_spawn' && typeof res === 'string') {{
      setTimeout(() => {{
        const dataHandlers = listeners.get('terminal:data') || [];
        for (const hid of [...dataHandlers]) {{
          window.__TAURI_INTERNALS__.runCallback(hid, {{
            event: 'terminal:data',
            id: hid,
            payload: {{ session_id: res, data: 'PS C:\\\\NotepadPeak> ' }},
          }});
        }}
      }}, 40);
    }}
    if (cmd === 'terminal_write' && args && typeof args.data === 'string') {{
      const dataHandlers = listeners.get('terminal:data') || [];
      for (const hid of [...dataHandlers]) {{
        window.__TAURI_INTERNALS__.runCallback(hid, {{
          event: 'terminal:data',
          id: hid,
          payload: {{ session_id: args.sessionId, data: args.data }},
        }});
      }}
    }}
    return res;
  }});
}})();
"""


def launch_fallback_browser(
    *,
    mode: str = "dev",
    e2e_data_dir: Path | None = None,
    clean_data_dir: bool = True,
    viewport: tuple[int, int] = (1440, 900),
) -> FallbackBrowserSession:
    data_dir = e2e_data_dir or (ROOT_DIR / "qa" / ".tmp_mock_e2e")
    if clean_data_dir and data_dir.exists():
        shutil.rmtree(data_dir, ignore_errors=True)
    data_dir.mkdir(parents=True, exist_ok=True)

    port = 1420 if mode == "dev" else _find_free_port()
    if mode == "dev":
        cmd = ["pnpm.cmd" if os.name == "nt" else "pnpm", "exec", "vite", "--host", "127.0.0.1", "--port", str(port), "--strictPort"]
    elif mode == "release":
        cmd = ["pnpm.cmd" if os.name == "nt" else "pnpm", "exec", "vite", "preview", "--host", "127.0.0.1", "--port", str(port), "--strictPort"]
    else:
        raise ValueError(f"Unknown mode: {mode}")

    proc = subprocess.Popen(
        cmd,
        cwd=str(ROOT_DIR),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    try:
        _wait_for_port("127.0.0.1", port, timeout_s=25.0)
    except Exception:
        _kill_tree(proc)
        raise

    url = f"http://127.0.0.1:{port}/"
    backend = MockIpcBackend(data_dir)
    pw = sync_playwright().start()
    browser = pw.chromium.launch(headless=True)
    context = browser.new_context(viewport={"width": viewport[0], "height": viewport[1]})
    page = context.new_page()
    startup_errors: list[str] = []
    page.on("pageerror", lambda err: startup_errors.append(f"startup pageerror: {err}"))
    page.on("console", lambda msg: startup_errors.append(f"startup console.{msg.type}: {msg.text}") if msg.type == "error" else None)

    # Enforce tauri.conf.json CSP on release preview HTML responses
    if mode == "release" and TAURI_CONF_PATH.exists():
        conf = json.loads(TAURI_CONF_PATH.read_text(encoding="utf-8"))
        csp = conf["app"]["security"]["csp"]
        # Adapt ipc:/http://ipc.localhost to also permit same-origin Vite preview fetches
        preview_csp = csp.replace("connect-src ", "connect-src 'self' ")

        def _inject_csp(route: Any) -> None:
            resp = route.fetch()
            headers = dict(resp.headers)
            if "text/html" in headers.get("content-type", ""):
                headers["content-security-policy"] = preview_csp
            route.fulfill(response=resp, headers=headers)

        page.route(f"http://127.0.0.1:{port}/**", _inject_csp)

    def _dispatch(_source: Any, cmd_name: str, args: dict[str, Any] | None = None) -> Any:
        try:
            return backend.handle(cmd_name, args)
        except Exception as exc:
            return {"__error": str(exc)}

    page.expose_binding("__qaMockDispatch", _dispatch)
    page.add_init_script(_build_mock_init_script())

    t0 = time.perf_counter()
    page.goto(url, wait_until="networkidle")
    page.wait_for_selector('[data-testid="notepadpeak-shell"]', timeout=15000)
    startup_ms = (time.perf_counter() - t0) * 1000.0

    return FallbackBrowserSession(
        mode=mode,
        proc=proc,
        url=url,
        e2e_data_dir=data_dir,
        backend=backend,
        playwright=pw,
        browser=browser,
        page=page,
        startup_ms=startup_ms,
        startup_errors=startup_errors,
    )
