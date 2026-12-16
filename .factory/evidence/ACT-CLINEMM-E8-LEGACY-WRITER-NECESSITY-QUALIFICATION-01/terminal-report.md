# E8-LWNQ-01 — Terminal report

## A. Identity

```
ACT_ID                        ACT-CLINEMM-E8-LEGACY-WRITER-NECESSITY-QUALIFICATION-01
TERMINAL_DISPOSITION          D1_E8_LEGACY_WRITER_RETIREMENT_BOUNDARY_QUALIFIED

ENTRY_HEAD                    f20d69f3eb3f269976c25f427af6d9a2fb72630f
ENTRY_TREE                    bdeb04b82d2aaff270d9fe868740621797be41b4

FINAL_HEAD                    (git log -1 of the evidence commit; see delivery note)
FINAL_TREE                    (recorded on delivery)
FINAL_WORKTREE_STATUS         clean apart from this ACT's own evidence directory
PROTECTED_STATE_CONSERVED     YES - both stashes (cb839fdf, 7e501263) untouched; no branch
                              switch, no reset, no rebase, no stash pop
OUTSTANDING_EXECUTION_OBLIGATIONS  none - both executable child gates pass on the committed
                              subject; no successor work was initiated
```

## B. Writer inventory

```
PHYSICAL_MUTATION_METHODS              2 declarations, 1 commit boundary
                                       (setWithWriter IS the boundary; set() delegates to it;
                                        no other setter, no direct field mutation outside the
                                        class, snapshot construction is read-only)

DIRECT_TRANSITION_REQUEST_SITES        19 setWithWriter calls + 3 untagged set() calls
                                       (6482, 6600, 6601) = 22 in SdkController.ts

INDIRECT_TRANSITION_REQUEST_SITES      7 setTurnPhase injection wirings feeding 40
                                       coordinator-side invocation sites
                                       (interaction 10, session-event 15, task-control 4,
                                        task-start 2, mode 1, compaction 1, cloud 7)

DISTINCT_LOGICAL_WRITER_IDENTITIES     45 union members incl. the sentinel (44 real)
                                       -> 25 inventory records after grouping

UNTAGGED_LEGACY_CALLERS                4 production sites:
                                         3492 (cloud wiring, dynamic)
                                         6482 (idle duplicate)   <- RETIRED CANDIDATE
                                         6600 (error, deliberate seq advance)
                                         6601 (error, deliberate seq advance)
                                       (5 further textual matches are COMMENTS, not writes)

INITIALIZATION_WRITERS                 WR-003
CANONICAL_TRANSITION_WRITERS           WR-001/005/006/007/008/009/011/014/015/016/021/022
TRANSITION_ADAPTERS                    WR-004/010/013
POLICY_DECISION                        WR-012/025
COMPATIBILITY_WRITERS                  WR-002 (alias), WR-019, WR-020
DUPLICATE_REQUEST_CANDIDATES           WR-018 (SELECTED - proved dispensable)
COMPETING_AUTHORITY_CANDIDATES         none established as a competing RUNTIME authority;
                                       WR-018 competes only with its own sibling for the same
                                       decision and loses information doing so
UNRESOLVED_WRITERS                     none in scope
```

**Overlap note (these are NOT one partition):** `WR-018` is simultaneously an untagged legacy
caller, a duplicate request candidate and the selected target. `WR-002` is both a physical

## C. Authority findings

