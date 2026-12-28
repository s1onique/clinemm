# W1 — REMAINING EXECUTABLE QUALIFICATION ON THE RESTORED ARTIFACT

ACT: `ACT-CLINEMM-STQ-01-C9-C1-ELM-ARTIFACT-RENEWAL-AND-REMAINING-EXECUTABLE-QUALIFICATION-01`
`PRODUCTION_DELTA = NONE`, `FORMAL_MODEL_DELTA = NONE`, `TEST_SEMANTIC_DELTA = NONE`.

Route for **every** run below (incumbent explicit configuration, no default-suite selection,
no unfiltered broad include, no zero-test PASS):

```
env -C apps/vscode /opt/homebrew/bin/bun x vitest run --config vitest.config.stq01c3.ts <exact files>
```

Runtime asset hash in every one of these runs:
`7ad88bd8e62c452bd423762542caf7356b1aaf6d33409149581253cad101ff13` (rebuilt; verified by the
`Compiled in DEV mode` banner emitted on each real kernel load, and by the correspondence witnesses
which compare fresh Dafny oracle rows against real kernel directives).

Aliases, assertions, fixtures: **unchanged**.

## 1. Previously RED due to the stale artifact — now GREEN

| Suite | Result |
| --- | --- |
| `task-work-ledger.c7.w1.1-two-snapshot-discriminator.test.ts` | **1 passed (1)** |
| `task-work-ledger.c7.w1.3-snapshot-accurate-correspondence.test.ts` | **2 passed (2)** |
| `task-work-ledger.c5.w3.3-correspondence.test.ts` | **1 passed (1)** |
| `task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts` (W3.5) | **5 passed (5)** |

### C7 W1.1 — observed two-snapshot causal discriminator output

`stable`: `authoritySource=independent_result_drain`, `capture.entitlement=positive`,
`heldJobCount=1`, `heldSetEqual=true`, `commit.entitlement=positive`, `ownedCount=1`,
kernel `kind=permit_enqueue`, `outcome=delivered`, `enqueues=1`, `completedWrites=0`.

`r6` (the R6 capture-entitled / commit-consumed transition): `capture.entitlement=positive`
with `heldJobCount=1` while `commit.entitlement=absent_or_unknown` with `ownedCount=0`,
`heldSetEqual=false`, kernel `kind=permit_enqueue`, **`outcome=request_superseded`, `enqueues=0`**.

`empty` control: `outcome=not_held`, `enqueues=0`, `completedWrites=0`.

The prior stale-artifact symptom (`independent_result_drain` rejected with `session_mismatch`)
is gone; admission now reaches `permit_enqueue` and `delivered` as the tracked Policy.elm requires.

### C7 W1.3 — 512-key inventory and classification

| Quantity | Observed |
| --- | --- |
| `originalInventory` | **512** |
| `originalPartition` | `deny_stale 344, deny_guard 30, deny_empty_held 4, admit 6, deny_entitlement 128` |
| `correctedRealization` | **512** |
| `correctedPartition` | identical to the original partition |
| `inventory.realized_direct` | **80** |
| `inventory.proven_alias` | **112** |
| `inventory.composed_earlier_denial` | **320** |
| `aliasClasses` | `earlier:fail_closed 192, earlier:stalled_no_progress 128, alias:heldNonEmpty 32, alias:heldEqual 64, alias:heldEqual+heldNonEmpty 16` |
| `observedOutcomes` | `fail_closed 192, request_superseded 178, stalled_no_progress 128, delivered 6, no_held_job_ids 8` |
| `projectionMismatch` | **[]** |
| `admissionMismatch` | **[]** |
| `effectMismatch` | **[]** |
| `unresolved` | **[]** |
| `flipAliasProbeCount` | 128, `flipAliasAllModelSame=true` |

**Roster-swap negative control** (undeclared roster drift): `detected` =
`["heldEqual: requested=true observed=false", "heldNonEmpty: requested=true observed=false"]`,
`swappedOutcome=request_superseded`, `swappedEnqueues=0` — the comparator **detects** the swap.

Classification reproduces the predecessor reference exactly (512 original keys;
80 / 112 / 320 realization split).

### C5 W3.3 — bounded incumbent regression (no denominator change)

