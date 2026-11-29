#!/usr/bin/env bash
#
# ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 — disposable authority-transition
# witness.
#
# PURPOSE
#   Execute the ACTUAL proposed authority transition — including the real
#   enforcement surfaces — in a DISPOSABLE checkout, then execute the ACTUAL
#   suspension procedure against it, and verify that:
#
#     1. the transition is executed and the enforcement surfaces agree;
#     2. a legitimate POST-ACTIVATION decision, evidence association and
#        checkpoint are persisted through the native CLI;
#     3. the suspension procedure runs and suspends the authority;
#     4. the canonical engineering records and artifacts are PRESERVED;
#     5. the CORRECTED bootstrap safety contract SURVIVES the suspension;
#     6. the existing B5 recording witness PASSES against the restored
#        bootstrap;
#     7. there are ZERO `recover` invocations and the pending-state bytes are
#        unchanged;
#     8. NO second mutable authority is enabled;
#     9. the CI / enforcement state is consistent with the resulting
#        authority mode.
#
# SAFETY
#   The witness NEVER touches the canonical repository's ledger, evidence or
#   authority declaration. It clones the checkout into a disposable
#   directory, works exclusively there, and disposes of it on exit. The
#   installed `leamas` binary is invoked through its absolute path.
#
# Usage:
#   factory/scripts/fwl/authority-suspend-witness.sh [--out-dir <dir>]
#
# Exit codes:
#   0  witness PASSED
#   1  witness FAILED (an assertion was violated)
#   2  environment failure (qualified executable or git unavailable)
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

REAL_LEAMAS="$(command -v leamas 2>/dev/null || true)"
if [ -z "$REAL_LEAMAS" ]; then
	echo "ERROR: 'leamas' is not on PATH — the qualified ledger executable is required." >&2
	exit 2
fi
if ! command -v git >/dev/null 2>&1; then
	echo "ERROR: 'git' is not on PATH." >&2
	exit 2
fi

WORK="$(mktemp -d "${TMPDIR:-/tmp}/fwl-authority-witness.XXXXXX")"
cleanup() { rm -rf "$WORK"; }
trap cleanup EXIT

if [ -z "$OUT_DIR" ]; then
	OUT_DIR="${WORK}/out"
fi
mkdir -p "$OUT_DIR"

FAILED=0
note_fail() {
	echo "FAIL: $*" >&2
	FAILED=1
}
note_pass() {
	echo "  PASS: $*"
}

DISP="${WORK}/checkout"
echo "authority-transition witness"
echo "  real leamas    : ${REAL_LEAMAS}"
echo "  real leamas ver: $("${REAL_LEAMAS}" --version 2>&1 | tr '\n' ' ')"
echo "  disposable root: ${DISP}"
echo "  source repo    : ${REPO_ROOT}"
echo

# --- 0. Build the disposable checkout --------------------------------------
git clone --quiet --no-hardlinks "$REPO_ROOT" "$DISP" 2>/dev/null
git -C "$DISP" config user.email "witness@cline.local"
git -C "$DISP" config user.name "FWL Authority Witness"
git -C "$DISP" checkout --quiet "$(git -C "$REPO_ROOT" rev-parse HEAD)"

if [ ! -d "${DISP}/.leamas/ledger" ]; then
	echo "ERROR: the disposable checkout has no .leamas/ledger." >&2
	exit 2
fi
echo "  disposable ledger: ${DISP}/.leamas/ledger"

SUSPEND="${DISP}/factory/scripts/fwl/authority-suspend.sh"
BOOTSTRAP="${DISP}/factory/scripts/fwl/ledger-bootstrap.sh"
B5_WITNESS="${DISP}/factory/scripts/fwl/bootstrap-recover-witness.sh"
if [ ! -f "$SUSPEND" ]; then
	echo "ERROR: the disposable checkout has no authority-suspend.sh." >&2
	exit 2
fi


