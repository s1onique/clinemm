#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C15 W1 — fail-closed NEGATIVE controls for the
seven-class validator, plus the positive control.

Required negatives:
  N1  the ACTUAL C14 six-entry report must be REFUSED, despite its own old
      SEALED result and its six genuine kills (M3R was never executed);
  N2  a duplicate-ID / wrong-class replacement must be REFUSED (exact roster,
      one unique result per class — never a count);
  N3  a false positive WITHOUT a genuine verification-failure exit must be
      REFUSED (exit 0 is not a kill; a nonzero exit with a 0-error summary is
      not a kill either);
  N4  dropping the separate M8 compiled semantic control must be REFUSED.

Positive:
  P1  the merged conserved-six + FRESH M3R report must be ADMITTED, and only
      because all seven meaningful classes are accounted with M8 preserved.

usage: selftest-m7.py <evidence-dir>  -> exit 0 only if every control behaves
"""
import copy
import importlib.util
import json
import os
import sys

EV = os.path.abspath(sys.argv[1])
HERE = os.path.dirname(os.path.abspath(__file__))
C14 = os.path.join(os.path.dirname(os.path.dirname(EV)),
                   "ACT-CLINEMM-OPD-01-C9-C2-C14-P-PLUS-TRUSTED-INVOCATION-"
                   "AND-FINAL-QUALIFICATION-CLOSURE-01")

spec = importlib.util.spec_from_file_location(
    "validate_m7", os.path.join(HERE, "validate-m7.py"))
V = importlib.util.module_from_spec(spec)
spec.loader.exec_module(V)

c14_six = json.load(open(os.path.join(
    C14, "evidence", "w2-mutants", "w2-mutants-report.json"), encoding="utf-8"))
merged = json.load(open(os.path.join(
    EV, "w1-m3r", "w2-mutants-merged.json"), encoding="utf-8"))

results = []


def check(label, report, expect_admitted):
    ok, reasons = V.validate(report)
    passed = (ok == expect_admitted)
    results.append({"control": label, "expect_admitted": expect_admitted,
                    "admitted": ok, "reasons": reasons[:4],
                    "pass": passed})
    print("%s|%s|admitted=%s|reasons=%d|%s"
          % (label, "PASS" if passed else "FAIL", ok, len(reasons),
             reasons[:2]))
    return passed


# N1 — the ACTUAL C14 six-entry report (its own disposition was SEALED)
n1 = copy.deepcopy(c14_six)
n1["note"] = "the C14 sealed result (SEALED) is NOT an acceptance input"
check("N1_actual_c14_six_entry_report", n1, False)

# N2 — duplicate ID / wrong-class replacement (M4 relabelled as M1)
n2 = copy.deepcopy(merged)
for m in n2["mutants"]:
    if m.get("id") == "M4":
        m["id"] = "M1"
check("N2_duplicate_id_wrong_class", n2, False)

# N2b — a wrong-class substitution: M3R replaced by the retired equivalent M3
n2b = copy.deepcopy(merged)
for i, m in enumerate(n2b["mutants"]):
    if m.get("id") == "M3R":
        nm = copy.deepcopy(m)
        nm["id"] = "M3"
        n2b["mutants"][i] = nm
check("N2b_retired_equivalent_M3_substitution", n2b, False)

# N3 — false positive WITHOUT a genuine verification-failure exit
n3 = copy.deepcopy(merged)
for m in n3["mutants"]:
    if m.get("id") == "M3R":
        m["verifyExit"] = 0
check("N3_false_positive_no_verification_failure_exit", n3, False)

# N3b — nonzero exit but the verifier summary reports 0 errors (not semantic)
n3b = copy.deepcopy(merged)
for m in n3b["mutants"]:
    if m.get("id") == "M3R":
        m["resultLine"] = "Dafny program verifier finished with 5 verified, 0 errors"
check("N3b_nonzero_exit_zero_error_summary", n3b, False)

# N4 — the separate M8 compiled semantic control dropped
n4 = copy.deepcopy(merged)
n4.pop("m8", None)
check("N4_m8_control_dropped", n4, False)

# P1 — the merged conserved-six + fresh M3R report
check("P1_merged_seven_class_positive", merged, True)

receipt = {
    "act": "ACT-CLINEMM-OPD-01-C9-C2-C15-P-PLUS-RESIDUAL-MUTANT-AND-PROOF-RECEIPT-CLOSURE-01",
    "validator": "evidence/validate-m7.py",
    "roster_required": V.REQUIRED,
    "controls": results,
    "all_pass": all(r["pass"] for r in results),
}
out = os.path.join(EV, "w1-m3r", "selftest-m7.json")
open(out, "w", encoding="utf-8").write(json.dumps(receipt, indent=1, sort_keys=True) + "\n")
print("SELFTEST|%s|controls=%d|all_pass=%s"
      % (out, len(results), receipt["all_pass"]))
sys.exit(0 if receipt["all_pass"] else 1)
