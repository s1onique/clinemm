#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C2-C11 W3 qualification driver (evidence script).
# Runs ONLY in isolated /tmp scratch; it never edits a tracked file and never
# touches production. It records honest exits for: the seven P+ semantic
# mutants (M1..M7) plus one harness-level control, the comparator admission
# controls, a fresh replay, and the C9 / C8 / C4 conservation runs.
set -uo pipefail

ROOT=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
BASE=/tmp/c11q/oracle
OUT=/tmp/c11q/w3
BUN=$HOME/.bun/bin/bun
COMP=$ROOT/tools/formal-verification/verification/opd01c9c2c11.p-plus-correspondence-comparator.ts
C9COMP=$ROOT/tools/formal-verification/verification/opd01c9c2c9.correspondence-comparator.ts
EXP=/tmp/c11q/expected.raw
OBS=/tmp/c11q/observed.log
MODEL=opd01c9c2c11.p-plus-decision-terminal-successor.dfy
HARNESS=opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy

rm -rf "$OUT"; mkdir -p "$OUT/mut" "$OUT/ctl"; : > "$OUT/log.txt"
cp "$ROOT/tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.harness.dfy" "$BASE/"
cp "$ROOT/tools/formal-verification/verification/$MODEL" "$BASE/"
cp "$ROOT/tools/formal-verification/verification/$HARNESS" "$BASE/"

say() { echo "$@" >> "$OUT/log.txt"; }

# ---- one substitution in a scratch copy (asserts a UNIQUE match) ----
mutate() { # file old new
  python3 -c 'import sys
p,o,n=sys.argv[1:4]
s=open(p).read()
c=s.count(o)
assert c==1, "MUTATION_ANCHOR_COUNT="+str(c)
open(p,"w").write(s.replace(o,n))' "$1" "$2" "$3"
}

# ---- dafny build of a harness in a scratch dir ----
dbuild() { # dir outbase
  ( cd "$1" && env XDG_CACHE_HOME=/tmp/c11q/nix-cache \
      NODE_PATH="$ROOT/tools/formal-verification/node_modules" \
      nix develop "path:$ROOT/tools/formal-verification" --command \
      dafny build --target:js -o "$2" "$HARNESS" ) > "$1/build.log" 2>&1
}

# ---- node run of a compiled oracle ----
drun() { # dir js outfile
  ( cd "$1" && env XDG_CACHE_HOME=/tmp/c11q/nix-cache \
      NODE_PATH="$ROOT/tools/formal-verification/node_modules" \
      nix develop "path:$ROOT/tools/formal-verification" --command \
      node "$2" ) > "$3" 2>&1
}

# =====================================================================
# 1. SEMANTIC MUTANTS (isolated scratch copies of the verified closure)
# =====================================================================
mutant() { # id desc file old new
  local id=$1 desc=$2 file=$3 old=$4 new=$5
  local d="$OUT/mut/$id"
  rm -rf "$d"; cp -r "$BASE" "$d"
  if ! mutate "$d/$file" "$old" "$new" 2>>"$OUT/log.txt"; then
    say "$id|MUTATION_ANCHOR_FAILED|$desc"
    return
  fi
  # A model-level mutant must be proof-checked: `dafny build --target:js` on the
  # HARNESS does NOT verify the included model modules, so the MODEL is verified
  # explicitly here (a lemma violation is a PROOF KILL).
  ( cd "$d" && env XDG_CACHE_HOME=/tmp/c11q/nix-cache \
      NODE_PATH="$ROOT/tools/formal-verification/node_modules" \
      nix develop "path:$ROOT/tools/formal-verification" --command \
      dafny verify "$MODEL" ) > "$d/verify.log" 2>&1
  local vex=$?
  if [ $vex -ne 0 ]; then
    say "$id|PROOF_KILL|$desc|model_verify_exit=$vex|$(grep -m1 'errors' "$d/verify.log" | tr -d '\r' | cut -c1-120)"
    return
  fi
  if ! dbuild "$d" "$d/c11p"; then
    local v; v=$(grep -m1 'errors' "$d/build.log" | tr -d '\r')
    say "$id|PROOF_KILL|$desc|build_exit=nonzero|$(echo "$v" | cut -c1-120)"
    return
  fi
  if ! drun "$d" "$d/c11p.js" "$d/expected_mut.raw"; then
    say "$id|ORACLE_RUN_FAILED|$desc"
    return
  fi
  "$BUN" "$COMP" "$d/expected_mut.raw" "$OBS" > "$d/verdict.txt" 2>&1
  local cexit=$?
  local st; st=$(grep -m1 '"status"' "$d/verdict.txt" | tr -d ' \r')
  local mm; mm=$(grep -m1 '"mismatches"' "$d/verdict.txt" | tr -d ' \r')
  local pr; pr=$(grep -m1 -o '"problems": \[\]' "$d/verdict.txt" | head -1)
  say "$id|$( [ $cexit -ne 0 ] && echo COMPILED_RED_REJECTED || echo UNREJECTED_SURVIVOR )|$desc|comparator_exit=$cexit|$st|$mm|problems_empty=$( [ -n "$pr" ] && echo yes || echo no )"
}

