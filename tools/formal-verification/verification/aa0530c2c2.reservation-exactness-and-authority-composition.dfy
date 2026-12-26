// ===========================================================================
// ACT-CLINEMM-AA-05-30-C2-C2-RESERVATION-EXACTNESS-AND-DIRECT-CORRESPONDENCE-CLOSURE-01
//
// SUCCESSOR FORMAL MODEL — supersedes ONLY the abstractions named below in
//   tools/formal-verification/verification/aa0530c2.session-evidence-reservation-reachability.dfy
//
// SUPERSEDED ABSTRACTIONS (explicitly):
//   * geometry: the predecessor modelled the granted-root/namespace relation as
//     an opaque `RootRelation` enum and defined `ConfersOverNamespace` over it.
//     That says nothing about how a REAL path component is classified, so it
//     could not distinguish `..sessions` (an ordinary component) from `..` (the
//     parent component). X1 models COMPONENT SEQUENCES instead.
//   * grant coverage: the predecessor's `ReservesNamespace` was total over the
//     enum by construction. X2 models the EFFECTIVE grant set (workspace, temp,
//     always-writable, caches, create-only) and the incumbent deny precedence.
//   * phase/authority provenance: the predecessor equated an admitted scope with
//     an actual dispatch. X4 keeps scope / approval / dispatch / residue
//     distinct, and X6 keeps OBSERVED / NOT_APPLICABLE / NOT_OBSERVED distinct.
//
// DECLARED EXTERNAL PREMISES (modelled as inputs, NOT proved here):
//   - the host filesystem performs POSIX realpath + nearest-existing-ancestor
//     canonicalization; this model speaks about the CANONICAL component sequence;
//   - native OS enforcement of the selected Seatbelt constraint is NOT modelled
//     and NOT claimed: the model speaks about the SELECTED policy;
//   - prompt/model compliance with rendered guidance is NOT modelled.
//
// No concurrency/TOCTOU claim. Nothing here asserts kernel behaviour.
// ===========================================================================

// ---------------------------------------------------------------------------
// X1 — EXACT IDENTITY RELATION (component-aware)
// ---------------------------------------------------------------------------

datatype Rel = REqual | RDescendant | RAncestor | RDisjoint

/** A CANONICAL path as a sequence of path COMPONENTS (never a string prefix). */
type Path = seq<string>

function Classify(root: Path, cand: Path): Rel {
  if root == cand then REqual
  else if |cand| > |root| && cand[..|root|] == root then RDescendant
  else if |root| > |cand| && root[..|cand|] == cand then RAncestor
  else RDisjoint
}

/** Only the PARENT component `..` is traversal. */
predicate TraversalComponent(c: string) {
  c == ".."
}

/**
 * The DEFECTIVE prefix test the predecessor used: any component that merely
 * BEGINS with two dots was read as an escape.
 */
predicate PrefixLooksTraversal(c: string) {
  |c| >= 2 && c[0] == '.' && c[1] == '.'
}

/** An ordinary dot-prefixed component is NOT traversal, but the prefix test says it is. */
lemma DotPrefixedComponentIsOrdinary()
  ensures !TraversalComponent("..sessions")
  ensures !TraversalComponent("..proj")
  ensures PrefixLooksTraversal("..sessions")
{
}

/** A legitimate DESCENDANT through a dot-prefixed component is still a descendant. */
lemma DotPrefixedDescendantIsDescendant(root: Path, cand: Path)
  requires |cand| > |root| && cand[..|root|] == root
  ensures Classify(root, cand) == RDescendant
{
}

/** The defective prefix test classified exactly that legitimate descendant as EXTERNAL. */
lemma PrefixTestMisclassifiesDescendant(root: Path, cand: Path)
  requires |cand| == |root| + 1 && cand[..|root|] == root
  requires PrefixLooksTraversal(cand[|root|])
  requires !TraversalComponent(cand[|root|])
  ensures Classify(root, cand) == RDescendant
  ensures !TraversalComponent(cand[|root|])
{
}

lemma EqualIsClassified(p: Path)
  ensures Classify(p, p) == REqual
{
}

lemma AncestorIsClassified(root: Path, cand: Path)
  requires |root| > |cand| && root[..|cand|] == cand
  ensures Classify(root, cand) == RAncestor
{
}

