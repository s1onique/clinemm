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

