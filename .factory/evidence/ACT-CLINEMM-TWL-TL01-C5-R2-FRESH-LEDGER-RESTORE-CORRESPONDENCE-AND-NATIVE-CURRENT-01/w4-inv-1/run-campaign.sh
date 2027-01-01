#!/usr/bin/env bash
# W4 — one authorized complete native composed campaign on the exact qualifying source.
# argv: <QUALIFYING_HEAD> <OUT_DIR> <LOG_PATH>
set -u
REF="${1:?ref}"
OUT_DIR="${2:?out-dir}"
LOG="${3:?log}"
cd /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
E="$PWD/.factory/evidence/ACT-CLINEMM-TWL-TL01-C5-R2-FRESH-LEDGER-RESTORE-CORRESPONDENCE-AND-NATIVE-CURRENT-01"
export XDG_CACHE_HOME="$E/w4-cache/xdg-cache"
export TMPDIR="$E/w4-cache/tmp"
export PATH="$HOME/.bun/bin:/opt/homebrew/bin:$PATH"
nix develop path:./tools/formal-verification -c env -u FORCE_COLOR -u NO_COLOR bun \
  tools/formal-verification/verification/twl-tl01.composed.campaign.ts \
  --ref "$REF" \
  --out-dir "$OUT_DIR" \
  > "$LOG" 2>&1
echo "campaign_exit=$?" >> "$LOG"
