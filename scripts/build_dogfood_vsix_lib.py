#!/usr/bin/env python3
"""ACT-CLINEMM-REPRODUCIBLE-DOGFOOD-VSIX01 — testable library.

All orchestration logic for the dogfood VSIX builder lives here. The
companion CLI ``build-dogfood-vsix.py`` is a thin shim over
:func:`build_dogfood_vsix`. Keeping the logic here makes the invariants
D01..D12 unit-testable in isolation (see
``scripts/tests/test_build_dogfood_vsix.py``) without requiring a real
``bun`` / ``vsce`` / VS Code install.

Invariant map (D01..D12 from the ACT brief):
    D01 EXACT_SOURCE_BINDING        enforced in ``build_dogfood_vsix``
                                    via captured ``HEAD`` and the
                                    ``--short=9`` derivation.
    D02 CLEAN_SOURCE_ONLY           :func:`assert_clean_worktree`
                                    raises ``BuildError`` on any
                                    tracked or untracked change.
    D03 SOURCE_IMMUTABILITY         source ``package.json`` is never
                                    touched; only the stage's
                                    ``package.json`` is patched.
                                    :func:`read_package_version` /
                                    :func:`write_package_version` are
                                    exclusively stage-scoped.
    D04 ISOLATED_BUILD              :func:`create_detached_worktree`
                                    builds at exact ``HEAD`` in a
                                    :class:`tempfile.TemporaryDirectory`
                                    which is torn down in
                                    :func:`remove_worktree_quietly`.
    D05 LOCKFILE_AUTHORITY          caller invokes
                                    ``bun install --frozen-lockfile``
                                    inside :func:`run_canonical_build`.
    D06 CANONICAL_BUILD             :func:`run_canonical_build` runs
                                    ``bun run build:sdk`` then
                                    ``bun run vscode:prepublish``.
    D07 PACKAGE_VERSION             :func:`derive_dogfood_version`
                                    produces ``X.Y.Z-<9charsha>``.
    D08 PACKAGE_VERIFICATION        :func:`verify_vsix_manifest`
                                    compares the embedded
                                    ``extension.vsixmanifest`` ``Version``
                                    attribute to the expected dogfood
                                    version.
    D09 PAYLOAD_SANITY              :func:`verify_vsix_payload`
                                    asserts ``extension/dist/extension.js``
                                    and the webview assets directory
                                    are present.
    D10 ARTIFACT_IDENTITY           :func:`finalize_artifact` writes
                                    ``<output_dir>/<name>-<dogfood_version>.vsix``
                                    and computes its SHA-256.
    D11 OPTIONAL_INSTALL            :func:`verify_install_listing`
                                    confirms the post-install list
                                    contains the expected
                                    ``<ns_name>@<dogfood_version>``.
    D12 CLEANUP                     :func:`remove_worktree_quietly`
                                    is invoked from the orchestration
                                    top-level ``finally`` and tolerates
                                    mid-pipeline failures.

The pinned ``@vscode/vsce`` binary path is resolved from the staged
worktree's ``apps/vscode/node_modules/.bin/vsce`` (the lockfile-pinned
copy), never via ``bunx @vscode/vsce`` (which would let network
resolution drift across builds). See :func:`find_vsce_binary`.

Reproducibility contract
------------------------

What D01..D12 prove about this builder:

    REPRODUCIBLE_PROVENANCE=true

    * Source identity is exact: HEAD, short SHA, source manifest
      bytes, and source-tree porcelain state are all snapshotted
      and verified post-build (DOGFOOD03, DOGFOOD03b).
    * Dependency authority is locked: ``bun install --frozen-lockfile``
      and the lockfile-pinned ``node_modules/.bin/vsce`` mean the
      build inputs are deterministic.
    * VSCE authority is locked: the build never shells out to
      ``bunx @vscode/vsce``; it uses the lockfile-determined copy.
    * Artifact verification is locked: the embedded VSIX manifest
      ``Version`` and required payload entries are both asserted.
    * Cleanup is deterministic: the worktree+tempdir are torn down
      even on the failure path.

What this builder does NOT prove (separate evidence required):

    BIT_REPRODUCIBLE_VSIX=NOT_PROVEN

    * Building HEAD twice in two fresh isolated worktrees and
      comparing the resulting artifact hashes is a separate test we
      have not run. VSIX packaging can incorporate archive metadata,
      timestamps, host tool versions, or generated-bundle
      nondeterminism that pinning the JS dependency graph alone
      does not address.
    * If we ever care, it is its own small ACT: ``build HEAD twice,
      sha256(A) == sha256(B)``, ideally repeated across machines.
"""
from __future__ import annotations

import errno
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import zipfile
from pathlib import Path
from typing import Callable, Iterable, Mapping, Optional, Sequence


# =============================================================================
# Errors
# =============================================================================


class BuildError(RuntimeError):
    """Raised for any precondition violation, packaging failure, or
    post-build verification mismatch. The CLI maps this to exit code 2."""


# =============================================================================
# Canonical source-delivery gate (ACT-CLINEMM-SOURCE-QUALIFICATION-CLOSURE-01)
# =============================================================================
#
# The ONE gate that qualifies delivered source. It is the repository's OWN
# existing command (``apps/vscode`` ``scripts.vscode:prepublish``), not a new
# framework: it already composes, in order,
#
#   1. generated-source preparation  -- ``bun run sync-parser-helper`` and
#      ``bun run protos`` (inside ``check-types``);
#   2. canonical lint                -- ``bun run lint`` (biome) INCLUDING
#      ``bun run lint:proto`` (protobuf lint);
#   3. host TypeScript               -- ``bunx tsc --noEmit``;
#   4. compatibility TypeScript      -- ``bun run check-types:compat``;
#   5. webview TypeScript            -- ``webview-ui`` ``bunx tsc --noEmit``;
#
# plus the webview production build and the production extension bundle.
#
# The qualification vocabulary below distinguishes the four dispositions the
# ACT requires. They are properties of a DELIVERY, not new states:
#
#   BEHAVIOR_QUALIFIED -- the behavioural witnesses passed (focused suites).
#   SOURCE_QUALIFIED   -- the canonical static gates above passed on the
#                         delivered source. THIS is what the gate establishes.
#   ARTIFACT_QUALIFIED -- an artifact exists whose bytes are bound to that
#                         source (identity + digest).
#   LIVE_QUALIFIED     -- the artifact was exercised live.
#
# Focused test success alone is BEHAVIOR_QUALIFIED. It never authorizes
# SOURCE_QUALIFIED, and SOURCE_QUALIFIED is a precondition of
# ARTIFACT_QUALIFIED.

CANONICAL_SOURCE_DELIVERY_GATE = "bun run vscode:prepublish"

CANONICAL_SOURCE_DELIVERY_CHECKS: tuple[str, ...] = (
    "generated_source_preparation:bun run sync-parser-helper",
    "generated_source_preparation:bun run protos",
    "canonical_lint:bun run lint",
    "canonical_lint:bun run lint:proto",
    "host_typescript:bunx tsc --noEmit",
    "compatibility_typescript:bun run check-types:compat",
    "webview_typescript:cd webview-ui && bunx tsc --noEmit",
)


# =============================================================================
# Mandatory VTK formal qualification stage
#   ACT-CLINEMM-VTK-CANONICAL-VSIX-BUILDER-INTEGRATION-01
# =============================================================================
#
# Every canonical dogfood VSIX build must be PRECEDED by successful formal
# qualification of its EXACT source subject. The operator does not invoke the
# formal gate separately: the existing builder does it, through the INCUMBENT
# canonical wrapper (``tools/formal-verification/qualify.sh``) inside the
# INCUMBENT pinned Nix development shell (``tools/formal-verification/flake.nix``).
#
# WHY THE WORKTREE, AND WHY THE SHELL SELECTOR IS RELATIVE. ``qualify.sh``
# derives its root from its own location and the gate derives ``ROOT`` from
# ``import.meta.dir``. Running the canonical command with ``cwd=<packaging
# worktree>`` therefore makes the PACKAGING WORKTREE the gate's root: the gate
# qualifies the bytes that are about to be packaged, not some other checkout.
#
# WHY NO ``--skip-vtk``. There is no bypass. The stage is mandatory for every
# delivered artifact, ``--force`` does not affect it, and an existing artifact
# or a cache hit cannot short-circuit it. A failed qualification publishes
# nothing.
#
# WHAT THIS STAGE IS *NOT*. It is not a new qualification framework: the gate,
# its pinned toolchain, its receipts and its exit codes are the incumbent ones.
# This module only (a) resolves the incumbent invocation, (b) refuses to
# proceed when any of its preconditions is unsatisfied, and (c) validates the
# receipt the gate itself emits through its own ``RECEIPT_OUT`` contract.

#: The stage identity recorded in the build receipt.
VTK_FORMAL_QUALIFICATION_STAGE = "vtk-formal-qualification"

#: The INCUMBENT pinned development shell, resolved relative to the packaging
#: worktree root (``nix develop path:./tools/formal-verification ...``).
VTK_FLAKE_REFERENCE = "path:./tools/formal-verification"

#: The INCUMBENT canonical gate entry point, relative to the worktree root.
VTK_GATE_SCRIPT = "tools/formal-verification/qualify.sh"

#: The pinned shell's own declaration, relative to the worktree root. Its
#: presence is what makes the environment pinned rather than ambient.
VTK_FLAKE_MANIFEST = "tools/formal-verification/flake.nix"

#: The gate's isolated Node dependency manifest/lockfile (git-ignored
#: ``node_modules`` is not carried by a detached worktree, so it is prepared
#: here, from the COMMITTED lockfile, inside the pinned shell).
VTK_DEPENDENCY_MANIFEST = "tools/formal-verification/package.json"
VTK_DEPENDENCY_LOCKFILE = "tools/formal-verification/package-lock.json"

#: The pinned translator the gate needs (``lsc``). Its absence is the honest
#: signal that the isolated dependency preparation has not happened yet.
VTK_TRANSLATOR = "tools/formal-verification/node_modules/.bin/lsc"

#: The gate's own durable-receipt contract (``RECEIPT_OUT``).
VTK_RECEIPT_ENV_VAR = "RECEIPT_OUT"

#: Where the gate writes its receipt INSIDE the packaging worktree. The receipt
#: is republished next to the artifact only once the artifact is finalized, so a
#: failed build publishes nothing.
VTK_QUALIFICATION_RECEIPT_FILENAME = ".vtk-qualification-receipt.json"

#: Suffix of the DURABLE republished receipt that sits next to a published
#: artifact. The artifact is advertised only together with this file.
VTK_RECEIPT_PUBLICATION_SUFFIX = ".vtk-receipt.json"

#: The complete canonical qualification runs the adversarial campaign too: the
#: required negative controls and the containment correspondence are part of
#: qualification, never an optional extra.
VTK_GATE_ARGUMENTS: tuple[str, ...] = ("--adversarial",)

#: The receipt scopes the complete canonical qualification must produce. This is
#: a set of REQUIRED EVIDENCE, not a step count: future mandatory gate steps are
#: covered automatically because the composed verdict can only be PASS when the
#: gate itself settled everything it required.
VTK_REQUIRED_QUALIFICATION_SCOPES: tuple[str, ...] = (
    "BASE_PROOF_QUALIFICATION",
    "EXECUTABLE_QUALIFICATION",
    "ADVERSARIAL_QUALIFICATION",
    "FINAL_COMPOSED_QUALIFICATION",
)
VTK_COMPOSED_SCOPE = "FINAL_COMPOSED_QUALIFICATION"
VTK_CORRESPONDENCE_EVIDENCE_KEY = "correspondence"

#: The toolchain identity fields the gate records in every receipt.
VTK_TOOLCHAIN_IDENTITY_FIELDS: tuple[str, ...] = (
    "dafny",
    "z3_path",
    "node",
    "bun",
    "lemmascript",
    "lockfile_sha256",
)

#: Placeholder values the incumbent gate emits when a toolchain probe could not
#: be answered (``vtk-qualify.ts`` ``toolVersion()`` / ``lockfile_sha256``).
#: They identify an UNRESOLVED toolchain, never a qualified one.
VTK_TOOLCHAIN_PLACEHOLDERS: frozenset = frozenset(
    {"unavailable", "unresolved", "unknown", "none", "null", ""}
)

#: The executed-correspondence population the incumbent gate's
#: ``checkFormalCorrespondence()`` reports. ``cases``/``keys`` are the compared
#: case population and ``outputsSha`` is the digest of the compared outputs
#: computed ONLY after every case was compared on BOTH sides, so a receipt
#: carrying them witnesses an executed differential rather than a skipped one.
VTK_CORRESPONDENCE_POPULATION_FIELDS: tuple[str, ...] = ("cases", "keys")
VTK_CORRESPONDENCE_DIGEST_FIELD = "outputsSha"

#: A production-source digest is a SHA-256 hex string. ``unavailable`` is the
#: gate's signal that it could NOT read the source.
_VTK_SHA256_RE = re.compile(r"\A[0-9a-f]{64}\Z")

#: The three qualification scopes a build receipt must keep DISTINCT. Successful
#: packaging never establishes live qualification.
VTK_SOURCE_QUALIFICATION_SCOPE = "VTK_SOURCE_QUALIFICATION"
VSIX_ARTIFACT_IDENTITY_SCOPE = "VSIX_ARTIFACT_IDENTITY"
LIVE_RUNTIME_QUALIFICATION_SCOPE = "LIVE_RUNTIME_QUALIFICATION"

#: Bounded execution budgets. A gate that does not conclude is a FAILURE, never
#: a smaller-looking success.
VTK_QUALIFICATION_TIMEOUT_SECONDS = 3_600
VTK_DEPENDENCY_TIMEOUT_SECONDS = 1_800

# ACT-CLINEMM-VTK-RID-C4-C1 — OPT-IN FAILURE CAPTURE (default OFF).
# When an explicit absolute capture directory is supplied, the builder writes
# its own manifest/context/stage records there and propagates the destination
# to the qualification gate + correspondence gate, which write raw per-seam and
# outer-gate evidence OUTSIDE the disposable worktree (so it survives cleanup).
# When no directory is supplied this is inert: no file, env var, argument, cwd
# or exit decision changes.
VTK_FAILURE_CAPTURE_ENV_VAR = "VTK_FAILURE_CAPTURE_DIR"
_FAILURE_CAPTURE_STAGE_LEDGER: Optional[Path] = None
_FAILURE_CAPTURE_ENV_ALLOWLIST: tuple[str, ...] = (
    "CI",
    "NO_COLOR",
    "FORCE_COLOR",
    "CLICOLOR",
    "CLICOLOR_FORCE",
    "COLORTERM",
    "TERM",
    "GITHUB_ACTIONS",
    "PATH",
    "NODE_PATH",
    "SHELL",
    "LANG",
    "LC_ALL",
    "TMPDIR",
    "VTK_FAILURE_CAPTURE_DIR",
    "RID_RUN_OUT",
    "RID_EVIDENCE_OUT",
)


def _capture_write(capture_dir: Optional[Path], relative_path: str, content: str) -> None:
    """Write one private capture file (0600 in 0700 dir). NEVER raises: a
    capture failure is reported but must never change a build decision."""
    if capture_dir is None:
        return
    try:
        target = capture_dir / relative_path
        target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        target.write_text(content, encoding="utf-8")
        try:
            os.chmod(target, 0o600)
        except OSError:
            pass
    except OSError as exc:
        print(
            f"WARNING: failure capture write failed ({relative_path}): {exc}",
            file=sys.stderr,
        )


def _capture_record_stage(
    argv: Sequence[str],
    cwd: Path,
    exit_code: Optional[int],
    started: float,
    error: Optional[str] = None,
) -> None:
    """Append one stage record when capture is active (module-level opt-in)."""
    if _FAILURE_CAPTURE_STAGE_LEDGER is None:
        return
    record = {
        "argv": list(argv),
        "cwd": str(cwd),
        "exit": exit_code,
        "duration_ms": int((time.monotonic() - started) * 1000),
        "error": error,
    }
    _capture_write(
        _FAILURE_CAPTURE_STAGE_LEDGER,
        "builder/stages.jsonl",
        json.dumps(record) + "\n",
    )


def _capture_append_stage(
    argv: Sequence[str],
    cwd: Path,
    exit_code: Optional[int],
    started: float,
    error: Optional[str] = None,
) -> None:
    if _FAILURE_CAPTURE_STAGE_LEDGER is None:
        return
    try:
        target = _FAILURE_CAPTURE_STAGE_LEDGER / "builder" / "stages.jsonl"
        target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        line = json.dumps(
            {
                "argv": list(argv),
                "cwd": str(cwd),
                "exit": exit_code,
                "duration_ms": int((time.monotonic() - started) * 1000),
                "error": error,
            }
        )
        with target.open("a", encoding="utf-8") as handle:
            handle.write(line + "\n")
        try:
            os.chmod(target, 0o600)
        except OSError:
            pass
    except OSError as exc:
        print(f"WARNING: failure capture stage record failed: {exc}", file=sys.stderr)


def _capture_tool_identity() -> dict:
    """Resolved executables + tool versions (non-secret host context)."""
    tools = ["git", "nix", "bun", "node", "npm", "dafny", "python3"]
    resolved = {name: shutil.which(name) for name in tools}
    versions: dict = {}
    for name in tools:
        exe = resolved.get(name)
        if not exe:
            versions[name] = "unavailable"
            continue
        try:
            probe = subprocess.run(
                [exe, "--version"],
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                timeout=10,
            )
            versions[name] = (probe.stdout or "").strip().splitlines()[0] if probe.stdout else "unavailable"
        except (OSError, subprocess.SubprocessError) as exc:
            versions[name] = f"probe_failed:{exc}"
    return {"resolved_executables": resolved, "versions": versions}


def _capture_allowlisted_env() -> dict:
    return {
        key: os.environ[key]
        for key in _FAILURE_CAPTURE_ENV_ALLOWLIST
        if key in os.environ
    }


def _capture_context() -> dict:
    return {
        "platform": sys.platform,
        "python": sys.version,
        "python_executable": sys.executable,
        "argv": list(sys.argv),
        "cwd": os.getcwd(),
        "stdout_isatty": bool(getattr(sys.stdout, "isatty", lambda: False)()),
        "stderr_isatty": bool(getattr(sys.stderr, "isatty", lambda: False)()),
        "cpu_count": os.cpu_count(),
        "env": _capture_allowlisted_env(),
    }


def _write_capture_manifest(capture_dir: Path) -> None:
    """Write SHA-256 hashes of EVERY captured file (best effort, never raises)."""
    try:
        entries: dict = {}
        for path in sorted(capture_dir.rglob("*")):
            if not path.is_file():
                continue
            try:
                entries[str(path.relative_to(capture_dir))] = compute_sha256(path)
            except OSError:
                continue
        _capture_write(
            capture_dir,
            "builder/file-hashes.json",
            json.dumps(entries, indent=2, sort_keys=True) + "\n",
        )
    except OSError as exc:
        print(f"WARNING: failure capture manifest failed: {exc}", file=sys.stderr)


