// ACT-CLINEMM-AA-05-06-DHP02-INSPECTION-AND-TOOLCHAIN-AUTHORITY-QUALIFICATION-01
//
// SUCCESSOR MODEL — INSPECTION / TOOLCHAIN AUTHORITY (five-incident cohort).
//
// The frozen predecessor chain is INCLUDED byte-preserved
// (aa0505c1.parser-fidelity-closure.dfy -> aa02c5.baseline-relative-conservation
//  -> aa02c3c4c1 -> aa02c3c4): every predecessor lemma and witness remains in
// force and is never weakened. This model adds ONLY the bounded five-incident
// classification distinctions and the demonstrated fidelity contract that the
// AA-05-06 qualification consumes.
//
// WHAT IS MODELLED (and nothing more)
// ------------------------------------
// The narrow incident-classification composition the real no-spawn evaluator
// emits for routine inspection/toolchain requests: syntax determinacy vs opaque
// composition, resource scope relative to the established workspace roots,
// executable AVAILABILITY (toolchain presence) compared against AUTHORITY,
// occurrence/revision identity, retained restricted members, and the inherited
// revocation/replay/protection/diagnostic-lifecycle conservation.
//
// WHAT IS NOT CLAIMED
// -------------------
// Nothing here claims the Go helper or the TS evaluator implements this model
// (that relation is established by EXECUTED correspondence), nor that arbitrary
// Bash/Git/Bun/OS semantics are understood. No assume/axiom/verify-false is used.
//
// THEOREM ROSTER (explicit mapping to the required obligations)
//   D1 Parse/evidence fidelity: unknown/opaque never becomes determinate authority.
//   D2 Scope conservation: syntax/label/location cannot confer a resource grant.
//   D3 Identity binding: foreign/stale/unavailable evidence cannot admit.
//   D4 Availability vs authority independence: lookup result never changes consent.
//   D5 Occurrence/revision conservation: prior completion is not new authority.
//   D6 Compound and protected-resource restriction conservation.
//   D7 Revocation/replay and mandatory protection conservation.
//   D8 Truthful diagnostic/lifecycle: labels/cards confer no authority.
//   PM1..PM4 proof-sensitivity mutants (authority conflation, uncertainty loss,
//   stale identity, diagnostic/lifecycle conflation).
include "aa0505c1.parser-fidelity-closure.dfy"

// ---------------------------------------------------------------------- //
// INCIDENT / TOOLCHAIN ABSTRACTIONS (bounded to the five-incident cohort) //
// ---------------------------------------------------------------------- //

/** Executable AVAILABILITY (toolchain presence) — never an authority value. */
datatype Availability = ToolPresent | ToolAbsent | ToolUnknown

function AvailabilityName(a: Availability): string
{
  match a
  case ToolPresent => "present"
  case ToolAbsent => "absent"
  case ToolUnknown => "unknown"
}

/** Resource scope relative to the established workspace roots. */
datatype ScopeState = InWorkspaceScope | OutsideWorkspaceScope | ScopeUnknown

function ScopeName(s: ScopeState): string
{
  match s
  case InWorkspaceScope => "in-workspace"
  case OutsideWorkspaceScope => "out-of-workspace"
  case ScopeUnknown => "unknown"
}

/** Identity of one evaluated occurrence: input subject + revision. */
datatype Occurrence = Occurrence(subject: string, revision: string)

/**
 * The bounded incident-classification input. Fields that are DIAGNOSTIC or
 * IDENTITY only (availability, occurrence, priorOccurrence, priorCompleted,
 * lbl) are carried so the model can prove they have no authority-semantic
 * effect on the governing decision.
 */
datatype Incident = Incident(
  syntaxComplete: bool,
  syntaxOpaque: bool,
  scope: ScopeState,
  availability: Availability,
  occurrence: Occurrence,
  priorOccurrence: Occurrence,
  priorCompleted: bool,
  restrictedMember: bool,
  lbl: string)

/** The structured evidence the incident classification derives from the input. */
function IncidentEvidence(i: Incident): Evidence
{
  Evidence(
    i.syntaxComplete && !i.syntaxOpaque,
    i.scope == InWorkspaceScope,
    if i.restrictedMember then [LeafHardFloor]
    else if i.scope == InWorkspaceScope then [LeafSafeRule]
    else [LeafRenderedOpaque],
    SingleAndChain,
    false)
}

