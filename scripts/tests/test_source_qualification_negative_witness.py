#!/usr/bin/env python3
"""ACT-CLINEMM-SOURCE-QUALIFICATION-CLOSURE-01-CORRECTION01 — C1 review follow-up.

Two bounded C1 findings are addressed at the EXISTING boundaries. No new
attestation framework, ledger or subsystem is introduced.

P1.1 — ORCHESTRATION-LEVEL NEGATIVE WITNESS
    The C1 review found that ``write_build_provenance`` emits the
    SOURCE_QUALIFIED statement unconditionally, and that the existing test
    exercised that WRITER directly (serialization) rather than the
    orchestration boundary (qualification authority).

    This witness closes the gap at the existing boundary: it injects a
    canonical prepublish failure into the REAL orchestrator and proves that
    a failed canonical gate

      N1  publishes NO newly qualified artifact,
      N2  emits NO successful qualification receipt,
      N3  makes the CLI return NONZERO,
      N4  leaves any PREVIOUSLY qualified artifact intact.

P1.2 — GENERATED-SOURCE / LINT ORDERING
    The review asked whether lint covers files that generation later
    rewrites, and instructed: inspect before changing anything; do not
    duplicate protobuf generation merely to satisfy a diagram.

    INSPECTION RESULT (apps/vscode):
      * ``bun run lint`` = Biome lint + ``bun run lint:proto``.
      * Biome's ``files.includes`` excludes ``!!**/generated`` and
        ``!!**/proto``, so the protobuf-GENERATED TypeScript
        (``src/shared/proto``, ``src/generated``) is NOT in Biome's scope.
      * ``bun run lint:proto`` (``buf lint`` / ``buf format``) operates on
        the tracked ``*.proto`` SOURCES and runs BEFORE
        ``bun run check-types`` (which is what runs ``bun run protos``).
      * Therefore lint never covers a file that generation later rewrites:
        generation rewrites files lint does not cover, and lint's proto step
        formats the tracked sources that generation then consumes.

    The existing ordering is consequently CORRECT and must not be "fixed".
    The tests below PIN that ordering so a future change cannot silently
    reorder it (or duplicate protobuf generation to satisfy a diagram).

Run:
    python3 scripts/tests/test_source_qualification_negative_witness.py
"""
from __future__ import annotations

import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from typing import Optional

_HERE = Path(__file__).resolve().parent
_LIB_DIR = _HERE.parent  # …/scripts/
sys.path.insert(0, str(_LIB_DIR))

from build_dogfood_vsix_lib import (  # noqa: E402
    BuildError,
    build_dogfood_vsix,
    compute_sha256,
    write_build_provenance,
)


def _write_package_json(directory: Path, *, version: str) -> Path:
    """Write a minimal ``package.json`` at ``<directory>/package.json``."""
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


def _make_vsix(path: Path, *, version: str) -> None:
    """Materialise a minimal but well-formed vsix."""
    import zipfile

    manifest = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<PackageManifest Version="2.0.0">\n'
        "  <Metadata>\n"
        f'    <Identity Id="s1onique.clinemm" Version="{version}" Publisher="s1onique"/>\n'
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
        z.writestr(
            "extension/webview-ui/build/assets/index.js",
            "// webview stub\n",
        )


def _stub_vtk_qualification(stage, *, source_head, source_tree, receipt_path, **_kwargs):
    """Inject a PASSING formal qualification so these witnesses keep testing
    the CANONICAL SOURCE-DELIVERY gate's failure propagation.

    ACT-CLINEMM-VTK-CANONICAL-VSIX-BUILDER-INTEGRATION-01: the formal stage is
    now mandatory and precedes packaging; the stage's own fail-closed
    behaviour is proven by
    ``scripts/tests/test_build_dogfood_vsix_vtk_gate.py``. Injection here is a
    TEST seam only (never available through the CLI).
    """
    receipt_path.parent.mkdir(parents=True, exist_ok=True)
    receipt_path.write_text(
        json.dumps(
            [{"scope": "FINAL_COMPOSED_QUALIFICATION", "verdict": "PASS"}]
        )
        + "\n"
    )
    return {
        "stage": "vtk-formal-qualification",
        "status": "PASS",
        "command": "stubbed canonical formal qualification",
        "exit_code": 0,
        "duration_ms": 0,
        "toolchain_identity": {},
        "receipt_path": str(receipt_path),
        "receipt_sha256": "0" * 64,
        "scopes": ["FINAL_COMPOSED_QUALIFICATION"],
        "production_source_sha256": "0" * 64,
        "dependency_preparation": None,
        "source_head": source_head,
        "source_tree": source_tree,
    }


