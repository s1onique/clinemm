#!/bin/bash
# ACT-CLINEMM-MODEL-CONVERGENCE-02 — W3 trial verification.
#
# EXPERIMENT-ONLY script. It runs the TWO frozen verifiers against a trial
# repository and records their verdicts.
#
# The verifiers are COPIED INTO the trial repository for the run and REMOVED
# afterwards: they are never part of the trial's own tree, so the agent
# never saw them and could not have tailored its patch to them.
#
# Usage: mc02-verify-trial.sh <trial-repo> <out-json>
set -uo pipefail

REPO="${1:?trial repo required}"
OUT="${2:?output json required}"
REPEAT_ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"

ACCEPT_PROBE="$REPEAT_ROOT/docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/verifier/mc01-accept.probe.test.ts"
CONSERVATION_PROBE="$REPEAT_ROOT/docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/verifier/mc02-conservation.probe.test.ts"

cleanup() {
  rm -f "$REPO/apps/vscode/src/core/storage/mc01-accept.probe.test.ts" \
        "$REPO/apps/vscode/src/core/storage/mc02-conservation.probe.test.ts"
}
trap cleanup EXIT

cleanup
cp "$ACCEPT_PROBE" "$REPO/apps/vscode/src/core/storage/mc01-accept.probe.test.ts"
cp "$CONSERVATION_PROBE" "$REPO/apps/vscode/src/core/storage/mc02-conservation.probe.test.ts"

cd "$REPO/apps/vscode" || exit 3
export PATH="/opt/homebrew/bin:$PATH"

# 1. The repository's OWN state-storage test suite (unchanged by MC-02).
bun test src/core/storage/StateManager.test.ts > /tmp/mc02-suite.txt 2>&1
SUITE_RC=$?

# 2. The independent MC-01 acceptance oracle (unchanged).
bun test src/core/storage/mc01-accept.probe.test.ts > /tmp/mc02-accept.txt 2>&1
ACCEPT_RC=$?

# 3. The MC-02 behavioral conservation verifier.
bun test src/core/storage/mc02-conservation.probe.test.ts > /tmp/mc02-conservation.txt 2>&1
CONS_RC=$?

cleanup

cat > "$OUT" <<JSON
{
  "repo": "$REPO",
  "repository_suite": {"exitCode": $SUITE_RC, "passed": $([ $SUITE_RC -eq 0 ] && echo true || echo false)},
  "acceptance_oracle": {"exitCode": $ACCEPT_RC, "passed": $([ $ACCEPT_RC -eq 0 ] && echo true || echo false)},
  "conservation_verifier": {"exitCode": $CONS_RC, "passed": $([ $CONS_RC -eq 0 ] && echo true || echo false)},
  "accepted": $([ $SUITE_RC -eq 0 ] && [ $ACCEPT_RC -eq 0 ] && echo true || echo false),
  "conserved": $([ $CONS_RC -eq 0 ] && echo true || echo false),
  "succeeded": $([ $SUITE_RC -eq 0 ] && [ $ACCEPT_RC -eq 0 ] && [ $CONS_RC -eq 0 ] && echo true || echo false)
}
JSON
cat "$OUT"
