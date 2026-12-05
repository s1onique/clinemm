#!/usr/bin/env bash
# ACT-CLINEMM-APPLICATION-VERIFICATION-01-CORRECTION-01 (W5) — the qualification runner.
#
# It runs the bounded qualification from a CLEAN CHECKOUT of one committed subject, records
# the identities, the commands and their exit statuses, the evidence paths with their byte
# sizes and SHA-256 digests, the verifier verdicts and the cleanup results, and writes one
# manifest. Every fact in the manifest is OBSERVED, never asserted.
#
# Usage: qualify.sh <subject-checkout> <evidence-dir> <manifest-out>
set -uo pipefail

SUBJECT_CHECKOUT="$1"
EVIDENCE_DIR="$2"
MANIFEST="$3"

cd "$SUBJECT_CHECKOUT"
export PATH="$HOME/.bun/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

# ENVIRONMENT HYGIENE: the inherited TMPDIR can be a sandbox-SYNTHESIZED temp root that
# was already removed by the time this run starts. A stale TMPDIR makes every child
# process that writes a temp file fail with ENOENT, which is a HARNESS artifact and not
# an observation about the subject. The run therefore owns a real temp root.
# The root must NOT be nested under the inherited TMPDIR: that path can be a
# sandbox-SYNTHESIZED temp root which is REMOVED while the run is in flight, which
# invalidates every nested path a child process derives from it (observed as an ENOENT
# on a Vitest SSR temp file). `/tmp` is a stable location on this platform.
RUN_TMPDIR="$(mktemp -d "/tmp/clinemm-qualify-tmp-XXXXXX")"
export TMPDIR="$RUN_TMPDIR"
export TMP="$RUN_TMPDIR"
export TEMP="$RUN_TMPDIR"

# The manifest is written DIRECTLY: a `tee` process substitution can be torn down before
# it flushes, which truncates the canonical receipt to zero bytes. The original stdout is
# kept on fd 3 so the receipt can be echoed at the end WITHOUT reading and writing the same
# file at once (which the shell refuses).
exec 3>&1
exec > "$MANIFEST" 2>&1

echo "# Qualification manifest"
echo "generated_at_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "subject_checkout=$SUBJECT_CHECKOUT"
echo "evidence_dir=$EVIDENCE_DIR"
echo "run_tmpdir=$RUN_TMPDIR"
echo

echo "## 1. Subject identity"
echo "SUBJECT_HEAD=$(git rev-parse HEAD)"
echo "TREE=$(git rev-parse HEAD^{tree})"
echo "BRANCH=$(git rev-parse --abbrev-ref HEAD)"
echo "describe=$(git describe --always --dirty 2>/dev/null || echo unknown)"
echo

echo "## 2. Tracked cleanliness (pre-run)"
echo "tracked_dirty_count=$(git status --porcelain --untracked-files=no | wc -l | tr -d ' ')"
git status --porcelain --untracked-files=no
echo

echo "## 3. Executable build identities"
echo "extension_version=$(node -p "require('$SUBJECT_CHECKOUT/apps/vscode/package.json').version")"
echo "elm_kernel_path=apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js"
if [ -f apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js ]; then
	echo "elm_kernel_sha256=$(shasum -a 256 apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js | awk '{print $1}')"
	echo "elm_kernel_bytes=$(wc -c < apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js | tr -d ' ')"
else
	echo "elm_kernel_sha256=ABSENT"
	echo "elm_kernel_bytes=0"
fi
for entry in sdk/packages/shared/dist/index.js sdk/packages/agents/dist/index.js sdk/packages/core/dist/index.js; do
	if [ -f "$entry" ]; then
		echo "sdk_entry=$entry sha256=$(shasum -a 256 "$entry" | awk '{print $1}') bytes=$(wc -c < "$entry" | tr -d ' ')"
	else
		echo "sdk_entry=$entry ABSENT"
	fi
done
echo

echo "## 4. Commands and exit statuses"
mkdir -p "$EVIDENCE_DIR"
echo "command=bun .cline/skills/verify-clinemm/scripts/check-feature-map.ts"
bun .cline/skills/verify-clinemm/scripts/check-feature-map.ts
echo "exit=$?"
echo

echo "command=cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts"
( cd apps/vscode && VERIFY_CLINEMM_EVIDENCE_DIR="$EVIDENCE_DIR" bunx vitest run --config vitest.config.verify-clinemm.ts )
echo "exit=$?"
echo

echo "## 5. Immutable per-run evidence paths"
find "$EVIDENCE_DIR" -type f | sort | while read -r file; do
	echo "evidence_file=$file bytes=$(wc -c < "$file" | tr -d ' ') sha256=$(shasum -a 256 "$file" | awk '{print $1}')"
done
echo

echo "## 6. Tracked cleanliness (post-run)"
echo "tracked_dirty_count=$(git status --porcelain --untracked-files=no | wc -l | tr -d ' ')"
git status --porcelain --untracked-files=no
echo

echo "## 7. Verifier verdicts recorded in the evidence records"
find "$EVIDENCE_DIR" -name "*.evidence.json" | sort | while read -r file; do
	echo "record=$file"
	node -e '
		const fs = require("node:fs")
		const e = JSON.parse(fs.readFileSync(process.argv[1], "utf8"))
		console.log("  runId=" + e.runId)
		console.log("  subject.sourceHead=" + e.subject.sourceHead)
		console.log("  subject.entryHead=" + e.subject.entryHead)
		console.log("  build.extensionVersion=" + e.subject.build.extensionVersion)
		console.log("  build.twlKernelSha256=" + e.subject.build.twlKernelSha256)
		console.log("  build.sdkBuildSha256=" + e.subject.build.sdkBuildSha256)
		console.log("  command.terminalState=" + (e.command && e.command.terminalState))
		console.log("  twl.verdict=" + (e.twl && e.twl.verdict) + " itemState=" + (e.twl && e.twl.itemState) + " ledgerRevision=" + (e.twl && e.twl.ledgerRevision))
		console.log("  twl.durable.available=" + (e.twl && e.twl.durable.available) + " durable.revision=" + (e.twl && e.twl.durable.revision))
		console.log("  incident.classification=" + e.incident.classification)
		console.log("  cleanup.runOwnedRootRemoved=" + e.cleanup.runOwnedRootRemoved + " evidenceRetained=" + e.cleanup.evidenceRetained + " environmentRestored=" + e.cleanup.environmentRestored)
		console.log("  cleanup.cleanupErrors=" + JSON.stringify(e.cleanup.cleanupErrors))
	' "$file"
done

exec 1>&3
cat "$MANIFEST"
