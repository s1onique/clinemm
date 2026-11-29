#!/usr/bin/env bash
#
# ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 — authority SUSPENSION / RESUME.
#
# PURPOSE
#   Suspend an activated authoritative cutover WITHOUT destroying the newer
#   engineering state that lives only in the canonical ledger — and WITHOUT
#   restoring whole historical authority files.
#
#   D3 CORRECTION
#   The previous procedure restored ENTIRE authority files from a historical
#   commit. That discarded unrelated instructions added after the activation
#   and could leave contradictory authority guidance behind.
#
#   This procedure UPDATES THE CURRENT DECLARATION SURFACES IN PLACE:
#     * AGENTS.md — the authority-mode declaration and the sentence after it;
#     * .agents/skills/factory-work-ledger/SKILL.md — the declaration, the
#       authority-mode table's current marker and the cutover-status sentence;
#     * .factory/migration/FWL-INSTALL/install-receipt.json — the
#       authority_status.canonical_mutable_authority field ONLY.
#
#   No historical version of any file is checked out. Unrelated instructions,
#   the installation metadata, the activation provenance and the safety
#   carriers are preserved.
#
# CONTRACT
#   1. The suspension requires an OPERATOR-CONTROLLED ENGINEERING MUTATION
#      FREEZE: `--freeze-confirmed` must be passed AND the canonical ledger
#      must carry no uncommitted modification. Without the freeze the
#      procedure fails closed.
#   2. The suspension enters `CUTOVER_IN_PROGRESS`. It NEVER re-grants
#      `LEGACY_AUTHORITATIVE`.
#   3. No canonical ledger record, artifact, decision, evidence association
#      or checkpoint is ever deleted, reverted or re-imported.
#   4. The derived projection (.factory/generated/ledger-board.md) is
#      regenerated, so the projection drift gate stays green in every mode.
#   5. The resume is EXPLICIT: `--resume` returns the CURRENT declaration
#      surfaces to `LEDGER_AUTHORITATIVE`.
#
# Usage:
#   factory/scripts/fwl/authority-suspend.sh --suspend --freeze-confirmed
#   factory/scripts/fwl/authority-suspend.sh --resume
#
# Exit codes:
#   0  the suspension (or the resume) executed successfully
#   1  contract violation (freeze not confirmed, dirty ledger, failed gate)
#   2  environment failure (git or leamas unavailable, not a git repository)
#
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
LEDGER_REL=".leamas/ledger"
MODE_HELPER="factory/scripts/fwl/authority-mode.py"
RENDER_SCRIPT="factory/scripts/fwl/ledger-render-board.sh"
CONSISTENCY_GATE="scripts/check-fwl-authority-consistency.py"

ACTION=""
FREEZE_CONFIRMED=0
while [ "$#" -gt 0 ]; do
	case "$1" in
	--suspend)
		ACTION="suspend"
		shift
		;;
	--resume)
		ACTION="resume"
		shift
		;;
	--freeze-confirmed)
		FREEZE_CONFIRMED=1
		shift
		;;
	*)
		echo "unknown argument: $1" >&2
		exit 2
		;;
	esac
done

if [ -z "$ACTION" ]; then
	echo "ERROR: an action is required: --suspend or --resume." >&2
	exit 2
fi

if ! command -v git >/dev/null 2>&1; then
	echo "ERROR: 'git' is not on PATH — the suspension requires git." >&2
	exit 2
fi
if ! git -C "$REPO_ROOT" rev-parse --git-dir >/dev/null 2>&1; then
	echo "ERROR: not a git repository: ${REPO_ROOT}" >&2
	exit 2
fi

fail() {
	echo "ERROR: $*" >&2
	exit 1
}

# --- The engineering mutation freeze ------------------------------------------
#
# The suspension FREEZES ordinary engineering-state mutations. The freeze is
# OPERATOR-CONTROLLED: it is not inferred, it is declared by the operator and
# it is verified against the canonical ledger.
if [ "$ACTION" = "suspend" ] && [ "$FREEZE_CONFIRMED" -ne 1 ]; then
	fail "the operator-controlled engineering mutation freeze was NOT confirmed; pass --freeze-confirmed to suspend the authority."
