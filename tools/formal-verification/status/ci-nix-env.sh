#!/usr/bin/env bash
# ACT-CLINEMM-VTK-CQ-06-C2-C1 — shared Nix environment seams for the hosted
# runner bootstrap (`ci-runner-bootstrap.sh`) and the admitted command wrapper
# (`ci-admitted-command.sh`). SOURCED, never executed: it holds the two
# production corrections in ONE place so the flake reference and the effective
# Nix distribution directory cannot drift between the two entrypoints.
#
#   ci_devshell_path_ref <repo-root>
#       CWD-INDEPENDENT flake reference of the repository-pinned devShell
#       (flake.nix + flake.lock) inside the canonical repository root. The
#       bootstrap changes directory into a disposable extraction for the Elm
#       dependency warm-up; a relative `path:./tools/formal-verification`
#       resolves against THAT directory and does not exist (observed hosted
#       RED, run 50640663627). The reference is therefore resolved against the
#       already-discovered canonical root and can be used from any CWD.
#
#   ci_bind_nix_path
#       Binds the EFFECTIVE directory of the discovered `nix` executable into
#       the current shell PATH and — when the GitHub Actions path file
#       (GITHUB_PATH) is present — hands that same directory to subsequent
#       steps. Discovery/installation happens inside the bootstrap's own shell;
#       a later Actions step is a separate process that would otherwise not see
#       it. No install directory is assumed and no arbitrary path is written.
#
# Both functions are read-only with respect to the repository and never
# install, download or publish anything.

# 0 when <value> is a single-token string (no whitespace/newlines). Used to
# reject malformed `stat` output and line-breaking values before they can be
# written to a line-based path file.
_ci_single_token() {
    case "${1:-}" in
        ''|*[[:space:]]*) return 1 ;;
    esac
    return 0
}

# Print the effective directory of the `nix` executable discoverable on PATH.
ci_nix_effective_bin_dir() {
    local exe dir
    exe="$(command -v nix 2>/dev/null)" || return 1
    [ -n "$exe" ] || return 1
    dir="$(cd "$(dirname -- "$exe")" 2>/dev/null && pwd -P)" || return 1
    [ -x "$dir/nix" ] || return 1
    printf '%s\n' "$dir"
}

# 0 when <dir> may be handed to later CI steps: absolute, line-safe, an
# existing directory holding an executable `nix`, owned by root or by the
# invoking user and NOT group- or world-writable. An arbitrary or
# attacker-writable directory is refused rather than exported.
ci_nix_bin_dir_is_trusted() {
    local dir="${1:-}" owner perms
    case "$dir" in
        /*) ;;
        *) return 1 ;;
    esac
    # GITHUB_PATH is line-based: a value containing whitespace (which includes
    # newlines) cannot be written as one entry.
    _ci_single_token "$dir" || return 1
    [ -d "$dir" ] && [ -x "$dir/nix" ] || return 1
    owner="$(stat -f '%Su' "$dir" 2>/dev/null || true)"
    _ci_single_token "$owner" || owner="$(stat -c '%U' "$dir" 2>/dev/null || true)"
    _ci_single_token "$owner" || return 1
    [ "$owner" = "root" ] || [ "$owner" = "$(id -un)" ] || return 1
    perms="$(stat -f '%Lp' "$dir" 2>/dev/null || true)"
    _ci_single_token "$perms" || perms="$(stat -c '%a' "$dir" 2>/dev/null || true)"
    case "$perms" in
        ''|*[!0-7]*) return 1 ;;
    esac
    # refuse group-writable (020) and world-writable (002)
    [ $(( 8#$perms & 8#022 )) -eq 0 ] || return 1
    return 0
}

# Bind the effective nix distribution directory into PATH for this shell and,
# when GITHUB_PATH is present, hand it to subsequent steps. Sets CI_NIX_BIN_DIR.
# Returns 1 when nix is unavailable, 2 when the directory cannot be trusted or
# the path file cannot be written. Without GITHUB_PATH (ordinary local
# invocation) only the current-shell PATH binding happens.
ci_bind_nix_path() {
    local dir
    dir="$(ci_nix_effective_bin_dir)" || return 1
    case ":$PATH:" in
        *":$dir:"*) ;;
        *)
            PATH="$dir:$PATH"
            export PATH
            ;;
    esac
    CI_NIX_BIN_DIR="$dir"
    if [ -n "${GITHUB_PATH:-}" ]; then
        ci_nix_bin_dir_is_trusted "$dir" || return 2
        grep -qxF -- "$dir" "$GITHUB_PATH" 2>/dev/null || {
            printf '%s\n' "$dir" >> "$GITHUB_PATH" || return 2
        }
    fi
    return 0
}

# Print the canonical flake reference of the pinned devShell for <repo-root>.
# Refuses (nonzero) a root the `path:` flake reference cannot address: `path:`
# is a URL-like reference, so a whitespace-containing root is not expressible
# in it (nix resolves the remainder as a plain relative path instead of the
# canonical flake). Refuses a root that does not hold the committed
# flake.nix + flake.lock. Quoting is the caller's responsibility and is
# preserved everywhere the value is used.
ci_devshell_path_ref() {
    local root="${1:-}"
    [ -n "$root" ] || return 1
    case "$root" in
        *[[:space:]]*) return 2 ;;
        /*) ;;
        *) return 1 ;;
    esac
    [ -f "$root/tools/formal-verification/flake.nix" ] || return 3
    [ -f "$root/tools/formal-verification/flake.lock" ] || return 3
    printf 'path:%s/tools/formal-verification\n' "$root"
}
