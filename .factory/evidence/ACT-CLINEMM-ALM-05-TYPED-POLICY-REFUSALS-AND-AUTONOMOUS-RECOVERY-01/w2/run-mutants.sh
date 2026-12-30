#!/bin/sh
# ACT-CLINEMM-ALM-05-TYPED-POLICY-REFUSALS-AND-AUTONOMOUS-RECOVERY-01 (W2)
# 14 named semantic mutants of the additive ALM-05 model.
# Each mutant is an ISOLATED copy with exactly one source mutation; the model
# is restored byte-identically afterwards (hash-checked).
set -u
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
SRC="$ROOT/tools/formal-verification/verification/alm05.typed-policy-refusal.dfy"
OUT="$ROOT/.factory/evidence/ACT-CLINEMM-ALM-05-TYPED-POLICY-REFUSALS-AND-AUTONOMOUS-RECOVERY-01/w2/mutants"
mkdir -p "$OUT"

ORIG_HASH="$(shasum -a 256 "$SRC" | cut -d' ' -f1)"
echo "ORIGINAL $SRC 0x$ORIG_HASH"

run_mutant() {
  id="$1"; obligation="$2"; pattern="$3"; replacement="$4"
  dst="$OUT/$id.dfy"
  cp "$SRC" "$dst"
  perl -0pi -e "s/\Q$pattern\E/$replacement/" "$dst"
  before="$(shasum -a 256 "$dst" | cut -d' ' -f1)"
  if [ "$before" = "$ORIG_HASH" ]; then
    echo "$id\tMUTATION_NOT_APPLIED\tobligation=$obligation\thash=$before"
    return
  fi
  out="$(dafny verify "$dst" 2>&1)"
  status=$?
  err="$(printf '%s' "$out" | grep -c 'Error')"
  detail="$(printf '%s' "$out" | grep -m1 'Error' | tr -d '\n')"
  echo "$id\t$obligation\texit=$status\terror_lines=$err\thash=$before\t$detail"
}

P_M01='c.claimedClass == PolicyRefused &&
  c.fromHostDecision &&'
R_M01='c.claimedClass == PolicyRefused &&'
run_mutant M01 TrustedRefusalProvenance "$P_M01" "$R_M01"

P_M02='c.occurrenceCurrent &&
  c.authorityGenerationCurrent &&'
R_M02=''
run_mutant M02 OccurrenceIsolation "$P_M02" "$R_M02"

P_M03='c.reasonKnown &&
  !c.reasonIsOperatorSentence'
R_M03='!c.reasonIsOperatorSentence'
run_mutant M03 ClosedRefusalDecode "$P_M03" "$R_M03"

run_mutant M04 ResultClassDistinct 'if AdmittedRefusal(c) then PolicyRefused' 'if AdmittedRefusal(c) then ToolFailure'
run_mutant M05 NoStartClaimSound 'AdmittedRefusal(c) && c.executedClaimsNoStart && c.dispatch == NotStarted' 'AdmittedRefusal(c) && c.executedClaimsNoStart'
run_mutant M06 OccurrenceExecutionConserved 'forall e :: e in entries ==> e.dispatch == NotStarted' 'exists e :: e in entries && e.dispatch == NotStarted'
run_mutant M07 RefusalNoAutomaticRetry 'RecoveryPlan(false, false, false, false, true, indispensableBlocked)' 'RecoveryPlan(true, false, false, false, true, indispensableBlocked)'
run_mutant M08 NoApprovalEscalation 'RecoveryPlan(false, false, false, false, true, indispensableBlocked)' 'RecoveryPlan(false, true, false, false, true, indispensableBlocked)'
run_mutant M09 RecoveryCannotAuthorize 'plan.continueIndependentAlternatives && independentAuthority' 'plan.continueIndependentAlternatives || true'
run_mutant M10 FreshAuthorityConserved 'priorRefusal && !freshAuthorityEstablished' 'priorRefusal && freshAuthorityEstablished'
run_mutant M11 EquivalenceRequiresWitness 'equivalentProven && !ambiguousIdentity' 'equivalentProven'
run_mutant M12 ObjectiveDeliveryAndContinuation 'if indispensableBlocked && !deliveredEvidence then false else deliveredEvidence' 'true'

P_M13='      "authorized_alternative_or_report_blocker",
      false,
      false'
R_M13='      "authorized_alternative_or_report_blocker",
      true,
      false'
run_mutant M13 RefusalProjectionConserved "$P_M13" "$R_M13"

run_mutant M14 PresentationClassConserved 'if AdmittedRefusal(c) then "policy_refused"' 'if AdmittedRefusal(c) || c.claimedClass == OperatorDeclined then "policy_refused"'

AFTER_HASH="$(shasum -a 256 "$SRC" | cut -d' ' -f1)"
echo "RESTORED $SRC 0x$AFTER_HASH"
if [ "$ORIG_HASH" = "$AFTER_HASH" ]; then echo "RESTORE_OK"; else echo "RESTORE_FAILED"; fi
