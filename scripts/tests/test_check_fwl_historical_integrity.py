"""
Unit tests for scripts/check-fwl-historical-integrity.py (Gate 4).

ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 — D1 correction.

The defect under correction: the validator enumerated the CURRENT worktree
instead of the FROZEN source inventory, so DELETING a historical epic
document still reported PASS and exited 0.

These tests execute the ACTUAL validator (as a subprocess) against a
DISPOSABLE git repository. No test touches the canonical repository's
historical sources.

Witnesses required by the correction:
  1. unchanged inventory                    -> PASS (exit 0)
  2. deleted historical document            -> FAIL (exit 1)
  3. added historical document              -> FAIL (exit 1)
  4. modified historical document           -> FAIL (exit 1)
  5. renamed historical document            -> FAIL (exit 1)
  6. unavailable historical commit          -> FAIL (exit 1)

Stdlib unittest only, matching the repository's script conventions.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parent.parent
VALIDATOR = REPO_ROOT / "scripts" / "check-fwl-historical-integrity.py"

BOARD = ".factory/epic-board.md"
EPIC_A = ".factory/epics/EPIC-A.md"
EPIC_B = ".factory/epics/EPIC-B.md"
RECEIPT_REL = ".factory/migration/FWL-INSTALL/install-receipt.json"


def _git(repo: Path, *args: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["git", "-C", str(repo), *args],
        capture_output=True,
        text=True,
        check=False,
    )


class TestHistoricalIntegrityInventory(unittest.TestCase):
    """The frozen-inventory derivation must be conservative."""

    def setUp(self):
        self.repo = Path(tempfile.mkdtemp(prefix="fwl-historical-integrity."))
        self.addCleanup(shutil.rmtree, self.repo, ignore_errors=True)

        _git(self.repo, "init", "--quiet", "--initial-branch=main")
        _git(self.repo, "config", "user.email", "witness@cline.local")
        _git(self.repo, "config", "user.name", "FWL Integrity Witness")

        # The historical surfaces at the frozen head.
        (self.repo / ".factory" / "epics").mkdir(parents=True)
        (self.repo / ".factory" / "epic-board.md").write_text("board\n", encoding="utf-8")
        (self.repo / ".factory" / "epics" / "EPIC-A.md").write_text("A\n", encoding="utf-8")
        (self.repo / ".factory" / "epics" / "EPIC-B.md").write_text("B\n", encoding="utf-8")
        _git(self.repo, "add", "-A")
        _git(self.repo, "commit", "--quiet", "-m", "historical sources")
        self.head = _git(self.repo, "rev-parse", "HEAD").stdout.strip()

        # The install receipt naming the frozen historical source head.
        receipt_path = self.repo / RECEIPT_REL
        receipt_path.parent.mkdir(parents=True, exist_ok=True)
        receipt_path.write_text(
            json.dumps({"historical_source_head": self.head}, indent=2) + "\n",
            encoding="utf-8",
        )

    def _run(self) -> subprocess.CompletedProcess:
        env = dict(os.environ)
        env["FWL_REPO_ROOT"] = str(self.repo)
        return subprocess.run(
            ["python3", str(VALIDATOR)],
            capture_output=True,
            text=True,
            check=False,
            env=env,
        )

    def test_unchanged_inventory_passes(self):
        result = self._run()
        self.assertEqual(
            result.returncode, 0, f"expected PASS, got:\n{result.stdout}\n{result.stderr}"
        )
        self.assertIn("RESULT: PASS", result.stdout)

    def test_deleted_historical_document_fails(self):
        (self.repo / ".factory" / "epics" / "EPIC-A.md").unlink()
        result = self._run()
        self.assertEqual(result.returncode, 1, f"expected FAIL, got:\n{result.stdout}")
        self.assertIn("EPIC-A.md", result.stderr)
        self.assertIn("MISSING", result.stderr)

    def test_added_historical_document_fails(self):
        (self.repo / ".factory" / "epics" / "EPIC-C.md").write_text("C\n", encoding="utf-8")
        result = self._run()
        self.assertEqual(result.returncode, 1, f"expected FAIL, got:\n{result.stdout}")
        self.assertIn("EPIC-C.md", result.stderr)
        self.assertIn("ADDED", result.stderr)

    def test_modified_historical_document_fails(self):
        (self.repo / ".factory" / "epics" / "EPIC-B.md").write_text("B modified\n", encoding="utf-8")
        result = self._run()
        self.assertEqual(result.returncode, 1, f"expected FAIL, got:\n{result.stdout}")
        self.assertIn("EPIC-B.md", result.stderr)
        self.assertIn("drifted", result.stderr)

    def test_renamed_historical_document_fails(self):
        (self.repo / ".factory" / "epics" / "EPIC-B.md").rename(
            self.repo / ".factory" / "epics" / "EPIC-B-RENAMED.md"
        )
        result = self._run()
        self.assertEqual(result.returncode, 1, f"expected FAIL, got:\n{result.stdout}")
        self.assertIn("EPIC-B.md", result.stderr)

    def test_unavailable_historical_commit_fails(self):
        receipt_path = self.repo / RECEIPT_REL
        receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
        receipt["historical_source_head"] = "0" * 40
        receipt_path.write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
        result = self._run()
        self.assertEqual(result.returncode, 1, f"expected FAIL, got:\n{result.stdout}")
        self.assertIn("not present in this", result.stderr)


if __name__ == "__main__":
    unittest.main()
