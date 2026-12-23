#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-19 W0 — extend the frozen 55-occurrence workload ledger.

The AA-05-16 ledger (55 rows = frozen 49 + cohort N 6) is the FROZEN
PREDECESSOR. It is read, verified by SHA-256, and its rows are carried into the
successor ledger as JSON values (never re-derived, never re-ordered, never
edited). This ACT appends cohort O (O01..O05, five trace-bound occurrence
keys), giving an expected positive occurrence denominator of 60.

Cohort O request bytes are bound to the recovered DHP-03-05 session trace
(session 1798022323847_ieng2). The request bytes are hashed by content so the
binding is verifiable without exporting anything else.

Usage: python3 build-ledger.py [repo-root]
"""
import hashlib
import json
import os
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.getcwd()
EV = ".factory/evidence"
ACT = "ACT-CLINEMM-AA-05-19-DHP-DOGFOOD-REPOSITORY-INSPECTION-01"

FROZEN_LEDGER = (
    f"{EV}/ACT-CLINEMM-AA-05-16-HAA04-DOGFOOD-INSPECTION-AND-TEST-WORKLOAD-01"
    "/w0/workload-ledger.json"
)
FROZEN_LEDGER_SHA256 = "b13cbb0ddff018a910ff30f22699d9e657b04bdb62ab8e3ea124f7083df39239"
FROZEN_LEDGER_EXPECTED_ROWS = 55

COHORT_O = f"{EV}/{ACT}/w0/cohort-o.roster.json"


def abspath(rel):
    return os.path.join(ROOT, rel)


def sha256_bytes(data):
    return hashlib.sha256(data).hexdigest()


def sha256_file(rel):
    h = hashlib.sha256()
    with open(abspath(rel), "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def load(rel):
    with open(abspath(rel), "r", encoding="utf-8") as fh:
        return json.load(fh)


def cohort_o(occurrences):
    """Cohort O — five trace-bound DHP-03-05 inspection occurrences."""
    roster = load(COHORT_O)
    for row in roster["rows"]:
        req = row["request_bytes"]
        rec = {
            "key": row["key"],
            "cohort": "O",
            "elapsed_screenshot": row["elapsed_screenshot"],
            "trace_binding": {
                "session_id": roster["trace"]["session_id"],
                "message_index": row["trace_message_index"],
                "ts": row["trace_ts"],
                "offset_ms": row["trace_offset_ms"],
                "prompt_ts": roster["trace"]["prompt_ts"],
            },
            "family": row["objective_domain"],
            "command_count": 1,
            "evidence_identity": {
                "roster": COHORT_O,
                "row_id": row["key"],
                "source_act": roster["source_act"],
                "screenshot_date": roster["screenshot_date"],
                "operator_supplied_trace": roster["operator_supplied_trace"]["status"],
            },
            "expected_material_objective": row["objective"],
            "expected_material_output": row["expected_material_output"],
            "historical_governing_decision": "UNAVAILABLE_FROM_TRACE",
            "historical_source": "TRACE_BOUND_EXACT_REQUEST_BYTES; governing decision not in trace",
            "observed_state": row["observed_state"],
            "request_bytes_sha256": sha256_bytes(req.encode("utf-8")),
            "request_binding": row["request_binding"],
            "governing_context": row["governing_context"],
            "publication_identity": row["publication_identity"],
            "residual": "exact request bytes bound by content; governing decision "
                        "and publication identity UNAVAILABLE_FROM_TRACE",
        }
        if row.get("companion_request_bytes"):
            rec["companion_request_bytes_sha256"] = sha256_bytes(
                row["companion_request_bytes"].encode("utf-8")
            )
        occurrences.append(rec)


def main():
    frozen_sha = sha256_file(FROZEN_LEDGER)
    if frozen_sha != FROZEN_LEDGER_SHA256:
        raise SystemExit(
            f"FROZEN LEDGER DIGEST MISMATCH: {frozen_sha} != {FROZEN_LEDGER_SHA256}"
        )
    frozen = load(FROZEN_LEDGER)
    frozen_rows = frozen["occurrences"]
    if len(frozen_rows) != FROZEN_LEDGER_EXPECTED_ROWS:
        raise SystemExit(
            f"FROZEN LEDGER ROW COUNT MISMATCH: {len(frozen_rows)} != "
            f"{FROZEN_LEDGER_EXPECTED_ROWS}"
        )

    new_rows = []
    cohort_o(new_rows)

    occurrences = list(frozen_rows) + new_rows

    keys = [o["key"] for o in occurrences]
    if len(keys) != len(set(keys)):
        raise SystemExit("DUPLICATE OCCURRENCE KEY DETECTED IN SUCCESSOR LEDGER")

    per = {}
    for o in occurrences:
        per[o["cohort"]] = per.get(o["cohort"], 0) + 1

    o_roster = load(COHORT_O)

    ledger = {
        "schema": "aa0519c1.workload-occurrence-ledger.v2",
        "act_id": ACT,
        "frozen_predecessor": {
            "act_id": "ACT-CLINEMM-AA-05-16-HAA04-DOGFOOD-INSPECTION-AND-TEST-WORKLOAD-01",
            "path": FROZEN_LEDGER,
            "sha256": frozen_sha,
            "rows": len(frozen_rows),
            "semantics": "READ-ONLY FROZEN PREDECESSOR — rows carried byte-for-byte, "
                         "not regenerated, not modified, not re-run",
        },
        "custody_digests": {
            "frozen_predecessor_ledger": {"path": FROZEN_LEDGER, "sha256": frozen_sha},
            "cohort_o_roster": {"path": COHORT_O, "sha256": sha256_file(COHORT_O)},
        },
        "denominators": {
            "positive_occurrence_rows": len(occurrences),
            "frozen_predecessor_rows": len(frozen_rows),
            "new_cohort_rows": len(new_rows),
            "per_cohort": per,
            "cohort_o_keys": o_roster["keys"],
            "excluded_from_positive_denominator": {
                "supporting_observations": len(o_roster["supporting_observations"]),
                "note": "SO1/SO2 are supporting observations, NOT additional occurrence rows",
            },
        },
        "occurrences": occurrences,
    }

    out = abspath(f"{EV}/{ACT}/w0/workload-ledger.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(ledger, fh, indent=2, sort_keys=False)
        fh.write("\n")
    print(
        f"wrote {out}: {len(occurrences)} occurrences "
        f"(frozen={len(frozen_rows)} + O={len(new_rows)}), per_cohort={per}"
    )


if __name__ == "__main__":
    main()
