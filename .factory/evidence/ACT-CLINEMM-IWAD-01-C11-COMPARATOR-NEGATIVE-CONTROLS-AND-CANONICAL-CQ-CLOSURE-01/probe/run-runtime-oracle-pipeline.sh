#!/usr/bin/env bash
# ACT-CLINEMM-IWAD-01-C11 — W1 compiled runtime correspondence pipeline.
#   1. regenerate the generated harness from the raw MEASURED corpus
#   2. dafny build --target:js the generated harness (incumbent 4.11.0)
#   3. execute the compiled harness under node (26.0.0)
#   4. run the CORRECTED comparator against the raw corpus + actual oracle bytes
# Usage: run-runtime-oracle-pipeline.sh <corpus.json> <evidence-dir>
set -u
REPO="/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
BUN="$HOME/.bun/bin/bun"
DAFNY="/run/current-system/sw/bin/dafny"
NODE="/opt/homebrew/bin/node"
export PATH="/opt/homebrew/bin:$PATH"
VER="$REPO/tools/formal-verification/verification"
FV="$REPO/tools/formal-verification"
CORPUS="$1"; EV="$2"
GEN="$VER/iwad01c10.runtime-correspondence.harness.dfy"
ORACLE="$EV/c11-runtime-oracle.txt"
cd "$FV" || exit 90

echo "--- 1. generator ---"
"$BUN" verification/iwad01c10.runtime-oracle-harness-generator.ts "$GEN" "$CORPUS"
GEXIT=$?
echo "GENERATOR_EXIT=$GEXIT"
[ "$GEXIT" -ne 0 ] && exit $GEXIT

echo "--- 2. dafny build --target:js ---"
"$DAFNY" build --target:js verification/iwad01c10.runtime-correspondence.harness.dfy
BEXIT=$?
echo "DAFNY_BUILD_EXIT=$BEXIT"
[ "$BEXIT" -ne 0 ] && exit $BEXIT

echo "--- 3. execute compiled harness ---"
"$NODE" verification/iwad01c10.runtime-correspondence.harness.js > "$ORACLE"
RExit=$?
echo "NODE_RUN_EXIT=$RExit"
[ "$RExit" -ne 0 ] && exit $RExit

echo "--- 4. corrected comparator ---"
CSHA=$(shasum -a 256 "$CORPUS" | awk '{print $1}')
OSHA=$(shasum -a 256 "$ORACLE" | awk '{print $1}')
echo "CORPUS_SHA256=$CSHA"
echo "ORACLE_SHA256=$OSHA"
cd "$VER" || exit 90
"$BUN" iwad01c10.runtime-comparison.ts "$CORPUS" "$ORACLE" "$EV/c11-runtime-comparison-receipt.json" \
  --corpus-sha256 "$CSHA" --oracle-sha256 "$OSHA"
CEXIT=$?
echo "COMPARATOR_EXIT=$CEXIT"
exit $CEXIT
