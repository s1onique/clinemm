"""Focused tests for ACT-CLINEMM-CI-05-B — fork-owned VSIX artifact route.

Covers:

  * ``scripts/vsix_artifact.py`` admission, verification and staging controls
    against REAL archive fixtures (a synthetic but structurally valid VSIX
    built in a temporary git repository at a known HEAD/tree).
  * The manual-only structural contract of
    ``.github/workflows/ext-vscode-artifact.yml`` (textual inspection, stdlib
    only — matching the ``scripts/tests`` unittest convention).

These tests are NOT hosted-run evidence. They exercise the same production
verification code the workflow invokes, over legitimate fixture bytes and
deliberately mutated copies.
"""
from __future__ import annotations

import hashlib
import json
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPTS = HERE.parent
REPO_ROOT = SCRIPTS.parent

if str(SCRIPTS) not in sys.path:
    sys.path.insert(0, str(SCRIPTS))

import build_dogfood_vsix_lib as incumbent  # noqa: E402
import vsix_artifact as va  # noqa: E402

WORKFLOW_PATH = REPO_ROOT / ".github" / "workflows" / "ext-vscode-artifact.yml"


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _git(repo: Path, *args: str) -> str:
    completed = subprocess.run(
        ["git", *args], cwd=repo, check=True, capture_output=True, text=True
    )
    return completed.stdout.strip()


def _source_package(version: str = "1.2.3") -> dict:
    return {
        "name": "clinemm",
        "publisher": "s1onique",
        "version": version,
        "engines": {"vscode": "^1.101.0"},
        "main": "./dist/extension.js",
        "scripts": {"vscode:prepublish": "bun run package"},
    }


def _make_repo(root: Path, version: str = "1.2.3") -> dict:
    """Create a temporary git repository with a committed source manifest."""
    repo = root / "repo"
    apps = repo / "apps" / "vscode"
    (apps / "dist").mkdir(parents=True)
    package = _source_package(version)
    (apps / "package.json").write_text(
        json.dumps(package, indent=2) + "\n", encoding="utf-8"
    )
    bundle = b"// fixture compiled bundle\nmodule.exports = {};\n"
    (apps / "dist" / "extension.js").write_bytes(bundle)
    (repo / "bun.lock").write_text("# fixture lockfile\n", encoding="utf-8")
    _git(repo, "init", "-q")
    _git(repo, "config", "user.email", "fixture@example.invalid")
    _git(repo, "config", "user.name", "fixture")
    _git(repo, "add", "-A")
    _git(repo, "commit", "-q", "-m", "fixture source")
    return {
        "repo": repo,
        "apps": apps,
        "package": package,
        "bundle": bundle,
        "head": _git(repo, "rev-parse", "HEAD"),
        "tree": _git(repo, "rev-parse", "HEAD^{tree}"),
    }


def _provenance(fixture: dict, version: str = "1.2.3") -> dict:
    package_bytes = (fixture["apps"] / "package.json").read_bytes()
    return {
        "schemaVersion": 1,
        "sourceHead": fixture["head"],
        "extensionVersion": version,
        "sourcePackagePath": "apps/vscode/package.json",
        "sourcePackageSha256": _sha256(package_bytes),
        "sourcePackageBytes": len(package_bytes),
        "bundledExtensionSha256": _sha256(fixture["bundle"]),
        "sourceQualification": "SOURCE_QUALIFIED",
        "sourceQualificationGate": incumbent.CANONICAL_SOURCE_DELIVERY_GATE,
        "sourceQualificationChecks": list(incumbent.CANONICAL_SOURCE_DELIVERY_CHECKS),
        "sourceTree": fixture["tree"],
        "qualificationScopes": {
            incumbent.VTK_SOURCE_QUALIFICATION_SCOPE: "ABSENT",
            incumbent.VSIX_ARTIFACT_IDENTITY_SCOPE: "BOUND_BY_BUILD_RECEIPT",
            incumbent.LIVE_RUNTIME_QUALIFICATION_SCOPE: "NOT_CLAIMED",
        },
        "buildStartedAt": "2026-01-02T03:04:05Z",
    }


