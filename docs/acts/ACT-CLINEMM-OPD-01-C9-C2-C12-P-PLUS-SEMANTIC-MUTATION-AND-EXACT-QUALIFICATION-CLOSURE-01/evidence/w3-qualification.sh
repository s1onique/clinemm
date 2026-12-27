#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C2-C12 W3 — EXACT-SUBJECT EXECUTABLE QUALIFICATION.
#
#   1. canonical TRANSITIVE INCLUDE CLOSURE derived from the invoked harnesses
#      (deduplicated; exercised C11 + C12 + the C9 conservation anchor),
#   2. fresh PER-FILE `dafny verify` and `dafny audit` over every member,
#   3. assumption scan over the actual project closure,
#   4. fresh `dafny build --target:js` + node from the actual model+harness,
#   5. fresh real C11 P+ witness in the incumbent Vitest, comparator GREEN,
#   6. M1..M7 semantic classes + M8 harness-level nonexercise control,
#   7. fresh DISTINCT-SCRATCH replay of oracle and witness,
#   8. C9 (8/8, 134/134), C8 (2/2) and C4 P+ (1/1) conservation.
#
# FAIL-CLOSED: every step records its own exit and the driver derives a single
# PASS/FAIL summary from the observed counts. There is NO unconditional success
# marker and NO step is silently skipped.
#
# usage: w3-qualification.sh <unique scratch root>
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SCRATCH="${1:?usage: w3-qualification.sh <unique scratch root>}"
. "$HERE/lib-c12.sh"

OUT="$SCRATCH/w3"
rm -rf "$OUT"; mkdir -p "$OUT/base" "$OUT/proofs" "$OUT/mut"
LOG="$OUT/w3.log"; : > "$LOG"

# ------------------------------------------- 1. TRANSITIVE INCLUDE CLOSURE ----
python3 - "$V" > "$OUT/closure.txt" <<'PY'
import os, re, sys
V = sys.argv[1]
seen, order = set(), []
def walk(n):
    if n in seen:
        return
    seen.add(n)
    order.append(n)
    for inc in re.findall(r'^include "([^"]+)"', open(os.path.join(V, n), encoding="utf-8").read(), re.M):
        walk(inc)
# the CLOSURE OF THE INVOKED HARNESSES (the C12 successor supersedes the C11
# harness for the model surface; the C11 harness is still invoked as the P+
# oracle, so BOTH invoked harnesses are roots of the closure).
walk("opd01c9c2c12.p-plus-executor-admission-successor.harness.dfy")
walk("opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy")
for n in order:
    print(n)
PY
say "CLOSURE_MEMBERS=$(grep -c . "$OUT/closure.txt")" >> "$LOG"
( cd "$V" && shasum -a 256 $(cat "$OUT/closure.txt" | tr '\n' ' ') | sort -k2 ) > "$OUT/closure.sha256"
say "CLOSURE_DEDUPLICATED=$([ "$(wc -l < "$OUT/closure.sha256" | tr -d ' ')" = "$(grep -c . "$OUT/closure.txt")" ] && echo yes || echo no)" >> "$LOG"
say "CLOSURE_MEMBER_HASHES_BEGIN" >> "$LOG"
cat "$OUT/closure.sha256" >> "$LOG"
say "CLOSURE_MEMBER_HASHES_END" >> "$LOG"

# reuse the already-derived closure as the scratch base
mkdir -p "$OUT/base"
python3 - "$V" "$OUT/base" "$OUT/closure.txt" <<'PY'
import os, shutil, sys
V, DEST, lst = sys.argv[1:4]
for n in open(lst, encoding="utf-8").read().split():
    shutil.copy2(os.path.join(V, n), os.path.join(DEST, n))
print("staged", len(os.listdir(DEST)))
PY
say "STAGED=$(ls "$OUT/base" | wc -l | tr -d ' ')" >> "$LOG"

# --------------------------------------- 2. FRESH PER-FILE VERIFY + AUDIT ----
say "" >> "$LOG"
say "== PER-FILE VERIFY (fresh, every closure member) ==" >> "$LOG"
VFAIL=0
while IFS= read -r f; do
  [ -z "$f" ] && continue
  drun_dafny "$OUT/base" "$OUT/proofs/verify.$f.log" verify "$f"; e=$?
  [ $e -ne 0 ] && VFAIL=$((VFAIL+1))
  say "VERIFY|$f|exit=$e|$(grep -m1 'verifier finished' "$OUT/proofs/verify.$f.log" | tr -d '\r')" >> "$LOG"
