#!/usr/bin/env bash
# build_elm_policy_kernels.sh
#
# ACT-CLINEMM-CI-03-CLEAN-RUNNER-ELM-KERNEL-ADMISSION-01.
#
# Prepare the COMPILED Elm policy kernels on a clean runner, before the first
# policy-consuming step runs.
#
# WHY THIS EXISTS
# ---------------
# The Elm policy kernels (`apps/vscode/elm/<kernel>`) are the AUTHORITY for
# several production policies, and the compiled bundles are BUILD ARTIFACTS:
# `elm/<kernel>/.gitignore` excludes `vendor/*.js` and `vendor/*.js.sha256`, so
# a clean checkout has none of them. The fail-closed gate
# `apps/vscode/scripts/check-elm-policy-kernels.ts` is the first command of
# `test:vitest:c2-4-c-bridge` (which `ci:check-all` runs in the Quality Checks
# job), so without preparation a clean CI runner fails with every kernel
# reported `missing_bundle`. This script is that preparation seam.
#
# WHAT IT DOES
# ------------
#   1. ADMITS one architecture-appropriate Elm compiler of the version pinned by
#      `scripts/elm_toolchain.sh` from the official Elm release, verifying the
#      downloaded archive against the pinned SHA-256 digest (fail closed).
#   2. Verifies the admitted binary through the EXISTING shared resolver
#      (`scripts/elm_toolchain.sh`) — there is no second resolver and no
#      version relaxation.
#   3. Sets ONE explicit `ELM_BIN` and a FRESH, isolated, writable `ELM_HOME`
#      for the whole build (never an inherited package cache).
#   4. Builds EVERY kernel selected by the real gate, using each kernel's own
#      `scripts/build-elm.sh`, SEQUENTIALLY: the builders share output paths
#      and are not established as concurrency-safe.
#   5. Runs the UNCHANGED real gate `bun run check:elm-policy-kernels`.
#
# The kernel inventory is READ FROM THE GATE SOURCE itself
# (`ELM_POLICY_KERNELS` in `apps/vscode/scripts/check-elm-policy-kernels.ts`),
# not duplicated here, so the set of kernels this script builds and the set the
# consumer's gate requires cannot drift. A failed extraction fails closed.
#
# Exit codes
# ----------
#   0 — every kernel built from the checked-out sources and the real gate passed
#   1+ — first failure (admission, resolver, build, or gate) propagates nonzero

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
GATE_SOURCE="${REPO_ROOT}/apps/vscode/scripts/check-elm-policy-kernels.ts"
TOOLCHAIN_RESOLVER="${REPO_ROOT}/scripts/elm_toolchain.sh"

halt() {
    echo "HALT_ELM_KERNEL_PREPARATION: $*" >&2
    exit 1
}

[[ -f "${GATE_SOURCE}" ]] || halt "gate source not found: ${GATE_SOURCE}"
[[ -f "${TOOLCHAIN_RESOLVER}" ]] || halt "shared resolver not found: ${TOOLCHAIN_RESOLVER}"

# ---------------------------------------------------------------------------
# 1. Compiler pin — read from the ONE existing toolchain authority.
# ---------------------------------------------------------------------------
ELM_PIN="$(sed -n 's/^ELM_REQUIRED_VERSION="\([0-9][0-9.]*\)"$/\1/p' "${TOOLCHAIN_RESOLVER}" | head -1)"
[[ -n "${ELM_PIN}" ]] || halt "cannot read ELM_REQUIRED_VERSION from ${TOOLCHAIN_RESOLVER}"
echo "ELM_COMPILER_PIN=${ELM_PIN} (source: scripts/elm_toolchain.sh)"

