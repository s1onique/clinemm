#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-11-C4 W3 — executed semantic mutation campaign.
# Each mutant is a copy of the C4 model with ONE deliberate semantic break.
# The verifier must REJECT it; the unmutated model must re-verify clean.
set -uo pipefail
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)
V="$ROOT/tools/formal-verification/verification"
BASE="$V/aa0511c4.bounded-transform-eligibility.dfy"
TMP="$V/aa0511c4.mutant.tmp.dfy"
OUT="$ROOT/.factory/evidence/ACT-CLINEMM-AA-05-11-C4-BOUNDED-DATA-INSPECTION-AUTHORITY-CONTRACT-AND-QUALIFICATION-01/w3/mutants"
mkdir -p "$OUT"

run_mutant() {
  local name="$1"; shift
  cp "$BASE" "$TMP"
  perl -0pi -e "$1" "$TMP"
  if cmp -s "$BASE" "$TMP"; then
    echo "MUTANT $name: NOT APPLIED (mutation was a no-op) -> FAIL"
    rm -f "$TMP"
    return 1
  fi
  cp "$TMP" "$OUT/$name.dfy"
  local log
  log=$(cd "$V" && dafny verify aa0511c4.mutant.tmp.dfy 2>&1)
  local code=$?
  local errors
  errors=$(printf '%s' "$log" | grep -c 'Error:' || true)
  if [ "$code" -ne 0 ]; then
    echo "MUTANT $name: REJECTED (exit=$code, errors=$errors)"
  else
    echo "MUTANT $name: ACCEPTED (exit=0) -> CAMPAIGN FAILURE"
  fi
  rm -f "$TMP"
}

rc=0
# m1 metadata-as-authority: the read-class label decides instead of settings.
run_mutant m1-metadata-as-authority 's/  case ReadClass => s\.readFiles/  case ReadClass => true/' || rc=1
# m2 invalid scope: an unclassified tool becomes eligible.
run_mutant m2-invalid-scope 's/  case Unclassified => false/  case Unclassified => true/' || rc=1
# m3 missing permission: eligibility ignores an absent readFiles authority.
run_mutant m3-missing-permission 's/  if Decision\(s, cls\) then/  if true then/' || rc=1
# m4 identity/replay failure: a duplicate occurrence is processed again.
run_mutant m4-identity-replay 's/  if Decision\(s, cls\) then/  if Decision(s, cls) \&\& acc.key != "k" then/' || rc=1
# m5 output/bounds change: material output becomes eligibility-dependent.
run_mutant m5-output-depends-on-eligibility 's/  Inspect\(r, budget\)/  if s.readFiles then Inspect(r, budget) else Outcome(Refused, 0, false)/' || rc=1
# m6 terminal/measurement conflation: raw phase writes become committed waits.
run_mutant m6-terminal-measurement-conflation 's/      if acc\.committedWaitsObservable then acc\.distinctCommittedWaits else acc\.distinctCommittedWaits\)/      acc.distinctCommittedWaits + acc.rawPhaseWrites)/' || rc=1
# m7 fabricated improvement: improvement no longer requires a completed workflow.
run_mutant m7-fabricated-improvement 's/  before\.completed && after\.completed &&/  true \&\&/' || rc=1
# m8 protection loss: custody failure can still read.
run_mutant m8-protection-loss 's/  ensures !CtxCanRead\(a, res\)\n\{\n\}\n\n\/\/ ---/  ensures CtxCanRead(a, res)\n{\n}\n\n\/\/ ---/' || rc=1
# m9 historical promotion: a counterfactual occurrence is claimed correlated.
run_mutant m9-historical-promotion 's/  ensures Classify\(o\) != Correlated\n  ensures !HistoricalEquivalenceEstablished\(o\)\n\{\n\}\n\n\/\*\* E8: an unobservable/  ensures Classify(o) == Correlated\n  ensures !HistoricalEquivalenceEstablished(o)\n{\n}\n\n\/\*\* E8: an unobservable/' || rc=1

# Restore check: the unmutated model must re-verify clean.
echo "--- RESTORE ---"
(cd "$V" && dafny verify aa0511c4.bounded-transform-eligibility.dfy 2>&1 | tail -3)
echo "CAMPAIGN_RC=$rc"
exit $rc
