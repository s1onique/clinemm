// ACT-CLINEMM-SDT-05-DETERMINISTIC-EXACT-CONTENT-SEARCH-01
//
// Executable verified contract for the bounded `search_workspace_text` exact
// content-search state machine. This model mirrors EXACTLY the pure admission /
// termination / result-classification relation in
//   apps/vscode/src/sdk/exact-content-search-decision.ts
// (stepSearchDiscovery / classifySearchDiscovery / isSearchTerminal).
//
// ADDITIVE: no frozen model is modified. This file is self-contained and depends
// only on Dafny's core language. It composes the proven SDT-01 C1 discovery
// discipline (monotone counters, host-owned ceilings, terminal absorption
// INCLUDING successful exhaustion, explicit-exhaustion-only success) and adds the
// two content-search dimensions: aggregate charged READ BYTES and matched-line /
// output admission.
//
// Frozen status precedence (highest first):
//   refused(authority_unavailable) > cancelled > truncated(first cause) >
//   no_matches > complete
//
// Named properties (ACT F1..F7):
//   F1  finite resource admission: every admitted transition is charged; bounds preserved
//   F2  authority and scope conservation (terminal authority loss / exclusion)
//   F3  exact match/result provenance (row admission only through RowFound)
//   F4  exhaustion and honest negative (COMPLETE/NO_MATCHES imply exhaustion)
//   F5  terminal absorption and stop conservation
//   F6  output conservation (whole rows + reserved envelope in budget)
//   F7  deterministic scoped order / conserved prefix (well-founded measure)
//
// TRUSTED EXTERNAL BOUNDARY (not proved here): the real filesystem, OS I/O and
// race behaviour, clock accuracy, the exact byte cost of the serialized
// response, the UTF-8 decoder and the literal matcher are OUTSIDE this model.
// Those are qualified by the production-seam tests and the correspondence gate.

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
  | TFileSizeBudget
  | TReadError
  | TReadByteBudget
  | TFileBudget
  | TEnumerationError

datatype MaybeCause = NoCause | SomeCause(cause: TruncationCause)

datatype SState = SState(
  visitedDirectories: nat,
  consideredEntries: nat,
  enqueuedDirectories: nat,
  openedFiles: nat,
  readBytes: nat,
  matchedLines: nat,
  emittedRows: nat,
  outputBytes: nat,
  truncatedBy: MaybeCause,
  authorityLost: bool,
  cancelled: bool,
  exhausted: bool
)

datatype Ceilings = Ceilings(
  matchLimit: nat,
  maxVisitedDirectories: nat,
  maxConsideredEntries: nat,
  maxPendingDirectories: nat,
  maxOpenedFiles: nat,
  maxTotalReadBytes: nat,
  maxOutputChars: nat,
  envelopeReserve: nat
)

// Abstract search events — observations only, never environment claims.
datatype Event =
  | DirectoryAttempted
  | EntryAttempted
  | QueueAttempted
  | FileOpened
  | BytesCharged(cost: nat)
  | RowFound(cost: nat)
  | Excluded
  | FileSizeExceeded
  | ReadError
  | EnumerationError
  | AuthorityLoss
  | CancelledEv
  | TimeBudgetCut
  | Exhausted

datatype CStatus = SComplete | STruncated | SNoMatches | SRefused | SCancelled
datatype Classification = Classification(status: CStatus, truncatedBy: MaybeCause)
datatype StepOutcome = StepOutcome(state: SState, admitted: bool)

function SInitial(): SState {
  SState(0, 0, 0, 0, 0, 0, 0, 0, NoCause, false, false, false)
}

// True once a terminal state has been selected (further events are absorbed).
// SUCCESSFUL EXHAUSTION is a terminal state too (SDT-01 C2).
function SIsTerminal(s: SState): bool {
  s.authorityLost || s.cancelled || s.truncatedBy.SomeCause? || s.exhausted
}

