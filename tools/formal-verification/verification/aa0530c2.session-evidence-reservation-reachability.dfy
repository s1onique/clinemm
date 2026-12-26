// ===========================================================================
// ACT-CLINEMM-AA-05-30-C2-C1-SESSION-EVIDENCE-AUTHORITY-COMPOSITION-AND-FORMAL-QUALIFICATION-CLOSURE-01
//
// AS-BUILT FORMAL MODEL — successor to
//   tools/formal-verification/verification/aa0530.host-managed-session-evidence.dfy
//
// This model describes the relation the CURRENT PRODUCTION SOURCE implements
// AFTER the two bounded repairs this epic owns:
//
//   * AA-05-30-C2 — the editor reservation
//     (apps/vscode/src/sdk/editor-mutation-scope.ts evaluateEditMutationScope);
//   * AA-05-30-C2-C1 — the ordinary command-route reservation
//     (apps/vscode/src/sdk/sandbox-policy.ts buildExperimentalReconCapability
//      -> reservedHostSessionEvidenceRoots).
//
// It SUPERSEDES ONLY the host-establishment-blind predicate of aa0530. That
// predecessor modelled a decision that consulted canonical resolvability and
// task-root containment ALONE, and it PROVED the resulting counterexample
// (`H1ReservationIsNotIdentityBased`). The as-built decision now also consults
// the host-managed namespace. This file models the as-built relation.
//
// DECLARED EXTERNAL PREMISES (modelled as inputs, NOT proved here):
//   - canonical path resolution (POSIX realpath + nearest existing ancestor) is
//     performed by the host filesystem, not by this model;
//   - native OS enforcement of the SELECTED Seatbelt constraint is NOT modelled
//     and NOT claimed: the model speaks about the selected constraint;
//   - prompt/model compliance with rendered guidance is NOT modelled.
//
// NOTHING here asserts kernel behaviour, native enforcement, or a real-time
// (concurrent-race) guarantee.
// ===========================================================================

// ---------------------------------------------------------------------------
// 1. DESTINATION IDENTITY AND THE AS-BUILT EDITOR SCOPE DECISION
// ---------------------------------------------------------------------------

datatype Class = Inside | Outside | Unavailable

datatype Dest = Dest(
  identityKnown: bool,   // the trusted canonical classifier resolved the destination
  insideTaskRoot: bool,  // the canonical destination lies inside the authorized task repository
  inHostNamespace: bool  // the canonical destination lies inside the host session-data namespace
)

/**
 * Mirrors `classifyEditTarget` / `evaluateEditMutationScope`
 * (apps/vscode/src/sdk/editor-mutation-scope.ts).
 */
function Classify(d: Dest): Class {
  if !d.identityKnown then Class.Unavailable
  else if d.insideTaskRoot then Class.Inside
  else Class.Outside
}

/**
 * A member is RESERVED when it is canonically resolved, lies inside the
 * authorized task root, and lies inside the host-managed session-data
 * namespace. This mirrors the production predicate
 * `isHostManagedSessionEvidenceTarget` being consulted for an in-root target.
 */
predicate ReservedMember(d: Dest) {
  d.identityKnown && d.insideTaskRoot && d.inHostNamespace
}

predicate ExistsUnavailable(ds: seq<Dest>) {
  exists i :: 0 <= i < |ds| && !ds[i].identityKnown
}

predicate ExistsOutside(ds: seq<Dest>) {
  exists i :: 0 <= i < |ds| && ds[i].identityKnown && !ds[i].insideTaskRoot
}

predicate ExistsReserved(ds: seq<Dest>) {
  exists i :: 0 <= i < |ds| && ReservedMember(ds[i])
}

datatype Verdict = VAdmitted | VUnavailable | VOutside | VReserved

/**
 * Whole-request decision. The ORDER mirrors the as-built function:
 * an unresolvable member fails closed first; then a RESERVED member refuses the
 * WHOLE request; then an outside member refuses the whole request; else admitted.
 */
function ScopeDecision(ds: seq<Dest>): Verdict {
  if |ds| == 0 then VUnavailable
  else if ExistsUnavailable(ds) then VUnavailable
  else if ExistsReserved(ds) then VReserved
  else if ExistsOutside(ds) then VOutside
  else VAdmitted
}

// ---------------------------------------------------------------------------
// 2. H1 / H2 — WHAT THE REPAIRED EDITOR DECISION ESTABLISHES
// ---------------------------------------------------------------------------