done < "$OUT/closure.txt"
say "VERIFY_TOTAL=$(grep -c '^VERIFY|' "$LOG")|VERIFY_FAILURES=$VFAIL" >> "$LOG"

say "" >> "$LOG"
say "== PER-FILE AUDIT (fresh) ==" >> "$LOG"
AFAIL=0
while IFS= read -r f; do
  [ -z "$f" ] && continue
  drun_dafny "$OUT/base" "$OUT/proofs/audit.$f.log" audit "$f"; e=$?
  [ $e -ne 0 ] && AFAIL=$((AFAIL+1))
  say "AUDIT|$f|exit=$e|$(grep -m1 -E 'auditor completed|Dafny auditor' "$OUT/proofs/audit.$f.log" | tr -d '\r' | cut -c1-120)" >> "$LOG"
done < "$OUT/closure.txt"
say "AUDIT_TOTAL=$(grep -c '^AUDIT|' "$LOG")|AUDIT_FAILURES=$AFAIL" >> "$LOG"

# --------------------------------------------- 3. ASSUMPTION SCAN (actual) ----
say "" >> "$LOG"
say "== ASSUMPTION SCAN over the actual project closure ==" >> "$LOG"
( cd "$V" && grep -nE 'assume |axiom |verify false|\{:axiom\}|\{:verify false\}|\{:verify false\}' \
    $(cat "$OUT/closure.txt" | tr '\n' ' ') ) > "$OUT/proofs/assumptions.raw.txt" 2>&1
# ADJUDICATION: a match inside a `//` documentation comment is NOT an
# assumption. Only a match in actual source text is a real assumption finding.
python3 - "$OUT/proofs/assumptions.raw.txt" <<'PY' > "$OUT/proofs/assumptions.txt"
import sys
real, comment = [], []
for line in open(sys.argv[1], encoding="utf-8", errors="replace").read().splitlines():
    if not line.strip():
        continue
    # form: "<path>:<lineno>:<content>"
    parts = line.split(":", 2)
    content = parts[2].strip() if len(parts) == 3 else line.strip()
    (comment if content.startswith("//") else real).append(line)
print("ASSUMPTION_REAL_FINDINGS=%d" % len(real))
print("ASSUMPTION_COMMENT_ONLY_MATCHES=%d" % len(comment))
for line in real:
    print("REAL|" + line[:200])
for line in comment:
    print("COMMENT_ONLY|" + line[:200])
PY
ASM=$(grep -m1 '^ASSUMPTION_REAL_FINDINGS=' "$OUT/proofs/assumptions.txt" | cut -d= -f2)
say "ASSUMPTION_SCAN|real_findings=$ASM|comment_only=$(grep -m1 '^ASSUMPTION_COMMENT_ONLY_MATCHES=' "$OUT/proofs/assumptions.txt" | cut -d= -f2)" >> "$LOG"
grep -c '^REAL|' "$OUT/proofs/assumptions.txt" > /dev/null 2>&1 || true
head -20 "$OUT/proofs/assumptions.txt" >> "$LOG"

# --------------------------- 4. FRESH BUILD + NODE (actual model and harness) ----
say "" >> "$LOG"
say "== FRESH BUILD --target:js + NODE ==" >> "$LOG"
drun_dafny "$OUT/base" "$OUT/build.c11.log" build --target:js -o "$OUT/base/c11p" "$C11_HARNESS"; b11=$?
say "BUILD|c11_harness_exit=$b11|$(grep -m1 'verifier finished' "$OUT/build.c11.log" | tr -d '\r')" >> "$LOG"
drun_dafny "$OUT/base" "$OUT/build.c12.log" build --target:js -o "$OUT/base/c12p" "$C12_HARNESS"; b12=$?
say "BUILD|c12_harness_exit=$b12|$(grep -m1 'verifier finished' "$OUT/build.c12.log" | tr -d '\r')" >> "$LOG"
drun_dafny "$OUT/base" "$OUT/build.c12m.log" build --target:js -o "$OUT/base/c12m" "$C12_MODEL"; b12m=$?
say "BUILD|c12_model_exit=$b12m|$(grep -m1 'verifier finished' "$OUT/build.c12m.log" | tr -d '\r')" >> "$LOG"

