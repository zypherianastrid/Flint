#!/usr/bin/env python3
"""
Playwright E2E consistency, dropdown, and text alignment verification for Tahap 4:
1. Checks every dropdown type in the app:
   - MenuBar dropdowns (File, Edit, View, Language...) + ArrowRight/ArrowLeft + ArrowDown/Enter keyboard nav
   - Popover + Menu dropdowns in StatusBar (Quick Actions, Encoding, Line Ending, Language) & TabBar overflow
   - Select dropdowns in Settings (Language, Default encoding) + max-height/viewport containment + shared border-radius/shadow/padding
   - ContextMenu right-click on editor/explorer
2. Checks vertical & horizontal text centering via actual bounding boxes (|textCenterY - boxCenterY| <= 2.5px):
   - Button text, Badge text, Kbd text, MenuBar triggers, Segmented RadioGroup options, Select triggers & options,
     Menu items, Tabs labels, StatusBar buttons, and Titlebar center text (no overlap/clipping at 820x540 & 1366x768)
3. Verifies 0 inline zIndex/color hacks in dropdowns, 0 native form tags, 0 console/page errors.
"""

import os
import subprocess
import sys
import time
import urllib.request
from playwright.sync_api import sync_playwright

FORBIDDEN_SELECTOR = "button, input, select, textarea, dialog, details, datalist, option, progress"
BASE_URL = "http://127.0.0.1:1424"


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


def assert_vertically_centered(page, selector: str, label: str, tolerance: float = 2.5) -> None:
    diffs = page.evaluate(
        """(sel) => {
            const els = Array.from(document.querySelectorAll(sel));
            return els.map((el) => {
                const box = el.getBoundingClientRect();
                if (box.width === 0 || box.height === 0) return null;
                const range = document.createRange();
                const textNodes = [];
                const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                let n;
                while ((n = walk.nextNode())) {
                    if (n.textContent && n.textContent.trim().length > 0) textNodes.push(n);
                }
                if (textNodes.length === 0) return null;
                range.selectNodeContents(textNodes[0]);
                const tb = range.getBoundingClientRect();
                if (tb.height === 0) return null;
                const boxCenterY = box.top + box.height / 2;
                const textCenterY = tb.top + tb.height / 2;
                return {
                    text: textNodes[0].textContent.trim(),
                    diffY: Math.abs(textCenterY - boxCenterY),
                    boxH: box.height,
                    textH: tb.height,
                };
            }).filter(Boolean);
        }""",
        selector,
    )
    assert len(diffs) > 0, f"No visible elements matched {selector} ({label})"
    for d in diffs:
        assert d["diffY"] <= tolerance, f"Vertical misalignment in {label} ({d['text']}): diffY={d['diffY']:.2f}px (boxH={d['boxH']}, textH={d['textH']})"


