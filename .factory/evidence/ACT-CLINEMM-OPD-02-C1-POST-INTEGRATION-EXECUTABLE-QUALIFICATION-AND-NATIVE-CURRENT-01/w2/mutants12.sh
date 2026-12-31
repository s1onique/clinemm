#!/usr/bin/env bash
# ACT-CLINEMM-OPD-02-C1 W2 — the INCUMBENT 12-mutation semantic campaign on a
# committed candidate, pinned toolchain, outside-repo scratch.
set -uo pipefail
REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review
EV="$REPO/.factory/evidence/ACT-CLINEMM-OPD-02-C1-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-AND-NATIVE-CURRENT-01/w2"
SCRATCH=/tmp/opd02c1-mut12-$$
export XDG_CACHE_HOME=/tmp/opd02c1-cache
DAFNY=$(nix develop "path:$REPO/tools/formal-verification" --command bash -c 'command -v dafny' | tail -1)
echo "dafny_bin=$DAFNY"
export DAFNY_BIN="$DAFNY"
~/.bun/bin/bun "$REPO/tools/formal-verification/verification/opd02.mutants.ts" "$SCRATCH" "$EV/mutants12.summary.json" > "$EV/mutants12.log" 2>&1
echo "mutants12_exit=$?"
tail -12 "$EV/mutants12.log"
