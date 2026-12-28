#!/usr/bin/env bash
# ACT-CLINEMM-ACE-02-C5 W1a — MANDATORY EXACT FROZEN-SEAM RED.
# Executes the UNCHANGED C4 comparator (frozen bytes, sha256 1355344f...) against
# the UNCHANGED C4 manifest and the UNCHANGED C4 real runtime captures.
# Reproduces the two C4 false-accept / exit-code defects before any repair.
set -u
REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
EV="$REPO/.factory/evidence/ACT-CLINEMM-ACE-02-C5-COMPARATOR-TOTALITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01/w1/repro"
C4="$REPO/.factory/evidence/ACT-CLINEMM-ACE-02-C4-EXECUTABLE-PANEL-AND-FORMAL-QUALIFICATION-CLOSURE-01"
CMP="$REPO/tools/formal-verification/verification/ace02c4.strict-comparator.ts"
MAN="$REPO/tools/formal-verification/verification/ace02c4.manifest.json"
BUN="$HOME/.bun/bin/bun"

: > "$EV/empty-oracle.jsonl"

echo "== comparator sha =="
sha256sum "$CMP"

echo "== RED 1: empty oracle (expected normalPass=true, 0 comparisons, exit 0) =="
"$BUN" "$CMP" "$EV/empty-oracle.jsonl" "$C4/w1/core-panel-capture.jsonl" \
  "$C4/w1/receiving-panel-capture.jsonl" "$MAN" "$EV/c4-empty-oracle-verdict.json" \
  > "$EV/c4-empty-oracle.stdout.txt" 2> "$EV/c4-empty-oracle.stderr.txt"
echo "EXIT=$?" | tee "$EV/c4-empty-oracle.exit.txt"
cat "$EV/c4-empty-oracle.stdout.txt"

echo "== RED 2: original C4 20 emitted oracle pairs (expected 12/2 of 14, normalPass=false, exit 0) =="
"$BUN" "$CMP" "$C4/w3/ace02c4-oracle.jsonl" "$C4/w1/core-panel-capture.jsonl" \
  "$C4/w1/receiving-panel-capture.jsonl" "$MAN" "$EV/c4-original-20-verdict.json" \
  > "$EV/c4-original-20.stdout.txt" 2> "$EV/c4-original-20.stderr.txt"
echo "EXIT=$?" | tee "$EV/c4-original-20.exit.txt"
cat "$EV/c4-original-20.stdout.txt"

echo "== RED 3: isolated extra oracle pair accepted (unbound oracle field admitted) =="
head -1 "$C4/w3/ace02c4-oracle.jsonl" > "$EV/one-extra-oracle.jsonl"
printf '%s\n' '{"key":"N06_foreign_binding","field":"undeclaredExtraField","value":"zzz"}' >> "$EV/one-extra-oracle.jsonl"
"$BUN" "$CMP" "$EV/one-extra-oracle.jsonl" "$C4/w1/core-panel-capture.jsonl" \
  "$C4/w1/receiving-panel-capture.jsonl" "$MAN" "$EV/c4-extra-oracle-verdict.json" \
  > "$EV/c4-extra-oracle.stdout.txt" 2> "$EV/c4-extra-oracle.stderr.txt"
echo "EXIT=$?" | tee "$EV/c4-extra-oracle.exit.txt"
cat "$EV/c4-extra-oracle.stdout.txt"

echo "== RED 4: missing one declared oracle pair still normalPass on otherwise-empty oracle =="
grep -v 'P01_faithful_typed' "$C4/w3/ace02c4-oracle.jsonl" > "$EV/oracle-missing-p01.jsonl"
"$BUN" "$CMP" "$EV/oracle-missing-p01.jsonl" "$C4/w1/core-panel-capture.jsonl" \
  "$C4/w1/receiving-panel-capture.jsonl" "$MAN" "$EV/c4-missing-pair-verdict.json" \
  > "$EV/c4-missing-pair.stdout.txt" 2> "$EV/c4-missing-pair.stderr.txt"
echo "EXIT=$?" | tee "$EV/c4-missing-pair.exit.txt"
cat "$EV/c4-missing-pair.stdout.txt"
