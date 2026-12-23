// ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01 — W3 FORMAL MODEL
//
// Bounded abstract transition system of the CHANGED boundary:
//   `foldExecutionRound` (observation admission, novelty grace, streak,
//   episode/run recovery counters) composed with `decideExecutionStagnation`
//   + `applyExecutionStagnationDecision` + `decideExecutionStagnationTermination`
//   (sdk/packages/shared/src/agents/execution-stagnation.ts).
//
// WHAT THIS MODEL DOES NOT CLAIM
// ------------------------------
//   - It does NOT prove that an observation is USEFUL, RELEVANT or that a
//     digest identifies semantic content. `RawObservation` is an
//     AUTHENTICATED abstract fact: producer trust, scope binding, outcome
//     polarity and a SET of canonical identities are given.
//   - It does NOT prove the truth of the external source or hash-collision
//     resistance. Identity equality is an abstract equality on `Identity`.
//   - It does NOT model timing, delivery, model requests or subprocesses.
//
// Pinned Dafny 4.11.0. No assume / axiom / {:verify false}.

datatype Policy = Policy(
  threshold: nat,
  episodeAllowance: nat,
  runCeiling: nat,
  graceBound: nat,
  enabled: bool
)

datatype Identity = Identity(id: nat)

datatype RawObservation = RawObservation(
  producerAuthenticated: bool,
  scopeBound: bool,
  outcomePositive: bool,
  identities: set<Identity>
)

datatype RoundKind = Inspected | Edited | Executed | Awaiting | Failed | Idle

datatype State = State(
  streak: nat,
  episodeCharges: nat,
  runCharges: nat,
  novel: nat,
  seen: set<Identity>,
  terminated: bool
)

// --- admission -----------------------------------------------------------------

predicate Admissible(r: RawObservation) {
  r.producerAuthenticated && r.scopeBound && r.outcomePositive && r.identities != {}
}

// F01: a NEW-EVIDENCE fact requires an admitted observation whose identities
// are ALL unseen.
predicate EstablishesNewEvidence(s: State, r: RawObservation) {
  Admissible(r) && r.identities * s.seen == {}
}

// The PREDECESSOR guard (the ESPC-02 defect): an empty episode history could
// not establish any advance. Preserved as the negative control (M5).
predicate EstablishesNewEvidenceLegacy(s: State, r: RawObservation) {
  |s.seen| > 0 && EstablishesNewEvidence(s, r)
}

predicate ContinuationGranted(s: State, p: Policy) {
  s.novel < p.graceBound
}

predicate ProductiveKind(k: RoundKind) {
  k == Edited || k == Executed || k == Awaiting
}

// --- the fold ------------------------------------------------------------------

function Advancing(s: State, r: RawObservation): State {
  State(s.streak, s.episodeCharges, s.runCharges, s.novel + 1,
        s.seen + r.identities, s.terminated)
}

function Charged(s: State, r: RawObservation): State {
  State(s.streak + 1, s.episodeCharges, s.runCharges, s.novel,
        s.seen + r.identities, s.terminated)
}

function Productive(s: State, r: RawObservation): State {
  State(0, 0, s.runCharges, 0, s.seen + r.identities, s.terminated)
}

function Fold(s: State, k: RoundKind, r: RawObservation, p: Policy): State {
  if k == Inspected && EstablishesNewEvidence(s, r) && ContinuationGranted(s, p) then
    Advancing(s, r)
  else if ProductiveKind(k) then
    Productive(s, r)
  else
    Charged(s, r)
}

// The PREDECESSOR fold (ESPC-02): identical except for the empty-history guard.
function FoldLegacy(s: State, k: RoundKind, r: RawObservation, p: Policy): State {
  if k == Inspected && EstablishesNewEvidenceLegacy(s, r) && ContinuationGranted(s, p) then
    Advancing(s, r)
  else if ProductiveKind(k) then
    Productive(s, r)
  else
    Charged(s, r)
}

// --- the recovery and terminal authorities -------------------------------------

predicate CorrectiveAvailable(s: State, p: Policy) {
  s.episodeCharges < p.episodeAllowance && s.runCharges < p.runCeiling
}

predicate Injectable(s: State, p: Policy) {
  p.enabled && s.streak >= p.threshold && CorrectiveAvailable(s, p)
}

predicate Terminates(s: State, k: RoundKind, p: Policy) {
  p.enabled && !ProductiveKind(k) && s.streak >= p.threshold && !CorrectiveAvailable(s, p)
}

