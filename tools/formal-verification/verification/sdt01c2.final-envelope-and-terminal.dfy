// ACT-CLINEMM-SDT-01-C2-FINAL-ENVELOPE-AND-TERMINAL-CORRESPONDENCE-CLOSURE-01
//
// Executable verified contract for the FINAL-ENVELOPE and TERMINAL boundaries
// of the bounded `glob_workspace_files` discovery operation. This is a NARROW
// SUCCESSOR of the C1 model
//   tools/formal-verification/verification/sdt01c1.bounded-discovery.dfy
// (retained unchanged, with its own proof receipt) and mirrors EXACTLY the
// pure relation in
//   apps/vscode/src/sdk/glob-discovery-decision.ts
// (stepGlobDiscovery / classifyGlobDiscovery / isGlobTerminal).
//
// C2 DELTA over C1 (three boundaries only):
//   1. SUCCESSFUL EXHAUSTION IS TERMINAL. `IsTerminal` includes `exhausted`,
//      so a committed success absorbs later events exactly like a failure.
//   2. EXHAUSTION IS AN OBSERVATION, NOT AN INFERENCE. `Finalize` takes the
//      observed `drained` fact; an unfinished state is never classified as a
//      success — it is `truncated` with the dedicated `incomplete` cause.
//   3. FEASIBLE ENVELOPE. A host cap must satisfy the minimum/reserve
//      feasibility premise; an infeasible cap admits no work and a bounded
//      typed refusal is the safe contract.
//
// Named properties (C2-F1..F5), conserving C1 F1..F6:
//   C2-F1 feasible envelope            (conserves C1-F5 premise)
//   C2-F2 total final-output conservation
//   C2-F3 exhaustion soundness         (strengthens C1-F2)
//   C2-F4 all-terminal absorption      (strengthens C1-F4)
//   C2-F5 stop observation             (new; post-await ordering)
//
// TRUSTED EXTERNAL BOUNDARY (not proved here): the real filesystem, OS I/O
// latency/interruption, wall-clock accuracy, native cancellation, directory
// contents and the exact byte cost of the serialized JSON are OUTSIDE this
// model. Those are qualified by the production-seam witnesses and the
// executable correspondence gate, which MEASURE the real bytes.

// ---------------------------------------------------------------------------
// Abstract vocabulary — observed events, bounded counters, frozen ceilings
// ---------------------------------------------------------------------------

datatype TruncationCause =
  | TLimit
  | TScanBudget
  | TTimeBudget
  | TOutputBudget
  | TEntryBudget
  | TQueueBudget
  | TEnumerationError
  // ACT-CLINEMM-SDT-01-C2: the frontier was NOT observed to be exhausted.
  | TIncomplete

datatype MaybeCause = NoCause | SomeCause(cause: TruncationCause)

datatype DState = DState(
  visitedDirectories: nat,
  consideredEntries: nat,
  enqueuedDirectories: nat,
  emittedEntries: nat,
  matchedCount: nat,
  outputBytes: nat,
  truncatedBy: MaybeCause,
  authorityLost: bool,
  cancelled: bool,
  exhausted: bool
)

datatype Ceilings = Ceilings(
  entryLimit: nat,
  maxVisitedDirectories: nat,
  maxConsideredEntries: nat,
  maxPendingDirectories: nat,
  maxOutputChars: nat,
  envelopeReserve: nat,
  // Byte size of the absolute-minimal legal model-visible envelope
  // (production: GLOB_MIN_MODEL_OUTPUT_BYTES = 277).
  minEnvelope: nat
)

// Abstract discovery events — observations only, never environment claims.
datatype Event =
  | DirectoryAttempted
  | EntryAttempted
  | QueueAttempted
  | MatchFound(cost: nat)
  | Excluded
  | EnumerationError
  | AuthorityLoss
  | CancelledEv
  | TimeBudgetCut
  | Exhausted

datatype CStatus = SComplete | STruncated | SNoMatches | SRefused | SCancelled
datatype Classification = Classification(status: CStatus, truncatedBy: MaybeCause)
datatype StepOutcome = StepOutcome(state: DState, admitted: bool)

function Initial(): DState {
  DState(0, 0, 0, 0, 0, 0, NoCause, false, false, false)
}

