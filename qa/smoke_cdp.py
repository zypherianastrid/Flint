"""Quick smoke test verifying real Tauri WebView2 CDP launch and __TAURI_INTERNALS__."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from qa.tools import ConsoleCollector, DomScanner, RustLogTail, ScreenshotHelper, launch_tauri_app  # noqa: E402


def main() -> int:
    session = launch_tauri_app(mode="dev", cdp_port=9222)
    try:
        console = ConsoleCollector(session.page)
        console.attach()
        scanner = DomScanner(session.page)
        shots = ScreenshotHelper(ROOT / "qa" / "screenshots" / "smoke")
        logs = RustLogTail(session.log_path, session.e2e_data_dir)

        info = session.page.evaluate(
            """async () => {
              const internals = typeof window.__TAURI_INTERNALS__;
              const invoke = window.__TAURI_INTERNALS__?.invoke;
              const appInfo = invoke ? await invoke('get_app_info') : null;
              const e2e = invoke ? await invoke('is_e2e_mode') : null;
              return { internals, appInfo, e2e };
            }"""
        )
        print("Tauri runtime check:", info)
        assert info["internals"] != "undefined", "Missing __TAURI_INTERNALS__"
        assert info["e2e"] is True, f"Expected is_e2e_mode=True, got {info['e2e']}"

        dom = scanner.scan_dom_invariants()
        print("DOM scan:", dom)
        shot = shots.capture(session.page, "smoke_dev")
        print("Screenshot saved:", shot)

        console_errs = console.all_errors()
        rust_scan = logs.scan()
        print("Console errors:", console_errs)
        print("Rust scan:", rust_scan)
        print(f"Startup elapsed: {session.startup_ms:.0f} ms")
        return 0
    finally:
        session.close()


if __name__ == "__main__":
    raise SystemExit(main())
