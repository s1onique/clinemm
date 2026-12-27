#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C2-C15 W1 — THE REPLACEMENT M3 (M3R) SEMANTIC PROOF KILL.
#
# The C14 seal accepted six kills ([M1,M5,M2,M4,M6,M7]) and its seal-c14.py
# asserted `mutants6Kills == 6`; the mandatory seven-class roster was NEVER
# satisfied because the C12 additive replacement M3R was never executed in C14.
# This driver executes exactly that missing required experiment, following the
# already-qualified C12 recipe (C12_ACT/evidence/w1b-c12-successor.sh):
#
#   1. stage the C12 include-closure byte-exact OUTSIDE the repo,
#   2. positive control: dafny verify the C12 model and C12 harness (exit 0),
#   3. in a SEPARATE scratch copy, remove ONLY the duplicate guard from the
#      additive admission count (unique anchor),
#   4. dafny verify the MUTATED C12 model and require a real nonzero
#      verification-failure exit with the named intended postcondition error,
#   5. restore/reset: prove the repository closure is byte-unchanged.
#
# usage: w1-m3r.sh <unique outside-repo scratch root> <out-dir>
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SCRATCH="${1:?usage: w1-m3r.sh <scratch root> <out-dir>}"
OUTARG="${2:?usage: w1-m3r.sh <scratch root> <out-dir>}"
. "$HERE/lib-c15.sh"

OUT="$SCRATCH/w1"
rm -rf "$OUT"; mkdir -p "$OUT/base" "$OUT/mut"
LOG="$OUT/w1.log"; : > "$LOG"
BUN="$HOME/.bun/bin/bun"

say "ACT=$ACTNAME" >> "$LOG"
say "SCRATCH=$SCRATCH" >> "$LOG"
say "CWD_AT_DRIVER_START=$(pwd)" >> "$LOG"
say "SOURCE_HEAD=$(cd "$ROOT" && git rev-parse HEAD)" >> "$LOG"
say "SOURCE_TREE=$(cd "$ROOT" && git rev-tree 2>/dev/null || (cd "$ROOT" && git rev-parse HEAD^{tree}))" >> "$LOG"

# ---- frozen subject identity must hold BEFORE anything runs ----
for pair in "model:$V/$C12_MODEL:$C12_MODEL_SHA256" "harness:$V/$C12_HARNESS:$C12_HARNESS_SHA256" \
            "c11model:$V/$C11_MODEL:$C11_MODEL_SHA256" "c11harness:$V/$C11_HARNESS:$C11_HARNESS_SHA256"; do
  kind="${pair%%:*}"; rest="${pair#*:}"; path="${rest%%:*}"; want="${rest##*:}"
  got=$(shasum -a 256 "$path" | cut -d' ' -f1)
  if [ "$got" = "$want" ]; then say "SUBJECT|$kind|BYTE_IDENTICAL|$got" >> "$LOG"
  else say "SUBJECT|$kind|DRIFT|got=$got|want=$want" >> "$LOG"; echo "SUBJECT_DRIFT_$kind"; exit 7; fi
done

# ---- stage the C12 include-closure outside the repo ----
stage_closure "$OUT/base" "$C12_HARNESS" > "$OUT/closure.txt" || { echo "CLOSURE_STAGE_FAILED"; exit 9; }
say "CLOSURE_ROOT=$C12_HARNESS" >> "$LOG"
say "CLOSURE_MEMBERS=$(grep -c . "$OUT/closure.txt")" >> "$LOG"
closure_digest "$C12_HARNESS" > "$OUT/closure.digest" || exit 9
say "CLOSURE_SET=$(grep '^CLOSURE_SET_SHA256=' "$OUT/closure.digest" | cut -d= -f2)" >> "$LOG"
say "CLOSURE_COUNT=$(grep '^CLOSURE_COUNT=' "$OUT/closure.digest" | cut -d= -f2)" >> "$LOG"

# ---- toolchain identity (actual, from the pinned nix develop environment) ----
( cd "$OUT/base" && env XDG_CACHE_HOME="$CACHE" \
    NODE_PATH="$ROOT/tools/formal-verification/node_modules" \
    nix develop "path:$ROOT/tools/formal-verification" --command bash -c \
    'dp=$(command -v dafny); np=$(command -v node); echo "TOOL_DAFNY_PATH=$dp"; echo "TOOL_DAFNY_VERSION=$($dp --version 2>&1 | head -1)"; echo "TOOL_NODE_PATH=$np"; echo "TOOL_NODE_VERSION=$($np --version)"' ) > "$OUT/toolchain.log" 2>&1
