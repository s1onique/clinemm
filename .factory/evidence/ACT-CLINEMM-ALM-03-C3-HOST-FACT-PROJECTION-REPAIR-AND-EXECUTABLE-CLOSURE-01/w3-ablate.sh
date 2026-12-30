#!/bin/bash
set -u
export PATH="$HOME/.bun/bin:$PATH"
REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
VSC="$REPO/apps/vscode"
EV="$REPO/.factory/evidence/ACT-CLINEMM-ALM-03-C3-HOST-FACT-PROJECTION-REPAIR-AND-EXECUTABLE-CLOSURE-01"
LOG="$EV/w3-ablation.log"
: > "$LOG"
run_test() { ( cd "$VSC" && timeout 600 bunx vitest run "$1" ) 2>&1 | grep -E "Tests  |Test Files  |×" | head -6; }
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
    if [ "$before" = "$after" ]; then echo "RESTORE_BYTE_IDENTICAL=yes"; else echo "RESTORE_BYTE_IDENTICAL=no"; fi
    echo "--- post-restore GREEN run ---"
    run_test "$test"
    echo
  } >> "$LOG" 2>&1
}
COORD="$VSC/src/sdk/sdk-interaction-coordinator.ts"
CUT="$VSC/src/sdk/alm03c2.learn-decision-cutover.ts"
W3F=src/sdk/__tests__/alm03c3.w3.publication-fence.test.ts
GATE=src/sdk/__tests__/alm03c3.w2b.receiving-gate.test.ts
RC=src/sdk/__tests__/alm03c3.w3.receiver-controls.test.ts
ablate W3_PUBLICATION_FENCE_DISABLED "$COORD" 'if (learnSelectionForPublication !== "off") {' 'if (false) {' "$W3F"
ablate W3_RESERVATION_GUARD_FORGED "$CUT" 'if (occurrence !== undefined) {' 'if (occurrence !== undefined || true) {' "$GATE"
echo DONE >> "$LOG"
