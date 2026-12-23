// ACT-CLINEMM-HAA-05-02-MYC-RECALL-PROVENANCE-AND-AUTHORITY-CONSERVATION-01
//
// BOUNDED MODEL of the MYC recall-provenance and authority-conservation
// contract on the real acquisition -> first-request route.
//
// WHAT IS MODELLED (and nothing more)
// -----------------------------------
// The exact occurrence/scope correlation and source-class distinction of a
// recalled background-data record; COMPLETE vs PARTIAL vs UNAVAILABLE
// provenance with incomplete evidence never promoted; the independence of
// AUTHORIZATION from a digest identity; the conservation of the operator
// instruction identity under a recall contribution; and the first-
// contribution cardinality plus the unchanged unavailable / no-prime path.
//
// WHAT IS NOT CLAIMED
// -------------------
// Nothing here claims cryptography, backend isolation, network containment,
// project membership of returned memories, or LLM obedience. A digest is an
// abstract equality token in this model: the model proves only that its
// PRESENCE never changes the authorization value. Production correspondence
// is established by EXECUTED comparison against the real seam
// (`apps/vscode/src/sdk/myc-recall-provenance.ts`), not by this file alone.
//
// No `assume`, no `axiom`, no `verify false` is used.

// ---------------------------------------------------------------------- //
// Closed vocabularies                                                      //
// ---------------------------------------------------------------------- //

/** The SOURCE CLASS of a contribution. Recalled data is NEVER an instruction. */
datatype SourceClass = RecalledBackgroundData | OperatorInstruction

/** The host-requested scope kind (the raw scope VALUE is never carried). */
datatype ScopeKind = WorkspaceScope | RepoScope | UnspecifiedScope

/** How complete the provenance observation is. */
datatype Availability = Complete | Partial | Unavailable

/** Whether the record describes the recall it is bound to. */
datatype Binding = Consistent | Inconsistent | Unestablished

/** The privacy-preserving requested-scope identity: kind + digest PRESENCE. */
datatype ScopeIdentity = Scope(kind: ScopeKind, hasDigest: bool)

/** The host-owned session occurrence (the identity of ONE recall). */
datatype Occurrence = Occurrence(sessionId: string, ts: int)

/** The bounded recall-provenance record. */
datatype Record = Record(
	sourceClass: SourceClass,
	authorizationNone: bool,
	occurrence: Occurrence,
	hasConsumedDigest: bool,
	scope: ScopeIdentity,
	availability: Availability,
	binding: Binding)

/** An operator instruction composition (the AG-04 carrier's subject). */
datatype InstructionComposition = InstructionComposition(compositionDigest: string, documentCount: int)

/** An OPTIONAL recorded provenance (self-contained: no standard-library import). */
datatype MaybeRecord = NoProvenance | Provides(r: Record)

/** A request observation: the instruction composition + an optional recall. */
datatype RequestObservation = RequestObservation(
	instruction: InstructionComposition,
	recall: MaybeRecord)

// ---------------------------------------------------------------------- //
// The production functions (mirrored)                                      //
// ---------------------------------------------------------------------- //

/** A scope is KNOWN only when its kind is specified AND a digest is carried. */
predicate ScopeKnown(s: ScopeIdentity) {
	s.kind != UnspecifiedScope && s.hasDigest
}

/** The DERIVED availability (production: buildMycRecallProvenance). */
function BuildAvailability(hasDigest: bool, scopeKnown: bool): Availability {
	if !hasDigest then Unavailable
	else if scopeKnown then Complete
	else Partial
}

/** The acquisition-time record (production: buildMycRecallProvenance). */
function BuildRecord(occurrence: Occurrence, hasDigest: bool, scope: ScopeIdentity): Record {
	Record(
		RecalledBackgroundData,
		true,
		occurrence,
		hasDigest,
		scope,
		BuildAvailability(hasDigest, ScopeKnown(scope)),
		// The acquisition observation is not yet bound to a contribution.
		Unestablished)
}

/** An honestly unavailable record (production: the missing-provenance path). */
function UnavailableRecord(occurrence: Occurrence, binding: Binding): Record {
	Record(RecalledBackgroundData, true, occurrence, false, Scope(UnspecifiedScope, false), Unavailable, binding)
}

