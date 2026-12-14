#!/usr/bin/env bash
# build-elm.sh — compile the Task Work Ledger Elm kernel to JS.
#
# ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01.
#
# Toolchain authority: this script sources the SAME shared resolver as every
# other ClineMM kernel (`scripts/elm_toolchain.sh`). There is no second Elm
# distribution and no independent build system:
#
#   * it does NOT vendor a compiler of its own;
#   * when `${ELM_BIN}` is unset and no local `vendor/elm` exists, it reuses the
#     single compiler binary already tracked by the sibling
#     `elm/completion-authority` kernel (the one Elm 0.19.2 distribution in the
#     repo) by exporting `ELM_BIN` before the resolver runs;
#   * the resolver still pins 0.19.2 and fails closed on any version drift.
#
# Output: `vendor/task-work-ledger.js` plus `.sha256` sidecars for the bundle
# and every source file, matching the convention that
# `scripts/build_dogfood_vsix_lib.py` (`stage_elm_kernel_runtime_asset`) reads.

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Reuse the single tracked Elm 0.19.2 compiler. `HERE` is
# apps/vscode/elm/task-work-ledger, so the sibling kernel is one level up.
if [[ -z "${ELM_BIN:-}" && ! -x "${HERE}/vendor/elm" ]]; then
    SIBLING_ELM="${HERE}/../completion-authority/vendor/elm"
    if [[ -x "${SIBLING_ELM}" ]]; then
        export ELM_BIN="${SIBLING_ELM}"
    fi
fi

# shellcheck source=scripts/elm_toolchain.sh
source "${HERE}/../../../../scripts/elm_toolchain.sh"

# Pin ELM_HOME so the build is hermetic against host elm drift. The compiler
# needs a WRITABLE package cache (it locks `${ELM_HOME}/0.19.2/packages/lock`),
# so a read-only `~/.elm` falls back to the shared /tmp cache used by the other
# kernels.
if [[ -z "${ELM_HOME:-}" ]]; then
    if [[ -d "${HOME}/.elm/0.19.2/packages" && -w "${HOME}/.elm/0.19.2/packages" ]]; then
        export ELM_HOME="${HOME}/.elm"
    elif [[ -d "/tmp/elm-home/0.19.2/packages" ]]; then
        export ELM_HOME="/tmp/elm-home"
    else
        export ELM_HOME="${HOME}/.elm"
    fi
fi

mkdir -p "${HERE}/vendor"

# ACT-CLINEMM-DEV-02A-C3-C5-C1 (F59/B05) — EXCLUSIVE PUBLICATION.
#
# `vendor/` is a SHARED output path. Two concurrent builds would interleave
# `elm make` output and provenance publication and could publish an artifact
# whose bytes belong to one run and whose metadata belong to another. An atomic
# `mkdir` lock makes the second writer refuse instead of racing; the EXIT trap
# removes it on every path, including failure.
LOCK_DIR="${HERE}/vendor/.build.lock"
if ! mkdir "${LOCK_DIR}" 2>/dev/null; then
    echo "HALT_KERNEL_BUILD_CONCURRENT_PUBLICATION: another build holds ${LOCK_DIR}" >&2
    exit 5
fi
trap 'rmdir "${LOCK_DIR}" 2>/dev/null || true' EXIT

NODE_BIN="${NODE_BIN:-$(command -v node 2>/dev/null || command -v bun 2>/dev/null || true)}"
if [[ -z "${NODE_BIN}" ]]; then
    echo "HALT_KERNEL_PROVENANCE_TOOLCHAIN_UNAVAILABLE" >&2
    echo "fatal: no node/bun available to compute the build-input fingerprint." >&2
    echo "       the build refuses to publish an unproven artefact." >&2
    exit 3
fi

# ACT-CLINEMM-DEV-02A-C3-C5-C1 (F55/B01) — CAPTURE THE BUILD SUBJECT FIRST.
#
# The fingerprint is taken BEFORE the compiler runs, so the artifact cannot acquire
# provenance that claims inputs it never saw. Publication then has to prove the
# inputs have not moved (see the --expect-digest pass at the end).
INPUT_DIGEST_FILE="$(mktemp "${TMPDIR:-/tmp}/twl-kernel-inputs.XXXXXX")"
trap 'rm -f "${INPUT_DIGEST_FILE}"; rmdir "${LOCK_DIR}" 2>/dev/null || true' EXIT
echo "[build-elm] capturing the material build inputs before compilation"
"${NODE_BIN}" "${HERE}/scripts/kernel-build-inputs.mjs" \
    --capture-digest "${INPUT_DIGEST_FILE}" \
    --root "${HERE}" \
    --compiler "${ELM}" \
    --compiler-version "${ELM_VERSION}" > /dev/null
echo "   build input digest (before) -> $(cat "${INPUT_DIGEST_FILE}")"

# Elm resolves `elm.json` by walking up from the COMPILER'S working directory,
# not from the absolute path passed to `elm make`.
cd "${HERE}"

echo "[build-elm] compiling Main.elm -> vendor/task-work-ledger.js (elm ${ELM_VERSION} via ${ELM})"
"${ELM}" make "${HERE}/src/Main.elm" --output="${HERE}/vendor/task-work-ledger.js"

emit_sha() {
    local f="$1"
    shasum -a 256 "${f}" | awk '{print $1}' > "${f}.sha256"
}

emit_sha "${HERE}/vendor/task-work-ledger.js"
emit_sha "${HERE}/src/Main.elm"
emit_sha "${HERE}/src/Domain.elm"
emit_sha "${HERE}/src/Transition.elm"
emit_sha "${HERE}/src/Codec.elm"
emit_sha "${HERE}/elm.json"

# ACT-CLINEMM-DEV-02A-C3-C5 (W4.3): BIND THE GENERATED ARTIFACT TO ITS MATERIAL
# BUILD INPUTS.
#
# The output checksum above says only that the bytes equal whatever was hashed;
# it says nothing about WHICH inputs produced them, and the bundle is
# gitignored, so a clean worktree proves nothing either. The provenance
# document therefore records the deterministic build-input fingerprint, the
# compiler identity, the protocol compatibility identity and the artifact
# digest together.
#
# It is emitted HERE — after `elm make` succeeded — and only here. The script is
# `set -euo pipefail`, so a failed or interrupted compile exits before this
# block and can never refresh the metadata of a stale artifact.
echo "[build-elm] binding vendor/task-work-ledger.js to its material build inputs"
"${NODE_BIN}" "${HERE}/scripts/kernel-build-inputs.mjs" \
    --write-metadata \
    --root "${HERE}" \
    --artifact "${HERE}/vendor/task-work-ledger.js" \
    --metadata "${HERE}/vendor/task-work-ledger.js.build.json" \
    --compiler "${ELM}" \
    --compiler-version "${ELM_VERSION}" \
    --expect-digest "${INPUT_DIGEST_FILE}" > /dev/null
echo "   build input digest (after)  -> $(node -e 'const c=require("'"${HERE}"'/vendor/task-work-ledger.js.build.json");process.stdout.write(c.buildInputDigest)' 2>/dev/null || echo '(see .build.json)')"

echo "[build-elm] done:"
echo "   elm version            -> ${ELM_VERSION}"
echo "   elm compiler path      -> ${ELM}"
echo "   task-work-ledger.js    -> $(cat "${HERE}/vendor/task-work-ledger.js.sha256")"
