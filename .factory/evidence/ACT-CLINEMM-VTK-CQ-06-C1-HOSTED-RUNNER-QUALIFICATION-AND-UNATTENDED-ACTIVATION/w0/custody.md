# CQ-06-C1 W0 — operational admission / custody

- Canonical repository: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`,
  branch `main`, `origin git@github.com:s1onique/clinemm.git`, `upstream cline/cline`.
- Entry HEAD / tree: `69866403878d9fd36e1a00c34820fa346f80c268` /
  `93da815d6ef4113661412d4a78123ca46be05fbc`.
- Tracked/staged state at entry: CLEAN (`git status --short` empty). No active Git
  operation (no MERGE/REBASE/CHERRY_PICK/BISECT). Two protected stashes preserved
  (`daf01-wip`, `WIP on main b2bf0c6c1`). 13 prunable worktrees preserved.
- Entry HEAD is CHP-02-C6 on top of CQ-06; the reported CQ-06-final `ebb22991…`
  and C6-execution `430d17a9…` are NOT Git objects in this repository (documented
  rebase). CQ-05-C6 final `bbb2bcdc…` IS present. No historical object invented.
- Predecessor custody conserved byte-unchanged: C6 accepted receipt
  `.factory/evidence/ACT-CLINEMM-VTK-CQ-05-C6-SOURCE-DRIFT-REBINDING-AND-GENUINE-REQUALIFICATION/w2/vtk10.elm-obligation-eligibility.17d47d868d6e.qualify-receipt.json`
  SHA-256 `e52baf38a9272d37a18c97e9de91b0bf138ae0c595d2548f341cd58f60505826`;
  accepted index entry `ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-17d47d868d6e`
  intact (receiptSha256 e52baf38, inputFingerprint a1090366…,
  qualifiedSubjectCommit 430d17a9… absent after rebase).
- Re-computed roster at entry HEAD (`w0-freshness-status-head.json`):
  21 subjects — CURRENT 0 / STALE 7 / UNKNOWN 13 / NOT_QUALIFIED 1.
  `vtk10.elm-obligation-eligibility` is STALE (sourceFreshness CHANGED,
  COMPLETE_WHOLE_FILE, reason INPUT_CHANGED across Codec.elm, Domain.elm,
  Transition.elm, coordinator.ts, elm-bridge.ts, kernel-integrity.ts,
  kernel-path.ts), applicability STALE scope
  `VTK10_CANONICAL_COMPILED_ARTIFACT_QUALIFICATION`, route-eligible
  `RUN_SELECTIVE_CANDIDATE`. (CQ-06 entry reported 6 STALE / 14 UNKNOWN; the delta
  is from the CHP-02-C6 commits on top. No count was forced.)
- Remote connectivity UNAVAILABLE: `git ls-remote origin main` fails — SSH key
  load `Operation not permitted` (sandbox) then `git@github.com: Permission denied
  (publickey)`; `gh auth status` token invalid (HTTP 401). No credential was
  created, read, or printed; no push, no force, no bypass, no settings change.
- No branch-protection / ruleset / proof-tool / activation settings could be
  inspected or changed. Unattended activation is impossible without operator
  action.
