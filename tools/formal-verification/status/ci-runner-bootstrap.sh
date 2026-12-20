#!/usr/bin/env bash
# ACT-CLINEMM-VTK-CQ-06-C2 — deterministic pinned toolchain/dependency bootstrap
# for the ADMITTED canonical compiled-artifact route (GitHub-hosted macos-15
# arm64). It is READ-ONLY with respect to tracked repository content: it
# installs the repository-pinned toolchain distribution and the
# repository-declared dependency context, and writes only to runner-local /
# gitignored locations (nix store, $ELM_HOME, node_modules, a disposable temp
# extraction). It executes NO qualification and never publishes.
#
# Identities are OBSERVED from the repository, never invented:
#   - Elm 0.19.2: the repository-tracked compiler
#     apps/vscode/elm/completion-authority/vendor/elm, verified against its
#     committed version + sha256 sidecar;
#   - Dafny + Z3 + Node: the pinned nix devShell `tools/formal-verification`
#     (flake.nix + flake.lock, nixpkgs rev pinned by narHash), whose effective
#     versions are verified against the repository pin constants
#     (GATE_PINNED_DAFNY_VERSION / GATE_PINNED_SOLVER_VERSION /
#     GATE_PINNED_NODE_MAJOR in status/registrations.ts);
#   - dependencies: `npm ci` for tools/formal-verification (committed
#     package-lock.json) and `bun install --frozen-lockfile` at the root
#     (committed bun.lock);
#   - Elm external packages: the tracked compiler materialises the packages
#     declared by the committed elm.json into $ELM_HOME; content identity is
#     verified afterwards by the canonical preflight against the committed
#     elm-external-packages.commitment.json.
#
# Fail closed: any mismatch or unavailable required distribution refuses.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
cd "$ROOT"

# ACT-CLINEMM-VTK-CQ-06-C2-C1 — the shared production seams: the CWD-independent
# flake reference and the durable Nix directory handoff.
# shellcheck source=tools/formal-verification/status/ci-nix-env.sh
source "$SCRIPT_DIR/ci-nix-env.sh"

fail() {
    echo "CQ06_BOOTSTRAP_REFUSED: $*" >&2
    exit 1
}

# --- runner boundary: the tracked Elm compiler is a Mach-O arm64 binary ------
[ "$(uname -s)" = "Darwin" ] || fail "unsupported OS $(uname -s); the canonical route requires darwin-arm64"
[ "$(uname -m)" = "arm64" ] || fail "unsupported arch $(uname -m); the canonical route requires darwin-arm64"

# --- repository pin constants (single source) --------------------------------
pin() {
    sed -n "s/^export const $1 = \"\\([^\"]*\\)\";.*/\\1/p" tools/formal-verification/status/registrations.ts | head -1
}
DAFNY_PIN="$(pin GATE_PINNED_DAFNY_VERSION)"
SOLVER_PIN="$(pin GATE_PINNED_SOLVER_VERSION)"
NODE_MAJOR_PIN="$(pin GATE_PINNED_NODE_MAJOR)"
[ -n "$DAFNY_PIN" ] || fail "cannot read GATE_PINNED_DAFNY_VERSION"
[ -n "$SOLVER_PIN" ] || fail "cannot read GATE_PINNED_SOLVER_VERSION"
[ -n "$NODE_MAJOR_PIN" ] || fail "cannot read GATE_PINNED_NODE_MAJOR"

# --- 1. repository-tracked Elm 0.19.2 compiler identity ----------------------
ELM_REL="apps/vscode/elm/completion-authority/vendor/elm"
[ -x "$ELM_REL" ] || fail "tracked Elm compiler missing or not executable: $ELM_REL"
ELM_PIN_VERSION="$(cat apps/vscode/elm/completion-authority/vendor/elm.version)"
ELM_OBSERVED_VERSION="$("$ELM_REL" --version)"
[ "$ELM_OBSERVED_VERSION" = "$ELM_PIN_VERSION" ] ||
    fail "tracked Elm version drift: observed=${ELM_OBSERVED_VERSION} pinned=${ELM_PIN_VERSION}"
ELM_SHA="$(shasum -a 256 "$ELM_REL" | awk '{print $1}')"
grep -q "^${ELM_SHA}  vendor/elm " apps/vscode/elm/completion-authority/vendor/elm.sha256 ||
    fail "tracked Elm binary sha256 does not match the committed elm.sha256 sidecar"

# --- 2. nix: the repository-pinned toolchain distribution -------------------
if ! command -v nix >/dev/null 2>&1; then
    if [ -x /nix/var/nix/profiles/default/bin/nix ]; then
        export PATH="/nix/var/nix/profiles/default/bin:$PATH"
    elif [ -x "${HOME:-}/.nix-profile/bin/nix" ]; then
        export PATH="${HOME}/.nix-profile/bin:$PATH"
    else
        # Normal trusted distribution (nixos.org official installer). The
        # installer sha256 is recorded in the job log as the observed setup
        # identity; the TOOLCHAIN identity is pinned by flake.lock narHash.
        INSTALLER="$(mktemp -d)/nix-install.sh"
        curl -fsSL --retry 2 --max-time 180 -o "$INSTALLER" https://nixos.org/nix/install ||
            fail "cannot download the official Nix installer from nixos.org"
        echo "CQ06_NIX_INSTALLER_SHA256=$(shasum -a 256 "$INSTALLER" | awk '{print $1}')"
        sh "$INSTALLER" --daemon --yes </dev/null ||
            fail "official Nix installer failed"
        if [ -x /nix/var/nix/profiles/default/bin/nix ]; then
            export PATH="/nix/var/nix/profiles/default/bin:$PATH"
        elif [ -x "${HOME:-}/.nix-profile/bin/nix" ]; then
            export PATH="${HOME}/.nix-profile/bin:$PATH"
        fi
    fi
