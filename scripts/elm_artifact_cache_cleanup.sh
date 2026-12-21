#!/usr/bin/env bash
# elm_artifact_cache_cleanup.sh
#
# ACT-CLINEMM-CI-03-C1-UNSEEDED-ELM-DEPENDENCY-BOOTSTRAP-01 P1.
#
# Drop the Elm compiler's per-package artifact cache (`artifacts.dat`) from the
# dependency tree and PROVE zero residual artifacts.dat before the authoritative
# policy kernels build, so nothing precompiled can stand in for the verified
# package SOURCES.
#
# This is a sourceable function library: `build_elm_policy_kernels.sh` sources it
# and calls `drop_compiler_artifact_cache <packages_dir>` on BOTH the seeded and
# unseeded acquisition control paths. It can also be executed directly for a
# bounded witness:
#
#   bash scripts/elm_artifact_cache_cleanup.sh <packages_dir>
#   bash scripts/elm_artifact_cache_cleanup.sh                     # uses $ELM_HOME
#
# Fail-closed contract:
#   - a missing/unprovided packages dir refuses (nonzero);
#   - a `find` deletion error is PROPAGATED, never swallowed with `|| true`;
#   - a non-empty residual artifacts.dat enumeration refuses (nonzero), so
#     "cleanup printed success" is never substituted for "zero residual";
#   - a failed `packages/lock` removal refuses (nonzero).
#
# Exit codes: 0 — zero residual artifacts.dat (and lock removed); 1 — refused.

set -euo pipefail

drop_compiler_artifact_cache() {
    local packages_dir="${1:-}"

    if [[ -z "${packages_dir}" ]]; then
        echo "HALT_ELM_ARTIFACT_CACHE_CLEANUP: packages dir not provided" >&2
        return 1
    fi
    if [[ ! -d "${packages_dir}" ]]; then
        echo "HALT_ELM_ARTIFACT_CACHE_CLEANUP: packages dir does not exist: ${packages_dir}" >&2
        return 1
    fi

    # Delete the compiler's per-package artifact cache; NEVER ignore find errors.
    if ! find "${packages_dir}" -type f -name 'artifacts.dat' -delete; then
        echo "HALT_ELM_ARTIFACT_CACHE_CLEANUP: failed to delete artifacts.dat under ${packages_dir}" >&2
        return 1
    fi

    # Prove zero residual artifacts.dat before the authoritative policy build.
    local residual
    if ! residual="$(find "${packages_dir}" -type f -name 'artifacts.dat')"; then
        echo "HALT_ELM_ARTIFACT_CACHE_CLEANUP: failed to enumerate residual artifacts.dat under ${packages_dir}" >&2
        return 1
    fi
    if [[ -n "${residual}" ]]; then
        printf '%s\n' "${residual}" >&2
        echo "HALT_ELM_ARTIFACT_CACHE_CLEANUP: residual artifacts.dat remains after cleanup under ${packages_dir}" >&2
        return 1
    fi

    if ! rm -f "${packages_dir}/lock"; then
        echo "HALT_ELM_ARTIFACT_CACHE_CLEANUP: failed to remove ${packages_dir}/lock" >&2
        return 1
    fi

    echo "ELM_ARTIFACT_CACHE_CLEANUP=ZERO_RESIDUAL packages_dir=${packages_dir}"
    return 0
}

# Executable entrypoint (only when this file is run, not sourced).
if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
    drop_compiler_artifact_cache "${1:-${ELM_HOME:+${ELM_HOME}/0.19.2/packages}}" || exit 1
    exit 0
fi
