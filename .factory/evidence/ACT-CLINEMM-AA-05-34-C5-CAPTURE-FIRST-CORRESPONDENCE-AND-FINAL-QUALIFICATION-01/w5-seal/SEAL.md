# W5 — exact-subject seal

ACT: AA-05-34-C5 W5 (`c5-seal`).

## Qualifying subject (source commit)

- **Qualifying commit**: `e576071088c9c1101d93cf939f8aac5a2023b7f8`
- **Tree**: `fb4eebc5d19a47505a7072df47fbf370ce30f637`
- 25 additive C5 files (3984 insertions), bounded to C5 formal/tests/harness/
  evidence only. Pre-commit biome lint (`--write --staged`) ran on the 3 staged
  TS files with 0 errors; gitleaks reported no leaks. No push.

## Focused regressions (fresh, on the qualifying subject)

- C5 tests: `apps/vscode/src/sdk/aa0534c5.runtime-panel-capture.test.ts` (1) +
  `aa0534c5.measured-friction.test.ts` (5) → **6 passed (6)**, 0 failures
  (job `cmd_my6eqacj5tum9qh1`), no files written (capture OFF by default; the
  friction test writes only when `AA0534C5_W2_RECEIPT_DIR` is set).
- W3 strict comparator: 47/47 GREEN + 28/28 controls rejected for intended cause
  (job `cmd_my6emdyw0i1sabvj`); compiled oracle 47 rows (job `cmd_my6ekuo36wpf72q6`).
- W4 formal: fresh verify/audit (adapter 8/0 + audit 0; harness 5/0 + audit 0);
  11/11 mutants (job `cmd_my6en1p0pdq7rw7d`) + C5 sensitivity 2/2
  (job `cmd_my6epbchjrz7abaz`), baselines restored.

## SHA256SUMS

`w5-seal/SHA256SUMS` hashes the 25 qualifying-subject files (source + evidence),
no self/circular hash. Generated from the committed working tree.

## Readback

The 25 committed blobs of the qualifying subject are read back and compared to
`SHA256SUMS` (see readback result appended below / in the seal evidence).

## Host gates

`repository-hygiene` and `extension-typecheck` are SEPARATE host-verified ledger
items (executable_verification); they are run by the host on this committed
subject, not by this item. Status here: not asserted by W5.

## Frozen invariants

- PRODUCTION_DELTA = NONE (no tracked production blob modified).
- CORPUS_DELTA = NONE.
- EXISTING_FORMAL_MODEL_DELTA = NONE (C4 model/harness/campaign/evidence
  byte-identical; sha `389272f6…` unchanged).
- Untracked build artifacts (`*.correspondence-harness-py/` from `dafny run
  --target:py`) are intentionally NOT committed.
