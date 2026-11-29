#!/usr/bin/env python3
"""
check-fwl-historical-integrity.py

ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 — the historical RECOVERABILITY gate.

The historical Markdown board (`.factory/epic-board.md`) and the 22 historical
epic detail documents (`.factory/epics/*.md`) have been RETIRED from the
active working tree. Git history is the cold historical archive.

This gate establishes that the retired historical record is still exactly
recoverable, and that it has NOT been reintroduced as a live, mutable board:

  1. the frozen historical source commit is available in this checkout;
  2. the frozen commit is an ANCESTOR of the current committed state;
  3. the expected historical path inventory is conserved in that commit;
  4. every expected historical blob is recoverable BYTE-EXACTLY from the
     frozen commit;
  5. the retired historical Markdown files are ABSENT from the active tree
     (working tree and HEAD);
  6. the reintroduction of an obsolete mutable board is REJECTED;
  7. the native ledger validation still succeeds.

The expected historical inventory is derived from the FROZEN GIT TREE, never
from surviving working-tree files, and no separate inventory database is
introduced.

Dependency-free stdlib only (matching the repository's script conventions).

Environment:
  FWL_REPO_ROOT  Overrides the repository root. Used by the disposable-repository
                 qualification fixtures; unset in ordinary operation.

Exit codes:
  0  the historical record is recoverable and the active tree is clean
  1  the historical record is not recoverable, or the active tree is dirty
"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(
    os.environ.get("FWL_REPO_ROOT") or (Path(__file__).resolve().parent.parent)
).resolve()
RECEIPT = REPO_ROOT / ".factory" / "migration" / "FWL-INSTALL" / "install-receipt.json"

# The retired historical surfaces.
HISTORICAL_BOARD = ".factory/epic-board.md"
HISTORICAL_EPICS_DIR = ".factory/epics"

# The verified historical inventory: the frozen board plus the 22 historical
# epic detail documents. The COUNT is the verified fact; the PATHS are derived
# from the frozen Git tree (never from the working tree).
EXPECTED_EPIC_DOCUMENT_COUNT = 22


def _git(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["git", "-C", str(REPO_ROOT), *args],
        capture_output=True,
        text=True,
        check=False,
    )


def _frozen_inventory(head: str) -> dict[str, str]:
    """The historical path inventory and blob identities at `head`."""
    result = _git("ls-tree", "-r", "--full-tree", head, "--", HISTORICAL_BOARD, HISTORICAL_EPICS_DIR)
    if result.returncode != 0:
        return {}
    inventory: dict[str, str] = {}
    for line in result.stdout.splitlines():
        if not line.strip():
            continue
        meta, _, path = line.partition("\t")
        if not path:
            continue
        parts = meta.split()
        if len(parts) != 3 or parts[1] != "blob":
            continue
        inventory[path] = parts[2]
    return inventory


def _recover(head: str, path: str) -> bytes | None:
    """The EXACT bytes of `path` at `head`, recovered from the Git object."""
    result = subprocess.run(
        ["git", "-C", str(REPO_ROOT), "cat-file", "blob", f"{head}:{path}"],
        capture_output=True,
        check=False,
    )
    if result.returncode != 0:
        return None
    return result.stdout


def _git_blob_id(data: bytes) -> str:
    """The git blob id of `data` (sha1 of the canonical blob header + body)."""
    header = f"blob {len(data)}\0".encode()
    return hashlib.sha1(header + data).hexdigest()  # noqa: S324 - git's own algorithm

def _active_tree_paths() -> list[str]:
    """The retired historical paths that are present in the ACTIVE tree."""
    offenders: list[str] = []
    if (REPO_ROOT / HISTORICAL_BOARD).exists():
        offenders.append(HISTORICAL_BOARD)
    epics = REPO_ROOT / HISTORICAL_EPICS_DIR
    if epics.exists():
        if epics.is_file():
            offenders.append(HISTORICAL_EPICS_DIR)
        else:
            for entry in sorted(epics.rglob("*")):
                if entry.is_file():
                    offenders.append(entry.relative_to(REPO_ROOT).as_posix())
    # The HEAD tree is the committed active state.
    tracked = _git("ls-tree", "-r", "--name-only", "HEAD", "--", HISTORICAL_BOARD, HISTORICAL_EPICS_DIR)
    if tracked.returncode == 0:
        for path in tracked.stdout.splitlines():
            if path.strip():
                offenders.append(path.strip())
    return sorted(set(offenders))


def _ledger_validation() -> tuple[bool, str]:
    """The native ledger validation must still succeed."""
    leamas = shutil.which("leamas")
    if not leamas:
        return False, "the qualified 'leamas' executable is not on PATH"
    result = subprocess.run(
        [leamas, "ledger", "validate", "--root", str(REPO_ROOT / ".leamas" / "ledger")],
        capture_output=True,
        text=True,
        check=False,
    )
    return result.returncode == 0, (result.stdout + result.stderr).strip()


def main() -> int:
    failures: list[str] = []

    print("Factory Work Ledger — historical recoverability gate")

    # --- The frozen historical source identity --------------------------------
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
    print(f"  frozen historical source head: {head}")

    # 1. The frozen commit is available.
    if _git("cat-file", "-e", f"{head}^{{commit}}").returncode != 0:
        failures.append(
            f"the frozen historical source commit is NOT available in this checkout: {head}"
        )
        print("  RESULT: FAIL", file=sys.stderr)
        for failure in failures:
            print(f"    - {failure}", file=sys.stderr)
        return 1
    print("  the frozen historical source commit is available")

    # 2. The frozen commit is an ancestor of the current committed state.
    if _git("merge-base", "--is-ancestor", head, "HEAD").returncode != 0:
        failures.append(
            "the recorded historical source identity is INCORRECT: the frozen "
            f"commit {head} is not an ancestor of the current committed state"
        )

    # 3. The expected historical inventory is conserved in the frozen commit.
    inventory = _frozen_inventory(head)
    epic_documents = sorted(p for p in inventory if p != HISTORICAL_BOARD)
    if HISTORICAL_BOARD not in inventory:
        failures.append(
            f"the frozen commit {head} does not contain the historical board {HISTORICAL_BOARD}"
        )
    if len(epic_documents) != EXPECTED_EPIC_DOCUMENT_COUNT:
        failures.append(
            "the frozen commit does not conserve the verified historical "
            f"inventory: expected {EXPECTED_EPIC_DOCUMENT_COUNT} epic detail "
            f"documents, found {len(epic_documents)}"
        )
    print(
        f"  the frozen tree conserves {len(inventory)} historical documents "
        f"({len(epic_documents)} epic detail documents)"
    )

    # 4. Every expected historical blob is recoverable byte-exactly.
    recovered = 0
    for path in sorted(inventory):
        data = _recover(head, path)
        if data is None:
            failures.append(f"{path}: the historical blob is NOT recoverable from {head}")
            continue
        if _git_blob_id(data) != inventory[path]:
            failures.append(
                f"{path}: the recovered bytes do NOT match the frozen blob identity"
            )
            continue
        recovered += 1
    print(f"  historical documents recovered byte-exactly: {recovered}/{len(inventory)}")

    # 5. and 6. The retired historical Markdown is absent from the active tree.
    offenders = _active_tree_paths()
    if offenders:
        failures.append(
            "the retired historical Markdown was REINTRODUCED into the active "
            "tree: " + ", ".join(offenders)
        )
    else:
        print("  the retired historical Markdown is absent from the active tree")

    # 7. The native ledger validation still succeeds.
    ledger_ok, ledger_output = _ledger_validation()
    if not ledger_ok:
        failures.append(
            "the native ledger validation does NOT succeed: "
            + (ledger_output.splitlines()[-1] if ledger_output else "no output")
        )
    else:
        print("  the native ledger validation succeeds")

    if failures:
        print("  RESULT: FAIL", file=sys.stderr)
        for failure in failures:
            print(f"    - {failure}", file=sys.stderr)
        return 1

    print("  RESULT: PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