# --- 1. Execute the ACTUAL proposed authority transition --------------------
#
# The transition is executed on the REAL enforcement surfaces, using the same
# mechanism the activation uses: the authority declaration in AGENTS.md, the
# SKILL.md authority-mode table and cutover-status section, and the
# install-receipt.json authority_status.
echo "== step 1: execute the authority transition =="
python3 - "$DISP" <<'PYEOF'
import json
import re
import sys

root = sys.argv[1]

# AGENTS.md — the single repository-native authority declaration.
agents = f"{root}/AGENTS.md"
with open(agents, encoding="utf-8") as handle:
    text = handle.read()
text = re.sub(
    r"\*\*Authority mode: `[^`]+`\.\*\*",
    "**Authority mode: `LEDGER_AUTHORITATIVE`.**",
    text,
    count=1,
)
with open(agents, "w", encoding="utf-8") as handle:
    handle.write(text)

# SKILL.md — the authority-mode table and the cutover-status declaration.
skill = f"{root}/.agents/skills/factory-work-ledger/SKILL.md"
with open(skill, encoding="utf-8") as handle:
    text = handle.read()
text = re.sub(
    r"\*\*Authority mode: `[^`]+`\.\*\*",
    "**Authority mode: `LEDGER_AUTHORITATIVE`.**",
    text,
    count=1,
)
with open(skill, "w", encoding="utf-8") as handle:
    handle.write(text)

# install-receipt.json — the canonical_mutable_authority field.
receipt_path = f"{root}/.factory/migration/FWL-INSTALL/install-receipt.json"
with open(receipt_path, encoding="utf-8") as handle:
    receipt = json.load(handle)
receipt["authority_status"]["canonical_mutable_authority"] = (
    "LEDGER_AUTHORITATIVE — the canonical ledger is the sole mutable "
    "engineering-state authority; the legacy Markdown board is the frozen "
    "historical record."
)
with open(receipt_path, "w", encoding="utf-8") as handle:
    json.dump(receipt, handle, indent=2, ensure_ascii=False)
    handle.write("\n")
PYEOF

if grep -q 'LEDGER_AUTHORITATIVE' "${DISP}/AGENTS.md"; then
	note_pass "AGENTS.md declares LEDGER_AUTHORITATIVE"
else
	note_fail "AGENTS.md does not declare LEDGER_AUTHORITATIVE"
fi
if grep -q 'LEDGER_AUTHORITATIVE' "${DISP}/.agents/skills/factory-work-ledger/SKILL.md"; then
	note_pass "SKILL.md declares LEDGER_AUTHORITATIVE"
else
	note_fail "SKILL.md does not declare LEDGER_AUTHORITATIVE"
fi
if grep -q 'LEDGER_AUTHORITATIVE' "${DISP}/.factory/migration/FWL-INSTALL/install-receipt.json"; then
	note_pass "install-receipt.json declares LEDGER_AUTHORITATIVE"
else
	note_fail "install-receipt.json does not declare LEDGER_AUTHORITATIVE"
fi

# The enforcement surface must be committed so the suspension operates on a
# real activated state.
git -C "$DISP" add -A
git -C "$DISP" commit --quiet -m "witness: activate LEDGER_AUTHORITATIVE"
echo "  activation commit: $(git -C "$DISP" rev-parse --short HEAD)"
echo


# --- 2. Persist legitimate post-activation records --------------------------
#
# These are REAL native-CLI mutations, not fixtures. They are the records the
# suspension MUST preserve.
echo "== step 2: persist post-activation decision, evidence and checkpoint =="
ITEM="EPIC-CLINEMM-FACTORY-INFRASTRUCTURE/FWL-AUTHORITATIVE-CUTOVER-APPROVAL-V2"

REV="$("$REAL_LEAMAS" ledger show --root "${DISP}/.leamas/ledger" --json "$ITEM" 2>/dev/null |
	python3 -c 'import json,sys; print(json.load(sys.stdin).get("item",{}).get("revision",0))' 2>/dev/null || echo 0)"
if [ "$REV" = "0" ]; then
	echo "ERROR: could not read the revision of '${ITEM}'." >&2
	exit 1
fi
echo "  bound item revision before: ${REV}"

