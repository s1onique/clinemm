#!/usr/bin/env bash
# ACT-CLINEMM-OPD-02-C1 W2 — execute the 21 committed adverse control modules
# (verification/mutants/opd02_m*.dfy) with the pinned Dafny, read-only on the
# repository bytes, output captured per module.
set -uo pipefail
REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review
EV="$REPO/.factory/evidence/ACT-CLINEMM-OPD-02-C1-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-AND-NATIVE-CURRENT-01/w2"
export XDG_CACHE_HOME=/tmp/opd02c1-cache
for T in "$REPO"/tools/formal-verification/verification/mutants/opd02_m*.dfy; do
  B=$(basename "$T" .dfy)
  nix develop "path:$REPO/tools/formal-verification" --command bash -c "cd '$REPO' && dafny verify '$T'" > "$EV/adverse/$B.log" 2>&1
  E=$?
  LAST=$(grep -E 'Dafny program verifier finished' "$EV/adverse/$B.log" | tail -1)
  echo "$B exit=$E :: $LAST"
done