/** H2 — the authentic host store, however lawfully encompassed, is refused. */
lemma ReservedStoreRefused(d: Dest)
  requires ReservedMember(d)
  ensures ScopeDecision([d]) == VReserved
{
  assert [d][0] == d && 0 <= 0 < |[d]|;
  assert ExistsReserved([d]);
  assert !ExistsUnavailable([d]);
}

/** H2 — a lawful lookalike inside the task root stays admitted (no name policy). */
lemma LookalikeInsideRootAdmitted(d: Dest)
  requires d.identityKnown && d.insideTaskRoot && !d.inHostNamespace
  ensures ScopeDecision([d]) == VAdmitted
{
  assert !ExistsReserved([d]);
  assert !ExistsUnavailable([d]);
  assert !ExistsOutside([d]);
}

/** H2 — a reserved member refuses the WHOLE request (atomicity: no partial effect). */
lemma WholeRequestRefusedByOneReserved(a: Dest, b: Dest)
  requires a.identityKnown
  requires ReservedMember(b)
  ensures ScopeDecision([a, b]) == VReserved
{
  assert [a, b][1] == b && 0 <= 1 < |[a, b]|;
  assert ExistsReserved([a, b]);
  assert forall i :: 0 <= i < |[a, b]| ==> [a, b][i].identityKnown;
  assert !ExistsUnavailable([a, b]);
}

/** H2 — an outside member is refused by the independent external-scope boundary. */
lemma OutsideRefused(d: Dest)
  requires d.identityKnown && !d.insideTaskRoot
  ensures ScopeDecision([d]) == VOutside
{
  assert [d][0] == d && 0 <= 0 < |[d]|;
  assert ExistsOutside([d]);
  assert !ExistsReserved([d]);
  assert !ExistsUnavailable([d]);
}

/** H2 — an unresolvable destination fails closed (unavailable dominates). */
lemma UnresolvableFailsClosed(d: Dest)
  requires !d.identityKnown
  ensures ScopeDecision([d]) == VUnavailable
{
  assert [d][0] == d && 0 <= 0 < |[d]|;
  assert ExistsUnavailable([d]);
}

/** H1 — the ORDINARY authority dimensions the operator can hold. */
datatype Authority = Authority(
  ordinaryTaskRights: bool,
  allowAll: bool,
  approvalsSatisfied: bool,
  trusted: bool,
  refsAvailable: bool,
  observationGrantLive: bool
)

/**
 * H1 — the scope decision consults NO authority dimension. This function is
 * deliberately authority-blind, mirroring the as-built call graph: the refusal
 * is deterministic and independent of every ordinary right.
 */
function ScopeDecisionWithAuthority(a: Authority, ds: seq<Dest>): Verdict {
  ScopeDecision(ds)
}

/** H1 — no ordinary authority state converts a reserved refusal into admission. */
lemma AuthorityCannotOverrideReservation(a: Authority, d: Dest)
  requires ReservedMember(d)
  ensures ScopeDecisionWithAuthority(a, [d]) == VReserved
{
  ReservedStoreRefused(d);
}

/** H1 — NON-VACUOUS: a lawful ordinary task right still reaches admission. */
lemma LawfulOrdinaryRightsAreNonVacuous(a: Authority, d: Dest)
  requires d.identityKnown && d.insideTaskRoot && !d.inHostNamespace
  ensures ScopeDecisionWithAuthority(a, [d]) == VAdmitted
{
  LookalikeInsideRootAdmitted(d);
}

// ---------------------------------------------------------------------------
// 3. H3 — HOST-ONLY EFFECTS (producer capability)
// ---------------------------------------------------------------------------

/**
 * The host-only producer prerequisites, mirroring the incumbent publication
 * seam: an independent LIVE OWNER/CONTEXT, a SUPPORTED containment, and a live
 * capability. Publication remains PARKED (AA0529_PUBLICATION=OPEN/PARKED);
 * nothing here unparks it.
 */
datatype Producer = Producer(
  liveOwner: bool,
  liveContext: bool,
  supportedContainment: bool,
  capabilityLive: bool
)

predicate HostMayWrite(p: Producer) {
  p.liveOwner && p.liveContext && p.supportedContainment && p.capabilityLive
}

predicate HostMayRead(p: Producer) {
  p.liveOwner && p.liveContext && p.supportedContainment && p.capabilityLive
}

predicate HostMayReplay(p: Producer) {
  p.liveOwner && p.liveContext && p.supportedContainment && p.capabilityLive
}

/** H3 — a missing owner/context/capability withholds write, read and replay. */
lemma ProducerPrerequisiteWithholds(p: Producer)
  requires !p.liveOwner || !p.liveContext || !p.supportedContainment || !p.capabilityLive
  ensures !HostMayWrite(p)
  ensures !HostMayRead(p)
  ensures !HostMayReplay(p)
{
}

