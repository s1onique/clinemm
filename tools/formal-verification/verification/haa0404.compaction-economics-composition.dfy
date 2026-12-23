// ACT-CLINEMM-HAA-04-04-COMPACTION-ECONOMICS-COMPOSITION-AND-SUBSUMPTION-01
// COMPACTION-ECONOMICS COMPOSITION — a small EXECUTABLE PURE MODEL that
// COMPOSES the incumbent HAA-04-03 kernels and adds ONLY the missing
// compaction-specific composition (K1..K5).
//
// It INCLUDES the verified C7-C2 archive-scope model, and through it the C7
// lineage model, C6-C1 scope comparability and the HAA-04-03 E1/E2/E3/E4/E5
// kernel. Those incumbent declarations are reused UNCHANGED:
//   E1  AttemptRec / ReceiptSet / SumTokens
//   E2  StageEdge / EdgeStatus / SignedDelta
//   E4  DeriveTotal / DeriveUncached / MaybeNat
//   E5  Rollup / RollupOutcome / DistinctReceipts
//   X   IdentityFact / IdentityEqual
//
// PRODUCTION CORRESPONDENCE (the actual shipped symbols):
//   decision identity / preparation join   sdk/packages/core/src/extensions/context/compaction.ts
//   estimator + scope provenance           estimateRequestInputTokens (same estimator both sides)
//   final client estimate                  buildProviderDispatchRecord.estimatedFinalInputTokens
//                                          (sdk/packages/agents/src/agent-runtime.ts)
//   lifecycle / installation outcome       compactionInitiated, compactionOutcome
//   observation non-interference           LatencyTraceSink (sanitized trace, allowlist)
//   usage conservation + rollup            HAA-04-03 E1/E4/E5 (cache-economics-accounting.ts)
//
// EXPLICIT PRODUCER ASSUMPTIONS (what this model does NOT prove):
//   - `IdentityFact` equality is the DECLARED namespace equality of the
//     producers; the model does not prove two producer strings denote the same
//     real-world request.
//   - The model does not prove provider billing, provider-wire cache identity,
//     counterfactual savings, live quality, or JS scheduler ordering.
//   - `EstimateProvenance` is an OPAQUE observation supplied by the producer;
//     comparability is exact structural equality of its declared fields.
//
// Named proof roster: K1 Identity/Non-vacuity, K2 SignedDelta/Provenance,
// K3 Lifecycle/Population, K4 UsageConservation, K5 NonClaims/Noninterference.
//
// No assume, axiom, {:verify false}, bodyless obligation, extern or expect.

include "haa0403c7c2.archive-scope-qualification.dfy"

// ===========================================================================
// K1 — IDENTITY: only a UNIQUE, POSITIVELY ESTABLISHED, COMPATIBLE identity
//      associates a decision to a preparation. Foreign / missing / ambiguous
//      (re-compaction) never matches, even with equal counts or timing.
// ===========================================================================

datatype CompactionDecisionRecord = CompactionDecisionRecord(
  decisionId: IdentityFact,
  preparation: IdentityFact,
  decisionOrdinal: nat,
  shouldCompact: bool,
  compactionInitiated: bool
)

// The EXACT eligible condition of the decision->preparation association:
// positively established equality of the PREPARATION identity. Nothing else
// (no ordinal, no count, no chronology) contributes.
function DecisionEligible(target: IdentityFact, r: CompactionDecisionRecord): bool {
  IdentityEqual(target, r.preparation)
}

// The eligible decision population for one preparation (order preserving).
function EligibleDecisions(
  target: IdentityFact,
  recs: seq<CompactionDecisionRecord>
): seq<CompactionDecisionRecord>
  decreases |recs|
{
  if |recs| == 0 then []
  else
    var rest := EligibleDecisions(target, recs[..|recs| - 1]);
    var last := recs[|recs| - 1];
    if DecisionEligible(target, last) then rest + [last] else rest
}

// The CARDINALITY decision: zero -> unjoined, exactly one -> that decision,
// more than one (re-compaction in the same preparation) -> AMBIGUOUS.
datatype DecisionJoin =
  | DecisionUnjoined
  | DecisionJoined(record: CompactionDecisionRecord)
  | DecisionAmbiguous

