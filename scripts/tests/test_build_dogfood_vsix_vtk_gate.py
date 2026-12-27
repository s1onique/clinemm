#!/usr/bin/env python3
"""ACT-CLINEMM-VTK-CANONICAL-VSIX-BUILDER-INTEGRATION-01 — W3 contract tests.

These tests prove the EXECUTED ordering and failure propagation of the
mandatory formal-qualification stage inside the EXISTING canonical builder:

    B01  the canonical gate succeeds      -> the packaging stage is reachable
    B02  the canonical gate fails         -> packaging is NEVER invoked
    B03  Nix / the pinned environment is unavailable -> fail closed
    B04  qualification evidence missing or invalid   -> fail closed
    B05  qualified source identity differs from the packaging subject -> fail closed
    B06  the builder is invoked with --force          -> the gate is still mandatory
    B07  an existing artifact / cache hit             -> the gate is not bypassed
    B08  a successful receipt                         -> bound to the exact subject
    B09  the gate is interrupted or times out         -> no artifact is published
    B10  the pre-existing build gates                 -> conserved

WHAT IS REAL HERE AND WHAT IS MOCKED. The stage's own logic is exercised for
real: the incumbent invocation is resolved from the library, the pinned-shell
subject presence is asserted, the gate's ``RECEIPT_OUT`` contract is validated,
and the exact-subject binding (HEAD, tree and per-production-source digests) is
enforced. Only SUBPROCESS execution is mocked (``run_vtk``), exactly as the
existing builder tests mock ``run_cmd``/``run_visible``. No VSIX is built.

Run:
    python3 scripts/tests/test_build_dogfood_vsix_vtk_gate.py
"""
from __future__ import annotations

import errno
import hashlib
import json
import os
import shutil
import sys
import tempfile
import time
import unittest
import zipfile
from pathlib import Path

_HERE = Path(__file__).resolve().parent
_LIB_DIR = _HERE.parent  # …/scripts/
sys.path.insert(0, str(_LIB_DIR))

import build_dogfood_vsix_lib as lib  # noqa: E402
from build_dogfood_vsix_lib import (  # noqa: E402
    BuildError,
    build_dogfood_vsix,
    compute_sha256,
    run_canonical_build,
    run_vtk_formal_qualification,
    verify_vtk_qualification_receipt,
)

HEAD = "abcdef1234567890abcdef1234567890abcdef12"
SHORT = "2f3bdfeee"
TREE = "1111111111111111111111111111111111111111"
SOURCE_VERSION = "4.1.26"
DOGFOOD_VERSION = f"{SOURCE_VERSION}-{SHORT}"
CORRESPONDENCE_KEY = lib.VTK_CORRESPONDENCE_EVIDENCE_KEY


# =============================================================================
# Fixtures
# =============================================================================


def _write_package_json(directory: Path, *, version: str = SOURCE_VERSION) -> Path:
    path = directory / "package.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(
            {"name": "clinemm", "version": version, "publisher": "s1onique"},
            indent=2,
        )
        + "\n"
    )
    return path


def _seed_vtk_subject(stage: Path, *, with_translator: bool = True) -> None:
    """Materialise the pinned shell + incumbent gate inside the worktree."""
    tool = stage / "tools" / "formal-verification"
    tool.mkdir(parents=True, exist_ok=True)
    (tool / "flake.nix").write_text('{ description = "pinned"; }\n')
    (tool / "qualify.sh").write_text("#!/usr/bin/env bash\nexit 0\n")
    (tool / "package.json").write_text('{"name":"fv","private":true}\n')
    (tool / "package-lock.json").write_text('{"lockfileVersion":3}\n')
    if with_translator:
        translator = tool / "node_modules" / ".bin" / "lsc"
        translator.parent.mkdir(parents=True, exist_ok=True)
        translator.write_text("#!/usr/bin/env node\n")


def _vtk_correspondence_summary(**overrides) -> dict:
    """The executed-correspondence summary the INCUMBENT gate reports.

    Shape taken from ``checkFormalCorrespondence()`` in
    ``tools/formal-verification/gate/vtk-qualify.ts``: the population counts and
    the compared-output digest are produced only after the reference AND the
    production differential both ran and every declared case was compared on
    both sides.
    """
    summary = {
        "id": "containment-authority",
        "cases": 12,
        "keys": 12,
        "outputsSha": "c" * 64,
        "modelSha256": "d" * 64,
        "referenceSha256": "e" * 64,
    }
    summary.update(overrides)
    return summary


def _vtk_toolchain_identity(**overrides) -> dict:
    """The complete toolchain identity the INCUMBENT gate records per receipt."""
    identity = {
        "dafny": "Dafny 4.11.0",
        "z3_path": "/nix/store/z3/bin/z3",
        "node": "v22.22.3",
        "bun": "1.4.2",
        "lemmascript": "0.6.21",
        "lockfile_sha256": "b" * 64,
    }
    identity.update(overrides)
    return identity


_CORRESPONDENCE_UNSET = object()


def _vtk_receipt(stage: Path, **overrides) -> list:
    """A receipt list shaped exactly like the incumbent gate's RECEIPT_OUT."""
    production_sources = overrides.pop(
        "production_sources",
        {
            "apps/vscode/package.json": compute_sha256(
                stage / "apps" / "vscode" / "package.json"
            )
        },
    )
    adversarial_settled = overrides.pop("adversarial_settled", True)
    with_correspondence = overrides.pop("with_correspondence", True)
    failing_scope = overrides.pop("failing_scope", None)
    correspondence = overrides.pop("correspondence", _CORRESPONDENCE_UNSET)
    toolchain_identity = overrides.pop("toolchain_identity", None)

    executables = {"conservation": 9000, "normalization_campaign": 3}
    if correspondence is not _CORRESPONDENCE_UNSET:
        executables[CORRESPONDENCE_KEY] = correspondence
    elif with_correspondence:
        executables[CORRESPONDENCE_KEY] = _vtk_correspondence_summary()

    receipts = []
    for scope in lib.VTK_REQUIRED_QUALIFICATION_SCOPES:
        entry = {
            "scope": scope,
            "verdict": "FAIL" if scope == failing_scope else "PASS",
        }
        if scope == lib.VTK_COMPOSED_SCOPE:
            entry.update(
                {
                    "adversarial_settled": adversarial_settled,
                    "executables": executables,
                    "production_sources": production_sources,
                    "production_source_sha256": "a" * 64,
                }
            )
            entry.update(
                _vtk_toolchain_identity()
                if toolchain_identity is None
                else toolchain_identity
            )
        receipts.append(entry)
    return receipts


def _gate_runner(calls, receipt_factory, *, exit_code: int = 0):
    """Subprocess seam standing in for the pinned-shell gate execution."""

    def runner(argv, cwd, env):
        calls.append({"argv": list(argv), "cwd": Path(cwd), "env": dict(env)})
        if "npm" in argv:
            tool = Path(cwd) / "tools" / "formal-verification"
            translator = tool / "node_modules" / ".bin" / "lsc"
            translator.parent.mkdir(parents=True, exist_ok=True)
            translator.write_text("#!/usr/bin/env node\n")
            return 0
        receipt_path = Path(env[lib.VTK_RECEIPT_ENV_VAR])
        receipts = receipt_factory()
        if receipts is not None:
            receipt_path.parent.mkdir(parents=True, exist_ok=True)
            receipt_path.write_text(json.dumps(receipts))
        return exit_code

    return runner