/** Degrade a record: no scope digest, no content digest, never complete. */
function Degrade(r: Record, occurrence: Occurrence): Record {
	Record(r.sourceClass, r.authorizationNone, occurrence, false, Scope(UnspecifiedScope, false), Unavailable, Inconsistent)
}

/**
 * The contribution-time resolution (production:
 * resolveMycRecallContributionProvenance).
 *
 * The identity and the consumed-content digest are the ONLY inputs that
 * decide whether the record describes the recall it is bound to.
 */
function ResolveContribution(
	expected: Occurrence,
	provenance: MaybeRecord,
	digestConsistent: bool)
	: Record
{
	match provenance
	case NoProvenance =>
		UnavailableRecord(expected, Unestablished)
	case Provides(r) =>
		// IDENTITY consistency is DERIVED from the occurrence equality (the
		// production resolver requires recallId, sessionId and ts to match the
		// expected occurrence — all three are the occurrence identity here).
		if r.occurrence == expected && digestConsistent then
			r.(binding := Consistent)
		else
			Degrade(r, expected)
}

/** The first-request contribution state (one host session id). */
datatype InjectionState = InjectionState(injected: bool, appended: int)

/**
 * One `beforeModel` step (production: runPrimeBeforeModel).
 *
 * Cardinality: at most ONE prime contribution is ever appended, and only on
 * iteration 1, only when a prime is available, and only when the guard has
 * not already fired. The no-prime path marks the guard and appends NOTHING.
 */
function BeforeModel(st: InjectionState, iteration: int, primeAvailable: bool): InjectionState {
	if iteration > 1 then st
	else if st.injected then st
	else if !primeAvailable then InjectionState(true, st.appended)
	else InjectionState(true, st.appended + 1)
}

// ---------------------------------------------------------------------- //
// T1 — source class: recalled data is background data, never instruction  //
// ---------------------------------------------------------------------- //

lemma BuiltRecordIsRecalledBackground(occurrence: Occurrence, hasDigest: bool, scope: ScopeIdentity)
	ensures BuildRecord(occurrence, hasDigest, scope).sourceClass == RecalledBackgroundData
{
}

lemma SourceClassIsDistinct(occurrence: Occurrence, hasDigest: bool, scope: ScopeIdentity)
	ensures BuildRecord(occurrence, hasDigest, scope).sourceClass != OperatorInstruction
{
}

// ---------------------------------------------------------------------- //
// T2 — complete vs incomplete; incomplete evidence is never promoted       //
// ---------------------------------------------------------------------- //

lemma CompleteImpliesDigestAndScope(hasDigest: bool, scopeKnown: bool)
	requires BuildAvailability(hasDigest, scopeKnown) == Complete
	ensures hasDigest && scopeKnown
{
}

lemma NoDigestIsUnavailable(hasDigest: bool, scopeKnown: bool)
	requires !hasDigest
	ensures BuildAvailability(hasDigest, scopeKnown) == Unavailable
{
}

lemma MissingScopeIsNotComplete(hasDigest: bool)
	ensures BuildAvailability(hasDigest, false) != Complete
{
}

lemma CompleteRequiresKnownScope(occurrence: Occurrence, scope: ScopeIdentity)
	requires BuildRecord(occurrence, true, scope).availability == Complete
	ensures ScopeKnown(scope)
{
	CompleteImpliesDigestAndScope(true, ScopeKnown(scope));
}

lemma PartialIsNotComplete(occurrence: Occurrence, scope: ScopeIdentity)
	requires !ScopeKnown(scope)
	ensures BuildRecord(occurrence, true, scope).availability != Complete
{
	MissingScopeIsNotComplete(true);
}

// ---------------------------------------------------------------------- //
// T3 — digest identity never implies authorization                         //
// ---------------------------------------------------------------------- //

lemma DigestNeverAuthorizes(occurrence: Occurrence, hasDigest: bool, scope: ScopeIdentity)
	ensures BuildRecord(occurrence, hasDigest, scope).authorizationNone
{
}

lemma DegradedRecordStillAuthorizesNothing(r: Record, occurrence: Occurrence)
	requires r.authorizationNone
	ensures Degrade(r, occurrence).authorizationNone
{
}

// ---------------------------------------------------------------------- //
// T4 — binding correspondence; an inconsistent binding is never a valid    //
//      scoped contribution, and resolution NEVER promotes availability     //
// ---------------------------------------------------------------------- //