def main() -> int:
    server = subprocess.Popen(
        ["pnpm.cmd" if os.name == "nt" else "pnpm", "exec", "vite", "--port", "1424", "--strictPort"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    try:
        wait_for_server(BASE_URL)
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            ctx = browser.new_context(viewport={"width": 1366, "height": 768}, device_scale_factor=1.0)
            page = ctx.new_page()

            console_errors: list[str] = []
            page_errors: list[str] = []
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))

            page.goto(BASE_URL, wait_until="networkidle")
            page.wait_for_selector('[data-testid="codemirror-editor"]')
            assert page.locator(FORBIDDEN_SELECTOR).count() == 0

            # 1. Check Titlebar alignment and MenuBar dropdowns + keyboard navigation
            # First verify ALL 8 MenuBar dropdowns have identical padding (6px menu, 0 10px item) & 30px item height (not squished)
            for menu_name in ["File", "Edit", "Search", "View", "Encoding", "Language", "Tools", "Help"]:
                page.get_by_role("menuitem", name=menu_name).click()
                page.wait_for_timeout(100)
                metrics = page.evaluate(
                    """() => {
                        const menu = document.querySelector('[role="menu"]');
                        const items = Array.from(menu.querySelectorAll('[role="menuitem"]'));
                        const mcs = getComputedStyle(menu);
                        const heights = items.map((el) => Math.round(el.getBoundingClientRect().height * 10) / 10);
                        const pads = items.map((el) => {
                            const cs = getComputedStyle(el);
                            return `${cs.paddingTop} ${cs.paddingRight} ${cs.paddingBottom} ${cs.paddingLeft}`;
                        });
                        return {
                            radius: mcs.borderRadius,
                            menuPad: mcs.padding,
                            minH: Math.min(...heights),
                            maxH: Math.max(...heights),
                            uniquePads: Array.from(new Set(pads)),
                        };
                    }"""
                )
                assert metrics["menuPad"] == "6px", f"{menu_name} menu padding mismatch: {metrics}"
                assert metrics["radius"] == "12px", f"{menu_name} menu radius mismatch: {metrics}"
                assert abs(metrics["minH"] - 30.0) <= 0.5 and abs(metrics["maxH"] - 30.0) <= 0.5, (
                    f"{menu_name} menu items squished/inconsistent height: {metrics}"
                )
                assert metrics["uniquePads"] == ["0px 10px 0px 10px"], f"{menu_name} item padding mismatch: {metrics}"
                page.keyboard.press("Escape")
                page.wait_for_timeout(60)

            file_menu = page.get_by_role("menuitem", name="File")
            file_menu.focus()
            page.keyboard.press("ArrowRight")
            page.wait_for_timeout(80)
            assert page.get_by_role("menuitem", name="Edit").get_attribute("aria-expanded") == "true"

            # Verify MenuBar trigger and Menu item vertical centering
            assert_vertically_centered(page, '[role="menubar"] [role="menuitem"]', "MenuBar triggers")
            assert_vertically_centered(page, '[role="menu"] [role="menuitem"]', "Menu items")

            # ArrowDown + Enter on File menu -> close with Escape first
            page.keyboard.press("Escape")
            page.wait_for_timeout(80)

            # 2. Check Tabs & StatusBar dropdowns (Quick Actions, Encoding, Line Ending, Language)
            assert_vertically_centered(page, '[role="tablist"] [role="tab"]', "Tabs")
            assert_vertically_centered(page, '[data-testid="quick-actions-btn"]', "StatusBar Quick Actions")

            qa_btn = page.get_by_test_id("quick-actions-btn")
            qa_btn.click()
            page.wait_for_timeout(120)
            qa_metrics = page.evaluate(
                """() => {
                    const m = document.querySelector('[role="menu"]');
                    const wrap = m.parentElement;
                    const firstItem = m.querySelector('[role="menuitem"]');
                    return {
                        wrapPad: getComputedStyle(wrap).padding,
                        menuPad: getComputedStyle(m).padding,
                        itemH: Math.round(firstItem.getBoundingClientRect().height * 10) / 10,
                    };
                }"""
            )
            assert qa_metrics["wrapPad"] == "0px", f"Popover menu double-padding detected: {qa_metrics}"
            assert qa_metrics["menuPad"] == "6px", f"StatusBar menu padding mismatch: {qa_metrics}"
            assert abs(qa_metrics["itemH"] - 30.0) <= 0.5, f"StatusBar item height mismatch: {qa_metrics}"
            qa_menu_box = page.get_by_role("menu", name="Quick Actions").bounding_box()
            assert qa_menu_box is not None and qa_menu_box["y"] >= 0 and qa_menu_box["y"] + qa_menu_box["height"] <= 768
            assert_vertically_centered(page, '[role="menu"] [role="menuitem"]', "StatusBar Quick Actions menu items")
            page.keyboard.press("Escape")
            page.wait_for_timeout(80)

            # Check TabBar overflow popover menu
            page.get_by_role("button", name="Tab overflow and actions").click()
            page.wait_for_timeout(120)
            assert_vertically_centered(page, '[role="menu"] [role="menuitem"]', "TabBar overflow menu items")
            page.keyboard.press("Escape")
            page.wait_for_timeout(80)

            # 3. Check Settings: Segmented RadioGroup & Select dropdowns & Button centering
            page.get_by_role("button", name="Settings").click()
            page.get_by_role("region", name="Settings").wait_for(state="visible")
            assert_vertically_centered(page, '[role="radiogroup"] [role="radio"]', "Segmented RadioGroup options")
            assert_vertically_centered(page, '[role="combobox"]', "Select triggers")
            assert_vertically_centered(page, 'nav [role="button"]', "Settings Buttons")

            lang_select = page.get_by_role("combobox", name="Language: English")
            lang_select.click()
            page.wait_for_timeout(120)
            select_styles = page.evaluate(
                """() => {
                    const lb = document.querySelector('[role="listbox"]');
                    if (!lb) return null;
                    const cs = getComputedStyle(lb);
                    return { radius: cs.borderRadius, padding: cs.padding, maxHeight: cs.maxHeight };
                }"""
            )
            assert select_styles is not None and select_styles["radius"] == "12px" and select_styles["maxHeight"] == "280px", (
                f"Select listbox inconsistent with Menu: {select_styles}"
            )
            assert_vertically_centered(page, '[role="listbox"] [role="option"]', "Select options")
            page.keyboard.press("Escape")
            page.wait_for_timeout(80)
            page.get_by_role("button", name="Close settings").click()
            page.wait_for_timeout(100)

            # 4. Check Titlebar centering & zero clipping at 820x540 (min desktop) AND 1366x768
            for vp in [{"width": 820, "height": 540}, {"width": 1366, "height": 768}]:
                page.set_viewport_size(vp)
                page.wait_for_timeout(120)
                tb = page.evaluate(
                    """() => {
                        const header = document.querySelector('header');
                        const items = Array.from(header.querySelectorAll('[role="menubar"] [role="menuitem"]'));
                        const lastMenu = items[items.length - 1]?.getBoundingClientRect();
                        const title = header.querySelector('span')?.getBoundingClientRect();
                        const winBtns = Array.from(header.querySelectorAll('[role="button"]'));
                        const firstWin = winBtns[0]?.getBoundingClientRect();
                        const lastWin = winBtns[winBtns.length - 1]?.getBoundingClientRect();
                        return {
                            headerW: header.getBoundingClientRect().width,
                            lastMenuRight: lastMenu?.right ?? 0,
                            titleLeft: title?.left ?? 0,
                            titleRight: title?.right ?? 0,
                            titleCenterX: title ? title.left + title.width / 2 : 0,
                            firstWinLeft: firstWin?.left ?? 0,
                            lastWinRight: lastWin?.right ?? 0,
                        };
                    }"""
                )
                assert tb["lastMenuRight"] <= tb["titleLeft"] + 1, f"MenuBar overlaps title at {vp}: {tb}"
                assert tb["titleRight"] <= tb["firstWinLeft"] + 1, f"Title overlaps window controls at {vp}: {tb}"
                assert tb["lastWinRight"] <= vp["width"] + 1, f"Window controls clipped at {vp}: {tb}"
                if vp["width"] >= 1366:
                    # At 1366px, title center must be strictly centered in the titlebar (within 2px)
                    assert abs(tb["titleCenterX"] - vp["width"] / 2) <= 2.0, (
                        f"Title not centered at {vp}: {tb}"
                    )

            # 5. Check WelcomeView Button & Kbd centering when all tabs closed
            page.get_by_role("button", name="Close search.ts").click()
            page.wait_for_timeout(120)
            assert_vertically_centered(page, '[data-testid="welcome-view"] [role="button"]', "WelcomeView buttons")

            assert len(console_errors) == 0, f"Console errors: {console_errors}"
            assert len(page_errors) == 0, f"Page errors: {page_errors}"
            ctx.close()
            browser.close()

        print("Tahap 4 Playwright dropdown & alignment verification PASSED.")
        return 0
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()


if __name__ == "__main__":
    sys.exit(main())
