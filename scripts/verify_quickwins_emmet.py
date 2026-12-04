import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
ARTIFACTS = Path(r"C:\Users\Administrator\.gemini\antigravity\brain\0da8b80e-5650-433f-a50d-3a7d9d142a73")
PORT = 4179
URL = f"http://127.0.0.1:{PORT}"


def wait_for_server(timeout_s: float = 30.0) -> None:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(URL, timeout=1.5) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.35)
    raise RuntimeError(f"Vite dev server did not start on {URL}")


def assert_zero_native_interactive(page) -> None:
    native_count = page.evaluate(
        """() => document.querySelectorAll('button, input, select, textarea, dialog').length"""
    )
    assert native_count == 0, f"Found {native_count} forbidden native interactive elements!"


def main() -> None:
    proc = subprocess.Popen(
        ["pnpm.cmd", "dev", "--host", "127.0.0.1", "--port", str(PORT), "--strictPort"],
        cwd=str(ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    try:
        wait_for_server()
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(
                viewport={"width": 1366, "height": 768},
                device_scale_factor=1.5,
            )
            page = context.new_page()
            errors: list[str] = []
            page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
            page.on("console", lambda msg: errors.append(f"console.{msg.type}: {msg.text}") if msg.type == "error" else None)

            page.goto(URL, wait_until="networkidle")
            page.wait_for_selector('[data-testid="notepadpeak-shell"]', timeout=15000)
            assert_zero_native_interactive(page)

            # 1. Verify Quick Open File (Ctrl+P)
            page.keyboard.press("Control+p")
            page.wait_for_selector('[role="dialog"][aria-label="Quick Open File"]', timeout=5000)
            assert_zero_native_interactive(page)
            page.keyboard.press("Escape")
            page.wait_for_timeout(150)

            # 2. Verify Language dropdown contains expanded languages (HTML, Markdown, JSON, SCSS)
            page.get_by_text("Language", exact=True).click()
            page.wait_for_selector('[role="menu"]', timeout=5000)
            menu_text = page.locator('[role="menu"]').inner_text()
            for expected_lang in ("Markdown", "JSON", "HTML", "SCSS", "Python", "Rust"):
                assert expected_lang in menu_text, f"Missing {expected_lang} in Language menu: {menu_text}"
            page.get_by_role("menuitem", name="HTML").click()
            page.wait_for_timeout(300)

            # 3. Verify BreadcrumbBar shows Emmet badge and Emmet Ctrl+E expands abbreviation in live CodeMirror
            assert page.get_by_test_id("breadcrumb-bar").locator("text=Emmet").is_visible(), "Emmet badge missing for HTML"
            cm = page.locator('[data-testid="codemirror-editor"] .cm-content').first
            cm.click()
            page.keyboard.press("Control+a")
            page.keyboard.press("Backspace")
            page.keyboard.type("ul>li.item*2", delay=15)
            page.wait_for_timeout(200)
            page.keyboard.press("Control+e")
            page.wait_for_timeout(250)
            doc_text = page.locator('[data-testid="codemirror-editor"]').first.inner_text()
            assert "<ul>" in doc_text and '<li class="item">' in doc_text, f"Emmet failed to expand: {doc_text}"
            toast_err = page.locator("text=No Emmet abbreviation at cursor").count()
            assert toast_err == 0, "Unexpected 'No Emmet abbreviation at cursor' toast after valid expansion"
            page.screenshot(path=str(ARTIFACTS / "quickwins-emmet-expanded.png"))

            # 4. Switch Language to Markdown & verify Breadcrumbs + Preview MD
            page.get_by_text("Language", exact=True).click()
            page.get_by_role("menuitem", name="Markdown").click()
            page.wait_for_timeout(250)
            cm.click()
            page.keyboard.press("Control+a")
            page.keyboard.press("Backspace")
            page.keyboard.type("# Architecture\n\n## Quick Wins\nReady!", delay=10)
            page.wait_for_timeout(250)
            nav_text = page.get_by_test_id("breadcrumb-bar").inner_text()
            assert "Preview MD" in nav_text, f"Missing Preview MD pill in breadcrumbs: {nav_text}"
            assert "# Architecture" in nav_text or "## Quick Wins" in nav_text, f"Missing Markdown heading crumb: {nav_text}"
            page.get_by_text("Preview MD", exact=True).click()
            page.wait_for_timeout(300)
            page.screenshot(path=str(ARTIFACTS / "quickwins-breadcrumbs-markdown.png"))

            # 5. Open StatusBar Quick Actions popover
            page.get_by_test_id("quick-actions-btn").click()
            page.wait_for_selector('[role="menu"][aria-label="Quick Actions"]', timeout=5000)
            qa_text = page.locator('[role="menu"][aria-label="Quick Actions"]').inner_text()
            assert "Format JSON" in qa_text and "Emmet: Expand Abbreviation" in qa_text, f"Unexpected Quick Actions: {qa_text}"
            page.keyboard.press("Escape")

            # 6. Check minimum 820x540 layout zero horizontal overflow & zero native chrome
            page.set_viewport_size({"width": 820, "height": 540})
            page.wait_for_timeout(250)
            overflow = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
            assert overflow <= 0, f"Horizontal overflow detected at 820x540: {overflow}px"
            assert_zero_native_interactive(page)
            assert not errors, f"Console/Page errors observed: {errors}"

            browser.close()
        print("Playwright Quick Wins, Expanded Languages & Emmet verification PASSED.")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


if __name__ == "__main__":
    main()
