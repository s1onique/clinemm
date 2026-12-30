#!/bin/sh
# ACT-CLINEMM-ALM-05-C1 (W2) — RENEWAL of exactly the original 14 declared
# ALM-05 semantic mutants, on the C1-repaired committed subject.
#
# The mutant ROSTER, the intended cause of every mutant and the exact source
# substitution of each one are taken VERBATIM from the predecessor runner
# (.factory/evidence/ACT-CLINEMM-ALM-05-.../w2/run-mutants.sh), whose evidence
# is preserved unchanged. This runner writes ONLY into the C1 evidence
# directory. No new mutant, no new corpus, no change of the semantic
# denominator.
#
# Each mutant is an ISOLATED copy of the model with exactly one source
# mutation; the model is restored byte-identically afterwards (hash-checked)
# and a fresh post-restore verify + audit is run.
set -u
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
SRC="$ROOT/tools/formal-verification/verification/alm05.typed-policy-refusal.dfy"
OUT="$ROOT/.factory/evidence/ACT-CLINEMM-ALM-05-C1-REFUSAL-TRUST-BOUNDARY-REPAIR-AND-EXECUTABLE-CLOSURE-01/w2/mutants"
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
    echo "$id	MUTATION_NOT_APPLIED	obligation=$obligation	hash=$before"
    return
  fi
  out="$(dafny verify "$dst" 2>&1)"
  status=$?
  err="$(printf '%s' "$out" | grep -c 'Error')"
  detail="$(printf '%s' "$out" | grep -m1 'Error' | tr -d '\n')"
  echo "$id	$obligation	exit=$status	error_lines=$err	hash=$before	$detail"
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

echo "--- fresh post-restore verify ---"
dafny verify "$SRC" 2>&1 | tail -3
echo "--- fresh post-restore audit ---"
dafny audit "$SRC" 2>&1 | tail -3
