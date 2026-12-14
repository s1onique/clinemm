#!/usr/bin/env python3
"""ACT-CLINEMM-DEV-02A-C4-C2 (F78/F79) — release-preparation semantic qualification.

Permanent executable witnesses that release preparation REUSES the incumbent kernel
capability probe instead of a file copy alone:

  * F78 — ``stage_elm_kernel_runtime_asset`` refuses to treat a staged artifact as
    a qualified release member unless the capability probe reports the required
    authority vocabulary (``ok: true``). A probe that reports ``ok: false`` with a
    classified stage — e.g. ``authority_capability_mismatch`` for an internally
    consistent but semantically incompatible artifact — aborts staging.

  * F79 — a probe result that cannot answer the required capability operation is
    refused (never silently treated as a fresh, qualified artifact).

The TypeScript witnesses in
``task-work-ledger.deterministic-execution-verification02a.dev02a-c4c1.w3-kernel-compatibility.test.ts``
establish that the REAL probe refuses the REAL controlled incompatible artifact;
this module establishes that the actual Python release-preparation consumer
INVOKES that probe and refuses on a non-qualifying result, and that the probe is
gated data-driven to the one kernel that carries the authority-vocabulary
contract.
"""

from __future__ import annotations

import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

_HERE = Path(__file__).resolve().parent
_SCRIPTS = _HERE.parent
sys.path.insert(0, str(_SCRIPTS))

import build_dogfood_vsix_lib as lib  # noqa: E402
from build_dogfood_vsix_lib import (  # noqa: E402
    BuildError,
    _ELM_KERNELS,
    _probe_staged_kernel_capabilities,
    stage_elm_kernel_runtime_asset,
)

_CAPABILITY_KERNEL = "task-work-ledger"


def _write_all_kernel_artifacts(root: Path) -> Path:
    """Populate every staged row's source .js + .sha256 (+ provenance) with fake
    bytes so ``stage_elm_kernel_runtime_asset`` can reach the per-row probe gate.
    The heavy fingerprint recompute is separately covered, so it is patched out by
    the caller."""
    apps = root / "apps" / "vscode"
    for row in _ELM_KERNELS:
        js = apps / row["source_js"]
        js.parent.mkdir(parents=True, exist_ok=True)
        data = f"// {row['name']} fake kernel payload (F78/F79)\n".encode()
        js.write_bytes(data)
        (apps / row["source_sha"]).write_text(
            hashlib.sha256(data).hexdigest() + "\n"
        )
        meta = row.get("source_metadata")
        if meta:
            (apps / meta).write_text(json.dumps({"schemaVersion": 1}))
    return apps


class TestProbeStagedKernelCapabilities(unittest.TestCase):
    """The helper refuses every non-qualifying probe result."""

    _ROW = {"name": _CAPABILITY_KERNEL}
    _JS = Path("/nonexistent/task-work-ledger.js")
    # ACT-CLINEMM-DEV-02A-C4-C3 (F81): the required vocabulary is resolved from the
    # TypeScript contract; these unit cases pin it so they exercise the admission
    # logic rather than the worktree read.
    _REQUIRED = ("host_verification", "executable_verification", "semantic_attestation")

    def setUp(self) -> None:
        patcher = mock.patch.object(
            lib, "_required_kernel_capability_vocabulary", lambda _stage: self._REQUIRED
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_ok_result_returns_capabilities(self) -> None:
        def runner(*, kernel_name, staged_js):
            self.assertEqual(kernel_name, _CAPABILITY_KERNEL)
            return {"ok": True, "capabilities": list(self._REQUIRED)}

        caps = _probe_staged_kernel_capabilities(
            kernel=self._ROW,
            stage_apps_vscode=Path("/tmp"),
            staged_js=self._JS,
            probe_runner=runner,
        )
        self.assertEqual(caps, self._REQUIRED)

    def test_classified_refusal_aborts_staging(self) -> None:
        def runner(*, kernel_name, staged_js):
            return {"ok": False, "stage": "authority_capability_mismatch"}

        with self.assertRaises(BuildError) as ctx:
            _probe_staged_kernel_capabilities(
                kernel=self._ROW,
                stage_apps_vscode=Path("/tmp"),
                staged_js=self._JS,
                probe_runner=runner,
            )
        message = str(ctx.exception)
        self.assertIn("HALT_KERNEL_CAPABILITY_PROBE_REFUSED", message)
        self.assertIn("authority_capability_mismatch", message)

    def test_non_dict_result_aborts_staging(self) -> None:
        # ACT-CLINEMM-DEV-02A-C4-C3 (F81): a non-object result is a SCHEMA refusal,
        # classified separately from a semantic refusal.
        with self.assertRaises(BuildError) as ctx:
            _probe_staged_kernel_capabilities(
                kernel=self._ROW,
                stage_apps_vscode=Path("/tmp"),
                staged_js=self._JS,
                probe_runner=lambda **_: None,
            )
        self.assertIn("HALT_KERNEL_CAPABILITY_PROBE_SCHEMA_INVALID", str(ctx.exception))


class TestCapabilityProbeGating(unittest.TestCase):
    """The probe is data-driven to the kernel that carries the contract."""

    def test_only_task_work_ledger_declares_capability_probe(self) -> None:
        flagged = [row["name"] for row in _ELM_KERNELS if row.get("capability_probe")]
        self.assertEqual(flagged, [_CAPABILITY_KERNEL])


class TestStagingInvokesCapabilityProbe(unittest.TestCase):
    """The ACTUAL release-preparation consumer invokes the probe and refuses."""

    def test_staging_invokes_probe_for_flagged_kernel_and_succeeds_when_qualified(self) -> None:
        with tempfile.TemporaryDirectory(prefix="c4c2-f78-wire-") as td:
            apps = _write_all_kernel_artifacts(Path(td))
            calls: list[str] = []

            def recorder(*, kernel, stage_apps_vscode, staged_js):
                calls.append(kernel["name"])
                return ("host_verification", "executable_verification")

            with mock.patch.object(lib, "_verify_staged_kernel_metadata", lambda **_: None), \
                 mock.patch.object(lib, "_probe_staged_kernel_capabilities", recorder):
                stage_elm_kernel_runtime_asset(apps)

            self.assertEqual(calls, [_CAPABILITY_KERNEL])

    def test_staging_refuses_when_probe_reports_incompatible(self) -> None:
        with tempfile.TemporaryDirectory(prefix="c4c2-f78-wire-refuse-") as td:
            apps = _write_all_kernel_artifacts(Path(td))

            def refusing(*, kernel, stage_apps_vscode, staged_js):
                raise BuildError(
                    "HALT_KERNEL_CAPABILITY_PROBE_REFUSED: authority_capability_mismatch"
                )

            with mock.patch.object(lib, "_verify_staged_kernel_metadata", lambda **_: None), \
                 mock.patch.object(lib, "_probe_staged_kernel_capabilities", refusing):
                with self.assertRaises(BuildError) as ctx:
                    stage_elm_kernel_runtime_asset(apps)
            self.assertIn("HALT_KERNEL_CAPABILITY_PROBE_REFUSED", str(ctx.exception))


if __name__ == "__main__":
    unittest.main()