def vtk_qualification_command() -> list[str]:
    """The INCUMBENT canonical formal-qualification invocation.

    Shape (as documented by ``tools/formal-verification/README.md``):

        nix develop path:./tools/formal-verification \\
          --command bash tools/formal-verification/qualify.sh --adversarial

    ``--adversarial`` is passed because the canonical packaging gate is the
    COMPLETE qualification: the required negative controls are part of it.
    """
    return [
        "nix",
        "develop",
        VTK_FLAKE_REFERENCE,
        "--command",
        "bash",
        VTK_GATE_SCRIPT,
        *VTK_GATE_ARGUMENTS,
    ]


def vtk_dependency_command() -> list[str]:
    """Prepare the gate's isolated Node dependencies from its COMMITTED lockfile.

    ``tools/formal-verification/node_modules`` is git-ignored and therefore
    absent from a detached packaging worktree, while the gate requires the
    pinned ``lsc`` translator. ``npm ci`` (not ``npm install``) keeps the
    preparation lockfile-authoritative, mirroring the builder's own
    ``bun install --frozen-lockfile`` discipline. ``npm`` comes from the pinned
    shell, never from an ambient installation.
    """
    return [
        "nix",
        "develop",
        VTK_FLAKE_REFERENCE,
        "--command",
        "npm",
        "ci",
        "--no-audit",
        "--no-fund",
        "--prefix",
        "tools/formal-verification",
    ]


def _default_run_vtk(
    argv: Sequence[str],
    cwd: Path,
    env: Mapping[str, str],
    *,
    timeout_seconds: int,
) -> int:
    """Run one formal-toolchain command in the caller's environment.

    The child inherits stdout/stderr so the gate's RAW output stays in the build
    log through the existing logging mechanism. A timeout or an unstartable
    command is a hard failure — never a smaller-looking success.
    """
    print("+", " ".join(argv), "(cwd=" + str(cwd) + ")", file=sys.stderr)
    _started = time.monotonic()
    try:
        completed = subprocess.run(
            list(argv),
            cwd=cwd,
            env=dict(env),
            text=True,
            timeout=timeout_seconds,
        )
    except subprocess.TimeoutExpired as exc:
        _capture_append_stage(argv, cwd, None, _started, error="timeout")
        raise BuildError(
            "HALT_VTK_QUALIFICATION_TIMEOUT: the mandatory formal qualification "
            f"stage did not conclude within {timeout_seconds}s: {' '.join(argv)}"
        ) from exc
    except OSError as exc:
        _capture_append_stage(argv, cwd, None, _started, error=str(exc))
        raise BuildError(
            "HALT_VTK_GATE_NOT_EXECUTABLE: cannot start the mandatory formal "
            f"qualification command {' '.join(argv)}: {exc}"
        ) from exc
    _capture_append_stage(argv, cwd, completed.returncode, _started)
    return completed.returncode


def _execute_vtk(
    argv: Sequence[str],
    cwd: Path,
    env: Mapping[str, str],
    *,
    runner: Optional[Callable[[Sequence[str], Path, Mapping[str, str]], int]],
    timeout_seconds: int,
) -> int:
    """Execute one formal-toolchain command through the injected seam or the host.

    The seam replaces ONLY subprocess execution: every precondition, every
    receipt validation and every source-identity check below still runs.
    """
    if runner is not None:
        try:
            return int(runner(argv, cwd, env))
        except subprocess.TimeoutExpired as exc:
            # A gate that does not CONCLUDE is a timeout, never an
            # unstartable command: the two are distinct dispositions and the
            # classification must not conflate them.
            raise BuildError(
                "HALT_VTK_QUALIFICATION_TIMEOUT: the mandatory formal "
                f"qualification stage did not conclude ({' '.join(argv)}): {exc}"
            ) from exc
        except (subprocess.SubprocessError, OSError) as exc:
            raise BuildError(
                "HALT_VTK_GATE_NOT_EXECUTABLE: the mandatory formal "
                f"qualification command {' '.join(argv)} did not conclude: {exc}"
            ) from exc
    return _default_run_vtk(argv, cwd, env, timeout_seconds=timeout_seconds)


def _vtk_is_placeholder(value) -> bool:
    """True when a recorded toolchain field identifies NO resolved toolchain."""
    if not isinstance(value, str):
        return True
    return value.strip().lower() in VTK_TOOLCHAIN_PLACEHOLDERS


def _vtk_assert_executed_correspondence(executables: dict, where: str) -> None:
    """Require the receipt's correspondence to witness EXECUTION.

    The incumbent gate reports the summary produced by
    ``checkFormalCorrespondence()`` only after the reference AND the production
    differential both ran and every declared case was compared on BOTH sides. A
    receipt carrying ``null``, an empty mapping, a zero population or no
    compared-output digest therefore describes a SKIPPED correspondence, which
    must never gate packaging. This validates the INCUMBENT contract; it does
    not re-implement the qualification.
    """
    if VTK_CORRESPONDENCE_EVIDENCE_KEY not in executables:
        raise BuildError(
            "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the formal containment "
            "correspondence did not run (its evidence is absent from the "
            f"{where} receipt); a skipped correspondence step must not gate "
            "packaging."
        )
    correspondence = executables.get(VTK_CORRESPONDENCE_EVIDENCE_KEY)
    if not isinstance(correspondence, dict) or not correspondence:
        raise BuildError(
            "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the formal containment "
            f"correspondence evidence in the {where} receipt is "
            f"{correspondence!r} — not an executed-correspondence population. A "
            "correspondence that produced no executed case population is not "
            "evidence."
        )
    for field in VTK_CORRESPONDENCE_POPULATION_FIELDS:
        count = correspondence.get(field)
        if not isinstance(count, int) or isinstance(count, bool) or count <= 0:
            raise BuildError(
                "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the formal containment "
                f"correspondence in the {where} receipt reports {field}={count!r}; "
                "an executed correspondence must compare a positive case "
                "population on both sides."
            )
    digest = correspondence.get(VTK_CORRESPONDENCE_DIGEST_FIELD)
    if not isinstance(digest, str) or not _VTK_SHA256_RE.match(digest):
        raise BuildError(
            "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the formal containment "
            f"correspondence in the {where} receipt carries no compared-output "
            f"digest ({VTK_CORRESPONDENCE_DIGEST_FIELD}={digest!r}); without it "
            "the correspondence is not bound to the outputs it compared."
        )


def _vtk_assert_complete_identity(composed: dict, receipt_path: Path) -> None:
    """Require COMPLETE toolchain and source identity on the composed receipt.

    A verdict is only meaningful when the receipt names the toolchain that
    produced it and the exact production source it qualified. The gate's own
    ``unavailable`` / ``unresolved`` placeholders and absent fields identify an
    unresolved subject, so they are refused exactly like a missing receipt.
    """
    unresolved = [
        field
        for field in VTK_TOOLCHAIN_IDENTITY_FIELDS
        if _vtk_is_placeholder(composed.get(field))
    ]
    if unresolved:
        raise BuildError(
            "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the composed formal "
            f"qualification receipt at {receipt_path} does not identify the "
            "toolchain that qualified the subject (unresolved: "
            f"{', '.join(unresolved)}). An unidentified toolchain must not gate "
            "packaging."
        )
    lockfile_digest = composed.get("lockfile_sha256")
    if not isinstance(lockfile_digest, str) or not _VTK_SHA256_RE.match(
        lockfile_digest
    ):
        raise BuildError(
            "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the composed formal "
            f"qualification receipt at {receipt_path} records no pinned "
            f"lockfile digest (lockfile_sha256={lockfile_digest!r})."
        )
    source_digest = composed.get("production_source_sha256")
    if not isinstance(source_digest, str) or not _VTK_SHA256_RE.match(source_digest):
        raise BuildError(
            "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the composed formal "
            f"qualification receipt at {receipt_path} does not bind any "
            f"production source (production_source_sha256={source_digest!r})."
        )
    production_sources = composed.get("production_sources")
    if not isinstance(production_sources, dict) or not production_sources:
        raise BuildError(
            "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the composed formal "
            f"qualification receipt at {receipt_path} enumerates no production "
            "sources, so the qualified subject is unidentified."
        )
    unidentified = [
        relative
        for relative, digest in production_sources.items()
        if not isinstance(relative, str)
        or not isinstance(digest, str)
        or (
            # The gate's own ``unavailable`` marker is a REAL refusal, but it is
            # classified more precisely by the exact-subject binding in
            # ``run_vtk_formal_qualification`` ("the qualification could not read
            # this source, so the subject is unbound"). Everything else that is
            # not a SHA-256 digest is a malformed receipt and is refused here.
            digest != "unavailable"
            and not _VTK_SHA256_RE.match(digest)
        )
    ]
    if unidentified:
        raise BuildError(
            "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the composed formal "
            f"qualification receipt at {receipt_path} records production "
            "source(s) without a readable digest: "
            f"{', '.join(str(s) for s in unidentified[:3])}."
        )



def verify_vtk_qualification_receipt(receipt_path: Path) -> dict:
    """Validate the receipt the INCUMBENT gate emitted through ``RECEIPT_OUT``.

    Fail-closed on: a missing receipt, a malformed receipt, ANY non-PASS
    verdict, a missing required scope, a composed verdict that does not claim
    the adversarial campaign, a composed verdict without MEANINGFUL EXECUTED
    containment correspondence evidence, a composed verdict with an INCOMPLETE
    toolchain identity or an unidentified production source, and a receipt that
    binds no production source.

    The required-scope set is EVIDENCE presence, not a step count: a future
    mandatory gate step is automatically covered because the gate itself can
    only compose a PASS after every check it requires has settled.

    This validates the INCUMBENT receipt contract (``vtk-qualify.ts``); it never
    re-implements the qualification and never repairs a receipt.
    """
    if not receipt_path.is_file():
        raise BuildError(
            "HALT_VTK_QUALIFICATION_EVIDENCE_MISSING: the mandatory formal "
            f"qualification produced no receipt at {receipt_path}. A build "
            "without formal qualification evidence must not proceed."
        )
    try:
        receipts = json.loads(receipt_path.read_text())
    except (OSError, ValueError) as exc:
        raise BuildError(
            "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the formal qualification "
            f"receipt at {receipt_path} is unreadable or malformed: {exc}"
        ) from exc
    if not isinstance(receipts, list) or not receipts:
        raise BuildError(
            "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the formal qualification "
            f"receipt at {receipt_path} is not a non-empty receipt list."
        )

    by_scope: dict = {}
    for entry in receipts:
        if not isinstance(entry, dict):
            raise BuildError(
                "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the formal "
                f"qualification receipt at {receipt_path} contains a "
                "non-object entry."
            )
        scope = entry.get("scope")
        verdict = entry.get("verdict")
        if not isinstance(scope, str) or not scope:
            raise BuildError(
                "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the formal "
                f"qualification receipt at {receipt_path} has an entry with no "
                "scope identity."
            )
        if verdict != "PASS":
            boundary = entry.get("boundary")
            raise BuildError(
                "HALT_VTK_QUALIFICATION_FAILED: the mandatory formal "
                f"qualification did not pass ({scope} verdict={verdict!r}"
                + (f", boundary={boundary}" if boundary else "")
                + "). No artifact may be published from unqualified source."
            )
        if scope in by_scope:
            raise BuildError(
                "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the formal "
                f"qualification receipt at {receipt_path} reports scope {scope} "
                "more than once."
            )
        by_scope[scope] = entry

    missing = [s for s in VTK_REQUIRED_QUALIFICATION_SCOPES if s not in by_scope]
    if missing:
        raise BuildError(
            "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the mandatory formal "
            f"qualification did not settle {', '.join(missing)} "
            "(complete canonical qualification is required)."
        )

    composed = by_scope[VTK_COMPOSED_SCOPE]
    if composed.get("adversarial_settled") is not True:
        raise BuildError(
            "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the composed formal "
            "qualification receipt does not claim the mandatory adversarial "
            "campaign; a partial qualification must not gate packaging."
        )
    executables = composed.get("executables")
    if not isinstance(executables, dict):
        raise BuildError(
            "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the composed formal "
            "qualification receipt carries no executable qualification "
            "population."
        )
    _vtk_assert_executed_correspondence(executables, "composed")
    _vtk_assert_complete_identity(composed, receipt_path)
    return {
        "scopes": sorted(by_scope),
        "toolchain_identity": {
            field: composed.get(field) for field in VTK_TOOLCHAIN_IDENTITY_FIELDS
        },
        "production_source_sha256": composed["production_source_sha256"],
        "production_sources": composed["production_sources"],
        "generated_by": composed.get("generated_by"),
    }

def _assert_vtk_subject_present(stage: Path) -> None:
    """Fail closed unless the packaging worktree carries the pinned shell+gate."""
    for relative in (VTK_FLAKE_MANIFEST, VTK_GATE_SCRIPT):
        candidate = stage / relative
        if not candidate.is_file():
            raise BuildError(
                "HALT_VTK_SUBJECT_INCOMPLETE: the packaging worktree being "
                f"qualified does not carry {relative}. The mandatory formal "
                "qualification cannot run against an incomplete subject."
            )


def prepare_vtk_toolchain_dependencies(
    stage: Path,
    *,
    run_vtk: Optional[Callable[[Sequence[str], Path, Mapping[str, str]], int]] = None,
    timeout_seconds: int = VTK_DEPENDENCY_TIMEOUT_SECONDS,
) -> Optional[dict]:
    """Prepare the gate's isolated Node dependencies inside the pinned shell.

    Runs ONLY when the pinned translator is absent, and always from the
    COMMITTED lockfile. A preparation failure is a hard failure: the builder
    never falls back to an ambient translator and never silently updates the
    pinned toolchain.
    """
    if (stage / VTK_TRANSLATOR).exists():
        return None
    for relative in (VTK_DEPENDENCY_MANIFEST, VTK_DEPENDENCY_LOCKFILE):
        if not (stage / relative).is_file():
            raise BuildError(
                "HALT_VTK_DEPENDENCY_PREPARATION_FAILED: the packaging worktree "
                f"does not carry {relative}, so the formal gate's isolated "
                "toolchain dependencies cannot be prepared."
            )
    argv = vtk_dependency_command()
    exit_code = _execute_vtk(
        argv,
        stage,
        dict(os.environ),
        runner=run_vtk,
        timeout_seconds=timeout_seconds,
    )
    if exit_code != 0:
        raise BuildError(
            "HALT_VTK_DEPENDENCY_PREPARATION_FAILED: preparing the formal "
            f"gate's isolated toolchain dependencies failed (exit {exit_code}): "
            f"{' '.join(argv)}"
        )
    if not (stage / VTK_TRANSLATOR).exists():
        raise BuildError(
            "HALT_VTK_TOOLCHAIN_UNAVAILABLE: the pinned formal translator "
            f"{VTK_TRANSLATOR} is still absent after dependency preparation; "
            "the gate must not run against an ambient toolchain."
        )
    return {"command": " ".join(argv), "status": "PASS"}


def run_vtk_formal_qualification(
    stage: Path,
    *,
    source_head: str,
    source_tree: str,
    receipt_path: Path,
    run_vtk: Optional[Callable[[Sequence[str], Path, Mapping[str, str]], int]] = None,
    run_cmd: Optional[Callable[[Sequence[str], Path], str]] = None,
    which: Optional[Callable[[str], Optional[str]]] = None,
    timeout_seconds: int = VTK_QUALIFICATION_TIMEOUT_SECONDS,
    failure_capture_dir: Optional[Path] = None,
) -> dict:
    """THE MANDATORY STAGE: formally qualify the exact packaging subject.

    Invoked inside the packaging worktree, after the dependency preparation the
    gate genuinely requires and before any packaging or artifact publication.

    Fail-closed on: Nix unavailable, a worktree without the pinned shell+gate, an
    unstartable gate, a non-zero gate exit, a missing/invalid receipt, a
    composed verdict that is not PASS, a skipped correspondence step, a missing
    adversarial campaign, a source-identity mismatch between the qualified
    subject and the packaging subject, and a gate production-source digest that
    disagrees with the worktree being packaged.

    Never falls back to an ambient Dafny/Bun/Node/solver installation and never
    updates the pinned toolchain.
    """
    resolver = which or shutil.which
    if not resolver("nix"):
        raise BuildError(
            "HALT_VTK_TOOLCHAIN_UNAVAILABLE: `nix` is not available, so the "
            "pinned formal-qualification environment cannot be instantiated. "
            "Canonical packaging requires the pinned toolchain; there is no "
            "ambient fallback."
        )

    _assert_vtk_subject_present(stage)

    dependency_preparation = prepare_vtk_toolchain_dependencies(
        stage,
        run_vtk=run_vtk,
    )

    argv = vtk_qualification_command()
    receipt_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        receipt_path.unlink()
    except FileNotFoundError:
        pass
    env = dict(os.environ)
    env[VTK_RECEIPT_ENV_VAR] = str(receipt_path)
    # ACT-CLINEMM-VTK-RID-C4-C1: opt-in failure capture propagates to the gate
    # and correspondence child. Absent capture dir => environment UNCHANGED.
    if failure_capture_dir is not None:
        env[VTK_FAILURE_CAPTURE_ENV_VAR] = str(failure_capture_dir)

    started = time.monotonic()
    exit_code = _execute_vtk(
        argv,
        stage,
        env,
        runner=run_vtk,
        timeout_seconds=timeout_seconds,
    )
    duration_ms = int((time.monotonic() - started) * 1000)
    if exit_code != 0:
        raise BuildError(
            "HALT_VTK_QUALIFICATION_FAILED: the mandatory formal qualification "
            f"of the packaging subject failed (exit {exit_code}): "
            f"{' '.join(argv)}"
        )

    validated = verify_vtk_qualification_receipt(receipt_path)

    # EXACT-SUBJECT BINDING (1/2): the worktree that was qualified is still the
    # worktree being packaged.
    capturing = run_cmd or _default_run
    staged_head = capturing(["git", "rev-parse", "HEAD"], stage)
    if staged_head != source_head:
        raise BuildError(
            "HALT_VTK_QUALIFICATION_SOURCE_MISMATCH: the formally qualified "
            f"source identity ({staged_head}) differs from the packaging "
            f"subject identity ({source_head})."
        )
    staged_tree = capturing(["git", "rev-parse", "HEAD^{tree}"], stage)
    if staged_tree != source_tree:
        raise BuildError(
            "HALT_VTK_QUALIFICATION_SOURCE_MISMATCH: the formally qualified "
            f"source tree ({staged_tree}) differs from the packaging subject "
            f"tree ({source_tree})."
        )

    # EXACT-SUBJECT BINDING (2/2): every production source the gate reports
    # having qualified digests to the bytes present in the packaging subject.
    # The gate enumerates the paths it actually read; a disagreement means the
    # qualification does not describe these bytes.
    for relative, digest in validated["production_sources"].items():
        if not isinstance(relative, str) or not isinstance(digest, str):
            raise BuildError(
                "HALT_VTK_QUALIFICATION_EVIDENCE_INVALID: the formal "
                "qualification receipt names a malformed production source "
                f"entry: {relative!r} -> {digest!r}"
            )
        if digest == "unavailable":
            raise BuildError(
                "HALT_VTK_QUALIFICATION_SUBJECT_UNBOUND: the formal "
                f"qualification could not read production source {relative}, "
                "so the qualified subject is not bound to these bytes."
            )
        staged_source = stage / relative
        if not staged_source.is_file():
            raise BuildError(
                "HALT_VTK_QUALIFICATION_SOURCE_MISMATCH: the formally "
                f"qualified production source {relative} is absent from the "
                "packaging subject."
            )
        current = compute_sha256(staged_source)
        if current != digest:
            raise BuildError(
                "HALT_VTK_QUALIFICATION_SOURCE_MISMATCH: the formally "
                f"qualified production source {relative} does not match the "
                f"packaging subject (qualified={digest[:12]}... "
                f"packaged={current[:12]}...)."
            )

    return {
        "stage": VTK_FORMAL_QUALIFICATION_STAGE,
        "status": "PASS",
        "command": " ".join(argv),
        "exit_code": exit_code,
        "duration_ms": duration_ms,
        "toolchain_identity": validated["toolchain_identity"],
        "receipt_path": str(receipt_path),
        "receipt_sha256": compute_sha256(receipt_path),
        "scopes": validated["scopes"],
        "production_source_sha256": validated["production_source_sha256"],
        "dependency_preparation": dependency_preparation,
        "source_head": source_head,
        "source_tree": source_tree,
    }


