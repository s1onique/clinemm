#!/usr/bin/env python3
"""ACT-CLINEMM-CI-05-B — fork-owned, credential-free VSIX artifact packaging helper.

This is the ONE shared helper behind ``.github/workflows/ext-vscode-artifact.yml``
and its local exact-source witness. It exists so the manual artifact route does
not copy the inherited upstream publisher graph, does not require any secret,
and cannot present an unverified archive as a deliverable.

Subcommands
-----------

``admit``
    Fail-closed admission of the workflow context: ``workflow_dispatch`` only,
    repository ``s1onique/clinemm`` only, ref ``refs/heads/main`` only, plus the
    checkout's actual ``git rev-parse HEAD``/``HEAD^{tree}`` and a clean
    tracked/index state. Nothing is built unless admission passes.

``provenance``
    Writes ``apps/vscode/build-provenance.json`` through the INCUMBENT build
    identity authority (``scripts/build_dogfood_vsix_lib.py:
    write_build_provenance``), binding source HEAD/tree, the source package
    manifest, the compiled bundle hash and the UTC build instant. The runtime
    reads this file at activation (``src/sdk/automatic-incident-build-identity.ts``).

``package``
    Runs the lockfile-pinned ``vsce package`` after the canonical source-delivery
    gate (``bun run vscode:prepublish``) has already produced the bundle. The
    ``vscode:prepublish`` hook is neutralized on the ephemeral checkout with the
    INCUMBENT stage-only helper (``disable_vscode_prepublish_hook``) so the gate
    runs exactly once; that one-field stage mutation is recorded and asserted by
    ``verify``. Refuses to overwrite an existing output file.

``verify``
    Validates the ACTUAL VSIX bytes (ZIP integrity, member list, exactly one
    manifest, fork identity, required payload, embedded build identity bound to
    the checked-out source) and writes the source/byte manifest plus a
    ``SHA256SUMS`` file into a clean staging directory.

``check``
    Operator-side readback: re-derives the digests of the downloaded staging
    files and compares them with the manifest and ``SHA256SUMS``.

All validation is over real archive evidence. A successful ``vsce package``
command alone is never treated as evidence that the bytes are correct.
"""

from __future__ import annotations

import argparse
import copy
import hashlib
import json
import platform
import re
import struct
import subprocess
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterable, Optional

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
	sys.path.insert(0, str(HERE))

# INCUMBENT packaging / identity authority (reused, never re-implemented).
import build_dogfood_vsix_lib as incumbent  # noqa: E402


class ArtifactError(RuntimeError):
	"""Raised for any admission, packaging or verification failure."""


# =============================================================================
# Admitted context
# =============================================================================

ADMITTED_REPOSITORY = "s1onique/clinemm"
ADMITTED_EVENT = "workflow_dispatch"
ADMITTED_REF = "refs/heads/main"

ADMITTED_PUBLISHER = "s1onique"
ADMITTED_NAME = "clinemm"
ADMITTED_EXTENSION_ID = f"{ADMITTED_PUBLISHER}.{ADMITTED_NAME}"
ADMITTED_MAIN = "./dist/extension.js"

#: The existing fork VSIX is target-neutral: every parser-helper platform binary
#: is tracked and packaged, and no platform-specific native addon is packaged.
#: No ``--target`` is passed to vsce.
TARGET = "universal"
BUILD_PROFILE = "production"

LOCAL_WITNESS_LABEL = "LOCAL_SOURCE_WITNESS"
MANIFEST_SCHEMA = "clinemm.vsix-artifact-manifest"
#: 2 — qualificationScope.executed is now receipt-backed (objects with a
#: checkId/status/command), qualificationScope.hostedWitness is replaced by an
#: explicit lifecycle block, and a bounded platformClaim is recorded.
MANIFEST_SCHEMA_VERSION = 2

VSIX_MANIFEST_MEMBER = "extension.vsixmanifest"
PACKAGE_JSON_MEMBER = "extension/package.json"
PROVENANCE_MEMBER = "extension/build-provenance.json"
ENTRY_MEMBER = "extension/dist/extension.js"
WEBVIEW_PREFIX = "extension/webview-ui/build/assets/"
WEBVIEW_INDEX_MEMBER = "extension/webview-ui/build/index.html"
STAGE_MUTATION_SCRIPT = "vscode:prepublish"

PARSER_HELPER_PLATFORMS = (
	"darwin-amd64/cline-parser-helper",
	"darwin-arm64/cline-parser-helper",
	"linux-amd64/cline-parser-helper",
	"linux-arm64/cline-parser-helper",
	"win32-x64/cline-parser-helper.exe",
)

_SHA256_RE = re.compile(r"\A[0-9a-f]{64}\Z")
_GIT_SHA_RE = re.compile(r"\A[0-9a-f]{40}\Z")
_DATE_RE = re.compile(r"\A\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z\Z")


# =============================================================================
# Small utilities
# =============================================================================


def sha256_file(path: Path) -> str:
	"""SHA-256 of a file's bytes (INCUMBENT implementation)."""
	return incumbent.compute_sha256(path)


def sha256_bytes(data: bytes) -> str:
	return hashlib.sha256(data).hexdigest()


def _utc_now() -> str:
	return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _run_git(args: "list[str]", cwd: Path) -> str:
	completed = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True)
	if completed.returncode != 0:
		raise ArtifactError(
			f"git {' '.join(args)} failed ({completed.returncode}): "
			f"{completed.stderr.strip() or completed.stdout.strip()}"
		)
	return completed.stdout


def _probe_version(argv: "list[str]", cwd: Optional[Path] = None) -> str:
	try:
		completed = subprocess.run(argv, cwd=cwd, capture_output=True, text=True)
	except OSError:
		return "unavailable"
	if completed.returncode != 0:
		return "unavailable"
	lines = (completed.stdout or "").strip().splitlines()
	return lines[0].strip() if lines else "unavailable"


def _probe_package_version(package_json: Path) -> str:
	try:
		data = json.loads(package_json.read_text(encoding="utf-8"))
	except (OSError, json.JSONDecodeError):
		return "unavailable"
	version = data.get("version")
	return version if isinstance(version, str) and version else "unavailable"


def collect_toolchain(apps_vscode: Path) -> dict:
	"""Observed toolchain identity (never inferred from a file name)."""
	vsce_binary = apps_vscode / "node_modules" / ".bin" / "vsce"
	vsce_package = apps_vscode / "node_modules" / "@vscode" / "vsce" / "package.json"
	return {
		"bun": _probe_version(["bun", "--version"]),
		"node": _probe_version(["node", "--version"]),
		"python": platform.python_version(),
		"vsce": _probe_package_version(vsce_package),
		"vsceBinaryPresent": vsce_binary.exists(),
	}


# =============================================================================
# admit
# =============================================================================


def admit_context(
	*,
	event_name: str,
	repository: str,
	ref: str,
	repo_root: Path,
	requires_clean: bool = True,
) -> dict:
	"""Fail-closed admission of workflow context and checkout identity."""
	if event_name != ADMITTED_EVENT:
		raise ArtifactError(
			"HALT_ADMIT_EVENT: this workflow is manual-only "
			f"(workflow_dispatch); got event '{event_name}'."
		)
	if repository != ADMITTED_REPOSITORY:
		raise ArtifactError(
			f"HALT_ADMIT_REPOSITORY: admitted repository is '{ADMITTED_REPOSITORY}'; "
			f"got '{repository}'."
		)
	if ref != ADMITTED_REF:
		raise ArtifactError(
			f"HALT_ADMIT_REF: admitted ref is '{ADMITTED_REF}'; got '{ref}'."
		)

	head = _run_git(["rev-parse", "HEAD"], repo_root).strip()
	tree = _run_git(["rev-parse", "HEAD^{tree}"], repo_root).strip()
	if not _GIT_SHA_RE.match(head) or not _GIT_SHA_RE.match(tree):
		raise ArtifactError(
			f"HALT_ADMIT_SOURCE: unexpected git identity head='{head}' tree='{tree}'."
		)
	status = _run_git(["status", "--porcelain"], repo_root)
	if requires_clean and status.strip():
		raise ArtifactError(
			"HALT_ADMIT_DIRTY: the checkout is not clean at admission: "
			f"{status.strip().splitlines()[:5]}"
		)

	package_json_path = repo_root / "apps" / "vscode" / "package.json"
	try:
		manifest = json.loads(package_json_path.read_text(encoding="utf-8"))
	except (OSError, json.JSONDecodeError) as exc:
		raise ArtifactError(f"HALT_ADMIT_MANIFEST: cannot read {package_json_path}: {exc}")
	if manifest.get("publisher") != ADMITTED_PUBLISHER or manifest.get("name") != ADMITTED_NAME:
		raise ArtifactError(
			"HALT_ADMIT_IDENTITY: source manifest identity is "
			f"{manifest.get('publisher')}.{manifest.get('name')}, expected "
			f"{ADMITTED_EXTENSION_ID}."
		)
	version = manifest.get("version")
	if not isinstance(version, str) or not version:
		raise ArtifactError("HALT_ADMIT_VERSION: source manifest carries no version.")

	return {
		"event": event_name,
		"repository": repository,
		"ref": ref,
		"sourceHead": head,
		"sourceTree": tree,
		"shortSha": head[:9],
		"publisher": ADMITTED_PUBLISHER,
		"name": ADMITTED_NAME,
		"extensionId": ADMITTED_EXTENSION_ID,
		"version": version,
	}


def admit_from_github_context(repo_root: Path, github_output: Optional[Path] = None) -> dict:
	"""Read the GitHub Actions context from the environment and admit it."""
	import os

	admitted = admit_context(
		event_name=os.environ.get("GITHUB_EVENT_NAME", ""),
		repository=os.environ.get("GITHUB_REPOSITORY", ""),
		ref=os.environ.get("GITHUB_REF", ""),
		repo_root=repo_root,
	)
	declared_sha = os.environ.get("GITHUB_SHA", "").strip()
	if declared_sha and declared_sha != admitted["sourceHead"]:
		raise ArtifactError(
			"HALT_ADMIT_SELECTED_SHA: checkout HEAD "
			f"{admitted['sourceHead']} does not equal the selected github.sha "
			f"{declared_sha}."
		)
	if github_output is not None:
		lines = {
			"source_head": admitted["sourceHead"],
			"source_tree": admitted["sourceTree"],
			"short_sha": admitted["shortSha"],
			"version": admitted["version"],
		}
		with github_output.open("a", encoding="utf-8") as handle:
			for key, value in lines.items():
				handle.write(f"{key}={value}\n")
	return admitted


