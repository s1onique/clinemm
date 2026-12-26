#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-32-C2 — seal this ACT's evidence artifacts.
# Writes SHA256SUMS with repository-root-relative paths (repo-root relative,
# like the sealed parent/C1 manifests). Read-only w.r.t. everything else.
set -uo pipefail
ROOT="/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
EV="$ROOT/.factory/evidence/ACT-CLINEMM-AA-05-32-C2-WITNESS-FIRST-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-CORRESPONDENCE-CLOSURE-01"
cd "$ROOT" || exit 2
REL=".factory/evidence/ACT-CLINEMM-AA-05-32-C2-WITNESS-FIRST-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-CORRESPONDENCE-CLOSURE-01"
# The witness source is sealed by the commit that carries it; the SHA256SUMS
# line for it is computed from the committed bytes at seal time.
OUT="$EV/SHA256SUMS"
: > "$OUT"
find "$REL" -type f ! -name SHA256SUMS -print | LC_ALL=C sort | while IFS= read -r p; do
	sha256sum "$p"
done >> "$OUT"
sha256sum apps/vscode/src/sdk/aa0532c2.execution-context-and-exact-output-retention.witness.test.ts >> "$OUT"
echo "SEALED_LINES=$(wc -l < "$OUT" | tr -d ' ')"
cat "$OUT"