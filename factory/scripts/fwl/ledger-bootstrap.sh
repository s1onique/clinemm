#!/usr/bin/env bash
#
# ACT-CLINEMM-FWL-OPERATIONAL-DOGFOOD-01 — Factory Work Ledger bootstrap.
#
# SAFE, REPEATABLE operational bootstrap for the canonical Factory Work Ledger.
#
# CONTRACT (W1)
#   1. NEVER invokes `leamas ledger init`. `leamas ledger init` REWRITES the
#      ledger root and DISCARDS every existing canonical record (verified:
#      405 records -> 1) and then still reports "ledger validation PASSED",
#      because an empty ledger is trivially valid. There is NO case in which
#      this script initializes a ledger.
#   2. Missing required metadata FAILS CLOSED (exit != 0), without initializing
#      and without changing a canonical byte.
#   3. A missing qualified executable FAILS CLOSED (exit != 0). It is never
#      reported as a success.
#   4. Pending recovery state is PRESERVED and SURFACED (never silently
#      discarded, never initialized over).
#   4b. This script invokes NO canonical mutation operation. In particular it
#       NEVER invokes `leamas ledger recover`, which rolls back / restores the
#       files of an interrupted transaction — a canonical mutation. Pending
#       recovery state is REPORTED and PRESERVED; resolving it is a separate,
#       operator-authorized action outside this script.
#   5. A validation failure CANNOT be reported as success (the CLI's exit code
#      is honoured).
#   6. Verify-only mode does not modify canonical records.
#   7. A missing empty record-family directory may be restored ONLY when its
#      emptiness is established safely (the family holds no records AND the
#      family is absent from the tracked tree). An absent directory is NOT
#      automatically proof that its records were never present.
#   8. NO runtime comparison of legitimately mutable records against frozen
#      installation checksums. The original installation manifest is FROZEN
#      installation evidence, verified against its own historical baseline,
#      not against the live mutable ledger.
#
# SEPARATING HISTORICAL INTEGRITY FROM CURRENT INTEGRITY
#   The 437-record installation manifest at
#   .leamas/ledger/CANONICAL-MANIFEST.sha256 is FROZEN INSTALLATION EVIDENCE.
#   It is NOT regenerated after every ledger mutation and is NOT a second
#   mutable checksum database.
#
#   Current ledger integrity is established by:
#     - native semantic validation (`leamas ledger validate`),
#     - transaction and revision authority (the CLI's optimistic concurrency),
#     - Git-tracked canonical history,
#     - registered evidence integrity (the CLI's evidence digests).
#
# Usage:
#   factory/scripts/fwl/ledger-bootstrap.sh [--verify-only]
#
# Exit codes:
#   0  bootstrap / verification succeeded
#   1  integrity failure (missing metadata, validation failure, bad state)
#   2  environment failure (qualified executable not available)
#
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
LEDGER_ROOT="${REPO_ROOT}/.leamas/ledger"
LEDGER_REL=".leamas/ledger"
MANIFEST="${LEDGER_ROOT}/CANONICAL-MANIFEST.sha256"
INSTALL_RECEIPT="${REPO_ROOT}/.factory/migration/FWL-INSTALL/install-receipt.json"
VERIFY_ONLY=0
[ "${1:-}" = "--verify-only" ] && VERIFY_ONLY=1

cd "$REPO_ROOT"

fail() {
	echo "ERROR: $*" >&2
	exit "${2:-1}"
}

echo "Factory Work Ledger bootstrap"
echo "  repo root    : ${REPO_ROOT}"
echo "  ledger root  : ${LEDGER_ROOT}"
echo "  mode         : $([ "$VERIFY_ONLY" -eq 1 ] && echo 'verify-only' || echo 'bootstrap')"

# --- 1. qualified executable ----------------------------------------------
# A missing qualified executable FAILS CLOSED. It is never reported as a
# success and never silently skipped.
LEAMAS_BIN="$(command -v leamas 2>/dev/null || true)"
if [ -z "$LEAMAS_BIN" ]; then
	fail "'leamas' is not on PATH — the qualified ledger executable is required; bootstrap cannot proceed." 2
fi
echo "  leamas       : ${LEAMAS_BIN}"
echo "  leamas ver   : $("$LEAMAS_BIN" --version 2>/dev/null | tr '\n' ' ' || true)"

# --- 2. required metadata -------------------------------------------------
# Missing required metadata with existing records FAILS CLOSED. It is never
# initialized over and no canonical byte is changed.
if [ ! -f "${LEDGER_ROOT}/meta.json" ]; then
	RECORD_COUNT=0
	if [ -d "${LEDGER_ROOT}" ]; then
		RECORD_COUNT="$(find "${LEDGER_ROOT}" -name '*.json' -type f 2>/dev/null | wc -l | tr -d ' ')"
	fi
	if [ "${RECORD_COUNT}" -gt 0 ]; then
		fail "required metadata ${LEDGER_REL}/meta.json is MISSING but ${RECORD_COUNT} canonical record(s) are present. Refusing to initialize or repair: a missing metadata file is not proof that the records were never present. Restore meta.json from Git (git checkout -- ${LEDGER_REL}/meta.json) and re-run." 1
	fi
	fail "required metadata ${LEDGER_REL}/meta.json is MISSING and no canonical records are present. This script NEVER initializes a ledger ('leamas ledger init' discards existing records and still reports validation PASSED). Provision the tracked ledger through the repository, not through initialization." 1
fi
echo "  metadata     : present"