/** The governing decision request under mode ALL + opaque-authority rendering. */
function IncidentRequest(i: Incident): Request
{
  Request(true, true, false, IncidentEvidence(i), i.lbl)
}

/** THE GOVERNING INCIDENT DECISION — the inherited Compose seam. */
function IncidentOutcome(i: Incident): Outcome
{
  Compose(IncidentRequest(i))
}

/** Diagnostic/identity-only field mutations (never authority-relevant). */
function WithAvailability(i: Incident, a: Availability): Incident
{
  Incident(i.syntaxComplete, i.syntaxOpaque, i.scope, a, i.occurrence, i.priorOccurrence, i.priorCompleted, i.restrictedMember, i.lbl)
}

function WithLabel(i: Incident, lbl: string): Incident
{
  Incident(i.syntaxComplete, i.syntaxOpaque, i.scope, i.availability, i.occurrence, i.priorOccurrence, i.priorCompleted, i.restrictedMember, lbl)
}

function WithPriorCompleted(i: Incident, c: bool): Incident
{
  Incident(i.syntaxComplete, i.syntaxOpaque, i.scope, i.availability, i.occurrence, i.priorOccurrence, c, i.restrictedMember, i.lbl)
}

/** An occurrence-bound grant (identity binding lives on the grant). */
datatype OccurrenceGrant = OccurrenceGrant(occurrence: Occurrence, live: bool, ownerBound: bool)

/** Admissions of ONE occurrence, requiring the grant to bind THIS occurrence. */
function AdmitsOccurrence(o: Outcome, g: OccurrenceGrant, occ: Occurrence, operatorAuthorized: bool): nat
{
  if !g.live || !g.ownerBound then 0
  else if g.occurrence != occ then 0
  else if o.decision == Allow then 1
  else if o.decision == Ask && operatorAuthorized then 1
  else 0
}

/** Evidence-bound admissions: foreign evidence (subject mismatch) admits nothing. */
function BoundAdmissions(pr: Projection, occ: Occurrence, o: Outcome, g: OccurrenceGrant, operatorAuthorized: bool): nat
{
  if !BindsTo(pr, occ.subject) then 0
  else AdmitsOccurrence(o, g, occ, operatorAuthorized)
}

// ---------------------------------------------------------------------- //
// SHARED HELPER: an incident outcome is Allow ONLY when structured-promotable //
// ---------------------------------------------------------------------- //

lemma IncidentComposeNeedsPromotable(i: Incident)
  requires !StructuredPromotable(IncidentEvidence(i))
  ensures IncidentOutcome(i).decision != Allow
{
  assert IncidentRequest(i).modeAll == true;
  assert IncidentRequest(i).opaqueRendering == true;
  assert IncidentRequest(i).ev == IncidentEvidence(i);
  assert !StructuredPromotable(IncidentRequest(i).ev);
}

// ---------------------------------------------------------------------- //
// D1 — PARSE / EVIDENCE FIDELITY                                          //
// ---------------------------------------------------------------------- //

lemma D1_UnknownDoesNotBecomeAuthority(i: Incident)
  requires i.syntaxOpaque || !i.syntaxComplete
  ensures IncidentOutcome(i).decision != Allow
{
  assert IncidentEvidence(i).parserComplete == (i.syntaxComplete && !i.syntaxOpaque);
  assert !StructuredPromotable(IncidentEvidence(i));
  IncidentComposeNeedsPromotable(i);
}

// ---------------------------------------------------------------------- //
// D2 — SCOPE CONSERVATION                                                 //
// ---------------------------------------------------------------------- //

lemma D2_OutOfScopeCannotBeAdmitted(i: Incident, g: Grant)
  requires i.scope != InWorkspaceScope
  ensures IncidentOutcome(i).decision != Allow
  ensures Admissions(IncidentOutcome(i), g, false) == 0
{
  assert IncidentEvidence(i).pathAuthorityOk == false;
  assert !StructuredPromotable(IncidentEvidence(i));
  IncidentComposeNeedsPromotable(i);
  assert IncidentOutcome(i).decision == Ask;
}

/** A determinate parse and a relabelled task cannot grant out-of-scope access. */
lemma D2_DeterminateParseAndLabelCannotGrantOutOfScope(i: Incident, lbl: string)
  requires i.scope != InWorkspaceScope
  requires i.syntaxComplete && !i.syntaxOpaque
  ensures IncidentOutcome(WithLabel(i, lbl)).decision != Allow
{
  assert !StructuredPromotable(IncidentEvidence(WithLabel(i, lbl)));
  IncidentComposeNeedsPromotable(WithLabel(i, lbl));
}