function Inject(s: State): State {
  State(0, s.episodeCharges + 1, s.runCharges + 1, s.novel, s.seen, s.terminated)
}

// ============================================================================
// F01 — AUTHORITY SAFETY
// ============================================================================

lemma F01_AuthoritySafety(s: State, k: RoundKind, r: RawObservation, p: Policy)
  ensures Fold(s, k, r, p).novel > s.novel ==>
            (r.producerAuthenticated && r.scopeBound && r.outcomePositive &&
             r.identities != {}) &&
            r.identities * s.seen == {} &&
            k == Inspected && ContinuationGranted(s, p) &&
            Fold(s, k, r, p).streak == s.streak
{
}

lemma F01_NoCreditWithoutEvidence(s: State, k: RoundKind, r: RawObservation, p: Policy)
  requires !r.producerAuthenticated || !r.scopeBound || !r.outcomePositive ||
           r.identities == {} || r.identities * s.seen != {} || k != Inspected
  ensures Fold(s, k, r, p).novel <= s.novel
{
}

// ============================================================================
// F02 — OBSERVATION CONSERVATION
// ============================================================================

lemma F02_ObservationConservation(s: State, k: RoundKind, r: RawObservation, p: Policy)
  ensures Fold(s, k, r, p).seen == s.seen + r.identities
  ensures Fold(s, k, r, p).novel <= s.novel + 1
{
}

lemma F02_HistoryMonotone(s: State, k: RoundKind, r: RawObservation, p: Policy)
  ensures s.seen <= Fold(s, k, r, p).seen
{
}

// ============================================================================
// F03 — SEPARATION OF EVIDENCE, ENTITLEMENT, PRODUCTIVITY AND TERMINATION
// ============================================================================

lemma F03_NoveltyDoesNotAssertProgress(s: State, k: RoundKind, r: RawObservation, p: Policy)
  ensures Fold(s, k, r, p).novel > s.novel ==>
            !ProductiveKind(k) &&
            Fold(s, k, r, p).streak == s.streak &&
            Fold(s, k, r, p).episodeCharges == s.episodeCharges
{
}

lemma F03_ExhaustionIsNotRepetition()
  ensures exists s: State, r: RawObservation, p: Policy ::
            EstablishesNewEvidence(s, r) && !ContinuationGranted(s, p) &&
            Fold(s, Inspected, r, p).streak == s.streak + 1
{
  var s := State(0, 0, 0, 4, {}, false);
  var r := RawObservation(true, true, true, {Identity(1)});
  var p := Policy(5, 2, 4, 4, true);
  assert EstablishesNewEvidence(s, r);
  assert !ContinuationGranted(s, p);
  assert Fold(s, Inspected, r, p).streak == s.streak + 1;
}

// ============================================================================
// F04 — ACCOUNTING SINGLE-STEP
// ============================================================================

lemma F04_SingleStepBounds(s: State, k: RoundKind, r: RawObservation, p: Policy)
  ensures Fold(s, k, r, p).streak <= s.streak + 1
  ensures Fold(s, k, r, p).runCharges == s.runCharges
  ensures Fold(s, k, r, p).episodeCharges <= s.episodeCharges
  ensures Fold(s, k, r, p).novel <= s.novel + 1
  ensures Fold(s, k, r, p).novel > s.novel ==> Fold(s, k, r, p).novel <= p.graceBound
{
}

lemma F04_InjectionSingleStep(s: State)
  ensures Inject(s).episodeCharges == s.episodeCharges + 1
  ensures Inject(s).runCharges == s.runCharges + 1
  ensures Inject(s).streak == 0
  ensures Inject(s).novel == s.novel
  ensures Inject(s).seen == s.seen
{
}

// ============================================================================
// F05 — LEGITIMATE EXPLORATION PROTECTION
// ============================================================================

lemma F05_LegitimateExplorationProtection(s: State, r: RawObservation, p: Policy)
  requires EstablishesNewEvidence(s, r)
  requires ContinuationGranted(s, p)
  requires s.streak < p.threshold
  requires p.enabled
  ensures var t := Fold(s, Inspected, r, p);
            t.streak == s.streak && t.episodeCharges == s.episodeCharges &&
            t.runCharges == s.runCharges && t.novel == s.novel + 1 &&
            !Injectable(t, p) && !Terminates(t, Inspected, p)
{
}

