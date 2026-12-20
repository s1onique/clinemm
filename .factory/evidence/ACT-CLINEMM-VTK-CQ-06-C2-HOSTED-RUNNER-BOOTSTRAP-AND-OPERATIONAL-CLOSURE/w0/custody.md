# CQ-06-C2 W0 — custody and minimal route inspection

- Canonical repository: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`,
  branch `main`, `origin git@github.com:s1onique/clinemm.git`.
- Entry HEAD / tree: `21fab800c70c4ed986f344ef9302ef634bf16847` /
  `02f4db6e689074e0e16f8846964acb7a7ea63474` (`refs/remotes/origin/main` == HEAD).
- Tracked/staged state at entry: CLEAN (`git status --short` empty). No active
  Git operation (no `.git/*.lock`). Protected stash `stash@{0}`
  (`SEP01-baseline-vscode`) preserved; two prunable foreign worktrees
  (`/private/tmp/acos-base-0f9`, `/private/tmp/wt-bjcc04c1`) preserved untouched.
- CQ-06-C1 evidence admitted by its actual committed identities under
  `.factory/evidence/ACT-CLINEMM-VTK-CQ-06-C1-HOSTED-RUNNER-QUALIFICATION-AND-UNATTENDED-ACTIVATION/`
  (terminal report carries C1's D4 disposition; the C1 evidence commit is the
  entry ancestry; no historical SHA substituted).
- Protected predecessor custody conserved byte-unchanged: accepted index entry
  `ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-17d47d868d6e` and receipt
  `.../ACT-CLINEMM-VTK-CQ-05-C6-.../w2/vtk10.elm-obligation-eligibility.17d47d868d6e.qualify-receipt.json`
  (SHA-256 `e52baf38a9272d37a18c97e9de91b0bf138ae0c595d2548f341cd58f60505826`).
- Re-computed roster at entry HEAD (`w0-freshness-status-head.json`, incumbent
  `freshness-status.ts --ref HEAD`): 21 subjects — CURRENT 0 / STALE 9 /
  UNKNOWN 11 / NOT_QUALIFIED 1. NOT the C1 counts (0/7/13/1): counts were NOT
  forced. `vtk10.elm-obligation-eligibility` is **UNKNOWN** at entry (C1 saw
  STALE at its own HEAD): baseline selection REFUSED
  `CANONICAL_BINDING_ACCEPTANCE_NOT_INDEXED` + `RECEIPT_MISSING`
  (`.../ACT-CLINEMM-VTK-CQ-05-C1-.../w3/canonical-compiled-artifact.descriptor.json`
  absent), sourceFreshness INCOMPLETE with `INPUT_CHANGED` (Codec.elm,
  Domain.elm, Main.elm, Transition.elm), `LEGACY_UNRECORDED_REQUIRED_INPUTS`
  (37), `TOOLCHAIN_IDENTITY_INCOMPLETE`; action `ACQUIRE_EVIDENCE`.
- CI enrolled check-mode observation at entry
  (`w0-ci-check-enrolled.json`): stage FAILED, reasonCodes
  `SELECTION_DIAGNOSE_UNKNOWN`, `CANONICAL_NODE_UNAVAILABLE` (sandbox has no
  `node` on PATH), `CI_ENROLLED_NOT_CURRENT`; `committedAcceptance=false`.
- SANDBOX connectivity UNAVAILABLE: `git ls-remote origin` fails (SSH key load
  `Operation not permitted`, then `Permission denied (publickey)`); `gh auth
  status` reports the default `alexclear` token invalid. Operator-reported
  authenticated access is a user-supplied observation only. No credential was
  created, read or printed; no push, force, bypass or settings change.
- Activation variable `CQ06_UNATTENDED_ACTIVATION` was NOT set or observed by
  the sandbox (no remote); it stays disabled for this ACT's source delivery.