# =============================================================================
# Pure helpers (DOGFOOD-testable without Bun / VSCE side-effects)
# =============================================================================





def derive_dogfood_version(source_version: str, short_sha: str) -> str:
    """Return ``f"{source_version}-{short_sha}"``. Used by DOGFOOD02.

    Pure — no IO, no string mutation of the source version.
    """
    if not source_version:
        raise BuildError("source version is empty")
    if not short_sha:
        raise BuildError("short SHA is empty")
    return f"{source_version}-{short_sha}"


def write_build_provenance(
    stage_apps_vscode: Path,
    *,
    source_head: str,
    extension_version: str,
    source_package_path: str,
    source_package_sha256: str,
    source_package_bytes: int,
    bundled_extension_sha256: str,
    source_tree: str,
    vtk_qualification: Optional[dict] = None,
) -> Path:
    """Write the existing build-provenance artifact into the staged extension.

    This is the artifact already read by the automatic-incident runtime. It
    binds the installed bytes to the exact source HEAD and source package
    manifest used by the isolated build.

    ACT-CLINEMM-SOURCE-QUALIFICATION-CLOSURE-01: the provenance also records
    the SOURCE QUALIFICATION of the delivered bytes -- the canonical
    source-delivery gate that produced them. The artifact therefore carries
    its own statement of HOW it was qualified, so a consumer can distinguish
    a source-qualified artifact from an unqualified one without consulting
    an external report.

    ACT-CLINEMM-SOURCE-QUALIFICATION-CLOSURE-01-CORRECTION01 (C1 P1.1):
    ``source_tree`` is now REQUIRED. A source-qualified artifact must bind
    itself to the exact source tree whose bytes passed the canonical gate;
    an optional tree made the qualification statement partially
    unconditional. The writer is only ever reached from the orchestrator
    AFTER ``run_canonical_build`` returned successfully, so the required
    argument is always available there.

    ACT-CLINEMM-VTK-CANONICAL-VSIX-BUILDER-INTEGRATION-01: the provenance also
    records the FORMAL qualification of the same source subject -- the VTK
    stage the canonical builder now runs before packaging. The three
    qualification scopes stay DISTINCT: ``qualificationScopes`` names
    VTK_SOURCE_QUALIFICATION (established here, from the gate's own receipt),
    VSIX_ARTIFACT_IDENTITY (bound by the CLI build receipt once the bytes
    exist) and LIVE_RUNTIME_QUALIFICATION (NEVER claimed by packaging).
    """
    provenance = {
        "schemaVersion": 1,
        "sourceHead": source_head,
        "extensionVersion": extension_version,
        "sourcePackagePath": source_package_path,
        "sourcePackageSha256": source_package_sha256,
        "sourcePackageBytes": source_package_bytes,
        "bundledExtensionSha256": bundled_extension_sha256,
        # SOURCE_QUALIFIED: the canonical static gates ran, on this exact
        # staged source, as part of producing these bytes.
        "sourceQualification": "SOURCE_QUALIFIED",
        "sourceQualificationGate": CANONICAL_SOURCE_DELIVERY_GATE,
        "sourceQualificationChecks": list(CANONICAL_SOURCE_DELIVERY_CHECKS),
        # ACT-CLINEMM-SOURCE-QUALIFICATION-CLOSURE-01-CORRECTION01 (C1 P1.1):
        # the source tree is unconditionally bound, so a qualified artifact
        # can never omit the identity of the tree that was qualified.
        "sourceTree": source_tree,
        # ACT-CLINEMM-VTK-CANONICAL-VSIX-BUILDER-INTEGRATION-01:
        # the formal qualification of the SAME source subject.
        "qualificationScopes": {
            VTK_SOURCE_QUALIFICATION_SCOPE: (
                "PASS" if vtk_qualification else "ABSENT"
            ),
            VSIX_ARTIFACT_IDENTITY_SCOPE: "BOUND_BY_BUILD_RECEIPT",
            LIVE_RUNTIME_QUALIFICATION_SCOPE: "NOT_CLAIMED",
        },
    }
    if vtk_qualification is not None:
        provenance["vtkQualification"] = {
            "stage": vtk_qualification.get("stage"),
            "status": vtk_qualification.get("status"),
            "command": vtk_qualification.get("command"),
            "exitCode": vtk_qualification.get("exit_code"),
            "durationMs": vtk_qualification.get("duration_ms"),
            "toolchainIdentity": vtk_qualification.get("toolchain_identity"),
            "gateReceiptSha256": vtk_qualification.get("receipt_sha256"),
            "gateReceiptScopes": vtk_qualification.get("scopes"),
            "productionSourceSha256": vtk_qualification.get(
                "production_source_sha256"
            ),
            "qualifiedSourceHead": vtk_qualification.get("source_head"),
            "qualifiedSourceTree": vtk_qualification.get("source_tree"),
        }
    output = stage_apps_vscode / "build-provenance.json"
    output.write_text(json.dumps(provenance, indent=2) + "\n")
    return output


def read_vsix_package_version(vsix_path: Path) -> str:
    """Read the installed extension version from the VSIX's package.json."""
    try:
        with zipfile.ZipFile(vsix_path) as z:
            data = json.loads(z.read("extension/package.json").decode("utf-8"))
    except (OSError, zipfile.BadZipFile, KeyError, json.JSONDecodeError) as exc:
        raise BuildError(f"cannot read installed package manifest from {vsix_path}: {exc}")
    version = data.get("version")
    if not isinstance(version, str) or not version:
        raise BuildError(f"installed package manifest has no version in {vsix_path}")
    return version


def read_vsix_bundle_bytes(vsix_path: Path) -> bytes:
    """Read the compiled extension runtime bytes from the VSIX."""
    try:
        with zipfile.ZipFile(vsix_path) as z:
            return z.read(_VSIX_ENTRY_NAME)
    except (OSError, zipfile.BadZipFile, KeyError) as exc:
        raise BuildError(f"cannot read compiled extension runtime from {vsix_path}: {exc}")


def verify_installed_version_identity(
    vsix_path: Path,
    expected_version: str,
    runtime_version: str,
) -> None:
    """Fail closed unless installed manifest and compiled runtime agree.

    The runtime version is supplied by the packaging caller after it
    inspects the compiled bundle. The VSIX manifest and installed package
    manifest are independently read from the artifact.
    """
    installed_version = read_vsix_package_version(vsix_path)
    if installed_version != expected_version:
        raise BuildError(
            f"installed package version mismatch: {installed_version} != {expected_version}"
        )
    if runtime_version != expected_version:
        raise BuildError(
            f"compiled runtime version mismatch: {runtime_version} != {expected_version}"
        )


def extract_runtime_version(bundle_bytes: bytes) -> str:
    """Extract the package version compiled into the extension runtime.

    esbuild inlines the staged JSON package manifest into the runtime
    bundle. The imported manifest object contains the literal `version`
    property, so this reads the compiled identity without executing the
    extension.
    """
    text = bundle_bytes.decode("utf-8", errors="replace")
    # esbuild's JSON loader emits the imported manifest as a minified
    # JavaScript object. Anchor on the extension's package name so an
    # unrelated `version:` property earlier in the bundle cannot be
    # mistaken for the compiled package version.
    match = re.search(
        r'\bname\s*:\s*["\']clinemm["\']\s*,\s*'
        r'(?:displayName\s*:\s*["\'][^"\']*["\']\s*,\s*)?'
        r'(?:description\s*:\s*["\'][^"\']*["\']\s*,\s*)?'
        r'version\s*:\s*["\']([^"\']+)["\']',
        text,
    )
    if not match:
        raise BuildError("compiled extension runtime does not contain an inlined package version")
    return match.group(1)


def read_package_version(package_json: Path) -> str:
    """Read the ``version`` field from a package.json. Pure (file IO
    only, no mutation). DOGFOOD03 uses this to assert the source
    manifest's value before any stage work is done."""
    try:
        data = json.loads(package_json.read_text())
    except (OSError, json.JSONDecodeError) as exc:
        raise BuildError(f"cannot read {package_json}: {exc}")
    version = data.get("version")
    if not isinstance(version, str) or not version:
        raise BuildError(f"version missing or empty in {package_json}")
    return version


def write_package_version(package_json: Path, version: str) -> None:
    """Write the ``version`` field of a package.json, preserving all
    other keys and the file's trailing newline shape. Used on the
    *staged* manifest only — DOGFOOD04 / DOGFOOD04b.

    ACT-CLINEMM-REPRODUCIBLE-DOGFOOD-VSIX01-CORRECTION01 (P0):
    fail closed if the staged manifest is missing. A missing
    ``apps/vscode/package.json`` in a detached worktree is a hard
    error condition (wrong worktree, wrong repo layout, failed
    checkout, bad path, corrupted subject) — the build must stop at
    the first broken authority rather than manufacture a stub and
    push on. Tests must create realistic staged fixtures; this is
    NOT a convenience for synthesising empty worktrees.
    """
    if not package_json.is_file():
        raise BuildError(
            f"staged package.json missing: {package_json} — "
            "refusing to fabricate a manifest for a release build"
        )
    try:
        data = json.loads(package_json.read_text())
    except (OSError, json.JSONDecodeError) as exc:
        raise BuildError(f"cannot read {package_json}: {exc}")
    data["version"] = version
    try:
        package_json.write_text(json.dumps(data, indent=2) + "\n")
    except OSError as exc:
        raise BuildError(f"cannot write {package_json}: {exc}")


def disable_vscode_prepublish_hook(package_json: Path) -> None:
    """Replace ``scripts["vscode:prepublish"]`` with a no-op in the
    *staged* package.json. Used on the staged manifest only.

    Why: ``@vscode/vsce package`` automatically invokes the
    package's ``vscode:prepublish`` npm script (NPM lifecycle
    integration). The dogfood orchestrator already ran the real
    prepublish exactly once via :func:`run_canonical_build`; the
    hook must be neutralised in the STAGED copy before ``vsce
    package`` re-runs it across a mutation boundary that has
    since introduced compiler-generated runtime assets (which
    would trip the linter). This is a *stage-only* mutation;
    the source tree's package.json is never touched.

    CORRECTION04 originally scoped this to the ``skip_typecheck``
    shortcut only (where the second prepublish would also
    re-trigger the typecheck gate). CORRECTION06 widened it to
    UNCONDITIONAL — the gate-vsce duplication is a structural
    defect, not a typecheck-shortcut defect, and it bites any
    post-Elm-build package.

    This is a sibling to :func:`write_package_version` -- same
    staging-only invariant. The staged package.json is captured
    by DOGFOOD03b before, and asserted after, this mutation.

    ACT-CLINEMM-REPRODUCIBLE-DOGFOOD-VSIX01-CORRECTION06.
    """
    if not package_json.is_file():
        raise BuildError(
            f"staged package.json missing: {package_json} -- "
            "refusing to neuter a non-existent prepublish hook"
        )
    try:
        data = json.loads(package_json.read_text())
    except (OSError, json.JSONDecodeError) as exc:
        raise BuildError(f"cannot read {package_json}: {exc}")
    scripts = data.setdefault("scripts", {})
    if "vscode:prepublish" in scripts:
        scripts["vscode:prepublish"] = "true"
    try:
        package_json.write_text(json.dumps(data, indent=2) + "\n")
    except OSError as exc:
        raise BuildError(f"cannot write {package_json}: {exc}")


def short_sha_from_head(repo: Path, *, run_cmd: Optional[Callable[[Sequence[str], Path], str]] = None) -> str:
    """Return ``git rev-parse --short=9 HEAD``. The only IO is the git
    invocation, which can be swapped for a test double via ``run_cmd``."""
    runner = run_cmd or _default_run
    return runner(["git", "rev-parse", "--short=9", "HEAD"], repo)


def full_sha_from_head(repo: Path, *, run_cmd: Optional[Callable[[Sequence[str], Path], str]] = None) -> str:
    """Return ``git rev-parse HEAD`` (full SHA). Same test-double
    protocol as :func:`short_sha_from_head`."""
    runner = run_cmd or _default_run
    return runner(["git", "rev-parse", "HEAD"], repo)


def tree_sha_from_head(repo: Path, *, run_cmd: Optional[Callable[[Sequence[str], Path], str]] = None) -> str:
    """Return ``git rev-parse HEAD^{tree}`` (the tree identity of the
    delivered source). Same test-double protocol as
    :func:`short_sha_from_head`."""
    runner = run_cmd or _default_run
    return runner(["git", "rev-parse", "HEAD^{tree}"], repo)


def assert_clean_worktree(
    repo: Path,
    *,
    status_output: Optional[str] = None,
) -> None:
    """Fail-closed clean-tree check. DOGFOOD01.

    Pass ``status_output`` from a test (or any pre-computed
    ``git status --porcelain`` string). Empty/whitespace = clean;
    anything else = dirty = BuildError.
    """
    if status_output is None:
        status_output = _default_run(
            ["git", "status", "--porcelain=v1", "--untracked-files=all"], repo
        )
    if status_output.strip():
        raise BuildError(
            "source worktree is dirty; commit/stash first:\n" + status_output
        )


def assert_clean_worktree_equal(
    repo: Path,
    *,
    expected_status: str,
    run_cmd: Optional[Callable[[Sequence[str], Path], str]] = None,
) -> None:
    """D03 / DOGFOOD03b: re-assert the canonical worktree is in the
    same clean state it was in *before* the build started.

    ACT-CLINEMM-REPRODUCIBLE-DOGFOOD-VSIX01-CORRECTION01 (P1).
    Snapshots ``expected_status`` (the porcelain output captured before
    the build) and re-runs ``git status --porcelain=v1
    --untracked-files=all`` after the build. Any difference between the
    two outputs — including a previously-clean tree becoming dirty —
    raises :class:`BuildError`. This catches mutations to *any* path
    in the canonical tree, not just ``package.json``.
    """
    runner = run_cmd or _default_run
    current_status = runner(
        ["git", "status", "--porcelain=v1", "--untracked-files=all"], repo
    )
    if current_status != expected_status:
        raise BuildError(
            "canonical worktree mutated during build.\n"
            f"  before:\n{expected_status or '    (clean)'}\n"
            f"  after:\n{current_status or '    (clean)'}"
        )


# =============================================================================
# VSIX inspection (DOGFOOD05..07 — pure after a vsix on disk exists)
# =============================================================================


_CANONICAL_KERNEL_FINGERPRINT_SCRIPT = "scripts/kernel-build-inputs.mjs"

# ACT-CLINEMM-DEV-02A-C4-C2 (F78): the headless host entrypoint release
# preparation runs (via `bun`) to reuse the incumbent kernel capability probe.
# It lives beside `kernel-build-inputs.mjs` under the kernel's `scripts/` tree and
# is present in any full worktree checkout.
_KERNEL_CAPABILITY_PROBE_SCRIPT = "scripts/probe-staged-kernel-capabilities.ts"

# ACT-CLINEMM-DEV-02A-C4 (F64): the provenance schema this release-preparation
# validator implements. It MUST track
# `apps/vscode/elm/task-work-ledger/scripts/kernel-build-inputs.mjs`
# (`TWL_KERNEL_PROVENANCE_SCHEMA_VERSION`) — a document from a schema the
# validator does not implement is refused rather than reinterpreted.
_TWL_KERNEL_PROVENANCE_SCHEMA_VERSION = 1



def _resolve_kernel_fingerprint_runtime() -> Optional[str]:
    """The JS runtime used to invoke the kernel's OWN fingerprint module."""
    for candidate in ("node", "bun"):
        resolved = shutil.which(candidate)
        if resolved:
            return resolved
    return None


