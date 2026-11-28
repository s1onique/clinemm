#!/usr/bin/env bash
#
# ACT-CLINEMM-FWL-OPERATIONAL-DOGFOOD-01 — B5 recording CLI witness.
#
# PURPOSE
#   The pending-recovery branch of `factory/scripts/fwl/ledger-bootstrap.sh`
#   used to invoke `leamas ledger recover` while *reporting* pending recovery
#   state. `recover` is a CANONICAL MUTATION operation: it rolls back or
#   restores the files of an interrupted transaction. A bootstrap that reports
#   pending state must not also mutate the ledger it is reporting on — least of
#   all in `--verify-only` mode, whose whole contract is "change nothing".
#
# THIS WITNESS
#   Installs a RECORDING WRAPPER around the `leamas` executable, so every
#   invocation the bootstrap makes is captured verbatim into a call log. It then
#   runs the bootstrap against a DISPOSABLE ledger that carries pending
#   recovery state, in BOTH modes:
#
#     * ordinary mode      (no --verify-only)
#     * verify-only mode   (--verify-only)
#
#   and asserts, for each run:
#
#     1. the bootstrap exited NONZERO (fails closed on pending recovery state);
#     2. the call log contains ZERO `recover` invocations;
#     3. the call log contains NO other canonical mutation operation
#        (init / import / import-original / import-interchange / migrate-board /
#         reconcile);
#     4. the pending recovery state on disk is byte-for-byte UNCHANGED
#        (preserved, not discarded, not initialized over);
#     5. no canonical record byte changed.
#
#   The call log is written next to the witness output so the recorded
#   invocations are auditable evidence, not just an assertion.
#
# SAFETY
#   This witness NEVER touches the installed ledger. It builds a disposable
#   copy under a temporary directory and destroys it on exit. The recording
#   wrapper is created inside that temporary directory too, and the installed
#   `leamas` binary is invoked through an absolute path so the wrapper cannot
#   recurse into itself.
#
# Usage:
#   factory/scripts/fwl/bootstrap-recover-witness.sh [--out-dir <dir>]
#
# Exit codes:
#   0  witness PASSED (zero recover invocations in both modes)
#   1  witness FAILED (a recover invocation, a canonical mutation, a missing
#      fail-closed exit, or a changed canonical byte was observed)
#   2  environment failure (qualified executable or bash harness unavailable)
#
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
BOOTSTRAP="${REPO_ROOT}/factory/scripts/fwl/ledger-bootstrap.sh"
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

REAL_LEAMAS="$(command -v leamas 2>/dev/null || true)"
if [ -z "$REAL_LEAMAS" ]; then
	echo "ERROR: 'leamas' is not on PATH — the qualified ledger executable is required." >&2
	exit 2
fi
if [ ! -x "$BOOTSTRAP" ]; then
	echo "ERROR: bootstrap script not found or not executable: ${BOOTSTRAP}" >&2
	exit 2
fi

WORK="$(mktemp -d "${TMPDIR:-/tmp}/fwl-recover-witness.XXXXXX")"
cleanup() { rm -rf "$WORK"; }
trap cleanup EXIT

if [ -z "$OUT_DIR" ]; then
	OUT_DIR="${WORK}/out"
fi
mkdir -p "$OUT_DIR"
CALL_LOG="${OUT_DIR}/leamas-call-log.txt"
: >"$CALL_LOG"

# --- recording wrapper ------------------------------------------------------
# The wrapper is the ONLY `leamas` on the witness PATH. It records each
# invocation as one line and then delegates to the real executable.
BIN_DIR="${WORK}/bin"
mkdir -p "$BIN_DIR"
cat >"${BIN_DIR}/leamas" <<WRAPPER
#!/usr/bin/env bash
# Recording wrapper: log the invocation, then delegate.
printf '%s\n' "\$*" >>"\${FWL_WITNESS_CALL_LOG}"
exec "${REAL_LEAMAS}" "\$@"
WRAPPER
chmod +x "${BIN_DIR}/leamas"

export FWL_WITNESS_CALL_LOG="${CALL_LOG}"

# --- disposable ledger with pending recovery state ---------------------------
# The bootstrap derives its REPO_ROOT from its own location on disk, so the
# script under test is placed at <DISP>/factory/scripts/fwl/ledger-bootstrap.sh
# and the disposable ledger at <DISP>/.leamas/ledger. That makes the bootstrap's
# derived repo root the disposable root, and the installed ledger is never
# reachable from it.
DISP="${WORK}/disp"
mkdir -p "${DISP}/.leamas/ledger/journal" "${DISP}/factory/scripts/fwl"
cp "${BOOTSTRAP}" "${DISP}/factory/scripts/fwl/ledger-bootstrap.sh"
chmod +x "${DISP}/factory/scripts/fwl/ledger-bootstrap.sh"
# The bootstrap gates on required metadata BEFORE it reaches the pending-recovery
# branch, so the disposable ledger carries a valid meta.json. Without it the run
# would stop at the metadata gate and the recovery branch would never be
# exercised — a witness that silently proves nothing.
printf '{\n  "schema_version": 1\n}\n' >"${DISP}/.leamas/ledger/meta.json"
# A pending transaction journal entry: the state the bootstrap must REPORT and
# PRESERVE, never resolve.
PENDING_FILE="${DISP}/.leamas/ledger/journal/pending-tx.json"
printf '{"tx_id":"witness-pending","step":"write","state":"pending"}\n' >"$PENDING_FILE"
PENDING_SHA_BEFORE="$(shasum -a 256 "$PENDING_FILE" | awk '{print $1}')"

