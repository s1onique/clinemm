#!/usr/bin/env bash
# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C6-C1 — fresh SP-MKT-ROOT-DOWNSTREAM run.
#
# Executes the COMMITTED dedicated C6 host witness on the committed, tracked-clean
# subject and captures the raw report + raw run log into THIS evidence directory.
# The evidence dir env makes the witness dump the actual observed profile bytes
# and per-case evidence JSON. No production source is modified.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../../../.." && pwd)"
WITNESS="src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c6.sp-mkt-root-downstream.host.test.ts"

cd "$REPO/apps/vscode"

echo "MKT_RUN_SUBJECT_HEAD=$(git -C "$REPO" rev-parse HEAD)"
echo "MKT_RUN_SUBJECT_TREE=$(git -C "$REPO" rev-parse 'HEAD^{tree}')"
echo "MKT_RUN_TRACKED_DIRTY=$(git -C "$REPO" status --porcelain --untracked-files=no | wc -l | tr -d ' ')"

AA01_C6_MKT_EVIDENCE_DIR="$HERE" \
	bun x vitest run --config vitest.config.ts --reporter=json --outputFile="$HERE/mkt-report.json" "$WITNESS" \
	2>&1 | tee "$HERE/mkt-run.log"
