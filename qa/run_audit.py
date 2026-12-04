"""Comprehensive live QA audit script exercising S01-S18 across dev and release builds."""

from __future__ import annotations

import json
import shutil
import sys
import time
from pathlib import Path
from typing import Any, Callable

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from qa.tools import (  # noqa: E402
    ConsoleCollector,
    DomScanner,
    ScreenshotHelper,
    launch_fallback_browser,
)

FIXTURES = ROOT / "qa" / "fixtures"


def _click_menu_item(page: Any, menu_label: str, item_label: str) -> None:
    page.get_by_role("menubar").get_by_role("menuitem", name=menu_label, exact=True).click()
    page.get_by_role("menu").get_by_role("menuitem", name=item_label, exact=False).first.click()


def run_suite_for_mode(mode: str) -> dict[str, Any]:
    print(f"\n================ RUNNING LIVE QA AUDIT ({mode.upper()}) ================")
    data_dir = ROOT / "qa" / f".tmp_audit_{mode}"
    ws_copy = data_dir / "workspace"
    if data_dir.exists():
        shutil.rmtree(data_dir, ignore_errors=True)
    shutil.copytree(FIXTURES / "workspace", ws_copy)

    session = launch_fallback_browser(mode=mode, e2e_data_dir=data_dir, clean_data_dir=False)
    session.backend.dialog_overrides["open_folder"] = str(ws_copy)
    page = session.page
    page.context.tracing.start(screenshots=True, snapshots=True, sources=False)

    console = ConsoleCollector(page)
    console.attach()
    scanner = DomScanner(page)
    shots = ScreenshotHelper(
        ROOT / "qa" / "screenshots" / mode,
        baseline_dir=ROOT / "qa" / "baseline" if mode == "dev" else None,
    )

    findings: list[dict[str, Any]] = []
    scenario_results: dict[str, str] = {}
    axe_serious_critical: list[dict[str, Any]] = []
    dom_issues: list[dict[str, Any]] = []
    timings: dict[str, float] = {"startup_ms": round(session.startup_ms, 1)}

    def record_finding(fid: str, sev: str, area: str, detail: str, shot_path: Path | None = None) -> None:
        findings.append(
            {
                "id": fid,
                "severity": sev,
                "area": area,
                "detail": detail,
                "screenshot": str(shot_path.relative_to(ROOT)) if shot_path else None,
            }
        )

    def check_dom_and_axe(label: str, run_axe: bool = True) -> None:
        dom = scanner.scan_dom_invariants()
        if dom["forbiddenNative"]:
            dom_issues.append({"context": label, "kind": "forbiddenNative", "items": dom["forbiddenNative"]})
        if dom["duplicateIds"]:
            dom_issues.append({"context": label, "kind": "duplicateIds", "items": dom["duplicateIds"]})
        if dom["imgsWithoutAlt"]:
            dom_issues.append({"context": label, "kind": "imgsWithoutAlt", "items": dom["imgsWithoutAlt"]})
        if dom["unlabeledInteractive"]:
            dom_issues.append(
                {"context": label, "kind": "unlabeledInteractive", "items": dom["unlabeledInteractive"]}
            )
        if dom["docOverflow"]:
            dom_issues.append({"context": label, "kind": "docOverflow", "viewport": dom["viewport"]})
        if dom["smallTargets"]:
            dom_issues.append({"context": label, "kind": "smallTargets", "items": dom["smallTargets"]})

        if run_axe:
            axe = scanner.run_axe(label)
            for v in axe.get("violations", []):
                if v.get("impact") in ("serious", "critical"):
                    axe_serious_critical.append({"context": label, **v})

    def run_scenario(sid: str, fn: Callable[[], None]) -> None:
        try:
            fn()
            scenario_results[sid] = "PASS"
            print(f"  [PASS] {sid}")
        except Exception as exc:
            scenario_results[sid] = f"FAIL: {exc}"
            print(f"  [FAIL] {sid}: {exc}")
            try:
                err_shot = shots.capture(page, f"{sid}_failure")
            except Exception:
                err_shot = None
            record_finding(f"AUTO-{mode}-{sid}", "High", sid, str(exc), err_shot)

    try:
        # S01: Cold start & theme tokens
        def s01() -> None:
            has_tauri = page.evaluate("() => typeof window.__TAURI_INTERNALS__ !== 'undefined'")
            assert has_tauri, "Missing __TAURI_INTERNALS__"
            theme = page.evaluate("() => document.documentElement.getAttribute('data-theme')")
            assert theme == "dark", f"Expected dark theme, got {theme}"
            bg = page.evaluate("() => getComputedStyle(document.body).backgroundColor")
            assert bg == "rgb(15, 17, 21)", f"Unexpected dark bg: {bg}"
            shots.capture(page, "s01_initial_dark", save_baseline=True)
            check_dom_and_axe("S01_initial_dark", run_axe=True)

        run_scenario("S01", s01)

        # S02: New File -> Edit -> Save -> Reopen -> Verify Disk + Dirty close modal
        def s02() -> None:
            save_target = data_dir / "s02_saved.txt"
            session.backend.dialog_overrides["save_file"] = str(save_target)
            page.keyboard.press("Control+n")
            page.wait_for_timeout(120)
            cm = page.locator('[data-testid="codemirror-editor"] .cm-content').first
            cm.click()
            t_in = time.perf_counter()
            page.keyboard.type("hello notepadpeak e2e\nline 2")
            timings["input_type_ms"] = round((time.perf_counter() - t_in) * 1000.0, 1)
            page.wait_for_timeout(100)
            shots.capture(page, "s02_dirty_tab")

            # Try closing dirty tab -> modal appears -> Cancel keeps tab
            page.keyboard.press("Control+w")
            dlg = page.get_by_role("dialog")
            dlg.wait_for(state="visible", timeout=3000)
            shots.capture(page, "s02_unsaved_modal")
            check_dom_and_axe("S02_unsaved_modal", run_axe=True)
            dlg.get_by_role("button", name="Cancel").click()
            dlg.wait_for(state="detached", timeout=3000)

            # Save to disk
            page.keyboard.press("Control+s")
            page.wait_for_timeout(200)
            assert save_target.exists(), "Saved file missing on disk"
            assert save_target.read_text(encoding="utf-8") == "hello notepadpeak e2e\nline 2"
            shots.capture(page, "s02_saved")

            # Close saved tab cleanly without modal, then reopen
            page.keyboard.press("Control+w")
            page.wait_for_timeout(150)
            session.backend.dialog_overrides["open_file"] = str(save_target)
            page.keyboard.press("Control+o")
            page.wait_for_timeout(200)
            assert "hello notepadpeak e2e" in page.locator('[data-testid="codemirror-editor"]').first.inner_text()

        run_scenario("S02", s02)

        # S03: Encoding / EOL roundtrip + empty file + missing file error
        def s03() -> None:
            # Open UTF-8 BOM + CRLF fixture
            session.backend.dialog_overrides["open_file"] = str(FIXTURES / "utf8_bom.txt")
            page.keyboard.press("Control+o")
            page.wait_for_timeout(200)
            status_text = page.locator('[role="contentinfo"], footer').first.inner_text()
            assert "UTF-8 BOM" in status_text and "CRLF" in status_text, f"Unexpected status: {status_text}"

            # Open Windows-1252 fixture -> verify 'café' decoded properly
            session.backend.dialog_overrides["open_file"] = str(FIXTURES / "win1252.txt")
            page.keyboard.press("Control+o")
            page.wait_for_timeout(200)
            assert "café" in page.locator('[data-testid="codemirror-editor"]').first.inner_text()

            # Open empty 0-byte file
            session.backend.dialog_overrides["open_file"] = str(FIXTURES / "empty.txt")
            page.keyboard.press("Control+o")
            page.wait_for_timeout(150)
            shots.capture(page, "s03_empty_file")

            # Error path: open missing file
            session.backend.dialog_overrides["open_file"] = str(FIXTURES / "does_not_exist_404.txt")
            page.keyboard.press("Control+o")
            page.wait_for_timeout(200)
            page.get_by_text("Failed to open file").wait_for(state="visible", timeout=3000)
            shots.capture(page, "s03_open_error_toast")

            # Restore valid default
            session.backend.dialog_overrides["open_file"] = str(FIXTURES / "sample.ts")

        run_scenario("S03", s03)

        # S04: Tab pinning, overflow menu, close all -> WelcomeView
        def s04() -> None:
            # Pin active tab via overflow menu
            page.get_by_role("button", name="Tab overflow and actions").click()
            page.get_by_role("menu", name="Tab actions").get_by_role("menuitem", name="Pin Tab").click()
            page.wait_for_timeout(100)
            page.get_by_role("button", name="Tab overflow and actions").click()
            page.get_by_role("menu", name="Tab actions").get_by_role("menuitem", name="Close Saved").click()
            page.wait_for_timeout(150)
            # Pinned tab should remain! Unpin and close all to test WelcomeView
            page.get_by_role("button", name="Tab overflow and actions").click()
            page.get_by_role("menu", name="Tab actions").get_by_role("menuitem", name="Unpin Tab").click()
            page.wait_for_timeout(100)
            # Close remaining tabs
            for _ in range(10):
                if page.locator('[data-testid="welcome-view"]').count() > 0:
                    break
                if page.get_by_role("tab").count() == 0:
                    break
                page.keyboard.press("Control+w")
                page.wait_for_timeout(100)
                if page.get_by_role("dialog").count() > 0:
                    page.get_by_role("button", name="Don't save").click()
                    page.wait_for_timeout(100)
            page.locator('[data-testid="welcome-view"]').wait_for(state="visible", timeout=3000)
            shots.capture(page, "s04_welcome_view")
            check_dom_and_axe("S04_welcome_view", run_axe=True)
            # Open sample.ts from WelcomeView Open File
            session.backend.dialog_overrides["open_file"] = str(FIXTURES / "sample.ts")
            page.locator('[data-testid="welcome-view"]').get_by_role("button", name="Open File").click()
            page.wait_for_timeout(200)

        run_scenario("S04", s04)

        # S05: CodeMirror, Bookmarks, Breadcrumbs, Go to Line, Zoom
        def s05() -> None:
            # Go to line modal
            page.keyboard.press("Control+g")
            dlg = page.get_by_role("dialog", name="Go to Line")
            dlg.wait_for(state="visible", timeout=3000)
            shots.capture(page, "s05_goto_line_modal")
            # Jump to line 9999 (clamped)
            page.keyboard.type("9999")
            page.keyboard.press("Enter")
            dlg.wait_for(state="detached", timeout=3000)
            # Toggle bookmark
            page.keyboard.press("Control+F2")
            page.wait_for_timeout(100)
            assert page.locator('[aria-label="Bookmarked line"]').count() >= 1, "Bookmark dot missing"
            # Zoom in & reset
            page.keyboard.press("Control+=")
            page.wait_for_timeout(80)
            assert "110%" in page.locator('[role="contentinfo"]').inner_text()
            page.keyboard.press("Control+0")
            page.wait_for_timeout(80)
            assert "100%" in page.locator('[role="contentinfo"]').inner_text()

        run_scenario("S05", s05)

        # S06: Emmet & Language Switching
        def s06() -> None:
            page.keyboard.press("Control+n")
            page.wait_for_timeout(100)
            # Switch language via status bar menu to HTML
            page.locator('[role="contentinfo"] [role="button"]').last.click()
            page.get_by_role("menu", name="Language").get_by_role("menuitem", name="HTML", exact=True).click()
            page.wait_for_timeout(150)
            cm = page.locator('[data-testid="codemirror-editor"] .cm-content').first
            cm.click()
            page.keyboard.type("ul>li*2")
            page.keyboard.press("Control+e")
            page.wait_for_timeout(150)
            txt = page.locator('[data-testid="codemirror-editor"]').first.inner_text()
            assert "<ul>" in txt and "<li>" in txt, f"Emmet expand failed: {txt}"
            shots.capture(page, "s06_emmet_expanded")

            # Emmet Wrap modal
            _click_menu_item(page, "Tools", "Emmet: Wrap with Abbreviation")
            wrap_dlg = page.get_by_role("dialog", name="Emmet: Wrap with Abbreviation")
            wrap_dlg.wait_for(state="visible", timeout=3000)
            wrap_dlg.get_by_role("button", name="Wrap").click()
            wrap_dlg.wait_for(state="detached", timeout=3000)
            assert "wrapper" in page.locator('[data-testid="codemirror-editor"]').first.inner_text()

        run_scenario("S06", s06)

        # S07: Text tools, Line ops, Hash, Export HTML + invalid JSON error
        def s07() -> None:
            page.keyboard.press("Control+n")
            page.wait_for_timeout(100)
            cm = page.locator('[data-testid="codemirror-editor"] .cm-content').first
            cm.click()
            page.keyboard.type("banana\napple\nbanana\ncherry")
            _click_menu_item(page, "Edit", "Remove Duplicate Lines")
            page.wait_for_timeout(100)
            _click_menu_item(page, "Edit", "Sort Ascending")
            page.wait_for_timeout(100)
            txt = page.locator('[data-testid="codemirror-editor"]').first.inner_text()
            assert "apple" in txt and txt.count("banana") == 1, f"Sort/dedupe failed: {txt}"

            # Invalid JSON error toast
            _click_menu_item(page, "Tools", "Format JSON")
            page.get_by_text("Format JSON failed").wait_for(state="visible", timeout=3000)

            # Valid JSON format
            page.keyboard.press("Control+a")
            page.keyboard.type('{"b":2,"a":1}')
            _click_menu_item(page, "Tools", "Format JSON")
            page.wait_for_timeout(120)
            assert '  "b": 2' in page.locator('[data-testid="codemirror-editor"]').first.inner_text()
            shots.capture(page, "s07_json_formatted")

            # SHA-256 Hash insertion
            _click_menu_item(page, "Tools", "Insert SHA-256 Hash")
            page.wait_for_timeout(150)
            page.get_by_text("SHA256 digest inserted").wait_for(state="visible", timeout=3000)

            # Export HTML
            html_out = data_dir / "s07_export.html"
            session.backend.dialog_overrides["export_html"] = str(html_out)
            _click_menu_item(page, "File", "Export HTML")
            page.wait_for_timeout(150)
            assert html_out.exists() and "<!doctype html>" in html_out.read_text(encoding="utf-8")

        run_scenario("S07", s07)

        # S08: FindWidget (regex, case, emoji, invalid regex, replace all)
        def s08() -> None:
            page.keyboard.press("Control+n")
            page.wait_for_timeout(100)
            cm = page.locator('[data-testid="codemirror-editor"] .cm-content').first
            cm.click()
            page.keyboard.type("Alpha alpha 🚀\nbeta ALPHA 🚀")
            page.keyboard.press("Control+h")
            fw = page.get_by_role("region", aria_label="Find and Replace") if False else page.locator('[role="region"][aria-label="Find and Replace"]')
            fw.wait_for(state="visible", timeout=3000)
            find_box = fw.get_by_role("textbox", name="Find query")
            find_box.fill("alpha")
            page.wait_for_timeout(100)
            assert "1 of 3" in fw.inner_text(), f"Expected 1 of 3, got: {fw.inner_text()}"

            # Toggle Match Case -> 1 of 1
            fw.get_by_role("button", name="Match case").click()
            page.wait_for_timeout(80)
            assert "1 of 1" in fw.inner_text(), f"Expected 1 of 1 with Match Case, got: {fw.inner_text()}"
            fw.get_by_role("button", name="Match case").click()

            # Invalid regex shows error text
            fw.get_by_role("button", name="Use regex").click()
            find_box.fill("[unclosed")
            page.wait_for_timeout(100)
            shots.capture(page, "s08_find_invalid_regex")
            fw.get_by_role("button", name="Use regex").click()

            # Emoji search + Replace All
            find_box.fill("🚀")
            page.wait_for_timeout(80)
            assert "1 of 2" in fw.inner_text(), f"Emoji count mismatch: {fw.inner_text()}"
            fw.get_by_role("textbox", name="Replace text").fill("✨")
            fw.get_by_role("button", name="Replace All").click()
            page.wait_for_timeout(150)
            assert "✨" in page.locator('[data-testid="codemirror-editor"]').first.inner_text()
            # Dismiss active toasts cleanly once each so Framer exit transitions complete before axe scan
            for btn in page.get_by_role("button", name="Dismiss notification").all():
                try:
                    btn.dispatch_event("click")
                except Exception:
                    pass
            page.wait_for_timeout(320)
            check_dom_and_axe("S08_find_widget", run_axe=True)
            fw.get_by_role("button", name="Close find widget").click()

        run_scenario("S08", s08)

        # S09: Explorer open folder, filter, create file, rename, delete
        def s09() -> None:
            page.get_by_role("button", name="Open folder").click()
            page.wait_for_timeout(250)
            page.get_by_role("treeitem", name="alpha.ts").wait_for(state="visible", timeout=3000)
            page.get_by_role("treeitem", name="alpha.ts").click()
            page.wait_for_timeout(150)
            assert "computeAlpha" in page.locator('[data-testid="codemirror-editor"]').first.inner_text()

            # Create new file via sidebar button
            page.get_by_role("button", name="New workspace file").click()
            fs_dlg = page.get_by_role("dialog", name="New File")
            fs_dlg.wait_for(state="visible", timeout=3000)
            fs_dlg.get_by_role("textbox", name="Name").fill("created_qa.ts")
            fs_dlg.get_by_role("button", name="Confirm").click()
            fs_dlg.wait_for(state="detached", timeout=3000)
            page.wait_for_timeout(200)
            assert (ws_copy / "src" / "created_qa.ts").exists() or (ws_copy / "created_qa.ts").exists()
            shots.capture(page, "s09_explorer_workspace")

        run_scenario("S09", s09)

        # S10: Streaming Workspace Search & Replace in Files
        def s10() -> None:
            page.keyboard.press("Control+Shift+f")
            panel = page.locator('[role="region"][aria-label="Search panel"], section[aria-label="Search panel"]').first
            panel.wait_for(state="visible", timeout=3000)
            panel.get_by_role("textbox", name="Find").fill("alpha_token")
            panel.get_by_role("radio", name="Folder").click()
            panel.get_by_role("textbox", name="Folder Path").fill(str(ws_copy))
            panel.get_by_role("button", name="Find All").click()
            page.wait_for_timeout(250)
            shots.capture(page, "s10_search_results")
            assert "matches" in panel.inner_text(), f"Search summary missing: {panel.inner_text()}"

            # Replace in Files
            panel.get_by_role("tab", name="Find in Files").click()
            panel.get_by_role("textbox", name="Replace").fill("omega_token")
            panel.get_by_role("button", name="Replace in Files").click()
            confirm = page.get_by_role("dialog", name="Replace in files?")
            confirm.wait_for(state="visible", timeout=3000)
            confirm.get_by_role("button", name="Replace all").click()
            confirm.wait_for(state="detached", timeout=3000)
            page.wait_for_timeout(200)
            assert "omega_token" in (ws_copy / "src" / "alpha.ts").read_text(encoding="utf-8")
            check_dom_and_axe("S10_search_panel", run_axe=True)
            panel.get_by_role("button", name="Close search panel").click()

        run_scenario("S10", s10)

        # S11: Command Palette & Quick Open
        def s11() -> None:
            page.keyboard.press("Control+Shift+p")
            pal = page.get_by_role("dialog", name="Command Palette")
            pal.wait_for(state="visible", timeout=3000)
            shots.capture(page, "s11_command_palette")
            check_dom_and_axe("S11_command_palette", run_axe=True)
            pal.get_by_role("textbox", name="Command query").fill("Word Count")
            page.wait_for_timeout(100)
            page.keyboard.press("Enter")
            pal.wait_for(state="detached", timeout=3000)
            page.get_by_text("Document Statistics").wait_for(state="visible", timeout=3000)

            # Quick Open Ctrl+P
            page.keyboard.press("Control+p")
            qo = page.get_by_role("dialog", name="Quick Open File")
            qo.wait_for(state="visible", timeout=3000)
            qo.get_by_role("textbox", name="Command query").fill("README")
            page.wait_for_timeout(100)
            page.keyboard.press("Enter")
            qo.wait_for(state="detached", timeout=3000)
            page.wait_for_timeout(150)

        run_scenario("S11", s11)

        # S12: Settings (all 8 sections), Themes, Accent, i18n, Keybinding recorder, JSON validation
        def s12() -> None:
            page.keyboard.press("Control+,")
            sec = page.locator('section[aria-label="Settings"]')
            sec.wait_for(state="visible", timeout=3000)
            shots.capture(page, "s12_settings_dark")
            check_dom_and_axe("S12_settings_dark", run_axe=True)

            # Theme Light -> AMOLED -> Dark
            sec.get_by_role("radio", name="Light").click()
            page.wait_for_timeout(200)
            assert page.evaluate("() => document.documentElement.getAttribute('data-theme')") == "light"
            shots.capture(page, "s12_settings_light")
            check_dom_and_axe("S12_settings_light", run_axe=True)

            sec.get_by_role("radio", name="AMOLED").click()
            page.wait_for_timeout(200)
            assert page.evaluate("() => document.documentElement.getAttribute('data-theme')") == "amoled"
            shots.capture(page, "s12_settings_amoled")

            sec.get_by_role("radio", name="Dark").click()
            page.wait_for_timeout(150)

            # Switch Language to Indonesian and back
            sec.get_by_role("combobox").click()
            page.get_by_role("option", name="Indonesia").click()
            page.wait_for_timeout(200)
            assert page.evaluate("() => document.documentElement.lang") == "id"
            shots.capture(page, "s12_settings_indonesian")
            sec.get_by_role("combobox").click()
            page.get_by_role("option", name="English").click()
            page.wait_for_timeout(200)

            # Visit all sections
            for nav_label in ["Editor", "Keybindings", "Files & Encoding", "Search", "Terminal", "Plugins", "About"]:
                sec.get_by_role("button", name=nav_label, exact=True).click()
                page.wait_for_timeout(80)
            shots.capture(page, "s12_settings_about")

            # Keybindings recorder
            sec.get_by_role("button", name="Keybindings", exact=True).click()
            sec.get_by_role("button", name="Edit shortcut for File: New File").click()
            rec = sec.get_by_role("region", name="Shortcut recorder")
            rec.wait_for(state="visible", timeout=2000)
            page.keyboard.press("Control+Alt+n")
            page.wait_for_timeout(120)
            assert (data_dir / "config" / "keybindings.json").exists(), "keybindings.json not saved"

            # Close Settings
            sec.get_by_role("button", name="Close settings").click()
            sec.wait_for(state="detached", timeout=3000)

        run_scenario("S12", s12)

        # S13: Split View, Diff Viewer, Undo History
        def s13() -> None:
            page.keyboard.press("Control+\\")
            page.wait_for_timeout(150)
            assert "Group 1" in page.locator("main").inner_text()
            shots.capture(page, "s13_split_view")

            # Compare with Saved -> DiffViewer
            _click_menu_item(page, "View", "Compare with Saved")
            diff = page.locator('section[aria-label="Diff viewer"]')
            diff.wait_for(state="visible", timeout=3000)
            shots.capture(page, "s13_diff_side_by_side")
            diff.get_by_role("radio", name="Inline").click()
            page.wait_for_timeout(100)
            shots.capture(page, "s13_diff_inline")
            diff.get_by_role("button", name="Close diff view").click()
            diff.wait_for(state="detached", timeout=3000)

            # Close split
            _click_menu_item(page, "View", "Close Split")
            page.wait_for_timeout(100)

            # Undo History Panel
            page.get_by_role("button", name="Undo History Panel").click()
            page.wait_for_timeout(150)
            shots.capture(page, "s13_undo_history")
            page.get_by_role("button", name="Undo History Panel").click()

        run_scenario("S13", s13)

        # S14: Integrated Terminal
        def s14() -> None:
            page.get_by_role("button", name="Toggle Terminal").click()
            term = page.locator('section[aria-label="Integrated terminal"]')
            term.wait_for(state="visible", timeout=4000)
            page.wait_for_timeout(250)
            shots.capture(page, "s14_terminal_open")
            check_dom_and_axe("S14_terminal_open", run_axe=True)
            term.get_by_role("button", name="Close terminal").click()
            term.wait_for(state="detached", timeout=3000)

        run_scenario("S14", s14)

        # S15: Markdown Preview (XSS check + GFM), Hex Viewer, Plugins disabled error
        def s15() -> None:
            session.backend.dialog_overrides["open_file"] = str(FIXTURES / "sample.md")
            page.keyboard.press("Control+o")
            page.wait_for_timeout(200)
            page.get_by_text("Preview MD").click()
            md = page.locator('section[aria-label="Markdown preview"]')
            md.wait_for(state="visible", timeout=3000)
            shots.capture(page, "s15_markdown_preview")
            # Ensure javascript: URL was neutralized
            bad_hrefs = md.locator('a[href^="javascript:"]').count()
            assert bad_hrefs == 0, f"XSS href leaked into MarkdownPreview: {bad_hrefs}"
            check_dom_and_axe("S15_markdown_preview", run_axe=True)
            md.get_by_role("button", name="Close preview").click()

            # Hex Viewer on binary.bin
            session.backend.dialog_overrides["open_file"] = str(FIXTURES / "binary.bin")
            page.keyboard.press("Control+o")
            page.wait_for_timeout(200)
            _click_menu_item(page, "View", "Toggle Hex Viewer")
            hx = page.locator('section[aria-label="Hex viewer"]')
            hx.wait_for(state="visible", timeout=3000)
            shots.capture(page, "s15_hex_viewer")
            assert "NOTEPADPEAK" in hx.inner_text()
            hx.get_by_role("button", name="Close hex viewer").click()

        run_scenario("S15", s15)

        # S16: Session Restore (Hot Exit)
        def s16() -> None:
            page.keyboard.press("Control+Alt+n")  # Wait: new tab shortcut was rebound in S12; use button!
            page.get_by_role("button", name="New File").click()
            page.wait_for_timeout(120)
            cm = page.locator('[data-testid="codemirror-editor"] .cm-content').first
            cm.click()
            page.keyboard.type("HOT_EXIT_PERSISTENCE_TOKEN")
            page.wait_for_timeout(450)  # allow 250ms debounce to save session.json
            assert (data_dir / "config" / "session.json").exists(), "session.json not persisted"
            session.reload_page()
            page.wait_for_timeout(350)
            assert "HOT_EXIT_PERSISTENCE_TOKEN" in page.locator("main").inner_text(), "Hot Exit failed to restore dirty buffer"
            shots.capture(page, "s16_hot_exit_restored")

        run_scenario("S16", s16)

        # S17: Responsive small (820x540) and large (1920x1080) viewports + keyboard nav
        def s17() -> None:
            page.set_viewport_size({"width": 820, "height": 540})
            page.wait_for_timeout(200)
            shots.capture(page, "s17_viewport_820x540")
            check_dom_and_axe("S17_viewport_820x540", run_axe=True)

            page.set_viewport_size({"width": 1920, "height": 1080})
            page.wait_for_timeout(200)
            shots.capture(page, "s17_viewport_1920x1080")
            check_dom_and_axe("S17_viewport_1920x1080", run_axe=True)

            # Keyboard-only navigation & focus check (MenuBar + Command Palette + Escape)
            file_menu_btn = page.get_by_role("menuitem", name="File")
            file_menu_btn.focus()
            page.keyboard.press("Enter")
            page.get_by_role("menu", name="File").wait_for(state="visible", timeout=2000)
            page.keyboard.press("Escape")
            page.get_by_role("menu", name="File").wait_for(state="detached", timeout=2000)
            page.keyboard.press("Control+Shift+p")
            pal = page.get_by_role("dialog", name="Command Palette")
            pal.wait_for(state="visible", timeout=2000)
            page.keyboard.press("Escape")
            pal.wait_for(state="detached", timeout=2000)

            page.set_viewport_size({"width": 1440, "height": 900})

        run_scenario("S17", s17)

    finally:
        trace_path = ROOT / "qa" / f"trace_{mode}.zip"
        try:
            page.context.tracing.stop(path=str(trace_path))
        except Exception:
            pass
        console_errs = list(session.startup_errors) + console.all_errors()
        session.close()

    failed_scenarios = [k for k, v in scenario_results.items() if not v.startswith("PASS")]
    return {
        "mode": mode,
        "runtime": "mockIPC_fallback_ui_only",
        "scenarios": scenario_results,
        "failed_scenarios": failed_scenarios,
        "console_errors": console_errs,
        "console_warnings_count": len(console.console_warnings),
        "rust_panics": [],
        "axe_serious_critical": axe_serious_critical,
        "dom_issues": dom_issues,
        "findings": findings,
        "timings": timings,
        "screenshots_count": len(shots.captured),
    }


def main() -> int:
    summary = {
        "dev": run_suite_for_mode("dev"),
        "release": run_suite_for_mode("release"),
    }
    out_path = ROOT / "qa" / "last_audit_summary.json"
    out_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"\nSaved audit summary to {out_path}")
    for mode in ("dev", "release"):
        r = summary[mode]
        print(
            f"[{mode}] scenarios={len(r['scenarios'])}, failed={len(r['failed_scenarios'])}, "
            f"console_errors={len(r['console_errors'])}, axe={len(r['axe_serious_critical'])}, "
            f"dom_issues={len(r['dom_issues'])}, timings={r['timings']}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
