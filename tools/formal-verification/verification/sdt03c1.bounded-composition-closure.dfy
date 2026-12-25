// ACT-CLINEMM-SDT-03-C1-CONTINUATION-01-FORMAL-AND-EXECUTABLE-QUALIFICATION-CLOSURE
//
// Successor PROOF-ONLY closure over the FROZEN production seams:
//   apps/vscode/src/sdk/workspace-read-composition.ts           (the CALLER)
//   apps/vscode/src/sdk/workspace-read-composition-decision.ts  (pure relation)
//   apps/vscode/src/sdk/repository-inspection-tool.ts           (final publication)
//
// The historical model `sdt03.bounded-composition.dfy` is INCLUDED UNCHANGED.
// This file adds, WITHOUT touching any production source:
//   * the COMPOSED caller + relation premise: ordered admissibility, ordinal
//     eligibility BEFORE the dependent receiving dispatch, observable match
//     continuity and clip/extent truthfulness (`CallerSelect` / `RunSelect`);
//   * the A final-publication relation `Publish` (refusal + payload suppression);
//   * the P1..P6 obligations incl. INDUCTIVE preservation over reachable states.
//
// BOUNDARY — what is PROVED here, and what is PASSED from observations:
//
//   PROVED (over reachable abstract states of the composed relation):
//     P1  ordinal eligibility of the caller BEFORE the dependent receiving
//         dispatch; deterministic strict-ascending order; charge-before-admit;
//     P3  inductive monotone conservation of EVERY operation-wide counter /
//         budget invariant (`Valid`), and conservative charging of the
//         REQUESTED span (no refund on clip/short extent);
//     P4  terminal absorption (incl. the once-only publication latch) of the
//         composed step;
//     P5  (A) refusal/suppression: an unauthorized final publication publishes a
//         typed refusal with ZERO disclosed rows;
//         (B) a clipped/short range is never reported complete;
//         (C) an observably contradicted match is never a successful dependent
//             range and never complete;
//     P6  a fresh operation is a pure `Initial()` state (no inherited counters).
//
//   PASSED FROM CURRENT-WORLD OBSERVATIONS (environment premises E1..E6,
//   established independently by the executable correspondence + production
//   weld witnesses, NOT by an axiom here):
//     E1  physical read semantics and the RETURNED extent (B actual extent /
//         clipping) — the caller reports the returned extent, not the request;
//     E2  the host authority answer at the receiving + final publication
//         boundary (`publicationAuthorized` -> `searchDisclosurePermitted`);
//     E3  the UTF-8 serializer and its byte accounting (`outputBytes`);
//     E4  host cancellation propagation and the monotonic clock;
//     E5  native per-operation subordinate limits stay enforced inside a stage;
//     E6  actual invocation counts are MEASURED separately — `dispatches` here
//         is the LOGICAL receiving-dispatch counter, never an OS I/O count.
//
//   The pure `range_admitted` event (`workspace-read-composition-decision.ts`)
//   carries `{ span, cost }` ONLY — it does NOT carry the ordinal and does NOT
//   enforce pre-read permission. Ordinal eligibility is enforced by the CALLER
//   before the dependent receiving dispatch; `CallerSelect` composes that
//   ordered caller decision with the frozen `Step` / `Classify` relation. No
//   runtime state machine or debug hook is added to production.
include "sdt03.bounded-composition.dfy"

// ===========================================================================
// 0. Shared environment premises (named; NOT axioms — established elsewhere)
// ===========================================================================
// E1 physical read semantics + RETURNED extent (B actual extent / clipping)
// E2 host authority answer at the receiving + final publication boundary
// E3 UTF-8 serializer byte accounting (outputBytes)
// E4 host cancellation propagation + monotonic clock
// E5 native per-operation subordinate limits stay enforced inside a stage
// E6 actual invocation counts are MEASURED separately (dispatches is LOGICAL)
//
// No `assume` / `axiom` / `verify false` is used anywhere in this file.

// ===========================================================================
// 1. Composed CALLER + pure relation (P1 / P3 / P5-B / P5-C / P4)
// ===========================================================================

/** Caller's running order state (-1 initially) — mirrors `previousOrdinal`. */
datatype CallerConfig = CallerConfig(previousOrdinal: int)

