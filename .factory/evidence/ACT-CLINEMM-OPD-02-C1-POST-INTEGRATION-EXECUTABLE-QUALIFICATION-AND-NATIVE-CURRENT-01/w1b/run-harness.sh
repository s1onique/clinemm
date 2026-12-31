#!/usr/bin/env bash
# ACT-CLINEMM-OPD-02-C1 W1b — EXECUTE the compiled oracle harness with the
# PINNED Node v22.22.3 from the pinned formal-verification shell.
set -uo pipefail
REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review
OUT_DIR=${1:-/tmp/opd02c1-build}
export XDG_CACHE_HOME=/tmp/opd02c1-cache
export NODE_PATH="$REPO/tools/formal-verification/node_modules"
nix develop "path:$REPO/tools/formal-verification" --command \
  bash -c "cd '$OUT_DIR' && export NODE_PATH='$REPO/tools/formal-verification/node_modules' && node harness.js" \
  > "$OUT_DIR/rows.txt" 2> "$OUT_DIR/rows.err"
echo "run_exit=$?"
echo "row_lines=$(grep -c '^ROW ' "$OUT_DIR/rows.txt")"
head -3 "$OUT_DIR/rows.txt"
tail -2 "$OUT_DIR/rows.txt"
echo "--- stderr (tail) ---"
tail -3 "$OUT_DIR/rows.err"
