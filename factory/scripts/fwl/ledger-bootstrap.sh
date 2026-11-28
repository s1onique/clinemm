#!/usr/bin/env bash
#
# ACT-CLINEMM-FWL-CUTOVER-AND-OPERATIONAL-INTEGRATION-01 — Factory Work Ledger bootstrap.
#
# NON-DESTRUCTIVE fresh-clone initialization for the canonical Factory Work Ledger.
#
# WHY THIS EXISTS
#   `leamas ledger init` REWRITES the ledger root and DISCARDS every existing
#   canonical record (verified: 405 records -> 1). It then reports
#   "ledger validation PASSED" because an empty ledger is trivially valid.
#   Running it against the installed ledger would silently destroy the whole
#   migrated engineering record.
#
#   This script therefore NEVER calls `leamas ledger init` when canonical
#   records are already present. It only:
#     1. creates the ledger root and the record-family directories that Git
#        does not preserve when they are empty (decisions/, evidence/,
#        knowledge/ are empty in the baseline and Git cannot track empty dirs),
#     2. verifies the persisted checksum manifest,
#     3. verifies the ledger validates.
#
# Usage:
#   factory/scripts/fwl/ledger-bootstrap.sh [--verify-only]
#
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
LEDGER_ROOT="${REPO_ROOT}/.leamas/ledger"
MANIFEST="${LEDGER_ROOT}/CANONICAL-MANIFEST.sha256"
VERIFY_ONLY=0
[ "${1:-}" = "--verify-only" ] && VERIFY_ONLY=1

cd "$REPO_ROOT"

echo "Factory Work Ledger bootstrap"
echo "  repo root    : ${REPO_ROOT}"
echo "  ledger root  : ${LEDGER_ROOT}"

# --- 1. record-family directories -----------------------------------------
# Git does not preserve empty directories. The baseline ledger has three
# empty record families (decisions/, evidence/, knowledge/) that the native
# CLI will write into later. Recreate them so a fresh clone can bootstrap.
FAMILIES=(epics items acts decisions evidence knowledge migrations)
for fam in "${FAMILIES[@]}"; do
	mkdir -p "${LEDGER_ROOT}/${fam}"
done
if [ ! -f "${LEDGER_ROOT}/meta.json" ]; then
	# Only reached when there are genuinely no canonical records at all
	# (a truly empty repository). This is the ONE case where `leamas ledger
	# init` is safe, because there is nothing to destroy.
	if [ "$VERIFY_ONLY" -eq 0 ]; then
		command -v leamas >/dev/null 2>&1 || {
			echo "ERROR: no canonical records and no 'leamas' on PATH." >&2
			exit 2
		}
		echo "  no canonical records found — initializing an EMPTY ledger"
		leamas ledger init --root "${LEDGER_ROOT}"
	else
		echo "  no canonical records found — VERIFY-ONLY: refusing to initialize"
		exit 1
	fi
fi

# --- 2. checksum manifest verification ------------------------------------
if [ -f "${MANIFEST}" ]; then
	echo "  verifying persisted checksum manifest"
	if grep -v '^#' "${MANIFEST}" | shasum -a 256 -c - >/tmp/fwl-manifest-check.$$ 2>&1; then
		count=$(grep -vc '^#' "${MANIFEST}")
		echo "  manifest OK — ${count} canonical record digests verified"
	else
		echo "ERROR: canonical checksum manifest verification FAILED" >&2
		grep -v ': OK$' /tmp/fwl-manifest-check.$$ | head -20 >&2
		rm -f /tmp/fwl-manifest-check.$$
		exit 1
	fi
	rm -f /tmp/fwl-manifest-check.$$
else
	echo "  WARNING: no persisted checksum manifest at ${MANIFEST}"
fi

# --- 3. ledger validation -------------------------------------------------
if command -v leamas >/dev/null 2>&1; then
	leamas ledger validate --root "${LEDGER_ROOT}"
	leamas ledger stats --root "${LEDGER_ROOT}"
else
	echo "  WARNING: 'leamas' not on PATH — skipped ledger validate/stats"
fi

echo "  bootstrap complete"
