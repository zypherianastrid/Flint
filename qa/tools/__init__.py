"""Reusable QA tools for live Tauri WebView2 CDP testing."""

from .connect_cdp import TauriAppSession, connect_cdp, launch_tauri_app, set_e2e_dialogs
from .console_collector import ConsoleCollector
from .dom_scanner import DomScanner
from .fallback_browser import FallbackBrowserSession, launch_fallback_browser
from .rust_log_tail import RustLogTail
from .screenshot_helper import ScreenshotHelper

__all__ = [
    "ConsoleCollector",
    "DomScanner",
    "FallbackBrowserSession",
    "RustLogTail",
    "ScreenshotHelper",
    "TauriAppSession",
    "connect_cdp",
    "launch_fallback_browser",
    "launch_tauri_app",
    "set_e2e_dialogs",
]