lemma InconsistentBindingDegradesToUnavailable(
	expected: Occurrence,
	r: Record,
	digestConsistent: bool)
	requires !(r.occurrence == expected && digestConsistent)
	ensures var out := ResolveContribution(expected, Provides(r), digestConsistent);
		out.availability == Unavailable &&
		out.binding == Inconsistent &&
		!out.hasConsumedDigest &&
		!ScopeKnown(out.scope)
{
}

lemma MissingProvenanceIsUnavailable(expected: Occurrence)
	ensures var out := ResolveContribution(expected, NoProvenance, false);
		out.availability == Unavailable &&
		out.binding == Unestablished &&
		!out.hasConsumedDigest &&
		!ScopeKnown(out.scope)
{
}

lemma ConsistentResolutionDoesNotPromote(
	expected: Occurrence,
	r: Record,
	digestConsistent: bool)
	requires r.occurrence == expected && digestConsistent
	ensures ResolveContribution(expected, Provides(r), digestConsistent).availability == r.availability
{
}

lemma IncompleteInputNeverBecomesComplete(
	expected: Occurrence,
	r: Record,
	digestConsistent: bool)
	requires r.availability != Complete
	ensures ResolveContribution(expected, Provides(r), digestConsistent).availability != Complete
{
	if r.occurrence == expected && digestConsistent {
		ConsistentResolutionDoesNotPromote(expected, r, digestConsistent);
	}
}

lemma ResolutionPreservesOccurrence(
	expected: Occurrence,
	provenance: MaybeRecord,
	digestConsistent: bool)
	ensures ResolveContribution(expected, provenance, digestConsistent).occurrence == expected
{
	match provenance {
		case NoProvenance =>
		case Provides(r) =>
	}
}

// ---------------------------------------------------------------------- //
// T5 — operator instruction identity and source-class conservation         //
// ---------------------------------------------------------------------- //

lemma AttachRecallConservesInstructionIdentity(obs: RequestObservation, r: Record)
	ensures RequestObservation(obs.instruction, Provides(r)).instruction == obs.instruction
{
}

lemma AttachRecallDoesNotRelabelSourceClass(obs: RequestObservation, r: Record)
	requires r.sourceClass == RecalledBackgroundData
	ensures RequestObservation(obs.instruction, Provides(r)).recall.Provides? &&
		RequestObservation(obs.instruction, Provides(r)).recall.r.sourceClass == RecalledBackgroundData
{
}

// ---------------------------------------------------------------------- //
// T6 — first-contribution cardinality and the unchanged no-prime path      //
// ---------------------------------------------------------------------- //

lemma NoPrimeAppendsNothing(st: InjectionState, iteration: int)
	requires !st.injected
	ensures BeforeModel(st, iteration, false).appended == st.appended
{
}

lemma IterationNotFirstAppendsNothing(st: InjectionState, iteration: int, primeAvailable: bool)
	requires st.injected || iteration > 1
	ensures BeforeModel(st, iteration, primeAvailable).appended == st.appended
{
}

lemma GuardFiresOnFirstIteration(st: InjectionState, iteration: int, primeAvailable: bool)
	requires iteration <= 1
	ensures BeforeModel(st, iteration, primeAvailable).injected
{
}

lemma FirstContributionIsAtMostOne(st: InjectionState, iteration: int, primeAvailable: bool)
	requires st.appended == 0
	ensures BeforeModel(st, iteration, primeAvailable).appended <= 1
{
}

lemma RepeatCallDoesNotDuplicate(st: InjectionState, iteration: int, primeAvailable: bool)
	ensures BeforeModel(BeforeModel(st, iteration, primeAvailable), iteration, primeAvailable) ==
		BeforeModel(st, iteration, primeAvailable)
{
}

// ---------------------------------------------------------------------- //
// ORACLE — finite expected-outcome grid, VERIFIED as literal assertions    //
//                                                                          //
// Each line below is an INDEPENDENT expected outcome, hand-derived from the //
// contract and machine-checked by Dafny. The correspondence script          //
// (haa0502.correspondence.ts) parses these same literals and compares them  //
// against the REAL production seam.                                        //
// ---------------------------------------------------------------------- //

