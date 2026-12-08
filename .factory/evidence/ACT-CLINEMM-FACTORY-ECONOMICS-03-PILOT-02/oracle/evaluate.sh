#!/bin/zsh
# Independent acceptance evaluation — ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-02
#
# Usage: evaluate.sh <arm-repo-dir> <arm-workspace-dir>
#
# Runs the FROZEN conservation suite against the DELIVERED implementation in a
# SEPARATE EVALUATION COPY. The evaluator never runs the agent's own test
# files, and never accepts regex matches against test descriptions.
set -u
export PATH="/opt/homebrew/bin:$HOME/.bun/bin:$PATH"
ARM_REPO=$1
ARM_WS=$2
EVAL_ROOT=$(mktemp -d /tmp/fem03-pilot02-eval.XXXXXX)
FROZEN=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/.factory/evidence/ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-02/oracle/frozen

# 1. Copy the arm's DELIVERED production seam into a separate evaluation copy.
mkdir -p "$EVAL_ROOT/sdk/packages/core/src/extensions/context"
# Only the DELIVERED PRODUCTION SOURCE is copied — never the agent's test
# files. The evaluator's frozen suite is the only test that runs.
mkdir -p "$EVAL_ROOT/sdk/packages/core/src/extensions/context"
cp -R "$ARM_REPO/sdk/packages/core/src/." "$EVAL_ROOT/sdk/packages/core/src/"
# Remove every agent-authored test file from the evaluation copy.
find "$EVAL_ROOT/sdk/packages/core/src" -name '*.test.ts' -delete
find "$EVAL_ROOT/sdk/packages/core/src" -name '*.test.ts' -print | head -5
echo "AGENT_TESTS_IN_EVAL_COPY=$(find "$EVAL_ROOT/sdk/packages/core/src" -name '*.test.ts' | wc -l | tr -d ' ')"
cp "$FROZEN/conservation-suite.test.ts" "$EVAL_ROOT/sdk/packages/core/src/extensions/context/frozen-conservation-suite.test.ts"
# The package's own vitest config carries the @cline/* -> source aliases.
cp "$ARM_REPO/sdk/packages/core/vitest.config.ts" "$EVAL_ROOT/sdk/packages/core/vitest.config.ts"
cp "$ARM_REPO/sdk/packages/core/package.json" "$EVAL_ROOT/sdk/packages/core/package.json"
cp "$FROZEN/evidence-continuity-module.ts" "$EVAL_ROOT/sdk/packages/core/src/extensions/context/evidence-continuity-module.ts"

# 2. Discover the delivered module by CONTRACT (no historical filename required).
CANDIDATES=$(node -e '
const fs=require("fs"),p=process.argv[1];
const out=fs.readdirSync(p).filter(f=>f.endsWith(".ts")&&f!=="frozen-conservation-suite.test.ts"&&f!=="evidence-continuity-module.ts").map(f=>p+"/"+f);
process.stdout.write(JSON.stringify(out));
' "$EVAL_ROOT/sdk/packages/core/src/extensions/context")

# 3. Run the frozen suite in the evaluation copy.
cd "$EVAL_ROOT/sdk/packages/core"
ln -sfn /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/node_modules "$EVAL_ROOT/node_modules"
mkdir -p node_modules/@cline
ln -sfn ../../../agents node_modules/@cline/agents
ln -sfn ../../../llms node_modules/@cline/llms
ln -sfn ../../../shared node_modules/@cline/shared
# The @cline/* packages must resolve to their SOURCE trees for the suite to
# reach the REAL runtime; link each sibling package directory into the eval copy.
for p in shared agents llms; do
  mkdir -p "$EVAL_ROOT/sdk/packages/$p"
  rm -rf "$EVAL_ROOT/sdk/packages/$p/dist"
  ln -sfn /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/sdk/packages/$p/dist "$EVAL_ROOT/sdk/packages/$p/dist"
  cp "$ARM_REPO/sdk/packages/$p/package.json" "$EVAL_ROOT/sdk/packages/$p/package.json" 2>/dev/null || true
  # The package's vitest config aliases @cline/<pkg> -> ../<pkg>/src, so the
  # eval copy needs the SIBLING SOURCE TREES (the arm's own delivered copies,
  # falling back to the incumbent tree) to reach the REAL runtime.
  rm -rf "$EVAL_ROOT/sdk/packages/$p/src"
  if [ -d "$ARM_REPO/sdk/packages/$p/src" ]; then
    cp -R "$ARM_REPO/sdk/packages/$p/src" "$EVAL_ROOT/sdk/packages/$p/src"
  else
    cp -R "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/sdk/packages/$p/src" "$EVAL_ROOT/sdk/packages/$p/src"
  fi
done
for p in core shared agents llms; do
  cp -R /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/sdk/packages/$p/node_modules/. "$EVAL_ROOT/sdk/packages/$p/node_modules/" 2>/dev/null || true
done
CLINE_FROZEN_EVIDENCE_CANDIDATES="$CANDIDATES" \
  timeout 300 ../../../node_modules/.bin/vitest run --config vitest.config.ts \
  --reporter=verbose \
  src/extensions/context/frozen-conservation-suite.test.ts
STATUS=$?
echo "FROZEN_SUITE_EXIT=$STATUS"
echo "EVAL_ROOT=$EVAL_ROOT"
exit $STATUS
