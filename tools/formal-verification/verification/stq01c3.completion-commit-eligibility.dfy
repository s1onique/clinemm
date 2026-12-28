// ACT-CLINEMM-STQ-01-C3 — BOUNDED CHANGED-CONTRACT MODEL:
// completion-commit eligibility for an accepted controlled non-success
// terminal outcome, at the direct and the deferred completion-commit seam.
//
// QUALIFICATION-ONLY / DEVELOPMENT-ONLY. This file does NOT ship in the
// product and adds no production authority. It models exactly the decision the
// repaired receiving seam now makes:
//
//   dafny verify tools/formal-verification/verification/stq01c3.completion-commit-eligibility.dfy
//
// The specification below is INDEPENDENT: it states the required behaviour of
// the changed decision (what must hold), not the branch order of the TypeScript
// guard. The bounded domain is CLOSED and small on purpose — it must contain
// every fact the production seam actually reads, and nothing guessed.

// ---------------------------------------------------------------------------
// DOMAIN
// ---------------------------------------------------------------------------

/** The accepted terminal outcome class of ONE execution occurrence. */
datatype Outcome = AcceptedSuccess | AcceptedNonSuccess | Unestablished

/** Whether that accepted outcome belongs to the CURRENT occurrence. */
datatype Occurrence = CurrentOccurrence | ForeignOccurrence

/** What the incumbent completion predicates conclude for the occurrence. */
datatype Incumbent = IncumbentEligible | IncumbentHeld | IncumbentDenied

/** The two production commit seams the same predicate governs. */
datatype Site = DirectSite | DeferredSite

/** What the seam may do. */
datatype Decision = CommitSuccess | WithholdResumable | HoldDeferred | DenyUnqualified

/** A retained deferred-completion marker, by occurrence identity. */
datatype Marker = MarkerAbsent | MarkerForThisOccurrence | MarkerForAnotherOccurrence

/** What a deferred re-evaluation may do with a retained marker. */
datatype ReleaseDecision = ReleaseNoMarker | ReleaseWithhold | ReleaseCommit

/** The host facts a decision must leave alone. */
datatype HostState = HostState(
  reportRetained: bool,
  obligationOutstanding: bool,
  marker: Marker,
  lastDecision: Decision)

// ---------------------------------------------------------------------------
// SPECIFICATION (what must hold)
// ---------------------------------------------------------------------------

/**
 * The ONE fact that may withhold a commit: an accepted controlled NON-SUCCESS
 * outcome that belongs to the CURRENT occurrence.
 *
 * Absence/unknown (`Unestablished`) is deliberately NOT a proven abort, and a
 * FOREIGN occurrence is deliberately NOT this occurrence's outcome.
 */
function IsCurrentAcceptedNonSuccess(o: Outcome, occ: Occurrence): bool {
  o == AcceptedNonSuccess && occ == CurrentOccurrence
}

/**
 * The INCUMBENT prerequisites, unchanged by this repair: a genuinely eligible
 * success commits, a held success defers, a denied outcome is denied. The new
 * predicate adds no row to this table.
 */
function IncumbentDecision(i: Incumbent): Decision {
  match i
  case IncumbentEligible => CommitSuccess
  case IncumbentHeld => HoldDeferred
  case IncumbentDenied => DenyUnqualified
}

/**
 * THE CHANGED DECISION. It can only WITHHOLD: for the current occurrence's
 * accepted non-success it withholds and publishes the existing truthful
 * resumable phase; in every other case it hands the incumbent decision
 * through untouched (same for both seams).
 */
function Decide(o: Outcome, occ: Occurrence, i: Incumbent, s: Site): Decision {
  if IsCurrentAcceptedNonSuccess(o, occ) then WithholdResumable else IncumbentDecision(i)
}

/**
 * The marker transition of one step.
 *
 *  - a withheld occurrence leaves NO marker (nothing can later release);
 *  - an eligible commit consumes any marker;
 *  - a genuinely held outcome keeps/deposits a marker for THIS occurrence;
 *  - a denied outcome leaves the marker as it was.
 */
function NextMarker(m: Marker, o: Outcome, occ: Occurrence, i: Incumbent, s: Site): Marker {
  if IsCurrentAcceptedNonSuccess(o, occ) then MarkerAbsent
  else if i == IncumbentEligible then MarkerAbsent
  else if i == IncumbentHeld then MarkerForThisOccurrence
  else m
}

/**
 * One bounded, real step: the decision is produced and the marker advanced,
 * while the report and the independent owned-result obligation are carried
 * through UNCHANGED. The decision controls the commit and nothing else.
 */
function Step(st: HostState, o: Outcome, occ: Occurrence, i: Incumbent, s: Site): HostState {
  HostState(
    st.reportRetained,
    st.obligationOutstanding,
    NextMarker(st.marker, o, occ, i, s),
    Decide(o, occ, i, s))
}

/**
 * A deferred re-evaluation of a retained marker.
 *
 *  - no marker -> nothing to release;
 *  - a marker for ANOTHER occurrence -> the existing identity fences discard
 *    it: it neither releases nor vetoes this occurrence;
 *  - a marker for THIS occurrence -> withheld when this occurrence's accepted
 *    outcome is a controlled non-success; otherwise the genuine incumbent
 *    release stands.
 */
