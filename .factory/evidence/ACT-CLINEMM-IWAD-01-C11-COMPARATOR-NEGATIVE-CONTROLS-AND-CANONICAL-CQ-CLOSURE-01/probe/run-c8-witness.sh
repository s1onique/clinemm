#!/usr/bin/env bash
# ACT-CLINEMM-IWAD-01-C11 — W1/C10-4 raw measured corpus capture.
# Runs the incumbent C8 real-seam F4 witness on a FRESH exclusive output path.
# Usage: run-c8-witness.sh <out.json>
set -u
REPO="/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
BUN="$HOME/.bun/bin/bun"
OUT="$1"
cd "$REPO/apps/vscode" || exit 90
IWAD_C8_RUNTIME_OUT="$OUT" "$BUN" run test:vitest \
  src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c8-runtime-correspondence.test.ts
EXIT=$?
echo "WITNESS_EXIT=$EXIT OUT=$OUT"
exit $EXIT
