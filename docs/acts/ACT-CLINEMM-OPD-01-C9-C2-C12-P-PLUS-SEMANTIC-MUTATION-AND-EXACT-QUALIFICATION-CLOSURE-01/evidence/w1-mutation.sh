#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C2-C12 W1 — MUTATION FIRST (M1, M5, M3 + M2/M4/M6/M7/M8).
#
# Runs ONLY in a fresh unique outside-repo scratch. Every mutant is an
# independent scratch copy of the ACTUAL current closure with EXACTLY ONE
# uniquely-anchored substitution. The unmutated model is verified as the
# POSITIVE CONTROL before any mutant is resolved, and the original closure is
# re-hashed afterwards to prove the restore is byte-exact.
#
# A nonzero exit is NEVER by itself a kill: every model-level mutant gets an
# explicit `dafny verify <mutated model>` and the log is classified fail-closed
# (PROOF_KILL only for a genuine verification-error count; any parse /
# resolution / type / tool / timeout failure is INVALID_TEST).
#
# usage: w1-mutation.sh <scratch-root>
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SCRATCH="${1:?usage: w1-mutation.sh <unique scratch root>}"
. "$HERE/lib-c12.sh"

OUT="$SCRATCH/w1"
rm -rf "$OUT"; mkdir -p "$OUT/base" "$OUT/mut"
LOG="$OUT/w1.log"; : > "$LOG"

# ---------------------------------------------------------------- stage ----
stage_closure "$OUT/base" > "$OUT/closure.txt" || exit 9
# The C12 versioned successor (present once created) joins the closure.
if [ -f "$V/$C12_HARNESS" ]; then cp "$V/$C12_MODEL" "$V/$C12_HARNESS" "$OUT/base/"; fi
echo "CLOSURE_MEMBERS=$(grep -c . "$OUT/closure.txt")" >> "$LOG"

