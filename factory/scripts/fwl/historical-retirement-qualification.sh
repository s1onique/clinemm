#!/usr/bin/env bash
#
# ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 — historical retirement
# qualification.
#
# PURPOSE
#   Qualify the RETIREMENT of the historical working-tree documents from a
#   FRESH CHECKOUT that has the required Git history available, exactly as CI
#   provides it after the `fetch-depth: 0` correction.
#
#   The qualification executes:
#     1. the native ledger validation;
#     2. the safe bootstrap;
#     3. the generated projection drift check;
#     4. the historical recoverability gate;
#     5. the authority declaration consistency gate;
#     6. the CI contract unit tests;
#     7. the historical recoverability gate's own unit tests;
#     8. the verification that EXACTLY the authorized historical documents
#        were deleted and that no unrelated deletion happened.
#
#   The canonical repository is never modified: the qualification works in a
#   disposable checkout.
#
# Usage:
#   factory/scripts/fwl/historical-retirement-qualification.sh [--out-dir <dir>]
#
# Exit codes:
#   0  the qualification passed
#   1  a qualification assertion failed
#   2  environment failure (git or leamas unavailable)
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
if ! command -v leamas >/dev/null 2>&1; then
	echo "ERROR: 'leamas' is not on PATH — the qualified ledger executable is required." >&2
	exit 2
fi

WORK="$(mktemp -d "${TMPDIR:-/tmp}/fwl-retirement.XXXXXX")"
cleanup() { rm -rf "$WORK"; }
trap cleanup EXIT

if [ -z "$OUT_DIR" ]; then
	OUT_DIR="${WORK}/out"
fi
mkdir -p "$OUT_DIR"

FAILED=0
note_pass() { echo "  PASS: $*"; }
note_fail() { echo "  FAIL: $*" >&2; FAILED=1; }

DISP="${WORK}/checkout"
echo "historical retirement qualification"
echo "  source repo: ${REPO_ROOT}"
echo "  checkout   : ${DISP}"
echo

# --- 0. A fresh checkout with the required history --------------------------
git init --quiet "$DISP"
git -C "$DISP" remote add origin "file://${REPO_ROOT}"
git -C "$DISP" fetch --quiet --no-tags origin "+refs/heads/*:refs/remotes/origin/*"
git -C "$DISP" checkout --quiet "origin/$(git -C "$REPO_ROOT" rev-parse --abbrev-ref HEAD)"
SOURCE_HEAD="$(python3 -c "import json;print(json.load(open('${DISP}/.factory/migration/FWL-INSTALL/install-receipt.json'))['historical_source_head'])")"
if git -C "$DISP" cat-file -e "${SOURCE_HEAD}^{commit}"; then
	note_pass "the frozen historical source commit is available in the fresh checkout"
else
	note_fail "the frozen historical source commit is MISSING in the fresh checkout"
fi

# --- 1. The native ledger validation ----------------------------------------
if leamas ledger validate --root "${DISP}/.leamas/ledger" >"${OUT_DIR}/validate.log" 2>&1; then
	note_pass "native ledger validation succeeds"
else
	note_fail "native ledger validation FAILED"
	tail -20 "${OUT_DIR}/validate.log" >&2
fi

# --- 2. The safe bootstrap ----------------------------------------------------
if bash "${DISP}/factory/scripts/fwl/ledger-bootstrap.sh" >"${OUT_DIR}/bootstrap.log" 2>&1; then
	note_pass "the safe bootstrap succeeds"
else
	note_fail "the safe bootstrap FAILED"
	tail -20 "${OUT_DIR}/bootstrap.log" >&2
fi

# --- 3. The generated projection drift check ---------------------------------
if bash "${DISP}/factory/scripts/fwl/ledger-render-board.sh" --check >"${OUT_DIR}/render.log" 2>&1; then
	note_pass "the generated projection drift gate reports in-sync"
else
	note_fail "the generated projection drift gate reports drift"
	tail -20 "${OUT_DIR}/render.log" >&2
fi

# --- 4. The historical recoverability gate ------------------------------------
if python3 "${DISP}/scripts/check-fwl-historical-integrity.py" >"${OUT_DIR}/recoverability.log" 2>&1; then
	note_pass "the historical recoverability gate passes"
else
	note_fail "the historical recoverability gate FAILED"
	cat "${OUT_DIR}/recoverability.log" >&2
fi

# --- 5. The authority declaration consistency gate ----------------------------
if python3 "${DISP}/scripts/check-fwl-authority-consistency.py" >"${OUT_DIR}/consistency.log" 2>&1; then
	note_pass "the authority declaration consistency gate passes"
else
	note_fail "the authority declaration consistency gate FAILED"
	cat "${OUT_DIR}/consistency.log" >&2
fi

# --- 6. The CI contract unit tests -------------------------------------------
if python3 -m unittest discover -s "${DISP}/scripts/tests" -p 'test_quality_floor_workflow.py' >"${OUT_DIR}/ci-contract-tests.log" 2>&1; then
	note_pass "the CI contract unit tests pass"
else
	note_fail "the CI contract unit tests FAILED"
	tail -20 "${OUT_DIR}/ci-contract-tests.log" >&2
fi

# --- 7. The historical recoverability gate's own unit tests --------------------
if python3 -m unittest discover -s "${DISP}/scripts/tests" -p 'test_check_fwl_historical_integrity.py' >"${OUT_DIR}/recoverability-tests.log" 2>&1; then
	note_pass "the historical recoverability gate unit tests pass"
else
	note_fail "the historical recoverability gate unit tests FAILED"
	tail -20 "${OUT_DIR}/recoverability-tests.log" >&2
fi

# --- 8. Exactly the authorized deletions --------------------------------------
echo
echo "== step 8: exactly the authorized historical documents were deleted =="
SOURCE_TREE="$(git -C "$DISP" ls-tree -r --name-only "${SOURCE_HEAD}" -- .factory/epic-board.md .factory/epics | sort)"
RETIREMENT_COMMIT="$(git -C "$DISP" log --diff-filter=D --format=%H -1 -- .factory/epic-board.md)"
DELETED="$(git -C "$DISP" show --name-status --format= "$RETIREMENT_COMMIT" | awk '$1=="D"{print $2}' | sort)"
EXPECTED="${SOURCE_TREE}"
if [ "$DELETED" = "$EXPECTED" ]; then
	note_pass "exactly the ${SOURCE_TREE} historical documents were deleted"
else
	note_fail "the deleted set differs from the authorized historical inventory"
	diff <(printf '%s\n' "$EXPECTED") <(printf '%s\n' "$DELETED") >&2 || true
fi
UNRELATED="$(git -C "$DISP" show --name-status --format= "$RETIREMENT_COMMIT" | awk '$1=="D"{print $2}' | grep -v '^\.factory/epic' || true)"
if [ -z "$UNRELATED" ]; then
	note_pass "no unrelated deletion happened"
else
	note_fail "unrelated deletions: ${UNRELATED}"
fi

echo
echo "== qualification verdict =="
if [ "$FAILED" -eq 0 ]; then
	echo "  RESULT: PASS"
	exit 0
fi
echo "  RESULT: FAIL"
exit 1