# =============================================================================
# provenance
# =============================================================================


def write_artifact_provenance(
	*,
	repo_root: Path,
	apps_vscode: Path,
	source_head: str,
	source_tree: str,
	build_started_at: str,
) -> dict:
	"""Write the EXISTING runtime build-identity artifact for this build."""
	actual_head = _run_git(["rev-parse", "HEAD"], repo_root).strip()
	actual_tree = _run_git(["rev-parse", "HEAD^{tree}"], repo_root).strip()
	if actual_head != source_head or actual_tree != source_tree:
		raise ArtifactError(
			"HALT_PROVENANCE_SOURCE_MISMATCH: checkout identity "
			f"({actual_head}, {actual_tree}) differs from the admitted identity "
			f"({source_head}, {source_tree})."
		)
	if not _DATE_RE.match(build_started_at):
		raise ArtifactError(
			"HALT_PROVENANCE_TIMESTAMP: build start instant "
			f"'{build_started_at}' is not a UTC second-precision timestamp."
		)

	source_package = apps_vscode / "package.json"
	package_bytes = source_package.read_bytes()
	bundle = apps_vscode / "dist" / "extension.js"
	if not bundle.is_file():
		raise ArtifactError(
			"HALT_PROVENANCE_NO_BUNDLE: compiled extension bundle missing at "
			f"{bundle} — the canonical source-delivery gate has not run."
		)
	try:
		version = json.loads(package_bytes.decode("utf-8")).get("version")
	except (UnicodeDecodeError, json.JSONDecodeError) as exc:
		raise ArtifactError(f"HALT_PROVENANCE_MANIFEST: {exc}")

	written = incumbent.write_build_provenance(
		apps_vscode,
		source_head=source_head,
		extension_version=str(version),
		source_package_path="apps/vscode/package.json",
		source_package_sha256=sha256_bytes(package_bytes),
		source_package_bytes=len(package_bytes),
		bundled_extension_sha256=sha256_file(bundle),
		source_tree=source_tree,
		build_started_at=build_started_at,
		# Formal (VTK/nix) qualification is NOT run on this route and is
		# recorded as ABSENT by the incumbent writer — never promoted.
		vtk_qualification=None,
	)
	return {
		"path": str(written),
		"sha256": sha256_file(written),
		"bundledExtensionSha256": sha256_file(bundle),
	}


# =============================================================================
# package
# =============================================================================


def package_vsix(
	*,
	apps_vscode: Path,
	out: Path,
	run_visible=None,
) -> dict:
	"""Package the VSIX with the lockfile-pinned vsce.

	The canonical source-delivery gate (``bun run vscode:prepublish``) must
	already have run on this exact tree. ``vsce package`` invokes
	``vscode:prepublish`` again by default; the INCUMBENT stage-only helper
	neutralizes that hook so the gate runs exactly once across the mutation
	boundary introduced by the build-identity artifact. The neutralization is a
	one-field difference between the source manifest and the packaged manifest
	and ``verify`` asserts exactly that difference.

	The compiled Elm policy kernels are gitignored build artifacts. The
	INCUMBENT ``stage_elm_kernel_runtime_asset`` stages each kernel's built
	bytes, its ``.sha256`` sidecar and (for task-work-ledger) its
	generated-artifact provenance into the package-owned, non-gitignored
	``runtime-assets/`` directory, exactly as the canonical dogfood builder
	does immediately before ``vsce package``.
	"""
	if out.exists():
		raise ArtifactError(
			"HALT_PACKAGE_PREEXISTING_OUTPUT: refusing to overwrite existing "
			f"artifact {out} (no implicit reuse of an old artifact)."
		)
	out.parent.mkdir(parents=True, exist_ok=True)
	hooks_before = _read_script(apps_vscode / "package.json", STAGE_MUTATION_SCRIPT)
	incumbent.disable_vscode_prepublish_hook(apps_vscode / "package.json")
	try:
		incumbent.stage_elm_kernel_runtime_asset(apps_vscode)
	except incumbent.BuildError as exc:
		raise ArtifactError(f"HALT_PACKAGE_ELM_KERNEL_STAGING: {exc}")
	incumbent.vsce_package(apps_vscode, out, run_visible=run_visible)
	if not out.is_file() or out.stat().st_size <= 0:
		raise ArtifactError(
			f"HALT_PACKAGE_EMPTY_OUTPUT: vsce did not produce a non-empty {out}."
		)
	return {
		"output": str(out),
		"bytes": out.stat().st_size,
		"previousPrepublishValue": hooks_before,
	}


def _read_script(package_json: Path, script: str) -> str:
	try:
		data = json.loads(package_json.read_text(encoding="utf-8"))
	except (OSError, json.JSONDecodeError):
		return ""
	scripts = data.get("scripts") or {}
	value = scripts.get(script)
	return value if isinstance(value, str) else ""


# =============================================================================
# verify — archive inspection
# =============================================================================

#: Paths that must never appear in a shipped VSIX. Calibrated against the
#: actual `.vscodeignore` allowlist and the existing published layout; the
#: legitimate `extension/dist/**/node_modules/**` re-includes are NOT matched.
_FORBIDDEN_PATTERNS = (
	re.compile(r"(?:^|/)\.git(?:/|$)"),
	re.compile(r"(?:^|/)\.env(?:\.|$)"),
	re.compile(r"(?:^|/)\.factory(?:/|$)"),
	re.compile(r"(?:^|/)\.github(?:/|$)"),
	re.compile(r"(?:^|/)\.clinerules(?:/|$)"),
	re.compile(r"(?:^|/)__pycache__(?:/|$)"),
	re.compile(r"(?:^|/)\.npmrc$"),
	re.compile(r"(?:^|/)\.netrc$"),
	re.compile(r"(?:^|/)id_rsa(?:\.|$)"),
	re.compile(r"\.(?:pem|key|p12|pfx)$"),
)

_FORBIDDEN_PREFIXES = (
	"extension/src/",
	"extension/scripts/",
	"extension/proto/",
	"extension/tests/",
	"extension/testing-platform/",
	"extension/out/",
	"extension/standalone/",
	"extension/.github/",
	"extension/.factory/",
	"extension/webview-ui/src/",
	"extension/webview-ui/public/",
)

_VSIX_IDENTITY_RE = re.compile(r"<Identity\b([^>]*?)/?>", re.IGNORECASE)
_XML_ATTR_RE = re.compile(r'(\w+)="([^"]*)"')


def _xml_identity_attrs(manifest_text: str) -> dict:
	match = _VSIX_IDENTITY_RE.search(manifest_text)
	if not match:
		raise ArtifactError("HALT_VERIFY_MANIFEST: VSIX manifest carries no <Identity>.")
	return dict(_XML_ATTR_RE.findall(match.group(1)))


def inspect_vsix(vsix_path: Path) -> dict:
	"""Validate archive integrity and member-list hygiene; return member data."""
	if not vsix_path.is_file():
		raise ArtifactError(f"HALT_VERIFY_MISSING_PACKAGE: {vsix_path} does not exist.")
	if vsix_path.stat().st_size <= 0:
		raise ArtifactError(f"HALT_VERIFY_EMPTY_PACKAGE: {vsix_path} is empty.")

	try:
		with zipfile.ZipFile(vsix_path) as archive:
			bad = archive.testzip()
			if bad is not None:
				raise ArtifactError(
					f"HALT_VERIFY_ZIP_CRC: corrupt member '{bad}' in {vsix_path}."
				)
			infos = archive.infolist()
			names = [info.filename for info in infos]
			if len(names) != len(set(names)):
				dupes = sorted({n for n in names if names.count(n) > 1})
				raise ArtifactError(
					"HALT_VERIFY_DUPLICATE_MEMBER: duplicate ZIP members: "
					f"{dupes[:10]}"
				)
			lowered = [n.lower() for n in names]
			if len(lowered) != len(set(lowered)):
				dupes = sorted(
					{n for n in names if lowered.count(n.lower()) > 1}
				)
				raise ArtifactError(
					"HALT_VERIFY_AMBIGUOUS_MEMBER: case-ambiguous ZIP members: "
					f"{dupes[:10]}"
				)

			for name in names:
				if name.startswith("/") or "\\" in name or name.startswith("./"):
					raise ArtifactError(
						f"HALT_VERIFY_UNSAFE_PATH: unsafe archive path '{name}'."
					)
				segments = name.split("/")
				if any(segment in ("", ".", "..") for segment in segments[:-1]):
					raise ArtifactError(
						f"HALT_VERIFY_UNSAFE_PATH: unsafe archive path '{name}'."
					)

			manifest_names = [n for n in names if n == VSIX_MANIFEST_MEMBER]
			if len(manifest_names) != 1:
				raise ArtifactError(
					"HALT_VERIFY_MANIFEST: expected exactly one "
					f"'{VSIX_MANIFEST_MEMBER}', found {len(manifest_names)}."
				)
			package_names = [n for n in names if n == PACKAGE_JSON_MEMBER]
			if len(package_names) != 1:
				raise ArtifactError(
					"HALT_VERIFY_MANIFEST: expected exactly one "
					f"'{PACKAGE_JSON_MEMBER}', found {len(package_names)}."
				)

			for name in names:
				for pattern in _FORBIDDEN_PATTERNS:
					if pattern.search(name):
						raise ArtifactError(
							f"HALT_VERIFY_FORBIDDEN_PATH: '{name}' matches "
							f"{pattern.pattern}."
						)
				for prefix in _FORBIDDEN_PREFIXES:
					if name.startswith(prefix):
						raise ArtifactError(
							f"HALT_VERIFY_FORBIDDEN_PATH: '{name}' is under "
							f"'{prefix}'."
						)

			return {
				"names": names,
				"memberCount": len(names),
				"compressedBytes": sum(info.compress_size for info in infos),
				"uncompressedBytes": sum(info.file_size for info in infos),
			}
	except zipfile.BadZipFile as exc:
		raise ArtifactError(f"HALT_VERIFY_ZIP_CORRUPT: {vsix_path}: {exc}")


