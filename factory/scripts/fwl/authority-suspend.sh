#!/usr/bin/env bash
#
# ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 — authority SUSPENSION procedure.
#
# PURPOSE
#   Suspend an activated authoritative cutover WITHOUT destroying the newer
#   engineering state that lives only in the canonical ledger.
#
#   This replaces the obsolete rollback procedure, whose baseline
#   (`2830f8ccb`) predates the bootstrap safety correction at `082518c78`.
#   Restoring that baseline resurrected the pre-correction bootstrap, which
#   invoked `leamas ledger recover` — a CANONICAL MUTATION — while REPORTING
#   pending recovery state. The accepted bootstrap safety contract MUST
#   survive every authority mode and every rollback.
#
# CONTRACT
#   1. The qualified pre-activation baseline is DISCOVERED DYNAMICALLY from
#      the repository's own history, never hardcoded and never a relative
#      reference such as `HEAD~1`.
#   2. The discovered baseline MUST satisfy the bootstrap safety contract:
#      its `ledger-bootstrap.sh` must NOT invoke `leamas ledger recover`.
#      A baseline that fails this check is REJECTED, not used.
#   3. ONLY the authority-switch delta is restored. Whole directories that
#      contain unrelated safety corrections are NEVER restored.
#   4. Suspension enters `CUTOVER_IN_PROGRESS`. It does NOT automatically
#      re-grant `LEGACY_AUTHORITATIVE` while newer engineering state
#      remains exclusively in the ledger.
#   5. No canonical ledger record, artifact, decision, evidence association
#      or checkpoint is ever deleted, reverted or re-imported.
#
# Usage:
#   factory/scripts/fwl/authority-suspend.sh [--discover-only]
#   factory/scripts/fwl/authority-suspend.sh [--baseline <commit>]
#
# Exit codes:
#   0  suspension executed (or baseline discovered) successfully
#   1  integrity failure (no qualified baseline, or the restore failed)
#   2  environment failure (git unavailable, or not in a git repository)
#
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
LEDGER_REL=".leamas/ledger"

DISCOVER_ONLY=0
FORCED_BASELINE=""
while [ "$#" -gt 0 ]; do
	case "$1" in
	--discover-only)
		DISCOVER_ONLY=1
		shift
		;;
	--baseline)
		FORCED_BASELINE="${2:-}"
		shift 2
		;;
	*)
		echo "unknown argument: $1" >&2
		exit 2
		;;
	esac
done

if ! command -v git >/dev/null 2>&1; then
	echo "ERROR: 'git' is not on PATH — the baseline discovery requires git." >&2
	exit 2
fi
if ! git -C "$REPO_ROOT" rev-parse --git-dir >/dev/null 2>&1; then
	echo "ERROR: not a git repository: ${REPO_ROOT}" >&2
	exit 2
fi

# --- The authority-switch surfaces ------------------------------------------
#
# These are the ONLY paths whose authority declaration is switched by the
# cutover. The bootstrap scripts are NOT here: they carry the safety
# contract, not the authority declaration, and they must survive the
# suspension intact.
AUTHORITY_SURFACES=(
	"AGENTS.md"
	".agents/skills/factory-work-ledger/SKILL.md"
	".factory/migration/FWL-INSTALL/install-receipt.json"
)

# The safety-carrying surfaces that a rollback must NEVER revert.
SAFETY_CARRIERS=(
	"factory/scripts/fwl/ledger-bootstrap.sh"
	"factory/scripts/fwl/bootstrap-recover-witness.sh"
)

fail() {
	echo "ERROR: $*" >&2
	exit 1
}

# --- Baseline qualification --------------------------------------------------
#
# A baseline is QUALIFIED when:
#   (a) it contains the authority integration (the authority surfaces exist),
#   (b) its authority declaration is NOT `LEDGER_AUTHORITATIVE` (it is a
#       pre-activation state), and
#   (c) its `ledger-bootstrap.sh` does NOT invoke `leamas ledger recover`
#       (the accepted bootstrap safety contract is present).
#
# The candidates are the commits that touch the authority surfaces, newest
# first. The FIRST candidate that satisfies (a), (b) and (c) is the
# qualified pre-activation state.
baseline_is_qualified() {
	local commit="$1"
	local path

	# (a) the authority integration is present.
	for path in "${AUTHORITY_SURFACES[@]}"; do
		if ! git -C "$REPO_ROOT" cat-file -e "${commit}:${path}" 2>/dev/null; then
			return 1
		fi
	done

	# (b) the authority declaration is NOT the activated mode.
	if git -C "$REPO_ROOT" show "${commit}:AGENTS.md" 2>/dev/null |
		grep -q 'LEDGER_AUTHORITATIVE'; then
		return 1
	fi

	# (c) the bootstrap safety contract is present: the bootstrap must NOT
	#     INVOKE `leamas ledger recover`.
	#
	#     The discriminator is an actual CLI INVOCATION, not a textual
	#     mention. The corrected bootstrap deliberately NAMES `leamas ledger
	#     recover` in prose — it tells the operator how to resolve pending
	#     recovery state deliberately, and states that the bootstrap does NOT
	#     run it. A naive grep for the string would therefore reject the
	#     CORRECT bootstrap and select the defective one.
	#
	#     An invocation is the CLI binary being executed with the `ledger
	#     recover` subcommand. The defective bootstrap had:
	#
	#       echo "  recover      : $("$LEAMAS_BIN" ledger recover --root ... )"
	#
	#     so the invocation always carries the CLI variable immediately
	#     before `ledger recover`. Matching that form distinguishes an
	#     invocation from a quoted, printed instruction.
	if git -C "$REPO_ROOT" show "${commit}:factory/scripts/fwl/ledger-bootstrap.sh" \
		2>/dev/null |
		grep -qE 'LEAMAS_BIN[^[:space:]]*[[:space:]]+ledger[[:space:]]+recover'; then
		return 1
	fi

	return 0
}

