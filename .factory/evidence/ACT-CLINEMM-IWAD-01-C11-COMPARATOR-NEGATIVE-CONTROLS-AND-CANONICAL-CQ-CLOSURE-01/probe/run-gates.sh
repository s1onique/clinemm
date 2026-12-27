#!/usr/bin/env bash
# ACT-CLINEMM-IWAD-01-C11 — W4 mandatory gate runner (single-command entrypoint).
# Usage: run-gates.sh <hygiene|typecheck>
set -u
REPO="/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
BUN="$HOME/.bun/bin/bun"
export PATH="/opt/homebrew/bin:$PATH"
cd "$REPO" || exit 90
case "$1" in
  hygiene)
    "$BUN" factory/scripts/check-repository-hygiene.ts
    echo "HYGIENE_EXIT=$?"
    ;;
  typecheck)
    cd "$REPO/apps/vscode" || exit 90
    "$BUN" run check-types
    echo "TYPECHECK_EXIT=$?"
    ;;
  *)
    echo "unknown gate $1"; exit 2
    ;;
esac