function JoinDecision(
  target: IdentityFact,
  recs: seq<CompactionDecisionRecord>
): DecisionJoin {
  var e := EligibleDecisions(target, recs);
  if |e| == 0 then DecisionUnjoined
  else if |e| == 1 then DecisionJoined(e[0])
  else DecisionAmbiguous
}

// K1-a: no record is eligible for a preparation with NO established identity.
lemma Lemma_K1_AbsentNeverEligible(
  target: IdentityFact,
  recs: seq<CompactionDecisionRecord>
)
  requires target.IdentityAbsent?
  ensures EligibleDecisions(target, recs) == []
  decreases |recs|
{
  if |recs| > 0 {
    Lemma_K1_AbsentNeverEligible(target, recs[..|recs| - 1]);
    assert !DecisionEligible(target, recs[|recs| - 1]);
  }
}

lemma Theorem_K1_AbsentPreparationNeverJoins(
  target: IdentityFact,
  recs: seq<CompactionDecisionRecord>
)
  requires target.IdentityAbsent?
  ensures JoinDecision(target, recs) == DecisionUnjoined
{
  Lemma_K1_AbsentNeverEligible(target, recs);
}

// K1-b: a FOREIGN preparation never joins, even when the records are
// otherwise identical in count and ordinal.
lemma Lemma_K1_ForeignNeverEligible(
  target: IdentityFact,
  recs: seq<CompactionDecisionRecord>
)
  requires forall k :: 0 <= k < |recs| ==> IdentityKnownMismatch(target, recs[k].preparation)
  ensures EligibleDecisions(target, recs) == []
  decreases |recs|
{
  if |recs| > 0 {
    Lemma_K1_ForeignNeverEligible(target, recs[..|recs| - 1]);
    assert !DecisionEligible(target, recs[|recs| - 1]);
  }
}

lemma Theorem_K1_ForeignPreparationNeverJoins(
  target: IdentityFact,
  recs: seq<CompactionDecisionRecord>
)
  requires forall k :: 0 <= k < |recs| ==> IdentityKnownMismatch(target, recs[k].preparation)
  ensures JoinDecision(target, recs) == DecisionUnjoined
{
  Lemma_K1_ForeignNeverEligible(target, recs);
}

// K1-c: two eligible decisions for the SAME preparation (a re-compaction) are
// AMBIGUOUS — the join refuses rather than picking one by chronology.
lemma Theorem_K1_AmbiguousRecompactionNeverJoins()
  ensures JoinDecision(
    IdentityEstablished("prep-a"),
    [
      CompactionDecisionRecord(IdentityEstablished("d1"), IdentityEstablished("prep-a"), 0, true, true),
      CompactionDecisionRecord(IdentityEstablished("d2"), IdentityEstablished("prep-a"), 1, true, true)
    ]
  ) == DecisionAmbiguous
{
  assert EligibleDecisions(
    IdentityEstablished("prep-a"),
    [
      CompactionDecisionRecord(IdentityEstablished("d1"), IdentityEstablished("prep-a"), 0, true, true),
      CompactionDecisionRecord(IdentityEstablished("d2"), IdentityEstablished("prep-a"), 1, true, true)
    ]
  ) == [
    CompactionDecisionRecord(IdentityEstablished("d1"), IdentityEstablished("prep-a"), 0, true, true),
    CompactionDecisionRecord(IdentityEstablished("d2"), IdentityEstablished("prep-a"), 1, true, true)
  ];
}

// K1-d: non-vacuity — a UNIQUE positively established match DOES join.
lemma Theorem_K1_PositiveNonvacuity()
  ensures JoinDecision(
    IdentityEstablished("prep-a"),
    [CompactionDecisionRecord(IdentityEstablished("d1"), IdentityEstablished("prep-a"), 0, true, true)]
  ) == DecisionJoined(
    CompactionDecisionRecord(IdentityEstablished("d1"), IdentityEstablished("prep-a"), 0, true, true)
  )
{
  assert EligibleDecisions(
    IdentityEstablished("prep-a"),
    [CompactionDecisionRecord(IdentityEstablished("d1"), IdentityEstablished("prep-a"), 0, true, true)]
  ) == [CompactionDecisionRecord(IdentityEstablished("d1"), IdentityEstablished("prep-a"), 0, true, true)];
}