def _read_member(vsix_path: Path, member: str) -> bytes:
	try:
		with zipfile.ZipFile(vsix_path) as archive:
			return archive.read(member)
	except (OSError, zipfile.BadZipFile, KeyError) as exc:
		raise ArtifactError(f"HALT_VERIFY_MEMBER: cannot read '{member}': {exc}")


def _git_blob_bytes(repo_root: Path, revision: str, rel_path: str) -> bytes:
	completed = subprocess.run(
		["git", "show", f"{revision}:{rel_path}"],
		cwd=repo_root,
		capture_output=True,
	)
	if completed.returncode != 0:
		raise ArtifactError(
			f"HALT_VERIFY_SOURCE_BLOB: git show {revision}:{rel_path} failed: "
			f"{completed.stderr.decode('utf-8', 'replace').strip()}"
		)
	return completed.stdout


def _diff_paths(left, right, prefix: str = "") -> "list[str]":
	"""Deep structural difference paths between two parsed JSON documents."""
	if isinstance(left, dict) and isinstance(right, dict):
		paths: "list[str]" = []
		for key in sorted(set(left) | set(right)):
			child = f"{prefix}/{key}"
			if key not in left or key not in right:
				paths.append(child)
			else:
				paths.extend(_diff_paths(left[key], right[key], child))
		return paths
	if isinstance(left, list) and isinstance(right, list):
		if len(left) != len(right):
			return [f"{prefix}[len]"]
		paths = []
		for index, (l_item, r_item) in enumerate(zip(left, right)):
			paths.extend(_diff_paths(l_item, r_item, f"{prefix}[{index}]"))
		return paths
	if left != right:
		return [prefix or "<root>"]
	return []


def _verify_packaged_manifest(packaged: dict, source: dict, version: str) -> dict:
	"""Assert the packaged manifest equals the source manifest with ONE stage mutation."""
	for field, expected in (
		("publisher", ADMITTED_PUBLISHER),
		("name", ADMITTED_NAME),
	):
		if packaged.get(field) != expected:
			raise ArtifactError(
				f"HALT_VERIFY_IDENTITY: packaged manifest {field}="
				f"{packaged.get(field)!r}, expected {expected!r}."
			)
	if packaged.get("version") != version:
		raise ArtifactError(
			"HALT_VERIFY_VERSION: packaged version {packaged.get('version')!r} "
			f"!= source version {version!r}."
		)
	if packaged.get("main") != ADMITTED_MAIN:
		raise ArtifactError(
			f"HALT_VERIFY_IDENTITY: packaged main={packaged.get('main')!r}, "
			f"expected {ADMITTED_MAIN!r}."
		)
	if packaged.get("engines") != source.get("engines"):
		raise ArtifactError(
			"HALT_VERIFY_ENGINES: packaged engines "
			f"{packaged.get('engines')!r} != source {source.get('engines')!r}."
		)

	normalized = copy.deepcopy(packaged)
	scripts = normalized.get("scripts")
	source_scripts = source.get("scripts")
	mutation = {
		"script": STAGE_MUTATION_SCRIPT,
		"sourceValue": None,
		"packagedValue": None,
	}
	if isinstance(scripts, dict) and isinstance(source_scripts, dict):
		mutation["sourceValue"] = source_scripts.get(STAGE_MUTATION_SCRIPT)
		mutation["packagedValue"] = scripts.get(STAGE_MUTATION_SCRIPT)
		if mutation["packagedValue"] == "true" and mutation["sourceValue"] not in (
			None,
			"",
			"true",
		):
			scripts[STAGE_MUTATION_SCRIPT] = source_scripts[STAGE_MUTATION_SCRIPT]
		elif mutation["packagedValue"] != mutation["sourceValue"]:
			raise ArtifactError(
				"HALT_VERIFY_MANIFEST_MISMATCH: unexpected "
				f"{STAGE_MUTATION_SCRIPT} packaged value "
				f"{mutation['packagedValue']!r} (source {mutation['sourceValue']!r})."
			)

	diff = _diff_paths(normalized, source)
	if diff:
		raise ArtifactError(
			"HALT_VERIFY_MANIFEST_MISMATCH: packaged manifest differs from "
			f"source manifest at: {diff[:12]}"
		)
	return mutation


def _verify_parser_helper_payload(vsix_path: Path) -> "list[str]":
	"""Every tracked parser-helper platform binary must be present and match
	its own shipped ``SHA256SUMS.txt``."""
	base = "extension/bin/parser-helper"
	sums_text = _read_member(vsix_path, f"{base}/SHA256SUMS.txt").decode(
		"utf-8", errors="replace"
	)
	recorded = {}
	for line in sums_text.splitlines():
		stripped = line.strip()
		if not stripped:
			continue
		parts = stripped.split()
		if len(parts) != 2 or not _SHA256_RE.match(parts[0]):
			raise ArtifactError(
				f"HALT_VERIFY_PARSER_HELPER: malformed SHA256SUMS line {stripped!r}."
			)
		recorded[parts[1]] = parts[0]
	verified = []
	for platform in PARSER_HELPER_PLATFORMS:
		if platform not in recorded:
			raise ArtifactError(
				"HALT_VERIFY_PARSER_HELPER: SHA256SUMS.txt does not record "
				f"{platform}."
			)
		payload = _read_member(vsix_path, f"{base}/{platform}")
		actual = sha256_bytes(payload)
		if actual != recorded[platform]:
			raise ArtifactError(
				f"HALT_VERIFY_PARSER_HELPER: {platform} digest {actual} != "
				f"recorded {recorded[platform]}."
			)
		verified.append(platform)
	return verified


def _verify_embedded_identity(
	provenance: dict,
	*,
	source_head: str,
	source_tree: str,
	version: str,
	source_package_bytes: bytes,
	bundle_member_bytes: bytes,
	bundle_worktree_bytes: bytes,
) -> None:
	expected_scopes = {
		incumbent.VTK_SOURCE_QUALIFICATION_SCOPE: "ABSENT",
		incumbent.VSIX_ARTIFACT_IDENTITY_SCOPE: "BOUND_BY_BUILD_RECEIPT",
		incumbent.LIVE_RUNTIME_QUALIFICATION_SCOPE: "NOT_CLAIMED",
	}
	if provenance.get("schemaVersion") != 1:
		raise ArtifactError(
			"HALT_VERIFY_PROVENANCE: schemaVersion "
			f"{provenance.get('schemaVersion')!r} != 1."
		)
	if provenance.get("sourceHead") != source_head:
		raise ArtifactError(
			"HALT_VERIFY_BUILD_IDENTITY: embedded sourceHead "
			f"{provenance.get('sourceHead')!r} != source HEAD {source_head!r}."
		)
	if provenance.get("sourceTree") != source_tree:
		raise ArtifactError(
			"HALT_VERIFY_BUILD_IDENTITY: embedded sourceTree "
			f"{provenance.get('sourceTree')!r} != source TREE {source_tree!r}."
		)
	if provenance.get("extensionVersion") != version:
		raise ArtifactError(
			"HALT_VERIFY_BUILD_IDENTITY: embedded extensionVersion "
			f"{provenance.get('extensionVersion')!r} != {version!r}."
		)
	if provenance.get("sourcePackageSha256") != sha256_bytes(source_package_bytes):
		raise ArtifactError(
			"HALT_VERIFY_BUILD_IDENTITY: embedded sourcePackageSha256 does not "
			"match the checked-out source package.json."
		)
	if provenance.get("sourcePackageBytes") != len(source_package_bytes):
		raise ArtifactError(
			"HALT_VERIFY_BUILD_IDENTITY: embedded sourcePackageBytes "
			f"{provenance.get('sourcePackageBytes')!r} != "
			f"{len(source_package_bytes)}."
		)
	expected_bundle = sha256_bytes(bundle_member_bytes)
	if provenance.get("bundledExtensionSha256") != expected_bundle:
		raise ArtifactError(
			"HALT_VERIFY_BUILD_IDENTITY: embedded bundledExtensionSha256 "
			"does not match the packaged extension bundle."
		)
	if sha256_bytes(bundle_worktree_bytes) != expected_bundle:
		raise ArtifactError(
			"HALT_VERIFY_BUILD_IDENTITY: packaged extension bundle does not "
			"match the freshly built working-tree bundle."
		)
	if provenance.get("sourceQualification") != "SOURCE_QUALIFIED":
		raise ArtifactError(
			"HALT_VERIFY_PROVENANCE: sourceQualification "
			f"{provenance.get('sourceQualification')!r} != 'SOURCE_QUALIFIED'."
		)
	if (
		provenance.get("sourceQualificationGate")
		!= incumbent.CANONICAL_SOURCE_DELIVERY_GATE
	):
		raise ArtifactError(
			"HALT_VERIFY_PROVENANCE: sourceQualificationGate "
			f"{provenance.get('sourceQualificationGate')!r} != "
			f"{incumbent.CANONICAL_SOURCE_DELIVERY_GATE!r}."
		)
	if provenance.get("sourceQualificationChecks") != list(
		incumbent.CANONICAL_SOURCE_DELIVERY_CHECKS
	):
		raise ArtifactError(
			"HALT_VERIFY_PROVENANCE: sourceQualificationChecks do not match "
			"the canonical source-delivery gate."
		)
	if provenance.get("qualificationScopes") != expected_scopes:
		raise ArtifactError(
			"HALT_VERIFY_PROVENANCE: qualificationScopes "
			f"{provenance.get('qualificationScopes')!r} != {expected_scopes!r}."
		)
	built_at = provenance.get("buildStartedAt")
	if not isinstance(built_at, str) or not _DATE_RE.match(built_at):
		raise ArtifactError(
			"HALT_VERIFY_PROVENANCE: buildStartedAt {built_at!r} is not a UTC "
			"second-precision timestamp."
		)


