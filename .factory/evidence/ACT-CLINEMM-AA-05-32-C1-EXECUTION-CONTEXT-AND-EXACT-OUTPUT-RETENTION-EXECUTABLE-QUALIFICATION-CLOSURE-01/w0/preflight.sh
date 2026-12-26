#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-32-C1 — W0 preflight: prove the qualification execution route.
# Read-only w.r.t. production. Writes only below this ACT's evidence root.
set -uo pipefail
ROOT="/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"
EV="$ROOT/.factory/evidence/ACT-CLINEMM-AA-05-32-C1-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-EXECUTABLE-QUALIFICATION-CLOSURE-01"
NODE="/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node"

echo "== host shell =="
echo "PATH_NODE=$(command -v node || echo ABSENT)"
echo "PATH_BUN=$(command -v bun || echo ABSENT)"
echo "OFFPATH_BUN=$($HOME/.bun/bin/bun --version 2>/dev/null || echo ABSENT)"
echo "PATH_DAFNY=$(command -v dafny || echo ABSENT)"
echo "DAFNY_VERSION=$(dafny --version 2>/dev/null || echo ABSENT)"
echo "PYTHON=$(python3 --version 2>/dev/null || echo ABSENT)"
echo "GIT=$(git --version 2>/dev/null || echo ABSENT)"

echo "== pinned nix devShell (offline) =="
echo "NODE22=$("$NODE" --version 2>/dev/null || echo ABSENT)"

echo "== disposable child start (real execFile, no simulation) =="
"$NODE" -e '
const cp = require("node:child_process");
const r = cp.execFileSync("/bin/echo", ["child-started"]);
console.log("CHILD_STDOUT=" + r.toString("utf8").trim());
'

echo "== vitest presence =="
ls -l "$ROOT/node_modules/vitest/vitest.mjs" 2>&1 || true
ls -l "$ROOT/apps/vscode/node_modules/.bin/vitest" 2>&1 || true

echo "== end =="
