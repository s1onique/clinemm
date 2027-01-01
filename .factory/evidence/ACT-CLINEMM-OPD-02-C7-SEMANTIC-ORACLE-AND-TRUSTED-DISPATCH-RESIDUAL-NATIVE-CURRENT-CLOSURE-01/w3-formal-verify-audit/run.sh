set -u
OUT=/tmp/c7-clinemm/w3-formal
cd /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification
for f in opd02.pause-authority.dfy opd02c1.compiled-oracle.harness.dfy opd02c4.transport.dfy opd02c6.transport.harness.dfy ctx01c1.context-accounting.dfy ctx01c1.correspondence-harness.dfy ctx01c2.bounded-lifecycle.dfy ctx01c2.correspondence-harness.dfy ctx01c7.identified-delivery.dfy ctx01c7.residual-facts.dfy; do
  echo "=== $f"
  dafny verify "$f" > "$OUT/verify-$f.log" 2>&1; echo "verify_exit=$?" >> "$OUT/verify-$f.log"
  dafny audit "$f" > "$OUT/audit-$f.log" 2>&1; echo "audit_exit=$?" >> "$OUT/audit-$f.log"
  tail -3 "$OUT/verify-$f.log" | tr '\n' ' '; echo
done
echo SWEEP_DONE
