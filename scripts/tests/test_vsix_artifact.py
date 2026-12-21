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
import struct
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


def _macho_arm64() -> bytes:
    """Minimal Mach-O arm64 header bytes (magic + cputype)."""
    data = bytearray(64)
    struct.pack_into("<I", data, 0, 0xFEEDFACF)
    struct.pack_into("<I", data, 4, 0x0100000C)
    return bytes(data)


def _elf_x86_64() -> bytes:
    """Minimal ELF x86_64 header bytes (magic + e_machine)."""
    data = bytearray(64)
    data[0:4] = b"\x7fELF"
    struct.pack_into("<H", data, 18, 0x3E)
    return bytes(data)


def _make_checks_receipt(
    fixture: dict,
    path: Path,
    *,
    local_witness: bool = True,
    run_id: str = va.LOCAL_WITNESS_LABEL,
    run_attempt: str = va.LOCAL_WITNESS_LABEL,
    check_ids=None,
) -> Path:
    """Write a REAL execution-evidence receipt for the fixture subject.

    Every entry goes through the production ``record_check`` helper, so the
    receipt has exactly the shape the verifier consumes.
    """
    ids = va.CHECK_REGISTRY_IDS if check_ids is None else check_ids
    for check_id in ids:
        va.record_check(
            receipt_path=path,
            check_id=check_id,
            command=f"fixture command for {check_id}",
            source_head=fixture["head"],
            source_tree=fixture["tree"],
            local_witness=local_witness,
            run_id=run_id,
            run_attempt=run_attempt,
        )
    return path