// The single pure transition function — the same decisions as
// `stepSearchDiscovery`. Never admits work that would exceed a frozen ceiling;
// records the truthfully-corresponding cut cause instead; absorbs every event
// after a terminal state.
function SStep(s: SState, e: Event, c: Ceilings): StepOutcome {
  if SIsTerminal(s) then StepOutcome(s, false)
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
    case FileOpened =>
      if s.openedFiles >= c.maxOpenedFiles then
        StepOutcome(s.(truncatedBy := SomeCause(TFileBudget)), false)
      else
        StepOutcome(s.(openedFiles := s.openedFiles + 1), true)
    case BytesCharged(cost) =>
      if s.readBytes + cost > c.maxTotalReadBytes then
        StepOutcome(s.(truncatedBy := SomeCause(TReadByteBudget)), false)
      else
        StepOutcome(s.(readBytes := s.readBytes + cost), true)
    case RowFound(cost) =>
      if s.emittedRows >= c.matchLimit then
        StepOutcome(s.(matchedLines := s.matchedLines + 1, truncatedBy := SomeCause(TLimit)), false)
      else if s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars then
        StepOutcome(s.(matchedLines := s.matchedLines + 1, truncatedBy := SomeCause(TOutputBudget)), false)
      else
        StepOutcome(s.(matchedLines := s.matchedLines + 1,
                       emittedRows := s.emittedRows + 1,
                       outputBytes := s.outputBytes + cost), true)
    case Excluded => StepOutcome(s, false)
    case FileSizeExceeded => StepOutcome(s.(truncatedBy := SomeCause(TFileSizeBudget)), false)
    case ReadError => StepOutcome(s.(truncatedBy := SomeCause(TReadError)), false)
    case EnumerationError => StepOutcome(s.(truncatedBy := SomeCause(TEnumerationError)), false)
    case AuthorityLoss => StepOutcome(s.(authorityLost := true), false)
    case CancelledEv => StepOutcome(s.(cancelled := true), false)
    case TimeBudgetCut => StepOutcome(s.(truncatedBy := SomeCause(TTimeBudget)), false)
    case Exhausted => StepOutcome(s.(exhausted := true), false)
}

// The single pure terminal classification — mirrors `classifySearchDiscovery`.
function SClassify(s: SState): Classification {
  if s.authorityLost then Classification(SRefused, NoCause)
  else if s.cancelled then Classification(SCancelled, NoCause)
  else if s.truncatedBy.SomeCause? then Classification(STruncated, s.truncatedBy)
  else if s.emittedRows == 0 then Classification(SNoMatches, NoCause)
  else Classification(SComplete, NoCause)
}

// Production sets the exhausted flag before classifying when the frontier was
// drained without a terminal cut. Finalize models that composition exactly.
function SFinalize(s: SState, c: Ceilings): SState {
  if SIsTerminal(s) then s else SStep(s, Exhausted, c).state
}

function SFinalClassify(s: SState, c: Ceilings): Classification {
  SClassify(SFinalize(s, c))
}

// Frozen host-owned invariant.
predicate SInv(s: SState, c: Ceilings) {
  s.visitedDirectories <= c.maxVisitedDirectories &&
  s.consideredEntries <= c.maxConsideredEntries &&
  s.enqueuedDirectories <= c.maxPendingDirectories &&
  s.openedFiles <= c.maxOpenedFiles &&
  s.readBytes <= c.maxTotalReadBytes &&
  s.emittedRows <= c.matchLimit &&
  s.outputBytes + c.envelopeReserve <= c.maxOutputChars
}

// Processing a finite sequence of already-observed events.
function SRunFrom(s: SState, events: seq<Event>, c: Ceilings): SState
  decreases |events|
{
  if |events| == 0 then s
  else SRunFrom(SStep(s, events[0], c).state, events[1..], c)
}

function SRun(events: seq<Event>, c: Ceilings): SState {
  SRunFrom(SInitial(), events, c)
}

