#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-32-C1 W3.2 — fresh Dafny model/harness verify + audit on the
# FROZEN parent artifacts, plus a fresh compiled-oracle run and the frozen
# semantic-mutant campaign. Read-only w.r.t. every frozen artifact; logs go only
# to this ACT's evidence root.
set -uo pipefail
ROOT="/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"
EV="$ROOT/.factory/evidence/ACT-CLINEMM-AA-05-32-C1-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-EXECUTABLE-QUALIFICATION-CLOSURE-01"
FROZEN="$ROOT/.factory/evidence/ACT-CLINEMM-AA-05-32-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-TWO-OCCURRENCE-CORPUS-01"
MODEL="$ROOT/tools/formal-verification/verification/aa0532.execution-context-and-exact-output-retention.dfy"
HARNESS="$ROOT/tools/formal-verification/verification/aa0532.correspondence-harness.dfy"

cd "$ROOT" || exit 2
echo "DAFNY_VERSION=$(dafny --version 2>&1)"
echo "MODEL_SHA256=$(shasum -a 256 "$MODEL" | cut -d' ' -f1)"
echo "HARNESS_SHA256=$(shasum -a 256 "$HARNESS" | cut -d' ' -f1)"

echo "=== verify model ==="
dafny verify "$MODEL" 2>&1
echo "MODEL_VERIFY_EXIT=$?"

echo "=== audit model ==="
dafny audit "$MODEL" 2>&1
echo "MODEL_AUDIT_EXIT=$?"

echo "=== verify harness ==="
dafny verify "$HARNESS" 2>&1
echo "HARNESS_VERIFY_EXIT=$?"

echo "=== audit harness ==="
dafny audit "$HARNESS" 2>&1
echo "HARNESS_AUDIT_EXIT=$?"

echo "=== compiled oracle run (dafny run --target:py) ==="
dafny run --target:py "$HARNESS" 2>&1 | tee "$EV/w3/oracle-rows-fresh.txt"
echo "ORACLE_RUN_EXIT=${PIPESTATUS[0]}"

echo "=== frozen semantic mutant campaign (fresh) ==="
python3 "$FROZEN/w3/make-mutants.py" 2>&1
echo "MUTANTS_EXIT=$?"
echo "MODEL_SHA256_AFTER=$(shasum -a 256 "$MODEL" | cut -d' ' -f1)"
echo "=== end ==="
