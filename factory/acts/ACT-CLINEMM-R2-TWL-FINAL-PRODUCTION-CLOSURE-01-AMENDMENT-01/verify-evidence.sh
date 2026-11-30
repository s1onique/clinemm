#!/usr/bin/env bash
# Verify the evidence manifest of
# ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01-AMENDMENT-01, and PROVE the
# verification is not vacuous:
#
#   POSITIVE: every listed artifact is checked against its ACTUAL bytes.
#   NEGATIVE: a covered artifact is copied, one byte is appended, and the SAME
#             verification is run against the copy. It MUST fail. The real tree
#             is then re-verified to show the negative control did not damage it.
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
ACT_REL="factory/acts/ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01-AMENDMENT-01"
ACT="${ROOT}/${ACT_REL}"
MANIFEST="${ACT}/SHA256SUMS"
cd "${ROOT}"

POSITIVE="${ACT}/RUN-RECEIPT-EVIDENCE-VERIFY.txt"
NEGATIVE="${ACT}/RUN-RECEIPT-EVIDENCE-NEGATIVE-CONTROL.txt"

# ---------------------------------------------------------------------------
# POSITIVE CONTROL
# ---------------------------------------------------------------------------
{
	echo "# COMMAND: shasum -a 256 -c ${ACT_REL}/SHA256SUMS"
	echo "# CWD: ${ROOT}"
	echo "# EXPECTED: every listed artifact OK (exit 0)"
	echo "# NOTE: the manifest does not list itself, so this is a closed check:"
	echo "#       every entry it declares is verified against real bytes."
	echo "--- verbatim output ---"
} > "${POSITIVE}"
shasum -a 256 -c "${MANIFEST}" >> "${POSITIVE}" 2>&1
positive_status=$?
echo "EXIT=${positive_status}" >> "${POSITIVE}"

# ---------------------------------------------------------------------------
# NEGATIVE CONTROL — mutate a COPY of a covered artifact, verify the copy.
# ---------------------------------------------------------------------------
COVERED="apps/vscode/src/sdk/task-work-ledger/contracts.ts"
WORK="$(mktemp -d)"
trap 'rm -rf "${WORK}"' EXIT

mkdir -p "${WORK}/$(dirname "${COVERED}")"
cp "${ROOT}/${COVERED}" "${WORK}/${COVERED}"
# The manifest entry for the UNMODIFIED artifact, re-pointed at the copy.
grep "  ${COVERED}\$" "${MANIFEST}" > "${WORK}/SHA256SUMS.pristine"

# (a) the PRISTINE copy must verify — this is the control on the control.
PRISTINE_LOG="$( cd "${WORK}" && shasum -a 256 -c SHA256SUMS.pristine 2>&1 )"
pristine_status=$?

# (b) now change the covered bytes and run the SAME verification.
printf '\n// one-byte-ish tamper introduced by the negative control\n' >> "${WORK}/${COVERED}"
TAMPERED_LOG="$( cd "${WORK}" && shasum -a 256 -c SHA256SUMS.pristine 2>&1 )"
tampered_status=$?

{
	echo "# NEGATIVE CONTROL — a changed covered artifact MUST fail verification"
	echo "# artifact: ${COVERED}"
	echo "# 1. the manifest entry is recorded for the PRISTINE bytes:"
	sed 's/^/#    /' "${WORK}/SHA256SUMS.pristine"
	echo "# 2. verification against the PRISTINE copy (control on the control):"
	echo "${PRISTINE_LOG}" | sed 's/^/#    /'
	echo "#    EXIT=${pristine_status}"
	echo "# 3. one line appended to the copy, then the SAME verification:"
	echo "${TAMPERED_LOG}" | sed 's/^/#    /'
	echo "#    EXIT=${tampered_status}"
	echo "# 4. the real tree is unaffected and still verifies:"
	shasum -a 256 -c "${MANIFEST}" > /dev/null 2>&1
	echo "#    EXIT=$?"
	echo "NEGATIVE_CONTROL_STATUS=${tampered_status}"
	echo "PRISTINE_CONTROL_STATUS=${pristine_status}"
} > "${NEGATIVE}"

negative_status="${tampered_status}"
pristine_control_status="${pristine_status}"

echo "POSITIVE_EXIT=${positive_status} PRISTINE_COPY_EXIT=${pristine_control_status} NEGATIVE_TAMPER_EXIT=${negative_status}"

if [ "${positive_status}" -ne 0 ]; then
	echo "evidence verification FAILED" >&2
	exit 1
fi
if [ "${pristine_control_status}" -ne 0 ]; then
	echo "negative control is malformed: the pristine copy did not verify" >&2
	exit 1
fi
if [ "${negative_status}" -eq 0 ]; then
	echo "negative control did NOT fail — verification is vacuous" >&2
	exit 1
fi
exit 0
