# CQ-06 W0 — operational admission / custody

- Canonical repository: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`, origin `git@github.com:s1onique/clinemm.git`, branch `main`.
- Entry HEAD / tree: `00ee5e9cecd665713111b26818030d6a72c84cc7` / `94bfed58b0fdf20e8f841f8a271e7396a4b7fd36`.
- Tracked/staged state at entry: clean (`git status --short` empty). No active Git operation. No stashes (`git stash list` empty). Single worktree.
- Predecessor custody (conserved, byte-unchanged): C6 receipt
  `.factory/evidence/ACT-CLINEMM-VTK-CQ-05-C6-SOURCE-DRIFT-REBINDING-AND-GENUINE-REQUALIFICATION/w2/vtk10.elm-obligation-eligibility.17d47d868d6e.qualify-receipt.json`
  SHA-256 `e52baf38a9272d37a18c97e9de91b0bf138ae0c595d2548f341cd58f60505826`; accepted index entry
  `ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-17d47d868d6e` unchanged.
- C6 branch history is a content-equivalent rebase: the recorded `qualifiedSubjectCommit`
  `430d17a9f309f5c182c79d3e216421954d0045d6` is not an object in this repository
  (`git cat-file -t` fails); the C6 evidence commits are present as rebased commits
  (`2c638205c`, `0c913ae29`, …). Historical success is NOT recast as current.
- Historical C6-reported inventory: CURRENT 1 / STALE 6 / UNKNOWN 13 / NOT_QUALIFIED 1.
- Re-computed inventory at entry HEAD (see `freshness-status-entry-head.json`):
  21 subjects — CURRENT 0 / STALE 6 / UNKNOWN 14 / NOT_QUALIFIED 1.
  Explained delta: `vtk10.elm-obligation-eligibility` moved CURRENT → UNKNOWN. The
  accepted index entry's `qualifiedSubjectCommit` no longer resolves in the rebased
  history, and one recorded closure input
  (`apps/vscode/src/sdk/task-work-ledger/kernel-path.ts`) differs at HEAD
  (recorded vs current digest). Reasons: `CANONICAL_BINDING_ACCEPTANCE_NOT_INDEXED`,
  `RECEIPT_MISSING`, `INPUT_CHANGED`, `LEGACY_UNRECORDED_REQUIRED_INPUTS`,
  `TOOLCHAIN_IDENTITY_INCOMPLETE`. No count was forced.
- Enrolled-scope observation at entry HEAD (`enrolled-check-entry-head.json`):
  UNKNOWN, scope `VTK10_CANONICAL_COMPILED_ARTIFACT_QUALIFICATION`, action per the
  deterministic table `RUN_SELECTIVE_CANDIDATE`, `evidenceOnlyCommit=false`,
  `CI_ENROLLED_NOT_CURRENT` (exit 1 — never a silent green).

## Remote / runner admission (BLOCKER)

- `git ls-remote origin main` fails: SSH key load `Operation not permitted`
  (sandbox) then `git@github.com: Permission denied (publickey)`.
- `gh auth status`: configured token invalid; `gh api user` → HTTP 401.
- Therefore: no remote ref/branch-protection inspection, no hosted run, no
  authorized publication, no repository setting change. None was attempted and no
  credential was created, read or printed.
- Local effective toolchain observed: `elm 0.19.1` (system), `dafny 4.11.0`,
  `bun 1.4.4` at `$HOME/.bun/bin`, `node v26.0.0` at `/opt/homebrew/bin`, `z3`
  absent from PATH. This is NOT evidence that a GitHub-hosted `ubuntu-latest`
  runner is qualified for the canonical compiled-artifact campaign (that campaign
  needs the repository-tracked Elm 0.19.2 vendor binary, Dafny 4.11.0, pinned Z3
  4.16.0, Node, and the committed ELM_HOME package-content commitment plus
  resolver correspondence). Runner qualification is a pending operator admission;
  the candidate job fails closed (typed non-success, zero invocations) when the
  effective environment preflight does not match.