/** One selection's OBSERVED receiving facts (premises E1/E2).
 *  `span` is the REQUESTED span (charged conservatively); `returnedLines` is
 *  the ACTUAL RETURNED line extent (E1 observation). `extentShort` is the
 *  caller's observed verdict that the actual returned extent was shorter than
 *  the requested window (EOF / line clip). The requested span is NEVER treated
 *  as the returned extent. */
datatype CallerObservation = CallerObservation(
	ordinal: nat,
	span: nat,
	cost: nat,
	observableMatchHeld: bool,
	clipped: bool,
	extentShort: bool,
	returnedLines: nat)

/**
 * The composed caller transition for ONE selection, in the EXACT production
 * order of `stageThree()`:
 *   1 strict-ascending order gate -> selection_order_invalid
 *   2 ORDINAL ELIGIBILITY against the ADMITTED matches -> dependency_invalid
 *   3 dispatch charged (`dispatch_attempted`) BEFORE the dependent read
 *   4 observable match continuity from the SAME receiving bytes -> dependency_invalid
 *   5 range admission (`range_admitted` span/cost) -> clip/extent `range_clipped`
 *
 * `admitted` is TRUE only when the dependent range ADMISSION succeeded.
 */
function CallerSelectionStep(s: State, cfg: CallerConfig, obs: CallerObservation, c: Ceilings): Outcome {
	if IsTerminal(s) then Outcome(s, false, NoTrunc)
	else if obs.ordinal as int <= cfg.previousOrdinal then Step(s, SelectionOrderInvalid, c)
	else if obs.ordinal >= s.matches then Step(s, DependencyInvalid, c)
	else
		var d: Outcome := Step(s, DispatchAttempted, c);
		if !d.admitted then d
		else if !obs.observableMatchHeld then Step(d.state, DependencyInvalid, c)
		else
			var a: Outcome := Step(d.state, RangeAdmitted(obs.ordinal, obs.span, obs.cost), c);
			if !a.admitted then a
			else if obs.clipped || obs.extentShort then Step(a.state, RangeClipped, c)
			else a
}

/** A run of composed caller selections over a sequence of observations. */
function CallerRun(s: State, obs: seq<CallerObservation>, previousOrdinal: int, c: Ceilings): State
	decreases |obs|
{
	if |obs| == 0 then s
	else
		var o := CallerSelectionStep(s, CallerConfig(previousOrdinal), obs[0], c);
		CallerRun(o.state, obs[1..], obs[0].ordinal as int, c)
}

/** P1: the caller CHECKS ordinal eligibility BEFORE charging a dispatch. */
predicate CallerEligible(s: State, obs: CallerObservation) { obs.ordinal < s.matches }

/** P1 (composed): a dispatch is charged ONLY when the ordinal was ELIGIBLE. */
lemma Lemma_CallerDispatchRequiresEligibility(s: State, cfg: CallerConfig, obs: CallerObservation, c: Ceilings)
	ensures CallerSelectionStep(s, cfg, obs, c).state.dispatches > s.dispatches ==> CallerEligible(s, obs)
{
}

/** P1 (composed): an INELIGIBLE ordinal admits NO dependent range. */
lemma Lemma_CallerIneligibleNoRange(s: State, cfg: CallerConfig, obs: CallerObservation, c: Ceilings)
	requires !CallerEligible(s, obs)
	ensures CallerSelectionStep(s, cfg, obs, c).state.admittedRanges == s.admittedRanges
{
}

/** P5-C: an observably CONTRADICTED match yields NO successful dependent range. */
lemma Lemma_CallerMismatchNoRange(s: State, cfg: CallerConfig, obs: CallerObservation, c: Ceilings)
	requires !obs.observableMatchHeld
	ensures CallerSelectionStep(s, cfg, obs, c).state.admittedRanges == s.admittedRanges
{
}

/** P5-C: an observably CONTRADICTED match NEVER classifies as complete. */
lemma Lemma_CallerMismatchNeverComplete(s: State, cfg: CallerConfig, obs: CallerObservation, c: Ceilings)
	requires !IsTerminal(s)
	requires !obs.observableMatchHeld
	ensures Classify(CallerSelectionStep(s, cfg, obs, c).state).status != complete
{
}

