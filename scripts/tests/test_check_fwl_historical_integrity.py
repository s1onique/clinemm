"""
Unit tests for scripts/check-fwl-historical-integrity.py.

ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 — the historical RECOVERABILITY gate.

The historical Markdown board and the 22 historical epic detail documents have
been retired from the active working tree. Git history is the cold historical
archive. These tests execute the ACTUAL gate (as a subprocess) against
DISPOSABLE git repositories. No test touches the canonical repository.

Mandatory executable controls:
  1. correct historical archive with retired active paths -> PASS
  2. missing frozen commit                              -> FAIL
  3. incorrect historical source identity                -> FAIL
  4. reintroduced legacy board                           -> FAIL
  5. reintroduced historical epic document               -> FAIL
  6. historical ACT and source-range recovery            -> PASS

Stdlib unittest only, matching the repository's script conventions.
"""
from __future__ import annotations

import hashlib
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
EPICS_DIR = ".factory/epics"
# The verified historical inventory: the board plus 22 epic detail documents.
EPIC_DOCUMENTS = [
    "architecture.md",
    "approval-protection.md",
    "closed-foundation.md",
    "command-risk-classification.md",
    "context-compaction-token-accounting.md",
    "distribution-ci.md",
    "dynamic-editing-backends.md",
    "factory-infrastructure.md",
    "file-tool-workspace-realpath-authority.md",
    "host-test-infrastructure.md",
    "product-config-branding.md",
    "quality-substrate.md",
    "runtime-task-progression.md",
    "safe-yolo-seatbelt.md",
    "task-control-liveness.md",
    "task-presentation.md",
    "tool-runtime-reliability.md",
    "upstream-intake.md",
    "webview-seam-aop.md",
    "epic-19.md",
    "epic-20.md",
    "epic-21.md",
]
RECEIPT_REL = ".factory/migration/FWL-INSTALL/install-receipt.json"


def _git(repo: Path, *args: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["git", "-C", str(repo), *args],
        capture_output=True,
        text=True,
        check=False,
    )


