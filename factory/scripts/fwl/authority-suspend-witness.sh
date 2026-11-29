#!/usr/bin/env bash
#
# ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 — disposable authority suspension
# witness (D3 correction).
#
# PURPOSE
#   Execute the ACTUAL authority transition and the ACTUAL suspension /
#   resume procedures — including the real enforcement surfaces — in a
#   DISPOSABLE checkout, then verify that:
#
#     1. the transition is executed and the enforcement surfaces agree;
#     2. a legitimate POST-ACTIVATION decision, evidence association and
#        checkpoint are persisted through the native CLI;
#     3. the suspension REQUIRES the operator-controlled engineering mutation
#        freeze and refuses to run without it;
#     4. the suspension switches the CURRENT declaration surfaces IN PLACE:
#        no historical file is restored, and an unrelated instruction added
#        after the activation SURVIVES;
#     5. the canonical engineering records and artifacts are PRESERVED with
#        exact inventory and byte conservation;
#     6. the installation metadata, the activation provenance and the safety
#        carriers are PRESERVED;
#     7. there is NO conflicting authority guidance and LEGACY_AUTHORITATIVE
#        is NOT re-granted;
#     8. ALL applicable authority enforcement gates pass in the suspended
#        fixture, and the corrected B5 recording witness stays GREEN;
#     9. the EXPLICIT resume returns the fixture to LEDGER_AUTHORITATIVE.
#
# SAFETY
#   The witness NEVER touches the canonical repository's ledger, evidence or
#   authority declaration. It clones the checkout into a disposable
#   directory, works exclusively there, and disposes of it on exit.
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
echo "authority suspension witness"
echo "  real leamas    : ${REAL_LEAMAS}"
echo "  real leamas ver: $("${REAL_LEAMAS}" --version 2>&1 | tr '\n' ' ')"
echo "  disposable root: ${DISP}"
echo "  source repo    : ${REPO_ROOT}"
echo

# The INSTRUCTION BODIES of the declaration surfaces.
#
# The mode IDENTIFIER is not the instruction: a surface can declare
# LEDGER_AUTHORITATIVE and still carry the suspended "ordinary
# engineering-state mutations are frozen" instruction. The witness therefore
# checks the actual instruction BODIES, in both the suspended and the resumed
# state.
AGENTS_AUTHORITATIVE_BODY="The ledger is the **sole mutable"
AGENTS_SUSPENDED_BODY="Ordinary engineering-state mutations are **frozen**; the canonical ledger remains the sole record of engineering state."
SKILL_AUTHORITATIVE_BODY="**The canonical ledger is the sole mutable engineering-state authority.**"
SKILL_SUSPENDED_BODY="**Ordinary engineering-state mutations are frozen (CUTOVER_IN_PROGRESS).**"

# assert_body <file> <fixed-string> <expected: present|absent> <label>
assert_body() {
	local file="$1"
	local needle="$2"
	local expectation="$3"
	local label="$4"
	if grep -qF -- "$needle" "$file"; then
		if [ "$expectation" = "present" ]; then
			note_pass "$label"
		else
			note_fail "$label (the stale instruction is still present)"
		fi
	else
		if [ "$expectation" = "absent" ]; then
			note_pass "$label"
		else
			note_fail "$label (the expected instruction is missing)"
		fi
	fi
}

# --- 0. Build the disposable checkout ----------------------------------------
git clone --quiet --no-hardlinks "$REPO_ROOT" "$DISP" 2>/dev/null
git -C "$DISP" config user.email "witness@cline.local"
git -C "$DISP" config user.name "FWL Authority Witness"
git -C "$DISP" checkout --quiet "$(git -C "$REPO_ROOT" rev-parse HEAD)"

if [ ! -d "${DISP}/.leamas/ledger" ]; then
	echo "ERROR: the disposable checkout has no .leamas/ledger." >&2
	exit 2
fi

