"""Screenshot capture and baseline comparison helper."""

from __future__ import annotations

from pathlib import Path

from playwright.sync_api import Page


class ScreenshotHelper:
    def __init__(self, screenshots_dir: Path, baseline_dir: Path | None = None) -> None:
        self.screenshots_dir = screenshots_dir
        self.baseline_dir = baseline_dir
        self.screenshots_dir.mkdir(parents=True, exist_ok=True)
        if self.baseline_dir is not None:
            self.baseline_dir.mkdir(parents=True, exist_ok=True)
        self.captured: list[Path] = []

    def capture(self, page: Page, name: str, *, save_baseline: bool = False) -> Path:
        safe = name if name.endswith(".png") else f"{name}.png"
        out = self.screenshots_dir / safe
        out.parent.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(out))
        assert out.exists() and out.stat().st_size > 0, f"Screenshot empty or missing: {out}"
        self.captured.append(out)
        if save_baseline and self.baseline_dir is not None:
            base = self.baseline_dir / safe
            base.parent.mkdir(parents=True, exist_ok=True)
            base.write_bytes(out.read_bytes())
        return out
