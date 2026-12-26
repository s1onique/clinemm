#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-32-C1 — preflight: execute the PREDECESSOR W1 witness
# through the incumbent Vitest runner on the pinned node 22.22.3 available in
# this execution context (bun 1.4.2 is absent; node>=22 satisfies engines).
# Read-only w.r.t. production. Writes only below this ACT's evidence root.
set -uo pipefail
ROOT="/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"
EV="$ROOT/.factory/evidence/ACT-CLINEMM-AA-05-32-C1-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-EXECUTABLE-QUALIFICATION-CLOSURE-01"
NODE="/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node"
cd "$ROOT/apps/vscode" || exit 2
export AA0532_OUT="$EV/w1/predecessor-w1-observed-rows.txt"
: > "$AA0532_OUT"
"$NODE" "$ROOT/node_modules/vitest/vitest.mjs" run --config vitest.config.ts \
  src/sdk/aa0532.execution-context-and-exact-output-retention.witness.test.ts
RC=$?
echo "VITEST_EXIT=$RC"
echo "--- observed rows file ---"
cat "$AA0532_OUT" 2>/dev/null || true
exit $RC
