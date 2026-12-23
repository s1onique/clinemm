#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-16 W0 — extend the frozen 49-occurrence workload ledger.

The AA-05-15-C1 ledger is the FROZEN PREDECESSOR. It is read, verified by
SHA-256, and its 49 rows are copied into the successor ledger BYTE-FOR-BYTE as
JSON values (never re-derived, never re-ordered, never edited). This ACT appends
cohort N (N01..N06, six screenshot-derived distinct occurrence keys), giving an
expected positive occurrence denominator of 55 after occurrence-identity
reconciliation.

Sensitive historical request bytes are NOT exported. Cohort N carries
screenshot provenance only; exact request bytes, governing context and
publication identity are recorded as UNAVAILABLE (no operator-supplied trace).

Usage: python3 build-ledger.py [repo-root]
"""
import hashlib
import json
import os
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.getcwd()
EV = ".factory/evidence"
ACT = "ACT-CLINEMM-AA-05-16-HAA04-DOGFOOD-INSPECTION-AND-TEST-WORKLOAD-01"

FROZEN_LEDGER = (
    f"{EV}/ACT-CLINEMM-AA-05-15-C1-CORPUS-AND-FORMAL-QUALIFICATION-CLOSURE-01"
    "/w0/workload-ledger.json"
)
FROZEN_LEDGER_SHA256 = "4f3466b366781a6be94c885dd2d48361deb13859b4320e4e78044ec74b3c49f8"
FROZEN_LEDGER_EXPECTED_ROWS = 49

COHORT_N = f"{EV}/{ACT}/w0/cohort-n.roster.json"


def abspath(rel):
    return os.path.join(ROOT, rel)


def sha256_file(rel):
    h = hashlib.sha256()
    with open(abspath(rel), "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def load(rel):
    with open(abspath(rel), "r", encoding="utf-8") as fh:
        return json.load(fh)


def cohort_n(occurrences):
    """Cohort N — six screenshot-derived occurrences from ACT-CLINEMM-HAA-04-05."""
    roster = load(COHORT_N)
    for row in roster["rows"]:
        rec = {
            "key": row["key"],
            "cohort": "N",
            "screenshot_alias": row["screenshot_label"],
            "family": row["objective_domain"],
            "command_count": 1,
            "evidence_identity": {
                "roster": COHORT_N,
                "row_id": row["key"],
                "source_act": roster["source_act"],
                "screenshot_date": roster["screenshot_date"],
                "operator_supplied_trace": roster["operator_supplied_trace"]["status"],
            },
            "expected_material_objective": row["objective"],
            "expected_material_output": row["expected_material_output"],
            "historical_governing_decision": "UNAVAILABLE_FROM_TRACE",
            "historical_source": "SCREENSHOT_DERIVED_DESCRIPTION_NOT_EXACT_SHELL_BYTES",
            "observed_state": row["observed_state"],
            "request_bytes": row["request_bytes"],
            "governing_context": row["governing_context"],
            "publication_identity": row["publication_identity"],
            "residual": "screenshot provenance only; exact request bytes, governing "
                        "context and publication identity UNAVAILABLE",
        }
        if row.get("attempt_group"):
            rec["attempt_group"] = row["attempt_group"]
            rec["distinct_attempt_note"] = row["distinct_attempt_note"]
        if row.get("readiness_note"):
            rec["readiness_note"] = row["readiness_note"]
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
    cohort_n(new_rows)

    occurrences = list(frozen_rows) + new_rows

    keys = [o["key"] for o in occurrences]
    if len(keys) != len(set(keys)):
        raise SystemExit("DUPLICATE OCCURRENCE KEY DETECTED IN SUCCESSOR LEDGER")

    per = {}
    for o in occurrences:
        per[o["cohort"]] = per.get(o["cohort"], 0) + 1

    n_roster = load(COHORT_N)

    ledger = {
        "schema": "aa0516c1.workload-occurrence-ledger.v2",
        "act_id": ACT,
        "frozen_predecessor": {
            "act_id": "ACT-CLINEMM-AA-05-15-C1-CORPUS-AND-FORMAL-QUALIFICATION-CLOSURE-01",
            "path": FROZEN_LEDGER,
            "sha256": frozen_sha,
            "rows": len(frozen_rows),
            "semantics": "READ-ONLY FROZEN PREDECESSOR — rows carried byte-for-byte, "
                         "not regenerated, not modified, not re-run",
        },
        "custody_digests": {
            "frozen_predecessor_ledger": {"path": FROZEN_LEDGER, "sha256": frozen_sha},
            "cohort_n_roster": {"path": COHORT_N, "sha256": sha256_file(COHORT_N)},
        },
        "denominators": {
            "positive_occurrence_rows": len(occurrences),
            "frozen_predecessor_rows": len(frozen_rows),
            "new_cohort_rows": len(new_rows),
            "per_cohort": per,
            "cohort_n_keys": n_roster["keys"],
            "screenshot_aliases": {
                "note": "screenshot labels link without merging distinct occurrences",
                "cohort_N_keys": len(n_roster["keys"]),
                "cohort_N_screenshot_labels": [
                    r["screenshot_label"] for r in n_roster["rows"]
                ],
            },
            "excluded_from_positive_denominator": {
                "supporting_observations": len(n_roster["supporting_observations"]),
                "note": "S01/S02 are supporting observations, NOT additional occurrence rows",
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
        f"(frozen={len(frozen_rows)} + N={len(new_rows)}), per_cohort={per}"
    )


if __name__ == "__main__":
    main()
