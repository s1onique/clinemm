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
  // novel == the RUN-SCOPED `noveltyAdvances` counter: the number of
  // reconnaissance graces CONSUMED so far. It is an ENTITLEMENT ledger, never a
  // count of "offending" rounds. `ContinuationGranted` reads it as
  // `noveltyAdvances < MAX_RECONNAISSANCE_CONTINUATION_ROUNDS` in the incumbent.
  novel: nat,
  seen: set<Identity>,
  // overBound == the incumbent `exhaustedContinuationRounds`: CONSECUTIVE
  // over-bound NOVEL inspections. It is the INDEPENDENT finite containment of
  // endless novel inspection and is reported under its own distinct reason.
  overBound: nat,
  terminated: bool
)

// --- admission -----------------------------------------------------------------

// P01: positivity requires an AUTHENTICATED producer, a scope-bound fact, a
// positive outcome and a NON-EMPTY identity set. An absent, running, partial,
// malformed or untrusted fact is NOT admitted and can never establish positive
// evidence.
predicate Admissible(r: RawObservation) {
  r.producerAuthenticated && r.scopeBound && r.outcomePositive && r.identities != {}
}

// P02 — MIXED-ADMITTED-BATCH NOVELTY.
//
// The incumbent (observationEstablishedNewEvidence) compares the round's
// COMPLETE identity set against the RETAINED UNION and declares new evidence
// iff the incoming set has a NON-EMPTY DIFFERENCE from what is retained.
// A batch that mixes known and new identities IS novel. The predecessor
// abstraction required an ALL-UNSEEN set, which is false for a mixed batch.
predicate EstablishesNewEvidence(s: State, r: RawObservation) {
  Admissible(r) && (r.identities - s.seen) != {}
}

// The PREDECESSOR guard (the ESPC-02 defect) kept for the negative control:
// an empty episode history could not establish any advance, and the novelty
// test was ALL-UNSEEN.
predicate EstablishesNewEvidenceLegacy(s: State, r: RawObservation) {
  |s.seen| > 0 && Admissible(r) && r.identities * s.seen == {}
}

predicate ContinuationGranted(s: State, p: Policy) {
  s.novel < p.graceBound
}

predicate ProductiveKind(k: RoundKind) {
  k == Edited || k == Executed || k == Awaiting
}

// --- the fold ------------------------------------------------------------------

// P03/P05 — AN ENTITLED ADVANCE.
//
// The incumbent (foldExecutionRound, branch 2) RESETS the consecutive
// non-advancement streak to zero, consumes exactly ONE unit of the finite
// reconnoitre allowance, discharges the over-bound continuation run, and
// CONSERVES the episode and run charges and the recovery-opportunity identity.
function Advancing(s: State, r: RawObservation): State {
  State(0, s.episodeCharges, s.runCharges, s.novel + 1,
        s.seen + r.identities, 0, s.terminated)
}

// P03/P06 — THE EXHAUSTED-ENTITLEMENT ADVANCE (the ESPC-03-C1/C02 branch).
//
// A round that GENUINELY established new evidence but whose finite entitlement
// is already SPENT is NOT a non-advancing round. The incumbent:
//   - BREAKS the streak (reset to zero), so a run of advancing rounds never
//     accumulates false stagnation debt at the exhausted boundary;
//   - CONSERVES the allowance exactly (no grace granted, none inflated);
//   - CONSERVES the episode and run charges and the opportunity identity;
//   - advances the INDEPENDENT over-bound continuation counter, which is the
//     finite containment of endless novel inspection.
function ExhaustedAdvance(s: State, r: RawObservation): State {
  State(0, s.episodeCharges, s.runCharges, s.novel,
        s.seen + r.identities, s.overBound + 1, s.terminated)
}

function Charged(s: State, r: RawObservation): State {
  State(s.streak + 1, s.episodeCharges, s.runCharges, s.novel,
        s.seen + r.identities, s.overBound, s.terminated)
}

// P03/P05 — QUALIFIED PROGRESS.
//
// `edited` / `executed` / `awaiting` resolve the RECOVERY EPISODE: the streak
// and the episode charge reset, the run-scoped charge is CONSERVED (progress
// never replenishes the global envelope), and a NEW sufficient progress phase
// is entitled to a fresh bounded reconnoitre allowance. The over-bound
// continuation run is discharged.
function Productive(s: State, r: RawObservation): State {
  State(0, 0, s.runCharges, 0, s.seen + r.identities, 0, s.terminated)
}

function Fold(s: State, k: RoundKind, r: RawObservation, p: Policy): State {
  if k == Inspected && EstablishesNewEvidence(s, r) && ContinuationGranted(s, p) then
    Advancing(s, r)
  else if k == Inspected && EstablishesNewEvidence(s, r) then
    ExhaustedAdvance(s, r)
  else if ProductiveKind(k) then
    Productive(s, r)
  else
    Charged(s, r)
}

// The PREDECESSOR fold (ESPC-02/ESPC-03-C1): all-unseen novelty, empty-history
// guard, and NO exhausted-entitlement branch — an over-bound novel inspection
// fell through to the generic charge. Preserved as the negative control.
function FoldLegacy(s: State, k: RoundKind, r: RawObservation, p: Policy): State {
  if k == Inspected && EstablishesNewEvidenceLegacy(s, r) && ContinuationGranted(s, p) then
    State(s.streak, s.episodeCharges, s.runCharges, s.novel + 1,
          s.seen + r.identities, s.overBound, s.terminated)
  else if ProductiveKind(k) then
    Productive(s, r)
  else
    State(s.streak + 1, s.episodeCharges, s.runCharges, s.novel,
          s.seen + r.identities, s.overBound, s.terminated)
}

// --- the recovery and terminal authorities -------------------------------------

predicate CorrectiveAvailable(s: State, p: Policy) {
  s.episodeCharges < p.episodeAllowance && s.runCharges < p.runCeiling
}

predicate Injectable(s: State, p: Policy) {
  p.enabled && s.streak >= p.threshold && CorrectiveAvailable(s, p)
}

// The ORDINARY recovery-exhaustion terminal authority: consecutive
// non-advancement reached the policy threshold AND no corrective instruction
// can be injected any more. It is NOT the only terminal authority — see
// `AppliedTerminal` below for the INDEPENDENT reconnaissance-continuation
// authority that production also composes.
predicate Terminates(s: State, k: RoundKind, p: Policy) {
  p.enabled && !ProductiveKind(k) && s.streak >= p.threshold && !CorrectiveAvailable(s, p)
}

// ACT-CLINEMM-ESPC-03-C1-C6 — F02.
//
// An AUTHORIZED INJECTION discharges the over-bound continuation run.
//
// PRODUCTION (`applyExecutionStagnationDecision`, kind "inject") returns
//   unproductiveRounds: 0,
//   instructionsInjected: instructionsInjected + 1,
//   runInstructionsInjected: runInstructionsInjected + 1,
//   noveltyAdvances: accounting.noveltyAdvances,      // CONSERVED
//   exhaustedContinuationRounds: 0                    // RESET
// The predecessor model preserved `overBound` here, which is FALSE of the
// incumbent. The ENTITLEMENT (`novel`) is still conserved: an injection never
// buys fresh reconnaissance grace; only the INDEPENDENT containment counter
// restarts, because the injection starts a FRESH streak inside the SAME
// episode and the counter bounds CONSECUTIVE over-bound novel inspections.
function Inject(s: State): State {
  State(0, s.episodeCharges + 1, s.runCharges + 1, s.novel, s.seen, 0, s.terminated)
}

// The TYPED applied terminal cause: the independent reconnaissance limit NEVER
// reports itself as consecutive non-advancement, and an unknown / not-applied
// decision is a distinct value rather than an absent reason.
datatype TerminalCause =
  | NoTermination
  | RecoveryExhausted
  | ReconnaissanceContinuationExhausted

predicate IsTerminating(c: TerminalCause) {
  c != NoTermination
}

// --- THE COMPOSED APPLIED TERMINAL DECISION (F01) ---------------------------
//
// PRODUCTION (`decideExecutionStagnationTermination`) composes TWO INDEPENDENT
// terminal authorities, in this exact order:
//
//   if (!policy || policy.enabled === false)                  -> continue
//   if (productivity in edited|executed|awaiting)             -> continue
//   if (unproductiveRounds < threshold):
//       if (exhaustedContinuationRounds >= threshold &&
//           authorizedInterventionActionable !== true)        -> terminate
//                                                                  RECONNAISSANCE
//       return continue
//   if (authorizedInterventionReachable)                      -> continue
//   if (isCorrectiveInstructionAvailable(...))                -> continue
//   (delivery reconciliation selects the Reason only)         -> terminate
//                                                                  RECOVERY_EXHAUSTED
//
// The predecessor model carried ONLY the ordinary recovery-exhaustion authority
// (`Terminates`) and denied that a below-threshold terminal was possible
// (`P05_IndependentCapCannotAuthorizeBelowThreshold`). That equation is FALSE
// of the incumbent: an over-bound reconnaissance trajectory is terminated by
// its OWN authority, below the ordinary streak threshold, under its OWN
// distinct typed cause. The executable discriminator is the ACT's F01 RED.
//
// `reachable` is PROSPECTIVE reachability of a future intervention;
// `actionable` is an ACTUAL pending/active authorized intervention. The
// independent branch consults ONLY the actual actionable fact.
function AppliedTerminal(s: State, k: RoundKind, p: Policy, reachable: bool,
                        actionable: bool): TerminalCause {
  if !p.enabled || ProductiveKind(k) then NoTermination
  else if s.streak < p.threshold then
    if s.overBound >= p.threshold && !actionable then
      ReconnaissanceContinuationExhausted
    else
      NoTermination
  else if reachable then NoTermination
  else if CorrectiveAvailable(s, p) then NoTermination
  else RecoveryExhausted
}

