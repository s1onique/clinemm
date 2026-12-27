#!/usr/bin/env python3
"""W1 — Q1 discriminator: the frozen C4-C2 compiled oracle misbinds the retained orphan.

Runs the FROZEN C4-C2 compiled oracle (byte-frozen predecessor, unmodified), captures its
raw output, joins it key-wise against the FROZEN C4-C2 committed manager rows, and records
the strict per-field comparison for M05_MISSING_OWNER_PROVENANCE.

The mismatch is measured, not asserted by construction: the committed row reports a real
retained manager job (readOk=true, readState=cancelled, receiptCount=0) while the frozen
oracle answers `decision=not_found` because it constructs World([retainedB], ...) and queries
the absent string "job-orphan".
"""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
ACT_EV = ROOT / ".factory/evidence/ACT-CLINEMM-AA-05-32-C4-C3-W02-FIXTURE-CORRESPONDENCE-AND-BOUNDED-SOURCE-CLOSURE-01"
FROZEN_ROWS = ROOT / ".factory/evidence/ACT-CLINEMM-AA-05-32-C4-C2-W02-MANAGER-WITNESS-INTEGRITY-AND-APPROVAL-CORRESPONDENCE-CLOSURE-01/W1/rows-manager-integrity.jsonl"
FROZEN_ORACLE = ROOT / "tools/formal-verification/verification/aa0532c4c2.correspondence-harness.dfy"
OUT_TXT = ACT_EV / "W1/c4c2-oracle-frozen.txt"
OUT_JSON = ACT_EV / "W1/q1-discriminator.json"


def parse_oracle(text: str) -> dict:
    rows = {}
    for line in text.splitlines():
        if not line.startswith("AA0532C4C2_MODEL|"):
            continue
        parts = line.split("|")
        key = None
        fields = {}
        for p in parts[1:]:
            k, _, v = p.partition("=")
            if k == "key":
                key = v
            else:
                fields[k] = v
        if key is not None:
            rows[key] = fields
    return rows


def main() -> int:
    proc = subprocess.run(
        ["dafny", "run", "--target:py", str(FROZEN_ORACLE)],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
    )
    raw = proc.stdout + proc.stderr
    OUT_TXT.write_text(raw, encoding="utf-8")
    oracle = parse_oracle(raw)

    lines = [json.loads(x) for x in FROZEN_ROWS.read_text(encoding="utf-8").splitlines() if x.strip()]
    keys = [r["key"] for r in lines]
    distinct = sorted(set(keys))
    dup_keys = sorted({k for k in keys if keys.count(k) > 1})
    q1_rows = [r for r in lines if r["key"] == "M05_MISSING_OWNER_PROVENANCE"]
    observed = q1_rows[0] if q1_rows else None

    frozen = oracle.get("M05_MISSING_OWNER_PROVENANCE", {})
    # Observed -> model decision class. The observation reports a RETAINED manager job
    # (readOk true, state cancelled) with zero receipts and no owner provenance.
    observed_decision = "retained" if observed and observed.get("readOk") is True else "not_retained"
    oracle_decision = frozen.get("decision")
    mismatches = []
    if oracle_decision != observed_decision:
        mismatches.append(
            {
                "field": "decision",
                "observed": observed_decision,
                "oracle": oracle_decision,
                "reason": "frozen oracle queried the absent job id 'job-orphan' instead of the observed retained orphan",
            }
        )
    if observed and observed.get("propagatedOwnerSessionId") is not None:
        mismatches.append({"field": "owner", "observed": observed.get("propagatedOwnerSessionId"), "oracle": frozen.get("owner")})
    if observed and bool(observed.get("receiptCount")):
        mismatches.append({"field": "receiptCreated", "observed": observed.get("receiptCount"), "oracle": frozen.get("receiptCreated")})

    receipt = {
        "act": "ACT-CLINEMM-AA-05-32-C4-C3-W02-FIXTURE-CORRESPONDENCE-AND-BOUNDED-SOURCE-CLOSURE-01",
        "work_item": "W1/Q1",
        "evidenceClass": "SYNTHETIC_REAL",
        "frozenOracle": {
            "path": "tools/formal-verification/verification/aa0532c4c2.correspondence-harness.dfy",
            "exit": proc.returncode,
            "rawOutput": "W1/c4c2-oracle-frozen.txt",
            "rows": len(oracle),
        },
        "frozenObservedRows": {
            "path": ".factory/evidence/ACT-CLINEMM-AA-05-32-C4-C2-W02-MANAGER-WITNESS-INTEGRITY-AND-APPROVAL-CORRESPONDENCE-CLOSURE-01/W1/rows-manager-integrity.jsonl",
            "rowCount": len(lines),
            "distinctKeys": len(distinct),
            "duplicateKeys": dup_keys,
            "invocations": len(lines) // max(len(distinct), 1),
        },
        "observedRow": observed,
        "oracleRow": frozen,
        "observedDecisionClass": observed_decision,
        "oracleDecision": oracle_decision,
        "strictMatch": len(mismatches) == 0,
        "mismatches": mismatches,
        "verdict": "MISMATCH" if mismatches else "MATCH",
    }
    OUT_JSON.write_text(json.dumps(receipt, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps({"verdict": receipt["verdict"], "mismatches": len(mismatches), "oracleExit": proc.returncode}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
