# ACT-CLINEMM-VTK-09-EPOCH-PUBLICATION-FENCING-01 — terminal report

## Decision block

```
ACT_ID=ACT-CLINEMM-VTK-09-EPOCH-PUBLICATION-FENCING-01
TERMINAL_DISPOSITION=D4 VTK09_PRODUCTION_FENCING_DEFECT_ESTABLISHED_REPAIR_INCOMPLETE (bounded repair landed; full V3 canonical closure not achieved)
ENTRY_HEAD=1e858c3f9c3fd7c638049c331bfbe1866ceadc46
ENTRY_TREE=622c6fb1a4a01fe660c4efe0c0f2b2efc2704be4
SUBJECT_HEAD=9b0257354bf3c9d9afb8884fe478275384614b08
SUBJECT_TREE=ff5c2712e3af3ae68f4c86bcee1c97701c048431
E8_CUSTODY=.factory/evidence/ACT-CLINEMM-E8-LEGACY-WRITER-NECESSITY-QUALIFICATION-01 (retirement-contract.md; WR-018 clearTask) — preserved, unmodified
SELECTED_PRODUCTION_AUTHORITY=PublishedTaskStateStore.capture — apps/vscode/src/sdk/published-task-state.ts:202-242
AUTHORITATIVE_INPUT_BINDING=identity (sessionId+taskId) from non-enumerable carrier attached at snapshot construction (SdkController.ts:9728); epoch + stateVersion from the SUBMITTED ExtensionState (SdkController.ts:9010-9032); write after await sendStateUpdate (flushStateToWebview :8928-8966)
DECLARATION_CLOSURE=apps/vscode/src/sdk/published-task-state.ts (PublishedTaskState/PublishedTaskStateStore.capture/invalidate + freezeRecord); read fence control-seam-authority.ts projectControlSeamTaskState
PUBLICATION_APPLICATION_BOUNDARY=PublishedTaskStateStore.capture (single synchronous decision+write, one authoritative transition)
QUALIFIED_DOMAIN=finite: identity strings {sA,sB,sC}/{tA,tB,tC}; epoch {3,4,5}; stateVersion {99,100,101}; 3^8 = 6561 cases
F01_F11_DISPOSITIONS=F01 PASS(lemma+correspondence); F02 DEFECT(repaired)+PASS post-repair; F03 PASS(lemma); F04 DEFECT(repaired)+PASS; F05 PASS(lemma); F06 PASS(lemma); F07 NOT_MODELED(invalidate separate); F08 PASS(lemma Apply conserves); F09 PARTIAL(read-fence observation only); F10 NOT_EXHAUSTED(JS number domain); F11 NOT_PROVED(no trace composition)
DAFNY_PROOF_COUNTS_AND_EXIT=12 verified, 0 errors (dafny verify, exit 0)
CORRESPONDENCE_EXPECTED_EXECUTED_MATCHED=6561/6561/6561 (byte-identical; 0 diff lines)
PRODUCTION_WITNESSES=REAL_PRODUCTION_SEAM: w1-probe.ts (P1-P6), w1-discriminator.ts (A1/A2/B1/B2/CONSEQ); vtk09 vitest regression (5 tests)
MODEL_MUTANTS_EXPECTED_KILLED=3/3 (M01 5 errors, M02 5 errors, M04 1 error)
PRODUCTION_MUTANTS_EXPECTED_KILLED=1/1 (M02 re-nest -> 2/5 vtk09 tests fail)
CANONICAL_QUALIFICATION=NOT_REGISTERED in incumbent vtk-qualify roster (GATE_IMPLEMENTATION_DELTA=0); repository-hygiene PASS exit 0; extension check-types PASS exit 0
GATE_IMPLEMENTATION_DELTA=0
PRODUCTION_DELTA=1 file (published-task-state.ts, epoch fence hoisted) + 1 regression test + 1 Dafny model + 1 differential driver
REPAIR_CAUSAL_DISPOSITION=EXECUTABLE_RED_ESTABLISHED + CAUSAL_DISCRIMINATOR + ABLATION (M02)
ASSURANCE_LEVEL=V3-partial (verified kernel + byte-identical executable correspondence + seam witnesses; canonical gate registration + F07/F09/F10/F11 frontier open)
UNQUALIFIED_PUBLICATION_PATHS=TurnStateTracker/setWithWriter (no epoch compare), marker.epoch coordinator checks, SdkController expectedEpoch checks
LIVE_QUALIFICATION=NOT_EXECUTED
V4_REFINEMENT=NOT_ESTABLISHED
V5_COMPOSITION=NOT_ESTABLISHED
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-VTK-09-EPOCH-PUBLICATION-FENCING-01/
```

## What is genuinely established

1. **Defect (RED) at a real production kernel.** `PublishedTaskStateStore.capture`
   nested the I5 epoch fence (`record.epoch < current.epoch -> reject`) inside
   `if (sameIdentity)`. A superseded identity's older-epoch publication was
   therefore ACCEPTED and replaced the newer identity's fenced record. Reproduced
   by `w1-probe.ts` P5 (got=true want=false) and `w1-discriminator.log` A1.
2. **Causal discriminator.** A1 (different identity, older epoch) accepted vs A2
   (same identity, older epoch) rejected — the discriminant is the identity
   scope operand. CONSEQ shows the current owner's projection goes from defined
   to `undefined` after the stale delivery.
3. **Bounded repair.** Epoch fence hoisted out of the identity scope. RED→GREEN
   verified (`w1-probe.post-repair.log`, `w1-discriminator.post-repair.log`),
   controls conserved (P3 successor epoch, P6 owner change, B2 same-identity
   newer version). Incumbent suites: 43 tests pass; new vtk09 regression 5 pass.
4. **Formal model.** `tools/formal-verification/verification/vtk09.publication-fence.dfy`
   — 12 verified, 0 errors. Universal lemmas F01–F06 + defect-reproduced lemma.
5. **Executable correspondence.** Dafny model compiled to JS and executed
   (formal reference) vs the REAL production `PublishedTaskStateStore` over the
   6561-case finite domain: byte-identical (`correspondence.diff` empty).
6. **Mutants.** Model M01/M02/M04 killed by Dafny; production M02 killed by the
   vtk09 regression.

## What remains beyond the qualified boundary (reopen conditions)

- **F11 sequence composition**: only per-step transitions modelled; traces not
  proved. Reopen with a trace-invariant proof in the incumbent gate.
- **F07 reseed**: `invalidate()` is a separate transition; not modelled.
- **F10 numeric domain**: JS number safe-integer/NaN/Infinity/fractional cases
  are admitted by capture's guards but not exhaustively modelled.
- **F09 provenance / read fence**: `projectControlSeamTaskState` observed only;
  not modelled formally.
- **Canonical gate registration**: the incumbent `vtk-qualify.ts` roster is
  unchanged (delta 0). To reach D1, register vtk09 as a kernel target with a
  frozen model-SHA and mutation roster and run `qualify.sh`.
- **Other publication paths** (TurnStateTracker, coordinator marker.epoch,
  expectedEpoch) are outside this selected closure.