say "TOOLCHAIN_EXIT=$?" >> "$LOG"
cat "$OUT/toolchain.log" >> "$LOG"

# ---- 1. POSITIVE CONTROL: unmutated C12 model + harness verify ----
say "" >> "$LOG"
say "== C12 SUCCESSOR POSITIVE CONTROL (unmutated) ==" >> "$LOG"
for f in "$C12_MODEL" "$C12_HARNESS"; do
  drun_dafny "$OUT/base" "$OUT/base/verify.$f.log" verify "$f"; e=$?
  cls=$(classify "$OUT/base/verify.$f.log" "$e")
  say "C12_BASE|verify|$f|exit=$e|classify=$cls|result=$(grep -m1 'verifier finished' "$OUT/base/verify.$f.log" | tr -d '\r' | cut -c1-140)" >> "$LOG"
done

# ---- 2. M3R: remove ONLY the duplicate guard from the ADDITIVE count ----
say "" >> "$LOG"
say "== M3R (M3 REPLACEMENT): duplicate guard removed from the ADDITIVE admission count ==" >> "$LOG"
d="$OUT/mut/M3R"
cp -r "$OUT/base" "$d"
rm -f "$d"/*.log "$d"/closure.* 2>/dev/null

anchor=$(mutate "$d/$C12_MODEL" \
  "if o.decisionApproved && o.c9.executor == 0 then" \
  "if o.decisionApproved then" 2>&1)
aexit=$?
bsha=$(shasum -a 256 "$OUT/base/$C12_MODEL" | cut -d' ' -f1)
if [ $aexit -ne 0 ]; then
  say "M3R|ANCHOR_FAIL|aexit=$aexit|$anchor" >> "$LOG"
  echo "M3R_ANCHOR_FAIL"; exit 6
fi
msha=$(shasum -a 256 "$d/$C12_MODEL" | cut -d' ' -f1)
say "M3R|EDIT|old=[if o.decisionApproved && o.c9.executor == 0 then]|new=[if o.decisionApproved then]" >> "$LOG"
say "M3R|ANCHOR|$anchor|edits=1|exactly_one_substitution=true" >> "$LOG"
say "M3R|HASH|base_sha256=$bsha|mut_sha256=$msha|bytes_changed=$( [ "$bsha" != "$msha" ] && echo true || echo false )" >> "$LOG"
say "M3R|BYTEDIFF_LINES=$(diff <(fold -w 1000 "$OUT/base/$C12_MODEL") <(fold -w 1000 "$d/$C12_MODEL") | grep -c '^[<>]')" >> "$LOG"

# the mutated copy is verified with the pinned verifier; a nonzero EXIT plus a
# NAMED postcondition error is required. Timeout / crash / parse error is NOT a kill.
drun_dafny "$d" "$d/verify.log" verify "$C12_MODEL"; vex=$?
vcls=$(classify "$d/verify.log" "$vex")
say "M3R|VERIFY|exit=$vex|classify=$vcls|result=$(grep -m1 'verifier finished' "$d/verify.log" | tr -d '\r' | cut -c1-140)" >> "$LOG"
say "M3R|FIRST_ERROR|$(grep -m1 'Error:' "$d/verify.log" | tr -d '\r' | cut -c1-220)" >> "$LOG"
say "M3R|ERROR_LINES=$(grep -c 'Error:' "$d/verify.log")" >> "$LOG"
say "M3R|NAMED_POSTCONDITION_C12_L2=$(grep -c 'C12_L2_AdditiveAdmissionStillAdmitsExactlyOnce' "$d/verify.log")" >> "$LOG"
say "M3R|POSTCONDITION_PHRASE=$(grep -c 'a postcondition could not be proved on this return path' "$d/verify.log")" >> "$LOG"

# A proof-killed model does not build. Record that honestly rather than
# disabling the verifier to manufacture a compiled RED.
drun_dafny "$d" "$d/build.log" build --target:js -o "$d/m3r" "$C12_MODEL"; bex=$?
say "M3R|COMPILED|build_exit=$bex|note=proof-killed model does not compile; verifier is NOT disabled" >> "$LOG"

# ---- 3. RESTORE / RESET: the repository closure must be byte-unchanged ----
say "" >> "$LOG"
say "== REPOSITORY CLOSURE RESTORED / UNTOUCHED ==" >> "$LOG"
( cd "$OUT/base" && shasum -a 256 ./*.dfy | sort -k2 ) > "$OUT/staged.sha256"
if ( cd "$V" && shasum -a 256 -c "$OUT/staged.sha256" > "$OUT/repo-check.log" 2>&1 ); then
  say "REPO_CLOSURE|RESTORED_IDENTICAL|members=$(grep -c . "$OUT/staged.sha256")" >> "$LOG"
else
  say "REPO_CLOSURE|CHECK_FAILED" >> "$LOG"
  grep -v ': OK$' "$OUT/repo-check.log" | head -10 >> "$LOG" 2>&1
fi
say "WORKTREE_DIRTY_LINES=$(cd "$ROOT" && git status --porcelain -- tools/formal-verification | wc -l | tr -d ' ')" >> "$LOG"

# ---- durable copies of the load-bearing logs + machine-readable receipt ----
mkdir -p "$OUTARG"
cp "$OUT/w1.log" "$OUTARG/w1-m3r.log"
cp "$OUT/base/verify.$C12_MODEL.log" "$OUTARG/verify.baseline.c12-model.log"
cp "$OUT/base/verify.$C12_HARNESS.log" "$OUTARG/verify.baseline.c12-harness.log"
cp "$d/verify.log" "$OUTARG/verify.mutated.m3r.log"
cp "$d/build.log" "$OUTARG/build.mutated.m3r.log"
cp "$OUT/closure.digest" "$OUTARG/closure.digest.txt"

python3 - "$OUT" "$OUTARG" "$LOG" <<'PY'
import json, re, sys
out, outarg, logpath = sys.argv[1], sys.argv[2], sys.argv[3]
log = open(logpath, encoding="utf-8").read()

def find(prefix):
    return [l for l in log.splitlines() if l.startswith(prefix)]

def kv(line):
    d = {}
    for part in line.split("|"):
        if "=" in part:
            k, _, v = part.partition("=")
            d[k] = v
    return d

verify = {}
for l in find("M3R|VERIFY|"):
    verify.update(kv(l))
err_line = (find("M3R|FIRST_ERROR|") or [""])[0].partition("|")[2]
m_line = (find("M3R|HASH|") or [""])[0]
build = {}
for l in find("M3R|COMPILED|"):
    build.update(kv(l))

receipt = {
  "mutantId": "M3R",
  "replacesEquivalent": "M3 (C11 saturating admission count, EQUIVALENT_REPLACED)",
  "class": "PROOF_KILL",
  "desc": "duplicate guard dropped on the ADDITIVE admission count (C12 successor)",
  "model": "tools/formal-verification/verification/opd01c9c2c12.p-plus-executor-admission-successor.dfy",
  "edit": {"old": "if o.decisionApproved && o.c9.executor == 0 then",
           "new": "if o.decisionApproved then"},
  "anchorCount": 1,
  "hashLine": m_line,
  "verifyExit": int(verify.get("exit", "NaN")),
  "classify": verify.get("classify"),
  "resultLine": verify.get("result"),
  "firstError": err_line,
  "errorLineCount": int((find("M3R|ERROR_LINES|") or ["|="])[0].split("=")[1]),
  "namedPostconditionC12L2": int((find("M3R|NAMED_POSTCONDITION_C12_L2|") or ["|="])[0].split("=")[1]),
  "postconditionPhraseCount": int((find("M3R|POSTCONDITION_PHRASE|") or ["|="])[0].split("=")[1]),
  "buildExit": int(build.get("build_exit", "NaN")),
  "buildNote": "proof-killed model does not compile; verifier is NOT disabled",
  "freshExecution": True,
  "loggedFrom": logpath,
}
open(outarg + "/w1-m3r-receipt.json", "w", encoding="utf-8").write(
    json.dumps(receipt, indent=1, sort_keys=True) + "\n")
print(json.dumps(receipt, indent=1, sort_keys=True))
PY

echo "W1_M3R_DONE"
cat "$LOG"
