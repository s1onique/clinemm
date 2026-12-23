#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-15-C1 W0 - freeze the positive workload occurrence ledger.

Recovers every submitted positive occurrence from AUTHORITATIVE PREDECESSOR
ROSTERS (never from screenshot counts) and writes one machine-readable ledger.
Sensitive historical request bytes are NOT exported: each row carries the
predecessor evidence reference and, where custody holds it, the payload digest.

Usage: python3 build-ledger.py [repo-root]
"""
import hashlib
import json
import os
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.getcwd()
EV = ".factory/evidence"

CUSTODY = {
    "AA-05-06": f"{EV}/ACT-CLINEMM-AA-05-06-DHP02-INSPECTION-AND-TOOLCHAIN-AUTHORITY-QUALIFICATION-01/w0/aa0506.incident-fixture-roster.json",
    "AA-05-06-class": f"{EV}/ACT-CLINEMM-AA-05-06-DHP02-INSPECTION-AND-TOOLCHAIN-AUTHORITY-QUALIFICATION-01/w0/aa0506.five-case-classification.json",
    "AA-05-08": f"{EV}/ACT-CLINEMM-AA-05-08-HOST-OWNED-TOOLCHAIN-READINESS-DIAGNOSTICS-01/w1/aa0508.fixture-roster.json",
    "AA-05-09": f"{EV}/ACT-CLINEMM-AA-05-09-OPERATOR-CONTROLLED-TASK-RESOURCE-AUTHORIZATION-01/w1/fixture-roster.json",
    "AA-05-10": f"{EV}/ACT-CLINEMM-AA-05-10-REPOSITORY-INSPECTION-WORKFLOW-QUALIFICATION-01/w0/seven-case-roster.json",
    "AA-05-11-c1": f"{EV}/ACT-CLINEMM-AA-05-11-C1-AUTHORIZATION-CONTEXT-CORRESPONDENCE-AND-WORKFLOW-CLOSURE-01/w0/occurrence-roster-25.json",
    "AA-05-12": f"{EV}/ACT-CLINEMM-AA-05-12-CCC-DOGFOOD-FIVE-OCCURRENCE-WORKLOAD-QUALIFICATION-01/w0/five-key-incident-roster.json",
    "AA-05-14": f"{EV}/ACT-CLINEMM-AA-05-14-HAA04-DOGFOOD-FIVE-OCCURRENCE-DECISION-CORRELATION-01/w1/m01-m05-occurrence-binding.json",
    "AA-05-14-c1": f"{EV}/ACT-CLINEMM-AA-05-14-C1-DECISION-CONTRACT-AND-SOURCE-QUALIFICATION-01/w1/source-decision-campaign.json",
    "AA-05-01-roster30": f"{EV}/ACT-CLINEMM-AA-05-01-MACOS-FACTORY-APPROVAL-FRICTION-QUALIFICATION-01/roster/aa05c1.command-roster.json",
}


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


def cohort_I(occurrences):
    """AA-05-06 dynamic incident fixture roster: 5 screenshot incidents, 7 rows."""
    roster = load(CUSTODY["AA-05-06"])
    klass = load(CUSTODY["AA-05-06-class"])
    for row in roster["rows"]:
        rid = row["id"]
        cls = klass.get(rid, {})
        occurrences.append({
            "key": rid,
            "cohort": "I",
            "screenshot_alias": cls.get("screenshots"),
            "family": row.get("family"),
            "command_count": len(row.get("commands", [])),
            "evidence_identity": {"roster": CUSTODY["AA-05-06"], "row_id": rid,
                                  "classification": CUSTODY["AA-05-06-class"]},
            "expected_material_objective": "AA-05-06 row note: " + str(row.get("note", "")),
            "historical_governing_decision": cls.get("decision") or cls.get("decision_sub") or "UNAVAILABLE_FROM_TRACE",
            "historical_source": cls.get("source", "UNAVAILABLE_FROM_TRACE"),
            "residual": "predecessor RECOMPUTED-CLASS observation, not a live record",
        })


def cohort_J(occurrences):
    """AA-05-10 seven-case repository-inspection roster: J01..J07."""
    roster = load(CUSTODY["AA-05-10"])
    for case in roster["cases"]:
        occurrences.append({
            "key": case["key"],
            "cohort": "J",
            "family": case.get("governing_distinction"),
            "command_count": None,
            "evidence_identity": {"roster": CUSTODY["AA-05-10"], "row_id": case["key"]},
            "expected_material_objective": case.get("intent"),
            "historical_governing_decision": "UNAVAILABLE_FROM_TRACE",
            "historical_source": "RECOMPUTED-CLASS (screenshot LIVE UI + transcript-recovered request bytes)",
            "residual": case.get("aa0510_outcome"),
            "selected_for_aa0510_subintent": case.get("selected"),
        })


def cohort_K(occurrences):
    """AA-05-11-C1 occurrence-roster-25: 25 recovered occurrences over 7 screenshot keys."""
    roster = load(CUSTODY["AA-05-11-c1"])
    for occ in roster["occurrences"]:
        occurrences.append({
            "key": occ["occurrenceKey"],
            "cohort": "K",
            "screenshot_alias": occ["screenshotKey"],
            "family": occ.get("declaredContext", {}).get("comparator"),
            "command_count": 1,
            "command_text_sha256": occ.get("commandTextSha256"),
            "command_length": occ.get("commandLength"),
            "evidence_identity": {"roster": CUSTODY["AA-05-11-c1"], "row_id": occ["occurrenceKey"]},
            "expected_material_objective": "UNRECOVERED_OBJECTIVE - historical per-occurrence objective not in custody",
            "historical_governing_decision": occ.get("historicalContextFields", {}).get("perOccurrenceDecision", "UNAVAILABLE_FROM_TRACE"),
            "historical_source": "COUNTERFACTUAL_SAFE_ONLY",
            "counterfactual_decision": occ.get("counterfactualDecision", {}).get("decision"),
            "residual": "historical governing context unavailable (CONTEXT_UNAVAILABLE)",
        })


def cohort_L(occurrences):
    """AA-05-12 five-key roster L01..L05 (4 families; L04/L05 separate)."""
    roster = load(CUSTODY["AA-05-12"])
    for row in roster["rows"]:
        occurrences.append({
            "key": row["key"],
            "cohort": "L",
            "screenshot_alias": row.get("screenshot_ref"),
            "family": row.get("prior_family_scope"),
            "command_count": row.get("command_count"),
            "evidence_identity": {"roster": CUSTODY["AA-05-12"], "row_id": row["key"]},
            "expected_material_objective": row.get("screenshot_description"),
            "historical_governing_decision": "UNAVAILABLE_FROM_TRACE",
            "historical_source": "SCREENSHOT_DERIVED_DESCRIPTION_NOT_EXACT_SHELL_BYTES",
            "residual": row.get("observed_historical_outcome", {}).get("admission"),
        })


def cohort_M(occurrences):
    """AA-05-14 m01..m05 occurrence binding (session 1798003242047_nuian)."""
    roster = load(CUSTODY["AA-05-14"])
    for row in roster["cohort"]:
        occ = row["occurrence_identity"]
        occurrences.append({
            "key": row["key"],
            "cohort": "M",
            "screenshot_alias": row.get("screenshot_label"),
            "family": None,
            "command_count": 1,
            "payload_digest_sha256": occ.get("payload_digest_sha256"),
            "evidence_identity": {"roster": CUSTODY["AA-05-14"], "row_id": row["key"],
                                  "session_id": roster.get("trace", {}).get("session_id")},
            "expected_material_objective": "UNRECOVERED_OBJECTIVE - screenshot-derived intent not in custody",
            "historical_governing_decision": "UNAVAILABLE_FROM_TRACE",
            "historical_source": "RECOMPUTED-CLASS (five-occurrence decision correlation)",
            "residual": "installed artifact identity bound; native enforcement UNVERIFIED",
        })


def main():
    custody_digests = {k: {"path": p, "sha256": sha256_file(p)} for k, p in CUSTODY.items()}
    occurrences = []
    cohort_I(occurrences)
    cohort_J(occurrences)
    cohort_K(occurrences)
    cohort_L(occurrences)
    cohort_M(occurrences)

    c1 = load(CUSTODY["AA-05-14-c1"])
    c1_rows = c1.get("rows") or c1.get("observations") or []

    per = {}
    for o in occurrences:
        per[o["cohort"]] = per.get(o["cohort"], 0) + 1

    ledger = {
        "schema": "aa0515c1.workload-occurrence-ledger.v1",
        "act_id": "ACT-CLINEMM-AA-05-15-C1-CORPUS-AND-FORMAL-QUALIFICATION-CLOSURE-01",
        "frozen": True,
        "source_subject": {
            "reported_parent_subject": "a43f18c0a3ee8774cd9c729e47683217fae9e7b1",
            "reported_parent_evidence_commit": "bcfaa2bbdc217050fb4f7b9c216fb6fdeb7387a0",
            "designated_checkout_head": "9f7a23f72e107df88f08e7e1a6368dc040ca5256",
            "designated_checkout_tree": "025412dbb723b2bc80435d5a5cfedac9be8d4342",
            "note": "reported parent subject is a custody hint only; the actual designated checkout HEAD/tree governs",
        },
        "custody_digests": custody_digests,
        "denominators": {
            "positive_occurrence_rows": len(occurrences),
            "per_cohort": per,
            "excluded_negative_rosters": {
                "AA-05-01_30_row_roster": {"path": CUSTODY["AA-05-01-roster30"], "rows": 30,
                                           "role": "policy/parser conservation roster (negative expectations preserved separately)"},
                "AA-05-05_107_row_parser_corpus": {"path": None, "rows": 107,
                                                   "role": "parser conservation roster (negative expectations preserved separately)"},
            },
            "counterfactual_not_occurrences": {
                "AA-05-14-C1_source_decision_observations": len(c1_rows),
                "note": "20 source decision observations across four contexts are COUNTERFACTUAL, not 20 historical occurrences",
            },
            "screenshot_aliases": {
                "note": "duplicate screenshot aliases link without merging distinct occurrences",
                "cohort_K_screenshot_keys": 7,
                "cohort_K_occurrences": 25,
            },
        },
        "occurrences": occurrences,
    }

    out = abspath(f"{EV}/ACT-CLINEMM-AA-05-15-C1-CORPUS-AND-FORMAL-QUALIFICATION-CLOSURE-01/w0/workload-ledger.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(ledger, fh, indent=2, sort_keys=False)
        fh.write("\n")
    print(f"wrote {out}: {len(occurrences)} occurrences, per_cohort={per}")


if __name__ == "__main__":
    main()
