#!/usr/bin/env python3
"""
Phase 3 Playwright end-to-end verification for NotepadPeak floating Find/Replace widget,
CodeMirror mark-all highlights, Find in Files, grouped results panel, and click-to-jump.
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

            # 1. Open floating Find widget via toolbar icon
            page.get_by_role("button", name="Find in file").click()
            find_region = page.get_by_role("region", name="Find and Replace")
            find_region.wait_for(state="visible")
            find_box = page.get_by_role("textbox", name="Find query")
            find_box.fill("query")
            page.wait_for_timeout(150)

            assert "1 of 2" in find_region.inner_text(), f"Expected 1 of 2 in find widget: {find_region.inner_text()}"
            assert page.locator(".cm-search-hit, .cm-search-hit-active").count() >= 2

            # Toggle regex and next match
            page.get_by_role("button", name="Next match").click()
            assert "2 of 2" in find_region.inner_text()

            # 2. Open Search Results / Find in Files panel and run search across open tabs
            page.get_by_role("button", name="Toggle Search Panel").click()
            panel = page.get_by_role("region", name="Search panel")
            panel.wait_for(state="visible")
            page.get_by_role("tab", name="Find in Files").click()
            page.get_by_role("button", name="Find All").click()

            # Should switch to Search Results and show grouped search.ts hits
            page.get_by_text("search.ts (2)").wait_for(state="visible")
            page.wait_for_timeout(200)
            assert_zero_native_elements(page, "phase3 find widget + results panel")
            page.screenshot(path=os.path.join(artifact_dir, "phase3-search-dark.png"))

            # 3. Click a result hit to jump cursor to line 9
            page.get_by_text("export function highlight").first.click()
            page.wait_for_timeout(150)
            assert "Ln 9" in page.inner_text("footer")

            # 4. Expand Replace row in floating widget and Replace All
            page.get_by_role("button", name="Toggle replace").click()
            rep_box = page.get_by_role("textbox", name="Replace text")
            rep_box.fill("needle")
            page.get_by_role("button", name="Replace All").click()
            page.get_by_text("Replaced 2 matches").wait_for(state="visible")

            assert len(console_errors) == 0, f"Console errors: {console_errors}"
            assert len(page_errors) == 0, f"Page errors: {page_errors}"
            browser.close()
        print("Playwright Phase 3 verification PASSED (0 native interactive elements, 0 errors).")
        return 0
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()


if __name__ == "__main__":
    sys.exit(main())