// True once a terminal state has been selected (further events are absorbed).
// C2: SUCCESSFUL EXHAUSTION IS A TERMINAL STATE TOO.
function IsTerminal(s: DState): bool {
  s.authorityLost || s.cancelled || s.truncatedBy.SomeCause? || s.exhausted
}

// C2-F1: the accepted host configuration must be able to hold the minimal
// envelope AND the reserved envelope inside the cap.
predicate Feasible(c: Ceilings) {
  c.minEnvelope <= c.envelopeReserve && c.envelopeReserve <= c.maxOutputChars
}


// The single pure transition function — the same decisions as
// `stepGlobDiscovery`. Never admits work that would exceed a frozen ceiling; it
// records the truthfully-corresponding cut cause instead; absorbs every event
// after a terminal state (SUCCESS INCLUDED, per C2).
function Step(s: DState, e: Event, c: Ceilings): StepOutcome {
  if IsTerminal(s) then StepOutcome(s, false)
  else
    match e
    case DirectoryAttempted =>
      if s.visitedDirectories >= c.maxVisitedDirectories then
        StepOutcome(s.(truncatedBy := SomeCause(TScanBudget)), false)
      else
        StepOutcome(s.(visitedDirectories := s.visitedDirectories + 1), true)
    case EntryAttempted =>
      if s.consideredEntries >= c.maxConsideredEntries then
        StepOutcome(s.(truncatedBy := SomeCause(TEntryBudget)), false)
      else
        StepOutcome(s.(consideredEntries := s.consideredEntries + 1), true)
    case QueueAttempted =>
      if s.enqueuedDirectories >= c.maxPendingDirectories then
        StepOutcome(s.(truncatedBy := SomeCause(TQueueBudget)), false)
      else
        StepOutcome(s.(enqueuedDirectories := s.enqueuedDirectories + 1), true)
    case MatchFound(cost) =>
      if s.emittedEntries >= c.entryLimit then
        StepOutcome(s.(matchedCount := s.matchedCount + 1, truncatedBy := SomeCause(TLimit)), false)
      else if s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars then
        StepOutcome(s.(matchedCount := s.matchedCount + 1, truncatedBy := SomeCause(TOutputBudget)), false)
      else
        StepOutcome(s.(matchedCount := s.matchedCount + 1,
                       emittedEntries := s.emittedEntries + 1,
                       outputBytes := s.outputBytes + cost), true)
    case Excluded => StepOutcome(s, false)
    case EnumerationError => StepOutcome(s.(truncatedBy := SomeCause(TEnumerationError)), false)
    case AuthorityLoss => StepOutcome(s.(authorityLost := true), false)
    case CancelledEv => StepOutcome(s.(cancelled := true), false)
    case TimeBudgetCut => StepOutcome(s.(truncatedBy := SomeCause(TTimeBudget)), false)
    case Exhausted => StepOutcome(s.(exhausted := true), false)
}

// The single pure terminal classification — mirrors `classifyGlobDiscovery`.
// C2: COMPLETE/NO_MATCHES REQUIRE AN EXPLICITLY OBSERVED EXHAUSTION. A state
// that was never observed exhausted is an honest non-success (`incomplete`).
function Classify(s: DState): Classification {
  if s.authorityLost then Classification(SRefused, NoCause)
  else if s.cancelled then Classification(SCancelled, NoCause)
  else if s.truncatedBy.SomeCause? then Classification(STruncated, s.truncatedBy)
  else if !s.exhausted then Classification(STruncated, SomeCause(TIncomplete))
  else if s.emittedEntries == 0 then Classification(SNoMatches, NoCause)
  else Classification(SComplete, NoCause)
}

// C2-F3 / C2-F5: the finalizer CONSUMES the observed `drained` fact. It never
// asserts exhaustion merely because no failure flag is present: when the
// frontier was NOT observed drained the state stays unfinished and Classify
// reports the honest `incomplete` non-success.
function FinalizeObserved(s: DState, drained: bool, c: Ceilings): DState {
  if IsTerminal(s) then s
  else if drained then Step(s, Exhausted, c).state
  else s
}

function FinalClassifyObserved(s: DState, drained: bool, c: Ceilings): Classification {
  Classify(FinalizeObserved(s, drained, c))
}