SUSPEND="${DISP}/factory/scripts/fwl/authority-suspend.sh"
BOOTSTRAP="${DISP}/factory/scripts/fwl/ledger-bootstrap.sh"
B5_WITNESS="${DISP}/factory/scripts/fwl/bootstrap-recover-witness.sh"
if [ ! -f "$SUSPEND" ]; then
	echo "ERROR: the disposable checkout has no authority-suspend.sh." >&2
	exit 2
fi

# --- 1. Execute the ACTUAL proposed authority transition ----------------------
echo "== step 1: execute the authority transition =="
#
# The transition is performed by the ACTUAL helper
# (factory/scripts/fwl/authority-mode.py), not by a hand-rolled rewrite of the
# surfaces. The witness therefore qualifies the production seam itself: a
# hand-rolled rewrite only ever changed the mode IDENTIFIER, which is exactly
# how a surface could declare LEDGER_AUTHORITATIVE while still carrying the
# suspended instruction body.
if python3 "${DISP}/factory/scripts/fwl/authority-mode.py" \
	--root "$DISP" --mode LEDGER_AUTHORITATIVE >"${OUT_DIR}/activate.log" 2>&1; then
	note_pass "the authority transition helper completed"
else
	note_fail "the authority transition helper failed"
	cat "${OUT_DIR}/activate.log" >&2
fi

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

# The activated state must carry the AUTHORITATIVE instruction body, not only
# the mode identifier.
assert_body "${DISP}/AGENTS.md" "$AGENTS_AUTHORITATIVE_BODY" present \
	"AGENTS.md carries the authoritative instruction body after the activation"
assert_body "${DISP}/.agents/skills/factory-work-ledger/SKILL.md" "$SKILL_AUTHORITATIVE_BODY" present \
	"SKILL.md carries the authoritative instruction body after the activation"

git -C "$DISP" add -A
# --allow-empty: the activation may be a NO-OP when the checkout already
# declares LEDGER_AUTHORITATIVE with the authoritative instruction body, and
# `git commit` would then fail with "nothing to commit" and abort the witness
# before it proved anything.
git -C "$DISP" commit --quiet --allow-empty -m "witness: activate LEDGER_AUTHORITATIVE"
echo "  activation commit: $(git -C "$DISP" rev-parse --short HEAD)"
echo

# --- 1b. Add an UNRELATED instruction AFTER the activation --------------------
#
# This instruction must survive the suspension: the corrected procedure edits
# the CURRENT declaration surfaces IN PLACE instead of restoring whole
# historical files.
cat >> "${DISP}/AGENTS.md" <<'EOF'

## Post-activation unrelated instruction (witness)

This instruction was added AFTER the activation commit. It is unrelated to the
authority declaration and MUST survive the authority suspension unchanged.
EOF
git -C "$DISP" add -A
git -C "$DISP" commit --quiet -m "witness: add an unrelated post-activation instruction"
echo "  unrelated post-activation instruction committed"
echo

# --- 2. Persist legitimate post-activation records ----------------------------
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

DECISION_PATH="${DISP}/.leamas/ledger/decisions/FWL-W7A-WITNESS-POST-ACTIVATION-DECISION.json"
EVIDENCE_PATH="${DISP}/.leamas/ledger/evidence/FWL-W7A-WITNESS-POST-ACTIVATION-EVIDENCE.json"

# The identities that MUST survive the suspension.
ledger_inventory() {
	find "${DISP}/.leamas/ledger" -type f | LC_ALL=C sort | while read -r file; do
		shasum -a 256 "$file" | awk -v p="${file#"$DISP"/}" '{print $1"  "p}'
	done
}
INVENTORY_BEFORE="$(ledger_inventory)"
echo "  ledger inventory before the suspension: $(printf '%s\n' "$INVENTORY_BEFORE" | grep -c . || true) records"

