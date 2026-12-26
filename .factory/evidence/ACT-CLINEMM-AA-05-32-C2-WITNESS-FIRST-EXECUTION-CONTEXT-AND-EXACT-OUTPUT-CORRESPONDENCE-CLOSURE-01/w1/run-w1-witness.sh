#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-32-C2 — W1 direct execution-context witness runner.
#
# Runs the C2 W1 witness test through the incumbent Vitest runner on the pinned
# Node 22.22.3 available in this execution context. Writes only below this ACT's
# own evidence root. No production code, configuration or PATH in the operator
# shell is modified: PATH is set ONLY for this child test-runner process, and
# ONLY by prepending this ACT's own inert ambient fixture directory, which makes
# the ambient fixture reachable through the inherited environment.
set -uo pipefail
ROOT="/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
EV="$ROOT/.factory/evidence/ACT-CLINEMM-AA-05-32-C2-WITNESS-FIRST-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-CORRESPONDENCE-CLOSURE-01"
NODE="$(ls -d /nix/store/*nodejs-22.22.3*/bin/node 2>/dev/null | head -1)"
OUT="$EV/w1/w1-observed-rows.txt"
FIX="$EV/w1/fixtures"

if [ -z "${NODE:-}" ] || [ ! -x "$NODE" ]; then
	echo "PREFLIGHT_REFUSED=pinned_node_runtime_unresolved"
	exit 2
fi
if [ ! -f "$ROOT/node_modules/vitest/vitest.mjs" ]; then
	echo "PREFLIGHT_REFUSED=incumbent_vitest_runner_absent"
	exit 2
fi

echo "ROUTE_NODE=$NODE ($("$NODE" --version))"
mkdir -p "$FIX/ambient" "$FIX/configured-a" "$FIX/configured-b"
# Truncate the start logs so this run's child-start counts begin at zero.
: > "$FIX/ambient/start.log"
: > "$FIX/configured-a/start.log"
: > "$FIX/configured-b/start.log"
: > "$OUT"

export AA0532C2_FIXTURE_ROOT="$FIX"
export AA0532C2_OUT="$OUT"
cd "$ROOT/apps/vscode" || exit 2
PATH="$FIX/ambient:$PATH" "$NODE" "$ROOT/node_modules/vitest/vitest.mjs" run \
	--config vitest.config.ts \
	src/sdk/aa0532c2.execution-context-and-exact-output-retention.witness.test.ts
RC=$?
echo "VITEST_EXIT=$RC"
echo "--- observed rows ---"
cat "$OUT" 2>/dev/null || true
echo "--- fixture start logs ---"
for n in ambient configured-a configured-b; do
	echo "[$n] $(wc -l < "$FIX/$n/start.log" 2>/dev/null || echo 0) starts"
done
exit $RC