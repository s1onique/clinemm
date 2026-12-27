#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C2-C12 W2 — K09 FIRST + ALL K01..K14 + the independent
# coherent-but-stale subject admission refusal.
#
# C11 defect repaired here: the C11 driver left K09 without its transformation
# and stranded K10..K14 AFTER the `W3_DONE` success marker, so those controls
# never ran. This driver orders EVERY control BEFORE any deterministic
# completion status and has NO unconditional success marker.
#
# Every control transform is applied to the ROWS REGION only (between the
# BEGIN/END markers) unless it deliberately targets the RAW block (K09), and
# every transform is ASSERTED to have changed its intended target. A control
# that does not change its target is reported CONTROL_TRANSFORM_NO_DELTA and
# is never counted as a satisfied negative.
#
# usage: w2-controls.sh <unique scratch root>
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SCRATCH="${1:?usage: w2-controls.sh <unique scratch root>}"
. "$HERE/lib-c12.sh"

OUT="$SCRATCH/w2"
rm -rf "$OUT"; mkdir -p "$OUT/base" "$OUT/ctl"
LOG="$OUT/w2.log"; : > "$LOG"
RUNID="c12gen-$(date -u +%Y%m%dT%H%M%SZ)-$$"

# ---------------------------------------------------------- 1. BASELINE ----
stage_closure "$OUT/base" > "$OUT/closure.txt" || exit 9
say "== FRESH GREEN BASELINE ==" >> "$LOG"
drun_dafny "$OUT/base" "$OUT/base/build.log" build --target:js -o "$OUT/base/c11p" "$C11_HARNESS"; be=$?
say "BUILD|exit=$be|$(grep -m1 'verifier finished' "$OUT/base/build.log" | tr -d '\r')" >> "$LOG"
drun_node "$OUT/base" "$OUT/base/c11p.js" "$OUT/expected.raw"; re=$?
say "ORACLE|exit=$re|$(fieldcount "$OUT/expected.raw")|sha256=$(shasum -a 256 "$OUT/expected.raw" | cut -d' ' -f1)" >> "$LOG"

( cd "$ROOT" && "$BUN" x vitest run --root apps/vscode "$C11_TEST" ) > "$OUT/observed.log" 2>&1
ve=$?
say "WITNESS|vitest_exit=$ve|$(grep -m1 'Tests ' "$OUT/observed.log" | tr -s ' ' | tr -d '\r')" >> "$LOG"
say "WITNESS|sha256=$(shasum -a 256 "$OUT/observed.log" | cut -d' ' -f1)" >> "$LOG"
say "GENERATION_RUN_ID|$RUNID" >> "$LOG"

# ------------------------------------------- 2. SUBJECT ADMISSION (AHEAD) ----
say "" >> "$LOG"
say "== SUBJECT ADMISSION (independent of raw-identifier coherence) ==" >> "$LOG"
python3 - "$ROOT" "$OUT" "$RUNID" <<'PY' > "$OUT/receipt.json"
import hashlib, json, subprocess, sys
root, out, runid = sys.argv[1:4]
def sha(p):
    h = hashlib.sha256()
    h.update(open(p, "rb").read())
    return h.hexdigest()
files = [
    "tools/formal-verification/verification/opd01c9c2c11.p-plus-decision-terminal-successor.dfy",
    "tools/formal-verification/verification/opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy",
    "tools/formal-verification/verification/opd01c9c2c11.p-plus-correspondence-comparator.ts",
    "tools/formal-verification/verification/opd01c9c2c12.p-plus-executor-admission-successor.dfy",
    "tools/formal-verification/verification/opd01c9c2c12.p-plus-executor-admission-successor.harness.dfy",
    "apps/vscode/src/sdk/__tests__/opd01c9c2c11.p-plus-decision-terminal-correspondence.test.ts",
]
git = lambda *a: subprocess.check_output(["git", *a], cwd=root, text=True).strip()
print(json.dumps({
    "subjectHead": git("rev-parse", "HEAD"),
    "subjectTree": git("rev-parse", "HEAD^{tree}"),
    "generationRunId": runid,
    "files": {f: sha(root + "/" + f) for f in files},
    "artefacts": {
        "expectedSha256": sha(out + "/expected.raw"),
        "observedSha256": sha(out + "/observed.log"),
    },
}, indent=1))
PY
python3 "$HERE/admit-c12.py" "$OUT/receipt.json" "$OUT/expected.raw" "$OUT/observed.log" "$RUNID" > "$OUT/admit.positive.log" 2>&1
say "ADMIT_POSITIVE|exit=$?|$(head -1 "$OUT/admit.positive.log")" >> "$LOG"

