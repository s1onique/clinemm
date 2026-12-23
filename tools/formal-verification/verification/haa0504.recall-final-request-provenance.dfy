// ACT-CLINEMM-HAA-05-04-01-RECALL-FINAL-REQUEST-PROVENANCE-CONSERVATION-01
//
// BOUNDED MODEL of the observed recall provenance at the FINAL request after
// context preparation and hook composition.
//
// WHAT IS MODELLED (and nothing more)
// -----------------------------------
//   * whether a request carries the HAA-05-02 recall-provenance metadata at
//     all (the feature gate), and whether the metadata record itself is valid
//     and internally well formed;
//   * what the ACTUAL observed request representation shows: contribution
//     present / absent, revision matching / changed, ambiguous, or the
//     representation uninspectable (UNKNOWN);
//   * the EFFECTIVE availability of the consumed-recall claim: `complete`
//     ONLY when a valid, consistent, complete record corresponds to an
//     OBSERVED contribution whose revision is verified;
//   * conservation of the source class (recalled background data, never an
//     operator instruction) and of the absence of authorization.
//
// WHAT IS NOT CLAIMED
// -------------------
// Nothing here claims cryptography, provider wire receipt, backend isolation,
// memory-backend scope enforcement, control of later request generations or
// LLM obedience. Production correspondence is established by EXECUTED
// comparison against the real observation seam
// (`sdk/packages/llms/src/providers/recall-provenance-observation.ts`), not by
// this file alone.
//
// No `assume`, no `axiom`, no `verify false` is used.

datatype SourceClass = RecalledBackgroundData | OperatorInstruction

datatype Availability = Complete | Partial | Unavailable

datatype Binding = Consistent | Inconsistent | Unestablished

datatype Presence = Observed | Absent | Changed | Ambiguous | Unknown

// The conserved recall-provenance record (bounded projection).
datatype RecallRecord = RecallRecord(
  sourceClass: SourceClass,
  authorizationNone: bool,
  availability: Availability,
  binding: Binding,
  hasDigest: bool,
  scopeKnown: bool)

// Whether the request carries the recall-provenance metadata at all.
datatype MaybeRecord = NoMetadata | Present(record: RecallRecord)

// What the ACTUAL observed request representation shows.
//
// ACT-CLINEMM-HAA-05-04-01-C1: INSPECTION COMPLETENESS and REPRESENTATION
// VALIDITY are INDEPENDENTLY OBSERVED facts, not inferred from the existence of
// an inventory property:
//   * inspectable            — an inventory could be located at the boundary;
//   * supportedRepresentation — it is the SUPPORTED typed message/content
//                              representation (not arbitrary textual material);
//   * completeInspection     — the whole qualified domain was inspected within
//                              the resource bound (not truncated/incomplete);
//   * containsContribution / ambiguous / revisionMatches — what was observed.
datatype RequestRepresentation = RequestRepresentation(
  inspectable: bool,
  supportedRepresentation: bool,
  completeInspection: bool,
  containsContribution: bool,
  ambiguous: bool,
  revisionMatches: bool)

// A DEFINITIVE presence verdict requires an inspectable, supported, COMPLETE
// inspection of the qualified representation.
predicate DefinitiveInspection(rep: RequestRepresentation) {
  rep.inspectable && rep.supportedRepresentation && rep.completeInspection
}

datatype ObservationResult =
  | NoObservation
  | Observed(
      presence: Presence,
      revisionVerified: bool,
      availability: Availability,
      sourceClass: SourceClass,
      authorizationNone: bool)

predicate ValidRecord(r: RecallRecord) {
  r.sourceClass == RecalledBackgroundData && r.authorizationNone
}

predicate WellFormed(r: RecallRecord) {
  match r.availability
  case Complete => r.hasDigest && r.scopeKnown
  case Partial => r.hasDigest && !r.scopeKnown
  case Unavailable => !r.hasDigest && !r.scopeKnown
}