// Frozen host-owned invariant (conserves C1 Inv).
predicate Inv(s: DState, c: Ceilings) {
  s.visitedDirectories <= c.maxVisitedDirectories &&
  s.consideredEntries <= c.maxConsideredEntries &&
  s.enqueuedDirectories <= c.maxPendingDirectories &&
  s.emittedEntries <= c.entryLimit &&
  s.outputBytes + c.envelopeReserve <= c.maxOutputChars
}

// Serialized size abstraction: admitted entry bytes PLUS the reserved envelope.
// This is an UPPER BOUND of the real serialized result only under the measured
// correspondence witnesses (the model never claims to compute JSON bytes).
function SerializedUpperBound(s: DState, c: Ceilings): nat {
  s.outputBytes + c.envelopeReserve
}

// Processing a finite sequence of already-observed events.
function RunFrom(s: DState, events: seq<Event>, c: Ceilings): DState
  decreases |events|
{
  if |events| == 0 then s
  else RunFrom(Step(s, events[0], c).state, events[1..], c)
}

function Run(events: seq<Event>, c: Ceilings): DState {
  RunFrom(Initial(), events, c)
}

// Well-founded remaining-work measure (nonnegative under Inv).
function RemainingBudget(s: DState, c: Ceilings): int {
  ((c.maxVisitedDirectories as int) - (s.visitedDirectories as int)) +
  ((c.maxConsideredEntries as int) - (s.consideredEntries as int)) +
  ((c.maxPendingDirectories as int) - (s.enqueuedDirectories as int)) +
  ((c.entryLimit as int) - (s.emittedEntries as int))
}

// ===========================================================================
// C2-F1 — feasible envelope (conserves the C1-F5 premise)
// ===========================================================================
// An ACCEPTED configuration satisfies the minimum/reserve feasibility premise.
lemma C2F1_FeasibleEnvelope(c: Ceilings)
  requires Feasible(c)
  ensures c.minEnvelope <= c.maxOutputChars
  ensures c.envelopeReserve <= c.maxOutputChars
{
}

// An INFEASIBLE configuration admits NO work at all: with the reserve over the
// cap, every found match is rejected as an output-budget cut and the state stays
// inside the invariant — no result requiring the impossible bound is produced.
lemma C2F1_InfeasibleAdmitsNoMatch(s: DState, cost: nat, c: Ceilings)
  requires !IsTerminal(s)
  requires c.envelopeReserve > c.maxOutputChars
  requires s.emittedEntries < c.entryLimit
  ensures Step(s, MatchFound(cost), c).admitted == false
  ensures Step(s, MatchFound(cost), c).state.emittedEntries == s.emittedEntries
  ensures Step(s, MatchFound(cost), c).state.truncatedBy == SomeCause(TOutputBudget)
{
  assert s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars;
}

// ===========================================================================
// C2-F2 — total final-output conservation
// ===========================================================================
// For EVERY admitted modeled outcome — success, no matches, error, cancelled
// and refused — whole-entry selection plus the reserved envelope fits the cap.
lemma C2F2_TotalOutputConservation(s: DState, drained: bool, c: Ceilings)
  requires Feasible(c)
  requires Inv(s, c)
  ensures SerializedUpperBound(FinalizeObserved(s, drained, c), c) <= c.maxOutputChars
{
  if IsTerminal(s) {
  } else if drained {
    assert FinalizeObserved(s, drained, c) == Step(s, Exhausted, c).state;
    assert Step(s, Exhausted, c).state.outputBytes == s.outputBytes;
  } else {
  }
}

// Output admission NEVER promotes a failure into a success: any recorded
// terminal cause keeps the classification non-successful, whatever is admitted.
lemma C2F2_OutputNeverPromotesFailure(s: DState, drained: bool, c: Ceilings)
  requires s.authorityLost || s.cancelled || s.truncatedBy.SomeCause?
  ensures FinalClassifyObserved(s, drained, c).status != SComplete
  ensures FinalClassifyObserved(s, drained, c).status != SNoMatches
{
  assert IsTerminal(s);
}

// Whole-entry trimming: dropping an entry removes its whole byte cost and never
// splits an entry; the cause is preserved and the output stays bounded.
lemma C2F2_WholeEntryTrimConservesBound(s: DState, cost: nat, c: Ceilings)
  requires Inv(s, c)
  requires !IsTerminal(s)
  requires s.emittedEntries < c.entryLimit
  requires s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars
  ensures Step(s, MatchFound(cost), c).state.outputBytes == s.outputBytes
  ensures Step(s, MatchFound(cost), c).state.emittedEntries == s.emittedEntries
  ensures SerializedUpperBound(Step(s, MatchFound(cost), c).state, c) <= c.maxOutputChars
  ensures Step(s, MatchFound(cost), c).state.truncatedBy == SomeCause(TOutputBudget)
{
  assert SerializedUpperBound(Step(s, MatchFound(cost), c).state, c) ==
         s.outputBytes + c.envelopeReserve;
}

