#!/usr/bin/env python3
"""
Playwright E2E verification for Tahap 2 UI/UX improvements:
- Explorer Tree adapts dynamically to viewport height (ResizeObserver, not static 520px)
- Toolbar AccentSwatchPicker works via keyboard (ArrowRight + Enter)
- SearchResultsPanel tabs support ArrowRight keyboard switching and EmptyState
- Replace in Files requires confirmation modal before mutating buffer
- Settings Reset defaults requires confirmation modal before resetting settings
"""

import os
import subprocess
import sys
import time
import urllib.request
from playwright.sync_api import sync_playwright

FORBIDDEN_SELECTOR = "button, input, select, textarea, dialog, details, datalist, option, progress"
BASE_URL = "http://127.0.0.1:1422"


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


def main() -> int:
    server = subprocess.Popen(
        ["pnpm.cmd" if os.name == "nt" else "pnpm", "exec", "vite", "--port", "1422", "--strictPort"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    try:
        wait_for_server(BASE_URL)
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(viewport={"width": 1366, "height": 768}, device_scale_factor=1.0)
            page = ctx.new_page()

            console_errors: list[str] = []
            page_errors: list[str] = []
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))

            page.goto(BASE_URL, wait_until="networkidle")
            page.wait_for_selector('[data-testid="codemirror-editor"]')
            assert page.locator(FORBIDDEN_SELECTOR).count() == 0

            # 1. Verify Explorer Tree height adapts via ResizeObserver when viewport shrinks/grows
            tree_el = page.get_by_role("tree", name="Explorer")
            tall_box = tree_el.bounding_box()
            assert tall_box is not None and tall_box["height"] > 540, f"Tree should exceed static 520px at 768h: {tall_box}"

            page.set_viewport_size({"width": 820, "height": 540})
            page.wait_for_timeout(150)
            short_box = tree_el.bounding_box()
            assert short_box is not None and short_box["height"] < 420, f"Tree should shrink at 540h: {short_box}"
            assert short_box["y"] + short_box["height"] <= 540

            page.set_viewport_size({"width": 1366, "height": 768})
            page.wait_for_timeout(150)

            # 2. Verify Toolbar AccentSwatchPicker keyboard navigation (ArrowRight + Enter)
            accent_trigger = page.get_by_role("button", name="Choose accent color")
            accent_trigger.focus()
            page.keyboard.press("Enter")
            page.wait_for_timeout(120)
            cobalt = page.get_by_role("button", name="Accent Cobalt")
            sage = page.get_by_role("button", name="Accent Sage")
            cobalt.focus()
            page.keyboard.press("ArrowRight")
            page.keyboard.press("Enter")
            page.wait_for_timeout(100)
            assert sage.get_attribute("aria-pressed") == "true"
            page.keyboard.press("Escape")
            page.wait_for_timeout(100)

            # 3. Verify SearchResultsPanel EmptyState + ArrowRight tab navigation + Replace confirmation modal
            page.get_by_role("button", name="Toggle Search Panel").click()
            page.wait_for_timeout(120)
            assert page.get_by_test_id("empty-state").is_visible()
            results_tab = page.get_by_role("tab", name="Search Results 0")
            find_tab = page.get_by_role("tab", name="Find in Files")
            results_tab.focus()
            page.keyboard.press("ArrowRight")
            page.wait_for_timeout(100)
            assert find_tab.get_attribute("aria-selected") == "true"

            find_box = page.get_by_role("textbox", name="Find")
            find_box.click()
            page.keyboard.type("query")
            page.get_by_role("button", name="Replace in Files").click()
            replace_dialog = page.get_by_role("dialog", name="Replace in files?")
            replace_dialog.wait_for(state="visible")
            page.get_by_role("button", name="Cancel").click()
            replace_dialog.wait_for(state="detached")

            # 4. Verify Settings Reset defaults confirmation modal
            page.get_by_role("button", name="Settings").click()
            page.get_by_role("region", name="Settings").wait_for(state="visible")
            page.get_by_role("button", name="Reset defaults").click()
            reset_dialog = page.get_by_role("dialog", name="Reset settings to defaults?")
            reset_dialog.wait_for(state="visible")
            page.get_by_role("button", name="Confirm reset").click()
            reset_dialog.wait_for(state="detached")

            assert len(console_errors) == 0, f"Console errors: {console_errors}"
            assert len(page_errors) == 0, f"Page errors: {page_errors}"
            ctx.close()
            browser.close()

        print("Tahap 2 Playwright verification PASSED.")
        return 0
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()


if __name__ == "__main__":
    sys.exit(main())
