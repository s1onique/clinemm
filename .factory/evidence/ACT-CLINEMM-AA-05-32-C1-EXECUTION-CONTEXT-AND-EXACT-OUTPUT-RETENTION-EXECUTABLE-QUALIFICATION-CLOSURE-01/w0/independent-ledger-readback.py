#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-32-C1 — W0 independent readback of the FROZEN 98-row ledger.

READ-ONLY. Reads the frozen predecessor ledger and emits an independent
verification receipt. It does not append, reserialize or rewrite anything.
"""
import hashlib
import json
import sys

LEDGER = (
    "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/.factory/evidence/"
    "ACT-CLINEMM-AA-05-32-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-TWO-OCCURRENCE-CORPUS-01/"
    "w0/workload-ledger.json"
)
EXPECTED_SHA = "3a8973b75fb7e9da7a87173ca27bf2147d4cf84ae095545cff985a969443c727"
EXPECTED_COHORTS = {
    "I": 7, "J": 7, "K": 25, "L": 5, "M": 5, "N": 6, "O": 5,
    "P": 4, "Q": 5, "R": 9, "S": 7, "T": 3, "U": 2, "V": 6, "W": 2,
}
EXPECTED_EXCLUDED_SUPPORT = ["W-SUP-01", "W-SUP-02", "W-SUP-03"]


def main():
    raw = open(LEDGER, "rb").read()
    sha = hashlib.sha256(raw).hexdigest()
    doc = json.loads(raw.decode("utf-8"))
    report = {"ledger_path": LEDGER, "ledger_sha256": sha,
              "ledger_sha256_matches_expected": sha == EXPECTED_SHA}
    # The frozen ledger names its row collection `occurrences`.
    keys = []
    rows = doc.get("occurrences", [])
    if isinstance(doc, dict):
        report["top_level_keys"] = sorted(doc.keys())
    report["row_count"] = len(rows)
    for r in rows:
        keys.append(r.get("key") if isinstance(r, dict) else None)
    report["distinct_keys"] = len(set(keys))
    report["row_keys_unique"] = len(set(keys)) == len(keys)
    report["first_key"] = keys[0] if keys else None
    report["last_two_keys"] = keys[-2:]
    cohorts = {}
    for r in rows:
        if not isinstance(r, dict):
            continue
        co = r.get("cohort")
        if co is None:
            k = r.get("key") or ""
            co = k.split("-")[0] if k else "?"
        cohorts[co] = cohorts.get(co, 0) + 1
    report["per_cohort"] = cohorts
    report["per_cohort_matches_expected"] = cohorts == EXPECTED_COHORTS
    report["per_cohort_sum"] = sum(cohorts.values())
    for field in ("excluded_support_roster", "w_supporting_observations",
                  "required_freshness_roster", "support_roster"):
        if isinstance(doc, dict) and field in doc:
            report[field] = doc[field]
    report["row_field_names"] = sorted(
        {k for r in rows if isinstance(r, dict) for k in r.keys()}
    )
    printed = json.dumps(report, indent=2, sort_keys=True)
    print(printed)
    out_path = LEDGER.replace(
        "workload-ledger.json", "../C1-readback.json"
    )
    # write the same receipt next to this script (task-owned evidence only)
    here = __file__.rsplit("/", 1)[0]
    with open(here + "/frozen-ledger-readback.json", "w", encoding="utf-8") as handle:
        handle.write(printed + "\n")
    ok = (
        report["ledger_sha256_matches_expected"]
        and report["row_count"] == 98
        and report["distinct_keys"] == 98
        and report["row_keys_unique"]
        and report["per_cohort_matches_expected"]
        and report["per_cohort_sum"] == 98
    )
    print("FROZEN_LEDGER_READBACK_%s" % ("OK" if ok else "MISMATCH"))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
