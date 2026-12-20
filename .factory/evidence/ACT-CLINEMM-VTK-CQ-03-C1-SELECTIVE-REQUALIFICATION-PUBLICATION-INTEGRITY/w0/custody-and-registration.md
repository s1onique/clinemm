# W0 — Admission, custody and registration (observed)

ACT_ID=ACT-CLINEMM-VTK-CQ-03-C1-SELECTIVE-REQUALIFICATION-PUBLICATION-INTEGRITY

## Canonical root and target custody

- CANONICAL_ROOT=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
- origin=git@github.com:s1onique/clinemm.git (fetch/push)
- branch=main
- ENTRY_HEAD=8f4280051b2a35c756cc394767cb11ff8a94721b
- ENTRY_TREE=df36230585289d772f4b1063abc7fb550a5b5dac
- `git status --short` at ENTRY: EMPTY (clean). `git ls-files --others --exclude-standard`: 0.
- Active Git operation: none. `.git/AUTO_MERGE` is a leftover file; no MERGE_HEAD, no rebase-merge/rebase-apply,
  no CHERRY_PICK_HEAD, no REVERT_HEAD, no BISECT_LOG. Reflog shows a completed `pull --rebase (finish)`.

## Predecessor custody (CQ-03)

- Historical final commit: d50fc5835c96a101d1ac633e9b3b2f2eb3c7619d, tree 2d8e9b3c727a3c02a83e6a7048d3e1457579243b (present in
  the local object store; `git cat-file -t` = commit).
- ENTRY_HEAD is the rebased equivalent: reflog records `pull --rebase (pick)` of all four CQ-03 commits
  (22d643ba0, 9e12f1b41, 5c2532acc, 8f4280051) onto ae1913c23 (ACT-CLINEMM-VE-BRQ-03).
- Demonstrably equivalent committed subject:
  `git diff --quiet d50fc5835c96a101d1ac633e9b3b2f2eb3c7619d HEAD -- <CQ-03 subject paths>` is EMPTY, where the paths are
  `tools/formal-verification/status`, `tools/formal-verification/qualify.sh`,
  `.factory/evidence/ACT-CLINEMM-VTK-CQ-03-*`, `.factory/acts/ACT-CLINEMM-VTK-CQ-03-*`.
  The wider diff vs the historical commit contains only commits from the newer base (VE-BRQ-02-C1, VE-BRQ-03, …).
- CQ-03 D2 (CQ03_SELECTIVE_REQUALIFICATION_PARTIAL) is retained unchanged; it is not retroactively altered by this ACT.

## Protected custody preserved

- Protected stash: `stash@{0}: On main: SEP01-baseline-vscode` — untouched.
- Foreign worktrees registered in `.git/worktrees`: `acos-base-0f9` and `wt-bjcc04c1` (both prunable, in /private/tmp) —
  untouched; not used, not pruned.
- No protection or ignored-residue file was edited or removed.

## Committed baseline (recomputed, not assumed)

Committed subject at ENTRY (`freshness-status.ts`, read-only):

    subjectCount 21
    applicability { CURRENT: 1, STALE: 6, UNKNOWN: 13, NOT_QUALIFIED: 1 }
    sourceFreshness { MATCHED: 1, CHANGED: 6, INCOMPLETE: 14 }
    readiness { REGISTERED: 14, BLOCKED: 0, UNKNOWN: 7 }

Supported routes (`supportedRouteRoster`, complete required-input closure): the seven gate kernels —
vtk-kernel.renewal-budget, renewal-classification, renewal-decision, editor-auto-approval,
multi-target-aggregation, local-receipt-gate, local-observed-subject. The six STALE entries are all
unsupported GATE_TARGET subjects; the supported UNKNOWN kernels carry
`LEGACY_UNRECORDED_REQUIRED_INPUTS + TOOLCHAIN_IDENTITY_INCOMPLETE`.

Editor-auto-approval conservation control: ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001, receipt SHA-256
b66afb3e1ee0a1d99701f0427df5bcacd8ba372c6bd15d0c60f8b8c7234d43ef — still CURRENT (selected from
`ACCEPTED_INDEX_ENTRY`, receipt path
`.factory/evidence/ACT-CLINEMM-VTK-CQ-02-C1-FRESHNESS-AUTHORITY-INTEGRITY-CLOSURE/w3/qualify-receipt.json`).
Its index entry was preserved byte-for-byte by the C1 publication.