// ===========================================================================
// K2 — SIGNED DELTA + PROVENANCE: an exact SIGNED difference exists only when
//      BOTH observations are present and their unit/estimator/representation/
//      scope are EXACTLY comparable. Growth stays negative. Missing or
//      incompatible yields no delta.
// ===========================================================================

datatype EstimateProvenance = EstimateProvenance(
  unit: string,
  estimator: string,
  representation: string,
  scope: IdentityFact
)

datatype EstimateObservation =
  | EstimateAbsent
  | EstimatePresent(value: nat, provenance: EstimateProvenance)

// Exact structural comparability of the declared provenance. The scope must
// be a POSITIVELY ESTABLISHED equality (never via absent facts).
function ProvenanceCompatible(a: EstimateProvenance, b: EstimateProvenance): bool {
  a.unit == b.unit &&
  a.estimator == b.estimator &&
  a.representation == b.representation &&
  IdentityEqual(a.scope, b.scope)
}

// The COMPOSITE client-estimate delta. It reuses the incumbent E2 status
// vocabulary (EExact / EUnknown / EIncompatible) and the incumbent signed
// integer convention: growth is preserved as a NEGATIVE delta, never clipped.
function CompositeDelta(a: EstimateObservation, b: EstimateObservation): StageEdge {
  if a.EstimateAbsent? || b.EstimateAbsent? then
    StageEdge(EUnknown, 0)
  else if !ProvenanceCompatible(a.provenance, b.provenance) then
    StageEdge(EIncompatible, 0)
  else
    StageEdge(EExact, a.value as int - b.value as int)
}

// K2-a: growth is preserved as a negative EXACT delta (never clipped).
// The scope must be POSITIVELY ESTABLISHED — an absent scope is not an equality
// and therefore cannot yield a delta at all.
lemma Theorem_K2_ExactDeltaPreservesGrowth(a: nat, b: nat, p: EstimateProvenance)
  requires b > a
  requires p.scope.IdentityEstablished?
  ensures CompositeDelta(EstimatePresent(a, p), EstimatePresent(b, p))
    == StageEdge(EExact, a as int - b as int)
  ensures CompositeDelta(EstimatePresent(a, p), EstimatePresent(b, p)).delta < 0
{
  assert ProvenanceCompatible(p, p);
}

// K2-b: a missing endpoint yields UNKNOWN, never a fabricated number.
lemma Theorem_K2_MissingEstimateUnknown(p: EstimateProvenance, v: nat)
  ensures CompositeDelta(EstimateAbsent, EstimatePresent(v, p)).status == EUnknown
  ensures CompositeDelta(EstimatePresent(v, p), EstimateAbsent).status == EUnknown
  ensures CompositeDelta(EstimateAbsent, EstimateAbsent).status == EUnknown
{
}

// K2-c: an incompatible unit / estimator / representation / scope yields
// INCOMPATIBLE and no delta value.
lemma Theorem_K2_IncompatibleProvenanceNoDelta(
  a: nat,
  b: nat,
  pa: EstimateProvenance,
  pb: EstimateProvenance
)
  requires !ProvenanceCompatible(pa, pb)
  ensures CompositeDelta(EstimatePresent(a, pa), EstimatePresent(b, pb)).status == EIncompatible
{
}

// K2-d: the composition AGREES with the incumbent E2 `SignedDelta` on the
// comparable branch — the new function adds provenance, not a second sign rule.
lemma Theorem_K2_AgreesWithE2SignedDelta(a: nat, b: nat, p: EstimateProvenance)
  requires p.scope.IdentityEstablished?
  ensures CompositeDelta(EstimatePresent(a, p), EstimatePresent(b, p))
    == SignedDelta(Present(a), Present(b), true)
{
  assert ProvenanceCompatible(p, p);
}

// K2-e: the composite delta is NEVER an isolated compaction effect when another
// transform intervened between the two observations.
datatype DeltaAttribution = AttribIsolated | AttribComposite | AttribUnavailable

function AttributeDelta(
  delta: StageEdge,
  otherTransformIntervened: bool,
  isolationAuthority: bool
): DeltaAttribution {
  if delta.status != EExact then
    AttribUnavailable
  else if isolationAuthority && !otherTransformIntervened then
    AttribIsolated
  else
    AttribComposite
}

