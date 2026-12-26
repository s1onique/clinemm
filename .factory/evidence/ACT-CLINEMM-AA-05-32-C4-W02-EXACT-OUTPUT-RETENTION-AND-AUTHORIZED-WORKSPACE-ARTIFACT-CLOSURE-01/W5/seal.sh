#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-32-C4-W02 — W5 seal.
# Computes W5/SHA256SUMS from the ACTUAL BYTES on disk of every ACT-owned path
# (the ACT evidence directory plus the additive witness/formal files) and records
# the qualifying committed subject identity in the header. The manifest never
# contains its own digest.
set -euo pipefail

REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
ACT=.factory/evidence/ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01
SRC="apps/vscode/src/sdk/aa0532c4.w02.admission.witness.test.ts
sdk/packages/core/src/extensions/tools/executors/aa0532c4.w02-retention.witness.test.ts
sdk/packages/core/src/extensions/tools/executors/aa0532c4.w02.bytes-artifact-scope.witness.test.ts
sdk/packages/core/src/runtime/command-policy/aa0532c4.w02-authority.witness.test.ts
tools/formal-verification/verification/aa0532c4.w02-exact-output-retention.dfy
tools/formal-verification/verification/aa0532c4.w02-correspondence-harness.dfy"

cd "$REPO"

SUBJECT=80d2fd3e2d8862f3b5bf6e6482c6416d44f43da6
TREE=66c867f6dc7e2c5562f3cf9e6a8ad9b316715edc

OUT="$ACT/W5/SHA256SUMS"

{
  echo "# ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01"
  echo "# qualifying_subject_commit=$SUBJECT"
  echo "# qualifying_subject_tree=$TREE"
  echo "# manifest_scope=ACT-owned evidence + additive witness/formal files"
  echo "# note=digests are of the working-tree bytes that were committed; this file is excluded from itself"
} > "$OUT"

{
  find "$ACT" -type f ! -name SHA256SUMS -print
  for f in $SRC; do echo "$f"; done
} | LC_ALL=C sort | while IFS= read -r p; do
  printf '%s  %s\n' "$(shasum -a 256 "$p" | awk '{print $1}')" "$p"
done >> "$OUT"

echo "SEAL_WRITTEN=$OUT"
echo "SEAL_ENTRIES=$(grep -vc '^#' "$OUT")"
git -C "$REPO" status --short
