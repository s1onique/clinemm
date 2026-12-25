#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 -- gate-owned FRESH build+run of the
# C11 corrected-relation oracle (qualification-only plumbing).
#
#   nix develop path:./tools/formal-verification --command \
#     bash tools/formal-verification/verification/opd01c9c1c13.c11-oracle-receipt.sh <receipt.json> [scratch-dir]
#
# Run from the repository root inside the pinned incumbent nix shell. The
# harness is compiled into a FRESH private scratch directory every invocation
# (never a shared /tmp/opd11-scratch path, never the committed fixture) and
# executed with Node using the existing tools/formal-verification/node_modules
# resolution. Every identity the comparator binds is recorded verbatim.
set -uo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
OUT="${1:?usage: opd01c9c1c13.c11-oracle-receipt.sh <receipt.json> [scratch-dir]}"
SCRATCH="${2:-$(mktemp -d "${TMPDIR:-/tmp}/opd01c9c1c13-XXXXXX")}"
mkdir -p "$(dirname "$OUT")" "$SCRATCH"

MODEL="$ROOT/tools/formal-verification/verification/opd01c9c1c10.composed-owner-lifecycle.dfy"
HARNESS="$ROOT/tools/formal-verification/verification/opd01c9c1c13.harness.dfy"
JS="$SCRATCH/opd01c9c1c13.js"
BUILD_LOG="$SCRATCH/build.log"
RAW="$SCRATCH/raw-stdout.txt"

for f in "$MODEL" "$HARNESS"; do
  [ -f "$f" ] || { echo "FATAL: missing input $f" >&2; exit 3; }
done

DAFNY_BIN="${DAFNY:-dafny}"
NODE_BIN="${NODE:-node}"
# The Dafny JS backend itself shells out to Node while emitting the JS target,
# and the emitted JS requires `bignumber.js`; the existing resolution is the
# incumbent tools/formal-verification/node_modules store (no install).
export NODE_PATH="$ROOT/tools/formal-verification/node_modules"
command -v "$DAFNY_BIN" >/dev/null 2>&1 || { echo "FATAL: dafny not on PATH (run inside the pinned nix shell)" >&2; exit 3; }
command -v "$NODE_BIN" >/dev/null 2>&1 || { echo "FATAL: node not on PATH (run inside the pinned nix shell)" >&2; exit 3; }

"$DAFNY_BIN" build --target:js "$HARNESS" -o "$JS" >"$BUILD_LOG" 2>&1
BUILD_EXIT=$?
if [ "$BUILD_EXIT" -ne 0 ] || [ ! -f "$JS" ]; then
  echo "FATAL: dafny build failed (exit $BUILD_EXIT)" >&2
  tail -40 "$BUILD_LOG" >&2
  exit 3
fi

NODE_PATH="$ROOT/tools/formal-verification/node_modules" "$NODE_BIN" "$JS" >"$RAW" 2>"$SCRATCH/node-stderr.txt"
NODE_EXIT=$?

ACT_ID="ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13" \
  OUT="$OUT" ROOT="$ROOT" SCRATCH="$SCRATCH" JS="$JS" MODEL="$MODEL" HARNESS="$HARNESS" \
  RAW="$RAW" NODE_EXIT="$NODE_EXIT" BUILD_EXIT="$BUILD_EXIT" NODE_BIN="$NODE_BIN" \
  DAFNY_BIN="$DAFNY_BIN" "$NODE_BIN" - <<'NODE_EOF'
const { createHash } = require("node:crypto")
const { readFileSync, statSync, writeFileSync } = require("node:fs")
const { execFileSync } = require("node:child_process")
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex")
const env = process.env
const rawStdout = readFileSync(env.RAW, "utf8")
const version = (bin) => {
  try {
    return execFileSync(bin, ["--version"], { encoding: "utf8" }).trim()
  } catch {
    return "unavailable"
  }
}
const receipt = {
  actId: env.ACT_ID,
  generatedAt: new Date().toISOString(),
  argv: [env.NODE_BIN, env.JS],
  nodePath: "NODE_PATH=" + env.ROOT + "/tools/formal-verification/node_modules",
  nodeExit: Number(env.NODE_EXIT),
  buildExit: Number(env.BUILD_EXIT),
  nodeVersion: version(env.NODE_BIN),
  dafnyVersion: version(env.DAFNY_BIN),
  modelPath: env.MODEL,
  modelSha256: sha(env.MODEL),
  harnessPath: env.HARNESS,
  harnessSha256: sha(env.HARNESS),
  compiledJsPath: env.JS,
  compiledJsSize: statSync(env.JS).size,
  compiledJsSha256: sha(env.JS),
  scratchDir: env.SCRATCH,
  rawStdoutSha256: createHash("sha256").update(rawStdout).digest("hex"),
  rawStdout,
}
writeFileSync(env.OUT, JSON.stringify(receipt, null, 2) + "\n")
NODE_EOF
ASSEMBLE_EXIT=$?
if [ "$ASSEMBLE_EXIT" -ne 0 ]; then
  echo "FATAL: receipt assembly failed ($ASSEMBLE_EXIT)" >&2
  exit 3
fi
echo "C13_ORACLE_RECEIPT=$OUT"
echo "C13_ORACLE_NODE_EXIT=$NODE_EXIT"
exit "$NODE_EXIT"
