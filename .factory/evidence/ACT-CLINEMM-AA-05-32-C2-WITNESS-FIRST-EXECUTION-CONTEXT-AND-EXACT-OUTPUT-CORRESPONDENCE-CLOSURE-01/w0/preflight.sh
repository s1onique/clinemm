#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-32-C2 — W0 route preflight (read-only w.r.t. production).
# Resolves the execution route ANEW for this assigned checkout. Writes only
# below this ACT's own evidence root.
set -uo pipefail
ROOT="/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
EV="$ROOT/.factory/evidence/ACT-CLINEMM-AA-05-32-C2-WITNESS-FIRST-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-CORRESPONDENCE-CLOSURE-01"
NODE="$(ls -d /nix/store/*nodejs-22.22.3*/bin/node 2>/dev/null | head -1)"

echo "== assigned checkout =="
echo "ROOT=$ROOT"
echo "HEAD=$(git -C "$ROOT" rev-parse HEAD 2>/dev/null || echo ABSENT)"
echo "TREE=$(git -C "$ROOT" rev-parse HEAD^{tree} 2>/dev/null || echo ABSENT)"
echo "BRANCH=$(git -C "$ROOT" rev-parse --abbrev-ref HEAD 2>/dev/null || echo ABSENT)"

echo "== host shell tool route =="
echo "PATH_NODE=$(command -v node || echo ABSENT)"
echo "PATH_BUN=$(command -v bun || echo ABSENT)"
echo "OFFPATH_BUN=$("$HOME/.bun/bin/bun" --version 2>/dev/null || echo ABSENT)"
echo "PATH_DAFNY=$(command -v dafny || echo ABSENT)"
echo "DAFNY_VERSION=$(dafny --version 2>/dev/null || echo ABSENT)"
echo "PYTHON=$(python3 --version 2>/dev/null || echo ABSENT)"
echo "GIT=$(git --version 2>/dev/null || echo ABSENT)"

echo "== pinned runtime resolved ANEW =="
echo "NODE_PATH=$NODE"
echo "NODE_VERSION=$("$NODE" --version 2>/dev/null || echo ABSENT)"
echo "PINNED_BUN_MANIFEST=$(grep -m1 '\"packageManager\"' "$ROOT/package.json" 2>/dev/null || echo ABSENT)"

echo "== incumbent vitest runner presence in THIS checkout =="
ls -l "$ROOT/node_modules/vitest/vitest.mjs" 2>&1 || true
ls -l "$ROOT/apps/vscode/vitest.config.ts" 2>&1 || true
ls -l "$ROOT/apps/vscode/node_modules/.bin/vitest" 2>&1 || true

echo "== fixed-check containment shape (shell:false, fixed argv) =="
"$NODE" -e '
const cp = require("node:child_process");
const r = cp.execFileSync("/bin/echo", ["child-started"], { shell: false, env: { PATH: "/usr/bin:/bin" } });
console.log("CHILD_STDOUT=" + r.toString("utf8").trim());
console.log("NOTE=this is the execFile(shell:false) shape only; the authoritative real-seam fixed-check proof is the W1 witness execution");
'

echo "== end =="