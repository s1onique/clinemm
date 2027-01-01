#!/bin/sh
# ACT-CLINEMM-ALM-05-C8 (W4) — FAIL-CLOSED fresh formal qualification.
#
# Roster / intended obligation / EXACT source substitution are taken VERBATIM
# from the C7 runner (which took them verbatim from C6 <- C5 <- C4 <- C3).
# No new mutant, no denominator change, no change to the model or the oracle.
# This runner writes ONLY into the C8 w5 directory; the committed model and
# oracle are never modified (all mutations are isolated copies).
#
# FAIL-CLOSED: every mandatory phase must prove its own condition; any shortfall
# exits non-zero immediately (no "print diagnostics and continue to a green
# last echo"). A syntax/type/import error, a missing error line, a survived
# mutant or a count mismatch is a FAILURE, never a kill.
set -u
ROOT="/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"
E="$ROOT/.factory/evidence/ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01/w5"
SRC="$ROOT/tools/formal-verification/verification/alm05.typed-policy-refusal.dfy"
ORC="$ROOT/tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy"
MUT="$E/mutants"
mkdir -p "$MUT"

ORIG_HASH="4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade"
ORC_HASH="fe8e8fd4c8ff61ec115a51959493fc3239bbddb77aea2857c236f578caceeba1"

fail() { echo "C8_FORMAL_FAIL: $*" >&2; exit 1; }

echo "=== FROZEN IDENTITY ==="
dafny --version || fail "dafny --version"
[ "$(shasum -a 256 "$SRC" | cut -d' ' -f1)" = "$ORIG_HASH" ] || fail "model hash mismatch"
[ "$(shasum -a 256 "$ORC" | cut -d' ' -f1)" = "$ORC_HASH" ] || fail "oracle hash mismatch"
echo "model=$ORIG_HASH oracle=$ORC_HASH"

echo "=== MUTANT CAMPAIGN (exact 14, intended-postcondition kills) ==="
KILLS=0
apply_mutant() {
  id="$1"; obligation="$2"; pattern="$3"; replacement="$4"
  dst="$MUT/$id.dfy"
  cp "$SRC" "$dst" || fail "$id copy"
  perl -0pi -e "s/\Q$pattern\E/$replacement/" "$dst" || fail "$id perl"
  before="$(shasum -a 256 "$dst" | cut -d' ' -f1)"
  [ "$before" = "$ORIG_HASH" ] && fail "$id MUTATION_NOT_APPLIED"
  dafny verify "$dst" > "$MUT/$id.verify.log" 2>&1
  status=$?
  echo "$status" > "$MUT/$id.exit"
  grep 'Error' "$MUT/$id.verify.log" > "$MUT/$id.errors.txt" 2>/dev/null
  errcount="$(grep -c 'Error' "$MUT/$id.verify.log" 2>/dev/null || true)"
  echo "$id  $obligation  exit=$status errs=$errcount hash=$before"
  [ "$status" -ne 0 ] || fail "$id SURVIVED (verify exit 0)"
  [ "$errcount" -ge 1 ] || fail "$id NO_ERROR_LINES"
  grep -q 'postcondition' "$MUT/$id.errors.txt" || fail "$id NO_POSTCONDITION_DIAGNOSTIC"
  grep -Eqi 'syntax error|type error|cannot resolve|unresolved import|unresolved identifier' "$MUT/$id.errors.txt" \
    && fail "$id NOT_A_SEMANTIC_KILL"
  KILLS=$((KILLS + 1))
}

P_M01='c.claimedClass == PolicyRefused &&
  c.fromHostDecision &&'
R_M01='c.claimedClass == PolicyRefused &&'
apply_mutant M01 TrustedRefusalProvenance "$P_M01" "$R_M01"

P_M02='c.occurrenceCurrent &&
  c.authorityGenerationCurrent &&'
R_M02=''
apply_mutant M02 OccurrenceIsolation "$P_M02" "$R_M02"

P_M03='c.reasonKnown &&
  !c.reasonIsOperatorSentence'
R_M03='!c.reasonIsOperatorSentence'
apply_mutant M03 ClosedRefusalDecode "$P_M03" "$R_M03"