/**
 * PROOF-ONLY projection `RangeRetained`: the retained-range ADMISSION premise,
 * evaluated at the `range_admitted` admission boundary BEFORE the clip
 * observation. It distinguishes the RETENTION of an admitted range from the
 * returned Outcome's FINAL EVENT ACKNOWLEDGEMENT (`admitted`). `range_clipped`
 * is a non-terminal coverage event: it records `partialCoverage` and returns
 * `admitted=false`, but the range was ALREADY retained and its requested span
 * charged. The historical lemma required the FINAL event's `admitted`, which is
 * contradictory on the clipping branch (hence vacuous); this predicate names
 * the reachable premise instead.
 */
predicate RangeRetained(s: State, cfg: CallerConfig, obs: CallerObservation, c: Ceilings) {
	!IsTerminal(s) &&
	obs.ordinal as int > cfg.previousOrdinal &&
	obs.ordinal < s.matches &&
	Step(s, DispatchAttempted, c).admitted &&
	obs.observableMatchHeld &&
	Step(Step(s, DispatchAttempted, c).state, RangeAdmitted(obs.ordinal, obs.span, obs.cost), c).admitted
}

/** E1: the caller reports the ACTUAL RETURNED extent, not the request. */
predicate ExtentObserved(obs: CallerObservation) {
	obs.extentShort ==> obs.returnedLines < obs.span
}

/**
 * P5-B (CORRECTED, non-vacuous): a CLIPPED / SHORT RETAINED range is never
 * reported complete (nor a false empty success). The premise is the REACHABLE
 * retained-range admission (`RangeRetained`), NOT the contradictory final-event
 * acknowledgement. Establishes: the original range admission is conserved
 * (`admittedRanges + 1`), the requested span charge is retained, partial
 * coverage is recorded, and the classification is neither complete nor
 * no_matches.
 */
lemma Lemma_CallerClipRetainedNeverComplete(s: State, cfg: CallerConfig, obs: CallerObservation, c: Ceilings)
	requires RangeRetained(s, cfg, obs, c)
	requires obs.clipped || obs.extentShort
	ensures CallerSelectionStep(s, cfg, obs, c).state.admittedRanges == s.admittedRanges + 1
	ensures CallerSelectionStep(s, cfg, obs, c).state.spanLines == s.spanLines + obs.span
	ensures CallerSelectionStep(s, cfg, obs, c).state.partialCoverage
	ensures Classify(CallerSelectionStep(s, cfg, obs, c).state).status != complete
	ensures Classify(CallerSelectionStep(s, cfg, obs, c).state).status != no_matches
{
}

/**
 * P3/P5-B (E1 extent relation): the charged span is the REQUESTED span even
 * when the ACTUAL returned extent is short; the returned extent is NOT
 * substituted for the charged span, and a short return still records partial
 * coverage.
 */
lemma Lemma_RequestedSpanChargedNotReturnedExtent(s: State, cfg: CallerConfig, obs: CallerObservation, c: Ceilings)
	requires RangeRetained(s, cfg, obs, c)
	requires obs.extentShort
	requires ExtentObserved(obs)
	ensures obs.returnedLines < obs.span
	ensures CallerSelectionStep(s, cfg, obs, c).state.spanLines == s.spanLines + obs.span
	ensures CallerSelectionStep(s, cfg, obs, c).state.partialCoverage
{
}

/** P4: terminal absorption of the composed step. */
lemma Lemma_CallerTerminalAbsorbing(s: State, cfg: CallerConfig, obs: CallerObservation, c: Ceilings)
	requires IsTerminal(s)
	ensures CallerSelectionStep(s, cfg, obs, c).state == s
	ensures !CallerSelectionStep(s, cfg, obs, c).admitted
{
}

// ===========================================================================
// 2. Inductive conservation of EVERY operation-wide invariant (P3)
// ===========================================================================

/** P3: the frozen single step PRESERVES `Valid` (no reset, no overspend). */
lemma Lemma_StepPreservesValid(s: State, e: Event, c: Ceilings)
	requires Valid(s, c)
	ensures Valid(Step(s, e, c).state, c)
{
}

/** P3: an arbitrary event RUN inductively preserves `Valid`. */
lemma Lemma_RunPreservesValid(s: State, es: seq<Event>, c: Ceilings)
	requires Valid(s, c)
	ensures Valid(Run(s, es, c), c)
	decreases |es|
{
	if |es| != 0 {
		Lemma_StepPreservesValid(s, es[0], c);
		Lemma_RunPreservesValid(Step(s, es[0], c).state, es[1..], c);
	}
}

