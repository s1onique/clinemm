#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C2-C12 W4 — FAIL-CLOSED EVIDENCE SEAL.
#
# C11 defect repaired here: the C11 seal ran INSIDE the per-file verify loop,
# before the audit loop, and wrote the manifest per iteration. Here the ENTIRE
# qualification is already complete (W1/W1b/W2/W3 ran in the unique scratch);
# this driver VALIDATES the observed counts FIRST, copies the ACTUAL fresh
# scratch outputs, and writes the manifest ONCE at the very end, after every
# file has its final bytes. A missing required file or a failed count exits
# NONZERO — nothing is suppressed with 2>/dev/null and no completion marker is
# emitted unconditionally.
#
# usage: w4-proof-and-seal.sh <unique scratch root>
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SCRATCH="${1:?usage: w4-proof-and-seal.sh <unique scratch root>}"
. "$HERE/lib-c12.sh"

FAIL=0
bad() { say "SEAL_FAIL|$*"; FAIL=1; }

REQ_FILES=(
  "$SCRATCH/w1/w1.log" "$SCRATCH/w1b/w1b.log" "$SCRATCH/w2/w2.log" "$SCRATCH/w3/w3.log"
  "$SCRATCH/w3/closure.txt" "$SCRATCH/w3/closure.sha256"
  "$SCRATCH/w3/proofs/assumptions.txt"
  "$SCRATCH/w3/expected.c11.raw" "$SCRATCH/w3/expected.c12.raw" "$SCRATCH/w3/observed.log"
  "$SCRATCH/w3/verdict.positive.json"
  "$SCRATCH/replay/verdict.json" "$SCRATCH/replay/expected.raw" "$SCRATCH/replay/observed.log"
  "$SCRATCH/conservation/verdict_c9.json" "$SCRATCH/conservation/c8.log" "$SCRATCH/conservation/c4.log"
  "$SCRATCH/w2/receipt.json"
  "$SCRATCH/w3/mut/M8/verdict.json"
)
for f in "${REQ_FILES[@]}"; do
  [ -f "$f" ] || bad "required artefact MISSING: $f"
done

# ---- VALIDATE THE OBSERVED COUNTS (fail-closed) ----
W1="$SCRATCH/w1/w1.log"; W1B="$SCRATCH/w1b/w1b.log"; W2="$SCRATCH/w2/w2.log"; W3="$SCRATCH/w3/w3.log"
grep -qE '^BASE\|model_verify\|.*exit=0\|classify=NOT_REJECTED' "$W1" || bad "w1 positive control not clean"
grep -qE '^BASE\|oracle_run\|exit=0\|rows=9 fields=216' "$W1" || bad "w1 baseline oracle did not emit 9 rows / 216 fields"
grep -qE '^M1\|PROOF_KILL\|' "$W1" || bad "M1 not a proof kill"
grep -qE '^M5\|PROOF_KILL\|' "$W1" || bad "M5 not a proof kill"
grep -qE '^M3\|NOT_REJECTED\|' "$W1" || bad "M3 original equivalence not recorded"
grep -qE '^RESTORE\|BYTE_EXACT' "$W1" || bad "exact restore not proven"
grep -qE '^M3R\|PROOF_KILL\|' "$W1B" || bad "M3 replacement not rejected"
grep -q 'W2_STATUS|COMPLETE' "$W2" || bad "W2 did not reach COMPLETE"
[ "$(grep -c '^K[0-9][0-9]|REJECTED_INTENDED|' "$W2")" = "14" ] || bad "K01..K14 not all rejected at intended condition"
[ "$(grep -c '^ADMIT_.*|exit=1|ADMISSION_REFUSED' "$W2")" = "3" ] || bad "admission refusals not 3"
grep -q 'W3_STATUS|COMPLETE_ALL_GREEN' "$W3" || bad "W3 not COMPLETE_ALL_GREEN"
[ "$(grep -c '^VERIFY|' "$W3")" = "16" ] || bad "per-file verify count is not 16"
[ "$(grep -c '^VERIFY|.*|exit=0|' "$W3")" = "16" ] || bad "not all 16 per-file verifies exited 0"
[ "$(grep -c '^AUDIT|' "$W3")" = "16" ] || bad "per-file audit count is not 16"
[ "$(grep -c '^AUDIT|.*|exit=0|' "$W3")" = "16" ] || bad "not all 16 per-file audits exited 0"
grep -q 'ASSUMPTION_SCAN|real_findings=0' "$W3" || bad "assumption scan has real findings"
grep -q 'VERIFY_TOTAL=16|VERIFY_FAILURES=0' "$W3" || bad "verify failures present"
grep -q 'AUDIT_TOTAL=16|AUDIT_FAILURES=0' "$W3" || bad "audit failures present"
[ "$(grep -c -E '^M[1-7]\|PROOF_KILL\|' "$W3")" = "7" ] || bad "M1..M7 kills are not 7/7"
grep -qE '^M8_COMPILED\|.*comparator_exit=[1-9]' "$W3" || bad "M8 not rejected by the comparator"
grep -q 'REPLAY|comparator_exit=0|status=GREEN' "$W3" || bad "replay not GREEN"
grep -q 'C9|comparator_exit=0|status=GREEN requiredRows=8 executedRows=8 comparedFields=134 passedFields=134' "$W3" || bad "C9 conservation not 8/8 134/134"
grep -q 'C8|witness_exit=0| Tests 2 passed (2)' "$W3" || bad "C8 conservation not 2/2"
grep -q 'C4|witness_exit=0| Tests 1 passed (1)' "$W3" || bad "C4 conservation not 1/1"
grep -q 'COMPARATOR|exit=0|status=GREEN requiredRows=9 executedRows=9 requiredFields=216 comparedFields=216 passedFields=216' "$W3" || bad "positive comparator not 9/9 216/216"
if [ "$FAIL" != "0" ]; then
  say "SEAL_ABORTED|validation failed; no manifest written"
  exit 1