SHORT = "2f3bdfeee"
TREE = "1111111111111111111111111111111111111111"
SOURCE_VERSION = "4.1.26"
DOGFOOD_VERSION = f"{SOURCE_VERSION}-{SHORT}"

CORRESPONDENCE_KEY = lib.VTK_CORRESPONDENCE_EVIDENCE_KEY



# =============================================================================
# Orchestrator harness (mocks subprocesses only — never a VSIX build)
# =============================================================================


def _staged_vsix(path: Path, *, version: str = DOGFOOD_VERSION) -> None:
    """Materialise a well-formed staged VSIX for the packaging seam."""
    manifest = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<PackageManifest Version="2.0.0">\n'
        "  <Metadata>\n"
        f'    <Identity Id="s1onique.clinemm" Version="{version}" '
        'Publisher="s1onique"/>\n'
        "  </Metadata>\n"
        "</PackageManifest>\n"
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("extension.vsixmanifest", manifest)
        z.writestr(
            "extension/package.json",
            json.dumps({"name": "clinemm", "version": version}) + "\n",
        )
        z.writestr(
            "extension/dist/extension.js",
            'var packageManifest={name:"clinemm",version:"' + version + '"};\n',
        )
        z.writestr("extension/webview-ui/build/assets/index.js", "// webview\n")
        for kernel in lib._ELM_KERNELS:
            for entry in (
                kernel["vsix_entry"],
                kernel["vsix_sha_entry"],
                kernel.get("vsix_metadata_entry"),
            ):
                if entry:
                    z.writestr(entry, "// staged kernel payload\n")


class _Harness:
    """Drive the REAL orchestrator with mocked subprocess boundaries."""

    def __init__(
        self,
        *,
        force: bool = False,
        existing_artifact: bool = False,
        seed_subject: bool = True,
        with_translator: bool = True,
        receipt_factory=None,
        gate_exit_code: int = 0,
        gate_raises: bool = False,
        which=None,
        head_override: str | None = None,
        production_sources_override=None,
    ):
        self.trace = []
        # ONE shared execution trace: every seam (capturing commands, streaming
        # commands and the formal toolchain) appends here in EXECUTION order, so
        # ordering claims are made against a single sequence instead of against
        # two traces silently assumed to be comparable.
        self.execution = []
        self.vtk_calls = []
        self.vtk_qualifier = None
        self.force = force
        self.existing_artifact = existing_artifact
        self.seed_subject = seed_subject
        self.with_translator = with_translator
        self.gate_exit_code = gate_exit_code
        self.gate_raises = gate_raises
        self.which = which
        self.head_override = head_override
        self.production_sources_override = production_sources_override
        self.receipt_factory = receipt_factory
        self.result = None
        self.raised = None
        self.tmp_path = None
        self.stage = None

    # -- runners ---------------------------------------------------------
    def run_cmd(self, argv, cwd):
        argv = list(argv)
        self.trace.append(("cmd", argv, Path(cwd)))
        self.execution.append(("cmd", argv))
        if argv[:2] == ["git", "status"]:
            return ""
        if argv[:2] == ["git", "rev-parse"] and "--short=9" in argv:
            return SHORT
        if argv[:2] == ["git", "rev-parse"] and argv[-1] == "HEAD^{tree}":
            return TREE
        if argv[:2] == ["git", "rev-parse"] and argv[-1] == "HEAD":
            # The override models a worktree whose identity advanced AFTER the
            # formal gate ran: the QUALIFIED subject then differs from the
            # packaging subject.
            if self.head_override and self.stage is not None:
                if Path(cwd).resolve() == Path(self.stage).resolve():
                    return self.head_override
            return HEAD
        return HEAD

    def run_visible(self, argv, cwd):
        argv = list(argv)
        self.trace.append(("visible", argv, Path(cwd)))
        self.execution.append(("visible", argv))
        if argv[:3] == ["git", "worktree", "add"]:
            stage = Path(argv[4])
            self.stage = stage
            apps = stage / "apps" / "vscode"
            apps.mkdir(parents=True, exist_ok=True)
            _write_package_json(apps)
            (apps / "dist").mkdir(parents=True, exist_ok=True)
            (apps / "dist" / "extension.js").write_bytes(b"compiled bytes")
            if self.seed_subject:
                _seed_vtk_subject(stage, with_translator=self.with_translator)
        return None

    def vtk_runner(self):
        factory = self.receipt_factory

        def runner(argv, cwd, env):
            self.execution.append(("vtk", list(argv)))
            if self.gate_raises:
                self.vtk_calls.append({"argv": list(argv), "cwd": Path(cwd)})
                if self.gate_raises == "timeout":
                    # The formal gate DID start and DID NOT conclude within its
                    # bounded budget: a timeout, not an unstartable command.
                    raise lib.subprocess.TimeoutExpired(cmd=list(argv), timeout=1)
                raise OSError("simulated interruption of the pinned shell")
            gate = _gate_runner(
                self.vtk_calls, factory, exit_code=self.gate_exit_code
            )
            return gate(argv, cwd, env)

        return runner




def _is_gate_call(call) -> bool:
    """True when the recorded call is the incumbent canonical gate."""
    return any(str(part).endswith("qualify.sh") for part in call["argv"])


def _gate_calls(h: _Harness) -> list:
    return [call for call in h.vtk_calls if _is_gate_call(call)]


