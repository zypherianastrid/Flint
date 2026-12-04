#!/usr/bin/env python3
"""
Phase 1 Playwright end-to-end verification for NotepadPeak UI library and themes.
Verifies zero native interactive/form elements, exact NotepadPeak UI-project theme tokens,
interactive component behavior, and captures visual verification screenshots.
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


def assert_zero_native_elements(page, context_label: str) -> None:
    count = page.locator(FORBIDDEN_SELECTOR).count()
    assert count == 0, f"[{context_label}] Expected 0 native interactive/form elements, found {count}"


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
            page.wait_for_selector('[data-testid="notepadpeak-shell"]')

            # 1. Verify Dark theme tokens matching Main.dc.html
            assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "dark"
            bg = page.evaluate("getComputedStyle(document.body).backgroundColor")
            assert bg == "rgb(15, 17, 21)", f"Expected dark bg rgb(15, 17, 21), got {bg}"
            assert_zero_native_elements(page, "initial dark shell")
            page.screenshot(path=os.path.join(artifact_dir, "phase1-dark.png"))

            # 2. Cycle themes -> Light -> AMOLED -> Dark
            page.get_by_role("button", name="Cycle theme").click()
            page.wait_for_timeout(250)
            assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "light"
            light_bg = page.evaluate("getComputedStyle(document.body).backgroundColor")
            assert light_bg == "rgb(250, 250, 251)", f"Expected light bg rgb(250, 250, 251), got {light_bg}"
            page.screenshot(path=os.path.join(artifact_dir, "phase1-light.png"))

            page.get_by_role("button", name="Cycle theme").click()
            page.wait_for_timeout(250)
            assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "amoled"
            amoled_bg = page.evaluate("getComputedStyle(document.body).backgroundColor")
            assert amoled_bg == "rgb(0, 0, 0)", f"Expected amoled bg rgb(0, 0, 0), got {amoled_bg}"

            page.get_by_role("button", name="Cycle theme").click()
            page.wait_for_timeout(250)
            assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "dark"

            # 3. Test Explorer SearchField filtering
            filter_box = page.get_by_role("textbox", name="Filter files")
            filter_box.click()
            filter_box.fill("search.rs")
            assert page.get_by_role("treeitem", name="search.rs").count() >= 1
            page.get_by_role("button", name="Clear search").click()

            # 4. Test Tabs switch and New Tab
            page.get_by_role("tab", name="tabs.tsx").click()
            assert "tabs.tsx · NotepadPeak" in page.inner_text("header")
            page.get_by_role("button", name="New tab").click()
            assert page.get_by_role("tab", name="note-5.md").count() == 1

            # 5. Test Settings Modal (RadioGroup, Slider, Switch, Select)
            page.get_by_role("button", name="Settings").click()
            dlg = page.get_by_role("dialog", name="Appearance")
            dlg.wait_for(state="visible")
            page.wait_for_timeout(250)
            assert_zero_native_elements(page, "settings modal open")
            page.screenshot(path=os.path.join(artifact_dir, "phase1-settings.png"))

            sw = page.get_by_role("switch", name="Reduce animations")
            before_sw = sw.get_attribute("aria-checked")
            sw.click()
            assert sw.get_attribute("aria-checked") == ("false" if before_sw == "true" else "true")

            page.get_by_role("combobox", name="Language: English").click()
            page.get_by_role("option", name="Indonesian").click()
            assert_zero_native_elements(page, "select dropdown selected")

            page.get_by_role("button", name="Done").click()
            dlg.wait_for(state="detached")

            # 6. Test Command Palette + Toast
            page.get_by_role("button", name="Command Palette").click()
            palette = page.get_by_role("dialog", name="Command Palette")
            palette.wait_for(state="visible")
            page.wait_for_timeout(250)
            assert_zero_native_elements(page, "command palette open")
            page.screenshot(path=os.path.join(artifact_dir, "phase1-palette.png"))

            cmd_box = page.get_by_role("textbox", name="Command query")
            cmd_box.fill("Sort")
            page.get_by_text("Sort Lines Ascending").click()
            palette.wait_for(state="detached")
            page.get_by_text("Sorted lines ascending").wait_for(state="visible")

            # 7. Test Bottom Panel UI Kit tab (TextField, NumberField, Combobox, Checkbox, ProgressBar)
            page.get_by_role("tab", name="UI Kit").click()
            page.get_by_role("checkbox", name="Word wrap").click()
            assert page.get_by_role("progressbar", name="Workspace index progress").get_attribute("aria-valuenow") == "72"
            assert_zero_native_elements(page, "ui kit showcase tab")

            # 8. Test Unsaved Dialog Modal
            page.get_by_role("button", name="Close window").click()
            unsaved = page.get_by_role("dialog", name="Save changes to note-5.md?")
            unsaved.wait_for(state="visible")
            assert_zero_native_elements(page, "unsaved modal")
            page.keyboard.press("Escape")
            unsaved.wait_for(state="detached")

            assert len(console_errors) == 0, f"Console errors observed: {console_errors}"
            assert len(page_errors) == 0, f"Page errors observed: {page_errors}"
            browser.close()
        print("Playwright Phase 1 UI verification PASSED (0 native interactive elements, 0 errors).")
        return 0
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()


if __name__ == "__main__":
    sys.exit(main())