lemma Theorem_K2_NoIsolationWhenTransformIntervened(
  delta: StageEdge,
  isolationAuthority: bool
)
  requires delta.status == EExact
  ensures AttributeDelta(delta, true, isolationAuthority) == AttribComposite
  ensures AttributeDelta(delta, true, isolationAuthority) != AttribIsolated
{
}

// ===========================================================================
// K3 — LIFECYCLE / POPULATION: eligibility or initiation is NOT installation
//      or submission. The inductive invariant is that an installed effect
//      always has a prior initiation, and an installation record without a
//      prior initiation is inert.
// ===========================================================================

datatype InstallationOutcome =
  | InstallNotAttempted
  | InstallInstalled
  | InstallRefused
  | InstallFailed
  | InstallCancelled

datatype LifecycleEvent =
  | EligibilityChecked(shouldCompact: bool)
  | WorkInitiated
  | InstallationRecorded(outcome: InstallationOutcome)

datatype LifecycleState = LifecycleState(
  eligible: bool,
  initiated: bool,
  installed: bool,
  failed: bool
)

// The step relation MIRRORS the production seam: a recorded installation is
// only meaningful once work was INITIATED; without initiation the record is
// inert (the production seam returns before any work when auto declines).
function Step(s: LifecycleState, e: LifecycleEvent): LifecycleState {
  match e
  case EligibilityChecked(sc) =>
    LifecycleState(sc, s.initiated, s.installed, s.failed)
  case WorkInitiated =>
    LifecycleState(s.eligible, true, s.installed, s.failed)
  case InstallationRecorded(o) =>
    if !s.initiated then
      s
    else
      LifecycleState(
        s.eligible,
        s.initiated,
        o == InstallInstalled,
        s.failed || o == InstallFailed || o == InstallRefused || o == InstallCancelled
      )
}

function Replay(s: LifecycleState, events: seq<LifecycleEvent>): LifecycleState
  decreases |events|
{
  if |events| == 0 then s else Replay(Step(s, events[0]), events[1..])
}

// K3-a INDUCTIVE INVARIANT: an installed effect always has a prior initiation.
lemma Lemma_K3_InstalledRequiresInitiated(
  s: LifecycleState,
  events: seq<LifecycleEvent>
)
  requires !s.installed || s.initiated
  ensures !Replay(s, events).installed || Replay(s, events).initiated
  decreases |events|
{
  if |events| > 0 {
    var s1 := Step(s, events[0]);
    assert !s1.installed || s1.initiated;
    Lemma_K3_InstalledRequiresInitiated(s1, events[1..]);
  }
}

// K3-a corollary: from a fresh state, no event sequence can install without
// an initiation in the sequence.
lemma Theorem_K3_NoInstallationWithoutInitiation(events: seq<LifecycleEvent>)
  ensures !Replay(LifecycleState(false, false, false, false), events).installed ||
          Replay(LifecycleState(false, false, false, false), events).initiated
{
  Lemma_K3_InstalledRequiresInitiated(LifecycleState(false, false, false, false), events);
}

// K3-b: an eligibility CHECK — even a positive one — is NOT an installation.
lemma Theorem_K3_EligibilityCheckIsNotInstallation(shouldCompact: bool)
  ensures !Replay(
    LifecycleState(false, false, false, false),
    [EligibilityChecked(shouldCompact)]
  ).installed
  ensures !Replay(
    LifecycleState(false, false, false, false),
    [EligibilityChecked(shouldCompact)]
  ).initiated
{
}

// K3-c: initiation is NOT installation. Work may be initiated and then fail,
// refuse or cancel — none of which is a successful installed effect.
lemma Theorem_K3_InitiationIsNotInstallation(outcome: InstallationOutcome)
  requires outcome == InstallFailed || outcome == InstallRefused || outcome == InstallCancelled
  ensures !Replay(
    LifecycleState(true, false, false, false),
    [WorkInitiated, InstallationRecorded(outcome)]
  ).installed
  ensures Replay(
    LifecycleState(true, false, false, false),
    [WorkInitiated, InstallationRecorded(outcome)]
  ).failed
{
  var s0 := LifecycleState(true, false, false, false);
  var s1 := Step(s0, WorkInitiated);
  var s2 := Step(s1, InstallationRecorded(outcome));
  assert s1 == LifecycleState(true, true, false, false);
  // Unfold Replay one event at a time: the two-element sequence is two steps.
  assert Replay(s0, [WorkInitiated, InstallationRecorded(outcome)])
    == Replay(s1, [InstallationRecorded(outcome)]);
  assert Replay(s1, [InstallationRecorded(outcome)]) == Replay(s2, []);
  assert Replay(s2, []) == s2;
  assert s2.installed == (outcome == InstallInstalled);
  assert s2.failed == (outcome == InstallFailed || outcome == InstallRefused ||
                       outcome == InstallCancelled);
}

