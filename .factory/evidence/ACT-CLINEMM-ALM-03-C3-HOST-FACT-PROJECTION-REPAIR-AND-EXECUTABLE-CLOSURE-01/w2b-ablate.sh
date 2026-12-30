#!/bin/bash
set -u
export PATH="$HOME/.bun/bin:$PATH"
REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
VSC="$REPO/apps/vscode"
EV="$REPO/.factory/evidence/ACT-CLINEMM-ALM-03-C3-HOST-FACT-PROJECTION-REPAIR-AND-EXECUTABLE-CLOSURE-01"
CUT="$VSC/src/sdk/alm03c2.learn-decision-cutover.ts"
LOG="$EV/w2b-ablation.log"
: > "$LOG"
run_test() {
  ( cd "$VSC" && timeout 600 bunx vitest run "$1" ) 2>&1 | grep -E "Tests  |Test Files  |×" | head -8
}
ablate() {
  name="$1"; file="$2"; from="$3"; to="$4"; test="$5"
  {
    echo "=== ABLATION $name ==="
    before=$(shasum -a 256 "$file" | awk '{print $1}')
    echo "sha256_before=$before"
    cp "$file" "$file.c3bak"
    FILE="$file" FROM="$from" TO="$to" /usr/bin/python3 "$EV/apply_one.py"
    echo "--- intended-cause RED run ---"
    run_test "$test"
    cp "$file.c3bak" "$file"; rm -f "$file.c3bak"
    after=$(shasum -a 256 "$file" | awk '{print $1}')
    echo "sha256_after_restore=$after"
    if [ "$before" = "$after" ]; then echo "RESTORE_BYTE_IDENTICAL=yes"; else echo "RESTORE_BYTE_IDENTICAL=NO"; fi
    echo "--- post-restore GREEN run ---"
    run_test "$test"
    echo
  } >> "$LOG" 2>&1
}
W2B=src/sdk/__tests__/alm03c3.w2b.fact-projection.test.ts
GATE=src/sdk/__tests__/alm03c3.w2b.receiving-gate.test.ts
ablate FP01_OWNER_LITERAL "$CUT" 'const ownerCurrent = requestOwnerWellFormed && ownerSession !== undefined && ownerSession === requestSession' 'const ownerCurrent = true' "$W2B"
ablate FP02_CLASS_CHECK_DROPPED "$CUT" 'const independentAuthority = enforceableEnvelope && avoidableClassesOnly' 'const independentAuthority = enforceableEnvelope' "$W2B"
ablate FP03_PLANREF_BINDING_DROPPED "$CUT" 'if (decision.planRef !== args.subjectDigest) return refuseBound("plan_ref_mismatch")' 'if (false) return refuseBound("plan_ref_mismatch")' "$W2B"
ablate RECEIVING_DECISION_LINK_DROPPED "$CUT" 'admitted: true,' 'admitted: false,' "$GATE"
echo DONE >> "$LOG"