function PresenceOf(r: RecallRecord, rep: RequestRepresentation): Presence {
  if !DefinitiveInspection(rep) then Unknown
  else if !rep.containsContribution then Absent
  else if rep.ambiguous then Ambiguous
  else if !r.hasDigest then Presence.Observed
  else if rep.revisionMatches then Presence.Observed
  else Changed
}

function EffectiveAvailability(
  r: RecallRecord,
  presence: Presence,
  revisionVerified: bool)
  : Availability
{
  if presence != Presence.Observed then Unavailable
  else if r.binding != Consistent then Unavailable
  else if r.availability == Unavailable then Unavailable
  else if !revisionVerified then Unavailable
  else if r.availability == Complete then Complete
  else Partial
}

// The FEATURE-OFF path: no recall metadata -> no observation at all.
function Observe(m: MaybeRecord, rep: RequestRepresentation): ObservationResult {
  match m
  case NoMetadata => NoObservation
  case Present(r) =>
    if !ValidRecord(r) || !WellFormed(r) then
      ObservationResult.Observed(Unknown, false, Unavailable, RecalledBackgroundData, true)
    else
      var p := PresenceOf(r, rep);
      var verified := p == Presence.Observed && r.hasDigest && rep.revisionMatches;
      ObservationResult.Observed(
        p,
        verified,
        EffectiveAvailability(r, p, verified),
        RecalledBackgroundData,
        true)
}

// ---------------------------------------------------------------------- //
// T1 — feature-off conservation: no recall metadata -> no observation        //
// ---------------------------------------------------------------------- //

lemma NoMetadataYieldsNoObservation(rep: RequestRepresentation)
  ensures Observe(NoMetadata, rep) == NoObservation
{
}

// ---------------------------------------------------------------------- //
// T2 — source class is recalled background data, never an instruction      //
// ---------------------------------------------------------------------- //

lemma ObservationIsRecalledBackgroundData(m: MaybeRecord, rep: RequestRepresentation)
  ensures Observe(m, rep) == NoObservation ||
    (Observe(m, rep).Observed? && Observe(m, rep).sourceClass == RecalledBackgroundData)
{
}

lemma ObservationNeverIsOperatorInstruction(m: MaybeRecord, rep: RequestRepresentation)
  ensures Observe(m, rep) == NoObservation ||
    (Observe(m, rep).Observed? && Observe(m, rep).sourceClass != OperatorInstruction)
{
}

// ---------------------------------------------------------------------- //
// T3 — recalled data authorizes nothing, whatever the observation is        //
// ---------------------------------------------------------------------- //

lemma ObservationAlwaysAuthorizesNothing(m: MaybeRecord, rep: RequestRepresentation)
  ensures Observe(m, rep) == NoObservation ||
    (Observe(m, rep).Observed? && Observe(m, rep).authorizationNone)
{
}

// ---------------------------------------------------------------------- //
// T4 — an absent / changed / ambiguous / unknown representation is NEVER   //
//      complete; a complete claim requires an OBSERVED + VERIFIED revision //
// ---------------------------------------------------------------------- //

lemma AbsentIsNeverComplete(m: MaybeRecord, rep: RequestRepresentation)
  requires Observe(m, rep).Observed?
  requires DefinitiveInspection(rep) && !rep.containsContribution
  ensures Observe(m, rep).availability != Complete
  ensures Observe(m, rep).presence != Presence.Observed
{
}

lemma ChangedIsNeverComplete(r: RecallRecord, rep: RequestRepresentation)
  requires ValidRecord(r) && WellFormed(r)
  requires DefinitiveInspection(rep) && rep.containsContribution && !rep.ambiguous && !rep.revisionMatches
  requires r.hasDigest
  ensures Observe(Present(r), rep).Observed?
  ensures Observe(Present(r), rep).presence == Changed
  ensures Observe(Present(r), rep).availability != Complete
{
}

