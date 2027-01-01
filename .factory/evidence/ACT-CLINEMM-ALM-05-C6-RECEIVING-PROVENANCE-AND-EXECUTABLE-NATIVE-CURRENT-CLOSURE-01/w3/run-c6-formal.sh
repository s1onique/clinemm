#!/bin/sh
# ACT-CLINEMM-ALM-05-C6 (W3) — fresh formal qualification on the C6 subject.
#
# Roster / intended obligation / EXACT source substitution are taken VERBATIM
# from the C5 runner (which took them verbatim from C4/C3). No new mutant, no
# denominator change, no change to the model or the oracle. This runner writes
# ONLY into the C6 evidence directory; the committed model is restored
# byte-identically. The sealed C5 evidence directory is not written to.
set -u
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
SRC="$ROOT/tools/formal-verification/verification/alm05.typed-policy-refusal.dfy"
ORC="$ROOT/tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy"
OUT="$ROOT/.factory/evidence/ACT-CLINEMM-ALM-05-C6-RECEIVING-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01/w3"
MUT="$OUT/mutants"
mkdir -p "$MUT"

echo "=== TOOLCHAIN ==="
dafny --version
echo "MODEL  $(shasum -a 256 "$SRC" | cut -d' ' -f1)  $SRC"
echo "ORACLE $(shasum -a 256 "$ORC" | cut -d' ' -f1)  $ORC"
ORIG_HASH="$(shasum -a 256 "$SRC" | cut -d' ' -f1)"

echo
echo "=== FRESH VERIFY: model ==="
dafny verify "$SRC" > "$OUT/fresh-verify-model.log" 2>&1
echo "model_verify_exit=$?"
tail -3 "$OUT/fresh-verify-model.log"
echo "=== FRESH VERIFY: oracle ==="
dafny verify "$ORC" > "$OUT/fresh-verify-oracle.log" 2>&1
echo "oracle_verify_exit=$?"
tail -3 "$OUT/fresh-verify-oracle.log"

echo
echo "=== SEPARATE FRESH AUDIT: model ==="
dafny audit "$SRC" > "$OUT/fresh-audit-model.log" 2>&1
echo "model_audit_exit=$?"
cat "$OUT/fresh-audit-model.log"
echo "=== SEPARATE FRESH AUDIT: oracle ==="
dafny audit "$ORC" > "$OUT/fresh-audit-oracle.log" 2>&1
echo "oracle_audit_exit=$?"
cat "$OUT/fresh-audit-oracle.log"
echo "audit_findings_model=$(grep -ci 'finding' "$OUT/fresh-audit-model.log")"
echo "audit_findings_oracle=$(grep -ci 'finding' "$OUT/fresh-audit-oracle.log")"

echo
echo "=== EXECUTABLE ORACLE (confined directory) ==="
OB="$OUT/oracle-build"
rm -rf "$OB"; mkdir -p "$OB"
cp "$SRC" "$OB/alm05.typed-policy-refusal.dfy"
cp "$ORC" "$OB/alm05.typed-policy-refusal.oracle.dfy"
( cd "$OB" && dafny run --no-verify alm05.typed-policy-refusal.oracle.dfy ) > "$OUT/oracle-rows.txt" 2> "$OUT/oracle-stderr.txt"
echo "oracle_run_exit=$?"
echo "oracle_row_count=$(grep -c . "$OUT/oracle-rows.txt")"
head -3 "$OUT/oracle-rows.txt"

echo
echo "=== MUTANT CAMPAIGN (exact 14, complete diagnostics) ==="
run_mutant() {
  id="$1"; obligation="$2"; pattern="$3"; replacement="$4"
  dst="$MUT/$id.dfy"
  cp "$SRC" "$dst"
  perl -0pi -e "s/\Q$pattern\E/$replacement/" "$dst"
  before="$(shasum -a 256 "$dst" | cut -d' ' -f1)"
  if [ "$before" = "$ORIG_HASH" ]; then
    echo "$id	MUTATION_NOT_APPLIED	obligation=$obligation	hash=$before"
    return
  fi
  dafny verify "$dst" > "$MUT/$id.verify.log" 2>&1
  status=$?
  echo "$status" > "$MUT/$id.exit"
  grep 'Error' "$MUT/$id.verify.log" > "$MUT/$id.errors.txt" 2>/dev/null
  errcount="$(grep -c 'Error' "$MUT/$id.verify.log" 2>/dev/null)"
  echo "$id	$obligation	exit=$status	error_lines=$errcount	hash=$before"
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

echo
echo "=== RESTORE ==="
AFTER_HASH="$(shasum -a 256 "$SRC" | cut -d' ' -f1)"
echo "RESTORED $AFTER_HASH"
if [ "$ORIG_HASH" = "$AFTER_HASH" ]; then echo "RESTORE_OK"; else echo "RESTORE_FAILED"; fi

echo
echo "=== POST-RESTORE VERIFY (model) ==="
dafny verify "$SRC" > "$OUT/postrestore-verify-model.log" 2>&1
echo "postrestore_model_verify_exit=$?"
tail -3 "$OUT/postrestore-verify-model.log"
echo "=== POST-RESTORE VERIFY (oracle) ==="
dafny verify "$ORC" > "$OUT/postrestore-verify-oracle.log" 2>&1
echo "postrestore_oracle_verify_exit=$?"
tail -3 "$OUT/postrestore-verify-oracle.log"
echo "=== POST-RESTORE AUDIT (model) ==="
dafny audit "$SRC" > "$OUT/postrestore-audit-model.log" 2>&1
echo "postrestore_model_audit_exit=$?"
cat "$OUT/postrestore-audit-model.log"
echo "=== POST-RESTORE AUDIT (oracle) ==="
dafny audit "$ORC" > "$OUT/postrestore-audit-oracle.log" 2>&1
echo "postrestore_oracle_audit_exit=$?"
cat "$OUT/postrestore-audit-oracle.log"
