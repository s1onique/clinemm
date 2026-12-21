#!/bin/bash
# ACT-CLINEMM-CI-05-B-C1 — W3 clean exact-source local package witness.
# MANUAL ARTIFACT — NOT RELEASE QUALIFIED. Local source witness only; the
# hosted GitHub Actions run is NOT_EXECUTED.
set -u
export PATH="/tmp/ci05bc1-toolchain/bun-darwin-aarch64:/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin:/nix/var/nix/profiles/default/bin:/run/current-system/sw/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

R="$1"
WIT="$2"
STAGING="/tmp/ci05bc1-staging"
HEAD_SHA="55055a5c2a816519754faf1cf7fb59557767ed17"
TREE_SHA="ec130fef79e197ce6648994bdca0a963196f41d1"
SHORT_SHA="55055a5c2"
VERSION="4.1.26"
VSIX="clinemm-$VERSION-$SHORT_SHA-universal.vsix"
RECEIPT="$R/checks-receipt.json"

cd "$WIT" || exit 1
: > "$R/chain.log"; : > "$R/exits.txt"; rm -f "$RECEIPT" "$R/record.log"

step() { name=$1; shift; echo "===== STEP $name: $*" >> "$R/chain.log"; "$@" >> "$R/$name.log" 2>&1; rc=$?; echo "$name exit=$rc" >> "$R/exits.txt"; return $rc; }

record() {
  id=$1; cmd=$2; shift 2
  python3 scripts/vsix_artifact.py record-check \
    --receipt "$RECEIPT" --check-id "$id" --command "$cmd" \
    --source-head "$HEAD_SHA" --source-tree "$TREE_SHA" --local-witness "$@" >> "$R/record.log" 2>&1
  rc=$?
  echo "record-$id exit=$rc" >> "$R/exits.txt"
  return $rc
}

{
  echo "WIT=$WIT"
  git rev-parse HEAD
  git rev-parse 'HEAD^{tree}'
  git status --short
  echo "bun=$(bun --version)"
  echo "node=$(node --version)"
  echo "python3=$(python3 --version)"
  echo "elm=$(/opt/homebrew/bin/elm --version 2>&1)"
} >> "$R/chain.log" 2>&1

START=$(date -u +%Y-%m-%dT%H:%M:%SZ); echo "$START" > "$R/build-started-at.txt"

step admit python3 scripts/vsix_artifact.py admit --repo-root . --event-name workflow_dispatch --repository s1onique/clinemm --ref refs/heads/main --declared-sha "$HEAD_SHA" --github-output "$R/admit-outputs.txt" \
  && record admit "python3 scripts/vsix_artifact.py admit --repo-root . --event-name workflow_dispatch --repository s1onique/clinemm --ref refs/heads/main --declared-sha $HEAD_SHA" \
  || { echo CHAIN_ABORT_ADMIT >> "$R/exits.txt"; exit 1; }

step install bun install --frozen-lockfile && record install "bun install --frozen-lockfile" || { echo CHAIN_ABORT_INSTALL >> "$R/exits.txt"; exit 1; }

step buildsdk bun run build:sdk && record build-sdk "bun run build:sdk" || { echo CHAIN_ABORT_BUILDSDK >> "$R/exits.txt"; exit 1; }

step native bash -c 'test -f apps/vscode/node_modules/better-sqlite3/build/Release/better_sqlite3.node' && record build-tree-better-sqlite3 "test -f apps/vscode/node_modules/better-sqlite3/build/Release/better_sqlite3.node" || { echo CHAIN_ABORT_NATIVE >> "$R/exits.txt"; exit 1; }

step prepublish bash -c 'cd apps/vscode && CLINE_ENVIRONMENT=production bun run vscode:prepublish' && record prepublish "cd apps/vscode && CLINE_ENVIRONMENT=production bun run vscode:prepublish" || { echo CHAIN_ABORT_PREPUBLISH >> "$R/exits.txt"; exit 1; }

step elmkernels env ELM_DEPENDENCY_CACHE="$HOME/.elm" bash scripts/build_elm_policy_kernels.sh && record elm-kernels "ELM_DEPENDENCY_CACHE=\$HOME/.elm bash scripts/build_elm_policy_kernels.sh" --acquisition-json "{\"mode\":\"seeded_local_dependency_cache\",\"elmVersion\":\"0.19.2\",\"cache\":\"$HOME/.elm\",\"platform\":\"darwin/arm64\"}" || { echo CHAIN_ABORT_ELM >> "$R/exits.txt"; exit 1; }

step provenance python3 scripts/vsix_artifact.py provenance --repo-root . --apps-vscode apps/vscode --source-head "$HEAD_SHA" --source-tree "$TREE_SHA" --build-started-at "$START" && record provenance "python3 scripts/vsix_artifact.py provenance --repo-root . --apps-vscode apps/vscode" || { echo CHAIN_ABORT_PROVENANCE >> "$R/exits.txt"; exit 1; }

rm -rf "$STAGING"; mkdir -p "$STAGING"
step package python3 scripts/vsix_artifact.py package --apps-vscode apps/vscode --out "$STAGING/$VSIX" && record package "python3 scripts/vsix_artifact.py package --apps-vscode apps/vscode --out $STAGING/$VSIX" || { echo CHAIN_ABORT_PACKAGE >> "$R/exits.txt"; exit 1; }

step verify python3 scripts/vsix_artifact.py verify --repo-root . --apps-vscode apps/vscode --vsix "$STAGING/$VSIX" --staging-dir "$STAGING" --source-head "$HEAD_SHA" --source-tree "$TREE_SHA" --event-name workflow_dispatch --repository s1onique/clinemm --ref refs/heads/main --declared-sha "$HEAD_SHA" --workflow-file .github/workflows/ext-vscode-artifact.yml --workflow-name 'ClineMM — Build VSIX artifact' --run-id LOCAL_SOURCE_WITNESS --run-attempt LOCAL_SOURCE_WITNESS --runner-os darwin --runner-arch arm64 --checks-receipt "$RECEIPT" --local-witness --github-output "$R/verify-outputs.txt" || { echo CHAIN_ABORT_VERIFY >> "$R/exits.txt"; exit 1; }

step check python3 scripts/vsix_artifact.py check --staging-dir "$STAGING" || { echo CHAIN_ABORT_CHECK >> "$R/exits.txt"; exit 1; }

echo CHAIN_COMPLETE >> "$R/exits.txt"
