#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-16 W1 — cohort-N scoreboard (six rows).

One row per new occurrence key N01..N06. The row records the screenshot
identity, the BASELINE governing context (historical, mostly unavailable), the
CURRENT actual governing context observed on the real production seam, and the
DISTINCT facts: approval publication, admission, executor invocation, terminal
outcome, complete material result, comparator verdict, required vs redundant
consent, observed waits/model rounds and the exact open prerequisite.

Frozen predecessor rows (49) are NOT rerun and NOT rewritten: they are
preserved byte-identically in the AA-05-15-C1 ledger. This scoreboard reports
cohort N only and carries the frozen-row accounting as a conservation note.

Usage: python3 build-scoreboard.py [repo-root]
"""
import json
import os
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.getcwd()
EV = ".factory/evidence/ACT-CLINEMM-AA-05-16-HAA04-DOGFOOD-INSPECTION-AND-TEST-WORKLOAD-01"
LEDGER = f"{EV}/w0/workload-ledger.json"
OBSERVED = f"{EV}/w2/observed-rows.json"
RECEIPT = f"{EV}/w2/correspondence-receipt.json"

# Per-key current-seam disposition established by the focused witness (w3).
ROWS = {
    "N01": {
        "objective_domain": "REPOSITORY_DISCOVERY",
        "baseline_governing_context": "UNAVAILABLE_FROM_TRACE",
        "baseline_observed_state": "Pending approval card for directory traversal.",
        "current_governing_context": "read-class authority: isReadTool('list_files')=true; "
                                     "isToolAutoApproved under readFiles consent = true (no card); "
                                     "fails closed when readFiles consent is absent",
        "approval_publication": "0 under established readFiles consent (source seam); "
                               "1 required card when consent revoked/absent",
        "admission": "read-class auto-approval permits the bounded listing (source seam)",
        "executor_invocation": "listing performed through the production file index seam",
        "terminal_outcome": "complete evidence-directory inventory observed on an inert fixture",
        "complete_material_result": "ESTABLISHED_SOURCE_DOMAIN (inventory exact set match, 3/3 members)",
        "comparator_verdict": "MATCH (correspondence row n01-read-consent / n01-read-revoked)",
        "required_vs_redundant_consent": "required consent preserved when revoked; "
                                        "no redundant prompt for the supported read-class listing "
                                        "under established readFiles consent",
        "observed_waits_model_rounds": "UNAVAILABLE (screenshot wait counters do not belong to individual occurrences)",
        "open_prerequisite": "native/installed-runtime observation not available (source domain only)",
    },
    "N02": {
        "objective_domain": "REPOSITORY_DISCOVERY",
        "baseline_governing_context": "UNAVAILABLE_FROM_TRACE",
        "baseline_observed_state": "Pending approval card for filtered directory listing.",
        "current_governing_context": "read-class authority (as N01); the filter is caller-side over the "
                                     "production inventory seam, not a new authority",
        "approval_publication": "0 under established readFiles consent; 1 required card when revoked",
        "admission": "read-class auto-approval permits the bounded listing (source seam)",
        "executor_invocation": "listing + filter through the production file index seam",
        "terminal_outcome": "complete filtered inventory (4/4 matching names, unrelated name excluded)",
        "complete_material_result": "ESTABLISHED_SOURCE_DOMAIN (filtered inventory exact set match, 4/4)",
        "comparator_verdict": "MATCH (correspondence row n02-filtered-inventory)",
        "required_vs_redundant_consent": "required consent preserved when revoked; no redundant prompt "
                                        "for the supported read-class listing",
        "observed_waits_model_rounds": "UNAVAILABLE (screenshot wait counters do not belong to individual occurrences)",
        "open_prerequisite": "native/installed-runtime observation not available (source domain only)",
    },
    "N03": {
        "objective_domain": "GOVERNED_TEST_EXECUTION",
        "baseline_governing_context": "UNAVAILABLE_FROM_TRACE",
        "baseline_observed_state": "Pending approval. Screenshot N04 later shows the attempt exited 127, reporting bunx not found.",
        "current_governing_context": "command-class authority: a package runner executes code; decision ASK, "
                                     "approved=false under read-class-only consent (required consent)",
        "approval_publication": "1 required consent card (command class); never suppressed",
        "admission": "NOT_ADMITTED without operator consent",
        "executor_invocation": "NOT_INVOKED by this witness; the historical exit 127 is a recorded execution outcome",
        "terminal_outcome": "EXITED 127 (REPORTED_COMMAND_NOT_FOUND) — classified, never readiness",
        "complete_material_result": "NOT_ESTABLISHED (exit 127 is not a completed test outcome)",
        "comparator_verdict": "MATCH (correspondence row n03-exit127: readiness=UNKNOWN, completion=false)",
        "required_vs_redundant_consent": "REQUIRED consent correctly retained; no redundant prompt beyond the "
                                        "required class card",
        "observed_waits_model_rounds": "UNAVAILABLE",
        "open_prerequisite": "a genuinely completed governed test execution in the operator's preconfigured "
                             "trusted toolchain context (not performed autonomously by this ACT)",
    },
    "N04": {
        "objective_domain": "TOOLCHAIN_READINESS",
        "baseline_governing_context": "UNAVAILABLE_FROM_TRACE",
        "baseline_observed_state": "Pending approval for a home-relative toolchain directory listing; "
                                   "three names listed later (NOT a trusted readiness receipt).",
        "current_governing_context": "readiness is a host fact, not an approval decision; the production "
                                     "diagnostic reports UNKNOWN without context-matched evidence",
        "approval_publication": "0 for the diagnostic itself (no authority-bearing field)",
        "admission": "not an admission question (diagnostic only)",
        "executor_invocation": "no probe executed; the diagnostic classifies host-held facts only",
        "terminal_outcome": "readiness=UNKNOWN after exit 0 and after exit 127; a listing establishes nothing",
        "complete_material_result": "NOT_ESTABLISHED (truthful UNKNOWN; directory contents are not readiness)",
        "comparator_verdict": "MATCH (correspondence rows n03-exit127 / n04-readiness-after-exit0)",
        "required_vs_redundant_consent": "no consent suppressed; a readiness failure is not an approval defect",
        "observed_waits_model_rounds": "UNAVAILABLE",
        "open_prerequisite": "operator-owned toolchain configuration/receipt establishing context-matched "
                             "readiness (toolchain configuration belongs to the operator)",
    },
    "N05": {
        "objective_domain": "GOVERNED_TEST_EXECUTION",
        "baseline_governing_context": "UNAVAILABLE_FROM_TRACE",
        "baseline_observed_state": "Pending approval; terminal outcome not shown. PATH change + temp log output.",
        "current_governing_context": "command-class: ASK under read-class-only consent; an EXPLICIT operator "
                                     "session override authorizes the inert command (source seam witness)",
        "approval_publication": "1 required consent card; 0 only with explicit operator override authority",
        "admission": "ADMITTED only with explicit operator authority; NOT_ADMITTED otherwise",
        "executor_invocation": "authorization is DISTINCT from execution; no spawn performed by this witness",
        "terminal_outcome": "NOT_OBSERVED by this ACT for the historical attempt",
        "complete_material_result": "NOT_ESTABLISHED",
        "comparator_verdict": "MATCH (correspondence row n05-command-consent: decision=Ask, approved=false)",
        "required_vs_redundant_consent": "REQUIRED consent retained; a prior approval authorizes nothing else",
        "observed_waits_model_rounds": "UNAVAILABLE",
        "open_prerequisite": "operator-authorized execution of the four selected core tests in the "
                             "preconfigured toolchain context",
    },
    "N06": {
        "objective_domain": "GOVERNED_TEST_EXECUTION",
        "baseline_governing_context": "UNAVAILABLE_FROM_TRACE",
        "baseline_observed_state": "Pending approval; terminal outcome not shown. PATH change + temp log output.",
        "current_governing_context": "command-class: ASK under read-class-only consent; explicit operator "
                                     "override authorizes (authorization != invocation != terminal)",
        "approval_publication": "1 required consent card; 0 only with explicit operator override authority",
        "admission": "ADMITTED only with explicit operator authority",
        "executor_invocation": "authorization is DISTINCT from execution; no spawn performed by this witness",
        "terminal_outcome": "NOT_OBSERVED by this ACT for the historical attempt",
        "complete_material_result": "NOT_ESTABLISHED",
        "comparator_verdict": "MATCH (correspondence row n06-operator-override: decision=Allow, completion=false)",
        "required_vs_redundant_consent": "REQUIRED consent retained under read-class-only authority",
        "observed_waits_model_rounds": "UNAVAILABLE",
        "open_prerequisite": "operator-authorized execution of the three selected VS Code witness tests",
    },
}


def main():
    ledger = json.load(open(os.path.join(ROOT, LEDGER), encoding="utf-8"))
    observed = json.load(open(os.path.join(ROOT, OBSERVED), encoding="utf-8"))
    receipt = json.load(open(os.path.join(ROOT, RECEIPT), encoding="utf-8"))
    n_rows = [o for o in ledger["occurrences"] if o["cohort"] == "N"]
    if len(n_rows) != 6:
        raise SystemExit(f"COHORT N ROW COUNT MISMATCH: {len(n_rows)} != 6")
    keys = [r["key"] for r in n_rows]
    if keys != ["N01", "N02", "N03", "N04", "N05", "N06"]:
        raise SystemExit(f"COHORT N KEY SET MISMATCH: {keys}")
    print("observed rows:", len(observed["rows"]), "correspondence:", receipt["result"])
    print("cohort N keys:", keys)

    rows = []
    for occ in n_rows:
        d = ROWS[occ["key"]]
        rows.append({
            "occurrence_key": occ["key"],
            "cohort": "N",
            "screenshot_identity": occ["screenshot_alias"],
            "trace_identity": occ["evidence_identity"]["operator_supplied_trace"],
            "source_act": occ["evidence_identity"]["source_act"],
            "screenshot_date": occ["evidence_identity"]["screenshot_date"],
            "objective": occ["expected_material_objective"],
            **d,
        })

    board = {
        "schema": "aa0516c1.cohort-n-scoreboard.v1",
        "act_id": ledger["act_id"],
        "denominators": {
            "positive_occurrence_rows": ledger["denominators"]["positive_occurrence_rows"],
            "frozen_predecessor_rows": ledger["denominators"]["frozen_predecessor_rows"],
            "new_cohort_rows": ledger["denominators"]["new_cohort_rows"],
            "per_cohort": ledger["denominators"]["per_cohort"],
            "cohort_n_keys": ledger["denominators"]["cohort_n_keys"],
        },
        "observation_domain": "source seam (real production predicates + production file index + "
                              "production readiness diagnostic); NOT native, NOT installed runtime, NOT live UX",
        "frozen_predecessor_note": "the 49 frozen AA-05-15-C1 rows are PRESERVED and NOT rerun or rewritten; "
                                   "this scoreboard reports cohort N only",
        "targets": {
            "six_new_occurrence_identities_accounted_for": True,
            "complete_materially_correct_authorized_objectives": "PARTIAL (see per-row complete_material_result)",
            "unnecessary_approval_prompts_for_completed_supported_work": 0,
            "unauthorized_admissions": 0,
            "lost_required_consent": 0,
            "strict_reduction_claim": "NOT_CLAIMED (no comparable complete baseline/current outcomes and "
                                      "observed counts; no improvement claim is made)",
        },
        "correspondence": {"result": receipt["result"], "required_key_count": receipt["required_key_count"]},
        "rows": rows,
    }
    out = os.path.join(ROOT, EV, "w1/scoreboard.json")
    open(out, "w", encoding="utf-8").write(json.dumps(board, indent=2, ensure_ascii=False) + "\n")
    print("wrote", out, "rows:", len(rows))


if __name__ == "__main__":
    main()
