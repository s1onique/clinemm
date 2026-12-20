#!/usr/bin/env bash
# ACT-CLINEMM-VTK-CQ-06-C2 — run a repository-owned CLI inside the ADMITTED
# pinned canonical devShell when the runner bootstrap ran in this job, and
# otherwise run it directly.
#
# The fallback is NOT a toolchain substitution: without the bootstrap the
# canonical preflight observes the missing toolchain and the CLI reports typed
# NOT-READY reasons honestly (the same read-only observation it makes everywhere
# else). When the marker IS set the pinned devShell is mandatory — a missing nix
# there is a hard refusal rather than a silent downgrade.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd "$ROOT" || exit 1

if [ "${CQ06_PINNED_DEVSHELL:-0}" = "1" ]; then
    if ! command -v nix >/dev/null 2>&1; then
        echo "CQ06_ADMITTED_ENV_REFUSED: pinned devShell marker set but nix is unavailable" >&2
        exit 1
    fi
    export NIX_CONFIG="experimental-features = nix-command flakes"
    exec nix develop path:./tools/formal-verification --command "$@"
fi

exec "$@"
