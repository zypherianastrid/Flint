"""DOM, zero-native-control, layout, and axe-core accessibility scanner."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from playwright.sync_api import Page

AXE_JS_PATH = Path(__file__).resolve().parent.parent.parent / "node_modules" / "axe-core" / "axe.min.js"


class DomScanner:
    def __init__(self, page: Page) -> None:
        self.page = page

    def scan_dom_invariants(self) -> dict[str, Any]:
        return self.page.evaluate(
            """() => {
              const forbiddenStrict = Array.from(
                document.querySelectorAll('button, input, select, dialog, details, datalist, option, progress')
              ).map((el) => ({ tag: el.tagName.toLowerCase(), cls: el.className || '', id: el.id || '' }));

              const forbiddenTextarea = Array.from(
                document.querySelectorAll('textarea:not(.xterm-helper-textarea)')
              ).map((el) => ({ tag: 'textarea', cls: el.className || '', id: el.id || '' }));

              const xtermTextareas = document.querySelectorAll('textarea.xterm-helper-textarea').length;

              // Duplicate IDs
              const idCounts = new Map();
              for (const el of document.querySelectorAll('[id]')) {
                const id = el.getAttribute('id');
                if (!id) continue;
                idCounts.set(id, (idCounts.get(id) || 0) + 1);
              }
              const duplicateIds = Array.from(idCounts.entries())
                .filter(([, count]) => count > 1)
                .map(([id, count]) => ({ id, count }));

              // Images missing alt
              const imgsWithoutAlt = Array.from(document.querySelectorAll('img'))
                .filter((img) => !img.hasAttribute('alt'))
                .map((img) => img.outerHTML.slice(0, 120));

              // Interactive elements without accessible name
              const interactiveSelector = '[role="button"], [role="menuitem"], [role="tab"], [role="textbox"], [role="combobox"], [role="switch"], [role="checkbox"], [role="slider"], [role="spinbutton"], a[href]';
              const unlabeledInteractive = [];
              const smallTargets = [];
              for (const el of document.querySelectorAll(interactiveSelector)) {
                const style = getComputedStyle(el);
                if (style.display === 'none' || style.visibility === 'hidden') continue;
                const rect = el.getBoundingClientRect();
                if (rect.width === 0 && rect.height === 0) continue;

                const ariaLabel = (el.getAttribute('aria-label') || '').trim();
                const labelledBy = el.getAttribute('aria-labelledby');
                const title = (el.getAttribute('title') || '').trim();
                const text = (el.textContent || '').trim();
                let labelledText = '';
                if (labelledBy) {
                  labelledText = labelledBy
                    .split(/\\s+/)
                    .map((id) => document.getElementById(id)?.textContent?.trim() || '')
                    .join(' ')
                    .trim();
                }
                const accName = ariaLabel || labelledText || text || title;
                if (!accName) {
                  unlabeledInteractive.push({
                    role: el.getAttribute('role') || el.tagName.toLowerCase(),
                    cls: String(el.className || ''),
                    html: el.outerHTML.slice(0, 140),
                  });
                }

                if (rect.width < 28 || rect.height < 28) {
                  smallTargets.push({
                    role: el.getAttribute('role') || el.tagName.toLowerCase(),
                    name: accName.slice(0, 40),
                    width: Math.round(rect.width),
                    height: Math.round(rect.height),
                  });
                }
              }

              // Horizontal overflow check
              const docOverflow = document.documentElement.scrollWidth > window.innerWidth + 1;

              return {
                hasTauriInternals: typeof window.__TAURI_INTERNALS__ !== 'undefined',
                forbiddenNative: [...forbiddenStrict, ...forbiddenTextarea],
                xtermTextareas,
                duplicateIds,
                imgsWithoutAlt,
                unlabeledInteractive,
                smallTargets,
                docOverflow,
                viewport: { width: window.innerWidth, height: window.innerHeight },
              };
            }"""
        )

    def run_axe(self, context_label: str) -> dict[str, Any]:
        if not AXE_JS_PATH.exists():
            return {"error": f"axe.min.js not found at {AXE_JS_PATH}", "violations": []}
        axe_loaded = self.page.evaluate("() => typeof window.axe !== 'undefined'")
        if not axe_loaded:
            axe_src = AXE_JS_PATH.read_text(encoding="utf-8")
            self.page.evaluate(axe_src)
        result = self.page.evaluate(
            """async () => {
              const res = await window.axe.run(document, {
                rules: {
                  'color-contrast': { enabled: true }
                }
              });
              return {
                violations: res.violations.map((v) => ({
                  id: v.id,
                  impact: v.impact,
                  description: v.description,
                  help: v.help,
                  nodes: v.nodes.slice(0, 5).map((n) => ({
                    target: n.target,
                    failureSummary: n.failureSummary,
                  })),
                })),
              };
            }"""
        )
        result["context"] = context_label
        return result

    def summarize_json(self, report: dict[str, Any]) -> str:
        return json.dumps(report, indent=2)
