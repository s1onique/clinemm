#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-32-C3 — incumbent producer/provider/consumer regression run.
# Runs the named incumbent witnesses through the incumbent Vitest runner on the
# pinned Node 22.22.3. Writes only below this ACT's own evidence root.
set -uo pipefail
ROOT="/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review"
EV="$ROOT/.factory/evidence/ACT-CLINEMM-AA-05-32-C3-EFFECTIVE-EXECUTION-CONTEXT-DI-AND-READINESS-BINDING-01"
NODE="$(ls -d /nix/store/*nodejs-22.22.3*/bin/node 2>/dev/null | head -1)"
STAGE="${STAGE:-post}"
LOG="$EV/w2/incumbent-regressions-$STAGE.log"

if [ -z "${NODE:-}" ] || [ ! -x "$NODE" ]; then
	echo "PREFLIGHT_REFUSED=pinned_node_runtime_unresolved"
	exit 2
fi

echo "ROUTE_NODE=$NODE ($("$NODE" --version))"
cd "$ROOT/apps/vscode" || exit 2
"$NODE" "$ROOT/node_modules/vitest/vitest.mjs" run --config vitest.config.ts \
	src/sdk/toolchain-readiness-diagnostic.test.ts \
	src/sdk/aa0524.context-bound-toolchain-readiness.witness.test.ts \
	src/sdk/aa0524c1.dogfood-readiness-provider.witness.test.ts \
	src/sdk/aa0524c2.actual-verification-producer.witness.test.ts \
	src/sdk/aa0527c1.nix-toolchain-verification.witness.test.ts \
	src/sdk/aa0531.generic-dependency-context.witness.test.ts \
	src/sdk/aa0532.execution-context-and-exact-output-retention.witness.test.ts \
	src/sdk/aa0531c1.generic-prerequisite-verification-composition.witness.test.ts \
	src/sdk/aa0532c3.effective-execution-context-binding.witness.test.ts \
	> "$LOG" 2>&1
RC=$?
echo "VITEST_EXIT=$RC"
grep -E '^ (✓|×|❯)|Test Files|Tests  ' "$LOG" | tail -30
exit $RC
