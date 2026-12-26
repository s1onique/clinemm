#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C2-C10 -- W0 conservation preflight (qualification-only).
# Regenerates the frozen C9 compiled oracle + the real C9 witness observations on
# the INTEGRATED entry tree and re-runs the strict C9 comparator. Read-only over
# production; writes only into a fresh outside-repository scratch.
set -u
cd "$(dirname "$0")/../../../.." || exit 2
REPO_ROOT="$(pwd)"
SCRATCH="$(mktemp -d /tmp/opd01c10-w0.XXXXXX)"
export XDG_CACHE_HOME=/tmp/nix-cache-opd01c10
export NODE_PATH="$REPO_ROOT/tools/formal-verification/node_modules"
LOG="$SCRATCH/preflight.log"
: > "$LOG"
{
  echo "=== ENTRY SUBJECT"
  echo "head=$(git rev-parse HEAD)"
  echo "tree=$(git rev-parse 'HEAD^{tree}')"
} >> "$LOG"
CLOSURE=(
  tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.harness.dfy
  tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.dfy
  tools/formal-verification/verification/opd01c9c2c8.registered-bound-start.harness.dfy
  tools/formal-verification/verification/opd01c9c2c8.registered-bound-start.dfy
  tools/formal-verification/verification/opd01c9c2c5.p-ownership.dfy
  tools/formal-verification/verification/opd01c9c2c4.p-interaction.dfy
  tools/formal-verification/verification/opd01c9c1c10.composed-owner-lifecycle.dfy
  tools/formal-verification/verification/opd01c9c1c7.composed-owner-lifecycle.dfy
  tools/formal-verification/verification/opd01c9c1c6.composed-owner-lifecycle.dfy
  tools/formal-verification/verification/opd01c9c1c5.composed-owner-lifecycle.dfy
  tools/formal-verification/verification/opd01c9c1c4.composed-owner-lifecycle.dfy
  tools/formal-verification/verification/opd01c9c1.accepted-owner-lifecycle.dfy
  tools/formal-verification/verification/opd01c3c8.terminal-admission-atomicity.dfy
  tools/formal-verification/verification/opd01c3c3.terminal-application-authority.dfy
)
mkdir -p "$SCRATCH/oracle"
for f in "${CLOSURE[@]}"; do cp "$REPO_ROOT/$f" "$SCRATCH/oracle/"; done
nix develop path:./tools/formal-verification --command env NODE_PATH="$NODE_PATH" \
  dafny build --target:js -o "$SCRATCH/oracle/c9h" \
  "$SCRATCH/oracle/opd01c9c2c9.registered-bound-start-successor.harness.dfy" > "$SCRATCH/oracle/build.log" 2>&1
echo "oracle_build_exit=$?" >> "$LOG"
grep -E "verified, [0-9]+ errors" "$SCRATCH/oracle/build.log" | tail -2 >> "$LOG"
nix develop path:./tools/formal-verification --command env NODE_PATH="$NODE_PATH" \
  node "$SCRATCH/oracle/c9h.js" > "$SCRATCH/expected.raw" 2>&1
echo "oracle_run_exit=$?" >> "$LOG"
echo "expected_rows=$(grep -c '^opd01c9c2c9:' "$SCRATCH/expected.raw")" >> "$LOG"
export PATH="$HOME/.bun/bin:$PATH"
(cd apps/vscode && bun run test:vitest -- src/sdk/__tests__/opd01c9c2c9.registered-bound-start-capture.test.ts > "$SCRATCH/observed.raw" 2>&1)
echo "c9_witness_exit=$?" >> "$LOG"
grep -E "Tests +[0-9]+ (passed|failed)" "$SCRATCH/observed.raw" | tail -2 >> "$LOG"
bun "$REPO_ROOT/tools/formal-verification/verification/opd01c9c2c9.correspondence-comparator.ts" \
  "$SCRATCH/expected.raw" "$SCRATCH/observed.raw" > "$SCRATCH/strict.json" 2>/dev/null
echo "strict_compare_exit=$?" >> "$LOG"
python3 - "$SCRATCH/strict.json" >> "$LOG" <<'PY'
import json, sys
s = json.load(open(sys.argv[1], encoding="utf-8"))
print("strict_status=%s requiredRows=%s executedRows=%s comparedFields=%s passedFields=%s problems=%s mismatches=%s" % (
    s.get("status"), s.get("requiredRows"), s.get("executedRows"), s.get("comparedFields"),
    s.get("passedFields"), s.get("problems"), s.get("mismatches")))
PY
(cd apps/vscode && bun run test:vitest -- src/sdk/__tests__/opd01c9c2c8.registered-transport-and-bound-start-correspondence.test.ts > "$SCRATCH/c8.raw" 2>&1)
echo "c8_witness_exit=$?" >> "$LOG"
grep -E "Tests +[0-9]+ (passed|failed)" "$SCRATCH/c8.raw" | tail -2 >> "$LOG"
echo "scratch=$SCRATCH" >> "$LOG"
cat "$LOG"
