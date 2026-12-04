#!/usr/bin/env python3
"""
Phase 4 Playwright end-to-end verification for NotepadPeak Command Palette (Fuse.js),
Settings UI (Appearance, i18n en/id, Font Size, Keybindings recorder & conflicts), and settings.json tab.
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

            # 1. Open Command Palette and fuzzy filter via Fuse.js
            page.get_by_role("button", name="Command Palette").click()
            palette_dialog = page.get_by_role("dialog", name="Command Palette")
            palette_dialog.wait_for(state="visible")
            palette_input = page.get_by_role("textbox", name="Command query")
            palette_input.fill("sort")
            page.wait_for_timeout(150)
            page.get_by_text("Sort Lines Ascending").wait_for(state="visible")
            assert_zero_native_elements(page, "phase4 command palette")
            page.screenshot(path=os.path.join(artifact_dir, "phase4-palette.png"))

            # 2. Switch filter to open Settings from Command Palette
            palette_input.fill("open settings")
            page.wait_for_timeout(120)
            page.get_by_text("Preferences: Open Settings", exact=True).click()

            settings_region = page.get_by_role("region", name="Settings")
            settings_region.wait_for(state="visible")
            assert_zero_native_elements(page, "phase4 settings appearance")
            page.screenshot(path=os.path.join(artifact_dir, "phase4-settings-appearance.png"))

            # 3. Exercise theme switch, accent swatch, and i18n (English -> Indonesian -> English)
            page.get_by_role("radio", name="Light").click()
            assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "light"
            page.get_by_role("button", name="Accent #9AD69E").click()
            page.get_by_role("radio", name="Dark").click()
            page.get_by_role("button", name="Accent #7C9CFF").click()

            page.get_by_role("combobox", name="Language: English").click()
            page.get_by_role("option", name="Indonesia").click()
            page.get_by_text("PENGATURAN", exact=True).wait_for(state="visible")
            page.get_by_text("Berkas", exact=True).first.wait_for(state="visible")
            page.get_by_role("combobox", name="Language: Indonesia").click()
            page.get_by_role("option", name="English").click()
            page.get_by_text("SETTINGS", exact=True).wait_for(state="visible")

            # 4. Keybindings section: filter & record custom shortcut cleanly without native inputs
            page.get_by_role("button", name="Keybindings").click()
            page.get_by_role("button", name="Edit shortcut for Sort Lines Ascending").click()
            recorder = page.get_by_role("region", name="Shortcut recorder")
            recorder.wait_for(state="visible")
            recorder.press("Control+Shift+u")
            page.get_by_text("Ctrl Shift U", exact=True).wait_for(state="visible")
            assert_zero_native_elements(page, "phase4 settings keybindings")
            page.screenshot(path=os.path.join(artifact_dir, "phase4-settings-keybindings.png"))

            # 5. Open settings.json directly as an editable JSON tab
            page.get_by_role("button", name="Open settings.json").first.click()
            page.get_by_role("tab", name="settings.json").wait_for(state="visible")
            assert_zero_native_elements(page, "phase4 settings.json tab")

            assert len(console_errors) == 0, f"Console errors: {console_errors}"
            assert len(page_errors) == 0, f"Page errors: {page_errors}"
            browser.close()
        print("Playwright Phase 4 verification PASSED (0 native interactive elements, 0 errors).")
        return 0
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()


if __name__ == "__main__":
    sys.exit(main())
