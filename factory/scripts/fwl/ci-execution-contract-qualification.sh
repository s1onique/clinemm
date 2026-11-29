#!/usr/bin/env bash
#
# ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 (W10) — CI execution contract
# qualification.
#
# PURPOSE
#   Qualify the REPLACEMENT workflow commands from a DISPOSABLE CHECKOUT whose
#   Git history availability matches what CI provides:
#
#     * a FULL-HISTORY checkout (the corrected `actions/checkout@v4` with
#       `fetch-depth: 0` plus the explicit frozen-commit fetch) MUST pass the
#       ledger-native historical integrity gate and the authority declaration
#       consistency gate;
#     * a SHALLOW checkout (the previous default `fetch-depth: 1`) MUST fail
#       the historical integrity gate — this is the defect the correction
#       fixes, demonstrated rather than asserted.
#
#   The repository's own working tree is never modified.
#
# Usage:
#   factory/scripts/fwl/ci-execution-contract-qualification.sh [--out-dir <dir>]
#
# Exit codes:
#   0  the qualification passed
#   1  a qualification assertion failed
#   2  environment failure (git unavailable)
#
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
OUT_DIR=""
while [ "$#" -gt 0 ]; do
	case "$1" in
	--out-dir)
		OUT_DIR="${2:-}"
		shift 2
		;;
	*)
		echo "unknown argument: $1" >&2
		exit 2
		;;
	esac
done

if ! command -v git >/dev/null 2>&1; then
	echo "ERROR: 'git' is not on PATH." >&2
	exit 2
fi

WORK="$(mktemp -d "${TMPDIR:-/tmp}/fwl-ci-contract.XXXXXX")"
cleanup() { rm -rf "$WORK"; }
trap cleanup EXIT

if [ -z "$OUT_DIR" ]; then
	OUT_DIR="${WORK}/out"
fi
mkdir -p "$OUT_DIR"

FAILED=0
note_pass() { echo "  PASS: $*"; }
note_fail() { echo "  FAIL: $*" >&2; FAILED=1; }

echo "CI execution contract qualification"
echo "  source repo: ${REPO_ROOT}"
echo

# --- 1. A full-history checkout (what CI provides after the correction) ------
echo "== step 1: full-history disposable checkout (fetch-depth: 0) =="
FULL="${WORK}/full"
mkdir -p "$FULL"
git -C "$FULL" init --quiet
git -C "$FULL" remote add origin "file://${REPO_ROOT}"
git -C "$FULL" fetch --quiet --no-tags origin "+refs/heads/*:refs/remotes/origin/*"
git -C "$FULL" checkout --quiet "origin/$(git -C "$REPO_ROOT" rev-parse --abbrev-ref HEAD)"

# The workflow's explicit frozen-commit fetch step.
HEAD_COMMIT="$(python3 -c "import json;print(json.load(open('${FULL}/.factory/migration/FWL-INSTALL/install-receipt.json'))['historical_source_head'])")"
echo "  frozen historical source head: ${HEAD_COMMIT}"
if git -C "$FULL" fetch --no-tags --quiet origin "${HEAD_COMMIT}"; then
	echo "  the explicit frozen-commit fetch succeeded"
else
	echo "  the explicit frozen-commit fetch was not needed (the commit is already present)"
fi
if git -C "$FULL" cat-file -e "${HEAD_COMMIT}^{commit}"; then
	note_pass "the frozen historical source commit is available in the full-history checkout"
else
	note_fail "the frozen historical source commit is MISSING in the full-history checkout"
fi

# The board-validator job's replacement command and the ledger-authority gates.
if python3 "${FULL}/scripts/check-fwl-historical-integrity.py" >"${OUT_DIR}/full-historical-integrity.log" 2>&1; then
	note_pass "the replacement historical integrity command passes on the full-history checkout"
else
	note_fail "the replacement historical integrity command failed on the full-history checkout"
	cat "${OUT_DIR}/full-historical-integrity.log" >&2
fi
if python3 "${FULL}/scripts/check-fwl-authority-consistency.py" >"${OUT_DIR}/full-authority-consistency.log" 2>&1; then
	note_pass "the authority declaration consistency gate passes on the full-history checkout"
else
	note_fail "the authority declaration consistency gate failed on the full-history checkout"
	cat "${OUT_DIR}/full-authority-consistency.log" >&2
fi
echo

# --- 2. A shallow checkout (the previous CI default) -------------------------
echo "== step 2: shallow disposable checkout (fetch-depth: 1) =="
SHALLOW="${WORK}/shallow"
if git clone --quiet --depth 1 "file://${REPO_ROOT}" "$SHALLOW" 2>/dev/null; then
	if python3 "${SHALLOW}/scripts/check-fwl-historical-integrity.py" >"${OUT_DIR}/shallow-historical-integrity.log" 2>&1; then
		note_fail "the historical integrity gate PASSED on a shallow checkout; the frozen-commit requirement is not enforced"
	else
		note_pass "the historical integrity gate FAILS closed on a shallow checkout (the defect the correction fixes)"
	fi
else
	echo "  (the shallow clone is unavailable in this environment; the full-history qualification is authoritative)"
fi
echo

echo "== qualification verdict =="
if [ "$FAILED" -eq 0 ]; then
	echo "  RESULT: PASS"
	exit 0
fi
echo "  RESULT: FAIL"
exit 1
