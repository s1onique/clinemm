# VTK-08-C1 — Frozen bounded contract and source binding (G04)

ACT_ID=ACT-CLINEMM-VTK-08-C1-FORMAL-MODEL-AND-PRODUCTION-CORRESPONDENCE-CLOSURE
G04 status: source binding VALIDATED against the checked-out source.
SUBJECT observed at entry: HEAD a4e0268ebb1d4c554f66ac3da4f898d536020a8b, tree 5954d737511da15b6356299af17a30bf16c0a0f8.
Line numbers are observations, not the contract; declaration NAMES are the subject.

## 1. Declared domain (bounded, not global)

The contract concerns ONLY terminal-success admission / continuation of a deferred
completion commit, i.e. whether a HELD candidate terminal-success completion is
committed (turn becomes `completed`) or withheld, at the actual production decision sites.

Excluded (NOT established by this ACT, per VTK-CA / VTK-09):
- global commitment cardinality;
- cross-owner/cross-epoch isolation as a system theorem;
- presentation exactly-once; unrestricted deferred-settlement liveness.

## 2. Authoritative decision subject (validated at subject)

`apps/vscode/src/sdk/sdk-session-event-coordinator.ts`:
- `SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier()` — L3161.
- Final gate helper `checkElmCompletionAuthority(writerId)` — L2747, calling
  `this.getElmCompletionAuthorityDecision(sessionId)` — L2768;
  `kind === "authorize"` -> L2779 returns true; `kind === "hold"` -> L2806 returns false.

## 3. Actual hold / return / commit sites inside reevaluateDeferredCompletionBarrier

Return (no commit) sites, each with the fixed fact it consumes:
- marker absent: L3171 -> `settleRequiredResultConsumption()` + return L3217-3218.
- active session missing: L3237 `if (!activeSession)` -> `recordActiveSessionMissing()` + return.
- identity triple (session/task/epoch) mismatch -> marker cleared + return.
- `ownerStillRunning` (L3415, from `options.hasRunningBackgroundJobForOwner(activeSession.sessionId)`)
  -> L3420 `if (ownerStillRunning)` hold + return L3448.
- `outstandingAutonomousWork` computed L3403-3404 =
  `pendingPromptAuthorityUnknown || pendingPromptsKnown > 0 || activeNotifyCount > 0 || perJobOutstandingNotifyWork`
  -> L3658 `if (outstandingAutonomousWork)` hold + return L3692.
- `perJobSuppressOriginatingCompletion` computed L3382/L3397 -> originating completion suppressed.
- `heldObligation` computed L3498 = `unconsumedOwnedTerminalResultCount > 0 || unconsumedOwnedTerminalJobIds.length > 0`
  (count L3463-3464 from `options.getUnconsumedOwnedTerminalResultCount`; list L3496-3497 from
  `options.getUnconsumedOwnedTerminalJobIds`) -> L3524 `if (heldObligation)` host settlement
  (`settleOwnedTerminalObservations`) + enqueue continuation + return L3656-3657.

Commit effect sites:
- L3929 `if (!(await this.checkElmCompletionAuthority("session-event-turn-complete-completed")))`
  -> on false: re-register barrier KEEPING `marker.completionAuthorityRow` (VCC-03I-R) + return L3951.
- L3971-3987 CFC10AR01 final-admission containment revalidation
  (`unresolvedContainmentFailuresAtCommitBoundary`); non-empty -> hold + return.
- L4016 `this.options.setTurnPhase?.("completed", undefined, "session-event-turn-complete-completed")`
  = the actual success commit effect.
- Second commit site (immediate turn-complete path): L7063 `if (!(await this.checkElmCompletionAuthority(
  "session-event-turn-complete-completed")))`.

## 4. Verified producer -> consumer paths