def _run(h: _Harness, *, force=None, skip_formal=False, stale_local_receipt=False, existing_qualified_receipt=False):
    """Drive the real orchestrator; return the harness after the attempt."""
    tmp_path = Path(tempfile.mkdtemp(prefix="clinemm-vtk-contract-"))
    h.tmp_path = tmp_path
    repo = tmp_path / "repo"
    repo.mkdir()
    _write_package_json(repo / "apps" / "vscode")
    (repo / "apps" / "vscode" / "dist").mkdir(parents=True, exist_ok=True)
    out = tmp_path / "out"
    out.mkdir()
    if h.existing_artifact:
        existing = out / lib.default_dogfood_vsix_name("clinemm", DOGFOOD_VERSION)
        existing.write_bytes(b"previously qualified artifact")
        if existing_qualified_receipt:
            receipt = existing.with_name(existing.name + lib.VTK_RECEIPT_PUBLICATION_SUFFIX)
            receipt.write_bytes(b"previous qualification receipt")
    if stale_local_receipt:
        local = out / lib.default_dogfood_vsix_name("clinemm", DOGFOOD_VERSION + "-local-unqualified")
        local.with_name(local.name + lib.VTK_RECEIPT_PUBLICATION_SUFFIX).write_bytes(b"stale receipt")

    originals = (
        lib.build_elm_kernel,
        lib.vsce_package,
        lib.stage_elm_kernel_runtime_asset,
    )

    def elm_build(stage_apps, *, run_visible=None):
        for kernel in lib._ELM_KERNELS:
            vendor = stage_apps / Path(kernel["source_js"]).parent
            vendor.mkdir(parents=True, exist_ok=True)
            payload = ("// " + kernel["name"]).encode()
            (stage_apps / kernel["source_js"]).write_bytes(payload)
            (stage_apps / kernel["source_sha"]).write_text(
                hashlib.sha256(payload).hexdigest() + "\n"
            )
        (stage_apps / "dist").mkdir(parents=True, exist_ok=True)
        (stage_apps / "dist" / "extension.js").write_bytes(b"compiled bytes")
        return {
            "version": "0.19.2",
            "path": "/stub/elm",
            "sha256": "0" * 64,
            "reason": "test",
        }

    def stage_kernel(stage_apps):
        return None

    def vsce(stage_apps, staged_vsix_out, **_kw):
        h.trace.append(
            ("visible", ["VSCE-PACKAGE", str(staged_vsix_out)], Path(stage_apps))
        )
        h.execution.append(("visible", ["VSCE-PACKAGE", str(staged_vsix_out)]))
        _staged_vsix(Path(staged_vsix_out), version=lib.read_package_version(stage_apps / "package.json"))
        with zipfile.ZipFile(staged_vsix_out, "a") as z:
            z.write(stage_apps / "build-provenance.json", "extension/build-provenance.json")

    lib.build_elm_kernel, lib.vsce_package = elm_build, vsce
    lib.stage_elm_kernel_runtime_asset = stage_kernel
    try:
        h.result = build_dogfood_vsix(
            repo=repo,
            output_dir=out,
            force=h.force if force is None else force,
            run_cmd=h.run_cmd,
            run_visible=h.run_visible,
            run_vtk=h.vtk_runner(),
            vtk_qualifier=h.vtk_qualifier,
            which=h.which,
            **({"skip_formal": True} if skip_formal else {}),
        )
    except BuildError as exc:
        h.raised = exc
    finally:
        (
            lib.build_elm_kernel,
            lib.vsce_package,
            lib.stage_elm_kernel_runtime_asset,
        ) = originals
    return h


def _packaging_invocations(h: _Harness) -> list:
    """Every reached PACKAGING invocation (``vsce package`` only).

    ``bun run vscode:prepublish`` is deliberately NOT counted: it is the
    canonical source-delivery gate (generated-source preparation, typechecks,
    webview build, extension bundle) and, in the corrected canonical
    prerequisite order, it runs BEFORE the formal gate because the gate requires
    its outputs. Treating it as packaging would assert the defective order — a
    gate that must precede the very build it depends on.
    """
    reached = []
    for kind, argv, cwd in h.trace:
        if argv[:1] == ["VSCE-PACKAGE"]:
            reached.append((argv, cwd))
    return reached


def _receipt_factory(h: _Harness):
    def factory():
        stage = h.stage
        if stage is None:
            return None
        sources = h.production_sources_override
        if sources is None:
            sources = {
                "apps/vscode/package.json": compute_sha256(
                    stage / "apps" / "vscode" / "package.json"
                )
            }
        return _vtk_receipt(stage, production_sources=sources)

    return factory


def _shared_execution_labels(h: _Harness) -> list:
    """Label the harness's ONE shared execution trace, in EXECUTION order.

    Every seam appends to ``h.execution``, so this sequence is the actual order
    in which the builder produced its effects — not a comparison between two
    independently collected traces assumed to be comparable.
    """
    labels = []
    for kind, argv in h.execution:
        if kind in ("cmd", "visible"):
            if argv[:3] == ["bun", "install", "--frozen-lockfile"]:
                labels.append("dependency-installation")
            elif argv[:3] == ["bun", "run", "build:sdk"]:
                labels.append("compilation:build:sdk")
            elif argv[:3] == ["bun", "run", "vscode:prepublish"]:
                labels.append("compilation:prepublish")
            elif argv[:1] == ["VSCE-PACKAGE"]:
                labels.append("packaging")
        elif kind == "vtk":
            if "npm" in argv:
                labels.append("vtk:dependency-preparation")
            elif any(str(part).endswith("qualify.sh") for part in argv):
                labels.append("vtk:formal-gate")
    return labels


def _qualification_result(stage: Path, receipt_path: Path) -> dict:
    """A PASS result shaped exactly like ``run_vtk_formal_qualification``'s."""
    receipt_path = Path(receipt_path)
    return {
        "stage": lib.VTK_FORMAL_QUALIFICATION_STAGE,
        "status": "PASS",
        "command": "nix develop path:./tools/formal-verification --command bash "
        "tools/formal-verification/qualify.sh --adversarial",
        "exit_code": 0,
        "duration_ms": 1,
        "toolchain_identity": _vtk_toolchain_identity(),
        "receipt_path": str(receipt_path),
        "receipt_sha256": (
            compute_sha256(receipt_path) if receipt_path.is_file() else "0" * 64
        ),
        "scopes": sorted(lib.VTK_REQUIRED_QUALIFICATION_SCOPES),
        "production_source_sha256": "a" * 64,
        "dependency_preparation": None,
        "source_head": HEAD,
        "source_tree": TREE,
    }


# =============================================================================
# B01 / B02 — the gate decides whether packaging is reachable
# =============================================================================