discover_baseline() {
	local commit
	# Newest first. `git log` on the authority surfaces yields the commits
	# that could have changed the authority declaration.
	while read -r commit; do
		[ -n "$commit" ] || continue
		if baseline_is_qualified "$commit"; then
			echo "$commit"
			return 0
		fi
	done < <(
		git -C "$REPO_ROOT" log --format='%H' -- "${AUTHORITY_SURFACES[@]}"
	)
	return 1
}

if [ -n "$FORCED_BASELINE" ]; then
	BASELINE="$FORCED_BASELINE"
	if ! baseline_is_qualified "$BASELINE"; then
		fail "the supplied baseline '${BASELINE}' is NOT a qualified pre-activation state (it either lacks the authority integration, already declares LEDGER_AUTHORITATIVE, or its bootstrap still invokes 'leamas ledger recover')."
	fi
else
	BASELINE="$(discover_baseline || true)"
	if [ -z "$BASELINE" ]; then
		fail "no qualified pre-activation baseline could be discovered from the repository history."
	fi
fi

echo "qualified pre-activation baseline: ${BASELINE}"
git -C "$REPO_ROOT" log -1 --format='  %h %s' "$BASELINE"

if [ "$DISCOVER_ONLY" -eq 1 ]; then
	exit 0
fi

# --- Preserve the canonical ledger identity ---------------------------------
#
# The ledger records are ADDITIVE. The suspension never deletes them, never
# reinitializes them and never reimports over them. The identity is recorded
# before and after so a divergence is detectable.
LEDGER_TREE_BEFORE="$(git -C "$REPO_ROOT" rev-parse "HEAD:${LEDGER_REL}" 2>/dev/null || echo 'ABSENT')"
LEDGER_FILE_COUNT_BEFORE="$(find "${REPO_ROOT}/${LEDGER_REL}" -type f 2>/dev/null | wc -l | tr -d ' ')"
echo "canonical ledger tree before: ${LEDGER_TREE_BEFORE} (${LEDGER_FILE_COUNT_BEFORE} files)"

# --- Restore ONLY the authority-switch delta --------------------------------
#
# Each surface is restored INDIVIDUALLY from the qualified baseline, and the
# safety-carrying surfaces are explicitly NOT touched.
for path in "${AUTHORITY_SURFACES[@]}"; do
	if ! git -C "$REPO_ROOT" cat-file -e "${BASELINE}:${path}" 2>/dev/null; then
		fail "the qualified baseline '${BASELINE}' does not contain '${path}'."
	fi
	git -C "$REPO_ROOT" checkout "$BASELINE" -- "$path"
	echo "restored authority surface: ${path}"
done

for path in "${SAFETY_CARRIERS[@]}"; do
	if git -C "$REPO_ROOT" cat-file -e "HEAD:${path}" 2>/dev/null; then
		echo "preserved safety carrier (NOT restored): ${path}"
	fi
done