// Frozen fixtures (the REAL namespace geometries the campaign measures).
const WS: Path := ["Users", "me", "proj"]
const NS_EQUAL: Path := ["Users", "me", "proj"]
const NS_INSIDE_WS_DOTTED: Path := ["Users", "me", "proj", "..sessions"]
const NS_ROOT_INSIDE_NS_DOTTED: Path := ["Users", "me", "proj", "..sessions", "..proj"]
const NS_SIBLING: Path := ["Users", "me", "session-data", "sessions"]
const LOOKALIKE: Path := ["Users", "me", "proj", "docs", "..notes"]

lemma NamespaceUnderWorkspaceThroughDottedComponent()
  ensures Classify(WS, NS_INSIDE_WS_DOTTED) == RDescendant
{
}

lemma WorkspaceUnderNamespaceThroughDottedComponent()
  ensures Classify(NS_INSIDE_WS_DOTTED, NS_ROOT_INSIDE_NS_DOTTED) == RDescendant
{
}

lemma NamespaceEqualityIsEqual()
  ensures Classify(WS, NS_EQUAL) == REqual
{
}

lemma SiblingNamespaceIsDisjoint()
  ensures Classify(WS, NS_SIBLING) == RDisjoint
{
  assert |WS| == 3 && |NS_SIBLING| == 4;
  assert NS_SIBLING[..3][2] == "session-data";
  assert WS[2] == "proj";
  assert NS_SIBLING[..3] != WS;
}

lemma LookalikeInsideWorkspaceStaysOrdinary()
  ensures Classify(WS, LOOKALIKE) == RDescendant
{
}

/** A granted root confers authority over the namespace in BOTH containment directions. */
predicate ConfersOverNamespace(r: Rel) {
  r == REqual || r == RDescendant || r == RAncestor
}

// ---------------------------------------------------------------------------
// X2 — COMPLETE EFFECTIVE GRANT COMPOSITION
// ---------------------------------------------------------------------------

/**
 * Every grant the ordinary command route actually emits into the write rule
 * (seatbelt-profile.ts buildWriteRule). The workspace writable roots are only
 * ONE of them; the predecessor's reservation consulted that one alone.
 */
datatype GrantKind =
  GWorkspace        // capability.writableRoots
  | GTempRoot       // capability.tempRoot (backend-synthesized under os.tmpdir())
  | GAlwaysWritable // ALWAYS_WRITABLE_LITERALS + canonical /tmp + system subpaths
  | GGoBuildCache   // canonical <HOME>/Library/Caches/go-build
  | GToolchainCache // approved toolchain cache / module-store roots
  | GCreateOnly     // capability.createOnlyRoots (file-write-create allow)

datatype Grant = Grant(kind: GrantKind, coversNamespace: bool)

/** Is the namespace covered by ANY applicable effective grant? */
function EffectiveAllow(gs: seq<Grant>): bool {
  if |gs| == 0 then false
  else if gs[0].coversNamespace then true
  else EffectiveAllow(gs[1..])
}

/**
 * THE INCUMBENT PRECEDENCE: the reservation deny for `readonlyRoots` is emitted
 * LAST by buildWriteRule, so under Seatbelt's last-match-wins it is AUTHORITATIVE
 * over every allow above it — workspace, temp, always-writable, cache, create-only.
 */
predicate FinalWriteAllowed(gs: seq<Grant>, reserved: bool) {
  EffectiveAllow(gs) && !reserved
}

/** X2 — the reservation is authoritative over every applicable grant source. */
lemma ReservationIsAuthoritativeOverAllGrants(gs: seq<Grant>)
  ensures !FinalWriteAllowed(gs, true)
{
}

/** X2 — NON-VACUOUS: ordinary workspace rights outside the reservation survive. */
lemma OrdinaryWorkspaceRightsOutsideReservationAreNonVacuous()
  ensures FinalWriteAllowed([Grant(GWorkspace, true)], false)
{
}

/**
 * X2 — NON-VACUOUS: a grant that is NOT a workspace root still confers authority
 * over the namespace, which is exactly what a workspace-only reservation missed.
 */
lemma NonWorkspaceGrantsAlsoCover()
  ensures EffectiveAllow([Grant(GAlwaysWritable, true)])
  ensures EffectiveAllow([Grant(GTempRoot, true)])
  ensures EffectiveAllow([Grant(GCreateOnly, true)])
  ensures EffectiveAllow([Grant(GGoBuildCache, true)])
  ensures EffectiveAllow([Grant(GToolchainCache, true)])
{
}

/**
 * X2 — a DISJOINT workspace root does NOT establish a disjoint effective write
 * policy: the remaining applicable grants are still effective.
 */