# =============================================================================
# verify — required payload and staging
# =============================================================================

#: Packaging-critical members required in every shipped VSIX (in addition to
#: the incumbent entry/webview/Elm-kernel assertions).
_REQUIRED_MEMBERS = (
	VSIX_MANIFEST_MEMBER,
	PACKAGE_JSON_MEMBER,
	PROVENANCE_MEMBER,
	ENTRY_MEMBER,
	WEBVIEW_INDEX_MEMBER,
	"extension/assets/icons/icon.png",
	"extension/LICENSE.txt",
	"extension/readme.md",
	"extension/bin/parser-helper/SHA256SUMS.txt",
)

CHECKSUM_FILENAME = "SHA256SUMS"
QUALIFICATION_SCOPE_CLASS = "MANUAL_ARTIFACT_NOT_RELEASE_QUALIFIED"

#: Execution-evidence receipt.  ACT-CLINEMM-CI-05-B-C1: a manifest may report a
#: check as EXECUTED_PASS only when an actual successful command/assertion
#: recorded that fact in this receipt, bound to the admitted source head/tree
#: and to the current run/attempt (or the local witness identity).  The previous
#: static ``DEFAULT_EXECUTED_CHECKS`` fallback is gone: a caller-supplied label
#: list — or an empty list — can no longer become a positive claim.
CHECKS_RECEIPT_SCHEMA = "clinemm.vsix-artifact-checks-receipt"
CHECKS_RECEIPT_SCHEMA_VERSION = 1
HOSTED_CONTEXT_LABEL = "HOSTED_GITHUB_ACTIONS"

#: Closed registry: (checkId, label, scope).  Unknown IDs are rejected; a
#: required ID with no EXECUTED_PASS receipt refuses qualified manifest
#: emission.  Labels never assert a packaged-content fact that the check does
#: not actually inspect.
CHECK_REGISTRY = (
	("admit", "admit:workflow_dispatch/repository/ref/clean-checkout", "workflow"),
	("install", "bun install --frozen-lockfile", "workspace"),
	("build-sdk", "bun run build:sdk", "workspace"),
	(
		"build-tree-better-sqlite3",
		"build-tree better-sqlite3 native binary presence "
		"(apps/vscode/node_modules/better-sqlite3/build/Release/better_sqlite3.node) "
		"— build-tree assertion, NOT a packaged VSIX member",
		"workspace",
	),
	(
		"prepublish",
		"apps/vscode: bun run vscode:prepublish (canonical source-delivery gate)",
		"source-delivery",
	),
	("elm-kernels", "Elm policy kernel build/admission (pinned Elm 0.19.2)", "build"),
	(
		"provenance",
		"write runtime build identity (apps/vscode/build-provenance.json)",
		"build",
	),
	("package", "vsce package --no-dependencies (lockfile-pinned vsce)", "package"),
)
CHECK_REGISTRY_IDS = tuple(entry[0] for entry in CHECK_REGISTRY)
CHECK_LABELS = {entry[0]: entry[1] for entry in CHECK_REGISTRY}
CHECK_SCOPES = {entry[0]: entry[2] for entry in CHECK_REGISTRY}
REQUIRED_CHECK_IDS = CHECK_REGISTRY_IDS
CHECK_STATUS_EXECUTED_PASS = "EXECUTED_PASS"

#: Lifecycle states.  A manifest emitted at build/verify time can only speak
#: for events that have already happened.  Upload, download/readback and the
#: workflow's final conclusion are FUTURE events and are reported as pending,
#: never claimed.
LIFECYCLE_NOT_EXECUTED = "NOT_EXECUTED"
LIFECYCLE_OBSERVED = "OBSERVED_TO_MANIFEST_EMISSION"
LIFECYCLE_PENDING_UPLOAD = "PENDING_AFTER_MANIFEST_EMISSION"
LIFECYCLE_NOT_YET_EXECUTED = "NOT_YET_EXECUTED"
LIFECYCLE_SYNTHETIC_NOT_HOSTED = "SYNTHETIC_CONTEXT_NOT_A_HOSTED_RUN"

NOT_EXECUTED_SUITES = (
	"ext-vscode-test.yml reusable qualification suite (unit/extension-host/coverage)",
	"E2E workflows (ext-vscode-e2e / composer flows)",
	"VTK formal qualification (requires nix toolchain)",
	"bun run ci:check-all",
	"coverage/qlty publishing",
	"hosted GitHub Actions run, artifact upload and download",
	"VSIX installation and live runtime launch",
)

#: Signed-integer / big-endian magic tables for compiled-native classification.
_MACHO_CPU_TYPES = {
	0x01000007: "x86_64",
	0x0100000C: "arm64",
	0x00000007: "x86",
	0x0000000C: "arm",
	0x0200000C: "arm64_32",
}
_ELF_MACHINES = {0x3E: "x86_64", 0xB7: "aarch64", 0x03: "x86", 0x28: "arm"}
_PE_MACHINES = {0x8664: "x64", 0x014C: "x86", 0xAA64: "arm64"}

PARSER_HELPER_MEMBER_PREFIX = "extension/bin/parser-helper/"
#: Compiled-native member classes used by the platform-claim inspection.
NATIVE_CLASS_PLATFORM_SELECTING = "PLATFORM_SELECTING_RUNTIME_ASSET"
NATIVE_CLASS_TRACKED_BUILD_TOOL = "TRACKED_BUILD_TOOL_ASSET_NOT_RUNTIME_REQUIRED"
#: A tracked build-time tool asset that is packaged because it is tracked in
#: source but is NOT required at runtime (the pinned Elm compiler).  Restricted
#: to this exact shape so an accidental runtime native dependency cannot hide
#: behind the classification.
_TRACKED_BUILD_TOOL_ASSET_RE = re.compile(r"^extension/elm/[^/]+/vendor/elm$")
#: The admitted packaging target.  ``universal`` is a structural claim about
#: the runtime payload, conditional on the platform inspection below.
ADMITTED_TARGETS = (TARGET,)


# ---------------------------------------------------------------------------
# execution-evidence receipt (authority for qualificationScope.executed)
# ---------------------------------------------------------------------------


def _expected_context_kind(local_witness: bool) -> str:
	return LOCAL_WITNESS_LABEL if local_witness else HOSTED_CONTEXT_LABEL


def record_check(
	*,
	receipt_path: Path,
	check_id: str,
	command: str,
	source_head: str,
	source_tree: str,
	local_witness: bool,
	run_id: str = LOCAL_WITNESS_LABEL,
	run_attempt: str = LOCAL_WITNESS_LABEL,
	acquisition: Optional[dict] = None,
) -> dict:
	"""Record ONE EXECUTED_PASS check after a real successful command.

	The caller invokes this only after the command/assertion itself returned
	success.  The receipt is bound to the admitted source head/tree and to the
	current run/attempt (or the local witness identity): a pre-existing receipt
	with a different subject/context is refused, so a stale or foreign receipt
	is never inherited.  Recording the same check ID twice is refused.
	"""
	if check_id not in CHECK_LABELS:
		raise ArtifactError(
			f"HALT_RECEIPT_UNKNOWN_CHECK: '{check_id}' is not in the closed "
			f"check registry {list(CHECK_REGISTRY_IDS)}."
		)
	if not command.strip():
		raise ArtifactError(
			"HALT_RECEIPT_COMMAND: a check receipt requires the actual command text."
		)
	context = {
		"kind": _expected_context_kind(local_witness),
		"runId": LOCAL_WITNESS_LABEL if local_witness else str(run_id),
		"runAttempt": LOCAL_WITNESS_LABEL if local_witness else str(run_attempt),
	}
	if receipt_path.exists():
		try:
			document = json.loads(receipt_path.read_text(encoding="utf-8"))
		except (OSError, json.JSONDecodeError) as exc:
			raise ArtifactError(f"HALT_RECEIPT_CORRUPT: {receipt_path}: {exc}")
		if (
			document.get("schema") != CHECKS_RECEIPT_SCHEMA
			or document.get("schemaVersion") != CHECKS_RECEIPT_SCHEMA_VERSION
		):
			raise ArtifactError("HALT_RECEIPT_SCHEMA: unexpected checks-receipt schema.")
		subject = document.get("subject") or {}
		if subject.get("head") != source_head or subject.get("tree") != source_tree:
			raise ArtifactError(
				"HALT_RECEIPT_SUBJECT: receipt is bound to "
				f"({subject.get('head')}, {subject.get('tree')}) != admitted "
				f"({source_head}, {source_tree}); refusing a stale/foreign receipt."
			)
		if document.get("context") != context:
			raise ArtifactError(
				"HALT_RECEIPT_CONTEXT: receipt context "
				f"{document.get('context')!r} != current {context!r}."
			)
	else:
		document = {
			"schema": CHECKS_RECEIPT_SCHEMA,
			"schemaVersion": CHECKS_RECEIPT_SCHEMA_VERSION,
			"subject": {"head": source_head, "tree": source_tree},
			"context": context,
			"checks": [],
		}
	checks = document.setdefault("checks", [])
	for existing in checks:
		if existing.get("checkId") == check_id:
			raise ArtifactError(
				"HALT_RECEIPT_DUPLICATE: check "
				f"'{check_id}' is already recorded in this receipt (inconsistent "
				"multiplicity refused)."
			)
	entry = {
		"checkId": check_id,
		"status": CHECK_STATUS_EXECUTED_PASS,
		"label": CHECK_LABELS[check_id],
		"scope": CHECK_SCOPES[check_id],
		"command": command.strip(),
		"recordedAt": _utc_now(),
	}
	if acquisition:
		entry["acquisition"] = acquisition
	checks.append(entry)
	receipt_path.parent.mkdir(parents=True, exist_ok=True)
	receipt_path.write_text(
		json.dumps(document, indent=2, sort_keys=False) + "\n", encoding="utf-8"
	)
	return entry