def _recompute_staged_kernel_build_inputs(
    *,
    kernel: dict,
    stage_apps_vscode: Path,
    compiler_identity: str,
) -> dict:
    """Recompute the material-input fingerprint AND population from the STAGED
    WORKTREE using the kernel's OWN canonical implementation.

    ACT-CLINEMM-DEV-02A-C4 (F64) — COMPLETENESS OF THE DECLARED INPUT
    POPULATION.

    The predecessor compared only the inputs the supplied provenance document
    itself enumerated, so it could establish that every LISTED input was
    unchanged but never that the list was COMPLETE. A material Elm source added
    to the worktree after the artifact was built — the exact staleness the
    fingerprint exists to catch — simply was not in the list and therefore
    invisible to release preparation.

    The fix does not add a third fingerprint algorithm: it invokes the kernel's
    OWN canonical implementation (``scripts/kernel-build-inputs.mjs``, the same
    module the build uses to WRITE the document) and asks it to recompute the
    digest AND the input population from the current worktree. The module
    discovers the material inputs itself, so a source the document omits still
    moves the recomputed digest and the staging is refused.

    ACT-CLINEMM-DEV-02A-C4-C2 (F64) — THE ROLE OF ``materialInputs`` IS
    AUTHORITATIVE, NOT DIAGNOSTIC.

    The aggregate ``buildInputDigest`` is a one-way hash: it can prove a document
    is stale, but on its own it cannot prove the document's ``materialInputs``
    list is a FAITHFUL enumeration of the population the digest covers. A
    document could omit an entry or repeat an identity and, before this
    correction, both were accepted because the list was never compared to the
    real population. The contract is now explicit: the ``materialInputs`` list
    MUST equal the canonical population — same path set, no duplicate identities
    — which is exactly what the v1 provenance document the build emits satisfies.

    The compiler identity is taken from the document rather than by re-hashing a
    compiler binary: release preparation must not require a compiler, and the
    installed runtime is deliberately compiler-free.
    """
    kernel_root = stage_apps_vscode / "elm" / kernel["name"]
    fingerprint_script = kernel_root / _CANONICAL_KERNEL_FINGERPRINT_SCRIPT
    if not fingerprint_script.is_file():
        raise BuildError(
            "canonical kernel fingerprint module missing from the worktree being "
            f"released ({kernel['name']}): {fingerprint_script} — material-input "
            "completeness cannot be established without it."
        )
    runtime = _resolve_kernel_fingerprint_runtime()
    if runtime is None:
        raise BuildError(
            "HALT_KERNEL_PROVENANCE_TOOLCHAIN_UNAVAILABLE: no node/bun available "
            f"to recompute the material-input fingerprint ({kernel['name']}). "
            "Refusing to stage an artifact whose input completeness is unproven."
        )

    # ACT-CLINEMM-DEV-02A-C4-C2 (F65.4) — PLATFORM-CORRECT PATH-TO-FILE-URL.
    #
    # The predecessor built the import specifier as `'file://' + <filesystem
    # path>`. That is a string concatenation, not a conversion: any path whose raw
    # form is meaningful to a URL parser is misparsed. On POSIX a staging tree under
    # `/tmp/a b (c) & d/` happens to survive because the ESM loader normalizes the
    # spaces, but `#` starts a FRAGMENT (`.../hash#dir/...` resolves to a module
    # that does not exist), `?` starts a QUERY, and `%` starts a percent-escape —
    # all legal filename characters. `pathToFileURL` is the platform-correct
    # conversion (and yields the Windows drive-letter form rather than `/C:/...`).
    #
    # `import()` of the module would otherwise be mistaken for a DIRECT
    # invocation: `kernel-build-inputs.mjs` guards its CLI with
    # `process.argv[1] === fileURLToPath(import.meta.url)` and calls
    # `main()`, which exits 2 with a usage error when no `--` flags were
    # supplied. That guard is correct for the CLI, but this caller imports the
    # module to use its exported functions, so the sentinel below makes the
    # guard false before the import happens. Parameters travel in the
    # environment because `bun -e` and `node -e` disagree about positional
    # argument indices.
    program = (
        "(async () => {"
        "process.argv[1] = '__clinemm_release_fingerprint_import__';"
        "const { pathToFileURL } = await import('node:url');"
        "const raw = process.env.CLINEMM_KERNEL_FP_SCRIPT;"
        "const url = raw.startsWith('file:') ? raw : pathToFileURL(raw).href;"
        "const mod = await import(url);"
        "const rootDir = process.env.CLINEMM_KERNEL_FP_ROOT;"
        "const digest = mod.computeBuildInputDigest({"
        "rootDir,"
        "compilerIdentity: process.env.CLINEMM_KERNEL_FP_COMPILER_IDENTITY"
        "});"
        "const paths = mod.collectMaterialInputPaths(rootDir);"
        "process.stdout.write(JSON.stringify({ digest, paths }));"
        "})().catch((err) => {"
        "process.stderr.write(String(err && err.message ? err.message : err));"
        "process.exit(1);"
        "});"
    )
    env = dict(os.environ)
    env["CLINEMM_KERNEL_FP_SCRIPT"] = str(fingerprint_script)
    env["CLINEMM_KERNEL_FP_ROOT"] = str(kernel_root)
    env["CLINEMM_KERNEL_FP_COMPILER_IDENTITY"] = compiler_identity
    try:
        completed = subprocess.run(
            [runtime, "-e", program],
            capture_output=True,
            text=True,
            timeout=120,
            check=False,
            env=env,
        )
    except (OSError, subprocess.SubprocessError) as exc:
        raise BuildError(
            "failed to recompute the material-input fingerprint "
            f"({kernel['name']}): {exc}"
        ) from exc
    if completed.returncode != 0:
        raise BuildError(
            "HALT_KERNEL_BUILD_INPUTS_UNRECOMPUTABLE: the canonical fingerprint "
            f"module failed for the worktree being released ({kernel['name']}): "
            f"{completed.stderr.strip()[:400]}"
        )
    raw_output = completed.stdout.strip()
    try:
        parsed = json.loads(raw_output)
        recomputed = parsed["digest"]
        population = parsed["paths"]
    except (ValueError, KeyError, TypeError) as exc:
        raise BuildError(
            "HALT_KERNEL_BUILD_INPUTS_UNRECOMPUTABLE: the canonical fingerprint "
            f"module returned no usable result ({kernel['name']}): {raw_output[:120]!r}"
        ) from exc
    if not isinstance(recomputed, str) or not recomputed.startswith("sha256:"):
        raise BuildError(
            "HALT_KERNEL_BUILD_INPUTS_UNRECOMPUTABLE: the canonical fingerprint "
            f"module returned no digest ({kernel['name']}): {str(recomputed)[:120]!r}"
        )
    if not isinstance(population, list) or not all(isinstance(p, str) for p in population):
        raise BuildError(
            "HALT_KERNEL_BUILD_INPUTS_UNRECOMPUTABLE: the canonical fingerprint "
            f"module returned no input population ({kernel['name']})."
        )
    return {"digest": recomputed, "paths": population}


def _recompute_staged_kernel_build_input_digest(
    *,
    kernel: dict,
    stage_apps_vscode: Path,
    compiler_identity: str,
) -> str:
    """Backwards-compatible digest-only projection of
    :func:`_recompute_staged_kernel_build_inputs`."""
    return _recompute_staged_kernel_build_inputs(
        kernel=kernel,
        stage_apps_vscode=stage_apps_vscode,
        compiler_identity=compiler_identity,
    )["digest"]


def _verify_staged_kernel_metadata(
    *,
    kernel: dict,
    stage_apps_vscode: Path,
    staged_metadata: Path,
    staged_js_sha: str,
) -> None:
    """Assert the staged generated-artifact provenance describes THE STAGED BYTES
    AND THE STAGED WORKTREE'S CURRENT MATERIAL INPUTS.

    ACT-CLINEMM-DEV-02A-C3-C5-C1 (F53/F54/F55). The kernel bundle is gitignored
    and its ``.build.json`` provenance is MANDATORY at admission: the loader
    refuses a bundle it cannot bind to the build that produced it. Release
    preparation is the last place these guarantees can be asserted, so it
    asserts three of them:

      1. the document is well formed and carries the mandatory fields;
      2. ``artifactDigest`` equals the STAGED bytes — the artifact and its
         metadata are therefore staged as ONE validated set, and a copy that
         changed either half cannot be staged;
      3. ``protocolCompatibility`` equals the staged ``kernel-protocol.txt`` and
         every recorded material input still digests to what the document says —
         so an ADVANCED material source refuses the staging instead of letting a
         stale artifact be published as current merely because its own checksum
         matches itself.

    This deliberately does NOT recompute the aggregate build-input fingerprint:
    the build owns that single implementation
    (``scripts/kernel-build-inputs.mjs``) and a third implementation here would
    be free to drift. It conserves the RECORDED per-input digests against the
    bytes being staged.
    """
    try:
        document = json.loads(staged_metadata.read_text())
    except (OSError, ValueError) as exc:
        raise BuildError(
            f"staged kernel provenance unreadable or malformed "
            f"({kernel['name']}): {exc}"
        ) from exc
    if not isinstance(document, dict):
        raise BuildError(
            f"staged kernel provenance is not an object ({kernel['name']})"
        )
    for key in (
        "schemaVersion",
        "protocolCompatibility",
        "buildInputDigest",
        "compilerIdentity",
        "artifactDigest",
    ):
        if key not in document:
            raise BuildError(
                f"staged kernel provenance missing '{key}' ({kernel['name']})"
            )

    # ACT-CLINEMM-DEV-02A-C4 (F64) — UNSUPPORTED PROVENANCE SCHEMA.
    #
    # A document that declares a schema this validator does not understand cannot
    # be assumed to mean what the current contract means: its fields could carry
    # different semantics entirely. Refuse it rather than interpreting an unknown
    # shape as the known one.
    #
    # ACT-CLINEMM-DEV-02A-C4-C2 (F65) — STRICT SCHEMA IDENTITY ACROSS CONSUMERS.
    #
    # `schemaVersion` is an INTEGER discriminant. Ordinary Python equality is
    # type-coercing: `True == 1` and `False == 0` are both True, so a JSON
    # document declaring `"schemaVersion": true` was ADMITTED here while the
    # TypeScript runtime validator (`kernel-integrity.ts`, `true !== 1`) refused
    # the same document with `metadata_schema_unsupported`. Two consumers of one
    # shared contract must give equivalent admission decisions, so the type is
    # asserted explicitly instead of relying on `==`. A Boolean is a distinct
    # JSON type from a number and is not a supported schema identity.
    from_schema = document["schemaVersion"]
    if isinstance(from_schema, bool) or from_schema != _TWL_KERNEL_PROVENANCE_SCHEMA_VERSION:
        raise BuildError(
            "unsupported staged kernel provenance schema "
            f"({kernel['name']}): schemaVersion={from_schema!r} "
            f"supported={_TWL_KERNEL_PROVENANCE_SCHEMA_VERSION} — a document whose "
            "schema this validator does not implement must not be staged."
        )

    expected_artifact = f"sha256:{staged_js_sha}"
    if document["artifactDigest"] != expected_artifact:
        raise BuildError(
            "staged kernel provenance does not describe the staged bytes "
            f"({kernel['name']}): provenance={str(document['artifactDigest'])[:19]}... "
            f"staged={expected_artifact[:19]}... — the artifact and its provenance "
            "must be staged as one validated set."
        )

    protocol_path = (
        stage_apps_vscode / "elm" / kernel["name"] / "kernel-protocol.txt"
    )
    if not protocol_path.is_file():
        raise BuildError(
            f"declared kernel protocol missing in worktree: {protocol_path}"
        )
    declared_protocol = protocol_path.read_text().strip()
    if document["protocolCompatibility"] != declared_protocol:
        raise BuildError(
            "staged kernel protocol declaration does not match the worktree "
            f"({kernel['name']}): provenance={document['protocolCompatibility']} "
            f"worktree={declared_protocol} — an incompatible kernel must not be "
            "staged under the declared protocol."
        )

    material_inputs = document.get("materialInputs")
    if not isinstance(material_inputs, list) or not material_inputs:
        raise BuildError(
            f"staged kernel provenance declares no material inputs ({kernel['name']})"
        )
    for entry in material_inputs:
        if not isinstance(entry, dict) or "path" not in entry or "digest" not in entry:
            raise BuildError(
                "staged kernel provenance has a malformed material input "
                f"({kernel['name']})"
            )
        relative = str(entry["path"])
        if relative.startswith("/") or ".." in Path(relative).parts:
            raise BuildError(
                "staged kernel provenance names an out-of-tree input "
                f"({kernel['name']}): {relative}"
            )
        source = stage_apps_vscode / "elm" / kernel["name"] / relative
        if not source.is_file():
            raise BuildError(
                f"STALE_RELEASE_INPUT_REFUSED: material build input {relative} is "
                f"absent from the worktree being released ({kernel['name']})"
            )
        current = f"sha256:{compute_sha256(source)}"
        if current != entry["digest"]:
            raise BuildError(
                f"STALE_RELEASE_INPUT_REFUSED: material build input {relative} "
                f"advanced after the artifact was built ({kernel['name']}): "
                f"provenance={str(entry['digest'])[:19]}... current={current[:19]}... "
                "— rebuild instead of publishing a stale artifact."
            )

    # ACT-CLINEMM-DEV-02A-C4 (F64) — COMPLETENESS OF THE DECLARED INPUT
    # POPULATION, AND THE AUTHORITATIVE ROLE OF `materialInputs`.
    #
    # The loop above proves every input the DOCUMENT lists is unchanged. It says
    # nothing about inputs the document fails to list, so a material Elm source
    # added after the artifact was built would pass unnoticed. Recomputing the
    # fingerprint with the kernel's OWN canonical implementation makes the
    # current worktree — not the supplied document — the authority on which
    # inputs exist, so an omitted input still moves the digest and refuses the
    # staging.
    #
    # ACT-CLINEMM-DEV-02A-C4-C2 (F64): the aggregate digest and the
    # `materialInputs` list are two views of ONE population, and the shared
    # contract requires them to agree. A matching aggregate over a list that
    # omits an entry, or repeats an identity, is a document whose stated
    # enumeration is not the population the digest covers — it must be refused
    # rather than accepted on the strength of the hash alone. Both checks are on
    # the canonical population the module discovers, so no third fingerprint
    # algorithm is introduced.
    recomputed = _recompute_staged_kernel_build_inputs(
        kernel=kernel,
        stage_apps_vscode=stage_apps_vscode,
        compiler_identity=str(document["compilerIdentity"]),
    )
    recomputed_digest = recomputed["digest"]
    canonical_population = recomputed["paths"]
    if recomputed_digest != document["buildInputDigest"]:
        raise BuildError(
            "STALE_RELEASE_INPUT_REFUSED: the material build inputs of the worktree "
            f"being released do not match the provenance being staged "
            f"({kernel['name']}): provenance={str(document['buildInputDigest'])[:19]}... "
            f"current={recomputed_digest[:19]}... — the declared input population is "
            "incomplete or has advanced; rebuild instead of publishing an artifact "
            "whose provenance understates what produced it."
        )

    # The `materialInputs` list is an AUTHORITATIVE enumeration, not a diagnostic
    # echo: the aggregate digest is a one-way hash that cannot itself prove the
    # list is faithful. Require the list to be exactly the canonical population.
    listed_paths = [str(entry["path"]) for entry in material_inputs]
    duplicates = sorted({p for p in listed_paths if listed_paths.count(p) > 1})
    if duplicates:
        raise BuildError(
            "STALE_RELEASE_INPUT_REFUSED: the staged kernel provenance enumerates a "
            f"material build input more than once ({kernel['name']}): "
            f"{', '.join(duplicates)} — a duplicate identity means the stated "
            "enumeration is not the population the aggregate digest covers."
        )
    if sorted(listed_paths) != sorted(canonical_population):
        missing = sorted(set(canonical_population) - set(listed_paths))
        extra = sorted(set(listed_paths) - set(canonical_population))
        detail = []
        if missing:
            detail.append(f"omitted={missing}")
        if extra:
            detail.append(f"unexpected={extra}")
        raise BuildError(
            "STALE_RELEASE_INPUT_REFUSED: the staged kernel provenance materialInputs "
            f"enumeration does not equal the canonical material build input population "
            f"({kernel['name']}): {'; '.join(detail)} — the aggregate digest must "
            "describe the same population the list enumerates; rebuild instead."
        )


_REQUIRED_CAPABILITY_VOCABULARY_SOURCE = "src/sdk/task-work-ledger/kernel-integrity.ts"
_REQUIRED_CAPABILITY_CONSTANT = "TWL_KERNEL_REQUIRED_AUTHORITY_CAPABILITIES"


def _parse_required_capability_vocabulary(text: str) -> tuple:
    """Extract the authority vocabulary from the incumbent TypeScript contract.

    ACT-CLINEMM-DEV-02A-C4-C3 (F81). The required vocabulary is owned by the
    TypeScript entrypoint/gate (``TWL_KERNEL_REQUIRED_AUTHORITY_CAPABILITIES``).
    Release preparation READS that contract instead of restating it here, so the
    two consumers cannot drift into competing interpretations. Returns ``()`` when
    the contract cannot be located; the caller refuses rather than admits.
    """
    marker = text.find(_REQUIRED_CAPABILITY_CONSTANT)
    if marker < 0:
        return ()
    # Anchor on the ASSIGNMENT: the type annotation itself contains `[]`
    # (`readonly string[]`), so the first bracket after the name is not the
    # array literal.
    assignment = text.find("=", marker)
    if assignment < 0:
        return ()
    open_bracket = text.find("[", assignment)
    if open_bracket < 0:
        return ()
    close_bracket = text.find("]", open_bracket + 1)
    if close_bracket < 0:
        return ()
    body = text[open_bracket + 1 : close_bracket]
    parts = body.split('"')
    return tuple(parts[index] for index in range(1, len(parts), 2))


def _required_kernel_capability_vocabulary(stage_apps_vscode: Path) -> tuple:
    """Resolve the REQUIRED authority vocabulary from the staged worktree."""
    source = stage_apps_vscode / _REQUIRED_CAPABILITY_VOCABULARY_SOURCE
    try:
        text = source.read_text()
    except OSError as exc:
        raise BuildError(
            "HALT_KERNEL_CAPABILITY_VOCABULARY_UNREADABLE: release preparation "
            f"cannot resolve the required authority vocabulary from {source}: {exc}. "
            "Refusing to publish an artifact whose required vocabulary is unknown."
        ) from exc
    vocabulary = _parse_required_capability_vocabulary(text)
    if not vocabulary:
        raise BuildError(
            "HALT_KERNEL_CAPABILITY_VOCABULARY_UNREADABLE: "
            f"{_REQUIRED_CAPABILITY_CONSTANT} was not found in {source}; the required "
            "authority vocabulary cannot be established."
        )
    return vocabulary


def _classified_probe_refusal(raw: str) -> Optional[dict]:
    """Return the probe's own classified refusal document, or ``None``.

    ACT-CLINEMM-DEV-02A-C4-C3 (F81). The incumbent probe encodes a REFUSAL in its
    exit code (3 refused before authority / 4 probe execution failure) *and* in a
    classified result document. A non-zero termination is therefore admissible only
    when it carries that valid, classified refusal; anything else — including a
    positive document printed by a process that then died — is a process failure.
    """
    if not raw:
        return None
    try:
        parsed = json.loads(raw)
    except ValueError:
        return None
    if not isinstance(parsed, dict):
        return None
    if parsed.get("ok") is not False:
        return None
    if not isinstance(parsed.get("stage"), str):
        return None
    return parsed


