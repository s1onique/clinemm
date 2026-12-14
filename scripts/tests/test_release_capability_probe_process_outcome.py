#!/usr/bin/env python3
"""ACT-CLINEMM-DEV-02A-C4-C3 (F81) — RELEASE-PREPARATION PROCESS-OUTCOME CONSERVATION.

RED counterexamples reproduced against the ACTUAL release-preparation consumer
(``scripts/build_dogfood_vsix_lib.py::_probe_staged_kernel_capabilities``, reached
through the real ``subprocess`` branch — only the child process is controlled):

  EXIT_NONZERO_WITH_POSITIVE_JSON
      The probe printed a perfectly positive result document and then terminated
      non-zero. Before this ACT the consumer parsed stdout and ignored
      ``returncode``, so a crashed probe qualified the artifact.

  EXIT_ZERO_WITH_MISSING_CAPABILITIES
      Exit 0 with a result document that carries no capability vocabulary.

  EXIT_ZERO_WITH_MALFORMED_CAPABILITIES
      Exit 0 with a vocabulary that is not a sequence of capability strings
      (also: stdout that is not a result document at all).

  EXIT_ZERO_WITH_INCOMPLETE_REQUIRED_CAPABILITIES
      Exit 0 with a vocabulary that omits a capability the incumbent TypeScript
      contract requires.

Admission contract enforced at the single existing Python boundary:

    PROCESS_TERMINATION_SUCCESS
    AND VALID_RESULT_SCHEMA
    AND POSITIVE_QUALIFICATION
    AND REQUIRED_CAPABILITY_VOCABULARY

Positive and explicit-negative controls are preserved. The required vocabulary is
READ from ``TWL_KERNEL_REQUIRED_AUTHORITY_CAPABILITIES`` in the staged worktree, so
the assertions prove the consumer reuses the incumbent contract instead of
restating a competing one.
"""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

_HERE = Path(__file__).resolve().parent
_SCRIPTS = _HERE.parent
sys.path.insert(0, str(_SCRIPTS))

import build_dogfood_vsix_lib as lib  # noqa: E402
from build_dogfood_vsix_lib import BuildError, _probe_staged_kernel_capabilities  # noqa: E402

_KERNEL = {"name": "task-work-ledger"}
_REQUIRED = ("host_verification", "executable_verification", "semantic_attestation")


def _stage(root: Path, vocabulary: tuple = _REQUIRED) -> Path:
    """A staged worktree carrying the REAL TypeScript vocabulary contract."""
    apps = root / "apps" / "vscode"
    contract = apps / lib._REQUIRED_CAPABILITY_VOCABULARY_SOURCE
    contract.parent.mkdir(parents=True, exist_ok=True)
    entries = "".join(f'\t"{capability}",\n' for capability in vocabulary)
    contract.write_text(
        "export const TWL_KERNEL_REQUIRED_AUTHORITY_CAPABILITIES: readonly string[] = [\n"
        f"{entries}]\n"
    )
    entrypoint = apps / lib._KERNEL_CAPABILITY_PROBE_SCRIPT
    entrypoint.parent.mkdir(parents=True, exist_ok=True)
    entrypoint.write_text("// headless capability probe entrypoint (fixture)\n")
    return apps


def _completed(returncode: int, stdout: str, stderr: str = "") -> subprocess.CompletedProcess:
    return subprocess.CompletedProcess(["bun", "probe"], returncode, stdout, stderr)


class _ProbeHarness(unittest.TestCase):
    def invoke(self, apps: Path, completed: subprocess.CompletedProcess) -> tuple:
        with mock.patch.object(lib.shutil, "which", lambda _name: "/opt/homebrew/bin/bun"), \
             mock.patch.object(lib.subprocess, "run", lambda *a, **k: completed):
            return _probe_staged_kernel_capabilities(
                kernel=_KERNEL,
                stage_apps_vscode=apps,
                staged_js=apps / "runtime-assets" / "task-work-ledger.js",
            )

    def refuse(self, completed: subprocess.CompletedProcess, marker: str) -> str:
        with tempfile.TemporaryDirectory(prefix="c4c3-f81-") as td:
            apps = _stage(Path(td))
            with self.assertRaises(BuildError) as ctx:
                self.invoke(apps, completed)
        message = str(ctx.exception)
        self.assertIn(marker, message)
        return message