class TestLocalUnqualifiedProfile(unittest.TestCase):
    def run_local(self, h, **kwargs):
        self.addCleanup(lambda: shutil.rmtree(h.tmp_path, ignore_errors=True))
        _run(h, skip_formal=True, **kwargs)
        return h

    def test_cli_forwarding_and_retired_flags_remain_refused(self):
        import importlib.util
        from unittest.mock import patch
        from contextlib import redirect_stdout, redirect_stderr
        from io import StringIO

        spec = importlib.util.spec_from_file_location("dogfood_cli", _LIB_DIR / "build-dogfood-vsix.py")
        cli = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cli)
        cases = [
            ([], 0, False),
            (["--skip-formal", "--install"], 0, True),
            (["--skip-vtk", "--skip-formal"], 2, None),
            (["--skip-typecheck", "--skip-formal"], 2, None),
        ]
        for flags, expected_exit, expected_skip in cases:
            with self.subTest(flags=flags), patch.object(
                cli, "build_dogfood_vsix", return_value={}
            ) as build, patch.object(sys, "argv", ["build-dogfood-vsix.py", *flags]), redirect_stdout(StringIO()), redirect_stderr(StringIO()):
                self.assertEqual(cli.main(), expected_exit)
                if expected_skip is None:
                    build.assert_not_called()
                else:
                    build.assert_called_once()
                    self.assertIs(build.call_args.kwargs["skip_formal"], expected_skip)
                    self.assertIs(build.call_args.kwargs["install"], "--install" in flags)

    def test_explicit_opt_out_keeps_static_build_and_separates_artifact_and_receipt(self):
        h = self.run_local(
            _Harness(force=True, existing_artifact=True, seed_subject=False, gate_exit_code=1),
            existing_qualified_receipt=True,
        )
        self.assertIsNone(h.raised)
        self.assertEqual(h.vtk_calls, [])
        self.assertEqual(_shared_execution_labels(h), [
            "dependency-installation", "compilation:build:sdk",
            "compilation:prepublish", "packaging",
        ])
        result = h.result
        artifact = Path(result["artifact"])
        self.assertEqual(result["source_head"], HEAD)
        self.assertEqual(result["source_tree"], TREE)
        self.assertEqual(result["dogfood_version"], DOGFOOD_VERSION + "-local-unqualified")
        self.assertEqual(result["vtk_qualification_status"], "SKIPPED_BY_OPERATOR")
        self.assertTrue(result["source_qualified"])
        self.assertEqual(result["qualification_scopes"][lib.VTK_SOURCE_QUALIFICATION_SCOPE], "ABSENT")
        for field in ("vtk_qualification_command", "vtk_qualification_exit_code",
                      "vtk_qualification_duration_ms", "vtk_toolchain_identity",
                      "vtk_gate_receipt_path", "vtk_gate_receipt_sha256",
                      "vtk_qualification_source_head", "vtk_qualification_source_tree"):
            self.assertIsNone(result[field], field)
        self.assertFalse(artifact.with_name(artifact.name + lib.VTK_RECEIPT_PUBLICATION_SUFFIX).exists())
        self.assertEqual(result["sha256"], compute_sha256(artifact))
        qualified = artifact.parent / lib.default_dogfood_vsix_name("clinemm", DOGFOOD_VERSION)
        self.assertEqual(qualified.read_bytes(), b"previously qualified artifact")
        self.assertEqual(qualified.with_name(qualified.name + lib.VTK_RECEIPT_PUBLICATION_SUFFIX).read_bytes(),
                         b"previous qualification receipt")
        with zipfile.ZipFile(artifact) as z:
            provenance = json.loads(z.read("extension/build-provenance.json"))
        self.assertEqual(provenance["buildProfile"], "LOCAL_UNQUALIFIED")
        self.assertEqual(provenance["formalQualificationDisposition"], "SKIPPED_BY_OPERATOR")
        self.assertEqual(provenance["qualificationScopes"][lib.VTK_SOURCE_QUALIFICATION_SCOPE], "ABSENT")
        self.assertNotIn("vtkQualification", provenance)

    def test_opt_out_does_not_bypass_prepublication_failure(self):
        h = _Harness()
        original = h.run_visible
        def fail_prepublish(argv, cwd):
            if list(argv)[:3] == ["bun", "run", "vscode:prepublish"]:
                raise BuildError("controlled static build failure")
            return original(argv, cwd)
        h.run_visible = fail_prepublish
        self.run_local(h)
        self.assertIn("controlled static build failure", str(h.raised))
        self.assertEqual(h.vtk_calls, [])
        self.assertEqual(_packaging_invocations(h), [])
        self.assertEqual(list((h.tmp_path / "out").iterdir()), [])

    def test_opt_out_refuses_stale_formal_sidecar_even_with_force(self):
        h = self.run_local(_Harness(force=True), stale_local_receipt=True)
        self.assertIn("qualification receipt", str(h.raised))
        self.assertEqual(h.vtk_calls, [])
        self.assertEqual(_packaging_invocations(h), [])
        files = list((h.tmp_path / "out").iterdir())
        self.assertEqual(len(files), 1)
        self.assertEqual(files[0].read_bytes(), b"stale receipt")


class TestB01GateSucceedsPackagingReachable(unittest.TestCase):
    def test_successful_gate_reaches_packaging(self):
        h = _Harness(gate_exit_code=0)
        h.receipt_factory = _receipt_factory(h)
        _run(h)
        self.assertIsNone(h.raised, msg=f"unexpected failure: {h.raised}")
        self.assertIsNotNone(h.result)
        self.assertTrue(
            _packaging_invocations(h),
            msg="a successful canonical gate must make packaging reachable",
        )
        self.assertEqual(h.result["vtk_qualification_status"], "PASS")


class TestB02GateFailurePackagingNeverInvoked(unittest.TestCase):
    def test_failed_gate_blocks_packaging(self):
        h = _Harness(gate_exit_code=1)

        def failing_receipt():
            if h.stage is None:
                return None
            return _vtk_receipt(h.stage, failing_scope="ADVERSARIAL_QUALIFICATION")

        h.receipt_factory = failing_receipt
        _run(h)
        self.assertIsNotNone(h.raised)
        self.assertIn("HALT_VTK_QUALIFICATION_FAILED", str(h.raised))
        self.assertEqual(
            _packaging_invocations(h),
            [],
            msg="packaging must never be invoked after a failed formal gate",
        )
        self.assertEqual(
            sorted(p.name for p in (h.tmp_path / "out").iterdir()),
            [],
            msg="a failed formal gate must publish nothing",
        )


# =============================================================================
# B03 — Nix / the pinned environment unavailable => fail closed
# =============================================================================


class TestB03ToolchainUnavailableFailsClosed(unittest.TestCase):
    def test_missing_nix_fails_closed(self):
        with self.assertRaises(BuildError) as ctx:
            run_vtk_formal_qualification(
                Path("/nonexistent-worktree"),
                source_head=HEAD,
                source_tree=TREE,
                receipt_path=Path(tempfile.mkdtemp()) / "receipt.json",
                which=lambda _name: None,
            )
        self.assertIn("HALT_VTK_TOOLCHAIN_UNAVAILABLE", str(ctx.exception))

    def test_missing_pinned_shell_in_subject_fails_closed(self):
        with tempfile.TemporaryDirectory() as td:
            with self.assertRaises(BuildError) as ctx:
                run_vtk_formal_qualification(
                    Path(td),
                    source_head=HEAD,
                    source_tree=TREE,
                    receipt_path=Path(td) / "receipt.json",
                    run_vtk=lambda argv, cwd, env: 0,
                )
        self.assertIn("HALT_VTK_SUBJECT_INCOMPLETE", str(ctx.exception))

    def test_uninstantiable_pinned_environment_fails_closed(self):
        """The pinned shell exists but cannot be instantiated."""
        with tempfile.TemporaryDirectory() as td:
            stage = Path(td)
            _seed_vtk_subject(stage)
            (stage / "apps" / "vscode").mkdir(parents=True)
            _write_package_json(stage / "apps" / "vscode")

            def broken_shell(argv, cwd, env):
                return 127  # nix develop could not instantiate the shell

            with self.assertRaises(BuildError) as ctx:
                run_vtk_formal_qualification(
                    stage,
                    source_head=HEAD,
                    source_tree=TREE,
                    receipt_path=stage / "receipt.json",
                    run_vtk=broken_shell,
                )
        self.assertIn("HALT_VTK_QUALIFICATION_FAILED", str(ctx.exception))

    def test_builder_fails_closed_when_nix_is_absent(self):
        h = _Harness(which=lambda _name: None)
        h.receipt_factory = _receipt_factory(h)
        _run(h)
        self.assertIsNotNone(h.raised)
        self.assertIn("HALT_VTK_TOOLCHAIN_UNAVAILABLE", str(h.raised))
        self.assertEqual(_packaging_invocations(h), [])


# =============================================================================
# B04 — qualification evidence missing or invalid => fail closed
# =============================================================================


def _write(stage: Path, receipts) -> Path:
    path = stage / "receipt.json"
    path.write_text(json.dumps(receipts))
    return path


def _subject(tmp: str) -> Path:
    stage = Path(tmp)
    _seed_vtk_subject(stage)
    (stage / "apps" / "vscode").mkdir(parents=True, exist_ok=True)
    _write_package_json(stage / "apps" / "vscode")
    return stage


