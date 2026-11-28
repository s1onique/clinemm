#!/usr/bin/env bash
#
# ACT-CLINEMM-FWL-CUTOVER-AND-OPERATIONAL-INTEGRATION-01 — generated navigation board.
#
# Renders the CANONICAL Factory Work Ledger into a compact, READ-ONLY navigation
# board. This is a DERIVED PROJECTION, not a second mutable authority.
#
#   - It is GENERATED. Never hand-edit it.
#   - It is REGENERATED from the ledger, so it cannot drift from the truth.
#   - Until the operator approves the authority cutover, the LEGACY Markdown
#     board (.factory/epic-board.md + .factory/epics/*.md) remains the
#     authoritative mutable work state.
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

TMP="$(mktemp -t fwl-board.XXXXXX)"
trap 'rm -f "$TMP"' EXIT

{
	echo "# Factory Work Ledger — generated navigation board"
	echo
	echo "<!-- GENERATED FILE — DO NOT EDIT. -->"
	echo "<!-- Source of truth: .leamas/ledger/ (canonical records) -->"
	echo "<!-- Regenerate: factory/scripts/fwl/ledger-render-board.sh -->"
	echo "<!-- Authority status: the legacy Markdown board remains authoritative"
	echo "     until the operator explicitly approves the authority cutover. -->"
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
	if ! diff -u "$OUT" "$TMP" > /tmp/fwl-board-drift.$$ 2>&1; then
		echo "DRIFT: generated board does not match the canonical ledger:" >&2
		head -40 /tmp/fwl-board-drift.$$ >&2
		rm -f "/tmp/fwl-board-drift.$$"
		exit 1
	fi
	rm -f "/tmp/fwl-board-drift.$$"
	echo "OK: generated board matches the canonical ledger"
	exit 0
fi

mkdir -p "$(dirname "$OUT")"
cp "$TMP" "$OUT"
echo "wrote ${OUT} ($(wc -l < "$OUT") lines, $(wc -c < "$OUT") bytes)"
