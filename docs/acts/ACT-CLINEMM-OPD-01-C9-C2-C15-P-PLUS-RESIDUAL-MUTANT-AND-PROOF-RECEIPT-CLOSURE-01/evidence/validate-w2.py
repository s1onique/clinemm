#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C15 W2 — exact 17-verify / 17-audit EXIT validator.

FAIL-CLOSED replacement for the C14 acceptance predicate that accepted
`verifyTotal == 17 and verifyOk == 17` while 12 of the 17 rows carried NO
process exit at all (the parent job ended deadline_exceeded and a success
result line was treated as OK for logs that had never been observed exiting).

A result line is mathematical evidence; it is NOT a terminal process-exit
observation. This validator requires, for EVERY one of the exact 17 modules,
in BOTH subcommands: a unique row, an OBSERVED integer process exit, exit == 0,
a completed invocation, and a zero-error / zero-finding result line.
It never accepts a count.

usage: validate-w2.py <w2-formal-report.json>   -> exit 0 ONLY if qualified
"""
import json
import re
import sys

REQUIRED17 = [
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
    "opd01c9c1.accepted-owner-lifecycle.dfy",
    "opd01c3c8.terminal-admission-atomicity.dfy",
    "opd01c3c3.terminal-application-authority.dfy",
    "opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy",
    "opd01c9c2c9.registered-bound-start-successor.harness.dfy",
]

VERIFY_SUMMARY = re.compile(r"verifier finished with (\d+) verified, (\d+) error")
AUDIT_SUMMARY = re.compile(r"auditor completed with (\d+) finding")


def validate(report):
    reasons = []
    if not isinstance(report, dict):
        return False, ["report_not_object"]

    for sub in ("verify", "audit"):
        rows = report.get(sub)
        if not isinstance(rows, list):
            reasons.append("%s:rows_missing" % sub)
            continue
        names = [r.get("name") for r in rows if isinstance(r, dict)]
        if len(rows) != len(REQUIRED17):
            reasons.append("%s:row_count=%d!=%d" % (sub, len(rows), len(REQUIRED17)))
        if len(set(names)) != len(names):
            dups = sorted({n for n in names if names.count(n) > 1})
            reasons.append("%s:duplicate_modules=%s" % (sub, dups))
        missing = sorted(set(REQUIRED17) - set(names))
        unexpected = sorted(set(n for n in names if n) - set(REQUIRED17))
        if missing:
            reasons.append("%s:missing_modules=%s" % (sub, missing))
        if unexpected:
            reasons.append("%s:unexpected_modules=%s" % (sub, unexpected))

        for r in rows:
            if not isinstance(r, dict):
                reasons.append("%s:row_not_object" % sub)
                continue
            n = r.get("name")
            tag = "%s/%s" % (sub, n)

            # an OBSERVED integer process exit is MANDATORY
            exit_code = r.get("exit")
            if not isinstance(exit_code, int) or isinstance(exit_code, bool):
                reasons.append("%s:no observed integer process exit (exit=%r)"
                               % (tag, exit_code))
            elif exit_code != 0:
                reasons.append("%s:nonzero process exit %d" % (tag, exit_code))

            if r.get("completed") is not True:
                reasons.append("%s:invocation not completed" % tag)
            if r.get("success") is not True:
                reasons.append("%s:not successful" % tag)

            rl = r.get("resultLine") or ""
            if sub == "verify":
                m = VERIFY_SUMMARY.search(rl)
                if not m:
                    reasons.append("%s:no verifier summary" % tag)
                elif int(m.group(2)) != 0:
                    reasons.append("%s:nonzero verifier error count" % tag)
            else:
                m = AUDIT_SUMMARY.search(rl)
                if not m:
                    reasons.append("%s:no auditor summary" % tag)
                elif int(m.group(1)) != 0:
                    reasons.append("%s:nonzero audit finding count" % tag)

    # every module must be present in BOTH subcommands
    v = {r.get("name") for r in (report.get("verify") or []) if isinstance(r, dict)}
    a = {r.get("name") for r in (report.get("audit") or []) if isinstance(r, dict)}
    for n in sorted(v ^ a):
        reasons.append("module_not_in_both_subcommands:%s" % n)

    return (not reasons), reasons


def main():
    path = sys.argv[1]
    with open(path, encoding="utf-8") as fh:
        report = json.load(fh)
    ok, reasons = validate(report)
    print("W2_VALIDATOR|input=%s|verify=%d|audit=%d"
          % (path, len(report.get("verify") or []),
             len(report.get("audit") or [])))
    if ok:
        print("W2_VALIDATOR|ADMITTED|exact_17_verify_17_audit_with_process_exits")
        return 0
    print("W2_VALIDATOR|REFUSED|reasons=%d" % len(reasons))
    for r in reasons[:40]:
        print("  REFUSE|%s" % r)
    return 1


if __name__ == "__main__":
    sys.exit(main())