# A canonical record whose bytes must not change.
mkdir -p "${DISP}/.leamas/ledger/items"
CANONICAL_FILE="${DISP}/.leamas/ledger/items/WITNESS__ITEM.json"
printf '{"id":"WITNESS/ITEM","title":"witness record","revision":1}\n' >"$CANONICAL_FILE"
CANONICAL_SHA_BEFORE="$(shasum -a 256 "$CANONICAL_FILE" | awk '{print $1}')"

# --- run both modes ---------------------------------------------------------
run_mode() {
	local label="$1"
	shift
	local log="${OUT_DIR}/bootstrap-${label}.log"
	local exit_code=0
	(
		cd "$DISP"
		PATH="${BIN_DIR}:${PATH}" \
			FWL_WITNESS_CALL_LOG="${CALL_LOG}" \
			bash ./factory/scripts/fwl/ledger-bootstrap.sh "$@" >"$log" 2>&1
	) || exit_code=$?
	echo "$exit_code" >"${OUT_DIR}/bootstrap-${label}.exit"
	return 0
}

run_mode ordinary
run_mode verify-only --verify-only


# --- assertions -------------------------------------------------------------
FAILED=0
note_fail() {
	echo "FAIL: $*" >&2
	FAILED=1
}

RECOVER_CALLS="$(grep -cE '(^|[[:space:]])ledger[[:space:]]+recover([[:space:]]|$)' "$CALL_LOG" || true)"
MUTATION_CALLS="$(grep -cE '(^|[[:space:]])ledger[[:space:]]+(init|import|import-original|import-interchange|migrate-board|reconcile)([[:space:]]|$)' "$CALL_LOG" || true)"

echo "B5 recording CLI witness — pending recovery state"
echo "  real leamas    : ${REAL_LEAMAS}"
echo "  disposable root: ${DISP}"
echo "  call log       : ${CALL_LOG}"
echo

for label in ordinary verify-only; do
	exit_code="$(cat "${OUT_DIR}/bootstrap-${label}.exit")"
	echo "  mode=${label} exit=${exit_code}"
	if [ "$exit_code" = "0" ]; then
		note_fail "mode=${label}: bootstrap exited 0; it must fail closed on pending recovery state"
	fi
done

if [ "$RECOVER_CALLS" -ne 0 ]; then
	note_fail "the bootstrap invoked 'leamas ledger recover' ${RECOVER_CALLS} time(s); it must invoke it ZERO times"
	echo "  offending calls:"
	grep -E '(^|[[:space:]])ledger[[:space:]]+recover([[:space:]]|$)' "$CALL_LOG" | sed 's/^/    /' >&2
fi

if [ "$MUTATION_CALLS" -ne 0 ]; then
	note_fail "the bootstrap invoked a canonical mutation operation ${MUTATION_CALLS} time(s); it must invoke ZERO"
	echo "  offending calls:"
	grep -E '(^|[[:space:]])ledger[[:space:]]+(init|import|import-original|import-interchange|migrate-board|reconcile)([[:space:]]|$)' "$CALL_LOG" | sed 's/^/    /' >&2
fi

PENDING_SHA_AFTER="$(shasum -a 256 "$PENDING_FILE" | awk '{print $1}')"
if [ "$PENDING_SHA_BEFORE" != "$PENDING_SHA_AFTER" ]; then
	note_fail "the pending recovery state was modified (sha256 ${PENDING_SHA_BEFORE} -> ${PENDING_SHA_AFTER}); it must be preserved"
fi

CANONICAL_SHA_AFTER="$(shasum -a 256 "$CANONICAL_FILE" | awk '{print $1}')"
if [ "$CANONICAL_SHA_BEFORE" != "$CANONICAL_SHA_AFTER" ]; then
	note_fail "a canonical record byte changed (sha256 ${CANONICAL_SHA_BEFORE} -> ${CANONICAL_SHA_AFTER})"
fi

echo
echo "  recorded leamas invocations (${CALL_LOG}):"
if [ -s "$CALL_LOG" ]; then
	sed 's/^/    /' "$CALL_LOG"
else
	echo "    (none)"
fi
echo
echo "  recover invocations       : ${RECOVER_CALLS} (required: 0)"
echo "  canonical mutation calls  : ${MUTATION_CALLS} (required: 0)"
echo "  pending state sha256      : ${PENDING_SHA_AFTER} (preserved: ${PENDING_SHA_BEFORE})"
echo "  canonical record sha256   : ${CANONICAL_SHA_AFTER} (preserved: ${CANONICAL_SHA_BEFORE})"

if [ "$FAILED" -ne 0 ]; then
	echo
	echo "RESULT: FAIL"
	exit 1
fi
echo
echo "RESULT: PASS (zero recover invocations in ordinary and verify-only modes)"
exit 0
