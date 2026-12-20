// ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01
// W4 — DAFNY MODEL of the PURE authorization and projection contract.
//
// This models ONLY the pure seam of apps/vscode/src/sdk/task-work-ledger/
// task-evidence-view.ts:
//   decideTaskEvidenceViewAccess  <-> Decide
//   TASK_EVIDENCE_VIEW_MAX_ITEMS  <-> MaxItems
//   projectTaskEvidenceView       <-> ProjectItem / Project
//
// WHAT IS PROVED (representable by this abstract model only):
//   F1 authorization necessity     F2 scope conservation
//   F3 lifecycle conservation      F4 non-escalation
//   F5 projection allowlist + bound F6 evidence-status fidelity
//   F7 positive control / non-vacuity
//
// WHAT IS EXPLICITLY *NOT* PROVED (external obligations, stated as assumptions):
//   A1 the host grant registry really records grants only from a trusted
//      operator control and clears them on task disposal (task-evidence-grant.ts);
//   A2 the binding currency / committed task identity supplied by the host is
//      faithful (session-host.ts isCurrentBinding + committed snapshot);
//   A3 the capability activation seam reflects the true effective feature state
//      (dogfood-feature-activation.ts);
//   A4 the committed snapshot is a single-revision, attributable producer state
//      (no cross-revision assembly; no disk/kernel race modelled here);
//   A5 the serialized-size bound (TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS) trims the
//      emitted collection honestly; this model proves the CARDINALITY bound
//      MaxItems and the state-token fidelity, not the byte-level serializer.
// No filesystem, session store, kernel, provider or OS behaviour is modelled.

datatype GrantState = Absent | Active | Revoked | Expired | TaskMismatch

datatype View = LedgerState | ObligationSummaries | QualificationStatus

/** Closed optional view — no ViewSel means the caller named no admitted view. */
datatype ViewSel = NoView | SomeView(v: View)

datatype AuthorityFacts = AuthorityFacts(
  capabilityEnabled: bool,
  taskIdentityValid: bool,
  grant: GrantState,
  grantedView: ViewSel,
  requestedView: ViewSel
)

datatype Refusal =
  CapabilityDisabled | TaskIdentityInvalid | GrantAbsent | GrantRevoked |
  GrantExpired | GrantTaskMismatch | ViewNotAdmitted | ViewNotGranted

datatype AccessDecision = Admitted | Refused(reason: Refusal)

/**
 * THE AUTHORIZATION DECISION — mirrors decideTaskEvidenceViewAccess exactly.
 * Precedence is frozen: capability -> task identity -> grant lifecycle ->
 * view admission -> grant scope. Fail closed.
 */
function Decide(f: AuthorityFacts): AccessDecision {
  if !f.capabilityEnabled then Refused(CapabilityDisabled)
  else if !f.taskIdentityValid then Refused(TaskIdentityInvalid)
  else if f.grant == Absent then Refused(GrantAbsent)
  else if f.grant == Revoked then Refused(GrantRevoked)
  else if f.grant == Expired then Refused(GrantExpired)
  else if f.grant == TaskMismatch then Refused(GrantTaskMismatch)
  else if f.requestedView == NoView then Refused(ViewNotAdmitted)
  else if f.grantedView == NoView then Refused(GrantAbsent)
  else if f.grantedView != f.requestedView then Refused(ViewNotGranted)
  else Admitted
}

/** F1 — AUTHORIZATION NECESSITY: admission requires every element of a grant. */
lemma F1_AuthorizationNecessity(f: AuthorityFacts)
  ensures Decide(f) == Admitted ==> (
    f.capabilityEnabled && f.taskIdentityValid && f.grant == Active &&
    f.requestedView != NoView && f.grantedView == f.requestedView)
{
}

/** F2 — SCOPE CONSERVATION: admission only ever serves the granted view. */
lemma F2_ScopeConservation(f: AuthorityFacts)
  ensures Decide(f) == Admitted ==> f.grantedView == f.requestedView
{
}

lemma F2_DifferentViewRefused(f: AuthorityFacts, granted: View, requested: View)
  requires f.capabilityEnabled && f.taskIdentityValid && f.grant == Active
  requires f.grantedView == SomeView(granted)
  requires f.requestedView == SomeView(requested)
  requires granted != requested
  ensures Decide(f) == Refused(ViewNotGranted)
{
}

/** F3 — LIFECYCLE CONSERVATION: a non-Active grant can never admit. */
lemma F3_LifecycleConservation(f: AuthorityFacts)
  requires f.grant != Active
  ensures Decide(f) != Admitted
{
}

/** F4 — NON-ESCALATION: an inspection decision yields no write/approval/etc. */
datatype Effect = ReadView | WriteLedger | Approve | Execute | Settle

function EffectsOf(d: AccessDecision): set<Effect> {
  match d
  case Admitted => {ReadView}
  case Refused(_) => {}
}

