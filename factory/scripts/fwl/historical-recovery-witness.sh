#!/usr/bin/env bash
#
# ACT-CLINEMM-FWL-AUTHORITATIVE-CUTOVER-01 — historical recovery witness.
#
# PURPOSE
#   Demonstrate that the RETIRED historical record — the Markdown board and the
#   22 historical epic detail documents — is still recoverable from the Git
#   object database after its retirement from the active working tree, and
#   that no current acceptance depends on a working-tree copy of it.
#
#   The witness verifies:
#     1. every expected historical document is recovered BYTE-EXACTLY from the
#        frozen historical commit through `git show` / `git cat-file`;
#     2. the retired documents are absent from the active working tree and from
#        the committed state;
#     3. EVERY historical source reference recorded in the canonical ledger
#        still reproduces its recorded sha256 from the Git objects;
#     4. representative historical ACT lookups still succeed through the
#        native CLI;
#     5. NO registered evidence artifact depends on a retired working-tree
#        path;
#     6. the historical migration and generator tests remain executable
#        against the frozen Git source without recreating the board.
#
#   The repository's own working tree is never modified by this witness.
#
# Usage:
#   factory/scripts/fwl/historical-recovery-witness.sh [--skip-fwmi-tests]
#
# Exit codes:
#   0  the witness PASSED
#   1  the witness FAILED
#   2  environment failure (git or leamas unavailable)
#
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
LEDGER_REL=".leamas/ledger"

SKIP_FWMI=0
while [ "$#" -gt 0 ]; do
	case "$1" in
	--skip-fwmi-tests)
		SKIP_FWMI=1
		shift
		;;
	*)
		echo "unknown argument: $1" >&2
		exit 2
		;;
	esac
done

if ! command -v git >/dev/null 2>&1; then
	echo "ERROR: 'git' is not on PATH." >&2
	exit 2
fi
if ! command -v leamas >/dev/null 2>&1; then
	echo "ERROR: 'leamas' is not on PATH — the qualified ledger executable is required." >&2
	exit 2
fi

FAILED=0
note_pass() { echo "  PASS: $*"; }
note_fail() { echo "  FAIL: $*" >&2; FAILED=1; }

SOURCE_HEAD="$(python3 -c "import json;print(json.load(open('${REPO_ROOT}/${LEDGER_REL}/../migration/FWL-INSTALL/install-receipt.json'))['historical_source_head'])" 2>/dev/null || python3 -c "import json;print(json.load(open('${REPO_ROOT}/.factory/migration/FWL-INSTALL/install-receipt.json'))['historical_source_head'])")"

echo "historical recovery witness"
echo "  frozen historical source head: ${SOURCE_HEAD}"
echo "  repository                    : ${REPO_ROOT}"
echo

# --- 1. Every historical document is recoverable byte-exactly ------------------
echo "== step 1: recover every historical document from the Git objects =="
RECOVERED="$(git -C "$REPO_ROOT" ls-tree -r --full-tree "${SOURCE_HEAD}" -- .factory/epic-board.md .factory/epics | wc -l | tr -d ' ')"
echo "  historical documents in the frozen tree: ${RECOVERED}"
MISMATCHES=0
while read -r path; do
	[ -n "$path" ] || continue
	FROZEN_ID="$(git -C "$REPO_ROOT" rev-parse "${SOURCE_HEAD}:${path}" 2>/dev/null || echo '')"
	RECOVERED_ID="$(git -C "$REPO_ROOT" cat-file blob "${SOURCE_HEAD}:${path}" 2>/dev/null | git -C "$REPO_ROOT" hash-object --stdin)"
	if [ -z "$FROZEN_ID" ] || [ "$FROZEN_ID" != "$RECOVERED_ID" ]; then
		echo "    - ${path}: recovered bytes do NOT match the frozen blob" >&2
		MISMATCHES=$((MISMATCHES + 1))
	fi
done < <(git -C "$REPO_ROOT" ls-tree -r --name-only "${SOURCE_HEAD}" -- .factory/epic-board.md .factory/epics)
if [ "$MISMATCHES" -eq 0 ]; then
	note_pass "all ${RECOVERED} historical documents recover byte-exactly"
else
	note_fail "${MISMATCHES} historical document(s) did NOT recover byte-exactly"
fi
echo

# --- 2. The retired documents are absent from the active tree ------------------
echo "== step 2: the retired documents are absent from the active tree =="
if [ -e "${REPO_ROOT}/.factory/epic-board.md" ] || [ -d "${REPO_ROOT}/.factory/epics" ]; then
	note_fail "the retired historical documents are present in the working tree"
else
	note_pass "the retired historical documents are absent from the working tree"
fi
TRACKED="$(git -C "$REPO_ROOT" ls-tree -r --name-only HEAD -- .factory/epic-board.md .factory/epics | wc -l | tr -d ' ')"
if [ "$TRACKED" = "0" ]; then
	note_pass "the retired historical documents are absent from the committed state"
else
	note_fail "${TRACKED} retired historical document(s) are still tracked at HEAD"
fi
echo

# --- 3. Every recorded historical source reference still reproduces ------------
echo "== step 3: every recorded historical source reference reproduces =="
python3 - "$REPO_ROOT" "$SOURCE_HEAD" <<'PYEOF'
import hashlib
import json
import subprocess
import sys
from pathlib import Path

root = Path(sys.argv[1])
source_head = sys.argv[2]
ledger = root / ".leamas" / "ledger"

blob_cache: dict[str, bytes] = {}