fi

LEDGER_DIR="${REPO_ROOT}/${LEDGER_REL}"
if [ ! -d "$LEDGER_DIR" ]; then
	echo "ERROR: the canonical ledger is missing: ${LEDGER_DIR}" >&2
	exit 2
fi

if [ "$ACTION" = "suspend" ]; then
	DIRTY="$(git -C "$REPO_ROOT" status --porcelain -- "${LEDGER_REL}" || true)"
	if [ -n "$DIRTY" ]; then
		fail "the canonical ledger carries uncommitted modifications; the engineering mutation freeze is not in effect. Refusing to suspend."
	fi
fi

# --- The canonical ledger identity --------------------------------------------
#
# The ledger records are ADDITIVE. The suspension never deletes them, never
# reinitializes them and never reimports over them. The inventory and the byte
# conservation are recorded before and after so a divergence is detectable.
ledger_inventory() {
	find "$LEDGER_DIR" -type f | LC_ALL=C sort | while read -r file; do
		shasum -a 256 "$file" | awk -v p="${file#"$REPO_ROOT"/}" '{print $1"  "p}'
	done
}

INVENTORY_BEFORE="$(ledger_inventory)"
COUNT_BEFORE="$(printf '%s\n' "$INVENTORY_BEFORE" | grep -c . || true)"
echo "canonical ledger inventory before: ${COUNT_BEFORE} records"

# --- Switch the CURRENT declaration surfaces ----------------------------------
#
# The switch is done IN PLACE. No `git checkout <commit> -- <path>` is ever
# executed, so unrelated instructions, installation metadata and activation
# provenance survive untouched.
TARGET_MODE="CUTOVER_IN_PROGRESS"
if [ "$ACTION" = "resume" ]; then
	TARGET_MODE="LEDGER_AUTHORITATIVE"
fi

python3 "${REPO_ROOT}/${MODE_HELPER}" --root "$REPO_ROOT" --mode "$TARGET_MODE"

# --- Regenerate the derived projection -----------------------------------------
#
# The generated board is a DERIVED read-only projection of the canonical
# ledger; its authority-status line is derived from the declared mode. It is
# regenerated (never hand-edited) so the projection drift gate stays green.
if command -v leamas >/dev/null 2>&1; then
	"${REPO_ROOT}/${RENDER_SCRIPT}" >/dev/null
	echo "derived projection regenerated for ${TARGET_MODE}"
else
	echo "ERROR: 'leamas' is not on PATH — the derived projection cannot be regenerated." >&2
	exit 2
fi

# --- Verify the authority declaration consistency -----------------------------
python3 "${REPO_ROOT}/${CONSISTENCY_GATE}" >/dev/null
echo "authority declaration consistency: PASS (${TARGET_MODE})"

# --- Verify the ledger was preserved ------------------------------------------
INVENTORY_AFTER="$(ledger_inventory)"
COUNT_AFTER="$(printf '%s\n' "$INVENTORY_AFTER" | grep -c . || true)"
if [ "$COUNT_BEFORE" != "$COUNT_AFTER" ]; then
	fail "the canonical ledger file count changed during the procedure (${COUNT_BEFORE} -> ${COUNT_AFTER}); canonical records must never be discarded."
fi
if [ "$INVENTORY_BEFORE" != "$INVENTORY_AFTER" ]; then
	fail "the canonical ledger content changed during the procedure; canonical records must never be mutated."
fi
echo "canonical ledger inventory after : ${COUNT_AFTER} records (byte-identical)"

if [ "$ACTION" = "suspend" ]; then
	echo "authority suspension complete: authority mode is CUTOVER_IN_PROGRESS."
	echo "Post-activation decisions, evidence associations and checkpoints are PRESERVED."
	echo "LEGACY_AUTHORITATIVE was NOT re-granted."
else
	echo "authority resume complete: authority mode is LEDGER_AUTHORITATIVE."
fi
