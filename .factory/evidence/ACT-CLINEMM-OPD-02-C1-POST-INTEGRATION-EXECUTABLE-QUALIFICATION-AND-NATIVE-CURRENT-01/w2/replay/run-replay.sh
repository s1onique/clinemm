#!/usr/bin/env bash
# ACT-CLINEMM-OPD-02-C1 W2 — FRESH INDEPENDENT REPLAY.
# Re-invokes the comparator in a NEW process-owned scratch (it mkdtemps its own
# dir), regenerating BOTH the compiled-oracle side and the observed host side,
# then compares the normalized semantic rows against the W1b baseline receipt.
set -uo pipefail
REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review
EV="$REPO/.factory/evidence/ACT-CLINEMM-OPD-02-C1-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-AND-NATIVE-CURRENT-01"
CMP="$REPO/tools/formal-verification/verification/opd02c1.compiled-correspondence.ts"
export XDG_CACHE_HOME=/tmp/opd02c1-cache
cd "$REPO/apps/vscode" || exit 9
"$HOME/.bun/bin/bun" "$CMP" --receipt-dir "$EV/w2/replay/receipt" > "$EV/w2/replay/replay-run.log" 2>&1
echo "replay_exit=$?"
tail -25 "$EV/w2/replay/replay-run.log"
