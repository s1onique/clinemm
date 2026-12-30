#!/usr/bin/env bash
# build-elm.sh
#
# Compile the prompt-work-scope-admission Elm kernel to JS.
# Pure bash. The compiler is resolved by the shared
# `scripts/elm_toolchain.sh` resolver (one toolchain authority across
# all policy kernels), pinned to Elm 0.19.2.
#
# ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01:
#   * Mirrors background-notify-authority/scripts/build-elm.sh exactly
#     in shape (resolver + cd "$HERE" + elm make + sidecars).
#   * Emits both `.js` and `.js.sha256` sidecars so the build
#     orchestrator can verify the produced bytes against the sidecar
#     hash (the artifact is checked by scripts/check-elm-policy-kernels.ts).

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# shellcheck source=scripts/elm_toolchain.sh
source "${HERE}/../../../../scripts/elm_toolchain.sh"

if [[ -z "${ELM_HOME:-}" ]]; then
    if [[ -d "${HOME}/.elm/0.19.2/packages" && -w "${HOME}/.elm/0.19.2/packages" ]]; then
        export ELM_HOME="${HOME}/.elm"
    elif [[ -d "/tmp/elm-home/0.19.2/packages" ]]; then
        export ELM_HOME="/tmp/elm-home"
    else
        export ELM_HOME="${HOME}/.elm"
    fi
fi

cd "${HERE}"

mkdir -p "${HERE}/vendor"

echo "[build-elm] compiling Main.elm -> vendor/prompt-work-scope-admission.js (elm ${ELM_VERSION} via ${ELM})"
"${ELM}" make "${HERE}/src/Main.elm" --output="${HERE}/vendor/prompt-work-scope-admission.js"

emit_sha() {
    local f="$1"
    shasum -a 256 "${f}" | awk '{print $1}' > "${f}.sha256"
}

emit_sha "${HERE}/vendor/prompt-work-scope-admission.js"
emit_sha "${HERE}/src/Main.elm"
emit_sha "${HERE}/src/Policy.elm"
emit_sha "${HERE}/src/Domain.elm"
emit_sha "${HERE}/src/Codec.elm"
emit_sha "${HERE}/elm.json"

echo "[build-elm] done:"
echo "   elm version                            -> ${ELM_VERSION}"
echo "   elm compiler path                      -> ${ELM}"
echo "   elm compiler sha256                    -> ${ELM_BIN_SHA256:-<unreadable>}"
echo "   prompt-work-scope-admission.js         -> $(cat "${HERE}/vendor/prompt-work-scope-admission.js.sha256")"
echo "   Main.elm                               -> $(cat "${HERE}/src/Main.elm.sha256")"
echo "   Policy.elm                             -> $(cat "${HERE}/src/Policy.elm.sha256")"
echo "   Domain.elm                             -> $(cat "${HERE}/src/Domain.elm.sha256")"
echo "   Codec.elm                              -> $(cat "${HERE}/src/Codec.elm.sha256")"
echo "   elm.json                               -> $(cat "${HERE}/elm.json.sha256")"
