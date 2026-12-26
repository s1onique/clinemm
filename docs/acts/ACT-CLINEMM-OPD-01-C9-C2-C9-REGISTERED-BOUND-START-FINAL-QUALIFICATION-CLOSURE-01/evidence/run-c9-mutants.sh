#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C2-C9 — bounded AFFECTED SEMANTIC MUTANT runner.
# Every mutation is applied ONLY to an isolated scratch copy of the closure
# under a unique outside-repo directory. No production or frozen byte is
# edited. Each mutant records: exact mutation delta, mutated file sha256,
# the intended target property, and the observed failure (dafny verify error
# and/or compiled semantic mismatch against the REAL observed rows).
set -u
cd "$(dirname "$0")/../../../.." || exit 2
REPO_ROOT="$(pwd)"
EVID="$REPO_ROOT/docs/acts/ACT-CLINEMM-OPD-01-C9-C2-C9-REGISTERED-BOUND-START-FINAL-QUALIFICATION-CLOSURE-01/evidence"
LOG="$EVID/mutants.log"
: > "$LOG"
SCRATCH="$(mktemp -d /tmp/opd01c9c2c9-mutants.XXXXXX)"
OBSERVED="$EVID/observed.raw"
EXPECTED="$EVID/expected.raw"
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
MODEL="opd01c9c2c9.registered-bound-start-successor.dfy"
HARNESS="opd01c9c2c9.registered-bound-start-successor.harness.dfy"

# mutate <file> <old> <new> : exact single-occurrence Python replacement
mutate() {
  python3 - "$1" "$2" "$3" <<'PY'
import sys
p, old, new = sys.argv[1], sys.argv[2], sys.argv[3]
text = open(p, encoding="utf-8").read()
count = text.count(old)
if count != 1:
    print("MUTATION_NOT_APPLIED occurrences=%d" % count)
    sys.exit(3)
open(p, "w", encoding="utf-8").write(text.replace(old, new))
print("MUTATION_APPLIED")
PY
}

# mutant <id> <target-property> <old> <new> <compiled: yes|no>
mutant() {
  local id="$1" target="$2" old="$3" new="$4" compiled="$5"
  local dir="$SCRATCH/$id"
  mkdir -p "$dir"
  for f in "${CLOSURE[@]}"; do cp "$REPO_ROOT/$f" "$dir/"; done
  {
    echo "=== MUTANT $id"
    echo "target_property=$target"
    echo "compiled_semantic_check=$compiled"
    mutate "$dir/$MODEL" "$old" "$new"
    echo "mutated_model_sha256=$(shasum -a 256 "$dir/$MODEL" | cut -d' ' -f1)"
    echo "frozen_reference_sha256=$(shasum -a 256 "$REPO_ROOT/tools/formal-verification/verification/$MODEL" | cut -d' ' -f1)"
    echo "--- verify (mutated successor model)"
    nix develop path:./tools/formal-verification --command dafny verify "$dir/$MODEL" 2>&1 | grep -E "verified, [0-9]+ errors|Error:|Related location|Verified," | head -20
    echo "VERIFY_EXIT=${PIPESTATUS[0]}"
  } >> "$LOG"
  if [ "$compiled" = "yes" ]; then
    {
      echo "--- compiled semantic check (no-verify build of the mutated harness)"
      nix develop path:./tools/formal-verification --command dafny build --target:js --no-verify -o "$dir/harness" "$dir/$HARNESS" 2>&1 | grep -E "verified|error|Error" | head -5
      nix develop path:./tools/formal-verification --command node "$dir/harness.js" > "$dir/mutated-expected.raw" 2>&1
      echo "mutated_oracle_sha256=$(shasum -a 256 "$dir/harness.js" | cut -d' ' -f1)"
      "$BUN" "$REPO_ROOT/$CMP" "$dir/mutated-expected.raw" "$OBSERVED" > "$dir/strict.json" 2>/dev/null
      echo "STRICT_COMPARE_EXIT=$?"
      python3 - "$dir/strict.json" <<'PY'
import json, sys
s = json.load(open(sys.argv[1], encoding="utf-8"))
print("status=%s mismatches=%s problems=%s" % (s.get("status"), s.get("mismatches"), s.get("problems")))
for row in s.get("rows", []):
    for m in row.get("mismatches", []):
        print("MISMATCH %s.%s expected=%s observed=%s" % (row["id"], m["field"], m["expected"], m["observed"]))
PY
    } >> "$LOG"
  fi
  echo "SCRATCH_DIR=$dir"
}

# prepare the authoritative raw artefacts first (expected oracle regenerated in
# this run's own distinct scratch, observed copied from the sealed witness run)
[ -s "$OBSERVED" ] || { echo "observed.raw missing"; exit 4; }
mkdir -p "$SCRATCH/oracle"
for f in "${CLOSURE[@]}"; do cp "$REPO_ROOT/$f" "$SCRATCH/oracle/"; done
nix develop path:./tools/formal-verification --command dafny build --target:js -o "$SCRATCH/oracle/c9h" "$SCRATCH/oracle/$HARNESS" > "$SCRATCH/oracle/build.log" 2>&1
nix develop path:./tools/formal-verification --command node "$SCRATCH/oracle/c9h.js" > "$EXPECTED" 2>&1
echo "fresh_oracle_js_sha256=$(shasum -a 256 "$SCRATCH/oracle/c9h.js" | cut -d' ' -f1)" >> "$LOG"
echo "fresh_oracle_rows_sha256=$(shasum -a 256 "$EXPECTED" | cut -d' ' -f1)" >> "$LOG"