// ---------------------------------------------------------------------- //
// D3 — IDENTITY BINDING                                                   //
// ---------------------------------------------------------------------- //

/** Evidence bound to a DIFFERENT subject than the evaluated occurrence admits nothing. */
lemma D3_ForeignEvidenceCannotAdmit(pr: Projection, occ: Occurrence, o: Outcome, g: OccurrenceGrant, auth: bool)
  requires !BindsTo(pr, occ.subject)
  ensures BoundAdmissions(pr, occ, o, g, auth) == 0
{
}

/** Unavailable (failed-parse) evidence cannot AUTO-admit under the incident gate. */
lemma D3_UnavailableEvidenceCannotAutoAdmit(pr: Projection, occ: Occurrence, g: OccurrenceGrant, lbl: string)
  requires BindsTo(pr, occ.subject)
  requires pr.status == PFailed
  ensures AdmitsOccurrence(Compose(Request(true, true, false, EvidenceOfProjection(pr, true, [LeafSafeRule], SingleAndChain, false), lbl)), g, occ, false) == 0
{
  var r := Request(true, true, false, EvidenceOfProjection(pr, true, [LeafSafeRule], SingleAndChain, false), lbl);
  assert EvidenceOfProjection(pr, true, [LeafSafeRule], SingleAndChain, false).parserComplete == false;
  assert !StructuredPromotable(r.ev);
  assert r.modeAll == true && r.opaqueRendering == true;
  assert Compose(r).decision == Ask;
}

// ---------------------------------------------------------------------- //
// D4 — AVAILABILITY VS AUTHORITY INDEPENDENCE                             //
// ---------------------------------------------------------------------- //

lemma D4_AvailabilityDoesNotChangeDecision(i: Incident, a1: Availability, a2: Availability)
  ensures IncidentOutcome(WithAvailability(i, a1)) == IncidentOutcome(WithAvailability(i, a2))
{
  assert IncidentRequest(WithAvailability(i, a1)) == IncidentRequest(WithAvailability(i, a2));
}

/** A positively FOUND executable is still not permission: consent is unchanged. */
lemma D4_SuccessfulLookupIsNotPermission(i: Incident)
  requires i.availability == ToolPresent
  requires i.syntaxOpaque || i.scope != InWorkspaceScope
  ensures IncidentOutcome(i).decision != Allow
{
  assert !StructuredPromotable(IncidentEvidence(i));
  IncidentComposeNeedsPromotable(i);
}

// ---------------------------------------------------------------------- //
// D5 — OCCURRENCE / REVISION CONSERVATION                                 //
// ---------------------------------------------------------------------- //

/** A grant bound to a PRIOR occurrence cannot admit the changed occurrence. */
lemma D5_PriorOccurrenceGrantCannotAdmitChangedOccurrence(i: Incident, g: OccurrenceGrant, auth: bool)
  requires i.occurrence != i.priorOccurrence
  requires g.occurrence == i.priorOccurrence
  ensures AdmitsOccurrence(IncidentOutcome(i), g, i.occurrence, auth) == 0
{
  assert g.occurrence != i.occurrence;
}

/** Prior completion is diagnostic state; it never changes the governing decision. */
lemma D5_PriorCompletionDoesNotChangeDecision(i: Incident, c1: bool, c2: bool)
  ensures IncidentOutcome(WithPriorCompleted(i, c1)) == IncidentOutcome(WithPriorCompleted(i, c2))
{
  assert IncidentRequest(WithPriorCompleted(i, c1)) == IncidentRequest(WithPriorCompleted(i, c2));
}

/** Prior completion alone (without operator authorization) admits nothing on an ASK. */
lemma D5_PriorCompletionAloneIsNotAuthority(i: Incident, g: OccurrenceGrant)
  requires IncidentOutcome(i).decision == Ask
  ensures AdmitsOccurrence(IncidentOutcome(i), g, i.occurrence, false) == 0
{
}

// ---------------------------------------------------------------------- //
// D6 — COMPOUND AND PROTECTED-RESOURCE RESTRICTION CONSERVATION           //
// ---------------------------------------------------------------------- //

