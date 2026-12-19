# W0 — Admission and custody — ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1

Date: 2026-12-19
Mode: source-only; no VSIX, editor, native process or live qualification.

## Discovered dedicated admission state

- Repository root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- Branch: `main`
- ENTRY_HEAD: `5806e574d644a86b61d22e54c4c7520124af859b`
- ENTRY_TREE: `ea6a743d3e46d390665c03f823c532f393939b01`
  (equals the accepted predecessor evidence commit head/tree.)
- Accepted predecessor source commit: `599faab6a60eb570a9a4b34ce404f2da4740862f` / tree `34a6e8d54ed5e3451177bd252112507ca47dad89` (parent of ENTRY_HEAD).
- Tracked cleanliness at admission: clean working tree, no active Git operation (no rebase/merge/cherry-pick in progress).
- Protected stash: `stash@{0}: On main: SEP01-baseline-vscode` present and untouched throughout this ACT.
- Worktrees at admission: main checkout plus two PRE-EXISTING prunable detached worktrees under `/private/tmp` (`acos-base-0f9` @ `0f9ef44c7`, `wt-bjcc04c1` @ `1381f4118`). They were NOT pruned, checked out, or modified by this ACT. No global pruning was performed.

## Predecessor evidence root custody

`git show`-independent byte verification of the predecessor bundle
`.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3/SHA-256SUMS`:

```
w1-r11p5-raw-report.json: OK
w1-r11p-incumbent-raw-report.json: OK
w1-rp06-residual-repair.md: OK
terminal-decision.md: OK
```

4/4 OK. The predecessor bundle was kept immutable (no edits to any file under that directory).

## Frozen model custody

`tools/formal-verification/verification/aa01.auto-approval-authority.dfy`
SHA-256 `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3`
(unchanged before and after this ACT; recomputed on the final committed subject).
The model was not edited and proofs were not rerun.

## Qualification subject vs final head

- Qualification subject (source commit whose bytes the executed receipts bind):
  `a79237825a9a636580e60af5d1f601365625f64c` / `15c570eae5be93f21717ff9fc9c9adca8f39f93b`
  (contains the W1 witness/seam additions from `7d5ee18351821f2913f3762a6af9f0df03d62022` plus the
  W3 roster re-designation/named-token checkpoint).
- Map update commit (separate, after qualification): `336b5066adea3af9a8251effcb850a69b3ba54fe`
  / `98c2a5b38064d82a8fc033d9623a387a123f9080`. It touches ONLY
  `tools/formal-verification/verification/aa01c3c4c1.required-coverage.ts`. Witness, seam, roster,
  suite config, mutant roster and runtime source bytes are conserved between the qualification
  subject and the final head (roster sha256 `492af46b8322c3b27d781aabe7fe0af73216789b06394ff8c983181f3ff4ae9e`,
  config sha256 `d14e7b0e91ce1b9e6f7cdc47c739e1f9134e980598cac14daee6485df63d25ba`,
  agent-runtime sha256 `d8597bd9a74e1de97a7346b2b4c9fa89b8d05feb269a8dc33f7a69a4fa17476f`,
  coordinator sha256 `40c2170714a8f22a62cac191f46c1699a4daf8edf5971f7f6b233fc8fffca845`).
- Evidence-only commit: recorded in `SHA-256SUMS` commit and reported in the final report.

## Authoritative checkout custody

No mutation was made to a built `dist` artifact in the authoritative checkout, no VSIX was built
or installed, and the isolated producer ran in its own owned detached worktree
(`.worktrees/aa01c3c4-pm-c3c4run2`), which was removed after the run (`git worktree list` shows only
the main checkout and the two pre-existing prunable `/private/tmp` worktrees).