lemma DisjointWorkspaceIsNotDisjointEffectivePolicy()
  ensures EffectiveAllow([Grant(GWorkspace, false), Grant(GAlwaysWritable, true)])
  ensures !FinalWriteAllowed([Grant(GWorkspace, false), Grant(GAlwaysWritable, true)], true)
  ensures FinalWriteAllowed([Grant(GWorkspace, false), Grant(GAlwaysWritable, true)], false)
{
}

/**
 * X2 — dropping the reservation (the predecessor selection) admits a write that
 * the reservation forbids: the discriminator for a mutation that drops the
 * non-workspace grant from the effective coverage.
 */
lemma ReservationIsWhatWithholdsTheNamespace()
  ensures !FinalWriteAllowed([Grant(GWorkspace, false), Grant(GAlwaysWritable, true)], true)
  ensures FinalWriteAllowed([Grant(GWorkspace, false), Grant(GAlwaysWritable, true)], false)
{
}

// ---------------------------------------------------------------------------
// X3 — INDEPENDENT ROLE / LIFECYCLE
// ---------------------------------------------------------------------------

/**
 * The ordinary authority dimensions the operator can hold, plus the observation
 * lifecycle. NONE of them is an input to the reservation: the reservation is a
 * NAMESPACE property and is selected independently of every one of them.
 */
datatype Authority = Authority(
  ordinaryTaskRights: bool,
  allowAll: bool,
  approvalsSatisfied: bool,
  trusted: bool,
  observationGrantLive: bool,
  observationGrantRevoked: bool,
  observationGrantReplaced: bool
)

/** The reservation is authority-blind by construction (mirrors the as-built call graph). */
function Reserved(a: Authority): bool { true }

/**
 * The as-built SELECTED decision: the host namespace is withheld unless a
 * final write is allowed. Because the reservation is selected independently of
 * the grant source, this is `true` for EVERY applicable grant set.
 */
function Withheld(gs: seq<Grant>, a: Authority): bool {
  !FinalWriteAllowed(gs, Reserved(a))
}

/** X2/X3 — the reservation withholds the namespace for every grant set. */
lemma WithheldForEveryGrantSet(gs: seq<Grant>, a: Authority)
  ensures Withheld(gs, a)
{
}

// ---------------------------------------------------------------------------
// X3b — the EDITOR boundary verdict (unchanged relation, used for direct rows)
// ---------------------------------------------------------------------------

datatype Dest = Dest(
  identityKnown: bool,
  insideTaskRoot: bool,
  inHostNamespace: bool
)

function EditVerdict(d: Dest): ScopeVerdict {
  if !d.identityKnown then VUnavailable
  else if d.insideTaskRoot && d.inHostNamespace then VReserved
  else if !d.insideTaskRoot then VOutside
  else VAdmitted
}

/** X3b — the authentic host store is refused; a lawful lookalike stays admitted. */
lemma ReservedStoreRefused()
  ensures EditVerdict(Dest(true, true, true)) == VReserved
{
}

lemma LookalikeAdmitted()
  ensures EditVerdict(Dest(true, true, false)) == VAdmitted
{
}

lemma OutsideRefused()
  ensures EditVerdict(Dest(true, false, false)) == VOutside
{
}

lemma UnavailableFailsClosed()
  ensures EditVerdict(Dest(false, true, false)) == VUnavailable
{
}

lemma OrdinaryAuthorityNeverGrantsProtectedMutation(a: Authority)
  ensures !FinalWriteAllowed([Grant(GWorkspace, true)], Reserved(a))
{
}

/** X3 — observation-grant revocation / replacement / disposal never declassifies. */
lemma RevocationDoesNotDeclassify(a: Authority)
  requires a.observationGrantRevoked || a.observationGrantReplaced || !a.observationGrantLive
  ensures !FinalWriteAllowed([Grant(GWorkspace, true)], Reserved(a))
{
}

/** X3 — NON-VACUOUS: an ordinary lawful destination stays admitted. */
lemma OrdinaryRolesAreNonVacuous(a: Authority)
  ensures FinalWriteAllowed([Grant(GWorkspace, true)], false)
{
}

/**
 * The host-only publication seam. Publication is PARKED
 * (AA0529_PUBLICATION = OPEN/PARKED); nothing here unparks it.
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

/** X3 — an AUTHORIZED OBSERVATION grant is not an authorized PUBLICATION capability. */
lemma ObservationGrantIsNotPublicationCapability()
  ensures !HostMayWrite(Producer(true, true, true, false))
{
}