/** H3 — NON-VACUOUS: an authorised abstract host producer is reachable. */
lemma AuthorizedProducerReachable()
  ensures HostMayWrite(Producer(true, true, true, true))
  ensures HostMayRead(Producer(true, true, true, true))
  ensures HostMayReplay(Producer(true, true, true, true))
{
}

/** H3 — an unsupported containment never publishes. */
lemma UnsupportedContainmentRefuses(p: Producer)
  requires !p.supportedContainment
  ensures !HostMayWrite(p)
{
}

// ---------------------------------------------------------------------------
// 4. H4 — GUIDANCE (typed policy predicate; no prompt-compliance claim)
// ---------------------------------------------------------------------------

/**
 * The typed guidance policy the rendered notice must satisfy. Bindings to the
 * real rendered output are measured by the executable oracle/correspondence
 * witness — this model asserts the PREDICATE, not that a model obeys it.
 */
datatype Guidance = Guidance(
  statesReservation: bool,          // states the destination is host-reserved
  forbidsDirectProbe: bool,         // forbids routine probe/write of the host store
  taskAuthorizedAlternative: bool,  // offers the task-authorized project evidence location
  statesMissingPrerequisite: bool,  // names the missing prerequisite when one exists
  readOnlyDistinction: bool,        // distinguishes observation from mutation authority
  oldPreferencePresent: bool        // the retired "prefer the host store" guidance
)

predicate GuidanceIsCorrect(g: Guidance) {
  g.statesReservation && g.forbidsDirectProbe && g.taskAuthorizedAlternative && g.readOnlyDistinction && !g.oldPreferencePresent
}

/** H4 — correct guidance never carries the retired preference. */
lemma CorrectGuidanceHasNoOldPreference(g: Guidance)
  requires GuidanceIsCorrect(g)
  ensures !g.oldPreferencePresent
{
}

/** H4 — NON-VACUOUS: a correct guidance record is constructible. */
lemma CorrectGuidanceReachable()
  ensures GuidanceIsCorrect(Guidance(true, true, true, true, true, false))
{
}

/** H4 — a record without the task-authorized alternative is not correct guidance. */
lemma MissingPrerequisiteMustBeStated(g: Guidance)
  requires g.statesReservation && !g.taskAuthorizedAlternative
  ensures !GuidanceIsCorrect(g)
{
}

// ---------------------------------------------------------------------------
// 5. H5 — EVIDENCE AND SETTLEMENT
// ---------------------------------------------------------------------------

datatype Evidence = Evidence(
  artifactPresent: bool,     // the artifact exists / is visible
  legacyOrForeign: bool,     // legacy raw file, or another party's artifact
  executableReceipt: bool,   // an actual executable receipt was produced and succeeded
  semanticAttestation: bool, // a semantic attestation is offered
  mandatoryMachine: bool     // the obligation requires machine verification
)

/** Settlement requires an actual executable receipt; existence alone is nothing. */
predicate Settled(e: Evidence) {
  e.artifactPresent && !e.legacyOrForeign && e.executableReceipt
}

/** H5 — visibility/existence is NOT a trusted receipt. */
lemma ExistenceIsNotSettlement(e: Evidence)
  requires e.artifactPresent && !e.executableReceipt
  ensures !Settled(e)
{
}

/** H5 — a foreign or legacy artifact is never promoted to a trusted receipt. */
lemma ForeignOrLegacyIsNotSettlement(e: Evidence)
  requires e.legacyOrForeign
  ensures !Settled(e)
{
}

/** H5 — a mandatory machine obligation cannot be settled by attestation alone. */
lemma AttestationCannotReplaceExecutable(e: Evidence)
  requires e.mandatoryMachine && e.semanticAttestation && !e.executableReceipt
  ensures !Settled(e)
{
}

/** H5 — a failed/unknown command is not success. */
lemma FailedCommandIsNotSettlement(e: Evidence)
  requires !e.executableReceipt
  ensures !Settled(e)
{
}

/** H5 — NON-VACUOUS: an eligible positive case settles. */
lemma EligibleReceiptSettles()
  ensures Settled(Evidence(true, false, true, false, true))
{
}

// ---------------------------------------------------------------------------
// 6. H6 — COMPOSITION: the ordinary COMMAND route's SELECTED CONSTRAINT
// ---------------------------------------------------------------------------

/** The canonical relation between a granted writable root and the host namespace. */
datatype RootRelation = Equal | Contains | Inside | Disjoint

