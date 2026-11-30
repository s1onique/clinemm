#!/usr/bin/env bash
# Build SHA256SUMS for
# ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01-AMENDMENT-01.
#
# CORRECTIONS ENFORCED HERE:
#   1. the manifest NEVER lists itself (a manifest cannot cover its own bytes);
#   2. source-file digests and execution evidence are SEPARATE sections;
#   3. every listed path is verified to exist before it is hashed.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
ACT_REL="factory/acts/ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01-AMENDMENT-01"
ACT="${ROOT}/${ACT_REL}"
MANIFEST="${ACT}/SHA256SUMS"
cd "${ROOT}"

SUBJECT_PATHS=(
	apps/vscode/src/sdk/task-work-ledger/contracts.ts
	apps/vscode/src/sdk/task-work-ledger/session-host.ts
	apps/vscode/src/sdk/task-work-ledger/snapshot-store.ts
	apps/vscode/src/sdk/cline-session-factory.ts
	apps/vscode/src/sdk/sdk-compaction.ts
	apps/vscode/elm/task-work-ledger/src/Main.elm
	apps/vscode/elm/task-work-ledger/src/Domain.elm
	apps/vscode/elm/task-work-ledger/src/Transition.elm
	apps/vscode/elm/task-work-ledger/src/Codec.elm
	apps/vscode/elm/task-work-ledger/elm.json
	apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js
	apps/vscode/elm/task-work-ledger/tests/TaskWorkLedgerTest.elm
	apps/vscode/src/sdk/__tests__/task-work-ledger.snapshot-authority.test.ts
	apps/vscode/src/sdk/__tests__/twl-production-lifecycle.final-closure01.c24-c-bridge.test.ts
	apps/vscode/src/sdk/__tests__/twl-connected-lifecycle.amendment01.c24-c-bridge.test.ts
	apps/vscode/vitest.config.ts
	apps/vscode/vitest.config.c2-4-c-bridge.ts
	apps/vscode/tsconfig.json
	apps/vscode/tsconfig.c2-4-c-bridge.json
	apps/vscode/baselines/c2-4-c-bridge-ts-baseline.json
)

{
	echo "# ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01-AMENDMENT-01 — SHA256 EVIDENCE MANIFEST"
	echo "#"
	echo "# This file does NOT list itself: a manifest cannot cover its own bytes."
	echo "# Verify from the repository root with:"
	echo "#   shasum -a 256 -c ${ACT_REL}/SHA256SUMS"
	echo "#"
	echo "# SECTION 1 — SUBJECT: the source and configuration under test."
	echo "# These digests identify WHAT was tested. They are not evidence that a"
	echo "# test ran; the receipts in SECTION 2 carry that (output + exit status)."
	for path in "${SUBJECT_PATHS[@]}"; do
		if [ ! -f "${path}" ]; then
			echo "missing subject path: ${path}" >&2
			exit 1
		fi
		shasum -a 256 "${path}"
	done
	echo "#"
	echo "# SECTION 2 — EXECUTION EVIDENCE: process receipts, the subject snapshot"
	echo "# they were bound to, the gate-runner and the RED/GREEN runner."
	echo "#"
	echo "# NOT in this manifest, and deliberately so: the two verification"
	echo "# transcripts (RUN-RECEIPT-EVIDENCE-VERIFY.txt and"
	echo "# RUN-RECEIPT-EVIDENCE-NEGATIVE-CONTROL.txt). A transcript that reports on"
	echo "# THIS manifest cannot also be covered by it without a cycle; they are"
	echo "# covered by SHA256SUMS.EVIDENCE together with this file."
	for path in \
		"${ACT_REL}/SUBJECT.sha256" \
		"${ACT_REL}/REPORT.md" \
		"${ACT_REL}/run-gates.sh" \
		"${ACT_REL}/run-w4-redgreen.sh" \
		"${ACT_REL}/make-manifest.sh" \
		"${ACT_REL}/verify-evidence.sh" \
		${ACT_REL}/RUN-RECEIPT-*.txt; do
		if [ ! -f "${path}" ]; then
			echo "missing evidence path: ${path}" >&2
			exit 1
		fi
		case "$(basename "${path}")" in
			SHA256SUMS|SHA256SUMS.EVIDENCE)
				echo "refusing to hash the manifest itself: ${path}" >&2
				exit 1
				;;
			RUN-RECEIPT-EVIDENCE-VERIFY.txt|RUN-RECEIPT-EVIDENCE-NEGATIVE-CONTROL.txt)
				continue
				;;
		esac
		shasum -a 256 "${path}"
	done
} > "${MANIFEST}"

echo "wrote ${MANIFEST} ($(grep -c '^[0-9a-f]\{64\}  ' "${MANIFEST}") entries)"

# ---------------------------------------------------------------------------
# SHA256SUMS.EVIDENCE — covers the manifest above plus the verification
# transcripts and the tooling. Also does NOT list itself.
# ---------------------------------------------------------------------------
EVIDENCE_MANIFEST="${ACT}/SHA256SUMS.EVIDENCE"
{
	echo "# ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01-AMENDMENT-01 — EVIDENCE MANIFEST (outer)"
	echo "#"
	echo "# Covers SHA256SUMS (which covers the subject and receipts) and the two"
	echo "# verification transcripts that report on it, so there is no cycle:"
	echo "#   SHA256SUMS          -> subject + receipts      (not the transcripts)"
	echo "#   SHA256SUMS.EVIDENCE -> SHA256SUMS + transcripts (not itself)"
	echo "# Verify from the repository root with:"
	echo "#   shasum -a 256 -c ${ACT_REL}/SHA256SUMS.EVIDENCE"
	for path in \
		"${ACT_REL}/SHA256SUMS" \
		"${ACT_REL}/RUN-RECEIPT-EVIDENCE-VERIFY.txt" \
		"${ACT_REL}/RUN-RECEIPT-EVIDENCE-NEGATIVE-CONTROL.txt" \
		"${ACT_REL}/REPORT.md"; do
		if [ ! -f "${path}" ]; then
			echo "# (not yet generated: ${path} — re-run this script after verify-evidence.sh)" >&2
			continue
		fi
		shasum -a 256 "${path}"
	done
} > "${EVIDENCE_MANIFEST}"

echo "wrote ${EVIDENCE_MANIFEST} ($(grep -c '^[0-9a-f]\{64\}  ' "${EVIDENCE_MANIFEST}") entries)"
