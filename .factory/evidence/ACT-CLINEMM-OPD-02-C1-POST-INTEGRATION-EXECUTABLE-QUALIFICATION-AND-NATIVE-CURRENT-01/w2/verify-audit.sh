#!/usr/bin/env bash
# ACT-CLINEMM-OPD-02-C1 W2 — fresh per-file dafny verify AND audit over the
# transitive include closure, pinned toolchain, outside-repo output.
set -uo pipefail
REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review
EV="$REPO/.factory/evidence/ACT-CLINEMM-OPD-02-C1-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-AND-NATIVE-CURRENT-01/w2"
export XDG_CACHE_HOME=/tmp/opd02c1-cache
for F in opd02.pause-authority.dfy opd02c1.compiled-oracle.harness.dfy; do
  T="$REPO/tools/formal-verification/verification/$F"
  BASE="${F%%.dfy}"
  nix develop "path:$REPO/tools/formal-verification" --command bash -c "cd '$REPO' && dafny verify '$T'" > "$EV/verify-$BASE.log" 2>&1
  echo "verify $F exit=$?"
  nix develop "path:$REPO/tools/formal-verification" --command bash -c "cd '$REPO' && dafny audit '$T'" > "$EV/audit-$BASE.log" 2>&1
  echo "audit $F exit=$?"
done
