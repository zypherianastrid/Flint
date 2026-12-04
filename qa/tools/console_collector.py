"""Collects console errors, unhandled rejections, CSP violations, and capability denials."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from playwright.sync_api import ConsoleMessage, Page, Request, Response

CAPABILITY_OR_CSP_KEYWORDS = (
    "content security policy",
    "not allowed",
    "permission denied",
    "capabilities",
    "refused to",
)


@dataclass
class ConsoleCollector:
    page: Page
    console_errors: list[str] = field(default_factory=list)
    console_warnings: list[str] = field(default_factory=list)
    page_errors: list[str] = field(default_factory=list)
    security_or_capability_errors: list[str] = field(default_factory=list)
    failed_requests: list[str] = field(default_factory=list)

    def attach(self) -> None:
        self.page.on("console", self._on_console)
        self.page.on("pageerror", self._on_pageerror)
        self.page.on("requestfailed", self._on_requestfailed)
        self.page.on("response", self._on_response)
        self._install_page_listeners()

    def _install_page_listeners(self) -> None:
        try:
            self.page.evaluate(
                """() => {
                  if (window.__qaListenersInstalled) return;
                  window.__qaListenersInstalled = true;
                  window.__qaRuntimeErrors = [];
                  window.__qaCspViolations = [];
                  window.addEventListener('error', (ev) => {
                    window.__qaRuntimeErrors.push(String(ev.message || ev.error || 'window.error'));
                  });
                  window.addEventListener('unhandledrejection', (ev) => {
                    window.__qaRuntimeErrors.push('unhandledrejection: ' + String(ev.reason));
                  });
                  document.addEventListener('securitypolicyviolation', (ev) => {
                    window.__qaCspViolations.push(
                      `CSP ${ev.violatedDirective} blocked ${ev.blockedURI || 'inline'}`
                    );
                  });
                }"""
            )
        except Exception:
            pass

    def _on_console(self, msg: ConsoleMessage) -> None:
        text = msg.text
        lower = text.lower()
        if any(k in lower for k in CAPABILITY_OR_CSP_KEYWORDS):
            self.security_or_capability_errors.append(f"[{msg.type}] {text}")
        if msg.type == "error":
            self.console_errors.append(text)
        elif msg.type == "warning":
            self.console_warnings.append(text)

    def _on_pageerror(self, err: Any) -> None:
        text = str(err)
        self.page_errors.append(text)
        lower = text.lower()
        if any(k in lower for k in CAPABILITY_OR_CSP_KEYWORDS):
            self.security_or_capability_errors.append(f"[pageerror] {text}")

    def _on_requestfailed(self, req: Request) -> None:
        failure = req.failure or "unknown"
        # Ignore cancelled Vite HMR websockets or aborted downloads if harmless, record everything else
        self.failed_requests.append(f"{req.method} {req.url} -> {failure}")

    def _on_response(self, resp: Response) -> None:
        if resp.status >= 400:
            self.failed_requests.append(f"HTTP {resp.status} {resp.url}")

    def flush_dom_errors(self) -> tuple[list[str], list[str]]:
        try:
            data = self.page.evaluate(
                """() => {
                  const runtime = window.__qaRuntimeErrors || [];
                  const csp = window.__qaCspViolations || [];
                  return { runtime, csp };
                }"""
            )
            return list(data.get("runtime", [])), list(data.get("csp", []))
        except Exception:
            return [], []

    def all_errors(self) -> list[str]:
        runtime, csp = self.flush_dom_errors()
        return (
            [f"console.error: {e}" for e in self.console_errors]
            + [f"pageerror: {e}" for e in self.page_errors]
            + [f"runtime: {e}" for e in runtime]
            + [f"csp: {e}" for e in csp]
            + [f"security/capability: {e}" for e in self.security_or_capability_errors]
            + [f"network: {e}" for e in self.failed_requests]
        )

    def assert_clean(self) -> None:
        errs = self.all_errors()
        assert not errs, "Errors captured during live session:\n" + "\n".join(errs)
