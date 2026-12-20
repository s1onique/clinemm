# W0 — Custody and baseline (ACT-CLINEMM-VTK-CQ-05-C4)

- Canonical root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
- Remote: `origin git@github.com:s1onique/clinemm.git`; branch `main`
- ENTRY_HEAD: `df80a0049785ef2fb5c5d4d72922489242b5e181`
- ENTRY_TREE: `64a9974d7d36af76cdafd0710c4a7674c572d754`
- Clean tracked/staged state: `git status --porcelain` empty; no active Git operation
  (no MERGE_HEAD/CHERRY_PICK_HEAD/REVERT_HEAD/rebase-merge/rebase-apply/BISECT_LOG).
- Protected stashes preserved: `stash@{0}` (daf01-wip), `stash@{1}` (DURABLE-JOB-OBSERVATION-01-CORRECTION-02).
- Predecessor C3 commits present in history: `131967c1e` (source repair), `6f99a1431`
  (D2 partial evidence). C3's REPORTED subject commits `459b2abd…` / `f3dc9d15…` are NOT
  in this checkout's object store; the two C3 commits are the content-equivalent rebased
  subject (tree differs only by later unrelated commits CHP-02-C1, LQA-01, which touch no
  file under `tools/formal-verification`). Verified `git diff --stat 131967c1e HEAD -- tools/formal-verification` empty.
- C1 receipt SHA-256 `1ef6fbc1df512fe6b271ec98ecdcd7dd2dc0ac5c127a0764258cab03f2efb23d`
  and accepted index SHA-256 `ab0855c34c838522bc4aaf34a3a0acf2bd411d0f95333d2ed41d96ff749aff00`
  are byte-unchanged at entry and at final.
- Canonical ignored vendor bundle (present at entry, byte-unchanged after):
  - `apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`
    size 230399, sha256 `3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c`
  - sidecar `.sha256` sha256 `28ac90ee2361ce316692c5bedd27eba5c2cba8fb7e837dd8d70e6c7d4ea661ac`
  - metadata `.build.json` sha256 `cf7589b6e62e3519e94139a162c20f33c2b4f755fbc46490cfba955ebc1cce90`
  - compiler `apps/vscode/elm/completion-authority/vendor/elm` sha256
    `3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b`
- ENTRY status observed read-only: `vtk10.elm-obligation-eligibility` applicability `UNKNOWN`
  (v1 descriptor declined; `CANONICAL_BINDING_ACCEPTANCE_NOT_INDEXED`,
  `RECEIPT_MISSING` for the registration descriptor path), no CURRENT, no STALE.
  Only this one subject was observed in C3; the full roster was NOT recomputed in C4.
- Baseline incumbent status tests reproduced at ENTRY subject (temp worktree at
  `df80a004`): `C03` fails there too (`ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE`
  for commit `56ed9747…`, absent from this rebased object store). So the 3 incumbent
  failures observed in this checkout (C03, C05, IT3) are PRE-EXISTING baseline, not
  ACT-owned regressions.
