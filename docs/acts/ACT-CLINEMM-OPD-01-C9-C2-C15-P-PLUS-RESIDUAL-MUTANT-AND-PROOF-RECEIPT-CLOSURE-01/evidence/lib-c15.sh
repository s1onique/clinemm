#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C2-C15 — SHARED C15-OWNED HELPER LIBRARY (evidence only).
#
# Residual P+ qualification closure. Sourced by the C15 W1..W4 drivers.
# It NEVER edits a tracked production or model file: every mutant lives in an
# independent scratch copy under a UNIQUE outside-repo scratch root.
# PRODUCTION_DELTA=NONE. FORMAL_MODEL_DELTA=NONE. QUALIFICATION-ONLY.
set -uo pipefail

ROOT=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
V="$ROOT/tools/formal-verification/verification"
BUN="$HOME/.bun/bin/bun"
ACTNAME=ACT-CLINEMM-OPD-01-C9-C2-C15-P-PLUS-RESIDUAL-MUTANT-AND-PROOF-RECEIPT-CLOSURE-01
ACT="$ROOT/docs/acts/$ACTNAME"
EV="$ACT/evidence"

# ---- frozen qualification subjects (C11/C12/C9 models, harnesses) -----------
C11_MODEL=opd01c9c2c11.p-plus-decision-terminal-successor.dfy
C11_HARNESS=opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy
C11_COMP=opd01c9c2c11.p-plus-correspondence-comparator.ts
C12_MODEL=opd01c9c2c12.p-plus-executor-admission-successor.dfy
C12_HARNESS=opd01c9c2c12.p-plus-executor-admission-successor.harness.dfy
C12_COMP=opd01c9c2c12.p-plus-correspondence-comparator.ts
C9_MODEL=opd01c9c2c9.registered-bound-start-successor.dfy
C9_HARNESS=opd01c9c2c9.registered-bound-start-successor.harness.dfy
C9_COMP=opd01c9c2c9.correspondence-comparator.ts

# The frozen C12 model bytes this ACT must reproduce byte-exactly.
C12_MODEL_SHA256=f6f9f9d466b1ddf19511d03ae9b4a1dc60832ab52120f5bd52888bc1a4ccbcb6
C12_HARNESS_SHA256=17b4562d6d973f1f5b7269cc3303922b39c30f12852ab50cd4fabb4c1d292ff2
C11_MODEL_SHA256=6f1a288693c29a9d39eb138c8beddee7454e204b3a2e01f038265a91aeaae1cc
C11_HARNESS_SHA256=cb876eecfb5ec549970ee6a6b36eb0fbd895929c73a5d6875d28160cb310bbd7

# The unique outside-repo scratch root (created by the caller with mktemp -d).
: "${SCRATCH:?SCRATCH must be set to a fresh unique outside-repo directory}"
CACHE="$SCRATCH/nix-cache"

say() { printf '%s\n' "$*"; }

# ---- one substitution in a scratch copy; asserts a UNIQUE anchor match ----
mutate() { # file old new
  python3 - "$1" "$2" "$3" <<'PY'
import sys
p, o, n = sys.argv[1:4]
s = open(p, encoding="utf-8").read()
c = s.count(o)
if c != 1:
    print("MUTATION_ANCHOR_COUNT=" + str(c))
    sys.exit(3)
open(p, "w", encoding="utf-8").write(s.replace(o, n))
print("MUTATION_ANCHOR_COUNT=1")
PY
}

# ---- FAIL-CLOSED classifier: a nonzero exit is NOT by itself a kill ----
# usage: classify <logfile> <exit_code>  -> prints one token on stdout
classify() {
  python3 - "$1" "$2" <<'PY'
import re, sys
log = open(sys.argv[1], encoding="utf-8", errors="replace").read()
code = int(sys.argv[2])

# Any parse / resolution / type / tool failure is an INVALID TEST, never a kill.
bad = re.search(
    r"resolution failed|Resolution failed|syntax error|ParserException"
    r"|is not a|does not exist|Unable to|Error: Cannot|unresolved identifier"
    r"|timed out|time limit|Permission denied|No such file|command not found",
    log,
)
summary = re.search(r"verifier finished with (\d+) verified, (\d+) error", log)
errors = int(summary.group(2)) if summary else None

if code == 0:
    print("NOT_REJECTED")
elif bad and (errors in (None, 0)):
    print("INVALID_TEST")
elif errors is not None and errors > 0:
    print("PROOF_KILL")
else:
    print("INVALID_TEST")
PY
}