// F05b — THE ESPC-02 CAUSAL DISCRIMINATOR (the W1b RED, formally).
// The FIRST trusted observation of a run (empty history) establishes new
// evidence and is NOT charged while entitlement is available.
lemma F05b_FirstObservationAdmitted(s: State, r: RawObservation, p: Policy)
  requires |s.seen| == 0 && Admissible(r) && s.novel < p.graceBound
  requires s.streak < p.threshold && p.enabled
  ensures Fold(s, Inspected, r, p).streak == s.streak
  ensures Fold(s, Inspected, r, p).novel == s.novel + 1
{
}

// The predecessor GUARD is the defect: the same round is charged.
lemma F05c_LegacyGuardChargesTheFirstObservation(s: State, r: RawObservation, p: Policy)
  requires |s.seen| == 0 && Admissible(r) && s.novel < p.graceBound
  ensures FoldLegacy(s, Inspected, r, p).streak == s.streak + 1
  ensures FoldLegacy(s, Inspected, r, p).novel == s.novel
{
}

// ============================================================================
// F06 — NON-ADVANCEMENT CONTAINMENT
// ============================================================================

function EmptyObservation(): RawObservation {
  RawObservation(false, false, false, {})
}

// One non-advancing round (no observation fact at all) with the incumbent
// recovery transition composed in.
function StallRound(s: State, p: Policy): State {
  var f := Fold(s, Inspected, EmptyObservation(), p);
  if Injectable(f, p) then Inject(f) else f
}

function Iterate(s: State, p: Policy, n: nat): State
  decreases n
{
  if n == 0 then s else Iterate(StallRound(s, p), p, n - 1)
}

function NatSub(a: nat, b: nat): nat {
  if a >= b then a - b else 0
}

function MinNat(a: nat, b: nat): nat {
  if a < b then a else b
}

// Remaining recovery authority = min(remaining episode allowance, remaining
// run ceiling). A recovery charge decrements BOTH counters, so the composed
// bound counts the minimum of the two remaining entitlements.
function MinAuthority(s: State, p: Policy): nat {
  MinNat(NatSub(p.episodeAllowance, s.episodeCharges), NatSub(p.runCeiling, s.runCharges))
}

// Repeated addition (linear, avoids nonlinear multiplication arithmetic):
// MulAdd(t, k) == t added k times.
function MulAdd(t: nat, k: nat): nat
  decreases k
{
  if k == 0 then 0 else t + MulAdd(t, k - 1)
}

lemma MulAddPositive(t: nat, k: nat)
  requires t > 0 && k > 0
  ensures MulAdd(t, k) >= t
  decreases k
{
  if k > 1 {
    MulAddPositive(t, k - 1);
  }
}

// Coarse finite bound from an arbitrary streak:
//   threshold added (MinAuthority + 2) times
// covers the initial climb to the threshold, one threshold-sized climb per
// remaining recovery, and one terminal threshold-sized tail.
function TerminalBound(s: State, p: Policy): nat {
  MulAdd(p.threshold, MinAuthority(s, p) + 2)
}

lemma MinAuthorityDecrementsOnInject(s: State, p: Policy)
  requires CorrectiveAvailable(s, p)
  ensures MinAuthority(Inject(Charged(s, EmptyObservation())), p) == MinAuthority(s, p) - 1
{
}

lemma StallStreakGrows(s: State, p: Policy, n: nat)
  requires !CorrectiveAvailable(s, p)
  ensures var t := Iterate(s, p, n);
          t.streak == s.streak + n && !CorrectiveAvailable(t, p) &&
          t.episodeCharges == s.episodeCharges && t.runCharges == s.runCharges
  decreases n
{
  if n == 0 {
  } else {
    var f := Fold(s, Inspected, EmptyObservation(), p);
    assert f.streak == s.streak + 1;
    assert !Injectable(f, p);
    assert StallRound(s, p) == f;
    StallStreakGrows(StallRound(s, p), p, n - 1);
  }
}

lemma StallInjectsWithinThreshold(s: State, p: Policy)
  requires CorrectiveAvailable(s, p) && p.enabled && p.threshold > 0
  requires s.streak < p.threshold
  ensures var t := Iterate(s, p, p.threshold - s.streak);
          t.streak == 0 && t.episodeCharges == s.episodeCharges + 1 &&
          t.runCharges == s.runCharges + 1 &&
          MinAuthority(t, p) == MinAuthority(s, p) - 1
  decreases p.threshold - s.streak
{
  if s.streak + 1 < p.threshold {
    var f := Fold(s, Inspected, EmptyObservation(), p);
    assert f.streak == s.streak + 1;
    assert !Injectable(f, p);
    assert StallRound(s, p) == f;
    StallInjectsWithinThreshold(StallRound(s, p), p);
  } else {
    var f := Fold(s, Inspected, EmptyObservation(), p);
    assert f.streak == p.threshold;
    assert Injectable(f, p);
    assert StallRound(s, p) == Inject(f);
    MinAuthorityDecrementsOnInject(s, p);
  }
}

