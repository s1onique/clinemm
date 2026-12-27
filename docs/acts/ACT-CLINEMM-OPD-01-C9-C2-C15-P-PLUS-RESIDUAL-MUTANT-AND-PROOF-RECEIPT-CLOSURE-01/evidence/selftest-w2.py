#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C15 W2 — fail-closed NEGATIVE controls for the
exact 17-verify / 17-audit process-exit validator.

Required negatives:
  N1  the ACTUAL C14 summary — 17/17 verify and 17/17 audit rows with success
      RESULT LINES but 24 rows carrying NO process exit — must be REFUSED.
      (C14's own gate `verifyTotal == 17 and verifyOk == 17` accepted it.)
  N2  a synthetic nonzero process exit paired with a zero-error / zero-finding
      summary must be REFUSED.
  N3  a duplicate module row (17 rows, one module duplicated, one missing) must
      be REFUSED — no count-only acceptance.
  N4  an unexpected module and a missing module must be REFUSED.
  N5  an uncompleted invocation (completed=false) must be REFUSED.

usage: selftest-w2.py <c15-evidence-dir> [<c14-act-dir>]
"""
import copy
import importlib.util
import json
import os
import sys

EV = os.path.abspath(sys.argv[1])
HERE = os.path.dirname(os.path.abspath(__file__))
C14 = (os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 else os.path.join(
    os.path.dirname(os.path.dirname(EV)),
    "ACT-CLINEMM-OPD-01-C9-C2-C14-P-PLUS-TRUSTED-INVOCATION-AND-FINAL-"
    "QUALIFICATION-CLOSURE-01"))

spec = importlib.util.spec_from_file_location(
    "validate_w2", os.path.join(HERE, "validate-w2.py"))
V = importlib.util.module_from_spec(spec)
spec.loader.exec_module(V)

c14 = json.load(open(os.path.join(
    C14, "evidence", "w2-formal", "w2-formal-report.json"), encoding="utf-8"))
c15_path = os.path.join(EV, "w2-formal", "w2-formal-report.json")
c15 = json.load(open(c15_path, encoding="utf-8")) if os.path.isfile(c15_path) else None

results = []


def check(label, report, expect_admitted):
    ok, reasons = V.validate(report)
    passed = (ok == expect_admitted)
    results.append({"control": label, "expect_admitted": expect_admitted,
                    "admitted": ok, "reasons": reasons[:5], "pass": passed})
    print("%s|%s|admitted=%s|reasons=%d|%s"
          % (label, "PASS" if passed else "FAIL", ok, len(reasons), reasons[:2]))
    return passed


# N1 — the ACTUAL C14 summary: 17/17 rows, 24 without an observed process exit
n1 = copy.deepcopy(c14)
n1["note"] = "C14 gate verifyTotal==17 and verifyOk==17 accepted this"
check("N1_actual_c14_summary_missing_exits", n1, False)

# N2 — synthetic nonzero exit paired with a 0-error / 0-finding summary
if c15 is not None:
    n2 = copy.deepcopy(c15)
    for r in n2["verify"]:
        if r["name"].startswith("opd01c9c2c12"):
            r["exit"] = 4
            break
    check("N2_nonzero_exit_with_zero_error_summary", n2, False)

    # N3 — duplicate module row: 17 rows, one duplicated, one dropped
    n3 = copy.deepcopy(c15)
    dropped = n3["verify"].pop()
    n3["verify"].append(copy.deepcopy(n3["verify"][0]))
    check("N3_duplicate_module_count_only", n3, False)

    # N4 — unexpected module
    n4 = copy.deepcopy(c15)
    n4["audit"][0]["name"] = "opd01c9c2c99.not-a-real-module.dfy"
    check("N4_unexpected_module", n4, False)

    # N5 — uncompleted invocation
    n5 = copy.deepcopy(c15)
    n5["verify"][0]["completed"] = False
    check("N5_uncompleted_invocation", n5, False)

    # P1 — the real combined C15 report
    check("P1_c15_exact_17_verify_17_audit", c15, True)

receipt = {
    "act": "ACT-CLINEMM-OPD-01-C9-C2-C15-P-PLUS-RESIDUAL-MUTANT-AND-PROOF-RECEIPT-CLOSURE-01",
    "validator": "evidence/validate-w2.py",
    "required_roster_count": len(V.REQUIRED17),
    "controls": results,
    "all_pass": all(r["pass"] for r in results),
}
out = os.path.join(EV, "w2-formal", "selftest-w2.json")
open(out, "w", encoding="utf-8").write(json.dumps(receipt, indent=1, sort_keys=True) + "\n")
print("SELFTEST_W2|%s|controls=%d|all_pass=%s"
      % (out, len(results), receipt["all_pass"]))
sys.exit(0 if receipt["all_pass"] else 1)