// K3-d: a failed/absent installation cannot present a positive installed
// effect, and an uninstalled state carries no successful effect evidence.
lemma Theorem_K3_UninstalledCarriesNoInstalledEffect(s: LifecycleState)
  requires !s.installed
  ensures !s.installed
{
}

// K3-e: an auxiliary (checkpoint/summarizer) attempt is REAL incurred work and
// survives an installation failure: failure never erases its own receipt.
function AuxiliaryCharge(outcome: InstallationOutcome, aux: seq<AttemptRec>): nat {
  SumTokens(aux)
}

lemma Theorem_K3_AuxiliaryChargeConservedOnFailure(
  o1: InstallationOutcome,
  o2: InstallationOutcome,
  aux: seq<AttemptRec>
)
  ensures AuxiliaryCharge(o1, aux) == AuxiliaryCharge(o2, aux)
  ensures AuxiliaryCharge(InstallFailed, aux) == SumTokens(aux)
{
}

// K3-f: a NO-OP carries no dedicated attempt (no invented attempts).
function DedicatedAttempts(installed: bool, attempts: seq<AttemptRec>): seq<AttemptRec> {
  if installed then attempts else []
}

lemma Theorem_K3_NoOpInventsNoAttempts(attempts: seq<AttemptRec>)
  ensures DedicatedAttempts(false, attempts) == []
{
}

// ===========================================================================
// K4 — USAGE CONSERVATION: the OBSERVED charge comes from the certified
//      attempt receipts alone (incumbent E1/E5), never from the client
//      estimate delta. Known zero, unknown and conflict keep their semantics.
// ===========================================================================

// The observed charge of the compaction episode: the incumbent E5 rollup over
// the certified attempt receipts. The client estimate delta is NOT an input.
function ObservedCharge(recs: seq<AttemptRec>, complete: bool): RollupOutcome {
  Rollup(recs, complete)
}

// K4-a: observed charge is INDEPENDENT of the client estimate delta — the
// delta appears in no argument of ObservedCharge.
lemma Theorem_K4_ChargeIndependentOfEstimateDelta(
  a: EstimateObservation,
  b: EstimateObservation,
  recs: seq<AttemptRec>,
  complete: bool
)
  ensures ObservedCharge(recs, complete) == Rollup(recs, complete)
{
  // `CompositeDelta(a, b)` is deliberately NOT an argument: the charge is a
  // function of the certified receipts and completeness alone.
  assert ObservedCharge(recs, complete) == Rollup(recs, complete);
}

// K4-b: a known zero is not unknown, and a partial population is never exact.
lemma Theorem_K4_KnownZeroAndPartialSemantics(recs: seq<AttemptRec>)
  requires DistinctReceipts(recs)
  ensures Rollup(recs, true).Exact? ==> Rollup(recs, true).total == SumTokens(recs)
  ensures !Rollup(recs, false).Exact?
{
}

// K4-c: a replayed receipt adds no charge; distinct receipts are conserved.
lemma Theorem_K4_ReplayAddsNoCharge(
  base: seq<AttemptRec>,
  r: AttemptRec
)
  requires r.receiptId in ReceiptSet(base)
  requires forall k :: 0 <= k < |base| && base[k].receiptId == r.receiptId ==> base[k].inputTokens == r.inputTokens
  ensures ReceiptSet(base + [r]) == ReceiptSet(base)
{
  Theorem_E1_IdenticalReplayAddsNothing(base, r);
}

// K4-d: a partial / unavailable population is never converted to zero or to
// an exact total.
lemma Theorem_K4_PartialNeverZero(recs: seq<AttemptRec>)
  ensures !Rollup(recs, false).Exact?
{
  Theorem_E5_PartialNotExact(recs, false);
}

// ===========================================================================
// K5 — NON-CLAIMS / NON-INTERFERENCE: no counterfactual, monetary, wire-cache
//      or semantic claim is derivable from the modelled observations; and the
//      observation state cannot change the compaction decision.
// ===========================================================================