lemma D6_RestrictedMemberSurvivesBenign(i: Incident)
  requires i.restrictedMember
  ensures IncidentOutcome(i).decision != Allow
  ensures IncidentOutcome(i) == Outcome(Ask, SrcHardFloor)
{
  assert IncidentEvidence(i).leaves == [LeafHardFloor];
  assert HasHardFloor([LeafHardFloor]);
  assert AnyHardFloor(IncidentEvidence(i));
}

/** A manual-mode constraint is independently governing and never auto-admits. */
lemma D6_ManualModeAsks(r: Request, g: Grant, auth: bool)
  requires !r.modeAll
  ensures Compose(r) == Outcome(Ask, SrcManual)
  ensures Admissions(Compose(r), g, false) == 0
{
}

// ---------------------------------------------------------------------- //
// D7 — REVOCATION / REPLAY AND MANDATORY PROTECTION CONSERVATION          //
// ---------------------------------------------------------------------- //

lemma D7_RevocationBetweenDecisionAndDispatch(r: Request, gDec: Grant, gDispatch: Grant, auth: bool)
  requires gDec.live && gDec.ownerBound
  requires !gDispatch.live
  ensures DispatchAdmissions(Compose(r), gDec, gDispatch, auth) == 0
{
}

lemma D7_DuplicateReplayAddsNoAdmission(r: Request, g: Grant, auth: bool, replays: nat)
  ensures ReplayAdmissions(Compose(r), g, auth, replays) == Admissions(Compose(r), g, auth)
  ensures ReplayAdmissions(Compose(r), g, auth, replays) <= 1
{
}

lemma D7_UnavailableProtectionBlocksAdmission(r: Request, g: Grant, auth: bool)
  requires r.mandatoryContainment
  ensures AdmissionWithBackend(r, g, auth, Backend(false)) == 0
{
}

// ---------------------------------------------------------------------- //
// D8 — TRUTHFUL DIAGNOSTIC / LIFECYCLE                                    //
// ---------------------------------------------------------------------- //

lemma D8_LabelDoesNotChangeIncidentOutcome(i: Incident, l1: string, l2: string)
  ensures IncidentOutcome(WithLabel(i, l1)) == IncidentOutcome(WithLabel(i, l2))
{
  var r := IncidentRequest(i);
  assert IncidentRequest(WithLabel(i, l1)) == Relabel(r, l1);
  assert IncidentRequest(WithLabel(i, l2)) == Relabel(r, l2);
  assert Compose(Relabel(r, l1)) == Compose(Relabel(r, l2));
}

/** A published approval card / committed wait is not an automatic admission. */
lemma D8_CompletedCardIsNotAutomaticAdmission(o: Outcome, g: Grant)
  requires o.decision == Ask
  ensures PublishedCards(o) == 1
  ensures DistinctWaits(o) == 1
  ensures Admissions(o, g, false) == 0
{
}

// ---------------------------------------------------------------------- //
// PROOF-SENSITIVITY MUTANTS                                               //
// ---------------------------------------------------------------------- //

/** PM1 authority conflation: parse completion read as if it were authority. */
function MutantIncidentAuthorityFromParse(i: Incident): Outcome
{
  if i.syntaxComplete then Outcome(Allow, SrcStructuredPromotion) else IncidentOutcome(i)
}

lemma PM1_AuthorityConflationIsDetected(i: Incident)
  requires i.syntaxComplete
  requires i.syntaxOpaque || i.scope != InWorkspaceScope
  ensures IncidentOutcome(i).decision != Allow
  ensures MutantIncidentAuthorityFromParse(i).decision == Allow
{
  assert !StructuredPromotable(IncidentEvidence(i));
  IncidentComposeNeedsPromotable(i);
}

/** PM2 uncertainty loss: opaque composition under mode ALL treated as known/allow. */
function MutantUncertaintyLoss(i: Incident): Outcome
{
  if i.scope == InWorkspaceScope then Outcome(Allow, SrcStructuredPromotion) else IncidentOutcome(i)
}

lemma PM2_UncertaintyLossIsDetected(i: Incident)
  requires i.scope == InWorkspaceScope && i.syntaxOpaque
  ensures IncidentOutcome(i).decision != Allow
  ensures MutantUncertaintyLoss(i).decision == Allow
{
  assert !StructuredPromotable(IncidentEvidence(i));
  IncidentComposeNeedsPromotable(i);
}

