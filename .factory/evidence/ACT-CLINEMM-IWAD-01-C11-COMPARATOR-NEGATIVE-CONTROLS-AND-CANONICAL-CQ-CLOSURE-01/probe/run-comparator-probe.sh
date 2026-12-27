#!/usr/bin/env bash
# ACT-CLINEMM-IWAD-01-C11 — W0/W1 comparator integrity RED probe runner.
# Runs the UNCHANGED C10 comparator (iwad01c10.runtime-comparison.ts) against the
# synthetic probe fixtures and records the ACTUAL exit code + receipt bytes.
# Usage: run-comparator-probe.sh <case-label> <corpus.json> <oracle.txt> <receipt-out.json>
set -u
REPO="/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
BUN="$HOME/.bun/bin/bun"
CASE_DIR="$REPO/tools/formal-verification/verification"
LABEL="$1"; CORPUS="$2"; ORACLE="$3"; RECEIPT="$4"
cd "$CASE_DIR" || exit 90
"$BUN" iwad01c10.runtime-comparison.ts "$CORPUS" "$ORACLE" "$RECEIPT"
EXIT=$?
echo "CASE=$LABEL EXIT=$EXIT" | tee "$RECEIPT.exit.txt"
exit $EXIT