def _members(fixture: dict, version: str = "1.2.3") -> dict:
    """Build the minimal structurally-valid VSIX member map."""
    packaged = json.loads(json.dumps(fixture["package"]))
    packaged["scripts"]["vscode:prepublish"] = "true"
    members = {
        "extension.vsixmanifest": (
            '<?xml version="1.0" encoding="utf-8"?>\n'
            '<PackageManifest Version="2.0.0">\n'
            "  <Metadata>\n"
            f'    <Identity Language="en-US" Id="clinemm" Version="{version}" '
            'Publisher="s1onique" />\n'
            "  </Metadata>\n"
            "</PackageManifest>\n"
        ).encode("utf-8"),
        "extension/package.json": (json.dumps(packaged, indent=2) + "\n").encode(
            "utf-8"
        ),
        "extension/build-provenance.json": (
            json.dumps(_provenance(fixture, version), indent=2) + "\n"
        ).encode("utf-8"),
        "extension/dist/extension.js": fixture["bundle"],
        "extension/webview-ui/build/index.html": b"<!doctype html><html></html>\n",
        "extension/webview-ui/build/assets/index.js": b"console.log('webview');\n",
        "extension/assets/icons/icon.png": b"\x89PNG\r\n\x1a\n fixture",
        "extension/LICENSE.txt": b"Apache-2.0\n",
        "extension/readme.md": b"# ClineMM\n",
    }
    sums_lines = []
    for platform in va.PARSER_HELPER_PLATFORMS:
        payload = f"parser-helper {platform}\n".encode("utf-8")
        members[f"extension/bin/parser-helper/{platform}"] = payload
        sums_lines.append(f"{_sha256(payload)}  {platform}")
    members["extension/bin/parser-helper/SHA256SUMS.txt"] = (
        "\n".join(sums_lines) + "\n"
    ).encode("utf-8")
    for kernel in incumbent._ELM_KERNELS:
        members[kernel["vsix_entry"]] = f"// {kernel['name']}\n".encode("utf-8")
        members[kernel["vsix_sha_entry"]] = (
            f"{_sha256(members[kernel['vsix_entry']])}\n"
        ).encode("utf-8")
        metadata_entry = kernel.get("vsix_metadata_entry")
        if metadata_entry:
            members[metadata_entry] = b'{"schemaVersion": 1}\n'
    return members