class TestB04EvidenceInvalidFailsClosed(unittest.TestCase):
    def test_missing_receipt_fails_closed(self):
        with tempfile.TemporaryDirectory() as td:
            stage = _subject(td)
            with self.assertRaises(BuildError) as ctx:
                run_vtk_formal_qualification(
                    stage,
                    source_head=HEAD,
                    source_tree=TREE,
                    receipt_path=stage / "absent.json",
                    run_vtk=lambda argv, cwd, env: 0,
                )
        self.assertIn("HALT_VTK_QUALIFICATION_EVIDENCE_MISSING", str(ctx.exception))

    def test_malformed_receipt_fails_closed(self):
        with tempfile.TemporaryDirectory() as td:
            stage = _subject(td)
            (stage / "receipt.json").write_text("{not json")
            with self.assertRaises(BuildError) as ctx:
                verify_vtk_qualification_receipt(stage / "receipt.json")
        self.assertIn("HALT_VTK_QUALIFICATION_EVIDENCE_INVALID", str(ctx.exception))

    def test_missing_correspondence_evidence_fails_closed(self):
        with tempfile.TemporaryDirectory() as td:
            stage = _subject(td)
            receipts = _vtk_receipt(stage, with_correspondence=False)
            with self.assertRaises(BuildError) as ctx:
                verify_vtk_qualification_receipt(_write(stage, receipts))
        self.assertIn("correspondence", str(ctx.exception))

    def test_unsettled_adversarial_campaign_fails_closed(self):
        with tempfile.TemporaryDirectory() as td:
            stage = _subject(td)
            receipts = _vtk_receipt(stage, adversarial_settled=False)
            with self.assertRaises(BuildError) as ctx:
                verify_vtk_qualification_receipt(_write(stage, receipts))
        self.assertIn("adversarial", str(ctx.exception))

    def test_any_non_pass_verdict_fails_closed(self):
        with tempfile.TemporaryDirectory() as td:
            stage = _subject(td)
            receipts = _vtk_receipt(stage, failing_scope="EXECUTABLE_QUALIFICATION")
            with self.assertRaises(BuildError) as ctx:
                verify_vtk_qualification_receipt(_write(stage, receipts))
        self.assertIn("HALT_VTK_QUALIFICATION_FAILED", str(ctx.exception))

    def test_builder_fails_closed_when_the_gate_writes_no_receipt(self):
        h = _Harness(gate_exit_code=0, receipt_factory=lambda: None)
        _run(h)
        self.assertIsNotNone(h.raised)
        self.assertIn("HALT_VTK_QUALIFICATION_EVIDENCE_MISSING", str(h.raised))
        self.assertEqual(_packaging_invocations(h), [])
        self.assertEqual(
            sorted(p.name for p in (h.tmp_path / "out").iterdir()), []
        )


# =============================================================================
# B05 — qualified source identity != packaging subject => fail closed
# =============================================================================


class TestB05SourceIdentityMismatchFailsClosed(unittest.TestCase):
    def test_head_mismatch_fails_closed(self):
        """The stage refuses a qualified subject that is not the packaging one."""
        with tempfile.TemporaryDirectory() as td:
            stage = _subject(td)
            receipt = stage / "receipt.json"
            receipts = _vtk_receipt(stage)

            def gate(argv, cwd, env):
                Path(env[lib.VTK_RECEIPT_ENV_VAR]).write_text(
                    json.dumps(receipts)
                )
                return 0

            with self.assertRaises(BuildError) as ctx:
                run_vtk_formal_qualification(
                    stage,
                    source_head=HEAD,
                    source_tree=TREE,
                    receipt_path=receipt,
                    run_vtk=gate,
                    # the worktree advanced after the gate ran
                    run_cmd=lambda argv, cwd: (
                        TREE if argv[-1].endswith("tree}") else "f" * 40
                    ),
                )
        self.assertIn(
            "HALT_VTK_QUALIFICATION_SOURCE_MISMATCH", str(ctx.exception)
        )

    def test_tree_mismatch_fails_closed(self):
        with tempfile.TemporaryDirectory() as td:
            stage = _subject(td)
            receipt = stage / "receipt.json"
            receipts = _vtk_receipt(stage)

            def gate(argv, cwd, env):
                Path(env[lib.VTK_RECEIPT_ENV_VAR]).write_text(
                    json.dumps(receipts)
                )
                return 0

            with self.assertRaises(BuildError) as ctx:
                run_vtk_formal_qualification(
                    stage,
                    source_head=HEAD,
                    source_tree=TREE,
                    receipt_path=receipt,
                    run_vtk=gate,
                    run_cmd=lambda argv, cwd: (
                        "e" * 40 if argv[-1].endswith("tree}") else HEAD
                    ),
                )
        self.assertIn(
            "HALT_VTK_QUALIFICATION_SOURCE_MISMATCH", str(ctx.exception)
        )

    def test_production_source_digest_mismatch_fails_closed(self):
        h = _Harness(
            gate_exit_code=0,
            production_sources_override={
                "apps/vscode/package.json": "c" * 64,
            },
        )
        h.receipt_factory = _receipt_factory(h)
        _run(h)
        self.assertIsNotNone(h.raised)
        self.assertIn("HALT_VTK_QUALIFICATION_SOURCE_MISMATCH", str(h.raised))
        self.assertEqual(_packaging_invocations(h), [])

    def test_unreadable_production_source_fails_closed(self):
        h = _Harness(
            gate_exit_code=0,
            production_sources_override={
                "apps/vscode/package.json": "unavailable",
            },
        )
        h.receipt_factory = _receipt_factory(h)
        _run(h)
        self.assertIsNotNone(h.raised)
        self.assertIn("HALT_VTK_QUALIFICATION_SUBJECT_UNBOUND", str(h.raised))


# =============================================================================
# B06 / B07 — no bypass: neither --force nor an existing artifact skips VTK
# =============================================================================


class TestB06ForceStillMandatory(unittest.TestCase):
    def test_force_does_not_bypass_a_failing_gate(self):
        h = _Harness(force=True, gate_exit_code=1)
        h.receipt_factory = lambda: (
            _vtk_receipt(h.stage, failing_scope="BASE_PROOF_QUALIFICATION")
            if h.stage
            else None
        )
        _run(h, force=True)
        self.assertIsNotNone(h.raised)
        self.assertIn("HALT_VTK_QUALIFICATION_FAILED", str(h.raised))
        self.assertEqual(_packaging_invocations(h), [])
        self.assertEqual(
            sorted(p.name for p in (h.tmp_path / "out").iterdir()), []
        )

    def test_force_still_runs_the_gate(self):
        h = _Harness(force=True, gate_exit_code=0)
        h.receipt_factory = _receipt_factory(h)
        _run(h, force=True)
        gates = _gate_calls(h)
        self.assertEqual(
            len(gates), 1, msg="--force must not skip the mandatory formal gate"
        )


