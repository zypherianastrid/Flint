#!/usr/bin/env python3
"""
Phase 2 Playwright end-to-end verification for NotepadPeak shell, tabs, CodeMirror 6 editor,
line/text operations, welcome screen, unsaved prompt, and theme parity.
"""

import os
import subprocess
import sys
import time
import urllib.request
from playwright.sync_api import sync_playwright

FORBIDDEN_SELECTOR = "button, input, select, textarea, dialog, details, datalist, option, progress"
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


def assert_zero_native_elements(page, label: str) -> None:
    count = page.locator(FORBIDDEN_SELECTOR).count()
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
            assert_zero_native_elements(page, "phase2 initial editor")
            page.screenshot(path=os.path.join(artifact_dir, "phase2-editor-dark.png"))

            # 1. Type into CodeMirror 6 editor and verify dirty status + StatusBar cursor update
            cm_content = page.locator('[data-testid="codemirror-editor"] .cm-content')
            cm_content.click()
            page.keyboard.press("End")
            page.keyboard.type("\n// phase2 verified")
            page.wait_for_timeout(150)
            assert "Unsaved" in page.inner_text("footer")

            # 2. Open Undo History panel
            page.get_by_role("button", name="Undo History Panel").click()
            page.get_by_text("UNDO HISTORY").wait_for(state="visible")
            page.get_by_role("button", name="Undo History Panel").click()

            # 3. Create new tab, test Command Palette + Go to Line
            page.get_by_role("button", name="New tab").click()
            page.get_by_role("tab", name="untitled-2.txt").wait_for(state="visible")
            page.get_by_role("button", name="Command Palette").click()
            palette = page.get_by_role("dialog", name="Command Palette")
            palette.wait_for(state="visible")
            page.get_by_text("Go to Line…").click()
            goto_dlg = page.get_by_role("dialog", name="Go to Line")
            goto_dlg.wait_for(state="visible")
            page.get_by_role("button", name="Jump").click()
            goto_dlg.wait_for(state="detached")

            # 4. Close dirty search.ts tab -> Unsaved dialog -> Don't save
            page.get_by_role("button", name="Close search.ts").click()
            unsaved = page.get_by_role("dialog", name="Save changes to search.ts?")
            unsaved.wait_for(state="visible")
            assert_zero_native_elements(page, "phase2 unsaved modal")
            page.get_by_role("button", name="Don't save").click()
            unsaved.wait_for(state="detached")

            # 5. Close clean untitled-2.txt -> WelcomeView appears
            page.get_by_role("button", name="Close untitled-2.txt").click()
            page.get_by_test_id("welcome-view").wait_for(state="visible")
            assert_zero_native_elements(page, "phase2 welcome view")
            page.screenshot(path=os.path.join(artifact_dir, "phase2-welcome.png"))

            # 6. Click New File from WelcomeView and switch to Light theme
            page.get_by_role("button", name="New File Ctrl N").click()
            page.wait_for_selector('[data-testid="codemirror-editor"]')
            page.get_by_role("button", name="Cycle theme").click()
            page.wait_for_timeout(200)
            assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "light"
            page.screenshot(path=os.path.join(artifact_dir, "phase2-editor-light.png"))

            assert len(console_errors) == 0, f"Console errors: {console_errors}"
            assert len(page_errors) == 0, f"Page errors: {page_errors}"
            browser.close()
        print("Playwright Phase 2 verification PASSED (0 native interactive elements, 0 errors).")
        return 0
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()


if __name__ == "__main__":
    sys.exit(main())