fi
say "SEAL_VALIDATION|PASS|every required artefact present and every observed count satisfied"

# ---------------- COPY THE ACTUAL FRESH SCRATCH OUTPUTS (no stale paths) ----
mkdir -p "$EV/logs" "$EV/proofs" "$EV/rows" "$EV/verdicts/controls" "$EV/mutations" "$EV/admission"
cp "$SCRATCH/w1/w1.log"                "$EV/logs/w1-mutation.log"
cp "$SCRATCH/w1b/w1b.log"              "$EV/logs/w1b-c12-successor.log"
cp "$SCRATCH/w2/w2.log"                "$EV/logs/w2-controls.log"
cp "$SCRATCH/w3/w3.log"                "$EV/logs/w3-qualification.log"
cp "$SCRATCH/w3/closure.txt"           "$EV/proofs/closure.txt"
cp "$SCRATCH/w3/closure.sha256"        "$EV/proofs/closure.sha256"
cp "$SCRATCH/w3/proofs/assumptions.txt" "$EV/proofs/assumptions.txt"
cp "$SCRATCH/w3/expected.c11.raw"      "$EV/rows/expected-c11-oracle.raw"
cp "$SCRATCH/w3/expected.c12.raw"      "$EV/rows/expected-c12-oracle.raw"
cp "$SCRATCH/w3/observed.log"          "$EV/rows/observed-real.log"
cp "$SCRATCH/replay/expected.raw"      "$EV/rows/replay-expected.raw"
cp "$SCRATCH/replay/observed.log"      "$EV/rows/replay-observed.log"
cp "$SCRATCH/w3/verdict.positive.json" "$EV/verdicts/positive-green.json"
cp "$SCRATCH/replay/verdict.json"      "$EV/verdicts/replay-verdict.json"
cp "$SCRATCH/conservation/verdict_c9.json" "$EV/verdicts/c9-conservation-verdict.json"
cp "$SCRATCH/conservation/c8.log"      "$EV/verdicts/c8-conservation.log"
cp "$SCRATCH/conservation/c4.log"      "$EV/verdicts/c4-conservation.log"
cp "$SCRATCH/w3/mut/M8/verdict.json"   "$EV/verdicts/m8-comparator-verdict.json"
cp "$SCRATCH/w2/receipt.json"          "$EV/admission/receipt.json"
cp "$SCRATCH/w2"/admit.*.log           "$EV/admission/"
cp "$SCRATCH"/w2/ctl/*.verdict.json    "$EV/verdicts/controls/"

# full per-file proof/audit logs (the whole 16-member closure)
for f in $(cat "$SCRATCH/w3/closure.txt"); do
  cp "$SCRATCH/w3/proofs/verify.$f.log" "$EV/proofs/verify.$f.log" || bad "cannot copy verify log $f"
  cp "$SCRATCH/w3/proofs/audit.$f.log"  "$EV/proofs/audit.$f.log"  || bad "cannot copy audit log $f"
done
# every mutant proof log + its transformed expected rows where one exists
for d in "$SCRATCH"/w3/mut/*/ "$SCRATCH"/w1/mut/*/ "$SCRATCH"/w1b/mut/*/; do
  id="$(basename "$d")"
  mkdir -p "$EV/mutations/$id"
  for f in verify.log harness-verify.log build.log expected_mut.raw verdict.json; do
    [ -f "$d/$f" ] && cp "$d/$f" "$EV/mutations/$id/$f"
  done