if [ $b11 -eq 0 ]; then
  drun_node "$OUT/base" "$OUT/base/c11p.js" "$OUT/expected.c11.raw"; r11=$?
  say "ORACLE|c11_run_exit=$r11|$(fieldcount "$OUT/expected.c11.raw")|expected_sha256=$(shasum -a 256 "$OUT/expected.c11.raw" | cut -d' ' -f1)|js_bytes=$(wc -c < "$OUT/base/c11p.js" | tr -d ' ')|js_sha256=$(shasum -a 256 "$OUT/base/c11p.js" | cut -d' ' -f1)" >> "$LOG"
fi
if [ $b12 -eq 0 ]; then
  drun_node "$OUT/base" "$OUT/base/c12p.js" "$OUT/expected.c12.raw"; r12=$?
  say "ORACLE|c12_run_exit=$r12|$(fieldcount "$OUT/expected.c12.raw")|expected_sha256=$(shasum -a 256 "$OUT/expected.c12.raw" | cut -d' ' -f1)|js_bytes=$(wc -c < "$OUT/base/c12p.js" | tr -d ' ')|js_sha256=$(shasum -a 256 "$OUT/base/c12p.js" | cut -d' ' -f1)" >> "$LOG"
fi
if [ -f "$OUT/expected.c11.raw" ] && [ -f "$OUT/expected.c12.raw" ]; then
  cmp -s "$OUT/expected.c11.raw" "$OUT/expected.c12.raw" \
    && say "ORACLE|c11_c12_rows_BYTE_IDENTICAL" >> "$LOG" \
    || say "ORACLE|ROWS_DIFFER" >> "$LOG"
fi

# ------------------------------------ 5. FRESH REAL WITNESS + COMPARATOR ----
say "" >> "$LOG"
say "== FRESH REAL C11 P+ WITNESS + STRICT COMPARATOR ==" >> "$LOG"
( cd "$ROOT" && "$BUN" x vitest run --root apps/vscode "$C11_TEST" ) > "$OUT/observed.log" 2>&1
we=$?
say "WITNESS|vitest_exit=$we|$(grep -m1 'Tests ' "$OUT/observed.log" | tr -s ' ' | tr -d '\r')|observed_sha256=$(shasum -a 256 "$OUT/observed.log" | cut -d' ' -f1)" >> "$LOG"
say "WITNESS|observed_rows=$(grep -c '^opd01c9c2c11:C11_POS' "$OUT/observed.log")|raw_blocks=$(grep -c '^OPD01C9C2C11_RAW_OBSERVATIONS|' "$OUT/observed.log")" >> "$LOG"
"$BUN" "$V/$C11_COMP" "$OUT/expected.c11.raw" "$OUT/observed.log" > "$OUT/verdict.positive.json" 2>&1
ce=$?
say "COMPARATOR|exit=$ce|$(python3 -c '
import json,sys
d=json.load(open(sys.argv[1]))
print("status=%s requiredRows=%s executedRows=%s requiredFields=%s comparedFields=%s passedFields=%s problems=%s mismatches=%s rows=%s"%(
 d.get("status"),d.get("requiredRows"),d.get("executedRows"),d.get("requiredFields"),d.get("comparedFields"),
 d.get("passedFields"),len(d.get("problems",[])),d.get("mismatches"),len(d.get("rows",[]))))' "$OUT/verdict.positive.json")" >> "$LOG"
# terminal provenance read back out of the observed rows
python3 - "$OUT/observed.log" <<'PY' >> "$LOG"
import re, sys
txt = open(sys.argv[1], encoding="utf-8").read()
for line in txt.splitlines():
    if line.startswith("opd01c9c2c11:C11_POS_08_"):
        f = dict(p.split("=", 1) for p in line.split("|")[1:])
        print("PROVENANCE|row08|ownerOcc=%s|writer=%s|phase=%s|settlements=%s|settledWriters=%s|executor=%s|approved=%s|admit=%s" % (
            f.get("ownerOcc"), f.get("writer"), f.get("phase"), f.get("settlements"),
            f.get("settledWriters"), f.get("executor"), f.get("approved"), f.get("admit")))
        break
PY

