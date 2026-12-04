from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SVG_PATH = ROOT / "public" / "logo.svg"
OUT_PNG = Path(r"C:\Users\Administrator\.gemini\antigravity\brain\0da8b80e-5650-433f-a50d-3a7d9d142a73\scratch\notepadpeak-icon-1024.png")


def main() -> None:
    OUT_PNG.parent.mkdir(parents=True, exist_ok=True)
    svg_markup = SVG_PATH.read_text(encoding="utf-8")
    html = f"""<!doctype html>
<html>
  <body style="margin:0;padding:0;width:1024px;height:1024px;background:transparent;display:flex;align-items:center;justify-content:center;overflow:hidden;">
    <div style="width:1024px;height:1024px;">{svg_markup.replace('width="64"', 'width="1024"').replace('height="64"', 'height="1024"')}</div>
  </body>
</html>"""
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1024, "height": 1024}, device_scale_factor=1)
        page.set_content(html)
        page.screenshot(path=str(OUT_PNG), omit_background=True)
        browser.close()
    print(f"Rendered {OUT_PNG} ({OUT_PNG.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
