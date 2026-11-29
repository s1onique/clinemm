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

echo "[build-elm] done:"
echo "   elm version            -> ${ELM_VERSION}"
echo "   elm compiler path      -> ${ELM}"
echo "   task-work-ledger.js    -> $(cat "${HERE}/vendor/task-work-ledger.js.sha256")"
