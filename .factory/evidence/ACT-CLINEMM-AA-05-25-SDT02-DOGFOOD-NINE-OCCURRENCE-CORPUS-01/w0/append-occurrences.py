#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-25-SDT02-DOGFOOD-NINE-OCCURRENCE-CORPUS-01

W0 -- successor workload ledger append.

Reads the FROZEN predecessor ledger (AA-05-23, 69 positive occurrence rows) and
writes the successor ledger (78 rows) by APPENDING exactly nine new cohort-R
keys R01..R09. The 69 predecessor rows are carried BYTE-FOR-BYTE (deep-equal,
key order preserved): the generator never regenerates, reorders or edits a
predecessor row, and it refuses to write when the predecessor digest does not
match the frozen digest.

Usage: python3 append-occurrences.py <repo-root>
"""
import hashlib
import json
import sys

PREDECESSOR_REL = (
    ".factory/evidence/ACT-CLINEMM-AA-05-23-SDT-DOGFOOD-FIVE-OCCURRENCE-CORPUS-01"
    "/w0/workload-ledger.json"
)
PREDECESSOR_SHA256 = "19b6ede6a6974b8e11f13a316c3ca63ae24bb587ab71a86d79ea0952597dd14d"
SUCCESSOR_REL = (
    ".factory/evidence/ACT-CLINEMM-AA-05-25-SDT02-DOGFOOD-NINE-OCCURRENCE-CORPUS-01"
    "/w0/workload-ledger.json"
)

# No operator trace is attached to this ACT: every trace-bound field stays
# UNAVAILABLE_FROM_TRACE and is NEVER reconstructed from a screenshot.
COMMON = {
    "cohort": "R",
    "family": "R",
    "screenshot_label": "UNAVAILABLE_FROM_TRACE",
    "visible_outcome": "pending_approval_card_under_displayed_task_ALL",
    "request_bytes": "UNAVAILABLE_FROM_TRACE",
    "request_binding": "SCREENSHOT_DERIVED_SHAPE",
    "governing_context": "displayed task-scoped ALL (screenshot-visible)",
    "governing_decision": "UNAVAILABLE_FROM_TRACE",
    "owner_identity": "UNAVAILABLE_FROM_TRACE",
    "grant_epoch": "UNAVAILABLE_FROM_TRACE",
    "publication_identity": "UNAVAILABLE_FROM_TRACE",
    "terminal_identity": "UNAVAILABLE_FROM_TRACE",
    "distinct_committed_waits": "UNKNOWN",
    "artifact_identity": "UNBOUND",
    "artifact_identity_note": "footer marker 4.1.26-ce3aa0cf1 is a version marker, not a verified artifact digest",
    "historical_causal_verdict": "NOT_RECONSTRUCTED",
    "displayed_context_act": "ACT-CLINEMM-SDT-02-C1-REVISION-CONDITIONAL-EDITOR-MUTATION-AUTHORITY-01",
}

ROWS = [
    {
        "key": "R01",
        "elapsed_label": "00:09",
        "objective_domain": "repository-local git custody + execution-context lookup + bounded evidence directory",
        "screenshot_shape_not_a_replay_command": (
            "git worktree inventory; active operation marker presence; five recent log entries; "
            "lookup of bun/node/dafny; PATH display; bounded evidence directory inventory"
        ),
        "material_objective": (
            "Repository custody facts (worktrees, active operation markers), the five most recent log "
            "entries, toolchain lookup, PATH display and a bounded evidence directory inventory -- as "
            "SEPARATE sub-objectives"
        ),
        "residual": (
            "mixed objective: the incumbent inspect_git expresses worktree COUNT + primary-worktree + "
            "the four operation markers but NOT the last five commits; toolchain lookup and PATH are "
            "execution-context facts, not repository reads"
        ),
    },
    {
        "key": "R02",
        "elapsed_label": "00:16",
        "objective_domain": "repository-local evidence tree + external toolchain directories (redacted home prefix)",
        "screenshot_shape_not_a_replay_command": (
            "filtered listing of the AA-05-24 / SDT-01 / SDT-02 evidence directories and their related "
            "artifacts; bounded matching evidence-doc name discovery; listing of "
            "<operator-home-redacted>/.bun and <operator-home-redacted>/.nix-profile"
        ),
        "material_objective": (
            "Filtered evidence roster naming and bounded evidence-doc name discovery, plus toolchain "
            "directory location facts for Bun and the Nix profile"
        ),
        "residual": (
            "personal toolchain-directory enumeration is NOT a workspace read; the home prefix is "
            "redacted in transcription and is never reconstructed"
        ),
    },
    {
        "key": "R03",
        "elapsed_label": "00:24",
        "objective_domain": "repository-local bounded evidence read + external execution context",
        "screenshot_shape_not_a_replay_command": (
            "first 80 lines of the AA-05-24 terminal report and the SDT-02 evidence roster; a PATH "
            "assignment; bun and dafny version commands; Nix/profile and candidate Node executable "
            "inventory"
        ),
        "material_objective": (
            "Bounded evidence report contents plus the evidence roster, and toolchain readiness facts "
            "for the configured tools in the relevant execution context"
        ),
        "residual": (
            "a PATH assignment/environment change and a version-command EXECUTION are separate "
            "ordinary authorized operations, never reads; a version-looking string is not a trusted receipt"
        ),
    },
    {
        "key": "R04",
        "elapsed_label": "00:33",
        "objective_domain": "repository-local evidence/source reads + external package metadata (Homebrew node)",
        "screenshot_shape_not_a_replay_command": (
            "Homebrew node version/metadata; read of the SDT-02 disposition and gates evidence "
            "artifacts; SDK source inventory filtered for editor / mutation / diff / revision names"
        ),
        "material_objective": (
            "Bounded evidence-artifact reads, a filtered SDK source-file inventory and configured-Node "
            "readiness"
        ),
        "residual": (
            "external package metadata and execution require their own authority; configured identity "
            "is distinct from actual verification"
        ),
    },
    {
        "key": "R05",
        "elapsed_label": "00:42",
        "objective_domain": "repository-local (package manifest, scripts, tools/formal-verification, factory)",
        "screenshot_shape_not_a_replay_command": (
            "package manifest script/check references; formal-verification and Factory script "
            "inventories; bounded Dafny filename discovery with dependency exclusion"
        ),
        "material_objective": (
            "Bounded manifest script-key preview, two script inventories and exact bounded *.dfy "
            "filename discovery that excludes dependency directories"
        ),
        "residual": (
            "independent limits and explicit exclusions: a script-key/line preview is a bounded READ, "
            "the filename discovery is discovery only (no file contents)"
        ),
    },
    {
        "key": "R06",
        "elapsed_label": "00:56",
        "objective_domain": "repository-local formal-verification tree (content search + filename discovery)",
        "screenshot_shape_not_a_replay_command": (
            "formal-verification inventory; recursive content search for the HAA-03 and "
            "expected-revision identifiers; Dafny file discovery excluding dependencies, AA-05-22 and "
            "mutant names"
        ),
        "material_objective": (
            "Structured code search for two literal identifiers plus an inventory and an exact "
            "exclusion-bearing *.dfy discovery"
        ),
        "residual": (
            "content search is a bounded semantic/regex approximation, never an exact exhaustive "
            "result; case sensitivity and include/exclude semantics must stay distinct"
        ),
    },
    {
        "key": "R07",
        "elapsed_label": "01:34",
        "objective_domain": "repository-local VSCode hostbridge tree",
        "screenshot_shape_not_a_replay_command": (
            "inventory of apps/vscode/src/hosts/vscode/hostbridge and its window / workspace / diff "
            "subdirectories"
        ),
        "material_objective": (
            "Grouped repository-relative directory inventory with exact per-group membership and "
            "explicit absence for any missing group"
        ),
        "residual": (
            "a partially visible error at this label is NOT attributable to a particular command "
            "without trace binding; grouped results must stay grouped"
        ),
    },
    {
        "key": "R08",
        "elapsed_label": "01:53",
        "objective_domain": "external (installed applications and editor profile directories)",
        "screenshot_shape_not_a_replay_command": (
            "search of installed application names and editor profile directories for Code / VSCodium "
            "/ Cursor"
        ),
        "material_objective": (
            "Identify the ACTIVE editor/host before revision-conditional editor mutation qualification"
        ),
        "residual": (
            "system/home enumeration is separate external access, NOT repository discovery; an "
            "installed directory or wildcard match cannot certify which editor is RUNNING; the visible "
            "shell wildcard no-match error and readiness UNKNOWN at this label do NOT establish absence"
        ),
    },
    {
        "key": "R09",
        "elapsed_label": "02:10",
        "objective_domain": "external (installed VSCodium / VS Code application bundle metadata)",
        "screenshot_shape_not_a_replay_command": (
            "read of installed VSCodium / VS Code application metadata, extraction of version / commit "
            "/ date, with an optional Info.plist fallback"
        ),
        "material_objective": (
            "Trustworthy active editor identity, including the exact running host identity where the "
            "supported surface exposes it"
        ),
        "residual": (
            "the RUNNING host identity is exposed by the runtime-owned surface (vscode.env.appName, "
            "vscode.version, the hostbridge getHostVersion response); other installations, and an exact "
            "bundle commit/date or artifact digest, require targeted operator-authorized evidence"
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
    if len(predecessor_rows) != 69:
        print(f"REFUSED: predecessor row count {len(predecessor_rows)} != 69")
        return 1
    new_keys = [row["key"] for row in ROWS]
    if len(new_keys) != 9 or len(set(new_keys)) != 9:
        print("REFUSED: the appended cohort must be nine DISTINCT keys")
        return 1
    if any(key in {r["key"] for r in predecessor_rows} for key in new_keys):
        print("REFUSED: an appended key collides with a predecessor row")
        return 1

    appended = []
    for row in ROWS:
        merged = dict(COMMON)
        merged["key"] = row["key"]
        merged["elapsed_label"] = row["elapsed_label"]
        merged["objective_domain"] = row["objective_domain"]
        merged["screenshot_shape_not_a_replay_command"] = row["screenshot_shape_not_a_replay_command"]
        merged["material_objective"] = row["material_objective"]
        merged["screenshot_title_label"] = row["elapsed_label"]
        merged["residual"] = row["residual"]
        appended.append(merged)

    per_cohort = dict(predecessor["denominators"]["per_cohort"])
    per_cohort["R"] = 9
    if sum(per_cohort.values()) != 78:
        print(f"REFUSED: per-cohort sum {sum(per_cohort.values())} != 78")
        return 1

    successor = {
        "schema": "aa0525.workload-occurrence-ledger.v1",
        "act_id": "ACT-CLINEMM-AA-05-25-SDT02-DOGFOOD-NINE-OCCURRENCE-CORPUS-01",
        "frozen_predecessor": {
            "act_id": predecessor["act_id"],
            "path": PREDECESSOR_REL,
            "sha256": PREDECESSOR_SHA256,
            "rows": 69,
            "semantics": (
                "READ-ONLY FROZEN PREDECESSOR - the 69 rows are carried byte-for-byte "
                "(JSON deep-equal, key/field order preserved), not regenerated, not modified, "
                "not re-run; existing occurrence outcomes do not change"
            ),
        },
        "custody_digests": {
            "frozen_predecessor_ledger": {"path": PREDECESSOR_REL, "sha256": PREDECESSOR_SHA256},
            "aa0522_frozen_ledger": dict(predecessor["custody_digests"]["frozen_predecessor_ledger"]),
            "aa0519_frozen_ledger": dict(predecessor["custody_digests"]["aa0519_frozen_ledger"]),
        },
        "denominators": {
            "positive_occurrence_rows": 78,
            "frozen_predecessor_rows": 69,
            "new_cohort_rows": 9,
            "per_cohort": per_cohort,
            "cohort_r_keys": new_keys,
            "excluded_from_positive_denominator": {
                "supporting_observations": 5,
                "note": (
                    "(1) later images showing COMPLETED command cards whose visible shapes correspond "
                    "to earlier pending shapes are supporting observations and are never bound to a "
                    "pending occurrence by chronology or shape; (2) the R08/R09 shell wildcard no-match "
                    "error and the toolchain-diagnostic readiness UNKNOWN text do NOT establish absence, "
                    "a decision or individual subcommand exit codes; (3) a prior completed Git custody "
                    "card and completed search/read operations are not new pending occurrences; (4) the "
                    "partially visible error at 01:34 is not attributable to a particular command "
                    "without trace binding; (5) no installed artifact digest and no distinct committed "
                    "wait duration is established by these screenshots. A screenshot elapsed label is "
                    "NOT a measured approval wait."
                ),
            },
        },
        "occurrences": list(predecessor_rows) + appended,
    }

    # Conservation check BEFORE writing: the 69 predecessor rows must be
    # byte-for-byte deep-equal and in the same order.
    if json.dumps(successor["occurrences"][:69], sort_keys=False) != json.dumps(
        predecessor_rows, sort_keys=False
    ):
        print("REFUSED: predecessor rows would not be conserved")
        return 1
    if len(successor["occurrences"]) != 78:
        print("REFUSED: successor row count != 78")
        return 1

    out_path = f"{root}/{SUCCESSOR_REL}"
    with open(out_path, "w", encoding="utf-8") as handle:
        json.dump(successor, handle, indent=2, ensure_ascii=False)
        handle.write("\n")
    with open(out_path, "rb") as handle:
        successor_digest = hashlib.sha256(handle.read()).hexdigest()
    print(f"WROTE {SUCCESSOR_REL}")
    print(f"rows=78 predecessor_rows=69 appended=9 per_cohort={json.dumps(per_cohort)}")
    print(f"predecessor_sha256={PREDECESSOR_SHA256}")
    print(f"successor_sha256={successor_digest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
