#!/usr/bin/env python3
"""ACT-CLINEMM-DEV-02A-C4 gate-accounting validator.

Derives the aggregate counts DIRECTLY from the committed gate entries and
refuses the record when it is internally inconsistent. It rejects:
  * a duplicate gate identity,
  * a missing gate identity (the canonical 18 are enumerated below),
  * an unknown gate identity,
  * an unsupported disposition,
  * a gate carrying anything other than exactly one disposition,
  * aggregate counts that disagree with the entries.
It never repairs the record; it only refuses it.
"""
from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
RECORD = HERE / "gates.json"

CANONICAL_GATES = [
    "DEV02A-G01_ENTRY_AND_AGGREGATE_BASELINE",
    "DEV02A-G02_TRUSTED_PLURAL_AUTHORIZATION",
    "DEV02A-G03_DURABLE_MANDATORY_INTENT_CONSERVATION",
    "DEV02A-G04_LEGACY_AUTHORIZATION_OWNERSHIP",
    "DEV02A-G05_GENUINE_INDIVIDUAL_EXECUTABLE_VERIFICATION",
    "DEV02A-G06_RECEIPT_FRESHNESS_AND_REVERIFICATION",
    "DEV02A-G07_DEPENDENT_USE_AND_COMPLETION_INVALIDATION",
    "DEV02A-G08_REPLAY_AND_CROSS_AUTHORITY_CONSERVATION",
    "DEV02A-G09_TASK_QUALIFICATION_COMPOSITION",
    "DEV02A-G10_STRICT_KERNEL_PROTOCOL_AND_LEGACY_SEMANTICS",
    "DEV02A-G11_EXECUTABLE_PRODUCER_APPLICABILITY",
    "DEV02A-G12_BUILD_INPUT_IDENTITY_AND_PUBLICATION",
    "DEV02A-G13_RELEASE_FRESHNESS_AND_CONSUMER_AGREEMENT",
    "DEV02A-G14_SOURCE_FREE_STAGED_RUNTIME_ADMISSION",
    "DEV02A-G15_HISTORICAL_DEV_REGRESSION_RECONCILIATION",
    "DEV02A-G16_COMPLETE_FOCUSED_REGRESSION_CONSERVATION",
    "DEV02A-G17_CANONICAL_TYPECHECK_AND_PATCH_HYGIENE",
    "DEV02A-G18_EVIDENCE_AND_FINALIZATION_CONSERVATION",
]
PERMITTED = ("PASS", "FAIL", "PARTIAL", "NOT_EXECUTED")


def fail(message: str) -> None:
    print(f"GATE_ACCOUNTING_VALIDATION=FAIL: {message}")
    raise SystemExit(1)


def main() -> int:
    record = json.loads(RECORD.read_text())
    gates = record.get("gates")
    if not isinstance(gates, list):
        fail("'gates' is not a list")

    ids = [g.get("id") for g in gates]
    duplicates = [i for i, n in Counter(ids).items() if n > 1]
    if duplicates:
        fail(f"duplicate gate identities: {sorted(duplicates)}")

    missing = [g for g in CANONICAL_GATES if g not in ids]
    if missing:
        fail(f"missing gates: {missing}")

    unknown = [g for g in ids if g not in CANONICAL_GATES]
    if unknown:
        fail(f"unknown gate identities: {unknown}")

    for gate in gates:
        disposition = gate.get("disposition")
        if disposition not in PERMITTED:
            fail(f"{gate['id']} has unsupported disposition {disposition!r}")
        # exactly one disposition: the field is scalar, so a list/dict/None is refused
        if not isinstance(disposition, str):
            fail(f"{gate['id']} does not carry exactly one disposition")

    counts = Counter(g["disposition"] for g in gates)
    actual = {
        "total": len(gates),
        "pass": counts.get("PASS", 0),
        "fail": counts.get("FAIL", 0),
        "partial": counts.get("PARTIAL", 0),
        "notExecuted": counts.get("NOT_EXECUTED", 0),
    }
    declared = record.get("aggregate", {})
    for key, value in actual.items():
        if declared.get(key) != value:
            fail(f"aggregate '{key}' declared {declared.get(key)!r} but entries give {value}")

    if sum(actual[k] for k in ("pass", "fail", "partial", "notExecuted")) != actual["total"]:
        fail("dispositions do not sum to the total")

    acceptance = actual["pass"] == len(CANONICAL_GATES)
    if declared.get("acceptanceMet") is not acceptance:
        fail("acceptanceMet does not follow from the gate dispositions")

    print(f"DEV02A_AGGREGATE_GATES_TOTAL={actual['total']}")
    print(f"DEV02A_AGGREGATE_GATES_PASS={actual['pass']}")
    print(f"DEV02A_AGGREGATE_GATES_FAIL={actual['fail']}")
    print(f"DEV02A_AGGREGATE_GATES_PARTIAL={actual['partial']}")
    print(f"DEV02A_AGGREGATE_GATES_NOT_EXECUTED={actual['notExecuted']}")
    print(f"DEV02A_AGGREGATE_MANDATORY_GATES_PASS={actual['pass']}/{len(CANONICAL_GATES)}")
    print(f"ACCEPTANCE_MET={acceptance}")
    print(f"DISPOSITION={declared.get('disposition')}")
    print("GATE_ACCOUNTING_VALIDATION=PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
