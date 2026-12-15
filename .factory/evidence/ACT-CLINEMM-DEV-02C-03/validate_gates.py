#!/usr/bin/env python3
"""ACT-CLINEMM-DEV-02C-03 — DERIVE the VAC gate accounting from gates.json.

The gate table is not a place to write numbers by hand. This validates the
machine-readable map and DERIVES the totals, so a stale interim table cannot
survive: a claim that does not match the recorded dispositions fails here.

Exit 0 only when:
  * exactly the nine authorized gates are present, once each;
  * every gate carries exactly one of the four authorized dispositions;
  * a D1 disposition is refused unless EVERY mandatory gate is PASS.
"""

import json
import pathlib
import sys

REQUIRED_GATES = [
    "VAC-G01_ENTRY_AND_EXECUTABLE_BASELINE",
    "VAC-G02_TRUSTED_TASK_AND_INDIVIDUAL_POLICY_COMPOSITION",
    "VAC-G03_POLICY_AUTHORIZATION_AND_LEGACY_RESTORATION",
    "VAC-G04_CURRENT_INDIVIDUAL_APPLICABILITY",
    "VAC-G05_SAME_SESSION_VERIFIED_SETTLEMENTS",
    "VAC-G06_INDEPENDENT_TASK_QUALIFICATION_AND_COMPLETION",
    "VAC-G07_NEGATIVE_AUTHORITY_AND_RECOVERY_CONTROLS",
    "VAC-G08_REGRESSION_AND_CANONICAL_TYPECHECK",
    "VAC-G09_EVIDENCE_AND_FINALIZATION",
]

AUTHORIZED_DISPOSITIONS = {"PASS", "FAIL", "PARTIAL", "NOT_EXECUTED"}


def fail(message: str) -> None:
    print(f"GATE_ACCOUNTING_VALIDATION=FAIL reason={message}")
    sys.exit(1)


def main() -> None:
    path = pathlib.Path(__file__).with_name("gates.json")
    if not path.exists():
        fail(f"missing {path}")
    document = json.loads(path.read_text(encoding="utf-8"))

    gates = document.get("gates")
    if not isinstance(gates, list):
        fail("gates is not a list")

    seen = {}
    for gate in gates:
        gate_id = gate.get("id")
        if gate_id not in REQUIRED_GATES:
            fail(f"unexpected gate identity {gate_id!r}")
        if gate_id in seen:
            fail(f"duplicate gate identity {gate_id!r}")
        disposition = gate.get("disposition")
        if disposition not in AUTHORIZED_DISPOSITIONS:
            fail(f"gate {gate_id} carries an unauthorized disposition {disposition!r}")
        if not isinstance(gate.get("basis"), str) or not gate["basis"].strip():
            fail(f"gate {gate_id} carries no executed basis")
        seen[gate_id] = disposition

    missing = [gate_id for gate_id in REQUIRED_GATES if gate_id not in seen]
    if missing:
        fail(f"missing mandatory gates {missing}")

    totals = {name: 0 for name in AUTHORIZED_DISPOSITIONS}
    for disposition in seen.values():
        totals[disposition] += 1

    claimed = document.get("disposition", "")
    if claimed.startswith("D1") and totals["PASS"] != len(REQUIRED_GATES):
        fail("a D1 disposition requires EVERY mandatory gate to be PASS")

    print(f"VAC_GATES_TOTAL={len(REQUIRED_GATES)}")
    print(f"VAC_GATES_PASS={totals['PASS']}")
    print(f"VAC_GATES_FAIL={totals['FAIL']}")
    print(f"VAC_GATES_PARTIAL={totals['PARTIAL']}")
    print(f"VAC_GATES_NOT_EXECUTED={totals['NOT_EXECUTED']}")
    print(f"CLAIMED_DISPOSITION={claimed}")
    if totals["PASS"] == len(REQUIRED_GATES):
        print("GATE_ACCOUNTING_VALIDATION=PASS all_gates_pass")
    else:
        print("GATE_ACCOUNTING_VALIDATION=PASS (accepting only a non-D1 disposition)")
        print(
            "NON_PASS_GATES="
            + ",".join(
                sorted(gate_id for gate_id, disposition in seen.items() if disposition != "PASS")
            )
        )


if __name__ == "__main__":
    main()
