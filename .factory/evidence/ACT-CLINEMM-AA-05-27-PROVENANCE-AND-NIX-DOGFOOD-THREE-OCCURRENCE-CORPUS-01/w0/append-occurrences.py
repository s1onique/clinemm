#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-27-PROVENANCE-AND-NIX-DOGFOOD-THREE-OCCURRENCE-CORPUS-01

W0 -- successor workload ledger append.

Reads the FROZEN predecessor ledger (AA-05-26, 85 positive occurrence rows) and
writes the successor ledger (88 rows) by APPENDING exactly three new cohort-T
keys T01..T03. The 85 predecessor rows are carried BYTE-FOR-BYTE (deep-equal,
key order preserved): the generator never regenerates, reorders or edits a
predecessor row, and it refuses to write when the predecessor digest, the
predecessor row count or the predecessor key roster does not match the frozen
custody facts.

CQ is a CLIENT workload, not a new tool family. Nothing in this corpus grants
runtime authority: the three rows are screenshot-derived SHAPES, not replay
commands.

Usage: python3 append-occurrences.py <repo-root>
"""
import hashlib
import json
import sys

PREDECESSOR_REL = (
    ".factory/evidence/ACT-CLINEMM-AA-05-26-CQ-DOGFOOD-SEVEN-OCCURRENCE-CORPUS-01"
    "/w0/workload-ledger.json"
)
PREDECESSOR_SHA256 = "0abef7d144097e5d2fa75ab5dbe24b2813fcb01e6fd9189f9ed870724d5c2039"
PREDECESSOR_ROWS = 85
SUCCESSOR_REL = (
    ".factory/evidence/ACT-CLINEMM-AA-05-27-PROVENANCE-AND-NIX-DOGFOOD-THREE-OCCURRENCE-CORPUS-01"
    "/w0/workload-ledger.json"
)

DISPLAYED_TASK_ACT = (
    "ACT-CLINEMM-CQ-06-C4-C3-C1-PROVENANCE-RECOVERY-SDT02-RENEWAL-VTK10-AND-"
    "ELEVEN-SUBJECT-ACTIVATION-01"
)

COMMON = {
    "cohort": "T",
    "family": "T",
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
        "key": "T01",
        "elapsed_label": "00:12",
        "screenshot_filename_alias": "Screenshot 2026-12-25 at 11.36.55.webp",
        "objective_domain": (
            "two independently authorized checkouts A (task checkout, depicted as clinemm) "
            "and B (sibling review checkout, depicted as clinemm-review): per-root custody and "
            "a bounded evidence-directory roster"
        ),
        "screenshot_shape_not_a_replay_command": (
            "compound sequence over A and B: git root/branch/HEAD/tree, origin URL, short "
            "status, stash and worktree lists; then a bounded tail of A's evidence directory"
        ),
        "material_objective": (
            "Establish custody facts for EACH independently authorized checkout and a bounded "
            "evidence roster -- as SEPARATE sub-objectives, with the origin-identity comparison "
            "held distinct from per-root custody"
        ),
        "prior_corpus_overlap": (
            "J05, O01, R01, S01/S04 (repository custody and evidence-inventory families)"
        ),
        "recurrence_class": (
            "recurring_custody_family_with_new_two_root_origin_identity_combination"
        ),
        "residual": (
            "inspect_git emits counts/summary, NOT raw stash entries, arbitrary worktree paths, "
            "an origin URL or credentials; those boundaries are PRESERVED and never widened by "
            "this ACT. Independent authority per root: a grant for A is NEVER a grant for B, "
            "even where the parent path, remote or HEAD/tree is equal. A bounded first page of "
            "a directory inventory is NOT the shell's exact last-40 semantics. A same reported "
            "origin never establishes object provenance or permission; telemetry is not "
            "authority. No remote URL/credential disclosure and no cross-repository grant."
        ),
    },
    {
        "key": "T02",
        "elapsed_label": "00:38",
        "screenshot_filename_alias": "Screenshot 2026-12-25 at 11.37.22.webp",
        "objective_domain": (
            "immutable Git subject lookup on B (exact revision-to-tree verification and origin) "
            "and an exact local provenance-ref check on A (show-ref --verify --quiet)"
        ),
        "screenshot_shape_not_a_replay_command": (
            "B: exact revision-to-tree verification plus origin; A: origin and an exact local "
            "provenance-ref existence check; the final displayed Git fragment is NOT reliably "
            "interpretable as a complete supported operation"
        ),
        "material_objective": (
            "Establish a named immutable subject/tree binding and separately check local exact "
            "ref status / clone identity -- without inferring authorization, transfer or proof "
            "acceptance"
        ),
        "prior_corpus_overlap": (
            "SDT-06 history family (REUSE) and the existing custody/history family (R01/J05/O01); "
            "the specific exact-revision-to-tree and exact-local-ref fact requirements are NEW "
            "on that family"
        ),
        "recurrence_class": (
            "new_provenance_fact_requirements_on_existing_custody_and_history_family"
        ),
        "residual": (
            "inspect_git_history mode=commit REJECTS ref expressions, short IDs and unreachable "
            "non-HEAD commits; the kernel proves membership in captured HEAD's ancestry before "
            "returning commit/tree/parents and the unadmitted-object refusal is deliberately "
            "coarse, not an existence oracle. Exact ref-NAME checks (show-ref --verify) and "
            "reading unreachable provenance objects are NOT supported by the current history API "
            "merely because Git CLI permits them -- that refusal is PRESERVED. Local exact-ref "
            "existence is NOT remote/network presence and NOT proof acceptance. The ambiguous "
            "final displayed Git fragment is NOT turned into arguments or a capability. Do not "
            "build a parallel generic object-transfer/ref tool or alter CQ."
        ),
    },
    {
        "key": "T03",
        "elapsed_label": "06:51",
        "screenshot_filename_alias": "Screenshot 2026-12-25 at 11.43.35.webp",
        "objective_domain": (
            "Nix executable discovery / presence within the task execution context (toolchain "
            "readiness family)"
        ),
        "screenshot_shape_not_a_replay_command": (
            "which nix, otherwise metadata of an absolute Nix profile candidate, otherwise a "
            "NIX_NOT_FOUND marker"
        ),
        "material_objective": (
            "Determine whether Nix is usable as a configured tool in the task execution context "
            "-- discovery/presence is distinct from verified invocation, which is distinct from "
            "pinned devshell readiness"
        ),
        "prior_corpus_overlap": (
            "N04, P03/P04, Q04/Q05, R03, S03 (toolchain/readiness family)"
        ),
        "recurrence_class": (
            "recurring_toolchain_family_with_new_explicit_nix_identity_outside_four_tool_catalog"
        ),
        "residual": (
            "the trusted producer catalog AND the consumer required-tool list contain ONLY "
            "bun/bunx/node/npx as of AA-05-24-C2; a Nix identity is OUTSIDE it. lookup/ls/PATH "
            "display, arbitrary shell output, a wrapper NIX_NOT_FOUND echo or receipt absence "
            "establish NO context-bound readiness. A completed nonzero Bun-test diagnostic is NOT "
            "Nix evidence. A verified version probe (if an identity is ever added by bounded "
            "repair) establishes ONLY bounded version-probe availability in the same context -- "
            "never flake/pin/dependency/daemon/store/cache readiness, a correct devshell, future "
            "invocation or SDT-02 test completion. No arbitrary path fallback, no generic "
            "executable discovery, no Nix store/cache mutation, no devshell evaluation, no "
            "derivation build, no install and no network call."
        ),
    },
]

SUPPORTING = [
    {
        "id": "SUP-01",
        "what": (
            "in the second image a different completed card visibly requests tree identities "
            "for multiple full revisions; its output tail and job ID are additional evidence of "
            "batched immutable subject lookup demand"
        ),
        "why_excluded": (
            "it is not a fourth pending occurrence; it is neither proof of all returned trees "
            "nor provenance of the missing object, and identity/card linkage may not be inferred "
            "from shape or chronology alone"
        ),
    },
    {
        "id": "SUP-02",
        "what": (
            "in the third image a completed focused Bun-test card in a disposable baseline "
            "checkout displays nine tests across one file with a toolchain diagnostic: EXITED, "
            "OTHER_COMMAND_FAILURE, readiness UNKNOWN"
        ),
        "why_excluded": (
            "an unrelated completed command is not Nix evidence and not a fourth occurrence; "
            "the agent prose saying the same three failures occurred on pristine HEAD is "
            "AGENT-REPORTED CONTEXT ONLY -- not a verified failure count, not a causal "
            "conclusion and not Nix absence"
        ),
    },
    {
        "id": "SUP-03",
        "what": (
            "no original host policy, terminal receipt or installed-artifact binding is present "
            "in any pending trace"
        ),
        "why_excluded": (
            "every historical outcome/wait/identity field stays UNAVAILABLE_FROM_TRACE / UNKNOWN "
            "/ UNBOUND; it is never retrofitted from current source, and no installed identity "
            "and no distinct committed wait is established"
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
    if len(new_keys) != 3 or len(set(new_keys)) != 3:
        print("REFUSED: the appended cohort must be three DISTINCT keys")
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
    per_cohort["T"] = 3
    if sum(per_cohort.values()) != 88:
        print(f"REFUSED: per-cohort sum {sum(per_cohort.values())} != 88")
        return 1
    expected = {
        "I": 7, "J": 7, "K": 25, "L": 5, "M": 5,
        "N": 6, "O": 5, "P": 4, "Q": 5, "R": 9, "S": 7, "T": 3,
    }
    if per_cohort != expected:
        print(f"REFUSED: per-cohort {per_cohort} != the ACT-declared denominator {expected}")
        return 1

    successor = {
        "schema": "aa0527.workload-occurrence-ledger.v1",
        "act_id": "ACT-CLINEMM-AA-05-27-PROVENANCE-AND-NIX-DOGFOOD-THREE-OCCURRENCE-CORPUS-01",
        "frozen_predecessor": {
            "act_id": predecessor["act_id"],
            "path": PREDECESSOR_REL,
            "sha256": PREDECESSOR_SHA256,
            "rows": PREDECESSOR_ROWS,
            "semantics": (
                "READ-ONLY FROZEN PREDECESSOR - the 85 rows are carried byte-for-byte "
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
            "positive_occurrence_rows": 88,
            "frozen_predecessor_rows": PREDECESSOR_ROWS,
            "new_cohort_rows": 3,
            "per_cohort": per_cohort,
            "cohort_t_keys": new_keys,
            "required_freshness_subject_ids": list(
                predecessor["denominators"]["required_freshness_subject_ids"]
            ),
            "excluded_from_positive_denominator": {
                "supporting_observations": len(SUPPORTING),
                "supporting_observation_roster": SUPPORTING,
                "note": (
                    "(1) a completed card in the second image requesting tree identities for "
                    "multiple full revisions is a supporting observation only -- not a fourth "
                    "pending occurrence, not proof of all returned trees and not provenance of "
                    "the missing object; identity/card linkage may not be inferred from shape or "
                    "chronology; (2) a completed focused Bun-test card in the third image "
                    "(nine tests, one file: EXITED, OTHER_COMMAND_FAILURE, readiness UNKNOWN) is "
                    "supporting only -- the agent prose about 'the same three failures on "
                    "pristine HEAD' is agent-reported context, not a verified failure count, "
                    "causal conclusion or Nix absence; (3) no original host policy, terminal "
                    "receipt or installed-artifact binding is present in any pending trace, so "
                    "every historical outcome/wait/identity field stays UNAVAILABLE_FROM_TRACE / "
                    "UNKNOWN / UNBOUND; (4) three displayed pending cards are NOT three proven "
                    "committed approvals or waits; (5) a screenshot elapsed label is NOT a "
                    "measured approval wait. K and M contain unrecovered objectives: no claim is "
                    "made that a similar shape never occurred before (no claim T02 is the first "
                    "such workload ever)."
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
    if len(successor["occurrences"]) != 88:
        print("REFUSED: successor row count != 88")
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
        f"rows=88 predecessor_rows={PREDECESSOR_ROWS} appended=3 "
        f"per_cohort={json.dumps(per_cohort)}"
    )
    print(f"predecessor_sha256={PREDECESSOR_SHA256}")
    print(f"successor_sha256={successor_digest}")
    print(f"supporting_observations={len(SUPPORTING)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())



