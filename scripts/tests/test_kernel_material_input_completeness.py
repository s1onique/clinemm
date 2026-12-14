#!/usr/bin/env python3
"""ACT-CLINEMM-DEV-02A-C4 (F64) — material-input COMPLETENESS at release
preparation.

Permanent executable witness for the release-integrity defect closed in this
ACT. Before the correction, ``stage_elm_kernel_runtime_asset`` verified only the
material inputs that the supplied ``.build.json`` document itself enumerated. It
therefore proved that every LISTED input was unchanged, but never that the list
was COMPLETE — a material Elm source added to the worktree after the artifact was
built was invisible to release preparation.

These tests are a discriminating triple against the real consumer:

    complete document            -> ACCEPTED   (the fix must not break the
                                                legitimate case)
    additional unlisted input    -> REFUSED    (the defect)
    unsupported schemaVersion    -> REFUSED    (unknown shape is not reinterpreted)

The expected digest is produced by the kernel's OWN canonical implementation
(``apps/vscode/elm/task-work-ledger/scripts/kernel-build-inputs.mjs``) through a
generated driver module, so the test asserts against the same authority
production uses instead of a second, drift-prone algorithm.
"""

from __future__ import annotations

import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest import mock
from pathlib import Path

_HERE = Path(__file__).resolve().parent
_SCRIPTS = _HERE.parent
_REPO = _SCRIPTS.parent
sys.path.insert(0, str(_SCRIPTS))

import build_dogfood_vsix_lib as lib  # noqa: E402
from build_dogfood_vsix_lib import (  # noqa: E402
    BuildError,
    stage_elm_kernel_runtime_asset,
)

_KERNEL = "task-work-ledger"
_FINGERPRINT = _REPO / "apps/vscode/elm" / _KERNEL / "scripts" / "kernel-build-inputs.mjs"
_PROTOCOL = "clinemm.task-work-ledger.protocol.v2"
_JS_BYTES = b"// task-work-ledger kernel payload (F64 witness)\n"
_COMPILER_IDENTITY = "elm 0.19.2 sha256:" + ("c" * 64)
_OTHER_KERNELS = (
    "completion-authority",
    "task-header-orchestration",
    "completion-continuation-control",
    "background-notify-authority",
    "deferred-completion-barrier",
)

_DRIVER_SOURCE = '''
process.argv[1] = "__clinemm_f64_test_import__"
const [, , target, rootDir, compilerIdentity, mode] = process.argv
const url = target.startsWith("file:") ? target : `file://${target}`
const mod = await import(url)
if (mode === "list") {
\tprocess.stdout.write(JSON.stringify(mod.collectMaterialInputPaths(rootDir)))
} else {
\tprocess.stdout.write(mod.computeBuildInputDigest({ rootDir, compilerIdentity }))
}
'''


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _sha256_file(path: Path) -> str:
    return "sha256:" + _sha256_bytes(path.read_bytes())


def _runtime() -> str:
    for candidate in ("node", "bun"):
        found = shutil.which(candidate)
        if found:
            return found
def _write_other_kernels(stage: Path) -> None:
    """Stage the five kernels that have no provenance sidecar."""
    for name in _OTHER_KERNELS:
        vendor = stage / "elm" / name / "vendor"
        vendor.mkdir(parents=True, exist_ok=True)
        (vendor / f"{name}.js").write_bytes(_JS_BYTES)
        (vendor / f"{name}.js.sha256").write_text(_sha256_bytes(_JS_BYTES) + "\n")


def _build_kernel_root(stage: Path) -> Path:
    """A task-work-ledger root holding every FIXED material input the canonical
    fingerprint declares, so the only possible discrepancy in a test is the one
    the test introduces."""
    root = stage / "elm" / _KERNEL
    for directory in ("src", "scripts", "vendor"):
        (root / directory).mkdir(parents=True, exist_ok=True)
    (root / "kernel-protocol.txt").write_text(_PROTOCOL + "\n")
    (root / "elm.json").write_text('{"type":"application","source-directories":["src"]}\n')
    (root / "src" / "Main.elm").write_text("module Main exposing (main)\n")
    (root / "scripts" / "build-elm.sh").write_text("#!/bin/bash\nexit 0\n")
    shutil.copy2(_FINGERPRINT, root / "scripts" / "kernel-build-inputs.mjs")
    (root / "vendor" / f"{_KERNEL}.js").write_bytes(_JS_BYTES)
    (root / "vendor" / f"{_KERNEL}.js.sha256").write_text(
        _sha256_bytes(_JS_BYTES) + "\n"
    )
    return root


