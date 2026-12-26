#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C2-C9 — bounded per-file dafny VERIFY + AUDIT runner over
# the COMPLETE transitive project .dfy closure of the C9 successor (which
# includes the frozen C8 model/harness and their whole closure).
# Minimal bounded runner; no general receipt framework. Read-only: it only
# writes the two log files whose paths it is given.
set -u
cd "$(dirname "$0")/../../../.." || exit 2
REPO_ROOT="$(pwd)"
LOG_DIR="$REPO_ROOT/docs/acts/ACT-CLINEMM-OPD-01-C9-C2-C9-REGISTERED-BOUND-START-FINAL-QUALIFICATION-CLOSURE-01/evidence"
VERIFY_LOG="$LOG_DIR/verify-audit.per-file.log"
AUDIT_LOG="$LOG_DIR/audit.per-file.log"
: > "$VERIFY_LOG"
: > "$AUDIT_LOG"
export XDG_CACHE_HOME="${XDG_CACHE_HOME:-/tmp/nix-cache-opd01c9c2c9}"
FILES=(
  tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.harness.dfy
  tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.dfy
  tools/formal-verification/verification/opd01c9c2c8.registered-bound-start.harness.dfy
  tools/formal-verification/verification/opd01c9c2c8.registered-bound-start.dfy
  tools/formal-verification/verification/opd01c9c2c5.p-ownership.dfy
  tools/formal-verification/verification/opd01c9c2c4.p-interaction.dfy
  tools/formal-verification/verification/opd01c9c1c10.composed-owner-lifecycle.dfy
  tools/formal-verification/verification/opd01c9c1c7.composed-owner-lifecycle.dfy
  tools/formal-verification/verification/opd01c9c1c6.composed-owner-lifecycle.dfy
  tools/formal-verification/verification/opd01c9c1c5.composed-owner-lifecycle.dfy
  tools/formal-verification/verification/opd01c9c1c4.composed-owner-lifecycle.dfy
  tools/formal-verification/verification/opd01c9c1.accepted-owner-lifecycle.dfy
  tools/formal-verification/verification/opd01c3c8.terminal-admission-atomicity.dfy
  tools/formal-verification/verification/opd01c3c3.terminal-application-authority.dfy
)
FAILED=0
for f in "${FILES[@]}"; do
  {
    echo "=== VERIFY $f"
    nix develop path:./tools/formal-verification --command dafny verify "$f" 2>&1
    echo "=== VERIFY_EXIT $?"
  } >> "$VERIFY_LOG"
  {
    echo "=== AUDIT $f"
    nix develop path:./tools/formal-verification --command dafny audit "$f" 2>&1
    echo "=== AUDIT_EXIT $?"
  } >> "$AUDIT_LOG"
done
echo "closure_files=${#FILES[@]}"
grep -c 'VERIFY_EXIT 0' "$VERIFY_LOG"
grep -c 'AUDIT_EXIT 0' "$AUDIT_LOG"
grep -E 'verified, [0-9]+ errors|Dafny program verifier' "$VERIFY_LOG" | tail -40
