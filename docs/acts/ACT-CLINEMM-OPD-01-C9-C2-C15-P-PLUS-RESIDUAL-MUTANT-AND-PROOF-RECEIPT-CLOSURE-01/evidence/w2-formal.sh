#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C2-C15 W2 — TERMINAL PROCESS-EXIT RECEIPTS for the
# missing 12 verify + 12 audit module pairs.
#
# C14 reported 17/17 verify and 17/17 audit SUCCESS RESULT LINES, but 12 of each
# carried NO process exit code: the parent job cmd_my6c23ckqqhzxqfn ended
# deadline_exceeded and the resume script treated a success result-line match as
# OK even for reused logs that had never been observed exiting. A result line is
# mathematical evidence; it is NOT a terminal process-exit observation.
#
# This driver re-executes ONLY the missing commands, one file at a time, with a
# durable receipt written IMMEDIATELY on each command's termination. Success for
# one command = actual exit 0 AND 0 errors (verify) / 0 findings (audit).
# A nonzero exit, a timeout, or a missing result line is NOT success.
#
# usage: w2-formal.sh <scratch> <outdir> <file1> [file2 ...]
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SCRATCH="${1:?usage: w2-formal.sh <scratch> <outdir> <file>...}"
OUTARG="${2:?usage: w2-formal.sh <scratch> <outdir> <file>...}"
shift 2
. "$HERE/lib-c15.sh"

OUT="$SCRATCH/w2"
mkdir -p "$OUT" "$OUTARG"
RUNLOG="$OUTARG/run.log"

for f in "$@"; do
  base="${f%.dfy}"
  d="$OUT/$base"
  rm -rf "$d"; mkdir -p "$d"
  if ! stage_closure "$d" "$f" > "$d/closure.list"; then
    echo "W2|STAGE_FAIL|$f" >> "$RUNLOG"
    continue
  fi
  closure_digest "$f" > "$d/closure.digest" 2>/dev/null
  cset=$(grep '^CLOSURE_SET_SHA256=' "$d/closure.digest" | cut -d= -f2)
  ccnt=$(grep '^CLOSURE_COUNT=' "$d/closure.digest" | cut -d= -f2)
  fsha=$(shasum -a 256 "$d/$f" | cut -d' ' -f1)

  for sub in verify audit; do
    log="$d/$sub.log"
    cwd="$d"
    argv="dafny $sub $f"
    t0=$(date -u +%Y-%m-%dT%H:%M:%SZ)
    drun_dafny "$d" "$log" "$sub" "$f"; e=$?
    t1=$(date -u +%Y-%m-%dT%H:%M:%SZ)
    # IMMEDIATE durable receipt for THIS command (written on each termination)
    python3 - "$OUTARG" "$f" "$sub" "$e" "$log" "$cwd" "$argv" "$fsha" \
              "$cset" "$ccnt" "$t0" "$t1" <<'PY'
import hashlib, json, os, re, sys
outarg, f, sub, e, log, cwd, argv, fsha, cset, ccnt, t0, t1 = sys.argv[1:13]
exit_code = int(e)
text = open(log, encoding="utf-8", errors="replace").read()

# ---- the verification / audit summary, parsed, never assumed ----
ver = re.search(r"verifier finished with (\d+) verified, (\d+) error", text)
aud = re.search(r"auditor completed with (\d+) finding", text)
if sub == "verify":
    verified = int(ver.group(1)) if ver else None
    errors = int(ver.group(2)) if ver else None
    result_line = ver.group(0) if ver else None
    success = (exit_code == 0 and errors == 0)
else:
    findings = int(aud.group(1)) if aud else None
    verified, errors = None, None
    result_line = aud.group(0) if aud else None
    success = (exit_code == 0 and findings == 0)

bad = re.search(r"timed out|time limit|Permission denied|command not found|No such file",
                text)
receipt = {
  "act": "ACT-CLINEMM-OPD-01-C9-C2-C15-P-PLUS-RESIDUAL-MUTANT-AND-PROOF-RECEIPT-CLOSURE-01",
  "module": f,
  "subcommand": sub,
  "argv": argv.split(),
  "cwd": cwd,
  "exit": exit_code,
  "completed": True,
  "resultLine": result_line,
  "verifiedCount": verified,
  "errorCount": errors,
  "findingCount": (findings if sub == "audit" else None),
  "success": bool(success),
  "launchFailureMarker": bool(bad),
  "fileSha256": fsha,
  "closureSetSha256": cset,
  "closureCount": int(ccnt) if ccnt else None,
  "closureMembers": [l.strip() for l in
                     open(os.path.join(cwd, "closure.list"), encoding="utf-8")
                     if l.strip()],
  "logPath": log,
  "logSha256": hashlib.sha256(open(log, "rb").read()).hexdigest(),
  "startedUtc": t0,
  "endedUtc": t1,
  "provenance": "fresh",
  "note": "process exit observed directly from the pinned verifier invocation",
}
p = os.path.join(outarg, "%s.%s.json" % (sub, f))
open(p, "w", encoding="utf-8").write(json.dumps(receipt, indent=1, sort_keys=True) + "\n")
print("W2|%s|%s|exit=%d|success=%s|%s" % (
    sub, f, exit_code, success, result_line), flush=True)
PY
    echo "W2_CMD_DONE|$sub|$f|exit=$e" >> "$RUNLOG"
  done
done
echo "W2_BATCH_DONE: $*"
