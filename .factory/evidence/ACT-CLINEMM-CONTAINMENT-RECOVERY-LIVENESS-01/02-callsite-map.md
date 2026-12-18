# W0 — producer -> identity -> consumer -> observable matrix

All paths are in `apps/vscode/src/sdk/` unless noted. Every symbol below exists at
ENTRY_HEAD and at the incident source `6bee5b8a` (which is ancestral and unchanged on
this path).

| # | Stage | Producer (path:symbol) | Identity carried | Consumer / observable |
|---|---|---|---|---|
| 1 | Job admission + containment failure classification | `command-job-manager.ts` `finalize()` (state overwrite to `containment_failed` at ~L3290; BJLA capture `containment_failure_classified` ~L3319) | `jobId`, `ownerSessionId`, `pgid`, `pid`, `postcondition`, `osErrorCode`, `containmentFailed`, `managerInstance` | BJLA ring `getBackgroundJobLivenessAuthorityCaptureRecords()`; lifecycle event `command_job_containment_failed` |
| 2 | Provenance / identity retention | `background-job-liveness-authority.ts` protected store (CFPR01) + blocking-set record type `containment_ledger_blocking_set` (L478, keyed `activeSessionId`, `blockingJobIds`, `boundary`) | exact `jobId`, original pgid, launch-time owner | `automatic-incident-containment-provenance.ts`; `incident-evidence-inventory.ts:2579` (BJLA source) |
| 3 | Physical post-failure observation + recovery decision | `command-job-manager.ts` `registerPendingContainmentReconciliation()` (L1729, called from `finalize()` L3591) -> `scheduleContainmentReconciliationTick()` -> `runContainmentReconciliationTick()` | original `jobId`, original PGID, launch-time owner | defaults `maxAttempts=20`, `intervalMs=250`, `horizonMs=5000`, `MAX_PENDING_RECONCILIATIONS`; only a fresh `gone` verdict authorizes `applyContainmentReconciliation()`; probe seam `terminalPostconditionProbe` |
| 4 | Recovery receipt publication | `command-job-manager.ts` `applyContainmentReconciliation()` emits `command_job_containment_reconciled` -> `SdkController.ts` L8565 -> `publishContainmentReconciliation()` L8600 | `jobId`, `pgid`, `ownerSessionId`, `reconciledState` | gated by the receipt verdict (`background-notify-coordinator.ts` `recordTerminalReceiptFromLifecycle()` L8153 -> `resolveContainmentRequirement()` L5970); publication refused unless `resolution.kind === "resolved"` (L8624) |
| 5 | Unresolved containment aggregate + completion hold | `sdk-session-event-coordinator.ts` `unresolvedContainmentFailuresForOwner()` L1708 -> `captureIncident({ stage: "completion_attempt" })` L6445; blocking-set capture `captureContainmentLedgerBlockingSet()` L1834 | `sessionId`, `taskId`, `epoch`, `barrierId`, `predicates.unresolvedContainmentFailureCount` | flight recorder `completion_attempt`/`held` with `detail.holdReason`; `barrier_registration` `registered` + `held_phase_published` (phaseWriter `session-event-bcb-hold-resumable`, phase `resumable`) |
| 6 | Re-evaluation / terminal settlement | `SdkController.ts` `maybeReevaluateDeferredContinuation()` L8361 -> `sdk-session-event-coordinator.ts` `reevaluateDeferredCompletionBarrier()` L3161 | owner triple (session/task/epoch) | re-runs the same predicates; commits exactly once; `maybeReevaluateDeferredContinuationOnTerminalSettlement()` L8411 only re-drives on `command_job_terminal_committed` |
| 7 | Incident export join + summary | `automatic-incident-capture.ts` (`captureAutomaticIncident` L599, `buildAutomaticIncidentSummary` ~L1610), `automatic-incident-export.ts`, `-sources.ts` (`classifyReconciliation` L701), `-runtime.ts`, `manual-incident-capture.ts` (`reconciliationTimeline: []` L1431), `incident-evidence-inventory.ts` (`BJLA_KEYS` L1655, `matchesSubjectByOwnerSession` L642, `ownerSessionOf` L602), `incident-historical-evidence.ts` (`buildHistoricalTaskEvidence` L175) | subject identity (`sessionId`,`taskId`,`epoch`); owner-session binding for BJLA | `coverage.json` `blockingJobIds`, `containment-provenance.json`, `reconciliation-timeline.jsonl`, `summary.json` (`observedPhase`, `reconciliation` counters, `historicalTaskEvidence`) |

## Activation seams relevant to the observables

- `dogfood-diagnostic-profile.ts` `applyAutomaticIncidentCaptureDiagnosticProfile()`:
  incident capture is ALWAYS armed; depth is `detailed` in dogfood/opt-in, `minimal` otherwise.
- `dogfood-diagnostic-profile.ts` `applyReconciliationDiagnosticCaptureProfile(isDogfood, userOptedIn)`:
  the reconciliation diagnostic sink is armed only for dogfood or explicit user opt-in.
- `reconciliation-diagnostic-capture.ts`: the sink records
  `reconciliation_registered|skipped|attempt|resolved|exhausted|cancelled`; it is a
  SEPARATE guarded sink and is NOT joined into an incident by any producer found in
  this recon (only `input.reconciliation` is forwarded at
  `sdk-session-event-coordinator.ts:1948`, and no caller supplies it).

## Existing gates (reused, not rebuilt)

- `__tests__/transient-containment-reconciliation-repair01.tcrr01.test.ts` (G1/G2, real process fixture)
- `__tests__/transient-containment-reconciliation-repair01.controller.tcrr01.test.ts`
- `__tests__/containment-authority-integration.vtk05c4.test.ts`
- `__tests__/containment-ledger-causal-recon01.clcr01.test.ts`
- `__tests__/containment-failure-provenance-retention01.cfpr01.test.ts`
- `__tests__/flight-recorder-consolidation01.tel04-w2-evidence.test.ts` (historical task-scoped evidence)
- `__tests__/automatic-incident-capture-export01.aice01.test.ts`
- `__tests__/incident-evidence-export-fidelity01.ieef01.test.ts`
