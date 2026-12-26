#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-32-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-TWO-OCCURRENCE-CORPUS-01

W0 -- successor workload ledger append.

Reads the FROZEN predecessor ledger (AA-05-31, 96 positive occurrence rows) and
writes the successor ledger (98 rows) by APPENDING exactly two new cohort-W keys
W01..W02. The 96 predecessor rows are carried BYTE-FOR-BYTE (deep-equal, key
order preserved): the generator never regenerates, reorders or edits a
predecessor row, and it refuses to write when the predecessor digest, the
predecessor row count or the predecessor key roster does not match the frozen
custody facts.

Cohort W is a SCREENSHOT-DERIVED family of two DISTINCT pending cards. The rows
are SHAPES, not replay commands. Nothing in this corpus grants runtime
authority. The two occurrences belong to DIFFERENT capability families:

  W01 -- execution-environment / dependency-injection class (a request to
         locate an executable is not a request for arbitrary host filesystem
         authority);
  W02 -- exact-output-retention / authorized workspace publication class (a
         request to preserve output is not a read-only command).

They are NOT designed as a shared new subsystem.

Usage: python3 append-occurrences.py <repo-root>
"""
import hashlib
import json
import sys

PREDECESSOR_REL = (
    ".factory/evidence/ACT-CLINEMM-AA-05-31-GENERIC-DEPENDENCY-INSPECTION-AND-EXECUTION-"
    "CONTEXT-SIX-OCCURRENCE-CORPUS-01/w0/workload-ledger.json"
)
PREDECESSOR_SHA256 = "4cb237ff8ce73261481f2bada2d747b77589f0cc90ac0655675e45c84ab6c66d"
PREDECESSOR_ROWS = 96
SUCCESSOR_REL = (
    ".factory/evidence/ACT-CLINEMM-AA-05-32-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-"
    "TWO-OCCURRENCE-CORPUS-01/w0/workload-ledger.json"
)

# Displayed task-scoped ALL is visible in every capture; the shown ACT name
# establishes visible CONTEXT only and is NOT a normative identifier or policy.
SHOWN_ACT_TWL = "ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01"

# The two supplied screenshots are the ORIGINAL evidence. Only a REDACTED SHAPE
# is recorded: the actual attachment bytes are unavailable to this ACT, so the
# digest is UNAVAILABLE (never invented), and no timestamp, request byte or
# authority identity is reconstructed.
COMMON = {
    "cohort": "W",
    "family": "W",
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
        "key": "W01",
        "elapsed_label": "01:41",
        "capture_timestamp_label": "UNAVAILABLE",
        "shown_act": SHOWN_ACT_TWL,
        "screenshot_filename_alias": "UNAVAILABLE_LOCAL_SCREENSHOT_BYTES",
        "screenshot_digest": "UNAVAILABLE",
        "objective_domain": (
            "execution-environment / dependency-injection class: a pending card under "
            "the displayed task ALL requesting a compound external executable-directory "
            "inspection, a shell lookup, a version invocation and a raw PATH display, "
            "following a command-not-found report"
        ),
        "screenshot_shape_not_a_replay_command": (
            "one compound card mixing executable-directory inspection, shell lookup, a "
            "version invocation and a raw PATH display; the capture is a SHAPE, not the "
            "provider request bytes"
        ),
        "material_objective": (
            "Establish a usable configured prerequisite in the ACTUAL execution context; "
            "obtain a trusted context-bound result and a lawful next step without "
            "model-driven probing of the host."
        ),
        "separate_sub_objectives": [
            "establishing a configured prerequisite in the actual execution context (not host filesystem probing)",
            "a trusted context-bound verification result from an authorized fixed check (not a lookup or a raw PATH display)",
            "a lawful next step that does not broaden PATH, enumerate the host, or substitute a different identity",
            "distinction between a dependency-lookup diagnostic and a trusted readiness observation",
        ],
        "prior_corpus_overlap": (
            "Q04/Q05, T03, V04-V06 (toolchain-readiness / execution-context family); "
            "RECURRENCE of the execution-context prerequisite class, not a NEW identity catalog"
        ),
        "recurrence_class": (
            "recurring_execution_context_prerequisite_class_with_dependency_injection_sub_objective"
        ),
        "residual": (
            "A command-not-found report and a raw PATH display are NOT trusted readiness; a "
            "shell lookup is NOT an observation. Neither the displayed pending card nor the "
            "earlier completed cards establish a committed approval, an execution, a wait "
            "duration, an installed build, a policy cause beyond the displayed error, or "
            "friction reduction. The model's PATH diagnosis is an inference, not a verified "
            "host fact; no exit code is inferred. No home/system directory search, no PATH "
            "dump or mutation, no suffix/profile/path guessing, no arbitrary shell retry, no "
            "privileged environment escape, no different tool identity substitution. "
            "PRODUCTION_DELTA=NONE: locating an executable is not arbitrary host filesystem "
            "authority, and this ACT performs no production repair."
        ),
    },

    {
        "key": "W02",
        "elapsed_label": "06:45",
        "capture_timestamp_label": "UNAVAILABLE",
        "shown_act": SHOWN_ACT_TWL,
        "screenshot_filename_alias": "UNAVAILABLE_LOCAL_SCREENSHOT_BYTES",
        "screenshot_digest": "UNAVAILABLE",
        "objective_domain": (
            "exact-output-retention / authorized workspace publication class: a pending card "
            "under the displayed task ALL in which a single command redirects source-change "
            "output into a task evidence patch under the repository; an earlier compound "
            "version included a line-count command and was rejected by policy"
        ),
        "screenshot_shape_not_a_replay_command": (
            "a single redirect-shaped card writing source-change output to a task-owned "
            "patch path; the capture is a SHAPE, not the provider request bytes"
        ),
        "material_objective": (
            "Preserve exact bounded producer output into an independently authorized, "
            "task-owned workspace artifact for subsequent controlled baseline/ablation work; "
            "independently verify its identity/completeness."
        ),
        "separate_sub_objectives": [
            "exact bounded producer output retention (complete bytes, not a count, summary or digest only)",
            "an independently authorized, task-owned workspace destination (project-owned, NOT host session evidence)",
            "independent readback / identity / completeness verification of the retained artifact",
            "distinction between a read-only observation and a write-producing redirect (which is NOT entitled to read-only admission)",
        ],
        "prior_corpus_overlap": (
            "AA-05-26 command retention / execution family; U01/U02 publication distinctions; "
            "the destination here is PROJECT-OWNED, NOT host session evidence"
        ),
        "recurrence_class": (
            "recurring_output_retention_family_with_authorized_workspace_publication_sub_objective"
        ),
        "residual": (
            "A command with a redirect is NOT equivalent to a read and is NOT entitled to "
            "read-only admission; a rejected compound (output export plus line count) shows "
            "that policy could not auto-approve the composed request and nothing was executed. "
            "A change summary (files changed / insertions / deletions) is NOT the diff content, "
            "NOT an immutable artifact, NOT a successful export and NOT authority to revert "
            "anything. Neither the pending card nor the rejected card establishes a committed "
            "approval, an execution, a wait duration, an installed build, a policy cause beyond "
            "the displayed error, or friction reduction. Output of one command is NOT a complete "
            "working-tree snapshot and NOT permission to revert. PRODUCTION_DELTA=NONE: this ACT "
            "performs no production repair and activates no session-evidence publisher."
        ),
    },
]

SUPPORTING = [
    {
        "id": "W-SUP-01",
        "what": (
            "an earlier COMPLETED test-launch card displays outcome=EXITED, "
            "reported=REPORTED_COMMAND_NOT_FOUND, readiness=UNKNOWN"
        ),
        "why_excluded": (
            "recorded as displayed support ONLY -- no exit code is inferred; the model's PATH "
            "diagnosis is an INFERENCE, not a verified host fact; a command result is NOT a "
            "trusted observation unless the incumbent provenance contract admits it"
        ),
    },
    {
        "id": "W-SUP-02",
        "what": (
            "an earlier COMPLETED compound source-diff export plus line-count card displays "
            "Rejected with an error stating that policy could not auto-approve the composed "
            "request and that nothing was executed"
        ),
        "why_excluded": (
            "SUPPORT for W02's same material objective only -- NOT another pending occurrence "
            "and NOT proof of a later approval; the displayed error does not establish the "
            "exact failing predicate or native sandbox policy"
        ),
    },
    {
        "id": "W-SUP-03",
        "what": (
            "an earlier COMPLETED output reports a change summary (7 files changed, 247 "
            "insertions, 9 deletions)"
        ),
        "why_excluded": (
            "a SUMMARY is NOT the diff content, NOT an immutable artifact, NOT a successful "
            "export and NOT authority to revert anything; counts do not establish content"
        ),
    },
]

COHORT_TARGET = 98
NEW_COUNT = 2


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
    if "excluded_from_positive_denominator" not in predecessor["denominators"]:
        print("REFUSED: predecessor excluded-support structure is absent")
        return 1
    if "required_freshness_subject_ids" not in predecessor["denominators"]:
        print("REFUSED: predecessor required-freshness roster is absent")
        return 1

    new_keys = [row["key"] for row in ROWS]
    if len(new_keys) != NEW_COUNT or len(set(new_keys)) != NEW_COUNT:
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
        merged["capture_timestamp_label"] = row["capture_timestamp_label"]
        merged["shown_act"] = row["shown_act"]
        merged["displayed_context_act"] = row["shown_act"]
        merged["screenshot_title_label"] = row["elapsed_label"]
        merged["screenshot_filename_alias"] = row["screenshot_filename_alias"]
        merged["screenshot_digest"] = row["screenshot_digest"]
        merged["objective_domain"] = row["objective_domain"]
        merged["screenshot_shape_not_a_replay_command"] = row[
            "screenshot_shape_not_a_replay_command"
        ]
        merged["material_objective"] = row["material_objective"]
        merged["separate_sub_objectives"] = row["separate_sub_objectives"]
        merged["prior_corpus_overlap"] = row["prior_corpus_overlap"]
        merged["recurrence_class"] = row["recurrence_class"]
        merged["residual"] = row["residual"]
        appended.append(merged)

    per_cohort = dict(declared)
    per_cohort["W"] = NEW_COUNT
    if sum(per_cohort.values()) != COHORT_TARGET:
        print(f"REFUSED: per-cohort sum {sum(per_cohort.values())} != {COHORT_TARGET}")
        return 1
    expected = {
        "I": 7, "J": 7, "K": 25, "L": 5, "M": 5,
        "N": 6, "O": 5, "P": 4, "Q": 5, "R": 9, "S": 7, "T": 3, "U": 2, "V": 6, "W": 2,
    }
    if per_cohort != expected:
        print(f"REFUSED: per-cohort {per_cohort} != the ACT-declared denominator {expected}")
        return 1


    # Preserve the PRECEDING excluded-support denominator metadata untouched (its
    # historical meaning is conserved), and add the NEW W support roster SEPARATELY.
    preceding_excluded = json.loads(
        json.dumps(predecessor["denominators"]["excluded_from_positive_denominator"])
    )
    successor = {
        "schema": "aa0531.workload-occurrence-ledger.v1",
        "act_id": (
            "ACT-CLINEMM-AA-05-32-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-"
            "TWO-OCCURRENCE-CORPUS-01"
        ),
        "frozen_predecessor": {
            "act_id": predecessor["act_id"],
            "path": PREDECESSOR_REL,
            "sha256": PREDECESSOR_SHA256,
            "rows": PREDECESSOR_ROWS,
            "semantics": (
                "READ-ONLY FROZEN PREDECESSOR - the 96 rows are carried byte-for-byte "
                "(JSON deep-equal, key/field order preserved), not regenerated, not modified, "
                "not re-run; existing occurrence outcomes do not change"
            ),
        },
        "custody_digests": {
            "frozen_predecessor_ledger": {
                "path": PREDECESSOR_REL,
                "sha256": PREDECESSOR_SHA256,
            },
            "aa0531_frozen_ledger": {
                "path": (
                    ".factory/evidence/ACT-CLINEMM-AA-05-31-GENERIC-DEPENDENCY-INSPECTION-AND-"
                    "EXECUTION-CONTEXT-SIX-OCCURRENCE-CORPUS-01/w0/workload-ledger.json"
                ),
                "sha256": PREDECESSOR_SHA256,
            },
            "aa0529_frozen_ledger": dict(
                predecessor["custody_digests"]["frozen_predecessor_ledger"]
            ),
            "aa0527_frozen_ledger": dict(predecessor["custody_digests"]["aa0527_frozen_ledger"]),
            "aa0523_frozen_ledger": dict(predecessor["custody_digests"]["aa0523_frozen_ledger"]),
            "aa0522_frozen_ledger": dict(predecessor["custody_digests"]["aa0522_frozen_ledger"]),
            "aa0519_frozen_ledger": dict(predecessor["custody_digests"]["aa0519_frozen_ledger"]),
        },
        "denominators": {
            "positive_occurrence_rows": COHORT_TARGET,
            "frozen_predecessor_rows": PREDECESSOR_ROWS,
            "new_cohort_rows": NEW_COUNT,
            "per_cohort": per_cohort,
            "cohort_w_keys": new_keys,
            "required_freshness_subject_ids": list(
                predecessor["denominators"]["required_freshness_subject_ids"]
            ),
            "excluded_from_positive_denominator": {
                "preceding_roster_preserved": preceding_excluded,
                "w_supporting_observation_count": len(SUPPORTING),
                "w_supporting_observation_roster": SUPPORTING,
                "note": (
                    "(1) the AA-05-31 excluded-support roster above is carried UNCHANGED; "
                    "(2) the three AA-05-32 supporting observations (W-SUP-01..03) are "
                    "supporting only and never increment the positive count; W-SUP-01 is a "
                    "completed test-launch card (EXITED / REPORTED_COMMAND_NOT_FOUND / "
                    "readiness UNKNOWN -- no exit code inferred, the PATH diagnosis is an "
                    "inference); W-SUP-02 is a REJECTED compound source-diff plus line-count "
                    "card (policy could not auto-approve the composed request and nothing was "
                    "executed -- support for W02's same objective, not another pending "
                    "occurrence, not proof of a later approval); W-SUP-03 is a change SUMMARY "
                    "(7 files, 247 insertions, 9 deletions -- a summary is not the diff "
                    "content, not an immutable artifact, not a successful export and not "
                    "authority to revert); (3) TWO screenshots are TWO new pending cards, NOT "
                    "two proven approvals, waits, runtime permission decisions or response "
                    "bytes; counts of displayed cards do NOT establish distinct committed "
                    "waits or exact request identity; (4) historical unknowns stay "
                    "SCREENSHOT_DERIVED_SHAPE / UNAVAILABLE_FROM_TRACE / UNKNOWN / UNBOUND / "
                    "NOT_RECONSTRUCTED and are never promoted; screenshot_digest=UNAVAILABLE "
                    "(actual attachment bytes unavailable; no timestamp, request byte or "
                    "authority identity invented); (5) W01 (execution-environment / "
                    "dependency-injection) and W02 (exact-output-retention / authorized "
                    "workspace publication) are DIFFERENT capability families related by "
                    "execution context and evidence need -- they are NOT designed as a shared "
                    "new subsystem; (6) no universal claim is made that similar requests never "
                    "appeared in earlier unrecovered material; similarity to prior workload "
                    "objectives is not occurrence identity; (7) AA-05-30 and AA-05-31 are "
                    "distinct ACTs and do not append, reset or replace this denominator, and "
                    "AA-05-29's PARKED host publisher is neither activated nor extended."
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
    if len(successor["occurrences"]) != COHORT_TARGET:
        print(f"REFUSED: successor row count != {COHORT_TARGET}")
        return 1
    successor_keys = [row["key"] for row in successor["occurrences"]]
    if len(set(successor_keys)) != COHORT_TARGET:
        print("REFUSED: successor key roster is not 98 unique keys")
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
        f"rows={COHORT_TARGET} predecessor_rows={PREDECESSOR_ROWS} appended={NEW_COUNT} "
        f"per_cohort={json.dumps(per_cohort)}"
    )
    print(f"predecessor_sha256={PREDECESSOR_SHA256}")
    print(f"successor_sha256={successor_digest}")
    print(f"w_supporting_observations={len(SUPPORTING)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