# The installation metadata and the activation provenance (everything in the
# receipt EXCEPT the single authority-mode field).
receipt_without_mode() {
	python3 - "$1" <<'PYEOF'
import json
import sys

with open(sys.argv[1], encoding="utf-8") as handle:
    receipt = json.load(handle)
receipt.get("authority_status", {}).pop("canonical_mutable_authority", None)
print(json.dumps(receipt, indent=2, sort_keys=True))
PYEOF
}
receipt_without_mode "${DISP}/.factory/migration/FWL-INSTALL/install-receipt.json" > "${OUT_DIR}/receipt-meta-before.json"

# The safety carriers.
shasum -a 256 "${DISP}/factory/scripts/fwl/ledger-bootstrap.sh" \
	"${DISP}/factory/scripts/fwl/bootstrap-recover-witness.sh" > "${OUT_DIR}/safety-carriers-before.txt"
echo

# --- 3. The engineering mutation freeze is REQUIRED ---------------------------
echo "== step 3: the suspension requires the operator-controlled freeze =="
if bash "$SUSPEND" --suspend >"${OUT_DIR}/suspend-unfrozen.log" 2>&1; then
	note_fail "the suspension RAN without the operator-confirmed engineering mutation freeze"
else
	note_pass "the suspension REFUSED to run without the operator-confirmed freeze"
fi
if grep -q 'LEDGER_AUTHORITATIVE' "${DISP}/AGENTS.md"; then
	note_pass "the refused suspension left the authority declaration untouched"
else
	note_fail "the refused suspension changed the authority declaration"
fi
echo

# --- 4. Execute the ACTUAL suspension procedure -------------------------------
echo "== step 4: execute the actual suspension procedure =="
if bash "$SUSPEND" --suspend --freeze-confirmed >"${OUT_DIR}/suspend.log" 2>&1; then
	note_pass "the actual suspension procedure completed"
else
	note_fail "the actual suspension procedure failed"
	cat "${OUT_DIR}/suspend.log" >&2
fi
sed 's/^/    /' "${OUT_DIR}/suspend.log"
echo

# --- 5. Verify the canonical engineering records are preserved -----------------
echo "== step 5: verify canonical records and artifacts are preserved =="
INVENTORY_AFTER="$(ledger_inventory)"
if [ "$INVENTORY_BEFORE" = "$INVENTORY_AFTER" ]; then
	note_pass "the canonical ledger inventory and byte conservation are exact"
else
	note_fail "the canonical ledger inventory or content changed"
	diff <(printf '%s\n' "$INVENTORY_BEFORE") <(printf '%s\n' "$INVENTORY_AFTER") | head -20 >&2 || true
fi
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
if "$REAL_LEAMAS" ledger show --root "${DISP}/.leamas/ledger" --json "$ITEM" 2>/dev/null |
	grep -q 'Post-activation checkpoint recorded by the authority-transition witness'; then
	note_pass "the post-activation checkpoint survived"
else
	note_fail "the post-activation checkpoint was LOST"
fi
if "$REAL_LEAMAS" ledger validate --root "${DISP}/.leamas/ledger" >"${OUT_DIR}/validate-after.log" 2>&1; then
	note_pass "the canonical ledger still validates after the suspension"
else
	note_fail "the canonical ledger does not validate after the suspension"
	cat "${OUT_DIR}/validate-after.log" >&2
fi
if [ -f "${DISP}/.factory/epic-board.md" ]; then
	note_fail "the RETIRED historical Markdown board was restored into the working tree"
else
	note_pass "the retired historical Markdown board is absent from the working tree"
fi
if [ -d "${DISP}/.factory/epics" ]; then
	note_fail "the RETIRED historical epic detail documents were restored into the working tree"
else
	note_pass "the retired historical epic detail documents are absent from the working tree"
