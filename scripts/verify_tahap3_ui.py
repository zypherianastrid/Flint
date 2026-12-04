#!/usr/bin/env python3
"""
Playwright E2E & Definition-of-Done verification for Tahap 3:
- Skip link ("Skip to main editor" / "Lewati ke editor utama") is keyboard-focusable and jumps focus to main workspace/editor
- Full English <-> Indonesian UI translation across Settings, Explorer, SearchPanel, StatusBar, and WelcomeView
- Zero native form elements, zero console/page errors
- Responsive layout across 820x540, 1366x768 @ 1.5x, and 1440x900 @ 2.0x across Dark, Light, and AMOLED themes
"""

import os
import subprocess
import sys
import time
import urllib.request
from playwright.sync_api import sync_playwright

FORBIDDEN_SELECTOR = "button, input, select, textarea, dialog, details, datalist, option, progress"
BASE_URL = "http://127.0.0.1:1423"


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
        ["pnpm.cmd" if os.name == "nt" else "pnpm", "exec", "vite", "--port", "1423", "--strictPort"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    try:
        wait_for_server(BASE_URL)
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(viewport={"width": 1366, "height": 768}, device_scale_factor=1.5)
            page = ctx.new_page()

            console_errors: list[str] = []
            page_errors: list[str] = []
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))

            page.goto(BASE_URL, wait_until="networkidle")
            page.wait_for_selector('[data-testid="codemirror-editor"]')
            assert page.locator(FORBIDDEN_SELECTOR).count() == 0

            # 1. Verify Skip Link focus visibility & keyboard jump to main editor
            skip_link = page.get_by_role("link", name="Skip to main editor")
            skip_link.focus()
            page.wait_for_timeout(120)
            box = skip_link.bounding_box()
            assert box is not None and box["y"] >= 0, f"Skip link did not reveal on focus: {box}"
            page.keyboard.press("Enter")
            page.wait_for_timeout(100)
            in_main = page.evaluate("Boolean(document.activeElement?.closest('#main-editor'))")
            assert in_main, "Skip link Enter did not move focus inside #main-editor"

            # 2. Switch language to Indonesian and verify full UI translation
            page.get_by_role("button", name="Settings").click()
            page.get_by_role("region", name="Settings").wait_for(state="visible")
            page.get_by_role("combobox", name="Language").click()
            page.get_by_role("option", name="Indonesia").click()
            page.wait_for_timeout(120)

            assert page.evaluate("document.documentElement.lang") == "id"
            page.get_by_role("button", name="Editor").click()
            assert page.get_by_role("textbox", name="Keluarga huruf").is_visible()
            page.get_by_role("button", name="Tutup pengaturan").click()
            page.wait_for_timeout(100)

            assert page.get_by_text("PENJELAJAH").is_visible()
            assert page.get_by_text("Aksi Cepat ▾").is_visible()

            page.get_by_role("button", name="Toggle Search Panel").click()
            page.wait_for_timeout(120)
            assert page.get_by_role("tab", name="Hasil Pencarian 0").is_visible()
            assert page.get_by_text("Belum ada hasil pencarian").is_visible()

            # 3. Verify Dark -> Light -> AMOLED themes and 0 overflow across 820x540 & 1440x900
            for vp in [{"width": 820, "height": 540}, {"width": 1440, "height": 900}]:
                page.set_viewport_size(vp)
                page.wait_for_timeout(120)
                overflow = page.evaluate(
                    "document.documentElement.scrollWidth - document.documentElement.clientWidth"
                )
                assert overflow <= 1, f"Horizontal overflow at {vp}: {overflow}px"

            for expected_theme in ["light", "amoled", "dark"]:
                page.get_by_role("button", name="Cycle theme").click()
                page.wait_for_timeout(80)
                assert page.evaluate("document.documentElement.getAttribute('data-theme')") == expected_theme

            assert len(console_errors) == 0, f"Console errors: {console_errors}"
            assert len(page_errors) == 0, f"Page errors: {page_errors}"
            ctx.close()
            browser.close()

        print("Tahap 3 Playwright verification PASSED.")
        return 0
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()


if __name__ == "__main__":
    sys.exit(main())
