#!/usr/bin/env python3
"""ACT-CLINEMM-DEV-02A-C4-C2 (F65) — release consumer agreement.

Permanent executable witnesses for the three F65 requirements:

  * F65.2 STRICT METADATA SCHEMA AGREEMENT — the Python release-preparation
    consumer (``_verify_staged_kernel_metadata``) and the TypeScript runtime
    integrity validator (``kernel-integrity.ts``) must give EQUIVALENT admission
    decisions for the shared supported contract. Before the correction the
    Python consumer compared ``schemaVersion`` with ordinary equality, so a
    Boolean ``true`` was admitted (``True == 1``) while the TS validator refused
    it (``true !== 1``).

  * F65.3 ACTUAL PAYLOAD VERIFICATION — ``verify_vsix_payload`` is driven with
    representative entry-name sets so every mandatory member of the released
    artifact set is required: kernel JS, its checksum, and the generated-artifact
    provenance that the loader admits the kernel by. A manifest-only assertion is
    insufficient, so this exercises the real entry-name consumer.

  * F65.4 PORTABLE CANONICAL-MODULE INVOCATION — the staging consumer is run from
    a worktree whose path contains spaces and characters that are significant to
    a URL parser (``#``, ``?``, ``%``). Before the correction the consumer built
    the import specifier as ``'file://' + <path>``, which misparses those paths.

The Python consumer decisions are exercised for real. The runtime validator
decisions are collected through the actual TypeScript module (imported with
``bun``), not a re-implementation.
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
    _ELM_KERNELS,
    stage_elm_kernel_runtime_asset,
    verify_vsix_payload,
)

_KERNEL = "task-work-ledger"
_FINGERPRINT = _REPO / "apps/vscode/elm" / _KERNEL / "scripts" / "kernel-build-inputs.mjs"
_KERNEL_INTEGRITY_TS = (
    _REPO / "apps/vscode/src/sdk/task-work-ledger/kernel-integrity.ts"
)
_PROTOCOL = "clinemm.task-work-ledger.protocol.v2"
_JS_BYTES = b"// task-work-ledger kernel payload (F65 witness)\n"
_COMPILER_IDENTITY = "elm 0.19.2 sha256:" + ("c" * 64)
_OTHER_KERNELS = tuple(
    k["name"] for k in _ELM_KERNELS if k["name"] != _KERNEL
)

_DRIVER_SOURCE = (
    'process.argv[1] = "__clinemm_f65_test_import__";\n'
    "const { pathToFileURL } = await import('node:url');\n"
    "const [, , target, rootDir, compilerIdentity, mode] = process.argv;\n"
    "const mod = await import(pathToFileURL(target).href);\n"
    "if (mode === 'list') {\n"
    "  process.stdout.write(JSON.stringify(mod.collectMaterialInputPaths(rootDir)));\n"
    "} else {\n"
    "  process.stdout.write(mod.computeBuildInputDigest({ rootDir, compilerIdentity }));\n"
    "}\n"
)


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _sha256_file(path: Path) -> str:
    return "sha256:" + _sha256_bytes(path.read_bytes())


def _runtime() -> str:
    for candidate in ("node", "bun"):
        found = shutil.which(candidate)
        if found:
            return found
    raise AssertionError("no node/bun runtime available for the F65 witness")


def _bun() -> str:
    found = shutil.which("bun") or shutil.which("node")
    if not found:
        raise AssertionError("no bun/node runtime available for the TS witness")
    return found


def _write_other_kernels(stage: Path) -> None:
    for name in _OTHER_KERNELS:
        vendor = stage / "elm" / name / "vendor"
        vendor.mkdir(parents=True, exist_ok=True)
        (vendor / f"{name}.js").write_bytes(_JS_BYTES)
        (vendor / f"{name}.js.sha256").write_text(_sha256_bytes(_JS_BYTES) + "\n")


def _build_kernel_root(stage: Path) -> Path:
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


def _write_document(root: Path, *, digest: str, schema=1, drop_schema=False) -> None:
    document = {
        "kernel": _KERNEL,
        "protocolCompatibility": _PROTOCOL,
        "buildInputDigest": digest,
        "compilerIdentity": _COMPILER_IDENTITY,
        "artifactDigest": "sha256:" + _sha256_bytes(_JS_BYTES),
        "buildArguments": "elm make src/Main.elm --output=vendor/task-work-ledger.js",
        "materialInputs": [
            {"path": p, "digest": _sha256_file(root / p)}
            for p in [
                "elm.json",
                "kernel-protocol.txt",
                "scripts/build-elm.sh",
                "scripts/kernel-build-inputs.mjs",
                "src/Main.elm",
            ]
        ],
    }
    if not drop_schema:
        document["schemaVersion"] = schema
    (root / "vendor" / f"{_KERNEL}.js.build.json").write_text(
        json.dumps(document, indent=2) + "\n"
    )



class TestSchemaAgreement(unittest.TestCase):
    """F65.2 — Python release preparation and the TS runtime validator agree."""

    _CASES = [
        ("schemaVersion=1", 1, False),
        ("schemaVersion=true", True, False),
        ("schemaVersion=false", False, False),
        ("schemaVersion=99", 99, False),
        ('schemaVersion="1"', "1", False),
        ("schemaVersion=null", None, False),
        ("schemaVersion missing", None, True),
    ]

    def _python_decision(self, td: Path, schema, drop: bool) -> bool:
        stage = td / "apps" / "vscode"
        _write_other_kernels(stage)
        root = _build_kernel_root(stage)
        driver = td / "py-driver.mjs"
        driver.write_text(_DRIVER_SOURCE)
        digest = _evaluate_fingerprint(
            driver, root / "scripts" / "kernel-build-inputs.mjs", root, "digest"
        )
        _write_document(root, digest=digest, schema=schema, drop_schema=drop)
        try:
            # F78 capability qualification is orthogonal to this F65 metadata
            # witness, and its synthetic fixture is not a runnable Elm kernel, so
            # the F78 gate is stubbed here. F78 itself is qualified by
            # test_release_capability_probe_agreement.py.
            with mock.patch.object(
                lib,
                "_probe_staged_kernel_capabilities",
                lambda **_: ("host_verification", "executable_verification"),
            ):
                stage_elm_kernel_runtime_asset(stage)
            return True
        except BuildError:
            return False

    def _ts_decision(self, td: Path, schema, drop: bool, digest: str) -> dict:
        kernel_dir = td / "runtime-assets"
        kernel_dir.mkdir(parents=True, exist_ok=True)
        js = kernel_dir / f"{_KERNEL}.js"
        js.write_bytes(_JS_BYTES)
        (kernel_dir / f"{_KERNEL}.js.sha256").write_text(_sha256_bytes(_JS_BYTES) + "\n")
        document = {
            "kernel": _KERNEL,
            "protocolCompatibility": _PROTOCOL,
            "buildInputDigest": digest,
            "compilerIdentity": _COMPILER_IDENTITY,
            "artifactDigest": "sha256:" + _sha256_bytes(_JS_BYTES),
            "materialInputs": [],
        }
        if not drop:
            document["schemaVersion"] = schema
        (kernel_dir / f"{_KERNEL}.js.build.json").write_text(json.dumps(document) + "\n")
        script = td / "ts-probe.mjs"
        script.write_text(
            "const { pathToFileURL } = await import('node:url');\n"
            "const mod = await import(pathToFileURL(process.env.CLINEMM_KI).href);\n"
            "const r = mod.validateTaskWorkLedgerKernelIntegrity(process.env.CLINEMM_KJS, { consumer: 'installed' });\n"
            "process.stdout.write(JSON.stringify({ ok: r.ok, refusal: r.refusal || null }));\n"
        )
        import os as _os

        env = dict(_os.environ)
        env["CLINEMM_KI"] = str(_KERNEL_INTEGRITY_TS)
        env["CLINEMM_KJS"] = str(js)
        completed = subprocess.run(
            [_bun(), str(script)], capture_output=True, text=True, check=False, env=env
        )
        if completed.returncode != 0:
            raise AssertionError(f"TS validator invocation failed: {completed.stderr[:400]}")
        return json.loads(completed.stdout)

    def test_equivalent_admission_for_shared_supported_contract(self) -> None:
        with tempfile.TemporaryDirectory(prefix="f65-schema-") as t:
            td = Path(t)
            seed = td / "seed" / "apps" / "vscode"
            _write_other_kernels(seed)
            root = _build_kernel_root(seed)
            driver = td / "seed-driver.mjs"
            driver.write_text(_DRIVER_SOURCE)
            digest = _evaluate_fingerprint(
                driver, root / "scripts" / "kernel-build-inputs.mjs", root, "digest"
            )
            index = 0
            for label, value, drop in self._CASES:
                with self.subTest(case=label):
                    index += 1
                    py_ok = self._python_decision(td / f"py{index}", value, drop)
                    ts = self._ts_decision(td / f"ts{index}", value, drop, digest)
                    if label == "schemaVersion=1":
                        self.assertTrue(py_ok, "supported schema must be admitted by python")
                        self.assertTrue(ts["ok"], "supported schema must be admitted by TS")
                        continue
                    self.assertFalse(py_ok, f"{label}: python must refuse")
                    self.assertFalse(ts["ok"], f"{label}: TS must refuse")
                    self.assertEqual(ts["refusal"], "metadata_schema_unsupported")



class TestPayloadVerification(unittest.TestCase):
    """F65.3 — the ACTUAL payload helper requires every mandatory artifact."""

    def _complete_names(self) -> set:
        names = {
            "extension/dist/extension.js",
            "extension/webview-ui/build/assets/index.js",
        }
        for kernel in _ELM_KERNELS:
            names.add(kernel["vsix_entry"])
            names.add(kernel["vsix_sha_entry"])
            if kernel.get("vsix_metadata_entry"):
                names.add(kernel["vsix_metadata_entry"])
        return names

    def test_complete_kernel_artifact_set_accepted(self) -> None:
        verify_vsix_payload(self._complete_names())

    def test_missing_kernel_javascript_refused(self) -> None:
        names = self._complete_names()
        names.discard("extension/runtime-assets/task-work-ledger.js")
        with self.assertRaises(BuildError) as ctx:
            verify_vsix_payload(names)
        self.assertIn("task-work-ledger.js missing", str(ctx.exception))

    def test_missing_required_checksum_refused(self) -> None:
        names = self._complete_names()
        names.discard("extension/runtime-assets/task-work-ledger.js.sha256")
        with self.assertRaises(BuildError) as ctx:
            verify_vsix_payload(names)
        self.assertIn("task-work-ledger.js.sha256 missing", str(ctx.exception))

    def test_missing_provenance_refused(self) -> None:
        names = self._complete_names()
        names.discard("extension/runtime-assets/task-work-ledger.js.build.json")
        with self.assertRaises(BuildError) as ctx:
            verify_vsix_payload(names)
        self.assertIn("task-work-ledger.js.build.json missing", str(ctx.exception))


class TestPortableInvocation(unittest.TestCase):
    """F65.4 — the staging consumer works from encoded/special-character paths."""

    def _stage_at(self, parent: Path) -> str:
        stage = parent / "apps" / "vscode"
        _write_other_kernels(stage)
        root = _build_kernel_root(stage)
        driver = parent / "driver.mjs"
        driver.write_text(_DRIVER_SOURCE)
        digest = _evaluate_fingerprint(
            driver, root / "scripts" / "kernel-build-inputs.mjs", root, "digest"
        )
        _write_document(root, digest=digest)
        try:
            with mock.patch.object(
                lib,
                "_probe_staged_kernel_capabilities",
                lambda **_: ("host_verification", "executable_verification"),
            ):
                stage_elm_kernel_runtime_asset(stage)
            return "ACCEPTED"
        except BuildError as exc:
            return f"REFUSED: {exc}"

    def test_special_character_paths(self) -> None:
        cases = {
            "plain": "plain",
            "space": "with space",
            "hash": "hash#dir",
            "query": "query?dir",
            "percent": "pct%20dir",
            "unicode": "café-dir",
        }
        for label, sub in cases.items():
            with self.subTest(path=sub):
                with tempfile.TemporaryDirectory(prefix="f65-port-") as t:
                    parent = Path(t) / sub
                    parent.mkdir(parents=True, exist_ok=True)
                    self.assertEqual(self._stage_at(parent), "ACCEPTED")


if __name__ == "__main__":
    unittest.main()