apply_mutant M04 ResultClassDistinct 'if AdmittedRefusal(c) then PolicyRefused' 'if AdmittedRefusal(c) then ToolFailure'
apply_mutant M05 NoStartClaimSound 'AdmittedRefusal(c) && c.executedClaimsNoStart && c.dispatch == NotStarted' 'AdmittedRefusal(c) && c.executedClaimsNoStart'
apply_mutant M06 OccurrenceExecutionConserved 'forall e :: e in entries ==> e.dispatch == NotStarted' 'exists e :: e in entries && e.dispatch == NotStarted'
apply_mutant M07 RefusalNoAutomaticRetry 'RecoveryPlan(false, false, false, false, true, indispensableBlocked)' 'RecoveryPlan(true, false, false, false, true, indispensableBlocked)'
apply_mutant M08 NoApprovalEscalation 'RecoveryPlan(false, false, false, false, true, indispensableBlocked)' 'RecoveryPlan(false, true, false, false, true, indispensableBlocked)'
apply_mutant M09 RecoveryCannotAuthorize 'plan.continueIndependentAlternatives && independentAuthority' 'plan.continueIndependentAlternatives || true'
apply_mutant M10 FreshAuthorityConserved 'priorRefusal && !freshAuthorityEstablished' 'priorRefusal && freshAuthorityEstablished'
apply_mutant M11 EquivalenceRequiresWitness 'equivalentProven && !ambiguousIdentity' 'equivalentProven'
apply_mutant M12 ObjectiveDeliveryAndContinuation 'if indispensableBlocked && !deliveredEvidence then false else deliveredEvidence' 'true'

P_M13='      "authorized_alternative_or_report_blocker",
      false,
      false'
R_M13='      "authorized_alternative_or_report_blocker",
      true,
      false'
apply_mutant M13 RefusalProjectionConserved "$P_M13" "$R_M13"

apply_mutant M14 PresentationClassConserved 'if AdmittedRefusal(c) then "policy_refused"' 'if AdmittedRefusal(c) || c.claimedClass == OperatorDeclined then "policy_refused"'

echo "=== M14 INTENDED LEMMA DIAGNOSTIC (not the first error only) ==="
cat "$MUT/M14.errors.txt"
grep -q 'M14.dfy(433,0)' "$MUT/M14.errors.txt" || fail "M14 intended line-433 postcondition diagnostic missing"

echo "=== KILL TOTAL ==="
echo "kills=$KILLS"
[ "$KILLS" -eq 14 ] || fail "expected 14 kills, got $KILLS"

echo "=== RESTORE (byte-identical) ==="
AFTER_HASH="$(shasum -a 256 "$SRC" | cut -d' ' -f1)"
ORC_AFTER_HASH="$(shasum -a 256 "$ORC" | cut -d' ' -f1)"
echo "MODEL_ORIG      $ORIG_HASH"
echo "MODEL_RESTORED  $AFTER_HASH"
echo "ORACLE_ORIG     $ORC_HASH"
echo "ORACLE_RESTORED $ORC_AFTER_HASH"
[ "$ORIG_HASH" = "$AFTER_HASH" ] || fail "model not byte-identical after run"
[ "$ORC_HASH" = "$ORC_AFTER_HASH" ] || fail "oracle not byte-identical after run"
echo "RESTORE_OK"

echo "=== POST-RESTORE VERIFY ==="
dafny verify "$SRC" > "$E/postrestore-verify-model.log" 2>&1 || fail "postrestore verify model exit"
grep -q '33 verified, 0 errors' "$E/postrestore-verify-model.log" || fail "postrestore verify model counts"
dafny verify "$ORC" > "$E/postrestore-verify-oracle.log" 2>&1 || fail "postrestore verify oracle exit"
grep -q '1 verified, 0 errors' "$E/postrestore-verify-oracle.log" || fail "postrestore verify oracle counts"

echo "=== POST-RESTORE AUDIT ==="
dafny audit "$SRC" > "$E/postrestore-audit-model.log" 2>&1 || fail "postrestore audit model exit"
grep -q '0 findings' "$E/postrestore-audit-model.log" || fail "postrestore audit model findings"
dafny audit "$ORC" > "$E/postrestore-audit-oracle.log" 2>&1 || fail "postrestore audit oracle exit"
grep -q '0 findings' "$E/postrestore-audit-oracle.log" || fail "postrestore audit oracle findings"

echo "C8_FORMAL_ALL_GREEN"
