#!/usr/bin/env bash
#
# ACT-CLINEMM-FWL-CUTOVER-AND-OPERATIONAL-INTEGRATION-01 — generated navigation board.
#
# Renders the CANONICAL Factory Work Ledger into a compact, READ-ONLY navigation
# board. This is a DERIVED PROJECTION, not a second mutable authority.
#
#   - It is GENERATED. Never hand-edit it.
#   - It is REGENERATED from the ledger, so it cannot drift from the truth.
#   - Its authority status is DERIVED from the repository's single authority
#     declaration, so it can never contradict the mode that is actually in
#     force. Before the cutover the LEGACY Markdown board
#     (.factory/epic-board.md + .factory/epics/*.md) is the authoritative
#     mutable work state; after it, the canonical ledger is the sole mutable
#     engineering-state authority and the legacy board is the frozen
#     historical record.
#
# Usage:
#   factory/scripts/fwl/ledger-render-board.sh [--out <path>] [--check]
#
#   --out <path>   write the generated board here
#                   (default: .factory/generated/ledger-board.md)
#   --check        verify the on-disk board matches the current ledger; do not
#                   write. Exits 1 on drift (usable as a CI gate).
#
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
LEDGER_ROOT="${REPO_ROOT}/.leamas/ledger"
OUT="${REPO_ROOT}/.factory/generated/ledger-board.md"
CHECK=0

while [ $# -gt 0 ]; do
	case "$1" in
	--out) OUT="$2"; shift 2 ;;
	--check) CHECK=1; shift ;;
	*) echo "unknown argument: $1" >&2; exit 2 ;;
	esac
done

cd "$REPO_ROOT"
command -v leamas >/dev/null 2>&1 || { echo "ERROR: 'leamas' not on PATH" >&2; exit 2; }

# A portable scratch file.
#
# `mktemp -t` is NOT portable: on macOS it ignores $TMPDIR and always uses
# the per-user /var/folders path, and on GNU coreutils it means something
# different again. The CI runner must be able to run this gate, so the
# scratch file is created explicitly inside a writable temporary directory
# that honours $TMPDIR when it is set.
SCRATCH_DIR="${TMPDIR:-/tmp}"
if ! mkdir -p "$SCRATCH_DIR" 2>/dev/null || [ ! -w "$SCRATCH_DIR" ]; then
	SCRATCH_DIR="$(mktemp -d 2>/dev/null)" || {
		echo "ERROR: no writable temporary directory is available" >&2
		exit 2
	}
fi
TMP="$(mktemp "${SCRATCH_DIR%/}/fwl-board.XXXXXX")"
trap 'rm -f "$TMP" "${TMP}.drift"' EXIT

# --- Derive the authority status from the SINGLE authority declaration -------
#
# The projection must never contradict the mode that is actually in force, so
# the status line is DERIVED from the repository's authority declaration
# rather than hardcoded. A hardcoded line would have kept announcing the
# legacy board as authoritative after the cutover activated the ledger.
AUTHORITY_MODE=""
if [ -f "${REPO_ROOT}/AGENTS.md" ]; then
	AUTHORITY_MODE="$(grep -oE 'Authority mode: `[A-Z_]+`' "${REPO_ROOT}/AGENTS.md" 2>/dev/null |
		head -1 | sed -E 's/.*`([A-Z_]+)`.*/\1/' || true)"
fi

AUTHORITY_STATUS_LINES=()
case "$AUTHORITY_MODE" in
LEDGER_AUTHORITATIVE)
	AUTHORITY_STATUS_LINES=(
		"<!-- Authority status: LEDGER_AUTHORITATIVE — the canonical ledger is"
		"     the sole mutable engineering-state authority; the legacy Markdown"
		"     board is the frozen historical record. -->"
	)
	;;
CUTOVER_IN_PROGRESS)
	AUTHORITY_STATUS_LINES=(
		"<!-- Authority status: CUTOVER_IN_PROGRESS — ordinary engineering-state"
		"     mutations are frozen; the canonical ledger is the sole mutable"
		"     engineering-state authority. -->"
	)
	;;
LEGACY_AUTHORITATIVE)
	AUTHORITY_STATUS_LINES=(
		"<!-- Authority status: LEGACY_AUTHORITATIVE — the legacy Markdown board"
		"     remains the authoritative mutable work state until the operator"
		"     explicitly approves the authority cutover. -->"
	)
	;;
*)
	AUTHORITY_STATUS_LINES=(
		"<!-- Authority status: UNDECLARED — the repository authority declaration"
		"     could not be read. -->"
	)
	;;
esac

{
	echo "# Factory Work Ledger — generated navigation board"
	echo
	echo "<!-- GENERATED FILE — DO NOT EDIT. -->"
	echo "<!-- Source of truth: .leamas/ledger/ (canonical records) -->"
	echo "<!-- Regenerate: factory/scripts/fwl/ledger-render-board.sh -->"
	printf '%s\n' "${AUTHORITY_STATUS_LINES[@]}"
	echo
	leamas ledger render --root "${LEDGER_ROOT}" --view board
	echo
	echo "## Ready work items"
	echo
	leamas ledger render --root "${LEDGER_ROOT}" --view ready
	echo
	echo "## Blocked work items"
	echo
	leamas ledger render --root "${LEDGER_ROOT}" --view blockers
} > "$TMP"

if [ "$CHECK" -eq 1 ]; then
	if [ ! -f "$OUT" ]; then
		echo "DRIFT: generated board missing at ${OUT}" >&2
		exit 1
	fi
	# The drift report is written beside the scratch file so it honours the
	# same portable temporary directory.
	DRIFT="${TMP}.drift"
	if ! diff -u "$OUT" "$TMP" > "$DRIFT" 2>&1; then
		echo "DRIFT: generated board does not match the canonical ledger:" >&2
		head -40 "$DRIFT" >&2
		exit 1
	fi
	rm -f "$DRIFT"
	echo "OK: generated board matches the canonical ledger"
	exit 0
fi

mkdir -p "$(dirname "$OUT")"
cp "$TMP" "$OUT"
echo "wrote ${OUT} ($(wc -l < "$OUT") lines, $(wc -c < "$OUT") bytes)"