# ---------------------------------------------------------------------------
# 2. Platform + pinned official-release asset identity.
#
#    Digests are the sha256 values of the assets of the official elm/compiler
#    release tag ${ELM_PIN}. They are NEVER invented: the archive is hashed
#    after download and must equal the pinned value.
# ---------------------------------------------------------------------------
OS_NAME="$(uname -s)"
ARCH_NAME="$(uname -m)"
case "${OS_NAME}:${ARCH_NAME}" in
    Linux:x86_64)
        PLATFORM_ID="linux-x64"
        ELM_ASSET="elm-${ELM_PIN}-linux-x64.gz"
        ELM_ASSET_SHA256="66320d27701654fa11bd0e8d84bdf9829694d5770c8dcee2dede6160fad58737"
        ;;
    Linux:aarch64 | Linux:arm64)
        PLATFORM_ID="linux-arm64"
        ELM_ASSET="elm-${ELM_PIN}-linux-arm.gz"
        ELM_ASSET_SHA256="a2bb23e8af8c9874ed1f700fdba4d25636699313dff04695598c41055028c8f5"
        ;;
    Darwin:arm64)
        PLATFORM_ID="darwin-arm64"
        ELM_ASSET="elm-${ELM_PIN}-mac-arm.gz"
        ELM_ASSET_SHA256="8b02a7fac1643b39acb87ae2a8e10f0f1534fe61940ca08ab17dfc2ac98115c8"
        ;;
    Darwin:x86_64)
        PLATFORM_ID="darwin-x64"
        ELM_ASSET="elm-${ELM_PIN}-mac-x64.gz"
        ELM_ASSET_SHA256="bcfbec1ee85bf87e29da23ea6cb597caa4613b74df77b4a3a40d881df1fa0410"
        ;;
    *)
        halt "no pinned Elm ${ELM_PIN} distribution admitted for platform ${OS_NAME}/${ARCH_NAME}"
        ;;
esac

ELM_RELEASE_URL="https://github.com/elm/compiler/releases/download/${ELM_PIN}/${ELM_ASSET}"
echo "ELM_ADMITTED_PLATFORM=${PLATFORM_ID}"
echo "ELM_ADMITTED_ASSET=${ELM_ASSET}"
echo "ELM_ADMITTED_ASSET_SHA256=${ELM_ASSET_SHA256}"
echo "ELM_ADMITTED_SOURCE=${ELM_RELEASE_URL}"

# ---------------------------------------------------------------------------
# 3. Job-private admission directory + FRESH writable ELM_HOME.
# ---------------------------------------------------------------------------
ADMIT_ROOT="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/elm-policy-kernels.XXXXXX")"
ELM_BIN="${ADMIT_ROOT}/elm-${ELM_PIN}"
export ELM_HOME="${ADMIT_ROOT}/elm-home"
mkdir -p "${ELM_HOME}"

# Optional DEPENDENCY-ONLY cache seed (`ELM_DEPENDENCY_CACHE`), for hosts that
# cannot reach package.elm-lang.org (offline / TLS-intercepted sandboxes). It
# must be an ELM_HOME-shaped directory holding `0.19.2/packages`; only that
# dependency tree is copied into the fresh ELM_HOME, and its identity is
# verified against the repository-owned external-dependency commitment below.
# CI does not set this: a clean runner resolves the packages declared by the
# committed `elm.json` manifests into the fresh ELM_HOME.
if [[ -n "${ELM_DEPENDENCY_CACHE:-}" ]]; then
    [[ -d "${ELM_DEPENDENCY_CACHE}/0.19.2/packages" ]] ||
        halt "ELM_DEPENDENCY_CACHE must contain 0.19.2/packages: ${ELM_DEPENDENCY_CACHE}"
    echo "ELM_DEPENDENCY_CACHE_SEED=${ELM_DEPENDENCY_CACHE}"
    cp -R "${ELM_DEPENDENCY_CACHE}/0.19.2" "${ELM_HOME}/0.19.2"
    rm -f "${ELM_HOME}/0.19.2/packages/lock"
fi

# Optional pre-downloaded archive (`ELM_ADMIT_ARCHIVE`). It is still verified
# against the pinned digest, so it changes only where the bytes come from —
# never what is admitted. An unset value downloads from the pinned release URL.
if [[ -n "${ELM_ADMIT_ARCHIVE:-}" ]]; then
    [[ -f "${ELM_ADMIT_ARCHIVE}" ]] || halt "ELM_ADMIT_ARCHIVE is not a file: ${ELM_ADMIT_ARCHIVE}"
    ELM_ARCHIVE="${ELM_ADMIT_ARCHIVE}"
    echo "ELM_ADMITTED_ARCHIVE_SOURCE=${ELM_ADMIT_ARCHIVE} (predownloaded, digest-verified)"
else
    command -v curl >/dev/null 2>&1 || halt "curl is required to admit the Elm archive"
    ELM_ARCHIVE="${ADMIT_ROOT}/${ELM_ASSET}"
    echo "[admit] downloading ${ELM_RELEASE_URL}"
    curl -fsSL --retry 2 --max-time 300 -o "${ELM_ARCHIVE}" "${ELM_RELEASE_URL}" ||
        halt "download failed: ${ELM_RELEASE_URL}"
    echo "ELM_ADMITTED_ARCHIVE_SOURCE=${ELM_RELEASE_URL}"