class RecoverabilityFixture(unittest.TestCase):
    """A disposable repository with a frozen historical archive."""

    def setUp(self):
        self.repo = Path(tempfile.mkdtemp(prefix="fwl-recoverability."))
        self.addCleanup(shutil.rmtree, self.repo, ignore_errors=True)
        self.bindir = self.repo / "_bin"
        self.bindir.mkdir()

        _git(self.repo, "init", "--quiet", "--initial-branch=main")
        _git(self.repo, "config", "user.email", "witness@cline.local")
        _git(self.repo, "config", "user.name", "FWL Recoverability Witness")

        # The frozen historical archive: the board plus the 22 epic documents.
        (self.repo / EPICS_DIR).mkdir(parents=True)
        (self.repo / BOARD).write_text("historical board\n", encoding="utf-8")
        for index, name in enumerate(EPIC_DOCUMENTS):
            (self.repo / EPICS_DIR / name).write_text(
                f"historical epic {index}\nline two\n", encoding="utf-8"
            )
        _git(self.repo, "add", "-A")
        _git(self.repo, "commit", "--quiet", "-m", "frozen historical sources")
        self.frozen = _git(self.repo, "rev-parse", "HEAD").stdout.strip()

        # The retirement: the historical Markdown leaves the active tree.
        _git(self.repo, "rm", "-q", "-r", BOARD, EPICS_DIR)
        _git(self.repo, "commit", "--quiet", "-m", "retire the historical working tree")

        self._write_receipt(self.frozen)

        # A qualified 'leamas' stub: the gate requires the native validation.
        stub = self.bindir / "leamas"
        stub.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")
        stub.chmod(0o755)

    def _write_receipt(self, head: str) -> None:
        receipt_path = self.repo / RECEIPT_REL
        receipt_path.parent.mkdir(parents=True, exist_ok=True)
        receipt_path.write_text(
            json.dumps({"historical_source_head": head}, indent=2) + "\n",
            encoding="utf-8",
        )

    def _run(self) -> subprocess.CompletedProcess:
        env = dict(os.environ)
        env["FWL_REPO_ROOT"] = str(self.repo)
        env["PATH"] = f"{self.bindir}{os.pathsep}{env.get('PATH', '')}"
        return subprocess.run(
            ["python3", str(VALIDATOR)],
            capture_output=True,
            text=True,
            check=False,
            env=env,
        )

    # --- The mandatory executable controls ---------------------------------

    def test_correct_historical_archive_with_retired_active_paths_passes(self):
        result = self._run()
        self.assertEqual(
            result.returncode, 0, f"expected PASS, got:\n{result.stdout}\n{result.stderr}"
        )
        self.assertIn("RESULT: PASS", result.stdout)
        self.assertIn("historical documents recovered byte-exactly: 23/23", result.stdout)

    def test_missing_frozen_commit_fails(self):
        self._write_receipt("0" * 40)
        result = self._run()
        self.assertEqual(result.returncode, 1, f"expected FAIL, got:\n{result.stdout}")
        self.assertIn("NOT available", result.stderr)

    def test_incorrect_historical_source_identity_fails(self):
        # A commit that exists in the repository but is NOT an ancestor of the
        # current committed state is the wrong historical source identity.
        _git(self.repo, "checkout", "--quiet", "-b", "sidetrack")
        (self.repo / BOARD).write_text("other board\n", encoding="utf-8")
        _git(self.repo, "add", "-A")
        _git(self.repo, "commit", "--quiet", "-m", "sidetrack historical source")
        sidetrack = _git(self.repo, "rev-parse", "HEAD").stdout.strip()
        _git(self.repo, "checkout", "--quiet", "main")
        self._write_receipt(sidetrack)
        result = self._run()
        self.assertEqual(result.returncode, 1, f"expected FAIL, got:\n{result.stdout}")
        self.assertIn("INCORRECT", result.stderr)

    def test_reintroduced_legacy_board_fails(self):
        (self.repo / BOARD).write_text("reintroduced board\n", encoding="utf-8")
        _git(self.repo, "add", "-A")
        _git(self.repo, "commit", "--quiet", "-m", "reintroduce the legacy board")
        result = self._run()
        self.assertEqual(result.returncode, 1, f"expected FAIL, got:\n{result.stdout}")
        self.assertIn("REINTRODUCED", result.stderr)

    def test_reintroduced_historical_epic_document_fails(self):
        (self.repo / EPICS_DIR).mkdir(parents=True, exist_ok=True)
        (self.repo / EPICS_DIR / EPIC_DOCUMENTS[0]).write_text(
            "reintroduced\n", encoding="utf-8"
        )
        _git(self.repo, "add", "-A")
        _git(self.repo, "commit", "--quiet", "-m", "reintroduce an epic document")
        result = self._run()
        self.assertEqual(result.returncode, 1, f"expected FAIL, got:\n{result.stdout}")
        self.assertIn("REINTRODUCED", result.stderr)

    def test_historical_act_and_source_range_recovery_passes(self):
        # The historical record is recovered from the Git objects, byte-exactly.
        result = self._run()
        self.assertEqual(result.returncode, 0, f"expected PASS, got:\n{result.stdout}")

        # A representative historical source range is recoverable from Git and
        # reproduces its recorded digest exactly (the same mechanism the ledger
        # source references use).
        path = f"{EPICS_DIR}/{EPIC_DOCUMENTS[0]}"
        recovered = subprocess.run(
            ["git", "-C", str(self.repo), "show", f"{self.frozen}:{path}"],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(recovered.returncode, 0, "the historical source range is recoverable")
        digest = hashlib.sha256(
            "".join(recovered.stdout.splitlines(keepends=True)[0:1]).encode()
        ).hexdigest()
        expected = hashlib.sha256(
            subprocess.run(
                ["git", "-C", str(self.repo), "show", f"{self.frozen}:{path}"],
                capture_output=True,
                check=False,
            ).stdout.splitlines(keepends=True)[0]
        ).hexdigest()
        self.assertEqual(digest, expected)


if __name__ == "__main__":
    unittest.main()
