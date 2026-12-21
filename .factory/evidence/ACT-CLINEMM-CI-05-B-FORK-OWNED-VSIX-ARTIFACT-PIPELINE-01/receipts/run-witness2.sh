#!/bin/bash
# W3 re-run: clean exact-source local witness at amended SUBJECT_HEAD 1c7e50fa0...
set -u
export PATH=/tmp/ci05b-toolchain/bin:/tmp/ci05b-toolchain/bun-darwin-aarch64:/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin:$PATH
R=/tmp/ci05b-witness2-receipts
WIT=/tmp/ci05b-witness2-1797846000
STAGING=/tmp/ci05b-witness2-staging
HEAD_SHA=1c7e50fa0ca134d65df87fb1d269604996c004d6
TREE_SHA=6c74868522552e3ba04aa113165d2c1ae6076ba4
SHORT_SHA=1c7e50fa0
VERSION=4.1.26
VSIX=clinemm-$VERSION-$SHORT_SHA-universal.vsix
cd "$WIT" || exit 1

step() { name=$1; shift; echo "===== STEP $name: $*" >> "$R/chain.log"; "$@" >> "$R/$name.log" 2>&1; rc=$?; echo "$name exit=$rc" >> "$R/exits.txt"; return $rc; }

: > "$R/exits.txt"; : > "$R/chain.log"
cd "$WIT"
echo "WIT=$WIT" >> "$R/chain.log"
git rev-parse HEAD >> "$R/chain.log"; git rev-parse 'HEAD^{tree}' >> "$R/chain.log"; git status --short >> "$R/chain.log"

step admit python3 scripts/vsix_artifact.py admit --repo-root . --event-name workflow_dispatch --repository s1onique/clinemm --ref refs/heads/main --declared-sha $HEAD_SHA --github-output $R/admit-outputs.txt || { echo CHAIN_ABORT_ADMIT >> "$R/exits.txt"; exit 1; }

START=$(date -u +%Y-%m-%dT%H:%M:%SZ); echo "$START" > $R/build-started-at.txt
step install bun install --frozen-lockfile || { echo CHAIN_ABORT_INSTALL >> "$R/exits.txt"; exit 1; }
step buildsdk bun run build:sdk || { echo CHAIN_ABORT_BUILDSDK >> "$R/exits.txt"; exit 1; }
step prepublish bash -c 'cd apps/vscode && CLINE_ENVIRONMENT=production bun run vscode:prepublish' || { echo CHAIN_ABORT_PREPUBLISH >> "$R/exits.txt"; exit 1; }
step elmkernels env ELM_DEPENDENCY_CACHE=/tmp/elm-home bash scripts/build_elm_policy_kernels.sh || { echo CHAIN_ABORT_ELM >> "$R/exits.txt"; exit 1; }
step provenance python3 scripts/vsix_artifact.py provenance --repo-root . --apps-vscode apps/vscode --source-head $HEAD_SHA --source-tree $TREE_SHA --build-started-at "$START" || { echo CHAIN_ABORT_PROVENANCE >> "$R/exits.txt"; exit 1; }
rm -rf "$STAGING"; mkdir -p "$STAGING"
step package python3 scripts/vsix_artifact.py package --apps-vscode apps/vscode --out "$STAGING/$VSIX" || { echo CHAIN_ABORT_PACKAGE >> "$R/exits.txt"; exit 1; }
step verify python3 scripts/vsix_artifact.py verify --repo-root . --apps-vscode apps/vscode --vsix "$STAGING/$VSIX" --staging-dir "$STAGING" --source-head $HEAD_SHA --source-tree $TREE_SHA --event-name workflow_dispatch --repository s1onique/clinemm --ref refs/heads/main --declared-sha $HEAD_SHA --workflow-file .github/workflows/ext-vscode-artifact.yml --workflow-name 'ClineMM — Build VSIX artifact' --run-id LOCAL_SOURCE_WITNESS --run-attempt LOCAL_SOURCE_WITNESS --runner-os darwin --runner-arch arm64 --local-witness --github-output $R/verify-outputs.txt || { echo CHAIN_ABORT_VERIFY >> "$R/exits.txt"; exit 1; }
step check python3 /tmp/ci05b-witness2-1797846000/scripts/vsix_artifact.py check --staging-dir "$STAGING" || { echo CHAIN_ABORT_CHECK >> "$R/exits.txt"; exit 1; }
echo CHAIN_COMPLETE >> "$R/exits.txt"
