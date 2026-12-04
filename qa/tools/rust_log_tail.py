"""Reads and analyzes Rust stdout/stderr and tracing logs for panics and errors."""

from __future__ import annotations

import re
from pathlib import Path

PANIC_PATTERN = re.compile(r"(panicked at|thread '.*' panicked|RUST_BACKTRACE)", re.IGNORECASE)
ERROR_PATTERN = re.compile(r"\b(ERROR|FATAL)\b|permission denied|not allowed|failed to", re.IGNORECASE)


class RustLogTail:
    def __init__(self, process_log_path: Path, e2e_data_dir: Path | None = None) -> None:
        self.process_log_path = process_log_path
        self.e2e_data_dir = e2e_data_dir

    def read_all(self) -> str:
        chunks: list[str] = []
        if self.process_log_path.exists():
            chunks.append(self.process_log_path.read_text(encoding="utf-8", errors="replace"))
        if self.e2e_data_dir is not None:
            logs_dir = self.e2e_data_dir / "logs"
            if logs_dir.exists():
                for p in sorted(logs_dir.glob("notepadpeak.log*")):
                    chunks.append(p.read_text(encoding="utf-8", errors="replace"))
        return "\n".join(chunks)

    def scan(self) -> dict[str, list[str]]:
        text = self.read_all()
        panics: list[str] = []
        errors: list[str] = []
        for line in text.splitlines():
            if PANIC_PATTERN.search(line):
                panics.append(line.strip())
            elif ERROR_PATTERN.search(line):
                # Ignore benign Vite/Cargo build lines if not app errors
                if "Failed to export TypeScript IPC bindings" in line or "error" in line.lower():
                    errors.append(line.strip())
        return {"panics": panics, "errors": errors}

    def assert_clean(self) -> None:
        findings = self.scan()
        assert not findings["panics"], f"Rust panics detected:\n" + "\n".join(findings["panics"])