if "$REAL_LEAMAS" ledger decision add \
	--root "${DISP}/.leamas/ledger" \
	--id "FWL-W7A-WITNESS-POST-ACTIVATION-DECISION" \
	--item "$ITEM" \
	--title "Post-activation decision recorded by the authority-transition witness" \
	--rationale "Legitimate post-activation decision recorded through the native CLI in a disposable activated checkout, to prove that the suspension preserves post-activation decisions." \
	>"${OUT_DIR}/decision-add.log" 2>&1; then
	note_pass "post-activation decision recorded"
else
	note_fail "the post-activation decision could not be recorded"
	cat "${OUT_DIR}/decision-add.log" >&2
fi

if "$REAL_LEAMAS" ledger evidence add \
	--root "${DISP}/.leamas/ledger" \
	--id "FWL-W7A-WITNESS-POST-ACTIVATION-EVIDENCE" \
	--item "$ITEM" \
	--expect-revision "$REV" \
	--title "Post-activation evidence association recorded by the authority-transition witness" \
	--criterion "Rollback semantics verified without engineering-state loss." \
	--kind file \
	--class structural \
	--relative-path ".factory/migration/FWL-INSTALL/rollback.md" \
	>"${OUT_DIR}/evidence-add.log" 2>&1; then
	note_pass "post-activation evidence association recorded"
else
	note_fail "the post-activation evidence association could not be recorded"
	cat "${OUT_DIR}/evidence-add.log" >&2
fi

REV2="$("$REAL_LEAMAS" ledger show --root "${DISP}/.leamas/ledger" --json "$ITEM" 2>/dev/null |
	python3 -c 'import json,sys; print(json.load(sys.stdin).get("item",{}).get("revision",0))' 2>/dev/null || echo 0)"
if "$REAL_LEAMAS" ledger checkpoint \
	--root "${DISP}/.leamas/ledger" \
	--id "$ITEM" \
	--expect-revision "$REV2" \
	--lifecycle in_progress \
	--summary "Post-activation checkpoint recorded by the authority-transition witness." \
	>"${OUT_DIR}/checkpoint.log" 2>&1; then
	note_pass "post-activation checkpoint recorded"
else
	note_fail "the post-activation checkpoint could not be recorded"
	cat "${OUT_DIR}/checkpoint.log" >&2
fi

git -C "$DISP" add -A
git -C "$DISP" commit --quiet -m "witness: record post-activation canonical records"

# The identities that MUST survive the suspension.
DECISION_PATH="${DISP}/.leamas/ledger/decisions/FWL-W7A-WITNESS-POST-ACTIVATION-DECISION.json"
EVIDENCE_PATH="${DISP}/.leamas/ledger/evidence/FWL-W7A-WITNESS-POST-ACTIVATION-EVIDENCE.json"
LEDGER_FILE_COUNT_ACTIVATED="$(find "${DISP}/.leamas/ledger" -type f | wc -l | tr -d ' ')"
echo "  ledger files after activation records: ${LEDGER_FILE_COUNT_ACTIVATED}"
echo


# --- 3. Execute the ACTUAL suspension procedure -----------------------------
echo "== step 3: execute the actual suspension procedure =="
if bash "$SUSPEND" >"${OUT_DIR}/suspend.log" 2>&1; then
	note_pass "the actual suspension procedure completed"
else
	note_fail "the actual suspension procedure failed"
	cat "${OUT_DIR}/suspend.log" >&2
fi
sed 's/^/    /' "${OUT_DIR}/suspend.log"
echo

# --- 4. Verify the canonical engineering records are preserved ---------------
echo "== step 4: verify canonical records and artifacts are preserved =="
if [ -f "$DECISION_PATH" ]; then
	note_pass "the post-activation decision record survived"
else
	note_fail "the post-activation decision record was LOST"
fi
if [ -f "$EVIDENCE_PATH" ]; then
	note_pass "the post-activation evidence association survived"
else
	note_fail "the post-activation evidence association was LOST"