say "== SEMANTIC MUTANTS =="
mutant M1 "unmatched/request-derived resolution (live-slot precondition removed)" "$MODEL" \
  "if o.c9.approvalSlot == 0 then o" "if false then o"
mutant M2 "duplicate consumption (slot not cleared by the resolve)" "$MODEL" \
  "approvalSlot := 0," "approvalSlot := o.c9.approvalSlot,"
mutant M3 "duplicate matching executor admission (guard dropped)" "$MODEL" \
  "if o.decisionApproved && o.c9.executor == 0 then" "if o.decisionApproved then"
mutant M4 "spurious extra committed write on the same-run continuation" "$MODEL" \
  "emitted := o.c9.emitted + 1," "emitted := o.c9.emitted + 1, normWrites := o.c9.normWrites + 1,"
mutant M5 "incorrect terminal identity admission (owner check dropped)" "$MODEL" \
  "if occ == C5.OwnerOcc(o.c9.comp) && occ != 0 then" "if occ != 0 then"
mutant M6 "wrong terminal phase mapping (yield branch mapped to streaming)" "$MODEL" \
  "phase := PhaseAwaitingFollowup()," "phase := M9.PhaseStreaming(),"
mutant M7 "duplicate effective settlement multiplicity" "$MODEL" \
  "o.terminalRejected, 1, o.settledWlog + [WTerminalYield()])" "o.terminalRejected, 2, o.settledWlog + [WTerminalYield()])"
mutant M8 "harness-level compiled control: settlement boundary not exercised" "$HARNESS" \
  "M.Pos08_Settled()" "M.Pos07_Terminal()"
say ""