# --- Enter CUTOVER_IN_PROGRESS ----------------------------------------------
#
# The suspension does NOT automatically re-grant LEGACY_AUTHORITATIVE. While
# newer engineering state remains exclusively in the canonical ledger, the
# legacy Markdown board may NOT regain ordinary mutation authority: that
# would create a SECOND mutable authority over state that only exists in the
# ledger.
#
# The authority declaration is switched to `CUTOVER_IN_PROGRESS`, which
# FREEZES ordinary engineering-state mutations. Ordinary work resumes only
# after an explicit, separate reconciliation.
set_authority_mode() {
	local mode="$1"
	local mode_line

	mode_line="**Authority mode: \`${mode}\`.**"

	# AGENTS.md
	local agents_file="${REPO_ROOT}/AGENTS.md"
	if [ -f "$agents_file" ]; then
		python3 - "$agents_file" "$mode_line" "$mode" <<'PYEOF'
import re
import sys

path, mode_line, mode = sys.argv[1], sys.argv[2], sys.argv[3]
with open(path, encoding="utf-8") as handle:
    text = handle.read()
pattern = re.compile(r"\*\*Authority mode: `[^`]+`\.\*\*")
if not pattern.search(text):
    sys.stderr.write(f"ERROR: no authority-mode declaration found in {path}\n")
    sys.exit(1)
text = pattern.sub(mode_line, text, count=1)

# The legacy board's authority paragraph must not keep declaring the legacy
# Markdown board as the authoritative MUTABLE work state while the canonical
# ledger holds the newer engineering state. The paragraph is replaced with
# the frozen-historical-record statement.
legacy_paragraph = re.compile(
    r"The legacy Markdown board\s*\n?\s*"
    r"\(`?\.factory/epic-board\.md`?[^)]*\)\s*"
    r"remains the authoritative\s*\n?\s*mutable work state[^.]*\.",
    re.MULTILINE,
)
frozen_paragraph = (
    "The legacy Markdown board (`.factory/epic-board.md` plus "
    "`.factory/epics/*.md`) is the FROZEN HISTORICAL RECORD. It is not an "
    "authority for ordinary engineering-state mutation."
)
text, count = legacy_paragraph.subn(frozen_paragraph, text, count=1)
if count == 0 and mode != "LEGACY_AUTHORITATIVE":
    # The paragraph may already have been replaced by an earlier activation.
    # Only fail when it still claims the legacy board is authoritative.
    if re.search(
        r"remains the authoritative\s*\n?\s*mutable work state", text
    ):
        sys.stderr.write(
            f"ERROR: {path} still declares the legacy board as the "
            "authoritative mutable work state\n"
        )
        sys.exit(1)

with open(path, "w", encoding="utf-8") as handle:
    handle.write(text)
PYEOF
		echo "AGENTS.md authority mode -> ${mode}"
	fi

	# SKILL.md — the "Authority cutover status" declaration.
	local skill_file="${REPO_ROOT}/.agents/skills/factory-work-ledger/SKILL.md"
	if [ -f "$skill_file" ]; then
		python3 - "$skill_file" "$mode_line" <<'PYEOF'
import re
import sys

path, mode_line = sys.argv[1], sys.argv[2]
with open(path, encoding="utf-8") as handle:
    text = handle.read()
pattern = re.compile(r"\*\*Authority mode: `[^`]+`\.\*\*")
if not pattern.search(text):
    sys.stderr.write(f"ERROR: no authority-mode declaration found in {path}\n")
    sys.exit(1)
text = pattern.sub(mode_line, text, count=1)
with open(path, "w", encoding="utf-8") as handle:
    handle.write(text)
PYEOF
		echo "SKILL.md authority mode -> ${mode}"
	fi

	# install-receipt.json — the canonical_mutable_authority field.
	local receipt="${REPO_ROOT}/.factory/migration/FWL-INSTALL/install-receipt.json"
	if [ -f "$receipt" ]; then
		python3 - "$receipt" "$mode" <<'PYEOF'
import json
import sys

path, mode = sys.argv[1], sys.argv[2]
with open(path, encoding="utf-8") as handle:
    receipt = json.load(handle)
status = receipt.get("authority_status")
if not isinstance(status, dict):
    sys.stderr.write(f"ERROR: no authority_status object in {path}\n")
    sys.exit(1)
status["canonical_mutable_authority"] = (
    f"{mode} — ordinary engineering-state mutations are frozen while the "
    "canonical ledger is the sole mutable engineering-state authority."
)
with open(path, "w", encoding="utf-8") as handle:
    json.dump(receipt, handle, indent=2, ensure_ascii=False)
    handle.write("\n")
PYEOF
		echo "install-receipt.json authority_status -> ${mode}"
	fi
}

set_authority_mode "CUTOVER_IN_PROGRESS"

# --- Verify the ledger was preserved ----------------------------------------
LEDGER_FILE_COUNT_AFTER="$(find "${REPO_ROOT}/${LEDGER_REL}" -type f 2>/dev/null | wc -l | tr -d ' ')"
echo "canonical ledger files after: ${LEDGER_FILE_COUNT_AFTER}"
if [ "$LEDGER_FILE_COUNT_BEFORE" != "$LEDGER_FILE_COUNT_AFTER" ]; then
	fail "the canonical ledger file count changed during the suspension (${LEDGER_FILE_COUNT_BEFORE} -> ${LEDGER_FILE_COUNT_AFTER}); canonical records must never be discarded."
fi

echo "authority suspension complete: authority mode is CUTOVER_IN_PROGRESS."
echo "Post-activation decisions, evidence associations and checkpoints are PRESERVED."
echo "Ordinary work resumes only under a single declared authority."


