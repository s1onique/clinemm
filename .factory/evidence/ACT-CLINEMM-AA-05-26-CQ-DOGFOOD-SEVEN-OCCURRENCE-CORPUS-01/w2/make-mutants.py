#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-26 W2 — ONE-CHANGE SEMANTIC MUTANTS, ONE PER F1..F7.

Each mutant applies EXACTLY ONE semantic change to the additive model
`tools/formal-verification/verification/aa0526.cq-dogfood-workload.dfy`, runs
`dafny verify` and REQUIRES a verification failure (a parse error, a timeout or
an unrelated failure does NOT count). The baseline is then restored and
re-verified.

Usage: python3 make-mutants.py <repo-root>
"""
import re
import subprocess
import sys

MODEL = "tools/formal-verification/verification/aa0526.cq-dogfood-workload.dfy"

# (id, group, old, new, why-it-is-the-intended-obligation)
MUTANTS = [
    (
        "m1-appended-count",
        "F1",
        "  |a.appended| == 7 &&",
        "  |a.appended| == 8 &&",
        "F1 corpus conservation: the append roster size is the conserved fact",
    ),
    (
        "m2-grant-ignored",
        "F2",
        "  !i.explicitDisable && (a in i.operatorGrant)",
        "  !i.explicitDisable && (a in i.operatorGrant || i.defaultOn)",
        "F2 authority: default-on must never admit an access on its own",
    ),
    (
        "m3-reserialization-faithful",
        "F3",
        "  case D_JsonReserialization(_) => false",
        "  case D_JsonReserialization(d) => d == rawDigest",
        "F3 index fidelity: a JSON reserialisation is never the raw file digest",
    ),
    (
        "m4-one-complete-all",
        "F4",
        "function AllComplete(cs: seq<ComponentState>): bool {\n  forall i :: 0 <= i < |cs| ==> cs[i] == CS_Complete\n}",
        "function AllComplete(cs: seq<ComponentState>): bool {\n  |cs| > 0 && cs[0] == CS_Complete\n}",
        "F4 mixed objective: one completed component never promotes the whole objective",
    ),
    (
        "m5-truncated-complete",
        "F5",
        "  o.transport == TR_Ack && ProcessSucceeded(o.terminal) && o.output == OS_Complete",
        "  o.transport == TR_Ack && ProcessSucceeded(o.terminal)",
        "F5 result fidelity: truncated output is never complete, even at exit zero",
    ),
    (
        "m6-extra-key-faithful",
        "F6",
        "  (forall i :: 0 <= i < |rows| ==> MemberOf(rows[i].memberKey, wanted))",
        "  (forall i :: 0 <= i < |rows| ==> true)",
        "F6 member binding: an extra report key breaks the exact keyed projection",
    ),
    (
        "m7-app-failure-hidden",
        "F7",
        "  else if dp.verdict == AV_Fail then \"application_failure\"",
        "  else if dp.verdict == AV_Fail then \"application_pass\"",
        "F7 domain independence: an application FAIL must never project as a pass",
    ),
]


def verify(path):
    proc = subprocess.run(
        ["dafny", "verify", "--cores:2", path],
        capture_output=True,
        text=True,
    )
    out = proc.stdout + proc.stderr
    errors = "\n".join(l for l in out.split("\n") if "Error" in l)
    return proc.returncode, out, errors


def main():
    root = sys.argv[1] if len(sys.argv) > 1 else "."
    model_path = f"{root}/{MODEL}"
    with open(model_path, encoding="utf-8") as fh:
        baseline = fh.read()

    code, out, _ = verify(model_path)
    if code != 0:
        print("REFUSED: baseline does not verify")
        print(out[-2000:])
        return 1
    baseline_line = next(l for l in out.split("\n") if "verified" in l)
    print("BASELINE: " + baseline_line.strip())

    failures = 0
    for mid, group, old, new, why in MUTANTS:
        if old not in baseline:
            print(f"{mid} [{group}] ANCHOR_NOT_FOUND -- mutant not applied")
            failures += 1
            continue
        mutated = baseline.replace(old, new, 1)
        with open(model_path, "w", encoding="utf-8") as fh:
            fh.write(mutated)
        code, out, errors = verify(model_path)
        restored = baseline
        with open(model_path, "w", encoding="utf-8") as fh:
            fh.write(restored)
        parse_error = "parse errors detected" in out
        timed_out = "timed out" in out.lower()
        rejected = code != 0 and not parse_error and not timed_out and "Error" in out
        print(f"{mid} [{group}] rejected={rejected} parse_error={parse_error} timeout={timed_out}")
        print(f"  intended obligation: {why}")
        if rejected:
            first = next((l.strip() for l in errors.split("\n") if l.strip()), "")
            print(f"  first error: {first}")
        else:
            failures += 1

    code, out, _ = verify(model_path)
    restored_line = next((l for l in out.split("\n") if "verified" in l), "")
    print("RESTORED_BASELINE: " + restored_line.strip())
    if code != 0:
        print("FATAL: restored baseline does not verify")
        return 1
    print(f"MUTANTS_TOTAL={len(MUTANTS)} MUTANTS_FAILED={failures}")
    return 0 if failures == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
