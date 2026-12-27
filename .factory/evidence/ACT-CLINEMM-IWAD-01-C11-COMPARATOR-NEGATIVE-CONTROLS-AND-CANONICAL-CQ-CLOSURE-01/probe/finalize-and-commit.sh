#!/usr/bin/env bash
# ACT-CLINEMM-IWAD-01-C11 — evidence seal + qualification-only commit.
set -u
REPO="/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
EV="$REPO/.factory/evidence/ACT-CLINEMM-IWAD-01-C11-COMPARATOR-NEGATIVE-CONTROLS-AND-CANONICAL-CQ-CLOSURE-01"
cd "$EV" || exit 90
find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 shasum -a 256 > SHA256SUMS
echo "--- SHA256SUMS ---"; cat SHA256SUMS
cd "$REPO" || exit 90
git add -A
git -c commit.gpgsign=false commit -q -m "ACT-CLINEMM-IWAD-01-C11: comparator integrity RED->GREEN, attempt/provenance corrections, raw corpus custody (qualification-only)"
echo "COMMIT_EXIT=$?"
git rev-parse HEAD
git rev-parse HEAD^{tree}
git status --short