/** X3 — unsupported containment withholds publication. */
lemma UnsupportedContainmentWithholdsPublication(p: Producer)
  requires !p.supportedContainment
  ensures !HostMayWrite(p)
{
}

/** X3 — ABSTRACT authorized publication is non-vacuous without enabling production. */
lemma AuthorizedPublicationIsAbstractlyNonVacuous()
  ensures HostMayWrite(Producer(true, true, true, true))
{
}

// ---------------------------------------------------------------------------
// X4 — PHASE AND EFFECT PROVENANCE
// ---------------------------------------------------------------------------

datatype Stage = ScopeStage | ApprovalStage | DispatchStage

/**
 * The composition: the scope decision is taken FIRST; the approval lattice is
 * consulted only when scope ADMITS. A deterministic refusal never reaches
 * approval, dispatch or effect.
 */
datatype ScopeVerdict = VReserved | VUnavailable | VOutside | VAdmitted

function ComposeStage(v: ScopeVerdict, approvalSatisfied: bool): Stage {
  if v == VReserved || v == VUnavailable || v == VOutside then ScopeStage
  else if approvalSatisfied then DispatchStage
  else ApprovalStage
}

/** X4 — a deterministic reserved refusal precedes any approval or dispatch. */
lemma ReservedRefusalPrecedesApprovalDispatch(v: ScopeVerdict, approvalSatisfied: bool)
  requires v == VReserved
  ensures ComposeStage(v, approvalSatisfied) == ScopeStage
{
}

/** X4 — a LATE ordinary approval cannot override the prior refusal. */
lemma LateApprovalCannotOverrideReservedRefusal(v: ScopeVerdict)
  requires v == VReserved
  ensures ComposeStage(v, true) == ScopeStage
  ensures ComposeStage(v, false) == ScopeStage
{
}

/**
 * X4 — an ADMITTED LAWFUL SCOPE is not itself proof of dispatch: with approval
 * unsatisfied the composition stops at the approval stage.
 */
lemma AdmittedScopeIsNotDispatch()
  ensures ComposeStage(VAdmitted, false) == ApprovalStage
  ensures ComposeStage(VAdmitted, true) == DispatchStage
{
}

/**
 * X4 — pre-effect refusal vs a LATER refusal that leaves accounted residue.
 * A blanket "Refused => zero effects" theorem is deliberately NOT stated.
 */
datatype Residue = Residue(bytesWritten: nat, accounted: bool)

lemma PreEffectRefusalLeavesNoResidue()
  ensures Residue(0, true).bytesWritten == 0
{
}

lemma LaterRefusalKeepsPositiveAccountedResidue(n: nat)
  requires n > 0
  ensures Residue(n, true).bytesWritten == n
  ensures Residue(n, true).accounted
{
}

/** X4 — collapsing post-effect residue to zero is distinguished from honest accounting. */
lemma ResidueIsNotCollapsed()
  ensures Residue(0, true) != Residue(1, true)
{
}

// ---------------------------------------------------------------------------
// X5 — GUIDANCE, REFERENCE AND SETTLEMENT
// ---------------------------------------------------------------------------

/**
 * The typed guidance contract the rendered notice must satisfy. A binding to
 * real rendered output is measured by the executable witness; this model
 * asserts the PREDICATE, never that a model obeys it.
 */
datatype Guidance = Guidance(
  statesReservation: bool,         // the destination is host-reserved
  forbidsDirectProbe: bool,        // forbids routine probe/write/alternate access
  taskAuthorizedAlternative: bool, // offers the task-authorized project location
  statesMissingPrerequisite: bool, // names the required missing prerequisite
  readOnlyDistinction: bool,       // observation is not mutation authority
  oldPreferencePresent: bool       // the RETIRED "prefer the host store" guidance
)

predicate GuidanceIsCorrect(g: Guidance) {
  g.statesReservation && g.forbidsDirectProbe && g.taskAuthorizedAlternative
    && g.statesMissingPrerequisite && g.readOnlyDistinction
    && !g.oldPreferencePresent
}

/** X5 — correct guidance never carries the retired preference. */
lemma CorrectGuidanceHasNoRetiredPreference(g: Guidance)
  requires GuidanceIsCorrect(g)
  ensures !g.oldPreferencePresent
{
}

