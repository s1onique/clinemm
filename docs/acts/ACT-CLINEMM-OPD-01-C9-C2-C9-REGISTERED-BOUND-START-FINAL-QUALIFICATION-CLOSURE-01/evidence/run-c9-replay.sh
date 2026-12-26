#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C2-C9 — bounded FRESH REPLAY + exact-restore runner.
# Regenerates, in a DISTINCT outside-repo scratch, the compiled C9 oracle AND
# the REAL C9 witness observations on the exact committed source subject, then
# re-runs the strict comparator and conserves the frozen C8 2/2 witness.
set -u
cd "$(dirname "$0")/../../../.." || exit 2
REPO_ROOT="$(pwd)"
EVID="$REPO_ROOT/docs/acts/ACT-CLINEMM-OPD-01-C9-C2-C9-REGISTERED-BOUND-START-FINAL-QUALIFICATION-CLOSURE-01/evidence"
REPLAY="$EVID/replay"
mkdir -p "$REPLAY"
LOG="$EVID/replay.log"
: > "$LOG"
SCRATCH="$(mktemp -d /tmp/opd01c9c2c9-replay.XXXXXX)"
CMP="tools/formal-verification/verification/opd01c9c2c9.correspondence-comparator.ts"
BUN=/opt/homebrew/bin/bun
export XDG_CACHE_HOME=/tmp/nix-cache-opd01c9c2c9
export NODE_PATH="$REPO_ROOT/tools/formal-verification/node_modules"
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
{
  echo "=== SOURCE SUBJECT"
  echo "head=$(git rev-parse HEAD)"
  echo "tree=$(git rev-parse 'HEAD^{tree}')"
  echo "--- committed source sha256 (exact restore check)"
  shasum -a 256 \
    tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.dfy \
    tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.harness.dfy \
    tools/formal-verification/verification/opd01c9c2c9.correspondence-comparator.ts \
    apps/vscode/src/sdk/__tests__/opd01c9c2c9.registered-bound-start-capture.test.ts
  echo "--- FROZEN ANCHOR sha256 (C8 preserved byte-exact)"
  shasum -a 256 \
    tools/formal-verification/verification/opd01c9c2c8.registered-bound-start.dfy \
    tools/formal-verification/verification/opd01c9c2c8.registered-bound-start.harness.dfy \
    apps/vscode/src/sdk/__tests__/opd01c9c2c8.registered-transport-and-bound-start-correspondence.test.ts \
    tools/formal-verification/package.json
  echo "--- closure sha256"
  for f in "${CLOSURE[@]}"; do shasum -a 256 "$f"; done
  echo "scratch=$SCRATCH"
} >> "$LOG"

# ---- FRESH COMPILED ORACLE in the distinct replay scratch ------------------
mkdir -p "$SCRATCH/oracle"
for f in "${CLOSURE[@]}"; do cp "$REPO_ROOT/$f" "$SCRATCH/oracle/"; done
nix develop path:./tools/formal-verification --command env NODE_PATH="$NODE_PATH" \
  dafny build --target:js -o "$SCRATCH/oracle/c9h" "$SCRATCH/oracle/opd01c9c2c9.registered-bound-start-successor.harness.dfy" \
  > "$SCRATCH/oracle/build.log" 2>&1
echo "oracle_build_exit=$?" >> "$LOG"
grep -E "verified, [0-9]+ errors" "$SCRATCH/oracle/build.log" | tail -1 >> "$LOG"
echo "replay_oracle_js_sha256=$(shasum -a 256 "$SCRATCH/oracle/c9h.js" | cut -d' ' -f1)" >> "$LOG"
nix develop path:./tools/formal-verification --command env NODE_PATH="$NODE_PATH" \
  node "$SCRATCH/oracle/c9h.js" > "$REPLAY/c9-expected-replay.raw" 2>&1
echo "replay_oracle_run_exit=$?" >> "$LOG"
echo "replay_expected_raw_sha256=$(shasum -a 256 "$REPLAY/c9-expected-replay.raw" | cut -d' ' -f1)" >> "$LOG"

# ---- FRESH REAL OBSERVATIONS (distinct process, committed source) ----------
"$BUN" run --cwd apps/vscode test:vitest -- src/sdk/__tests__/opd01c9c2c9.registered-bound-start-capture.test.ts \
  > "$REPLAY/c9-observed-replay.raw" 2>&1
echo "replay_c9_witness_exit=$?" >> "$LOG"
grep -E "Tests +[0-9]+ (passed|failed)" "$REPLAY/c9-observed-replay.raw" | tail -1 >> "$LOG"
echo "replay_observed_raw_sha256=$(shasum -a 256 "$REPLAY/c9-observed-replay.raw" | cut -d' ' -f1)" >> "$LOG"

# ---- STRICT COMPARISON on the fresh replay pair ----------------------------
"$BUN" "$REPO_ROOT/$CMP" "$REPLAY/c9-expected-replay.raw" "$REPLAY/c9-observed-replay.raw" \
  > "$REPLAY/strict-replay.json" 2>/dev/null
echo "replay_strict_compare_exit=$?" >> "$LOG"
python3 - "$REPLAY/strict-replay.json" <<'PY' >> "$LOG"
import json, sys
s = json.load(open(sys.argv[1], encoding="utf-8"))
print("replay_status=%s rows=%s/%s fields=%s/%s problems=%s mismatches=%s" % (
    s.get("status"), s.get("executedRows"), s.get("requiredRows"), s.get("passedFields"),
    s.get("comparedFields"), s.get("problems"), s.get("mismatches")))
PY

# ---- ROW-LEVEL DETERMINISM vs the sealed baseline artefacts ----------------
python3 - "$EVID" "$REPLAY" <<'PY' >> "$LOG"
import sys
evid, replay = sys.argv[1], sys.argv[2]
def rows(path):
    return [l.strip() for l in open(path, encoding="utf-8") if l.strip().startswith("opd01c9c2c9:")]
for name, a, b in (("expected", evid + "/expected.raw", replay + "/c9-expected-replay.raw"),
                   ("observed", evid + "/observed.raw", replay + "/c9-observed-replay.raw")):
    ra, rb = rows(a), rows(b)
    print("row_determinism_%s=%s rows=%d/%d" % (name, ra == rb, len(ra), len(rb)))
PY

# ---- C8 CONSERVATION: the frozen C8 witness still passes 2/2 ---------------
"$BUN" run --cwd apps/vscode test:vitest -- src/sdk/__tests__/opd01c9c2c8.registered-transport-and-bound-start-correspondence.test.ts \
  > "$REPLAY/c8-witness-replay.raw" 2>&1
echo "replay_c8_witness_exit=$?" >> "$LOG"
grep -E "Tests +[0-9]+ (passed|failed)" "$REPLAY/c8-witness-replay.raw" | tail -1 >> "$LOG"
echo "replay_c8_witness_raw_sha256=$(shasum -a 256 "$REPLAY/c8-witness-replay.raw" | cut -d' ' -f1)" >> "$LOG"
echo "replay_scratch=$SCRATCH"
cat "$LOG"
