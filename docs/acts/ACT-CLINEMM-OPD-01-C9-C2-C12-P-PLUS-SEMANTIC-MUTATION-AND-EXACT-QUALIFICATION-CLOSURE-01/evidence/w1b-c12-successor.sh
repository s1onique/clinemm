#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C2-C12 W1b — the C12 versioned successor and the M3
# REPLACEMENT kill.
#
#   1. verify the C12 model + harness (positive control),
#   2. build+run BOTH the C11 and the C12 oracle and prove the emitted rows are
#      BYTE-IDENTICAL (9 rows / 216 fields) — C12_L0 made executable,
#   3. apply the M3 REPLACEMENT mutation (remove the duplicate guard from the
#      additive admission count) and require an intended PROOF KILL at C12_L2.
#
# usage: w1b-c12-successor.sh <unique scratch root>
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SCRATCH="${1:?usage: w1b-c12-successor.sh <unique scratch root>}"
. "$HERE/lib-c12.sh"

OUT="$SCRATCH/w1b"
rm -rf "$OUT"; mkdir -p "$OUT/base" "$OUT/mut"
LOG="$OUT/w1b.log"; : > "$LOG"

stage_closure "$OUT/base" > "$OUT/closure.txt" || exit 9
cp "$V/$C12_MODEL" "$V/$C12_HARNESS" "$OUT/base/" || { echo "C12_MISSING"; exit 8; }
say "CLOSURE_MEMBERS=$(grep -c . "$OUT/closure.txt")+2(c12)" >> "$LOG"

say "== C12 SUCCESSOR POSITIVE CONTROL ==" >> "$LOG"
for f in "$C12_MODEL" "$C12_HARNESS"; do
  drun_dafny "$OUT/base" "$OUT/base/verify.$f.log" verify "$f"; e=$?
  say "C12_BASE|verify|$f|exit=$e|classify=$(classify "$OUT/base/verify.$f.log" "$e")|$(grep -m1 'verifier finished' "$OUT/base/verify.$f.log" | tr -d '\r')" >> "$LOG"
done
say "C12_BASE|sha256|model=$(shasum -a 256 "$V/$C12_MODEL" | cut -d' ' -f1)|harness=$(shasum -a 256 "$V/$C12_HARNESS" | cut -d' ' -f1)" >> "$LOG"

say "" >> "$LOG"
say "== ROW-IDENTITY: C11 oracle vs C12 oracle (same frozen schema) ==" >> "$LOG"
drun_dafny "$OUT/base" "$OUT/base/build.c11.log" build --target:js -o "$OUT/base/c11p" "$C11_HARNESS"; b11=$?
drun_dafny "$OUT/base" "$OUT/base/build.c12.log" build --target:js -o "$OUT/base/c12p" "$C12_HARNESS"; b12=$?
say "BUILD|c11_exit=$b11|c12_exit=$b12" >> "$LOG"
if [ $b11 -eq 0 ] && [ $b12 -eq 0 ]; then
  drun_node "$OUT/base" "$OUT/base/c11p.js" "$OUT/base/expected.c11.raw"; r11=$?
  drun_node "$OUT/base" "$OUT/base/c12p.js" "$OUT/base/expected.c12.raw"; r12=$?
  say "ORACLE|c11_run_exit=$r11|$(fieldcount "$OUT/base/expected.c11.raw")" >> "$LOG"
  say "ORACLE|c12_run_exit=$r12|$(fieldcount "$OUT/base/expected.c12.raw")|c12_js_bytes=$(wc -c < "$OUT/base/c12p.js" | tr -d ' ')|c12_js_sha256=$(shasum -a 256 "$OUT/base/c12p.js" | cut -d' ' -f1)" >> "$LOG"
  if cmp -s "$OUT/base/expected.c11.raw" "$OUT/base/expected.c12.raw"; then
    say "ROW_IDENTITY|BYTE_IDENTICAL|sha256=$(shasum -a 256 "$OUT/base/expected.c12.raw" | cut -d' ' -f1)" >> "$LOG"
  else
    say "ROW_IDENTITY|DIFFERENT" >> "$LOG"; diff "$OUT/base/expected.c11.raw" "$OUT/base/expected.c12.raw" | head -10 >> "$LOG" 2>&1
  fi
fi

say "" >> "$LOG"
say "== M3 REPLACEMENT: duplicate guard removed from the ADDITIVE admission count ==" >> "$LOG"
d="$OUT/mut/M3R"
cp -r "$OUT/base" "$d"; rm -f "$d"/c1?p* "$d"/expected.* "$d"/*.log 2>/dev/null
anchor=$(mutate "$d/$C12_MODEL" \
  "if o.decisionApproved && o.c9.executor == 0 then" \
  "if o.decisionApproved then" 2>&1)
if [ $? -ne 0 ]; then
  say "M3R|ANCHOR_FAIL|$anchor" >> "$LOG"
else
  msha=$(shasum -a 256 "$d/$C12_MODEL" | cut -d' ' -f1)
  bsha=$(shasum -a 256 "$OUT/base/$C12_MODEL" | cut -d' ' -f1)
  drun_dafny "$d" "$d/verify.log" verify "$C12_MODEL"; vex=$?
  cls=$(classify "$d/verify.log" "$vex")
  say "M3R|$cls|duplicate guard dropped on additive admission count|verify_exit=$vex|$(grep -m1 'verifier finished' "$d/verify.log" | tr -d '\r' | cut -c1-140)|mut_sha256=$msha|base_sha256=$bsha|$anchor" >> "$LOG"
  say "M3R|EDIT|old=[if o.decisionApproved && o.c9.executor == 0 then]|new=[if o.decisionApproved then]" >> "$LOG"
  say "M3R|FIRST_ERROR|$(grep -m1 'Error:' "$d/verify.log" | tr -d '\r' | cut -c1-200)" >> "$LOG"
  # A proof-killed model does not build: record that honestly rather than
  # disabling the verifier to manufacture a compiled RED.
  drun_dafny "$d" "$d/build.log" build --target:js -o "$d/m3r" "$C12_MODEL"; bex=$?
  say "M3R|compiled|build_exit=$bex|note=proof-killed model does not compile; verifier is NOT disabled" >> "$LOG"
fi

say "" >> "$LOG"
say "== REPO CLOSURE UNTOUCHED ==" >> "$LOG"
( cd "$OUT/base" && shasum -a 256 ./*.dfy | sort -k2 ) > "$OUT/c12.sha256"
if ( cd "$V" && shasum -a 256 -c "$OUT/c12.sha256" > "$OUT/repo-check.log" 2>&1 ); then
  say "REPO_CLOSURE|UNTOUCHED|members=$(grep -c . "$OUT/c12.sha256")" >> "$LOG"
else
  say "REPO_CLOSURE|CHECK_FAILED" >> "$LOG"; grep -v ': OK$' "$OUT/repo-check.log" | head -10 >> "$LOG" 2>&1
fi

echo "W1B_DONE"
cat "$LOG"