// ===========================================================================
// C2-F3 — exhaustion soundness
// ===========================================================================
// COMPLETE/NO_MATCHES are returned ONLY for an explicitly exhausted state.
lemma C2F3_ExhaustionSound(s: DState, drained: bool, c: Ceilings)
  ensures FinalClassifyObserved(s, drained, c).status == SComplete ==>
      FinalizeObserved(s, drained, c).exhausted
  ensures FinalClassifyObserved(s, drained, c).status == SNoMatches ==>
      FinalizeObserved(s, drained, c).exhausted
  ensures FinalClassifyObserved(s, drained, c).status == SComplete ==>
      FinalizeObserved(s, drained, c).emittedEntries > 0
  ensures FinalClassifyObserved(s, drained, c).status == SNoMatches ==>
      FinalizeObserved(s, drained, c).emittedEntries == 0
{
  var f := FinalizeObserved(s, drained, c);
  if IsTerminal(s) {
  } else if drained {
    assert f.exhausted;
  } else {
    assert !f.exhausted;
    assert f.truncatedBy.NoCause?;
  }
}

// An UNFINISHED state is never a manufactured success: without an observed
// drain the outcome is the honest `incomplete` non-success.
lemma C2F3_UnfinishedIsIncomplete(s: DState, c: Ceilings)
  requires !IsTerminal(s)
  requires !s.authorityLost && !s.cancelled && s.truncatedBy.NoCause?
  ensures FinalClassifyObserved(s, false, c).status == STruncated
  ensures FinalClassifyObserved(s, false, c).truncatedBy == SomeCause(TIncomplete)
  ensures FinalizeObserved(s, false, c) == s
  ensures !FinalizeObserved(s, false, c).exhausted
{
}

// The finalizer is NOT a magic "assume exhausted" switch: it sets the flag only
// from the observed drain, and only on a non-terminal state.
lemma C2F3_FinalizerConsumesObservation(s: DState, drained: bool, c: Ceilings)
  requires !drained
  ensures FinalizeObserved(s, drained, c) == s
  ensures FinalizeObserved(s, drained, c).exhausted == s.exhausted
{
}

// ===========================================================================
// C2-F4 — all-terminal absorption (success included)
// ===========================================================================
lemma C2F4_AllTerminalAbsorption(s: DState, e: Event, c: Ceilings)
  requires IsTerminal(s)
  ensures Step(s, e, c).state == s
  ensures Step(s, e, c).admitted == false
  ensures Classify(Step(s, e, c).state) == Classify(s)
{
}

// Successful exhaustion absorbs later events exactly like a failure: no new
// work, no disclosed match, no change of the committed outcome.
lemma C2F4_ExhaustedAbsorbsLateEvents(s: DState, e: Event, c: Ceilings)
  requires s.exhausted
  ensures Step(s, e, c).state == s
  ensures Step(s, e, c).admitted == false
  ensures Step(s, e, c).state.emittedEntries == s.emittedEntries
  ensures Classify(Step(s, e, c).state).status == Classify(s).status
{
  assert IsTerminal(s);
}

// A late failure AFTER a committed success cannot rewrite it (distinguishes
// before-finalizing from after-terminal events).
lemma C2F4_LateFailureAfterSuccessIsAbsorbed(s: DState, e: Event, c: Ceilings)
  requires s.exhausted
  requires !s.authorityLost && !s.cancelled && s.truncatedBy.NoCause?
  ensures Classify(Step(s, e, c).state).status != STruncated
  ensures Classify(Step(s, e, c).state).status != SRefused
  ensures Classify(Step(s, e, c).state).status != SCancelled
{
  assert Step(s, e, c).state == s;
}

