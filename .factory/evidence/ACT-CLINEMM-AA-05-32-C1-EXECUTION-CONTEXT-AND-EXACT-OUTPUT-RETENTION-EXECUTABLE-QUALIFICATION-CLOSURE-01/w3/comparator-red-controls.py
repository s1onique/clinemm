#!/usr/bin/env python3
"""ACT-CLIENMM-AA-05-32-C1 W3.1 — RED controls against the FROZEN predecessor comparator.

READ-ONLY. Loads the frozen predecessor comparator from its sealed location and
drives it with INDEPENDENT SYNTHETIC COPIES of its own rows. Nothing here is a
production observation and nothing here mutates the predecessor artifact.

The three drafted defects are reproduced:
  R1  a DECLARED MODEL_ONLY oracle key is missing  -> accepted (should refuse)
  R2  an UNDECLARED extra oracle key is present    -> accepted (should refuse)
  R3  the SAME INVALID readiness enum on both sides -> accepted (should refuse)

Baseline valid fixture is asserted GREEN first so a negative control can never
be counted against a failing baseline.
"""
import copy
import importlib.util
import json
import sys

FROZEN = (
    "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/.factory/evidence/"
    "ACT-CLINEMM-AA-05-32-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-TWO-OCCURRENCE-CORPUS-01/"
    "w3/compare-rows.py"
)
ORACLE_TXT = FROZEN.replace("compare-rows.py", "oracle-rows.txt")


def load_frozen():
    spec = importlib.util.spec_from_file_location("frozen_compare_rows", FROZEN)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main():
    mod = load_frozen()
    oracle_rows, om = mod.parse(open(ORACLE_TXT, encoding="utf-8").read(), mod.ROW_PREFIX)
    if om:
        print("PREDECESSOR_ORACLE_MALFORMED", om)
        return 2
    required = list(mod.REQUIRED_ROWS)
    # Independent SYNTHETIC observed copy: the declared required rows only.
    synthetic_observed = {k: dict(oracle_rows[k]) for k in required}

    results = []

    def record(name, expectation, ok_flag, detail):
        results.append({"control": name, "expected_verdict": expectation,
                        "comparator_ok": ok_flag, "detail": detail})
        print("CONTROL %-34s expected=%-8s comparator_ok=%-5s %s"
              % (name, expectation, ok_flag, detail))

    # --- baseline must be GREEN before any negative control counts
    base = mod.compare(synthetic_observed, oracle_rows)
    record("baseline_valid_fixture", "ACCEPT", base["ok"],
           "matched=%d model_only=%d mismatch=%d" % (
               len(base["matched"]), len(base["model_only"]), len(base["mismatch"])))
    if not base["ok"]:
        print("BASELINE_NOT_GREEN -> negative controls are NOT counted")
        print(json.dumps(results, indent=2))
        return 1

    # --- R1: missing DECLARED MODEL_ONLY oracle key
    o1 = copy.deepcopy(oracle_rows)
    o1.pop("m-snapshot-not-complete", None)
    c1 = mod.compare(copy.deepcopy(synthetic_observed), o1)
    record("missing_declared_model_only_key", "REFUSE", c1["ok"],
           "false_accept=%s model_only_reported=%s" % (c1["ok"], c1["model_only"]))

    # --- R2: extra UNDECLARED oracle key
    o2 = copy.deepcopy(oracle_rows)
    o2["m-undeclared-extra"] = {"alpha": "true"}
    c2 = mod.compare(copy.deepcopy(synthetic_observed), o2)
    record("extra_undeclared_oracle_key", "REFUSE", c2["ok"],
           "false_accept=%s model_only_reported=%s" % (c2["ok"], c2["model_only"]))

    # --- R3: same INVALID readiness enum on BOTH sides
    o3 = copy.deepcopy(oracle_rows)
    s3 = copy.deepcopy(synthetic_observed)
    o3["w1a-lookup-not-readiness"]["readiness"] = "CERTIFIED_BY_FIAT"
    s3["w1a-lookup-not-readiness"]["readiness"] = "CERTIFIED_BY_FIAT"
    c3 = mod.compare(s3, o3)
    record("same_invalid_enum_both_sides", "REFUSE", c3["ok"],
           "false_accept=%s mismatch=%s" % (c3["ok"], c3["mismatch"]))

    red = [r for r in results if r["expected_verdict"] == "REFUSE" and r["comparator_ok"]]
    print("FROZEN_COMPARATOR_RED_COUNT=%d" % len(red))
    print("FROZEN_COMPARATOR_RED_KEYS=%s" % ",".join(r["control"] for r in red))
    here = __file__.rsplit("/", 1)[0]
    with open(here + "/comparator-red-receipt.json", "w", encoding="utf-8") as handle:
        json.dump({"controls": results, "red_count": len(red),
                   "red_controls": [r["control"] for r in red]}, handle, indent=2)
        handle.write("\n")
    with open(here + "/comparator-red-controls.log", "w", encoding="utf-8") as handle:
        handle.write("FROZEN_COMPARATOR=%s\n" % FROZEN)
        for r in results:
            handle.write("CONTROL %-34s expected=%-8s comparator_ok=%-5s %s\n"
                         % (r["control"], r["expected_verdict"], r["comparator_ok"], r["detail"]))
        handle.write("FROZEN_COMPARATOR_RED_COUNT=%d\n" % len(red))
        handle.write("FROZEN_COMPARATOR_RED_KEYS=%s\n" % ",".join(r["control"] for r in red))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
