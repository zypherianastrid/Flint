import subprocess
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
ARTIFACTS = Path(r"C:\Users\Administrator\.gemini\antigravity\brain\0da8b80e-5650-433f-a50d-3a7d9d142a73")
PORT = 4180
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
        with urllib.request.urlopen(f"{URL}/logo.svg", timeout=3) as resp:
            assert resp.status == 200
            svg_body = resp.read().decode("utf-8")
            assert "<svg" in svg_body and "npPeakMain" in svg_body, "Invalid /logo.svg response"

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1.5)
            page = context.new_page()
            errors: list[str] = []
            page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
            page.on("console", lambda msg: errors.append(f"console.{msg.type}: {msg.text}") if msg.type == "error" else None)

            page.goto(URL, wait_until="networkidle")
            page.wait_for_selector('[data-testid="notepadpeak-shell"]', timeout=15000)

            # Close initial tab to show WelcomeView with 44px BrandLogo
            page.keyboard.press("Control+w")
            page.wait_for_selector('[data-testid="welcome-view"]', timeout=5000)
            logos = page.locator("header svg, [data-testid='welcome-view'] svg").count()
            assert logos >= 2, f"Expected titlebar & welcome SVG logos, got {logos}"
            assert page.evaluate("() => document.querySelectorAll('button, input, select, textarea, dialog').length") == 0
            page.screenshot(path=str(ARTIFACTS / "logo-welcome-dark.png"))

            # Switch to Light theme and check Settings -> About
            page.get_by_label("Cycle theme").click()
            page.wait_for_timeout(150)
            page.screenshot(path=str(ARTIFACTS / "logo-welcome-light.png"))

            page.keyboard.press("Control+,")
            page.wait_for_selector('[aria-label="Settings"]', timeout=5000)
            page.get_by_role("button", name="About").click()
            page.wait_for_timeout(200)
            assert page.get_by_role("img", name="NotepadPeak logo").is_visible()
            page.screenshot(path=str(ARTIFACTS / "logo-settings-about.png"))

            assert not errors, f"Errors observed: {errors}"
            browser.close()
        print("Playwright custom SVG logo verification PASSED.")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


if __name__ == "__main__":
    main()
