"""
Unit tests for factory/scripts/fwl/authority-mode.py.

ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 (D2) — the authority mode switch.

The defect this suite pins: the declaration surfaces were switched
BIDIRECTIONALLY in the MODE IDENTIFIER only. The INSTRUCTION BODY that follows
the identifier was matched in the authoritative form alone, so a resume could
not find the SUSPENDED body it had itself written. The result was a surface
that declared `LEDGER_AUTHORITATIVE` while still instructing the reader that
"ordinary engineering-state mutations are frozen" — the engineering mutation
freeze outliving the resume.

Mandatory executable controls:
  1. authoritative -> suspended   replaces the instruction BODY
  2. suspended -> authoritative   replaces the instruction BODY (the defect)
  3. a full round trip restores every surface BYTE-EXACTLY
  4. a surface with NO recognised instruction body is refused
  5. a surface with TWO recognised instruction bodies is refused
  6. a refused switch leaves every surface untouched (no half-switch)
  7. LEGACY_AUTHORITATIVE is never granted

These tests execute the ACTUAL helper as a subprocess against DISPOSABLE
roots. No test touches the canonical repository.

Stdlib unittest only, matching the repository's script conventions.
"""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parent.parent
HELPER = REPO_ROOT / "factory" / "scripts" / "fwl" / "authority-mode.py"

AGENTS_REL = "AGENTS.md"
SKILL_REL = ".agents/skills/factory-work-ledger/SKILL.md"
RECEIPT_REL = ".factory/migration/FWL-INSTALL/install-receipt.json"

# The instruction bodies the helper writes.
AGENTS_AUTHORITATIVE = "The ledger is the **sole mutable\nengineering-state authority**."
AGENTS_SUSPENDED = (
    "Ordinary engineering-state mutations are **frozen**; the canonical "
    "ledger remains the sole record of engineering state."
)
SKILL_AUTHORITATIVE = "**The canonical ledger is the sole mutable engineering-state authority.**"
SKILL_SUSPENDED = (
    "**Ordinary engineering-state mutations are frozen (CUTOVER_IN_PROGRESS).** "
    "The canonical ledger remains the sole record of engineering state."
)

# The authoritative bodies as they appear in the CANONICAL surfaces. The
# AGENTS.md one is line-wrapped in the committed file, so the fixture uses the
# committed wrapping.
CANONICAL_AGENTS = (
    "**Authority mode: `LEDGER_AUTHORITATIVE`.** The ledger is the **sole mutable\n"
    "engineering-state authority**. The legacy Markdown board is retired.\n"
)
CANONICAL_SKILL = (
    "**Authority mode: `LEDGER_AUTHORITATIVE`.**\n\n"
    "**The canonical ledger is the sole mutable engineering-state authority.**\n"
    "The legacy Markdown board is retired.\n"
)


