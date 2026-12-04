"""Connects Playwright to a running Tauri WebView2 app over CDP and manages app lifecycle."""

from __future__ import annotations

import json
import os
import socket
import subprocess
import time
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from playwright.sync_api import Browser, Page, Playwright, sync_playwright

ROOT_DIR = Path(__file__).resolve().parent.parent.parent


def _is_port_open(host: str, port: int) -> bool:
    try:
        with socket.create_connection((host, port), timeout=0.5):
            return True
    except OSError:
        return False


def _wait_for_cdp(cdp_url: str, timeout_s: float = 45.0) -> None:
    deadline = time.time() + timeout_s
    last_err: Exception | None = None
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"{cdp_url.rstrip('/')}/json/version", timeout=1.5) as resp:
                if resp.status == 200:
                    return
        except Exception as exc:
            last_err = exc
        time.sleep(0.4)
    raise RuntimeError(f"Timed out waiting for WebView2 CDP at {cdp_url}: {last_err}")


def set_e2e_dialogs(
    data_dir: Path,
    *,
    open_file: str | None | object = ...,
    save_file: str | None | object = ...,
    open_folder: str | None | object = ...,
    export_html: str | None | object = ...,
) -> Path:
    """Writes dynamic dialog-override.json read by Rust APP_E2E=1 harness."""
    data_dir.mkdir(parents=True, exist_ok=True)
    override_path = data_dir / "dialog-override.json"
    current: dict[str, Any] = {}
    if override_path.exists():
        try:
            current = json.loads(override_path.read_text(encoding="utf-8"))
        except Exception:
            current = {}
    if open_file is not ...:
        current["open_file"] = open_file
    if save_file is not ...:
        current["save_file"] = save_file
    if open_folder is not ...:
        current["open_folder"] = open_folder
    if export_html is not ...:
        current["export_html"] = export_html
    override_path.write_text(json.dumps(current, indent=2), encoding="utf-8")
    return override_path


def connect_cdp(
    playwright: Playwright,
    cdp_url: str = "http://localhost:9222",
    timeout_s: float = 30.0,
) -> tuple[Browser, Page]:
    """Connects to WebView2 CDP, selects the NotepadPeak page, and verifies __TAURI_INTERNALS__."""
    _wait_for_cdp(cdp_url, timeout_s=timeout_s)
    browser = playwright.chromium.connect_over_cdp(cdp_url)

    deadline = time.time() + timeout_s
    target_page: Page | None = None
    while time.time() < deadline:
        for ctx in browser.contexts:
            for page in ctx.pages:
                try:
                    has_tauri = page.evaluate("() => typeof window.__TAURI_INTERNALS__ !== 'undefined'")
                    if has_tauri:
                        target_page = page
                        break
                except Exception:
                    continue
            if target_page is not None:
                break
        if target_page is not None:
            break
        time.sleep(0.3)

    if target_page is None:
        # Fallback diagnostic on pages[0]
        if browser.contexts and browser.contexts[0].pages:
            p0 = browser.contexts[0].pages[0]
            url = p0.url
            has_tauri = p0.evaluate("() => typeof window.__TAURI_INTERNALS__ !== 'undefined'")
            if not has_tauri:
                raise RuntimeError(
                    f"FATAL: window.__TAURI_INTERNALS__ is missing on {url}. "
                    "Not controlling the real Tauri desktop app."
                )
            target_page = p0
        else:
            raise RuntimeError("FATAL: No pages available in WebView2 CDP contexts.")

    target_page.wait_for_selector('[data-testid="notepadpeak-shell"]', timeout=20000)
    return browser, target_page


@dataclass
class TauriAppSession:
    """Manages a live Tauri app process, isolated E2E data dir, log file, and Playwright CDP handle."""

    mode: str
    proc: subprocess.Popen[str]
    log_path: Path
    e2e_data_dir: Path
    cdp_port: int
    playwright: Playwright
    browser: Browser
    page: Page
    startup_ms: float

    def close(self) -> None:
        try:
            self.browser.close()
        except Exception:
            pass
        try:
            self.playwright.stop()
        except Exception:
            pass
        _kill_process_tree(self.proc)


def _kill_process_tree(proc: subprocess.Popen[Any]) -> None:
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
        proc.wait(timeout=8)
    except subprocess.TimeoutExpired:
        proc.kill()


def launch_tauri_app(
    *,
    mode: str = "dev",
    cdp_port: int = 9222,
    e2e_data_dir: Path | None = None,
    log_path: Path | None = None,
    extra_args: list[str] | None = None,
    clean_data_dir: bool = True,
) -> TauriAppSession:
    """Launches the real Tauri dev or release app and connects Playwright via CDP."""
    if _is_port_open("127.0.0.1", cdp_port):
        raise RuntimeError(f"CDP port {cdp_port} is already in use; close stale WebView2/Tauri instances first.")

    data_dir = e2e_data_dir or (ROOT_DIR / "qa" / ".tmp_e2e_data")
    if clean_data_dir and data_dir.exists():
        import shutil

        shutil.rmtree(data_dir, ignore_errors=True)
    data_dir.mkdir(parents=True, exist_ok=True)

    log_file = log_path or (data_dir / f"tauri-{mode}.log")
    log_file.parent.mkdir(parents=True, exist_ok=True)

    env = os.environ.copy()
    env["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = f"--remote-debugging-port={cdp_port}"
    env["APP_E2E"] = "1"
    env["APP_E2E_DATA_DIR"] = str(data_dir)
    env["RUST_LOG"] = env.get("RUST_LOG", "info")

    if mode == "dev":
        cmd = ["pnpm.cmd" if os.name == "nt" else "pnpm", "tauri", "dev"]
        if extra_args:
            cmd.extend(["--", *extra_args])
    elif mode == "release":
        exe_path = ROOT_DIR / "src-tauri" / "target" / "release" / ("notepadpeak.exe" if os.name == "nt" else "notepadpeak")
        if not exe_path.exists():
            raise FileNotFoundError(f"Release binary not found at {exe_path}. Run `pnpm tauri build` first.")
        cmd = [str(exe_path), *(extra_args or [])]
    else:
        raise ValueError(f"Unknown mode: {mode}")

    t0 = time.perf_counter()
    log_fh = open(log_file, "w", encoding="utf-8", errors="replace")
    proc = subprocess.Popen(
        cmd,
        cwd=str(ROOT_DIR),
        env=env,
        stdout=log_fh,
        stderr=subprocess.STDOUT,
        text=True,
    )

    pw = sync_playwright().start()
    try:
        browser, page = connect_cdp(pw, cdp_url=f"http://localhost:{cdp_port}", timeout_s=90.0)
        startup_ms = (time.perf_counter() - t0) * 1000.0
    except Exception:
        pw.stop()
        _kill_process_tree(proc)
        log_fh.close()
        raise

    return TauriAppSession(
        mode=mode,
        proc=proc,
        log_path=log_file,
        e2e_data_dir=data_dir,
        cdp_port=cdp_port,
        playwright=pw,
        browser=browser,
        page=page,
        startup_ms=startup_ms,
    )