def _write_vsix(path: Path, members: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, data in members.items():
            archive.writestr(name, data)


def _artifact_name(head: str, version: str = "1.2.3") -> str:
    return f"clinemm-{version}-{head[:9]}-universal.vsix"


def _verify_kwargs(fixture: dict) -> dict:
    return {
        "repo_root": fixture["repo"],
        "apps_vscode": fixture["apps"],
        "source_head": fixture["head"],
        "source_tree": fixture["tree"],
        "event_name": "workflow_dispatch",
        "repository": "s1onique/clinemm",
        "ref": "refs/heads/main",
        "declared_sha": fixture["head"],
        "workflow_file": ".github/workflows/ext-vscode-artifact.yml",
        "workflow_name": "ClineMM — Build VSIX artifact",
        "run_id": va.LOCAL_WITNESS_LABEL,
        "run_attempt": va.LOCAL_WITNESS_LABEL,
        "runner_os": "fixture",
        "runner_arch": "fixture",
        "local_witness": True,
    }


class TestAdmission(unittest.TestCase):
    """Fail-closed admission of event / repository / ref / checkout identity."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.fixture = _make_repo(self.root)

    def tearDown(self):
        self._tmp.cleanup()

    def test_admitted_context_passes(self):
        admitted = va.admit_context(
            event_name="workflow_dispatch",
            repository="s1onique/clinemm",
            ref="refs/heads/main",
            repo_root=self.fixture["repo"],
        )
        self.assertEqual(admitted["sourceHead"], self.fixture["head"])
        self.assertEqual(admitted["sourceTree"], self.fixture["tree"])
        self.assertEqual(admitted["extensionId"], "s1onique.clinemm")
        self.assertEqual(admitted["version"], "1.2.3")

    def test_non_manual_event_rejected(self):
        for event in ("push", "pull_request", "schedule", "workflow_run", ""):
            with self.subTest(event=event):
                with self.assertRaises(va.ArtifactError) as ctx:
                    va.admit_context(
                        event_name=event,
                        repository="s1onique/clinemm",
                        ref="refs/heads/main",
                        repo_root=self.fixture["repo"],
                    )
                self.assertIn("HALT_ADMIT_EVENT", str(ctx.exception))

    def test_foreign_repository_rejected(self):
        with self.assertRaises(va.ArtifactError) as ctx:
            va.admit_context(
                event_name="workflow_dispatch",
                repository="saoudrizwan/claude-dev",
                ref="refs/heads/main",
                repo_root=self.fixture["repo"],
            )
        self.assertIn("HALT_ADMIT_REPOSITORY", str(ctx.exception))

    def test_non_main_ref_rejected(self):
        for ref in ("refs/heads/feature", "refs/tags/v1", "refs/heads/main2", ""):
            with self.subTest(ref=ref):
                with self.assertRaises(va.ArtifactError) as ctx:
                    va.admit_context(
                        event_name="workflow_dispatch",
                        repository="s1onique/clinemm",
                        ref=ref,
                        repo_root=self.fixture["repo"],
                    )
                self.assertIn("HALT_ADMIT_REF", str(ctx.exception))

    def test_dirty_checkout_rejected_at_admission(self):
        (self.fixture["repo"] / "stray.txt").write_text("dirt", encoding="utf-8")
        with self.assertRaises(va.ArtifactError) as ctx:
            va.admit_context(
                event_name="workflow_dispatch",
                repository="s1onique/clinemm",
                ref="refs/heads/main",
                repo_root=self.fixture["repo"],
            )
        self.assertIn("HALT_ADMIT_DIRTY", str(ctx.exception))


class TestVerifyArtifact(unittest.TestCase):
    """Positive + negative controls over real archive fixtures."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.fixture = _make_repo(self.root)
        self.staging = self.root / "staging"
        self.staging.mkdir()
        self.vsix = self.staging / _artifact_name(self.fixture["head"])
        _write_vsix(self.vsix, _members(self.fixture))

    def tearDown(self):
        self._tmp.cleanup()

    def _verify(self, vsix_path=None, staging=None):
        return va.verify_artifact(
            vsix_path=vsix_path or self.vsix,
            staging_dir=staging or self.staging,
            **_verify_kwargs(self.fixture),
        )

    def _mutated_staging(self, name: str, members: dict) -> Path:
        staging = self.root / name
        staging.mkdir()
        vsix = staging / _artifact_name(self.fixture["head"])
        _write_vsix(vsix, members)
        return staging

    def _verify_mutated(self, name: str, members: dict):
        staging = self._mutated_staging(name, members)
        return self._verify(
            vsix_path=staging / _artifact_name(self.fixture["head"]), staging=staging
        )

    def test_positive_emits_manifest_and_checksum(self):
        result = self._verify()
        self.assertEqual(result["artifact"]["filename"], self.vsix.name)
        expected_sha = _sha256(self.vsix.read_bytes())
        self.assertEqual(result["artifact"]["sha256"], expected_sha)
        manifest = json.loads(Path(result["manifest"]).read_text(encoding="utf-8"))
        self.assertEqual(manifest["schema"], "clinemm.vsix-artifact-manifest")
        self.assertEqual(manifest["source"]["head"], self.fixture["head"])
        self.assertEqual(manifest["source"]["tree"], self.fixture["tree"])
        self.assertEqual(manifest["extension"]["extensionId"], "s1onique.clinemm")
        self.assertEqual(manifest["extension"]["version"], "1.2.3")
        self.assertEqual(manifest["target"], "universal")
        self.assertEqual(manifest["workflow"]["context"], va.LOCAL_WITNESS_LABEL)
        self.assertEqual(manifest["artifact"]["sha256"], expected_sha)
        self.assertEqual(
            manifest["qualificationScope"]["hostedWitness"], "NOT_EXECUTED"
        )
        entries = sorted(p.name for p in self.staging.iterdir())
        self.assertEqual(
            entries,
            sorted([self.vsix.name, Path(result["manifest"]).name, "SHA256SUMS"]),
        )
        check = va.check_staging(self.staging)
        self.assertTrue(check["ok"])
        self.assertEqual(check["sha256"], expected_sha)

    def test_wrong_fork_identity_rejected(self):
        members = _members(self.fixture)
        members["extension.vsixmanifest"] = (
            members["extension.vsixmanifest"]
            .decode("utf-8")
            .replace('Publisher="s1onique"', 'Publisher="saoudrizwan"')
            .encode("utf-8")
        )
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify_mutated("wrong_identity", members)
        self.assertIn("HALT_VERIFY_VSIX_IDENTITY", str(ctx.exception))

    def test_wrong_packaged_manifest_identity_rejected(self):
        members = _members(self.fixture)
        packaged = json.loads(members["extension/package.json"].decode("utf-8"))
        packaged["publisher"] = "saoudrizwan"
        members["extension/package.json"] = (
            json.dumps(packaged, indent=2) + "\n"
        ).encode("utf-8")
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify_mutated("wrong_packaged", members)
        self.assertIn("HALT_VERIFY_IDENTITY", str(ctx.exception))

    def test_mismatched_source_sha_build_identity_rejected(self):
        members = _members(self.fixture)
        provenance = json.loads(
            members["extension/build-provenance.json"].decode("utf-8")
        )
        provenance["sourceHead"] = "0" * 40
        members["extension/build-provenance.json"] = (
            json.dumps(provenance, indent=2) + "\n"
        ).encode("utf-8")
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify_mutated("wrong_source_sha", members)
        self.assertIn("HALT_VERIFY_BUILD_IDENTITY", str(ctx.exception))

    def test_mismatched_bundle_digest_rejected(self):
        members = _members(self.fixture)
        provenance = json.loads(
            members["extension/build-provenance.json"].decode("utf-8")
        )
        provenance["bundledExtensionSha256"] = "f" * 64
        members["extension/build-provenance.json"] = (
            json.dumps(provenance, indent=2) + "\n"
        ).encode("utf-8")
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify_mutated("wrong_bundle_digest", members)
        self.assertIn("HALT_VERIFY_BUILD_IDENTITY", str(ctx.exception))

    def test_missing_required_payload_rejected(self):
        members = _members(self.fixture)
        del members["extension/dist/extension.js"]
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify_mutated("missing_payload", members)
        self.assertIn("HALT_VERIFY_MISSING_PAYLOAD", str(ctx.exception))

    def test_corrupt_package_rejected(self):
        staging = self.root / "corrupt"
        staging.mkdir()
        vsix = staging / _artifact_name(self.fixture["head"])
        vsix.write_bytes(b"not a zip archive")
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify(vsix_path=vsix, staging=staging)
        self.assertIn("HALT_VERIFY_ZIP_CORRUPT", str(ctx.exception))

    def test_missing_package_rejected(self):
        staging = self.root / "missing"
        staging.mkdir()
        missing = staging / _artifact_name(self.fixture["head"])
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify(vsix_path=missing, staging=staging)
        self.assertIn("HALT_VERIFY_MISSING_PACKAGE", str(ctx.exception))

    def test_stale_staging_directory_rejected(self):
        (self.staging / "old-artifact.vsix").write_bytes(b"stale")
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify()
        self.assertIn("HALT_VERIFY_STALE_STAGING", str(ctx.exception))

    def test_forbidden_member_rejected(self):
        members = _members(self.fixture)
        members["extension/.env"] = b"SECRET=1\n"
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify_mutated("forbidden", members)
        self.assertIn("HALT_VERIFY_FORBIDDEN_PATH", str(ctx.exception))

    def test_duplicate_manifest_member_rejected(self):
        staging = self.root / "duplicate"
        staging.mkdir()
        vsix = staging / _artifact_name(self.fixture["head"])
        with zipfile.ZipFile(vsix, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            for name, data in _members(self.fixture).items():
                archive.writestr(name, data)
            archive.writestr(
                "extension/package.json",
                b'{"name": "clinemm", "publisher": "s1onique"}\n',
            )
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify(vsix_path=vsix, staging=staging)
        self.assertIn("HALT_VERIFY_DUPLICATE_MEMBER", str(ctx.exception))

    def test_altered_bytes_after_verification_rejected(self):
        result = self._verify()
        self.assertTrue(Path(result["checksums"]).is_file())
        self.vsix.write_bytes(self.vsix.read_bytes() + b"\x00")
        with self.assertRaises(va.ArtifactError) as ctx:
            va.check_staging(self.staging)
        self.assertIn("HALT_CHECK_DIGEST", str(ctx.exception))

    def test_tampered_manifest_digest_rejected(self):
        result = self._verify()
        manifest_path = Path(result["manifest"])
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        manifest["artifact"]["sha256"] = "0" * 64
        manifest_path.write_text(
            json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
        )
        with self.assertRaises(va.ArtifactError) as ctx:
            va.check_staging(self.staging)
        self.assertIn("HALT_CHECK_DIGEST", str(ctx.exception))

    def test_preexisting_output_refused_by_package(self):
        existing = self.root / "existing.vsix"
        existing.write_bytes(b"previous")
        with self.assertRaises(va.ArtifactError) as ctx:
            va.package_vsix(apps_vscode=self.root / "no-apps", out=existing)
        self.assertIn("HALT_PACKAGE_PREEXISTING_OUTPUT", str(ctx.exception))


class TestArtifactWorkflowStructure(unittest.TestCase):
    """Textual structural contracts of the manual artifact workflow.

    stdlib-only, like ``test_quality_floor_workflow.py``; the YAML parse
    (correct ``on`` semantics) is executed separately during qualification.
    """

    @classmethod
    def setUpClass(cls):
        cls.text = WORKFLOW_PATH.read_text(encoding="utf-8")
        # Strip comments so removed triggers cannot match textual assertions.
        cls.code = "\n".join(
            line for line in cls.text.splitlines() if not line.lstrip().startswith("#")
        )

    def test_manual_only_trigger(self):
        on_block = self.code.split("\non:", 1)[1].split("\npermissions:", 1)[0]
        self.assertIn("workflow_dispatch:", on_block)
        for forbidden in (
            "push:",
            "pull_request:",
            "pull_request_target:",
            "schedule:",
            "workflow_run:",
            "workflow_call:",
            "release:",
            "create:",
            "repository_dispatch:",
            "tags:",
            "inputs:",
        ):
            self.assertNotIn(forbidden, on_block, f"forbidden trigger/input: {forbidden}")

    def test_read_only_permissions(self):
        perm_block = self.code.split("\npermissions:", 1)[1].split("\njobs:", 1)[0]
        self.assertIn("contents: read", perm_block)
        for forbidden in (
            "write",
            "id-token",
            "packages:",
            "actions:",
            "deployments:",
            "issues:",
            "pull-requests:",
            "release",
        ):
            self.assertNotIn(forbidden, perm_block, f"forbidden permission: {forbidden}")

    def test_no_secrets_and_no_publish_path(self):
        for token in (
            "secrets.",
            "secrets:",
            "GITHUB_TOKEN",
            "OVSX_PAT",
            "VSCE_PAT",
            "MARKETPLACE",
            "vsce publish",
            "ovsx publish",
            "npm publish",
            "action-gh-release",
            "gh release",
            "git tag",
            "git push",
            "install-vsix",
            "--install-extension",
            "--force",
        ):
            self.assertNotIn(token, self.code, f"forbidden publish/secret token: {token}")

    def test_no_failure_skipping_or_always_upload(self):
        for token in ("continue-on-error", "always()", "failure()", "|| true"):
            self.assertNotIn(token, self.code, f"forbidden failure-skip token: {token}")

    def test_exact_checkout_and_upload_contract(self):
        self.assertIn("ref: ${{ github.sha }}", self.code)
        self.assertIn("persist-credentials: false", self.code)
        self.assertIn("actions/upload-artifact@v4", self.code)
        self.assertIn("if-no-files-found: error", self.code)
        self.assertIn("retention-days:", self.code)
        self.assertIn("scripts/vsix_artifact.py admit", self.code)
        self.assertIn("bun install --frozen-lockfile", self.code)
        self.assertIn("bun run vscode:prepublish", self.code)
        self.assertIn("scripts/vsix_artifact.py verify", self.code)

    def test_referenced_helper_exists(self):
        self.assertTrue((SCRIPTS / "vsix_artifact.py").is_file())


if __name__ == "__main__":
    unittest.main()
