#!/bin/sh
# ACT-CLINEMM-ALM-05-C7 (W3) — fresh formal qualification on the C7 subject.
#
# Roster / intended obligation / EXACT source substitution are taken VERBATIM
# from the C6 runner (which took them verbatim from C5 <- C4 <- C3). No new
# mutant, no denominator change, no change to the model or the oracle. This
# runner writes ONLY into the C7 evidence directory; the committed model is
# restored byte-identically. No predecessor evidence directory is written to.
set -u
ROOT="/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"
SRC="$ROOT/tools/formal-verification/verification/alm05.typed-policy-refusal.dfy"
ORC="$ROOT/tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy"
OUT="$ROOT/.factory/evidence/ACT-CLINEMM-ALM-05-C7-REPLAY-CLOSURE-AND-NATIVE-QUALIFICATION-REGISTRATION-01/w3"
MUT="$OUT/mutants"
mkdir -p "$MUT"

echo "=== TOOLCHAIN ==="
dafny --version
node --version
python3 --version
echo "MODEL  $(shasum -a 256 "$SRC" | cut -d' ' -f1)  $SRC"
echo "ORACLE $(shasum -a 256 "$ORC" | cut -d' ' -f1)  $ORC"
ORIG_HASH="$(shasum -a 256 "$SRC" | cut -d' ' -f1)"
ORC_HASH="$(shasum -a 256 "$ORC" | cut -d' ' -f1)"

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
echo "=== EXECUTABLE ORACLE: SUPPORTED PYTHON TARGET (confined build dir) ==="
OB="$OUT/oracle-build"
rm -rf "$OB"; mkdir -p "$OB"
cp "$SRC" "$OB/alm05.typed-policy-refusal.dfy"
cp "$ORC" "$OB/alm05.typed-policy-refusal.oracle.dfy"
( cd "$OB" && dafny run --no-verify --target py alm05.typed-policy-refusal.oracle.dfy ) > "$OUT/oracle-rows-py.txt" 2> "$OUT/oracle-stderr-py.txt"
echo "$?" > "$OUT/oracle-rows-py.exit"
echo "oracle_py_exit=$(cat "$OUT/oracle-rows-py.exit")"
echo "oracle_py_row_count=$(grep -c . "$OUT/oracle-rows-py.txt")"
head -3 "$OUT/oracle-rows-py.txt"

echo
echo "=== EXECUTABLE ORACLE: C# BACKEND ATTEMPT (recorded separately) ==="
( cd "$OB" && dafny run --no-verify alm05.typed-policy-refusal.oracle.dfy ) > "$OUT/oracle-csharp-failure.log" 2>&1
echo "$?" > "$OUT/oracle-csharp-failure.exit"
echo "oracle_csharp_exit=$(cat "$OUT/oracle-csharp-failure.exit")"
head -3 "$OUT/oracle-csharp-failure.log"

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
ORC_AFTER_HASH="$(shasum -a 256 "$ORC" | cut -d' ' -f1)"
echo "MODEL_ORIG      $ORIG_HASH"
echo "MODEL_RESTORED  $AFTER_HASH"
echo "ORACLE_ORIG     $ORC_HASH"
echo "ORACLE_RESTORED $ORC_AFTER_HASH"
if [ "$ORIG_HASH" = "$AFTER_HASH" ]; then echo "RESTORE_OK"; else echo "RESTORE_FAILED"; fi
if [ "$ORC_HASH" = "$ORC_AFTER_HASH" ]; then echo "ORACLE_RESTORE_OK"; else echo "ORACLE_RESTORE_FAILED"; fi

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
echo "=== DONE ==="
