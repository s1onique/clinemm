# ACT vtk-08-c5 — successor contract and source map (frozen before final coverage)

Successor model (NEW, immutable predecessors untouched):
  tools/formal-verification/verification/vtk08c5.completion-admission-qualification.dfy
  sha256=d620d6ab5bfc2f29e916d746e0976a895352b13dc740ae8102721c94e243e0c6  869 lines

## Bound fields: producer -> consumer -> observable

| Field | Conforming producer (source) | Consumer | Observable |
| --- | --- | --- | --- |
| policy P (subject/oracle/contract/dependencies) | TWL binding at session attach (`attachTaskWorkLedgerForStartedSession`) | `evaluateTaskWorkLedgerCompletionHold` | ledger record + `terminal_ledger_frozen` refusal |
| mandatory domain M | TWL kernel committed required set (compiled Elm) | `projection.mandatoryOutstanding` | `binding.projection().mandatoryOutstanding` |
| qualification RECORD | `verifyItem` acceptance (record committed in ledger) | `B_TWL = M \ Q` | `projection().mandatoryOutstanding` empty |
| EXTERNAL validity | filesystem artifact / oracle availability at verification time | verification attempt only | artifact removed ⇒ record unchanged (C4 F02) |
| terminal freeze | `Transition.elm` `requireActive` -> `TerminalLedgerFrozen` | every ledger mutation | refusal kind `terminal_ledger_frozen`, revision unchanged |
| owned observation registry | `BackgroundNotifyCoordinator` (one map; count and list are two readers) | upstream provider + downstream count/list providers | `unconsumedOwnedTerminalJobIdsForOwner`, `unconsumedTerminalCountForOwner` |
| consumption decision | production-selected compiled Elm `background-notify-authority` | `consumeTerminal` | `recordNotifyDecision` audit sink (`drained`, `no_marker`) |
| drain trigger | `onOwnedTerminalSetDrained` | `reevaluateDeferredCompletionBarrier` | 0 commits before, 1 commit after (C4 OP03) |
| handoff envelope identity | runtime-emitted events -> `RuntimeEventAdapter.translate` | `SdkSessionEventCoordinator.handleSessionEvent` | mismatched session envelope ⇒ 0 commits (C4 HJ03) |
| candidate | deferred barrier held candidate | `Decide` correlation | held/valid/epoch/owner conjuncts |
| commit | `setTurnPhase("completed", undefined, "session-event-turn-complete-completed")` | phase | writer id in phase writes |

## Two authorities, two moments (no atomic snapshot)

s_u = `TwlGate` evaluated on the runtime state at gate consultation (upstream TWL).
s_d = `Decide` evaluated on the LATER state after `MarkTerminal` and any allowed transition sequence.
`PostRelease(s_u, ts) = Trace(Step(s_u, MarkTerminal), ts)` models the real ordering.

## EXTERNAL_VALIDITY_POLICY (source-derived)

A qualification is admitted INTO the ledger only when the record matches the policy AND the
external evidence is current AT THAT MOMENT (`QualificationAccepted`). Afterwards the RECORD is
what the frozen ledger conserves; admission does not re-verify external freshness.
Proved (not assumed) by `T02_external_change_does_not_retract_record`.

## Allowed transition relation (the C4 R2 correction)

`Step(s, Transition)` with 18 constructors: MarkTerminal, RegisterObligation,
RecordQualification, InvalidateQualification, RegisterObservation, SettleObservation,
RecordReceipt, ForeignSettle, ForeignEvidence, HoldCandidate, ReRegisterCandidate,
SetOwnerRunning, SetAutonomous, SetPerJobSuppress, SetElm, SetContainment, MarkUnrecoverable,
DropExternalArtifact. `MarkTerminal` on an already-frozen ledger is refused (requireActive).

## Source identity relation (the C4 R1 correction)

`Correlated(s, h)` requires: h.envelopeSession == s.sessionId, h.envelopeTask == s.taskId,
h.envelopeEpoch == s.candidateEpoch, candidate non-empty, candidateValid, candidate owner ==
binding identity. `StepConservesBindingIdentity` / `TraceConservesBindingIdentity` prove the
binding identity is preserved by every allowed transition (it is never re-keyed).

## Honesty theorem (preserved)

`T08_honesty_barrier_alone_admits`: `Decide` admits while `B_TWL != {}` — the downstream barrier
does not consult the mandatory domain; exclusion at commit comes from the upstream release plus
the frozen-record conservation.