# ---- run one dafny subcommand inside a scratch dir, capture exit + log ----
# usage: drun_dafny <dir> <logfile> <subcommand> <target> [extra args...]
drun_dafny() {
  local d="$1" log="$2" sub="$3" tgt="$4"; shift 4
  ( cd "$d" && env XDG_CACHE_HOME="$CACHE" \
      NODE_PATH="$ROOT/tools/formal-verification/node_modules" \
      nix develop "path:$ROOT/tools/formal-verification" --command \
      dafny "$sub" "$@" "$tgt" ) > "$log" 2>&1
  return $?
}

# ---- run node on a compiled oracle in a scratch dir ----
# usage: drun_node <dir> <js> <outfile>
drun_node() {
  local d="$1" js="$2" out="$3"
  ( cd "$d" && env XDG_CACHE_HOME="$CACHE" \
      NODE_PATH="$ROOT/tools/formal-verification/node_modules" \
      nix develop "path:$ROOT/tools/formal-verification" --command \
      node "$js" ) > "$out" 2>&1
  return $?
}

# ---- fresh copy of the CURRENT include-closure reachable from one root model ----
# usage: stage_closure <destdir> <root-file-name relative to $V>
stage_closure() {
  local dest="$1" root="$2"
  mkdir -p "$dest"
  python3 - "$V" "$dest" "$root" <<'PY'
import os, re, shutil, sys
V, DEST, ROOTFILE = sys.argv[1], sys.argv[2], sys.argv[3]
seen, order = set(), []
def walk(n):
    if n in seen:
        return
    seen.add(n)
    order.append(n)
    src = os.path.join(V, n)
    if not os.path.isfile(src):
        print("MISSING_CLOSURE_MEMBER=" + n)
        sys.exit(4)
    for inc in re.findall(r'^include "([^"]+)"', open(src, encoding="utf-8").read(), re.M):
        walk(inc)
walk(ROOTFILE)
for n in order:
    shutil.copy2(os.path.join(V, n), os.path.join(DEST, n))
for n in order:
    print(n)
PY
}

# ---- closure identity: name + sha256 for every member, stable order ----
# usage: closure_digest <root-file-name relative to $V>
closure_digest() {
  python3 - "$V" "$1" <<'PY'
import hashlib, os, re, sys
V, ROOTFILE = sys.argv[1], sys.argv[2]
seen, order = set(), []
def walk(n):
    if n in seen:
        return
    seen.add(n)
    order.append(n)
    src = os.path.join(V, n)
    if not os.path.isfile(src):
        print("MISSING_CLOSURE_MEMBER=" + n)
        sys.exit(4)
    for inc in re.findall(r'^include "([^"]+)"', open(src, encoding="utf-8").read(), re.M):
        walk(inc)
walk(ROOTFILE)
h = hashlib.sha256()
for n in sorted(order):
    d = hashlib.sha256(open(os.path.join(V, n), "rb").read()).hexdigest()
    print("%s  %s" % (d, n))
    h.update(("%s:%s\n" % (n, d)).encode())
print("CLOSURE_COUNT=%d" % len(order))
print("CLOSURE_SET_SHA256=%s" % h.hexdigest())
PY
}

fieldcount() { # <rawfile> -> total field count over opd01c9c2c11 rows
  python3 - "$1" <<'PY'
import sys
n = 0
rows = 0
for line in open(sys.argv[1], encoding="utf-8"):
    line = line.strip()
    if not line.startswith("opd01c9c2c11:"):
        continue
    rows += 1
    n += len(line.split("|")) - 1
print("rows=%d fields=%d" % (rows, n))
PY
}