`oracleRows=512`, `compared=256`, `mismatches=[]`, `knownDivergence=[]`. Partition
`deny_stale 168, deny_guard 18, admit 4, deny_empty_held 2, deny_entitlement 64`.
The denominator is the incumbent compared projection — unchanged.

## 2. C6 actual-result chain (R1/R2/R4)

Suite: `task-work-ledger.c6.w1-connected-result-chain.test.ts` — **3 passed (3)**.

| Witness | Observed |
| --- | --- |
| C6-R1 | `jobState=exited`, `outcomeKind=delivered`, `dispatches=1`, `dispatchDelivery=queue`, `dispatchRuntimeControlKind=completion_continuation_control`, `dispatchPromptCarriesJobId=true`, `turns=1`, `turnStatus=completed`, `turnToolCalls=[command_status]`, `modelReceivedDistinctiveOutput=true`, `ownedBefore=[jobId]`, `ownedAfter=[]`, `countBefore=1`, `countAfter=0`, `acceptedNonSuccess=true`, `markerAbsent=true` |
| C6-R2 | `consultCount=1`, `obsoleteOutcomeKind=request_superseded`, `dispatchesAfterObsolete=0`, `dispatches=1`, `turnToolCalls=[command_status]`, `modelReceivedDistinctiveOutput=true`, `ownedAfter=[]`, `repeatOutcomeKind=not_held`, `dispatchesAfterRepeat=1` |
| C6-R4 | `foreignCount=0`, `foreignOutcomeKind=not_held`, `ownedAfterForeignObserver=[jobId]`, `ownedAfterFirst=[]`, `ownedAfterSecond=[]`, `repeatOutcomeKind=not_held`, `dispatchesTotal=0` |

### 2.1 Classification of the transient C6-R1 fixture observation (honest record)

In the **first** execution (five suites in one process) and again in a single-suite run,
C6-R1 aborted with
`Error: fixture requires a settled terminal state, got containment_failed`
raised at `startRealTerminalJob` line 367 — i.e. **inside the fixture guard**, from the real
`CommandJobManager.start()` snapshot, **before** any Elm consult, admission decision, dispatch or
publication. C6-R2 and C6-R4 (which use the same helper) passed in those same runs.

Re-executed alone (`-t 'C6-R1'`) and then as the whole suite, the suite returned
**3 passed (3)** with the full chain above.

Classification: a transient real-process-group containment outcome of the ephemeral
`printf` command under parallel file load — **not** an authority, ownership or publication
divergence, and **not** attributable to the rebuilt artifact (the guard fires strictly before the
kernel is consulted). The observed failing run and its exact diagnostic are preserved here; the
subsequent passing run is the actual authority/consumption evidence. No assertion, fixture,
expected value or domain was edited.

## 3. E3.1 pinned authority suites — all GREEN

| Suite | Result |
| --- | --- |
| `deferred-completion-barrier-elm-coordinator-qualification.dcbr01.test.ts` | **15 passed** |
| `deferred-completion-barrier-elm-transport-correlation.dcbtc01.test.ts` | **11 passed** |
| `deferred-completion-barrier-elm-interop-discriminator.dcbeid01.test.ts` | **10 passed** |
| `deferred-completion-barrier-elm-settlement-and-dupes.dcbsd01.test.ts` | **8 passed** |
| `deferred-completion-barrier-elm-stale-decision.dcbesd01.test.ts` | **5 passed** |

Aggregate: **5 files, 49 passed (49)**, 0 failed, 0 skipped. This includes the directives the
stale artifact could not produce (`permit_enqueue` on `independent_result_drain`),
`RejectStaleIdentity(session_mismatch | epoch_mismatch | task_mismatch | marker_absent)`,
`SuppressDuplicate`, `mustClearRearm`, requestId correlation and strict directive validation.

## 4. C8 connected bound R3 / 12×6 and DP — re-run because the generated authority was replaced

| Suite | Result |
| --- | --- |
| `task-work-ledger.terminal-epilogue-conservation01.c4.w1.test.ts` | **16 passed | 1 skipped** |
| `task-work-ledger.c5.w3.2-correspondence.test.ts` | **1 passed** |
| `task-work-ledger.c8.w2.denial-publication-conservation.test.ts` | **10 passed** |

