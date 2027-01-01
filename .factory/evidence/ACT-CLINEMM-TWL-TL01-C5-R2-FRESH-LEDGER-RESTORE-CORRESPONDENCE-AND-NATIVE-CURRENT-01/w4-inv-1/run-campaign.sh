#!/usr/bin/env bash
# W4 — one authorized complete native composed campaign on the exact qualifying source.
# argv: <QUALIFYING_HEAD> <OUT_DIR> <LOG_PATH>
# TMPDIR must be OUTSIDE the repository: the operator-authorization store is
# resolved under os.tmpdir(), and a store inside a workspace root is (correctly)
# refused by the product, which would fail the connected corpus.
set -u
REF="${1:?ref}"
OUT_DIR="${2:?out-dir}"
LOG="${3:?log}"
cd /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
mkdir -p "$TMPDIR"
export XDG_CACHE_HOME="$TMPDIR/xdg-cache"
export PATH="$HOME/.bun/bin:/opt/homebrew/bin:$PATH"
echo "invocation_tmpdir=$TMPDIR" >> "$LOG"
nix develop path:./tools/formal-verification -c env -u FORCE_COLOR -u NO_COLOR bun \
  tools/formal-verification/verification/twl-tl01.composed.campaign.ts \
  --ref "$REF" \
  --out-dir "$OUT_DIR" \
  >> "$LOG" 2>&1
echo "campaign_exit=$?" >> "$LOG"
