# ACT-CLINEMM-TDP-02-C3 — Frozen-Subject Executable Qualification Closure

- ACT_ID: `ACT-CLINEMM-TDP-02-C3-FROZEN-SUBJECT-EXECUTABLE-QUALIFICATION-CLOSURE-01`
- TERMINAL_DISPOSITION: **D1 TDP02_C3_FROZEN_SUBJECT_SOURCE_QUALIFIED**
- Repository: s1onique/clinemm — branch `main`, date 2026-12-20

Evidence classes: `REAL_PRODUCTION_SEAM` (real kernel/coordinator/store/session-host/export),
`SYNTHETIC_REAL` (real module driven by deterministic harmless fixtures),
`SYNTHETIC` (pure module), `STRUCTURAL` (source inspection), `LIVE` (none).
No provider, GUI, external system or paid run was used.

## 1. Custody / frozen subject

- ENTRY_HEAD `8ee1847d2a389078eb33bc2240fbf0756d3597ac`, ENTRY_TREE `ad5596f3371591bf3c666e6509e7585a0e9818ee`.
  Worktree was clean tracked/staged, no protected stashes, no active git op.
- C2 custody: `.factory/evidence/ACT-CLINEMM-TDP-02-C2-COMPOSED-TIMELINE-QUALIFICATION-CLOSURE-01/`
  `SHA256SUMS` verified OK (receipt `receipts/c2-manifest-verification.log`, exit 0).
  C2's declared `SUBJECT_HEAD 17eb73c9` is not an ancestor of this checkout; its reconciled
  rebased equivalent is `c2c8bd7cd`. All frozen production blobs are byte-identical to the
  C2-declared identities (reconciled subject, no cherry-pick/force/reset).
- SUBJECT_HEAD (ACT-owned tests only): `8c186f269a6866984eb89f85f58e01552ab3e78e`
  SUBJECT_TREE `61916cfdbdc4e3f5f2c10f3ee024786ddf413554`.
- Frozen production blob inventory: `receipts/frozen-production-blob-inventory.txt`
  (`git hash-object` == `HEAD:path` for all 18 frozen paths). Key identities:
  `evolution-timeline.ts 8b948e5036b986780b9288450e958cc36380b395`,
  `coordinator.ts ebb2a781`, `session-host.ts bca3058a`, `allocation-evidence.ts 29ad6f38`,
  `committed-decomposition.ts 46f72310`, `tdp02c1.evolution-timeline-contract.dfy 2ebedfd7`,
  `tdp02c1.formal-verify.ts db01c0a5`.
- **PRODUCTION_RUNTIME_DELTA=NONE** — only two new test files; no runtime file changed.

## 2. Executed witness groups (all GREEN)

New test files (10 tests):
- `apps/vscode/src/sdk/__tests__/task-work-ledger.evolution-timeline.tdp02c3.test.ts` (8)
- `apps/vscode/src/sdk/__tests__/task-work-ledger.evolution-timeline.tdp02c3-noninterference.test.ts` (2)

### C3-Q01 — core families, initialize and recovery (4 tests)
| Witness | Real authority outcome | Event family / class / endpoints | Snapshot rev | Class |
| --- | --- | --- | --- | --- |
| initialize success | `TaskWorkLedgerCoordinator.open` commits from origin 0 | `initialize` / `committed_acknowledged` / 0→1 | 1 | REAL_PRODUCTION_SEAM |
| core lifecycle | checkpoint, request_verification, consume_verification, attest_semantic_completion, select_item, decompose_item through the real coordinator | unique aliases, contiguous committed revisions, `projectCommittedDecomposition` revision match | final committed | REAL_PRODUCTION_SEAM |
| initialize failure | `fail_before` rejected + re-open initializes; `lose_ack` durable-but-failed open → later open reports `baseline_loaded` / `partial_history` / `restored_baseline_prior_history_unknown` | reconciliation classes as actual source defines | as observed | REAL_PRODUCTION_SEAM |
| failed-ack adoption / not-applied | one `committed_reconciled` at rev 2 (`commit_unresolved` candidateRevision 2); `reconciliation_not_applied` + single re-drive commits [1,2] | candidateRevision kept separate from committed endpoint | 2 | REAL_PRODUCTION_SEAM |

Reused by exact subject correspondence (C2, re-run in receipt): acknowledged initial/additive
breakdown, direct selection/round.

### C3-Q02 — observation noninterference (2 tests)
Same benign real coordinator/store scenario under `normal | disabled | throw_record | throw_freeze`
(recorder module wrapped by `vi.mock`, authority never mocked). Authority outputs compared
independently: operation kinds, committed revision, `authorityView`, canonical
`projectTerminalTelemetry`, durable revision, store write/read counts, `needsReconciliation` —
identical across modes. Retained-capture freeze failure yields `evolutionTimeline: null` plus
`TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_FREEZE_FAILED`; no `"available":false` union
in the record. No extra model invocation, store write, retry, blocking or snapshot read.
No diagnostic-induced authority change observed (no P0).

