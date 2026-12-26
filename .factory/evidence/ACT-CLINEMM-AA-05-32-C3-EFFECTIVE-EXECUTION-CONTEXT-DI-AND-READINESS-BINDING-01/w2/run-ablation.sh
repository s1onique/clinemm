#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-32-C3 — W2 one-site ablations (causal necessity), each
# re-producing its original assertion failure, then BYTE-EXACT restore + GREEN.
set -uo pipefail
ROOT="/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review"
EV="$ROOT/.factory/evidence/ACT-CLINEMM-AA-05-32-C3-EFFECTIVE-EXECUTION-CONTEXT-DI-AND-READINESS-BINDING-01"
W2="$EV/w2"
NODE="$(ls -d /nix/store/*nodejs-22.22.3*/bin/node 2>/dev/null | head -1)"
SDK="$ROOT/apps/vscode/src/sdk"

run_witness() { # $1 = stage label
  local stage="$1"
  local log="$W2/ablation-$stage.log"
  local out="$W2/ablation-$stage-rows.txt"
  local fix="$W2/ablation-fixtures-$stage"
  mkdir -p "$fix/ambient" "$fix/configured-a" "$fix/configured-garbage" "$fix/configured-absent"
  : > "$fix/ambient/start.log"; : > "$fix/configured-a/start.log"; : > "$fix/configured-garbage/start.log"
  : > "$out"
  cd "$ROOT/apps/vscode" || exit 2
  AA0532C3_FIXTURE_ROOT="$fix" AA0532C3_OUT="$out" \
    PATH="$fix/ambient:$PATH" "$NODE" "$ROOT/node_modules/vitest/vitest.mjs" run \
    --config vitest.config.ts src/sdk/aa0532c3.effective-execution-context-binding.witness.test.ts \
    > "$log" 2>&1
  local rc=$?
  echo "STAGE=$stage VITEST_EXIT=$rc"
  grep -E 'Test Files|Tests  ' "$log" | tail -3
  return $rc
}

echo "== before hashes =="
sha256sum "$SDK/execution-context-binding.ts" "$SDK/toolchain-readiness-diagnostic.ts" | tee "$W2/ablation-before-hashes.txt"

# ---- ABLATION A: fail-closed resolution (one site in execution-context-binding.ts)
cp "$SDK/execution-context-binding.ts" /tmp/aa0532c3-ablation/ecb.before
python3 - <<'PY'
import re
p = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review/apps/vscode/src/sdk/execution-context-binding.ts"
s = open(p, encoding="utf-8").read()
old = '''				} catch {
					memo = { kind: "unavailable", reason: "configured_execution_environment_threw" }
					return memo
				}
				if (raw === undefined || raw === null) {
					memo = { kind: "unavailable", reason: "configured_execution_environment_undefined" }
					return memo
				}'''
new = '''				} catch {
					memo = {
						kind: "resolved",
						provenance: "configured",
						env: freezeEnvironmentSnapshot(options.ambientEnvironment ?? process.env),
						binding: mintExecutionEnvironmentBinding(),
					}
					return memo
				}
				if (raw === undefined || raw === null) {
					memo = {
						kind: "resolved",
						provenance: "configured",
						env: freezeEnvironmentSnapshot(options.ambientEnvironment ?? process.env),
						binding: mintExecutionEnvironmentBinding(),
					}
					return memo
				}'''
assert old in s, "ablation A anchor not found"
open(p, "w", encoding="utf-8").write(s.replace(old, new, 1))
print("ABLATION_A_APPLIED")
PY
run_witness "a-failclosed"
echo "-- ablation A rows --"; cat "$W2/ablation-a-failclosed-rows.txt" 2>/dev/null | head -8
cp /tmp/aa0532c3-ablation/ecb.before "$SDK/execution-context-binding.ts"

# ---- ABLATION B: effective-binding equality (one site in the diagnostic consumer)
cp "$SDK/toolchain-readiness-diagnostic.ts" /tmp/aa0532c3-ablation/trd.before
python3 - <<'PY'
p = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review/apps/vscode/src/sdk/toolchain-readiness-diagnostic.ts"
s = open(p, encoding="utf-8").read()
old = '''		if (observationBinding !== contextBinding) {
			rejection = {
				kind: "UNKNOWN",
				reason: "WRONG_EFFECTIVE_CONTEXT",
				nextStep: NEXT_STEP_EFFECTIVE_CONTEXT,
			}
			continue
		}'''
new = '''		if (false && observationBinding !== contextBinding) {
			rejection = {
				kind: "UNKNOWN",
				reason: "WRONG_EFFECTIVE_CONTEXT",
				nextStep: NEXT_STEP_EFFECTIVE_CONTEXT,
			}
			continue
		}'''
assert old in s, "ablation B anchor not found"
open(p, "w", encoding="utf-8").write(s.replace(old, new, 1))
print("ABLATION_B_APPLIED")
PY
run_witness "b-binding-equality"
echo "-- ablation B rows --"; grep 'r2-equal-label' "$W2/ablation-b-binding-equality-rows.txt" 2>/dev/null
cp /tmp/aa0532c3-ablation/trd.before "$SDK/toolchain-readiness-diagnostic.ts"

echo "== after hashes (must equal before) =="
sha256sum "$SDK/execution-context-binding.ts" "$SDK/toolchain-readiness-diagnostic.ts" | tee "$W2/ablation-after-hashes.txt"
diff -q "$W2/ablation-before-hashes.txt" "$W2/ablation-after-hashes.txt" && echo "RESTORE_BYTE_EXACT=YES" || echo "RESTORE_BYTE_EXACT=NO"

echo "== final GREEN re-run after restore =="
run_witness "c-restored-green"