fi

sha256_file() {
    if command -v shasum >/dev/null 2>&1; then
        shasum -a 256 "$1" | awk '{print $1}'
    elif command -v sha256sum >/dev/null 2>&1; then
        sha256sum "$1" | awk '{print $1}'
    else
        halt "no sha256 tool (shasum/sha256sum) available"
    fi
}

ELM_ARCHIVE_SHA256="$(sha256_file "${ELM_ARCHIVE}")"
if [[ "${ELM_ARCHIVE_SHA256}" != "${ELM_ASSET_SHA256}" ]]; then
    halt "archive digest mismatch for ${ELM_ASSET}: expected ${ELM_ASSET_SHA256}, got ${ELM_ARCHIVE_SHA256}"
fi
echo "ELM_ADMITTED_ARCHIVE_SHA256_OBSERVED=${ELM_ARCHIVE_SHA256}"

gunzip -c "${ELM_ARCHIVE}" > "${ELM_BIN}" || halt "cannot decompress ${ELM_ASSET}"
chmod 755 "${ELM_BIN}"
[[ -x "${ELM_BIN}" ]] || halt "admitted compiler is not executable: ${ELM_BIN}"

ELM_OBSERVED_VERSION="$("${ELM_BIN}" --version 2>/dev/null || true)"
[[ "${ELM_OBSERVED_VERSION}" == "${ELM_PIN}" ]] ||
    halt "admitted compiler reports version '${ELM_OBSERVED_VERSION}', pinned '${ELM_PIN}'"

export ELM_BIN
echo "ELM_ADMITTED_BIN=${ELM_BIN}"
echo "ELM_ADMITTED_VERSION=${ELM_OBSERVED_VERSION}"
echo "ELM_ADMITTED_BIN_SHA256=$(sha256_file "${ELM_BIN}")"
echo "ELM_HOME=${ELM_HOME}"

# ---------------------------------------------------------------------------
# 4. Verify the admitted binary THROUGH the existing shared resolver.
#
#    Sourced with HERE unset so the resolver cannot fall back to any
#    repo-local/system compiler: the explicit ELM_BIN branch is the only one
#    that can succeed here, and the resolver still enforces the version pin.
# ---------------------------------------------------------------------------
RESOLVER_OUT="$(
    HERE="" ELM_BIN="${ELM_BIN}" bash -c '
        set -euo pipefail
        source "$1"
        printf "ELM=%s\nELM_VERSION=%s\nELM_BIN_SHA256=%s\n" "$ELM" "$ELM_VERSION" "$ELM_BIN_SHA256"
    ' _ "${TOOLCHAIN_RESOLVER}"
)" || halt "shared resolver rejected the admitted compiler (scripts/elm_toolchain.sh)"
echo "${RESOLVER_OUT}"
echo "ELM_RESOLVER_AUTHORITY=scripts/elm_toolchain.sh"

# Bind the resolver's OWN verified identities into this shell so every build
# below is driven by the resolver's answer, not by a re-derivation here.
ELM_VERSION="$(printf '%s\n' "${RESOLVER_OUT}" | sed -n 's/^ELM_VERSION=//p')"
ELM_BIN_SHA256_RESOLVED="$(printf '%s\n' "${RESOLVER_OUT}" | sed -n 's/^ELM_BIN_SHA256=//p')"
[[ "${ELM_VERSION}" == "${ELM_PIN}" ]] ||
    halt "resolver reported ELM_VERSION='${ELM_VERSION}', pinned '${ELM_PIN}'"
echo "ELM_VERSION=${ELM_VERSION}"
echo "ELM_BIN_SHA256=${ELM_BIN_SHA256_RESOLVED}"

# ---------------------------------------------------------------------------
# 5. Kernel inventory — read from the gate's own explicit list.
# ---------------------------------------------------------------------------
KERNELS="$(
    awk '
        /const ELM_POLICY_KERNELS = \[/ { in_list = 1; next }
        in_list && /\] as const/ { in_list = 0 }
        in_list { print }
    ' "${GATE_SOURCE}" | sed -n 's/^[[:space:]]*"\([a-z0-9-]*\)",\{0,1\}[[:space:]]*$/\1/p'
)"
[[ -n "${KERNELS}" ]] || halt "cannot extract ELM_POLICY_KERNELS from ${GATE_SOURCE}"

