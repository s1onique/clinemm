// ACT-CLINEMM-SDT-03-BOUNDED-STRUCTURED-TOOL-COMPOSITION-AND-FORMAL-QUALIFICATION-01
//
// Executable formal model of the ONE bounded, typed, read-only composition
//   discovery -> exact search restricted to admitted candidates -> selected range read
//
// MIRRORS THE PRODUCTION DECISION RELATION
//   apps/vscode/src/sdk/workspace-read-composition-decision.ts
// (the same events, counters, ceilings, terminal precedence and classification).
//
// Environment premises (NOT proved here; established independently):
//   E1 filesystem/read semantics and receiving-event observation (W2 F1/F2);
//   E2 actual host authority at the receiving boundary (W2 F3);
//   E3 the UTF-8 serializer and its byte accounting (W2 F4-d, ENVELOPE premise);
//   E4 host cancellation propagation and the monotonic clock (W2 F5);
//   E5 native per-operation subordinate limits stay enforced (W2 F4);
//   E6 actual invocation counts are MEASURED separately (W2) — `dispatches`
//      here is the LOGICAL receiving-dispatch counter, never an OS I/O count.

datatype Cause =
  candidate_limit | match_limit | selection_limit | span_limit | span_budget |
  dispatch_budget | time_budget | output_budget | range_read_error | incomplete

datatype Trunc = NoTrunc | Trunc(cause: Cause)

datatype Status = complete | partial | no_matches | unsupported_input | refused | cancelled

datatype Ceilings = Ceilings(
  maxCandidates: nat, maxMatches: nat, maxSelections: nat,
  maxSpanLinesPerRange: nat, maxTotalSpanLines: nat,
  maxDispatches: nat, maxOutputChars: nat, envelopeReserve: nat)

datatype State = State(
  dispatches: nat, candidates: nat, matches: nat, admittedRanges: nat,
  spanLines: nat, outputBytes: nat, selectRequested: nat,
  truncatedBy: Trunc, authorityLost: bool, cancelled: bool,
  published: bool, partialCoverage: bool)

datatype Event =
  | DispatchAttempted
  | CandidateAdmitted(cost: nat)
  | MatchAdmitted(cost: nat)
  | RangeAdmitted(ordinal: nat, span: nat, cost: nat)
  | DependencyInvalid
  | SelectionOrderInvalid
  | SelectionLimitExceeded
  | SpanLimitExceeded
  | RangeReadError
  | PrerequisitePartial
  // ACT-CLINEMM-SDT-03-C1 (B): an admitted range was CLIPPED — a returned line
  // was character-clipped, or the actually returned extent was shorter than
  // the requested window (EOF), or no actual selected window existed.
  // Mirrors `{ kind: "range_clipped" }` in
  // workspace-read-composition-decision.ts. NOT terminal, sets partialCoverage.
  | RangeClipped
  | AuthorityLoss
  | EvCancelled
  | TimeBudgetCut
  | EvPublished

datatype Outcome = Outcome(state: State, admitted: bool, cause: Trunc)

function Initial(): State {
  State(0, 0, 0, 0, 0, 0, 0, NoTrunc, false, false, false, false)
}

predicate IsTerminal(s: State) {
  s.authorityLost || s.cancelled || s.truncatedBy.Trunc? || s.published
}

predicate Valid(s: State, c: Ceilings) {
  s.dispatches <= c.maxDispatches &&
  s.candidates <= c.maxCandidates &&
  s.matches <= c.maxMatches &&
  s.admittedRanges <= c.maxSelections &&
  s.spanLines <= c.maxTotalSpanLines &&
  c.envelopeReserve <= c.maxOutputChars &&
  s.outputBytes + c.envelopeReserve <= c.maxOutputChars
}

// The frozen dependency rule: a range may only be admitted for an ordinal that
// names an ALREADY ADMITTED match row.
predicate DependencyEligible(s: State, ordinal: nat) { ordinal < s.matches }