fi
SOURCE_HEAD="$(python3 -c "import json;print(json.load(open('${DISP}/.factory/migration/FWL-INSTALL/install-receipt.json'))['historical_source_head'])")"
if git -C "$DISP" cat-file -e "${SOURCE_HEAD}:.factory/epic-board.md" 2>/dev/null &&
	git -C "$DISP" cat-file -e "${SOURCE_HEAD}:.factory/epics/factory-infrastructure.md" 2>/dev/null; then
	note_pass "the historical record is still recoverable from the frozen Git commit"
else
	note_fail "the historical record is NOT recoverable from the frozen Git commit"
fi
echo

# --- 6. Verify the installation metadata and safety carriers survive ----------
echo "== step 6: verify installation metadata, activation provenance and safety carriers =="
receipt_without_mode "${DISP}/.factory/migration/FWL-INSTALL/install-receipt.json" > "${OUT_DIR}/receipt-meta-after.json"
if diff -q "${OUT_DIR}/receipt-meta-before.json" "${OUT_DIR}/receipt-meta-after.json" >/dev/null; then
	note_pass "the installation metadata and the activation provenance are preserved"
else
	note_fail "the installation metadata or the activation provenance changed"
	diff "${OUT_DIR}/receipt-meta-before.json" "${OUT_DIR}/receipt-meta-after.json" | head -20 >&2 || true
fi
shasum -a 256 "${DISP}/factory/scripts/fwl/ledger-bootstrap.sh" \
	"${DISP}/factory/scripts/fwl/bootstrap-recover-witness.sh" > "${OUT_DIR}/safety-carriers-after.txt"
if diff -q "${OUT_DIR}/safety-carriers-before.txt" "${OUT_DIR}/safety-carriers-after.txt" >/dev/null; then
	note_pass "the safety carriers are byte-unchanged"
else
	note_fail "a safety carrier changed"
fi
if grep -q 'Post-activation unrelated instruction (witness)' "${DISP}/AGENTS.md"; then
	note_pass "the unrelated instruction added after the activation SURVIVED"
else
	note_fail "the unrelated post-activation instruction was DISCARDED"
fi
if git -C "$DISP" show --stat --oneline HEAD -- AGENTS.md | grep -q 'AGENTS.md'; then
	:
fi
echo

# --- 7. Verify no conflicting authority guidance ------------------------------
echo "== step 7: verify no conflicting authority guidance =="
MODE_LINES="$(grep -ho 'Authority mode: `[A-Z_]*`' "${DISP}/AGENTS.md" "${DISP}/.agents/skills/factory-work-ledger/SKILL.md" | sort -u)"
echo "    declared modes: $(echo "$MODE_LINES" | tr '\n' ' ')"
if [ "$(echo "$MODE_LINES" | wc -l | tr -d ' ')" -eq 1 ]; then
	note_pass "exactly one authority mode is declared across AGENTS.md and SKILL.md"
else
	note_fail "more than one authority mode is declared"
fi
if grep -q 'CUTOVER_IN_PROGRESS' "${DISP}/AGENTS.md"; then
	note_pass "AGENTS.md is suspended in CUTOVER_IN_PROGRESS"
else
	note_fail "AGENTS.md is not suspended in CUTOVER_IN_PROGRESS"
fi

# The INSTRUCTION BODY, not only the mode identifier: a surface that declares
# CUTOVER_IN_PROGRESS but still carries the authoritative "sole mutable
# engineering-state authority" instruction is NOT suspended.
assert_body "${DISP}/AGENTS.md" "$AGENTS_SUSPENDED_BODY" present \
	"AGENTS.md carries the SUSPENDED instruction body"
assert_body "${DISP}/AGENTS.md" "$AGENTS_AUTHORITATIVE_BODY" absent \
	"AGENTS.md no longer carries the authoritative instruction body"
assert_body "${DISP}/.agents/skills/factory-work-ledger/SKILL.md" "$SKILL_SUSPENDED_BODY" present \
	"SKILL.md carries the SUSPENDED instruction body"
