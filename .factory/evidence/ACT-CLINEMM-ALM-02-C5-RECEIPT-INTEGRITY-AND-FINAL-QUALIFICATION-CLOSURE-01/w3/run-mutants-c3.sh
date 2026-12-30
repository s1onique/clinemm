#!/bin/bash
# ALM-02-C3 W4 — C3 semantic mutant campaign against the ADDITIVE C3 approval
# relation model. Isolated copies under /tmp only; repository bytes never mutated.
set -u
SRC=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/tools/formal-verification/verification
ROOT=/tmp/alm02c5-c3-mut
DAFNY=/run/current-system/sw/bin/dafny
mkdir -p "$ROOT"

run_mutant() {
  id="$1"; expr="$2"
  d="$ROOT/$id"
  rm -rf "$d"; mkdir -p "$d"
  cp "$SRC"/alm02c3.approval-relation.dfy "$d"/
  perl -0777 -pi -e "$expr" "$d/alm02c3.approval-relation.dfy"
  echo "=== $id model ==="
  "$DAFNY" verify "$d/alm02c3.approval-relation.dfy" > "$d/out" 2>&1
  echo "model_exit=$?"
  grep -E "verified,|Error:" "$d/out" | head -6
}

# MC01 decline mistaken as consent
run_mutant MC01 's/o.outcome == Approved && o.prepares >= 1/o.outcome != ForeignIdentity \&\& o.prepares >= 1/'
# MC02 interaction count read as approval
run_mutant MC02 's/if t\[0\]\.card && t\[0\]\.outcome == Approved then 1 else 0/if t[0].card then 1 else 0/'
# MC03 absent receiving/prepare ignored
run_mutant MC03 's/o.outcome == Approved && o.prepares >= 1 && o.learnOn && o.reserved/o.outcome == Approved \&\& o.learnOn \&\& o.reserved/'
# MC04 OFF/revoked ignored
run_mutant MC04 's/o.outcome == Approved && o.prepares >= 1 && o.learnOn && o.reserved/o.outcome == Approved \&\& o.prepares >= 1 \&\& o.reserved/'
# MC05 approval reuse (one approval authorizes two starts)
run_mutant MC05 's/if o.outcome == Approved && o.prepares >= 1 && o.learnOn && o.reserved then 1 else 0/if o.outcome == Approved \&\& o.prepares >= 1 \&\& o.learnOn \&\& o.reserved then 2 else 0/'
# MC06 autonomous-vs-human conflation (ordinary allow now needs an approval)
run_mutant MC06 's/if o.ordinaryAllow && o.prepares >= 1 then 1 else 0/if o.ordinaryAllow \&\& o.prepares >= 1 \&\& o.outcome == Approved then 1 else 0/'
# MC07 weakened relation: any carded occurrence starts without positive approval
run_mutant MC07 's/if o.outcome == Approved && o.prepares >= 1 && o.learnOn && o.reserved then 1 else 0/if true then 1 else 0/'

shasum -a 256 "$SRC/alm02c3.approval-relation.dfy"