class TestPositiveAndNegativeControls(_ProbeHarness):
    def test_positive_control_qualified(self) -> None:
        payload = json.dumps({"ok": True, "capabilities": list(_REQUIRED)})
        with tempfile.TemporaryDirectory(prefix="c4c3-f81-ok-") as td:
            apps = _stage(Path(td))
            caps = self.invoke(apps, _completed(0, payload))
        self.assertEqual(caps, _REQUIRED)

    def test_explicit_negative_control_classified_refusal(self) -> None:
        payload = json.dumps({"ok": False, "stage": "authority_capability_mismatch"})
        message = self.refuse(
            _completed(3, payload), "HALT_KERNEL_CAPABILITY_PROBE_REFUSED"
        )
        self.assertIn("authority_capability_mismatch", message)

    def test_unsupported_operation_is_distinct_from_incomplete_vocabulary(self) -> None:
        # An otherwise integral artifact that cannot ANSWER the required operation
        # is refused as a classified semantic refusal, never as a vocabulary gap.
        payload = json.dumps({"ok": False, "stage": "probe_execution_failure"})
        message = self.refuse(
            _completed(4, payload), "HALT_KERNEL_CAPABILITY_PROBE_REFUSED"
        )
        self.assertIn("probe_execution_failure", message)
        self.assertNotIn("VOCABULARY_INCOMPLETE", message)


class TestReproducedCounterexamples(_ProbeHarness):
    def test_exit_nonzero_with_positive_json(self) -> None:
        payload = json.dumps({"ok": True, "capabilities": list(_REQUIRED)})
        message = self.refuse(
            _completed(4, payload, "kernel thread aborted after declaring"),
            "HALT_KERNEL_CAPABILITY_PROBE_PROCESS_FAILED",
        )
        self.assertIn("exit code 4", message)

    def test_exit_zero_with_missing_capabilities(self) -> None:
        self.refuse(
            _completed(0, json.dumps({"ok": True})),
            "HALT_KERNEL_CAPABILITY_PROBE_VOCABULARY_INVALID",
        )

    def test_exit_zero_with_malformed_capabilities(self) -> None:
        self.refuse(
            _completed(0, json.dumps({"ok": True, "capabilities": "host_verification"})),
            "HALT_KERNEL_CAPABILITY_PROBE_VOCABULARY_INVALID",
        )
        self.refuse(
            _completed(0, json.dumps({"ok": True, "capabilities": ["host_verification", 7]})),
            "HALT_KERNEL_CAPABILITY_PROBE_VOCABULARY_INVALID",
        )
        self.refuse(
            _completed(0, "not-a-result-document"),
            "HALT_KERNEL_CAPABILITY_PROBE_UNREADABLE",
        )

    def test_exit_zero_with_incomplete_required_capabilities(self) -> None:
        message = self.refuse(
            _completed(
                0,
                json.dumps(
                    {
                        "ok": True,
                        "capabilities": ["host_verification", "executable_verification"],
                    }
                ),
            ),
            "HALT_KERNEL_CAPABILITY_PROBE_VOCABULARY_INCOMPLETE",
        )
        self.assertIn("semantic_attestation", message)


class TestVocabularyOwnership(_ProbeHarness):
    def test_required_vocabulary_is_read_from_the_incumbent_contract(self) -> None:
        # No competing interpretation is hardcoded in Python: changing the
        # TypeScript contract changes what the consumer requires.
        custom = ("host_verification", "artifact_provenance")
        with tempfile.TemporaryDirectory(prefix="c4c3-f81-owner-") as td:
            apps = _stage(Path(td), vocabulary=custom)
            caps = self.invoke(
                apps, _completed(0, json.dumps({"ok": True, "capabilities": list(custom)}))
            )
            self.assertEqual(caps, custom)
            with self.assertRaises(BuildError) as ctx:
                self.invoke(
                    apps,
                    _completed(0, json.dumps({"ok": True, "capabilities": list(_REQUIRED)})),
                )
        self.assertIn("artifact_provenance", str(ctx.exception))

    def test_unreadable_contract_refuses_rather_than_admits(self) -> None:
        with tempfile.TemporaryDirectory(prefix="c4c3-f81-nocontract-") as td:
            apps = Path(td) / "apps" / "vscode"
            apps.mkdir(parents=True)
            with self.assertRaises(BuildError) as ctx:
                self.invoke(
                    apps,
                    _completed(0, json.dumps({"ok": True, "capabilities": list(_REQUIRED)})),
                )
        self.assertIn("HALT_KERNEL_CAPABILITY_VOCABULARY_UNREADABLE", str(ctx.exception))


if __name__ == "__main__":
    unittest.main()