// THE SINGLE PURE TRANSITION FUNCTION (mirrors stepComposition).
function Step(s: State, e: Event, c: Ceilings): Outcome {
  if IsTerminal(s) then Outcome(s, false, NoTrunc) else
  match e
  case DispatchAttempted =>
    if s.dispatches >= c.maxDispatches
    then Outcome(s.(truncatedBy := Trunc(dispatch_budget)), false, Trunc(dispatch_budget))
    else Outcome(s.(dispatches := s.dispatches + 1), true, NoTrunc)
  case CandidateAdmitted(cost) =>
    if s.candidates >= c.maxCandidates
    then Outcome(s.(truncatedBy := Trunc(candidate_limit)), false, Trunc(candidate_limit))
    else if s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars
    then Outcome(s.(truncatedBy := Trunc(output_budget)), false, Trunc(output_budget))
    else Outcome(s.(candidates := s.candidates + 1, outputBytes := s.outputBytes + cost), true, NoTrunc)
  case MatchAdmitted(cost) =>
    if s.matches >= c.maxMatches
    then Outcome(s.(truncatedBy := Trunc(match_limit)), false, Trunc(match_limit))
    else if s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars
    then Outcome(s.(truncatedBy := Trunc(output_budget)), false, Trunc(output_budget))
    else Outcome(s.(matches := s.matches + 1, outputBytes := s.outputBytes + cost), true, NoTrunc)
  case RangeAdmitted(ordinal, span, cost) =>
    // P1: NO dependent receiving transition without eligible prior data.
    if !DependencyEligible(s, ordinal)
    then Outcome(s.(truncatedBy := Trunc(incomplete)), false, Trunc(incomplete))
    else if s.admittedRanges >= c.maxSelections
    then Outcome(s.(truncatedBy := Trunc(selection_limit)), false, Trunc(selection_limit))
    else if span > c.maxSpanLinesPerRange
    then Outcome(s.(truncatedBy := Trunc(span_limit)), false, Trunc(span_limit))
    else if s.spanLines + span > c.maxTotalSpanLines
    then Outcome(s.(truncatedBy := Trunc(span_budget)), false, Trunc(span_budget))
    else if s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars
    then Outcome(s.(truncatedBy := Trunc(output_budget)), false, Trunc(output_budget))
    else Outcome(s.(admittedRanges := s.admittedRanges + 1,
                    spanLines := s.spanLines + span,
                    outputBytes := s.outputBytes + cost), true, NoTrunc)
  case DependencyInvalid => Outcome(s.(truncatedBy := Trunc(incomplete)), false, Trunc(incomplete))
  case SelectionOrderInvalid => Outcome(s.(truncatedBy := Trunc(incomplete)), false, Trunc(incomplete))
  case SelectionLimitExceeded => Outcome(s.(truncatedBy := Trunc(selection_limit)), false, Trunc(selection_limit))
  case SpanLimitExceeded => Outcome(s.(truncatedBy := Trunc(span_limit)), false, Trunc(span_limit))
  case RangeReadError => Outcome(s.(truncatedBy := Trunc(range_read_error)), false, Trunc(range_read_error))
  // NOT terminal: bounded partial prerequisite coverage may continue, but the
  // aggregate outcome may then never be reported complete.
  case PrerequisitePartial => Outcome(s.(partialCoverage := true), false, NoTrunc)
  case RangeClipped => Outcome(s.(partialCoverage := true), false, NoTrunc)
  case AuthorityLoss => Outcome(s.(authorityLost := true), false, NoTrunc)
  case EvCancelled => Outcome(s.(cancelled := true), false, NoTrunc)
  case TimeBudgetCut => Outcome(s.(truncatedBy := Trunc(time_budget)), false, Trunc(time_budget))
  case EvPublished => Outcome(s.(published := true), false, NoTrunc)
}

// A run of events, in order (terminates on the sequence length).
function Run(s: State, es: seq<Event>, c: Ceilings): State
  decreases |es|
{
  if |es| == 0 then s
  else Run(Step(s, es[0], c).state, es[1..], c)
}

datatype Classification = Classification(status: Status, truncatedBy: Trunc)

// THE SINGLE PURE CLASSIFICATION (mirrors classifyComposition).
function Classify(s: State): Classification {
  if s.authorityLost then Classification(refused, NoTrunc)
  else if s.cancelled then Classification(cancelled, NoTrunc)
  else if s.truncatedBy.Trunc? then Classification(partial, s.truncatedBy)
  else if !s.published then Classification(partial, Trunc(incomplete))
  else if s.partialCoverage then Classification(partial, Trunc(incomplete))
  else if s.matches == 0 then Classification(no_matches, NoTrunc)
  else if s.admittedRanges < s.selectRequested then Classification(partial, Trunc(incomplete))
  else Classification(complete, NoTrunc)
}