/** P3: the composed caller step preserves `Valid`. */
lemma Lemma_CallerStepPreservesValid(s: State, cfg: CallerConfig, obs: CallerObservation, c: Ceilings)
	requires Valid(s, c)
	ensures Valid(CallerSelectionStep(s, cfg, obs, c).state, c)
{
	var d0 := CallerSelectionStep(s, cfg, obs, c);
	if IsTerminal(s) {
	} else if obs.ordinal as int <= cfg.previousOrdinal {
		Lemma_StepPreservesValid(s, SelectionOrderInvalid, c);
	} else if obs.ordinal >= s.matches {
		Lemma_StepPreservesValid(s, DependencyInvalid, c);
	} else {
		var d := Step(s, DispatchAttempted, c);
		Lemma_StepPreservesValid(s, DispatchAttempted, c);
		if d.admitted {
			if !obs.observableMatchHeld {
				Lemma_StepPreservesValid(d.state, DependencyInvalid, c);
			} else {
				var a := Step(d.state, RangeAdmitted(obs.ordinal, obs.span, obs.cost), c);
				Lemma_StepPreservesValid(d.state, RangeAdmitted(obs.ordinal, obs.span, obs.cost), c);
				if a.admitted {
					if obs.clipped || obs.extentShort {
						Lemma_StepPreservesValid(a.state, RangeClipped, c);
					}
				}
			}
		}
	}
}

/** P3: the composed caller RUN inductively preserves `Valid`. */
lemma Lemma_CallerRunPreservesValid(s: State, obs: seq<CallerObservation>, previousOrdinal: int, c: Ceilings)
	requires Valid(s, c)
	ensures Valid(CallerRun(s, obs, previousOrdinal, c), c)
	decreases |obs|
{
	if |obs| != 0 {
		Lemma_CallerStepPreservesValid(s, CallerConfig(previousOrdinal), obs[0], c);
		var s1 := CallerSelectionStep(s, CallerConfig(previousOrdinal), obs[0], c).state;
		Lemma_CallerRunPreservesValid(s1, obs[1..], obs[0].ordinal as int, c);
	}
}

/** P3: the REQUESTED span is charged conservatively (a clip does not refund). */
lemma Lemma_ChargedRequestedSpanConservative(s: State, cfg: CallerConfig, obs: CallerObservation, c: Ceilings)
	requires CallerSelectionStep(s, cfg, obs, c).admitted
	ensures CallerSelectionStep(s, cfg, obs, c).state.spanLines == s.spanLines + obs.span
{
}

// ===========================================================================
// 3. Final publication authority + protected-payload suppression (P2 / P5-A)
// ===========================================================================

/** The outcome of the ONE final publication boundary check. */
datatype Publication = Publication(status: Status, disclosed: nat)

/**
 * Mirrors `repository-inspection-tool.ts`: the final publication check runs
 * `publicationAuthorized` (`-> searchDisclosurePermitted`) over the
 * deduplicated UNION of retained candidate / match / range paths and the
 * root/subtree. `authorized` is the host answer (premise E2). On denial it
 * publishes a TYPED REFUSAL disclosing ZERO rows.
 */
function FinalPublish(s: State, authorized: bool, retainedRows: nat): Publication {
	if !authorized then Publication(refused, 0)
	else if s.authorityLost then Publication(refused, 0)
	else Publication(Classify(s).status, retainedRows)
}

/** P5-A: a denied retained path publishes NO protected payload. */
lemma Lemma_PublicationDeniedDisclosesNothing(s: State, retainedRows: nat)
	ensures FinalPublish(s, false, retainedRows).status == refused
	ensures FinalPublish(s, false, retainedRows).disclosed == 0
	ensures FinalPublish(s, false, retainedRows).status != complete
{
}

/** P5-A: an observed authority loss before publication discloses nothing. */
lemma Lemma_PublicationLossDisclosesNothing(s: State, retainedRows: nat)
	requires s.authorityLost
	ensures FinalPublish(s, true, retainedRows).status == refused
	ensures FinalPublish(s, true, retainedRows).disclosed == 0
{
}

// ===========================================================================
// 4. Noninterference / fresh-operation isolation (P6)
// ===========================================================================

/** P6: a fresh operation starts from a zeroed, isolated state. */
lemma Lemma_FreshOperationZeroed()
	ensures Initial().dispatches == 0
	ensures Initial().candidates == 0
	ensures Initial().matches == 0
	ensures Initial().admittedRanges == 0
	ensures Initial().spanLines == 0
	ensures Initial().outputBytes == 0
	ensures !IsTerminal(Initial())
{
}

