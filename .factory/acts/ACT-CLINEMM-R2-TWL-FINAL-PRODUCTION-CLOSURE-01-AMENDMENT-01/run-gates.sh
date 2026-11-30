#!/usr/bin/env bash
# Evidence generator for
# ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01-AMENDMENT-01.
#
# HARD RULES (the corrections this ACT introduces):
#   * every receipt records the EXACT command, the CWD, the SUBJECT digests it
#     ran against, and the REAL process exit code captured WITHOUT any pipeline
#     (no `| tail`, no `| grep` between the command and `$?`);
#   * the checksum manifest never lists itself;
#   * source-file digests and execution evidence are SEPARATE sections.
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
ACT_REL="factory/acts/ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01-AMENDMENT-01"
ACT="${ROOT}/${ACT_REL}"
cd "${ROOT}"

mkdir -p "${ACT}"

VITEST="${ROOT}/apps/vscode/node_modules/.bin/vitest"
BIOME="${ROOT}/apps/vscode/node_modules/.bin/biome"
TSC="${ROOT}/apps/vscode/node_modules/.bin/tsc"
ELM_DIR="${ROOT}/apps/vscode/elm/task-work-ledger"

# ---------------------------------------------------------------------------
# SUBJECT — the exact source the gates below are run against.
# ---------------------------------------------------------------------------
write_subject() {
	{
		echo "# PRODUCTION SOURCE"
		shasum -a 256 \
			apps/vscode/src/sdk/task-work-ledger/contracts.ts \
			apps/vscode/src/sdk/task-work-ledger/session-host.ts \
			apps/vscode/src/sdk/task-work-ledger/coordinator.ts \
			apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts \
			apps/vscode/src/sdk/task-work-ledger/host-verification.ts \
			apps/vscode/src/sdk/cline-session-factory.ts \
			apps/vscode/src/sdk/sdk-compaction.ts
		echo "# ELM KERNEL SOURCE"
		shasum -a 256 \
			apps/vscode/elm/task-work-ledger/src/Main.elm \
			apps/vscode/elm/task-work-ledger/src/Domain.elm \
			apps/vscode/elm/task-work-ledger/src/Transition.elm \
			apps/vscode/elm/task-work-ledger/src/Codec.elm \
			apps/vscode/elm/task-work-ledger/elm.json \
			apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js
		echo "# TEST SOURCE (not execution proof on its own)"
		shasum -a 256 \
			apps/vscode/elm/task-work-ledger/tests/TaskWorkLedgerTest.elm \
			apps/vscode/src/sdk/__tests__/task-work-ledger.authority-closure.test.ts \
			apps/vscode/src/sdk/__tests__/task-work-ledger.elm01.test.ts \
			apps/vscode/src/sdk/__tests__/task-work-ledger.host-assurance-authority.test.ts \
			apps/vscode/src/sdk/__tests__/task-work-ledger.production-lifecycle-closure.test.ts \
			apps/vscode/src/sdk/__tests__/task-work-ledger.production-runtime.c24-c-bridge.test.ts \
			apps/vscode/src/sdk/__tests__/task-work-ledger.reconciliation.test.ts \
			apps/vscode/src/sdk/__tests__/task-work-ledger.runtime-completion-authority.test.ts \
			apps/vscode/src/sdk/__tests__/task-work-ledger.runtime-scheduling-authority.test.ts \
			apps/vscode/src/sdk/__tests__/task-work-ledger.semantic-completion.test.ts \
			apps/vscode/src/sdk/__tests__/task-work-ledger.snapshot-authority.test.ts \
			apps/vscode/src/sdk/__tests__/twl-production-lifecycle.final-closure01.c24-c-bridge.test.ts \
			apps/vscode/src/sdk/__tests__/twl-connected-lifecycle.amendment01.c24-c-bridge.test.ts
		echo "# CHECKER CONFIGURATION"
		shasum -a 256 \
			apps/vscode/vitest.config.ts \
			apps/vscode/vitest.config.c2-4-c-bridge.ts \
			apps/vscode/tsconfig.json \
			apps/vscode/tsconfig.c2-4-c-bridge.json \
			apps/vscode/baselines/c2-4-c-bridge-ts-baseline.json
	} > "${ACT}/SUBJECT.sha256"
}
write_subject

