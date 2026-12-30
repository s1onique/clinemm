#!/bin/bash
# ACT-CLINEMM-ALM-02-C5 W3 — fresh Dafny verify+audit campaign and mutant renewals
# on the COMMITTED qualifying bytes. Read-only on repository sources.
# Adapted from the committed C4 campaign (environmental paths/output destination
# only; mandatory C2 compiled E harness and dependency closure added per C5 W3).
set -u
SRC=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/tools/formal-verification/verification
OUTDIR=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/.factory/evidence/ACT-CLINEMM-ALM-02-C5-RECEIPT-INTEGRITY-AND-FINAL-QUALIFICATION-CLOSURE-01/w3
DAFNY=/run/current-system/sw/bin/dafny
mkdir -p "$OUTDIR"

echo "=== dafny version ==="
"$DAFNY" --version
echo "=== subject ==="
git -C /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm rev-parse HEAD HEAD^{tree}

unit() {
  name="$1"; file="$2"
  echo "=== verify $name ==="
  timeout 1200 "$DAFNY" verify "$file" > "$OUTDIR/verify-$name.txt" 2>&1
  echo "verify_exit=$?"
  grep -E "verified," "$OUTDIR/verify-$name.txt" | tail -1
  echo "=== audit $name ==="
  timeout 1200 "$DAFNY" audit "$file" > "$OUTDIR/audit-$name.txt" 2>&1
  echo "audit_exit=$?"
  tail -2 "$OUTDIR/audit-$name.txt"
}

unit c2-model "$SRC/alm02c2.cwd-noop-composition.dfy"
unit c2-harness "$SRC/alm02c2.cwd-noop-composition.harness.dfy"
unit c2-e-harness "$SRC/alm02c2.correspondence-harness.dfy"
unit c3-model "$SRC/alm02c3.approval-relation.dfy"
unit c3-harness "$SRC/alm02c3.correspondence-harness.dfy"
unit c4-model "$SRC/alm02c4.observed-relation.dfy"
unit c4-harness "$SRC/alm02c4.relation-harness.dfy"

echo "=== dependency closure units (transitive formal includes) ==="
unit closure-alm02c1 "$SRC/alm02c1.global-learn-activation.dfy"
unit closure-alm02 "$SRC/alm02.global-learn-lifecycle.dfy"
unit closure-alm01c2 "$SRC/alm01c2.receiving-consent.dfy"
unit closure-alm01c1 "$SRC/alm01c1.learn-admission.dfy"

echo "=== C2 mutants renewed ==="
bash "$OUTDIR/run-mutants-c2.sh" > "$OUTDIR/c2-mutants-renewed.txt" 2>&1
echo "c2_mutants_script_exit=$?"

echo "=== C3 mutants renewed ==="
bash "$OUTDIR/run-mutants-c3.sh" > "$OUTDIR/c3-mutants-renewed.txt" 2>&1
echo "c3_mutants_script_exit=$?"

echo "=== C4 mutants ==="
bash "$OUTDIR/run-mutants-c4.sh" > "$OUTDIR/c4-mutants.txt" 2>&1
echo "c4_mutants_script_exit=$?"

echo "=== pristine model shas ==="
shasum -a 256 "$SRC/alm02c2.cwd-noop-composition.dfy" "$SRC/alm02c2.cwd-noop-composition.harness.dfy" \
  "$SRC/alm02c3.approval-relation.dfy" "$SRC/alm02c3.correspondence-harness.dfy" \
  "$SRC/alm02c4.observed-relation.dfy" "$SRC/alm02c4.relation-harness.dfy"
echo "=== W3 CAMPAIGN DONE ==="