class TestB07ExistingArtifactDoesNotBypassVtk(unittest.TestCase):
    def test_existing_artifact_keeps_the_gate_mandatory(self):
        h = _Harness(existing_artifact=True, force=True, gate_exit_code=1)
        h.receipt_factory = lambda: (
            _vtk_receipt(h.stage, failing_scope="ADVERSARIAL_QUALIFICATION")
            if h.stage
            else None
        )
        _run(h, force=True)
        self.assertIsNotNone(h.raised)
        # The gate WAS attempted and failed, so the pre-existing artifact is
        # neither replaced nor advertised as newly qualified.
        self.assertTrue(
            bool(_gate_calls(h)),
            msg="an existing artifact must not bypass the mandatory gate",
        )
        self.assertEqual(
            _packaging_invocations(h),
            [],
            msg="packaging must not run when the mandatory gate failed",
        )
        published = sorted(p.name for p in (h.tmp_path / "out").iterdir())
        self.assertEqual(
            published,
            [lib.default_dogfood_vsix_name("clinemm", DOGFOOD_VERSION)],
            msg="only the pre-existing artifact may remain published",
        )


# =============================================================================
# B08 — a successful receipt is bound to the exact packaging subject
# =============================================================================


class TestB08ReceiptBindsExactSubject(unittest.TestCase):
    def test_build_receipt_binds_subject_and_artifact_separately(self):
        h = _Harness(gate_exit_code=0)
        h.receipt_factory = _receipt_factory(h)
        _run(h)
        self.assertIsNone(h.raised, msg=f"unexpected failure: {h.raised}")
        result = h.result

        # the exact packaging subject identity
        self.assertEqual(result["source_head"], HEAD)
        self.assertEqual(result["source_tree"], TREE)
        self.assertEqual(result["vtk_qualification_source_head"], HEAD)
        self.assertEqual(result["vtk_qualification_source_tree"], TREE)

        # the formal qualification evidence
        self.assertEqual(result["vtk_qualification_status"], "PASS")
        self.assertEqual(result["vtk_qualification_exit_code"], 0)
        self.assertIsInstance(result["vtk_qualification_duration_ms"], int)
        self.assertIn("qualify.sh", result["vtk_qualification_command"])
        self.assertEqual(
            result["vtk_toolchain_identity"]["dafny"], "Dafny 4.11.0"
        )

        # the gate receipt is durable and its digest is recorded
        receipt_path = Path(result["vtk_gate_receipt_path"])
        self.assertTrue(receipt_path.is_file())
        self.assertEqual(
            result["vtk_gate_receipt_sha256"], compute_sha256(receipt_path)
        )
        self.assertEqual(
            [r["scope"] for r in json.loads(receipt_path.read_text())],
            list(lib.VTK_REQUIRED_QUALIFICATION_SCOPES),
        )

        # the artifact identity is recorded SEPARATELY from the qualification
        self.assertEqual(result["vsix_version"], DOGFOOD_VERSION)
        self.assertEqual(result["vsix_sha256"], result["sha256"])
        self.assertEqual(result["vsix_byte_size"], result["bytes"])
        self.assertEqual(
            result["qualification_scopes"],
            {
                lib.VTK_SOURCE_QUALIFICATION_SCOPE: "PASS",
                lib.VSIX_ARTIFACT_IDENTITY_SCOPE: "BOUND",
                lib.LIVE_RUNTIME_QUALIFICATION_SCOPE: "NOT_CLAIMED",
            },
        )

    def test_the_gate_runs_inside_the_packaging_worktree(self):
        h = _Harness(gate_exit_code=0)
        h.receipt_factory = _receipt_factory(h)
        _run(h)
        gates = _gate_calls(h)
        self.assertEqual(len(gates), 1)
        self.assertEqual(
            gates[0]["cwd"].resolve(),
            h.stage.resolve(),
            msg="the gate must run in the packaging worktree",
        )

    def test_build_provenance_carries_the_formal_qualification(self):
        h = _Harness(gate_exit_code=0)
        h.receipt_factory = _receipt_factory(h)
        captured = {}
        original = lib.write_build_provenance

        def recording(*args, **kwargs):
            output = original(*args, **kwargs)
            captured["document"] = json.loads(Path(output).read_text())
            return output

        lib.write_build_provenance = recording
        try:
            _run(h)
        finally:
            lib.write_build_provenance = original
        self.assertIsNone(h.raised)
        document = captured["document"]
        self.assertEqual(
            document["qualificationScopes"][lib.VTK_SOURCE_QUALIFICATION_SCOPE],
            "PASS",
        )
        self.assertEqual(
            document["qualificationScopes"][lib.LIVE_RUNTIME_QUALIFICATION_SCOPE],
            "NOT_CLAIMED",
        )
        self.assertEqual(document["vtkQualification"]["status"], "PASS")
        self.assertEqual(document["vtkQualification"]["qualifiedSourceHead"], HEAD)
        self.assertEqual(
            document["vtkQualification"]["qualifiedSourceTree"], TREE
        )


# =============================================================================
# B09 — the gate interrupted / timed out => no artifact published
# =============================================================================


class TestB09InterruptedGatePublishesNothing(unittest.TestCase):
    def test_interrupted_gate_publishes_no_artifact(self):
        h = _Harness(gate_raises=True)
        _run(h)
        self.assertIsNotNone(h.raised)
        self.assertIn("HALT_VTK_GATE_NOT_EXECUTABLE", str(h.raised))
        self.assertEqual(_packaging_invocations(h), [])
        self.assertEqual(
            sorted(p.name for p in (h.tmp_path / "out").iterdir()), []
        )

    def test_gate_timeout_is_classified_and_publishes_nothing(self):
        """The TIMEOUT path EXECUTES and is asserted to fail closed.

        The gate started inside the pinned shell and did not conclude within its
        bounded budget. That is a timeout — not an unstartable command — and it
        must publish nothing.
        """
        h = _Harness(gate_exit_code=0, gate_raises="timeout")
        h.receipt_factory = _receipt_factory(h)
        _run(h)
        self.assertIsNotNone(h.raised)
        self.assertIn("HALT_VTK_QUALIFICATION_TIMEOUT", str(h.raised))
        self.assertEqual(_packaging_invocations(h), [])
        self.assertEqual(
            sorted(p.name for p in (h.tmp_path / "out").iterdir()),
            [],
            msg="a timed-out formal gate must publish nothing",
        )

    def test_default_runner_timeout_actually_executes(self):
        """The REAL timeout branch of the default runner runs and fails closed.

        A bounded subprocess that genuinely overruns its budget must be killed
        and classified, not reported as a success or as an unstartable command.
        """
        started = time.monotonic()
        with self.assertRaises(BuildError) as ctx:
            lib._default_run_vtk(
                [sys.executable, "-c", "import time; time.sleep(30)"],
                Path(tempfile.gettempdir()),
                dict(os.environ),
                timeout_seconds=1,
            )
        elapsed = time.monotonic() - started
        self.assertIn("HALT_VTK_QUALIFICATION_TIMEOUT", str(ctx.exception))
        self.assertGreaterEqual(
            elapsed, 0.9, msg="the bounded budget must actually elapse"
        )
        self.assertLess(
            elapsed,
            25.0,
            msg="the overrunning child must actually be terminated",
        )



# =============================================================================
# B10 — the pre-existing build gates are conserved
# =============================================================================


