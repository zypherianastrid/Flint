"""Capture all 17 updated v0.3.0 screenshots into docs/screenshots and artifact directory."""

from __future__ import annotations

import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

PREVIEW_URL = "http://127.0.0.1:4173"
DOCS_DIR = Path("docs/screenshots")
ARTIFACT_DIR = Path(
    r"C:\Users\Administrator\.gemini\antigravity\brain\9908ca43-e0fd-4cce-9a9f-3a4f1bf73ab7\release-v0.3.0"
)


def wait_for_server(url: str, timeout_sec: float = 20.0) -> None:
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.0) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.25)
    raise RuntimeError(f"Preview server failed to start at {url}")


def capture_docs_screenshots() -> list[tuple[str, int]]:
    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    proc = subprocess.Popen(
        [
            "pnpm.cmd" if sys.platform.startswith("win") else "pnpm",
            "exec",
            "vite",
            "preview",
            "--port",
            "4173",
            "--strictPort",
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    saved: list[tuple[str, int]] = []
    try:
        wait_for_server(PREVIEW_URL)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            context = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
            page = context.new_page()

            page.goto(PREVIEW_URL, wait_until="networkidle")
            page.get_by_test_id("flint-shell").wait_for(state="visible", timeout=10000)
            page.wait_for_timeout(450)

            def snap(filename: str) -> None:
                target = DOCS_DIR / filename
                page.screenshot(path=str(target))
                size = target.stat().st_size
                assert size > 5000, f"Screenshot too small ({size} bytes): {target}"
                saved.append((str(target), size))

            # 1. Editor Dark + Workspace Explorer
            snap("editor-dark.png")
            snap("workspace-explorer.png")

            # 2. Markdown Preview (open README.md from Explorer + View -> Markdown Preview)
            page.get_by_role("treeitem", name="README.md").first.click()
            page.wait_for_timeout(200)
            menubar = page.get_by_role("menubar")
            menubar.get_by_role("menuitem", name="View").click()
            page.get_by_role("menuitem", name="Markdown Preview").click()
            page.wait_for_timeout(350)
            snap("markdown-preview.png")
            # Close Markdown Preview
            menubar.get_by_role("menuitem", name="View").click()
            page.get_by_role("menuitem", name="Close Markdown Preview").click()
            page.wait_for_timeout(150)

            # 3. Split View
            page.get_by_role("button", name="Split Editor Right").click()
            page.wait_for_timeout(250)
            snap("split-view.png")
            page.get_by_role("button", name="Split Editor Right").click()
            page.wait_for_timeout(150)

            # 4. Ripgrep Search Results sidebar
            page.get_by_role("button", name="Ripgrep Search").click()
            search_sb = page.get_by_role("complementary", name="Ripgrep Search sidebar")
            search_sb.wait_for(state="visible", timeout=5000)
            pattern_box = search_sb.get_by_role("textbox", name="Search pattern")
            pattern_box.click()
            pattern_box.type("loadAppInfo")
            search_sb.get_by_text("1 matches in 1 files").wait_for(state="visible", timeout=5000)
            snap("search-results.png")
            page.get_by_role("button", name="Explorer", exact=True).click()
            page.wait_for_timeout(150)

            # 5. Integrated Terminal
            page.get_by_role("button", name="Toggle Terminal").click()
            page.get_by_test_id("bottom-integrated-dock").wait_for(state="visible", timeout=5000)
            page.wait_for_timeout(300)
            snap("terminal.png")
            page.get_by_role("button", name="Close bottom panel").click()
            page.wait_for_timeout(150)

            # 6. Hex Viewer + Data Inspector
            page.get_by_role("button", name="Hex Inspector").click()
            page.get_by_role("complementary", name="Data inspector").wait_for(state="visible", timeout=5000)
            page.wait_for_timeout(250)
            snap("hex-viewer.png")

            # 7. Diff Side-by-Side
            page.get_by_role("button", name="Diff Viewer").click()
            page.get_by_role("region", name="Diff viewer").wait_for(state="visible", timeout=5000)
            page.wait_for_timeout(250)
            snap("diff-side-by-side.png")
            page.get_by_role("button", name="Close diff view").click()
            page.wait_for_timeout(150)

            # 8. Command Palette
            page.get_by_role("button", name="Command Palette").click()
            page.get_by_role("dialog").wait_for(state="visible", timeout=5000)
            page.wait_for_timeout(200)
            snap("command-palette.png")
            page.keyboard.press("Escape")
            page.wait_for_timeout(150)

            # 9. Extension Store Dark, Detail, Light
            page.get_by_role("button", name="Extensions").click()
            ext_view = page.get_by_test_id("extension-store-view")
            ext_view.wait_for(state="visible", timeout=5000)
            page.wait_for_timeout(250)
            snap("extension-store-dark.png")

            ext_view.get_by_role("button", name="Open Dracula Official details").click()
            page.get_by_test_id("extension-detail-view").wait_for(state="visible", timeout=5000)
            page.wait_for_timeout(250)
            snap("extension-detail.png")
            page.get_by_role("button", name="Back to Extension Store").click()
            ext_view.wait_for(state="visible", timeout=5000)

            page.get_by_role("button", name="Toggle Light or Dark theme").click()
            page.wait_for_timeout(250)
            snap("extension-store-light.png")
            page.get_by_role("button", name="Toggle Light or Dark theme").click()
            page.wait_for_timeout(150)

            # 10. Settings: Light, AMOLED, Indonesian, Dark (About v0.3.0)
            page.get_by_role("button", name="Open Settings").click()
            settings = page.get_by_role("region", name="Settings")
            settings.wait_for(state="visible", timeout=5000)

            settings.get_by_role("radio", name="Light").click()
            page.wait_for_timeout(250)
            snap("settings-light.png")

            settings.get_by_role("radio", name="AMOLED").click()
            page.wait_for_timeout(250)
            snap("settings-amoled.png")

            settings.get_by_role("radio", name="Dark").click()
            page.wait_for_timeout(200)

            # Switch to Indonesian briefly for settings-indonesian.png
            lang_combo = settings.get_by_role("combobox", name="Language")
            lang_combo.click()
            page.get_by_role("option", name="Indonesia").click()
            page.wait_for_timeout(250)
            snap("settings-indonesian.png")
            settings.get_by_role("combobox", name="Bahasa").click()
            page.get_by_role("option", name="English").click()
            page.wait_for_timeout(200)

            # About tab (Dark v0.3.0 badge)
            settings.get_by_text("About", exact=True).click()
            page.wait_for_timeout(200)
            snap("settings-dark.png")
            settings.get_by_role("button", name="Close settings").click()
            page.wait_for_timeout(150)

            # 11. Welcome Onboarding (close open tabs cleanly via File -> Close Tab)
            for _ in range(4):
                if page.get_by_text("Fast, calm, powerful editing").count() > 0:
                    break
                menubar.get_by_role("menuitem", name="File").click()
                close_item = page.get_by_role("menuitem", name="Close Tab")
                if close_item.get_attribute("aria-disabled") == "true":
                    page.keyboard.press("Escape")
                    break
                close_item.click()
                page.wait_for_timeout(150)
            page.wait_for_timeout(250)
            snap("welcome-onboarding.png")

            browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    # Copy showcase images to artifact folder for chat display
    for key in [
        "editor-dark.png",
        "hex-viewer.png",
        "diff-side-by-side.png",
        "terminal.png",
        "extension-store-dark.png",
        "settings-dark.png",
        "settings-light.png",
        "welcome-onboarding.png",
    ]:
        shutil.copy2(DOCS_DIR / key, ARTIFACT_DIR / key)

    return saved


if __name__ == "__main__":
    results = capture_docs_screenshots()
    for p, sz in results:
        print(f"DOC SCREENSHOT: {p} ({sz} bytes)")
