#!/usr/bin/env bash
# ACT-CLINEMM-OPD-02-C1 W2 — run the executable-level (compiled-oracle) kill
# campaign in a UNIQUE outside-repository scratch with the PINNED toolchain.
set -uo pipefail
REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review
EV="$REPO/.factory/evidence/ACT-CLINEMM-OPD-02-C1-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-AND-NATIVE-CURRENT-01/w2"
SCRATCH="/tmp/opd02c1-execkills-$$"
export XDG_CACHE_HOME=/tmp/opd02c1-cache
export NODE_PATH="$REPO/tools/formal-verification/node_modules"
mkdir -p "$SCRATCH"
echo "scratch=$SCRATCH"
nix develop "path:$REPO/tools/formal-verification" --command \
  bash -c "export NODE_PATH='$REPO/tools/formal-verification/node_modules' && node '$EV/exec-kills/execkills.mjs' '$SCRATCH' '$EV/exec-kills.summ.json'" > "$EV/exec-kills.log" 2>&1
echo "exec_kills_exit=$?"
tail -40 "$EV/exec-kills.log"
