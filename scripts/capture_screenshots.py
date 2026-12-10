"""Capture full-app screenshots of Flint UI states via Playwright."""

from __future__ import annotations

import os
import re
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

PREVIEW_URL = "http://127.0.0.1:4173"
OUT_DIR = Path(
    r"C:\Users\Administrator\.gemini\antigravity\brain\9908ca43-e0fd-4cce-9a9f-3a4f1bf73ab7"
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


def capture_all() -> list[tuple[str, int]]:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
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
            page.wait_for_timeout(400)

            def snap(filename: str) -> None:
                target = OUT_DIR / filename
                page.screenshot(path=str(target))
                size = target.stat().st_size
                assert size > 5000, f"Screenshot too small ({size} bytes): {target}"
                saved.append((str(target), size))

            # 1. Main Editor (Dark)
            snap("flint-01-editor-dark.png")

            # 2. Integrated Terminal Dock
            page.get_by_role("button", name="Toggle Terminal").click()
            page.get_by_test_id("bottom-integrated-dock").wait_for(state="visible", timeout=5000)
            page.wait_for_timeout(300)
            snap("flint-02-terminal-dock.png")
            page.get_by_role("button", name="Close bottom panel").click()
            page.wait_for_timeout(150)

            # 3. Hex Viewer & Data Inspector
            page.get_by_role("button", name="Hex Inspector").click()
            page.get_by_role("complementary", name="Data inspector").wait_for(state="visible", timeout=5000)
            page.wait_for_timeout(250)
            snap("flint-03-hex-inspector.png")

            # 4. Diff Viewer with Source Picker & Git HEAD
            page.get_by_role("button", name="Diff Viewer").click()
            page.get_by_role("region", name="Diff viewer").wait_for(state="visible", timeout=5000)
            page.wait_for_timeout(250)
            snap("flint-04-diff-picker.png")

            # 5. Extension Store
            page.get_by_role("button", name="Extensions").click()
            page.get_by_test_id("extension-store-view").wait_for(state="visible", timeout=5000)
            page.wait_for_timeout(250)
            snap("flint-05-extension-store.png")

            # 6. Settings View (Light Mode + Live Code Preview)
            page.get_by_role("button", name="Open Settings").click()
            settings = page.get_by_role("region", name="Settings")
            settings.wait_for(state="visible", timeout=5000)
            settings.get_by_role("radio", name="Light").click()
            page.wait_for_timeout(250)
            snap("flint-06-settings-light.png")

            # 7. Responsive 820x540 (Dark)
            settings.get_by_role("radio", name="Dark").click()
            settings.get_by_role("button", name="Close settings").click()
            page.set_viewport_size({"width": 820, "height": 540})
            page.wait_for_timeout(250)
            snap("flint-07-responsive-820x540.png")

            browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
    return saved


if __name__ == "__main__":
    results = capture_all()
    for path, size in results:
        print(f"CAPTURED: {path} ({size} bytes)")
