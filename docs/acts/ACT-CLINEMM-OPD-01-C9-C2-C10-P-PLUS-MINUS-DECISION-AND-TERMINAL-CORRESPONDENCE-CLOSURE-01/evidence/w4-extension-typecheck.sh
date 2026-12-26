#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C2-C10 -- bounded extension-typecheck gate runner.
# Runs the canonical apps/vscode `check-types` script with bun/bunx on PATH.
set -u
cd "$(dirname "$0")/../../../.." || exit 2
REPO_ROOT="$(pwd)"
export PATH="$HOME/.bun/bin:$PATH"
echo "=== subject"
echo "head=$(git rev-parse HEAD)"
echo "tree=$(git rev-parse 'HEAD^{tree}')"
echo "=== bun $(command -v bun) $(bun --version)"
echo "=== check-types (apps/vscode)"
cd "$REPO_ROOT/apps/vscode" || exit 2
bun run check-types
echo "check_types_exit=$?"