class TestB10ExistingBuildGatesConserved(unittest.TestCase):
    def test_dependency_installation_still_precedes_compilation(self):
        trace = []

        def record(argv, cwd):
            trace.append((list(argv), Path(cwd)))

        with tempfile.TemporaryDirectory() as td:
            stage = Path(td)
            (stage / "apps" / "vscode").mkdir(parents=True)
            _write_package_json(stage / "apps" / "vscode")
            run_canonical_build(stage, run_visible=record)

        self.assertEqual(
            [argv for argv, _cwd in trace],
            [
                ["bun", "install", "--frozen-lockfile"],
                ["bun", "run", "build:sdk"],
                ["bun", "run", "vscode:prepublish"],
            ],
            msg="the canonical build gate sequence must be unchanged",
        )

    def test_prepublish_runs_exactly_once_on_the_successful_path(self):
        h = _Harness(gate_exit_code=0)
        h.receipt_factory = _receipt_factory(h)
        _run(h)
        self.assertIsNone(h.raised)
        prepublish = [
            argv
            for _kind, argv, _cwd in h.trace
            if argv[:3] == ["bun", "run", "vscode:prepublish"]
        ]
        self.assertEqual(len(prepublish), 1)
        install = [
            argv
            for _kind, argv, _cwd in h.trace
            if argv[:3] == ["bun", "install", "--frozen-lockfile"]
        ]
        self.assertEqual(
            len(install), 1, msg="dependency installation must not be duplicated"
        )

    def test_vtk_ordering_relative_to_install_compilation_and_packaging(self):
        """ONE shared execution trace establishes the VTK ordering.

        The trace is the single sequence the builder actually produced. The
        formal gate genuinely REQUIRES the generated sources and the compiled
        SDK modules, so the actual necessary dependency order is:

            frozen dependency installation
              -> generated-source preparation + SDK compilation
              -> canonical source-delivery gates (``vscode:prepublish``)
              -> complete canonical formal qualification
              -> packaging

        The prerequisites are supplied by the builder's own canonical helper,
        exactly once each.
        """
        h = _Harness(gate_exit_code=0)
        h.receipt_factory = _receipt_factory(h)
        _run(h)
        self.assertIsNone(h.raised, msg=f"unexpected failure: {h.raised}")
        labels = _shared_execution_labels(h)
        self.assertEqual(
            labels,
            [
                "dependency-installation",
                "compilation:build:sdk",
                "compilation:prepublish",
                "vtk:formal-gate",
                "packaging",
            ],
            msg="the shared execution trace must place the VTK gate AFTER "
            "dependency installation, generated-source preparation and SDK "
            "compilation, and before packaging",
        )
        # Relational assertion on the SAME trace: every prerequisite the gate
        # needs was produced before it ran, exactly once each.
        for prerequisite in (
            "dependency-installation",
            "compilation:build:sdk",
            "compilation:prepublish",
        ):
            self.assertEqual(
                labels.count(prerequisite),
                1,
                msg=f"{prerequisite} must be executed exactly once",
            )
            self.assertLess(
                labels.index(prerequisite),
                labels.index("vtk:formal-gate"),
                msg=f"{prerequisite} must precede the VTK gate",
            )
        self.assertLess(labels.index("vtk:formal-gate"), labels.index("packaging"))

    def test_vtk_dependency_preparation_precedes_the_gate(self):
        """The gate's isolated dependencies are prepared BEFORE the gate."""
        h = _Harness(gate_exit_code=0, with_translator=False)
        h.receipt_factory = _receipt_factory(h)
        _run(h)
        self.assertIsNone(h.raised, msg=f"unexpected failure: {h.raised}")
        labels = _shared_execution_labels(h)
        self.assertEqual(
            labels,
            [
                "dependency-installation",
                "compilation:build:sdk",
                "compilation:prepublish",
                "vtk:dependency-preparation",
                "vtk:formal-gate",
                "packaging",
            ],
            msg="the VTK dependency preparation must precede the VTK gate and "
            "follow the canonical build it depends on",
        )


# =============================================================================
# B11 — an invalid receipt that LOOKS complete is refused (RED / GREEN)
# =============================================================================


class TestB11InvalidReceiptIsRefused(unittest.TestCase):
    """Every required scope is PASS and every production-source digest matches
    the staged worktree, yet the receipt carries NO executed correspondence and
    NO toolchain identity.

    Before this correction the stage returned PASS for exactly this shape: it
    asserted only the PRESENCE of the correspondence key and never read the
    toolchain identity. These witnesses lock the corrected contract.
    """

    def _refusal(self, **overrides):
        with tempfile.TemporaryDirectory() as td:
            stage = _subject(td)
            receipts = _vtk_receipt(stage, **overrides)
            with self.assertRaises(BuildError) as ctx:
                verify_vtk_qualification_receipt(_write(stage, receipts))
        return str(ctx.exception)

    def test_null_correspondence_is_refused(self):
        message = self._refusal(correspondence=None)
        self.assertIn("HALT_VTK_QUALIFICATION_EVIDENCE_INVALID", message)
        self.assertIn("correspondence", message)

    def test_zero_correspondence_population_is_refused(self):
        message = self._refusal(
            correspondence=_vtk_correspondence_summary(cases=0, keys=0)
        )
        self.assertIn("population", message)

    def test_correspondence_without_compared_output_digest_is_refused(self):
        message = self._refusal(
            correspondence=_vtk_correspondence_summary(outputsSha=None)
        )
        self.assertIn("compared-output", message)

    def test_missing_toolchain_identity_is_refused(self):
        message = self._refusal(toolchain_identity={})
        self.assertIn("toolchain", message)

    def test_placeholder_toolchain_identity_is_refused(self):
        message = self._refusal(
            toolchain_identity=_vtk_toolchain_identity(z3_path="unresolved")
        )
        self.assertIn("toolchain", message)

    def test_malformed_production_source_digest_is_refused(self):
        message = self._refusal(
            production_sources={"apps/vscode/package.json": "not-a-sha256-digest"}
        )
        self.assertIn("HALT_VTK_QUALIFICATION_EVIDENCE_INVALID", message)
        self.assertIn("readable digest", message)

    def test_a_complete_receipt_with_matching_sources_still_passes(self):
        with tempfile.TemporaryDirectory() as td:
            stage = _subject(td)
            validated = verify_vtk_qualification_receipt(
                _write(stage, _vtk_receipt(stage))
            )
        self.assertEqual(
            validated["scopes"], sorted(lib.VTK_REQUIRED_QUALIFICATION_SCOPES)
        )
        self.assertEqual(validated["toolchain_identity"]["dafny"], "Dafny 4.11.0")

    def test_production_never_packages_from_a_null_correspondence(self):
        h = _Harness(gate_exit_code=0)

        def factory():
            if h.stage is None:
                return None
            return _vtk_receipt(h.stage, correspondence=None)

        h.receipt_factory = factory
        _run(h)
        self.assertIsNotNone(h.raised)
        self.assertIn("HALT_VTK_QUALIFICATION_EVIDENCE_INVALID", str(h.raised))
        self.assertEqual(_packaging_invocations(h), [])
        self.assertEqual(sorted(p.name for p in (h.tmp_path / "out").iterdir()), [])


# =============================================================================
# B12 — artifact and qualification receipt are published as ONE pair
# =============================================================================


