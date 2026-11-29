#!/usr/bin/env python3
"""
authority-mode.py

ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 — D3 correction.

Switch the CURRENT authority declaration surfaces between the known authority
modes, IN PLACE.

The historical procedure restored ENTIRE authority files from a historical
commit. That discarded unrelated instructions added after the activation and
could leave contradictory authority guidance behind. This helper edits the
CURRENT declaration surfaces only:

  1. `AGENTS.md` — the authority-mode declaration and the sentence that
     follows it;
  2. `.agents/skills/factory-work-ledger/SKILL.md` — the authority-mode
     declaration, the authority-mode table's "current" marker and the
     authority cutover status sentence;
  3. `.factory/migration/FWL-INSTALL/install-receipt.json` — the
     `authority_status.canonical_mutable_authority` field ONLY.

Everything else in those files — unrelated instructions, installation
metadata and activation provenance — is preserved byte-for-byte. No historical
version of any file is ever checked out.

`LEGACY_AUTHORITATIVE` is never granted by this helper: the legacy Markdown
board is a frozen historical record and may not become a second mutable
authority over state that lives only in the canonical ledger.

Dependency-free stdlib only.

Usage:
  authority-mode.py --root <repo> --mode <MODE>

Exit codes:
  0  the declaration surfaces were switched (or already declared the mode)
  1  a surface could not be switched, or the result is contradictory
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

LEDGER_AUTHORITATIVE = "LEDGER_AUTHORITATIVE"
CUTOVER_IN_PROGRESS = "CUTOVER_IN_PROGRESS"
LEGACY_AUTHORITATIVE = "LEGACY_AUTHORITATIVE"

# The modes this helper may declare. LEGACY_AUTHORITATIVE is deliberately
# absent: it is never granted by a suspension or a resume.
SELECTABLE_MODES = (CUTOVER_IN_PROGRESS, LEDGER_AUTHORITATIVE)

MODE_LINE = re.compile(r"\*\*Authority mode: `([A-Z_]+)`\.\*\*")

# The sentence that follows the AGENTS.md declaration.
AGENTS_AUTHORITY_SENTENCE = re.compile(
    r"The ledger is the \*\*sole mutable\s+engineering-state authority\*\*\."
)
# The bold cutover-status sentence in SKILL.md.
SKILL_AUTHORITY_SENTENCE = re.compile(
    r"\*\*The canonical ledger is the sole mutable engineering-state authority\.\*\*"
)

# The sentences that are used in place of the two above.
AGENTS_SENTENCES = {
    LEDGER_AUTHORITATIVE: (
        "The ledger is the **sole mutable\nengineering-state authority**."
    ),
    CUTOVER_IN_PROGRESS: (
        "Ordinary engineering-state mutations are **frozen**; the canonical "
        "ledger remains the sole record of engineering state."
    ),
}
SKILL_SENTENCES = {
    LEDGER_AUTHORITATIVE: (
        "**The canonical ledger is the sole mutable engineering-state authority.**"
    ),
    CUTOVER_IN_PROGRESS: (
        "**Ordinary engineering-state mutations are frozen "
        "(CUTOVER_IN_PROGRESS).** The canonical ledger remains the sole record "
        "of engineering state."
    ),
}

# A declaration that would leave TWO mutable authorities in force.
LEGACY_AUTHORITY_CLAIM = re.compile(
    r"remains the authoritative\s+mutable work state|"
    r"legacy Markdown board[^.]*authoritative mutable work state",
    re.IGNORECASE,
)


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def _write(path: Path, text: str) -> None:
    path.write_text(text, encoding="utf-8")


def _set_agents_mode(path: Path, mode: str) -> bool:
    text = _read(path)
    if not MODE_LINE.search(text):
        raise SystemExit(f"ERROR: no authority-mode declaration found in {path}")
    text = MODE_LINE.sub(f"**Authority mode: `{mode}`.**", text, count=1)
    text = AGENTS_AUTHORITY_SENTENCE.sub(AGENTS_SENTENCES[mode], text, count=1)
    _write(path, text)
    return True


def _set_skill_mode(path: Path, mode: str) -> bool:
    text = _read(path)
    if not MODE_LINE.search(text):
        raise SystemExit(f"ERROR: no authority-mode declaration found in {path}")
    text = MODE_LINE.sub(f"**Authority mode: `{mode}`.**", text, count=1)
    text = SKILL_AUTHORITY_SENTENCE.sub(SKILL_SENTENCES[mode], text, count=1)

    # The authority-mode table: exactly one row may be the current mode.
    def _mark(match: re.Match[str]) -> str:
        row_mode = match.group(1)
        row = match.group(0)
        marker = "**Current.**" if row_mode == mode else "**Not the current mode.**"
        if "**Current.**" in row:
            row = row.replace("**Current.**", marker)
        elif "**Not the current mode.**" in row:
            row = row.replace("**Not the current mode.**", marker)
        return row

    text = re.sub(r"^\|\s*`([A-Z_]+)`\s*\|.*$", _mark, text, flags=re.MULTILINE)
    _write(path, text)
    return True


def _set_receipt_mode(path: Path, mode: str) -> bool:
    receipt = json.loads(_read(path))
    status = receipt.get("authority_status")
    if not isinstance(status, dict):
        raise SystemExit(f"ERROR: no authority_status object in {path}")
    if mode == CUTOVER_IN_PROGRESS:
        text = (
            f"{mode} — ordinary engineering-state mutations are frozen while the "
            "canonical ledger is the sole record of engineering state."
        )
    else:
        text = (
            f"{mode} — the canonical ledger is the sole mutable "
            "engineering-state authority; the legacy Markdown board is the frozen "
            "historical record."
        )
    status["canonical_mutable_authority"] = text
    # Every other field — the installation metadata and the activation
    # provenance — is preserved exactly as it was.
    _write(path, json.dumps(receipt, indent=2, ensure_ascii=False) + "\n")
    return True


def _assert_no_conflicting_guidance(paths: list[Path]) -> None:
    for path in paths:
        if not path.exists():
            continue
        text = _read(path)
        if LEGACY_AUTHORITY_CLAIM.search(text):
            raise SystemExit(
                f"ERROR: {path} still binds the legacy Markdown board to the "
                "authoritative mutable work state; the declaration would be "
                "contradictory."
            )
        modes = sorted(set(MODE_LINE.findall(text)))
        if len(modes) > 1:
            raise SystemExit(
                f"ERROR: {path} declares more than one authority mode: {modes}"
            )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="switch the authority declaration")
    parser.add_argument("--root", required=True, help="the repository root")
    parser.add_argument("--mode", required=True, help="the authority mode to declare")
    args = parser.parse_args(argv)

    mode = args.mode
    if mode not in SELECTABLE_MODES:
        print(
            f"ERROR: '{mode}' is not a selectable authority mode "
            f"(selectable: {', '.join(SELECTABLE_MODES)}); "
            "LEGACY_AUTHORITATIVE is never granted.",
            file=sys.stderr,
        )
        return 1

    root = Path(args.root).resolve()
    agents = root / "AGENTS.md"
    skill = root / ".agents" / "skills" / "factory-work-ledger" / "SKILL.md"
    receipt = root / ".factory" / "migration" / "FWL-INSTALL" / "install-receipt.json"

    for path in (agents, skill, receipt):
        if not path.exists():
            print(f"ERROR: a required authority surface is missing: {path}", file=sys.stderr)
            return 1

    _set_agents_mode(agents, mode)
    _set_skill_mode(skill, mode)
    _set_receipt_mode(receipt, mode)

    _assert_no_conflicting_guidance([agents, skill, receipt])

    print(f"authority declaration switched to {mode}:")
    print(f"  {agents}")
    print(f"  {skill}")
    print(f"  {receipt} (authority_status.canonical_mutable_authority only)")
    return 0


if __name__ == "__main__":
    sys.exit(main())