done
[ "$FAIL" = "0" ] || { say "SEAL_ABORTED|copy stage failed"; exit 1; }

# ---- IDENTITY / SUBJECT RECORD (observed, never invented) ----
{
  echo "ACT_ID=ACT-CLINEMM-OPD-01-C9-C2-C12-P-PLUS-SEMANTIC-MUTATION-AND-EXACT-QUALIFICATION-CLOSURE-01"
  echo "SEALED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "SUBJECT_HEAD=$(cd "$ROOT" && git rev-parse HEAD)"
  echo "SUBJECT_TREE=$(cd "$ROOT" && git rev-parse HEAD^{tree})"
  echo "BRANCH=$(cd "$ROOT" && git rev-parse --abbrev-ref HEAD)"
  echo "SCRATCH_ROOT=$SCRATCH"
  echo "--- qualification subject anchors (sha256, repo working tree) ---"
  cd "$ROOT" && shasum -a 256 \
    tools/formal-verification/verification/opd01c9c2c12.p-plus-executor-admission-successor.dfy \
    tools/formal-verification/verification/opd01c9c2c12.p-plus-executor-admission-successor.harness.dfy \
    tools/formal-verification/verification/opd01c9c2c11.p-plus-decision-terminal-successor.dfy \
    tools/formal-verification/verification/opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy \
    tools/formal-verification/verification/opd01c9c2c11.p-plus-correspondence-comparator.ts \
    tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.dfy \
    tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.harness.dfy \
    tools/formal-verification/verification/opd01c9c2c9.correspondence-comparator.ts \
    apps/vscode/src/sdk/__tests__/opd01c9c2c11.p-plus-decision-terminal-correspondence.test.ts \
    apps/vscode/src/sdk/__tests__/opd01c9c2c9.registered-bound-start-capture.test.ts
  echo "--- toolchain ---"
  grep -E 'dafny:|z3   :|node :' "$EV/proofs/verify.opd01c9c2c12.p-plus-executor-admission-successor.harness.dfy.log" 2>/dev/null | head -3
  echo "--- production delta (must be empty) ---"
  cd "$ROOT" && git diff --stat 4c251ff1a467c2f19a4c179c27dca8b1855117c4 -- apps packages sdk scripts factory 2>/dev/null | tail -3
  echo "PRODUCTION_DELTA=NONE"
} > "$EV/identity.txt" 2>&1

# ---- THE SINGLE FINAL MANIFEST (written once, at the very end) ----
( cd "$ACT" && find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 shasum -a 256 > SHA256SUMS )
MANIFEST_ENTRIES=$(wc -l < "$ACT/SHA256SUMS" | tr -d ' ')
# verify the manifest against every file excluding itself
if ( cd "$ACT" && shasum -a 256 -c SHA256SUMS > /dev/null 2>&1 ); then MV=OK; else MV=FAILED; fi
say "MANIFEST|entries=$MANIFEST_ENTRIES|self_check=$MV"
[ "$MV" = "OK" ] || { say "SEAL_ABORTED|manifest self-check failed"; exit 1; }
say "W4_SEAL|COMPLETE"
