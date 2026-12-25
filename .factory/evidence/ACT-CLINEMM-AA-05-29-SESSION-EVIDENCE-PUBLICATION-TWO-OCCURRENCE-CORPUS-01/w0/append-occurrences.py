#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-29-SESSION-EVIDENCE-PUBLICATION-TWO-OCCURRENCE-CORPUS-01

W0 -- successor workload ledger append.

Reads the FROZEN predecessor ledger (AA-05-27, 88 positive occurrence rows) and
writes the successor ledger (90 rows) by APPENDING exactly two new cohort-U keys
U01 and U02. The 88 predecessor rows are carried BYTE-FOR-BYTE (deep-equal, key
order preserved): the generator never regenerates, reorders or edits a
predecessor row, and it refuses to write when the predecessor digest, the
predecessor row count or the predecessor key roster does not match the frozen
custody facts.

Cohort U is a SCREENSHOT-DERIVED evidence-production family (repository identity
publication to a host session-owned evidence directory and to the workspace). The
two rows are SHAPES, not replay commands. Nothing in this corpus grants runtime
authority.

Usage: python3 append-occurrences.py <repo-root>
"""
import hashlib
import json
import sys

PREDECESSOR_REL = (
    ".factory/evidence/ACT-CLINEMM-AA-05-27-PROVENANCE-AND-NIX-DOGFOOD-THREE-OCCURRENCE-CORPUS-01"
    "/w0/workload-ledger.json"
)
PREDECESSOR_SHA256 = "d25bb006d7d3b57dfcac7b5be433631a9ddf18a8002389ae1de81302608107ce"
PREDECESSOR_ROWS = 88
SUCCESSOR_REL = (
    ".factory/evidence/ACT-CLINEMM-AA-05-29-SESSION-EVIDENCE-PUBLICATION-TWO-OCCURRENCE-CORPUS-01"
    "/w0/workload-ledger.json"
)

DISPLAYED_TASK_ACT = "ACT-QWEN-IQ3S-KEYCLOAK-ROUND-C-01"

COMMON = {
    "cohort": "U",
    "family": "U",
    "displayed_context_act": DISPLAYED_TASK_ACT,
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
    "historical_causal_verdict": "NOT_RECONSTRUCTED",
}

ROWS = [
    {
        "key": "U01",
        "elapsed_label": "05:03",
        "screenshot_filename_alias": "Screenshot 2026-12-25 at 12.38.56.webp",
        "objective_domain": (
            "repository identity and cleanliness snapshot PLUS task-bound evidence "
            "publication to the host session-owned evidence directory E (depicted outside "
            "the authorized workspace A)"
        ),
        "screenshot_shape_not_a_replay_command": (
            "compound Git HEAD lookup, claimed branch optimize-ftls, repeated HEAD, "
            "porcelain short-status line count and a hardcoded clean assertion; redirected "
            "and appended as E/repo-identity.txt"
        ),
        "material_objective": (
            "Establish repository identity and a cleanliness snapshot AND publish the result "
            "as durable task-bound evidence. Custody facts overlap incumbent Git tools; "
            "external evidence mutation is a DISTINCT authority question. The exact porcelain "
            "line count and the literal text are separate from typed custody facts."
        ),
        "prior_corpus_overlap": (
            "J05, O01, T01/T02 (repository custody family); evidence-publication is a NEW "
            "sub-objective on that family"
        ),
        "recurrence_class": (
            "recurring_custody_family_with_new_task_bound_evidence_publication_sub_objective"
        ),
        "residual": (
            "inspect_git returns authorized root HEAD/tree/branch and porcelain summary "
            "BOOLEANS (dirty/staged/unstaged/untracked) plus stash/worktree COUNTS -- NOT a raw "
            "porcelain line count and NOT shell text; it can supply truthful clean/dirty facts "
            "without creating a file. A successful write to E is a MUTATION objective that needs "
            "its own live owner/resource/task authority: the session evidence location is an "
            "OBSERVATION root (evidenceLocations), never a mutation grant, and no arbitrary "
            "path/overwrite or receipt-forgery may be inferred. The exact porcelain count and "
            "literal text are OPEN product objectives; a host-verified receipt is not minted by "
            "a semantic attestation or by mere file existence. No shell auto-approval change, no "
            "editor bypass, no data-directory carveout and no new grant."
        ),
    },
    {
        "key": "U02",
        "elapsed_label": "05:43",
        "screenshot_filename_alias": "Screenshot 2026-12-25 at 12.39.36.webp",
        "objective_domain": (
            "establish whether the authorized workspace A accepts a repository-identity probe "
            "artifact and whether the artifact is visible (a NEW workspace write request, not "
            "merely inspection); a prior clean baseline may be invalidated"
        ),
        "screenshot_shape_not_a_replay_command": (
            "compound printf using branch/HEAD lookups and the previously claimed clean state, "
            "redirected to A/.repo-identity-probe.txt; then an exit echo and a metadata listing"
        ),
        "material_objective": (
            "Establish whether a workspace observation root accepts an artifact and whether it "
            "is visible. This is a NEW write request, not merely inspection. A successful write "
            "may invalidate a clean baseline; a prior refusal is NOT authorization for alternate "
            "routing."
        ),
        "prior_corpus_overlap": (
            "J05, O01, T01/T02 (repository custody family); a workspace-mutation probe is a NEW "
            "sub-objective on that family"
        ),
        "recurrence_class": (
            "recurring_custody_family_with_new_workspace_mutation_probe_sub_objective"
        ),
        "residual": (
            "A pre-write clean observation is a historical fact, NOT current clean evidence after "
            "an intervening mutation; an explicitly permitted fixture write of a previously "
            "absent unignored workspace file makes the workspace dirty (verify with real status). "
            "A refused/uncertain workspace mutation cannot be retried under read/observation "
            "authority, and a prior refusal does NOT authorize an alternate destination. No "
            "native read-only task enforcement is claimed from task prose "
            "(READ_ONLY_ENFORCEMENT_UNAVAILABLE is recorded separately). ALL, feature activation, "
            "readiness and prior observation confer no mutation or host-verification authority."
        ),
    },
]

SUPPORTING = [
    {
        "id": "U-SUP-01",
        "what": (
            "the first screenshot shows a COMPLETED Git status line-count / short-status card "
            "with displayed output 0"
        ),
        "why_excluded": (
            "this supports a prior apparent clean state ONLY -- not the current state at "
            "publication and not an exact independently bound Git fact receipt; earlier clipped "
            "history output is context only and is not a third occurrence"
        ),
    },
    {
        "id": "U-SUP-02",
        "what": (
            "the second screenshot shows a COMPLETED command card of the U01 request shape with "
            "zsh operation-not-permitted text targeting the evidence file, and a diagnostic "
            "outcome EXITED, reported OTHER_COMMAND_FAILURE, readiness UNKNOWN"
        ),
        "why_excluded": (
            "recorded as displayed failure/support, NOT a second pending occurrence and NOT an "
            "independently correlated original terminal/approval decision; native sandbox policy "
            "and the exact failing authorization predicate are NOT inferred from the error string "
            "alone"
        ),
    },
    {
        "id": "U-SUP-03",
        "what": (
            "model prose attributes the refusal to the sandbox and proposes a workspace fallback"
        ),
        "why_excluded": (
            "AGENT_REPORTED_CONTEXT ONLY; no U02 completion, write, cleanliness-after-write, "
            "artifact publication or unique approval wait is observed"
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
    if len(new_keys) != 2 or len(set(new_keys)) != 2:
        print("REFUSED: the appended cohort must be two DISTINCT keys")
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
        merged["residual"] = row["residual"]
        appended.append(merged)

    per_cohort = dict(declared)
    per_cohort["U"] = 2
    if sum(per_cohort.values()) != 90:
        print(f"REFUSED: per-cohort sum {sum(per_cohort.values())} != 90")
        return 1
    expected = {
        "I": 7, "J": 7, "K": 25, "L": 5, "M": 5,
        "N": 6, "O": 5, "P": 4, "Q": 5, "R": 9, "S": 7, "T": 3, "U": 2,
    }
    if per_cohort != expected:
        print(f"REFUSED: per-cohort {per_cohort} != the ACT-declared denominator {expected}")
        return 1

    # Preserve the PRECEDING excluded-support denominator metadata untouched (its
    # historical meaning is conserved), and add the NEW U support roster SEPARATELY.
    preceding_excluded = json.loads(
        json.dumps(predecessor["denominators"]["excluded_from_positive_denominator"])
    )
    successor = {
        "schema": "aa0529.workload-occurrence-ledger.v1",
        "act_id": "ACT-CLINEMM-AA-05-29-SESSION-EVIDENCE-PUBLICATION-TWO-OCCURRENCE-CORPUS-01",
        "frozen_predecessor": {
            "act_id": predecessor["act_id"],
            "path": PREDECESSOR_REL,
            "sha256": PREDECESSOR_SHA256,
            "rows": PREDECESSOR_ROWS,
            "semantics": (
                "READ-ONLY FROZEN PREDECESSOR - the 88 rows are carried byte-for-byte "
                "(JSON deep-equal, key/field order preserved), not regenerated, not modified, "
                "not re-run; existing occurrence outcomes do not change"
            ),
        },
        "custody_digests": {
            "frozen_predecessor_ledger": {"path": PREDECESSOR_REL, "sha256": PREDECESSOR_SHA256},
            "aa0523_frozen_ledger": dict(predecessor["custody_digests"]["aa0523_frozen_ledger"]),
            "aa0522_frozen_ledger": dict(predecessor["custody_digests"]["aa0522_frozen_ledger"]),
            "aa0519_frozen_ledger": dict(predecessor["custody_digests"]["aa0519_frozen_ledger"]),
        },
        "denominators": {
            "positive_occurrence_rows": 90,
            "frozen_predecessor_rows": PREDECESSOR_ROWS,
            "new_cohort_rows": 2,
            "per_cohort": per_cohort,
            "cohort_u_keys": new_keys,
            "required_freshness_subject_ids": list(
                predecessor["denominators"]["required_freshness_subject_ids"]
            ),
            "excluded_from_positive_denominator": {
                "preceding_roster_preserved": preceding_excluded,
                "u_supporting_observation_count": len(SUPPORTING),
                "u_supporting_observation_roster": SUPPORTING,
                "note": (
                    "(1) the AA-05-27 excluded-support roster above is carried UNCHANGED; "
                    "(2) the three AA-05-29 supporting observations (U-SUP-01/02/03) are "
                    "supporting only and never increment the positive count; U-SUP-01 supports "
                    "a PRIOR apparent clean state (not current clean, not an exact Git fact "
                    "receipt); U-SUP-02 is a displayed failure/OTHER_COMMAND_FAILURE (not a "
                    "pending occurrence, not a correlated original terminal decision, and the "
                    "error string alone does not establish native sandbox policy or the exact "
                    "failing predicate); U-SUP-03 is AGENT_REPORTED_CONTEXT only; "
                    "(3) TWO screenshots are TWO new pending cards, NOT two proven approvals or "
                    "two measured waits; (4) historical unknowns stay UNAVAILABLE_FROM_TRACE / "
                    "UNKNOWN / UNBOUND and are never promoted; (5) U01/U02 add a separate "
                    "evidence-production family to the existing Git inspection family -- no "
                    "universal claim is made that similar requests never appeared in earlier "
                    "unrecovered material."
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
    if len(successor["occurrences"]) != 90:
        print("REFUSED: successor row count != 90")
        return 1

    out_path = f"{root}/{SUCCESSOR_REL}"
    with open(out_path, "w", encoding="utf-8") as handle:
        json.dump(successor, handle, indent=2, ensure_ascii=False)
        handle.write("\n")
    with open(out_path, "rb") as handle:
        successor_bytes = handle.read()
    successor_digest = hashlib.sha256(successor_bytes).hexdigest()
    print(f"WROTE {SUCCESSOR_REL}")
    print(
        f"rows=90 predecessor_rows={PREDECESSOR_ROWS} appended=2 "
        f"per_cohort={json.dumps(per_cohort)}"
    )
    print(f"predecessor_sha256={PREDECESSOR_SHA256}")
    print(f"successor_sha256={successor_digest}")
    print(f"u_supporting_observations={len(SUPPORTING)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