def _probe_staged_kernel_capabilities(
    *,
    kernel: dict,
    stage_apps_vscode: Path,
    staged_js: Path,
    probe_runner: Optional[Callable[..., dict]] = None,
    required_capabilities: Optional[Sequence[str]] = None,
) -> tuple:
    """ACT-CLINEMM-DEV-02A-C4-C2 (F78) — RELEASE-PREPARATION SEMANTIC QUALIFICATION.

    A successful file copy is not release qualification: it proves the bytes moved,
    not that the artifact implements the authority vocabulary this host requires.
    Release preparation therefore REUSES the incumbent kernel capability probe
    (``elm-bridge.ts:probeAuthorityCapabilities``) through a headless host
    entrypoint (``apps/vscode/scripts/probe-staged-kernel-capabilities.ts``) run by
    ``bun``. There is deliberately NO Elm transition semantics duplicated here.

    An artifact that is internally consistent (integrity, checksum, protocol all
    pass) but whose COMPILED decoder does not implement a required authority
    capability — the controlled incompatible fixture — is refused by exactly the
    same classified ``authority_capability_mismatch`` stage it would hit at
    runtime, so release qualification and runtime admission can never disagree.

    ``probe_runner`` is a test seam mirroring ``copy_fn``: it receives
    ``kernel_name`` and ``staged_js`` and returns the probe's JSON result
    (``{"ok": true, "capabilities": [...]}`` or
    ``{"ok": false, "stage": "<classified>"}"``). Production runs the real
    entrypoint.
    """
    name = kernel["name"]
    if required_capabilities is None:
        required_capabilities = _required_kernel_capability_vocabulary(stage_apps_vscode)
    if probe_runner is not None:
        result = probe_runner(kernel_name=name, staged_js=staged_js)
    else:
        runtime = shutil.which("bun")
        if runtime is None:
            # The probe entrypoint is TypeScript; `bun` is the repo toolchain that
            # runs it headlessly. Refuse rather than skip: an unqualified artifact
            # must never be treated as a qualified release.
            raise BuildError(
                "HALT_KERNEL_CAPABILITY_PROBE_TOOLCHAIN_UNAVAILABLE: no `bun` "
                f"available to qualify {name} semantic compatibility. Refusing to "
                "publish an artifact whose authority vocabulary is unproven."
            )
        entrypoint = stage_apps_vscode / _KERNEL_CAPABILITY_PROBE_SCRIPT
        if not entrypoint.is_file():
            raise BuildError(
                "HALT_KERNEL_CAPABILITY_PROBE_ENTRYPOINT_MISSING: "
                f"{entrypoint} is absent from the worktree being released; {name} "
                "cannot be semantically qualified before publication."
            )
        try:
            completed = subprocess.run(
                [runtime, str(entrypoint), str(staged_js)],
                capture_output=True,
                text=True,
                timeout=180,
                check=False,
            )
        except (OSError, subprocess.SubprocessError) as exc:
            raise BuildError(
                f"failed to run the kernel capability probe ({name}): {exc}"
            ) from exc
        # ACT-CLINEMM-DEV-02A-C4-C3 (F81) — PROCESS TERMINATION SUCCESS is the
        # first admission condition. Before this check the consumer parsed stdout
        # and ignored ``returncode``, so a probe that crashed AFTER printing a
        # positive JSON document was admitted as a qualified release member. The
        # probe's own exit codes are meaningful (0 qualified / 3 refused before
        # authority / 4 probe execution failure), so a non-zero termination is a
        # refusal regardless of what the (possibly truncated) stdout happens to
        # contain.
        if completed.returncode != 0:
            classified = _classified_probe_refusal((completed.stdout or "").strip())
            if classified is None:
                stderr_tail = (completed.stderr or "").strip().replace("\n", " ")[:200]
                stdout_tail = (completed.stdout or "").strip().replace("\n", " ")[:200]
                raise BuildError(
                    "HALT_KERNEL_CAPABILITY_PROBE_PROCESS_FAILED: release preparation "
                    f"cannot qualify {name} — the capability probe terminated with exit "
                    f"code {completed.returncode} without a valid classified refusal "
                    f"(stderr={stderr_tail!r}; stdout={stdout_tail!r}). A process that "
                    "did not terminate successfully never qualifies an artifact, even "
                    "when it printed a positive result document."
                )
            # The process reported its own classified refusal: preserve it so the
            # incumbent stage classification (not a generic failure) is what the
            # release decision sees.
            result = classified
        else:
            raw = completed.stdout.strip()
            try:
                result = json.loads(raw)
            except ValueError as exc:
                raise BuildError(
                    "HALT_KERNEL_CAPABILITY_PROBE_UNREADABLE: the capability probe "
                    f"returned no usable result ({name}): {raw[:160]!r}"
                ) from exc
    if not isinstance(result, dict) or not isinstance(result.get("ok"), bool):
        raise BuildError(
            "HALT_KERNEL_CAPABILITY_PROBE_SCHEMA_INVALID: release preparation "
            f"cannot qualify {name} — the capability probe did not return a valid "
            f"result schema (expected an object with a boolean 'ok', got "
            f"{type(result).__name__}: {str(result)[:160]!r})."
        )
    if result["ok"] is not True:
        stage = result.get("stage")
        detail = result.get("detail")
        raise BuildError(
            "HALT_KERNEL_CAPABILITY_PROBE_REFUSED: release preparation cannot "
            f"qualify {name} — the artifact did not declare the required authority "
            f"vocabulary before publication (classified stage={stage!r}"
            f"{('; ' + str(detail)[:200]) if detail else ''})."
        )
    declared = result.get("capabilities")
    if not isinstance(declared, (list, tuple)) or not all(
        isinstance(capability, str) for capability in declared
    ):
        raise BuildError(
            "HALT_KERNEL_CAPABILITY_PROBE_VOCABULARY_INVALID: release preparation "
            f"cannot qualify {name} — the probe reported a positive qualification "
            f"without a capability vocabulary (got {declared!r})."
        )
    missing = tuple(
        capability for capability in required_capabilities if capability not in declared
    )
    if missing:
        raise BuildError(
            "HALT_KERNEL_CAPABILITY_PROBE_VOCABULARY_INCOMPLETE: release preparation "
            f"cannot qualify {name} — the artifact's declared vocabulary "
            f"{tuple(declared)!r} does not cover the required authority capabilities "
            f"{missing!r}. An incomplete vocabulary is a refusal, not a partial "
            "qualification."
        )
    return tuple(declared)


def stage_elm_kernel_runtime_asset(
    stage_apps_vscode: Path,
    *,
    copy_fn: Optional[Callable[[Path, Path], None]] = None,
) -> str:
    """Stage ALL Elm kernel bundles + sha sidecars from the nested,
    gitignored ``elm/*/vendor/`` directories into the NON-gitignored
    ``runtime-assets/`` directory inside the given worktree. Returns
    the SHA-256 of the LAST staged JS bytes — callers compare against
    the staged ``.sha256`` sidecars to assert the copy preserved the
    bytes (DOGFOOD-KERNEL-04).

    ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-SHADOW02-CORRECTION03
    (PACKAGING-DISCOVERY). This is the bounded fix for the
    long-standing vsce-discovery-vs-gitignore problem: any file
    under ``elm/*/vendor/`` is filtered out by the nested
    ``.gitignore`` during vsce's discovery walk, so a later
    ``.vscodeignore !rule`` cannot resurrect it. By copying
    the artifact into a fresh, non-tracked, non-gitignored
    ``runtime-assets/`` directory, we sidestep both the discovery
    filter and the .vscodeignore precedence rules entirely.

    Pure-ish: only touches ``stage_apps_vscode`` (the temporary
    detached worktree's apps/vscode directory). Never touches the
    canonical worktree. Fail-closed if the source artifacts do not
    exist or the staged copy is empty.

    ACT-CLINEMM-ELMIZE-P1-TASK-HEADER-ORCHESTRATION02: the function
    now stages BOTH kernels:

      - completion-authority    (runtime-assets/completion-authority.js)
      - task-header-orchestration (runtime-assets/task-header-orchestration.js)

    Adding a third kernel just means appending a row to
    ``_ELM_KERNELS``.

    ``copy_fn`` is a test seam: by default it uses
    :func:`shutil.copy2`; tests can pass any
    ``Callable[[Path, Path], None]`` to substitute a fake.
    """
    if copy_fn is None:
        copy_fn = shutil.copy2

    last_staged_sha = ""
    for kernel in _ELM_KERNELS:
        source_js = stage_apps_vscode / kernel["source_js"]
        source_sha = stage_apps_vscode / kernel["source_sha"]
        if not source_js.is_file():
            raise BuildError(
                f"Elm kernel source missing in worktree: {source_js} — "
                f"did {kernel['build_script']} run?"
            )
        if not source_sha.is_file():
            raise BuildError(
                f"Elm kernel source SHA missing in worktree: {source_sha} — "
                "build-elm.sh must emit both .js and .sha256 sidecars."
            )

        staged_dir = stage_apps_vscode / kernel["staged_dir"]
        staged_js = staged_dir / kernel["staged_name"]
        staged_sha = staged_dir / kernel["staged_sha_name"]
        staged_dir.mkdir(parents=True, exist_ok=True)

        try:
            copy_fn(source_js, staged_js)
            copy_fn(source_sha, staged_sha)
        except OSError as exc:
            raise BuildError(
                f"failed to stage Elm kernel runtime asset "
                f"({kernel['staged_name']}): {exc}"
            ) from exc

        if not staged_js.is_file() or staged_js.stat().st_size == 0:
            raise BuildError(
                f"staged Elm kernel is missing or empty: {staged_js}"
            )
        if not staged_sha.is_file() or staged_sha.stat().st_size == 0:
            raise BuildError(
                f"staged Elm kernel SHA sidecar is missing or empty: {staged_sha}"
            )

        staged_js_sha = compute_sha256(staged_js)
        # Sidecar content is the lowercase hex SHA-256 followed by a
        # trailing newline (the format build-elm.sh emits). Trim and
        # compare strictly — if build-elm.sh changes its sidecar
        # format, we want this to fail loudly rather than silently
        # accept a malformed sidecar.
        try:
            sidecar_text = staged_sha.read_text().strip()
        except OSError as exc:
            raise BuildError(
                f"cannot read staged kernel SHA sidecar {staged_sha}: {exc}"
            ) from exc
        if sidecar_text != staged_js_sha:
            raise BuildError(
                "staged Elm kernel SHA sidecar mismatch "
                f"({kernel['staged_name']}): "
                f"sidecar={sidecar_text[:16]}... "
                f"computed={staged_js_sha[:16]}... "
                "— the .sha256 sidecar must match the staged JS bytes exactly."
            )
        # ACT-CLINEMM-DEV-02A-C3-C5-C1 (F53): the generated-artifact provenance is
        # MANDATORY at admission — the single real loader refuses a bundle it
        # cannot bind to the build that produced it — so it is staged WITH the
        # bytes it describes, by THIS consumer, and validated as one set. A
        # standalone optional validator could be bypassed by simply not calling
        # it; this cannot, because the VSIX payload verification below requires
        # the staged metadata entry to be present.
        metadata_name = kernel.get("staged_metadata_name")
        if metadata_name:
            source_metadata = stage_apps_vscode / kernel["source_metadata"]
            if not source_metadata.is_file():
                raise BuildError(
                    f"Elm kernel provenance missing in worktree: {source_metadata} — "
                    f"did {kernel['build_script']} run? The generated artifact must "
                    "be admitted with its build provenance."
                )
            staged_metadata = staged_dir / metadata_name
            try:
                copy_fn(source_metadata, staged_metadata)
            except OSError as exc:
                raise BuildError(
                    f"failed to stage Elm kernel provenance ({metadata_name}): {exc}"
                ) from exc
            if not staged_metadata.is_file() or staged_metadata.stat().st_size == 0:
                raise BuildError(
                    f"staged Elm kernel provenance is missing or empty: {staged_metadata}"
                )
            _verify_staged_kernel_metadata(
                kernel=kernel,
                stage_apps_vscode=stage_apps_vscode,
                staged_metadata=staged_metadata,
                staged_js_sha=staged_js_sha,
            )

        # ACT-CLINEMM-DEV-02A-C4-C2 (F78): semantic qualification BEFORE the
        # staged artifact can be treated as a qualified release member. A file copy
        # alone is not release qualification.
        if kernel.get("capability_probe"):
            _probe_staged_kernel_capabilities(
                kernel=kernel,
                stage_apps_vscode=stage_apps_vscode,
                staged_js=staged_js,
            )

        last_staged_sha = staged_js_sha
    return last_staged_sha


_VSIX_MANIFEST_NAME = "extension.vsixmanifest"
_VSIX_ENTRY_NAME = "extension/dist/extension.js"
_VSIX_WEBVIEW_PREFIX = "extension/webview-ui/build/assets/"
# ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-SHADOW02-CORRECTION03 (PACKAGING-DISCOVERY):
# The Elm kernel bundle is generated by `elm make` and is intentionally
# gitignored by `apps/vscode/elm/<kernel>/.gitignore`
# (`vendor/*.js`, `vendor/*.sha256`). When `package.json` has no `files`
# whitelist, vsce's file DISCOVERY walks the tree and applies .gitignore
# semantics BEFORE .vscodeignore runs — so any kernel JS that lives under
# the nested gitignore filter is invisible to vsce and cannot be
# resurrected by a later `.vscodeignore` !negation. The previous fix
# (a `.vscodeignore` negation) was therefore inert: the dogfood tree
# preview showed an `elm/<kernel>/` subtree but the exact-file
# verifier still failed on the kernel JS path. The bounded fix is to
# stage the kernel into a NON-gitignored, package-owned runtime-assets
# directory inside the temporary worktree immediately before
# `vsce package`, then verify that the staged copy is what ends up in
# the VSIX. The canonical worktree is never modified (DOGFOOD03 /
# DOGFOOD03b invariants still hold) — the staging only touches the
# detached worktree that lives under a tempfile.TemporaryDirectory
# and is torn down in the finally block.
#
# The activation code in apps/vscode/src/extension.ts:activate loads
# the completion-authority kernel from this path
# (`runtime-assets/completion-authority.js`) UNCONDITIONALLY. The
# task-header-orchestration kernel is also loaded from
# `runtime-assets/task-header-orchestration.js` when the runtime
# shadow is enabled — i.e. in the dogfood profile (default ON) and
# in public when (legacy) env overrides apply (post-correction01 the
# env branch is removed; dogfood-only by identity). A missing kernel
# bundle at activation time is a P1 packaging defect that must be
# caught at build time. This table pins the expected locations so
# verify_vsix_payload can assert both kernels are present.
_VERSION_ATTR_RE = re.compile(r'<Identity\b[^>]*\bVersion="([^"]+)"', re.IGNORECASE)

# Per-kernel table: source-of-truth (relative to apps/vscode inside
# the worktree) and staged-path (relative to apps/vscode inside the
# worktree). stage_elm_kernel_runtime_asset reads from the source
# paths and writes to the staged paths.
_ELM_KERNELS: list = [
    {
        "name": "completion-authority",
        "build_script": "apps/vscode/elm/completion-authority/scripts/build-elm.sh",
        "source_js": "elm/completion-authority/vendor/completion-authority.js",
        "source_sha": "elm/completion-authority/vendor/completion-authority.js.sha256",
        "staged_dir": "runtime-assets",
        "staged_name": "completion-authority.js",
        "staged_sha_name": "completion-authority.js.sha256",
        "vsix_entry": "extension/runtime-assets/completion-authority.js",
        "vsix_sha_entry": "extension/runtime-assets/completion-authority.js.sha256",
    },
    {
        "name": "task-header-orchestration",
        "build_script": "apps/vscode/elm/task-header-orchestration/scripts/build-elm.sh",
        "source_js": "elm/task-header-orchestration/vendor/task-header-orchestration.js",
        "source_sha": "elm/task-header-orchestration/vendor/task-header-orchestration.js.sha256",
        "staged_dir": "runtime-assets",
        "staged_name": "task-header-orchestration.js",
        "staged_sha_name": "task-header-orchestration.js.sha256",
        "vsix_entry": "extension/runtime-assets/task-header-orchestration.js",
        "vsix_sha_entry": "extension/runtime-assets/task-header-orchestration.js.sha256",
    },
    {
        "name": "completion-continuation-control",
        "build_script": "apps/vscode/elm/completion-continuation-control/scripts/build-elm.sh",
        "source_js": "elm/completion-continuation-control/vendor/completion-continuation-control.js",
        "source_sha": "elm/completion-continuation-control/vendor/completion-continuation-control.js.sha256",
        "staged_dir": "runtime-assets",
        "staged_name": "completion-continuation-control.js",
        "staged_sha_name": "completion-continuation-control.js.sha256",
        "vsix_entry": "extension/runtime-assets/completion-continuation-control.js",
        "vsix_sha_entry": "extension/runtime-assets/completion-continuation-control.js.sha256",
    },
    {
        "name": "background-notify-authority",
        "build_script": "apps/vscode/elm/background-notify-authority/scripts/build-elm.sh",
        "source_js": "elm/background-notify-authority/vendor/background-notify-authority.js",
        "source_sha": "elm/background-notify-authority/vendor/background-notify-authority.js.sha256",
        "staged_dir": "runtime-assets",
        "staged_name": "background-notify-authority.js",
        "staged_sha_name": "background-notify-authority.js.sha256",
        "vsix_entry": "extension/runtime-assets/background-notify-authority.js",
        "vsix_sha_entry": "extension/runtime-assets/background-notify-authority.js.sha256",
    },
    {
        # ACT-CLINEMM-ELM-SEAM08-DEFERRED-COMPLETION-BARRIER-AUTHORITY-MIGRATION:
        # adds the bounded E3.1 post-await decision authority to the
        # dogfood VSIX. Mirrors the other four kernel rows exactly.
        "name": "deferred-completion-barrier",
        "build_script": "apps/vscode/elm/deferred-completion-barrier/scripts/build-elm.sh",
        "source_js": "elm/deferred-completion-barrier/vendor/deferred-completion-barrier.js",
        "source_sha": "elm/deferred-completion-barrier/vendor/deferred-completion-barrier.js.sha256",
        "staged_dir": "runtime-assets",
        "staged_name": "deferred-completion-barrier.js",
        "staged_sha_name": "deferred-completion-barrier.js.sha256",
        "vsix_entry": "extension/runtime-assets/deferred-completion-barrier.js",
        "vsix_sha_entry": "extension/runtime-assets/deferred-completion-barrier.js.sha256",
    },
    {
        # ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01:
        # the Task Work Ledger transition kernel. Mirrors the other kernel rows
        # exactly; the extension pins the same `runtime-assets/` path at
        # activation (see `apps/vscode/src/extension.ts`).
        "name": "task-work-ledger",
        "build_script": "apps/vscode/elm/task-work-ledger/scripts/build-elm.sh",
        "source_js": "elm/task-work-ledger/vendor/task-work-ledger.js",
        "source_sha": "elm/task-work-ledger/vendor/task-work-ledger.js.sha256",
        "staged_dir": "runtime-assets",
        "staged_name": "task-work-ledger.js",
        "staged_sha_name": "task-work-ledger.js.sha256",
        "vsix_entry": "extension/runtime-assets/task-work-ledger.js",
        "vsix_sha_entry": "extension/runtime-assets/task-work-ledger.js.sha256",
        # ACT-CLINEMM-DEV-02A-C3-C5-C1 (F53): this kernel is admitted by
        # `kernel-integrity.ts` from a generated-artifact provenance sidecar, so
        # the sidecar is a MANDATORY member of the released artifact set. Rows
        # that do not declare it stage only their bytes and checksum, exactly as
        # before.
        "source_metadata": "elm/task-work-ledger/vendor/task-work-ledger.js.build.json",
        "staged_metadata_name": "task-work-ledger.js.build.json",
        "vsix_metadata_entry": "extension/runtime-assets/task-work-ledger.js.build.json",
        # ACT-CLINEMM-DEV-02A-C4-C2 (F78): this kernel carries the authority
        # vocabulary contract (`declare_protocol_capabilities` + the required
        # assurance capabilities), so release preparation MUST semantically qualify
        # it through the incumbent capability probe before it is published. Rows
        # that declare no such contract stage bytes + checksum only, as before.
        "capability_probe": True,
    },
]