def _load_checks_receipt(
	receipt_path: Optional[Path],
	*,
	source_head: str,
	source_tree: str,
	local_witness: bool,
	run_id: str,
	run_attempt: str,
) -> "list[dict]":
	"""Validate the receipt and return the manifest's executed-check entries.

	Fail-closed: a missing receipt, a subject/context mismatch, an unknown or
	duplicated check ID, a contradictory label, or any missing required receipt
	refuses qualified manifest emission.  An absent or empty record is never
	translated into a positive claim.
	"""
	if receipt_path is None:
		raise ArtifactError(
			"HALT_VERIFY_MISSING_RECEIPT: --checks-receipt is required; a manifest "
			"may not assert executed checks from a static checklist."
		)
	if not receipt_path.is_file():
		raise ArtifactError(
			f"HALT_VERIFY_MISSING_RECEIPT: {receipt_path} does not exist."
		)
	try:
		document = json.loads(receipt_path.read_text(encoding="utf-8"))
	except (OSError, json.JSONDecodeError) as exc:
		raise ArtifactError(f"HALT_VERIFY_RECEIPT_CORRUPT: {exc}")
	if (
		document.get("schema") != CHECKS_RECEIPT_SCHEMA
		or document.get("schemaVersion") != CHECKS_RECEIPT_SCHEMA_VERSION
	):
		raise ArtifactError("HALT_VERIFY_RECEIPT_SCHEMA: unexpected checks-receipt schema.")
	subject = document.get("subject") or {}
	if subject.get("head") != source_head or subject.get("tree") != source_tree:
		raise ArtifactError(
			"HALT_VERIFY_RECEIPT_SUBJECT: receipt subject "
			f"({subject.get('head')}, {subject.get('tree')}) != admitted "
			f"({source_head}, {source_tree})."
		)
	kind = _expected_context_kind(local_witness)
	context = document.get("context") or {}
	if context.get("kind") != kind:
		raise ArtifactError(
			"HALT_VERIFY_RECEIPT_CONTEXT: receipt context kind "
			f"{context.get('kind')!r} != {kind!r}."
		)
	if not local_witness and (
		context.get("runId") != str(run_id)
		or context.get("runAttempt") != str(run_attempt)
	):
		raise ArtifactError(
			"HALT_VERIFY_RECEIPT_CONTEXT: receipt run "
			f"({context.get('runId')}, {context.get('runAttempt')}) != current "
			f"({run_id}, {run_attempt})."
		)
	checks = document.get("checks")
	if not isinstance(checks, list) or not checks:
		raise ArtifactError(
			"HALT_VERIFY_RECEIPT_EMPTY: receipt carries no recorded checks; an "
			"empty record is not a positive claim."
		)
	seen = {}
	for entry in checks:
		if not isinstance(entry, dict):
			raise ArtifactError("HALT_VERIFY_RECEIPT_CORRUPT: non-object check entry.")
		check_id = entry.get("checkId")
		if check_id not in CHECK_LABELS:
			raise ArtifactError(
				"HALT_VERIFY_RECEIPT_UNKNOWN_CHECK: "
				f"'{check_id}' is not a registered check ID."
			)
		if check_id in seen:
			raise ArtifactError(
				f"HALT_VERIFY_RECEIPT_DUPLICATE: check '{check_id}' recorded more than once."
			)
		if entry.get("status") != CHECK_STATUS_EXECUTED_PASS:
			raise ArtifactError(
				f"HALT_VERIFY_RECEIPT_STATUS: check '{check_id}' status "
				f"{entry.get('status')!r} is not {CHECK_STATUS_EXECUTED_PASS}."
			)
		if not str(entry.get("command") or "").strip():
			raise ArtifactError(
				f"HALT_VERIFY_RECEIPT_COMMAND: check '{check_id}' records no command."
			)
		if entry.get("label") not in (None, CHECK_LABELS[check_id]):
			raise ArtifactError(
				f"HALT_VERIFY_RECEIPT_CONTRADICTION: check '{check_id}' label "
				f"{entry.get('label')!r} contradicts the registry."
			)
		seen[check_id] = entry
	missing = [cid for cid in REQUIRED_CHECK_IDS if cid not in seen]
	if missing:
		raise ArtifactError(
			"HALT_VERIFY_MISSING_RECEIPT: required executed-check receipts "
			f"absent: {missing}."
		)
	ordered = []
	for check_id in CHECK_REGISTRY_IDS:
		record = seen[check_id]
		item = {
			"checkId": check_id,
			"status": CHECK_STATUS_EXECUTED_PASS,
			"label": CHECK_LABELS[check_id],
			"scope": CHECK_SCOPES[check_id],
			"command": record.get("command"),
			"recordedAt": record.get("recordedAt"),
		}
		if record.get("acquisition"):
			item["acquisition"] = record["acquisition"]
		ordered.append(item)
	return ordered


# ---------------------------------------------------------------------------
# platform claim (bounded: structural asset-graph inspection of ACTUAL bytes)
# ---------------------------------------------------------------------------


def _tracked_at_source(repo_root: Path, source_head: str, repo_path: str) -> bool:
	"""True when ``repo_path`` is a tracked blob at the admitted source HEAD."""
	try:
		out = _run_git(["ls-tree", source_head, "--", repo_path], repo_root).strip()
	except ArtifactError:
		return False
	return bool(out)


def _native_format(data: bytes) -> "tuple[str, str]":
	"""Classify compiled-native magic bytes -> (format, arch), else ('', '')."""
	if len(data) >= 20 and data[:4] == b"\x7fELF":
		machine = struct.unpack_from("<H", data, 18)[0]
		return "ELF", _ELF_MACHINES.get(machine, f"machine=0x{machine:x}")
	if len(data) >= 8:
		magic_le = struct.unpack_from("<I", data, 0)[0]
		if magic_le in (0xFEEDFACF, 0xFEEDFACE):
			cpu = struct.unpack_from("<I", data, 4)[0]
			return "Mach-O", _MACHO_CPU_TYPES.get(cpu, f"cpu=0x{cpu:x}")
		if magic_le == 0xBEBAFECA:
			# Fat/universal Mach-O (big-endian header).  Guard against a Java
			# class file (same leading magic) by requiring a plausible arch
			# count AND a known CPU type in the first architecture entry.
			count = struct.unpack_from(">I", data, 4)[0]
			if 1 <= count <= 16:
				cpu = struct.unpack_from(">I", data, 8)[0] if len(data) >= 12 else 0
				if cpu in _MACHO_CPU_TYPES:
					return "Mach-O-fat", _MACHO_CPU_TYPES[cpu]
	if len(data) >= 64 and data[:2] == b"MZ":
		pe_offset = struct.unpack_from("<I", data, 0x3C)[0]
		if (
			pe_offset + 6 <= len(data)
			and data[pe_offset : pe_offset + 4] == b"PE\x00\x00"
		):
			machine = struct.unpack_from("<H", data, pe_offset + 4)[0]
			return "PE", _PE_MACHINES.get(machine, f"machine=0x{machine:x}")
	return "", ""


def inspect_platform_payload(
	*,
	vsix_path: Path,
	names: "list[str]",
	repo_root: Path,
	source_head: str,
	parser_platforms: "list[str]",
	target: str,
) -> dict:
	"""Inspect the ACTUAL packaged payload and establish a bounded platform claim.

	The positive ``universal`` claim is CONDITIONAL on this inspection.  Every
	compiled-native member (magic-classified, not by filename alone) must be
	either a platform-selecting parser-helper runtime asset or a tracked
	build-time tool asset the runtime does not require.  An unexpected
	compiled-native member — a host-specific runtime dependency — fails closed,
	as does an unadmitted target.  Live/installed verification is NOT claimed.
	"""
	if target not in ADMITTED_TARGETS:
		raise ArtifactError(
			"HALT_VERIFY_TARGET_UNSUPPORTED: target "
			f"{target!r} is not admitted {list(ADMITTED_TARGETS)}."
		)
	if not names:
		raise ArtifactError("HALT_VERIFY_EMPTY_PACKAGE: no archive members to inspect.")
	native_members = []
	unexpected = []
	with zipfile.ZipFile(vsix_path) as archive:
		for info in archive.infolist():
			name = info.filename
			if name.endswith("/"):
				continue
			data = archive.read(name)
			fmt, arch = _native_format(data)
			if not fmt:
				continue
			if name.startswith(PARSER_HELPER_MEMBER_PREFIX):
				classification = NATIVE_CLASS_PLATFORM_SELECTING
			elif _TRACKED_BUILD_TOOL_ASSET_RE.match(name) and _tracked_at_source(
				repo_root, source_head, "apps/vscode/" + name[len("extension/") :]
			):
				classification = NATIVE_CLASS_TRACKED_BUILD_TOOL
			else:
				classification = "UNEXPECTED_NATIVE_DEPENDENCY"
				unexpected.append(name)
			native_members.append(
				{
					"member": name,
					"format": fmt,
					"arch": arch,
					"bytes": len(data),
					"classification": classification,
				}
			)
	if unexpected:
		raise ArtifactError(
			"HALT_VERIFY_PLATFORM_UNEXPECTED_NATIVE: compiled-native member(s) that "
			"are neither a platform-selecting parser asset nor a tracked build-tool "
			f"asset: {unexpected}.  The '{target}' claim is not established for this "
			"payload."
		)
	return {
		"claim": target,
		"claimBasis": "STRUCTURAL_ASSET_GRAPH",
		"nativeMembersInspected": len(native_members),
		"nativeMembers": native_members,
		"platformSelectingRuntimeAssets": sorted(
			m["member"]
			for m in native_members
			if m["classification"] == NATIVE_CLASS_PLATFORM_SELECTING
		),
		"trackedBuildToolAssetsNotRuntimeRequired": sorted(
			m["member"]
			for m in native_members
			if m["classification"] == NATIVE_CLASS_TRACKED_BUILD_TOOL
		),
		"parserHelperPlatformsVerified": list(parser_platforms),
		"requiredRuntimeNativeLibrary": (
			"NONE_OBSERVED: the packaged runtime payload is the bundled JS entry "
			"and compiled JS kernels; no native module is required at runtime"
		),
		"buildHost": {"os": platform.system().lower(), "arch": platform.machine()},
		"liveVerified": False,
		"installedOrLaunched": False,
		"hostedPlatformWitness": LIFECYCLE_NOT_EXECUTED,
	}


