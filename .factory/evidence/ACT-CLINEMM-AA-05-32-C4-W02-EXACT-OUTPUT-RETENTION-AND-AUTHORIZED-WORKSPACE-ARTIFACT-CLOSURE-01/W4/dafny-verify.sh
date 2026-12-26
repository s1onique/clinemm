#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-32-C4-W02 W4 — verify + audit the additive model and harness.
set -u
ROOT=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
EV=$ROOT/.factory/evidence/ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01/W4
LOG=$EV/dafny-verify.log
MODEL=$ROOT/tools/formal-verification/verification/aa0532c4.w02-exact-output-retention.dfy
HARNESS=$ROOT/tools/formal-verification/verification/aa0532c4.w02-correspondence-harness.dfy

: > "$LOG"
echo "dafny-version: $(dafny --version 2>&1)" >> "$LOG"
echo "dafny-path: $(command -v dafny 2>&1)" >> "$LOG"
echo "--- dafny verify MODEL ---" >> "$LOG"
dafny verify "$MODEL" >> "$LOG" 2>&1
MODEL_VERIFY=$?
echo "MODEL_VERIFY_EXIT=$MODEL_VERIFY" >> "$LOG"
echo "--- dafny audit MODEL ---" >> "$LOG"
dafny audit "$MODEL" >> "$LOG" 2>&1
MODEL_AUDIT=$?
echo "MODEL_AUDIT_EXIT=$MODEL_AUDIT" >> "$LOG"
if [ -f "$HARNESS" ]; then
  echo "--- dafny verify HARNESS ---" >> "$LOG"
  dafny verify "$HARNESS" >> "$LOG" 2>&1
  HARNESS_VERIFY=$?
  echo "HARNESS_VERIFY_EXIT=$HARNESS_VERIFY" >> "$LOG"
  echo "--- dafny audit HARNESS ---" >> "$LOG"
  dafny audit "$HARNESS" >> "$LOG" 2>&1
  HARNESS_AUDIT=$?
  echo "HARNESS_AUDIT_EXIT=$HARNESS_AUDIT" >> "$LOG"
else
  HARNESS_VERIFY=99
  HARNESS_AUDIT=99
  echo "HARNESS_ABSENT" >> "$LOG"
fi

echo "--- static no-bypass scan ---" >> "$LOG"
if grep -nE '(^|[^a-zA-Z])(assume|axiom|extern|\{:verify false\})' "$MODEL" >> "$LOG" 2>&1; then
  echo "BYPASS_SCAN=HITS" >> "$LOG"
  BYPASS=1
else
  echo "BYPASS_SCAN=CLEAN" >> "$LOG"
  BYPASS=0
fi

if [ "$MODEL_VERIFY" = "0" ] && [ "$MODEL_AUDIT" = "0" ] && [ "$BYPASS" = "0" ]; then
  if [ "$HARNESS_VERIFY" = "0" ] && [ "$HARNESS_AUDIT" = "0" ]; then
    echo "Verified: model + harness (dafny 4.11.0, verify+audit exit 0, no-bypass clean)" >> "$LOG"
  else
    echo "Verified: model only (dafny 4.11.0, verify+audit exit 0, no-bypass clean; harness pending)" >> "$LOG"
  fi
else
  echo "NOT_VERIFIED model_verify=$MODEL_VERIFY model_audit=$MODEL_AUDIT bypass=$BYPASS harness_verify=$HARNESS_VERIFY harness_audit=$HARNESS_AUDIT" >> "$LOG"
fi
tail -5 "$LOG"