# =====================================================================
# 2. COMPARATOR ADMISSION CONTROLS (valid-shaped / malformed observed rows)
# =====================================================================
mkdir -p "$OUT/ctl"
control() { # id desc python-transform-expression
  local id="${1:-?}" desc="${2:-?}" xf="${3:-}"
  if [ -z "$xf" ]; then say "$id|CONTROL_ARITY_FAILED|$desc|argc=$#"; return; fi
  local f="$OUT/ctl/$id.observed.log"
  python3 -c 'import sys,re
src,dst,xf=sys.argv[1:4]
s=open(src).read()
open(dst,"w").write(eval("lambda s: "+xf)(s))' "$OBS" "$f" "$xf" 2>>"$OUT/log.txt" || {
    say "$id|CONTROL_TRANSFORM_FAILED|$desc"; return; }
  "$BUN" "$COMP" "$EXP" "$f" > "$OUT/ctl/$id.verdict.txt" 2>&1
  local cexit=$?
  local st; st=$(grep -m1 '"status"' "$OUT/ctl/$id.verdict.txt" | tr -d ' \r')
  local shape; shape=$(python3 -c 'import json,sys
try:
  d=json.load(open(sys.argv[1]))
  print("rows="+str(len(d.get("rows",[])))+" compared="+str(d.get("comparedFields")))
except Exception: print("rows=unparsable")' "$OUT/ctl/$id.verdict.txt")
  local first; first=$(python3 -c 'import json,sys
try:
  d=json.load(open(sys.argv[1])); p=d.get("problems",[])
  if p: print(p[0][:120])
  else:
    mm=[m for r in d.get("rows",[]) for m in r.get("mismatches",[])]
    print(("mismatch:"+mm[0]["field"]+" exp="+mm[0]["expected"]+" obs="+mm[0]["observed"])[:120] if mm else "no-defect-reported")
except Exception: print("n/a")' "$OUT/ctl/$id.verdict.txt")
  say "$id|$( [ $cexit -ne 0 ] && echo REJECTED || echo ACCEPTED_SURVIVOR )|$desc|exit=$cexit|$st|$shape|$first"
}

say "== COMPARATOR ADMISSION CONTROLS =="
control K01 "duplicate row id" \
  "s.replace('opd01c9c2c11:C11_POS_05_EXECUTOR_ADMITTED', 'opd01c9c2c11:C11_POS_04_APPROVAL_RESOLVED_YES_CONSUMED', 1)"
control K02 "missing required row" \
  "chr(10).join(l for l in s.split(chr(10)) if 'C11_POS_06_SAME_RUN_CONTINUATION' not in l)"
control K03 "extra row outside the roster" \
  "s.replace('OPD01C9C2C11_OBSERVED_ROWS_END', 'opd01c9c2c11:C11_POS_99_EXTRA' + chr(10) + 'OPD01C9C2C11_OBSERVED_ROWS_END', 1)"
control K04 "wrong roster order (two rows swapped)" \
  "s.replace('C11_POS_04_APPROVAL_RESOLVED_YES_CONSUMED','__TMP4__').replace('C11_POS_05_EXECUTOR_ADMITTED','C11_POS_04_APPROVAL_RESOLVED_YES_CONSUMED').replace('__TMP4__','C11_POS_05_EXECUTOR_ADMITTED')"
control K05 "non-natural type in a nat field" \
  "s.replace('|gen=2|', '|gen=x|', 1)"
control K06 "out-of-enum phase value" \
  "s.replace('|phase=streaming|', '|phase=bogus|', 1)"
control K07 "duplicate field key" \
  "s.replace('|gen=2|', '|gen=2|gen=2|', 1)"
control K08 "undeclared extra field" \
  "s.replace('|iterationsStarted=1' + chr(10), '|iterationsStarted=1|extra=1' + chr(10), 1)"
control K09 "stale/collapsed raw identity (approvalRequestId := runId)" \

# =====================================================================
# 3. FRESH REPLAY (fresh Dafny build + fresh real observation, new scratch)
# =====================================================================
say "== FRESH REPLAY =="
R=/tmp/c11q/replay
rm -rf "$R"; mkdir -p "$R"; cp -r "$BASE/." "$R/"
rm -f "$R"/*.js "$R"/c11p* 2>/dev/null
if dbuild "$R" "$R/c11p" && drun "$R" "$R/c11p.js" "$R/expected.raw"; then
  say "R1|REBUILD_OK|fresh dafny build --target:js in /tmp/c11q/replay|js_bytes=$(wc -c < "$R/c11p.js")|js_sha256=$(shasum -a 256 "$R/c11p.js" | cut -d' ' -f1)"
  ( cd "$ROOT" && "$BUN" x vitest run --root apps/vscode \
      src/sdk/__tests__/opd01c9c2c11.p-plus-decision-terminal-correspondence.test.ts ) \
      > "$R/observed.log" 2>&1
  say "R2|VITEST_EXIT=$?|fresh real observation|$(grep -m1 'Tests ' "$R/observed.log" | tr -s ' ' | tr -d '\r')"
  "$BUN" "$COMP" "$R/expected.raw" "$R/observed.log" > "$R/verdict.txt" 2>&1
  local_exit=$?
  say "R3|$( [ $local_exit -eq 0 ] && echo REPLAY_GREEN || echo REPLAY_RED )|fresh comparator|exit=$local_exit|$(grep -m1 '\"status\"' "$R/verdict.txt" | tr -d ' \r')|$(grep -m1 '\"passedFields\"' "$R/verdict.txt" | tr -d ' \r')"
else
  say "R1|REBUILD_FAILED|see $R/build.log"
fi
say ""

# =====================================================================
# 4. CONSERVATION: frozen C9 (8/8 rows, 134 fields), C8, C4 P+
# =====================================================================
say "== CONSERVATION =="
C=/tmp/c11q/c9
rm -rf "$C"; mkdir -p "$C"; cp -r "$BASE/." "$C/"
( cd "$C" && env XDG_CACHE_HOME=/tmp/c11q/nix-cache \
    NODE_PATH="$ROOT/tools/formal-verification/node_modules" \
    nix develop "path:$ROOT/tools/formal-verification" --command \
    dafny build --target:js -o "$C/c9p" opd01c9c2c9.registered-bound-start-successor.harness.dfy ) \
    > "$C/build.log" 2>&1
b9=$?
say "S1|C9_ORACLE_BUILD_EXIT=$b9|$(grep -m1 'verified' "$C/build.log" | tr -d '\r')"
if [ $b9 -eq 0 ]; then
  ( cd "$C" && env XDG_CACHE_HOME=/tmp/c11q/nix-cache \
      NODE_PATH="$ROOT/tools/formal-verification/node_modules" \
      nix develop "path:$ROOT/tools/formal-verification" --command \
      node "$C/c9p.js" ) > "$C/expected_c9.raw" 2>&1
  say "S2|C9_ORACLE_RUN_EXIT=$?|expected rows=$(grep -c 'opd01c9c2c9:C9_' "$C/expected_c9.raw")"
  ( cd "$ROOT" && "$BUN" x vitest run --root apps/vscode \
      src/sdk/__tests__/opd01c9c2c9.registered-bound-start-capture.test.ts ) \
      > "$C/observed_c9.log" 2>&1
  say "S3|C9_WITNESS_EXIT=$?|$(grep -m1 'Tests ' "$C/observed_c9.log" | tr -s ' ' | tr -d '\r')"
  "$BUN" "$C9COMP" "$C/expected_c9.raw" "$C/observed_c9.log" > "$C/verdict_c9.txt" 2>&1
  e9=$?
  say "S4|$( [ $e9 -eq 0 ] && echo C9_CONSERVED_GREEN || echo C9_CONSERVATION_RED )|exit=$e9|$(grep -m1 '\"requiredRows\"' "$C/verdict_c9.txt" | tr -d ' \r')|$(grep -m1 '\"executedRows\"' "$C/verdict_c9.txt" | tr -d ' \r')|$(grep -m1 '\"comparedFields\"' "$C/verdict_c9.txt" | tr -d ' \r')|$(grep -m1 '\"passedFields\"' "$C/verdict_c9.txt" | tr -d ' \r')"
fi
( cd "$ROOT" && "$BUN" x vitest run --root apps/vscode \
    src/sdk/__tests__/opd01c9c2c8.registered-transport-and-bound-start-correspondence.test.ts ) \
    > "$C/c8.log" 2>&1
say "S5|C8_EXIT=$?|$(grep -m1 'Tests ' "$C/c8.log" | tr -s ' ' | tr -d '\r')"
( cd "$ROOT" && "$BUN" x vitest run --root apps/vscode \
    src/sdk/__tests__/opd01c9c2c4.p-interaction-correspondence.test.ts ) \
    > "$C/c4.log" 2>&1
say "S6|C4_EXIT=$?|$(grep -m1 'Tests ' "$C/c4.log" | tr -s ' ' | tr -d '\r')"
say ""

echo "W3_DONE"
cat "$OUT/log.txt"

  "s.replace('\"approvalRequestId\":\"apv1.', '\"approvalRequestId\":\"run_', 1)"
control K10 "valid-shaped wrong owner identity" \
  "s.replace('|ownerOcc=11|', '|ownerOcc=0|', 1)"
control K11 "valid-shaped wrong approval decision" \
  "s.replace('|approved=yes|', '|approved=no|', 1)"
control K12 "valid-shaped wrong terminal writer" \
  "s.replace('|writer=session-event-turn-complete-resumable-straggler-preserve|', '|writer=unknown-legacy-writer|', 1)"
control K13 "duplicate settlement multiplicity (2)" \
  "s.replace('|settlements=1|', '|settlements=2|', 1)"
control K14 "zero settlement (floor violation + mismatch)" \
  "s.replace('|settlements=1|', '|settlements=0|', 1)"
say ""
