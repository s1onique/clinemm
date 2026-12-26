#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C2-C11 W4: fresh per-file proof + audit over the actual
# transitive closure, then the evidence seal (raw rows, verdicts, mutant and
# control records, replay, identities) and a complete SHA256SUMS manifest.
#
# It writes ONLY under this ACT's evidence directory. PRODUCTION_DELTA=NONE.
set -uo pipefail

ROOT=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
ACT="$ROOT/docs/acts/ACT-CLINEMM-OPD-01-C9-C2-C11-P-PLUS-DECISION-TO-TERMINAL-EXECUTABLE-CORRESPONDENCE-01"
EV="$ACT/evidence"
V="$ROOT/tools/formal-verification/verification"
mkdir -p "$EV/proofs" "$EV/rows" "$EV/kills" "$EV/controls" "$EV/replay"

run_dafny() { # $1=subcommand $2=target $3=logfile
  ( cd "$ROOT" && env XDG_CACHE_HOME=/tmp/c11q/nix-cache \
      NODE_PATH="$ROOT/tools/formal-verification/node_modules" \
      nix develop "path:$ROOT/tools/formal-verification" --command \
      dafny "$1" "$2" ) > "$3" 2>&1
}

# ---- the ACTUAL transitive closure, derived from the include graph ----
python3 - "$V" > "$EV/proofs/closure.txt" <<'PY'
import os, re, sys
V = sys.argv[1]
seen, order = set(), []
def walk(name):
    if name in seen: return
    seen.add(name)
    p = os.path.join(V, name)
    order.append(name)
    for inc in re.findall(r'^include "([^"]+)"', open(p).read(), re.M):
        walk(inc)
walk("opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy")
for n in order: print(n)
PY

echo "== PER-FILE VERIFY (fresh, transitive closure) ==" | tee "$EV/proofs/proofs.log"
while IFS= read -r f; do
  [ -z "$f" ] && continue
  run_dafny verify "$V/$f" "$EV/proofs/verify.$f.log"
  ve=$?
  echo "VERIFY|$f|exit=$ve|$(grep -m1 'verifier finished' "$EV/proofs/verify.$f.log" | tr -d '\r')" | tee -a "$EV/proofs/proofs.log"

