#!/usr/bin/env bash
set -uo pipefail
REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
source "$REPO/scripts/elm_artifact_cache_cleanup.sh"

pass=0; fail=0
check(){ if [ "$1" = "$2" ]; then echo "PASS: $3"; pass=$((pass+1)); else echo "FAIL: $3 (got=$1 want=$2)"; fail=$((fail+1)); fi; }

# --- normal cleanup witness (seeded + unseeded both use this helper) ---
W=$(mktemp -d)
mkdir -p "$W/0.19.2/packages/elm/core/1.0.5" "$W/0.19.2/packages/elm/json/1.1.4"
printf 'cacheA' > "$W/0.19.2/packages/elm/core/1.0.5/artifacts.dat"
printf 'cacheB' > "$W/0.19.2/packages/elm/json/1.1.4/artifacts.dat"
: > "$W/0.19.2/packages/lock"
set +e
out=$(drop_compiler_artifact_cache "$W/0.19.2/packages" 2>&1); rc=$?
set -e
check "$rc" "0" "normal cleanup exit 0"
residual=$(find "$W/0.19.2/packages" -type f -name 'artifacts.dat' | wc -l | tr -d ' ')
check "$residual" "0" "normal cleanup zero residual artifacts.dat"
check "$( [ -e "$W/0.19.2/packages/lock" ] && echo present || echo gone )" "gone" "normal cleanup lock removed"
case "$out" in *ZERO_RESIDUAL*) echo "PASS: normal cleanup prints ZERO_RESIDUAL"; pass=$((pass+1));; *) echo "FAIL: ZERO_RESIDUAL marker missing: $out"; fail=$((fail+1));; esac

# --- refused failed-cleanup path (read-only dir => deletion error propagated) ---
W2=$(mktemp -d)
mkdir -p "$W2/0.19.2/packages/elm/core/1.0.5"
printf 'cacheX' > "$W2/0.19.2/packages/elm/core/1.0.5/artifacts.dat"
chmod 555 "$W2/0.19.2/packages/elm/core/1.0.5"
set +e
out2=$(drop_compiler_artifact_cache "$W2/0.19.2/packages" 2>&1); rc2=$?
set -e
check "$rc2" "1" "failed-cleanup refuses nonzero"
case "$out2" in *HALT_ELM_ARTIFACT_CACHE_CLEANUP*) echo "PASS: failed-cleanup halts with reason"; pass=$((pass+1));; *) echo "FAIL: no halt reason: $out2"; fail=$((fail+1));; esac
chmod 755 "$W2/0.19.2/packages/elm/core/1.0.5"
rm -rf "$W" "$W2"

echo "SUMMARY pass=$pass fail=$fail"
[ "$fail" -eq 0 ]
