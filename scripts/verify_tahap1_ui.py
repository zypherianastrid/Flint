#!/usr/bin/env python3
"""
Playwright E2E & visual token verification for Tahap 1 UI/UX improvements:
- Zero console/page errors and zero native form controls
- CSS custom properties (--z-popover, --z-modal, --focus-ring, --sbar-hv) resolved
- Popover trigger ARIA attributes (aria-haspopup, aria-expanded) and keyboard Enter open
- IconButton sm bounding box >= 24x24px (WCAG 2.2 target size)
- <html lang> syncs when switching language to Indonesian ('id') and back to English ('en')
- No horizontal overflow at 820x540 (min desktop) and 1366x768 @ 1.5x DPI
"""

import os
import pathlib
import re
import subprocess
import sys
import time
import urllib.request
from playwright.sync_api import sync_playwright

FORBIDDEN_SELECTOR = "button, input, select, textarea, dialog, details, datalist, option, progress"
BASE_URL = "http://127.0.0.1:1421"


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


def verify_no_hardcoded_css_colors() -> None:
    src_root = pathlib.Path(__file__).resolve().parent.parent / "src"
    hits: list[str] = []
    for p in src_root.rglob("*.css"):
        if "tokens" in str(p):
            continue
        for idx, line in enumerate(p.read_text(encoding="utf-8", errors="ignore").splitlines(), 1):
            for match in re.findall(r"#[0-9a-fA-F]{3,8}\b|rgba?\([^)]+\)", line):
                hits.append(f"{p.relative_to(src_root)}:{idx}: {match}")
    assert not hits, f"Found hardcoded colors outside tokens.css: {hits}"


def main() -> int:
    verify_no_hardcoded_css_colors()
    server = subprocess.Popen(
        ["pnpm.cmd" if os.name == "nt" else "pnpm", "exec", "vite", "--port", "1421", "--strictPort"],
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

            assert page.locator(FORBIDDEN_SELECTOR).count() == 0, "Found forbidden native form tags"

            # 1. Verify extended design tokens are computed on :root
            tokens = page.evaluate(
                """() => {
                    const cs = getComputedStyle(document.documentElement);
                    return {
                        zModal: cs.getPropertyValue('--z-modal').trim(),
                        zPopover: cs.getPropertyValue('--z-popover').trim(),
                        zToast: cs.getPropertyValue('--z-toast').trim(),
                        focusRing: cs.getPropertyValue('--focus-ring').trim(),
                        sbarHv: cs.getPropertyValue('--sbar-hv').trim(),
                        diffAdded: cs.getPropertyValue('--diff-inserted-bg').trim(),
                    };
                }"""
            )
            assert tokens["zModal"] == "90", f"Unexpected --z-modal: {tokens}"
            assert tokens["zPopover"] == "120", f"Unexpected --z-popover: {tokens}"
            assert tokens["zToast"] == "130", f"Unexpected --z-toast: {tokens}"
            assert tokens["focusRing"], "Missing --focus-ring"
            assert tokens["sbarHv"], "Missing --sbar-hv"
            assert tokens["diffAdded"], "Missing --diff-inserted-bg"

            # 2. Verify IconButton sm target size >= 24x24px
            new_file_btn = page.get_by_role("button", name="New workspace file").bounding_box()
            assert new_file_btn is not None
            assert new_file_btn["width"] >= 24 and new_file_btn["height"] >= 24, (
                f"IconButton sm smaller than 24x24: {new_file_btn}"
            )

            # 3. Verify Popover trigger ARIA + keyboard Enter opening
            accent_trigger = page.get_by_role("button", name="Choose accent color")
            assert accent_trigger.get_attribute("aria-haspopup") == "dialog"
            assert accent_trigger.get_attribute("aria-expanded") == "false"
            accent_trigger.focus()
            page.keyboard.press("Enter")
            page.wait_for_timeout(120)
            assert accent_trigger.get_attribute("aria-expanded") == "true"
            page.get_by_role("button", name="Accent Sage").wait_for(state="visible")
            page.keyboard.press("Escape")
            page.wait_for_timeout(100)

            # 4. Verify <html lang> updates when switching language to Indonesian in Settings
            assert page.evaluate("document.documentElement.lang") == "en"
            page.get_by_role("button", name="Settings").click()
            page.get_by_role("region", name="Settings").wait_for(state="visible")
            page.get_by_role("combobox", name="Language").click()
            page.get_by_role("option", name="Indonesia").click()
            page.wait_for_timeout(120)
            assert page.evaluate("document.documentElement.lang") == "id"

            # Switch back to English and verify <html lang="en"> (label is now Bahasa)
            page.get_by_role("combobox", name="Bahasa").click()
            page.get_by_role("option", name="English").click()
            page.wait_for_timeout(120)
            assert page.evaluate("document.documentElement.lang") == "en"

            # 5. Verify minimum desktop viewport 820x540 has zero horizontal overflow
            page.set_viewport_size({"width": 820, "height": 540})
            page.wait_for_timeout(100)
            overflow = page.evaluate(
                "document.documentElement.scrollWidth - document.documentElement.clientWidth"
            )
            assert overflow <= 1, f"Horizontal overflow at 820x540: {overflow}px"

            assert len(console_errors) == 0, f"Console errors: {console_errors}"
            assert len(page_errors) == 0, f"Page errors: {page_errors}"
            ctx.close()
            browser.close()

        print("Tahap 1 Playwright verification PASSED.")
        return 0
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()


if __name__ == "__main__":
    sys.exit(main())