def _verify_kwargs(fixture: dict, receipt_path: Path) -> dict:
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
        "checks_receipt": receipt_path,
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
        self.receipt = _make_checks_receipt(
            self.fixture, self.root / "checks-receipt.json"
        )

    def tearDown(self):
        self._tmp.cleanup()

    def _verify(self, vsix_path=None, staging=None, **overrides):
        kwargs = _verify_kwargs(self.fixture, self.receipt)
        kwargs.update(overrides)
        return va.verify_artifact(
            vsix_path=vsix_path or self.vsix,
            staging_dir=staging or self.staging,
            **kwargs,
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
        lifecycle = manifest["qualificationScope"]["lifecycle"]
        self.assertEqual(lifecycle["context"], va.LOCAL_WITNESS_LABEL)
        self.assertEqual(
            lifecycle["hostedGithubActionsRun"], va.LIFECYCLE_NOT_EXECUTED
        )
        self.assertEqual(lifecycle["artifactUpload"], va.LIFECYCLE_NOT_EXECUTED)
        self.assertNotIn("hostedWitness", manifest["qualificationScope"])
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


class TestExecutionEvidenceAuthority(unittest.TestCase):
    """ACT-CLINEMM-CI-05-B-C1 R1 — execution evidence is RECEIPT-backed."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.fixture = _make_repo(self.root)

    def tearDown(self):
        self._tmp.cleanup()

    def _staging(self, name: str):
        staging = self.root / name
        staging.mkdir()
        vsix = staging / _artifact_name(self.fixture["head"])
        _write_vsix(vsix, _members(self.fixture))
        return staging, vsix

    def _receipt(self, name: str, **kwargs) -> Path:
        return _make_checks_receipt(self.fixture, self.root / name, **kwargs)

    def _verify(self, name: str, receipt, **overrides):
        staging, vsix = self._staging(name)
        kwargs = _verify_kwargs(self.fixture, receipt)
        kwargs.update(overrides)
        return va.verify_artifact(vsix_path=vsix, staging_dir=staging, **kwargs)

    def _manifest(self, result) -> dict:
        return json.loads(Path(result["manifest"]).read_text(encoding="utf-8"))

    # R1a — absent / incomplete record never yields a positive claim ------
    def test_r1a_absent_receipt_refuses_qualified_staging(self):
        staging, vsix = self._staging("r1a-absent")
        with self.assertRaises(va.ArtifactError) as ctx:
            va.verify_artifact(
                vsix_path=vsix,
                staging_dir=staging,
                **_verify_kwargs(self.fixture, None),
            )
        self.assertIn("HALT_VERIFY_MISSING_RECEIPT", str(ctx.exception))
        self.assertEqual(sorted(p.name for p in staging.iterdir()), [vsix.name])

    def test_r1a_partial_receipt_missing_required_check_refused(self):
        receipt = self._receipt(
            "r1a-partial.json",
            check_ids=tuple(
                cid
                for cid in va.CHECK_REGISTRY_IDS
                if cid != "build-tree-better-sqlite3"
            ),
        )
        staging, vsix = self._staging("r1a-partial")
        with self.assertRaises(va.ArtifactError) as ctx:
            va.verify_artifact(
                vsix_path=vsix,
                staging_dir=staging,
                **_verify_kwargs(self.fixture, receipt),
            )
        self.assertIn("HALT_VERIFY_MISSING_RECEIPT", str(ctx.exception))
        self.assertIn("build-tree-better-sqlite3", str(ctx.exception))


    # R1e — stale / foreign / contradictory / empty records are rejected ---
    def test_r1e_empty_record_is_not_a_positive_claim(self):
        receipt = self.root / "r1e-empty.json"
        receipt.write_text(
            json.dumps(
                {
                    "schema": va.CHECKS_RECEIPT_SCHEMA,
                    "schemaVersion": va.CHECKS_RECEIPT_SCHEMA_VERSION,
                    "subject": {
                        "head": self.fixture["head"],
                        "tree": self.fixture["tree"],
                    },
                    "context": {
                        "kind": va.LOCAL_WITNESS_LABEL,
                        "runId": va.LOCAL_WITNESS_LABEL,
                        "runAttempt": va.LOCAL_WITNESS_LABEL,
                    },
                    "checks": [],
                },
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify("r1e-empty", receipt)
        self.assertIn("HALT_VERIFY_RECEIPT_EMPTY", str(ctx.exception))

    def test_r1e_stale_subject_receipt_rejected(self):
        receipt = self._receipt("r1e-stale.json")
        document = json.loads(receipt.read_text(encoding="utf-8"))
        document["subject"]["head"] = "0" * 40
        receipt.write_text(json.dumps(document, indent=2) + "\n", encoding="utf-8")
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify("r1e-stale", receipt)
        self.assertIn("HALT_VERIFY_RECEIPT_SUBJECT", str(ctx.exception))

    def test_r1e_foreign_context_receipt_rejected(self):
        receipt = self._receipt(
            "r1e-foreign.json",
            local_witness=False,
            run_id="999",
            run_attempt="1",
        )
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify("r1e-foreign", receipt)
        self.assertIn("HALT_VERIFY_RECEIPT_CONTEXT", str(ctx.exception))

    def test_r1e_duplicate_check_id_rejected(self):
        receipt = self._receipt("r1e-dupe.json")
        document = json.loads(receipt.read_text(encoding="utf-8"))
        document["checks"].append(dict(document["checks"][0]))
        receipt.write_text(json.dumps(document, indent=2) + "\n", encoding="utf-8")
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify("r1e-dupe", receipt)
        self.assertIn("HALT_VERIFY_RECEIPT_DUPLICATE", str(ctx.exception))

    def test_r1e_unknown_check_id_rejected(self):
        receipt = self._receipt("r1e-unknown.json")
        document = json.loads(receipt.read_text(encoding="utf-8"))
        document["checks"].append(
            {"checkId": "static-checklist", "status": "EXECUTED_PASS", "command": "x"}
        )
        receipt.write_text(json.dumps(document, indent=2) + "\n", encoding="utf-8")
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify("r1e-unknown", receipt)
        self.assertIn("HALT_VERIFY_RECEIPT_UNKNOWN_CHECK", str(ctx.exception))

    def test_r1e_contradictory_label_rejected(self):
        receipt = self._receipt("r1e-label.json")
        document = json.loads(receipt.read_text(encoding="utf-8"))
        for entry in document["checks"]:
            if entry["checkId"] == "build-tree-better-sqlite3":
                entry["label"] = "bundled better-sqlite3 native binary presence"
        receipt.write_text(json.dumps(document, indent=2) + "\n", encoding="utf-8")
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify("r1e-label", receipt)
        self.assertIn("HALT_VERIFY_RECEIPT_CONTRADICTION", str(ctx.exception))

    def test_r1e_failed_status_rejected(self):
        receipt = self._receipt("r1e-status.json")
        document = json.loads(receipt.read_text(encoding="utf-8"))
        document["checks"][0]["status"] = "NOT_EXECUTED"
        receipt.write_text(json.dumps(document, indent=2) + "\n", encoding="utf-8")
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify("r1e-status", receipt)
        self.assertIn("HALT_VERIFY_RECEIPT_STATUS", str(ctx.exception))

    def test_record_check_refuses_unknown_and_duplicate(self):
        receipt = self.root / "unit-receipt.json"
        with self.assertRaises(va.ArtifactError) as ctx:
            va.record_check(
                receipt_path=receipt,
                check_id="not-a-check",
                command="x",
                source_head=self.fixture["head"],
                source_tree=self.fixture["tree"],
                local_witness=True,
            )
        self.assertIn("HALT_RECEIPT_UNKNOWN_CHECK", str(ctx.exception))
        _make_checks_receipt(self.fixture, receipt, check_ids=("admit",))
        with self.assertRaises(va.ArtifactError) as ctx:
            va.record_check(
                receipt_path=receipt,
                check_id="admit",
                command="x",
                source_head=self.fixture["head"],
                source_tree=self.fixture["tree"],
                local_witness=True,
            )
        self.assertIn("HALT_RECEIPT_DUPLICATE", str(ctx.exception))


class TestExecutionEvidenceLifecycle(unittest.TestCase):
    """ACT-CLINEMM-CI-05-B-C1 R1b/R1c/R1d — labels, Elm/VTK, lifecycle."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.fixture = _make_repo(self.root)

    def tearDown(self):
        self._tmp.cleanup()

    def _staging(self, name: str):
        staging = self.root / name
        staging.mkdir()
        vsix = staging / _artifact_name(self.fixture["head"])
        _write_vsix(vsix, _members(self.fixture))
        return staging, vsix

    def _receipt(self, name: str, **kwargs) -> Path:
        return _make_checks_receipt(self.fixture, self.root / name, **kwargs)

    def _verify(self, name: str, receipt, **overrides):
        staging, vsix = self._staging(name)
        kwargs = _verify_kwargs(self.fixture, receipt)
        kwargs.update(overrides)
        result = va.verify_artifact(vsix_path=vsix, staging_dir=staging, **kwargs)
        return result, json.loads(Path(result["manifest"]).read_text(encoding="utf-8"))

    def test_r1b_build_tree_native_check_is_labelled_separately(self):
        receipt = self._receipt("r1b.json")
        _, manifest = self._verify("r1b", receipt)
        executed = manifest["qualificationScope"]["executed"]
        native = [e for e in executed if e["checkId"] == "build-tree-better-sqlite3"]
        self.assertEqual(len(native), 1)
        self.assertIn("build-tree", native[0]["label"])
        self.assertIn("NOT a packaged VSIX member", native[0]["label"])
        self.assertNotIn("bundled", native[0]["label"].lower())
        # The archive-native payload is a SEPARATE, conditional inspection.
        self.assertEqual(
            manifest["platformClaim"]["claimBasis"], "STRUCTURAL_ASSET_GRAPH"
        )
        self.assertFalse(manifest["platformClaim"]["liveVerified"])

    def test_r1c_elm_pass_with_acquisition_and_vtk_absent(self):
        receipt = self.root / "r1c.json"
        for cid in va.CHECK_REGISTRY_IDS:
            acq = None
            if cid == "elm-kernels":
                acq = {
                    "mode": "seeded_local_dependency_cache",
                    "elmVersion": "0.19.2",
                    "cache": "/tmp/elm-home",
                }
            va.record_check(
                receipt_path=receipt,
                check_id=cid,
                command=f"fixture command for {cid}",
                source_head=self.fixture["head"],
                source_tree=self.fixture["tree"],
                local_witness=True,
                acquisition=acq,
            )
        _, manifest = self._verify("r1c", receipt)
        executed = manifest["qualificationScope"]["executed"]
        elm = [e for e in executed if e["checkId"] == "elm-kernels"][0]
        self.assertEqual(elm["status"], va.CHECK_STATUS_EXECUTED_PASS)
        self.assertEqual(elm["acquisition"]["mode"], "seeded_local_dependency_cache")
        not_executed = manifest["qualificationScope"]["notExecuted"]
        joined = " | ".join(not_executed)
        self.assertIn("VTK formal qualification (requires nix toolchain)", not_executed)
        self.assertNotIn("Elm kernel build and VTK", joined)
        self.assertIn("unseeded clean-host Elm kernel acquisition", joined)

    def test_r1d_local_lifecycle_never_claims_hosted_run(self):
        receipt = self._receipt("r1d-local.json")
        _, manifest = self._verify("r1d-local", receipt)
        lifecycle = manifest["qualificationScope"]["lifecycle"]
        self.assertEqual(lifecycle["context"], va.LOCAL_WITNESS_LABEL)
        for key in (
            "hostedGithubActionsRun",
            "artifactUpload",
            "downloadReadback",
            "workflowFinalConclusion",
        ):
            self.assertEqual(lifecycle[key], va.LIFECYCLE_NOT_EXECUTED, key)
        self.assertEqual(lifecycle["localSourceWitness"], va.LIFECYCLE_OBSERVED)

    def test_r1d_hosted_context_marks_future_events_pending(self):
        receipt = self._receipt(
            "r1d-hosted.json",
            local_witness=False,
            run_id="12345",
            run_attempt="2",
        )
        _, manifest = self._verify(
            "r1d-hosted",
            receipt,
            local_witness=False,
            run_id="12345",
            run_attempt="2",
            runner_os="Linux",
            runner_arch="X64",
            synthetic_hosted_context=True,
        )
        self.assertEqual(manifest["workflow"]["context"], va.HOSTED_CONTEXT_LABEL)
        lifecycle = manifest["qualificationScope"]["lifecycle"]
        self.assertEqual(lifecycle["hostedGithubActionsRun"], va.LIFECYCLE_OBSERVED)
        self.assertEqual(lifecycle["artifactUpload"], va.LIFECYCLE_PENDING_UPLOAD)
        self.assertEqual(lifecycle["downloadReadback"], va.LIFECYCLE_NOT_YET_EXECUTED)
        self.assertEqual(
            lifecycle["workflowFinalConclusion"], va.LIFECYCLE_NOT_YET_EXECUTED
        )
        self.assertEqual(
            lifecycle["hostedContextEvidence"], va.LIFECYCLE_SYNTHETIC_NOT_HOSTED
        )
        self.assertNotIn("hostedWitness", manifest["qualificationScope"])


class TestPlatformClaimCorrespondence(unittest.TestCase):
    """ACT-CLINEMM-CI-05-B-C1 R2 — bounded platform claim over ACTUAL bytes."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.fixture = _make_repo(self.root)
        self.receipt = _make_checks_receipt(
            self.fixture, self.root / "r2-receipt.json"
        )

    def tearDown(self):
        self._tmp.cleanup()

    def _verify(self, name: str, members=None, **overrides):
        staging = self.root / name
        staging.mkdir()
        vsix = staging / _artifact_name(self.fixture["head"])
        _write_vsix(vsix, _members(self.fixture) if members is None else members)
        kwargs = _verify_kwargs(self.fixture, self.receipt)
        kwargs.update(overrides)
        result = va.verify_artifact(vsix_path=vsix, staging_dir=staging, **kwargs)
        return result, json.loads(Path(result["manifest"]).read_text(encoding="utf-8"))

    def test_r2_unexpected_native_member_refused(self):
        members = _members(self.fixture)
        members["extension/dist/native/sqlite-binding.node"] = _macho_arm64()
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify("r2-unexpected", members)
        self.assertIn("HALT_VERIFY_PLATFORM_UNEXPECTED_NATIVE", str(ctx.exception))

    def test_r2_unadmitted_target_refused(self):
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify("r2-target", target="darwin-arm64")
        self.assertIn("HALT_VERIFY_TARGET_UNSUPPORTED", str(ctx.exception))

    def test_r2_missing_parser_helper_platform_refused(self):
        members = _members(self.fixture)
        dropped = "darwin-arm64/cline-parser-helper"
        members.pop(f"extension/bin/parser-helper/{dropped}")
        sums = members["extension/bin/parser-helper/SHA256SUMS.txt"].decode("utf-8")
        members["extension/bin/parser-helper/SHA256SUMS.txt"] = (
            "\n".join(line for line in sums.splitlines() if dropped not in line)
        ).encode("utf-8")
        with self.assertRaises(va.ArtifactError) as ctx:
            self._verify("r2-missing-helper", members)
        self.assertIn("HALT_VERIFY_PARSER_HELPER", str(ctx.exception))

    def test_r2_platform_selecting_payload_passes_and_records_claim(self):
        members = _members(self.fixture)
        members["extension/bin/parser-helper/darwin-arm64/cline-parser-helper"] = (
            _macho_arm64()
        )
        members["extension/bin/parser-helper/linux-amd64/cline-parser-helper"] = (
            _elf_x86_64()
        )
        lines = []
        for platform in va.PARSER_HELPER_PLATFORMS:
            payload = members[f"extension/bin/parser-helper/{platform}"]
            lines.append(f"{_sha256(payload)}  {platform}")
        members["extension/bin/parser-helper/SHA256SUMS.txt"] = (
            "\n".join(lines) + "\n"
        ).encode("utf-8")
        _, manifest = self._verify("r2-positive", members)
        claim = manifest["platformClaim"]
        self.assertEqual(claim["claim"], "universal")
        self.assertEqual(claim["claimBasis"], "STRUCTURAL_ASSET_GRAPH")
        self.assertEqual(claim["nativeMembersInspected"], 2)
        self.assertFalse(claim["liveVerified"])
        self.assertEqual(claim["hostedPlatformWitness"], va.LIFECYCLE_NOT_EXECUTED)
        classified = {m["member"]: m for m in claim["nativeMembers"]}
        arm = classified[
            "extension/bin/parser-helper/darwin-arm64/cline-parser-helper"
        ]
        self.assertEqual(
            arm["classification"], va.NATIVE_CLASS_PLATFORM_SELECTING
        )
        self.assertEqual(arm["format"], "Mach-O")
        self.assertEqual(arm["arch"], "arm64")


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

    def test_execution_evidence_is_receipt_backed(self):
        """ACT-CLINEMM-CI-05-B-C1: executed checks come from a real receipt."""
        self.assertIn("record-check", self.code)
        self.assertIn("--checks-receipt", self.code)
        self.assertIn("CHECKS_RECEIPT", self.code)
        for check_id in va.CHECK_REGISTRY_IDS:
            self.assertIn(f"--check-id {check_id}", self.code)
        # the old static checklist cannot reappear in the verifier
        helper = (SCRIPTS / "vsix_artifact.py").read_text(encoding="utf-8")
        self.assertNotIn("executed_checks or list(", helper)

    def test_referenced_helper_exists(self):
        self.assertTrue((SCRIPTS / "vsix_artifact.py").is_file())


if __name__ == "__main__":
    unittest.main()
