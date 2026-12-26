#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-32-C3-C2 W5 -- seal SHA256SUMS over the ACT-owned evidence bytes.
set -u
cd "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/.factory/evidence/ACT-CLINEMM-AA-05-32-C3-C2-DIVERGENT-IMPLEMENTATION-CONVERGENCE-AND-ACTUAL-EXECUTION-CONTEXT-QUALIFICATION-01" || exit 1
rm -f SHA256SUMS
tmp=$(mktemp)
for f in *.md *.txt *.sh; do
	case "$f" in
	SHA256SUMS) continue ;;
	esac
	shasum -a 256 "$f" >> "$tmp"
done
mv "$tmp" SHA256SUMS
cat SHA256SUMS