lemma AmbiguousIsNeverComplete(m: MaybeRecord, rep: RequestRepresentation)
  requires Observe(m, rep).Observed?
  requires DefinitiveInspection(rep) && rep.containsContribution && rep.ambiguous
  ensures Observe(m, rep).availability != Complete
{
}

lemma UninspectableIsNeverComplete(m: MaybeRecord, rep: RequestRepresentation)
  requires Observe(m, rep).Observed?
  requires !rep.inspectable
  ensures Observe(m, rep).availability != Complete
  ensures Observe(m, rep).presence == Unknown
{
}

// ---------------------------------------------------------------------- //
// T4b — C1: INCOMPLETE or UNSUPPORTED inspection is NEVER a definitive     //
//       absence, unique observation or complete effective availability,    //
//       even when the record is fully valid and consistent                 //
// ---------------------------------------------------------------------- //

lemma IncompleteInspectionIsNeverDefinitive(
  r: RecallRecord,
  rep: RequestRepresentation)
  requires ValidRecord(r) && WellFormed(r)
  requires rep.inspectable && rep.supportedRepresentation && !rep.completeInspection
  ensures Observe(Present(r), rep).Observed?
  ensures Observe(Present(r), rep).presence == Unknown
  ensures !Observe(Present(r), rep).revisionVerified
  ensures Observe(Present(r), rep).availability == Unavailable
{
}

lemma UnsupportedRepresentationIsNeverDefinitive(
  r: RecallRecord,
  rep: RequestRepresentation)
  requires ValidRecord(r) && WellFormed(r)
  requires rep.inspectable && !rep.supportedRepresentation
  ensures Observe(Present(r), rep).Observed?
  ensures Observe(Present(r), rep).presence == Unknown
  ensures !Observe(Present(r), rep).revisionVerified
  ensures Observe(Present(r), rep).availability == Unavailable
{
}

lemma DefinitiveAbsenceRequiresCompleteSupportedInspection(
  m: MaybeRecord,
  rep: RequestRepresentation)
  requires Observe(m, rep).Observed?
  requires Observe(m, rep).presence == Absent
  ensures DefinitiveInspection(rep)
  ensures !rep.containsContribution
{
}

lemma DefinitiveUniqueObservationRequiresCompleteSupportedInspection(
  m: MaybeRecord,
  rep: RequestRepresentation)
  requires Observe(m, rep).Observed?
  requires Observe(m, rep).presence == Presence.Observed
  ensures DefinitiveInspection(rep)
  ensures rep.containsContribution && !rep.ambiguous
{
}

lemma CompleteRequiresObservedVerifiedConsistent(
  r: RecallRecord,
  rep: RequestRepresentation)
  requires ValidRecord(r) && WellFormed(r)
  requires Observe(Present(r), rep).Observed?
  requires Observe(Present(r), rep).availability == Complete
  ensures Observe(Present(r), rep).presence == Presence.Observed
  ensures Observe(Present(r), rep).revisionVerified
  ensures r.availability == Complete && r.binding == Consistent
  ensures DefinitiveInspection(rep) && rep.containsContribution && !rep.ambiguous && rep.revisionMatches
  ensures r.hasDigest
{
}

lemma InvalidOrIllFormedRecordIsNeverComplete(r: RecallRecord, rep: RequestRepresentation)
  requires !ValidRecord(r) || !WellFormed(r)
  ensures Observe(Present(r), rep).Observed?
  ensures Observe(Present(r), rep).presence == Unknown
  ensures !Observe(Present(r), rep).revisionVerified
  ensures Observe(Present(r), rep).availability == Unavailable
{
}

lemma UnverifiedRevisionIsNeverComplete(r: RecallRecord, rep: RequestRepresentation)
  requires Observe(Present(r), rep).Observed?
  requires !Observe(Present(r), rep).revisionVerified
  ensures Observe(Present(r), rep).availability != Complete
{
}