class TestB12PublicationConsistency(unittest.TestCase):
    def test_artifact_and_receipt_are_published_together(self):
        h = _Harness(gate_exit_code=0)
        h.receipt_factory = _receipt_factory(h)
        _run(h)
        self.assertIsNone(h.raised, msg=f"unexpected failure: {h.raised}")
        name = lib.default_dogfood_vsix_name("clinemm", DOGFOOD_VERSION)
        self.assertEqual(
            sorted(p.name for p in (h.tmp_path / "out").iterdir()),
            sorted([name, name + lib.VTK_RECEIPT_PUBLICATION_SUFFIX]),
            msg="a published artifact must never lack its qualification receipt",
        )

    def test_unpublishable_receipt_publishes_no_artifact(self):
        h = _Harness(gate_exit_code=0)
        h.vtk_qualifier = lambda stage, *, receipt_path, **_kw: (
            _qualification_result(Path(stage), Path(stage) / "absent-receipt.json")
        )
        _run(h)
        self.assertIsNotNone(h.raised)
        self.assertIn("HALT_VTK_RECEIPT_PUBLICATION_FAILED", str(h.raised))
        self.assertEqual(
            sorted(p.name for p in (h.tmp_path / "out").iterdir()),
            [],
            msg="an artifact whose qualification receipt cannot be published "
            "must not be published at all",
        )

    def test_unpublishable_receipt_conserves_existing_artifact_under_force(self):
        h = _Harness(existing_artifact=True, force=True, gate_exit_code=0)
        h.vtk_qualifier = lambda stage, *, receipt_path, **_kw: (
            _qualification_result(Path(stage), Path(stage) / "absent-receipt.json")
        )
        _run(h, force=True)
        self.assertIsNotNone(h.raised)
        self.assertIn("HALT_VTK_RECEIPT_PUBLICATION_FAILED", str(h.raised))
        out = h.tmp_path / "out"
        name = lib.default_dogfood_vsix_name("clinemm", DOGFOOD_VERSION)
        self.assertEqual(
            sorted(p.name for p in out.iterdir()),
            [name],
            msg="the pre-existing artifact must survive and no receipt may appear",
        )
        self.assertEqual(
            (out / name).read_bytes(),
            b"previously qualified artifact",
            msg="a failed publication must not replace the pre-existing artifact",
        )


class TestB13PublicationRollbackConservesPreviousPair(unittest.TestCase):
    """RED witness — injected failure at the FINAL artifact replacement.

    Scenario (against the REAL publication helper):

      * an existing VSIX and its matching existing receipt are published;
      * a new VSIX and a new gate receipt are staged;
      * the receipt replacement SUCCEEDS;
      * the final artifact replacement FAILS.

    Before the correction the pre-existing artifact survived while its matching
    receipt was DELETED — an advertised artifact with no evidence describing it,
    i.e. the same pair invariant broken in the opposite direction. Ordinary
    exception rollback must conserve BOTH halves of the previously published
    pair. This is not a crash-atomicity claim.
    """

    OLD_ARTIFACT = b"previously published artifact bytes"
    OLD_RECEIPT = b'{"previously": "published receipt"}'
    NEW_VSIX = b"newly staged artifact bytes"
    NEW_RECEIPT = b'{"newly": "qualified receipt"}'

    def _seed(self, root: Path):
        final_path = root / lib.default_dogfood_vsix_name("clinemm", DOGFOOD_VERSION)
        receipt_path = root / (
            final_path.name + lib.VTK_RECEIPT_PUBLICATION_SUFFIX
        )
        final_path.write_bytes(self.OLD_ARTIFACT)
        receipt_path.write_bytes(self.OLD_RECEIPT)
        staged_dir = root / "staged"
        staged_dir.mkdir()
        new_vsix = staged_dir / "new.vsix"
        new_vsix.write_bytes(self.NEW_VSIX)
        new_gate_receipt = staged_dir / "new-receipt.json"
        new_gate_receipt.write_bytes(self.NEW_RECEIPT)
        return final_path, receipt_path, new_vsix, new_gate_receipt

    def test_artifact_replace_failure_conserves_previous_artifact_and_receipt(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            final_path, receipt_path, new_vsix, new_gate_receipt = self._seed(root)
            real_final = final_path.resolve()
            original_replace = lib.os.replace

            def failing_replace(src, dst, *args, **kwargs):
                if Path(dst).resolve() == real_final:
                    raise OSError(
                        errno.EIO,
                        "injected failure at the final artifact replacement",
                    )
                return original_replace(src, dst, *args, **kwargs)

            lib.os.replace = failing_replace
            try:
                with self.assertRaises(BuildError) as ctx:
                    lib.publish_artifact_with_qualification(
                        new_vsix, final_path, new_gate_receipt
                    )
            finally:
                lib.os.replace = original_replace

            message = str(ctx.exception)
            self.assertIn("cannot finalize artifact", message)
            # BUILD_SUCCESS=FALSE is the raised BuildError above.
            # OLD_ARTIFACT_BYTES=UNCHANGED
            self.assertEqual(
                final_path.read_bytes(),
                self.OLD_ARTIFACT,
                msg="the previously published artifact must survive unchanged",
            )
            # OLD_RECEIPT_BYTES=UNCHANGED
            self.assertEqual(
                receipt_path.read_bytes(),
                self.OLD_RECEIPT,
                msg="the previously published receipt must be RESTORED, not "
                "deleted, when artifact publication fails",
            )
            # NEW_ARTIFACT_PUBLISHED=FALSE — and no staging residue either.
            self.assertEqual(
                sorted(p.name for p in root.iterdir()),
                sorted([final_path.name, receipt_path.name, "staged"]),
                msg="no new artifact, receipt or temporary may be left behind",
            )
            self.assertEqual(
                sorted(p.name for p in (root / "staged").iterdir()),
                sorted([new_vsix.name, new_gate_receipt.name]),
                msg="the staged inputs themselves are never consumed",
            )

    def test_successful_replacement_publishes_the_new_pair(self):
        """CONSERVED: a successful publication replaces both halves."""
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            final_path, receipt_path, new_vsix, new_gate_receipt = self._seed(root)
            returned = lib.publish_artifact_with_qualification(
                new_vsix, final_path, new_gate_receipt
            )
            self.assertEqual(returned, receipt_path)
            self.assertEqual(final_path.read_bytes(), self.NEW_VSIX)
            self.assertEqual(receipt_path.read_bytes(), self.NEW_RECEIPT)
            self.assertEqual(
                sorted(p.name for p in root.iterdir()),
                sorted([final_path.name, receipt_path.name, "staged"]),
                msg="a successful publication leaves exactly the published pair",
            )

    def test_receipt_staging_failure_publishes_nothing_and_conserves_the_pair(self):
        """CONSERVED: an unpublishable receipt still publishes no artifact."""
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            final_path, receipt_path, new_vsix, _new_gate_receipt = self._seed(root)
            with self.assertRaises(BuildError) as ctx:
                lib.publish_artifact_with_qualification(
                    new_vsix, final_path, root / "staged" / "absent-receipt.json"
                )
            self.assertIn("HALT_VTK_RECEIPT_PUBLICATION_FAILED", str(ctx.exception))
            self.assertEqual(final_path.read_bytes(), self.OLD_ARTIFACT)
            self.assertEqual(receipt_path.read_bytes(), self.OLD_RECEIPT)
            self.assertEqual(
                sorted(p.name for p in root.iterdir()),
                sorted([final_path.name, receipt_path.name, "staged"]),
            )


if __name__ == "__main__":
    unittest.main()