/** P6: an independent request cannot inherit another operation's counters. */
lemma Lemma_IndependentRequestIsolated(es: seq<Event>, c: Ceilings)
	requires c.envelopeReserve <= c.maxOutputChars
	ensures Run(Initial(), es, c).dispatches <= c.maxDispatches
	ensures Run(Initial(), es, c).matches <= c.maxMatches
	ensures Run(Initial(), es, c).admittedRanges <= c.maxSelections
	ensures Run(Initial(), es, c).spanLines <= c.maxTotalSpanLines
{
	Lemma_InitialValid(c);
	Lemma_RunPreservesValid(Initial(), es, c);
}


// ===========================================================================
// 5. Non-vacuity: concrete REACHABLE clipped / short retained-range traces
// ===========================================================================
// `dafny verify` proves these methods; the assertions FAIL if the premises do
// NOT hold on the concrete reachable trace, so a successful verify of these
// methods demonstrates the clipping lemma is NOT vacuous. This is a proof of
// REACHABILITY + PREMISE ESTABLISHMENT, not a mere verify count.

/** A witness ceiling configuration for the non-vacuity traces. */
function WitnessCeilings(): Ceilings {
	Ceilings(50, 20, 8, 12, 48, 10, 100000, 1)
}

/** A REACHABLE `Run` trace from `Initial()`: one candidate, one admitted match,
 *  zero selections. */
function ReachedOneMatch(): State {
	Run(Initial(), [
		DispatchAttempted,
		CandidateAdmitted(1),
		DispatchAttempted,
		MatchAdmitted(1)
	], WitnessCeilings())
}

/** Non-vacuity (CLIPPED): ALL premises of the corrected clipping lemma are
 *  established on a concrete reachable trace, the lemma is applied, and the
 *  resulting properties are checked. */
method NonvacuityClippedRetained() {
	var c := WitnessCeilings();
	var s := ReachedOneMatch();
	var obs := CallerObservation(0, 1, 2, true, true, false, 1);
	var cfg := CallerConfig(-1);
	assert s.matches == 1;
	assert RangeRetained(s, cfg, obs, c);
	assert obs.clipped || obs.extentShort;
	Lemma_CallerClipRetainedNeverComplete(s, cfg, obs, c);
	var out := CallerSelectionStep(s, cfg, obs, c);
	assert out.state.admittedRanges == s.admittedRanges + 1;
	assert out.state.spanLines == s.spanLines + obs.span;
	assert out.state.partialCoverage;
	assert Classify(out.state).status != complete;
}

/** Non-vacuity (SHORT / extent-short): the actual returned extent (1) is
 *  shorter than the requested span (6); the requested span is still charged and
 *  partial coverage recorded. */
method NonvacuityExtentShortRetained() {
	var c := WitnessCeilings();
	var s := ReachedOneMatch();
	var obs := CallerObservation(0, 6, 2, true, false, true, 1);
	var cfg := CallerConfig(-1);
	assert obs.returnedLines < obs.span;
	assert ExtentObserved(obs);
	assert RangeRetained(s, cfg, obs, c);
	Lemma_RequestedSpanChargedNotReturnedExtent(s, cfg, obs, c);
	Lemma_CallerClipRetainedNeverComplete(s, cfg, obs, c);
	var out := CallerSelectionStep(s, cfg, obs, c);
	assert out.state.spanLines == s.spanLines + obs.span;
	assert out.state.partialCoverage;
}

/** Non-vacuity CONTROL (HEALTHY, unclipped): the same retained-range admission
 *  with NO clip records NO partial coverage and admits the range. */
method NonvacuityHealthyRetained() {
	var c := WitnessCeilings();
	var s := ReachedOneMatch();
	var obs := CallerObservation(0, 1, 2, true, false, false, 1);
	var cfg := CallerConfig(-1);
	assert RangeRetained(s, cfg, obs, c);
	assert !(obs.clipped || obs.extentShort);
	var out := CallerSelectionStep(s, cfg, obs, c);
	assert out.state.admittedRanges == s.admittedRanges + 1;
	assert out.state.spanLines == s.spanLines + obs.span;
	assert !out.state.partialCoverage;
}