# ---- BASELINE (unmutated, exact source copy): proof + strict GREEN ----------
{
  echo "=== BASELINE (unmutated copy of the committed subject)"
  nix develop path:./tools/formal-verification --command dafny verify "$SCRATCH/oracle/$MODEL" 2>&1 | grep -E "verified, [0-9]+ errors|Error:" | head -5
  echo "BASELINE_VERIFY_EXIT=${PIPESTATUS[0]}"
  "$BUN" "$REPO_ROOT/$CMP" "$EXPECTED" "$OBSERVED" > "$SCRATCH/oracle/strict.json" 2>/dev/null
  echo "BASELINE_STRICT_GREEN_EXIT=$?"
  python3 - "$SCRATCH/oracle/strict.json" <<'PY'
import json, sys
s = json.load(open(sys.argv[1], encoding="utf-8"))
print("status=%s rows=%s/%s fields=%s/%s problems=%s mismatches=%s" % (
    s.get("status"), s.get("executedRows"), s.get("requiredRows"), s.get("passedFields"),
    s.get("comparedFields"), s.get("problems"), s.get("mismatches")))
PY
} >> "$LOG"

# ---- THE AFFECTED SEMANTIC MUTANTS ----------------------------------------
# (a) missing activation / streaming creates owner
mutant M1_activation_creates_owner "C9_L0/C9_L4: activation boundary must create NO owner (pending-start only)" \
  "      var c1 := P4.ComposedTrustedActivation(o.comp, true);" \
  "      var c1 := P4.ComposedBind5(o.comp, true, RunOccA());" \
  no
# (a2) missing trusted activation (streaming write only)
mutant M2_missing_activation_streaming_only "C9_L0/C9_L4: the trusted activation sets pending-start and advances the generation" \
  "      var c1 := P4.ComposedTrustedActivation(o.comp, true);" \
  "      var c1 := P4.ComposedStreaming(o.comp, true);" \
  no
# (b) no authentic delivery binds (registration ignored)
mutant M3_no_delivery_binds "C9_L6: an emission with ZERO authority delivery must not bind" \
  "      var c1 := if o.registered then P4.ComposedBind5(o.comp, true, r) else o.comp;" \
  "      var c1 := P4.ComposedBind5(o.comp, true, r);" \
  yes
# (b2) wrong start occurrence binds
mutant M4_wrong_occurrence_binds "C9_L4/C9_L3: the bind must use the AUTHENTIC start occurrence" \
  "      var c1 := if o.registered then P4.ComposedBind5(o.comp, true, r) else o.comp;" \
  "      var c1 := if o.registered then P4.ComposedBind5(o.comp, true, r + 1) else o.comp;" \
  no
# (c) missing pending-clear path (bind skipped while pending-start is set)
mutant M5_bind_skipped_while_pending "C9_L4: a registered authentic start MUST bind while pending-start is set" \
  "      var c1 := if o.registered then P4.ComposedBind5(o.comp, true, r) else o.comp;" \
  "      var c1 := if o.registered && !C5.PendingStart(o.comp) then P4.ComposedBind5(o.comp, true, r) else o.comp;" \
  no
# (d) same-run duplicate delivery advances the owner generation
mutant M6_duplicate_delivery_advances_generation "C9_L3: a same-run duplicate delivery must conserve the generation" \
  "      var c1 := if o.registered then P4.ComposedBind5(o.comp, true, r) else o.comp;" \
  "      var c1 := if o.registered then P4.ComposedBind5(P4.ComposedTrustedActivation(o.comp, true), true, r) else o.comp;" \
  no
# (f) fan-out collapses to the authority count
mutant M7_fanout_collapses_to_authority "C9_L1/C9_L2: the fan-out total is the registration multiplicity, not the authority count" \
  "            o.fanoutInvocations + o.listenersTotal," \
  "            o.fanoutInvocations + (if o.registered then ProdAuthorityCallback() else 0)," \
  yes
# (f2) authority deliveries misattributed to the whole fan-out
mutant M8_authority_delivery_misattributed "C9_L2: only the authority-role invocation is an authority delivery" \
  "            o.authorityDeliveries + (if o.registered then ProdAuthorityCallback() else 0)," \
  "            o.authorityDeliveries + o.listenersTotal," \
  yes
# (g) approval appears before the bound start
mutant M9_approval_before_bound_start "C9_L4/C9_L5: the approval is published only AFTER the bound start" \
  "  function Pos_Bound(): C9Obs { ApplyC9(Pos_Activated(), OpBindStart(RunOccA())) }" \
  "  function Pos_Bound(): C9Obs { ApplyC9(Pos_Activated(), OpMintApproval(ApvOccA())) }" \
  yes

echo "SCRATCH=$SCRATCH"
grep -c '^=== MUTANT ' "$LOG"
grep -c 'VERIFY_EXIT=0' "$LOG" || true
grep -E 'status=|STRICT_COMPARE_EXIT|VERIFY_EXIT=|MISMATCH' "$LOG" | head -60