function Release(m: Marker, o: Outcome, occ: Occurrence): ReleaseDecision {
  match m
  case MarkerAbsent => ReleaseNoMarker
  case MarkerForAnotherOccurrence => ReleaseNoMarker
  case MarkerForThisOccurrence =>
    if IsCurrentAcceptedNonSuccess(o, occ) then ReleaseWithhold else ReleaseCommit
}

// ---------------------------------------------------------------------------
// PROOF OBLIGATIONS
// ---------------------------------------------------------------------------

/** 1. NON-SUCCESS CONSERVATION. */
lemma NonSuccessConservation(o: Outcome, occ: Occurrence, i: Incumbent, s: Site)
  requires IsCurrentAcceptedNonSuccess(o, occ)
  ensures Decide(o, occ, i, s) == WithholdResumable
  ensures Decide(o, occ, i, s) != CommitSuccess
{
}

/** 2. DEFERRED NON-RESURRECTION: the deferred seam withholds identically. */
lemma DeferredSiteCannotResurrect(o: Outcome, occ: Occurrence, i: Incumbent)
  requires IsCurrentAcceptedNonSuccess(o, occ)
  ensures Decide(o, occ, i, DeferredSite) != CommitSuccess
  ensures Decide(o, occ, i, DeferredSite) == Decide(o, occ, i, DirectSite)
{
}

/** 2b. A withheld occurrence deposits NOTHING that could later release. */
lemma WithheldOccurrenceLeavesNoMarker(m: Marker, o: Outcome, occ: Occurrence, i: Incumbent,
  s: Site)
  requires IsCurrentAcceptedNonSuccess(o, occ)
  ensures NextMarker(m, o, occ, i, s) == MarkerAbsent
{
}

/** 2c. A retained marker cannot release a withheld occurrence as a success. */
lemma RetainedMarkerCannotReleaseNonSuccess(m: Marker, o: Outcome, occ: Occurrence)
  requires IsCurrentAcceptedNonSuccess(o, occ)
  ensures Release(m, o, occ) != ReleaseCommit
{
}

/** 2d. An existing identity fence: another occurrence's marker is inert. */
lemma ForeignMarkerIsInert(o: Outcome, occ: Occurrence)
  ensures Release(MarkerForAnotherOccurrence, o, occ) == ReleaseNoMarker
{
}

/** 3. POSITIVE CONSERVATION / NO NEW GRANT (incumbent decision unchanged). */
lemma PositiveConservation(o: Outcome, occ: Occurrence, i: Incumbent, s: Site)
  requires !IsCurrentAcceptedNonSuccess(o, occ)
  ensures Decide(o, occ, i, s) == IncumbentDecision(i)
  ensures i == IncumbentEligible ==> Decide(o, occ, i, s) == CommitSuccess
  ensures i == IncumbentHeld ==> Decide(o, occ, i, s) == HoldDeferred
  ensures i == IncumbentDenied ==> Decide(o, occ, i, s) == DenyUnqualified
{
}

/** 3b. A genuine release is conserved when the outcome is not a non-success. */
lemma GenuineReleaseConserved(o: Outcome, occ: Occurrence)
  requires !IsCurrentAcceptedNonSuccess(o, occ)
  ensures Release(MarkerForThisOccurrence, o, occ) == ReleaseCommit
{
}

/** 3c. A FOREIGN occurrence neither vetoes nor grants this occurrence. */
lemma ForeignOccurrenceCannotVetoOrGrant(o: Outcome, i: Incumbent, s: Site)
  ensures Decide(o, ForeignOccurrence, i, s) == IncumbentDecision(i)
{
}

/** 3d. An unestablished accepted outcome is neither a veto nor an authority. */
lemma UnknownOutcomeIsNeitherVetoNorAuthority(i: Incumbent, occ: Occurrence, s: Site)
  ensures Decide(Unestablished, occ, i, s) == IncumbentDecision(i)
  ensures Decide(Unestablished, occ, i, s) == CommitSuccess ==> i == IncumbentEligible
{
}

/** 4. REPORT / OBLIGATION SEPARATION: withholding erases and clears nothing. */
lemma WithholdingErasesNoReportAndClearsNoObligation(m: Marker, d: Decision,
  o: Outcome, occ: Occurrence, i: Incumbent, s: Site)
  requires IsCurrentAcceptedNonSuccess(o, occ)
  ensures Step(HostState(true, true, m, d), o, occ, i, s).reportRetained
  ensures Step(HostState(true, true, m, d), o, occ, i, s).obligationOutstanding
  ensures Step(HostState(true, true, m, d), o, occ, i, s).lastDecision == WithholdResumable
{
}

/** 4b. Every step carries the report and the obligation through unchanged. */
lemma StepConservesReportAndObligation(st: HostState, o: Outcome, occ: Occurrence,
  i: Incumbent, s: Site)
  ensures Step(st, o, occ, i, s).reportRetained == st.reportRetained
  ensures Step(st, o, occ, i, s).obligationOutstanding == st.obligationOutstanding
{
}

/** 5. BOUNDED EXACT DECISION CLOSURE (sufficient AND necessary). */
lemma DecisionClosure(o: Outcome, occ: Occurrence, i: Incumbent, s: Site)
  ensures (Decide(o, occ, i, s) == WithholdResumable) <==> IsCurrentAcceptedNonSuccess(o, occ)
  ensures (Release(MarkerForThisOccurrence, o, occ) == ReleaseWithhold) <==>
    IsCurrentAcceptedNonSuccess(o, occ)
{
}
