#!/usr/bin/env bash
# ACT-CLINEMM-OPD-02-C1 W2 — verify the PAIRED BASELINE module: every adverse
# module's REQUIRED property restated over the ORIGINAL frozen functions must
# VERIFY (GREEN). Control evidence only; repository model bytes untouched.
set -uo pipefail
REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review
EV="$REPO/.factory/evidence/ACT-CLINEMM-OPD-02-C1-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-AND-NATIVE-CURRENT-01/w2"
F="$EV/adverse-baselines/opd02c1.adverse-baselines.dfy"
export XDG_CACHE_HOME=/tmp/opd02c1-cache
nix develop "path:$REPO/tools/formal-verification" --command bash -c "cd '$REPO' && dafny verify '$F'" > "$EV/adverse/baselines-paired.log" 2>&1
echo "baselines_exit=$?"
grep -E 'Dafny program verifier finished' "$EV/adverse/baselines-paired.log" | tail -2
grep -E 'Error:' "$EV/adverse/baselines-paired.log" | head -10
