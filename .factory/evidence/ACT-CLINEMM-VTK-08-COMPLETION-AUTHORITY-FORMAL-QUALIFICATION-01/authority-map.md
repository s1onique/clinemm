# VTK-08 — W1 production authority map (source-grounded recon)

ACT: ACT-CLINEMM-VTK-08-COMPLETION-AUTHORITY-FORMAL-QUALIFICATION-01
Status: W1 recon established; formal qualification NOT_EXECUTED (see terminal-report.md).

All anchors were read from the checked-out source at
ENTRY_HEAD 8258008192429772b9ec463ce4d2c5128473d089. Line numbers are
observations, not a stable contract; the declaration names are the subject.

## 1. Terminal-success admission / continuation decision (the real decision subject)

Subject declaration: `SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier()`
`apps/vscode/src/sdk/sdk-session-event-coordinator.ts` (method ~L3161).

This is the deferred completion-commit re-evaluation that can release a HELD
terminal-success commit (the real admit/hold boundary, distinct from candidate
creation or UI rendering).

Facts it consumes (observed co-located locals, evaluated in this method):

| Fact | Producer / source | Meaning |
|---|---|---|
| `this.deferredCompletionBarrier` | marker owned by the coordinator | deferred-commit marker presence; absent -> `settleRequiredResultConsumption()` then return (no commit) |
| `pendingPromptAuthorityUnknown`, `pendingPromptsKnown` | prompt authority (fail-closed) | PPAT01 fail-closed prompt authority |
| `activeNotifyCount` | active notify markers | in-flight notify-owned background work |
| `perJobOutstandingNotifyWork`, `perJobSuppressOriginatingCompletion` | `getLaunchedBackgroundJobIds()` + `hasActiveNotify` / `wasWakeDispatchRequested` / `wasWakeDelivered` / `wasWakeDispatchFailed` | per-job notify accounting (~L3380-3402) |
| `outstandingAutonomousWork` | derived local (~L3403): `pendingPromptAuthorityUnknown \|\| pendingPromptsKnown > 0 \|\| activeNotifyCount > 0 \|\| perJobOutstandingNotifyWork` | the completion-barrier predicate used at admission |
| `ownerStillRunning` | `options.hasRunningBackgroundJobForOwner(activeSession.sessionId)` (~L3415) | owner-scoped running background-job aggregate |
| `unconsumedOwnedTerminalResultCount` | `options.getUnconsumedOwnedTerminalResultCount(activeSession.sessionId)` (~L3463) | owner-scoped unconsumed owned terminal-result count |

Hold / continuation branches observed before any commit effect:
- epoch supersession / session / task / epoch mismatch -> marker cleared, return.
- `ownerStillRunning` -> held (return).
- `outstandingAutonomousWork` -> held (return).
- `perJobSuppressOriginatingCompletion` -> originating completion suppressed (return).

## 2. Owner-scoped required-observation settlement (consumed by admission)

`BackgroundNotifyCoordinator` — `apps/vscode/src/sdk/background-notify-coordinator.ts`:
- `unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)` (~L3830) — the
  authoritative owner-scoped list of unconsumed owned terminal job ids.
- `unconsumedTerminalCountForOwner(sessionId, taskId)` (~L3791) — count form.
- `recordDeferredCanonicalObservation(invocationId, observation)` (~L7101).
- `commitDeferredCanonicalObservations(handoff)` (~L7311) — settlement commit;
  reads `heldAtCommitmentBoundary: this.unconsumedOwnedTerminalJobIdsForOwner(...)` (~L7369).

Wiring into the coordinator (genuine production producers):
- `SdkController.ts:3939` `getUnconsumedOwnedTerminalResultCount` ->
  `backgroundNotifyCoordinator.unconsumedTerminalCountForOwner(...)`.
- `SdkController.ts:3790` `hasRunningBackgroundJobForOwner` ->
  `host.hasRunningBackgroundJobForOwner(...)` ->
  `command-job-manager.ts:4287 hasRunningBackgroundJobForOwner(ownerSessionId)`.

Settlement distinction: receipt/delivery != authoritative settlement.
`commitDeferredCanonicalObservations` + the deferred canonical-observation
record/commit path are the settlement transition; the admission consumer reads
the *unconsumed owned terminal* projections, not transport receipt.

## 3. Final commit-eligibility authority (Elm)

The final gate for the commit effect is the Elm completion-authority decision:
- `apps/vscode/src/sdk/completion-authority-elm-authority.ts`:
  `ElmCompletionAuthorityDecision` = `authorize` | `hold` | `failure`
  (closed union; `failure` never authorizes; no silent default-authorize).
- `apps/vscode/src/sdk/completion-authority-elm-authority-runtime.ts:248`
  `getElmAuthorityCompletionDecision(sessionId)` -> `decideElmAuthorityCompletion`.
- Elm kernel: `apps/vscode/elm/completion-authority/src/Authority.elm`
  (computes the hold-reason set; commit rejected while any hold applies;
  `holdReasonName`, `TaskCompletionCommittedWhileHeld`), types in `Domain.elm`
  (`type HoldReason`).

The coordinator's TS predicate chain clears first; the Elm authority is the
FINAL gate at both commit sites (`kind: "authorize"` -> effect; `hold` /
`failure` -> effect suppressed).

## 4. Mandatory executable-work authority

`apps/vscode/src/sdk/task-work-ledger/progress-projection.ts`:
- `mandatoryOutstanding` read from the Elm task-work-ledger kernel projection
  (`Domain.mandatoryOutstanding`), `readMandatoryOutstanding(...)` (~L266).
Mandatory obligations are the still-mandatory scope; optional/unrelated work is
not promoted to mandatory by this reader.

## 5. Continuation authority (hold / re-evaluation of held candidate)

`apps/vscode/src/sdk/deferred-completion-barrier-elm.ts` — deferred-completion
barrier Elm kernel adapter; `DeferredCompletionBarrierDirective` =
`permit_enqueue` | `suppress_duplicate` | `preserve_barrier` |
`reject_stale_identity` (with stale reason). Elm kernel:
`apps/vscode/elm/deferred-completion-barrier/`. The held candidate is carried on
the deferred barrier marker (`deferredCompletionBarrier.completionAuthorityRow`),
preserved across supersession (VCC-03I-R).

## 6. Rejected proxy candidates (NOT the authoritative decision)

- Webview `isAuthoritativelyCompletedResult` / "Completed" badge rendering — UI
  presentation, not admission.
- `command_status` projected summary text — projection, not admission.
- Any test-only policy helper — not the production seam.

## 7. Observable / unobservable boundaries

- Observable: the coordinator decision branch, the Elm decision value, the
  settlement commit return count, the owner-scoped unconsumed projections —
  exercisable through incumbent production-entry harnesses.
- Unobservable from trace / out of scope (VTK-CA / VTK-09, NOT established by
  this ACT): global commitment cardinality, cross owner/epoch isolation as a
  system theorem, presentation exactly-once.
