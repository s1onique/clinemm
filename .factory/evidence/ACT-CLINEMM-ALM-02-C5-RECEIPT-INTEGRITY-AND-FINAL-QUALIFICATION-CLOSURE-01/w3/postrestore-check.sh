#!/bin/bash
set -u
C5=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/.factory/evidence/ACT-CLINEMM-ALM-02-C5-RECEIPT-INTEGRITY-AND-FINAL-QUALIFICATION-CLOSURE-01/w3
S=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/tools/formal-verification/verification
D=/run/current-system/sw/bin/dafny
echo "=== restored subject (post-mutant) ==="
git -C /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm rev-parse HEAD HEAD^{tree}
run_unit() {
  n="$1"; f="$2"
  timeout 1200 "$D" verify "$f" > "$C5/postrestore-verify-$n.txt" 2>&1
  echo "$n verify_exit=$?"
  grep -E 'verified,' "$C5/postrestore-verify-$n.txt" | tail -1
  timeout 1200 "$D" audit "$f" > "$C5/postrestore-audit-$n.txt" 2>&1
  echo "$n audit_exit=$?"
  grep -E 'findings' "$C5/postrestore-audit-$n.txt" | tail -1
}
run_unit c2-model "$S/alm02c2.cwd-noop-composition.dfy"
run_unit c2-harness "$S/alm02c2.cwd-noop-composition.harness.dfy"
run_unit c2-e-harness "$S/alm02c2.correspondence-harness.dfy"
run_unit c3-model "$S/alm02c3.approval-relation.dfy"
run_unit c3-harness "$S/alm02c3.correspondence-harness.dfy"
run_unit c4-model "$S/alm02c4.observed-relation.dfy"
run_unit c4-harness "$S/alm02c4.relation-harness.dfy"
echo "=== restored shas ==="
shasum -a 256 "$S/alm02c2.cwd-noop-composition.dfy" "$S/alm02c2.cwd-noop-composition.harness.dfy" "$S/alm02c2.correspondence-harness.dfy" "$S/alm02c3.approval-relation.dfy" "$S/alm02c3.correspondence-harness.dfy" "$S/alm02c4.observed-relation.dfy" "$S/alm02c4.relation-harness.dfy"
echo "=== POSTRESTORE CHECK DONE ==="