def _evaluate_fingerprint(driver: Path, target: Path, root: Path, mode: str) -> str:
    completed = subprocess.run(
        [_runtime(), str(driver), str(target), str(root), _COMPILER_IDENTITY, mode],
        capture_output=True,
        text=True,
        check=False,
    )
    if completed.returncode != 0:
        raise AssertionError(
            f"canonical fingerprint evaluation failed: {completed.stderr[:400]}"
        )
    return completed.stdout.strip()


def _write_document(root: Path, *, digest: str, schema: int = 1, paths=None) -> None:
    listed = paths if paths is not None else None
    document = {
        "schemaVersion": schema,
        "kernel": _KERNEL,
        "protocolCompatibility": _PROTOCOL,
        "buildInputDigest": digest,
        "compilerIdentity": _COMPILER_IDENTITY,
        "artifactDigest": "sha256:" + _sha256_bytes(_JS_BYTES),
        "buildArguments": "elm make src/Main.elm --output=vendor/task-work-ledger.js",
        "materialInputs": [
            {"path": path, "digest": _sha256_file(root / path)} for path in (listed or [])
        ],
    }
    (root / "vendor" / f"{_KERNEL}.js.build.json").write_text(
        json.dumps(document, indent=2) + "\n"
    )


class TestMaterialInputCompleteness(unittest.TestCase):
    """F64 — the declared input population must be COMPLETE, not merely consistent."""

    def _stage(self, prepare) -> str:
        with tempfile.TemporaryDirectory(prefix="f64-case-") as td:
            stage = Path(td) / "apps" / "vscode"
            _write_other_kernels(stage)
            root = _build_kernel_root(stage)
            driver = Path(td) / "driver.mjs"
            driver.write_text(_DRIVER_SOURCE)

            def canonical() -> str:
                return _evaluate_fingerprint(
                    driver,
                    root / "scripts" / "kernel-build-inputs.mjs",
                    root,
                    "digest",
                )

            def listed() -> list:
                return json.loads(
                    _evaluate_fingerprint(
                        driver,
                        root / "scripts" / "kernel-build-inputs.mjs",
                        root,
                        "list",
                    )
                )

            prepare(root, canonical, listed)
            try:
                # F78 capability qualification is orthogonal to this F64
                # material-input witness, and its synthetic fixture is not a
                # runnable Elm kernel, so the F78 gate is stubbed here. F78 itself
                # is qualified by test_release_capability_probe_agreement.py.
                with mock.patch.object(
                    lib,
                    "_probe_staged_kernel_capabilities",
                    lambda **_: ("host_verification", "executable_verification"),
                ):
                    stage_elm_kernel_runtime_asset(stage)
                return "ACCEPTED"
            except BuildError as exc:
                return f"REFUSED: {exc}"

    def test_complete_document_is_accepted(self) -> None:
        """CONTROL — a document that enumerates every material input still stages.

        Without this case the refusals below could be satisfied by a validator
        that simply rejects everything.
        """

        def prepare(root, canonical, listed):
            _write_document(root, digest=canonical(), paths=listed())

        self.assertEqual(self._stage(prepare), "ACCEPTED")

    def test_additional_unlisted_material_input_is_refused(self) -> None:
        """THE DEFECT — a new material Elm source omitted from the document.

        The provenance is produced for the original input set and then a genuine
        additional build input appears in the worktree. The predecessor accepted
        this: it only ever iterated the document's own list.
        """

        def prepare(root, canonical, listed):
            original = listed()
            _write_document(root, digest=canonical(), paths=original)
            (root / "src" / "Extra.elm").write_text("module Extra exposing (x)\n")

        outcome = self._stage(prepare)
        self.assertTrue(outcome.startswith("REFUSED"), outcome)
        # Refused for the right reason: the INPUT POPULATION moved, not the bytes.
        self.assertIn("material build inputs", outcome)

    def test_unsupported_provenance_schema_is_refused(self) -> None:
        """An unknown schemaVersion is refused, never reinterpreted as schema 1."""

        def prepare(root, canonical, listed):
            _write_document(root, digest=canonical(), schema=99, paths=listed())

        outcome = self._stage(prepare)
        self.assertTrue(outcome.startswith("REFUSED"), outcome)
        self.assertIn("unsupported staged kernel provenance schema", outcome)

    # ------------------------------------------------------------------
    # ACT-CLINEMM-DEV-02A-C4-C2 (F64) — the `materialInputs` list is an
    # AUTHORITATIVE enumeration of the population the aggregate digest covers,
    # not a diagnostic echo. These four controls establish that a list which
    # disagrees with the canonical population is refused instead of being
    # accepted on the strength of a matching hash.
    # ------------------------------------------------------------------

    def test_modified_material_input_is_refused(self) -> None:
        """MODIFIED_MATERIAL_INPUT — a listed input's bytes advance after the build."""

        def prepare(root, canonical, listed):
            _write_document(root, digest=canonical(), paths=listed())
            # A genuine material input changes AFTER the provenance was written.
            (root / "src" / "Main.elm").write_text(
                "module Main exposing (main)\n-- edited after build\n"
            )

        outcome = self._stage(prepare)
        self.assertTrue(outcome.startswith("REFUSED"), outcome)
        self.assertIn("STALE_RELEASE_INPUT_REFUSED", outcome)

    def test_omitted_material_input_identity_is_refused(self) -> None:
        """OMITTED_MATERIAL_INPUT — the list drops an input the aggregate covers.

        The aggregate digest is still the FULL canonical digest, so a validator
        that trusted the hash alone would admit this document while its stated
        enumeration silently understates the population.
        """

        def prepare(root, canonical, listed):
            dropped = [p for p in listed() if p != "src/Main.elm"]
            _write_document(root, digest=canonical(), paths=dropped)

        outcome = self._stage(prepare)
        self.assertTrue(outcome.startswith("REFUSED"), outcome)
        self.assertIn("materialInputs", outcome)
        self.assertIn("omitted", outcome)

    def test_duplicate_material_input_identity_is_refused(self) -> None:
        """DUPLICATE_MATERIAL_INPUT_IDENTITY — a path is enumerated twice."""

        def prepare(root, canonical, listed):
            doubled = listed() + ["src/Main.elm"]
            _write_document(root, digest=canonical(), paths=doubled)

        outcome = self._stage(prepare)
        self.assertTrue(outcome.startswith("REFUSED"), outcome)
        self.assertIn("more than once", outcome)

    def test_inconsistent_list_and_aggregate_digest_is_refused(self) -> None:
        """INCONSISTENT_MATERIAL_INPUT_LIST_AND_AGGREGATE_DIGEST — a listed digest
        disagrees with the actual bytes while the aggregate stays canonical."""

        def prepare(root, canonical, listed):
            _write_document(root, digest=canonical(), paths=listed())
            document = json.loads(
                (root / "vendor" / f"{_KERNEL}.js.build.json").read_text()
            )
            document["materialInputs"][0]["digest"] = "sha256:" + ("0" * 64)
            (root / "vendor" / f"{_KERNEL}.js.build.json").write_text(
                json.dumps(document, indent=2) + "\n"
            )

        outcome = self._stage(prepare)
        self.assertTrue(outcome.startswith("REFUSED"), outcome)
        self.assertIn("STALE_RELEASE_INPUT_REFUSED", outcome)