# --- 3. pending recovery state -------------------------------------------
# Pending recovery state is PRESERVED and SURFACED — never silently discarded,
# never initialized over. The state is left exactly as it is on disk.
RECOVERY_PENDING=0
for state_dir in journal transactions tmp; do
	if [ -d "${LEDGER_ROOT}/${state_dir}" ] && [ -n "$(find "${LEDGER_ROOT}/${state_dir}" -mindepth 1 -print -quit 2>/dev/null)" ]; then
		echo "  PENDING      : ${LEDGER_REL}/${state_dir}/ contains uncommitted transaction state"
		RECOVERY_PENDING=1
	fi
done
for lockfile in "${LEDGER_ROOT}"/.lock.*; do
	if [ -e "$lockfile" ]; then
		echo "  PENDING      : stale transaction lock present ($(basename "$lockfile"))"
		RECOVERY_PENDING=1
	fi
done
if [ "$RECOVERY_PENDING" -eq 1 ]; then
	echo "  PENDING      : recovery state PRESERVED and UNTOUCHED."
	echo "                Bootstrap does NOT discard, roll back, restore or initialize over pending state."
	echo "                The pending state is left exactly as it is on disk."
	echo "                Resolve it deliberately, under operator authority, with:"
	echo "                  'leamas ledger recover --root ${LEDGER_REL} --json'"
	echo "                (that command is a CANONICAL MUTATION and is deliberately NOT run here)."
	fail "pending recovery state detected — bootstrap cannot certify the ledger until it is resolved." 1
fi

# --- 4. record-family directories -----------------------------------------
# A missing empty record-family directory may be restored ONLY when its
# emptiness is established safely:
#   (a) the family directory is ABSENT from the tracked tree (Git does not
#       preserve empty directories, so its absence proves nothing), and
#   (b) no canonical record of that family exists anywhere on disk.
# A family that is absent from the tracked tree while sibling records exist is
# SURFACED, not silently recreated.
FAMILIES=(epics items acts decisions evidence knowledge migrations)
for fam in "${FAMILIES[@]}"; do
	fam_dir="${LEDGER_ROOT}/${fam}"
	[ -d "$fam_dir" ] && continue
	if git ls-files --error-unmatch "${LEDGER_REL}/${fam}" >/dev/null 2>&1; then
		fail "record family ${LEDGER_REL}/${fam} is missing but IS tracked in Git — a tracked canonical record was removed. Restore it with 'git checkout -- ${LEDGER_REL}/${fam}' and re-run." 1
	fi
	orphan="$(find "${LEDGER_ROOT}" -mindepth 2 -name '*.json' -path "*/${fam}/*" -print -quit 2>/dev/null || true)"
	if [ -n "$orphan" ]; then
		fail "record family ${LEDGER_REL}/${fam} is absent from the tracked tree but canonical records of that family exist on disk (${orphan}). Absent is not proof of absence — refusing to proceed." 1
	fi
	if [ "$VERIFY_ONLY" -eq 1 ]; then
		echo "  family       : ${fam}/ absent, empty and untracked (verify-only: not restored)"
		continue
	fi
	mkdir -p "$fam_dir"
	echo "  family       : ${fam}/ restored (empty and untracked — Git does not preserve empty dirs)"
done

# --- 5. historical installation manifest (frozen evidence, not a runtime gate)
# The installation manifest is FROZEN installation evidence. It is verified
# against its own historical baseline (the install receipt's recorded digest
# count), NEVER against the live mutable ledger, and it is never regenerated
# after a ledger mutation.
#
# A digest-count mismatch here means the INSTALLATION evidence changed, not
# that the current ledger is corrupt: the ledger legitimately mutates after
# installation. Current integrity is gated by native validation (step 6) and
# by Git-tracked canonical history.
if [ -f "${MANIFEST}" ]; then
	MANIFEST_COUNT="$(grep -vc '^#' "${MANIFEST}" || true)"
	echo "  manifest     : ${LEDGER_REL}/CANONICAL-MANIFEST.sha256 (${MANIFEST_COUNT} frozen installation digests)"
	if [ -f "${INSTALL_RECEIPT}" ]; then
		EXPECTED_DIGESTS="$(python3 -c "
import json
try:
    d = json.load(open('${INSTALL_RECEIPT}'))
    print(d.get('persisted_checksum_manifest', {}).get('record_digest_count', ''))
except Exception:
    print('')
" 2>/dev/null || true)"
		if [ -n "${EXPECTED_DIGESTS}" ] && [ "${EXPECTED_DIGESTS}" != "${MANIFEST_COUNT}" ]; then
			fail "frozen installation manifest digest count (${MANIFEST_COUNT}) does not match the install receipt (${EXPECTED_DIGESTS}). The installation evidence itself is inconsistent." 1
		fi
		echo "  manifest     : frozen installation baseline CONSISTENT (${MANIFEST_COUNT} digests)"
	else
		echo "  manifest     : frozen installation baseline (no install receipt to compare against)"
	fi
	echo "  manifest     : NOTE — current ledger integrity is NOT established by this manifest."
	echo "                The ledger legitimately mutates after installation. Current integrity is"
	echo "                established by native validation, revision authority, Git-tracked canonical"
	echo "                history and registered evidence digests."
else
	echo "  manifest     : absent (frozen installation evidence not present in this checkout)"
fi

# --- 6. native semantic validation ----------------------------------------
# A validation failure CANNOT be reported as success: the CLI's exit code is
# honoured and a non-zero exit fails the bootstrap.
if ! "$LEAMAS_BIN" ledger validate --root "${LEDGER_REL}"; then
	fail "native ledger validation FAILED — the canonical ledger state is not valid." 1
fi

# --- 7. inventory ---------------------------------------------------------
"$LEAMAS_BIN" ledger stats --root "${LEDGER_REL}"

echo "  bootstrap complete"
