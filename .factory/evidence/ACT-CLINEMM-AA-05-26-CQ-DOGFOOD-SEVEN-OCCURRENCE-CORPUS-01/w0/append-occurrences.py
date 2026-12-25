#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-26-CQ-DOGFOOD-SEVEN-OCCURRENCE-CORPUS-01

W0 -- successor workload ledger append.

Reads the FROZEN predecessor ledger (AA-05-25, 78 positive occurrence rows) and
writes the successor ledger (85 rows) by APPENDING exactly seven new cohort-S
keys S01..S07. The 78 predecessor rows are carried BYTE-FOR-BYTE (deep-equal,
key order preserved): the generator never regenerates, reorders or edits a
predecessor row, and it refuses to write when the predecessor digest, the
predecessor row count or the predecessor key roster does not match the frozen
custody facts.

CQ is a CLIENT workload. Nothing in this corpus grants runtime authority: the
seven rows are screenshot-derived SHAPES, not replay commands.

Usage: python3 append-occurrences.py <repo-root>
"""
import hashlib
import json
import sys

PREDECESSOR_REL = (
    ".factory/evidence/ACT-CLINEMM-AA-05-25-SDT02-DOGFOOD-NINE-OCCURRENCE-CORPUS-01"
    "/w0/workload-ledger.json"
)
PREDECESSOR_SHA256 = "2246afc1ed271ecc3ce7a48bbf6032468849edcb42155ffe6846898ca6389e0f"
PREDECESSOR_ROWS = 78
SUCCESSOR_REL = (
    ".factory/evidence/ACT-CLINEMM-AA-05-26-CQ-DOGFOOD-SEVEN-OCCURRENCE-CORPUS-01"
    "/w0/workload-ledger.json"
)

# The nine mandatory subject IDs the S05/S06 freshness requests name. The
# identity is the ID string itself, never a positional index.
REQUIRED_SUBJECTS = [
    "vtk-kernel.renewal-budget",
    "espc02.epistemic-progress-authority",
    "sdt05.exact-content-search",
    "sdt02.revision-safe-formatter",
    "vtk-kernel.renewal-classification",
    "vtk-kernel.renewal-decision",
    "vtk-kernel.editor-auto-approval",
    "vtk-kernel.local-receipt-gate",
    "vtk-kernel.local-observed-subject",
]

# No operator trace is attached to this ACT: every trace-bound field stays
# UNAVAILABLE_FROM_TRACE and is NEVER reconstructed from a screenshot.
COMMON = {
    "cohort": "S",
    "family": "S",
    "screenshot_label": "UNAVAILABLE_FROM_TRACE",
    "visible_outcome": "pending_approval_card_under_displayed_task_ALL",
    "request_bytes": "UNAVAILABLE_FROM_TRACE",
    "request_binding": "SCREENSHOT_DERIVED_SHAPE",
    "governing_context": "displayed task-scoped ALL (screenshot-visible)",
    "governing_decision": "UNAVAILABLE_FROM_TRACE",
    "original_shell_admission": "UNAVAILABLE_FROM_TRACE",
    "owner_identity": "UNAVAILABLE_FROM_TRACE",
    "grant_epoch": "UNAVAILABLE_FROM_TRACE",
    "publication_identity": "UNAVAILABLE_FROM_TRACE",
    "terminal_identity": "UNAVAILABLE_FROM_TRACE",
    "distinct_committed_waits": "UNKNOWN",
    "artifact_identity": "UNBOUND",
    "artifact_identity_note": (
        "footer marker d2089938d is a version marker, not a verified artifact digest"
    ),
    "historical_causal_verdict": "NOT_RECONSTRUCTED",
    "displayed_context_act": (
        "ACT-CLINEMM-CQ-06-C4-C3-VTK07-VTK10-REMAINING-SUPPORTED-ROUTE-"
        "MANDATORY-ENROLLMENT-01"
    ),
}

ROWS = [
    {
        "key": "S01",
        "elapsed_label": "00:08",
        "screenshot_filename_alias": "08.59.11",
        "objective_domain": "repository-local git custody (plus one parent-directory step OUTSIDE the authorized repo)",
        "screenshot_shape_not_a_replay_command": (
            "parent project-directory listing to SELECT the designated repository; then the selected "
            "repository git root, branch, HEAD/tree, short status (<=50 lines), stash list (<=20 "
            "lines), worktree inventory, active operation markers and index.lock presence"
        ),
        "material_objective": (
            "Repository custody facts for ONE already operator-authorized repository: git root, "
            "branch, HEAD/tree identity, bounded short status, bounded stash list, worktree "
            "inventory, operation markers and index.lock -- as SEPARATE sub-objectives"
        ),
        "prior_corpus_overlap": (
            "O01, R01, J01, J05 (repository custody family); the parent-directory step is a SEPARATE "
            "out-of-scope observation, not repository discovery"
        ),
        "recurrence_class": "recurring_family_with_new_bounded_status_stash_worktree_projection",
        "residual": (
            "repository custody is EXISTING capability (inspect_git: root/branch/HEAD/tree, worktree "
            "COUNT + primary worktree, the four operation markers). BOUNDARY: the full stash ENTRY "
            "list and full worktree ENTRY list are NOT expressed by inspect_git today; a FAILED "
            "operation-marker inspection must never be reported as 'none'; the parent project-"
            "directory listing is outside the authorized repository and is NOT granted by "
            "repository read authority; SDT-06 history is used only for an actual history objective, "
            "never as an excuse to widen Git arguments"
        ),
    },
    {
        "key": "S02",
        "elapsed_label": "00:17",
        "screenshot_filename_alias": "08.59.21",
        "objective_domain": "repository-local CQ accepted-receipt index (raw bytes + structured row projection + bounded inventories)",
        "screenshot_shape_not_a_replay_command": (
            "exact SHA-256 of accepted-receipts.index.json; top-level keys and row count; per-row "
            "acceptanceId, subjectId, acceptanceState, qualificationScope/requestedScope; bounded "
            "evidence/status/verification inventories (<=60) where specified"
        ),
        "material_objective": (
            "Exact content digest of ONE named index file on its RAW bytes, plus the index top-level "
            "shape/count and an exact per-row projection (acceptanceId, subjectId, acceptanceState, "
            "scope fields) and bounded inventories -- separate sub-objectives"
        ),
        "prior_corpus_overlap": (
            "J02/J04/J06/J07 (manifest/evidence reads), L02, O02-O04, R05/R06; the specific CQ "
            "accepted-receipt index projection is NEW"
        ),
        "recurrence_class": "new_objective_on_existing_read_and_digest_capability",
        "residual": (
            "an exact digest requires the incumbent scoped integrity capability on the RAW file bytes "
            "-- a JSON reserialisation or a truncated read is NOT the file digest. BOUNDARY: a "
            "complete multi-row projection is only expressible where the incumbent inspection "
            "surface can express it; otherwise the gap is classified precisely. An ACCEPTED record "
            "does NOT imply CURRENT, does NOT imply a valid receipt, and does NOT imply freshly "
            "executed proof; the index row count is NOT the mandatory policy denominator"
        ),
    },
    {
        "key": "S03",
        "elapsed_label": "00:25",
        "screenshot_filename_alias": "08.59.29",
        "objective_domain": "external toolchain directory/readiness facts (redacted personal home prefix) + repository-local accepted-receipt index projection",
        "screenshot_shape_not_a_replay_command": (
            "user Bun directory enumeration; explicit Bun and Node version checks; Node executable "
            "lookup; Homebrew candidate; then the same authorized repository accepted-receipt index "
            "projection"
        ),
        "material_objective": (
            "Toolchain readiness facts for the FIXED catalog (bun/bunx/node/npx) in the ACTUAL "
            "execution context, and the same authorized repository accepted-receipt index projection -- "
            "as SEPARATE sub-objectives"
        ),
        "prior_corpus_overlap": (
            "DHP-I04, L03, N04, P03/P04, Q04/Q05, R02-R04 (toolchain/readiness family); the index "
            "projection overlaps S02"
        ),
        "recurrence_class": "recurring_toolchain_family_plus_reused_index_objective",
        "residual": (
            "personal toolchain-directory enumeration and a Homebrew candidate are EXTERNAL access with "
            "its own authority and are never repository discovery. Readiness is context-bound: "
            "directory presence, a version-looking string, shell output, an explicit path label and an "
            "environment assignment are NOT trusted observations -- an unevidenced context is "
            "UNKNOWN. The catalog is FIXED at bun/bunx/node/npx (as of AA-05-24-C2): a requested tool "
            "outside it is explicitly unsupported / not verified, never a generic new probe"
        ),
    },
    {
        "key": "S04",
        "elapsed_label": "00:33",
        "screenshot_filename_alias": "08.59.37",
        "objective_domain": "repository-local evidence directory discovery (bounded grouped membership)",
        "screenshot_shape_not_a_replay_command": (
            "discover named predecessor evidence directories for CQ-06-C4-C2, VTK-CQ-05-C6 and OPD "
            "recovery; per-group bound <=5, combined case-insensitive CQ-06 / VTK-CQ-05-C6 / OPD "
            "bound <=40"
        ),
        "material_objective": (
            "Bounded grouped evidence-directory discovery with exact per-group membership, "
            "case-insensitive matching and explicit absence per group"
        ),
        "prior_corpus_overlap": (
            "L02, O02-O04, P01/P02, Q01/Q02, R02/R05/R06 (evidence tree inventory family)"
        ),
        "recurrence_class": "recurring_evidence_inventory_family_with_grouped_bounds",
        "residual": (
            "listing is NOT manifest verification: directory presence never establishes an artifact "
            "digest. Exact shell regex equivalence is NOT claimed where the incumbent matching "
            "surface does not support it; case sensitivity and include/exclude semantics stay "
            "DISTINCT. A group with no match is reported absent, never silently omitted"
        ),
    },
    {
        "key": "S05",
        "elapsed_label": "00:40",
        "screenshot_filename_alias": "08.59.43",
        "objective_domain": "repository-local CQ strict freshness check for nine named subjects against HEAD (execution + display-bounded output)",
        "screenshot_shape_not_a_replay_command": (
            "strict freshness check for the nine specified subjects against HEAD, with context/PATH "
            "setup, displayed last 40 lines and an apparent EXIT line"
        ),
        "material_objective": (
            "One strict freshness verdict for the EXACT nine required subject IDs at one bound "
            "snapshot, with the producer own terminal exit observed independently of the displayed "
            "output limit"
        ),
        "required_subject_ids": list(REQUIRED_SUBJECTS),
        "prior_corpus_overlap": (
            "N03/N05/N06, L04/L05, Q03 (execution-result family); the exact CQ nine-subject status "
            "obligation is NEW"
        ),
        "recurrence_class": "new_cq_application_on_existing_bounded_execution_capability",
        "residual": (
            "the visible pipeline is producer 2>&1 | tail -40 then echo EXIT=$? -- a shell wrapper exit "
            "is NOT the inner producer exit, so the displayed zero does NOT establish a successful "
            "freshness check and does NOT establish that the producer failed either. Output "
            "truncation, eviction or a malformed/partial stream stays NON-COMPLETE even at exit zero; "
            "a truthful non-CURRENT result is a successful OBSERVATION, not a passing verdict. Do not "
            "replay the screenshot shell payload"
        ),
    },
    {
        "key": "S06",
        "elapsed_label": "01:26",
        "screenshot_filename_alias": "09.00.29",
        "objective_domain": "repository-local per-subject CQ strict freshness queries (one invocation per subject, machine-readable keyed verdicts)",
        "screenshot_shape_not_a_replay_command": (
            "per-subject strict freshness queries for the same nine subjects; collect the true exit and "
            "the applicability verdict for each; the shell loop captures the return code and a regex "
            "extracts the FIRST verdict"
        ),
        "material_objective": (
            "An exact per-subject keyed applicability map over the same nine required subject IDs with "
            "a real per-invocation terminal exit for each ACTUALLY LAUNCHED invocation, or an explicit "
            "single batch exit for a single report"
        ),
        "required_subject_ids": list(REQUIRED_SUBJECTS),
        "prior_corpus_overlap": (
            "same CQ family as S05 with a distinct request/objective; no regex/first-verdict substitution"
        ),
        "recurrence_class": "new_cq_application_on_existing_member_result_fidelity_capability",
        "residual": (
            "CQ strict mode may APPEND strict diagnostics to stdout after the JSON, so neither the "
            "first verdict field nor the first JSON object in stdout is safe: a mandated output "
            "facility (authorized unique ACT-owned path) or a typed report is required, and a "
            "malformed/partial stream can never count as JSON success. Per-member exit may NOT be "
            "inferred from order, an aggregate ok, or another member exit. Reordered, missing, extra, "
            "duplicate or nested unrelated verdict keys are failures, not matches"
        ),
    },
    {
        "key": "S07",
        "elapsed_label": "01:32",
        "screenshot_filename_alias": "09.00.35",
        "objective_domain": "repository-local CQ CI qualification check mode (report integrity + counters + dispositions)",
        "screenshot_shape_not_a_replay_command": (
            "CI qualification check mode at HEAD, capturing JSON and exit, projecting "
            "ok/version/denominator/policy/guard/gaps/proofInvocations/publicationCount/disposition "
            "and per-subject status; uses a temporary output file and a second Bun process"
        ),
        "material_objective": (
            "The real CQ check-mode report projected by exact keys (policy/guard/gaps, counters, "
            "disposition, per-subject status) with the process terminal fact and the complete "
            "structured output observed SEPARATELY"
        ),
        "prior_corpus_overlap": (
            "J06/J07 (report inspection); the specific CQ check-result integrity requirement is NEW"
        ),
        "recurrence_class": "new_cq_application_on_existing_report_projection_capability",
        "residual": (
            "observation mode is NOT proof, NOT acceptance and NOT publication: no proof invocation "
            "and no publication may occur (verify from the actual counters/events or an explicit "
            "trusted seam). No prepare/publish. A unique authorized ACT-owned temporary artifact is "
            "used only if necessary. A truthful FAIL or non-CURRENT verdict is a successful "
            "OBSERVATION, not a passing CQ verdict"
        ),
    },
]

# Supporting observations: visible in the supplied screenshots, EXCLUDED from the
# positive occurrence denominator. They never fabricate an occurrence or an
# outcome and are never bound to a pending card by chronology or shape.
SUPPORTING = [
    {
        "id": "OBS-01",
        "what": "completed S01/S02/S03-shaped command cards in later images",
        "why_excluded": (
            "truncated output and chronology alone cannot bind their job IDs or outcomes to the "
            "pending cards; the S02/S03 content shows terminal tails, not the full prior output"
        ),
    },
    {
        "id": "OBS-02",
        "what": "the S04-shaped card is subsequently displayed Skipped",
        "why_excluded": (
            "a Skipped display is not proof of host policy, terminal execution or a distinct wait count"
        ),
    },
    {
        "id": "OBS-03",
        "what": "the S06-shaped card is also subsequently displayed Skipped",
        "why_excluded": (
            "a Skipped display is not proof of host policy, terminal execution or a distinct wait count"
        ),
    },
    {
        "id": "OBS-04",
        "what": (
            "the S05-shaped completed card shows a tail containing recorded: null, required: 4.16.0 "
            "and EXIT=0, with agent prose saying strict status exited zero"
        ),
        "why_excluded": (
            "the visible pipeline is producer 2>&1 | tail -40 then echo EXIT=$?; without pipeline-"
            "specific or producer-owned exit evidence the displayed zero does NOT establish a "
            "successful freshness check, and it does NOT establish that the producer actually "
            "failed, nor what the visible required version field denotes"
        ),
    },
    {
        "id": "OBS-05",
        "what": "the S07-shaped card is pending only in the supplied evidence",
        "why_excluded": (
            "no reported cohort verdict, proof invocation, publication or write is established"
        ),
    },
    {
        "id": "OBS-06",
        "what": (
            "no screenshot establishes exact request bytes, governing host decision, or "
            "owner/grant/publication/terminal identity"
        ),
        "why_excluded": (
            "these stay UNAVAILABLE_FROM_TRACE / UNKNOWN / UNBOUND; they are never retrofitted from "
            "current source, and no installed VSIX digest and no distinct committed wait is established"
        ),
    },
]


def main() -> int:
    root = sys.argv[1] if len(sys.argv) > 1 else "."
    with open(f"{root}/{PREDECESSOR_REL}", "rb") as handle:
        predecessor_bytes = handle.read()
    digest = hashlib.sha256(predecessor_bytes).hexdigest()
    if digest != PREDECESSOR_SHA256:
        print(f"REFUSED: predecessor digest {digest} != frozen {PREDECESSOR_SHA256}")
        return 1
    predecessor = json.loads(predecessor_bytes.decode("utf-8"))
    predecessor_rows = predecessor["occurrences"]
    if len(predecessor_rows) != PREDECESSOR_ROWS:
        print(f"REFUSED: predecessor row count {len(predecessor_rows)} != {PREDECESSOR_ROWS}")
        return 1
    predecessor_keys = [row["key"] for row in predecessor_rows]
    if len(set(predecessor_keys)) != len(predecessor_keys):
        print("REFUSED: predecessor key roster has a duplicate")
        return 1
    declared = predecessor["denominators"]["per_cohort"]
    recalculated = {}
    for row in predecessor_rows:
        recalculated[row["cohort"]] = recalculated.get(row["cohort"], 0) + 1
    if recalculated != declared:
        print(f"REFUSED: predecessor per-cohort {recalculated} != declared {declared}")
        return 1
    if sum(declared.values()) != PREDECESSOR_ROWS:
        print("REFUSED: predecessor per-cohort sum does not equal the row count")
        return 1

    new_keys = [row["key"] for row in ROWS]
    if len(new_keys) != 7 or len(set(new_keys)) != 7:
        print("REFUSED: the appended cohort must be seven DISTINCT keys")
        return 1
    if any(key in set(predecessor_keys) for key in new_keys):
        print("REFUSED: an appended key collides with a predecessor row")
        return 1

    appended = []
    for row in ROWS:
        merged = dict(COMMON)
        merged["key"] = row["key"]
        merged["elapsed_label"] = row["elapsed_label"]
        merged["screenshot_title_label"] = row["elapsed_label"]
        merged["screenshot_filename_alias"] = row["screenshot_filename_alias"]
        merged["objective_domain"] = row["objective_domain"]
        merged["screenshot_shape_not_a_replay_command"] = row[
            "screenshot_shape_not_a_replay_command"
        ]
        merged["material_objective"] = row["material_objective"]
        merged["prior_corpus_overlap"] = row["prior_corpus_overlap"]
        merged["recurrence_class"] = row["recurrence_class"]
        if "required_subject_ids" in row:
            merged["required_subject_ids"] = list(row["required_subject_ids"])
        merged["residual"] = row["residual"]
        appended.append(merged)

    per_cohort = dict(declared)
    per_cohort["S"] = 7
    if sum(per_cohort.values()) != 85:
        print(f"REFUSED: per-cohort sum {sum(per_cohort.values())} != 85")
        return 1
    expected = {"I": 7, "J": 7, "K": 25, "L": 5, "M": 5, "N": 6, "O": 5, "P": 4, "Q": 5, "R": 9, "S": 7}
    if per_cohort != expected:
        print(f"REFUSED: per-cohort {per_cohort} != the ACT-declared denominator {expected}")
        return 1

    successor = {
        "schema": "aa0526.workload-occurrence-ledger.v1",
        "act_id": "ACT-CLINEMM-AA-05-26-CQ-DOGFOOD-SEVEN-OCCURRENCE-CORPUS-01",
        "frozen_predecessor": {
            "act_id": predecessor["act_id"],
            "path": PREDECESSOR_REL,
            "sha256": PREDECESSOR_SHA256,
            "rows": PREDECESSOR_ROWS,
            "semantics": (
                "READ-ONLY FROZEN PREDECESSOR - the 78 rows are carried byte-for-byte "
                "(JSON deep-equal, key/field order preserved), not regenerated, not modified, "
                "not re-run; existing occurrence outcomes do not change"
            ),
        },
        "custody_digests": {
            "frozen_predecessor_ledger": {"path": PREDECESSOR_REL, "sha256": PREDECESSOR_SHA256},
            "aa0523_frozen_ledger": dict(predecessor["custody_digests"]["frozen_predecessor_ledger"]),
            "aa0522_frozen_ledger": dict(predecessor["custody_digests"]["aa0522_frozen_ledger"]),
            "aa0519_frozen_ledger": dict(predecessor["custody_digests"]["aa0519_frozen_ledger"]),
        },
        "denominators": {
            "positive_occurrence_rows": 85,
            "frozen_predecessor_rows": PREDECESSOR_ROWS,
            "new_cohort_rows": 7,
            "per_cohort": per_cohort,
            "cohort_s_keys": new_keys,
            "required_freshness_subject_ids": list(REQUIRED_SUBJECTS),
            "excluded_from_positive_denominator": {
                "supporting_observations": len(SUPPORTING),
                "supporting_observation_roster": SUPPORTING,
                "note": (
                    "(1) completed S01/S02/S03-shaped cards in later images are supporting "
                    "observations and are never bound to a pending occurrence by chronology or "
                    "shape; (2) the S04-shaped and S06-shaped cards displayed Skipped are supporting "
                    "observations, not proof of host policy, terminal execution or distinct wait "
                    "counts; (3) the S05-shaped tail with an EXIT=0 line is a SHELL WRAPPER exit, not "
                    "the producer exit, and establishes neither success nor failure of the freshness "
                    "check; (4) the S07-shaped card is pending only in the supplied evidence, so no "
                    "cohort verdict, proof invocation, publication or write is established; (5) no "
                    "screenshot establishes exact request bytes, a governing host decision, or "
                    "owner/grant/publication/terminal identity, and no installed VSIX digest is "
                    "bound; (6) a screenshot elapsed label is NOT a measured approval wait. K and M "
                    "contain unrecovered objectives: no claim is made that a similar shape never "
                    "occurred before."
                ),
            },
        },
        "occurrences": list(predecessor_rows) + appended,
    }

    if json.dumps(successor["occurrences"][:PREDECESSOR_ROWS], sort_keys=False) != json.dumps(
        predecessor_rows, sort_keys=False
    ):
        print("REFUSED: predecessor rows would not be conserved")
        return 1
    if len(successor["occurrences"]) != 85:
        print("REFUSED: successor row count != 85")
        return 1

    out_path = f"{root}/{SUCCESSOR_REL}"
    with open(out_path, "w", encoding="utf-8") as handle:
        json.dump(successor, handle, indent=2, ensure_ascii=False)
        handle.write("\n")
    with open(out_path, "rb") as handle:
        successor_bytes = handle.read()
    successor_digest = hashlib.sha256(successor_bytes).hexdigest()
    print(f"WROTE {SUCCESSOR_REL}")
    print(f"rows=85 predecessor_rows={PREDECESSOR_ROWS} appended=7 per_cohort={json.dumps(per_cohort)}")
    print(f"predecessor_sha256={PREDECESSOR_SHA256}")
    print(f"successor_sha256={successor_digest}")
    print(f"required_subject_ids={len(REQUIRED_SUBJECTS)} supporting_observations={len(SUPPORTING)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
