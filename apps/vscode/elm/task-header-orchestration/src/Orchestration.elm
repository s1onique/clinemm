module Orchestration exposing
    ( projectPresentation
    )


{-| Pure decision kernel for the TaskHeader presentation projection.

This module is a pure projection `Facts -> Presentation`. It does NOT
import anything from `Main` or `Codec`. The four-rule precedence is
encoded by the body shape, not by an assertion.

Correspondence with `selectTaskHeaderPresentation`:

  R1 (HOST COMPACTION):
    currentLegacyPhase == PhaseCompacting
      => { phase = PhaseCompacting, source = SourceHost, seq = facts.seq }

  R2 (HOST AWAITING_FOLLOWUP):
    currentLegacyPhase == PhaseAwaitingFollowup
      => { phase = PhaseAwaitingFollowup, source = SourceHost, seq = facts.seq }

  R2.5 (HOST ERROR / RESUMABLE — PTBPC01):
    currentLegacyPhase == PhaseError OR currentLegacyPhase == PhaseResumable
      => { phase = currentLegacyPhase, source = SourceHost, seq = facts.seq }

  R3 (CANONICAL SHADOW):
    canonicalShadowPhase = Just p
    AND NOT stale(...)
    AND NOT unbound_demote(...)
    AND NOT unobserved_idle_demoting_completion(...)
      => { phase = p, source = SourceShadow, seq = facts.seq }

  R4 (LEGACY ABSENCE):
    else
      => { phase = currentLegacyPhase, source = SourceLegacy, seq = facts.seq }

Auxiliary predicates (closed):
  terminalShadowPhase p =
    p == PhaseIdle OR p == PhaseCompleted OR p == PhaseError OR p == PhaseResumable
  activeLegacyPhase p =
    p == PhaseStreaming OR p == PhaseAwaitingApproval

  stale =
    (canonicalShadowObservedTurnSeq != Nothing)
    AND (seq > unwrap canonicalShadowObservedTurnSeq)
  unbound_demote =
    (canonicalShadowObservedTurnSeq == Nothing)
    AND terminalShadowPhase (unwrap canonicalShadowPhase)
    AND activeLegacyPhase currentLegacyPhase
  unobserved_idle_demoting_completion =
    (canonicalShadowObservedTurnSeq == Nothing)
    AND (unwrap canonicalShadowPhase == PhaseIdle)
    AND currentLegacyPhase == PhaseCompleted

ACT-CLINEMM-TASKHEADER-UNOBSERVED-IDLE-DEMOTES-COMPLETED-REPAIR01:
  A third narrowly-scoped UNBOUND-shadow demotion guard. The previous
  `unbound_demote` predicate (UNBOUND-SHADOW-AUTHORITY-RECON01) only
  protected ACTIVE legacy phases (`streaming` / `awaiting_approval`)
  from an UNBOUND shadow projecting a TERMINAL phase. The LIVE-bug
  case for this ACT is the COMMITMENT counterpart: the host has
  authoritatively written `currentLegacyPhase = completed` (the
  completion evidence has been committed to TurnStateTracker) while
  the canonical shadow was sampled at the seam but never observed
  `idle` (no `lastObservedTurnSeqByPhase` entry for the projected
  phase, so the selector-local `canonicalShadowObservedTurnSeq` is
  `Nothing`). In that case the UNBOUND shadow's `idle` projection
  is a never-observed state with no provenance to demote the host's
  committed `completed`. The selector falls through to the legacy
  branch.

  This guard is INTENTIONALLY narrow:
    * only the EXACT triple
        legacy = completed
        shadow = idle
        canonicalShadowObservedTurnSeq = Nothing
      triggers it;
    * a shadow with a numeric observation stamp (even an older one)
      is unaffected -- the existing `stale` and `unbound_demote`
      branches still apply;
    * a shadow that observed `idle` AT or AFTER the current `seq`
      is unaffected -- it is a legitimate shadow observation and
      the shadow branch wins;
    * a shadow projecting `completed` (or any other terminal
      phase) is unaffected -- the only demotion the LIVE bug
      exhibits is `idle` against a committed `completed`.

  This guard does NOT make `completed` permanently sticky. A new
  task lifecycle that legitimately transitions the host back to a
  different `currentLegacyPhase` (e.g. `idle` for a new task) is
  unaffected: the predicate's third clause
  `currentLegacyPhase == PhaseCompleted` does not match, and the
  existing R3 shadow branch runs with its standard precedence.
  The host's `currentLegacyPhase` is the single source of truth
  for what the TaskHeader should show; this guard simply forbids
  the unobserved `idle` shadow from demoting the host's committed
  `completed`.

ACT-CLINEMM-P0-POST-TURN-BLOCKED-PRESENTATION-CONVERGENCE01 (PTBPC01):
  R2.5 was added so that when the host has authoritatively written
  `error` or `resumable` (e.g. the BCB re-registration site at
  sdk-session-event-coordinator.ts:2725-2753 stamping
  `observation_unavailable`, or the host's cancelTask writing
  `resumable`), the host's authority wins over an UNBOUND canonical
  shadow that may be projecting a different terminal phase. The
  host-owned terminal/blocked phase is the truthful user-visible
  surface; the SCAR shadow projection is not. This closes the
  dual-boundary defect (host `currentLegacyPhase` is `streaming` and
  the UNBOUND-demotion guard falls through to legacy, falsely
  showing Working) and the inverse (legacy is `idle`/anything and
  the shadow's `completed` is trusted, fabricating completion).

This module NEVER:
  * reads global state;
  * reads wall-clock time;
  * mutates any model;
  * emits telemetry;
  * invokes I/O of any kind.

It is a total function: for any input `Facts` it returns exactly one
`Presentation` (no Result / Maybe).

-}

import Domain exposing
    ( Facts
    , Presentation
    , PresentationSource(..)
    , TurnPhase
    , isActiveLegacyPhase
    , isTerminalShadowPhase
    )


projectPresentation : Facts -> Presentation
projectPresentation facts =
    -- R1 — HOST COMPACTION OVERRIDE (host authority for the one
    -- phase the canonical shadow cannot represent).
    if facts.currentLegacyPhase == Domain.PhaseCompacting then
        Domain.Presentation
            facts.currentLegacyPhase
            SourceHost
            facts.seq

    -- R2 — HOST AWAITING_FOLLOWUP OVERRIDE (host authority for the
    -- user-owned phase the canonical shadow cannot represent).
    else if facts.currentLegacyPhase == Domain.PhaseAwaitingFollowup then
        Domain.Presentation
            facts.currentLegacyPhase
            SourceHost
            facts.seq

    -- R2.5 — HOST ERROR / RESUMABLE OVERRIDE (PTBPC01). The host
    -- has authoritatively written a terminal/blocked phase that
    -- the canonical shadow cannot demote: `error` is the
    -- blocked-but-incomplete verdict (e.g. BCB
    -- `observation_unavailable`), `resumable` is the user-cancelled
    -- pause verdict. Both are host-owned terminal/blocked phases;
    -- the SCAR shadow projection (UNBOUND) is not authoritative.
    -- Mirrors R1/R2's structure so the consumer sees
    -- source=SourceHost and the existing stateLabel mapping
    -- renders "Error" / "Paused" (live:false). Without this
    -- rule, the SCAR shadow is trusted and the user sees a
    -- fabricated "Complete" or a stale "Working".
    else if facts.currentLegacyPhase == Domain.PhaseError then
        Domain.Presentation
            facts.currentLegacyPhase
            SourceHost
            facts.seq

    else if facts.currentLegacyPhase == Domain.PhaseResumable then
        Domain.Presentation
            facts.currentLegacyPhase
            SourceHost
            facts.seq

    -- R3 — CANONICAL SHADOW (the shadow's `turnPhase` is the
    -- authority for 6 of the 8 phases). Falls through to R4 when
    -- the shadow is stale (REPAIR01-CORRECTION02) OR when an
    -- UNBOUND shadow would demote an authoritative ACTIVE
    -- legacy phase to a TERMINAL shadow phase (the
    -- UNBOUND-demotion guard added by
    -- ACT-CLINEMM-TASKHEADER-UNBOUND-SHADOW-AUTHORITY-RECON01).
    else
        case facts.canonicalShadowPhase of
            Nothing ->
                -- No shadow at the seam: fall through to legacy.
                legacyPresentation facts

            Just shadowPhase ->
                if
                    isShadowStale facts
                        || isUnboundDemotingActiveToTerminal facts shadowPhase
                        || isUnobservedIdleDemotingCompletion facts shadowPhase
                        || isUnboundDemotingCommittedCompletion facts shadowPhase
                then
                    legacyPresentation facts

                else
                    Domain.Presentation
                        shadowPhase
                        SourceShadow
                        facts.seq


{-| R4 — ABSENCE FALLBACK. Hub/Remote hosts, Local pre-observation,
or any of the rule-3 fall-through conditions.

The selector MUST NOT consult the shadow for the R4 case: by
construction, R4 fires when `canonicalShadowPhase` is `Nothing`
OR when rule 3 has fallen through. The `seq` is preserved verbatim.
-}
legacyPresentation : Facts -> Presentation
legacyPresentation facts =
    Domain.Presentation
        facts.currentLegacyPhase
        SourceLegacy
        facts.seq


{-| Staleness predicate (CORRECTION02 same-domain comparison).

  stale = (canonicalShadowObservedTurnSeq != Nothing)
          AND (seq > canonicalShadowObservedTurnSeq)

Both `seq` and `canonicalShadowObservedTurnSeq` are in the TurnState
sequence domain. The cross-domain numeric comparison CORRECTION01
attempted has been removed.

A stale shadow MUST NOT override a fresh legacy phase. This is the
guard added by ACT-CLINEMM-RUNTIME-TASK-HEADER-PROJECTION-COHERENCE-
REPAIR01-CORRECTION02.

-}
isShadowStale : Facts -> Bool
isShadowStale facts =
    case facts.canonicalShadowObservedTurnSeq of
        Nothing ->
            False

        Just observedSeq ->
            facts.seq > observedSeq


{-| UNBOUND-demotion guard.

  unbound_demote =
    (canonicalShadowObservedTurnSeq == Nothing)
    AND terminalShadowPhase canonicalShadowPhase
    AND activeLegacyPhase currentLegacyPhase

Bounded guard added by ACT-CLINEMM-TASKHEADER-UNBOUND-SHADOW-AUTHORITY-
RECON01: an UNBOUND shadow (no `canonicalShadowObservedTurnSeq`)
lacks the provenance needed to demote an authoritative ACTIVE
legacy phase to a TERMINAL shadow phase. The selector falls
through to the legacy branch when this predicate holds.

-}
isUnboundDemotingActiveToTerminal : Facts -> TurnPhase -> Bool
isUnboundDemotingActiveToTerminal facts shadowPhase =
    case facts.canonicalShadowObservedTurnSeq of
        Nothing ->
            isTerminalShadowPhase shadowPhase && isActiveLegacyPhase facts.currentLegacyPhase

        Just _ ->
            False


{-| Unobserved-idle-demoting-completion guard.

  unobserved_idle_demoting_completion =
    (canonicalShadowObservedTurnSeq == Nothing)
    AND (canonicalShadowPhase == PhaseIdle)
    AND currentLegacyPhase == PhaseCompleted

Bounded guard added by
ACT-CLINEMM-TASKHEADER-UNOBSERVED-IDLE-DEMOTES-COMPLETED-REPAIR01: an
UNBOUND shadow (no `canonicalShadowObservedTurnSeq`) that has never
observed `idle` (so `canonicalShadowPhase = idle` is a
never-observed initial-state projection) MUST NOT demote a
committed host-side `completed` to `idle`. The host's committed
`completed` is the truthful user-visible surface; the unobserved
`idle` shadow is not. The selector falls through to the legacy
branch when this predicate holds.

This guard is the COMMITMENT counterpart to
`isUnboundDemotingActiveToTerminal`: the previous guard protected
ACTIVE legacy phases from being demoted to a TERMINAL shadow
phase; this guard protects a host-COMMITTED `completed` from
being demoted to an UNOBSERVED `idle` shadow phase. Both guards
require the missing-observation-stamp signature; neither fires
when the shadow has a numeric `canonicalShadowObservedTurnSeq`.

-}
isUnobservedIdleDemotingCompletion : Facts -> TurnPhase -> Bool
isUnobservedIdleDemotingCompletion facts shadowPhase =
    case facts.canonicalShadowObservedTurnSeq of
        Nothing ->
            shadowPhase == Domain.PhaseIdle && facts.currentLegacyPhase == Domain.PhaseCompleted

        Just _ ->
            False


{-| UNBOUND terminal-shadow demoting committed completion guard.

  unbound_demoting_committed_completion =
    (canonicalShadowObservedTurnSeq == Nothing)
    AND terminalShadowPhase canonicalShadowPhase
    AND (canonicalShadowPhase != PhaseCompleted)
    AND currentLegacyPhase == PhaseCompleted

Bounded guard added by ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-03A:
an UNBOUND shadow (no `canonicalShadowObservedTurnSeq`, i.e. the
`activity.publication.v1` recording seam's `shadowPublicationBinding =
UNBOUND`) carries no TurnState-domain provenance, so it cannot prove
that its projection is a NEWER lifecycle transition than the host's
committed `completed`. The host's committed completion is the truthful
user-visible surface; the unbound shadow projection is not.

The guard is ownership- and freshness-based, not phase-precedence
based: it fires only for the missing-provenance signature
(`canonicalShadowObservedTurnSeq == Nothing`). A correctly BOUND shadow
carrying a numeric TurnState-domain stamp is unaffected, so a
legitimately newer owned transition (resumption after completion) still
wins through R3. Operator-stop and error semantics are unaffected --
R2.5 already grants the host authority for `resumable` and `error`
legacy phases.

`canonicalShadowPhase == PhaseCompleted` is excluded so that the
matching-phases case conserves the incumbent R3 shadow-source
projection (ABSEQUAL precedent); only an actual disagreement is
bounded. This predicate subsumes the `idle` shape covered by
`isUnobservedIdleDemotingCompletion` and additionally covers the
`resumable` / `error` shapes of the same disagreement class.

-}
isUnboundDemotingCommittedCompletion : Facts -> TurnPhase -> Bool
isUnboundDemotingCommittedCompletion facts shadowPhase =
    case facts.canonicalShadowObservedTurnSeq of
        Nothing ->
            isTerminalShadowPhase shadowPhase
                && shadowPhase
                /= Domain.PhaseCompleted
                && facts.currentLegacyPhase
                == Domain.PhaseCompleted

        Just _ ->
            False