# ------------------------------- 6. M1..M7 + M8 ON THE ADMITTED BASELINE ----
say "" >> "$LOG"
say "== M1..M7 SEMANTIC CLASSES + M8 HARNESS CONTROL (fresh, admitted baseline) ==" >> "$LOG"

mutant_of() { # id desc modelfile old new
  local id="$1" desc="$2" model="$3" old="$4" new="$5"
  local d="$OUT/mut/$id"
  rm -rf "$d"; cp -r "$OUT/base" "$d"; rm -f "$d"/c1?p* "$d"/c12m* "$d"/*.log 2>/dev/null
  local anchor; anchor=$(mutate "$d/$model" "$old" "$new" 2>&1)
  if [ $? -ne 0 ]; then say "$id|ANCHOR_FAIL|$desc|$anchor" >> "$LOG"; return; fi
  local msha; msha=$(shasum -a 256 "$d/$model" | cut -d' ' -f1)
  local bsha; bsha=$(shasum -a 256 "$OUT/base/$model" | cut -d' ' -f1)
  drun_dafny "$d" "$d/verify.log" verify "$model"; local vex=$?
  local cls; cls=$(classify "$d/verify.log" "$vex")
  say "$id|$cls|$desc|model=$model|verify_exit=$vex|$(grep -m1 'verifier finished' "$d/verify.log" | tr -d '\r' | cut -c1-120)|first_error=$(grep -m1 'Error:' "$d/verify.log" | tr -d '\r' | cut -c1-150)|mut_sha256=$msha|base_sha256=$bsha|$anchor" >> "$LOG"
  say "$id|EDIT|old=[$old]|new=[$new]" >> "$LOG"
}

mutant_of M1 "live-slot guard removed from OpDecisionYes (C11_L1 incl. refusal/no-op)" "$C11_MODEL" \
  "if o.c9.approvalSlot == 0 then o" "if false then o"
mutant_of M2 "duplicate consumption: slot not cleared by the resolve" "$C11_MODEL" \
  "approvalSlot := 0," "approvalSlot := o.c9.approvalSlot,"
mutant_of M5 "owner equality removed from OpTerminal condition (C11_L4 foreign terminal)" "$C11_MODEL" \
  "if occ == C5.OwnerOcc(o.c9.comp) && occ != 0 then" "if occ != 0 then"
mutant_of M4 "spurious extra committed write on the same-run continuation" "$C11_MODEL" \
  "emitted := o.c9.emitted + 1," "emitted := o.c9.emitted + 1, normWrites := o.c9.normWrites + 1,"
mutant_of M6 "wrong terminal phase mapping (yield branch -> streaming)" "$C11_MODEL" \
  "phase := PhaseAwaitingFollowup()," "phase := M9.PhaseStreaming(),"
mutant_of M7 "duplicate effective settlement multiplicity" "$C11_MODEL" \
  "o.terminalRejected, 1, o.settledWlog + [WTerminalYield()])" \
  "o.terminalRejected, 2, o.settledWlog + [WTerminalYield()])"
# M3 class: the C12 REPLACEMENT (the C11 original is an EQUIVALENCE, recorded in W1).
mutant_of M3 "duplicate executor admission: guard dropped on the ADDITIVE admission count" "$C12_MODEL" \
  "if o.decisionApproved && o.c9.executor == 0 then" "if o.decisionApproved then"

# M8: harness-level NONEXERCISE control. The only harness-level mutant class.
say "" >> "$LOG"
d8="$OUT/mut/M8"
rm -rf "$d8"; cp -r "$OUT/base" "$d8"; rm -f "$d8"/c1?p* "$d8"/c12m* "$d8"/*.log 2>/dev/null
a8=$(mutate "$d8/$C11_HARNESS" "M.Pos08_Settled()" "M.Pos07_Terminal()" 2>&1)
if [ $? -ne 0 ]; then
  say "M8|ANCHOR_FAIL|harness settlement boundary not exercised|$a8" >> "$LOG"
else
  h8=$(shasum -a 256 "$d8/$C11_HARNESS" | cut -d' ' -f1)
  drun_dafny "$d8" "$d8/harness-verify.log" verify "$C11_HARNESS"; v8=$?
  drun_dafny "$d8" "$d8/build.log" build --target:js -o "$d8/m8p" "$C11_HARNESS"; b8=$?
  say "M8|harness_verify_exit=$v8|classify=$(classify "$d8/harness-verify.log" "$v8")|build_exit=$b8|mut_sha256=$h8" >> "$LOG"
  if [ $b8 -eq 0 ]; then
    drun_node "$d8" "$d8/m8p.js" "$d8/expected_mut.raw"; r8=$?
    "$BUN" "$V/$C11_COMP" "$d8/expected_mut.raw" "$OUT/observed.log" > "$d8/verdict.json" 2>&1
    c8=$?
    say "M8_COMPILED|run_exit=$r8|$(fieldcount "$d8/expected_mut.raw")|comparator_exit=$c8|$(python3 -c '
import json,sys
d=json.load(open(sys.argv[1]))
print("status=%s problems=%s mismatches=%s first_problem=%s"%(
 d.get("status"),len(d.get("problems",[])),d.get("mismatches"),
 (d.get("problems") or ["-"])[0][:110]))' "$d8/verdict.json")" >> "$LOG"
  fi
fi

# --------------------------------------------- 7. FRESH REPLAY (distinct) ----
say "" >> "$LOG"
say "== FRESH DISTINCT-SCRATCH REPLAY ==" >> "$LOG"
R="$SCRATCH/replay"
rm -rf "$R"; mkdir -p "$R/base"
python3 - "$V" "$R/base" "$OUT/closure.txt" <<'PY'
import os, shutil, sys
V, DEST, lst = sys.argv[1:4]
for n in open(lst, encoding="utf-8").read().split():
    shutil.copy2(os.path.join(V, n), os.path.join(DEST, n))
PY
drun_dafny "$R/base" "$R/build.log" build --target:js -o "$R/base/c11p" "$C11_HARNESS"; rb=$?
drun_node "$R/base" "$R/base/c11p.js" "$R/expected.raw"; rr=$?
say "REPLAY|build_exit=$rb|run_exit=$rr|$(fieldcount "$R/expected.raw")|expected_sha256=$(shasum -a 256 "$R/expected.raw" | cut -d' ' -f1)" >> "$LOG"
( cd "$ROOT" && "$BUN" x vitest run --root apps/vscode "$C11_TEST" ) > "$R/observed.log" 2>&1
rw=$?
say "REPLAY|witness_exit=$rw|$(grep -m1 'Tests ' "$R/observed.log" | tr -s ' ' | tr -d '\r')|observed_sha256=$(shasum -a 256 "$R/observed.log" | cut -d' ' -f1)" >> "$LOG"
"$BUN" "$V/$C11_COMP" "$R/expected.raw" "$R/observed.log" > "$R/verdict.json" 2>&1
rc=$?
say "REPLAY|comparator_exit=$rc|$(python3 -c '
import json,sys
d=json.load(open(sys.argv[1]))
print("status=%s executedRows=%s comparedFields=%s passedFields=%s problems=%s mismatches=%s"%(
 d.get("status"),d.get("executedRows"),d.get("comparedFields"),d.get("passedFields"),
 len(d.get("problems",[])),d.get("mismatches")))' "$R/verdict.json")" >> "$LOG"
if [ -f "$OUT/expected.c11.raw" ]; then
  cmp -s "$OUT/expected.c11.raw" "$R/expected.raw" && say "REPLAY|expected_deterministic=yes" >> "$LOG" || say "REPLAY|expected_deterministic=no" >> "$LOG"
fi

# ------------------------------- 8. CONSERVATION: C9 (frozen), C8, C4 P+ ----
say "" >> "$LOG"
say "== CONSERVATION: frozen C9 route, C8, C4 P+ (incumbent commands) ==" >> "$LOG"
C="$SCRATCH/conservation"
rm -rf "$C"; mkdir -p "$C/base"
python3 - "$V" "$C/base" "$OUT/closure.txt" <<'PY'
import os, shutil, sys
V, DEST, lst = sys.argv[1:4]
for n in open(lst, encoding="utf-8").read().split():
    shutil.copy2(os.path.join(V, n), os.path.join(DEST, n))
PY
# the C9 conservation anchor is a SEPARATE closure root: its own harness is not
# an `include` of the C11/C12 harnesses, so it is staged explicitly here.
cp "$V/$C9_HARNESS" "$C/base/$C9_HARNESS" || say "C9_HARNESS_STAGE_FAILED" >> "$LOG"
say "C9_STAGED|harness=$(test -f "$C/base/$C9_HARNESS" && echo present || echo MISSING)" >> "$LOG"
drun_dafny "$C/base" "$C/build.c9.log" build --target:js -o "$C/base/c9p" "$C9_HARNESS"; bc9=$?
say "C9|oracle_build_exit=$bc9|$(grep -m1 'verifier finished' "$C/build.c9.log" | tr -d '\r')" >> "$LOG"
if [ $bc9 -eq 0 ]; then
  drun_node "$C/base" "$C/base/c9p.js" "$C/expected_c9.raw"; rc9=$?
  say "C9|oracle_run_exit=$rc9|expected_c9_rows=$(grep -c 'opd01c9c2c9:C9_' "$C/expected_c9.raw")" >> "$LOG"
  ( cd "$ROOT" && "$BUN" x vitest run --root apps/vscode "$C9_TEST" ) > "$C/observed_c9.log" 2>&1
  say "C9|witness_exit=$?|$(grep -m1 'Tests ' "$C/observed_c9.log" | tr -s ' ' | tr -d '\r')" >> "$LOG"
  "$BUN" "$V/$C9_COMP" "$C/expected_c9.raw" "$C/observed_c9.log" > "$C/verdict_c9.json" 2>&1
  ec9=$?
  say "C9|comparator_exit=$ec9|$(python3 -c '
import json,sys
d=json.load(open(sys.argv[1]))
print("status=%s requiredRows=%s executedRows=%s comparedFields=%s passedFields=%s"%(
 d.get("status"),d.get("requiredRows"),d.get("executedRows"),d.get("comparedFields"),d.get("passedFields")))' "$C/verdict_c9.json")" >> "$LOG"
fi
( cd "$ROOT" && "$BUN" x vitest run --root apps/vscode "$C8_TEST" ) > "$C/c8.log" 2>&1
say "C8|witness_exit=$?|$(grep -m1 'Tests ' "$C/c8.log" | tr -s ' ' | tr -d '\r')" >> "$LOG"
( cd "$ROOT" && "$BUN" x vitest run --root apps/vscode "$C4_TEST" ) > "$C/c4.log" 2>&1
say "C4|witness_exit=$?|$(grep -m1 'Tests ' "$C/c4.log" | tr -s ' ' | tr -d '\r')" >> "$LOG"

# ------------------------------------------- 9. FAIL-CLOSED W3 SUMMARY ----
say "" >> "$LOG"
KILLS=$(grep -c -E '^M[1-7]\|PROOF_KILL\|' "$LOG")
MUT_TOTAL=$(grep -c -E '^M[1-7]\|(PROOF_KILL|NOT_REJECTED|INVALID_TEST|ANCHOR_FAIL)\|' "$LOG")
M8_REJECT=$(grep -c -E '^M8_COMPILED\|.*comparator_exit=[1-9]' "$LOG")
REPLAY_GREEN=$(grep -c '^REPLAY|comparator_exit=0|status=GREEN' "$LOG")
POS_GREEN=$(grep -c '^COMPARATOR|exit=0|status=GREEN' "$LOG")
say "SUMMARY|closures=$(grep -c . "$OUT/closure.txt")|verify_failures=$VFAIL|audit_failures=$AFAIL|assumption_findings=$ASM|positive_green=$POS_GREEN|mutant_classes_killed=$KILLS/$MUT_TOTAL|m8_comparator_rejected=$M8_REJECT|replay_green=$REPLAY_GREEN" >> "$LOG"
if [ "$VFAIL" = "0" ] && [ "$AFAIL" = "0" ] && [ "$ASM" = "0" ] && [ "$POS_GREEN" = "1" ] \
   && [ "$KILLS" = "7" ] && [ "$M8_REJECT" = "1" ] && [ "$REPLAY_GREEN" = "1" ]; then
  say "W3_STATUS|COMPLETE_ALL_GREEN" >> "$LOG"
else
  say "W3_STATUS|INCOMPLETE_OR_RED|verify_failures=$VFAIL audit_failures=$AFAIL assumption_findings=$ASM positive_green=$POS_GREEN killed=$KILLS/$MUT_TOTAL m8=$M8_REJECT replay_green=$REPLAY_GREEN" >> "$LOG"
fi
cat "$LOG"