# Backwards-compatible single-kernel constants — preserved because
# the test suite and the public CLI both reference them. Tests use
# the completion-authority kernel as the canonical first row.
_ELM_KERNEL_SOURCE_JS = _ELM_KERNELS[0]["source_js"]
_ELM_KERNEL_SOURCE_SHA = _ELM_KERNELS[0]["source_sha"]
_ELM_KERNEL_STAGED_DIR = _ELM_KERNELS[0]["staged_dir"]
_ELM_KERNEL_STAGED_NAME = _ELM_KERNELS[0]["staged_name"]
_ELM_KERNEL_STAGED_SHA_NAME = _ELM_KERNELS[0]["staged_sha_name"]
_VSIX_ELM_KERNEL_ENTRY = _ELM_KERNELS[0]["vsix_entry"]
_VSIX_ELM_KERNEL_SHA_ENTRY = _ELM_KERNELS[0]["vsix_sha_entry"]


def read_vsix_version(vsix_path: Path) -> str:
    """Read the ``Version`` attribute of ``<Identity>`` inside
    ``extension.vsixmanifest``. DOGFOOD05 baseline."""
    try:
        with zipfile.ZipFile(vsix_path) as z:
            text = z.read(_VSIX_MANIFEST_NAME).decode("utf-8", errors="replace")
    except (OSError, zipfile.BadZipFile, KeyError) as exc:
        raise BuildError(f"cannot read VSIX manifest from {vsix_path}: {exc}")
    m = _VERSION_ATTR_RE.search(text)
    if not m:
        raise BuildError("VSIX manifest has no <Identity Version=...>")
    return m.group(1)


def read_vsix_names(vsix_path: Path) -> set:
    """Return the set of all entry names inside a vsix. DOGFOOD07
    needs to discover whether the webview assets directory is
    non-empty without loading the archive's full content."""
    try:
        with zipfile.ZipFile(vsix_path) as z:
            return set(z.namelist())
    except (OSError, zipfile.BadZipFile) as exc:
        raise BuildError(f"cannot read VSIX entries from {vsix_path}: {exc}")


def verify_vsix_manifest(vsix_path: Path, expected_version: str) -> None:
    """Assert the embedded VSIX version equals ``expected_version``.
    DOGFOOD05 produces a mismatch by feeding a different
    ``expected_version`` and expects ``BuildError``."""
    actual = read_vsix_version(vsix_path)
    if actual != expected_version:
        raise BuildError(f"VSIX version mismatch: {actual} != {expected_version}")


def verify_vsix_payload(vsix_names: Iterable[str]) -> None:
    """Assert the VSIX payload is sane. DOGFOOD06 kills when
    ``_VSIX_ENTRY_NAME`` is missing; DOGFOOD07 kills when the
    ``_VSIX_WEBVIEW_PREFIX`` directory is absent (or has zero members).

    ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-SHADOW02-CORRECTION03
    (PACKAGING-DISCOVERY, DOGFOOD-KERNEL) AND
    ACT-CLINEMM-ELMIZE-P1-TASK-HEADER-ORCHESTRATION02-RUNTIME-SHADOW-QUALIFICATION
    (ELM-ARTIFACT-NOT-BOUND): additionally asserts EVERY tracked
    Elm kernel bundle is present at its *staged* runtime-asset
    location (`vsix_entry` / `vsix_sha_entry` per row in
    `_ELM_KERNELS`). See the constants above for the rationale —
    each kernel is staged into `runtime-assets/` by
    :func:`stage_elm_kernel_runtime_asset` immediately before
    ``vsce package`` runs.
    """
    names = set(vsix_names)
    if _VSIX_ENTRY_NAME not in names:
        raise BuildError(f"{_VSIX_ENTRY_NAME} missing from VSIX")
    if not any(n.startswith(_VSIX_WEBVIEW_PREFIX) for n in names):
        raise BuildError(f"{_VSIX_WEBVIEW_PREFIX}* missing from VSIX")
    for kernel in _ELM_KERNELS:
        if kernel["vsix_entry"] not in names:
            raise BuildError(
                f"{kernel['vsix_entry']} missing from VSIX "
                f"(kernel={kernel['name']})"
            )
        if kernel["vsix_sha_entry"] not in names:
            raise BuildError(
                f"{kernel['vsix_sha_entry']} missing from VSIX "
                f"(kernel={kernel['name']})"
            )
        # ACT-CLINEMM-DEV-02A-C3-C5-C1 (F53): the generated-artifact provenance is
        # a member of the released artifact set, not an optional extra — the
        # installed loader refuses a bundle whose provenance is absent, so a VSIX
        # without it would ship a kernel its own runtime cannot admit.
        metadata_entry = kernel.get("vsix_metadata_entry")
        if metadata_entry and metadata_entry not in names:
            raise BuildError(
                f"{metadata_entry} missing from VSIX "
                f"(kernel={kernel['name']}) — the generated artifact must ship with "
                "the build provenance the loader admits it by."
            )


# =============================================================================
# Install verification (DOGFOOD08)
# =============================================================================


def verify_install_listing(
    listing_output: str,
    expected_namespace_name: str,
    expected_version: str,
) -> None:
    """The dogfood CLI prints one ``publisher.name@version`` per
    line. After installing our VSIX, the listing must contain a line
    that exactly equals ``f"{ns_name}@{dogfood_version}"``.

    Pure: only string matching, no shell. DOGFOOD08.
    """
    expected = f"{expected_namespace_name}@{expected_version}"
    for line in listing_output.splitlines():
        if line.strip() == expected:
            return
    raise BuildError(f"installed extension not found: {expected}")


# =============================================================================
# IO helpers
# =============================================================================


def _default_run(argv: Sequence[str], cwd: Path, *, capture: bool = True) -> str:
    """Default subprocess runner. Echoes the command to stderr (so a
    running build has a readable trace), then either captures stdout
    or streams it; on non-zero exit, raises :class:`BuildError`."""
    print("+", " ".join(argv), file=sys.stderr)
    _started = time.monotonic()
    p = subprocess.run(
        list(argv),
        cwd=cwd,
        text=True,
        stdout=subprocess.PIPE if capture else None,
        stderr=subprocess.PIPE if capture else None,
    )
    _capture_append_stage(argv, cwd, p.returncode, _started)
    if p.returncode != 0:
        if capture:
            if p.stdout:
                print(p.stdout, file=sys.stderr, end="")
            if p.stderr:
                print(p.stderr, file=sys.stderr, end="")
        raise BuildError(f"command failed ({p.returncode}): {' '.join(argv)}")
    return (p.stdout or "").strip() if capture else ""


def require_executable(name: str) -> None:
    if shutil.which(name) is None:
        raise BuildError(f"required executable not found: {name}")


# =============================================================================
# Elm toolchain resolution (ACT-CLINEMM-ELMIZE-P1-TOOLCHAIN-RESOLVER01)
# =============================================================================
#
# The Elm compiler is a toolchain input, NOT source. The shared shell
# resolver `scripts/elm_toolchain.sh` pins 0.19.2 and refuses any other
# version. This Python helper does the SAME job from the orchestrator's
# side: it locates a 0.19.2 compiler on the build host and passes it
# into each kernel's `build-elm.sh` via the `${ELM_BIN}` env var, so
# the temporary exact-HEAD worktree (a `git worktree add --detach`
# checkout of the committed tree) does NOT have to vendor the binary.
#
# Resolver precedence matches `scripts/elm_toolchain.sh` exactly so
# the two layers cannot drift:
#
#   1. `${ELM_BIN}` — explicit override from the operator / CI.
#   2. Homebrew `elm` candidate at `/opt/homebrew/bin/elm` if present
#      (matches the official Elm homebrew formula and the vendor SHA
#      recorded in `apps/vscode/elm/*/vendor/elm.sha256`). We prefer
#      the homebrew slot over `shutil.which` so a stale `/run/current-
#      system/sw/bin/elm` (0.19.1 on this build host) does not silently
#      win on a Nix-system PATH.
#   3. `shutil.which("elm")` — last resort, only accepted if it
#      reports exactly 0.19.2.
#   4. Fail closed with `HALT_ELM_TOOLCHAIN_UNRESOLVED`.
#
# The orchestrator-supplied path is invoked with `--version` BEFORE
# being handed to the build script — this catches stale symlinks,
# missing execute permission, and chmod-shifted binaries.

_ELM_REQUIRED_VERSION = "0.19.2"
_ELM_BREW_CANDIDATES = (
    "/opt/homebrew/bin/elm",  # Apple Silicon homebrew (the pinned 0.19.2)
    "/usr/local/bin/elm",      # Intel macOS / Linux x86_64 homebrew
)