# Original-closure SHA-256 (restore evidence).
( cd "$OUT/base" && shasum -a 256 ./*.dfy | sort -k2 ) > "$OUT/base.sha256.before"

# ---------------------------------------------------- 0. POSITIVE CONTROL ----
say "== POSITIVE CONTROL (unmutated) ==" >> "$LOG"
drun_dafny "$OUT/base" "$OUT/base/model-verify.log" verify "$C11_MODEL"; mv_exit=$?
mv_cls=$(classify "$OUT/base/model-verify.log" "$mv_exit")
say "BASE|model_verify|$C11_MODEL|exit=$mv_exit|classify=$mv_cls|$(grep -m1 'verifier finished' "$OUT/base/model-verify.log" | tr -d '\r')" >> "$LOG"

drun_dafny "$OUT/base" "$OUT/base/harness-build.log" build --target:js -o "$OUT/base/c11p" "$C11_HARNESS"; hb_exit=$?
say "BASE|harness_build|$C11_HARNESS|exit=$hb_exit|$(grep -m1 'verifier finished' "$OUT/base/harness-build.log" | tr -d '\r')" >> "$LOG"

if [ $hb_exit -eq 0 ]; then
  drun_node "$OUT/base" "$OUT/base/c11p.js" "$OUT/base/expected.raw"; nr_exit=$?
  say "BASE|oracle_run|exit=$nr_exit|$(fieldcount "$OUT/base/expected.raw")|js_bytes=$(wc -c < "$OUT/base/c11p.js" | tr -d ' ')|js_sha256=$(shasum -a 256 "$OUT/base/c11p.js" | cut -d' ' -f1)" >> "$LOG"
else
  say "BASE|oracle_run|SKIPPED build failed" >> "$LOG"
fi

# ------------------------------------------------------------ 1. MUTANTS ----
# model-level mutant: explicit per-file verify of the MUTATED MODEL.
model_mutant() { # id desc old new
  local id="$1" desc="$2" old="$3" new="$4"
  local d="$OUT/mut/$id"
  rm -rf "$d"; cp -r "$OUT/base" "$d"
  rm -f "$d"/c11p* "$d"/expected.raw "$d"/*.log 2>/dev/null
  local anchor; anchor=$(mutate "$d/$C11_MODEL" "$old" "$new" 2>&1)
  if [ $? -ne 0 ]; then
    say "$id|ANCHOR_FAIL|$desc|$anchor" >> "$LOG"; return
  fi
  local msha; msha=$(shasum -a 256 "$d/$C11_MODEL" | cut -d' ' -f1)
  local base_sha; base_sha=$(shasum -a 256 "$OUT/base/$C11_MODEL" | cut -d' ' -f1)
  if [ "$msha" = "$base_sha" ]; then say "$id|NO_DELTA|$desc" >> "$LOG"; return; fi
  drun_dafny "$d" "$d/verify.log" verify "$C11_MODEL"; local vex=$?
  local cls; cls=$(classify "$d/verify.log" "$vex")
  local summ; summ=$(grep -m1 'verifier finished' "$d/verify.log" | tr -d '\r' | cut -c1-140)
  local ferr; ferr=$(grep -m1 'Error:' "$d/verify.log" | tr -d '\r' | cut -c1-200)
  say "$id|$cls|$desc|verify_exit=$vex|$summ|$ferr|mut_sha256=$msha|base_sha256=$base_sha|$anchor" >> "$LOG"
  say "$id|EDIT|old=[$old]|new=[$new]" >> "$LOG"
}

say "" >> "$LOG"
say "== SEMANTIC MUTANTS (model-level: explicit dafny verify of the mutated model) ==" >> "$LOG"

model_mutant M1 "live-slot guard removed from OpDecisionYes" \
  "if o.c9.approvalSlot == 0 then o" "if false then o"
model_mutant M5 "owner equality removed from OpTerminal condition" \
  "if occ == C5.OwnerOcc(o.c9.comp) && occ != 0 then" "if occ != 0 then"
model_mutant M3 "ORIGINAL: guard dropped but executor := 1 saturates (expect equivalence)" \
  "if o.decisionApproved && o.c9.executor == 0 then" "if o.decisionApproved then"
model_mutant M2 "duplicate consumption: slot not cleared by the resolve" \
  "approvalSlot := 0," "approvalSlot := o.c9.approvalSlot,"
model_mutant M4 "spurious extra committed write on the same-run continuation" \
  "emitted := o.c9.emitted + 1," "emitted := o.c9.emitted + 1, normWrites := o.c9.normWrites + 1,"
model_mutant M6 "wrong terminal phase mapping (yield branch -> streaming)" \
  "phase := PhaseAwaitingFollowup()," "phase := M9.PhaseStreaming(),"
model_mutant M7 "duplicate effective settlement multiplicity" \
  "o.terminalRejected, 1, o.settledWlog + [WTerminalYield()])" \
  "o.terminalRejected, 2, o.settledWlog + [WTerminalYield()])"

# --------------------------------------------------- 2. M8 HARNESS CONTROL ----
say "" >> "$LOG"
say "== M8 HARNESS-LEVEL NONEXERCISE CONTROL ==" >> "$LOG"
d8="$OUT/mut/M8"
rm -rf "$d8"; cp -r "$OUT/base" "$d8"; rm -f "$d8"/c11p* "$d8"/expected.raw "$d8"/*.log 2>/dev/null
a8=$(mutate "$d8/$C11_HARNESS" "M.Pos08_Settled()" "M.Pos07_Terminal()" 2>&1)
if [ $? -ne 0 ]; then
  say "M8|ANCHOR_FAIL|harness settlement boundary not exercised|$a8" >> "$LOG"
else
  h8sha=$(shasum -a 256 "$d8/$C11_HARNESS" | cut -d' ' -f1)
  h8base=$(shasum -a 256 "$OUT/base/$C11_HARNESS" | cut -d' ' -f1)
  drun_dafny "$d8" "$d8/harness-verify.log" verify "$C11_HARNESS"; v8=$?
  c8=$(classify "$d8/harness-verify.log" "$v8")
  drun_dafny "$d8" "$d8/build.log" build --target:js -o "$d8/m8p" "$C11_HARNESS"; b8=$?
  say "M8|harness_verify_exit=$v8|classify=$c8|build_exit=$b8|mut_sha256=$h8sha|base_sha256=$h8base|$(grep -m1 'verifier finished' "$d8/harness-verify.log" | tr -d '\r' | cut -c1-140)" >> "$LOG"
  if [ $b8 -eq 0 ]; then
    drun_node "$d8" "$d8/m8p.js" "$d8/expected_mut.raw"; r8=$?
    say "M8_COMPILED|run_exit=$r8|$(fieldcount "$d8/expected_mut.raw")|mut_sha256=$h8sha" >> "$LOG"
  fi
fi

# ------------------------------------------------------------ 3. RESTORE ----
say "" >> "$LOG"
say "== EXACT RESTORE CHECK ==" >> "$LOG"
( cd "$OUT/base" && shasum -a 256 ./*.dfy | sort -k2 ) > "$OUT/base.sha256.after"
if cmp -s "$OUT/base.sha256.before" "$OUT/base.sha256.after"; then
  say "RESTORE|BYTE_EXACT|members=$(grep -c . "$OUT/base.sha256.after")" >> "$LOG"
else
  say "RESTORE|DRIFT_DETECTED" >> "$LOG"; diff "$OUT/base.sha256.before" "$OUT/base.sha256.after" >> "$LOG" 2>&1
fi
# and the live repo closure must be untouched by this driver: the before-manifest
# lists "./<name>" entries, so it is checked directly in the repo verification dir
if ( cd "$V" && shasum -a 256 -c "$OUT/base.sha256.before" > "$OUT/repo-closure-check.log" 2>&1 ); then
  say "REPO_CLOSURE|UNTOUCHED|members=$(grep -c . "$OUT/base.sha256.before")" >> "$LOG"
else
  say "REPO_CLOSURE|CHECK_FAILED" >> "$LOG"
  grep -v ': OK$' "$OUT/repo-closure-check.log" | head -20 >> "$LOG" 2>&1
fi

echo "W1_DONE"
cat "$LOG"

