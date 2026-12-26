#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-32-C3 — W1 witness runner (stage selected by W1_STAGE).
# Runs the frozen witness through the incumbent Vitest runner on the pinned
# Node 22.22.3 available in this execution context. Writes only below this
# ACT's own evidence root. PATH is set ONLY for this child test-runner process,
# and ONLY by prepending this ACT's own inert ambient fixture directory, which
# makes the ambient fixture reachable through the inherited environment.
set -uo pipefail
ROOT="/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review"
EV="$ROOT/.factory/evidence/ACT-CLINEMM-AA-05-32-C3-EFFECTIVE-EXECUTION-CONTEXT-DI-AND-READINESS-BINDING-01"
NODE="$(ls -d /nix/store/*nodejs-22.22.3*/bin/node 2>/dev/null | head -1)"
STAGE="${W1_STAGE:-red}"
OUT="$EV/w1/w1-observed-rows-$STAGE.txt"
LOG="$EV/w1/w1-witness-$STAGE.log"
FIX="$EV/w1/fixtures-$STAGE"

if [ -z "${NODE:-}" ] || [ ! -x "$NODE" ]; then
	echo "PREFLIGHT_REFUSED=pinned_node_runtime_unresolved"
	exit 2
fi
if [ ! -f "$ROOT/node_modules/vitest/vitest.mjs" ]; then
	echo "PREFLIGHT_REFUSED=incumbent_vitest_runner_absent"
	exit 2
fi

echo "ROUTE_NODE=$NODE ($("$NODE" --version))"
mkdir -p "$FIX/ambient" "$FIX/configured-a" "$FIX/configured-garbage" "$FIX/configured-absent"
: > "$FIX/ambient/start.log"
: > "$FIX/configured-a/start.log"
: > "$FIX/configured-garbage/start.log"
: > "$OUT"

export AA0532C3_FIXTURE_ROOT="$FIX"
export AA0532C3_OUT="$OUT"
cd "$ROOT/apps/vscode" || exit 2
PATH="$FIX/ambient:$PATH" "$NODE" "$ROOT/node_modules/vitest/vitest.mjs" run \
	--config vitest.config.ts \
	src/sdk/aa0532c3.effective-execution-context-binding.witness.test.ts > "$LOG" 2>&1
RC=$?
echo "VITEST_EXIT=$RC"
echo "--- observed rows ---"
cat "$OUT" 2>/dev/null || true
echo "--- witness log tail ---"
tail -40 "$LOG"
exit $RC