### C3-Q03 — retention, lifecycle, legacy, multibyte export
- **Q03-A (SYNTHETIC_REAL)**: real recorder with `retainedCap: 3` and 7 accepted events →
  retained 3 + evicted 4 = unique 7; tight whole-record budget keeps
  `emitted + omitted = retained`, `emittedHistory`/`taskHistory = partial`, never complete;
  budget below minimum envelope → `applyEvolutionTimelineBudget` unavailable and the real
  builder emits `evolutionTimeline: null` +
  `TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_BUDGET`.
- **Q03-B (REAL_PRODUCTION_SEAM)**: live capture → `proposeBreakdown` + real `suspend`/`resume`
  → `disposeTaskWorkLedgerBinding` → retained capture; asserts snapshot origin/revision,
  scope sessionId/taskId/observationEpoch binding, prior-capture immutability after later
  operation and consumer mutation, mismatched retained-pair refusal, real bundle export of
  the retained window, and rebind → `baseline_loaded` / `partial_history` with no prior
  committed events. After new-binding advance, stale cut is refused for live
  (`snapshot_cut_mismatch`) and retained (no stale fallback).
- **Q03-C (SYNTHETIC_REAL legacy fixtures)**: version-faithful v1 and v2 allocation evidence
  passed through the real inventory + export bundle + ZIP writer. Exported member keeps
  `schemaVersion` 1/2, has NO timeline field (explicit missing, never null-as-zero/complete),
  v1 has no graph, v2 preserves the C1 graph (`classifyCommittedDecompositionSchema = "v2"`,
  deep-equal).
- **Q03-D (REAL_PRODUCTION_SEAM multibyte)**: multibyte session scope + model-authored title
  canary; exported timeline member readable from real ZIP, UTF-8 byte length strictly greater
  than UTF-16 length, equals `exactUtf8ByteLength`, within `exportByteBudget`; no raw canary
  in timeline or graph; timeline `snapshotRevision` and TEL-03 `committed.ledgerRevision`
  equal the independent coordinator committed revision.

### C3-Q04 — manual vs automatic export route
Actual user-facing entrypoints: `apps/vscode/src/extension.ts` (`captureManualIncident` /
`clearManualIncidents`), `apps/vscode/src/core/controller/ui/reportTaskProblem.ts`
(`runAutomaticIncidentExport`), `apps/vscode/src/hosts/vscode/diagnostics-quick-pick.ts`
(`writeAutomaticIncidentExport`). `runAutomaticIncidentExport` calls
`prepareAutomaticIncidentExport` then `writeAutomaticIncidentExport` →
`writeAutomaticIncidentZip`; the quick-pick route calls `writeAutomaticIncidentExport` on the
prepared bundle; C2-style direct flow calls `writeAutomaticIncidentZip` on the prepared
bundle — one shared serialization/ZIP seam. Executed discriminator: the automatic route
(real ZIP) and the quick-pick route on the same real incident produce deep-equal exported
`evolutionTimeline` and `committedDecomposition` members (schemaVersion 3). No distinct
manual serializer exists (structural source finding, not a guessed feature).

## 3. Formal regression

- Dafny `4.11.0`, `dafny verify verification/tdp02c1.evolution-timeline-contract.dfy`:
  exit 0, **40 verified, 0 errors** (`receipts/dafny-verify.log`).
- `tdp02c1.formal-verify.ts` correspondence harness: exit 0, `allRowsPass: true`
  (11 rows) on the actual subject (`receipts/tdp02c1-formal-verify.rerun.out`,
  `receipts/exit-formal-harness.txt`).
- Formal status: PROVED_ABSTRACT_CONTRACT. Runtime status: EXECUTED_PASS for the mapped
  core routes above (not a claim that TypeScript is formally verified). No new Dafny model
  or theorem was added.

## 4. Gates and observed exits

- New + focused C1/C2 + TEL-03/TDP-01-C1 regression: **7 files, 51 tests passed**
  (`receipts/vitest-new-and-regression.log`, exit 0).
- Extension typecheck `bun run check-types`: exit 0 (`receipts/extension-typecheck.log`).
- Scoped biome lint on both new test files: exit 0 (`receipts/scoped-lint.log`).
- Repository hygiene `bun run verify:repository-hygiene`: exit 0, 23122 tracked paths
  (`receipts/repository-hygiene.log`).
- `git diff --check`: exit 0 (`receipts/git-diff-check.txt`).

## 5. Terminal fields

- LIVE_QUALIFICATION=PENDING_OPERATOR
- PUSH_RELEASE_VSIX_GUI_LIVE_EXECUTION=NOT_EXECUTED
- NEXT=TDP03_ELIGIBILITY_REVIEW_ONLY_AFTER_D1_ACCEPTANCE
- Unavailable/NOT_APPLICABLE: no graph join (existing `graphJoin: unavailable`); no separate
  manual serializer (source-based NOT_APPLICABLE); no live provider/GUI run.
- Remaining limitations: evidence is SYNTHETIC_REAL/REAL_PRODUCTION_SEAM on harmless
  fixtures; no live model or operator deployment qualification. Reopen condition: a
  reproducible P0 diagnostic-induced authority change or a material unexecuted required
  witness discovered against this exact subject.

