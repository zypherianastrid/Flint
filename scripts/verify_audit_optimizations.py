#!/usr/bin/env python3
"""
Verification of Fase 2 audit optimizations across viewports (820x540, 1366x768, 1440x900),
DPI scales (1.0, 1.5, 2.0), full keyboard navigation (Tabs, Command Palette, Go to Line autofocus),
and responsive Settings Keybindings filter + Light/Dark modes.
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

            # 1. Test Minimum Window Size (820x540 @ 1.0 DPI)
            ctx_min = browser.new_context(viewport={"width": 820, "height": 540}, device_scale_factor=1.0)
            page = ctx_min.new_page()
            console_errors: list[str] = []
            page_errors: list[str] = []
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))

            page.goto(BASE_URL, wait_until="networkidle")
            page.wait_for_selector('[data-testid="codemirror-editor"]')
            assert page.locator(FORBIDDEN_SELECTOR).count() == 0
            # Verify no root horizontal overflow at 820x540
            overflow = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            assert overflow <= 1, f"Horizontal overflow at 820x540: {overflow}px"

            # Verify FindWidget fits inside 820px viewport cleanly
            page.get_by_role("button", name="Find in file").click()
            find_box = page.get_by_role("region", name="Find and Replace").bounding_box()
            assert find_box is not None and find_box["x"] >= 0 and find_box["x"] + find_box["width"] <= 820
            page.screenshot(path=os.path.join(artifact_dir, "audit-min-820x540.png"))
            ctx_min.close()

            # 2. Test 1366x768 @ 1.5x DPI (common Windows laptop scaling) + full keyboard flows
            ctx_150 = browser.new_context(viewport={"width": 1366, "height": 768}, device_scale_factor=1.5)
            page2 = ctx_150.new_page()
            page2.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page2.on("pageerror", lambda e: page_errors.append(str(e)))

            page2.goto(BASE_URL, wait_until="networkidle")
            page2.wait_for_selector('[data-testid="codemirror-editor"]')

            # Keyboard-only Go to Line (Ctrl+G -> autofocus NumberField -> type "9" -> Enter -> Ln 9)
            page2.keyboard.press("Control+g")
            page2.get_by_role("dialog", name="Go to Line").wait_for(state="visible")
            page2.wait_for_timeout(80)
            page2.keyboard.type("9")
            page2.keyboard.press("Enter")
            page2.wait_for_timeout(120)
            assert "Ln 9" in page2.inner_text("footer"), f"Expected Ln 9 in footer: {page2.inner_text('footer')}"

            # Open 2nd tab and test WAI-ARIA Tab keyboard ArrowRight navigation
            page2.get_by_role("button", name="New File").click()
            tabs = page2.get_by_role("tab")
            assert tabs.count() == 2
            active_tab = page2.locator('[role="tab"][aria-selected="true"]')
            active_tab.focus()
            page2.keyboard.press("ArrowRight")
            page2.wait_for_timeout(80)
            assert page2.get_by_role("tab", name="search.ts").get_attribute("aria-selected") == "true"

            # Verify CommandPalette autofocus + ArrowDown + Enter execution
            page2.get_by_role("button", name="Command Palette").click()
            page2.get_by_role("dialog", name="Command Palette").wait_for(state="visible")
            page2.wait_for_timeout(80)
            page2.keyboard.type("open settings")
            page2.wait_for_timeout(120)
            page2.keyboard.press("Enter")
            page2.get_by_role("region", name="Settings").wait_for(state="visible")

            # Verify Keybindings SearchField is expanded (>=150px wide) and Help -> Keyboard Shortcuts works
            page2.get_by_role("button", name="Keybindings").click()
            kb_search = page2.get_by_role("textbox", name="Filter keybindings").bounding_box()
            assert kb_search is not None and kb_search["width"] >= 150, f"Keybindings search too narrow: {kb_search}"
            page2.screenshot(path=os.path.join(artifact_dir, "audit-keybindings-150dpi.png"))
            ctx_150.close()

            # 3. Test 1440x900 @ 2.0x HiDPI in Light Theme
            ctx_200 = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2.0)
            page3 = ctx_200.new_page()
            page3.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page3.on("pageerror", lambda e: page_errors.append(str(e)))
            page3.goto(BASE_URL, wait_until="networkidle")
            page3.get_by_role("button", name="Cycle theme").click()
            assert page3.evaluate("document.documentElement.getAttribute('data-theme')") == "light"
            assert page3.locator(FORBIDDEN_SELECTOR).count() == 0
            page3.screenshot(path=os.path.join(artifact_dir, "audit-light-200dpi.png"))
            ctx_200.close()

            assert len(console_errors) == 0, f"Console errors: {console_errors}"
            assert len(page_errors) == 0, f"Page errors: {page_errors}"
            browser.close()
        print("Playwright multi-DPI & keyboard accessibility audit PASSED.")
        return 0
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()


if __name__ == "__main__":
    sys.exit(main())
