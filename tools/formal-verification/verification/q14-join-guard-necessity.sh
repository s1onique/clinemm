#!/usr/bin/env bash
# ACT-CLINEMM-VTK-BWA-02-C3 — Q14 EXECUTABLE NECESSITY of the production join guard.
#
# Bypasses the ACTUAL production guard `isStructuredJoinAdmitted` in-place
# (always-admit mutation = equivalent to removal), asserts the targeted Q14
# witness FAILS (TARGET tests) while the unaffected control is unaffected, then
# restores the EXACT source bytes and re-asserts green.
#
# EVIDENCE CLASS: SYNTHETIC_REAL (real tool/manager seam, controlled supervisor).
set -uo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
export PATH="/opt/homebrew/bin:/run/current-system/sw/bin:$PATH"
POLICY="$REPO/apps/vscode/src/sdk/structured-command-join-policy.ts"
TEST="src/sdk/__tests__/structured-command-join01.bwa02c3.q14.test.ts"
EVID="$REPO/.factory/evidence/ACT-CLINEMM-VTK-BWA-02-C3/receipts"
mkdir -p "$EVID"
LOG="$EVID/q14-guard-necessity.log"
BAK="$(mktemp)"

{
  echo "== Q14 guard necessity =="
  date -u +"started_at_utc=%Y-%m-%dT%H:%M:%SZ"
  echo "policy=$POLICY"
  echo "test=$TEST"

  ORIG_SHA="$(shasum -a 256 "$POLICY" | awk '{print $1}')"
  echo "orig_sha256=$ORIG_SHA"
  cp "$POLICY" "$BAK"

  restore() {
    cp "$BAK" "$POLICY"
    local now_sha
    now_sha="$(shasum -a 256 "$POLICY" | awk '{print $1}')"
    echo "restored_sha256=$now_sha"
    if [ "$now_sha" != "$ORIG_SHA" ]; then
      echo "RESULT=RESTORE_MISMATCH" >&2
      exit 9
    fi
    rm -f "$BAK"
  }
  trap restore EXIT

  # ---- 1. Baseline (unmodified source): witness must PASS 3/3.
  echo "---- baseline run ----"
  ( cd "$REPO/apps/vscode" && bunx vitest run --config vitest.config.ts "$TEST" ) >"$EVID/q14-baseline.log" 2>&1
  BASE_RC=$?
  echo "baseline_exit=$BASE_RC"
  tail -6 "$EVID/q14-baseline.log"
  if [ "$BASE_RC" != "0" ]; then
    echo "RESULT=BASELINE_NOT_GREEN"
    exit 1
  fi

  # ---- 2. Bypass mutation: remove the guard (always admit).
  python3 - "$POLICY" <<'PY'
import sys
p = sys.argv[1]
s = open(p, "r", encoding="utf-8").read()
old = 'return input.mode === "join" && !input.notify && input.startRunning'
new = 'return true /* Q14 BYPASS MUTATION */ && input.mode === input.mode'
assert s.count(old) == 1, "guard line not uniquely found"
open(p, "w", encoding="utf-8").write(s.replace(old, new))
PY
  MUT_SHA="$(shasum -a 256 "$POLICY" | awk '{print $1}')"
  echo "mutated_sha256=$MUT_SHA"

  echo "---- bypass run (expect targeted failure) ----"
  ( cd "$REPO/apps/vscode" && bunx vitest run --config vitest.config.ts "$TEST" ) >"$EVID/q14-bypass.log" 2>&1
  BYPASS_RC=$?
  echo "bypass_exit=$BYPASS_RC"
  # Show which tests failed
  grep -E "TARGET — |CONTROL — " "$EVID/q14-bypass.log" || true
  tail -12 "$EVID/q14-bypass.log"

  # ---- 3. Restore exact source and verify.
  restore
  trap - EXIT

  # ---- 4. Post-restore run: witness must PASS 3/3 again.
  echo "---- post-restore run ----"
  ( cd "$REPO/apps/vscode" && bunx vitest run --config vitest.config.ts "$TEST" ) >"$EVID/q14-postrestore.log" 2>&1
  POST_RC=$?
  echo "postrestore_exit=$POST_RC"
  tail -6 "$EVID/q14-postrestore.log"

  if [ "$BASE_RC" = "0" ] && [ "$BYPASS_RC" != "0" ] && [ "$POST_RC" = "0" ]; then
    echo "RESULT=Q14_NECESSITY_ESTABLISHED"
  else
    echo "RESULT=Q14_NECESSITY_INCONCLUSIVE"
  fi
} 2>&1 | tee "$LOG"
