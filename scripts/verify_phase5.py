#!/usr/bin/env python3
"""
Phase 5 Playwright end-to-end verification for NotepadPeak Virtualized File Tree & CRUD,
Split View / Clone Document, @codemirror/merge Side-by-Side / Inline Diff Viewer, and Hot Exit Session Restore.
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

            # 1. Workspace Explorer tree shows NOTEPADPEAK workspace and opens README.md
            page.get_by_text("NOTEPADPEAK", exact=True).wait_for(state="visible")
            page.get_by_text("README.md", exact=True).click()
            page.get_by_role("tab", name="README.md").wait_for(state="visible")

            # 2. Create a new file via Explorer New File modal (zero native inputs)
            page.get_by_role("button", name="New workspace file").click()
            modal = page.get_by_role("dialog", name="New File")
            modal.wait_for(state="visible")
            page.get_by_role("textbox", name="Name").fill("hot-exit.ts")
            page.get_by_role("button", name="Confirm").click()
            page.get_by_role("tab", name="hot-exit.ts").wait_for(state="visible")

            # 3. Type unsaved edit into hot-exit.ts and activate Split View
            cm_content = page.locator(".cm-content").first
            cm_content.click()
            page.keyboard.type("export const persisted = 42;")
            page.wait_for_timeout(350)  # Wait for debounced Hot Exit snapshot

            page.get_by_role("menuitem", name="View").click()
            page.get_by_role("menuitem", name="Split Right").click()
            page.get_by_text("Split view · 2 groups", exact=False).wait_for(state="visible")
            assert_zero_native_elements(page, "phase5 split view")
            page.screenshot(path=os.path.join(artifact_dir, "phase5-split-dark.png"))

            # Close split view then verify Hot Exit restores unsaved hot-exit.ts across reload
            page.get_by_role("button", name="Close split view").click()
            page.wait_for_timeout(350)
            page.reload(wait_until="networkidle")
            page.get_by_role("tab", name="hot-exit.ts").wait_for(state="visible")
            page.get_by_text("export const persisted = 42;").first.wait_for(state="visible")

            # 4. Open Side-by-Side & Inline Diff Viewer via Command Palette
            page.get_by_role("button", name="Command Palette").click()
            palette_input = page.get_by_role("textbox", name="Command query")
            palette_input.fill("compare active file with saved")
            page.wait_for_timeout(120)
            page.get_by_text("Compare Active File with Saved", exact=True).click()

            diff_region = page.get_by_role("region", name="Diff viewer")
            diff_region.wait_for(state="visible")
            assert_zero_native_elements(page, "phase5 side-by-side diff")
            page.screenshot(path=os.path.join(artifact_dir, "phase5-diff-dark.png"))

            page.get_by_role("radio", name="Inline").click()
            page.wait_for_timeout(120)
            assert_zero_native_elements(page, "phase5 inline diff")

            assert len(console_errors) == 0, f"Console errors: {console_errors}"
            assert len(page_errors) == 0, f"Page errors: {page_errors}"
            browser.close()
        print("Playwright Phase 5 verification PASSED (0 native interactive elements, 0 errors).")
        return 0
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()


if __name__ == "__main__":
    sys.exit(main())