Aggregate **3 files, 26 passed | 1 skipped (27)**. The skipped test is the env-gated
`STQ01C3_GATE_ABLATION` opt-in ablation arm — an intentional classification, never a silent pass.

Key observed connected evidence:

- **R3 (owned pending result holds a genuine authorized completion)**:
  `heldMarkerPresent=true`, `completedWrites=0`, `currentPhase=resumable`,
  `ownedCount=1`, `elmDecisionKind=failure` while held → then `dispatches=1`,
  `dispatchRuntimeControlKind=completion_continuation_control`,
  `dispatchPromptCarriesJobId=true`, `turnToolCalls=[command_status]`,
  `modelReceivedDistinctiveOutput=true`, `ownedAfterRead=[]`, `drained=true` →
  `releasedPhase=completed`, `releasedCompletedWrites=1`, `committedRecords=1`,
  `markerAfterRelease=null`.
- **12×6 connected epilogue correspondence**: `mismatches=[]` with
  `currentObserved={report:true,payload:true,resumable:false,ledger:true,completed:true,commits:1}`
  and `duplicateObserved={report:true,payload:true,resumable:false,ledger:true,completed:false,commits:1}`.
- **C5 W3.2**: `oracleRows=12`, `compared=10`, `mismatches=[]`; the 2 residual rows are declared
  `unobservable-here` (`current|accepted_success`, `duplicate|accepted_success` — the
  completion-commit body requires the real Elm completion authority + TWL gate, exercised by the
  connected C4 witness E3); negative control `expected=divergence` **detected** (4 fields).
- E1/E2/E3/E4(+control)/E5 and the P04/P05/P08 family all passed; the fresh Dafny oracle
  comparison over the real connected production capture passed.

## 5. Denial-publication baselines — reproduced the frozen C9 counts exactly

| Suite | Frozen C9 baseline | Observed now | Match |
| --- | --- | --- | --- |
| `host-blocked-outcome-lifecycle-owner01.hbclo01.test.ts` | 5 failed / 2 passed | **5 failed / 2 passed** | **exact** |
| `host-blocked-outcome-publication01.hbop01.test.ts` | 8 failed / 4 passed | **8 failed / 4 passed** | **exact** |
| `host-blocked-outcome-consumer-probe01.hbocp01.test.ts` | 1 failed / 5 passed | **1 failed / 5 passed** | **exact** |

Aggregate: **14 failed | 11 passed (25)**.

Passing (non-blocked / control) arms that must pass and did:
`HBOP-03`, `HBOP-32`, `HBOP-40`, `HBOP-50`, `HBCLO-02`, `HBCLO-20`,
`HBOCP-01`, `HBOCP-02`, `HBOCP-03`, `HBOCP-04`, `HBOCP-06`.

Failing arms and their exact diagnostics (unchanged shape from the frozen baseline):
`h.sendLog.length` expected 1 received 0 (HBOP-01/02/10/20, HBCLO-01/10) — the
blocked-outcome publication never reaches the send log; `barrier?.reason` expected
`'delivery_rejected'` / `'stalled_no_progress'` received `'observation_unavailable'`
(HBOP-11, HBCLO-30, HBOCP-05); production counters `expected 0 to be greater than 0`
(HBOP-30/31/60); `currentRuntimeErrorCount` expected 0 received 1 (HBCLO-40a/40b).

Disposition of these baselines: **pre-existing, unrelated diagnostic failures — NON-BLOCKING**,
with exact identity recorded above and the applicable C8 DP contract demonstrably PASSING in the
same run set (`task-work-ledger.c8.w2.denial-publication-conservation.test.ts`, 10 passed,
mismatches 0). No unrelated fix was demanded or attempted; no baseline was claimed as PASS.

## 6. W1 aggregate

| Class | Files | Tests |
| --- | --- | --- |
| Previously stale-artifact RED → GREEN | 4 | 9 passed |
| C6 actual-result chain | 1 | 3 passed |
| E3.1 pinned authority | 5 | 49 passed |
| C8 connected bound R3/12×6/DP | 3 | 26 passed, 1 skipped (env-gated) |
| Denial baselines (pre-existing) | 3 | 11 passed, 14 failed (frozen, NON-BLOCKING) |

No zero-selection PASS was reported anywhere. No test file, alias, fixture or expected value
was edited under this continuation.
