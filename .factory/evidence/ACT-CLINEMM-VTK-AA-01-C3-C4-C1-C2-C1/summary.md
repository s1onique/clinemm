# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C1 — W1 + W2 cohort-1 evidence (D6)

## Subject
- SOURCE_HEAD: 400377a2dcc799eb4ac7ca4c5a09e0d94b3756bb (tree 6d8b9b6098355ec397daa57c641ace8b9d3e9275), main, clean tracked state at run time.
- Frozen model SHA-256 31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3 (unchanged; no proof rerun).
- Prior evidence root ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2/ SHA-256SUMS (30 entries) verified OK and preserved.

## W1 — canonical production-report join (committed c3ab5d7)
- Shared interpreter `aa01c3c4.production-mutants.report.ts`: `validateReportSchema` (rejects placeholder/synthetic JSON, inconsistent counters, setup failures), exact `designatedMatches` token identity (no prefix collision), `suiteFileResolvesUnder` binds report path under `.worktrees/aa01c3c4-pm-<runId>`, `countSkipped` counts todo, `suiteGreen`/`classifyKill` validate schema and trimmed tokens.
- Gate `aa01VerifyProductionDetail` accepts producer `skipped=0` rows, parses raw reports via `parseVitestReport`/`suiteGreen`/`classifyKill`, binds detail SUBJECT to receipt, binds receipt `AA01C3C4_PM_RUN_ID` to detail RUN, re-derives baseline/restore/case status from actual bytes.
- Synthetic fixture now emits schema-valid raw reports (synthetic positive control only).
- RED (observed, pre-fix gate in temp worktree @9350df0c): real-format receipt rejected AA01_EXTERNAL_GATE_RECEIPT (unexpected AA01C3C4_PM_RUN_ID key); placeholder report synthetic:true accepted as a kill. See w1-red-observed.txt.
- GREEN: gate suite 117 pass / 0 fail including 11 new W1 controls (w1-green.txt).

## W2 — cohort-1 isolated production mutants (committed source 400377a2)
Run `b1run1` (producer), SUBJECT_HEAD/TREE above, 3/3 KILLED, baseline+restore PASS (skipped=0 rows):
- PM-M04 (identity-equality always true) designated R16-2 -> R16_STALE_YES_CLEARED_FRESH_PENDING_B (RP-04)
- PM-M04-NO (same source mutation bc5e82d1...) designated R16-3 -> R16_STALE_NO_CLEARED_FRESH_PENDING_B (RP-04)
- PM-M05 (settlement does not clear pending slot) designated A09-3 -> A09_3_SETTLED_OCCURRENCE_SLOT_STILL_LIVE (RP-05)
Distinct source mutant hashes: PM-M04 and PM-M04-NO share mutant sha bc5e82d1... (one source transformation, two designated runs); PM-M05 mutant sha 093fca17... .

## Scoped canonical replay
- Replayed the genuine b1run1 receipt/detail/raw-report bytes through the actual lower-level validator `validateAa01GateReceipt` with an explicitly scoped registered subset {PM-M04,PM-M04-NO,PM-M05} and true HEAD/TREE: ACCEPTED 0d25cbfd733db28641af464b90de1d5831fdfffb4b3dc09ec37fd959fcc3b4bf (replay.out).
- Full-AA required-coverage guard still FAILS CLOSED: AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY.

## Scoped RP disposition
- RP-04 RESPONSE-IDENTITY: KILLED_CONCRETE_MUTANT (PM-M04, PM-M04-NO).
- RP-05 OWN-RESPONSE-COALESCING: KILLED_CONCRETE_MUTANT (PM-M05).
- RP-06/09/11/12/14 and SP-AUTO-IDENTITY-ORDER: NOT_ESTABLISHED in this ACT run.

## Source gates
- root `bun run verify:repository-hygiene`: PASS (20089 tracked paths, 0 ephemeral root fixtures).
- apps/vscode `bun run lint`: clean (2956 files, proto-lint ran).
- apps/vscode `bunx tsc --noEmit`: EXIT 0.

## Honest boundary
Local disposition C1-D6, NOT D1. Five scoped RPs (RP-06 residual, RP-09, RP-11 separate revival, RP-12, RP-14) and SP-AUTO-IDENTITY-ORDER remain unestablished. AA01 parent stays D6.