class TestSourceQualificationNegativeWitness(unittest.TestCase):
    """C1 P1.1: a failing canonical gate must not yield a qualified artifact."""

    def _fake_cmd(self, argv, cwd):
        if argv[:2] == ["git", "status"]:
            return ""
        if argv[:3] == ["git", "rev-parse", "--short"]:
            return "2f3bdfeee"
        if argv[:2] == ["git", "rev-parse"]:
            return "abcdef1234567890abcdef1234567890abcdef12"
        if argv[:3] == ["git", "worktree", "add"]:
            wstage = Path(argv[4])
            wstage.mkdir(parents=True, exist_ok=True)
            apps = wstage / "apps" / "vscode"
            apps.mkdir(parents=True, exist_ok=True)
            _write_package_json(apps, version="4.1.10")
            (apps / "dist").mkdir(parents=True, exist_ok=True)
            return ""
        if argv[:3] == ["git", "worktree", "remove"]:
            shutil.rmtree(argv[4], ignore_errors=True)
            return ""
        return ""

    def _drive_with_failing_prepublish(self, *, force: bool):
        """Run the real orchestrator with the canonical gate failing.

        The ``run_visible`` seam is the orchestrator's existing injection
        point for subprocess execution. The canonical gate command
        (``bun run vscode:prepublish``) raises ``BuildError`` exactly the
        way ``_default_run`` does on a non-zero exit of the real command.
        """
        import build_dogfood_vsix_lib as lib

        observations = {
            "provenance_calls": 0,
            "result": None,
            "raised": None,
            "visible_trace": [],
        }

        original_provenance = lib.write_build_provenance

        def recording_provenance(*args, **kwargs):
            observations["provenance_calls"] += 1
            return original_provenance(*args, **kwargs)

        def fake_visible(argv, cwd):
            observations["visible_trace"].append((list(argv), Path(cwd)))
            if argv[:3] == ["git", "worktree", "add"]:
                # ``create_detached_worktree`` issues the worktree add
                # through the STREAMING runner, so the staged manifest
                # must be materialised here.
                wstage = Path(argv[4])
                wstage.mkdir(parents=True, exist_ok=True)
                apps = wstage / "apps" / "vscode"
                apps.mkdir(parents=True, exist_ok=True)
                _write_package_json(apps, version="4.1.10")
                (apps / "dist").mkdir(parents=True, exist_ok=True)
                return
            if argv[:3] == ["bun", "run", "vscode:prepublish"]:
                # INJECT THE CANONICAL GATE FAILURE.
                raise BuildError(
                    "command failed (1): bun run vscode:prepublish "
                    "(injected canonical gate failure)"
                )

        tmp = tempfile.mkdtemp(prefix="clinemm-neg-witness-")
        tmp_path = Path(tmp)
        repo = tmp_path / "repo"
        repo.mkdir()
        _write_package_json(repo / "apps" / "vscode", version="4.1.10")
        out = tmp_path / "out"
        out.mkdir()

        lib.write_build_provenance = recording_provenance
        try:
            observations["result"] = build_dogfood_vsix(
                repo=repo,
                output_dir=out,
                force=force,
                run_cmd=self._fake_cmd,
                run_visible=fake_visible,
                vtk_qualifier=_stub_vtk_qualification,
            )
        except BuildError as exc:
            observations["raised"] = exc
        finally:
            lib.write_build_provenance = original_provenance

        return tmp_path, repo, out, observations

    def test_failing_canonical_gate_publishes_no_qualified_artifact(self) -> None:
        """N1 + N2: no artifact, no qualification receipt."""
        tmp_path, _repo, out, obs = self._drive_with_failing_prepublish(
            force=False
        )
        try:
            self.assertIsNotNone(
                obs["raised"],
                msg=(
                    "the injected canonical gate failure MUST abort the "
                    "orchestrator with a BuildError"
                ),
            )
            self.assertIn(
                "vscode:prepublish",
                str(obs["raised"]),
                msg="the failure must name the canonical gate that failed",
            )

            # N1: no artifact of any kind was published.
            published = sorted(p.name for p in out.iterdir())
            self.assertEqual(
                published,
                [],
                msg=(
                    "a failed canonical gate must publish NO artifact; "
                    f"found {published!r}"
                ),
            )

            # N2: the qualification receipt was never written, and no
            # successful result was returned to the caller.
            self.assertEqual(
                obs["provenance_calls"],
                0,
                msg=(
                    "the provenance writer (the qualification receipt) must "
                    "NOT be reached when the canonical gate fails"
                ),
            )
            self.assertIsNone(
                obs["result"],
                msg="a failed canonical gate must not return a result dict",
            )

            # The canonical gate really was attempted (the injection point
            # is the real command, not a bypass).
            gate_attempts = [
                argv
                for argv, _cwd in obs["visible_trace"]
                if argv[:3] == ["bun", "run", "vscode:prepublish"]
            ]
            self.assertEqual(
                len(gate_attempts),
                1,
                msg="the canonical gate must be attempted exactly once",
            )
        finally:
            shutil.rmtree(tmp_path, ignore_errors=True)

    def test_failing_canonical_gate_leaves_previous_artifact_intact(self) -> None:
        """N4: a previously qualified artifact is not damaged or removed."""
        tmp_path, repo, out, obs = self._drive_with_failing_prepublish(
            force=True
        )
        try:
            self.assertIsNotNone(obs["raised"])

            # Seed a previously qualified artifact in the output directory.
            previous = out / "clinemm-4.1.26-previousqualified.vsix"
            _make_vsix(previous, version="4.1.26-previousqualified")
            previous_bytes = previous.read_bytes()
            previous_sha = compute_sha256(previous)

            # Re-run the failing build with force=True so the pre-existing
            # artifact is in the overwrite path.
            import build_dogfood_vsix_lib as lib

            def fake_visible(argv, cwd):
                if argv[:3] == ["bun", "run", "vscode:prepublish"]:
                    raise BuildError(
                        "command failed (1): bun run vscode:prepublish "
                        "(injected canonical gate failure)"
                    )

            raised: Optional[Exception] = None
            try:
                build_dogfood_vsix(
                    repo=repo,
                    output_dir=out,
                    force=True,
                    run_cmd=self._fake_cmd,
                    run_visible=fake_visible,
                    vtk_qualifier=_stub_vtk_qualification,
                )
            except BuildError as exc:
                raised = exc

            self.assertIsNotNone(raised)
            self.assertTrue(
                previous.is_file(),
                msg="the previously qualified artifact must still exist",
            )
            self.assertEqual(
                previous.read_bytes(),
                previous_bytes,
                msg="the previously qualified artifact must be byte-identical",
            )
            self.assertEqual(
                compute_sha256(previous),
                previous_sha,
                msg="the previously qualified artifact's digest must be unchanged",
            )
            # And no NEW artifact was published alongside it.
            self.assertEqual(
                sorted(p.name for p in out.iterdir()),
                [previous.name],
                msg=(
                    "a failed canonical gate must not publish a new artifact; "
                    "only the pre-existing one may remain"
                ),
            )
        finally:
            shutil.rmtree(tmp_path, ignore_errors=True)

    def test_cli_returns_nonzero_when_the_canonical_gate_fails(self) -> None:
        """N3: the CLI maps the BuildError to a nonzero exit code."""
        import importlib.util

        cli = self._load_cli("build_dogfood_vsix_cli")
        original_build = cli.build_dogfood_vsix

        def failing_build(**_kwargs):
            raise BuildError(
                "command failed (1): bun run vscode:prepublish "
                "(injected canonical gate failure)"
            )

        argv = sys.argv
        cli.build_dogfood_vsix = failing_build
        try:
            sys.argv = ["build-dogfood-vsix.py", "--repo", "."]
            exit_code = cli.main()
        finally:
            cli.build_dogfood_vsix = original_build
            sys.argv = argv

        self.assertNotEqual(
            exit_code,
            0,
            msg="the CLI must return nonzero when the canonical gate fails",
        )
        self.assertEqual(
            exit_code,
            2,
            msg="the CLI must map a BuildError to exit code 2",
        )

    def test_cli_rejects_the_retired_skip_typecheck_bypass(self) -> None:
        """The CLI fails closed on the retired bypass (exit code 2)."""
        cli = self._load_cli("build_dogfood_vsix_cli_skip")
        argv = sys.argv
        sys.argv = ["build-dogfood-vsix.py", "--skip-typecheck"]
        try:
            exit_code = cli.main()
        finally:
            sys.argv = argv

        self.assertEqual(
            exit_code,
            2,
            msg=(
                "ACT-CLINEMM-SOURCE-QUALIFICATION-CLOSURE-01: the CLI must "
                "reject the retired --skip-typecheck bypass with exit code 2"
            ),
        )

    def _load_cli(self, module_name: str):
        import importlib.util

        cli_path = (
            Path(__file__).resolve().parent.parent / "build-dogfood-vsix.py"
        )
        spec = importlib.util.spec_from_file_location(module_name, cli_path)
        self.assertIsNotNone(spec)
        self.assertIsNotNone(spec.loader)
        cli = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cli)
        return cli