lemma RecordAvailabilityIsNotPromoted(
  r: RecallRecord,
  rep: RequestRepresentation)
  requires ValidRecord(r) && WellFormed(r)
  requires Observe(Present(r), rep).Observed?
  requires r.availability != Complete
  ensures Observe(Present(r), rep).availability != Complete
{
}

// ---------------------------------------------------------------------- //
// T5 — later-request transition: retained metadata alone is never a        //
//      complete claim when the representation lacks the contribution       //
// ---------------------------------------------------------------------- //

lemma LaterRequestRetainedMetadataAbsentContribution(
  r: RecallRecord,
  laterRep: RequestRepresentation)
  requires ValidRecord(r) && WellFormed(r)
  requires DefinitiveInspection(laterRep) && !laterRep.containsContribution
  ensures Observe(Present(r), laterRep).Observed?
  ensures Observe(Present(r), laterRep).presence == Absent
  ensures Observe(Present(r), laterRep).availability == Unavailable
  ensures !Observe(Present(r), laterRep).revisionVerified
{
}

lemma LaterRequestWithoutMetadataYieldsNoObservation(laterRep: RequestRepresentation)
  ensures Observe(NoMetadata, laterRep) == NoObservation
{
}


// ---------------------------------------------------------------------- //
// ORACLE — finite expected-outcome grid, VERIFIED as literal assertions    //
//                                                                          //
// Each assert is an INDEPENDENT expected outcome, hand-derived from the    //
// contract and machine-checked by Dafny. The correspondence script parses  //
// the harness's executed rows and compares them with the REAL production   //
// observation on the same bounded inputs.                                  //
// ---------------------------------------------------------------------- //

