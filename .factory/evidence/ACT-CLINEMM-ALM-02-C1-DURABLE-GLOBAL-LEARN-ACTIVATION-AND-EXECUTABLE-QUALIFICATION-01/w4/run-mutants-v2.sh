#!/bin/bash
# ALM-02-C1 W4 re-adapted semantic mutant campaign M01-M08 against the
# applicability-encoded C1 model (v2). Isolated copies under /tmp only.
set -u
SRC=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/tools/formal-verification/verification
ROOT=/tmp/alm02c1-mut
DAFNY=/run/current-system/sw/bin/dafny
mkdir -p "$ROOT"

run_mutant() {
  id="$1"; expr="$2"
  d="$ROOT/$id"
  rm -rf "$d"; mkdir -p "$d"
  cp "$SRC"/alm0*.dfy "$d"/ 2>/dev/null
  perl -0777 -pi -e "$expr" "$d/alm02c1.global-learn-activation.dfy"
  echo "=== $id model ==="
  "$DAFNY" verify "$d/alm02c1.global-learn-activation.dfy" > "$d/model.out" 2>&1
  echo "exit=$?"
  grep -E "verified|Error|postcondition|Related location|expected" "$d/model.out" | head -16
  echo "=== $id harness ==="
  "$DAFNY" verify "$d/alm02c1.global-learn-activation.harness.dfy" > "$d/harness.out" 2>&1
  echo "exit=$?"
  grep -E "verified|Error|postcondition|Related location|expected" "$d/harness.out" | head -16
}

run_mutant M01 's/\Q{ d.acked }\E/{ d.pending }/'
run_mutant M02 's/\QDurable(d.acked, next)\E/Durable(next, next)/'
run_mutant M03 's/\Qvar restored: Ov := if s.boundLearnFromGlobal && s.sessionId != 0 then s.ordinaryUnderlying else s.override;\E/var restored: Ov := s.override;/'
run_mutant M04 's/(function Complete\(s: Sess\): Sess \{)[^}]*\}/$1 s }/'
run_mutant M05 's/&& applicable && digest != 0/&& digest != 0/'
run_mutant M06 's/s\.hasBinding &&\n    s\.bindingDigest == capDigest &&/true &&/'
run_mutant M07 's/s\.sessionId == owner &&\n    s\.liveSession == owner &&/true &&\n    true &&/'
run_mutant M08 's/Selector\(f\) == LearnAdmitted/true/'

echo "=== pristine check ==="
shasum -a 256 "$SRC/alm02c1.global-learn-activation.dfy"