| Family | Decision owner | Physical commit owner | Publication owner | Observation consumers | Potential redundancy |
| --- | --- | --- | --- | --- | --- |
| Task start | SdkTaskStartCoordinator | WR-001 | postStateToWebview | telemetry, webview | none (exactly-one-streaming pinned) |
| Model streaming | controller / interaction coordinator | WR-001 | postStateToWebview | telemetry, webview | none |
| Tool approval | SdkInteractionCoordinator | WR-001 | postStateToWebview | webview | none |
| Completion | SdkSessionEventCoordinator + Elm kernels | WR-001 | postStateToWebview / BCB release | telemetry, webview | none |
| Cancellation | SdkController.cancelTask | WR-001 | postStateToWebview | straggler guard (currentWriterId) | none - writer identity is a CONTRACT |
| Background settlement | session-event coordinator + Elm kernels | WR-001 | postStateToWebview | webview | none |
| Follow-up | SdkFollowupCoordinator | WR-001 | postStateToWebview | webview | none (guarded) |
| **Clear / reset** | **SdkController.clearTask** | **WR-001 (twice)** | **postStateToWebview (once)** | **telemetry (twice), ring** | **YES - WR-018 duplicates WR-017** |
| Checkpoint restore | controller / compaction coordinator | WR-001 | postStateToWebview | webview | none (different events) |
| Epoch reseed | resetMessageTranslatorAndFence | WR-001 | postStateToWebview | telemetry epoch gate | none |

**Tracker properties protected (CONFIRMED not diagnostic-only):** sequence minting on every write;
committed writer identity (read at `sdk-session-event-coordinator.ts:4726` and `:5601` to classify
a committed `resumable`); committed epoch delivered as the listener's 3rd argument and consumed by
`TaskTelemetryTracker.observeTurnPhase` for stale-epoch rejection; message anchoring; listener
ordering over a copied array; observer exception isolation; same-phase notification; state
publication; downstream lifecycle decisions.

## D. Selected candidate

```
SELECTED_CANDIDATE        S02-DUP-CLEARTASK-IDLE (WR-018)
CURRENT_SOURCE_SEAM       apps/vscode/src/sdk/SdkController.ts:6482
PROTECTED_INVARIANT       committed writer provenance + committed epoch of the
                          task-termination idle publication
BASELINE_RESULT           2 idle publications; final writer unknown-legacy-writer;
                          final epoch undefined; final seq 4; 2 subscriber deliveries
ABLATION_RESULT           1 idle publication; final writer controller-clear-task;
                          final epoch 0; final seq 3; 1 subscriber delivery
CONTRACT_SENSITIVITY      PHASE insensitive (idle both ways). PROVENANCE SENSITIVE: the
                          baseline DESTROYS writer and epoch. SEQUENCE sensitive by exactly
                          one authorized mint. OBSERVER sensitive by one delivery.
NECESSITY_DISPOSITION     REMOVAL_CONSERVED
RETIREMENT_READINESS      READY_FOR_BOUNDED_RETIREMENT
```

## E. Conservation

```
PHASE_CONSERVATION               CONSERVED (executed)
SEQUENCE_CONSERVATION            AUTHORIZED_DELTA -1 mint; monotonicity intact (executed)
WRITER_PROVENANCE_CONSERVATION   IMPROVED (executed - sentinel eliminated)
EPOCH_CONSERVATION               IMPROVED (executed - 0 preserved instead of erased)
OBSERVER_CONSERVATION            IMPROVED (executed - 1 delivery instead of 2)
PUBLICATION_CONSERVATION         CONSERVED (structural: postStateToWebview runs once, after
                                 both writes, in both variants)
DOWNSTREAM_DECISION_CONSERVATION CONSERVED (structural: no consumer binds a clearTask seq;
                                 currentWriterId becomes MORE accurate, not less)
PERMANENT_PRODUCTION_SOURCE_DELTA 0  (ablation restored; worktree clean)
```

**Structural vs executed:** phase, sequence, provenance, epoch and observer conservation are
EXECUTED differential observations. Publication and downstream-decision conservation are
STRUCTURAL (source-traced), because no live dogfood run was permitted (W8).

method and a compatibility writer. `PHYSICAL_MUTATION_METHODS`, `DIRECT_TRANSITION_REQUEST_SITES`
and `DISTINCT_LOGICAL_WRITER_IDENTITIES` are three deliberately separate cardinalities (ACT §5.3).

**Historical reconciliation:** HRE-02 recorded "34 mutation sites". At ENTRY_HEAD the controller
holds 22 direct sites + 7 wirings (plus coordinator invocation sites), so the historical number is

## F. Executable verification

