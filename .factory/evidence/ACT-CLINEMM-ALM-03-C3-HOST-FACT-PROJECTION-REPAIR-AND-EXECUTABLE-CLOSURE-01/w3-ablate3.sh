#!/bin/bash
set -u
export PATH="$HOME/.bun/bin:$PATH"
REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
VSC="$REPO/apps/vscode"
EV="$REPO/.factory/evidence/ACT-CLINEMM-ALM-03-C3-HOST-FACT-PROJECTION-REPAIR-AND-EXECUTABLE-CLOSURE-01"
LOG="$EV/w3-ablation.log"
run_test() { ( cd "$VSC" && timeout 600 bunx vitest run "$1" ) 2>&1 | grep -E "Tests  |Test Files  |×" | head -6; }
file="$VSC/src/sdk/alm03c2.learn-decision-cutover.ts"
{
  echo "=== MASKING PROBE: reservation guard has TWO sites (kernel fact + FP03 binding) ==="
  before=$(shasum -a 256 "$file" | awk '{print $1}')
  echo "sha256_before=$before"
  cp "$file" "$file.c3bak"
  FILE="$file" FROM='if (occurrence !== undefined) {' TO='if (occurrence !== undefined || true) {' /usr/bin/python3 "$EV/apply_one.py"
  FILE="$file" FROM='if (occurrence === undefined) return refuseBound("evidence_not_reserved")' TO='if (false) return refuseBound("evidence_not_reserved")' /usr/bin/python3 "$EV/apply_one.py"
  echo "--- joint intended-cause RED run ---"
  run_test src/sdk/__tests__/alm03c3.w3.receiver-controls.test.ts
  cp "$file.c3bak" "$file"; rm -f "$file.c3bak"
  after=$(shasum -a 256 "$file" | awk '{print $1}')
  echo "sha256_after_restore=$after"
  if [ "$before" = "$after" ]; then echo "RESTORE_BYTE_IDENTICAL=yes"; else echo "RESTORE_BYTE_IDENTICAL=no"; fi
  echo "--- post-restore GREEN run ---"
  run_test src/sdk/__tests__/alm03c3.w3.receiver-controls.test.ts
  echo
} >> "$LOG" 2>&1
