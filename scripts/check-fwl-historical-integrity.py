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

INVENTORY DERIVATION (CORRECTION — D1)
  The EXPECTED inventory is derived from the FROZEN GIT TREE at the recorded
  historical source head, NOT from the current worktree. Enumerating the
  worktree is a false-negative generator: a DELETED historical document simply
  disappears from the enumeration and the check reports PASS.

  The gate therefore compares three things:
    1. the expected path inventory  — `git ls-tree -r <head> -- <surfaces>`;
    2. the current path inventory   — the files actually present now;
    3. the blob identity of every corresponding path.

  A deleted, added, modified or renamed historical document therefore fails,
  and an unavailable historical commit fails closed.

Dependency-free stdlib only (matching the repository's script conventions).

Environment:
  FWL_REPO_ROOT  Overrides the repository root. Used by the disposable-repository
                 qualification fixtures; unset in ordinary operation.

Exit codes:
  0  the historical sources are byte-unchanged
  1  a historical source drifted, or the check could not be performed
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(
    os.environ.get("FWL_REPO_ROOT") or (Path(__file__).resolve().parent.parent)
).resolve()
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


def _expected_inventory(head: str) -> dict[str, str]:
    """
    The FROZEN inventory of historical paths and their blob identities.

    Derived from the git tree at `head` — never from the current worktree.
    """
    result = _git("ls-tree", "-r", "--full-tree", head, "--", *HISTORICAL_PATHS)
    if result.returncode != 0:
        return {}
    inventory: dict[str, str] = {}
    for line in result.stdout.splitlines():
        if not line.strip():
            continue
        # "<mode> <type> <object>\t<path>"
        meta, _, path = line.partition("\t")
        if not path:
            continue
        parts = meta.split()
        if len(parts) != 3 or parts[1] != "blob":
            continue
        inventory[path] = parts[2]
    return inventory


def _current_inventory() -> dict[str, str]:
    """
    The CURRENT inventory of historical paths and their blob identities.

    The paths come from the working tree (so a deleted file is ABSENT and an
    added file is PRESENT); the blob identities come from the git object
    database for the current content.
    """
    inventory: dict[str, str] = {}
    for path in HISTORICAL_PATHS:
        target = REPO_ROOT / path
        if target.is_file():
            inventory[path] = _worktree_blob_sha(path)
            continue
        if not target.is_dir():
            continue
        for entry in sorted(target.rglob("*")):
            if not entry.is_file():
                continue
            rel = entry.relative_to(REPO_ROOT).as_posix()
            inventory[rel] = _worktree_blob_sha(rel)
    return inventory


def check_inventory(head: str) -> tuple[list[str], int]:
    """
    Compare the frozen inventory with the current inventory.

    Returns the failure list and the number of compared historical documents.
    """
    failures: list[str] = []
    expected = _expected_inventory(head)
    current = _current_inventory()

    if not expected:
        failures.append(
            "the frozen historical tree declares no historical documents at "
            f"{head} for the surfaces {', '.join(HISTORICAL_PATHS)}; the "
            "expected inventory could not be derived"
        )
        return failures, 0

    # 1. Deleted historical documents (in the frozen tree, absent now).
    for path in sorted(set(expected) - set(current)):
        failures.append(
            f"{path}: historical document is MISSING from the working tree "
            "(deleted or renamed away since the frozen historical head)"
        )

    # 2. Added historical documents (absent in the frozen tree, present now).
    for path in sorted(set(current) - set(expected)):
        failures.append(
            f"{path}: historical document was ADDED after the frozen "
            "historical head (not part of the frozen historical inventory)"
        )

    # 3. Modified historical documents (the blob identity changed).
    checked = 0
    for path in sorted(set(expected) & set(current)):
        checked += 1
        expected_blob = expected[path]
        actual_blob = current[path]
        if actual_blob is None:
            failures.append(f"{path}: the current content could not be hashed")
        elif expected_blob != actual_blob:
            failures.append(
                f"{path}: content drifted from the frozen historical head "
                f"(expected blob {expected_blob}, found {actual_blob})"
            )

    return failures, checked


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

    failures, checked = check_inventory(head)

    print("Factory Work Ledger — frozen historical source integrity")
    print(f"  expected inventory derived from the frozen git tree at {head}")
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