class AuthorityModeFixture(unittest.TestCase):
    """A disposable root with the three authority declaration surfaces."""

    def setUp(self):
        self.root = Path(tempfile.mkdtemp(prefix="fwl-authority-mode."))
        self.addCleanup(shutil.rmtree, self.root, ignore_errors=True)

        self.agents = self.root / AGENTS_REL
        self.skill = self.root / SKILL_REL
        self.receipt = self.root / RECEIPT_REL

        self.agents.parent.mkdir(parents=True, exist_ok=True)
        self.skill.parent.mkdir(parents=True, exist_ok=True)
        self.receipt.parent.mkdir(parents=True, exist_ok=True)

        self.agents.write_text(CANONICAL_AGENTS, encoding="utf-8")
        self.skill.write_text(CANONICAL_SKILL, encoding="utf-8")
        self.receipt.write_text(
            json.dumps(
                {
                    "authority_status": {
                        "canonical_mutable_authority": (
                            "LEDGER_AUTHORITATIVE — the canonical ledger is the sole "
                            "mutable engineering-state authority; the legacy Markdown "
                            "board is the frozen historical record and is no longer "
                            "mutated."
                        ),
                        "activation": {"activated": True},
                    },
                    "installation": {"installed_by": "witness"},
                },
                indent=2,
                ensure_ascii=False,
            )
            + "\n",
            encoding="utf-8",
        )

    def _run(self, mode: str) -> subprocess.CompletedProcess:
        return subprocess.run(
            [sys.executable, str(HELPER), "--root", str(self.root), "--mode", mode],
            capture_output=True,
            text=True,
            check=False,
        )

    def _agents(self) -> str:
        return self.agents.read_text(encoding="utf-8")

    def _skill(self) -> str:
        return self.skill.read_text(encoding="utf-8")

    def _receipt(self) -> dict:
        return json.loads(self.receipt.read_text(encoding="utf-8"))

    # --- The mandatory executable controls ---------------------------------

    def test_authoritative_to_suspended_replaces_the_instruction_body(self):
        result = self._run("CUTOVER_IN_PROGRESS")
        self.assertEqual(
            result.returncode, 0, f"expected success, got:\n{result.stdout}\n{result.stderr}"
        )
        self.assertIn(AGENTS_SUSPENDED, self._agents())
        self.assertNotIn(AGENTS_AUTHORITATIVE, self._agents())
        self.assertIn(SKILL_SUSPENDED, self._skill())
        self.assertNotIn(SKILL_AUTHORITATIVE, self._skill())
        self.assertIn(
            "CUTOVER_IN_PROGRESS",
            self._receipt()["authority_status"]["canonical_mutable_authority"],
        )

    def test_suspended_to_authoritative_replaces_the_instruction_body(self):
        # THE DEFECT: the resume must find the SUSPENDED body and put the
        # authoritative one back. Matching only the authoritative form left the
        # frozen instruction in place.
        self.assertEqual(self._run("CUTOVER_IN_PROGRESS").returncode, 0)
        result = self._run("LEDGER_AUTHORITATIVE")
        self.assertEqual(
            result.returncode, 0, f"expected success, got:\n{result.stdout}\n{result.stderr}"
        )
        self.assertIn(AGENTS_AUTHORITATIVE, self._agents())
        self.assertNotIn(AGENTS_SUSPENDED, self._agents())
        self.assertIn(SKILL_AUTHORITATIVE, self._skill())
        self.assertNotIn(SKILL_SUSPENDED, self._skill())

    def test_full_round_trip_restores_every_surface_byte_exactly(self):
        before = (
            self.agents.read_bytes(),
            self.skill.read_bytes(),
            self.receipt.read_bytes(),
        )
        self.assertEqual(self._run("CUTOVER_IN_PROGRESS").returncode, 0)
        self.assertEqual(self._run("LEDGER_AUTHORITATIVE").returncode, 0)
        after = (
            self.agents.read_bytes(),
            self.skill.read_bytes(),
            self.receipt.read_bytes(),
        )
        self.assertEqual(
            before,
            after,
            "a suspend/resume round trip must restore every declaration "
            "surface byte-exactly",
        )

    def test_surface_without_a_recognised_body_is_refused(self):
        self.agents.write_text(
            "**Authority mode: `LEDGER_AUTHORITATIVE`.** No recognised body here.\n",
            encoding="utf-8",
        )
        before = self.agents.read_bytes()
        result = self._run("CUTOVER_IN_PROGRESS")
        self.assertNotEqual(result.returncode, 0, "the switch must fail closed")
        self.assertIn("no recognised authority instruction body", result.stderr)
        self.assertEqual(before, self.agents.read_bytes())

    def test_surface_with_two_recognised_bodies_is_refused(self):
        self.agents.write_text(
            CANONICAL_AGENTS + AGENTS_SUSPENDED + "\n", encoding="utf-8"
        )
        result = self._run("CUTOVER_IN_PROGRESS")
        self.assertNotEqual(result.returncode, 0, "the switch must fail closed")
        self.assertIn("exactly one semantic replacement", result.stderr)

    def test_refused_switch_leaves_every_surface_untouched(self):
        # The pre-flight validates EVERY surface before ANY surface is
        # written, so a refused switch can never leave the declaration
        # half-switched.
        self.skill.write_text(
            "**Authority mode: `LEDGER_AUTHORITATIVE`.** No recognised body here.\n",
            encoding="utf-8",
        )
        before = (self.agents.read_bytes(), self.receipt.read_bytes())
        result = self._run("CUTOVER_IN_PROGRESS")
        self.assertNotEqual(result.returncode, 0, "the switch must fail closed")
        self.assertEqual(before, (self.agents.read_bytes(), self.receipt.read_bytes()))

    def test_legacy_authoritative_is_never_granted(self):
        result = self._run("LEGACY_AUTHORITATIVE")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("LEGACY_AUTHORITATIVE is never granted", result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
