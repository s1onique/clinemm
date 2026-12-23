// ACT-CLINEMM-SDT-01-C1-BOUNDED-DISCOVERY-AND-RESULT-INTEGRITY-CLOSURE-01
//
// Executable verified contract for the bounded `glob_workspace_files` discovery
// state machine. This model mirrors EXACTLY the pure admission / termination /
// result-classification relation in
//   apps/vscode/src/sdk/glob-discovery-decision.ts
// (stepGlobDiscovery / classifyGlobDiscovery / isGlobTerminal).
//
// ADDITIVE: no frozen model is modified. This file is self-contained and depends
// only on Dafny's core language.
//
// Frozen status precedence (highest first):
//   refused(authority_unavailable) > cancelled > truncated(first cause) >
//   no_matches > complete
//
// Named properties (ACT F1..F6):
//   F1  nonnegative counters and bounds; every admitted transition is charged
//   F2  truthful terminal status (COMPLETE/NO_MATCHES imply exhaustion)
//   F3  monotone incompleteness; intentional Excluded does not invalidate
//   F4  terminal absorption and conservation (authority loss / cancellation)
//   F5  output conservation (whole entries + reserved envelope in budget)
//   F6  bounded logical progress (well-founded decreasing remaining-work measure)
//
// TRUSTED EXTERNAL BOUNDARY (not proved here): the real filesystem, OS I/O
// latency / interruption, clock accuracy and the exact byte cost of the
// serialized response are OUTSIDE this model. Those are qualified by the
// production-seam tests and the correspondence gate.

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
  envelopeReserve: nat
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
function IsTerminal(s: DState): bool {
  s.authorityLost || s.cancelled || s.truncatedBy.SomeCause?
}

// The single pure transition function — the same decisions as
// `stepGlobDiscovery`. Never admits work that would exceed a frozen ceiling; it
// records the truthfully-corresponding cut cause instead; absorbs every event
// after a terminal state.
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
function Classify(s: DState): Classification {
  if s.authorityLost then Classification(SRefused, NoCause)
  else if s.cancelled then Classification(SCancelled, NoCause)
  else if s.truncatedBy.SomeCause? then Classification(STruncated, s.truncatedBy)
  else if s.emittedEntries == 0 then Classification(SNoMatches, NoCause)
  else Classification(SComplete, NoCause)
}

// Production sets the exhausted flag before classifying when the frontier was
// drained without a terminal cut. Finalize models that composition exactly.
function Finalize(s: DState, c: Ceilings): DState {
  if IsTerminal(s) then s else Step(s, Exhausted, c).state
}

function FinalClassify(s: DState, c: Ceilings): Classification {
  Classify(Finalize(s, c))
}

