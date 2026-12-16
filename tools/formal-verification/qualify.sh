#!/usr/bin/env bash
# VTK-03 W1/W9 — the qualification gate ENTRY POINT.
#
#   nix develop path:./tools/formal-verification \
#     --command bash tools/formal-verification/qualify.sh [--adversarial] [--kernel <id>]
#
# The gate itself is tools/formal-verification/gate/vtk-qualify.ts, run by bun.
# Keeping ONE entry point preserves the incumbent command contract while the
# fail-closed logic lives in a language that can express it honestly.
#
# TRUSTED COMPUTING BASE: the gate, its committed frozen contract references, the
# committed reference mutation fixtures, the pinned lsc translator, Dafny,
# Boogie and the effective SMT solver.
set -uo pipefail
ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)

BUN=$(command -v bun 2>/dev/null || true)
[ -z "$BUN" ] && [ -x "$HOME/.bun/bin/bun" ] && BUN="$HOME/.bun/bin/bun"
if [ -z "$BUN" ]; then
  echo "FATAL: bun is required to run the gate (it executes the production side)." >&2
  exit 2
fi

for t in dafny node; do
  if ! command -v "$t" >/dev/null 2>&1; then
    echo "FATAL: required tool '$t' is not on PATH." >&2
    echo "Run inside: nix develop path:./tools/formal-verification" >&2
    exit 2
  fi
done

exec "$BUN" "$ROOT/tools/formal-verification/gate/vtk-qualify.ts" "$@"