# ------------------------------------------ 3. POSITIVE COMPARATOR (GREEN) ----
say "" >> "$LOG"
say "== POSITIVE COMPARATOR (fresh GREEN baseline) ==" >> "$LOG"
"$BUN" "$V/$C11_COMP" "$OUT/expected.raw" "$OUT/observed.log" > "$OUT/positive.verdict.json" 2>&1
pe=$?
say "POSITIVE|exit=$pe|$(python3 -c '
import json,sys
d=json.load(open(sys.argv[1]))
print("status=%s requiredRows=%s executedRows=%s comparedFields=%s passedFields=%s problems=%s mismatches=%s rows=%s"%(
 d.get("status"),d.get("requiredRows"),d.get("executedRows"),d.get("comparedFields"),
 d.get("passedFields"),len(d.get("problems",[])),d.get("mismatches"),len(d.get("rows",[]))))' "$OUT/positive.verdict.json")" >> "$LOG"

# ------------------------------------------------- 4. K09 FIRST, THEN K01..K14 ----
say "" >> "$LOG"
say "== ADMISSION CONTROLS K09 (first) then K01..K14 ==" >> "$LOG"

intended_fragment() {
  case "$1" in
    K01) echo "DUPLICATE row id" ;;
    K02) echo "missing required row" ;;
    K03) echo "NOT in the declared roster (extra row)" ;;
    K04) echo "row order" ;;
    K05) echo "expected a natural" ;;
    K06) echo "outside the closed vocabulary" ;;
    K07) echo "DUPLICATE field key" ;;
    K08) echo "UNDECLARED field" ;;
    K09) echo "identity collapse" ;;
    K10) echo "ownerOcc" ;;
    K11) echo "approved" ;;
    K12) echo "writer" ;;
    K13) echo "settlements" ;;
    K14) echo "BELOW the declared floor" ;;
  esac
}

run_control() { # id desc
  local id="$1" desc="$2"
  local dst="$OUT/ctl/$id.observed.log"
  local xlog; xlog=$(python3 "$HERE/xform-c12.py" "$OUT/observed.log" "$dst" "$id" 2>&1)
  if [ ! -f "$dst" ]; then
    say "$id|CONTROL_TRANSFORM_NO_DELTA|$desc|$xlog" >> "$LOG"; return
  fi
  "$BUN" "$V/$C11_COMP" "$OUT/expected.raw" "$dst" > "$OUT/ctl/$id.verdict.json" 2>&1
  local cexit=$?
  local frag; frag=$(intended_fragment "$id")
  local verdict; verdict=$(python3 - "$OUT/ctl/$id.verdict.json" "$frag" <<'PY'
import json, sys
path, frag = sys.argv[1], sys.argv[2]
try:
    d = json.load(open(path))
except Exception:
    print("UNPARSABLE"); raise SystemExit
probs = d.get("problems", [])
mism = d.get("mismatches", 0)
hits = [p for p in probs if frag in p]
if not hits:
    for row in d.get("rows", []):
        for m in row.get("mismatches", []):
            if frag in m.get("field", "") or frag in str(m.get("expected", "")):
                hits.append("mismatch:%s exp=%s obs=%s" % (m["field"], m["expected"], m["observed"]))
first = (probs[0] if probs else ("no-defect" if mism == 0 else "mismatch-only"))
print("status=%s rows=%d executedRows=%s comparedFields=%s passedFields=%s problems=%d mismatches=%s" % (
    d.get("status"), len(d.get("rows", [])), d.get("executedRows"), d.get("comparedFields"),
    d.get("passedFields"), len(probs), mism))
print("INTENDED_HIT=%s" % ("yes" if hits else "no"))
print("HIT=%s" % (hits[0][:160] if hits else "-"))
print("FIRST=%s" % first[:170])
PY
)
  local hit; hit=$(printf '%s\n' "$verdict" | grep -m1 '^INTENDED_HIT=' | cut -d= -f2)
  local summary; summary=$(printf '%s\n' "$verdict" | grep -m1 '^status=')
  local firstl; firstl=$(printf '%s\n' "$verdict" | grep -m1 '^FIRST=')
  local hitl; hitl=$(printf '%s\n' "$verdict" | grep -m1 '^HIT=')
  local disp; if [ $cexit -ne 0 ] && [ "$hit" = "yes" ]; then disp=REJECTED_INTENDED
    elif [ $cexit -ne 0 ]; then disp=REJECTED_OTHER_CONDITION
    else disp=ACCEPTED_SURVIVOR; fi
  say "$id|$disp|$desc|exit=$cexit|$summary|$hitl|$firstl|transform=$xlog" >> "$LOG"
}

# K09 FIRST — the control C11 stranded without its transformation.
run_control K09 "stale/collapsed raw identity (approvalRequestId := that block's runId)"
run_control K01 "duplicate row id"
run_control K02 "missing required row"
run_control K03 "extra row outside the roster"
run_control K04 "wrong roster order (rows 04 and 05 swapped)"
run_control K05 "non-natural type in a nat field"
run_control K06 "out-of-enum phase value"
run_control K07 "duplicate field key"
run_control K08 "undeclared extra field"
run_control K10 "valid-shaped wrong owner identity"
run_control K11 "valid-shaped wrong approval decision"
run_control K12 "valid-shaped wrong terminal writer"
run_control K13 "duplicate settlement multiplicity (2)"
run_control K14 "zero settlement (floor violation + mismatch)"