// Frozen host-owned invariant.
predicate Inv(s: DState, c: Ceilings) {
  s.visitedDirectories <= c.maxVisitedDirectories &&
  s.consideredEntries <= c.maxConsideredEntries &&
  s.enqueuedDirectories <= c.maxPendingDirectories &&
  s.emittedEntries <= c.entryLimit &&
  s.outputBytes + c.envelopeReserve <= c.maxOutputChars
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
// F1 — nonnegative bounded counters; every admitted transition is charged
// ===========================================================================
lemma F1_StepPreservesInv(s: DState, e: Event, c: Ceilings)
  requires Inv(s, c)
  ensures Inv(Step(s, e, c).state, c)
{
  if IsTerminal(s) {
    // Step is absorbed: state unchanged, Inv preserved.
  } else {
    match e {
      case DirectoryAttempted =>
        if s.visitedDirectories >= c.maxVisitedDirectories {
        } else {
          assert Step(s, e, c).state.visitedDirectories == s.visitedDirectories + 1;
        }
      case EntryAttempted =>
        if s.consideredEntries >= c.maxConsideredEntries {
        } else {
          assert Step(s, e, c).state.consideredEntries == s.consideredEntries + 1;
        }
      case QueueAttempted =>
        if s.enqueuedDirectories >= c.maxPendingDirectories {
        } else {
          assert Step(s, e, c).state.enqueuedDirectories == s.enqueuedDirectories + 1;
        }
      case MatchFound(cost) =>
        if s.emittedEntries >= c.entryLimit {
        } else if s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars {
        } else {
          assert Step(s, e, c).state.emittedEntries == s.emittedEntries + 1;
          assert Step(s, e, c).state.outputBytes == s.outputBytes + cost;
        }
      case Excluded =>
      case EnumerationError =>
      case AuthorityLoss =>
      case CancelledEv =>
      case TimeBudgetCut =>
      case Exhausted =>
    }
  }
}

// An admitted transition always increments its charged counter (no uncharged
// accept). Non-charging events are never admitted.
lemma F1_AdmittedIsCharged(s: DState, e: Event, c: Ceilings)
  requires !IsTerminal(s)
  ensures Step(s, e, c).admitted ==> (
    match e
    case DirectoryAttempted => Step(s, e, c).state.visitedDirectories == s.visitedDirectories + 1
    case EntryAttempted => Step(s, e, c).state.consideredEntries == s.consideredEntries + 1
    case QueueAttempted => Step(s, e, c).state.enqueuedDirectories == s.enqueuedDirectories + 1
    case MatchFound(_) => Step(s, e, c).state.emittedEntries == s.emittedEntries + 1
    case Excluded => false
    case EnumerationError => false
    case AuthorityLoss => false
    case CancelledEv => false
    case TimeBudgetCut => false
    case Exhausted => false)
{
  match e {
    case DirectoryAttempted =>
      if s.visitedDirectories >= c.maxVisitedDirectories {
      } else {
        assert Step(s, e, c).admitted;
      }
    case EntryAttempted =>
      if s.consideredEntries >= c.maxConsideredEntries {
      } else {
        assert Step(s, e, c).admitted;
      }
    case QueueAttempted =>
      if s.enqueuedDirectories >= c.maxPendingDirectories {
      } else {
        assert Step(s, e, c).admitted;
      }
    case MatchFound(cost) =>
      if s.emittedEntries >= c.entryLimit {
      } else if s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars {
      } else {
        assert Step(s, e, c).admitted;
      }
    case Excluded =>
    case EnumerationError =>
    case AuthorityLoss =>
    case CancelledEv =>
    case TimeBudgetCut =>
    case Exhausted =>
  }
}

lemma F1_RunFromPreservesInv(s: DState, events: seq<Event>, c: Ceilings)
  requires Inv(s, c)
  ensures Inv(RunFrom(s, events, c), c)
  decreases |events|
{
  if |events| == 0 {
  } else {
    F1_StepPreservesInv(s, events[0], c);
    F1_RunFromPreservesInv(Step(s, events[0], c).state, events[1..], c);
  }
}

lemma F1_RunPreservesInv(events: seq<Event>, c: Ceilings)
  requires c.envelopeReserve <= c.maxOutputChars
  ensures Inv(Run(events, c), c)
{
  F1_RunFromPreservesInv(Initial(), events, c);
}

// ===========================================================================
// F2 — truthful terminal status
// ===========================================================================
lemma F2_TruthfulTerminalStatus(s: DState, c: Ceilings)
  ensures (Classify(Finalize(s, c)).status == SComplete || Classify(Finalize(s, c)).status == SNoMatches) ==>
      (Finalize(s, c).exhausted && !Finalize(s, c).authorityLost &&
       !Finalize(s, c).cancelled && Finalize(s, c).truncatedBy.NoCause?)
  ensures Classify(Finalize(s, c)).status == SNoMatches ==> Finalize(s, c).emittedEntries == 0
  ensures Classify(Finalize(s, c)).status == SComplete ==> Finalize(s, c).emittedEntries > 0
{
  if IsTerminal(s) {
    assert Classify(Finalize(s, c)).status != SComplete;
    assert Classify(Finalize(s, c)).status != SNoMatches;
  } else {
    assert Finalize(s, c) == Step(s, Exhausted, c).state;
    assert Step(s, Exhausted, c).state.exhausted;
    assert Step(s, Exhausted, c).state.authorityLost == s.authorityLost;
    assert Step(s, Exhausted, c).state.cancelled == s.cancelled;
    assert Step(s, Exhausted, c).state.truncatedBy == s.truncatedBy;
    assert Step(s, Exhausted, c).state.emittedEntries == s.emittedEntries;
  }
}

// ===========================================================================
// F3 — monotone incompleteness; intentional exclusions do not invalidate
// ===========================================================================
lemma F3_IncompleteMonotone(s: DState, e: Event, c: Ceilings)
  requires IsTerminal(s)
  ensures IsTerminal(Step(s, e, c).state)
  ensures Classify(Step(s, e, c).state).status != SComplete
  ensures Classify(Step(s, e, c).state).status != SNoMatches
{
  assert Step(s, e, c).state == s;
  if s.authorityLost {
    assert Classify(s).status == SRefused;
  } else if s.cancelled {
    assert Classify(s).status == SCancelled;
  } else {
    assert s.truncatedBy.SomeCause?;
    assert Classify(s).status == STruncated;
  }
}

// Once an enumeration error is observed, later successes cannot restore
// completeness or no-matches.
lemma F3_EnumerationErrorPermanent(s: DState, events: seq<Event>, c: Ceilings)
  requires !IsTerminal(s)
  ensures var after := Step(s, EnumerationError, c).state;
    Classify(RunFrom(after, events, c)).status != SComplete
  ensures var after := Step(s, EnumerationError, c).state;
    Classify(RunFrom(after, events, c)).status != SNoMatches
{
  var after := Step(s, EnumerationError, c).state;
  assert after.truncatedBy.SomeCause?;
  F3_MonotoneOverRun(after, events, c);
}

// Helper: a terminal state stays terminal across any event sequence.
lemma F3_MonotoneOverRun(s: DState, events: seq<Event>, c: Ceilings)
  requires IsTerminal(s)
  ensures IsTerminal(RunFrom(s, events, c))
  ensures RunFrom(s, events, c) == s
  decreases |events|
{
  if |events| == 0 {
  } else {
    assert Step(s, events[0], c).state == s;
    F3_MonotoneOverRun(s, events[1..], c);
  }
}

// Intentional scope exclusions (protected paths, links, non-matches) are NOT
// failures: they never set a terminal cause and never invalidate completeness.
lemma F3_ExcludedDoesNotInvalidate(s: DState, c: Ceilings)
  requires !IsTerminal(s)
  ensures Step(s, Excluded, c).state == s
  ensures Step(s, Excluded, c).admitted == false
  ensures Classify(Step(s, Excluded, c).state) == Classify(s)
  ensures Step(s, Excluded, c).state.truncatedBy.NoCause?
{
}

// ===========================================================================
// F4 — terminal absorption and conservation
// ===========================================================================
lemma F4_TerminalAbsorption(s: DState, e: Event, c: Ceilings)
  requires IsTerminal(s)
  ensures Step(s, e, c).state == s
  ensures Step(s, e, c).admitted == false
{
}

lemma F4_AuthorityLossNoNewMatches(s: DState, e: Event, c: Ceilings)
  requires s.authorityLost
  ensures Step(s, e, c).state.emittedEntries == s.emittedEntries
  ensures Step(s, e, c).admitted == false
  ensures Classify(Step(s, e, c).state).status == SRefused
{
  assert IsTerminal(s);
}

lemma F4_CancelledTerminal(s: DState, e: Event, c: Ceilings)
  requires s.cancelled && !s.authorityLost
  ensures Step(s, e, c).state.emittedEntries == s.emittedEntries
  ensures Step(s, e, c).admitted == false
  ensures Classify(Step(s, e, c).state).status == SCancelled
{
  assert IsTerminal(s);
}

// ===========================================================================
// F5 — output conservation
// ===========================================================================
lemma F5_OutputConservation(s: DState, e: Event, c: Ceilings)
  requires Inv(s, c)
  ensures Step(s, e, c).state.outputBytes + c.envelopeReserve <= c.maxOutputChars
  ensures Step(s, e, c).state.emittedEntries <= c.entryLimit
{
  F1_StepPreservesInv(s, e, c);
}

// A rejected match is NOT appended and its byte cost is NOT charged; an
// output-budget cut is a truthful terminal decision.
lemma F5_RejectedMatchNotAppended(s: DState, cost: nat, c: Ceilings)
  requires !IsTerminal(s)
  requires s.emittedEntries >= c.entryLimit ||
           s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars
  ensures Step(s, MatchFound(cost), c).admitted == false
  ensures Step(s, MatchFound(cost), c).state.emittedEntries == s.emittedEntries
  ensures Step(s, MatchFound(cost), c).state.outputBytes == s.outputBytes
  ensures Step(s, MatchFound(cost), c).state.truncatedBy.SomeCause?
  ensures s.emittedEntries < c.entryLimit &&
          s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars ==>
    Step(s, MatchFound(cost), c).state.truncatedBy == SomeCause(TOutputBudget)
{
  if s.emittedEntries >= c.entryLimit {
    assert Step(s, MatchFound(cost), c).state.truncatedBy == SomeCause(TLimit);
  } else {
    assert s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars;
    assert Step(s, MatchFound(cost), c).state.truncatedBy == SomeCause(TOutputBudget);
  }
}

// The accepted match charges exactly its byte cost and increments emitted once.
lemma F5_AcceptedMatchCharged(s: DState, cost: nat, c: Ceilings)
  requires !IsTerminal(s)
  requires s.emittedEntries < c.entryLimit
  requires s.outputBytes + cost + c.envelopeReserve <= c.maxOutputChars
  ensures Step(s, MatchFound(cost), c).admitted
  ensures Step(s, MatchFound(cost), c).state.emittedEntries == s.emittedEntries + 1
  ensures Step(s, MatchFound(cost), c).state.outputBytes == s.outputBytes + cost
  ensures Step(s, MatchFound(cost), c).state.matchedCount == s.matchedCount + 1
{
}

// ===========================================================================
// F6 — bounded logical progress
// ===========================================================================
lemma F6_AdmittedDecreasesMeasure(s: DState, e: Event, c: Ceilings)
  requires Inv(s, c)
  requires !IsTerminal(s)
  requires Step(s, e, c).admitted
  ensures RemainingBudget(Step(s, e, c).state, c) < RemainingBudget(s, c)
  ensures RemainingBudget(s, c) >= 0
{
  match e {
    case DirectoryAttempted =>
      assert s.visitedDirectories < c.maxVisitedDirectories;
      assert Step(s, e, c).state.visitedDirectories == s.visitedDirectories + 1;
    case EntryAttempted =>
      assert s.consideredEntries < c.maxConsideredEntries;
      assert Step(s, e, c).state.consideredEntries == s.consideredEntries + 1;
    case QueueAttempted =>
      assert s.enqueuedDirectories < c.maxPendingDirectories;
      assert Step(s, e, c).state.enqueuedDirectories == s.enqueuedDirectories + 1;
    case MatchFound(cost) =>
      assert s.emittedEntries < c.entryLimit;
      assert Step(s, e, c).state.emittedEntries == s.emittedEntries + 1;
    case Excluded =>
      assert false;
    case EnumerationError =>
      assert false;
    case AuthorityLoss =>
      assert false;
    case CancelledEv =>
      assert false;
    case TimeBudgetCut =>
      assert false;
    case Exhausted =>
      assert false;
  }
}

// Finite event processing terminates: RunFrom recurses on a strictly shorter
// event suffix (the well-founded structural measure |events|).
lemma F6_FiniteProcessingTerminates(events: seq<Event>, c: Ceilings)
  ensures |events| >= 0
{
}

// ===========================================================================
// Positive and negative witnesses (a degenerate always-refuse model fails these)
// ===========================================================================
function C0(): Ceilings {
  // entryLimit 3, dirs 4, entries 10, pending 4, output 100, envelope 20.
  Ceilings(3, 4, 10, 4, 100, 20)
}

function CSmall(): Ceilings {
  // entryLimit 1, dirs 2, entries 2, pending 1, output 60, envelope 20 (entry budget 40).
  Ceilings(1, 2, 2, 1, 60, 20)
}

// Positive: successful exhausted traversal completes with its matches.
lemma W_CompleteTraversal()
  ensures FinalClassify(Run([DirectoryAttempted, EntryAttempted, MatchFound(10), Exhausted], C0()), C0()).status
      == SComplete
  ensures Finalize(Run([DirectoryAttempted, EntryAttempted, MatchFound(10), Exhausted], C0()), C0()).emittedEntries == 1
{
}

// Positive: zero matches is a truthful NO_MATCHES (never an error / refusal).
lemma W_NoMatches()
  ensures FinalClassify(Run([DirectoryAttempted, EntryAttempted, Excluded, EntryAttempted, Exhausted], C0()), C0()).status
      == SNoMatches
  ensures Finalize(Run([DirectoryAttempted, EntryAttempted, Excluded, EntryAttempted, Exhausted], C0()), C0()).emittedEntries == 0
{
}

// Positive: intentional exclusions do NOT invalidate completeness.
lemma W_ExclusionDoesNotInvalidate()
  ensures FinalClassify(Run([DirectoryAttempted, EntryAttempted, MatchFound(5), Excluded, Exhausted], C0()), C0()).status
      == SComplete
  ensures FinalClassify(Run([DirectoryAttempted, EntryAttempted, Excluded, Exhausted], C0()), C0()).status
      == SNoMatches
{
}

// Negative: enumeration error before a match -> incomplete, never no_matches.
lemma W_EnumerationErrorBeforeMatch()
  ensures FinalClassify(Run([DirectoryAttempted, EntryAttempted, EnumerationError, Exhausted], C0()), C0()).status
      == STruncated
  ensures FinalClassify(Run([DirectoryAttempted, EntryAttempted, EnumerationError, Exhausted], C0()), C0()).truncatedBy
      == SomeCause(TEnumerationError)
  ensures FinalClassify(Run([DirectoryAttempted, EntryAttempted, EnumerationError, Exhausted], C0()), C0()).status
      != SNoMatches
{
}

// Negative: enumeration error after a valid match -> incomplete, never complete.
lemma W_EnumerationErrorAfterMatch()
  ensures FinalClassify(Run([DirectoryAttempted, EntryAttempted, MatchFound(5), EnumerationError, Exhausted], C0()), C0()).status
      == STruncated
  ensures FinalClassify(Run([DirectoryAttempted, EntryAttempted, MatchFound(5), EnumerationError, Exhausted], C0()), C0()).truncatedBy
      == SomeCause(TEnumerationError)
{
}

// Negative: aggregate entry budget cut.
lemma W_EntryBudgetCut()
  ensures FinalClassify(Run([EntryAttempted, EntryAttempted, EntryAttempted], CSmall()), CSmall()).truncatedBy
      == SomeCause(TEntryBudget)
{
}

// Negative: pending-directory queue budget cut.
lemma W_QueueBudgetCut()
  ensures FinalClassify(Run([QueueAttempted, QueueAttempted], CSmall()), CSmall()).truncatedBy
      == SomeCause(TQueueBudget)
{
}

// Negative: scan (visited-directory) budget cut.
lemma W_ScanBudgetCut()
  ensures FinalClassify(Run([DirectoryAttempted, DirectoryAttempted, DirectoryAttempted], CSmall()), CSmall()).truncatedBy
      == SomeCause(TScanBudget)
{
}

// Negative: returned-entry limit cut (matchedCount still counts the reject).
lemma W_LimitCut()
  ensures FinalClassify(Run([MatchFound(5), MatchFound(5)], CSmall()), CSmall()).truncatedBy == SomeCause(TLimit)
  ensures Finalize(Run([MatchFound(5), MatchFound(5)], CSmall()), CSmall()).matchedCount == 2
  ensures Finalize(Run([MatchFound(5), MatchFound(5)], CSmall()), CSmall()).emittedEntries == 1
{
}

// Negative: output-budget cut (cost + envelope over the byte budget).
lemma W_OutputBudgetCut()
  ensures FinalClassify(Run([MatchFound(45)], CSmall()), CSmall()).truncatedBy == SomeCause(TOutputBudget)
  ensures Finalize(Run([MatchFound(45)], CSmall()), CSmall()).emittedEntries == 0
{
}

// Negative: monotonic deadline cut.
lemma W_TimeBudgetCut()
  ensures FinalClassify(Run([DirectoryAttempted, TimeBudgetCut, MatchFound(5)], CSmall()), CSmall()).truncatedBy
      == SomeCause(TTimeBudget)
{
}

// Negative: cancellation terminal (late matches absorbed, none disclosed).
lemma W_CancelledTerminal()
  ensures FinalClassify(Run([DirectoryAttempted, CancelledEv, MatchFound(5)], CSmall()), CSmall()).status
      == SCancelled
  ensures Finalize(Run([DirectoryAttempted, CancelledEv, MatchFound(5)], CSmall()), CSmall()).emittedEntries == 0
{
}

// Negative: authority loss fails closed (refused) and a late match is absorbed.
lemma W_AuthorityLossTerminal()
  ensures FinalClassify(Run([DirectoryAttempted, AuthorityLoss, MatchFound(5)], CSmall()), CSmall()).status
      == SRefused
  ensures Finalize(Run([DirectoryAttempted, AuthorityLoss, MatchFound(5)], CSmall()), CSmall()).emittedEntries == 0
  ensures Finalize(Run([AuthorityLoss, MatchFound(5), MatchFound(5)], CSmall()), CSmall()).emittedEntries == 0
{
}

// ===========================================================================
// W2 correspondence oracle — deterministic model-derived rows
// ===========================================================================
// Run with `dafny run --target:py sdt01c1.bounded-discovery.dfy`. Each row is
// COMPUTED from the verified model above (never copied from production). The
// production correspondence test executes the SAME event vectors through the
// real `stepGlobDiscovery` / `classifyGlobDiscovery` relation and compares.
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
}