KERNEL_COUNT=0
for kernel in ${KERNELS}; do
    [[ -f "${REPO_ROOT}/apps/vscode/elm/${kernel}/scripts/build-elm.sh" ]] ||
        halt "gate lists kernel '${kernel}' but apps/vscode/elm/${kernel}/scripts/build-elm.sh is missing"
    KERNEL_COUNT=$((KERNEL_COUNT + 1))
done
[[ "${KERNEL_COUNT}" -gt 0 ]] || halt "gate kernel inventory is empty"
echo "ELM_POLICY_KERNEL_INVENTORY_SOURCE=apps/vscode/scripts/check-elm-policy-kernels.ts (ELM_POLICY_KERNELS)"
echo "ELM_POLICY_KERNEL_COUNT=${KERNEL_COUNT}"
echo "ELM_POLICY_KERNELS=$(echo "${KERNELS}" | tr '\n' ' ')"

# ---------------------------------------------------------------------------
# 5b. Dependency content identity — verified with the repository-owned
#     commitment authority (`tools/formal-verification/status/
#     external-dependency-commitment.ts` + the committed
#     `apps/vscode/elm/task-work-ledger/elm-external-packages.commitment.json`).
#     A different or substituted package content refuses, never builds.
# ---------------------------------------------------------------------------
verify_external_dependency_content() {
    local packages_dir="${ELM_HOME}/0.19.2/packages"
    local module_path="${REPO_ROOT}/tools/formal-verification/status/external-dependency-commitment.ts"
    local commitment_path="${REPO_ROOT}/apps/vscode/elm/task-work-ledger/elm-external-packages.commitment.json"
    [[ -d "${packages_dir}" ]] || halt "ELM_HOME has no 0.19.2/packages directory: ${packages_dir}"
    [[ -f "${module_path}" && -f "${commitment_path}" ]] ||
        halt "external dependency commitment authority is missing"
    bun -e '
        const mod = await import(process.argv[1]);
        const text = await Bun.file(process.argv[2]).text();
        const parsed = mod.parseExternalDependencyCommitment(text);
        if (!parsed.commitment) {
            console.error("ELM_DEPENDENCY_COMMITMENT=REFUSED " + JSON.stringify(parsed.reasons));
            process.exit(1);
        }
        const result = mod.verifyExternalDependencyContents(process.argv[3], parsed.commitment);
        if (!result.ok) {
            console.error("ELM_DEPENDENCY_COMMITMENT=MISMATCH " + JSON.stringify(result.reasons));
            process.exit(1);
        }
        console.log("ELM_DEPENDENCY_COMMITMENT=VERIFIED packages=" + result.observed.length + " set_fingerprint=" + parsed.setFingerprint);
        for (const p of result.observed) {
            console.log("ELM_DEPENDENCY_PACKAGE=" + p.name + "@" + p.version + " content_digest=" + p.contentDigest);
        }
    ' "${module_path}" "${commitment_path}" "${packages_dir}" ||
        halt "ELM_HOME packages do not match the committed external dependency content"
}
verify_external_dependency_content

# ---------------------------------------------------------------------------
# 6. Build every kernel selected by the gate, SEQUENTIALLY, with the ONE
#    admitted ELM_BIN and the FRESH ELM_HOME. First failure exits nonzero
#    (set -e) so no consumer ever runs against a partially built set.
# ---------------------------------------------------------------------------
for kernel in ${KERNELS}; do
    echo "==============================================================================="
    echo "[build-elm-policy-kernels] building ${kernel} (elm ${ELM_VERSION} @ ${ELM_BIN})"
    echo "==============================================================================="
    bash "${REPO_ROOT}/apps/vscode/elm/${kernel}/scripts/build-elm.sh" ||
        halt "build failed for kernel '${kernel}' — refusing to hand an incomplete kernel set to consumers"
done

# ---------------------------------------------------------------------------
# 7. Run the UNCHANGED real gate against the freshly built output.
# ---------------------------------------------------------------------------
command -v bun >/dev/null 2>&1 || halt "bun is required to run the real kernel gate"
echo "[build-elm-policy-kernels] running the real gate: bun run check:elm-policy-kernels"
( cd "${REPO_ROOT}/apps/vscode" && bun run check:elm-policy-kernels ) ||
    halt "the real kernel gate refused the freshly built artifacts"

echo "ELM_POLICY_KERNEL_PREPARATION=OK kernels=${KERNEL_COUNT} platform=${PLATFORM_ID} elm=${ELM_OBSERVED_VERSION} elm_bin_sha256=$(sha256_file "${ELM_BIN}") elm_home=${ELM_HOME}"