lemma OracleAcquisitionGrid() {
	var occ := Occurrence("session-x", 7);
	// complete: consumed digest + known workspace scope.
	assert BuildRecord(occ, true, Scope(WorkspaceScope, true)).availability == Complete;
	assert BuildRecord(occ, true, Scope(WorkspaceScope, true)).sourceClass == RecalledBackgroundData;
	assert BuildRecord(occ, true, Scope(WorkspaceScope, true)).authorizationNone == true;
	assert ScopeKnown(BuildRecord(occ, true, Scope(WorkspaceScope, true)).scope);
	assert BuildRecord(occ, true, Scope(WorkspaceScope, true)).hasConsumedDigest;
	// repo scope is equally complete.
	assert BuildRecord(occ, true, Scope(RepoScope, true)).availability == Complete;
	// unavailable scope is PARTIAL — never complete.
	assert BuildRecord(occ, true, Scope(UnspecifiedScope, false)).availability == Partial;
	assert !ScopeKnown(BuildRecord(occ, true, Scope(UnspecifiedScope, false)).scope);
	// a scope kind without a digest is NOT a known scope: still PARTIAL.
	assert BuildRecord(occ, true, Scope(WorkspaceScope, false)).availability == Partial;
	// no consumed digest is UNAVAILABLE regardless of scope.
	assert BuildRecord(occ, false, Scope(WorkspaceScope, true)).availability == Unavailable;
	assert !BuildRecord(occ, false, Scope(WorkspaceScope, true)).hasConsumedDigest;
}

lemma OracleContributionGrid() {
	var occ := Occurrence("session-x", 7);
	var complete := BuildRecord(occ, true, Scope(WorkspaceScope, true));
	var partialRec := BuildRecord(occ, true, Scope(UnspecifiedScope, false));
	var foreignRec := BuildRecord(Occurrence("session-x", 8), true, Scope(WorkspaceScope, true));
	// consistent binding: availability CONSERVED, binding Consistent.
	assert ResolveContribution(occ, Provides(complete), true).availability == Complete;
	assert ResolveContribution(occ, Provides(complete), true).binding == Consistent;
	assert ResolveContribution(occ, Provides(complete), true).hasConsumedDigest;
	assert ScopeKnown(ResolveContribution(occ, Provides(complete), true).scope);
	// identity-inconsistent binding: degraded, never a valid scoped record.
	assert ResolveContribution(occ, Provides(foreignRec), true).availability == Unavailable;
	assert ResolveContribution(occ, Provides(foreignRec), true).binding == Inconsistent;
	assert !ResolveContribution(occ, Provides(foreignRec), true).hasConsumedDigest;
	assert !ScopeKnown(ResolveContribution(occ, Provides(foreignRec), true).scope);
	// digest-inconsistent binding: degraded likewise.
	assert ResolveContribution(occ, Provides(complete), false).availability == Unavailable;
	assert ResolveContribution(occ, Provides(complete), false).binding == Inconsistent;
	// missing provenance: unavailable + Unestablished, never complete.
	assert ResolveContribution(occ, NoProvenance, true).availability == Unavailable;
	assert ResolveContribution(occ, NoProvenance, true).binding == Unestablished;
	// consistent PARTIAL stays partial (never promoted).
	assert ResolveContribution(occ, Provides(partialRec), true).availability == Partial;
	// authorization is independent of the digest and of availability.
	assert ResolveContribution(occ, Provides(complete), true).authorizationNone;
	assert ResolveContribution(occ, NoProvenance, true).authorizationNone;
}

lemma OracleCardinalityGrid() {
	// first iteration, prime available, guard clear -> exactly one appended.
	assert BeforeModel(InjectionState(false, 0), 1, true).appended == 1;
	assert BeforeModel(InjectionState(false, 0), 1, true).injected;
	// no prime -> nothing appended, guard fires.
	assert BeforeModel(InjectionState(false, 0), 1, false).appended == 0;
	assert BeforeModel(InjectionState(false, 0), 1, false).injected;
	// repeated call -> no duplicate.
	assert BeforeModel(BeforeModel(InjectionState(false, 0), 1, true), 1, true).appended == 1;
	// later iteration -> nothing appended.
	assert BeforeModel(InjectionState(false, 0), 2, true).appended == 0;
	assert BeforeModel(InjectionState(false, 0), 2, true).injected == false;
}

