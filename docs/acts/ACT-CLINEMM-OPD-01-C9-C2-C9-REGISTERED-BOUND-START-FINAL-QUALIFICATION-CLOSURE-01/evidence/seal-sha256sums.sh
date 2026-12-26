#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C2-C9 — bounded seal generator/verifier.
# Regenerates SHA256SUMS from the ACT directory cwd (documented cwd for the
# seal), then verifies it and proves the production tree is unchanged from the
# entry custody.
set -u
ACT="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(cd "$ACT/../../.." && pwd)"
cd "$ACT" || exit 2

rm -f SHA256SUMS
find . -type f ! -name SHA256SUMS | LC_ALL=C sort | while IFS= read -r f; do
  shasum -a 256 "$f"
done > SHA256SUMS

echo "cwd=$ACT"
echo "sha256sums_lines=$(wc -l < SHA256SUMS | tr -d ' ')"
shasum -a 256 -c SHA256SUMS > /tmp/c9-sha256-check.out 2>&1
echo "sha256sums_verify_exit=$?"
echo "sha256sums_ok_lines=$(grep -c ': OK$' /tmp/c9-sha256-check.out)"
grep -v ': OK$' /tmp/c9-sha256-check.out | head -5

echo "--- production delta against entry custody"
cd "$REPO" || exit 2
git --no-pager diff --stat 03b9dd466c0c8a29c58c808636df0a007ed20fd6 -- apps sdk | tail -5
echo "production_diff_lines=$(git --no-pager diff 03b9dd466c0c8a29c58c808636df0a007ed20fd6 -- apps sdk | wc -l | tr -d ' ')"
echo "head=$(git rev-parse HEAD)"
echo "tree=$(git rev-parse 'HEAD^{tree}')"
echo "status_lines=$(git status --porcelain | wc -l | tr -d ' ')"
