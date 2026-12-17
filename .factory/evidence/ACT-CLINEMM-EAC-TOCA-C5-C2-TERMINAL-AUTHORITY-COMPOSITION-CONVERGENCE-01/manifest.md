# ACT-CLINEMM-EAC-TOCA-C5-C2 — Evidence Manifest

ACT_ID: ACT-CLINEMM-EAC-TOCA-C5-C2-TERMINAL-AUTHORITY-COMPOSITION-CONVERGENCE-01
Evidence root: `.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C2-TERMINAL-AUTHORITY-COMPOSITION-CONVERGENCE-01/`

## Source identity

- ENTRY_HEAD `4358585fe7bb8e1cceef92bcf031cd64f9724946` / ENTRY_TREE `c4aa24eb1e4b5cf780823020e74cec77acdcc4ae`
- W1–W4 witness commit: `ca90c5dcc8de2eee5d304ce50de3456f9330512f` / tree `651fa5ac85f4dc73bddcc5902825910ba1043b05`
- QUALIFICATION_SUBJECT_HEAD: `448ee6f2eb9ab08f75b41d4be51de1c501afe5d8`
- QUALIFICATION_SUBJECT_TREE: `420a0e71a8f79bed203e46f204e52c582dd29713`
- Protected stashes (preserved, untouched): `cb839fdfc7e47df720c924c98b9ec6a744b0226d`, `7e501263a5a52a1793458e4d273ab29f9622461d`
- Evidence-only closure commit (no source/test/config delta vs `448ee6f2`): FINAL_HEAD `8d9a94826887b9172451f39765a67c2e6e229386` / FINAL_TREE `9513a8ed7abe5868fb48dd12222edd3a04798771`
- Documented identity update commit: evidence-only delta (this manifest + `SHA-256SUMS`) on top of `8d9a94826887b9172451f39765a67c2e6e229386`

## Files

### Reports

- `d08b2-report.md` — W1 / D08-B2 (B2-A..D), pre-freeze working-tree receipt bound to witness bytes later committed unchanged in `ca90c5dcc`
- `k11c2-report.md` — W2 / K11-C2 (C2-A..D)
- `f03b2-report.md` — W3 / F03-B2 + K12 + host wiring
- `w4-d02c-d03-report.md` — W4 / D02-C2-F02 + D03-F06 (also warns that its receipt predates the `containmentView` type-narrowing fix committed in `448ee6f2`; the witness behaviour is unchanged: frozen-subject witness suite 38/38 and the C4 pressure file 8/8)
- `terminal-report.md` — terminal report and decision block
- `experiment-matrix.md` — experiment and gate matrix

### Working-tree receipts (pre-freeze)

These receipts were executed on the working tree whose witness content equals the committed bytes in `ca90c5dcc` + `448ee6f2`; they are historical for subject binding and are superseded by the frozen-subject receipts for gate qualification.

- `receipt-c5c2-d08b2-vitest.full.log` — 8/8 green
- `receipt-c5c2-k11c2-vitest.full.log` — 8/8 green
- `receipt-c5c2-f03b2-vitest.full.log` — 14/14 green
- `receipt-c5c2-w4-c4pressure-vitest.full.log` — 8/8 green (pre-narrowing write)

### Frozen-subject receipts (bound to 448ee6f2 / 420a0e71)

- `receipt-c5c2-frozen-typecheck.log` — `cd apps/vscode && bun run check-types` EXIT=0
- `receipt-c5c2-frozen-hygiene.log` — `bun run verify:repository-hygiene` PASS exit 0
- `receipt-c5c2-frozen-c1-branchb.log` — 26/26 green exit 0
- `receipt-c5c2-frozen-hbop01.log` — 8 failed / 4 passed (12) exit 1 = admitted C4 baseline
- `receipt-c5c2-frozen-witnesses-vitest.log` — 38/38 green exit 0
- `receipt-c5c2-frozen-regression-vitest.log` — 24 files, 139/139 green exit 0

### Integrity

- `SHA-256SUMS` — `sha256sum` over every file in this directory except `SHA-256SUMS` itself.

## Evidence limitations

- Host verification unavailable: `executable_evidence_unavailable:oracle_not_authorized`.
- C3 necessity ablation not executed (blocker: isolated disposable C3 worktree; no C5-C2 repair exists).
- D08 witness not statically typechecked (excluded from base tsconfig, absent from bridge include).
- Historical C5-C1 evidence preserved unchanged; not re-hashed into this manifest.