class TestSourceEnumerationFailure(unittest.TestCase):
    """F67 — a failed source read must refuse, never become an empty source set."""

    def _digest(self, root: Path, driver: Path):
        completed = subprocess.run(
            [
                _runtime(),
                str(driver),
                str(root / "scripts" / "kernel-build-inputs.mjs"),
                str(root),
                _COMPILER_IDENTITY,
                "digest",
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        return completed.returncode, completed.stdout.strip(), completed.stderr.strip()

    def _root(self, td: Path) -> Path:
        root = td / "kernel"
        for directory in ("src", "scripts"):
            (root / directory).mkdir(parents=True, exist_ok=True)
        (root / "kernel-protocol.txt").write_text(_PROTOCOL + "\n")
        (root / "elm.json").write_text('{"type":"application","source-directories":["src"]}\n')
        (root / "src" / "Main.elm").write_text("module Main exposing (main)\n")
        (root / "scripts" / "build-elm.sh").write_text("#!/bin/bash\n")
        shutil.copy2(_FINGERPRINT, root / "scripts" / "kernel-build-inputs.mjs")
        return root

    def test_enumeration_failure_is_refused_not_treated_as_empty(self) -> None:
        with tempfile.TemporaryDirectory(prefix="f67-case-") as td:
            driver = Path(td) / "driver.mjs"
            driver.write_text(_DRIVER_SOURCE)
            root = self._root(Path(td))

            rc, digest, _ = self._digest(root, driver)
            self.assertEqual(rc, 0, "control: a healthy tree must still digest")
            self.assertTrue(digest.startswith("sha256:"))

            # A regular file where the source DIRECTORY is expected makes
            # readdirSync throw. The predecessor returned an empty list here.
            shutil.rmtree(root / "src")
            (root / "src").write_text("not a directory\n")

            rc, digest, err = self._digest(root, driver)
            self.assertNotEqual(rc, 0, "enumeration failure must not exit 0")
            self.assertEqual(digest, "", "no digest may be produced")
            self.assertIn("HALT_KERNEL_SOURCE_ENUMERATION_FAILED", err)


if __name__ == "__main__":
    unittest.main()