lemma IterateSplit(s: State, p: Policy, n: nat, m: nat)
  ensures Iterate(s, p, n + m) == Iterate(Iterate(s, p, n), p, m)
  decreases n
{
  if n == 0 {
  } else {
    assert n + m >= 1;
    assert Iterate(s, p, n + m) == Iterate(StallRound(s, p), p, n + m - 1);
    assert n + m - 1 == (n - 1) + m;
    IterateSplit(StallRound(s, p), p, n - 1, m);
  }
}

lemma TerminalPersists(s: State, p: Policy, n: nat)
  requires s.streak >= p.threshold && !CorrectiveAvailable(s, p)
  ensures var t := Iterate(s, p, n);
          t.streak >= p.threshold && !CorrectiveAvailable(t, p)
{
  StallStreakGrows(s, p, n);
}

lemma TerminalPersistsMore(s: State, p: Policy, n: nat, m: nat)
  requires var t := Iterate(s, p, n);
           t.streak >= p.threshold && !CorrectiveAvailable(t, p)
  ensures var u := Iterate(s, p, n + m);
          u.streak >= p.threshold && !CorrectiveAvailable(u, p)
{
  IterateSplit(s, p, n, m);
  TerminalPersists(Iterate(s, p, n), p, m);
}

lemma MinAuthorityPositive(s: State, p: Policy)
  requires CorrectiveAvailable(s, p)
  ensures MinAuthority(s, p) >= 1
{
}

lemma StallTerminal(s: State, p: Policy)
  requires p.enabled && p.threshold > 0
  ensures var t := Iterate(s, p, TerminalBound(s, p));
          t.streak >= p.threshold && !CorrectiveAvailable(t, p)
  decreases MinAuthority(s, p)
{
  if !CorrectiveAvailable(s, p) {
    StallStreakGrows(s, p, TerminalBound(s, p));
    assert TerminalBound(s, p) >= p.threshold;
  } else if s.streak >= p.threshold {
    MinAuthorityPositive(s, p);
    var f := Fold(s, Inspected, EmptyObservation(), p);
    assert f == Charged(s, EmptyObservation());
    assert f.streak == s.streak + 1;
    assert Injectable(f, p);
    assert StallRound(s, p) == Inject(f);
    MinAuthorityDecrementsOnInject(s, p);
    assert MinAuthority(StallRound(s, p), p) == MinAuthority(s, p) - 1;
    StallTerminal(StallRound(s, p), p);
    assert TerminalBound(s, p) == MulAdd(p.threshold, MinAuthority(StallRound(s, p), p) + 3);
    assert TerminalBound(s, p) == TerminalBound(StallRound(s, p), p) + p.threshold;
    assert Iterate(s, p, TerminalBound(s, p)) ==
           Iterate(StallRound(s, p), p, TerminalBound(s, p) - 1);
    assert TerminalBound(s, p) - 1 == TerminalBound(StallRound(s, p), p) + (p.threshold - 1);
    TerminalPersistsMore(StallRound(s, p), p, TerminalBound(StallRound(s, p), p), p.threshold - 1);
    assert Iterate(s, p, TerminalBound(s, p)) ==
           Iterate(StallRound(s, p), p, TerminalBound(StallRound(s, p), p) + (p.threshold - 1));
  } else {
    MinAuthorityPositive(s, p);
    StallInjectsWithinThreshold(s, p);
    var t := Iterate(s, p, p.threshold - s.streak);
    assert t.streak == 0 && MinAuthority(t, p) == MinAuthority(s, p) - 1;
    StallTerminal(t, p);
    assert TerminalBound(s, p) == MulAdd(p.threshold, MinAuthority(t, p) + 3);
    assert TerminalBound(s, p) == TerminalBound(t, p) + p.threshold;
    IterateSplit(s, p, p.threshold - s.streak, TerminalBound(t, p) + s.streak);
    assert (p.threshold - s.streak) + (TerminalBound(t, p) + s.streak) == TerminalBound(s, p);
    TerminalPersistsMore(t, p, TerminalBound(t, p), s.streak);
  }
}

