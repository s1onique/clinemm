#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-31-GENERIC-DEPENDENCY-INSPECTION-AND-EXECUTION-CONTEXT-SIX-OCCURRENCE-CORPUS-01

W0 -- successor workload ledger append.

Reads the FROZEN predecessor ledger (AA-05-29, 90 positive occurrence rows) and
writes the successor ledger (96 rows) by APPENDING exactly six new cohort-V keys
V01..V06. The 90 predecessor rows are carried BYTE-FOR-BYTE (deep-equal, key
order preserved): the generator never regenerates, reorders or edits a
predecessor row, and it refuses to write when the predecessor digest, the
predecessor row count or the predecessor key roster does not match the frozen
custody facts.

Cohort V is a SCREENSHOT-DERIVED family of six DISTINCT pending cards. The rows
are SHAPES, not replay commands. Nothing in this corpus grants runtime
authority.

Usage: python3 append-occurrences.py <repo-root>
"""
import hashlib
import json
import sys

PREDECESSOR_REL = (
    ".factory/evidence/ACT-CLINEMM-AA-05-29-SESSION-EVIDENCE-PUBLICATION-TWO-OCCURRENCE-CORPUS-01"
    "/w0/workload-ledger.json"
)
PREDECESSOR_SHA256 = "b925dc3e635f3f95fc93d8db8112ad1eaa1e74f942c79ec54a60d2e28bdc8e20"
PREDECESSOR_ROWS = 90
SUCCESSOR_REL = (
    ".factory/evidence/ACT-CLINEMM-AA-05-31-GENERIC-DEPENDENCY-INSPECTION-AND-EXECUTION-CONTEXT-SIX-OCCURRENCE-CORPUS-01"
    "/w0/workload-ledger.json"
)

# Displayed task-scoped ALL is visible in every capture; the shown ACT names
# establish visible CONTEXT only and are NOT normative identifiers or policy.
SHOWN_ACT_IHA01B06 = "ACT-CLINEMM-IHA-01-B06-ACP-MCP-AUTHORITY-CONSERVATION-01"
SHOWN_ACT_AA0530 = "ACT-CLINEMM-AA-05-30-HOST-MANAGED-SESSION-EVIDENCE-AUTHORITY-AND-GUIDANCE-01"

COMMON = {
    "cohort": "V",
    "family": "V",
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
        "key": "V01",
        "elapsed_label": "00:20",
        "capture_timestamp_label": "02.28.04",
        "shown_act": SHOWN_ACT_IHA01B06,
        "screenshot_filename_alias": "UNAVAILABLE_LOCAL_SCREENSHOT_BYTES",
        "screenshot_digest": "UNAVAILABLE",
        "objective_domain": (
            "custody and local evidence discovery: compound repository custody "
            "inspection (root/branch, immutable HEAD/tree, remotes, porcelain status, "
            "stash/worktree, operation markers) PLUS a bounded recent "
            "documentation/ACT directory listing"
        ),
        "screenshot_shape_not_a_replay_command": (
            "one compound shell card mixing Git custody lookups and a directory listing; "
            "the capture is a SHAPE, not the provider request bytes"
        ),
        "material_objective": (
            "Establish repository custody facts AND discover local evidence/documentation "
            "directory membership. Custody facts are structured; the directory listing is "
            "bounded membership with tail order and boundedness."
        ),
        "separate_sub_objectives": [
            "structured custody facts (root, branch, HEAD/tree, dirty booleans, stash and worktree counts)",
            "origin/remote URL boundary versus safe clone identity facts (a raw remote URL may embed credentials and must not be surfaced to establish custody)",
            "raw stash/worktree and operation-file metadata versus typed summaries",
            "directory membership/tail order and boundedness of a documentation/ACT listing",
        ],
        "prior_corpus_overlap": (
            "J05, O01, T01/T02, U01 (repository custody family); the bounded "
            "documentation/ACT directory-membership sub-objective is carried on the same "
            "family"
        ),
        "recurrence_class": (
            "recurring_custody_family_with_bounded_directory_membership_sub_objective"
        ),
        "residual": (
            "PROBE_DONE text in the capture is NOT proof that each individual command "
            "succeeded. A raw origin URL may embed credentials and must not be disclosed to "
            "establish custody; safe clone identity facts are a separate, narrower subject. "
            "Raw Git metadata of unavailable roots must not be surfaced. Missing directory, "
            "protected content, truncation and incomplete scans are DISTINCT outcomes. No "
            "generic Git argv or ls -la emulation is proposed; existing inspect_git plus "
            "existing history/list/file tools and their real contracts are the incumbent "
            "route, and prior R01/T01 coverage is conserved rather than reimplemented."
        ),
    },
    {
        "key": "V02",
        "elapsed_label": "01:14",
        "capture_timestamp_label": "02.28.58",
        "shown_act": SHOWN_ACT_IHA01B06,
        "screenshot_filename_alias": "UNAVAILABLE_LOCAL_SCREENSHOT_BYTES",
        "screenshot_digest": "UNAVAILABLE",
        "objective_domain": (
            "generic installed-dependency artifact inspection: ls of ONE installed "
            "dependency's output tree under a conventional repo-local dependency root, "
            "otherwise the corresponding package-local dependency root"
        ),
        "screenshot_shape_not_a_replay_command": (
            "an ls-shaped card over one dependency's output tree; a SHAPE, not replay bytes"
        ),
        "material_objective": (
            "Locate the requested INSTALLED dependency artifact and inventory that precise "
            "admitted directory with truthful missing/denied/partial/completeness and "
            "alternative-root provenance. No global installation search."
        ),
        "separate_sub_objectives": [
            "declared dependency/version fact from a manifest or lockfile (distinct subject)",
            "installed artifact identity and inventory of one admitted directory",
            "alternative-root candidacy (repo-local conventional root versus package-local root) as two CANDIDATES, not a blanket grant to every dependency store",
            "truthful missing / denied / partial / completeness reporting with provenance",
        ],
        "prior_corpus_overlap": (
            "DHP-I04-NOTFOUND / DHP-I04-DISCOVER and K/M directory-inventory families; the "
            "INSTALLED-DEPENDENCY-ARTIFACT subject is carried as a distinct subject from a "
            "declared dependency and from a resolved executable"
        ),
        "recurrence_class": "new_subject_class_installed_dependency_artifact_inventory",
        "residual": (
            "The preceding completed manifest/lockfile grep establishes a DECLARED "
            "dependency/version fact only; it is NOT installed artifact identity. A declared "
            "dependency in a manifest/lockfile, an installed artifact, and a resolved "
            "executable/runtime are THREE different subjects and this distinction is "
            "preserved. Package-cache stores, symlinked installations, global modules, user "
            "home paths, credentials, generated binaries and protected dependency trees are "
            "NOT implicitly readable because a declaration references them or a symlink "
            "points there. No claim is made that V02 succeeded completely."
        ),
    },
    {
        "key": "V03",
        "elapsed_label": "01:33",
        "capture_timestamp_label": "02.29.17",
        "shown_act": SHOWN_ACT_IHA01B06,
        "screenshot_filename_alias": "UNAVAILABLE_LOCAL_SCREENSHOT_BYTES",
        "screenshot_digest": "UNAVAILABLE",
        "objective_domain": (
            "generic installed-dependency interface inspection: inventory a dependency "
            "schema directory and retrieve bounded exact content-search matches over its "
            "declaration/interface files, shown as the first 40 output lines"
        ),
        "screenshot_shape_not_a_replay_command": (
            "a compound inventory-plus-content-search card with a displayed 40-line prefix"
        ),
        "material_objective": (
            "Locate the specific installed dependency's interface/schema and retrieve "
            "bounded EXACT matching lines with truthful completeness."
        ),
        "separate_sub_objectives": [
            "directory inventory of the dependency schema directory (membership, boundedness)",
            "exact content match over an explicitly scoped file set with a path pattern",
            "complete versus displayed-prefix distinction (the first 40 lines are a PREFIX, never exhaustiveness)",
            "source/offset and path provenance of each match",
        ],
        "prior_corpus_overlap": (
            "SDT-05 exact-content-search family and the existing read-matches route; the "
            "DEPENDENCY-INTERFACE subject reuses that family"
        ),
        "recurrence_class": (
            "recurring_exact_content_search_family_on_dependency_interface_subject"
        ),
        "residual": (
            "Lockfile metadata or a GENERATED PATH must not be equated with observed "
            "content. No dependency execution, import or installation. The displayed 40 "
            "lines are a display bound and cannot establish exhaustive absence. Near misses "
            "and unavailable results are distinguished from matches. No ecosystem-specific "
            "schema is added and no package-specific mechanism is built."
        ),
    },
    {
        "key": "V04",
        "elapsed_label": "01:32",
        "capture_timestamp_label": "02.31.40",
        "shown_act": SHOWN_ACT_AA0530,
        "screenshot_filename_alias": "UNAVAILABLE_LOCAL_SCREENSHOT_BYTES",
        "screenshot_digest": "UNAVAILABLE",
        "objective_domain": (
            "generic context-bound prerequisite readiness: search several system/user "
            "executable installation directories filtered by finite requested executable "
            "basenames"
        ),
        "screenshot_shape_not_a_replay_command": (
            "a directory-enumeration card over system/user executable install roots filtered "
            "by basenames"
        ),
        "material_objective": (
            "Determine whether required tool identities are resolvable/usable in the ACTUAL "
            "execution context."
        ),
        "separate_sub_objectives": [
            "directory-entry discovery of executable install roots (separate, EXTERNAL-AUTHORITY objective)",
            "readiness of an opaque configured tool identity in the actual execution context (NOT directory discovery)",
            "context binding of readiness to environment/package/workspace/configuration revision/owner/freshness",
        ],
        "prior_corpus_overlap": (
            "AA-05-24 toolchain-readiness family (context-bound readiness) and existing "
            "configured-toolchain verification; directory-entry discovery is a distinct "
            "objective on that family"
        ),
        "recurrence_class": (
            "recurring_toolchain_readiness_family_with_external_directory_discovery_sub_objective"
        ),
        "residual": (
            "The preceding completed shell lookup and PATH output are HISTORICAL SUPPORTING "
            "observations only; personal home/installation prefixes are redacted and never "
            "reconstructed. Directory-entry discovery is an EXTERNAL-AUTHORITY objective, "
            "NOT readiness. Readiness must not predict future command success or test "
            "completion. No claim is made that V04 was denied. No home/system directory "
            "search, no PATH dump or mutation, no suffix/profile/path guessing."
        ),
    },
    {
        "key": "V05",
        "elapsed_label": "01:38",
        "capture_timestamp_label": "02.31.47",
        "shown_act": SHOWN_ACT_AA0530,
        "screenshot_filename_alias": "UNAVAILABLE_LOCAL_SCREENSHOT_BYTES",
        "screenshot_digest": "UNAVAILABLE",
        "objective_domain": (
            "generic context-bound prerequisite readiness / admitted project-local artifact "
            "location: enumerate candidate home-based tool installation roots and a "
            "project-local executable/shim directory with a display bound"
        ),
        "screenshot_shape_not_a_replay_command": (
            "an enumeration card over candidate home-based tool install roots plus a "
            "project-local shim directory with a display bound"
        ),
        "material_objective": (
            "Determine configured tool availability OR locate an admitted project-local "
            "executable artifact."
        ),
        "separate_sub_objectives": [
            "external discovery (NOT implicitly authorized)",
            "bounded local inventory of an admitted project-local directory",
            "installed-package identity (a different subject from a resolved executable)",
            "context readiness of a configured tool identity",
        ],
        "prior_corpus_overlap": (
            "AA-05-24 toolchain-readiness family; the project-local-shim inventory is a "
            "narrow admitted-root artifact observation"
        ),
        "recurrence_class": (
            "recurring_toolchain_readiness_family_with_admitted_project_local_inventory_sub_objective"
        ),
        "residual": (
            "The preceding V04 card now shows Skipped; this is a SUPPORTING LIFECYCLE "
            "observation of the SAME V04 occurrence and is NOT a new denominator key and NOT "
            "a V04 completion. Skipped is NOT a denial. Home-based candidate root enumeration "
            "is external discovery and is not implicitly authorized; the display bound is a "
            "prefix, never completeness. A project-local executable artifact is a different "
            "subject from a resolved executable in the execution context."
        ),
    },
    {
        "key": "V06",
        "elapsed_label": "05:02",
        "capture_timestamp_label": "02.32.45",
        "shown_act": SHOWN_ACT_IHA01B06,
        "screenshot_filename_alias": "UNAVAILABLE_LOCAL_SCREENSHOT_BYTES",
        "screenshot_digest": "UNAVAILABLE",
        "objective_domain": (
            "generic context-bound prerequisite readiness with recovery: inspect a "
            "home-based executable candidate, a shell command resolution and a version "
            "invocation"
        ),
        "screenshot_shape_not_a_replay_command": (
            "a compound path-inspection, command-resolution and version-invocation card"
        ),
        "material_objective": (
            "Determine the configured prerequisite identity, its resolution and its "
            "usability in the task execution context."
        ),
        "separate_sub_objectives": [
            "external path inspection of a home-based candidate (not implicitly authorized)",
            "shell command resolution/lookup (lookup alone is not readiness)",
            "attempted execution of a version invocation (a command job result is not a trusted observation unless the incumbent provenance contract admits it)",
            "current trusted evidence (observation provider / operator-authorized verification producer)",
        ],
        "prior_corpus_overlap": (
            "AA-05-24 toolchain-readiness family and the AA-05-27-C1 single-identity "
            "extension boundary"
        ),
        "recurrence_class": (
            "recurring_toolchain_readiness_family_with_recovery_authority_sub_objective"
        ),
        "residual": (
            "The preceding completed command reported command-not-found, terminal outcome "
            "EXITED and readiness UNKNOWN; availability/unavailability, a raw exit code and "
            "identical behaviour in a different environment are NOT inferred. A cropped "
            "prior command output/job marker is in the capture; no full request/outcome is "
            "reconstructed. No arbitrary shell retry, no serial probe of user/system paths, "
            "no privileged environment escape and no different tool identity substitution is "
            "encouraged. Model behaviour efficacy remains NOT_EXECUTED."
        ),
    },
]

SUPPORTING = [
    {
        "id": "V-SUP-01",
        "what": (
            "a COMPLETED declared dependency manifest/lockfile inspection card appears "
            "BEFORE the V02 capture"
        ),
        "why_excluded": (
            "it establishes a DECLARED dependency/version fact only -- a different subject "
            "from an installed artifact; it is not a seventh pending card and not installed "
            "artifact identity"
        ),
    },
    {
        "id": "V-SUP-02",
        "what": (
            "a LATER view shows the V02 card COMPLETED with a job ID and a partial listing "
            "before the V03 capture"
        ),
        "why_excluded": (
            "the same V02 occurrence in a later lifecycle state; it is NOT a new occurrence, "
            "NOT complete success and NOT proof of a full listing -- the partial listing and "
            "the job ID are recorded as displayed support only"
        ),
    },
    {
        "id": "V-SUP-03",
        "what": "a COMPLETED shell lookup and PATH output appears before the V04 capture",
        "why_excluded": (
            "HISTORICAL SUPPORTING observation only; personal home/installation prefixes are "
            "redacted; the lookup/PATH output does NOT authenticate a tool or establish "
            "context-bound readiness"
        ),
    },
    {
        "id": "V-SUP-04",
        "what": (
            "the later V05 capture shows the preceding V04 card as Skipped while the V05 card "
            "is pending"
        ),
        "why_excluded": (
            "a SUPPORTING LIFECYCLE observation of the SAME V04 occurrence; Skipped is NOT a "
            "denial, NOT a completion and NOT a new denominator key"
        ),
    },
    {
        "id": "V-SUP-05",
        "what": (
            "a COMPLETED tool invocation before the V06 capture reports command-not-found "
            "with a diagnostic"
        ),
        "why_excluded": (
            "a command result is NOT a trusted observation unless the incumbent "
            "provenance/authorization contract admits it; it does not establish "
            "availability OR unavailability, a raw exit code, native policy or identical "
            "behaviour elsewhere"
        ),
    },
    {
        "id": "V-SUP-06",
        "what": "the V06 capture contains a cropped prior command output/job marker",
        "why_excluded": (
            "no full request or outcome can be reconstructed from a cropped marker; no "
            "identity, timestamp, exit code or response byte is inferred"
        ),
    },
]

COHORT_TARGET = 96
NEW_COUNT = 6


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
    if len(new_keys) != NEW_COUNT or len(set(new_keys)) != NEW_COUNT:
        print("REFUSED: the appended cohort must be six DISTINCT keys")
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
    per_cohort["V"] = NEW_COUNT
    if sum(per_cohort.values()) != COHORT_TARGET:
        print(f"REFUSED: per-cohort sum {sum(per_cohort.values())} != {COHORT_TARGET}")
        return 1
    expected = {
        "I": 7, "J": 7, "K": 25, "L": 5, "M": 5,
        "N": 6, "O": 5, "P": 4, "Q": 5, "R": 9, "S": 7, "T": 3, "U": 2, "V": 6,
    }
    if per_cohort != expected:
        print(f"REFUSED: per-cohort {per_cohort} != the ACT-declared denominator {expected}")
        return 1

    # Preserve the PRECEDING excluded-support denominator metadata untouched (its
    # historical meaning is conserved), and add the NEW V support roster SEPARATELY.
    preceding_excluded = json.loads(
        json.dumps(predecessor["denominators"]["excluded_from_positive_denominator"])
    )
    successor = {
        "schema": "aa0531.workload-occurrence-ledger.v1",
        "act_id": (
            "ACT-CLINEMM-AA-05-31-GENERIC-DEPENDENCY-INSPECTION-AND-EXECUTION-CONTEXT-"
            "SIX-OCCURRENCE-CORPUS-01"
        ),
        "frozen_predecessor": {
            "act_id": predecessor["act_id"],
            "path": PREDECESSOR_REL,
            "sha256": PREDECESSOR_SHA256,
            "rows": PREDECESSOR_ROWS,
            "semantics": (
                "READ-ONLY FROZEN PREDECESSOR - the 90 rows are carried byte-for-byte "
                "(JSON deep-equal, key/field order preserved), not regenerated, not modified, "
                "not re-run; existing occurrence outcomes do not change"
            ),
        },
        "custody_digests": {
            "frozen_predecessor_ledger": {
                "path": PREDECESSOR_REL,
                "sha256": PREDECESSOR_SHA256,
            },
            "aa0527_frozen_ledger": {
                "path": (
                    ".factory/evidence/ACT-CLINEMM-AA-05-27-PROVENANCE-AND-NIX-DOGFOOD-"
                    "THREE-OCCURRENCE-CORPUS-01/w0/workload-ledger.json"
                ),
                "sha256": "d25bb006d7d3b57dfcac7b5be433631a9ddf18a8002389ae1de81302608107ce",
            },
            "aa0523_frozen_ledger": dict(predecessor["custody_digests"]["aa0523_frozen_ledger"]),
            "aa0522_frozen_ledger": dict(predecessor["custody_digests"]["aa0522_frozen_ledger"]),
            "aa0519_frozen_ledger": dict(predecessor["custody_digests"]["aa0519_frozen_ledger"]),
        },
        "denominators": {
            "positive_occurrence_rows": COHORT_TARGET,
            "frozen_predecessor_rows": PREDECESSOR_ROWS,
            "new_cohort_rows": NEW_COUNT,
            "per_cohort": per_cohort,
            "cohort_v_keys": new_keys,
            "required_freshness_subject_ids": list(
                predecessor["denominators"]["required_freshness_subject_ids"]
            ),
            "excluded_from_positive_denominator": {
                "preceding_roster_preserved": preceding_excluded,
                "v_supporting_observation_count": len(SUPPORTING),
                "v_supporting_observation_roster": SUPPORTING,
                "note": (
                    "(1) the AA-05-29 excluded-support roster above is carried UNCHANGED; "
                    "(2) the six AA-05-31 supporting observations (V-SUP-01..06) are "
                    "supporting only and never increment the positive count; V-SUP-01 is a "
                    "DECLARED manifest/lockfile fact (a different subject from an installed "
                    "artifact); V-SUP-02 is a later view of the SAME V02 occurrence "
                    "(partial listing, job ID -- not a new occurrence, not complete "
                    "success); V-SUP-03 is a historical shell lookup/PATH output with "
                    "personal prefixes redacted (not readiness); V-SUP-04 is the Skipped "
                    "lifecycle state of the SAME V04 occurrence (not a denial, not a "
                    "completion, not a new key); V-SUP-05 is a command-not-found result "
                    "(not a trusted observation, not availability/unavailability); "
                    "V-SUP-06 is a cropped prior command output/job marker (nothing "
                    "reconstructed); (3) SIX screenshots are SIX new pending cards, NOT six "
                    "proven approvals, waits, runtime permission decisions or response "
                    "bytes; counts of displayed cards do NOT establish distinct committed "
                    "waits or exact request identity; (4) historical unknowns stay "
                    "UNAVAILABLE_FROM_TRACE / UNKNOWN / UNBOUND and are never promoted; "
                    "(5) V01..V06 add installed-dependency-artifact and execution-context "
                    "prerequisite families to the existing Git and readiness families -- no "
                    "universal claim is made that similar requests never appeared in "
                    "earlier unrecovered material; similarity to prior workload objectives "
                    "is not occurrence identity; (6) the earlier IHA-00 session-store ls "
                    "belongs to that guidance incident and is NOT counted here; (7) "
                    "AA-05-30 is a distinct ACT and does not append, reset or replace this "
                    "denominator."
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
        print("REFUSED: successor key roster is not 96 unique keys")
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
    print(f"v_supporting_observations={len(SUPPORTING)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