def _assert_required_payload(vsix_path: Path, names: "list[str]") -> "list[str]":
	name_set = set(names)
	missing = [member for member in _REQUIRED_MEMBERS if member not in name_set]
	if missing:
		raise ArtifactError(
			f"HALT_VERIFY_MISSING_PAYLOAD: required members absent: {missing[:12]}"
		)
	# INCUMBENT payload assertion: extension entrypoint, webview bundle dir and
	# every tracked Elm kernel bundle (+ its sha/metadata provenance).
	try:
		incumbent.verify_vsix_payload(names)
	except incumbent.BuildError as exc:
		raise ArtifactError(f"HALT_VERIFY_MISSING_PAYLOAD: {exc}")
	webview_assets = [
		n for n in names if n.startswith(WEBVIEW_PREFIX) and not n.endswith("/")
	]
	if not webview_assets:
		raise ArtifactError(
			f"HALT_VERIFY_MISSING_PAYLOAD: no members under {WEBVIEW_PREFIX}."
		)
	return webview_assets


def _assert_clean_staging(staging_dir: Path, vsix_path: Path) -> None:
	if not staging_dir.is_dir():
		raise ArtifactError(f"HALT_VERIFY_STAGING: {staging_dir} is not a directory.")
	entries = sorted(p.name for p in staging_dir.iterdir())
	if entries != [vsix_path.name]:
		raise ArtifactError(
			"HALT_VERIFY_STALE_STAGING: staging directory must contain exactly "
			f"the freshly packaged VSIX [{vsix_path.name}], found {entries}."
		)


def _write_checksums(staging_dir: Path, filenames: "list[str]") -> Path:
	target = staging_dir / CHECKSUM_FILENAME
	lines = []
	for filename in filenames:
		lines.append(f"{sha256_file(staging_dir / filename)}  {filename}")
	target.write_text("\n".join(lines) + "\n", encoding="utf-8")
	return target


def _readback_checksums(staging_dir: Path) -> dict:
	"""Independent readback: parse SHA256SUMS and re-derive every digest."""
	checksum_path = staging_dir / CHECKSUM_FILENAME
	if not checksum_path.is_file():
		raise ArtifactError(
			f"HALT_VERIFY_CHECKSUMS: {checksum_path} missing after write."
		)
	recorded = {}
	for line in checksum_path.read_text(encoding="utf-8").splitlines():
		stripped = line.strip()
		if not stripped:
			continue
		parts = stripped.split()
		if len(parts) != 2 or not _SHA256_RE.match(parts[0]):
			raise ArtifactError(
				f"HALT_VERIFY_CHECKSUMS: malformed line {stripped!r}."
			)
		recorded[parts[1]] = parts[0]
	actual = {}
	for filename, expected in recorded.items():
		file_path = staging_dir / filename
		if not file_path.is_file():
			raise ArtifactError(
				f"HALT_VERIFY_CHECKSUMS: recorded file '{filename}' is absent."
			)
		derived = sha256_file(file_path)
		if derived != expected:
			raise ArtifactError(
				f"HALT_VERIFY_CHECKSUMS: {filename} digest {derived} != recorded "
				f"{expected}."
			)
		actual[filename] = derived
	return actual


# =============================================================================
# verify — the artifact verification / manifest emission
# =============================================================================


def _verify_archive_identity(
	*,
	vsix_path: Path,
	apps_vscode: Path,
	repo_root: Path,
	source_head: str,
	source_tree: str,
	names: "list[str]",
) -> dict:
	"""Verify packaged identity, payload and embedded build identity."""
	source_package_bytes = _git_blob_bytes(
		repo_root, source_head, "apps/vscode/package.json"
	)
	try:
		source_manifest = json.loads(source_package_bytes.decode("utf-8"))
	except (UnicodeDecodeError, json.JSONDecodeError) as exc:
		raise ArtifactError(f"HALT_VERIFY_SOURCE_MANIFEST: {exc}")
	version = source_manifest.get("version")
	if not isinstance(version, str) or not version:
		raise ArtifactError("HALT_VERIFY_SOURCE_MANIFEST: no source version.")

	try:
		packaged_manifest = json.loads(
			_read_member(vsix_path, PACKAGE_JSON_MEMBER).decode("utf-8")
		)
	except (UnicodeDecodeError, json.JSONDecodeError) as exc:
		raise ArtifactError(f"HALT_VERIFY_PACKAGED_MANIFEST: {exc}")

	stage_mutation = _verify_packaged_manifest(
		packaged_manifest, source_manifest, version
	)

	vsix_manifest_text = _read_member(vsix_path, VSIX_MANIFEST_MEMBER).decode(
		"utf-8", errors="replace"
	)
	identity = _xml_identity_attrs(vsix_manifest_text)
	if (
		identity.get("Id") != ADMITTED_NAME
		or identity.get("Publisher") != ADMITTED_PUBLISHER
	):
		raise ArtifactError(
			"HALT_VERIFY_VSIX_IDENTITY: VSIX manifest Identity "
			f"Id={identity.get('Id')!r} Publisher={identity.get('Publisher')!r} "
			f"expected {ADMITTED_EXTENSION_ID!r}."
		)
	if identity.get("Version") != version:
		raise ArtifactError(
			"HALT_VERIFY_VSIX_IDENTITY: VSIX manifest Version "
			f"{identity.get('Version')!r} != source version {version!r}."
		)

	webview_assets = _assert_required_payload(vsix_path, names)
	parser_platforms = _verify_parser_helper_payload(vsix_path)

	try:
		embedded_provenance = json.loads(
			_read_member(vsix_path, PROVENANCE_MEMBER).decode("utf-8")
		)
	except (UnicodeDecodeError, json.JSONDecodeError) as exc:
		raise ArtifactError(f"HALT_VERIFY_PROVENANCE_JSON: {exc}")

	bundle_member_bytes = _read_member(vsix_path, ENTRY_MEMBER)
	bundle_path = apps_vscode / "dist" / "extension.js"
	if not bundle_path.is_file():
		raise ArtifactError(
			f"HALT_VERIFY_BUILD_IDENTITY: working-tree bundle missing at {bundle_path}."
		)
	_verify_embedded_identity(
		embedded_provenance,
		source_head=source_head,
		source_tree=source_tree,
		version=version,
		source_package_bytes=source_package_bytes,
		bundle_member_bytes=bundle_member_bytes,
		bundle_worktree_bytes=bundle_path.read_bytes(),
	)
	return {
		"version": version,
		"stageMutation": stage_mutation,
		"embeddedProvenance": embedded_provenance,
		"sourceManifest": source_manifest,
		"sourcePackageBytes": source_package_bytes,
		"webviewAssets": webview_assets,
		"parserPlatforms": parser_platforms,
	}


def verify_artifact(
	*,
	repo_root: Path,
	apps_vscode: Path,
	vsix_path: Path,
	staging_dir: Path,
	source_head: str,
	source_tree: str,
	event_name: str,
	repository: str,
	ref: str,
	declared_sha: str,
	workflow_file: str,
	workflow_name: str,
	run_id: str,
	run_attempt: str,
	runner_os: str,
	runner_arch: str,
	local_witness: bool,
	target: str = TARGET,
	build_profile: str = BUILD_PROFILE,
	checks_receipt: Optional[Path] = None,
	synthetic_hosted_context: bool = False,
) -> dict:
	"""Validate the actual VSIX bytes and emit manifest + checksum."""
	head_now = _run_git(["rev-parse", "HEAD"], repo_root).strip()
	tree_now = _run_git(["rev-parse", "HEAD^{tree}"], repo_root).strip()
	if head_now != source_head or tree_now != source_tree:
		raise ArtifactError(
			"HALT_VERIFY_SOURCE_MOVED: checkout identity "
			f"({head_now}, {tree_now}) != admitted ({source_head}, {source_tree})."
		)

	if not vsix_path.is_file():
		raise ArtifactError(
			f"HALT_VERIFY_MISSING_PACKAGE: {vsix_path} does not exist."
		)
	_assert_clean_staging(staging_dir, vsix_path)
	archive = inspect_vsix(vsix_path)
	names = archive["names"]
	result = _verify_archive_identity(
		vsix_path=vsix_path,
		apps_vscode=apps_vscode,
		repo_root=repo_root,
		source_head=source_head,
		source_tree=source_tree,
		names=names,
	)
	executed_entries = _load_checks_receipt(
		checks_receipt,
		source_head=source_head,
		source_tree=source_tree,
		local_witness=local_witness,
		run_id=run_id,
		run_attempt=run_attempt,
	)
	platform_claim = inspect_platform_payload(
		vsix_path=vsix_path,
		names=names,
		repo_root=repo_root,
		source_head=source_head,
		parser_platforms=result["parserPlatforms"],
		target=target,
	)
	version = result["version"]
	artifact_sha256 = sha256_file(vsix_path)
	byte_size = vsix_path.stat().st_size
	if not _SHA256_RE.match(artifact_sha256) or byte_size <= 0:
		raise ArtifactError("HALT_VERIFY_ARTIFACT: invalid VSIX bytes.")

	short_sha = source_head[:9]
	artifact_filename = f"{ADMITTED_NAME}-{version}-{short_sha}-{target}.vsix"
	if vsix_path.name != artifact_filename:
		raise ArtifactError(
			"HALT_VERIFY_ARTIFACT_NAME: VSIX filename "
			f"'{vsix_path.name}' != expected '{artifact_filename}'."
		)
	manifest_filename = f"{ADMITTED_NAME}-{version}-{short_sha}-{target}.manifest.json"
	manifest_path = staging_dir / manifest_filename
	if manifest_path.exists():
		raise ArtifactError(
			f"HALT_VERIFY_STALE_MANIFEST: {manifest_path} already exists."
		)

	manifest = build_manifest_document(
		vsix_path=vsix_path,
		source_head=source_head,
		source_tree=source_tree,
		event_name=event_name,
		repository=repository,
		ref=ref,
		declared_sha=declared_sha,
		workflow_file=workflow_file,
		workflow_name=workflow_name,
		run_id=run_id,
		run_attempt=run_attempt,
		runner_os=runner_os,
		runner_arch=runner_arch,
		local_witness=local_witness,
		target=target,
		build_profile=build_profile,
		apps_vscode=apps_vscode,
		archive=archive,
		identity_result=result,
		artifact_sha256=artifact_sha256,
		byte_size=byte_size,
		repo_root=repo_root,
		executed_checks=executed_entries,
		platform_claim=platform_claim,
		synthetic_hosted_context=synthetic_hosted_context,
	)
	manifest_path.write_text(
		json.dumps(manifest, indent=2, sort_keys=False) + "\n", encoding="utf-8"
	)
	checksum_path = _write_checksums(
		staging_dir, [vsix_path.name, manifest_filename]
	)

	# Independent readback after write.
	readback = _readback_checksums(staging_dir)
	if readback.get(vsix_path.name) != artifact_sha256:
		raise ArtifactError(
			"HALT_VERIFY_READBACK: re-derived VSIX digest "
			f"{readback.get(vsix_path.name)!r} != manifest {artifact_sha256!r}."
		)
	written_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
	if written_manifest.get("artifact", {}).get("sha256") != artifact_sha256:
		raise ArtifactError(
			"HALT_VERIFY_READBACK: manifest digest mismatch after write."
		)
	final_entries = sorted(p.name for p in staging_dir.iterdir())
	expected_entries = sorted([vsix_path.name, manifest_filename, CHECKSUM_FILENAME])
	if final_entries != expected_entries:
		raise ArtifactError(
			f"HALT_VERIFY_STAGING: staging contains unexpected entries {final_entries}."
		)
	return {
		"artifact": {
			"path": str(vsix_path),
			"filename": vsix_path.name,
			"byteSize": byte_size,
			"sha256": artifact_sha256,
		},
		"manifest": str(manifest_path),
		"manifestFilename": manifest_filename,
		"checksums": str(checksum_path),
	}