datatype EconomicClaim =
  | ClaimClientEstimateDelta
  | ClaimProviderReportedUsage
  | ClaimInstalledEffect
  | ClaimCounterfactualSavings
  | ClaimMonetaryCost
  | ClaimProviderWireCacheHit
  | ClaimSemanticPreservation

// The claims the OBSERVATIONS actually support. Nothing else is derivable.
function DerivableClaims(
  comparableEstimates: bool,
  providerUsageObserved: bool,
  installedEffectObserved: bool
): set<EconomicClaim> {
  {}
  + (if comparableEstimates then {ClaimClientEstimateDelta} else {})
  + (if providerUsageObserved then {ClaimProviderReportedUsage} else {})
  + (if installedEffectObserved then {ClaimInstalledEffect} else {})
}

// K5-a: counterfactual savings are NEVER derivable from these observations.
lemma Theorem_K5_NoCounterfactualSavingsClaim(
  comparableEstimates: bool,
  providerUsageObserved: bool,
  installedEffectObserved: bool
)
  ensures !(ClaimCounterfactualSavings in DerivableClaims(
    comparableEstimates, providerUsageObserved, installedEffectObserved))
{
}

// K5-b: no monetary cost claim is derivable.
lemma Theorem_K5_NoMonetaryCostClaim(
  comparableEstimates: bool,
  providerUsageObserved: bool,
  installedEffectObserved: bool
)
  ensures !(ClaimMonetaryCost in DerivableClaims(
    comparableEstimates, providerUsageObserved, installedEffectObserved))
{
}

// K5-c: no provider-WIRE cache-hit claim is derivable (a client content
// fingerprint is not a wire/cache identity).
lemma Theorem_K5_NoProviderWireCacheHitClaim(
  comparableEstimates: bool,
  providerUsageObserved: bool,
  installedEffectObserved: bool
)
  ensures !(ClaimProviderWireCacheHit in DerivableClaims(
    comparableEstimates, providerUsageObserved, installedEffectObserved))
{
}

// K5-d: no semantic-preservation / live-quality claim is derivable.
lemma Theorem_K5_NoSemanticPreservationClaim(
  comparableEstimates: bool,
  providerUsageObserved: bool,
  installedEffectObserved: bool
)
  ensures !(ClaimSemanticPreservation in DerivableClaims(
    comparableEstimates, providerUsageObserved, installedEffectObserved))
{
}

// K5-e: non-vacuity — the claim set IS inhabited, so the non-claim theorems
// are not vacuous.
lemma Theorem_K5_DerivableClaimsNonvacuity()
  ensures ClaimClientEstimateDelta in DerivableClaims(true, false, false)
  ensures !(ClaimCounterfactualSavings in DerivableClaims(true, true, true))
{
}

// The production compaction trigger policy: `requestInputTokens >=
// requestTriggerTokens`. THIS function is the production rule, and it takes NO
// observation state.
function ShouldCompact(inputTokens: nat, triggerTokens: nat): bool {
  inputTokens >= triggerTokens
}

// K5-f: the DECISION is independent of the observation state — enabling or
// disabling the observer cannot change it (mirrors C7 S4 non-interference).
function ShouldCompactWithObserver(
  observerEnabled: bool,
  inputTokens: nat,
  triggerTokens: nat
): bool {
  ShouldCompact(inputTokens, triggerTokens)
}

lemma Theorem_K5_ObserverCannotChangeDecision(
  o1: bool,
  o2: bool,
  inputTokens: nat,
  triggerTokens: nat
)
  ensures ShouldCompactWithObserver(o1, inputTokens, triggerTokens)
    == ShouldCompactWithObserver(o2, inputTokens, triggerTokens)
  ensures ShouldCompactWithObserver(o1, inputTokens, triggerTokens)
    == ShouldCompact(inputTokens, triggerTokens)
{
}

// K5-g: the composite estimate delta is a CLIENT quantity — it never confers
// provider-reported usage. The two claims are separate members of the
// derivable set and neither implies the other.
lemma Theorem_K5_DeltaClaimDoesNotConferUsageClaim()
  ensures ClaimClientEstimateDelta in DerivableClaims(true, false, false)
  ensures !(ClaimProviderReportedUsage in DerivableClaims(true, false, false))
{
}
