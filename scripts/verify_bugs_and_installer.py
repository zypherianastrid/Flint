"""End-to-end Playwright verification for titlebar drag regions, Settings auto-close, and NSIS branding assets."""

from __future__ import annotations

import json
import socket
import struct
import subprocess
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def verify_branding_assets() -> None:
    ico_path = ROOT / "src-tauri" / "icons" / "icon.ico"
    header_bmp = ROOT / "src-tauri" / "icons" / "nsis-header.bmp"
    sidebar_bmp = ROOT / "src-tauri" / "icons" / "nsis-sidebar.bmp"
    conf_path = ROOT / "src-tauri" / "tauri.conf.json"

    ico = ico_path.read_bytes()
    reserved, ico_type, count = struct.unpack("<HHH", ico[:6])
    assert reserved == 0 and ico_type == 1 and count == 6, f"Unexpected ICO header: {(reserved, ico_type, count)}"
    for idx in range(count):
        w, h, _cc, _res, _planes, bpp, size, offset = struct.unpack(
            "<BBBBHHII", ico[6 + idx * 16 : 22 + idx * 16]
        )
        dim = 256 if w == 0 else w
        sig = ico[offset : offset + 4]
        if dim < 256:
            dib_size = struct.unpack("<I", sig)[0]
            assert dib_size == 40, f"Expected DIB BMP header (40) for {dim}px, got {dib_size}"
        else:
            assert sig == b"\x89PNG", f"Expected PNG signature for 256px frame, got {sig!r}"
        assert bpp == 32 and size > 0

    hb = header_bmp.read_bytes()
    assert hb[:2] == b"BM"
    hw, hh, _pl, hbpp, hcomp = struct.unpack("<iiHHI", hb[18:34])
    assert (hw, hh, hbpp, hcomp) == (150, 57, 24, 0), f"Bad header BMP metadata: {(hw, hh, hbpp, hcomp)}"

    sb = sidebar_bmp.read_bytes()
    assert sb[:2] == b"BM"
    sw, sh, _pl, sbpp, scomp = struct.unpack("<iiHHI", sb[18:34])
    assert (sw, sh, sbpp, scomp) == (164, 314, 24, 0), f"Bad sidebar BMP metadata: {(sw, sh, sbpp, scomp)}"

    conf = json.loads(conf_path.read_text(encoding="utf-8"))
    nsis = conf["bundle"]["windows"]["nsis"]
    assert nsis["installerIcon"] == "icons/icon.ico"
    assert nsis["uninstallerIcon"] == "icons/icon.ico"
    assert nsis["headerImage"] == "icons/nsis-header.bmp"
    assert nsis["sidebarImage"] == "icons/nsis-sidebar.bmp"
    print("OK: Verified ICO DIB+PNG frames, 24-bit NSIS BMP assets, and tauri.conf.json NSIS keys.")


def verify_playwright_ui() -> None:
    port = find_free_port()
    proc = subprocess.Popen(
        ["pnpm.cmd", "exec", "vite", "preview", "--host", "127.0.0.1", "--port", str(port), "--strictPort"],
        cwd=str(ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )

    try:
        url = f"http://127.0.0.1:{port}/"
        deadline = time.time() + 20.0
        while time.time() < deadline:
            try:
                with socket.create_connection(("127.0.0.1", port), timeout=0.5):
                    break
            except OSError:
                time.sleep(0.2)
        else:
            raise RuntimeError("Preview server did not start in time")

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page(viewport={"width": 1366, "height": 840})
            page.goto(url, wait_until="networkidle")
            page.wait_for_selector("header", timeout=10000)

            # 1. Verify titlebar drag attributes and exclusions
            drag_check = page.evaluate(
                """() => {
                  const header = document.querySelector('header');
                  const controls = header.querySelector('[data-tauri-drag-region="false"]');
                  const title = header.querySelector('span[data-tauri-drag-region="deep"]');
                  const brandGroup = header.querySelector('div[data-tauri-drag-region="deep"]');
                  const logoSvg = header.querySelector('svg');
                  const minBtn = header.querySelector('[aria-label="Minimize window"]');
                  return {
                    headerAttr: header?.getAttribute('data-tauri-drag-region'),
                    brandGroupAttr: brandGroup?.getAttribute('data-tauri-drag-region'),
                    titleAttr: title?.getAttribute('data-tauri-drag-region'),
                    controlsAttr: controls?.getAttribute('data-tauri-drag-region'),
                    minBtnAttr: minBtn?.getAttribute('data-tauri-drag-region'),
                    svgPointerEvents: logoSvg ? getComputedStyle(logoSvg).pointerEvents : null,
                    nativeFormCount: document.querySelectorAll('button, input, select, textarea, dialog').length,
                  };
                }"""
            )
            assert drag_check["headerAttr"] == "deep", drag_check
            assert drag_check["brandGroupAttr"] == "deep", drag_check
            assert drag_check["titleAttr"] == "deep", drag_check
            assert drag_check["controlsAttr"] == "false", drag_check
            assert drag_check["minBtnAttr"] is None, drag_check
            assert drag_check["svgPointerEvents"] == "none", drag_check
            assert drag_check["nativeFormCount"] == 0, drag_check

            # 2. Verify Settings opens, then closes immediately on New File & other toolbar/menu actions
            settings_btn = page.get_by_role("button", name="Settings")
            settings_btn.click()
            page.wait_for_selector("text=Open settings.json", timeout=5000)

            page.get_by_role("button", name="New File").click()
            page.wait_for_timeout(150)
            assert page.locator("text=Open settings.json").count() == 0
            assert page.get_by_testId("codemirror-editor").count() if hasattr(page, "get_by_testId") else page.locator("[data-testid='codemirror-editor']").count() >= 1

            for btn_label in [
                "Find in file",
                "Toggle Search Panel",
                "Toggle Sidebar",
                "Toggle Word Wrap",
                "Undo History Panel",
                "Toggle Terminal",
            ]:
                settings_btn.click()
                page.wait_for_selector("text=Open settings.json", timeout=5000)
                page.get_by_role("button", name=btn_label).click()
                page.wait_for_timeout(150)
                assert page.locator("text=Open settings.json").count() == 0, f"Settings did not close on {btn_label}"

            # 3. MenuBar action while Settings is open also closes Settings
            settings_btn.click()
            page.wait_for_selector("text=Open settings.json", timeout=5000)
            page.get_by_role("menuitem", name="View").click()
            page.get_by_role("menuitem", name="Toggle Whitespace").click()
            page.wait_for_timeout(150)
            assert page.locator("text=Open settings.json").count() == 0

            # Verify zero native form controls at end (excluding third-party xterm hidden helper textarea)
            assert page.locator("button, input, select, dialog, textarea:not(.xterm-helper-textarea)").count() == 0
            browser.close()
        print("OK: Playwright verified deep titlebar drag regions and Settings auto-close across actions.")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


if __name__ == "__main__":
    verify_branding_assets()
    verify_playwright_ui()