// Cancellation and authority loss keep their frozen precedence and absorption.
lemma C2F4_CancelAndAuthorityConserved(s: DState, e: Event, c: Ceilings)
  requires s.authorityLost || s.cancelled
  ensures Step(s, e, c).state == s
  ensures Step(s, e, c).admitted == false
  ensures s.authorityLost ==> Classify(Step(s, e, c).state).status == SRefused
  ensures s.cancelled && !s.authorityLost ==> Classify(Step(s, e, c).state).status == SCancelled
{
  assert IsTerminal(s);
}

// ===========================================================================
// C2-F5 — stop observation (post-await ordering; abstract finite events only)
// ===========================================================================
// Once a stop (cancel / deadline) has been OBSERVED, no late work, match or
// exhaustion admission is possible and the first terminal decision is stable.
lemma C2F5_StopObservationAbsorbs(s: DState, events: seq<Event>, c: Ceilings)
  requires IsTerminal(s)
  ensures RunFrom(s, events, c) == s
  ensures Classify(RunFrom(s, events, c)) == Classify(s)
  decreases |events|
{
  if |events| == 0 {
  } else {
    assert Step(s, events[0], c).state == s;
    C2F5_StopObservationAbsorbs(s, events[1..], c);
  }
}

// A deadline observed at the await boundary precedes any returned value (an
// entry, or a successful EOF): the cut is recorded and NO further work is
// admitted, so a returned EOF cannot become a completeness claim.
lemma C2F5_DeadlineBeforeReturnedEof(s: DState, c: Ceilings)
  requires !IsTerminal(s)
  ensures var after := Step(s, TimeBudgetCut, c).state;
    after.truncatedBy == SomeCause(TTimeBudget) &&
    IsTerminal(after) &&
    Step(after, Exhausted, c).admitted == false &&
    Step(after, Exhausted, c).state == after
  ensures var after := Step(s, TimeBudgetCut, c).state;
    Classify(after).status == STruncated &&
    Classify(after).status != SComplete &&
    Classify(after).status != SNoMatches
{
}

// The same for cancellation observed at the await boundary.
lemma C2F5_CancelBeforeReturnedValue(s: DState, c: Ceilings)
  requires !IsTerminal(s)
  ensures var after := Step(s, CancelledEv, c).state;
    after.cancelled && IsTerminal(after) &&
    Step(after, MatchFound(1), c).admitted == false
  ensures var after := Step(s, CancelledEv, c).state;
    Classify(after).status == SCancelled
{
}

// Boundary distinction: an EOF observed BEFORE any stop is the only admissible
// exhaustion evidence; the outcome then stays committed under later events.
lemma C2F5_EofBeforeStopCommits(s: DState, c: Ceilings)
  requires !IsTerminal(s)
  requires !s.authorityLost && !s.cancelled && s.truncatedBy.NoCause?
  ensures var done := FinalizeObserved(s, true, c);
    done.exhausted && IsTerminal(done)
  ensures var done := FinalizeObserved(s, true, c);
    Step(done, TimeBudgetCut, c).state == done
{
  assert FinalizeObserved(s, true, c) == Step(s, Exhausted, c).state;
  assert FinalizeObserved(s, true, c).exhausted;
}

// ===========================================================================
// Positive and negative witnesses (a degenerate always-refuse model fails these)
// ===========================================================================
function C0(): Ceilings {
  // entryLimit 3, dirs 4, entries 10, pending 4, output 100, envelope 20, floor 10.
  Ceilings(3, 4, 10, 4, 100, 20, 10)
}

function CSmall(): Ceilings {
  // entryLimit 1, dirs 2, entries 2, pending 1, output 60, envelope 20, floor 10.
  Ceilings(1, 2, 2, 1, 60, 20, 10)
}

// Positive: a feasible configuration is admitted.
lemma W_FeasibleConfig()
  ensures Feasible(C0())
  ensures Feasible(CSmall())
{
}

// Positive: a drained exhausted traversal completes with its matches.
lemma W_CompleteTraversal()
  ensures FinalClassifyObserved(Run([DirectoryAttempted, EntryAttempted, MatchFound(10)], C0()), true, C0()).status
      == SComplete
  ensures FinalizeObserved(Run([DirectoryAttempted, EntryAttempted, MatchFound(10)], C0()), true, C0()).emittedEntries == 1
{
}

// Positive: zero matches is a truthful NO_MATCHES (never an error / refusal).
lemma W_NoMatches()
  ensures FinalClassifyObserved(Run([DirectoryAttempted, EntryAttempted, Excluded], C0()), true, C0()).status
      == SNoMatches
  ensures FinalizeObserved(Run([DirectoryAttempted, EntryAttempted, Excluded], C0()), true, C0()).emittedEntries == 0
{
}

