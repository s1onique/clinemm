#!/usr/bin/env bash
# W4 RED/GREEN for the `limitations` element-type correction.
#
# The control must be RED against the ENTRY_HEAD validator and GREEN after the
# repair. To produce the RED receipt this script temporarily REVERTS the repair,
# runs the control, then restores the file byte-for-byte and proves the restore.
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
ACT="${ROOT}/factory/acts/ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01-AMENDMENT-01"
APP="${ROOT}/apps/vscode"
TARGET="${APP}/src/sdk/task-work-ledger/contracts.ts"
VITEST="${APP}/node_modules/.bin/vitest"
BACKUP="$(mktemp)"

cp "${TARGET}" "${BACKUP}"
BROKEN_DIGEST="$(shasum -a 256 "${TARGET}" | awk '{print $1}')"

# Revert ONLY the repair: drop the element-type predicate, keeping Array.isArray.
python3 - "${TARGET}" <<'PY'
import sys
path = sys.argv[1]
text = open(path).read()
needle = '\t\t\t\tif (attestation.limitations.some((limitation) => typeof limitation !== "string")) return false\n'
assert needle in text, "repair predicate not found — refusing to fabricate a RED run"
open(path, "w").write(text.replace(needle, ""))
PY
REVERTED_STATUS=$?
if [ ${REVERTED_STATUS} -ne 0 ]; then
	echo "could not revert the repair (status ${REVERTED_STATUS})" >&2
	cp "${BACKUP}" "${TARGET}"
	rm -f "${BACKUP}"
	exit 2
fi

receipt_red="${ACT}/RUN-RECEIPT-SNAPSHOT-AUTHORITY-RED.txt"
{
	echo "# COMMAND: vitest run --config vitest.config.ts src/sdk/__tests__/task-work-ledger.snapshot-authority.test.ts"
	echo "# CWD: ${APP}"
	echo "# SUBJECT: the ENTRY_HEAD validator (the limitations element-type predicate REMOVED)"
	echo "# EXPECTED: FAIL — the malformed-limitations control must be rejected"
	echo "--- verbatim output ---"
} > "${receipt_red}"
( cd "${APP}" && "${VITEST}" run --config vitest.config.ts \
	src/sdk/__tests__/task-work-ledger.snapshot-authority.test.ts ) >> "${receipt_red}" 2>&1
red_status=$?
echo "EXIT=${red_status}" >> "${receipt_red}"

# Restore and PROVE the restore.
cp "${BACKUP}" "${TARGET}"
rm -f "${BACKUP}"
RESTORED_DIGEST="$(shasum -a 256 "${TARGET}" | awk '{print $1}')"
if [ "${RESTORED_DIGEST}" != "${BROKEN_DIGEST}" ]; then
	echo "restore mismatch: ${RESTORED_DIGEST} != ${BROKEN_DIGEST}" >&2
	exit 2
fi

receipt_green="${ACT}/RUN-RECEIPT-SNAPSHOT-AUTHORITY-GREEN.txt"
{
	echo "# COMMAND: vitest run --config vitest.config.ts src/sdk/__tests__/task-work-ledger.snapshot-authority.test.ts"
	echo "# CWD: ${APP}"
	echo "# SUBJECT: the repaired validator (contracts.ts sha256 ${RESTORED_DIGEST})"
	echo "# EXPECTED: PASS — malformed limitations rejected, legitimate string list accepted"
	echo "# RESTORE PROOF: repaired file digest ${RESTORED_DIGEST} equals the pre-revert digest"
	echo "--- verbatim output ---"
} > "${receipt_green}"
( cd "${APP}" && "${VITEST}" run --config vitest.config.ts \
	src/sdk/__tests__/task-work-ledger.snapshot-authority.test.ts ) >> "${receipt_green}" 2>&1
green_status=$?
echo "EXIT=${green_status}" >> "${receipt_green}"

echo "RED_EXIT=${red_status} GREEN_EXIT=${green_status} RESTORED=${RESTORED_DIGEST}"