fi
LEDGER_FILE_COUNT_SUSPENDED="$(find "${DISP}/.leamas/ledger" -type f | wc -l | tr -d ' ')"
if [ "$LEDGER_FILE_COUNT_ACTIVATED" = "$LEDGER_FILE_COUNT_SUSPENDED" ]; then
	note_pass "the canonical ledger file count is unchanged (${LEDGER_FILE_COUNT_SUSPENDED})"
else
	note_fail "the canonical ledger file count changed (${LEDGER_FILE_COUNT_ACTIVATED} -> ${LEDGER_FILE_COUNT_SUSPENDED})"
fi
if "$REAL_LEAMAS" ledger validate --root "${DISP}/.leamas/ledger" >"${OUT_DIR}/validate-after.log" 2>&1; then
	note_pass "the canonical ledger still validates after the suspension"
else
	note_fail "the canonical ledger does not validate after the suspension"
	cat "${OUT_DIR}/validate-after.log" >&2
fi
if [ -f "${DISP}/.factory/epic-board.md" ]; then
	note_pass "the historical Markdown board is preserved"
else
	note_fail "the historical Markdown board is MISSING"
fi
if git -C "$DISP" diff --quiet HEAD -- .factory/epic-board.md .factory/epics/ 2>/dev/null; then
	note_pass "the historical board and epic documents are byte-unchanged"
else
	note_fail "the historical board or epic documents changed"
fi
echo

# --- 5. Verify the corrected bootstrap safety contract survives -------------
echo "== step 5: verify the corrected bootstrap safety contract survives =="
if grep -qE 'NEVER invokes `leamas ledger recover`' "$BOOTSTRAP"; then
	note_pass "the bootstrap carries the safety-contract clause"
else
	note_fail "the bootstrap lost the safety-contract clause"
fi
if grep -qE 'LEAMAS_BIN[^[:space:]]*[[:space:]]+ledger[[:space:]]+recover' "$BOOTSTRAP"; then
	note_fail "the bootstrap INVOKES 'leamas ledger recover' after the suspension"
else
	note_pass "the bootstrap does NOT invoke 'leamas ledger recover' after the suspension"
fi
echo

# --- 6. Run the existing B5 recording witness against the restored bootstrap -
echo "== step 6: run the B5 recording witness against the restored bootstrap =="
if bash "$B5_WITNESS" --out-dir "${OUT_DIR}/b5" >"${OUT_DIR}/b5.log" 2>&1; then
	note_pass "the B5 recording witness PASSED against the restored bootstrap"
else
	note_fail "the B5 recording witness FAILED against the restored bootstrap"
	cat "${OUT_DIR}/b5.log" >&2
fi
echo


# --- 7. Verify zero recover invocations and unchanged pending-state bytes ---
echo "== step 7: verify zero recover invocations and unchanged pending state =="
CALL_LOG="${OUT_DIR}/b5/leamas-call-log.txt"
if [ -f "$CALL_LOG" ]; then
	RECOVER_CALLS="$(grep -cE '(^|[[:space:]])ledger[[:space:]]+recover([[:space:]]|$)' "$CALL_LOG" || true)"
	MUTATION_CALLS="$(grep -cE '(^|[[:space:]])ledger[[:space:]]+(init|import|import-original|import-interchange|migrate-board|reconcile)([[:space:]]|$)' "$CALL_LOG" || true)"
	if [ "$RECOVER_CALLS" -eq 0 ]; then
		note_pass "zero 'recover' invocations recorded (${RECOVER_CALLS})"
	else
		note_fail "${RECOVER_CALLS} 'recover' invocation(s) recorded"
	fi
	if [ "$MUTATION_CALLS" -eq 0 ]; then
		note_pass "zero canonical mutation invocations recorded (${MUTATION_CALLS})"
	else
		note_fail "${MUTATION_CALLS} canonical mutation invocation(s) recorded"
	fi
else
	note_fail "the B5 call log was not produced"
