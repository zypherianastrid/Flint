#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "=== [1/7] Checking qa/QA_REPORT.md and evidence ==="
REPORT="$ROOT_DIR/qa/QA_REPORT.md"
if [[ ! -s "$REPORT" ]]; then
  echo "FAIL: qa/QA_REPORT.md is missing or empty."
  exit 1
fi

python - "$REPORT" "$ROOT_DIR/qa/screenshots" <<'PY'
import re
import sys
from pathlib import Path

report_path = Path(sys.argv[1])
screenshots_dir = Path(sys.argv[2])
text = report_path.read_text(encoding="utf-8")

# Must have at least one screenshot file
pngs = list(screenshots_dir.rglob("*.png")) if screenshots_dir.exists() else []
if not pngs:
    print("FAIL: qa/screenshots has no PNG screenshots.")
    sys.exit(1)

# Every Fixed row in findings table must cite an existing screenshot or log path
fixed_without_evidence = []
open_blockers = []
for line in text.splitlines():
    if not line.strip().startswith("|"):
        continue
    cols = [c.strip() for c in line.strip().strip("|").split("|")]
    if len(cols) < 8:
        continue
    fid, sev, _area, _steps, _exp, evidence, _root, status = cols[:8]
    if fid in ("ID", "---") or fid.startswith("---"):
        continue
    status_lower = status.lower()
    if "fixed" in status_lower:
        if not evidence or evidence == "-" or ("qa/" not in evidence and ".png" not in evidence and ".log" not in evidence and ".json" not in evidence):
            fixed_without_evidence.append(fid)
    elif "won't fix" not in status_lower and sev.lower() in ("blocker", "high"):
        open_blockers.append(f"{fid} ({sev}): {status}")

if fixed_without_evidence:
    print(f"FAIL: Fixed items missing evidence: {fixed_without_evidence}")
    sys.exit(1)
if open_blockers:
    print(f"FAIL: Open Blocker/High items remain: {open_blockers}")
    sys.exit(1)

print(f"OK: QA_REPORT.md verified ({len(pngs)} screenshots present, 0 unverified Fixed items, 0 open Blocker/High).")
PY

echo "=== [2/7] Checking live E2E runtime logs (console/CSP/Rust) ==="
SUMMARY_JSON="$ROOT_DIR/qa/last_audit_summary.json"
if [[ ! -s "$SUMMARY_JSON" ]]; then
  echo "FAIL: qa/last_audit_summary.json missing. Run live E2E audit first."
  exit 1
fi

python - "$SUMMARY_JSON" <<'PY'
import json
import sys
from pathlib import Path

data = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
for key in ("dev", "release"):
    if key not in data:
        print(f"FAIL: Missing '{key}' run in qa/last_audit_summary.json")
        sys.exit(1)
    run = data[key]
    if run.get("console_errors"):
        print(f"FAIL [{key}]: Console/runtime/CSP errors detected: {run['console_errors']}")
        sys.exit(1)
    if run.get("rust_panics"):
        print(f"FAIL [{key}]: Rust panics detected: {run['rust_panics']}")
        sys.exit(1)
    if run.get("axe_serious_critical"):
        print(f"FAIL [{key}]: axe-core serious/critical violations: {run['axe_serious_critical']}")
        sys.exit(1)
    if run.get("failed_scenarios"):
        print(f"FAIL [{key}]: Failed scenarios: {run['failed_scenarios']}")
        sys.exit(1)
print("OK: Live dev and release audit summaries are clean.")
PY

echo "=== [3/7] Python QA scripts syntax check ==="
python -m py_compile qa/tools/*.py qa/*.py

echo "=== [4/7] TypeScript check ==="
pnpm typecheck

echo "=== [5/7] Frontend unit/integration tests (Vitest) ==="
pnpm test

echo "=== [6/7] Rust clippy (-D warnings) and tests ==="
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml

echo "=== [7/7] Release profile E2E-guard test ==="
cargo test --manifest-path src-tauri/Cargo.toml --release e2e::tests::e2e_mode_respects_build_profile_and_env_guard

echo "ALL VERIFICATION GATES PASSED (exit 0)."