// C2 negative: an UNFINISHED state (no observed drain) is never a success.
lemma W_UnfinishedIsNotSuccess()
  ensures FinalClassifyObserved(Initial(), false, C0()).status == STruncated
  ensures FinalClassifyObserved(Initial(), false, C0()).truncatedBy == SomeCause(TIncomplete)
  ensures FinalClassifyObserved(Initial(), false, C0()).status != SComplete
  ensures FinalClassifyObserved(Initial(), false, C0()).status != SNoMatches
{
}

// C2 negative: an enumeration error followed by a late EOF stays incomplete.
lemma W_EnumerationErrorBeforeMatch()
  ensures FinalClassifyObserved(Run([DirectoryAttempted, EntryAttempted, EnumerationError], C0()), true, C0()).status
      == STruncated
  ensures FinalClassifyObserved(Run([DirectoryAttempted, EntryAttempted, EnumerationError], C0()), true, C0()).truncatedBy
      == SomeCause(TEnumerationError)
{
}

// C2 negative: intentional exclusion does NOT invalidate completeness.
lemma W_ExclusionDoesNotInvalidate()
  ensures FinalClassifyObserved(Run([DirectoryAttempted, EntryAttempted, MatchFound(5), Excluded], C0()), true, C0()).status
      == SComplete
{
}

// C2 negative: a late event AFTER committed successful exhaustion is absorbed.
lemma W_LateEventAfterSuccessAbsorbed()
  ensures FinalizeObserved(Run([DirectoryAttempted, EntryAttempted, MatchFound(10), Exhausted, EnumerationError], CSmall()), true, CSmall()).emittedEntries
      == 1
  ensures FinalClassifyObserved(Run([DirectoryAttempted, EntryAttempted, MatchFound(10), Exhausted, EnumerationError], CSmall()), true, CSmall()).status
      == SComplete
{
}

// C2 negative: a late event AFTER an unsuccessful terminal is absorbed too.
lemma W_LateEventAfterFailureAbsorbed()
  ensures FinalClassifyObserved(Run([AuthorityLoss, MatchFound(5), MatchFound(5)], CSmall()), true, CSmall()).status
      == SRefused
  ensures FinalizeObserved(Run([AuthorityLoss, MatchFound(5), MatchFound(5)], CSmall()), true, CSmall()).emittedEntries == 0
{
}

// C2 negative: a feasible output-budget cut (whole-entry, cause preserved).
lemma W_OutputBudgetCut()
  ensures FinalizeObserved(Run([MatchFound(45)], CSmall()), true, CSmall()).truncatedBy == SomeCause(TOutputBudget)
  ensures FinalizeObserved(Run([MatchFound(45)], CSmall()), true, CSmall()).emittedEntries == 0
{
}

// C2 negative: a deadline observed at the await boundary wins over a returned
// EOF; the exhaustion event is absorbed and cannot manufacture completeness.
lemma W_DeadlineBeforeReturnedEof()
  ensures FinalClassifyObserved(Run([DirectoryAttempted, TimeBudgetCut, Exhausted], CSmall()), true, CSmall()).status
      == STruncated
  ensures FinalClassifyObserved(Run([DirectoryAttempted, TimeBudgetCut, Exhausted], CSmall()), true, CSmall()).truncatedBy
      == SomeCause(TTimeBudget)
  ensures FinalizeObserved(Run([DirectoryAttempted, TimeBudgetCut, Exhausted], CSmall()), true, CSmall()).exhausted == false
{
}

// C2 negative: cancellation while awaiting a value admits no late match.
lemma W_CancelBeforeReturnedValue()
  ensures FinalClassifyObserved(Run([DirectoryAttempted, CancelledEv, MatchFound(5)], CSmall()), true, CSmall()).status
      == SCancelled
  ensures FinalizeObserved(Run([DirectoryAttempted, CancelledEv, MatchFound(5)], CSmall()), true, CSmall()).emittedEntries == 0
{
}

// C2 positive control: ordinary EOF before any stop commits the outcome.
lemma W_EofBeforeStopCommits()
  ensures FinalizeObserved(Run([DirectoryAttempted, EntryAttempted, MatchFound(5)], C0()), true, C0()).exhausted
  ensures FinalClassifyObserved(Run([DirectoryAttempted, EntryAttempted, MatchFound(5)], C0()), true, C0()).status
      == SComplete
{
}


