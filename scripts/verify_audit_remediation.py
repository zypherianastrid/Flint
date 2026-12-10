"""Playwright UI, Accessibility, and Audit Remediation Verification for Flint."""

from __future__ import annotations

import re
import subprocess
import sys
import time
import urllib.request
from playwright.sync_api import sync_playwright

PREVIEW_URL = "http://127.0.0.1:4173"


def wait_for_server(url: str, timeout_sec: float = 20.0) -> None:
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.0) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.25)
    raise RuntimeError(f"Preview server did not become ready at {url} within {timeout_sec}s")


def assert_zero_native_controls(page, context_label: str) -> None:
    count = page.evaluate(
        """() => document.querySelectorAll(
            'button, input, select, dialog, details, datalist, option, progress, textarea:not(.xterm-helper-textarea)'
        ).length"""
    )
    assert count == 0, f"[{context_label}] Found {count} native HTML form controls"


def assert_no_horizontal_overflow(page, context_label: str) -> None:
    overflow = page.evaluate(
        "() => document.documentElement.scrollWidth - window.innerWidth"
    )
    assert overflow <= 0, f"[{context_label}] Horizontal overflow detected: {overflow}px"


def run_verification() -> None:
    proc = subprocess.Popen(
        ["pnpm.cmd" if sys.platform.startswith("win") else "pnpm", "exec", "vite", "preview", "--port", "4173", "--strictPort"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    try:
        wait_for_server(PREVIEW_URL)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            context = browser.new_context(viewport={"width": 1440, "height": 900})
            page = context.new_page()

            errors: list[str] = []
            page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
            page.on(
                "console",
                lambda msg: errors.append(f"console.error: {msg.text}")
                if msg.type == "error"
                else None,
            )

            page.goto(PREVIEW_URL, wait_until="networkidle")
            page.get_by_test_id("flint-shell").wait_for(state="visible", timeout=10000)

            # 1. Verify MenuBar, 4-level elevation tokens, zero native controls, no overflow
            menubar = page.get_by_role("menubar")
            assert menubar.is_visible(), "TitleBar MenuBar must be visible"
            for menu_label in ["File", "Edit", "View", "Tools", "Help"]:
                assert menubar.get_by_role("menuitem", name=menu_label).is_visible(), f"Missing menu: {menu_label}"

            tokens = page.evaluate(
                """() => {
                    const cs = getComputedStyle(document.documentElement);
                    return {
                        rail: cs.getPropertyValue('--bg-rail').trim(),
                        pn: cs.getPropertyValue('--pn').trim(),
                        bg: cs.getPropertyValue('--bg').trim(),
                        rs: cs.getPropertyValue('--rs').trim(),
                    };
                }"""
            )
            assert tokens["rail"] and tokens["pn"] and tokens["bg"] and tokens["rs"], f"Missing elevation tokens: {tokens}"
            assert len({tokens["rail"], tokens["pn"], tokens["bg"], tokens["rs"]}) == 4, f"4-level luminance tokens not distinct: {tokens}"
            assert_zero_native_controls(page, "initial-editor")
            assert_no_horizontal_overflow(page, "initial-1440x900")

            # 2. Verify Terminal dock opens without duplicate Ripgrep Search tab and shows reconnect diagnostic
            page.get_by_role("button", name="Toggle Terminal").click()
            dock = page.get_by_test_id("bottom-integrated-dock")
            dock.wait_for(state="visible", timeout=5000)
            assert dock.get_by_role("tab", name=re.compile(r"^Terminal \(")).count() == 1
            assert dock.get_by_role("tab", name="Problems (0)").count() == 1
            assert dock.get_by_role("tab", name="Output").count() == 1
            assert dock.get_by_role("tab", name=re.compile(r"^Results")).count() == 0, "Duplicate search tab should be hidden by default"
            dock.get_by_role("region", name="Integrated terminal").wait_for(state="visible", timeout=5000)
            assert dock.get_by_role("button", name="Restart terminal").is_visible()
            assert dock.get_by_test_id("terminal-host").is_visible()
            page.get_by_role("button", name="Close bottom panel").click()

            # 3. Verify Ripgrep Search sidebar debounced search
            page.get_by_role("button", name="Ripgrep Search").click()
            search_sidebar = page.get_by_role("complementary", name="Ripgrep Search sidebar")
            search_sidebar.wait_for(state="visible", timeout=5000)
            pattern_box = search_sidebar.get_by_role("textbox", name="Search pattern")
            pattern_box.click()
            pattern_box.type("loadAppInfo")
            search_sidebar.get_by_text("1 matches in 1 files").wait_for(state="visible", timeout=5000)
            assert_zero_native_controls(page, "ripgrep-sidebar")

            # 4. Verify Hex Inspector & Data Inspector sidebar + context-aware StatusBar
            page.get_by_role("button", name="Hex Inspector").click()
            inspector = page.get_by_role("complementary", name="Data inspector")
            inspector.wait_for(state="visible", timeout=5000)
            assert inspector.get_by_text("Int32 / UInt32").is_visible()
            assert inspector.get_by_text("Float32").is_visible()
            assert page.get_by_text("Ln 1, Col 1").count() == 0, "StatusBar should hide editor Ln/Col during Hex view"
            assert_zero_native_controls(page, "hex-inspector")

            # 5. Verify Diff Viewer source pickers + Git HEAD + Browse file
            page.get_by_role("button", name="Diff Viewer").click()
            diff_view = page.get_by_role("region", name="Diff viewer")
            diff_view.wait_for(state="visible", timeout=5000)
            assert diff_view.get_by_role("button", name="Git HEAD").is_visible()
            assert diff_view.get_by_role("button", name="Browse file…").is_visible()
            assert diff_view.get_by_role("combobox", name=re.compile(r"^Left diff source")).is_visible()
            assert diff_view.get_by_role("combobox", name=re.compile(r"^Right diff source")).is_visible()
            assert page.get_by_text("Ln 1, Col 1").count() == 0, "StatusBar should hide editor Ln/Col during Diff view"
            assert_zero_native_controls(page, "diff-viewer")

            # 6. Verify Extension Store (no GitLens, no native inputs/buttons, SHA-256 manifest notice)
            page.get_by_role("button", name="Extensions").click()
            ext_view = page.get_by_test_id("extension-store-view")
            ext_view.wait_for(state="visible", timeout=5000)
            assert ext_view.get_by_text("GitLens").count() == 0, "Fake GitLens entry must be removed"
            assert_zero_native_controls(page, "extension-store")
            ext_view.get_by_role("button", name="Install from manifest").click()
            manifest_dialog = page.get_by_role("dialog")
            manifest_dialog.wait_for(state="visible", timeout=5000)
            manifest_dialog.get_by_text(re.compile(r"SHA-256:")).wait_for(state="visible", timeout=5000)
            assert_zero_native_controls(page, "extension-manifest-modal")
            manifest_dialog.get_by_role("button", name="Cancel").click()

            # 7. Verify Settings View (no 'No Electron', Live Preview, Light Mode switch)
            page.get_by_role("button", name="Open Settings").click()
            settings_region = page.get_by_role("region", name="Settings")
            settings_region.wait_for(state="visible", timeout=5000)
            assert settings_region.get_by_text("No Electron").count() == 0
            assert settings_region.get_by_label("Live code preview").is_visible()
            settings_region.get_by_role("radio", name="Light").click()
            assert page.evaluate("() => document.documentElement.getAttribute('data-theme')") == "light"
            assert_zero_native_controls(page, "settings-light")

            # Switch back to Dark and check Plugins/LSP copyable hints + close Settings
            settings_region.get_by_role("radio", name="Dark").click()
            settings_region.get_by_text("Plugins", exact=True).click()
            assert settings_region.get_by_text("No Electron").count() == 0
            assert settings_region.get_by_text("Native Language Servers (LSP)").is_visible()
            assert settings_region.get_by_role("button", name="Copy install cmd").count() >= 1
            assert_zero_native_controls(page, "settings-plugins")
            settings_region.get_by_role("button", name="Close settings").click()

            # 8. Verify responsive minimum window viewport 820x540 (no horizontal overflow)
            page.set_viewport_size({"width": 820, "height": 540})
            page.wait_for_timeout(200)
            assert_no_horizontal_overflow(page, "responsive-820x540")
            assert_zero_native_controls(page, "responsive-820x540")

            assert not errors, f"Runtime console/page errors detected: {errors}"
            browser.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


if __name__ == "__main__":
    run_verification()
    print("PLAYWRIGHT AUDIT REMEDIATION VERIFICATION PASSED")