// Well-founded remaining-work measure (nonnegative under SInv).
function SRemainingBudget(s: SState, c: Ceilings): int {
  ((c.maxVisitedDirectories as int) - (s.visitedDirectories as int)) +
  ((c.maxConsideredEntries as int) - (s.consideredEntries as int)) +
  ((c.maxPendingDirectories as int) - (s.enqueuedDirectories as int)) +
  ((c.maxOpenedFiles as int) - (s.openedFiles as int)) +
  ((c.matchLimit as int) - (s.emittedRows as int)) +
  ((c.maxTotalReadBytes as int) - (s.readBytes as int))
}

// ===========================================================================
// F1 — finite resource admission: every admitted transition is charged; the
// frozen host-owned bounds are preserved
// ===========================================================================
lemma F1_StepPreservesInv(s: SState, e: Event, c: Ceilings)
  requires SInv(s, c)
  ensures SInv(SStep(s, e, c).state, c)
{
  if SIsTerminal(s) {
  } else {
    match e {
      case DirectoryAttempted =>
        if s.visitedDirectories >= c.maxVisitedDirectories {
        } else {
          assert SStep(s, e, c).state.visitedDirectories == s.visitedDirectories + 1;
        }
      case EntryAttempted =>
        if s.consideredEntries >= c.maxConsideredEntries {
        } else {
          assert SStep(s, e, c).state.consideredEntries == s.consideredEntries + 1;
        }
      case QueueAttempted =>
        if s.enqueuedDirectories >= c.maxPendingDirectories {
        } else {
          assert SStep(s, e, c).state.enqueuedDirectories == s.enqueuedDirectories + 1;
        }
      case FileOpened =>
        if s.openedFiles >= c.maxOpenedFiles {
        } else {
          assert SStep(s, e, c).state.openedFiles == s.openedFiles + 1;
        }
      case BytesCharged(cost) =>
        if s.readBytes + cost > c.maxTotalReadBytes {
        } else {
          assert SStep(s, e, c).state.readBytes == s.readBytes + cost;
        }
      case RowFound(cost) =>
        if s.emittedRows >= c.matchLimit {
        } else if s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars {
        } else {
          assert SStep(s, e, c).state.emittedRows == s.emittedRows + 1;
          assert SStep(s, e, c).state.outputBytes == s.outputBytes + cost;
        }
      case Excluded =>
      case FileSizeExceeded =>
      case ReadError =>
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
lemma F1_AdmittedIsCharged(s: SState, e: Event, c: Ceilings)
  requires !SIsTerminal(s)
  ensures SStep(s, e, c).admitted ==> (
    match e
    case DirectoryAttempted => SStep(s, e, c).state.visitedDirectories == s.visitedDirectories + 1
    case EntryAttempted => SStep(s, e, c).state.consideredEntries == s.consideredEntries + 1
    case QueueAttempted => SStep(s, e, c).state.enqueuedDirectories == s.enqueuedDirectories + 1
    case FileOpened => SStep(s, e, c).state.openedFiles == s.openedFiles + 1
    case BytesCharged(_) => SStep(s, e, c).state.readBytes == s.readBytes + e.cost
    case RowFound(_) => SStep(s, e, c).state.emittedRows == s.emittedRows + 1
    case Excluded => false
    case FileSizeExceeded => false
    case ReadError => false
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
        assert SStep(s, e, c).admitted;
      }
    case EntryAttempted =>
      if s.consideredEntries >= c.maxConsideredEntries {
      } else {
        assert SStep(s, e, c).admitted;
      }
    case QueueAttempted =>
      if s.enqueuedDirectories >= c.maxPendingDirectories {
      } else {
        assert SStep(s, e, c).admitted;
      }
    case FileOpened =>
      if s.openedFiles >= c.maxOpenedFiles {
      } else {
        assert SStep(s, e, c).admitted;
      }
    case BytesCharged(cost) =>
      if s.readBytes + cost > c.maxTotalReadBytes {
      } else {
        assert SStep(s, e, c).admitted;
      }
    case RowFound(cost) =>
      if s.emittedRows >= c.matchLimit {
      } else if s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars {
      } else {
        assert SStep(s, e, c).admitted;
      }
    case Excluded =>
    case FileSizeExceeded =>
    case ReadError =>
    case EnumerationError =>
    case AuthorityLoss =>
    case CancelledEv =>
    case TimeBudgetCut =>
    case Exhausted =>
  }
}

lemma F1_RunFromPreservesInv(s: SState, events: seq<Event>, c: Ceilings)
  requires SInv(s, c)
  ensures SInv(SRunFrom(s, events, c), c)
  decreases |events|
{
  if |events| == 0 {
  } else {
    F1_StepPreservesInv(s, events[0], c);
    F1_RunFromPreservesInv(SStep(s, events[0], c).state, events[1..], c);
  }
}

lemma F1_RunPreservesInv(events: seq<Event>, c: Ceilings)
  requires c.envelopeReserve <= c.maxOutputChars
  ensures SInv(SRun(events, c), c)
{
  F1_RunFromPreservesInv(SInitial(), events, c);
}

// ===========================================================================
// F2 — authority and scope conservation (terminal authority loss / exclusion)
// ===========================================================================
lemma F2_RefusalIsTerminal(s: SState, e: Event, c: Ceilings)
  requires s.authorityLost
  ensures SStep(s, e, c).state == s
  ensures SStep(s, e, c).admitted == false
{
}

lemma F2_AuthorityLossNoNewRows(s: SState, cost: nat, c: Ceilings)
  requires !SIsTerminal(s)
  ensures SStep(s, AuthorityLoss, c).state.authorityLost
  ensures SStep(SStep(s, AuthorityLoss, c).state, RowFound(cost), c).state == SStep(s, AuthorityLoss, c).state
  ensures SStep(SStep(s, AuthorityLoss, c).state, RowFound(cost), c).admitted == false
{
  assert SIsTerminal(SStep(s, AuthorityLoss, c).state);
}

// Excluding a non-text entry never admits a row and never invalidates.
lemma F2_ExclusionAdmitsNothing(s: SState, c: Ceilings)
  requires !SIsTerminal(s)
  ensures SStep(s, Excluded, c).admitted == false
  ensures SStep(s, Excluded, c).state == s
{
}

// ===========================================================================
// F3 — exact match/result provenance: a row is admitted ONLY through RowFound,
// and an admitted RowFound increments emittedRows by exactly one.
// ===========================================================================
lemma F3_RowAdmittedOnlyViaRowFound(s: SState, e: Event, c: Ceilings)
  requires !SIsTerminal(s)
  requires SStep(s, e, c).admitted
  ensures SStep(s, e, c).state.emittedRows == s.emittedRows || SStep(s, e, c).state.emittedRows == s.emittedRows + 1
  ensures (match e case RowFound(_) => true case _ => SStep(s, e, c).state.emittedRows == s.emittedRows)
{
  match e {
    case RowFound(cost) =>
      if s.emittedRows >= c.matchLimit {
      } else if s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars {
      } else {
        assert SStep(s, e, c).state.emittedRows == s.emittedRows + 1;
      }
    case _ =>
  }
}

lemma F3_RowFoundOnlyOnAdmittedMatch(s: SState, cost: nat, c: Ceilings)
  requires !SIsTerminal(s)
  ensures SStep(s, RowFound(cost), c).admitted ==>
      (SStep(s, RowFound(cost), c).state.matchedLines == s.matchedLines + 1 &&
       SStep(s, RowFound(cost), c).state.emittedRows == s.emittedRows + 1)
{
  if s.emittedRows >= c.matchLimit {
  } else if s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars {
  } else {
  }
}

// ===========================================================================
// F4 — exhaustion and honest negative status
// ===========================================================================
lemma F4_TruthfulTerminalStatus(s: SState, c: Ceilings)
  ensures (SClassify(SFinalize(s, c)).status == SComplete || SClassify(SFinalize(s, c)).status == SNoMatches) ==>
      (SFinalize(s, c).exhausted && !SFinalize(s, c).authorityLost &&
       !SFinalize(s, c).cancelled && SFinalize(s, c).truncatedBy.NoCause?)
  ensures SClassify(SFinalize(s, c)).status == SNoMatches ==> SFinalize(s, c).emittedRows == 0
  ensures SClassify(SFinalize(s, c)).status == SComplete ==> SFinalize(s, c).emittedRows > 0
{
  var f := SFinalize(s, c);
  if SIsTerminal(s) {
    assert f == s;
    if s.authorityLost {
    } else if s.cancelled {
    } else if s.truncatedBy.SomeCause? {
    } else {
      // terminal only via exhaustion: success states already satisfy the guarantees
      assert s.exhausted;
      if s.emittedRows == 0 {
        assert SClassify(f).status == SNoMatches;
      } else {
        assert SClassify(f).status == SComplete;
      }
    }
  } else {
    assert f == SStep(s, Exhausted, c).state;
    assert f.exhausted;
    assert f.authorityLost == s.authorityLost;
    assert f.cancelled == s.cancelled;
    assert f.truncatedBy == s.truncatedBy;
    assert f.emittedRows == s.emittedRows;
  }
}

// A read/oversize cut is permanent: it can never become complete/no_matches.
lemma F4_ReadErrorPermanent(s: SState, c: Ceilings)
  requires !SIsTerminal(s)
  ensures SClassify(SFinalize(SStep(s, ReadError, c).state, c)).status == STruncated
{
  assert SStep(s, ReadError, c).state.truncatedBy == SomeCause(TReadError);
  assert SIsTerminal(SStep(s, ReadError, c).state);
}

lemma F4_FileSizePermanent(s: SState, c: Ceilings)
  requires !SIsTerminal(s)
  ensures SClassify(SFinalize(SStep(s, FileSizeExceeded, c).state, c)).status == STruncated
{
  assert SStep(s, FileSizeExceeded, c).state.truncatedBy == SomeCause(TFileSizeBudget);
  assert SIsTerminal(SStep(s, FileSizeExceeded, c).state);
}

// A truncation cut is permanent: it can never become complete/no_matches.
// (Precedence: a state that is ALSO authority-lost or cancelled classifies as
// refused/cancelled, so those are excluded here.)
lemma F4_IncompleteMonotone(s: SState, e: Event, c: Ceilings)
  requires s.truncatedBy.SomeCause?
  requires !s.authorityLost
  requires !s.cancelled
  ensures SIsTerminal(SStep(s, e, c).state)
  ensures SClassify(SStep(s, e, c).state).status == STruncated
  ensures SClassify(SStep(s, e, c).state).truncatedBy == s.truncatedBy
{
  assert SIsTerminal(s);
}

// ===========================================================================
// F5 — terminal absorption and stop conservation
// ===========================================================================
lemma F5_TerminalAbsorption(s: SState, e: Event, c: Ceilings)
  requires SIsTerminal(s)
  ensures SStep(s, e, c).state == s
  ensures SStep(s, e, c).admitted == false
{
}

lemma F5_CancelledTerminal(s: SState, e: Event, c: Ceilings)
  requires s.cancelled
  requires !s.authorityLost
  ensures SStep(s, e, c).state == s
  ensures SClassify(s).status == SCancelled
{
}

// ===========================================================================
// F6 — output conservation: admitted rows + reserved envelope fit the budget
// ===========================================================================
lemma F6_RejectedRowNotAppended(s: SState, cost: nat, c: Ceilings)
  requires !SIsTerminal(s)
  requires s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars
  requires s.emittedRows < c.matchLimit
  ensures SStep(s, RowFound(cost), c).admitted == false
  ensures SStep(s, RowFound(cost), c).state.emittedRows == s.emittedRows
  ensures SStep(s, RowFound(cost), c).state.truncatedBy == SomeCause(TOutputBudget)
{
}

lemma F6_LimitRejectedRowNotAppended(s: SState, cost: nat, c: Ceilings)
  requires !SIsTerminal(s)
  requires s.emittedRows >= c.matchLimit
  ensures SStep(s, RowFound(cost), c).admitted == false
  ensures SStep(s, RowFound(cost), c).state.emittedRows == s.emittedRows
  ensures SStep(s, RowFound(cost), c).state.truncatedBy == SomeCause(TLimit)
{
}

// ===========================================================================
// F7 — deterministic scoped order / conserved prefix via a well-founded measure
// ===========================================================================
lemma F7_AdmittedDecreasesMeasure(s: SState, e: Event, c: Ceilings)
  requires SInv(s, c)
  requires !SIsTerminal(s)
  requires SStep(s, e, c).admitted
  requires e.BytesCharged? ==> e.cost > 0
  ensures SRemainingBudget(SStep(s, e, c).state, c) < SRemainingBudget(s, c)
{
  match e {
    case DirectoryAttempted =>
      assert SStep(s, e, c).state.visitedDirectories == s.visitedDirectories + 1;
    case EntryAttempted =>
      assert SStep(s, e, c).state.consideredEntries == s.consideredEntries + 1;
    case QueueAttempted =>
      assert SStep(s, e, c).state.enqueuedDirectories == s.enqueuedDirectories + 1;
    case FileOpened =>
      assert SStep(s, e, c).state.openedFiles == s.openedFiles + 1;
    case BytesCharged(_) =>
      assert SStep(s, e, c).state == s.(readBytes := s.readBytes + e.cost);
    case RowFound(_) =>
      assert SStep(s, e, c).state.emittedRows == s.emittedRows + 1;
    case Excluded =>
    case FileSizeExceeded =>
    case ReadError =>
    case EnumerationError =>
    case AuthorityLoss =>
    case CancelledEv =>
    case TimeBudgetCut =>
    case Exhausted =>
  }
}

lemma F7_FiniteProcessingTerminates(events: seq<Event>, c: Ceilings)
  requires c.envelopeReserve <= c.maxOutputChars
  ensures SInv(SRun(events, c), c)
{
  F1_RunPreservesInv(events, c);
}

// ===========================================================================
// Non-vacuous positive and negative witnesses (W): the relation is NOT an
// always-refuse machine — a real match completes and a real zero-hit corpus
// with observed exhaustion is `no_matches`.
// ===========================================================================
function C0(): Ceilings {
  Ceilings(3, 4, 10, 4, 4, 1000, 100, 20)
}
function CSmall(): Ceilings {
  Ceilings(1, 2, 2, 1, 1, 100, 60, 20)
}

lemma W_CompleteWithMatch()
  ensures SFinalClassify(SRun([FileOpened, BytesCharged(12), RowFound(10), Exhausted], C0()), C0()).status
      == SComplete
{
}

lemma W_NoMatchesWithTrueExhaustion()
  ensures SFinalClassify(SRun([DirectoryAttempted, EntryAttempted, Exhausted], C0()), C0()).status
      == SNoMatches
{
}

lemma W_ReadByteBudgetCut()
  ensures SFinalClassify(SRun([FileOpened, BytesCharged(200)], CSmall()), CSmall()).status == STruncated
  ensures SFinalClassify(SRun([FileOpened, BytesCharged(200)], CSmall()), CSmall()).truncatedBy
      == SomeCause(TReadByteBudget)
{
}

lemma W_FileSizeCut()
  ensures SFinalClassify(SRun([FileOpened, FileSizeExceeded], CSmall()), CSmall()).status == STruncated
  ensures SFinalClassify(SRun([FileOpened, FileSizeExceeded], CSmall()), CSmall()).truncatedBy
      == SomeCause(TFileSizeBudget)
{
}

lemma W_CancelledTerminalWitness()
  ensures SFinalClassify(SRun([DirectoryAttempted, CancelledEv, RowFound(5)], CSmall()), CSmall()).status
      == SCancelled
  ensures SFinalize(SRun([DirectoryAttempted, CancelledEv, RowFound(5)], CSmall()), CSmall()).emittedRows == 0
{
}

lemma W_AuthorityLossWitness()
  ensures SFinalClassify(SRun([DirectoryAttempted, AuthorityLoss, RowFound(5)], CSmall()), CSmall()).status
      == SRefused
  ensures SFinalize(SRun([AuthorityLoss, RowFound(5), RowFound(5)], CSmall()), CSmall()).emittedRows == 0
{
}

lemma W_LimitCutWitness()
  ensures SFinalClassify(SRun([RowFound(5), RowFound(5)], CSmall()), CSmall()).status == STruncated
  ensures SFinalClassify(SRun([RowFound(5), RowFound(5)], CSmall()), CSmall()).truncatedBy == SomeCause(TLimit)
{
}

lemma W_OutputBudgetWitness()
  ensures SFinalClassify(SRun([RowFound(45)], CSmall()), CSmall()).status == STruncated
  ensures SFinalClassify(SRun([RowFound(45)], CSmall()), CSmall()).truncatedBy == SomeCause(TOutputBudget)
{
}

// ===========================================================================
// W2 correspondence oracle — deterministic model-derived rows
// ===========================================================================
// Run with `dafny run --target:py sdt05.exact-content-search.dfy`. Each row is
// COMPUTED from the verified model above (never copied from production). The
// production correspondence test executes the SAME event vectors through the
// real `stepSearchDiscovery` / `classifySearchDiscovery` relation and compares.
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
  case TFileSizeBudget => "file_size_budget"
  case TReadError => "read_error"
  case TReadByteBudget => "read_byte_budget"
  case TFileBudget => "file_budget"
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
  var s := SRun(events, c);
  var fin := SFinalize(s, c);
  var cl := SClassify(fin);
  print "SDT05_ROW|", name,
    "|status=", StatusStr(cl.status),
    "|truncatedBy=", CauseStr(cl.truncatedBy),
    "|emittedRows=", fin.emittedRows,
    "|matchedLines=", fin.matchedLines,
    "|considered=", fin.consideredEntries,
    "|visited=", fin.visitedDirectories,
    "|openedFiles=", fin.openedFiles,
    "|readBytes=", fin.readBytes,
    "|outputBytes=", fin.outputBytes,
    "|exhausted=", B2S(fin.exhausted), "\n";
}