```
BASELINE_TEST_RESULT      6 files: 4 pass / 2 fail; 164 tests: 161 pass / 3 fail
NECESSITY_WITNESS_RESULT  exit 0; 2 publications -> 1; writer sentinel -> controller-clear-task;
                          epoch undefined -> 0; seq 4 -> 3
NEGATIVE_CONTROL_RESULT   differential on 5 independent observables; the witness genuinely
                          distinguishes the two subjects
FINAL_TEST_RESULT         identical to baseline (161 pass / 3 fail) - 0 regressions
TYPECHECK_RESULT          bunx tsc --noEmit -> exit 0, no diagnostics
REPOSITORY_HYGIENE        PASS: 17940 tracked paths, 0 ephemeral root fixtures
```

**Pre-existing failures (reported, NOT caused by this ACT, NOT repaired here):**
1. `SdkController.test.ts > SDK remote-config coordination > does not enter task startup until initial remote config is ready`
2. `wprov.test.ts > WPROV07.1: writerId union fully reconciles with production call sites`
3. `wprov.test.ts > CMD02.1: registry declares both constants with the correct id-suffix`

Established identical across three runs: baseline-with-probe, ablation-with-probe,
clean-tree-without-probe.

## G. Recommendation

```
E8_DIRECTION                      A - INCREMENTAL WRITER RETIREMENT
QUALIFIED_RETIREMENT_CANDIDATES   1 (S02-DUP-CLEARTASK-IDLE)
FIRST_SUCCESSOR_SCOPE             ACT-CLINEMM-E8-LEGACY-WRITER-RETIREMENT-01
                                  Retire the single untagged idle write at
                                  SdkController.ts:6482 in clearTask(), add the 6 conservation
                                  assertions, and nothing else.
ESTABLISHED_REMAINING_OBLIGATIONS
                                  (i)   WR-019 untagged cloud wiring retagging - REQUIRES_CAUSAL_CAPTURE
                                  (ii)  WR-020 same-phase seq-advance write - REQUIRED_WRITER
                                  (iii) the 3 pre-existing failing tests - separate concern
```

**Direction A over B/C/D on evidence:**
- Not **B** (decision consolidation): the only redundancy found is a literal duplicate *request*,
  not duplicated decision *logic*; routing to a policy kernel would invent a framework for one line.
- Not **C** (retain everything): one request is demonstrably dispensable and information-destroying.
- Not **D** (broader migration): no consequential ownership CONFLICT was established; every other
  writer protects a distinct, independently justified invariant.

## H. Limitations

1. `41-legacy-writer-inventory.csv` does not exist in the HRE-02 evidence directory (the real records
   are `20-capability-family-inventory.jsonl`, `30-authority-inventory.jsonl`,
   `21-capability-survival.csv`). This inventory was therefore built from source at ENTRY_HEAD.
2. `docs/architecture/elm/task-state-migration-board.md` is not in the working tree; its E8 definition
   was taken from HRE-02's quotation. Not restored (retired-board invariant).
3. No LIVE dogfood observation (forbidden by W8). Evidence classes used: `REAL_PRODUCTION_SEAM`,
   `SYNTHETIC_REAL` (real production classes composed through a dependency-injected `this` shaped
   like the incumbent harness) and `STRUCTURAL`.
4. Publication and downstream-decision conservation are STRUCTURAL, not executed.
5. The probe was temporary and removed; observations are recorded verbatim in
   `necessity-witnesses.json`. No executable witness was retained, because a test asserting the
   DEFECT would have to be rewritten by the successor anyway.
6. Coordinator-side invocation counts (10/15/4/2/1/1/7) are textual occurrence counts, not a
   proven-complete dynamic reachability analysis.

## Conservation gate (W8)

```
PERMANENT_PRODUCTION_SOURCE_DELTA=0
PRODUCTION_CONFIGURATION_DELTA=0
NEW_RUNTIME_AUTHORITIES=0
NEW_FEATURE_FLAGS=0
E9_EFFECT_CHANNEL_REINTRODUCED=false
TEMPORARY_DIAGNOSTIC_SCAFFOLDING_RETAINED=none
VSIX_PACKAGED=no
LIVE_DOGFOOD_LAUNCHED=no
```

not a current acceptance constant. Reported, not treated as truth.