def _read_elm_version(binary: Path) -> Optional[str]:
    """Return the version reported by `binary --version`, or None on
    any IO / execution failure. Never raises — the caller treats a
    None return as "not the compiler we're looking for"."""
    try:
        result = subprocess.run(
            [str(binary), "--version"],
            check=False,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=5,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    if result.returncode != 0:
        return None
    return (result.stdout or "").strip() or None


def _hash_elm_binary(binary: Path) -> Optional[str]:
    """SHA-256 of the compiler binary itself, or None if unreadable.
    Returns None (not raises) on PermissionError / OSError so the
    orchestrator can still proceed — the version check is the
    fail-closed signal; the hash is the provenance signal."""
    try:
        return compute_sha256(binary)
    except OSError:
        return None


def resolve_elm_compiler(
    *,
    env_override: Optional[str] = None,
    explicit_path: Optional[Path] = None,
) -> dict:
    """Resolve a pinned Elm 0.19.2 compiler on the build host.

    Returns a dict::

        {"path": <Path>, "version": "0.19.2", "sha256": "<sha>|None",
         "reason": "<which resolver branch picked it>"}

    On resolution failure, raises :class:`BuildError` with a clear
    `HALT_ELM_TOOLCHAIN_UNRESOLVED` payload so the operator gets the
    same remediation hints the kernel-side resolver prints.

    Test seam: ``explicit_path`` lets callers pin a deterministic path
    without exercising the rest of the resolver. ``env_override``
    lets callers test the `${ELM_BIN}` branch without mutating the
    real environment.
    """
    candidates: list[tuple[Path, str]] = []
    seen_wrong_versions: list[tuple[Path, Optional[str]]] = []

    # Branch 1: explicit ELM_BIN override. AUTHORITATIVE — when the
    # operator pins a path, that path must satisfy the version check
    # on its own; we never fall through to a "different" compiler,
    # because doing so would silently substitute the operator's choice
    # and defeat the pinning intent.
    override = explicit_path if explicit_path is not None else (
        Path(env_override) if env_override else None
    )
    if override is not None:
        # Single-shot resolution; no fallback to other candidates.
        if not override.is_file():
            raise BuildError(
                "HALT_ELM_TOOLCHAIN_UNRESOLVED: ELM_BIN was set to "
                f"{override} but the file is missing or not executable.\n"
                "  The build refuses to substitute a different compiler."
            )
        version = _read_elm_version(override)
        if version is None or version != _ELM_REQUIRED_VERSION:
            raise BuildError(
                "HALT_ELM_TOOLCHAIN_VERSION_MISMATCH: ELM_BIN was set to "
                f"{override} which reports version "
                f"{version!r}, not {_ELM_REQUIRED_VERSION!r}.\n"
                "  The build refuses to substitute a different compiler.\n"
                "  Pin via ELM_BIN=/absolute/path/to/elm-"
                f"{_ELM_REQUIRED_VERSION}."
            )
        return {
            "path": override,
            "version": version,
            "sha256": _hash_elm_binary(override),
            "reason": "ELM_BIN override",
        }

    # Branch 2: canonical homebrew slot (preferred over shutil.which).
    for path_str in _ELM_BREW_CANDIDATES:
        path = Path(path_str)
        if path.is_file():
            candidates.append((path, f"homebrew slot {path_str}"))

    # Branch 3: system PATH.
    which_elm = shutil.which("elm")
    if which_elm:
        candidates.append((Path(which_elm), f"shutil.which('elm')={which_elm}"))

    for path, reason in candidates:
        if not path.is_file():
            continue
        version = _read_elm_version(path)
        if version is None:
            continue
        if version != _ELM_REQUIRED_VERSION:
            # Record wrong-version candidates so the final halt message
            # can tell the operator WHICH old version is on PATH —
            # useful for diagnosing Nix-system drift (e.g. 0.19.1
            # masquerading as elm).
            seen_wrong_versions.append((path, version))
            continue
        sha = _hash_elm_binary(path)
        return {
            "path": path,
            "version": version,
            "sha256": sha,
            "reason": reason,
        }

    wrong_lines = "\n".join(
        f"      - {path} -> {ver!r}"
        for path, ver in seen_wrong_versions
    ) or "      - (none found)"

    raise BuildError(
        "HALT_ELM_TOOLCHAIN_UNRESOLVED: could not locate an Elm "
        f"{_ELM_REQUIRED_VERSION} compiler on this host.\n"
        "  Tried (in precedence order):\n"
        "    1. ${ELM_BIN}              "
        "(unset)\n"
        "    2. /opt/homebrew/bin/elm     "
        f"({'present' if Path('/opt/homebrew/bin/elm').is_file() else 'missing'})\n"
        "    3. /usr/local/bin/elm        "
        f"({'present' if Path('/usr/local/bin/elm').is_file() else 'missing'})\n"
        "    4. shutil.which('elm')       "
        f"({'set to ' + which_elm if which_elm else 'unset'})\n"
        "  Wrong-version candidates encountered:\n"
        f"{wrong_lines}\n"
        "  Remediation:\n"
        "    - Install Elm 0.19.2 via `brew install elm` or the\n"
        "      official installer at https://guide.elm-lang.org/install/\n"
        "    - OR set ELM_BIN=/absolute/path/to/elm-0.19.2 in the\n"
        "      build environment.\n"
        "  The build deliberately refuses to run with a different\n"
        "  Elm version because the kernel ABI is pinned to 0.19.2."
    )


def repo_root(start: Path) -> Path:
    return Path(
        _default_run(["git", "rev-parse", "--show-toplevel"], start)
    ).resolve()


# =============================================================================
# Worktree lifecycle (D04, D12)
# =============================================================================


def create_detached_worktree(
    repo: Path,
    head: str,
    *,
    run_cmd: Optional[Callable[[Sequence[str], Path], str]] = None,
    run_visible: Optional[Callable[[Sequence[str], Path], None]] = None,
) -> "tempfile.TemporaryDirectory":
    """Allocate a tempdir and ``git worktree add --detach`` at
    ``head``. Returns the :class:`tempfile.TemporaryDirectory` so the
    caller can ``finally temp.cleanup()`` regardless of the worktree
    state. The staged worktree lives at ``tempdir/worktree``.

    ``run_cmd`` / ``run_visible`` are test seams (defaulting to the
    module's :func:`_default_run`); DOGFOOD01 uses them to assert
    that no subprocess is invoked when the canonical worktree is
    dirty.
    """
    capturing = run_cmd or (lambda argv, cwd: _default_run(argv, cwd, capture=True))
    streaming = run_visible or (
        lambda argv, cwd: _default_run(argv, cwd, capture=False)
    )

    temp = tempfile.TemporaryDirectory(prefix="clinemm-dogfood-")
    stage = Path(temp.name) / "worktree"
    try:
        streaming(
            ["git", "worktree", "add", "--detach", str(stage), head],
            repo,
        )
    except BuildError:
        temp.cleanup()
        raise
    staged_head = capturing(["git", "rev-parse", "HEAD"], stage)
    if staged_head != head:
        temp.cleanup()
        raise BuildError(
            f"temporary worktree HEAD mismatch: {staged_head} != {head}"
        )
    return temp


def remove_worktree_quietly(
    repo: Path,
    stage: Path,
    *,
    run_visible: Optional[Callable[[Sequence[str], Path], None]] = None,
) -> None:
    """Tear down a detached worktree. Tolerates the worktree already
    being gone, and falls back to ``shutil.rmtree`` if ``git worktree
    remove`` refuses (it does when bun / esbuild leaves tracked-file
    modifications behind). DOGFOOD09.

    ``run_visible`` is a test seam.
    """
    if not stage.exists():
        return
    streaming = run_visible or (
        lambda argv, cwd: _default_run(argv, cwd, capture=False)
    )
    try:
        streaming(
            ["git", "worktree", "remove", "--force", str(stage)],
            repo,
        )
    except BuildError as exc:
        print(
            f"WARNING: worktree cleanup via git failed ({exc}); "
            "falling back to rm -rf",
            file=sys.stderr,
        )
        try:
            shutil.rmtree(stage, ignore_errors=True)
        except OSError as rm_exc:
            print(f"WARNING: rmtree also failed: {rm_exc}", file=sys.stderr)


def finalize_worktree(
    repo: Path,
    stage: Path,
    temp: "tempfile.TemporaryDirectory",
    *,
    run_visible: Optional[Callable[[Sequence[str], Path], None]] = None,
) -> None:
    """``finally``-time teardown: remove the worktree (best-effort) then
    release the tempdir. DOGFOOD09 asserts both happen even on the
    exception path."""
    try:
        remove_worktree_quietly(repo, stage, run_visible=run_visible)
    finally:
        temp.cleanup()


# =============================================================================
# VSCE authority — pin the lockfile-determined binary (D05/D06)
# =============================================================================


def find_vsce_binary(stage_apps_vscode: Path) -> str:
    """Return the path to the VSCE binary the staged worktree has
    pinned via ``bun.lock``.

    The repo dependency graph declares ``@vscode/vsce`` as a dev
    dependency of ``apps/vscode``, so
    ``<stage>/apps/vscode/node_modules/.bin/vsce`` is the canonical
    lockfile-resolved binary. Resolving through that path means a
    fresh build cannot silently pick up a newer vsce release.

    Raises :class:`BuildError` if the pinned binary is absent — the
    build fails closed rather than network-fetching a substitute.
    """
    candidate = stage_apps_vscode / "node_modules" / ".bin" / "vsce"
    if not candidate.exists():
        raise BuildError(
            f"pinned vsce binary missing: {candidate} — "
            "is @vscode/vsce installed in the staged worktree?"
        )
    return str(candidate)


# =============================================================================
# Canonical build steps (D05/D06)
# =============================================================================


def install_canonical_dependencies(
    stage: Path,
    *,
    run_visible: Optional[Callable[[Sequence[str], Path], None]] = None,
) -> None:
    """Dependency preparation (D05): ``bun install --frozen-lockfile``.

    Split out of :func:`run_canonical_build` so the mandatory formal
    qualification can run AFTER the dependency preparation it genuinely needs
    (the gate executes the incumbent ``vitest`` production differential from
    the workspace) and BEFORE the expensive build stages.

    ACT-CLINEMM-VTK-CANONICAL-VSIX-BUILDER-INTEGRATION-01.
    """
    runner = run_visible or (lambda argv, cwd: _default_run(argv, cwd, capture=False))
    runner(["bun", "install", "--frozen-lockfile"], stage)


def run_canonical_build(
    stage: Path,
    *,
    run_visible: Optional[Callable[[Sequence[str], Path], None]] = None,
    package_version: Optional[str] = None,
    dependencies_installed: bool = False,
) -> None:
    """Run the repo's canonical build pipeline:

        1. ``bun install --frozen-lockfile``          (D05, cwd=stage)
        2. ``bun run build:sdk``                       (cwd=stage)
        3. stamp the build-specific version in the STAGED manifest
           (after dependency installation, before runtime compilation)
        4. ``bun run vscode:prepublish``              (D06, cwd=stage/apps/vscode)

    ACT-CLINEMM-SOURCE-QUALIFICATION-CLOSURE-01 (D06 typecheck bypass
    retirement). The ``skip_typecheck`` shortcut (DOGFOOD-VSIX-QUALIFICATION01,
    CORRECTION03) routed the build through ``bun run protos`` +
    ``bun run build:webview`` + ``bun esbuild.mjs --production`` and therefore
    NEVER ran the canonical static gates. That shortcut is the root cause of
    the recurring source-qualification gap: an artifact could be produced from
    source that fails the host/compat/webview typechecks, and the resulting
    artifact could then be described as source-qualified.

    ``bun run vscode:prepublish`` (``apps/vscode``) is the ONE canonical
    source-delivery gate and it already covers, in this order:

      * ``bun run sync-parser-helper``  -- generated-source preparation
      * ``bun run lint``                -- canonical lint (``lint:proto`` included)
      * ``bun run check-types``         -- generated-source preparation
                                          (``bun run protos``) + host TypeScript
                                          (``tsc --noEmit``) + compatibility
                                          TypeScript (``check-types:compat``) +
                                          webview TypeScript (``webview-ui``
                                          ``tsc --noEmit``)
      * ``bun run build:webview``       -- webview production build
      * ``bun esbuild.mjs --production`` -- extension bundle

    There is deliberately NO bypass: the artifact cannot exist unless the
    canonical gates passed on the exact staged source.

    ACT-CLINEMM-REPRODUCIBLE-DOGFOOD-VSIX01-CORRECTION02.

    CORRECTION02 (D06 cwd): ``vscode:prepublish`` is owned by the
    VS Code workspace package (``apps/vscode/package.json``). Bun
    resolves workspace scripts from the current package's
    ``package.json``; running it from the monorepo root produces
    "Script not found 'vscode:prepublish'". The fix is to invoke it
    with ``cwd=<stage>/apps/vscode``. Real builds now exercise the
    correct workspace each script belongs to.

    ACT-CLINEMM-SOURCE-QUALIFICATION-CLOSURE-01 (D06 typecheck bypass
    retirement): the CORRECTION03 bypass is REMOVED. The full
    ``vscode:prepublish`` pipeline runs ``bun run check-types``
    (full-project ``tsc --noEmit`` + compatibility + webview
    TypeScript) and ``bun run lint`` (canonical lint, protobuf lint
    included) on the staged source. The CORRECTION03 rationale — a
    then-known pre-existing baseline of tsc errors in test files,
    bounded-isolated via the targeted ``check-types:c2-5-c4``,
    ``check-types:c2-4-c-bridge`` and ``check-types:c2-4-d-hub``
    scripts — no longer holds: the canonical host typecheck is now
    green, so the bypass only removed a real gate and let unqualified
    source reach an artifact.

    The orchestrator calls this helper rather than duplicating the
    three commands inline; a previous design tried to be explicit but
    the inline copy drifted from the canonical command list, which is
    exactly how the wrong-cwd defect escaped the test suite.

    ``run_visible`` is a test seam; the default streams stdout/stderr.

    ``dependencies_installed`` is set by the orchestrator after it ran
    :func:`install_canonical_dependencies` itself, so the frozen dependency
    installation is performed exactly once even though the mandatory formal
    qualification stage now sits between installation and compilation.
    """
    runner = run_visible or (lambda argv, cwd: _default_run(argv, cwd, capture=False))
    if not dependencies_installed:
        install_canonical_dependencies(stage, run_visible=runner)
    runner(["bun", "run", "build:sdk"], stage)
    if package_version is not None:
        # ACT-CLINEMM-DOGFOOD-VERSION-PROVENANCE-CORRECTION01:
        # registry.ts imports the staged package.json version into the
        # compiled runtime. Stamp it AFTER frozen dependency installation
        # (which may consult the manifest) but BEFORE any runtime
        # compilation. This mutates only the detached worktree manifest.
        write_package_version(
            stage / "apps" / "vscode" / "package.json",
            package_version,
        )
    runner(["bun", "run", "vscode:prepublish"], stage / "apps" / "vscode")


def build_elm_kernel(
    stage_apps_vscode: Path,
    *,
    kernel_name: Optional[str] = None,
    run_visible: Optional[Callable[[Sequence[str], Path], None]] = None,
    elm_compiler: Optional[dict] = None,
) -> Optional[dict]:
    """Invoke the tracked ``build-elm.sh`` inside the staged worktree
    so the Elm kernel bytes are produced from the same tracked Elm
    sources as the subject being packaged.

    ACT-CLINEMM-ELMIZE-P1-TOOLCHAIN-RESOLVER01: the resolver
    contract (explicit ``ELM_BIN`` → repo-local ``vendor/elm`` →
    system ``elm`` 0.19.2) lives in ``scripts/elm_toolchain.sh``,
    sourced by every kernel's ``build-elm.sh``. The orchestrator
    resolves the compiler once via :func:`resolve_elm_compiler` and
    passes it in as the ``ELM_BIN`` env var (the resolver's first
    and preferred branch). The same dict is returned so the
    caller can record ``ELM_VERSION`` + ``ELM_BIN_SHA256`` in the
    artifact metadata.

    ``run_visible`` is a test seam: defaulting to the module's
    :func:`_default_run` (streaming, fail-closed on non-zero exit).
    DOGFOOD-KERNEL-05 uses this seam to simulate a failing build.

    ``elm_compiler`` is a test seam: callers can pre-resolve the
    compiler and hand the dict in. When omitted (the production
    default), the resolver is invoked here so the contract is
    centralized at one place.
    """
    runner = run_visible or (
        lambda argv, cwd: _default_run(argv, cwd, capture=False)
    )

    # Resolve the Elm compiler ONCE per build, not once per kernel.
    compiler = elm_compiler or resolve_elm_compiler()

    # The orchestrator-supplied compiler path is propagated via env.
    # Production path: use the default `_default_run` contract but
    # inject ELM_BIN. The wrapper is reached when run_visible is the
    # default (None); test seams that record argv are exempt so
    # DOGFOOD-KERNEL-05 stays a pure argv assertion surface.
    if run_visible is None:
        base_runner = runner

        def runner_with_elm_bin(argv: Sequence[str], cwd: Path) -> None:
            env = os.environ.copy()
            env["ELM_BIN"] = str(compiler["path"])
            print(
                "+",
                " ".join(argv),
                "(env ELM_BIN=" + str(compiler["path"]) + ")",
                file=sys.stderr,
            )
            p = subprocess.run(
                list(argv),
                cwd=cwd,
                env=env,
                text=True,
                stdout=None,
                stderr=None,
            )
            if p.returncode != 0:
                raise BuildError(
                    f"command failed ({p.returncode}): {' '.join(argv)}"
                )

        runner = runner_with_elm_bin
        # Keep `base_runner` for the rare test that passes a
        # custom recorder but still wants env injection; reserved
        # for a future test seam.
        del base_runner

    for kernel in _ELM_KERNELS:
        if kernel_name is not None and kernel["name"] != kernel_name:
            continue
        build_script = stage_apps_vscode / Path(kernel["build_script"]).relative_to(
            Path("apps") / "vscode"
        )
        if not build_script.is_file():
            raise BuildError(
                f"Elm build script missing in worktree: {build_script} — "
                f"is {kernel['build_script']} tracked?"
            )
        # Execute the tracked build script. We deliberately invoke
        # the script (not the inline commands) so the project's
        # pinned Elm version + sha-emission policy stays the
        # authority. The script's own ``set -euo pipefail`` and
        # exit code propagation are sufficient: a non-zero exit
        # here raises BuildError via the wrapper above.
        runner([str(build_script)], stage_apps_vscode)

    return compiler


def vsce_package(
    stage_apps_vscode: Path,
    staged_vsix_out: Path,
    *,
    vsce_binary: Optional[str] = None,
    allow_secret: str = "sendgrid",
    run_visible: Optional[Callable[[Sequence[str], Path], None]] = None,
) -> None:
    """Run the pinned ``vsce package`` and write the VSIX at
    ``staged_vsix_out``. ``vsce_binary`` defaults to the lockfile-pinned
    binary via :func:`find_vsce_binary`."""
    binary = vsce_binary or find_vsce_binary(stage_apps_vscode)
    staged_vsix_out.parent.mkdir(parents=True, exist_ok=True)
    runner = run_visible or (lambda argv, cwd: _default_run(argv, cwd, capture=False))
    runner(
        [
            binary,
            "package",
            "--no-dependencies",
            "--allow-package-secrets",
            allow_secret,
            "--out",
            str(staged_vsix_out),
        ],
        stage_apps_vscode,
    )


# =============================================================================
# Artifact placement (D10)
# =============================================================================


def finalize_artifact(staged_vsix: Path, final_path: Path) -> None:
    """Atomically move the in-stage VSIX to ``final_path`` via a
    same-filesystem ``os.replace`` (a sibling ``.tmp`` is used for the
    cross-volume case). D10."""
    final_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_out = final_path.with_name(final_path.name + ".tmp")
    try:
        shutil.copy2(staged_vsix, tmp_out)
    except OSError as exc:
        try:
            os.unlink(tmp_out)
        except OSError:
            pass
        raise BuildError(f"cannot stage artifact {staged_vsix}: {exc}")
    try:
        os.replace(tmp_out, final_path)
    except OSError as exc:
        try:
            os.unlink(tmp_out)
        except OSError as unlink_exc:
            if unlink_exc.errno != errno.ENOENT:
                pass
        raise BuildError(f"cannot finalize artifact {final_path}: {exc}")

def _unlink_quietly(path: Path) -> None:
    """Remove ``path`` when it exists; never mask the caller's own failure."""
    try:
        os.unlink(path)
    except OSError:
        pass


def publish_artifact_with_qualification(
    staged_vsix: Path,
    final_path: Path,
    gate_receipt: Path,
) -> Path:
    """Publish a finalized artifact TOGETHER with its qualification receipt. D10.

    ACT-CLINEMM-VTK-CANONICAL-VSIX-BUILDER-INTEGRATION-01 (publication
    consistency). An advertised successful artifact may NEVER exist without the
    qualification evidence that describes it, so the pair is staged first and
    published receipt-first:

      1. both files are STAGED as siblings (nothing visible yet). If EITHER
         staging step fails, nothing is published at all — a pre-existing
         artifact (``--force``) survives byte-identical and unadvertised;
      2. the receipt is published (``os.replace``), then the artifact is
         published. If the artifact publication fails, the receipt published in
         step 2 is withdrawn so the invariant holds in both directions.

    Returns the durable receipt path next to the artifact.
    """
    final_path.parent.mkdir(parents=True, exist_ok=True)
    receipt_out = final_path.parent / (final_path.name + VTK_RECEIPT_PUBLICATION_SUFFIX)
    receipt_tmp = receipt_out.with_name(receipt_out.name + ".tmp")
    artifact_tmp = final_path.with_name(final_path.name + ".tmp")
    # ACT-CLINEMM-VTK-CANONICAL-VSIX-BUILDER-PREREQUISITE-CLOSURE-01
    # (publication rollback): a publication failure must CONSERVE the previously
    # published pair. Withdrawing the receipt on an artifact-replace failure left
    # the OLD artifact advertised without its OLD receipt — the pair invariant
    # broken in the opposite direction. The smallest correct seam keeps a
    # byte-copy of the pre-existing receipt (only when one exists) so rollback
    # RESTORES it instead of deleting it. This is ordinary exception rollback,
    # not crash atomicity: a process kill between the two ``os.replace`` calls is
    # still observable, and is not claimed to be otherwise.
    previous_receipt = None
    previous_receipt_backup = receipt_out.with_name(receipt_out.name + ".prev")
    if receipt_out.exists():
        try:
            shutil.copyfile(receipt_out, previous_receipt_backup)
        except OSError as exc:
            _unlink_quietly(previous_receipt_backup)
            raise BuildError(
                "HALT_VTK_RECEIPT_PUBLICATION_FAILED: the existing qualification "
                f"receipt {receipt_out.name} could not be conserved before "
                f"publishing {final_path.name}: {exc}. No artifact is published "
                "when the previously published pair cannot be restored."
            ) from exc
        previous_receipt = previous_receipt_backup

    try:
        shutil.copyfile(gate_receipt, receipt_tmp)
    except OSError as exc:
        _unlink_quietly(receipt_tmp)
        _unlink_quietly(previous_receipt_backup)
        raise BuildError(
            "HALT_VTK_RECEIPT_PUBLICATION_FAILED: the qualification receipt "
            f"for {final_path.name} could not be published from {gate_receipt}: "
            f"{exc}. No artifact is published without its matching "
            "qualification evidence."
        ) from exc
    try:
        shutil.copy2(staged_vsix, artifact_tmp)
    except OSError as exc:
        _unlink_quietly(receipt_tmp)
        _unlink_quietly(artifact_tmp)
        _unlink_quietly(previous_receipt_backup)
        raise BuildError(f"cannot stage artifact {staged_vsix}: {exc}") from exc

    try:
        os.replace(receipt_tmp, receipt_out)
    except OSError as exc:
        _unlink_quietly(receipt_tmp)
        _unlink_quietly(artifact_tmp)
        _unlink_quietly(previous_receipt_backup)
        raise BuildError(
            "HALT_VTK_RECEIPT_PUBLICATION_FAILED: the qualification receipt "
            f"for {final_path.name} could not be published: {exc}. No artifact "
            "is published without its matching qualification evidence."
        ) from exc
    try:
        os.replace(artifact_tmp, final_path)
    except OSError as exc:
        _unlink_quietly(artifact_tmp)
        if previous_receipt is not None:
            # Restore the receipt that was published with the surviving
            # artifact; the pair stays exactly as it was before this attempt.
            try:
                os.replace(previous_receipt, receipt_out)
            except OSError:
                _unlink_quietly(previous_receipt)
        else:
            # No receipt was published before, so none may survive: nothing
            # advertised the pre-existing artifact.
            _unlink_quietly(receipt_out)
        raise BuildError(f"cannot finalize artifact {final_path}: {exc}") from exc
    _unlink_quietly(previous_receipt_backup)
    return receipt_out




def compute_sha256(path: Path) -> str:
    """SHA-256 of a file's content. D10 — the artifact digest printed
    in the build's stdout JSON."""
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


# =============================================================================
# Install step (D11)
# =============================================================================


def install_vsix(
    install_cli: str,
    vsix_path: Path,
    repo: Path,
    *,
    run_visible: Optional[Callable[[Sequence[str], Path], None]] = None,
) -> None:
    """Run ``<cli> --install-extension <vsix> --force``."""
    require_executable(install_cli)
    runner = run_visible or (lambda argv, cwd: _default_run(argv, cwd, capture=False))
    runner(
        [install_cli, "--install-extension", str(vsix_path), "--force"],
        repo,
    )


def list_installed_extensions(install_cli: str, repo: Path) -> str:
    """Return the captured output of
    ``<cli> --list-extensions --show-versions``."""
    return _default_run(
        [install_cli, "--list-extensions", "--show-versions"], repo, capture=True
    )


# =============================================================================
# Top-level orchestrator
# =============================================================================


def default_dogfood_vsix_name(name: str, dogfood_version: str) -> str:
    """Return ``<name>-<dogfood_version>.vsix`` (e.g.
    ``clinemm-4.1.10-2f3bdfeee.vsix``). Centralised so DOGFOOD10 and
    the orchestrator use the same filename convention."""
    safe_version = re.sub(r"[^A-Za-z0-9._-]", "-", dogfood_version)
    return f"{name}-{safe_version}.vsix"


def build_dogfood_vsix(
    *,
    repo: Path,
    output_dir: Path,
    install: bool = False,
    install_cli: str = "codium-cline",
    extension_ns_name: str = "s1onique.clinemm",
    force: bool = False,
    extension_short_name: str = "clinemm",
    failure_capture_dir: Optional[Path] = None,
    # Test seams:
    run_cmd: Optional[Callable[[Sequence[str], Path], str]] = None,
    run_visible: Optional[Callable[[Sequence[str], Path], None]] = None,
    run_vtk: Optional[
        Callable[[Sequence[str], Path, Mapping[str, str]], int]
    ] = None,
    vtk_qualifier: Optional[Callable[..., dict]] = None,
    which: Optional[Callable[[str], Optional[str]]] = None,
) -> dict:
    """Compose D01..D12. Returns the result dict (also printed by the
    CLI). Raises :class:`BuildError` on any invariant violation.

    ``run_cmd`` / ``run_visible`` are test seams:
      - ``run_cmd(argv, cwd) -> str`` is the capturing runner.
      - ``run_visible(argv, cwd)`` is the streaming runner.

    On invocation, the orchestrator:
      1. D02 — checks the canonical worktree is clean (DOGFOOD01).
      2. D01 — captures exact HEAD and the 9-char short SHA.
      3. D07 — derives the dogfood version ``X.Y.Z-<shortsha>``.
      4. D10 — refuses to overwrite an existing artifact unless
         ``force=True`` (DOGFOOD10).
      5. D03 — snapshots the canonical clean-tree state and the
         source ``package.json`` byte content (DOGFOOD03, DOGFOOD03b).
      6. D04 — spins up a detached worktree at exact HEAD.
      7. D05 — ``bun install --frozen-lockfile``.
      8. D06 — ``bun run build:sdk`` then ``bun run vscode:prepublish``
         (the ONE canonical source-delivery gate: generated-source
         preparation, canonical lint including protobuf lint, host +
         compatibility + webview TypeScript, webview build, extension
         bundle). There is no bypass.
      9. D03 — re-asserts source ``package.json`` byte-equality
         AND canonical-tree porcelain equality (DOGFOOD03b).
     10. D07 (stage patch) — stamps the staged ``package.json``.
         Fails closed if the staged manifest is missing
         (DOGFOOD04b).
     11. CORRECTION06 — neuters ``scripts.vscode:prepublish`` in the
         STAGED package.json *unconditionally* so that ``vsce package``
         does not re-run the gate across a mutation boundary that has
         since introduced compiler-generated runtime assets. The
         canonical prepublish above (step 8) is the only run.
     12. D05 (VSCE authority) — runs the pinned ``vsce package``.
     13. DOGFOOD-KERNEL — builds the Elm kernel from tracked sources
         via ``build-elm.sh`` against the staged worktree (CORRECTION04),
         then stages the kernel into the non-gitignored runtime-assets/
         directory (CORRECTION03).
     14. D08 — verifies the embedded manifest version (DOGFOOD05).
     15. D09 — verifies payload sanity (DOGFOOD06, DOGFOOD07).
     16. D10 — finalizes the artifact and computes its SHA-256.
     17. D11 (optional) — installs and verifies the listing (DOGFOOD08).
     18. D12 — tears down the worktree and tempdir (DOGFOOD09).
    """
    if run_cmd is None:
        run_cmd = _default_run
    if run_visible is None:
        run_visible = lambda argv, cwd: _default_run(argv, cwd, capture=False)

    # ACT-CLINEMM-VTK-RID-C4-C1 — opt-in failure capture is set up inside the
    # build try/finally so the module-level stage ledger is always cleared.
    global _FAILURE_CAPTURE_STAGE_LEDGER
    capture_dir: Optional[Path] = None
    build_succeeded = False

    # ---- D02 CLEAN_SOURCE_ONLY (DOGFOOD01) ------------------------------
    status_output = run_cmd(
        ["git", "status", "--porcelain=v1", "--untracked-files=all"], repo
    )
    assert_clean_worktree(repo, status_output=status_output)

    # ---- D01 EXACT_SOURCE_BINDING ---------------------------------------
    head = full_sha_from_head(repo, run_cmd=run_cmd)
    short = short_sha_from_head(repo, run_cmd=run_cmd)
    source_tree = tree_sha_from_head(repo, run_cmd=run_cmd)
    source_pkg = repo / "apps" / "vscode" / "package.json"
    source_version = read_package_version(source_pkg)

    # ---- D07 PACKAGE_VERSION ---------------------------------------------
    dogfood_version = derive_dogfood_version(source_version, short)

    # ---- D10 ARTIFACT_IDENTITY -------------------------------------------
    output_dir.mkdir(parents=True, exist_ok=True)
    final_path = output_dir / default_dogfood_vsix_name(extension_short_name, dogfood_version)
    if final_path.exists() and not force:
        raise BuildError(f"refusing to overwrite {final_path}; use --force")
    # DOGFOOD10 — same error message the CLI surfaces.

    # ---- D03 SOURCE_IMMUTABILITY snapshots -------------------------------
    # CORRECTION01 (P1): capture both the canonical porcelain state
    # AND the source manifest byte-content so post-build we can assert
    # "before == after" on the canonical worktree (DOGFOOD03b).
    pinned_source_pkg_bytes = source_pkg.read_bytes()
    pinned_canonical_status = status_output

    # ---- D04 ISOLATED_BUILD (DOGFOOD09 via finally below) --------------
    temp = create_detached_worktree(
        repo, head, run_cmd=run_cmd, run_visible=run_visible
    )
    stage = Path(temp.name) / "worktree"
    stage_apps = stage / "apps" / "vscode"

    try:
        # ---- OPT-IN FAILURE CAPTURE SETUP (default OFF) ------------------
        if failure_capture_dir is not None:
            raw_capture = Path(failure_capture_dir)
            if not raw_capture.is_absolute():
                raise BuildError(
                    "HALT_FAILURE_CAPTURE_CONFIG: failure capture directory must "
                    f"be an absolute path: {failure_capture_dir}"
                )
            capture_dir = raw_capture.resolve()
            if capture_dir == stage or stage in capture_dir.parents:
                raise BuildError(
                    "HALT_FAILURE_CAPTURE_CONFIG: failure capture directory must "
                    f"be outside the disposable worktree: {capture_dir}"
                )
            try:
                capture_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
            except OSError as exc:
                raise BuildError(
                    "HALT_FAILURE_CAPTURE_CONFIG: cannot create failure capture "
                    f"directory {capture_dir}: {exc}"
                ) from exc
            _FAILURE_CAPTURE_STAGE_LEDGER = capture_dir
            _capture_write(
                capture_dir,
                "builder/context.json",
                json.dumps(_capture_context(), indent=2) + "\n",
            )
            _capture_write(
                capture_dir,
                "builder/tool-identity.json",
                json.dumps(_capture_tool_identity(), indent=2) + "\n",
            )
            _capture_write(
                capture_dir,
                "builder/manifest.json",
                json.dumps(
                    {
                        "run_id": f"{head[:9]}-{int(time.time())}-{os.getpid()}",
                        "source_head": head,
                        "source_tree": source_tree,
                        "tracked_state": status_output,
                        "worktree_path": str(stage),
                        "repo": str(repo),
                        "dogfood_version": dogfood_version,
                    },
                    indent=2,
                )
                + "\n",
            )

        # ---- D05 / D06 CANONICAL_BUILD ----------------------------------
        # CORRECTION02: delegate to ``run_canonical_build`` rather than
        # duplicate the three commands inline. The wrong-cwd defect for
        # ``vscode:prepublish`` escaped precisely because the inline
        # copy in this function diverged from the helper's source of
        # truth. Pinning once, here, also pins the test surface (the
        # helper is the unit-tested boundary).
        #
        # ACT-CLINEMM-VTK-CANONICAL-VSIX-BUILDER-PREREQUISITE-CLOSURE-01
        # (canonical prerequisite order): the COMPLETE canonical source build
        # runs FIRST, because the mandatory formal qualification genuinely
        # requires the generated sources and the compiled SDK modules that this
        # build produces. The previous ordering placed the formal gate between
        # the frozen dependency installation and this build, i.e. it qualified
        # a worktree that had neither generated sources nor built SDK modules —
        # a subject the gate cannot qualify. The prerequisites are supplied
        # exactly once, by the builder's own canonical helper
        # (``install_canonical_dependencies`` via ``run_canonical_build``):
        #
        #     frozen dependency installation
        #       -> generated-source preparation + SDK compilation
        #       -> canonical source-delivery gates (``vscode:prepublish``)
        #       -> complete canonical formal qualification (below)
        #       -> packaging
        #
        # Nothing is prepared outside this sequence, and no prerequisite is
        # executed twice.
        run_canonical_build(
            stage,
            run_visible=run_visible,
            package_version=dogfood_version,
        )

        # ---- MANDATORY VTK FORMAL QUALIFICATION --------------------------
        # ACT-CLINEMM-VTK-CANONICAL-VSIX-BUILDER-INTEGRATION-01: every
        # canonical VSIX build is preceded by successful formal qualification
        # of its EXACT source subject, run through the incumbent canonical
        # gate in its pinned Nix environment, inside the packaging worktree.
        # It is mandatory (no flag bypasses it), fail-closed, and publishes
        # nothing when it does not pass.
        #
        # The stage runs after the complete canonical source build above (its
        # required generated sources and SDK modules then exist) and before any
        # packaging step (the Elm kernel build, the provenance stamp and
        # ``vsce package`` all follow it).
        #
        # ``vtk_qualifier`` is a TEST seam (like ``run_cmd``/``run_visible``):
        # the production default is the real stage, and the CLI exposes no
        # way to replace it.
        qualifier = vtk_qualifier or run_vtk_formal_qualification
        vtk_qualification = qualifier(
            stage,
            source_head=head,
            source_tree=source_tree,
            receipt_path=stage / VTK_QUALIFICATION_RECEIPT_FILENAME,
            run_vtk=run_vtk,
            run_cmd=run_cmd,
            which=which,
            failure_capture_dir=failure_capture_dir,
        )

        # ---- D03 SOURCE_IMMUTABILITY post-build assertions --------------
        # CORRECTION01 (P1): two complementary checks.
        current_source_bytes = source_pkg.read_bytes()
        if current_source_bytes != pinned_source_pkg_bytes:
            raise BuildError(
                "source package.json mutated during build "
                f"(bytes {len(current_source_bytes)} != "
                f"{len(pinned_source_pkg_bytes)})"
            )
        assert_clean_worktree_equal(
            repo,
            expected_status=pinned_canonical_status,
            run_cmd=run_cmd,
        )

        # ---- D05 (cont.) VSCE_AUTHORITY: neuter the staged hook --------
        # ACT-CLINEMM-REPRODUCIBLE-DOGFOOD-VSIX01-CORRECTION06
        # (DUPLICATE-PREPUBLISH-SUPPRESSION).
        #
        # ``vsce package`` automatically invokes ``scripts.vscode:prepublish``
        # (NPM lifecycle integration). The orchestrator already ran the
        # real prepublish exactly once above (via run_canonical_build).
        # If the hook is left in place, vsce will run the gate AGAIN
        # against the post-Elm-build working tree, surfacing 74 Biome
        # errors against compiler-generated runtime-assets JS and
        # aborting packaging. The canonical prepublish must run
        # exactly once across the mutation boundary; the staged hook
        # is therefore neutered *unconditionally* (not gated on
        # skip_typecheck as CORRECTION04 had it) before the Elm build
        # + stage step introduces generated runtime assets.
        #
        # Precedent: Microsoft's vscode-documentdb builds, removes
        # scripts.vscode:prepublish from the staged manifest, then
        # invokes vsce package. Same separation of concerns.
        #
        # The mutation targets the staged manifest only; the source
        # package.json byte-equality assertion above (DOGFOOD03 /
        # DOGFOOD03b) is therefore preserved.
        stage_out = stage_apps / "dist" / final_path.name
        disable_vscode_prepublish_hook(stage_apps / "package.json")

        # ---- DOGFOOD-KERNEL: build + stage the Elm runtime asset -------
        # ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-SHADOW02-CORRECTION04
        # (WORKTREE-KERNEL-BUILD) adds the build step; CORRECTION03
        # (PACKAGING-DISCOVERY) added the stage step. The kernel lives
        # at apps/vscode/elm/completion-authority/vendor/ which is
        # gitignored by the nested .gitignore AND is NOT carried by a
        # ``git worktree add --detach`` (a linked worktree is a
        # checkout of the chosen commit, not a copy of arbitrary
        # generated / ignored files from the main working tree). So
        # we must (a) build the kernel IN the staged worktree from the
        # tracked Elm sources via build-elm.sh, then (b) copy it into
        # the package-owned, non-gitignored runtime-assets/ directory
        # immediately before vsce package so the staged copy is what
        # ends up in the VSIX. Only touches the detached worktree;
        # the canonical worktree is never modified (DOGFOOD03 /
        # DOGFOOD03b invariants still hold).
        #
        # ACT-CLINEMM-ELMIZE-P1-TOOLCHAIN-RESOLVER01: the compiler is
        # resolved on the build host by `resolve_elm_compiler` and
        # passed into each kernel's `build-elm.sh` via the `${ELM_BIN}`
        # env var. We capture the identity dict here so it can be
        # stamped into the artifact metadata.
        elm_compiler = build_elm_kernel(stage_apps, run_visible=run_visible)
        stage_elm_kernel_runtime_asset(stage_apps)

        # ACT-CLINEMM-DOGFOOD-VERSION-PROVENANCE-CORRECTION01:
        # Bind the staged extension bytes to the exact source identity
        # using the EXISTING build-provenance artifact read by the runtime.
        # The bundle SHA is independently computed from the compiled bytes;
        # it is not a substitute for the version identity.
        compiled_bundle = stage_apps / "dist" / "extension.js"
        if not compiled_bundle.is_file():
            raise BuildError(f"compiled extension runtime missing: {compiled_bundle}")
        write_build_provenance(
            stage_apps,
            source_head=head,
            extension_version=dogfood_version,
            source_package_path="apps/vscode/package.json",
            source_package_sha256=compute_sha256(source_pkg),
            source_package_bytes=source_pkg.stat().st_size,
            bundled_extension_sha256=compute_sha256(compiled_bundle),
            source_tree=source_tree,
            vtk_qualification=vtk_qualification,
        )

        vsce_package(stage_apps, stage_out, run_visible=run_visible)

        # ---- D08 PACKAGE_VERIFICATION (DOGFOOD05) -----------------------
        verify_vsix_manifest(stage_out, dogfood_version)

        # ACT-CLINEMM-DOGFOOD-VERSION-PROVENANCE-CORRECTION01:
        # independently verify the installed package manifest and the
        # version compiled into the runtime bundle agree with the VSIX
        # manifest. The bundle SHA-256 remains a separate artifact identity.
        verify_installed_version_identity(
            stage_out,
            dogfood_version,
            extract_runtime_version(read_vsix_bundle_bytes(stage_out)),
        )

        # ---- D09 PAYLOAD_SANITY (DOGFOOD06, DOGFOOD07) ------------------
        verify_vsix_payload(read_vsix_names(stage_out))

        # ---- D10 ARTIFACT_IDENTITY --------------------------------------
        # ACT-CLINEMM-VTK-CANONICAL-VSIX-BUILDER-INTEGRATION-01 (W2): the
        # artifact and the gate's OWN receipt are published as ONE pair, so no
        # newly advertised successful artifact can ever lack its matching
        # qualification evidence. A pre-existing artifact (``--force``) is left
        # untouched when the pair cannot be published.
        vtk_receipt_out = publish_artifact_with_qualification(
            stage_out,
            final_path,
            Path(vtk_qualification["receipt_path"]),
        )
        result = {
            "source_head": head,
            "source_tree": source_tree,
            "source_version": source_version,
            "dogfood_version": dogfood_version,
            "artifact": str(final_path),
            "sha256": compute_sha256(final_path),
            "bytes": final_path.stat().st_size,
            # ACT-CLINEMM-SOURCE-QUALIFICATION-CLOSURE-01: the artifact is
            # now produced ONLY through the canonical source-delivery gate
            # (`bun run vscode:prepublish`), so the artifact's source
            # qualification is bound to the canonical checks having passed
            # on the exact staged source.
            "source_delivery_gate": "bun run vscode:prepublish",
            "source_qualified": True,
            # ACT-CLINEMM-VTK-CANONICAL-VSIX-BUILDER-INTEGRATION-01 (W2):
            # the build receipt records the FORMAL qualification of the same
            # source subject, and the artifact's own identity separately.
            "vtk_qualification_status": vtk_qualification["status"],
            "vtk_qualification_command": vtk_qualification["command"],
            "vtk_qualification_exit_code": vtk_qualification["exit_code"],
            "vtk_qualification_duration_ms": vtk_qualification["duration_ms"],
            "vtk_toolchain_identity": vtk_qualification["toolchain_identity"],
            "vtk_gate_receipt_path": str(vtk_receipt_out),
            "vtk_gate_receipt_sha256": vtk_qualification["receipt_sha256"],
            "vtk_qualification_source_head": vtk_qualification["source_head"],
            "vtk_qualification_source_tree": vtk_qualification["source_tree"],
            "vsix_version": dogfood_version,
            "vsix_path": str(final_path),
            "vsix_byte_size": final_path.stat().st_size,
            "vsix_sha256": compute_sha256(final_path),
            # The three qualification scopes stay DISTINCT. Successful
            # packaging never establishes live qualification.
            "qualification_scopes": {
                VTK_SOURCE_QUALIFICATION_SCOPE: "PASS",
                VSIX_ARTIFACT_IDENTITY_SCOPE: "BOUND",
                LIVE_RUNTIME_QUALIFICATION_SCOPE: "NOT_CLAIMED",
            },
        }

        # ACT-CLINEMM-ELMIZE-P1-TOOLCHAIN-RESOLVER01: record the Elm
        # toolchain identity so the artifact is reproducible from
        # (source_head, elm_compiler) alone. `elm_compiler` may be
        # None in rare test seams; we still emit the dict keys so the
        # shape is stable.
        if elm_compiler is not None:
            result["elm_version"] = elm_compiler.get("version")
            result["elm_bin"] = str(elm_compiler.get("path"))
            result["elm_bin_sha256"] = elm_compiler.get("sha256")
            result["elm_toolchain_resolver_reason"] = elm_compiler.get("reason")

        # ---- D11 OPTIONAL_INSTALL (DOGFOOD08) ---------------------------
        if install:
            install_vsix(install_cli, final_path, repo, run_visible=run_visible)
            listing = list_installed_extensions(install_cli, repo)
            verify_install_listing(
                listing, extension_ns_name, dogfood_version
            )
            result["installed"] = f"{extension_ns_name}@{dogfood_version}"

        build_succeeded = True
        return result
    finally:
        # ---- D12 CLEANUP (DOGFOOD09) ------------------------------------
        # Single finally; ``create_detached_worktree()`` already cleans
        # its own tempdir on creation failure, so no separate outer
        # ``except`` block is needed to catch that case.
        try:
            # ACT-CLINEMM-VTK-RID-C4-C1 — preserve evidence OUTSIDE the
            # disposable worktree BEFORE cleanup. The capture dir was supplied
            # by the operator and sits outside ``temp``; the qualification
            # receipt is copied out of the worktree so it survives teardown.
            # A capture failure never changes the build outcome.
            if capture_dir is not None:
                try:
                    receipt_src = stage / VTK_QUALIFICATION_RECEIPT_FILENAME
                    if receipt_src.is_file():
                        _capture_write(
                            capture_dir,
                            "builder/qualification-receipt.json",
                            receipt_src.read_text(encoding="utf-8"),
                        )
                    _capture_write(
                        capture_dir,
                        "builder/summary.json",
                        json.dumps(
                            {
                                "succeeded": build_succeeded,
                                "source_head": head,
                                "source_tree": source_tree,
                                "worktree_path": str(stage),
                            },
                            indent=2,
                        )
                        + "\n",
                    )
                    _write_capture_manifest(capture_dir)
                except OSError as exc:
                    print(
                        f"WARNING: failure capture finalization failed: {exc}",
                        file=sys.stderr,
                    )
        finally:
            _FAILURE_CAPTURE_STAGE_LEDGER = None
            finalize_worktree(repo, stage, temp, run_visible=run_visible)


__all__ = [
    "BuildError",
    "derive_dogfood_version",
    "read_package_version",
    "read_vsix_package_version",
    "read_vsix_bundle_bytes",
    "extract_runtime_version",
    "verify_installed_version_identity",
    "write_package_version",
    "write_build_provenance",
    "disable_vscode_prepublish_hook",
    "short_sha_from_head",
    "full_sha_from_head",
    "assert_clean_worktree",
    "assert_clean_worktree_equal",
    "stage_elm_kernel_runtime_asset",
    "build_elm_kernel",
    "resolve_elm_compiler",
    "read_vsix_version",
    "read_vsix_names",
    "verify_vsix_manifest",
    "verify_vsix_payload",
    "verify_install_listing",
    "create_detached_worktree",
    "remove_worktree_quietly",
    "finalize_worktree",
    "find_vsce_binary",
    "run_canonical_build",
    "vsce_package",
    "finalize_artifact",
    "compute_sha256",
    "install_vsix",
    "list_installed_extensions",
    "default_dogfood_vsix_name",
    "build_dogfood_vsix",
]