def build_manifest_document(
	*,
	vsix_path: Path,
	source_head: str,
	source_tree: str,
	event_name: str,
	repository: str,
	ref: str,
	declared_sha: str,
	workflow_file: str,
	workflow_name: str,
	run_id: str,
	run_attempt: str,
	runner_os: str,
	runner_arch: str,
	local_witness: bool,
	target: str,
	build_profile: str,
	apps_vscode: Path,
	archive: dict,
	identity_result: dict,
	artifact_sha256: str,
	byte_size: int,
	repo_root: Path,
	executed_checks: "list[dict]",
	platform_claim: dict,
	synthetic_hosted_context: bool = False,
) -> dict:
	"""Build the source/byte correspondence receipt document.

	``executed_checks`` are RECEIPT-BACKED entries produced by
	:func:`_load_checks_receipt`; there is no static fallback and an empty list
	is refused.  ``lifecycle`` reports only events that have already happened:
	upload, download/readback and the workflow's final conclusion are future
	events and are recorded as pending / not-yet-executed.
	"""
	if not executed_checks:
		raise ArtifactError(
			"HALT_MANIFEST_NO_RECEIPTS: refusing to emit a manifest with no "
			"recorded executed checks."
		)
	version = identity_result["version"]
	embedded = identity_result["embeddedProvenance"]
	source_manifest = identity_result["sourceManifest"]
	source_package_bytes = identity_result["sourcePackageBytes"]
	lockfile_bytes = _git_blob_bytes(repo_root, source_head, "bun.lock")
	context_label = _expected_context_kind(local_witness)
	not_executed = list(NOT_EXECUTED_SUITES)
	if local_witness:
		not_executed.append(
			"unseeded clean-host Elm kernel acquisition (default path; the local "
			"source witness used an explicit ELM_DEPENDENCY_CACHE seed)"
		)
	if local_witness:
		lifecycle = {
			"context": LOCAL_WITNESS_LABEL,
			"localSourceWitness": LIFECYCLE_OBSERVED,
			"localPackaging": LIFECYCLE_OBSERVED,
			"hostedGithubActionsRun": LIFECYCLE_NOT_EXECUTED,
			"artifactUpload": LIFECYCLE_NOT_EXECUTED,
			"downloadReadback": LIFECYCLE_NOT_EXECUTED,
			"workflowFinalConclusion": LIFECYCLE_NOT_EXECUTED,
		}
	else:
		lifecycle = {
			"context": HOSTED_CONTEXT_LABEL,
			"localSourceWitness": LIFECYCLE_NOT_EXECUTED,
			"hostedGithubActionsRun": LIFECYCLE_OBSERVED,
			"hostedBuildAndVerify": LIFECYCLE_OBSERVED,
			"hostedContextEvidence": (
				LIFECYCLE_SYNTHETIC_NOT_HOSTED
				if synthetic_hosted_context
				else "GITHUB_ACTIONS_RUNNER_CONTEXT_SELF_ASSERTED_BY_CALLER"
			),
			"artifactUpload": LIFECYCLE_PENDING_UPLOAD,
			"downloadReadback": LIFECYCLE_NOT_YET_EXECUTED,
			"workflowFinalConclusion": LIFECYCLE_NOT_YET_EXECUTED,
		}
	return {
		"schema": MANIFEST_SCHEMA,
		"schemaVersion": MANIFEST_SCHEMA_VERSION,
		"repository": ADMITTED_REPOSITORY,
		"source": {
			"head": source_head,
			"tree": source_tree,
		},
		"declaredSource": {
			"event": event_name,
			"ref": ref,
			"sha": declared_sha,
			"repository": repository,
		},
		"workflow": {
			"file": workflow_file,
			"name": workflow_name,
			"runId": LOCAL_WITNESS_LABEL if local_witness else run_id,
			"runAttempt": LOCAL_WITNESS_LABEL if local_witness else run_attempt,
			"context": context_label,
		},
		"extension": {
			"publisher": ADMITTED_PUBLISHER,
			"name": ADMITTED_NAME,
			"extensionId": ADMITTED_EXTENSION_ID,
			"version": version,
			"engines": source_manifest.get("engines"),
			"main": ADMITTED_MAIN,
		},
		"target": target,
		"platformClaim": platform_claim,
		"buildProfile": build_profile,
		"runner": {
			"os": runner_os,
			"arch": runner_arch,
		},
		"buildTimestampUtc": {
			"startedAt": embedded.get("buildStartedAt"),
			"verifiedAt": _utc_now(),
		},
		"toolchain": collect_toolchain(apps_vscode),
		"lockfile": {
			"path": "bun.lock",
			"bytes": len(lockfile_bytes),
			"sha256": sha256_bytes(lockfile_bytes),
		},
		"sourceManifest": {
			"path": "apps/vscode/package.json",
			"bytes": len(source_package_bytes),
			"sha256": sha256_bytes(source_package_bytes),
		},
		"artifact": {
			"filename": vsix_path.name,
			"byteSize": byte_size,
			"sha256": artifact_sha256,
			"members": archive["memberCount"],
			"uncompressedBytes": archive["uncompressedBytes"],
		},
		"embeddedBuildIdentity": {
			"member": PROVENANCE_MEMBER,
			"sourceHead": embedded.get("sourceHead"),
			"sourceTree": embedded.get("sourceTree"),
			"extensionVersion": embedded.get("extensionVersion"),
			"bundledExtensionSha256": embedded.get("bundledExtensionSha256"),
			"buildStartedAt": embedded.get("buildStartedAt"),
			"sourceQualification": embedded.get("sourceQualification"),
			"qualificationScopes": embedded.get("qualificationScopes"),
		},
		"packagedManifestRelation": {
			"stageMutation": identity_result["stageMutation"],
			"note": (
				"Packaged package.json equals the source manifest except the "
				"stage-only neutralization of the vscode:prepublish hook "
				"(incumbent disable_vscode_prepublish_hook); the canonical "
				"source-delivery gate already ran exactly once on this tree."
			),
		},
		"payload": {
			"requiredMembers": list(_REQUIRED_MEMBERS),
			"webviewAssets": len(identity_result["webviewAssets"]),
			"parserHelperPlatforms": identity_result["parserPlatforms"],
		},
		"qualificationScope": {
			"class": QUALIFICATION_SCOPE_CLASS,
			"executed": executed_checks,
			"notExecuted": not_executed,
			"lifecycle": lifecycle,
			"determinism": "NO_BYTE_DETERMINISM_CLAIM",
		},
	}


# =============================================================================
# check — operator readback of a downloaded staging directory
# =============================================================================