# ---------------------------------------------------------------------------
# run_gate <receipt-name> <cwd> <command...>
#   Exit code is captured from the COMMAND ITSELF, never through a pipe.
# ---------------------------------------------------------------------------
run_gate() {
	local name="$1"
	local workdir="$2"
	shift 2
	local receipt="${ACT}/${name}"
	{
		echo "# COMMAND: $*"
		echo "# CWD: ${workdir}"
		echo "# SUBJECT: SUBJECT.sha256"
		sed 's/^/#   /' "${ACT}/SUBJECT.sha256"
		echo "--- verbatim output ---"
	} > "${receipt}"
	( cd "${workdir}" && "$@" ) >> "${receipt}" 2>&1
	local status=$?
	echo "EXIT=${status}" >> "${receipt}"
	return ${status}
}

APP="${ROOT}/apps/vscode"

run_gate RUN-RECEIPT-TWL-SUITES.txt "${APP}" \
	"${VITEST}" run --config vitest.config.ts src/sdk/__tests__/task-work-ledger
echo "TWL_SUITES_EXIT=$?"

run_gate RUN-RECEIPT-CONNECTED-WITNESS.txt "${APP}" \
	"${VITEST}" run --config vitest.config.c2-4-c-bridge.ts \
	src/sdk/__tests__/twl-connected-lifecycle.amendment01.c24-c-bridge.test.ts
echo "CONNECTED_WITNESS_EXIT=$?"

run_gate RUN-RECEIPT-BRIDGE-WITNESSES.txt "${APP}" \
	"${VITEST}" run --config vitest.config.c2-4-c-bridge.ts \
	src/sdk/__tests__/twl-production-lifecycle.final-closure01.c24-c-bridge.test.ts \
	src/sdk/__tests__/twl-connected-lifecycle.amendment01.c24-c-bridge.test.ts
echo "BRIDGE_WITNESSES_EXIT=$?"

run_gate RUN-RECEIPT-ELM-TEST.txt "${ELM_DIR}" bash scripts/test-elm.sh
echo "ELM_TEST_EXIT=$?"

run_gate RUN-RECEIPT-ELM-COMPILE.txt "${ELM_DIR}" bash scripts/build-elm.sh
echo "ELM_COMPILE_EXIT=$?"

run_gate RUN-RECEIPT-TYPECHECK.txt "${APP}" "${TSC}" --noEmit
echo "TYPECHECK_EXIT=$?"

run_gate RUN-RECEIPT-TYPECHECK-BRIDGE.txt "${APP}" bun scripts/check-types-bridge-with-baseline.ts
echo "TYPECHECK_BRIDGE_EXIT=$?"

run_gate RUN-RECEIPT-LINT.txt "${APP}" "${BIOME}" lint --config-path ./biome.jsonc \
	--diagnostic-level=error \
	src/sdk/__tests__/twl-connected-lifecycle.amendment01.c24-c-bridge.test.ts \
	src/sdk/__tests__/twl-production-lifecycle.final-closure01.c24-c-bridge.test.ts \
	src/sdk/__tests__/task-work-ledger.snapshot-authority.test.ts \
	src/sdk/task-work-ledger/contracts.ts vitest.config.c2-4-c-bridge.ts
echo "LINT_EXIT=$?"

run_gate RUN-RECEIPT-FORMAT.txt "${APP}" "${BIOME}" format --config-path ./biome.jsonc \
	--diagnostic-level=error --semicolons=as-needed \
	src/sdk/__tests__/twl-connected-lifecycle.amendment01.c24-c-bridge.test.ts \
	src/sdk/__tests__/twl-production-lifecycle.final-closure01.c24-c-bridge.test.ts \
	src/sdk/__tests__/task-work-ledger.snapshot-authority.test.ts \
	src/sdk/task-work-ledger/contracts.ts vitest.config.c2-4-c-bridge.ts \
	tsconfig.c2-4-c-bridge.json tsconfig.json baselines/c2-4-c-bridge-ts-baseline.json
echo "FORMAT_EXIT=$?"