# ------------------------------- 5. COHERENT-BUT-STALE ADMISSION REFUSAL ----
say "" >> "$LOG"
say "== COHERENT-BUT-STALE SUBJECT/ORACLE RECEIPT REFUSAL (ahead of comparison) ==" >> "$LOG"
python3 - "$OUT/receipt.json" "$OUT/receipt.stale-subject.json" <<'PY'
import json, sys
r = json.load(open(sys.argv[1]))
# internally coherent (every participant hash and both artefact hashes bind),
# but bound to the CONTRACT-DECLARED OLDER entry subject, not the actual HEAD.
r["subjectHead"] = "28db4e0c77d15f6f48e9a5c526e32de3f95ebb04"
r["subjectTree"] = "a8f65e0d508288993ba3348a7ea64dc52755dfa2"
json.dump(r, open(sys.argv[2], "w"), indent=1)
PY
python3 "$HERE/admit-c12.py" "$OUT/receipt.stale-subject.json" "$OUT/expected.raw" "$OUT/observed.log" "$RUNID" > "$OUT/admit.stale-subject.log" 2>&1
say "ADMIT_STALE_SUBJECT|exit=$?|$(head -1 "$OUT/admit.stale-subject.log")|$(sed -n 2p "$OUT/admit.stale-subject.log" | cut -c1-150)" >> "$LOG"

python3 - "$OUT/receipt.json" "$OUT/receipt.stale-run.json" <<'PY'
import json, sys
r = json.load(open(sys.argv[1]))
r["generationRunId"] = "c12gen-00000000T000000Z-0"
json.dump(r, open(sys.argv[2], "w"), indent=1)
PY
python3 "$HERE/admit-c12.py" "$OUT/receipt.stale-run.json" "$OUT/expected.raw" "$OUT/observed.log" "$RUNID" > "$OUT/admit.stale-run.log" 2>&1
say "ADMIT_STALE_RUN|exit=$?|$(head -1 "$OUT/admit.stale-run.log")|$(sed -n 2p "$OUT/admit.stale-run.log" | cut -c1-150)" >> "$LOG"

# an oracle that is NOT the exact artefact of this generation run (one extra byte)
python3 - "$OUT/expected.raw" "$OUT/expected.perturbed.raw" <<'PY'
import sys
s = open(sys.argv[1], encoding="utf-8").read()
open(sys.argv[2], "w", encoding="utf-8").write(s + " ")
PY
python3 "$HERE/admit-c12.py" "$OUT/receipt.json" "$OUT/expected.perturbed.raw" "$OUT/observed.log" "$RUNID" > "$OUT/admit.unbound-oracle.log" 2>&1
say "ADMIT_UNBOUND_ORACLE|exit=$?|$(head -1 "$OUT/admit.unbound-oracle.log")|$(sed -n 2p "$OUT/admit.unbound-oracle.log" | cut -c1-150)" >> "$LOG"

# ------------------------- 6. FAIL-CLOSED COMPLETION (no unconditional marker) ----
say "" >> "$LOG"
CTL_OK=$(grep -c '^K[0-9][0-9]|REJECTED_INTENDED|' "$LOG")
CTL_ANY=$(grep -c '^K[0-9][0-9]|' "$LOG")
ADMIT_OK=$(grep -c '^ADMIT_POSITIVE|exit=0|ADMISSION_ACCEPTED' "$LOG")
ADMIT_REFUSED=$(grep -c '^ADMIT_.*|exit=1|ADMISSION_REFUSED' "$LOG")
POS_GREEN=$(grep -c '^POSITIVE|exit=0|status=GREEN' "$LOG")
say "CONTROLS_EVALUATED=$CTL_ANY|CONTROLS_REJECTED_AT_INTENDED=$CTL_OK|ADMIT_ACCEPTED=$ADMIT_OK|ADMIT_REFUSED_CONTROLS=$ADMIT_REFUSED|POSITIVE_GREEN=$POS_GREEN" >> "$LOG"
if [ "$CTL_ANY" = "14" ] && [ "$CTL_OK" = "14" ] && [ "$ADMIT_OK" = "1" ] && [ "$ADMIT_REFUSED" = "3" ] && [ "$POS_GREEN" = "1" ]; then
  say "W2_STATUS|COMPLETE|all 14 controls rejected at their intended condition; positive GREEN; 3 stale/unbound admission refusals" >> "$LOG"
else
  say "W2_STATUS|INCOMPLETE_OR_FAILED|controls=$CTL_ANY intended=$CTL_OK admit_ok=$ADMIT_OK admit_refused=$ADMIT_REFUSED positive_green=$POS_GREEN" >> "$LOG"
fi
cat "$LOG"