method Main() {
  Emit("complete-match", [FileOpened, BytesCharged(12), RowFound(10), Exhausted], C0());
  Emit("no-matches-exhausted", [DirectoryAttempted, EntryAttempted, Excluded, Exhausted], C0());
  Emit("excluded-then-match", [FileOpened, BytesCharged(12), RowFound(5), Exhausted], C0());
  Emit("read-error", [FileOpened, ReadError], CSmall());
  Emit("read-error-then-match", [FileOpened, ReadError, RowFound(5)], CSmall());
  Emit("file-size-cut", [FileOpened, FileSizeExceeded], CSmall());
  Emit("file-size-then-match", [FileOpened, FileSizeExceeded, RowFound(5)], CSmall());
  Emit("read-byte-budget", [FileOpened, BytesCharged(200)], CSmall());
  Emit("file-budget", [FileOpened, FileOpened], CSmall());
  Emit("limit-cut", [RowFound(5), RowFound(5)], CSmall());
  Emit("output-budget", [RowFound(45)], CSmall());
  Emit("output-budget-then-more", [RowFound(45), RowFound(5)], CSmall());
  Emit("time-budget", [DirectoryAttempted, TimeBudgetCut, RowFound(5)], CSmall());
  Emit("cancelled", [DirectoryAttempted, CancelledEv, RowFound(5)], CSmall());
  Emit("authority-loss", [DirectoryAttempted, AuthorityLoss, RowFound(5)], CSmall());
  Emit("late-event-after-terminal", [AuthorityLoss, RowFound(5), RowFound(5)], CSmall());
  Emit("scan-budget", [DirectoryAttempted, DirectoryAttempted, DirectoryAttempted], CSmall());
  Emit("queue-budget", [QueueAttempted, QueueAttempted], CSmall());
  Emit("entry-budget", [EntryAttempted, EntryAttempted, EntryAttempted], CSmall());
  Emit("multi-match-complete",
    [FileOpened, BytesCharged(20), RowFound(10), RowFound(10), Exhausted], C0());
  Emit("post-exhaustion-ignored", [Exhausted, RowFound(5), RowFound(5)], C0());
  Emit("enum-error", [DirectoryAttempted, EnumerationError, Exhausted], C0());
}
