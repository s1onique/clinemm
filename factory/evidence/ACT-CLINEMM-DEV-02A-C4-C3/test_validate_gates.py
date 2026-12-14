#!/usr/bin/env python3
"""ACT-CLINEMM-DEV-02A-C4-C3 (F73/F75) — aggregate gate-accounting validator controls.

Permanent executable controls for the CORRECTED validator
(``factory/evidence/ACT-CLINEMM-DEV-02A-C4-C3/validate_gates.py``).

The F75 counterexample is reproduced against the INCUMBENT predecessor validator
(``factory/evidence/ACT-CLINEMM-DEV-02A-C4/validate_gates.py``): a record whose
gates are not all PASS, whose ``acceptanceMet`` is therefore false, and whose
terminal disposition nevertheless claims
``DEV02A_AGGREGATE_SOURCE_QUALIFIED`` (D1). The predecessor derived acceptance from
the gates and never compared it with the declared disposition, so it ACCEPTED the
contradiction. The corrected validator refuses it.

These controls are ARITHMETIC/COHERENCE controls. They do not prove that the
underlying engineering witness supports a gate.
"""

from __future__ import annotations

import importlib.util
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

_HERE = Path(__file__).resolve().parent
_ROOT = _HERE.parents[2]
_PREDECESSOR = _ROOT / "factory" / "evidence" / "ACT-CLINEMM-DEV-02A-C4" / "validate_gates.py"
_CORRECTED = _HERE / "validate_gates.py"


