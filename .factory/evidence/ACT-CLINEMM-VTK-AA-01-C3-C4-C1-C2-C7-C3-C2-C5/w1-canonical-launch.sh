#!/usr/bin/env bash
# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C5 — canonical four-layer qualification launcher.
# Runs the incumbent canonical entry point ONCE on the frozen committed subject into a
# FRESH invocation-owned run directory. Nothing here selects a layer, merges PASS strings,
# or reuses a receipt: it only supplies the invocation-owned evidence destination.
set -uo pipefail
ROOT=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
EV="$ROOT/.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C5"
export PATH="$HOME/.bun/bin:/opt/homebrew/bin:/run/current-system/sw/bin:/usr/bin:/bin:/usr/sbin:/sbin"
export AA01_RUN_OUT="$EV/w1-canonical-run2"
export AA01_RECEIPT_OUT="$EV/w1-canonical-receipt2.txt"
cd "$ROOT"
{
  echo "INVOCATION_START=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "HEAD=$(git rev-parse HEAD)"
  echo "TREE=$(git rev-parse HEAD^{tree})"
  echo "STATUS_AT_START=$(git status --short | wc -l | tr -d ' ') untracked/staged entries"
  echo "BUN=$(command -v bun) $(bun --version)"
  echo "NODE=$(command -v node) $(node --version)"
  echo "DAFNY=$(command -v dafny) $(dafny --version)"
  echo "CMD=bash tools/formal-verification/qualify.sh --target vtk-aa-01-auto-approval-authority --adversarial"
  echo "RUN_OUT=$AA01_RUN_OUT"
  echo "RECEIPT_OUT=$AA01_RECEIPT_OUT"
} > "$EV/logs/w1-canonical-gate2.meta.txt"
bash tools/formal-verification/qualify.sh --target vtk-aa-01-auto-approval-authority --adversarial > "$EV/logs/w1-canonical-gate2.log" 2>&1
EXIT=$?
echo "CANONICAL_EXIT=$EXIT" >> "$EV/logs/w1-canonical-gate2.meta.txt"
echo "INVOCATION_END=$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$EV/logs/w1-canonical-gate2.meta.txt"
echo "$EXIT" > "$EV/logs/w1-canonical-gate2.exit"
