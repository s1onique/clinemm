#!/usr/bin/env bash
# test-elm.sh — run the Elm-native transition-kernel tests.
#
# ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01.
#
# Uses the repo-wide elm-test convention (see the sibling kernels' scripts):
# `elm-test` is a Node shim that delegates to the system `elm` for the actual
# compile/run. Both must be available:
#
#   elm       0.19.2  (or  ELM_BIN=/abs/path/to/elm)
#   elm-test  0.19.x  (e.g. `bun add -g elm-test` / `npm i -g elm-test`)
#
# ELM_HOME must be WRITABLE (the compiler locks
# `${ELM_HOME}/0.19.2/packages/lock`); when `~/.elm` is read-only this script
# falls back to the shared /tmp cache the kernels already use.

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

ELM="${ELM_BIN:-$(command -v elm 2>/dev/null || true)}"
ELM_TEST="${ELM_TEST_BIN:-$(command -v elm-test 2>/dev/null || true)}"

if [[ -z "${ELM}" || ! -x "${ELM}" ]]; then
    echo "HALT_ELM_COMPILER_NOT_ON_PATH" >&2
    echo "fatal: no Elm compiler (set ELM_BIN or install Elm 0.19.2)" >&2
    exit 1
fi

if [[ -z "${ELM_TEST}" || ! -x "${ELM_TEST}" ]]; then
    echo "HALT_ELM_TEST_NOT_ON_PATH" >&2
    echo "fatal: no elm-test (set ELM_TEST_BIN or install elm-test 0.19.x)" >&2
    exit 2
fi

if [[ -z "${ELM_HOME:-}" ]]; then
    if [[ -d "${HOME}/.elm/0.19.2/packages" && -w "${HOME}/.elm/0.19.2/packages" ]]; then
        export ELM_HOME="${HOME}/.elm"
    elif [[ -d "/tmp/elm-home/0.19.2/packages" ]]; then
        export ELM_HOME="/tmp/elm-home"
    else
        export ELM_HOME="${HOME}/.elm"
    fi
fi

# elm-test resolves `elm` from PATH.
export PATH="$(dirname "${ELM}"):${PATH}"

cd "${HERE}"
exec "${ELM_TEST}" tests/TaskWorkLedgerTest.elm tests/Brq04bRelativeCriterionTest.elm tests/Brq04bc1SchemaBarrierTest.elm tests/Brq04c3AuthorityConservationTest.elm