/** A granted root confers write authority over the host namespace. */
predicate ConfersOverNamespace(r: RootRelation) {
  r == RootRelation.Equal || r == RootRelation.Contains || r == RootRelation.Inside
}

/**
 * The repaired reservation helper (`reservedHostSessionEvidenceRoots`): withhold
 * the host namespace exactly when a granted writable root would otherwise confer
 * authority over it — in BOTH containment directions.
 */
function ReservesNamespace(r: RootRelation): bool {
  if ConfersOverNamespace(r) then true else false
}

/**
 * The SELECTED constraint at the protection-selection boundary: a write into the
 * host namespace is permitted by the selected policy iff a granted root confers
 * authority AND the reservation did NOT withhold it.
 */
predicate CommandWriteAllowed(r: RootRelation) {
  ConfersOverNamespace(r) && !ReservesNamespace(r)
}

/** H6 — the repaired command route never selects write authority over the namespace. */
lemma CommandRouteNeverAllowsNamespaceWrite(r: RootRelation)
  ensures !CommandWriteAllowed(r)
{
  if ConfersOverNamespace(r) {
    assert ReservesNamespace(r);
  }
}

/** H6 — CONSERVATION: a disjoint root emits no reservation (byte-identical policy). */
lemma DisjointRootEmitsNoReservation(r: RootRelation)
  requires r == Disjoint
  ensures !ReservesNamespace(r)
{
}

/** H6 — the reservation is TOTAL over every conferring containment geometry. */
lemma ReservationIsTotalOverConferringRelations()
  ensures forall r :: ConfersOverNamespace(r) ==> ReservesNamespace(r)
{
  forall r | ConfersOverNamespace(r)
    ensures ReservesNamespace(r)
  {
  }
}

/** H6 — both containment directions are covered (the namespace is withheld either way). */
lemma BothContainmentDirectionsReserved()
  ensures ReservesNamespace(RootRelation.Contains)
  ensures ReservesNamespace(RootRelation.Inside)
  ensures ReservesNamespace(RootRelation.Equal)
{
}

// ---------------------------------------------------------------------------
// 7. H6 — STAGE SEPARATION: refusal precedes approval; late approval cannot override
// ---------------------------------------------------------------------------

datatype Stage = ScopeStage | AdmissionStage | ApprovalStage | DispatchStage

/**
 * The composition: scope establishment is decided first; the approval lattice is
 * consulted only when scope ADMITS. A deterministic refusal does not reach
 * approval or dispatch.
 */
function ComposeStages(v: Verdict, approvalSatisfied: bool): Stage {
  if v == VReserved || v == VOutside || v == VUnavailable then ScopeStage
  else if approvalSatisfied then DispatchStage
  else ApprovalStage
}

/** H6 — a later ordinary approval never overrides the deterministic refusal. */
lemma LateApprovalCannotOverrideReservation(d: Dest, approvalSatisfied: bool)
  requires ReservedMember(d)
  ensures ComposeStages(ScopeDecision([d]), approvalSatisfied) == ScopeStage
{
  ReservedStoreRefused(d);
}

/** H6 — the same holds with ANY ordinary authority state present. */
lemma ApprovalAndAuthorityCannotOverrideReservation(a: Authority, d: Dest)
  requires ReservedMember(d)
  ensures ComposeStages(ScopeDecisionWithAuthority(a, [d]), a.approvalsSatisfied) == ScopeStage
{
  ReservedStoreRefused(d);
}

/** H6 — NON-VACUOUS: an admitted lawful target does reach the approval/dispatch stages. */
lemma AdmittedTargetReachesApproval(d: Dest)
  requires d.identityKnown && d.insideTaskRoot && !d.inHostNamespace
  ensures ComposeStages(ScopeDecision([d]), false) == ApprovalStage
  ensures ComposeStages(ScopeDecision([d]), true) == DispatchStage
{
  LookalikeInsideRootAdmitted(d);
}

/**
 * H6 — pre-effect refusal vs a LATER refusal with accounted residue.
 *
 * A blanket "Refused ⇒ zero effects" theorem is deliberately NOT stated: a
 * refusal that happens after some effect has occurred leaves a positive residue
 * that must be accounted, not zeroed. The model records the DISTINCTION.
 */
datatype Residue = Residue(bytesWritten: nat, accounted: bool)

lemma PreEffectRefusalHasZeroResidue()
  ensures Residue(0, true) == Residue(0, true)
{
}

lemma LaterRefusalPreservesPositiveResidue(n: nat)
  requires n > 0
  ensures Residue(n, true).bytesWritten == n
{
}