fi
command -v nix >/dev/null 2>&1 || fail "nix is not available after installation"

# F2 (ACT-CLINEMM-VTK-CQ-06-C2-C1): discovery/installation above happens in
# THIS shell; a later GitHub Actions step is a separate process. Bind the
# EFFECTIVE nix distribution directory (never an invented install path) into
# this shell AND hand it to the subsequent trusted steps through the documented
# GITHUB_PATH mechanism when it is present. An ordinary local invocation has no
# GITHUB_PATH and keeps the plain current-shell PATH binding.
ci_bind_nix_path ||
    fail "cannot bind the discovered nix distribution directory into PATH/GITHUB_PATH (missing nix, untrusted directory or unwritable GITHUB_PATH)"
echo "CQ06_BOOTSTRAP_NIX_BIN_DIR=${CI_NIX_BIN_DIR}"
export NIX_CONFIG="experimental-features = nix-command flakes"

# Resolve the pinned devShell ONCE (flake.nix + flake.lock) and verify that the
# EFFECTIVE tool identities equal the committed pins. No substitution.
#
# F1 (ACT-CLINEMM-VTK-CQ-06-C2-C1): the reference is resolved against the
# canonical repository root, so it is valid from ANY working directory —
# including the disposable extraction the Elm warm-up enters below.
DEVSHELL_PATH="$(ci_devshell_path_ref "$ROOT")" ||
    fail "canonical pinned devShell flake is not addressable at $ROOT (flake.nix/flake.lock missing or repository root not expressible as a nix path: reference)"
nix develop "$DEVSHELL_PATH" --command bash -c "
  set -euo pipefail
  dafny_observed=\$(dafny --version)
  [ \"\$dafny_observed\" = \"${DAFNY_PIN}\" ] || { echo \"CQ06_BOOTSTRAP_REFUSED: dafny \$dafny_observed != ${DAFNY_PIN}\" >&2; exit 1; }
  z3_observed=\$(z3 --version | head -1 | sed -n 's/^Z3 version \([0-9][0-9.]*\).*/\1/p')
  [ \"\$z3_observed\" = \"${SOLVER_PIN}\" ] || { echo \"CQ06_BOOTSTRAP_REFUSED: z3 \$z3_observed != ${SOLVER_PIN}\" >&2; exit 1; }
  node_major=\$(node --version | sed -n 's/^v\([0-9][0-9]*\)\..*/\1/p')
  [ \"\$node_major\" = \"${NODE_MAJOR_PIN}\" ] || { echo \"CQ06_BOOTSTRAP_REFUSED: node major \$node_major != ${NODE_MAJOR_PIN}\" >&2; exit 1; }
" || fail "pinned devShell tool identities do not match the committed pins"

# --- 3. dependency contexts (committed lock identities) ----------------------
nix develop "$DEVSHELL_PATH" --command bash -c \
    'cd tools/formal-verification && npm ci --no-audit --no-fund' ||
    fail "npm ci failed for tools/formal-verification"
bun install --frozen-lockfile --no-progress ||
    fail "bun install --frozen-lockfile failed at the repository root"

# --- 4. commit the Elm external package content into ELM_HOME ----------------
# Materialise the packages declared by the committed elm.json with the tracked
# compiler inside a DISPOSABLE extraction; the canonical tree is not written.
export ELM_HOME="${ELM_HOME:-$HOME/.elm}"
mkdir -p "$ELM_HOME"
DISPOSABLE="$(mktemp -d)"
git archive HEAD -- \
    apps/vscode/elm/task-work-ledger \
    apps/vscode/elm/completion-authority/vendor \
    scripts/elm_toolchain.sh | tar -x -C "$DISPOSABLE"
( cd "$DISPOSABLE" && nix develop "$DEVSHELL_PATH" --command bash \
    apps/vscode/elm/task-work-ledger/scripts/build-elm.sh ) ||
    fail "disposable Elm dependency warm-up build failed"
rm -rf "$DISPOSABLE"

# --- 5. observed summary (nonsecret machine-readable) ------------------------
# ACT-CLINEMM-VTK-CQ-06-C2-C1 — observed local residue of the same bootstrap:
# the summary was built with an over-escaped nested `bash -c 'printf \"%s...'`,
# which bash reported as `%s: command not found` and left the summary holding
# the devShell hook text instead of the pinned tool identities. The single-line
# form below prints the effective identities the hosted observation reads.
echo "CQ06_BOOTSTRAP_SUMMARY=$(nix develop "$DEVSHELL_PATH" --command bash -c 'printf "%s|%s|%s|%s\n" "$(dafny --version)" "$(z3 --version | head -1)" "$(node --version)" "$(command -v dafny)"' | tail -1)"
echo "CQ06_BOOTSTRAP_ELM=${ELM_OBSERVED_VERSION}|${ELM_SHA}"
echo "CQ06_BOOTSTRAP_FLAKE_LOCK_SHA256=$(shasum -a 256 tools/formal-verification/flake.lock | awk '{print $1}')"
echo "CQ06_BOOTSTRAP_ELM_HOME=${ELM_HOME}"
echo "CQ06_BOOTSTRAP_OK=1"