def _load(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


corrected = _load(_CORRECTED, "c4c3_validate_gates")


def build_record(
    *,
    dispositions: dict,
    terminal: str = "DEV02A_AGGREGATE_SOURCE_QUALIFIED",
    acceptance: bool = True,
    unresolved: list | None = None,
    totals_override: dict | None = None,
) -> dict:
    gates = [
        {"id": gate, "disposition": dispositions.get(gate, "PASS"), "basis": "control"}
        for gate in corrected.CANONICAL_GATES
    ]
    counts = {"PASS": 0, "FAIL": 0, "PARTIAL": 0, "NOT_EXECUTED": 0}
    for gate in gates:
        counts[gate["disposition"]] += 1
    totals = {
        "total": len(gates),
        "pass": counts["PASS"],
        "fail": counts["FAIL"],
        "partial": counts["PARTIAL"],
        "notExecuted": counts["NOT_EXECUTED"],
    }
    if totals_override:
        totals.update(totals_override)
    return {
        "actId": "ACT-CLINEMM-DEV-02A-C4-C3",
        "gates": gates,
        "aggregate": {
            **totals,
            "acceptanceMet": acceptance,
            "disposition": terminal,
            "unresolvedDevAuthorityRequirements": unresolved or [],
        },
    }


def write(record: dict, directory: Path) -> Path:
    path = directory / "gates.json"
    path.write_text(json.dumps(record, indent=2))
    return path


class _ValidatorCase(unittest.TestCase):
    def assert_accepted(self, record: dict) -> None:
        with tempfile.TemporaryDirectory(prefix="c4c3-gate-ok-") as td:
            corrected.validate(write(record, Path(td)))

    def assert_refused(self, record: dict, contains: str) -> str:
        with tempfile.TemporaryDirectory(prefix="c4c3-gate-no-") as td:
            path = write(record, Path(td))
            with self.assertRaises(SystemExit) as ctx:
                corrected.validate(path)
        self.assertEqual(ctx.exception.code, 1)
        return contains


class TestAcceptedRecords(_ValidatorCase):
    def test_valid_complete_d1(self) -> None:
        self.assert_accepted(build_record(dispositions={}, acceptance=True))

    def test_valid_partial_disposition(self) -> None:
        self.assert_accepted(
            build_record(
                dispositions={
                    "DEV02A-G15_HISTORICAL_DEV_REGRESSION_RECONCILIATION": "PARTIAL",
                    "DEV02A-G17_CANONICAL_TYPECHECK_AND_PATCH_HYGIENE": "NOT_EXECUTED",
                },
                terminal="DEV02A_AGGREGATE_QUALIFICATION_PARTIAL",
                acceptance=False,
            )
        )


class TestStructuralRefusals(_ValidatorCase):
    def test_missing_gate(self) -> None:
        record = build_record(dispositions={})
        record["gates"].pop()
        record["aggregate"]["total"] = len(record["gates"])
        self.assert_refused(record, "missing gates")

    def test_duplicate_gate(self) -> None:
        record = build_record(dispositions={})
        record["gates"].append(dict(record["gates"][0]))
        record["aggregate"]["total"] = len(record["gates"])
        self.assert_refused(record, "duplicate")

    def test_unknown_gate(self) -> None:
        record = build_record(dispositions={})
        record["gates"].append({"id": "DEV02A-G99_NOT_A_CANONICAL_GATE", "disposition": "PASS"})
        record["aggregate"]["total"] = len(record["gates"])
        record["aggregate"]["pass"] = len(record["gates"]) - 1
        record["aggregate"]["notExecuted"] = 1
        self.assert_refused(record, "unknown gate identities")

    def test_invalid_gate_disposition(self) -> None:
        record = build_record(dispositions={"DEV02A-G05_GENUINE_INDIVIDUAL_EXECUTABLE_VERIFICATION": "OK"})
        self.assert_refused(record, "unsupported disposition")

    def test_inconsistent_totals(self) -> None:
        self.assert_refused(
            build_record(dispositions={}, totals_override={"pass": 17}), "aggregate 'pass'"
        )

    def test_inconsistent_acceptance_boolean(self) -> None:
        self.assert_refused(
            build_record(dispositions={}, acceptance=False), "acceptanceMet does not follow"
        )


class TestDispositionCoherence(_ValidatorCase):
    """F75 — the disposition may not contradict the gates/acceptance."""

    def test_d1_with_unpassed_mandatory_gate(self) -> None:
        record = build_record(
            dispositions={"DEV02A-G08_REPLAY_AND_CROSS_AUTHORITY_CONSERVATION": "PARTIAL"},
            terminal="DEV02A_AGGREGATE_SOURCE_QUALIFIED",
            acceptance=False,
        )
        self.assert_refused(record, "claims aggregate acceptance")

    def test_d2_qualified_with_unresolved_dev_defect(self) -> None:
        record = build_record(
            dispositions={},
            terminal="DEV02A_AGGREGATE_SOURCE_QUALIFIED_WITH_EXPLICIT_HISTORICAL_DEBT",
            acceptance=True,
            unresolved=["F46_COMPLETION_FRESHNESS_CAUSAL_ISOLATION"],
        )
        self.assert_refused(record, "unresolved DEV authority requirement")

    def test_partial_disposition_falsely_claiming_aggregate_acceptance(self) -> None:
        record = build_record(
            dispositions={},
            terminal="DEV02A_AGGREGATE_QUALIFICATION_PARTIAL",
            acceptance=True,
        )
        self.assert_refused(record, "must not claim aggregate acceptance")


class TestF75CounterexampleReproduction(unittest.TestCase):
    """The INCUMBENT predecessor validator accepted a contradictory terminal D1."""

    def test_predecessor_accepts_contradictory_d1_and_corrected_refuses_it(self) -> None:
        record = build_record(
            dispositions={"DEV02A-G07_DEPENDENT_USE_AND_COMPLETION_INVALIDATION": "PARTIAL"},
            terminal="DEV02A_AGGREGATE_SOURCE_QUALIFIED",
            acceptance=False,
        )
        with tempfile.TemporaryDirectory(prefix="c4c3-f75-red-") as td:
            work = Path(td)
            shutil.copy2(_PREDECESSOR, work / "validate_gates.py")
            payload = write(record, work)
            predecessor = subprocess.run(
                [sys.executable, str(work / "validate_gates.py")],
                capture_output=True,
                text=True,
                cwd=work,
            )
            with self.assertRaises(SystemExit):
                corrected.validate(payload)
        # The predecessor derived acceptance from the gates, checked that
        # acceptanceMet agreed with it, and never looked at the disposition — so it
        # reported a PASS for a record claiming terminal D1 with a failed gate.
        self.assertEqual(predecessor.returncode, 0, predecessor.stdout + predecessor.stderr)
        self.assertIn("GATE_ACCOUNTING_VALIDATION=PASS", predecessor.stdout)
        self.assertIn("DISPOSITION=DEV02A_AGGREGATE_SOURCE_QUALIFIED", predecessor.stdout)


if __name__ == "__main__":
    unittest.main()