def check_staging(staging_dir: Path) -> dict:
	"""Re-derive and validate a downloaded staging directory's manifest/checksums."""
	if not staging_dir.is_dir():
		raise ArtifactError(f"HALT_CHECK_STAGING: {staging_dir} is not a directory.")
	entries = sorted(staging_dir.iterdir())
	manifest_candidates = [p for p in entries if p.name.endswith(".manifest.json")]
	if len(manifest_candidates) != 1:
		raise ArtifactError(
			"HALT_CHECK_MANIFEST: expected exactly one *.manifest.json in "
			f"{staging_dir}, found {[p.name for p in manifest_candidates]}."
		)
	manifest_path = manifest_candidates[0]
	try:
		manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
	except (OSError, json.JSONDecodeError) as exc:
		raise ArtifactError(f"HALT_CHECK_MANIFEST: {exc}")
	artifact = manifest.get("artifact") or {}
	filename = artifact.get("filename")
	if not isinstance(filename, str) or not filename:
		raise ArtifactError(
			"HALT_CHECK_MANIFEST: manifest carries no artifact.filename."
		)
	vsix_path = staging_dir / filename
	if not vsix_path.is_file():
		raise ArtifactError(
			f"HALT_CHECK_MISSING_PACKAGE: recorded artifact '{filename}' is absent."
		)
	expected_sha = artifact.get("sha256")
	actual_sha = sha256_file(vsix_path)
	if expected_sha != actual_sha:
		raise ArtifactError(
			f"HALT_CHECK_DIGEST: {filename} sha256 {actual_sha} != manifest "
			f"{expected_sha}."
		)
	if artifact.get("byteSize") != vsix_path.stat().st_size:
		raise ArtifactError(
			f"HALT_CHECK_SIZE: {filename} byteSize "
			f"{vsix_path.stat().st_size} != manifest {artifact.get('byteSize')}."
		)
	readback = _readback_checksums(staging_dir)
	if readback.get(filename) != actual_sha:
		raise ArtifactError(
			f"HALT_CHECK_DIGEST: SHA256SUMS digest for {filename} disagrees with "
			"the manifest and actual bytes."
		)
	return {
		"ok": True,
		"artifact": filename,
		"byteSize": vsix_path.stat().st_size,
		"sha256": actual_sha,
		"sourceHead": (manifest.get("source") or {}).get("head"),
		"sourceTree": (manifest.get("source") or {}).get("tree"),
		"extensionId": (manifest.get("extension") or {}).get("extensionId"),
		"version": (manifest.get("extension") or {}).get("version"),
		"target": manifest.get("target"),
		"workflowContext": (manifest.get("workflow") or {}).get("context"),
		"qualificationClass": (manifest.get("qualificationScope") or {}).get("class"),
		"lifecycle": (manifest.get("qualificationScope") or {}).get("lifecycle"),
		"platformClaim": manifest.get("platformClaim"),
	}


# =============================================================================
# CLI
# =============================================================================


def _write_outputs(github_output: Optional[Path], values: dict) -> None:
	if github_output is None:
		return
	with github_output.open("a", encoding="utf-8") as handle:
		for key, value in values.items():
			handle.write(f"{key}={value}\n")


def _cmd_admit(args) -> int:
	repo_root = Path(args.repo_root).resolve()
	github_output = Path(args.github_output) if args.github_output else None
	if args.event_name or args.repository or args.ref:
		admitted = admit_context(
			event_name=args.event_name or "",
			repository=args.repository or "",
			ref=args.ref or "",
			repo_root=repo_root,
		)
		if args.declared_sha and args.declared_sha != admitted["sourceHead"]:
			raise ArtifactError(
				"HALT_ADMIT_SELECTED_SHA: checkout HEAD "
				f"{admitted['sourceHead']} != declared SHA {args.declared_sha}."
			)
		_write_outputs(
			github_output,
			{
				"source_head": admitted["sourceHead"],
				"source_tree": admitted["sourceTree"],
				"short_sha": admitted["shortSha"],
				"version": admitted["version"],
			},
		)
	else:
		admitted = admit_from_github_context(repo_root, github_output=github_output)
	print(json.dumps(admitted, indent=2, sort_keys=True))
	return 0


def _cmd_provenance(args) -> int:
	result = write_artifact_provenance(
		repo_root=Path(args.repo_root).resolve(),
		apps_vscode=Path(args.apps_vscode).resolve(),
		source_head=args.source_head,
		source_tree=args.source_tree,
		build_started_at=args.build_started_at,
	)
	print(json.dumps(result, indent=2, sort_keys=True))
	return 0


def _cmd_package(args) -> int:
	result = package_vsix(
		apps_vscode=Path(args.apps_vscode).resolve(),
		out=Path(args.out).resolve(),
	)
	print(json.dumps(result, indent=2, sort_keys=True))
	return 0


def _cmd_verify(args) -> int:
	github_output = Path(args.github_output) if args.github_output else None
	result = verify_artifact(
		repo_root=Path(args.repo_root).resolve(),
		apps_vscode=Path(args.apps_vscode).resolve(),
		vsix_path=Path(args.vsix).resolve(),
		staging_dir=Path(args.staging_dir).resolve(),
		source_head=args.source_head,
		source_tree=args.source_tree,
		event_name=args.event_name,
		repository=args.repository,
		ref=args.ref,
		declared_sha=args.declared_sha,
		workflow_file=args.workflow_file,
		workflow_name=args.workflow_name,
		run_id=args.run_id,
		run_attempt=args.run_attempt,
		runner_os=args.runner_os,
		runner_arch=args.runner_arch,
		local_witness=bool(args.local_witness),
		target=args.target,
		build_profile=args.build_profile,
		checks_receipt=Path(args.checks_receipt) if args.checks_receipt else None,
		synthetic_hosted_context=bool(args.synthetic_hosted_context),
	)
	_write_outputs(
		github_output,
		{
			"artifact_path": result["artifact"]["path"],
			"manifest_path": result["manifest"],
			"checksum_path": result["checksums"],
			"artifact_sha256": result["artifact"]["sha256"],
			"artifact_size": result["artifact"]["byteSize"],
		},
	)
	print(json.dumps(result, indent=2, sort_keys=True))
	return 0


def _cmd_check(args) -> int:
	result = check_staging(Path(args.staging_dir).resolve())
	print(json.dumps(result, indent=2, sort_keys=True))
	return 0


def _cmd_record_check(args) -> int:
	acquisition = None
	if args.acquisition_json:
		try:
			acquisition = json.loads(args.acquisition_json)
		except json.JSONDecodeError as exc:
			raise ArtifactError(f"HALT_RECEIPT_ACQUISITION: {exc}")
	entry = record_check(
		receipt_path=Path(args.receipt).resolve(),
		check_id=args.check_id,
		command=args.command,
		source_head=args.source_head,
		source_tree=args.source_tree,
		local_witness=bool(args.local_witness),
		run_id=args.run_id or LOCAL_WITNESS_LABEL,
		run_attempt=args.run_attempt or LOCAL_WITNESS_LABEL,
		acquisition=acquisition,
	)
	print(json.dumps(entry, indent=2, sort_keys=True))
	return 0


def build_parser() -> argparse.ArgumentParser:
	parser = argparse.ArgumentParser(
		prog="vsix_artifact",
		description=(
			"Fork-owned credential-free VSIX artifact helper for the manual "
			"ext-vscode-artifact workflow."
		),
	)
	sub = parser.add_subparsers(dest="command", required=True)

	admit = sub.add_parser("admit", help="Admit workflow context and checkout identity.")
	admit.add_argument("--repo-root", default=".")
	admit.add_argument("--event-name")
	admit.add_argument("--repository")
	admit.add_argument("--ref")
	admit.add_argument("--declared-sha")
	admit.add_argument("--github-output")
	admit.set_defaults(func=_cmd_admit)

	provenance = sub.add_parser(
		"provenance", help="Write the existing runtime build-identity artifact."
	)
	provenance.add_argument("--repo-root", default=".")
	provenance.add_argument("--apps-vscode", default="apps/vscode")
	provenance.add_argument("--source-head", required=True)
	provenance.add_argument("--source-tree", required=True)
	provenance.add_argument("--build-started-at", required=True)
	provenance.set_defaults(func=_cmd_provenance)

	package = sub.add_parser(
		"package", help="Package the VSIX with the lockfile-pinned vsce."
	)
	package.add_argument("--apps-vscode", default="apps/vscode")
	package.add_argument("--out", required=True)
	package.set_defaults(func=_cmd_package)

	verify = sub.add_parser(
		"verify", help="Validate the actual VSIX bytes and emit manifest + checksum."
	)
	verify.add_argument("--repo-root", default=".")
	verify.add_argument("--apps-vscode", default="apps/vscode")
	verify.add_argument("--vsix", required=True)
	verify.add_argument("--staging-dir", required=True)
	verify.add_argument("--source-head", required=True)
	verify.add_argument("--source-tree", required=True)
	verify.add_argument("--event-name", required=True)
	verify.add_argument("--repository", required=True)
	verify.add_argument("--ref", required=True)
	verify.add_argument("--declared-sha", required=True)
	verify.add_argument("--workflow-file", required=True)
	verify.add_argument("--workflow-name", required=True)
	verify.add_argument("--run-id", required=True)
	verify.add_argument("--run-attempt", required=True)
	verify.add_argument("--runner-os", required=True)
	verify.add_argument("--runner-arch", required=True)
	verify.add_argument("--target", default=TARGET)
	verify.add_argument("--build-profile", default=BUILD_PROFILE)
	verify.add_argument("--local-witness", action="store_true")
	verify.add_argument("--synthetic-hosted-context", action="store_true")
	verify.add_argument("--checks-receipt", required=True)
	verify.add_argument("--github-output")
	verify.set_defaults(func=_cmd_verify)

	check = sub.add_parser(
		"check", help="Operator readback of a downloaded staging directory."
	)
	check.add_argument("--staging-dir", required=True)
	check.set_defaults(func=_cmd_check)

	record = sub.add_parser(
		"record-check",
		help=(
			"Record one EXECUTED_PASS check receipt after a real successful "
			"command/assertion."
		),
	)
	record.add_argument("--receipt", required=True)
	record.add_argument("--check-id", required=True)
	record.add_argument("--command", required=True)
	record.add_argument("--source-head", required=True)
	record.add_argument("--source-tree", required=True)
	record.add_argument("--run-id", default=LOCAL_WITNESS_LABEL)
	record.add_argument("--run-attempt", default=LOCAL_WITNESS_LABEL)
	record.add_argument("--acquisition-json")
	record.add_argument("--local-witness", action="store_true")
	record.set_defaults(func=_cmd_record_check)

	return parser


def main(argv: Optional["list[str]"] = None) -> int:
	parser = build_parser()
	args = parser.parse_args(argv)
	try:
		return args.func(args)
	except ArtifactError as exc:
		print(f"ERROR: {exc}", file=sys.stderr)
		return 2
	except incumbent.BuildError as exc:
		print(f"ERROR: {exc}", file=sys.stderr)
		return 2


if __name__ == "__main__":
	sys.exit(main())