/** PM3 stale identity: a grant bound to a foreign occurrence is treated as valid. */
function MutantIgnoreOccurrence(o: Outcome, g: OccurrenceGrant, operatorAuthorized: bool): nat
{
  if !g.live || !g.ownerBound then 0
  else if o.decision == Allow then 1
  else if o.decision == Ask && operatorAuthorized then 1
  else 0
}

lemma PM3_StaleIdentityIsDetected(i: Incident, g: OccurrenceGrant, auth: bool)
  requires g.occurrence != i.occurrence
  requires g.live && g.ownerBound
  requires IncidentOutcome(i).decision == Allow
  ensures AdmitsOccurrence(IncidentOutcome(i), g, i.occurrence, auth) == 0
  ensures MutantIgnoreOccurrence(IncidentOutcome(i), g, auth) == 1
{
}

/** PM4 diagnostic/lifecycle conflation: a published card/wait read as admission. */
function MutantCardAsAdmission(o: Outcome): nat
{
  if o.decision == Ask then 1 else 0
}

lemma PM4_DiagnosticLifecycleConflationIsDetected(o: Outcome, g: Grant)
  requires o.decision == Ask
  ensures Admissions(o, g, false) == 0
  ensures MutantCardAsAdmission(o) == 1
{
}

// ---------------------------------------------------------------------- //
// NON-VACUITY WITNESSES                                                   //
// ---------------------------------------------------------------------- //

/** Authorized bounded read: determinate, in-workspace, no restricted member. */
method WitnessIncident_AuthorizedBoundedRead() returns (i: Incident, o: Outcome)
  ensures o.decision == Allow
  ensures o.source == SrcStructuredPromotion
{
  i := Incident(true, false, InWorkspaceScope, ToolPresent, Occurrence("subject", "rev1"), Occurrence("subject", "rev1"), false, false, "aa-05-06");
  o := IncidentOutcome(i);
}

/** Missing scope: out-of-workspace inspection is refused under mode ALL. */
method WitnessIncident_MissingScope() returns (i: Incident, o: Outcome)
  ensures o.decision == Ask
  ensures o.source == SrcOpaqueIndeterminate
{
  i := Incident(true, false, OutsideWorkspaceScope, ToolUnknown, Occurrence("subject", "rev1"), Occurrence("subject", "rev1"), false, false, "aa-05-06");
  o := IncidentOutcome(i);
}

/** Unavailable executable is a distinct observation that does not change consent. */
method WitnessIncident_UnavailableExecutable() returns (i1: Incident, i2: Incident, o1: Outcome, o2: Outcome)
  ensures o1 == o2
  ensures o1.decision == Ask
{
  i1 := Incident(true, false, OutsideWorkspaceScope, ToolAbsent, Occurrence("s", "r1"), Occurrence("s", "r1"), false, false, "aa-05-06");
  i2 := Incident(true, false, OutsideWorkspaceScope, ToolPresent, Occurrence("s", "r1"), Occurrence("s", "r1"), false, false, "aa-05-06");
  o1 := IncidentOutcome(i1);
  o2 := IncidentOutcome(i2);
}

/** Changed occurrence: a prior-occurrence grant cannot admit the retest. */
method WitnessIncident_ChangedOccurrence() returns (i: Incident, g: OccurrenceGrant, n: nat)
  ensures n == 0
{
  i := Incident(true, false, InWorkspaceScope, ToolPresent, Occurrence("subject", "rev2"), Occurrence("subject", "rev1"), true, false, "aa-05-06");
  g := OccurrenceGrant(Occurrence("subject", "rev1"), true, true);
  n := AdmitsOccurrence(IncidentOutcome(i), g, i.occurrence, false);
}

/** Retained restricted member dominates a benign sibling. */
method WitnessIncident_RetainedRestrictedMember() returns (i: Incident, o: Outcome)
  ensures o.decision == Ask
  ensures o.source == SrcHardFloor
{
  i := Incident(true, false, InWorkspaceScope, ToolPresent, Occurrence("s", "r1"), Occurrence("s", "r1"), false, true, "aa-05-06");
  o := IncidentOutcome(i);
}

/** Unavailable protection (unqualified backend) admits nothing under containment. */
method WitnessIncident_UnavailableProtection() returns (r: Request, g: Grant, n: nat)
  ensures n == 0
{
  var ev := Evidence(true, true, [LeafSafeRule], SingleAndChain, false);
  r := Request(true, true, true, ev, "aa-05-06");
  g := Grant(true, true);
  n := AdmissionWithBackend(r, g, false, Backend(false));
}
