#!/usr/bin/env python3
"""
check-fwl-historical-integrity.py

ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 (W7D) — Gate 4.

The frozen historical source integrity gate.

The legacy Markdown board (`.factory/epic-board.md`) and the epic detail
documents (`.factory/epics/*.md`) are the PRESERVED HISTORICAL RECORD. They
are the source the canonical ledger was migrated from, and they remain
discoverable. This gate asserts that they are byte-unchanged relative to the
frozen historical source head recorded in the install receipt.

It is the ledger-native replacement for the retired forward-looking
mutable-board obligation: instead of checking the GFM syntax of a surface
that is now historical, it checks that the historical source the canonical
records were derived from is still exactly what it was.

Dependency-free stdlib only (matching the repository's script conventions).
Exit codes:
  0  the historical sources are byte-unchanged
  1  a historical source drifted, or the check could not be performed
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
RECEIPT = REPO_ROOT / ".factory" / "migration" / "FWL-INSTALL" / "install-receipt.json"

# The preserved historical surfaces.
HISTORICAL_PATHS = [
    ".factory/epic-board.md",
    ".factory/epics",
]


def _git(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["git", "-C", str(REPO_ROOT), *args],
        capture_output=True,
        text=True,
        check=False,
    )


def _blob_sha(head: str, path: str) -> str | None:
    """The git blob id of `path` at `head`, or None when absent."""
    result = _git("rev-parse", f"{head}:{path}")
    if result.returncode != 0:
        return None
    return result.stdout.strip() or None


def _worktree_blob_sha(path: str) -> str | None:
    """The git blob id of the CURRENT worktree content of `path`."""
    result = _git("hash-object", "--", path)
    if result.returncode != 0:
        return None
    return result.stdout.strip() or None


def main() -> int:
    if not RECEIPT.exists():
        print(f"ERROR: the install receipt is missing: {RECEIPT}", file=sys.stderr)
        return 1

    try:
        receipt = json.loads(RECEIPT.read_text(encoding="utf-8"))
    except json.JSONDecodeError as error:
        print(f"ERROR: the install receipt is not valid JSON: {error}", file=sys.stderr)
        return 1

    head = receipt.get("historical_source_head")
    if not isinstance(head, str) or len(head) != 40:
        print(
            "ERROR: the install receipt does not record a "
            f"'historical_source_head' commit: {head!r}",
            file=sys.stderr,
        )
        return 1

    if _git("cat-file", "-e", f"{head}^{{commit}}").returncode != 0:
        print(
            f"ERROR: the frozen historical source head is not present in this "
            f"checkout: {head}",
            file=sys.stderr,
        )
        return 1

    failures: list[str] = []
    checked = 0

    for path in HISTORICAL_PATHS:
        target = REPO_ROOT / path
        if not target.exists():
            failures.append(f"{path}: missing from the working tree")
            continue

        if target.is_dir():
            entries = sorted(
                p for p in target.rglob("*") if p.is_file()
            )
            if not entries:
                failures.append(f"{path}: the historical epic directory is empty")
                continue
            for entry in entries:
                rel = entry.relative_to(REPO_ROOT).as_posix()
                expected = _blob_sha(head, rel)
                actual = _worktree_blob_sha(rel)
                checked += 1
                if expected is None:
                    failures.append(f"{rel}: not present at the frozen historical head")
                elif expected != actual:
                    failures.append(
                        f"{rel}: content drifted from the frozen historical head "
                        f"(expected blob {expected}, found {actual})"
                    )
            continue

        expected = _blob_sha(head, path)
        actual = _worktree_blob_sha(path)
        checked += 1
        if expected is None:
            failures.append(f"{path}: not present at the frozen historical head")
        elif expected != actual:
            failures.append(
                f"{path}: content drifted from the frozen historical head "
                f"(expected blob {expected}, found {actual})"
            )

    print("Factory Work Ledger — frozen historical source integrity")
    print(f"  frozen historical source head: {head}")
    print(f"  historical files checked      : {checked}")

    if failures:
        print("  RESULT: FAIL", file=sys.stderr)
        for failure in failures:
            print(f"    - {failure}", file=sys.stderr)
        return 1

    print("  RESULT: PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