# =====================================================================
# EVIDENCE SEAL
# =====================================================================
cp /tmp/c11q/expected.raw "$EV/rows/c11-expected-oracle.raw" 2>/dev/null
grep -E '^opd01c9c2c11:C11_POS|^OPD01C9C2C11_' /tmp/c11q/observed.log > "$EV/rows/c11-observed-real.raw" 2>/dev/null
cp /tmp/c11q/w3/log.txt "$EV/w3-qualification.log" 2>/dev/null
cp /tmp/c11q/replay/verdict.txt "$EV/replay/replay-verdict.json" 2>/dev/null
cp /tmp/c11q/replay/expected.raw "$EV/replay/replay-expected.raw" 2>/dev/null
grep -E '^opd01c9c2c11:C11_POS|^OPD01C9C2C11_' /tmp/c11q/replay/observed.log > "$EV/replay/replay-observed.raw" 2>/dev/null
cp /tmp/c11q/c9/verdict_c9.txt "$EV/replay/c9-conservation-verdict.json" 2>/dev/null
for d in /tmp/c11q/w3/mut/*/; do
  id=$(basename "$d")
  [ -f "$d/verdict.txt" ] && cp "$d/verdict.txt" "$EV/kills/$id-verdict.json"
  [ -f "$d/expected_mut.raw" ] && cp "$d/expected_mut.raw" "$EV/kills/$id-expected.raw"
  [ -f "$d/build.log" ] && cp "$d/build.log" "$EV/kills/$id-build.log"
done
for f in /tmp/c11q/w3/ctl/*.verdict.txt; do
  [ -f "$f" ] && cp "$f" "$EV/controls/$(basename "$f")"
done

# identity / subject record
{
  echo "SUBJECT_HEAD=$(cd "$ROOT" && git rev-parse HEAD)"
  echo "SUBJECT_TREE=$(cd "$ROOT" && git rev-parse HEAD^{tree})"
  echo "BRANCH=$(cd "$ROOT" && git rev-parse --abbrev-ref HEAD)"
  echo "CAPTURED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "--- participating tracked hashes ---"
  cd "$ROOT" && shasum -a 256 \
    tools/formal-verification/verification/opd01c9c2c11.p-plus-decision-terminal-successor.dfy \
    tools/formal-verification/verification/opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy \
    tools/formal-verification/verification/opd01c9c2c11.p-plus-correspondence-comparator.ts \
    apps/vscode/src/sdk/__tests__/opd01c9c2c11.p-plus-decision-terminal-correspondence.test.ts \
    tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-capture.test.ts \
    tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.dfy \
    tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.harness.dfy \
    tools/formal-verification/verification/opd01c9c2c9.correspondence-comparator.ts \
    apps/vscode/src/sdk/__tests__/opd01c9c2c9.registered-bound-start-capture.test.ts
  echo "--- frozen predecessor identities (must equal the contract values) ---"
  echo "C9_WITNESS must be 1755f6e1a4844d2226893d20459f5ee39285ecb322f62bfb0214283e176dc028"
  echo "C9_MODEL must be 40966dbf8f0172fc0e3312d27d6e58c335010b0173ebf3cd166ae863fc97d1bb"
  echo "C9_HARNESS must be 77c0d344c737642c6827f3bb0ea1769cda83561bab2050b62d0d1351a51dc2ec"
  echo "C9_COMPARATOR must be fa3330046c78867e23e74c06520680ab1f10c63961cef842cd357ea7e6276c3c"
  echo "--- toolchain ---"
  grep -E 'dafny:|z3   :|node :' "$EV/proofs/verify.opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy.log" 2>/dev/null
  echo "--- generated JS ---"
  ls -l /tmp/c11q/oracle/c11p.js 2>/dev/null
  shasum -a 256 /tmp/c11q/oracle/c11p.js 2>/dev/null
  echo "--- production delta (must be empty) ---"
  cd "$ROOT" && git diff --stat 815258e08fc404a1fd861e9f53fc355bdb402dd0 -- apps apps/vscode/src packages 2>/dev/null | tail -3
} > "$EV/identity.txt" 2>&1

# COMPLETE manifest from the ACT directory cwd, excluding itself
( cd "$ACT" && find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 shasum -a 256 > SHA256SUMS )
echo "MANIFEST_ENTRIES=$(wc -l < "$ACT/SHA256SUMS")"
echo "W4_SEAL_DONE"

done < "$EV/proofs/closure.txt"

echo "== PER-FILE AUDIT (fresh) ==" | tee -a "$EV/proofs/proofs.log"
while IFS= read -r f; do
  [ -z "$f" ] && continue
  run_dafny audit "$V/$f" "$EV/proofs/audit.$f.log"
  ae=$?
  echo "AUDIT|$f|exit=$ae|$(grep -m1 'auditor completed' "$EV/proofs/audit.$f.log" | tr -d '\r')" | tee -a "$EV/proofs/proofs.log"
done < "$EV/proofs/closure.txt"

echo "== ASSUMPTION SCAN (assume/axiom/verify-false/provider-lemma) ==" | tee -a "$EV/proofs/proofs.log"
grep -nE 'assume |axiom |verify false|\{:axiom\}|\{:verify false\}' $V/opd01c9c2c11.*.dfy \
  >> "$EV/proofs/assumptions.txt" 2>&1 || echo "NONE" >> "$EV/proofs/assumptions.txt"
cat "$EV/proofs/assumptions.txt" | tee -a "$EV/proofs/proofs.log"

echo "W4_PROOFS_DONE"