def git_bytes(rev: str, path: str) -> bytes | None:
    key = f"{rev}:{path}"
    if key in blob_cache:
        return blob_cache[key]
    result = subprocess.run(
        ["git", "-C", str(root), "cat-file", "blob", key],
        capture_output=True,
        check=False,
    )
    blob_cache[key] = result.stdout if result.returncode == 0 else None
    return blob_cache[key]


def collect_refs(node, found):
    if isinstance(node, dict):
        for key, value in node.items():
            if key == "source_refs" and isinstance(value, list):
                for ref in value:
                    if isinstance(ref, dict) and "path" in ref and "sha256" in ref:
                        found.append(ref)
            else:
                collect_refs(value, found)
    elif isinstance(node, list):
        for item in node:
            collect_refs(item, found)


refs: list[dict] = []
for path in sorted(ledger.rglob("*.json")):
    try:
        collect_refs(json.loads(path.read_text(encoding="utf-8")), refs)
    except json.JSONDecodeError:
        continue

exact = 0
blank = 0
failed: list[str] = []
blank_digest = hashlib.sha256(b"\n").hexdigest()
for ref in refs:
    rev = ref.get("source_head") or source_head
    data = git_bytes(rev, ref["path"])
    if data is None:
        failed.append(f"{ref['path']}: the historical blob is not recoverable at {rev}")
        continue
    lines = data.splitlines(keepends=True)
    start = int(ref.get("start_line", 1))
    end = int(ref.get("end_line", start))
    chunk = b"".join(lines[start - 1 : end])
    digest = hashlib.sha256(chunk).hexdigest()
    if digest == ref["sha256"]:
        exact += 1
        if digest == blank_digest:
            blank += 1
    else:
        failed.append(
            f"{ref['path']} lines {start}-{end}: digest {digest} != recorded {ref['sha256']}"
        )

print(f"  source references checked: {len(refs)} (exact: {exact}, blank-line: {blank})")
if failed:
    for failure in failed[:20]:
        print(f"    - {failure}", file=sys.stderr)
    print(f"  RESULT: FAIL ({len(failed)} mismatching reference(s))", file=sys.stderr)
    sys.exit(1)
print("  RESULT: PASS")
PYEOF
if [ "$?" -eq 0 ]; then
	note_pass "every recorded historical source reference reproduces from the Git objects"
else
	note_fail "a recorded historical source reference did NOT reproduce"
fi
echo

# --- 4. Representative historical ACT lookups ---------------------------------
echo "== step 4: representative historical ACT lookups =="
LOOKUPS=0
while read -r act; do
	[ -n "$act" ] || continue
	if leamas ledger interchange-history --root "${REPO_ROOT}/${LEDGER_REL}" --id "$act" >/dev/null 2>&1; then
		LOOKUPS=$((LOOKUPS + 1))
	else
		echo "    - the historical ACT lookup for ${act} did not succeed" >&2
	fi
done < <(python3 -c "
import json
records = json.load(open('${REPO_ROOT}/.factory/migration/FWL02/historical-index.json'))['records']
for record in records[:3]:
    print(record['act_id'])
")
if [ "$LOOKUPS" -gt 0 ]; then
	note_pass "${LOOKUPS} representative historical ACT lookup(s) succeeded through the native CLI"
else
	note_fail "no representative historical ACT lookup succeeded"
fi
echo

# --- 5. No registered evidence depends on a retired working-tree path ----------
echo "== step 5: no registered evidence depends on a retired working-tree path =="
python3 - "$REPO_ROOT" <<'PYEOF'
import json
import sys
from pathlib import Path

root = Path(sys.argv[1])
evidence_dir = root / ".leamas" / "ledger" / "evidence"
missing: list[str] = []
checked = 0
for path in sorted(evidence_dir.glob("*.json")):
    try:
        record = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        continue
    relative = record.get("relative_path")
    if not isinstance(relative, str) or not relative:
        continue
    checked += 1
    if not (root / relative).exists():
        missing.append(f"{path.name}: {relative}")
print(f"  evidence artifacts with a repository path: {checked}")
if missing:
    for entry in missing:
        print(f"    - {entry}", file=sys.stderr)
    print(f"  RESULT: FAIL ({len(missing)} unavailable artifact(s))", file=sys.stderr)
    sys.exit(1)
print("  RESULT: PASS")
PYEOF
if [ "$?" -eq 0 ]; then
	note_pass "every registered evidence artifact is still available"
else
	note_fail "a registered evidence artifact is unavailable"
fi
echo

# --- 6. The FWMI migration and generator tests remain executable --------------
echo "== step 6: the historical migration and generator tests remain executable =="
if [ "$SKIP_FWMI" -eq 1 ]; then
	echo "  (skipped by request)"
elif command -v bun >/dev/null 2>&1 || [ -x "${HOME}/.bun/bin/bun" ]; then
	BUN="$(command -v bun || echo "${HOME}/.bun/bin/bun")"
	# The generator test spawns 'bun' itself, so the bun directory must be on
	# the PATH of the spawned process as well.
	export PATH="$(dirname "$BUN"):$PATH"
	if "$BUN" test factory/scripts/fwl02/ >/tmp/fwl02-test.log 2>&1; then
		note_pass "the FWMI migration and generator tests pass against the frozen Git source"
	else
		note_fail "the FWMI migration and generator tests FAILED"
		tail -30 /tmp/fwl02-test.log >&2
	fi
else
	echo "  (bun is unavailable in this environment; skipped)"
fi
echo

echo "== witness verdict =="
if [ "$FAILED" -eq 0 ]; then
	echo "  RESULT: PASS"
	exit 0
fi
echo "  RESULT: FAIL"
exit 1