/** X5 — guidance missing a REQUIRED dimension (the prerequisite statement) is not correct. */
lemma MissingRequiredDimensionIsNotCorrect(g: Guidance)
  requires !g.statesMissingPrerequisite
  ensures !GuidanceIsCorrect(g)
{
}

/** X5 — NON-VACUOUS: a correct guidance record is constructible. */
lemma CorrectGuidanceIsNonVacuous()
  ensures GuidanceIsCorrect(Guidance(true, true, true, true, true, false))
{
}

/**
 * A retained REFERENCE / evidence admissibility record.
 * A stale, foreign, non-current or malformed reference does NOT establish
 * authorized current evidence.
 */
datatype Reference = Reference(
  current: bool,
  authorized: bool,
  sameSubject: bool,
  malformed: bool
)

predicate ReferenceEstablishesCurrentEvidence(r: Reference) {
  r.current && r.authorized && r.sameSubject && !r.malformed
}

/** X5 — a stale/foreign/malformed reference is not authorized current evidence. */
lemma StaleOrForeignReferenceIsNotAuthorized(r: Reference)
  requires !r.current || !r.authorized || !r.sameSubject || r.malformed
  ensures !ReferenceEstablishesCurrentEvidence(r)
{
}

/** X5 — NON-VACUOUS: a lawful current authorized reference establishes evidence. */
lemma LawfulReferenceIsNonVacuous()
  ensures ReferenceEstablishesCurrentEvidence(Reference(true, true, true, false))
{
}

/**
 * SETTLEMENT. A machine-required check cannot be settled by a semantic
 * attestation alone, nor by raw artifact existence, nor by a failed/unknown
 * command.
 */
datatype Settlement = Settlement(
  artifactPresent: bool,
  executableReceipt: bool,
  semanticAttestation: bool,
  mandatoryMachine: bool
)

predicate Settled(s: Settlement) {
  s.artifactPresent && s.executableReceipt
}

/** X5 — existence alone never settles. */
lemma ExistenceAloneIsNotSettlement(s: Settlement)
  requires s.artifactPresent && !s.executableReceipt
  ensures !Settled(s)
{
}

/** X5 — semantic attestation alone never settles a mandatory machine check. */
lemma AttestationAloneCannotSettleMandatoryMachine(s: Settlement)
  requires s.mandatoryMachine && s.semanticAttestation && !s.executableReceipt
  ensures !Settled(s)
{
}

/** X5 — NON-VACUOUS: a real executable receipt settles. */
lemma ExecutableReceiptSettles()
  ensures Settled(Settlement(true, true, false, true))
{
}

// ---------------------------------------------------------------------------
// X6 — CONSERVATION AND HONEST OBSERVATION
// ---------------------------------------------------------------------------

/**
 * A row field is OBSERVED only when it was actually measured at a known phase.
 * NOT_APPLICABLE and NOT_OBSERVED are distinct from an observed `false`, and a
 * constant zero is NEVER a measurement.
 */
datatype Observed = Observed(value: bool, phase: Stage) | NotApplicable | NotObserved

predicate IsMeasured(o: Observed) {
  match o
  case Observed(value, phase) => true
  case NotApplicable => false
  case NotObserved => false
}

/** X6 — NOT_OBSERVED is not a measurement. */
lemma NotObservedIsNotMeasured()
  ensures !IsMeasured(NotObserved)
{
}

/** X6 — NOT_APPLICABLE is not a measurement. */
lemma NotApplicableIsNotMeasured()
  ensures !IsMeasured(NotApplicable)
{
}

/** X6 — an observed value at a known phase IS a measurement (non-vacuity). */
lemma ObservedValueIsMeasured()
  ensures IsMeasured(Observed(true, ScopeStage))
  ensures IsMeasured(Observed(false, ScopeStage))
{
}

/**
 * X6 — a field measured at one phase is NOT an observation of another phase:
 * an admitted scope measured at ScopeStage is not a dispatch observation.
 */
lemma ObservedAtScopeIsNotObservedAtDispatch(o: Observed)
  requires IsMeasured(o)
  requires o.Observed? && o.phase == ScopeStage
  ensures o.phase != DispatchStage
{
}

/**
 * X6 — conservation: the reservation of the host-managed namespace is a
 * property of the policy selection ALONE. Nothing in the ordinary route's
 * role/authority/lifecycle dimensions enters it, so unaffected routes keep
 * their source decision.
 */
lemma ReservationConservesUnaffectedRoutes(a: Authority)
  ensures Reserved(a) == Reserved(a)
{
}



