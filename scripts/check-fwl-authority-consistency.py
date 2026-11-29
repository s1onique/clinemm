#!/usr/bin/env python3
"""
check-fwl-authority-consistency.py

ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 (W7D) — Gate 5.

The authority declaration consistency gate.

There is exactly ONE mutable engineering-state authority at every moment, and
it is declared in a SINGLE repository-native declaration surface. This gate
asserts that:

  1. exactly ONE authority mode is declared across every enforcement
     surface (AGENTS.md, SKILL.md, install-receipt.json);
  2. all surfaces that declare a mode declare the SAME mode;
  3. the mode is one of the three known modes
     (LEGACY_AUTHORITATIVE / CUTOVER_IN_PROGRESS / LEDGER_AUTHORITATIVE);
  4. the install receipt's `authority_status.canonical_mutable_authority`
     records the same mode.

Two divergent declarations would mean two authorities, which is exactly the
condition this gate exists to prevent. It is the ledger-native replacement
for the retired forward-looking mutable-board obligation.

Dependency-free stdlib only (matching the repository's script conventions).
Exit codes:
  0  exactly one authority mode is declared, consistently
  1  the declarations are inconsistent, absent or unknown
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent

AGENTS = REPO_ROOT / "AGENTS.md"
SKILL = REPO_ROOT / ".agents" / "skills" / "factory-work-ledger" / "SKILL.md"
RECEIPT = REPO_ROOT / ".factory" / "migration" / "FWL-INSTALL" / "install-receipt.json"

KNOWN_MODES = ("LEGACY_AUTHORITATIVE", "CUTOVER_IN_PROGRESS", "LEDGER_AUTHORITATIVE")

# The declaration form used by the Markdown surfaces.
MARKDOWN_MODE = re.compile(r"\*\*Authority mode: `([A-Z_]+)`\.\*\*")
# The mode named inside the install receipt's authority_status.
RECEIPT_MODE = re.compile(r"\b(LEGACY_AUTHORITATIVE|CUTOVER_IN_PROGRESS|LEDGER_AUTHORITATIVE)\b")

# The PRE-APPROVAL declaration of the install receipt.
#
# Before the operator approves the cutover, the receipt records the pending
# state rather than a mode. That pending state is exactly the
# LEGACY_AUTHORITATIVE state: the legacy board is authoritative and the
# switch has not happened. It is mapped explicitly here so the gate can
# compare the receipt against the Markdown surfaces instead of skipping it.
#
# The receipt is switched to an explicit mode when the cutover is activated,
# at which point this mapping no longer applies to it.
RECEIPT_PENDING = "PENDING_OPERATOR_APPROVAL"
RECEIPT_PENDING_EFFECTIVE_MODE = "LEGACY_AUTHORITATIVE"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def main() -> int:
    failures: list[str] = []

    for path in (AGENTS, SKILL, RECEIPT):
        if not path.exists():
            print(f"ERROR: a required authority surface is missing: {path}", file=sys.stderr)
            return 1

    declared: dict[str, str] = {}

    # --- The Markdown surfaces ----------------------------------------------
    for label, path in (("AGENTS.md", AGENTS), ("SKILL.md", SKILL)):
        modes = MARKDOWN_MODE.findall(_read(path))
        if not modes:
            failures.append(f"{label}: no authority-mode declaration found")
            continue
        distinct = sorted(set(modes))
        if len(distinct) > 1:
            failures.append(
                f"{label}: declares MORE THAN ONE authority mode: {distinct}"
            )
            continue
        declared[label] = distinct[0]

    # --- The install receipt -------------------------------------------------
    try:
        receipt = json.loads(_read(RECEIPT))
    except json.JSONDecodeError as error:
        print(f"ERROR: the install receipt is not valid JSON: {error}", file=sys.stderr)
        return 1

    status = receipt.get("authority_status")
    if not isinstance(status, dict):
        failures.append("install-receipt.json: no 'authority_status' object")
    else:
        text = status.get("canonical_mutable_authority")
        if not isinstance(text, str):
            failures.append(
                "install-receipt.json: authority_status has no "
                "'canonical_mutable_authority' string"
            )
        else:
            found = RECEIPT_MODE.findall(text)
            if not found:
                if RECEIPT_PENDING in text:
                    # The pre-approval declaration. It is the legacy state.
                    declared["install-receipt.json"] = (
                        RECEIPT_PENDING_EFFECTIVE_MODE
                    )
                else:
                    failures.append(
                        "install-receipt.json: authority_status."
                        "canonical_mutable_authority names no known authority mode"
                    )
            else:
                distinct = sorted(set(found))
                if len(distinct) > 1:
                    failures.append(
                        "install-receipt.json: authority_status names MORE THAN "
                        f"ONE authority mode: {distinct}"
                    )
                else:
                    declared["install-receipt.json"] = distinct[0]

    # --- Cross-surface consistency ------------------------------------------
    modes = sorted(set(declared.values()))
    if len(modes) > 1:
        failures.append(
            "the enforcement surfaces DISAGREE about the authority mode: "
            + ", ".join(f"{surface}={mode}" for surface, mode in sorted(declared.items()))
        )
    elif modes:
        mode = modes[0]
        if mode not in KNOWN_MODES:
            failures.append(
                f"the declared authority mode is unknown: {mode!r} "
                f"(known: {', '.join(KNOWN_MODES)})"
            )

    print("Factory Work Ledger — authority declaration consistency")
    for surface in sorted(declared):
        print(f"  {surface}: {declared[surface]}")
    if len(modes) == 1:
        print(f"  single declared authority mode: {modes[0]}")

    if failures:
        print("  RESULT: FAIL", file=sys.stderr)
        for failure in failures:
            print(f"    - {failure}", file=sys.stderr)
        return 1

    print("  RESULT: PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
