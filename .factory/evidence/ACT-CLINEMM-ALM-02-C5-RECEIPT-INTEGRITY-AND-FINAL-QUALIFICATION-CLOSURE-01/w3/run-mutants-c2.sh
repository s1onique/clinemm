#!/bin/bash
# ALM-02-C2 W4a — semantic mutant campaign M01-M11 against the additive C2
# contract. Isolated copies under /tmp only; repository bytes never mutated.
set -u
SRC=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/tools/formal-verification/verification
ROOT=/tmp/alm02c5-c2-mut
DAFNY=/run/current-system/sw/bin/dafny
mkdir -p "$ROOT"

run_mutant() {
  id="$1"; expr="$2"
  d="$ROOT/$id"
  rm -rf "$d"; mkdir -p "$d"
  cp "$SRC"/alm01c1*.dfy "$SRC"/alm01c2*.dfy "$SRC"/alm02.*.dfy "$SRC"/alm02c1*.dfy "$SRC"/alm02c2*.dfy "$d"/ 2>/dev/null
  perl -0777 -pi -e "$expr" "$d/alm02c2.cwd-noop-composition.dfy"
  echo "=== $id model ==="
  "$DAFNY" verify "$d/alm02c2.cwd-noop-composition.dfy" > "$d/model.out" 2>&1
  echo "model_exit=$?"
  grep -E "verified,|Error:" "$d/model.out" | head -8
  echo "=== $id harness ==="
  "$DAFNY" verify "$d/alm02c2.cwd-noop-composition.harness.dfy" > "$d/harness.out" 2>&1
  echo "harness_exit=$?"
  grep -E "verified,|Error:" "$d/harness.out" | head -8
}

run_mutant M01 's/predicate IsNoOpCd\(t: nat, cwd: nat\) \{ t == cwd \}/predicate IsNoOpCd(t: nat, cwd: nat) { true }/'
run_mutant M02 's/forall i :: 0 <= i < \|c\.transitions\| ==> IsNoOpCd\(c\.transitions\[i\]\.target, cwd\)/|c.transitions| == 0/'
run_mutant M03 's/\n    c\.cleanBound && InventoryCompleteC2\(c, cwd\)/\n    InventoryCompleteC2(c, cwd)/'
run_mutant M04 's/if bound && !pathBearing then Allow else Ask/if bound then Allow else Ask/'
run_mutant M05 's/if !bound then NonAvoidable/if !bound then OnlyAvoidable/'
run_mutant M06 's/true, true, true, true, true, true, true, true, false\)/true, true, true, true, true, true, true, true, true)/'
run_mutant M07 's/Hydrate\(DurableOn\(\)\), OvNone, owner\)/Hydrate(DurableOn()), OvNone, owner + 1)/'
run_mutant M08 's/(function Cards\(s: Sess, f: Facts, owner: nat, capDigest: nat, tokenGen: nat\): nat \{\n    if Selector\(f\) == OrdinaryAllow then )0/${1}1/'
run_mutant M09 's/(    else if AdmitC1\(s, f, owner, capDigest, tokenGen\) then 1\n    else )0(\n  \})/${1}1${2}/'
run_mutant M10 's/(    else if AdmitC1\(s, f, owner, capDigest, tokenGen\) then 0\n    else )1(\n  \})/${1}0${2}/'
run_mutant M11 's/          true, true, true, true, true, true, true, true, true\)/          true, true, true, true, true, true, true, true, false)/'

echo "=== pristine digest ==="
shasum -a 256 "$SRC/alm02c2.cwd-noop-composition.dfy" "$SRC/alm02c2.cwd-noop-composition.harness.dfy"
