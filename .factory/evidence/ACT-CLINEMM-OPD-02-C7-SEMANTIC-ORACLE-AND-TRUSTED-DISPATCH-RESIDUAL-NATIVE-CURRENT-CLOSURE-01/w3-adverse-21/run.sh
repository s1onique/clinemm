set -u
OUT=/tmp/c7-clinemm/w3-adverse
cd /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification
mkdir -p "$OUT/logs"
echo '=== paired baseline opd02.pause-authority.dfy'
dafny verify opd02.pause-authority.dfy > "$OUT/logs/baseline-paired.log" 2>&1; echo "baseline_exit=$?" >> "$OUT/logs/baseline-paired.log"; tail -2 "$OUT/logs/baseline-paired.log" | tr '\n' ' '; echo
for f in mutants/opd02_m*.dfy; do
  b=$(basename "$f" .dfy)
  dafny verify "$f" > "$OUT/logs/$b.log" 2>&1
  ec=$?
  echo "$b exit=$ec $(grep -c 'Error:' "$OUT/logs/$b.log") errors | $(tail -1 "$OUT/logs/$b.log" | tr -d '\n')" >> "$OUT/summary.txt"
done
cat "$OUT/summary.txt"; echo ADVERSE_SWEEP_DONE