// ===========================================================================
// C2 correspondence oracle — deterministic model-derived rows
// ===========================================================================
// Run with `dafny run --target:py sdt01c2.final-envelope-and-terminal.dfy`. Each
// row is COMPUTED from the verified model above (never copied from production).
function StatusStr(st: CStatus): string {
  match st
  case SComplete => "complete"
  case STruncated => "truncated"
  case SNoMatches => "no_matches"
  case SRefused => "refused"
  case SCancelled => "cancelled"
}

function CauseStrOf(c: TruncationCause): string {
  match c
  case TLimit => "limit"
  case TScanBudget => "scan_budget"
  case TTimeBudget => "time_budget"
  case TOutputBudget => "output_budget"
  case TEntryBudget => "entry_budget"
  case TQueueBudget => "queue_budget"
  case TEnumerationError => "enumeration_error"
  case TIncomplete => "incomplete"
}

function CauseStr(m: MaybeCause): string {
  match m
  case NoCause => "none"
  case SomeCause(c) => CauseStrOf(c)
}

function B2S(b: bool): string {
  if b then "true" else "false"
}

method Emit(name: string, events: seq<Event>, drained: bool, c: Ceilings) {
  var s := Run(events, c);
  var fin := FinalizeObserved(s, drained, c);
  var cl := Classify(fin);
  print "SDT01C2_ROW|", name,
    "|status=", StatusStr(cl.status),
    "|truncatedBy=", CauseStr(cl.truncatedBy),
    "|emitted=", fin.emittedEntries,
    "|considered=", fin.consideredEntries,
    "|visited=", fin.visitedDirectories,
    "|enqueued=", fin.enqueuedDirectories,
    "|matched=", fin.matchedCount,
    "|outputBytes=", fin.outputBytes,
    "|exhausted=", B2S(fin.exhausted), "\n";
}

method Main() {
  Emit("complete", [DirectoryAttempted, EntryAttempted, MatchFound(10)], true, C0());
  Emit("no-matches", [DirectoryAttempted, EntryAttempted, Excluded], true, C0());
  Emit("excluded-complete",
    [DirectoryAttempted, EntryAttempted, MatchFound(5), Excluded], true, C0());
  Emit("unfinished-initial", [], false, C0());
  Emit("unfinished-after-match", [DirectoryAttempted, EntryAttempted, MatchFound(10)], false, C0());
  Emit("enum-error-before",
    [DirectoryAttempted, EntryAttempted, EnumerationError], true, C0());
  Emit("enum-error-after",
    [DirectoryAttempted, EntryAttempted, MatchFound(5), EnumerationError], true, C0());
  Emit("entry-budget", [EntryAttempted, EntryAttempted, EntryAttempted], true, CSmall());
  Emit("queue-budget", [QueueAttempted, QueueAttempted], true, CSmall());
  Emit("scan-budget",
    [DirectoryAttempted, DirectoryAttempted, DirectoryAttempted], true, CSmall());
  Emit("limit-cut", [MatchFound(5), MatchFound(5)], true, CSmall());
  Emit("output-budget-unfit-envelope", [MatchFound(45)], true, CSmall());
  Emit("feasible-exact-envelope", [MatchFound(40)], true, CSmall());
  Emit("time-budget", [DirectoryAttempted, TimeBudgetCut, MatchFound(5)], true, CSmall());
  Emit("time-budget-before-eof", [DirectoryAttempted, TimeBudgetCut, Exhausted], true, CSmall());
  Emit("cancelled", [DirectoryAttempted, CancelledEv, MatchFound(5)], true, CSmall());
  Emit("authority-loss", [DirectoryAttempted, AuthorityLoss, MatchFound(5)], true, CSmall());
  Emit("late-event-after-success",
    [DirectoryAttempted, EntryAttempted, MatchFound(10), Exhausted, EnumerationError], true, CSmall());
  Emit("late-event-after-failure", [AuthorityLoss, MatchFound(5), MatchFound(5)], true, CSmall());
  Emit("multi-match-complete",
    [DirectoryAttempted, EntryAttempted, MatchFound(10), EntryAttempted, MatchFound(10)], true, C0());
}


