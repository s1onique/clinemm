#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-32-C4-W02 W4 — run the compiled model-derived oracle.
set -u
ROOT=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
EV=$ROOT/.factory/evidence/ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01/W4
HARNESS=$ROOT/tools/formal-verification/verification/aa0532c4.w02-correspondence-harness.dfy
OUT=$EV/oracle-rows.txt
LOG=$EV/oracle-run.log

: > "$LOG"
echo "dafny-version: $(dafny --version 2>&1)" >> "$LOG"
dafny run --target:py "$HARNESS" > "$OUT" 2>> "$LOG"
RC=$?
echo "ORACLE_EXIT=$RC" >> "$LOG"
echo "ORACLE_ROWS=$(grep -c '^AA0532C4_MODEL|' "$OUT")" >> "$LOG"
cat "$LOG"
echo "--- rows ---"
cat "$OUT"
exit $RC