| Declared fact | Producer (verified) | Consumer in subject |
|---|---|---|
| `ownerStillRunning` | `SdkController.ts:3790` `hasRunningBackgroundJobForOwner` -> `host.hasRunningBackgroundJobForOwner` -> `command-job-manager.ts` | `options.hasRunningBackgroundJobForOwner` at coordinator L3415 |
| `unconsumedOwnedTerminalResultCount` | `SdkController.ts:3939` -> `BackgroundNotifyCoordinator.unconsumedTerminalCountForOwner` (`background-notify-coordinator.ts:3791`) | coordinator L3463 |
| `unconsumedOwnedTerminalJobIds` | `SdkController.ts:3954` -> `BackgroundNotifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner` (`background-notify-coordinator.ts:3830`) | coordinator L3496 |
| final Elm decision | `SdkController.ts:4146` `getElmCompletionAuthorityDecision` -> `completion-authority-elm-authority-runtime.ts:248 getElmAuthorityCompletionDecision` | `checkElmCompletionAuthority` L2768 |
| settlement | `BackgroundNotifyCoordinator.recordDeferredCanonicalObservation` (`:7101`), `commitDeferredCanonicalObservations` (`:7311`) | admission reads the unconsumed owned terminal projections, not receipt/delivery |

Elm kernel: `apps/vscode/elm/completion-authority/src/Authority.elm` (`holdReasonName`,
`TaskCompletionCommittedWhileHeld`), `Domain.elm` (`type HoldReason`).
Continuation: `apps/vscode/src/sdk/deferred-completion-barrier-elm.ts`
`DeferredCompletionBarrierDirective = permit_enqueue | suppress_duplicate | preserve_barrier | reject_stale_identity`.

## 5. DECISIVE G04 NEGATIVE FINDING (TWL mandatory-work is reader-only)

The parent authority map §4 implied that `readMandatoryOutstanding`
(`apps/vscode/src/sdk/task-work-ledger/progress-projection.ts:230/265`) is an
admission input. It is NOT on any path to terminal-success admission.

`mandatoryOutstanding` production consumers at the subject (non-test) are:
- `task-work-ledger/progress-projection.ts` (the reader itself, `deriveTwlProgress`),
- `task-work-ledger/session-host.ts:2765,6228` (prompt text "Remaining mandatory work: ..."),
- `task-work-ledger/ledger-tool.ts` and `task-work-ledger/projection.ts` (tool output/rendering),
- `before-tool-admission.ts:421` (comment only; host-side eligibility proxy for TOOL admission, not completion).

The only consumer of `deriveTwlProgress` is `task-work-ledger/session-host.ts:133`.
None of these is `reevaluateDeferredCompletionBarrier` or `checkElmCompletionAuthority`.

The separate TWL completion-hold mechanism
(`task-work-ledger/completion-hold-dead-end.ts`, `decideCompletionHoldDeadEndTermination`
at `task-work-ledger/session-host.ts:66`) is a TERMINATION/ABORT path
(`{ terminate: true, reason: "twl_completion_hold_dead_end:..." }`), NOT a success-admission
blocker; it never admits success.

CONSEQUENCE FOR THE CONTRACT DEFINITION:
`M(s,k)` (obligations that actually block terminal-success admission) is therefore the
SOURCE-BOUND TS predicate conjunct set that DOES reach admission:
- `ownerStillRunning`,
- `outstandingAutonomousWork` (its four disjuncts),
- `perJobSuppressOriginatingCompletion`,
- `heldObligation` observation conjunct,
- the CFC10AR01 commit-boundary containment revalidation,
plus the final Elm authority decision. The TWL `mandatoryOutstanding` list is NOT an
admission input on this subject and must NOT be written into the contract's `M(s,k)`.

`O(s,k)` (required observations) = the unconsumed owned terminal job ids
(`unconsumedOwnedTerminalJobIds`), whose authoritative settlement is
`commitDeferredCanonicalObservations` / the host-owned settlement path, never transport
receipt or delivery.

## 6. Immediate-admission classification

The immediate `turn_complete` path (L7063) is a separate commit site reached without the
deferred barrier re-evaluation. Its inclusion/exclusion is stated explicitly at contract
freeze; the bounded theorem is NOT generalized to all terminal completion.

## 7. Load-bearing dependency closure

Validated to resolve at the subject: the seven declarations above, the two commit sites,
the five producer wiring points and the Elm kernel module. No unmapped load-bearing
dependency remains for the deferred-admission contract.

## 8. Assurance (honest classification)

- Source declarations, hold/return/commit sites and producer->consumer paths: REAL
  observations from the checked-out source at the subject (read/`grep` evidence).
- Formal proof (T01-T08), correspondence (CP01-CP12), mutations (M01-M08) and canonical
  qualification (G05-G09): NOT_EXECUTED here — see terminal report.