assert_body "${DISP}/.agents/skills/factory-work-ledger/SKILL.md" "$SKILL_AUTHORITATIVE_BODY" absent \
	"SKILL.md no longer carries the authoritative instruction body"
if grep -q 'LEGACY_AUTHORITATIVE' "${DISP}/AGENTS.md"; then
	note_fail "AGENTS.md still re-grants LEGACY_AUTHORITATIVE after the suspension"
else
	note_pass "AGENTS.md does not re-grant LEGACY_AUTHORITATIVE"
fi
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
if grep -q 'CUTOVER_IN_PROGRESS —' "${DISP}/.factory/migration/FWL-INSTALL/install-receipt.json"; then
	note_pass "the install receipt declares CUTOVER_IN_PROGRESS"
else
	note_fail "the install receipt does not declare CUTOVER_IN_PROGRESS"
fi
SKILL_CURRENT="$(grep -E '^\| .(CUTOVER_IN_PROGRESS|LEDGER_AUTHORITATIVE).' "${DISP}/.agents/skills/factory-work-ledger/SKILL.md" | grep -c '\*\*Current\.\*\*' || true)"
if [ "$SKILL_CURRENT" = "1" ]; then
	note_pass "exactly one SKILL.md authority-mode row is marked as the current mode"
else
	note_fail "the SKILL.md authority-mode table marks ${SKILL_CURRENT} rows as current"
fi
echo

# --- 8. Verify every applicable authority enforcement gate --------------------
echo "== step 8: verify all authority enforcement gates in the suspended fixture =="
if bash "${DISP}/factory/scripts/fwl/ledger-bootstrap.sh" >"${OUT_DIR}/bootstrap-after.log" 2>&1; then
	note_pass "gate 1 - safe bootstrap succeeds against the suspended state"
else
	note_fail "gate 1 - the safe bootstrap failed against the suspended state"
	cat "${OUT_DIR}/bootstrap-after.log" >&2
fi
if "$REAL_LEAMAS" ledger validate --root "${DISP}/.leamas/ledger" >/dev/null 2>&1; then
	note_pass "gate 2 - native ledger validation succeeds"
else
	note_fail "gate 2 - native ledger validation failed"
fi
if bash "${DISP}/factory/scripts/fwl/ledger-render-board.sh" --check >"${OUT_DIR}/render-check.log" 2>&1; then
	note_pass "gate 3 - the generated-projection drift gate reports in-sync"
else
	note_fail "gate 3 - the generated-projection drift gate reports drift"
	cat "${OUT_DIR}/render-check.log" >&2
fi
if python3 "${DISP}/scripts/check-fwl-historical-integrity.py" >"${OUT_DIR}/historical-integrity.log" 2>&1; then
	note_pass "gate 4 - the frozen historical source integrity gate passes"
else
	note_fail "gate 4 - the frozen historical source integrity gate failed"
	cat "${OUT_DIR}/historical-integrity.log" >&2
fi
if python3 "${DISP}/scripts/check-fwl-authority-consistency.py" >"${OUT_DIR}/authority-consistency.log" 2>&1; then
	note_pass "gate 5 - the authority declaration consistency gate passes"
else
	note_fail "gate 5 - the authority declaration consistency gate failed"
	cat "${OUT_DIR}/authority-consistency.log" >&2
fi
if bash "$B5_WITNESS" --out-dir "${OUT_DIR}/b5" >"${OUT_DIR}/b5.log" 2>&1; then
	note_pass "the B5 recording witness PASSED against the suspended state"
else
	note_fail "the B5 recording witness FAILED against the suspended state"
	cat "${OUT_DIR}/b5.log" >&2