class TestCanonicalGateLintOrdering(unittest.TestCase):
    """C1 P1.2: the lint / generated-source ordering question.

    The C1 review asked whether lint covers files that are subsequently
    rewritten by generation, and instructed: inspect before changing
    anything; do not duplicate protobuf generation merely to satisfy the
    diagram.

    INSPECTION RESULT (this repo, apps/vscode) — see the module docstring:
    Biome's lint scope excludes the protobuf-GENERATED output
    (``!!**/generated``, ``!!**/proto``), and ``bun run lint:proto``
    formats the tracked ``*.proto`` SOURCES before ``bun run check-types``
    runs ``bun run protos``. Lint therefore never covers a file that
    generation later rewrites, and the existing ordering is CORRECT.

    These tests PIN that ordering so a future change cannot silently
    reorder it (or duplicate protobuf generation to satisfy a diagram).
    """

    def _apps_vscode_dir(self) -> Path:
        return (
            Path(__file__).resolve().parent.parent.parent
            / "apps"
            / "vscode"
        )

    def test_lint_precedes_generation_in_the_package_script(self) -> None:
        scripts = json.loads(
            (self._apps_vscode_dir() / "package.json").read_text(
                encoding="utf-8"
            )
        )["scripts"]
        package_script = scripts["package"]
        lint_at = package_script.index("bun run lint")
        check_types_at = package_script.index("bun run check-types")
        self.assertLess(
            lint_at,
            check_types_at,
            msg=(
                "lint must run before check-types (which performs the "
                f"protobuf generation); got {package_script!r}"
            ),
        )

    def test_generated_sources_are_outside_the_lint_scope(self) -> None:
        """The generated protobuf output is excluded from Biome's scope."""
        biome_text = (self._apps_vscode_dir() / "biome.jsonc").read_text(
            encoding="utf-8"
        )
        self.assertIn(
            '"!!**/generated"',
            biome_text,
            msg=(
                "the generated protobuf output must be excluded from the "
                "Biome lint scope, otherwise the lint/generation ordering "
                "would be unsound"
            ),
        )
        self.assertIn(
            '"!!**/proto"',
            biome_text,
            msg=(
                "the proto directories must be excluded from the Biome lint "
                "scope (they are covered by the dedicated buf lint)"
            ),
        )

    def test_proto_generation_is_not_duplicated(self) -> None:
        """``bun run protos`` must not be invoked twice in the package path."""
        scripts = json.loads(
            (self._apps_vscode_dir() / "package.json").read_text(
                encoding="utf-8"
            )
        )["scripts"]
        package_script = scripts["package"]
        self.assertNotIn(
            "bun run protos",
            package_script,
            msg=(
                "the package script must not duplicate protobuf generation; "
                f"got {package_script!r}"
            ),
        )
        # The generation happens exactly once, inside check-types.
        check_types = scripts["check-types"]
        self.assertEqual(
            check_types.count("bun run protos"),
            1,
            msg=(
                "protobuf generation must appear exactly once in "
                f"check-types; got {check_types!r}"
            ),
        )