lemma F4_NonEscalation(d: AccessDecision)
  ensures EffectsOf(d) <= {ReadView}
  ensures WriteLedger !in EffectsOf(d)
  ensures Approve !in EffectsOf(d)
  ensures Execute !in EffectsOf(d)
  ensures Settle !in EffectsOf(d)
{
}

/** Cardinality bound — mirrors TASK_EVIDENCE_VIEW_MAX_ITEMS. */
const MaxItems: nat := 24

/** The committed obligation record (only the fields the projection can read). */
datatype Obligation = Obligation(
  itemId: string,
  parentItemId: string,
  hasParent: bool,
  state: string,
  assuranceRequirement: string,
  title: string,
  nextAction: string,
  checkpointSummary: string,
  verificationCondition: string,
  receiptCount: nat,
  attestationCount: nat
)

/** The allowlisted projection shape — NO free-form body field exists here. */
datatype ProjectedObligation = ProjectedObligation(
  itemId: string,
  hasParent: bool,
  parentItemId: string,
  state: string,
  assuranceRequirement: string,
  hasVerificationCondition: bool,
  receiptCount: nat,
  attestationCount: nat
)

/** The pure projection of ONE obligation: allowlisted fields only. */
function ProjectItem(o: Obligation): ProjectedObligation {
  ProjectedObligation(
    o.itemId,
    o.hasParent,
    o.parentItemId,
    o.state,
    o.assuranceRequirement,
    o.verificationCondition != "",
    o.receiptCount,
    o.attestationCount)
}

function ProjectAll(items: seq<Obligation>): seq<ProjectedObligation> {
  if |items| == 0 then []
  else [ProjectItem(items[0])] + ProjectAll(items[1..])
}

function Project(items: seq<Obligation>): seq<ProjectedObligation> {
  if |items| <= MaxItems then ProjectAll(items) else ProjectAll(items[..MaxItems])
}

/** Helper: ProjectAll preserves length and is pointwise the pure projection. */
lemma ProjectAllProperties(items: seq<Obligation>)
  ensures |ProjectAll(items)| == |items|
  ensures forall i :: 0 <= i < |items| ==> ProjectAll(items)[i] == ProjectItem(items[i])
{
  if |items| == 0 {
  } else {
    ProjectAllProperties(items[1..]);
    assert ProjectAll(items) == [ProjectItem(items[0])] + ProjectAll(items[1..]);
    assert forall i :: 1 <= i < |items| ==> ProjectAll(items)[i] == ProjectAll(items[1..])[i - 1];
  }
}

/** F5 — ALLOWLIST + MINIMIZATION + BOUNDED CARDINALITY. */
lemma F5_AllowlistAndBound(items: seq<Obligation>)
  ensures |Project(items)| <= MaxItems
  ensures |Project(items)| == if |items| <= MaxItems then |items| else MaxItems
  ensures forall i :: 0 <= i < |Project(items)| ==>
    Project(items)[i].itemId == items[i].itemId
{
  ProjectAllProperties(items);
  if |items| <= MaxItems {
    assert Project(items) == ProjectAll(items);
  } else {
    ProjectAllProperties(items[..MaxItems]);
    assert Project(items) == ProjectAll(items[..MaxItems]);
    assert forall i :: 0 <= i < MaxItems ==> items[..MaxItems][i] == items[i];
  }
}

/** F6 — EVIDENCE-STATUS FIDELITY: the state token is copied, never promoted. */
lemma F6_StatusFidelity(items: seq<Obligation>)
  ensures |Project(items)| <= |items|
  ensures forall i :: 0 <= i < |items| && i < |Project(items)| ==>
    Project(items)[i].state == items[i].state
{
  ProjectAllProperties(items);
  if |items| <= MaxItems {
    assert Project(items) == ProjectAll(items);
    assert |Project(items)| == |items|;
    assert forall i :: 0 <= i < |Project(items)| ==> Project(items)[i] == ProjectItem(items[i]);
  } else {
    assert |items| > MaxItems;
    ProjectAllProperties(items[..MaxItems]);
    assert Project(items) == ProjectAll(items[..MaxItems]);
    assert |Project(items)| == MaxItems;
    assert forall i :: 0 <= i < MaxItems ==> items[..MaxItems][i] == items[i];
    assert forall i :: 0 <= i < MaxItems ==> Project(items)[i] == ProjectItem(items[i]);
  }
}

/** F7 — POSITIVE CONTROL / NON-VACUITY: an authorized admission is reachable. */
function AuthorizedFacts(v: View): AuthorityFacts {
  AuthorityFacts(true, true, Active, SomeView(v), SomeView(v))
}

lemma F7_PositiveControl()
  ensures Decide(AuthorizedFacts(LedgerState)) == Admitted
  ensures exists items: seq<Obligation> :: |items| == 1 && |Project(items)| == 1
{
  var items: seq<Obligation> :=
    [Obligation("root", "", false, "pending", "semantic_attestation", "t", "n", "s", "c", 0, 0)];
  assert |Project(items)| == 1;
}