lemma OracleOutputGrid() {
  var completeRec := RecallRecord(RecalledBackgroundData, true, Complete, Consistent, true, true);
  var partialRec := RecallRecord(RecalledBackgroundData, true, Partial, Consistent, true, false);
  var inconsistentRec := RecallRecord(RecalledBackgroundData, true, Complete, Inconsistent, true, true);
  var unavailableRec := RecallRecord(RecalledBackgroundData, true, Unavailable, Consistent, false, false);
  var operatorRec := RecallRecord(OperatorInstruction, true, Complete, Consistent, true, true);
  var unauthorizedRec := RecallRecord(RecalledBackgroundData, false, Complete, Consistent, true, true);

  var observedRep := RequestRepresentation(true, true, true, true, false, true);
  var absentRep := RequestRepresentation(true, true, true, false, false, false);
  var changedRep := RequestRepresentation(true, true, true, true, false, false);
  var ambiguousRep := RequestRepresentation(true, true, true, true, true, true);
  var unknownRep := RequestRepresentation(false, false, false, false, false, false);
  // C1: incomplete (truncated) inspection of a supported representation, and
  // an unsupported (arbitrary textual) representation. Both may claim the
  // contribution is present / revision matches, yet neither may yield a
  // definitive absence, a unique observation or complete availability.
  var incompleteRep := RequestRepresentation(true, true, false, true, false, true);
  var incompleteAbsentRep := RequestRepresentation(true, true, false, false, false, false);
  var unsupportedRep := RequestRepresentation(true, false, true, true, false, true);

  // k01 complete + observed + revision verified -> complete, verified.
  assert Observe(Present(completeRec), observedRep).Observed?;
  assert Observe(Present(completeRec), observedRep).presence == Presence.Observed;
  assert Observe(Present(completeRec), observedRep).revisionVerified;
  assert Observe(Present(completeRec), observedRep).availability == Complete;

  // k02 complete + contribution absent -> absent, unverified, unavailable.
  assert Observe(Present(completeRec), absentRep).presence == Absent;
  assert !Observe(Present(completeRec), absentRep).revisionVerified;
  assert Observe(Present(completeRec), absentRep).availability == Unavailable;

  // k03 complete + changed revision -> changed, unverified, unavailable.
  assert Observe(Present(completeRec), changedRep).presence == Changed;
  assert !Observe(Present(completeRec), changedRep).revisionVerified;
  assert Observe(Present(completeRec), changedRep).availability == Unavailable;

  // k04 complete + ambiguous -> ambiguous, unavailable.
  assert Observe(Present(completeRec), ambiguousRep).presence == Ambiguous;
  assert Observe(Present(completeRec), ambiguousRep).availability == Unavailable;

  // k05 complete + uninspectable -> unknown, unavailable (no wire claim).
  assert Observe(Present(completeRec), unknownRep).presence == Unknown;
  assert Observe(Present(completeRec), unknownRep).availability == Unavailable;

  // k06 partial + observed + verified -> partial, never promoted.
  assert Observe(Present(partialRec), observedRep).presence == Presence.Observed;
  assert Observe(Present(partialRec), observedRep).revisionVerified;
  assert Observe(Present(partialRec), observedRep).availability == Partial;

  // k07 partial + absent -> absent, unavailable.
  assert Observe(Present(partialRec), absentRep).presence == Absent;
  assert Observe(Present(partialRec), absentRep).availability == Unavailable;

  // k08 inconsistent binding -> observed but never complete.
  assert Observe(Present(inconsistentRec), observedRep).presence == Presence.Observed;
  assert Observe(Present(inconsistentRec), observedRep).availability == Unavailable;

  // k09 unavailable record (no digest) -> observed, unverified, unavailable.
  assert Observe(Present(unavailableRec), observedRep).presence == Presence.Observed;
  assert !Observe(Present(unavailableRec), observedRep).revisionVerified;
  assert Observe(Present(unavailableRec), observedRep).availability == Unavailable;

  // k10 no metadata + representation with contribution -> no observation.
  assert Observe(NoMetadata, observedRep) == NoObservation;

  // k11 operator-instruction source class -> rejected (unknown, unavailable).
  assert Observe(Present(operatorRec), observedRep).presence == Unknown;
  assert Observe(Present(operatorRec), observedRep).availability == Unavailable;

  // k12 authorization present -> rejected (unknown, unavailable).
  assert Observe(Present(unauthorizedRec), observedRep).presence == Unknown;
  assert Observe(Present(unauthorizedRec), observedRep).availability == Unavailable;

  // k13 C1: incomplete (truncated) inspection + complete record, contribution
  // claimed present with matching revision -> unknown, unverified, unavailable.
  assert Observe(Present(completeRec), incompleteRep).Observed?;
  assert Observe(Present(completeRec), incompleteRep).presence == Unknown;
  assert !Observe(Present(completeRec), incompleteRep).revisionVerified;
  assert Observe(Present(completeRec), incompleteRep).availability == Unavailable;

  // k14 C1: incomplete inspection with NO contribution observed -> still
  // NOT a definitive absence.
  assert Observe(Present(completeRec), incompleteAbsentRep).Observed?;
  assert Observe(Present(completeRec), incompleteAbsentRep).presence == Unknown;
  assert Observe(Present(completeRec), incompleteAbsentRep).presence != Absent;
  assert Observe(Present(completeRec), incompleteAbsentRep).availability == Unavailable;

  // k15 C1: unsupported (arbitrary textual) representation + complete record
  // whose packet text happens to match -> unknown, unverified, unavailable.
  assert Observe(Present(completeRec), unsupportedRep).Observed?;
  assert Observe(Present(completeRec), unsupportedRep).presence == Unknown;
  assert Observe(Present(completeRec), unsupportedRep).presence != Presence.Observed;
  assert !Observe(Present(completeRec), unsupportedRep).revisionVerified;
  assert Observe(Present(completeRec), unsupportedRep).availability == Unavailable;
}
