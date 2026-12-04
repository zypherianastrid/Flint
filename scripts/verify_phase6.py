#!/usr/bin/env python3
"""
Phase 6 Playwright end-to-end verification for NotepadPeak Integrated Terminal (xterm.js),
Markdown Preview (GFM + rehype-highlight), Virtualized Hex Viewer, and Sandboxed Web Worker Plugins.
"""

import os
import subprocess
import sys
import time
import urllib.request
from playwright.sync_api import sync_playwright

FORBIDDEN_SELECTOR = "button, input, select, textarea, dialog, details, datalist, option, progress"
FORBIDDEN_EXCEPT_XTERM = (
    "button, input, select, dialog, details, datalist, option, progress, "
    "textarea:not(.xterm-helper-textarea)"
)
BASE_URL = "http://127.0.0.1:1420"


def wait_for_server(url: str, timeout_s: float = 25.0) -> None:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.3)
    raise RuntimeError(f"Vite server did not become ready at {url} within {timeout_s}s")


def assert_zero_native_elements(page, label: str, allow_xterm_proxy: bool = False) -> None:
    selector = FORBIDDEN_EXCEPT_XTERM if allow_xterm_proxy else FORBIDDEN_SELECTOR
    count = page.locator(selector).count()
    assert count == 0, f"[{label}] Found {count} forbidden native interactive/form elements"


def main() -> int:
    artifact_dir = os.environ.get("ARTIFACT_DIR", ".")
    os.makedirs(artifact_dir, exist_ok=True)

    server = subprocess.Popen(
        ["pnpm.cmd" if os.name == "nt" else "pnpm", "exec", "vite", "--port", "1420", "--strictPort"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    try:
        wait_for_server(BASE_URL)
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page(viewport={"width": 1440, "height": 900})

            console_errors: list[str] = []
            page_errors: list[str] = []
            page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
            page.on("pageerror", lambda err: page_errors.append(str(err)))

            page.goto(BASE_URL, wait_until="networkidle")
            page.wait_for_selector('[data-testid="codemirror-editor"]')

            # 1. Open README.md and toggle live Markdown Preview
            page.get_by_text("README.md", exact=True).click()
            page.get_by_role("tab", name="README.md").wait_for(state="visible")
            page.get_by_role("menuitem", name="View").click()
            page.get_by_role("menuitem", name="Toggle Markdown Preview").click()
            preview = page.get_by_role("region", name="Markdown preview")
            preview.wait_for(state="visible")
            preview.get_by_role("heading", name="NotepadPeak").wait_for(state="visible")
            assert_zero_native_elements(page, "phase6 markdown preview")

            # 2. Toggle Integrated Terminal and run a command
            page.get_by_role("button", name="Toggle Terminal").click()
            term_region = page.get_by_role("region", name="Integrated terminal")
            term_region.wait_for(state="visible")
            term_host = page.get_by_test_id("terminal-host")
            term_host.click()
            page.keyboard.type("echo hello-notepadpeak\r")
            page.wait_for_timeout(200)
            assert_zero_native_elements(page, "phase6 markdown + terminal", allow_xterm_proxy=True)
            page.screenshot(path=os.path.join(artifact_dir, "phase6-markdown-terminal.png"))

            # Close terminal & markdown preview
            page.get_by_role("button", name="Close terminal").click()
            page.get_by_role("button", name="Close preview").click()

            # 3. Open Virtualized Hex Viewer
            page.get_by_role("menuitem", name="View").click()
            page.get_by_role("menuitem", name="Toggle Hex Viewer").click()
            hex_region = page.get_by_role("region", name="Hex viewer")
            hex_region.wait_for(state="visible")
            hex_region.get_by_text("00000000", exact=True).wait_for(state="visible")
            assert_zero_native_elements(page, "phase6 hex viewer")
            page.screenshot(path=os.path.join(artifact_dir, "phase6-hex-dark.png"))
            page.get_by_role("button", name="Close hex viewer").click()

            # 4. Run Sandboxed Web Worker Plugin via Command Palette
            page.get_by_role("button", name="Command Palette").click()
            palette_input = page.get_by_role("textbox", name="Command query")
            palette_input.fill("word count")
            page.wait_for_timeout(120)
            page.get_by_text("Plugin: Word Count & Reading Time", exact=True).click()
            page.get_by_text("Document Statistics", exact=True).wait_for(state="visible")

            # 5. Open Settings -> Plugins and verify plugin list
            page.get_by_role("button", name="Settings").click()
            page.get_by_role("button", name="Plugins").click()
            page.get_by_text("Word Count & Reading Time", exact=False).wait_for(state="visible")
            page.get_by_text("Line Reverser", exact=False).wait_for(state="visible")
            assert_zero_native_elements(page, "phase6 settings plugins")

            assert len(console_errors) == 0, f"Console errors: {console_errors}"
            assert len(page_errors) == 0, f"Page errors: {page_errors}"
            browser.close()
        print("Playwright Phase 6 verification PASSED (0 native interactive elements, 0 errors).")
        return 0
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()


if __name__ == "__main__":
    sys.exit(main())
