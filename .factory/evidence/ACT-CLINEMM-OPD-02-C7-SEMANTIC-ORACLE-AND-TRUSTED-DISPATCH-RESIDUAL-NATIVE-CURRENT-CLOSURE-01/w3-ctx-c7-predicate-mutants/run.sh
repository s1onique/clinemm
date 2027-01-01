set -u
OUT=/tmp/c7-clinemm/w3-ctx-c7-mutants
SRC=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification/ctx01c7.identified-delivery.dfy
echo '=== baseline'
mkdir -p $OUT/base && cp "$SRC" $OUT/base/
dafny verify $OUT/base/ctx01c7.identified-delivery.dfy > $OUT/baseline.log 2>&1; echo baseline_exit=$?; tail -1 $OUT/baseline.log
mut() {
  n=$1; shift
  d=$OUT/$n; mkdir -p $d
  python3 - "$SRC" "$d/ctx01c7.identified-delivery.dfy" "$1" "$2" <<'PY'
import sys
src,dst,a,b=sys.argv[1:5]
s=open(src).read()
assert s.count(a)==1, (a, s.count(a))
open(dst,'w').write(s.replace(a,b))
PY
  dafny verify $d/ctx01c7.identified-delivery.dfy > $OUT/$n.log 2>&1
  ec=$?
  echo "$n exit=$ec | $(grep -o 'C7_D03[A-Za-z_]*\|Error: [^\n]\{0,60\}' $OUT/$n.log | head -3 | tr '\n' ' ')" >> $OUT/summary.txt
}
mut M-C7CTX-1-threshold 'unidentifiedDeliveries > 0' 'unidentifiedDeliveries > 1'
mut M-C7CTX-2-always-complete 'if UnidentifiedCausesLoss(unidentifiedDeliveries) || otherLoss then Partial else Complete' 'if false then Partial else Complete'
mut M-C7CTX-3-ignore-otherloss 'if UnidentifiedCausesLoss(unidentifiedDeliveries) || otherLoss then Partial else Complete' 'if UnidentifiedCausesLoss(unidentifiedDeliveries) then Partial else Complete'
cat $OUT/summary.txt; echo CTXC7_MUTANTS_DONE