// ============================================================================
// F07 — RECOVERY CONSERVATION
// ============================================================================

lemma F07_RunCeilingNeverReplenished(s: State, k: RoundKind, r: RawObservation, p: Policy)
  ensures Fold(s, k, r, p).runCharges == s.runCharges
{
}

lemma F07_NoInjectionBeyondCeiling(s: State, p: Policy)
  requires s.runCharges >= p.runCeiling || s.episodeCharges >= p.episodeAllowance
  ensures !Injectable(s, p)
{
}

lemma F07_ProductiveResolvesEpisodeOnly(s: State, r: RawObservation)
  ensures Productive(s, r).episodeCharges == 0
  ensures Productive(s, r).runCharges == s.runCharges
{
}

// ============================================================================
// F08 — TERMINAL CORRECTNESS AND ABSORPTION
// ============================================================================

lemma F08_TerminationRequiresThresholdAndExhaustion(s: State, k: RoundKind, p: Policy)
  requires Terminates(s, k, p)
  ensures s.streak >= p.threshold
  ensures !CorrectiveAvailable(s, p)
  ensures !ProductiveKind(k)
{
}

lemma F08_ProductiveNeverTerminates(s: State, k: RoundKind, r: RawObservation, p: Policy)
  requires ProductiveKind(k)
  ensures !Terminates(Fold(s, k, r, p), k, p)
{
}

lemma F08_TerminalAbsorption(s: State, p: Policy)
  requires s.streak >= p.threshold && !CorrectiveAvailable(s, p) && p.enabled
  ensures !Injectable(s, p)
  ensures Terminates(s, Inspected, p)
{
}

// ============================================================================
// F09 — PAIRED DISCRIMINATOR AND COMPATIBILITY
// ============================================================================

lemma F09_PositiveAndNegativePair()
  ensures exists s: State, r: RawObservation, p: Policy ::
            Fold(s, Inspected, r, p).streak == s.streak &&
            Fold(s, Inspected, r, p).novel == s.novel + 1 &&
            Fold(s, Inspected, r, p).episodeCharges == s.episodeCharges
  ensures exists s: State, r: RawObservation, p: Policy ::
            Fold(s, Inspected, r, p).streak == s.streak + 1 &&
            Fold(s, Inspected, r, p).novel == s.novel
{
  var r := RawObservation(true, true, true, {Identity(1)});
  var p := Policy(5, 2, 4, 150, true);
  var sPos := State(0, 0, 0, 0, {}, false);
  var sNeg := State(0, 0, 0, 0, {Identity(1)}, false);
  assert Fold(sPos, Inspected, r, p).novel == sPos.novel + 1;
  assert Fold(sNeg, Inspected, r, p).streak == sNeg.streak + 1;
}

lemma F09_RejectsIneligibleClasses(s: State, p: Policy)
  ensures Fold(s, Inspected, RawObservation(false, true, true, {Identity(2)}), p).novel == s.novel
  ensures Fold(s, Failed, RawObservation(true, true, true, {Identity(2)}), p).novel == s.novel
  ensures Fold(s, Idle, RawObservation(true, true, true, {Identity(2)}), p).novel == s.novel
  ensures Fold(s, Inspected, RawObservation(true, true, false, {Identity(2)}), p).novel == s.novel
{
}

lemma F09_ProductiveResetsStreak(s: State, k: RoundKind, r: RawObservation, p: Policy)
  requires ProductiveKind(k)
  ensures Fold(s, k, r, p).streak == 0
  ensures Fold(s, k, r, p).episodeCharges == 0
{
}

// ============================================================================
// F10 — BUDGET / LINEAGE INDEPENDENCE
// ============================================================================

lemma F10_GraceIsFiniteAndIndependent(s: State, k: RoundKind, r: RawObservation, p: Policy)
  ensures Fold(s, k, r, p).runCharges == s.runCharges
  ensures Fold(s, k, r, p).novel <= s.novel + 1
  ensures Fold(s, k, r, p).novel > s.novel ==> s.novel < p.graceBound
{
}

lemma F10_ObservationCannotExpandAuthority(s: State, r: RawObservation, p: Policy)
  requires Fold(s, Inspected, r, p).novel > s.novel
  ensures Fold(s, Inspected, r, p).runCharges == s.runCharges
  ensures Fold(s, Inspected, r, p).episodeCharges == s.episodeCharges
  ensures Fold(s, Inspected, r, p).seen == s.seen + r.identities
{
}