fi
# The B5 witness asserts the pending-state bytes are unchanged; confirm the
# recorded exit codes are nonzero (fail-closed).
for label in ordinary verify-only; do
	EXIT_FILE="${OUT_DIR}/b5/bootstrap-${label}.exit"
	if [ -f "$EXIT_FILE" ]; then
		CODE="$(cat "$EXIT_FILE")"
		if [ "$CODE" != "0" ]; then
			note_pass "the bootstrap fails closed on pending recovery state in ${label} mode (exit ${CODE})"
		else
			note_fail "the bootstrap exited 0 on pending recovery state in ${label} mode"
		fi
	fi
done
echo

# --- 8. Verify no second mutable authority is enabled ------------------------
echo "== step 8: verify no second mutable authority is enabled =="
MODE_LINES="$(grep -ho 'Authority mode: `[A-Z_]*`' "${DISP}/AGENTS.md" "${DISP}/.agents/skills/factory-work-ledger/SKILL.md" | sort -u)"
echo "    declared modes: $(echo "$MODE_LINES" | tr '\n' ' ')"
if [ "$(echo "$MODE_LINES" | wc -l | tr -d ' ')" -eq 1 ]; then
	note_pass "exactly one authority mode is declared across AGENTS.md and SKILL.md"
else
	note_fail "more than one authority mode is declared"
fi
if grep -q 'CUTOVER_IN_PROGRESS' "${DISP}/AGENTS.md"; then
	note_pass "AGENTS.md is suspended in CUTOVER_IN_PROGRESS (LEGACY_AUTHORITATIVE was NOT auto-regranted)"
else
	note_fail "AGENTS.md is not suspended in CUTOVER_IN_PROGRESS"
fi
if grep -q 'LEGACY_AUTHORITATIVE' "${DISP}/AGENTS.md"; then
	note_fail "AGENTS.md still re-grants LEGACY_AUTHORITATIVE after the suspension"
else
	note_pass "AGENTS.md does not re-grant LEGACY_AUTHORITATIVE"
fi
# The legacy board must not be presented as the ordinary MUTATION surface.
#
# The "Factory board durability" section is a TRACKING contract (how the
# board FILE is staged and committed), not an authority declaration, so its
# presence alone is not a second mutable authority. What must NOT be present
# is an ASSERTION that the legacy board IS the authoritative mutable work
# state. The check therefore looks for the ASSERTIVE form ("remains the
# authoritative mutable work state") and not for the mere presence of the
# words.
if grep -qiE 'remains the authoritative[[:space:]]+mutable work state' "${DISP}/AGENTS.md"; then
	note_fail "AGENTS.md still asserts the legacy board IS the authoritative mutable work state"
else
	note_pass "AGENTS.md does not assert the legacy board IS the authoritative mutable work state"
fi
if grep -qiE 'legacy Markdown board[^.]*authoritative mutable work state' "${DISP}/AGENTS.md"; then
	note_fail "AGENTS.md binds 'authoritative mutable work state' to the legacy Markdown board"
else
	note_pass "AGENTS.md does not bind 'authoritative mutable work state' to the legacy Markdown board"
fi
echo

# --- 9. Verify the CI / enforcement state is consistent ---------------------
echo "== step 9: verify CI / enforcement state is consistent =="
if bash "${DISP}/factory/scripts/fwl/ledger-bootstrap.sh" >"${OUT_DIR}/bootstrap-after.log" 2>&1; then
	note_pass "the safe bootstrap succeeds against the suspended state"
else
	note_fail "the safe bootstrap failed against the suspended state"
	cat "${OUT_DIR}/bootstrap-after.log" >&2
fi
if bash "${DISP}/factory/scripts/fwl/ledger-render-board.sh" --check >"${OUT_DIR}/render-check.log" 2>&1; then
	note_pass "the generated-projection drift gate reports in-sync"
else
	note_fail "the generated-projection drift gate reports drift"
	cat "${OUT_DIR}/render-check.log" >&2
fi
echo

# --- Verdict -----------------------------------------------------------------
echo "== witness verdict =="
if [ "$FAILED" -eq 0 ]; then
	echo "  RESULT: PASS"
	echo "  disposable checkout: ${DISP} (disposed on exit)"
	exit 0
fi
echo "  RESULT: FAIL"
exit 1