// ===========================================================================
// PROOF OBLIGATIONS P1..P6
// ===========================================================================

// P1: the initial state is valid and admits nothing ineligible.
lemma Lemma_InitialValid(c: Ceilings)
  requires c.envelopeReserve <= c.maxOutputChars
  ensures Valid(Initial(), c)
  ensures !IsTerminal(Initial())
  ensures Initial().matches == 0
{
}

// P1: a dependent range transition is admitted ONLY for an eligible ordinal.
lemma Lemma_DependencyGuard(s: State, e: Event, c: Ceilings, ordinal: nat, span: nat, cost: nat)
  requires e == RangeAdmitted(ordinal, span, cost)
  requires Step(s, e, c).admitted
  ensures DependencyEligible(s, ordinal)
{
}

// P1/P3: the single step is MONOTONE in the charged dispatch counter and can
// never exceed the frozen dispatch ceiling.
lemma Lemma_StepDispatchBounded(s: State, e: Event, c: Ceilings)
  ensures Step(s, e, c).state.dispatches >= s.dispatches
  ensures s.dispatches <= c.maxDispatches ==> Step(s, e, c).state.dispatches <= c.maxDispatches
{
}

// P2: observed authority loss is ABSORBING — a later healthy observation can
// never revive the operation or admit another protected action.
lemma Lemma_AuthorityLossAbsorbing(s: State, e: Event, c: Ceilings)
  requires s.authorityLost
  ensures Step(s, e, c).state == s
  ensures !Step(s, e, c).admitted
  ensures Step(s, e, c).state.authorityLost
{
}

// P2/P5: a refused terminal state classifies with NO disclosure and can never
// be re-classified to success.
lemma Lemma_RefusedNeverComplete(s: State)
  requires s.authorityLost
  ensures Classify(s).status == refused
  ensures Classify(s).status != complete
{
}

// P4: terminal absorption for an ARBITRARY event sequence (no revival).
lemma Lemma_RunTerminalAbsorbing(s: State, es: seq<Event>, c: Ceilings)
  requires IsTerminal(s)
  ensures Run(s, es, c) == s
  decreases |es|
{
  if |es| != 0 {
    Lemma_RunTerminalAbsorbing(s, es[1..], c);
  }
}

// P3: the operation-wide dispatch budget is monotonically conserved over a run
// and is never reset per stage.
lemma Lemma_RunDispatchMonotone(s: State, es: seq<Event>, c: Ceilings)
  ensures Run(s, es, c).dispatches >= s.dispatches
  ensures s.dispatches <= c.maxDispatches ==> Run(s, es, c).dispatches <= c.maxDispatches
  decreases |es|
{
  if |es| != 0 {
    Lemma_StepDispatchBounded(s, es[0], c);
    Lemma_RunDispatchMonotone(Step(s, es[0], c).state, es[1..], c);
  }
}

// P5: COMPLETE is truthful — it requires an explicitly published state with no
// truncation, no partial prerequisite coverage, at least one match and every
// requested selection admitted.
lemma Lemma_CompleteTruthful(s: State)
  requires Classify(s).status == complete
  ensures s.published
  ensures !s.authorityLost && !s.cancelled
  ensures !s.truncatedBy.Trunc?
  ensures !s.partialCoverage
  ensures s.matches > 0
  ensures s.admittedRanges >= s.selectRequested
{
}

lemma Lemma_TruncatedNeverComplete(s: State, cause: Cause)
  requires s.truncatedBy == Trunc(cause)
  ensures Classify(s).status != complete
  ensures Classify(s).status != no_matches
{
}

// P5: a partial prerequisite coverage is never reported complete/no_matches.
lemma Lemma_PartialCoverageExplicit(s: State)
  requires s.partialCoverage
  requires !s.authorityLost && !s.cancelled && !s.truncatedBy.Trunc?
  ensures Classify(s).status == partial
{
}

// P4/P5: publication is a ONCE-ONLY terminal latch.
lemma Lemma_PublicationLatch(s: State, e: Event, c: Ceilings)
  requires s.published
  ensures Step(s, e, c).state == s
  ensures !Step(s, e, c).admitted
{
}
