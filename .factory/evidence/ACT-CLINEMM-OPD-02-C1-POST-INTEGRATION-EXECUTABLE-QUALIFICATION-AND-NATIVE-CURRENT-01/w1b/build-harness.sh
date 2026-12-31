#!/usr/bin/env bash
# ACT-CLINEMM-OPD-02-C1 W1b — compile the compiled-oracle harness with the
# PINNED toolchain into an outside-repository scratch directory.
set -uo pipefail
REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review
OUT_DIR=${1:-/tmp/opd02c1-build}
HARNESS="$REPO/tools/formal-verification/verification/opd02c1.compiled-oracle.harness.dfy"
export XDG_CACHE_HOME=/tmp/opd02c1-cache
# The approved bignumber.js is resolved from the EXISTING formal-verification
# dependency directory by absolute NODE_PATH (no install, no version change).
export NODE_PATH="$REPO/tools/formal-verification/node_modules"
mkdir -p "$OUT_DIR"
cd "$OUT_DIR" || exit 9
nix develop "path:$REPO/tools/formal-verification" --command bash -c "cd '$OUT_DIR' && export NODE_PATH='$REPO/tools/formal-verification/node_modules' && dafny build --target:js '$HARNESS' -o '$OUT_DIR/harness.js'" > "$OUT_DIR/build.log" 2>&1
echo "build_exit=$?"
tail -20 "$OUT_DIR/build.log"
ls -la "$OUT_DIR"