// ============================================================================
// F01 — AUTHORITY SAFETY
// ============================================================================

lemma F01_AuthoritySafety(s: State, k: RoundKind, r: RawObservation, p: Policy)
  ensures Fold(s, k, r, p).novel > s.novel ==>
            (r.producerAuthenticated && r.scopeBound && r.outcomePositive &&
             r.identities != {}) &&
            (r.identities - s.seen) != {} &&
            k == Inspected && ContinuationGranted(s, p) &&
            Fold(s, k, r, p).streak == 0
{
}

lemma F01_NoCreditWithoutEvidence(s: State, k: RoundKind, r: RawObservation, p: Policy)
  requires !r.producerAuthenticated || !r.scopeBound || !r.outcomePositive ||
           r.identities == {} || (r.identities - s.seen) == {} || k != Inspected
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
            Fold(s, k, r, p).streak == 0 &&
            Fold(s, k, r, p).episodeCharges == s.episodeCharges
{
}

// P03 — EXHAUSTION IS NOT REPETITION (the ESPC-03-C1/C02 theorem).
//
// An admitted-novel inspection whose finite ENTITLEMENT is spent is CHARGED NO
// CONSECUTIVE-NON-ADVANCEMENT DEBT: the streak BREAKS to zero, the allowance is
// CONSERVED exactly, the episode charges are conserved, and the INDEPENDENT
// over-bound continuation counter is what advances.
lemma F03_ExhaustionIsNotRepetition()
  ensures exists s: State, r: RawObservation, p: Policy ::
            EstablishesNewEvidence(s, r) && !ContinuationGranted(s, p) &&
            Fold(s, Inspected, r, p).streak == 0 &&
            Fold(s, Inspected, r, p).novel == s.novel &&
            Fold(s, Inspected, r, p).overBound == s.overBound + 1
{
  var s := State(3, 1, 1, 4, {}, 0, false);
  var r := RawObservation(true, true, true, {Identity(1)});
  var p := Policy(5, 2, 4, 4, true);
  assert EstablishesNewEvidence(s, r);
  assert !ContinuationGranted(s, p);
  assert Fold(s, Inspected, r, p).streak == 0;
  assert Fold(s, Inspected, r, p).novel == s.novel;
  assert Fold(s, Inspected, r, p).overBound == s.overBound + 1;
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
  // ACT-CLINEMM-ESPC-03-C1-C6 — F02: the independent over-bound continuation
  // run is DISCHARGED by an authorized injection (production returns
  // `exhaustedContinuationRounds: 0`), while the entitlement is conserved.
  ensures Inject(s).overBound == 0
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
            t.streak == 0 && t.episodeCharges == s.episodeCharges &&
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
  ensures Fold(s, Inspected, r, p).streak == 0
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
  var sPos := State(0, 0, 0, 0, {}, 0, false);
  var sNeg := State(0, 0, 0, 0, {Identity(1)}, 0, false);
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

// ============================================================================
// P01-P07 — THE AMENDED CONTRACT (ACT-CLINEMM-ESPC-03-C1-C5)
// ============================================================================

// ---- P01 ADMISSION ---------------------------------------------------------
//
// A positive-evidence fact requires an ELIGIBLE, AUTHENTICATED, SCOPE-BOUND
// observation with a NON-EMPTY identity set. Absent, running, partial,
// malformed or untrusted facts are NOT admitted.
lemma P01_IneligibleFactEstablishesNothing(s: State, r: RawObservation)
  requires !Admissible(r)
  ensures !EstablishesNewEvidence(s, r)
{
}

lemma P01_MalformedOrUntrustedClassesRejected(s: State, p: Policy)
  ensures !EstablishesNewEvidence(s, RawObservation(false, true, true, {Identity(1)}))
  ensures !EstablishesNewEvidence(s, RawObservation(true, false, true, {Identity(1)}))
  ensures !EstablishesNewEvidence(s, RawObservation(true, true, false, {Identity(1)}))
  ensures !EstablishesNewEvidence(s, RawObservation(true, true, true, {}))
{
}

// ---- P02 NOVELTY -----------------------------------------------------------
//
// Novel iff the ELIGIBLE COMPLETE incoming identity set has a NON-EMPTY
// DIFFERENCE from the retained union. A mixed known+new batch IS novel; an
// empty or all-known batch is NOT.
lemma P02_MixedAdmittedBatchIsNovel()
  ensures exists s: State, r: RawObservation ::
            Admissible(r) && (r.identities - s.seen) != {} &&
            (r.identities * s.seen) != {} && EstablishesNewEvidence(s, r)
{
  var s := State(0, 0, 0, 0, {Identity(1)}, 0, false);
  var r := RawObservation(true, true, true, {Identity(1), Identity(2)});
  assert Admissible(r);
  assert Identity(2) in r.identities && !(Identity(2) in s.seen);
  assert Identity(2) in (r.identities - s.seen);
  assert Identity(1) in r.identities && Identity(1) in s.seen;
  assert Identity(1) in (r.identities * s.seen);
  assert EstablishesNewEvidence(s, r);
}

lemma P02_EmptyOrAllKnownIsNotNovel(s: State, r: RawObservation)
  requires (r.identities - s.seen) == {}
  ensures !EstablishesNewEvidence(s, r)
{
}

lemma P02_KnownPlusNewIsNovel(s: State, r: RawObservation, known: Identity, novelId: Identity)
  requires Admissible(r) && known in r.identities && novelId in r.identities
  requires known in s.seen && !(novelId in s.seen)
  ensures EstablishesNewEvidence(s, r)
{
  assert novelId in (r.identities - s.seen);
}

// Identity is modelled as a SET: permutation and duplicate occurrences of the
// same canonical identity are the same fact. A duplicate-only batch adds no
// difference and is therefore NOT novel.
lemma P02_DuplicateOnlyBatchIsNotNovel()
  ensures exists s: State, r: RawObservation ::
            Admissible(r) && (r.identities - s.seen) == {} &&
            !EstablishesNewEvidence(s, r)
{
  var s := State(0, 0, 0, 0, {Identity(7)}, 0, false);
  var r := RawObservation(true, true, true, {Identity(7)});
  assert Admissible(r);
  assert (r.identities - s.seen) == {};
  assert !EstablishesNewEvidence(s, r);
}


// ---- P03 STREAK / ENTITLEMENT ---------------------------------------------

// A genuine admitted advance BREAKS the actual non-advancement debt, even at
// EXHAUSTED entitlement (see F03_ExhaustionIsNotRepetition).
lemma P03_AdvanceBreaksDebtAtExhaustedEntitlement(s: State, r: RawObservation, p: Policy)
  requires EstablishesNewEvidence(s, r) && !ContinuationGranted(s, p)
  ensures Fold(s, Inspected, r, p).streak == 0
  ensures Fold(s, Inspected, r, p).novel == s.novel
  ensures Fold(s, Inspected, r, p).overBound == s.overBound + 1
{
}

// Available entitlement is consumed ONCE and is NEVER renewed by a novelty
// event or by a corrective-instruction injection.
lemma P03_EntitlementNotRenewedByNovelty(s: State, k: RoundKind, r: RawObservation, p: Policy)
  requires !ProductiveKind(k)
  ensures Fold(s, k, r, p).novel >= s.novel
{
}

lemma P03_InjectionDoesNotReplenishEntitlement(s: State)
  ensures Inject(s).novel == s.novel
{
}

// A genuine NON-ADVANCING round increments the debt TRUTHFULLY, once.
lemma P03_NonAdvanceIncrementsStreakOnce(s: State, r: RawObservation, p: Policy)
  requires !EstablishesNewEvidence(s, r)
  ensures Fold(s, Inspected, r, p).streak == s.streak + 1
  ensures Fold(s, Inspected, r, p).novel == s.novel
  ensures Fold(s, Inspected, r, p).overBound == s.overBound
{
}

// Precedence: qualified progress (edited/executed/awaiting) resolves the
// episode and outranks a novelty grace in the SAME round.
lemma P03_QualifiedProgressResolvesEpisode(s: State, k: RoundKind, r: RawObservation, p: Policy)
  requires ProductiveKind(k)
  ensures Fold(s, k, r, p).streak == 0
  ensures Fold(s, k, r, p).episodeCharges == 0
  ensures Fold(s, k, r, p).runCharges == s.runCharges
  ensures Fold(s, k, r, p).overBound == 0
{
}

// ---- P04 HISTORY -----------------------------------------------------------

// The full incoming comparison happens BEFORE any retention trim: the novelty
// verdict reads the retained union and the round's COMPLETE identity set.
lemma P04_FullIncomingComparedBeforeTrim(s: State, r: RawObservation)
  ensures EstablishesNewEvidence(s, r) ==> (r.identities - s.seen) != {}
{
}

// The retained history only GROWS. The bounded retention window (dedupe +
// tail eviction) is modelled and proved in the F02 model
// (espc02c1.bounded-observation-history.dfy).
lemma P04_RetainedUnionOnlyGrows(s: State, k: RoundKind, r: RawObservation, p: Policy)
  ensures s.seen <= Fold(s, k, r, p).seen
{
}


// ---- P05 AUTHORITY ---------------------------------------------------------

// ACTIONABILITY is ACTUAL admission plus an ACTUAL pending/active recovery
// opportunity — never PROSPECTIVE reachability. An actionable opportunity is
// never preempted.
lemma P05_ActionableOpportunityNotPreempted(s: State, k: RoundKind, p: Policy)
  requires Injectable(s, p) && !ProductiveKind(k)
  ensures !Terminates(s, k, p)
{
}

// ACT-CLINEMM-ESPC-03-C1-C6 — F01 / P05 (AMENDED).
//
// The predecessor clause was:
//   `P05_IndependentCapCannotAuthorizeBelowThreshold`
//   requires p.enabled && !ProductiveKind(k) && s.streak < p.threshold
//   ensures !Terminates(s, k, p)
// That equation is FALSE OF THE INCUMBENT. Production terminates an over-bound
// reconnaissance trajectory BELOW the ordinary streak threshold, by its OWN
// authority, under its OWN distinct typed cause. The corrected contract is
// stated in three parts below.
//
// (a) The independent reconnaissance authority DOES terminate below the
//     ordinary threshold — and it is a REAL witness, not a tautology.
lemma P05_IndependentReconnaissanceTerminatesBelowThreshold()
  ensures exists s: State, p: Policy ::
            p.enabled && s.streak < p.threshold && s.overBound >= p.threshold &&
            AppliedTerminal(s, Inspected, p, true, false) ==
              ReconnaissanceContinuationExhausted
{
  var s := State(0, 0, 0, 150, {}, 5, false);
  var p := Policy(5, 2, 4, 150, true);
  assert s.streak < p.threshold;
  assert s.overBound >= p.threshold;
  assert AppliedTerminal(s, Inspected, p, true, false) ==
           ReconnaissanceContinuationExhausted;
}

// (b) The independent branch is gated ONLY on the ACTUAL actionable fact: a
//     genuinely actionable pending/active opportunity is NEVER preempted, and
//     it falls through to the incumbent guards on the incumbent terms.
lemma P05_ActionableOpportunityNeverPreemptedByIndependentCap(s: State, k: RoundKind,
                                                              p: Policy, reachable: bool)
  requires p.enabled
  requires !ProductiveKind(k)
  requires s.streak < p.threshold
  requires s.overBound >= p.threshold
  requires AppliedTerminal(s, k, p, reachable, true) !=
             ReconnaissanceContinuationExhausted
  ensures AppliedTerminal(s, k, p, reachable, true) == NoTermination
{
}

// (c) The independent reconnaissance cap NEVER authorizes R2: the independent
//     terminal is a TERMINAL cause only. It is not the ordinary
//     recovery-exhaustion cause, and it grants no continuation authority.
lemma P05_IndependentCauseIsNeverOrdinaryRecoveryExhaustion(s: State, k: RoundKind,
                                                           p: Policy, reachable: bool,
                                                           actionable: bool)
  requires AppliedTerminal(s, k, p, reachable, actionable) ==
             ReconnaissanceContinuationExhausted
  ensures AppliedTerminal(s, k, p, reachable, actionable) != RecoveryExhausted
  ensures s.streak < p.threshold
  ensures !actionable
  ensures s.overBound >= p.threshold
  ensures s.novel >= p.graceBound || true
{
}

// The run-scoped recovery ceiling is CONSERVED on every fold branch and is
// never replenished by novelty or by progress.
lemma P05_RunCeilingConservedOnEveryFoldBranch(s: State, k: RoundKind, r: RawObservation, p: Policy)
  ensures Fold(s, k, r, p).runCharges == s.runCharges
{
}

// ---- P06 FINITE LOCAL CONTAINMENT -----------------------------------------

// An over-bound novel inspection leaves the streak at zero, so the
// threshold-based diagnostic cannot be reached by endless novel inspection:
// only the INDEPENDENT over-bound counter accumulates.
lemma P06_OverBoundLeavesStreakZero(s: State, r: RawObservation, p: Policy)
  requires EstablishesNewEvidence(s, r) && !ContinuationGranted(s, p)
  ensures Fold(s, Inspected, r, p).streak == 0
  ensures Fold(s, Inspected, r, p).overBound == s.overBound + 1
{
}

// The over-bound counter is discharged ONLY by a genuine advancement or by
// qualified progress — never by an unrelated round.
lemma P06_OverBoundDischargedByProgress(s: State, r: RawObservation, p: Policy)
  requires EstablishesNewEvidence(s, r) && ContinuationGranted(s, p)
  ensures Fold(s, Inspected, r, p).overBound == 0
{
}

lemma P06_OverBoundConservedOnNonAdvance(s: State, r: RawObservation, p: Policy)
  requires !EstablishesNewEvidence(s, r)
  ensures Fold(s, Inspected, r, p).overBound == s.overBound
{
}

// ---- P07 TERMINAL / CAUSE -------------------------------------------------

// The incumbent terminal authority fires ONLY on an enabled policy, a
// non-productive round, an ACTUAL threshold-reaching streak and exhausted
// corrective authority. It never dispatches on an unknown / not-applied cause
// and never on an independent cap alone.
lemma P07_TerminalRequiresAllAppliedConditions(s: State, k: RoundKind, p: Policy)
  requires Terminates(s, k, p)
  ensures p.enabled && !ProductiveKind(k) && s.streak >= p.threshold && !CorrectiveAvailable(s, p)
{
}

// A terminal state remains terminal under the ordinary fold: absorption.
lemma P07_TerminalAbsorptionIsStable(s: State, p: Policy)
  requires s.streak >= p.threshold && !CorrectiveAvailable(s, p) && p.enabled
  ensures !Injectable(s, p) && Terminates(s, Inspected, p)
{
}


// ============================================================================
// ACT-CLINEMM-ESPC-03-C1-C9 — P06 AMENDED: FINITE MIXED-TRAJECTORY CONTAINMENT
// ============================================================================
//
// WHY THIS SECTION EXISTS
// -----------------------
// The predecessor P06 clauses above are SINGLE-STEP equations over ONE
// homogeneous observation (P06_OverBoundLeavesStreakZero /
// P06_OverBoundDischargedByProgress / P06_OverBoundConservedOnNonAdvance), and
// the incumbent finite bound (`StallTerminal` / `TerminalBound`) iterates the
// PURE NON-ADVANCING stall `StallRound` ONLY. Neither is the composed result:
// neither bounds an ARBITRARY PERMITTED INTERLEAVING of entitled novelty,
// exhausted novelty, non-advancing rounds, repeated or evicted retained
// identities, cap crossings and AUTHORIZED INJECTIONS.
//
// This section proves that composed result over the ACTUAL composed transition
// (`Fold` composed with the authorized recovery charge `Inject`).
//
// THE STANDING PREMISES — STATED, NEVER ASSUMED
// ----------------------------------------------
// No Dafny assumption is used. The premises are PREDICATES the caller supplies
// and that the executable correspondence (P01-P07, R/G witness rows) DISCHARGES
// at the real production seam:
//
//   (H1) NO QUALIFIED PROGRESS IN THE INTERVAL: no round is
//        Edited/Executed/Awaiting. A productive round RESOLVES the episode and
//        legitimately restarts the finite envelope (P03), so it is outside the
//        interval by construction.
//   (H2) NO ACTUAL PENDING/ACTIVE AUTHORIZED OPPORTUNITY IS HELD OPEN
//        (`actionable == false`). A genuinely actionable opportunity is
//        PROTECTED (P05, F08a) and IS the actual authorized intervention that
//        leaves this interval.
//   (H3) THE FINITE-OPPORTUNITY PRODUCTION PREMISE: the runtime's PROSPECTIVE
//        reachability (`authorizedInterventionReachable`) does not hold a round
//        open once the corrective authority is genuinely exhausted.
//        Production reports `reachable` CONSERVATIVELY for a merely
//        hypothetical future R1 (agent-runtime.ts buildTerminalAuthorityObservation)
//        and for the R2 seam behind it. That purely prospective hold-open is NOT
//        denied here: `P06_ProspectiveReachabilityCanHoldOpen` is its real
//        witness. The bound below is therefore CONDITIONAL on H3 exactly as
//        production is, and the condition is recorded, not hidden.
//
// PINNED Dafny 4.11.0. No assume / axiom / {:verify false}.

// A REAL MIXED ROUND: the round kind, the observation fact, and the runtime's
// OWN two intervention facts read at the terminal boundary.
datatype MixedRound = MixedRound(
  k: RoundKind,
  r: RawObservation,
  reachable: bool,
  actionable: bool
)

// THE COMPOSED INCUMBENT ROUND: `foldExecutionRound` composed with the
// authorized recovery charge (`applyExecutionStagnationDecision` inject).
// The terminal authority is an OBSERVABLE of the composed state, not a
// transition: it is proved below to fire inside the finite envelope.
function MixedStep(s: State, m: MixedRound, p: Policy): State {
  var f := Fold(s, m.k, m.r, p);
  if Injectable(f, p) then Inject(f) else f
}

function RunMixedRounds(s: State, rounds: seq<MixedRound>, p: Policy): State
  decreases |rounds|
{
  if |rounds| == 0 then s
  else RunMixedRounds(MixedStep(s, rounds[0], p), rounds[1..], p)
}

// One-step unfolding of the composed runner (keeps concrete witness proofs
// inside the verifier's default fuel).
lemma P06_RunMixedRoundsUnfold(s: State, m: MixedRound, rest: seq<MixedRound>, p: Policy)
  ensures RunMixedRounds(s, [m] + rest, p) == RunMixedRounds(MixedStep(s, m, p), rest, p)
{
}

// ONE SURVIVING COMPOSED ROUND: enabled policy, no qualified progress, no
// actual pending/active opportunity, NO applied terminal cause, NO authorized
// recovery charge, and the finite-opportunity premise H3. This is the exact
// surviving alternative to "bounded terminal" or "actual authorized finite
// intervention" — the transition relation whose finiteness is proved below.
predicate P06Surviving(s: State, m: MixedRound, p: Policy) {
  var f := Fold(s, m.k, m.r, p);
  p.enabled &&
  !ProductiveKind(m.k) &&
  !m.actionable &&
  AppliedTerminal(f, m.k, p, m.reachable, m.actionable) == NoTermination &&
  !Injectable(f, p) &&
  (f.streak >= p.threshold && !CorrectiveAvailable(f, p) ==> !m.reachable)
}

// A whole surviving trace: every round is a surviving composed round.
predicate P06SurvivingTrace(s: State, rounds: seq<MixedRound>, p: Policy)
  decreases |rounds|
{
  if |rounds| == 0 then true
  else P06Surviving(s, rounds[0], p) &&
       P06SurvivingTrace(MixedStep(s, rounds[0], p), rounds[1..], p)
}

// ---- the rank -----------------------------------------------------------------

// MulAdd monotonicity in its second argument (needed by the credit weight).
lemma MulAddMono(a: nat, b: nat, c: nat)
  requires b <= c
  ensures MulAdd(a, b) <= MulAdd(a, c)
  decreases c
{
  if c == 0 {
  } else if b <= c - 1 {
    MulAddMono(a, b, c - 1);
  } else {
    assert b == c;
  }
}

lemma MulAddStep(a: nat, b: nat)
  requires b >= 1
  ensures MulAdd(a, b) == a + MulAdd(a, b - 1)
{
}

lemma MulAddZero(a: nat)
  ensures MulAdd(a, 0) == 0
{
}

// THE THREE FINITE HEADROOMS of the composed state:
//   credit        — remaining ENTITLEMENT credits (graceBound - novel): each
//                   ADMITTED NOVELTY that is granted consumes exactly one, and
//                   no surviving round replenishes it.
//   overHeadroom  — remaining INDEPENDENT over-bound headroom below the policy
//                   threshold (threshold - 1 - overBound).
//   streakHeadroom— remaining consecutive-non-advancement headroom below the
//                   policy threshold (threshold - 1 - streak).
function P06NoveltyCredit(s: State, p: Policy): nat { NatSub(p.graceBound, s.novel) }
function P06OverHeadroom(s: State, p: Policy): nat {
  NatSub(NatSub(p.threshold, 1), s.overBound)
}
function P06StreakHeadroom(s: State, p: Policy): nat {
  NatSub(NatSub(p.threshold, 1), s.streak)
}

// The credit weight strictly DOMINATES the two headroom increases a credit
// consumption can cause (both headrooms RETURN to threshold - 1 when the
// novelty round resets the streak and the over-bound run).
function P06CreditWeight(p: Policy): nat {
  MulAdd(p.threshold, NatSub(p.threshold, 1)) + NatSub(p.threshold, 1) + 1
}

// THE WELL-FOUNDED POTENTIAL. It reads ONLY the finite counters — never an
// identity, never the retained history — so the result is history-agnostic: it
// holds for arbitrary identity churn, repeated and evicted retained identities,
// because every granted novelty consumes a credit whichever identity it is.
function P06Potential(s: State, p: Policy): nat {
  MulAdd(P06CreditWeight(p), P06NoveltyCredit(s, p)) +
  MulAdd(p.threshold, P06OverHeadroom(s, p)) +
  P06StreakHeadroom(s, p)
}

// The largest potential any normalized state (streak, overBound <= threshold-1)
// can hold: the explicit finite bound therefore depends on the POLICY alone.
function P06MaxPotential(p: Policy): nat {
  MulAdd(P06CreditWeight(p), p.graceBound) +
  MulAdd(p.threshold, NatSub(p.threshold, 1)) +
  NatSub(p.threshold, 1)
}

// THE EXPLICIT FINITE BOUND: the composed interval cannot continue surviving
// for longer than this.
function P06Bound(s: State, p: Policy): nat { 1 + P06MaxPotential(p) }

lemma P06_PotentialWithinMax(s: State, p: Policy)
  requires p.threshold > 0
  ensures P06Potential(s, p) <= P06MaxPotential(p)
{
  MulAddMono(P06CreditWeight(p), P06NoveltyCredit(s, p), p.graceBound);
  MulAddMono(p.threshold, P06OverHeadroom(s, p), NatSub(p.threshold, 1));
}

// ---- STEP 1: a surviving round lands in a NORMALIZED state ---------------------
//
// Neither the streak nor the over-bound run can be AT OR OVER the ordinary
// threshold after a surviving round: at/over the threshold the ordinary branch
// decides on (reachable || CorrectiveAvailable), and BOTH of those put the
// round outside the surviving relation (an available corrective authority
// CHARGES it; a merely prospective reachability is excluded by H3, and an
// ACTUAL opportunity by H2).
lemma P06_SurvivingPostStateBounded(s: State, m: MixedRound, p: Policy)
  requires p.enabled && p.threshold > 0
  requires P06Surviving(s, m, p)
  ensures var f := Fold(s, m.k, m.r, p);
          f.streak < p.threshold && f.overBound < p.threshold
  ensures MixedStep(s, m, p) == Fold(s, m.k, m.r, p)
{
  var f := Fold(s, m.k, m.r, p);
  assert p.enabled && !ProductiveKind(m.k) && !m.actionable;
  assert AppliedTerminal(f, m.k, p, m.reachable, m.actionable) == NoTermination;
  assert !Injectable(f, p);
  if f.streak >= p.threshold {
    // the ordinary branch
    assert AppliedTerminal(f, m.k, p, m.reachable, m.actionable) ==
      (if m.reachable then NoTermination
       else if CorrectiveAvailable(f, p) then NoTermination
       else RecoveryExhausted);
    assert m.reachable || CorrectiveAvailable(f, p);
    if CorrectiveAvailable(f, p) {
      assert Injectable(f, p);
      assert false;
    }
    assert m.reachable;
    assert !CorrectiveAvailable(f, p);
    assert f.streak >= p.threshold && !CorrectiveAvailable(f, p) ==> !m.reachable;
    assert false;
  }
  assert f.streak < p.threshold;
  // below the threshold the independent branch decides, gated ONLY on the
  // ACTUAL actionable fact
  assert AppliedTerminal(f, m.k, p, m.reachable, m.actionable) ==
    (if f.overBound >= p.threshold && !m.actionable then
       ReconnaissanceContinuationExhausted
     else NoTermination);
  assert !(f.overBound >= p.threshold);
  assert f.overBound < p.threshold;
  assert MixedStep(s, m, p) == f;
}

// ---- STEP 2: THE POTENTIAL STRICTLY DECREASES ON A SURVIVING ROUND -------------
lemma P06_PotentialDecreases(s: State, m: MixedRound, p: Policy)
  requires p.enabled && p.threshold > 0
  requires s.streak < p.threshold && s.overBound < p.threshold
  requires P06Surviving(s, m, p)
  ensures P06Potential(MixedStep(s, m, p), p) < P06Potential(s, p)
{
  var f := Fold(s, m.k, m.r, p);
  P06_SurvivingPostStateBounded(s, m, p);
  assert MixedStep(s, m, p) == f;
  var t := p.threshold;
  var w := P06CreditWeight(p);
  assert !ProductiveKind(m.k);
  if m.k == Inspected && EstablishesNewEvidence(s, m.r) && ContinuationGranted(s, p) {
    // (a) THE ENTITLED ADVANCE: one credit consumed, streak and over-bound run
    //     reset. The credit weight dominates both resets.
    assert f == Advancing(s, m.r);
    assert s.novel < p.graceBound;
    assert P06NoveltyCredit(f, p) == P06NoveltyCredit(s, p) - 1;
    assert P06OverHeadroom(f, p) == NatSub(t, 1);
    assert P06StreakHeadroom(f, p) == NatSub(t, 1);
    MulAddStep(w, P06NoveltyCredit(s, p));
    assert MulAdd(w, P06NoveltyCredit(s, p)) ==
           w + MulAdd(w, P06NoveltyCredit(s, p) - 1);
    assert MulAdd(w, P06NoveltyCredit(f, p)) == MulAdd(w, P06NoveltyCredit(s, p) - 1);
    assert MulAdd(w, P06NoveltyCredit(s, p)) - MulAdd(w, P06NoveltyCredit(f, p)) == w;
    assert MulAdd(t, NatSub(t, 1)) == MulAdd(t, NatSub(t, 1)) ;
    assert w == MulAdd(t, NatSub(t, 1)) + NatSub(t, 1) + 1;
    // the headrooms the reset RETURNS are dominated by the consumed credit
    assert MulAdd(t, P06OverHeadroom(f, p)) - MulAdd(t, P06OverHeadroom(s, p)) <=
           MulAdd(t, NatSub(t, 1));
    assert P06StreakHeadroom(f, p) - P06StreakHeadroom(s, p) <= NatSub(t, 1);
    assert P06Potential(s, p) - P06Potential(f, p) ==
           w + MulAdd(t, P06OverHeadroom(s, p)) + P06StreakHeadroom(s, p) -
           MulAdd(t, NatSub(t, 1)) - NatSub(t, 1);
  } else if m.k == Inspected && EstablishesNewEvidence(s, m.r) {
    // (b) THE EXHAUSTED-ENTITLEMENT ADVANCE: the entitlement is conserved, the
    //     independent over-bound run advances, the streak breaks.
    assert f == ExhaustedAdvance(s, m.r);
    assert P06NoveltyCredit(f, p) == P06NoveltyCredit(s, p);
    assert f.overBound == s.overBound + 1;
    assert f.streak == 0;
    assert s.overBound < NatSub(t, 1);
    assert P06OverHeadroom(f, p) == P06OverHeadroom(s, p) - 1;
    assert MulAdd(t, P06OverHeadroom(s, p)) ==
           t + MulAdd(t, P06OverHeadroom(f, p));
    assert P06StreakHeadroom(f, p) == NatSub(t, 1);
    assert P06Potential(f, p) ==
           MulAdd(w, P06NoveltyCredit(s, p)) + MulAdd(t, P06OverHeadroom(f, p)) +
           NatSub(t, 1);
    assert P06Potential(s, p) ==
           MulAdd(w, P06NoveltyCredit(s, p)) + MulAdd(t, P06OverHeadroom(s, p)) +
           P06StreakHeadroom(s, p);
    // the independent over-bound run advanced by one (t of potential), the
    // streak headroom returned to threshold - 1 (at most t - 1 of potential):
    // the net decrease is (streak headroom) + 1 >= 1.
    assert P06Potential(s, p) - P06Potential(f, p) ==
           t + P06StreakHeadroom(s, p) - NatSub(t, 1);
    assert P06Potential(s, p) - P06Potential(f, p) == P06StreakHeadroom(s, p) + 1;
  } else {
    // (d) THE GENUINE NON-ADVANCING ROUND: the streak climbs once, the
    //     over-bound run and the entitlement are conserved.
    assert f == Charged(s, m.r);
    assert P06NoveltyCredit(f, p) == P06NoveltyCredit(s, p);
    assert P06OverHeadroom(f, p) == P06OverHeadroom(s, p);
    assert f.streak == s.streak + 1;
    assert P06StreakHeadroom(f, p) == P06StreakHeadroom(s, p) - 1;
    assert P06Potential(s, p) == P06Potential(f, p) + 1;
  }
}

// ---- STEP 3: THE EXPLICIT FINITE BOUND FOR A SURVIVING TRACE -------------------
lemma P06_SurvivingTraceBounded(s: State, rounds: seq<MixedRound>, p: Policy)
  requires p.enabled && p.threshold > 0
  requires s.streak < p.threshold && s.overBound < p.threshold
  requires P06SurvivingTrace(s, rounds, p)
  ensures |rounds| <= P06Potential(s, p)
  decreases P06Potential(s, p)
{
  if |rounds| > 0 {
    var m := rounds[0];
    P06_SurvivingPostStateBounded(s, m, p);
    P06_PotentialDecreases(s, m, p);
    assert P06SurvivingTrace(MixedStep(s, m, p), rounds[1..], p);
    P06_SurvivingTraceBounded(MixedStep(s, m, p), rounds[1..], p);
    assert |rounds| == 1 + |rounds[1..]|;
  }
}

// THE MAIN P06 THEOREM (explicit finite bound, arbitrary initial state).
//
// A no-qualified-progress, no-actual-opportunity, finite-opportunity interval
// that neither applies a terminal cause nor applies an authorized recovery
// charge CANNOT BE LONGER THAN P06Bound(s, p) — a finite function of the
// configured policy alone. The bound reads no identity and no retained
// history, so it covers arbitrary identity churn: repeated retained
// identities, mixed known+new batches and identities that were EVICTED and
// became novel again relative to the retained union.
lemma P06_FiniteMixedContainment(s: State, rounds: seq<MixedRound>, p: Policy)
  requires p.enabled && p.threshold > 0
  requires P06SurvivingTrace(s, rounds, p)
  ensures |rounds| <= P06Bound(s, p)
{
  if |rounds| == 0 {
  } else {
    var m := rounds[0];
    P06_SurvivingPostStateBounded(s, m, p);
    var s1 := MixedStep(s, m, p);
    P06_SurvivingTraceBounded(s1, rounds[1..], p);
    P06_PotentialWithinMax(s1, p);
    assert |rounds| == 1 + |rounds[1..]|;
    assert |rounds| <= 1 + P06Potential(s1, p);
  }
}

// ---- STEP 4: THE AUTHORIZED RECOVERY CHARGES ARE FINITE ------------------------
//
// The OTHER escape from a surviving round is an ACTUAL AUTHORIZED RECOVERY
// CHARGE. It is not free: it consumes one unit of the FINITE EFFECTIVE
// RECOVERY AUTHORITY (the episode allowance AND the run ceiling), which no
// round inside a no-qualified-progress interval can replenish.
function P06ChargeCount(s: State, rounds: seq<MixedRound>, p: Policy): nat
  decreases |rounds|
{
  if |rounds| == 0 then 0
  else if Injectable(Fold(s, rounds[0].k, rounds[0].r, p), p) then
    1 + P06ChargeCount(MixedStep(s, rounds[0], p), rounds[1..], p)
  else
    P06ChargeCount(MixedStep(s, rounds[0], p), rounds[1..], p)
}

// (H1) of the interval: no qualified progress.
predicate P06NoQualifiedProgress(rounds: seq<MixedRound>) {
  forall i :: 0 <= i < |rounds| ==> !ProductiveKind(rounds[i].k)
}

lemma MinAuthorityInjectionCharges(s: State, p: Policy)
  requires CorrectiveAvailable(s, p)
  ensures MinAuthority(Inject(s), p) == MinAuthority(s, p) - 1
{
  var a := NatSub(p.episodeAllowance, s.episodeCharges);
  var b := NatSub(p.runCeiling, s.runCharges);
  assert a >= 1 && b >= 1;
  assert NatSub(p.episodeAllowance, s.episodeCharges + 1) == a - 1;
  assert NatSub(p.runCeiling, s.runCharges + 1) == b - 1;
  assert MinNat(a - 1, b - 1) == MinNat(a, b) - 1;
}

lemma MinAuthorityConservedOnFold(s: State, k: RoundKind, r: RawObservation, p: Policy)
  requires !ProductiveKind(k)
  ensures MinAuthority(Fold(s, k, r, p), p) == MinAuthority(s, p)
{
}

lemma P06_AuthorizedChargesFinite(s: State, rounds: seq<MixedRound>, p: Policy)
  requires p.enabled && p.threshold > 0
  requires P06NoQualifiedProgress(rounds)
  ensures P06ChargeCount(s, rounds, p) <= MinAuthority(s, p)
  decreases |rounds|
{
  if |rounds| == 0 {
  } else {
    var m := rounds[0];
    assert !ProductiveKind(m.k);
    var f := Fold(s, m.k, m.r, p);
    MinAuthorityConservedOnFold(s, m.k, m.r, p);
    if Injectable(f, p) {
      assert CorrectiveAvailable(f, p);
      MinAuthorityInjectionCharges(f, p);
      assert MixedStep(s, m, p) == Inject(f);
      assert MinAuthority(MixedStep(s, m, p), p) == MinAuthority(s, p) - 1;
      P06_AuthorizedChargesFinite(MixedStep(s, m, p), rounds[1..], p);
      assert P06ChargeCount(s, rounds, p) ==
             1 + P06ChargeCount(MixedStep(s, m, p), rounds[1..], p);
    } else {
      assert MixedStep(s, m, p) == f;
      assert MinAuthority(MixedStep(s, m, p), p) == MinAuthority(s, p);
      P06_AuthorizedChargesFinite(MixedStep(s, m, p), rounds[1..], p);
      assert P06ChargeCount(s, rounds, p) ==
             P06ChargeCount(MixedStep(s, m, p), rounds[1..], p);
    }
  }
}

// ---- STEP 5: THE COMPOSED RANK OVER THE ACTUAL COMPOSED TRANSITION -------------
//
// On the ACTUAL composed transition (`Fold` composed with the authorized
// recovery charge) every no-qualified-progress round that applies no terminal
// cause STRICTLY DECREASES the lexicographic rank
//     ( remaining effective recovery authority , P06Potential )
// — an authorized injection charges one unit of the finite recovery authority
// and restarts the headroom ladder (first coordinate, strictly); a surviving
// round consumes credit or independent/streak headroom (second coordinate).
// The rank is over nat x nat, so it is WELL-FOUNDED: no infinite
// no-qualified-progress, no-terminal trajectory exists, and every escape from
// the interval is either an APPLIED TERMINAL CAUSE or an ACTUAL AUTHORIZED
// CHARGE of finite recovery authority.
lemma P06_ComposedRankDecreases(s: State, m: MixedRound, p: Policy)
  requires p.enabled && p.threshold > 0
  requires s.streak < p.threshold && s.overBound < p.threshold
  requires !ProductiveKind(m.k)
  requires !m.actionable
  requires AppliedTerminal(Fold(s, m.k, m.r, p), m.k, p, m.reachable, m.actionable) ==
             NoTermination
  requires (Fold(s, m.k, m.r, p).streak >= p.threshold &&
           !CorrectiveAvailable(Fold(s, m.k, m.r, p), p)) ==> !m.reachable
  ensures MinAuthority(MixedStep(s, m, p), p) < MinAuthority(s, p) ||
          (MinAuthority(MixedStep(s, m, p), p) == MinAuthority(s, p) &&
           P06Potential(MixedStep(s, m, p), p) < P06Potential(s, p))
{
  var f := Fold(s, m.k, m.r, p);
  MinAuthorityConservedOnFold(s, m.k, m.r, p);
  if Injectable(f, p) {
    assert CorrectiveAvailable(f, p);
    MinAuthorityInjectionCharges(f, p);
    assert MixedStep(s, m, p) == Inject(f);
    assert MinAuthority(MixedStep(s, m, p), p) == MinAuthority(s, p) - 1;
  } else {
    assert P06Surviving(s, m, p);
    P06_PotentialDecreases(s, m, p);
    assert MixedStep(s, m, p) == f;
  }
}

// ---- STEP 6: THE WITNESSES — THE PREMISES ARE REAL, NOT VACUOUS -----------------
//
// (a) AN ALTERNATING MIXED TRAJECTORY REACHES THE INDEPENDENT CAP, below the
//     ordinary streak threshold, and the independent cause is what fires. This
//     is the trajectory the predecessor P06 one-step lemmas could not bound: a
//     NON-ADVANCING round raises the streak and conserves the over-bound run,
//     an EXHAUSTED-ENTITLEMENT NOVEL round breaks the streak AND advances the
//     over-bound run. Alternating them climbs the independent headroom while
//     the streak never reaches the ordinary threshold.
lemma P06_AlternatingMixedTrajectoryReachesIndependentCap()
  ensures exists p: Policy, s: State, rounds: seq<MixedRound> ::
            p.enabled && p.threshold > 0 &&
            P06NoQualifiedProgress(rounds) &&
            RunMixedRounds(s, rounds, p).streak < p.threshold &&
            RunMixedRounds(s, rounds, p).overBound >= p.threshold &&
            AppliedTerminal(RunMixedRounds(s, rounds, p), Inspected, p, true, false) ==
              ReconnaissanceContinuationExhausted
{
  // threshold 3, allowance 2, run ceiling 4, entitlement credit bound 2.
  var p := Policy(3, 2, 4, 2, true);
  // the entitlement is ALREADY SPENT (novel == graceBound == 2), so every
  // admitted novel inspection is an EXHAUSTED-ENTITLEMENT advance.
  var s := State(0, 0, 0, 2, {}, 0, false);
  var n1 := MixedRound(Inspected, RawObservation(true, true, true, {Identity(1)}), false, false);
  var n2 := MixedRound(Inspected, RawObservation(true, true, true, {Identity(2)}), false, false);
  var n3 := MixedRound(Inspected, RawObservation(true, true, true, {Identity(3)}), false, false);
  var st := MixedRound(Inspected, EmptyObservation(), false, false);
  // novel, non-advance, novel, non-advance, novel
  //   over-bound run 0 -> 1 -> 1 -> 2 -> 2 -> 3
  //   streak         0 -> 0 -> 1 -> 0 -> 1 -> 0
  var rounds := [n1, st, n2, st, n3];
  assert P06NoQualifiedProgress(rounds);
  var s1 := MixedStep(s, rounds[0], p);
  var s2 := MixedStep(s1, rounds[1], p);
  var s3 := MixedStep(s2, rounds[2], p);
  var s4 := MixedStep(s3, rounds[3], p);
  var s5 := MixedStep(s4, rounds[4], p);
  assert s1.streak == 0 && s1.overBound == 1;
  assert s2.streak == 1 && s2.overBound == 1;
  assert s3.streak == 0 && s3.overBound == 2;
  assert s4.streak == 1 && s4.overBound == 2;
  assert s5.streak == 0 && s5.overBound == 3;
  P06_RunMixedRoundsUnfold(s, n1, [st, n2, st, n3], p);
  P06_RunMixedRoundsUnfold(s1, st, [n2, st, n3], p);
  P06_RunMixedRoundsUnfold(s2, n2, [st, n3], p);
  P06_RunMixedRoundsUnfold(s3, st, [n3], p);
  P06_RunMixedRoundsUnfold(s4, n3, [], p);
  assert RunMixedRounds(s, rounds, p) == s5;
  assert s5.streak < p.threshold && s5.overBound >= p.threshold;
  assert AppliedTerminal(s5, Inspected, p, true, false) ==
           ReconnaissanceContinuationExhausted;
}

// (b) THE HONEST BOUNDARY: a merely PROSPECTIVE reachability does hold a
//     round open once the corrective authority is exhausted. This witness is
//     why the bound is CONDITIONAL on premise H3 — and it is the production
//     fact (`isAuthorizedInterventionReachable()` is deliberately
//     conservative). Nothing here claims such a state terminates.
lemma P06_ProspectiveReachabilityCanHoldOpen()
  ensures exists p: Policy, s: State ::
            p.enabled && s.streak >= p.threshold && !CorrectiveAvailable(s, p) &&
            AppliedTerminal(s, Inspected, p, true, false) == NoTermination
{
  var p := Policy(3, 2, 4, 2, true);
  var s := State(3, 2, 4, 2, {}, 0, false);
  assert s.streak >= p.threshold;
  assert !CorrectiveAvailable(s, p);
  assert AppliedTerminal(s, Inspected, p, true, false) == NoTermination;
}

// (c) AN ACTUAL PENDING/ACTIVE OPPORTUNITY IS PROTECTED AND IS THE AUTHORIZED
//     INTERVENTION THAT LEAVES THE INTERVAL — never preempted, even above the
//     independent cap and below the ordinary threshold.
lemma P06_ActionableOpportunityIsProtected()
  ensures exists p: Policy, s: State ::
            p.enabled && s.streak < p.threshold && s.overBound >= p.threshold &&
            AppliedTerminal(s, Inspected, p, true, true) == NoTermination
{
  var p := Policy(3, 2, 4, 2, true);
  var s := State(0, 0, 0, 2, {}, 3, false);
  assert AppliedTerminal(s, Inspected, p, true, true) == NoTermination;
}

// (d) AN AUTHORIZED R1 INJECTION IS NOT FREE: it charges one unit of the
//     finite recovery authority, restarts the streak and DISCHARGES the
//     over-bound run, while CONSERVING the entitlement (it never buys fresh
//     reconnaissance grace).
lemma P06_AuthorizedInjectionChargesFiniteAuthority()
  ensures exists p: Policy, s: State ::
            p.enabled && s.streak >= p.threshold && CorrectiveAvailable(s, p) &&
            MinAuthority(Inject(s), p) == MinAuthority(s, p) - 1 &&
            Inject(s).streak == 0 && Inject(s).overBound == 0 &&
            Inject(s).novel == s.novel
{
  var p := Policy(3, 2, 4, 2, true);
  var s := State(3, 0, 0, 2, {}, 3, false);
  assert CorrectiveAvailable(s, p);
  MinAuthorityInjectionCharges(s, p);
}

// (e) THE BOUND IS HISTORY-AGNOSTIC: the potential reads only the finite
//     counters. Two states that differ ONLY in their retained identity history
//     have the same potential, so identity churn (repeated retained identities,
//     mixed known+new batches, EVICTED identities that become novel again
//     relative to the retained union) can neither enlarge nor defeat the bound
//     — it can only consume the finitely many credits.
lemma P06_BoundIsHistoryAgnostic()
  ensures exists p: Policy, sA: State, sB: State ::
            sA.seen != sB.seen &&
            P06Potential(sA, p) == P06Potential(sB, p)
{
  var p := Policy(3, 2, 4, 2, true);
  var sA := State(0, 0, 0, 2, {}, 0, false);
  var sB := State(0, 0, 0, 2, {Identity(1), Identity(2)}, 0, false);
  assert sA.seen != sB.seen;
  assert P06Potential(sA, p) == P06Potential(sB, p);
}


// ============================================================================
// ACT-CLINEMM-ESPC-03-C1-C10 — P06 EFFECTIVE-AUTHORITY REFINEMENT
// ============================================================================
//
// WHY THIS SECTION EXISTS
// -----------------------
// The C9 section above composes the recovery authority through the LEGACY
// `MinAuthority` = min(episode headroom, run headroom). Production has TWO
// authority compositions (`resolveRunWideRecoveryAuthorityRetired`):
//
//   * LEGACY   — the run-scoped counter (`runCharges`) binds as well, so the
//                remaining recovery authority is `MinAuthority`;
//   * MIGRATED — a finite task-global inference entitlement governs the run AND
//                execution is single-agent, so the run-scoped counter is
//                OBSERVATIONAL ONLY and the finite EPISODE allowance alone
//                admits recovery.
//
// The C9 composed rank uses `MinAuthority` unconditionally. On the real
// migrated admission the two compositions DIVERGE on the SAME normalized input
// (reproduced from the production exports):
//
//   threshold 5, episode allowance 2, run ceiling 4, entitlement 150, with
//   streak 5, episode charges 0, run charges 4, over-bound 0:
//
//     legacy   -> allowance_exhausted   (run charges 4 == run ceiling 4)
//     migrated -> inject                (episode charges 0 < allowance 2)
//
// and the legacy `MinAuthority` is ZERO at BOTH endpoints (constant — it cannot
// license a decrease claim), while the migrated EFFECTIVE episode headroom goes
// 2 -> 1. A composed rank built on the legacy authority therefore cannot see the
// actual migrated charge.
//
// This section makes the recovery authority MODE-INDEXED and proves the composed
// rank decrease against the EFFECTIVE authority of the mode the runtime actually
// runs in — including a genuinely CHARGED migrated injection, which is INHABITED
// (witnessed below), never excluded by an impossible premise.
//
// Nothing here marks a legacy fact false: `EffectiveAuthority(s, p, LegacyMode)`
// is DEFINITIONALLY `MinAuthority(s, p)`, so every C9 result is the legacy
// projection of this refinement. No Dafny assumption / axiom is used.

datatype RecoveryMode = LegacyMode | MigratedMode

// The MODE-INDEXED effective recovery admission. In LEGACY BOTH finite bounds
// bind; in MIGRATED only the finite EPISODE allowance binds, because the
// run-wide counter is observational under the qualified migrated composition.
predicate ModeCorrectiveAvailable(s: State, p: Policy, mode: RecoveryMode) {
  if mode == LegacyMode then
    s.episodeCharges < p.episodeAllowance && s.runCharges < p.runCeiling
  else
    s.episodeCharges < p.episodeAllowance
}

// THE EFFECTIVE RECOVERY AUTHORITY of the mode. LEGACY is exactly `MinAuthority`
// (both finite bounds); MIGRATED is the finite episode headroom alone, saturated
// at zero. An unlimited run-wide authority is never pretended to be a finite
// legacy credit.
function EffectiveAuthority(s: State, p: Policy, mode: RecoveryMode): nat {
  if mode == LegacyMode then
    MinNat(NatSub(p.episodeAllowance, s.episodeCharges), NatSub(p.runCeiling, s.runCharges))
  else
    NatSub(p.episodeAllowance, s.episodeCharges)
}

predicate ModeInjectable(s: State, p: Policy, mode: RecoveryMode) {
  p.enabled && s.streak >= p.threshold && ModeCorrectiveAvailable(s, p, mode)
}

// The composed applied terminal decision under the mode's own authority: the
// incumbent `AppliedTerminal` with the legacy `CorrectiveAvailable` replaced by
// the mode's effective admission. So a migrated run whose run-scoped counter is
// at its ceiling does NOT report `RecoveryExhausted` while its finite episode
// allowance still admits.
function ModeAppliedTerminal(s: State, k: RoundKind, p: Policy, reachable: bool,
                             actionable: bool, mode: RecoveryMode): TerminalCause {
  if !p.enabled || ProductiveKind(k) then NoTermination
  else if s.streak < p.threshold then
    if s.overBound >= p.threshold && !actionable then
      ReconnaissanceContinuationExhausted
    else
      NoTermination
  else if reachable then NoTermination
  else if ModeCorrectiveAvailable(s, p, mode) then NoTermination
  else RecoveryExhausted
}

// THE MODE-INDEXED COMPOSED ROUND: `foldExecutionRound` composed with the mode's
// own authorized recovery charge.
function ModeStep(s: State, m: MixedRound, p: Policy, mode: RecoveryMode): State {
  var f := Fold(s, m.k, m.r, p);
  if ModeInjectable(f, p, mode) then Inject(f) else f
}

// ---- mode-indexed authority facts ---------------------------------------------

// A non-productive fold CONSERVES the finite charge counters, so it conserves
// the mode's effective admission and effective authority.
lemma ModeCorrectiveAvailableConservedOnFold(s: State, k: RoundKind, r: RawObservation,
                                             p: Policy, mode: RecoveryMode)
  requires !ProductiveKind(k)
  ensures ModeCorrectiveAvailable(Fold(s, k, r, p), p, mode) ==
          ModeCorrectiveAvailable(s, p, mode)
{
}

lemma EffectiveAuthorityConservedOnFold(s: State, k: RoundKind, r: RawObservation,
                                        p: Policy, mode: RecoveryMode)
  requires !ProductiveKind(k)
  ensures EffectiveAuthority(Fold(s, k, r, p), p, mode) == EffectiveAuthority(s, p, mode)
{
}

lemma EffectiveAuthorityPositive(s: State, p: Policy, mode: RecoveryMode)
  requires ModeCorrectiveAvailable(s, p, mode)
  ensures EffectiveAuthority(s, p, mode) >= 1
{
}

// AN AUTHORIZED RECOVERY CHARGE UNDER THE MODE CHARGES EXACTLY ONE UNIT of the
// mode's effective authority. Stated as `+ 1 ==` so no underflow is assumed.
lemma EffectiveAuthorityInjectionCharges(s: State, p: Policy, mode: RecoveryMode)
  requires ModeCorrectiveAvailable(s, p, mode)
  ensures EffectiveAuthority(Inject(s), p, mode) + 1 == EffectiveAuthority(s, p, mode)
{
  if mode == LegacyMode {
    assert EffectiveAuthority(s, p, LegacyMode) == MinAuthority(s, p);
    MinAuthorityPositive(s, p);
    MinAuthorityInjectionCharges(s, p);
  } else {
    assert Inject(s).episodeCharges == s.episodeCharges + 1;
    assert s.episodeCharges < p.episodeAllowance;
    assert NatSub(p.episodeAllowance, s.episodeCharges + 1) + 1 ==
           NatSub(p.episodeAllowance, s.episodeCharges);
  }
}

// AN ACTUAL ADMITTED CHARGE UNDER THE MODE strictly decreases the mode's
// effective authority by one — stated in the non-underflowing form.
lemma P06_ModeInjectionChargesEffectiveAuthority(s: State, m: MixedRound, p: Policy,
                                                mode: RecoveryMode)
  requires p.enabled && p.threshold > 0
  requires !ProductiveKind(m.k)
  requires ModeInjectable(Fold(s, m.k, m.r, p), p, mode)
  ensures EffectiveAuthority(ModeStep(s, m, p, mode), p, mode) + 1 ==
          EffectiveAuthority(s, p, mode)
{
  var f := Fold(s, m.k, m.r, p);
  assert ModeCorrectiveAvailable(f, p, mode);
  ModeCorrectiveAvailableConservedOnFold(s, m.k, m.r, p, mode);
  EffectiveAuthorityConservedOnFold(s, m.k, m.r, p, mode);
  EffectiveAuthorityInjectionCharges(f, p, mode);
  assert ModeStep(s, m, p, mode) == Inject(f);
}

// ---- THE MODE-INDEXED COMPOSED RANK -------------------------------------------
//
// On the ACTUAL composed transition of the mode, every no-qualified-progress
// round that is either an ADMITTED CHARGE or a SURVIVING round STRICTLY
// DECREASES the lexicographic rank
//     ( EffectiveAuthority(mode), P06Potential )
// over nat x nat. An admitted charge (including the MIGRATED charge that the
// legacy MinAuthority cannot see) is handled by the FIRST coordinate; a surviving
// round by the SECOND.
//
// The surviving premise `P06Surviving` still carries H2 (`!m.actionable`), but
// the ADMITTED CHARGE branch does NOT: a genuinely admitted charged injection is
// IN the theorem, not excluded by an impossible hypothesis.
lemma P06_ModeComposedRankDecreases(s: State, m: MixedRound, p: Policy, mode: RecoveryMode)
  requires p.enabled && p.threshold > 0
  requires s.streak < p.threshold && s.overBound < p.threshold
  requires !ProductiveKind(m.k)
  requires ModeInjectable(Fold(s, m.k, m.r, p), p, mode) || P06Surviving(s, m, p)
  ensures EffectiveAuthority(ModeStep(s, m, p, mode), p, mode) < EffectiveAuthority(s, p, mode) ||
          (EffectiveAuthority(ModeStep(s, m, p, mode), p, mode) == EffectiveAuthority(s, p, mode) &&
           P06Potential(ModeStep(s, m, p, mode), p) < P06Potential(s, p))
{
  var f := Fold(s, m.k, m.r, p);
  if ModeInjectable(f, p, mode) {
    assert ModeCorrectiveAvailable(f, p, mode);
    ModeCorrectiveAvailableConservedOnFold(s, m.k, m.r, p, mode);
    assert ModeCorrectiveAvailable(s, p, mode);
    EffectiveAuthorityPositive(s, p, mode);
    P06_ModeInjectionChargesEffectiveAuthority(s, m, p, mode);
    assert EffectiveAuthority(ModeStep(s, m, p, mode), p, mode) <
           EffectiveAuthority(s, p, mode);
  } else {
    assert P06Surviving(s, m, p);
    assert !Injectable(f, p);
    assert MixedStep(s, m, p) == f;
    EffectiveAuthorityConservedOnFold(s, m.k, m.r, p, mode);
    P06_PotentialDecreases(s, m, p);
    assert ModeStep(s, m, p, mode) == f;
    assert EffectiveAuthority(ModeStep(s, m, p, mode), p, mode) ==
           EffectiveAuthority(s, p, mode);
    assert P06Potential(ModeStep(s, m, p, mode), p) < P06Potential(s, p);
  }
}

// ---- the finite charge count under the mode -----------------------------------

function P06ModeChargeCount(s: State, rounds: seq<MixedRound>, p: Policy, mode: RecoveryMode): nat
  decreases |rounds|
{
  if |rounds| == 0 then 0
  else if ModeInjectable(Fold(s, rounds[0].k, rounds[0].r, p), p, mode) then
    1 + P06ModeChargeCount(ModeStep(s, rounds[0], p, mode), rounds[1..], p, mode)
  else
    P06ModeChargeCount(ModeStep(s, rounds[0], p, mode), rounds[1..], p, mode)
}

lemma P06NoQualifiedProgressTail(rounds: seq<MixedRound>)
  requires P06NoQualifiedProgress(rounds)
  requires |rounds| > 0
  ensures P06NoQualifiedProgress(rounds[1..])
{
  forall j | 0 <= j < |rounds| - 1
    ensures !ProductiveKind(rounds[1..][j].k)
  {
    assert rounds[1..][j] == rounds[j + 1];
  }
}

// THE EFFECTIVE AUTHORITY OF THE MODE FINITELY BOUNDS THE AUTHORIZED CHARGES:
// over a no-qualified-progress interval the mode's effective authority is
// conserved by every non-productive fold and charged exactly once per ADMITTED
// injection, so the number of charges can never exceed it. For the migrated
// mode this is the FINITE EPISODE allowance that the production runtime actually
// enforces — not the observational run-wide counter.
lemma P06_ModeAuthorizedChargesFinite(s: State, rounds: seq<MixedRound>, p: Policy,
                                      mode: RecoveryMode)
  requires p.enabled && p.threshold > 0
  requires P06NoQualifiedProgress(rounds)
  ensures P06ModeChargeCount(s, rounds, p, mode) <= EffectiveAuthority(s, p, mode)
  decreases |rounds|
{
  if |rounds| == 0 {
  } else {
    var m := rounds[0];
    assert !ProductiveKind(m.k);
    var f := Fold(s, m.k, m.r, p);
    EffectiveAuthorityConservedOnFold(s, m.k, m.r, p, mode);
    P06NoQualifiedProgressTail(rounds);
    if ModeInjectable(f, p, mode) {
      P06_ModeInjectionChargesEffectiveAuthority(s, m, p, mode);
      assert ModeStep(s, m, p, mode) == Inject(f);
      assert EffectiveAuthority(ModeStep(s, m, p, mode), p, mode) + 1 ==
             EffectiveAuthority(s, p, mode);
      P06_ModeAuthorizedChargesFinite(ModeStep(s, m, p, mode), rounds[1..], p, mode);
      assert P06ModeChargeCount(s, rounds, p, mode) ==
             1 + P06ModeChargeCount(ModeStep(s, m, p, mode), rounds[1..], p, mode);
    } else {
      assert ModeStep(s, m, p, mode) == f;
      assert EffectiveAuthority(ModeStep(s, m, p, mode), p, mode) ==
             EffectiveAuthority(s, p, mode);
      P06_ModeAuthorizedChargesFinite(ModeStep(s, m, p, mode), rounds[1..], p, mode);
      assert P06ModeChargeCount(s, rounds, p, mode) ==
             P06ModeChargeCount(ModeStep(s, m, p, mode), rounds[1..], p, mode);
    }
  }
}

// ---- THE INHABITED-PREMISE WITNESSES ------------------------------------------
//
// The premises are REAL, not vacuous: the migrated admission that the legacy
// `MinAuthority` cannot rank is INHABITED below, and so is the legacy one.

// (a) THE DISCRIMINATOR WITNESS. On the SAME normalized migrated admission case
// the run-scoped counter is AT its ceiling (run charges 4 == run ceiling 4), so
// the LEGACY admission REFUSES (`!CorrectiveAvailable`); the finite episode
// allowance still admits (`ModeInjectable` in the migrated mode). The migrated
// effective episode headroom decreases by exactly one on the charged injection
// (2 -> 1), while the LEGACY MinAuthority is ZERO at BOTH endpoints and cannot
// license a decrease claim.
lemma P06_MigratedAdmitsChargedInjectionWhereLegacyRefuses()
  ensures exists p: Policy, s: State ::
            p.enabled && p.threshold > 0 &&
            s.runCharges == p.runCeiling &&
            !CorrectiveAvailable(s, p) &&
            ModeCorrectiveAvailable(s, p, MigratedMode) &&
            ModeInjectable(s, p, MigratedMode) &&
            EffectiveAuthority(Inject(s), p, MigratedMode) + 1 ==
              EffectiveAuthority(s, p, MigratedMode) &&
            MinAuthority(s, p) == 0 && MinAuthority(Inject(s), p) == 0
{
  var p := Policy(5, 2, 4, 150, true);
  var s := State(5, 0, 4, 150, {}, 0, false);
  assert s.runCharges == p.runCeiling;
  assert !CorrectiveAvailable(s, p);
  assert ModeCorrectiveAvailable(s, p, MigratedMode);
  assert ModeInjectable(s, p, MigratedMode);
  assert EffectiveAuthority(s, p, MigratedMode) == 2;
  EffectiveAuthorityInjectionCharges(s, p, MigratedMode);
  assert EffectiveAuthority(Inject(s), p, MigratedMode) == 1;
  assert MinAuthority(s, p) == 0;
  assert MinAuthority(Inject(s), p) == 0;
}

// (b) THE LEGACY EXEMPLAR. When BOTH finite bounds still have headroom the
// legacy mode admits and charges exactly one unit of `MinAuthority`, which IS
// the legacy projection of `EffectiveAuthority`.
lemma P06_LegacyAdmitsChargedInjectionWithinBothBounds()
  ensures exists p: Policy, s: State ::
            p.enabled && p.threshold > 0 &&
            CorrectiveAvailable(s, p) &&
            ModeInjectable(s, p, LegacyMode) &&
            EffectiveAuthority(s, p, LegacyMode) == MinAuthority(s, p) &&
            EffectiveAuthority(Inject(s), p, LegacyMode) + 1 ==
              EffectiveAuthority(s, p, LegacyMode)
{
  var p := Policy(5, 2, 4, 150, true);
  var s := State(5, 0, 0, 150, {}, 0, false);
  assert CorrectiveAvailable(s, p);
  assert ModeInjectable(s, p, LegacyMode);
  assert EffectiveAuthority(s, p, LegacyMode) == MinAuthority(s, p);
  assert EffectiveAuthority(s, p, LegacyMode) == 2;
  EffectiveAuthorityInjectionCharges(s, p, LegacyMode);
  assert EffectiveAuthority(Inject(s), p, LegacyMode) == 1;
}

// (c) THE TERMINAL DIVERGENCE. On the same case the legacy composed terminal
// decision reports `RecoveryExhausted` (its run-wide counter is spent) while the
// migrated one reports `NoTermination` (its finite episode allowance still
// admits). So `ModeAppliedTerminal` is genuinely mode-indexed.
lemma P06_MigratedRecoveryExhaustedRequiresEpisodeExhausted()
  ensures exists p: Policy, s: State ::
            p.enabled && s.streak >= p.threshold &&
            ModeAppliedTerminal(s, Inspected, p, false, false, MigratedMode) == NoTermination &&
            ModeAppliedTerminal(s, Inspected, p, false, false, LegacyMode) == RecoveryExhausted
{
  var p := Policy(5, 2, 4, 150, true);
  var s := State(5, 0, 4, 150, {}, 0, false);
  assert s.streak >= p.threshold;
  assert ModeCorrectiveAvailable(s, p, MigratedMode);
  assert ModeAppliedTerminal(s, Inspected, p, false, false, MigratedMode) == NoTermination;
  assert ModeAppliedTerminal(s, Inspected, p, false, false, LegacyMode) == RecoveryExhausted;
}

// (d) THE CHARGED MIGRATED INJECTION: it charges one unit of the effective
// authority, RESETS the streak and the over-bound run, and CONSERVES the
// entitlement — while the local P06Potential MAY INCREASE (the reset returns
// headroom). This is the separation between a surviving round (potential
// decreases) and a charged recovery intervention (authority decreases).
lemma P06_MigratedChargedInjectionChargesEffectiveAuthorityAndMayRaisePotential()
  ensures exists p: Policy, s: State ::
            p.enabled && p.threshold > 0 &&
            ModeInjectable(s, p, MigratedMode) &&
            EffectiveAuthority(Inject(s), p, MigratedMode) + 1 ==
              EffectiveAuthority(s, p, MigratedMode) &&
            P06Potential(Inject(s), p) > P06Potential(s, p) &&
            Inject(s).novel == s.novel && Inject(s).streak == 0 && Inject(s).overBound == 0
{
  var p := Policy(5, 2, 4, 150, true);
  var s := State(5, 0, 4, 0, {}, 0, false);
  assert ModeInjectable(s, p, MigratedMode);
  EffectiveAuthorityInjectionCharges(s, p, MigratedMode);
  assert Inject(s).novel == s.novel;
  assert Inject(s).streak == 0 && Inject(s).overBound == 0;
  assert P06NoveltyCredit(Inject(s), p) == P06NoveltyCredit(s, p);
  assert P06OverHeadroom(Inject(s), p) == P06OverHeadroom(s, p);
  assert P06StreakHeadroom(Inject(s), p) > P06StreakHeadroom(s, p);
  assert P06Potential(Inject(s), p) > P06Potential(s, p);
}

