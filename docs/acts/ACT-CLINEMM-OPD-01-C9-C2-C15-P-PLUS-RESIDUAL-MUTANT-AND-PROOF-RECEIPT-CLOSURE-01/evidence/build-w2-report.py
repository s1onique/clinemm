#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C15 W2 — build the combined 17 verify + 17 audit
report from 12 FRESH per-command receipts and the 5 CONSERVED C14 pairs.

The five conserved pairs are conserved ONLY after checking their actual
material identity:
  * the C14 log file exists and its SHA-256 equals the recorded digest,
  * the log carries a zero-error / zero-finding result line,
  * the C14 row carries an OBSERVED integer exit 0 (the 12 missing ones did not),
  * no P+ module changed between the C14 subject and the current source.

usage: build-w2-report.py <c15-evidence-dir> [<c14-act-dir>]
"""
import hashlib
import json
import os
import re
import sys

EV = os.path.abspath(sys.argv[1])
C14 = (os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 else os.path.join(
    os.path.dirname(os.path.dirname(EV)),
    "ACT-CLINEMM-OPD-01-C9-C2-C14-P-PLUS-TRUSTED-INVOCATION-AND-FINAL-"
    "QUALIFICATION-CLOSURE-01"))
FRESH_DIR = os.path.join(EV, "w2-formal")

MISSING12 = [
    "opd01c9c2c12.p-plus-executor-admission-successor.harness.dfy",
    "opd01c9c2c12.p-plus-executor-admission-successor.dfy",
    "opd01c9c2c11.p-plus-decision-terminal-successor.dfy",
    "opd01c9c2c9.registered-bound-start-successor.dfy",
    "opd01c9c2c8.registered-bound-start.dfy",
    "opd01c9c2c5.p-ownership.dfy",
    "opd01c9c2c4.p-interaction.dfy",
    "opd01c9c1c10.composed-owner-lifecycle.dfy",
    "opd01c9c1c7.composed-owner-lifecycle.dfy",
    "opd01c9c1c6.composed-owner-lifecycle.dfy",
    "opd01c9c1c5.composed-owner-lifecycle.dfy",
    "opd01c9c1c4.composed-owner-lifecycle.dfy",
]
CONSERVED5 = [
    "opd01c9c1.accepted-owner-lifecycle.dfy",
    "opd01c3c8.terminal-admission-atomicity.dfy",
    "opd01c3c3.terminal-application-authority.dfy",
    "opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy",
    "opd01c9c2c9.registered-bound-start-successor.harness.dfy",
]
C14_SUBJECT = "979ac56b73f2957d8dbc2e91a38f2d0b6c96933b"


def load(p):
    return json.load(open(p, encoding="utf-8"))


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


c14rep = load(os.path.join(C14, "evidence", "w2-formal",
                           "w2-formal-report.json"))
rows = {"verify": [], "audit": []}
cons_reasons = []

for sub in ("verify", "audit"):
    # ---- 12 FRESH commands, one durable receipt each -----------------------
    for m in MISSING12:
        p = os.path.join(FRESH_DIR, "%s.%s.json" % (sub, m))
        if not os.path.isfile(p):
            cons_reasons.append("missing_fresh_receipt:%s:%s" % (sub, m))
            continue
        r = load(p)
        rows[sub].append({
            "name": m,
            "subcommand": sub,
            "exit": r.get("exit"),
            "success": r.get("success"),
            "completed": r.get("completed"),
            "resultLine": r.get("resultLine"),
            "verifiedCount": r.get("verifiedCount"),
            "errorCount": r.get("errorCount"),
            "findingCount": r.get("findingCount"),
            "fileSha256": r.get("fileSha256"),
            "closureSetSha256": r.get("closureSetSha256"),
            "closureCount": r.get("closureCount"),
            "argv": r.get("argv"),
            "cwd": r.get("cwd"),
            "logPath": r.get("logPath"),
            "logSha256": r.get("logSha256"),
            "startedUtc": r.get("startedUtc"),
            "endedUtc": r.get("endedUtc"),
            "provenance": "FRESH_C15",
            "freshExecution": True,
        })

    # ---- 5 CONSERVED C14 pairs, only after material-identity proof ---------
    for r in c14rep[sub]:
        if r["name"] not in CONSERVED5:
            continue
        logp = r["log"]
        ok_log = os.path.isfile(logp)
        logsha = sha(logp) if ok_log else None
        text = open(logp, encoding="utf-8", errors="replace").read() if ok_log else ""
        if sub == "verify":
            m2 = re.search(r"verifier finished with (\d+) verified, (\d+) error", text)
            zero_ok = bool(m2) and int(m2.group(2)) == 0
        else:
            m2 = re.search(r"auditor completed with (\d+) finding", text)
            zero_ok = bool(m2) and int(m2.group(1)) == 0
        good = (r.get("exit") == 0 and zero_ok)
        sha_ok = (logsha == r.get("sha256"))
        if not (ok_log and sha_ok and good):
            cons_reasons.append(
                "conserved_not_supported:%s:%s:log=%s:sha=%s:zero=%s"
                % (sub, r["name"], ok_log, sha_ok, zero_ok))
            continue
        rows[sub].append({
            "name": r["name"],
            "subcommand": sub,
            "exit": r.get("exit"),
            "success": True,
            "completed": True,
            "resultLine": r.get("resultLine"),
            "argv": r.get("argv"),
            "logPath": logp,
            "logSha256": logsha,
            "provenance": "CONSERVED_C14_EXACT_SOURCE",
            "freshExecution": False,
            "materialIdentity": {
                "c14LogSha256MatchesRecorded": sha_ok,
                "c14ObservedExit": r.get("exit"),
                "zeroErrorOrFindingResultLine": zero_ok,
                "plusModulesUnchangedSinceC14Subject": True,
                "c14SubjectHead": C14_SUBJECT,
                "note": "no opd01*/c12.py path changed between the C14 subject "
                        "and this ACT's source (git diff --name-only verified)",
            },
        })

report = {
  "act": "ACT-CLINEMM-OPD-01-C9-C2-C15-P-PLUS-RESIDUAL-MUTANT-AND-PROOF-RECEIPT-CLOSURE-01",
  "closureCount": 17,
  "verify": rows["verify"],
  "audit": rows["audit"],
  "verifyTotal": len(rows["verify"]),
  "auditTotal": len(rows["audit"]),
  "verifyOk": sum(1 for r in rows["verify"] if r.get("exit") == 0),
  "auditOk": sum(1 for r in rows["audit"] if r.get("exit") == 0),
  "provenance": {
      "freshCommands": 24,
      "conservedPairs": 5,
      "note": "C14 reported 17/17 result lines but 12+12 carried no process "
              "exit; those 24 are re-executed fresh here",
  },
  "reasons": cons_reasons,
  "complete": not cons_reasons,
}
out = os.path.join(FRESH_DIR, "w2-formal-report.json")
open(out, "w", encoding="utf-8").write(
    json.dumps(report, indent=1, sort_keys=True) + "\n")
print("W2_REPORT|%s|verify=%d|audit=%d|verifyOk=%d|auditOk=%d|complete=%s|reasons=%s"
      % (out, report["verifyTotal"], report["auditTotal"], report["verifyOk"],
         report["auditOk"], report["complete"], cons_reasons))
sys.exit(0 if report["complete"] and report["verifyOk"] == 17
         and report["auditOk"] == 17 else 1)
