#!/usr/bin/env bash
# ACT-CLINEMM-ALM-05-C9 W1/R1 — ONE-CHANGE ABLATIONS for the two provenance guards.
#
# Each ablation removes EXACTLY ONE guard from an isolated copy of the collector,
# shows the specific negative control failing again, then restores the exact
# original bytes and proves the restore by SHA-256 and a GREEN re-run.
set -u
REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
cd "$REPO" || exit 1
W1=.factory/evidence/ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01/w1
COLLECTORS=tools/formal-verification/verification/alm05.correspondence.collectors.ts
TEST=tools/formal-verification/status/alm05.correspondence.provenance.test.ts
BUN=~/.bun/bin/bun

cp "$COLLECTORS" "$W1/collectors.orig.ts"
ORIG=$(shasum -a 256 "$COLLECTORS" | cut -d' ' -f1)
echo "ORIGINAL_SHA256 $ORIG"

echo
echo "=== ABLATION A: remove the FOREIGN D row guard (silently skip unknown names) ==="
perl -0pi -e 's/\t\tif \(!D_SUBKEY_SET\.has\(name\)\) \{\n\t\t\treasons\.push\(`oracle_foreign_row:\$\{name\}`\)\n\t\t\tcontinue\n\t\t\}\n/\t\tif (!D_SUBKEY_SET.has(name)) continue\n/' "$COLLECTORS"
if cmp -s "$COLLECTORS" "$W1/collectors.orig.ts"; then echo "ABLATION_A_NOT_APPLIED"; else echo "ABLATION_A_APPLIED"; fi
echo "ABLATED_SHA256 $(shasum -a 256 "$COLLECTORS" | cut -d' ' -f1)"
"$BUN" test "$TEST" 2>&1 | grep -E '^\(fail\)|✗|pass|fail$| tests? failed|Ran ' | tail -12
A_RC=${PIPESTATUS[0]}
echo "ABLATION_A_TEST_RC $A_RC"
cp "$W1/collectors.orig.ts" "$COLLECTORS"
echo "RESTORED_A_SHA256 $(shasum -a 256 "$COLLECTORS" | cut -d' ' -f1)"
[ "$(shasum -a 256 "$COLLECTORS" | cut -d' ' -f1)" = "$ORIG" ] && echo "RESTORE_A_BYTE_IDENTICAL yes" || echo "RESTORE_A_BYTE_IDENTICAL NO"

echo
echo "=== ABLATION B: remove the STALE-PRODUCER-DIGEST guard (accept digest B under expected A) ==="
perl -0pi -e 's/\t\tif \(p\.sourceDigest !== input\.expected\.sourceDigest\) \{\n\t\t\treasons\.push\(`observation_stale_provenance:\$\{cell\}:\$\{p\.sourceDigest\}`\)\n\t\t\tcontinue\n\t\t\}\n//' "$COLLECTORS"
if cmp -s "$COLLECTORS" "$W1/collectors.orig.ts"; then echo "ABLATION_B_NOT_APPLIED"; else echo "ABLATION_B_APPLIED"; fi
echo "ABLATED_SHA256 $(shasum -a 256 "$COLLECTORS" | cut -d' ' -f1)"
"$BUN" test "$TEST" 2>&1 | grep -E '^\(fail\)|✗|pass|fail$| tests? failed|Ran ' | tail -12
B_RC=${PIPESTATUS[0]}
echo "ABLATION_B_TEST_RC $B_RC"
cp "$W1/collectors.orig.ts" "$COLLECTORS"
echo "RESTORED_B_SHA256 $(shasum -a 256 "$COLLECTORS" | cut -d' ' -f1)"
[ "$(shasum -a 256 "$COLLECTORS" | cut -d' ' -f1)" = "$ORIG" ] && echo "RESTORE_B_BYTE_IDENTICAL yes" || echo "RESTORE_B_BYTE_IDENTICAL NO"

echo
echo "=== FINAL GREEN after byte-identical restore (both test files) ==="
"$BUN" test "$TEST" tools/formal-verification/status/alm05.correspondence.validator.test.ts 2>&1 | tail -6
echo "FINAL_RC ${PIPESTATUS[0]}"