fi
CALL_LOG="${OUT_DIR}/b5/leamas-call-log.txt"
if [ -f "$CALL_LOG" ]; then
	RECOVER_CALLS="$(grep -cE '(^|[[:space:]])ledger[[:space:]]+recover([[:space:]]|$)' "$CALL_LOG" || true)"
	if [ "$RECOVER_CALLS" -eq 0 ]; then
		note_pass "zero 'recover' invocations recorded (${RECOVER_CALLS})"
	else
		note_fail "${RECOVER_CALLS} 'recover' invocation(s) recorded"
	fi
fi
echo

# --- 9. The explicit resume returns LEDGER_AUTHORITATIVE ---------------------
echo "== step 9: the explicit resume returns LEDGER_AUTHORITATIVE =="
if bash "$SUSPEND" --resume >"${OUT_DIR}/resume.log" 2>&1; then
	note_pass "the explicit resume completed"
else
	note_fail "the explicit resume failed"
	cat "${OUT_DIR}/resume.log" >&2
fi
if grep -q 'Authority mode: `LEDGER_AUTHORITATIVE`' "${DISP}/AGENTS.md" &&
	grep -q 'Authority mode: `LEDGER_AUTHORITATIVE`' "${DISP}/.agents/skills/factory-work-ledger/SKILL.md" &&
	grep -q 'LEDGER_AUTHORITATIVE —' "${DISP}/.factory/migration/FWL-INSTALL/install-receipt.json"; then
	note_pass "the resumed fixture declares LEDGER_AUTHORITATIVE on every surface"
else
	note_fail "the resumed fixture does not declare LEDGER_AUTHORITATIVE on every surface"
fi

# The RESUME must restore the INSTRUCTION BODY, not only the mode identifier.
# A resumed surface that still carries the suspended "ordinary
# engineering-state mutations are frozen" instruction is NOT resumed: the
# engineering mutation freeze would outlive the resume.
assert_body "${DISP}/AGENTS.md" "$AGENTS_AUTHORITATIVE_BODY" present \
	"AGENTS.md carries the AUTHORITATIVE instruction body again after the resume"
assert_body "${DISP}/AGENTS.md" "$AGENTS_SUSPENDED_BODY" absent \
	"AGENTS.md no longer carries the suspended instruction after the resume"
assert_body "${DISP}/.agents/skills/factory-work-ledger/SKILL.md" "$SKILL_AUTHORITATIVE_BODY" present \
	"SKILL.md carries the AUTHORITATIVE instruction body again after the resume"
assert_body "${DISP}/.agents/skills/factory-work-ledger/SKILL.md" "$SKILL_SUSPENDED_BODY" absent \
	"SKILL.md no longer carries the suspended instruction after the resume"
if bash "${DISP}/factory/scripts/fwl/ledger-render-board.sh" --check >"${OUT_DIR}/render-check-resumed.log" 2>&1; then
	note_pass "the generated-projection drift gate is green after the resume"
else
	note_fail "the generated-projection drift gate reports drift after the resume"
fi
if python3 "${DISP}/scripts/check-fwl-authority-consistency.py" >"${OUT_DIR}/authority-consistency-resumed.log" 2>&1; then
	note_pass "the authority declaration consistency gate is green after the resume"
else
	note_fail "the authority declaration consistency gate failed after the resume"
fi
if [ "$(ledger_inventory)" = "$INVENTORY_BEFORE" ]; then
	note_pass "the canonical ledger is byte-identical after the resume"
else
	note_fail "the canonical ledger changed during the resume"
fi
if grep -q 'Post-activation unrelated instruction (witness)' "${DISP}/AGENTS.md"; then
	note_pass "the unrelated post-activation instruction still survives after the resume"
else
	note_fail "the unrelated post-activation instruction was discarded by the resume"
fi
echo

# --- Verdict ------------------------------------------------------------------
echo "== witness verdict =="
if [ "$FAILED" -eq 0 ]; then
	echo "  RESULT: PASS"
	echo "  disposable checkout: ${DISP} (disposed on exit)"
	exit 0
fi
echo "  RESULT: FAIL"
exit 1