function CauseStr(m: MaybeCause): string {
  match m
  case NoCause => "none"
  case SomeCause(c) => CauseStrOf(c)
}

function B2S(b: bool): string {
  if b then "true" else "false"
}

method Emit(name: string, events: seq<Event>, c: Ceilings) {
  var s := Run(events, c);
  var fin := Finalize(s, c);
  var cl := Classify(fin);
  print "SDT01C1_ROW|", name,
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
  Emit("complete", [DirectoryAttempted, EntryAttempted, MatchFound(10), Exhausted], C0());
  Emit("no-matches", [DirectoryAttempted, EntryAttempted, Excluded, Exhausted], C0());
  Emit("excluded-complete",
    [DirectoryAttempted, EntryAttempted, MatchFound(5), Excluded, Exhausted], C0());
  Emit("enum-error-before",
    [DirectoryAttempted, EntryAttempted, EnumerationError, Exhausted], C0());
  Emit("enum-error-after",
    [DirectoryAttempted, EntryAttempted, MatchFound(5), EnumerationError, Exhausted], C0());
  Emit("entry-budget", [EntryAttempted, EntryAttempted, EntryAttempted], CSmall());
  Emit("queue-budget", [QueueAttempted, QueueAttempted], CSmall());
  Emit("scan-budget",
    [DirectoryAttempted, DirectoryAttempted, DirectoryAttempted], CSmall());
  Emit("limit-cut", [MatchFound(5), MatchFound(5)], CSmall());
  Emit("output-budget", [MatchFound(45)], CSmall());
  Emit("time-budget", [DirectoryAttempted, TimeBudgetCut, MatchFound(5)], CSmall());
  Emit("cancelled", [DirectoryAttempted, CancelledEv, MatchFound(5)], CSmall());
  Emit("authority-loss", [DirectoryAttempted, AuthorityLoss, MatchFound(5)], CSmall());
  Emit("late-event-after-terminal", [AuthorityLoss, MatchFound(5), MatchFound(5)], CSmall());
  Emit("multi-match-complete",
    [DirectoryAttempted, EntryAttempted, MatchFound(10), EntryAttempted, MatchFound(10), Exhausted], C0());
}
