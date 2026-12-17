# C5-C3-C4 — W0 admission receipt (compact)

ACT: ACT-CLINEMM-EAC-TOCA-C5-C3-C4-CANONICAL-CORRESPONDENCE-CLOSURE-01
Authorization: C5-C3-C4: GO.

## Entry identity

- ENTRY_HEAD = 24efde2884528fbb769dc818a3806a1c369b759a
- ENTRY_TREE = 3de32b5fba758b51c89f55220080fe86cb80edd4
- branch = main, upstream = origin/main
- tracked worktree clean at entry; no stashes (`git stash list` empty); no untracked evidence admitted.
- No push, pull, stash pop or unrelated change performed.

## Predecessor evidence roots admitted (preserved byte-for-byte, not modified)

- `.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-DEFERRED-TERMINAL-SETTLEMENT-LIVENESS-01/`
- `.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-C1-COMMITTED-HANDOFF-FORMAL-QUALIFICATION-01/`
  (SHA-256SUMS verified OK at its own root, 18 files)
- `.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-C2-FORMAL-AND-CORRESPONDENCE-CLOSURE-01/`
- `.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-C3-MODEL-REFINEMENT-AND-CANONICAL-QUALIFICATION-01/`
  (SHA-256SUMS verified OK at its own root, 6 files; raw/dafny-verify-refined.log records
  123 verified, 0 errors; raw/dafny-audit-refined.log records 0 findings)
- C3 admitted-predecessor-receipt reconciled the known C2 untracked typecheck receipt;
  reconciliation NOT repeated.

## Subject identities

- V2 model `tools/formal-verification/verification/vtk_toca.committed-handoff-settlement.dfy`
  sha256 = 36a1f97b3dcf75e57ba2a47492124fdc2902e8f145571f647db4c26ba03ad147 (MATCHES C3).
- Frozen C2 copy `baseline/vtk_toca.committed-handoff-settlement.c2-frozen.dfy`
  sha256 = 6b390851b24a7e6a6d9090da3e0989c327039881674b40e8d3fd3320710ae983 (MATCHES C2/C3).
- C1 composed witness `apps/vscode/src/sdk/__tests__/committed-handoff-c5c3-c1.composed.witness.test.ts`
  sha256 = 91b40527e4e4970d2a48242d105e2e68bcfc0c15b8b0be8bb70e6841189904c8.
- `apps/vscode/vitest.config.c5c3c1.ts` sha256 = 61880f10f2c038015520ffdfa9459b496fd2b3dfb7747b33f223e0b507907400.
- `apps/vscode/tsconfig.c5c3c1.json` sha256 = d3989d45f1cd39aefbce34711bd2ccd4f1e44fc2b9f1b04b5eb432eb31fd10d4.

## Toolchain (pinned / actual)

- dafny 4.11.0 at `/run/current-system/sw/bin/dafny`
- bun 1.4.4 at `~/.bun/bin/bun`
- node v26.0.0 at `/opt/homebrew/bin/node`

## Causal admission

- Original RED / 4-way ablation, builder 16/16, C1 composed 2/2 and ON/OFF matrix admitted
  from the frozen C1/C2/C3 custody evidence; NOT re-run (no relevant production source change).
- Raw incident archives NOT reopened (frozen custody evidence suffices).
- C1 evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE). V2: FORMAL_MODEL_VERIFIED,
  not yet canonically production qualified.
- Incumbent canonical gate registers `vtk-toca-terminal-authority` only at entry;
  `toca.committed-handoff-settlement` was NOT registered — this ACT registers it.

## C3 residue carried (P2, non-blocking)

- missing C3 standalone terminal report; duplicate frozen model; frozen baseline whitespace;
  stale global gate-summary. None of these is gateway authority for this ACT.
