#!/usr/bin/env bash
# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C5 — W3 SOURCE GATES on the frozen
# qualification source. Detached so a single gate is not bound by the per-command
# budget; every gate writes its own log and exit code.
set -uo pipefail
ROOT=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
EV="$ROOT/.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C5"
export PATH="$HOME/.bun/bin:/opt/homebrew/bin:/run/current-system/sw/bin:/usr/bin:/bin:/usr/sbin:/sbin"
cd "$ROOT"
{
  echo "SOURCE_HEAD=$(git rev-parse HEAD)"
  echo "SOURCE_TREE=$(git rev-parse HEAD^{tree})"
  echo "BUN=$(command -v bun) $(bun --version)"
  echo "NODE=$(command -v node) $(node --version)"
} > "$EV/logs/source-gate-subject.txt"

bun test tools/formal-verification/gate/vtk-qualify.test.ts > "$EV/logs/gate-regression.log" 2>&1
echo "$?" > "$EV/logs/gate-regression.exit"

(cd "$ROOT/apps/vscode" && bun run lint) > "$EV/logs/vscode-lint.log" 2>&1
echo "$?" > "$EV/logs/vscode-lint.exit"

(cd "$ROOT/apps/vscode" && bun run check-types) > "$EV/logs/vscode-check-types.log" 2>&1
echo "$?" > "$EV/logs/vscode-check-types.exit"

echo DONE > "$EV/logs/w3-source-gates.done"