class TestProvenanceTreeBinding(unittest.TestCase):
    """C1 P1.1: a qualified artifact must bind the qualified source tree."""

    def test_provenance_always_records_the_source_tree(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            apps = Path(tmp)
            source_pkg = _write_package_json(apps, version="4.1.26")
            bundle = apps / "extension.js"
            bundle.write_bytes(b"compiled extension bytes")
            output = write_build_provenance(
                apps,
                source_head="b5f1f9f54a915e19cd59f8d7cb8a2b7c938de3ea",
                extension_version="4.1.26-b5f1f9f54",
                source_package_path="apps/vscode/package.json",
                source_package_sha256=compute_sha256(source_pkg),
                source_package_bytes=source_pkg.stat().st_size,
                bundled_extension_sha256=compute_sha256(bundle),
                source_tree="07074d15eacce79a3d1adbca659dd216ec23ff5d",
            )
            provenance = json.loads(output.read_text())
            self.assertEqual(
                provenance["sourceTree"],
                "07074d15eacce79a3d1adbca659dd216ec23ff5d",
            )
            self.assertEqual(provenance["sourceQualification"], "SOURCE_QUALIFIED")

    def test_provenance_requires_the_source_tree(self) -> None:
        """The source tree is a REQUIRED argument, not an optional one."""
        with tempfile.TemporaryDirectory() as tmp:
            apps = Path(tmp)
            source_pkg = _write_package_json(apps, version="4.1.26")
            bundle = apps / "extension.js"
            bundle.write_bytes(b"compiled extension bytes")
            with self.assertRaises(TypeError):
                write_build_provenance(
                    apps,
                    source_head="b5f1f9f54a915e19cd59f8d7cb8a2b7c938de3ea",
                    extension_version="4.1.26-b5f1f9f54",
                    source_package_path="apps/vscode/package.json",
                    source_package_sha256=compute_sha256(source_pkg),
                    source_package_bytes=source_pkg.stat().st_size,
                    bundled_extension_sha256=compute_sha256(bundle),
                )


if __name__ == "__main__":
    unittest.main()



