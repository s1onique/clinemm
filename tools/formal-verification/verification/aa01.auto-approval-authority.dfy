// ACT-CLINEMM-VTK-AA-01-C1 — AUTO-APPROVAL AUTHORITY AND AUTHORIZATION CONSERVATION
//
// Hand-authored deterministic state-machine model of the ordinary-command
// authorization authority (task-scoped auto-approval for `run_commands`).
//
// This model is written INDEPENDENTLY of the production implementation: the
// lemmas state what MUST hold, not what the code happens to do. It is the
// formal oracle; production correspondence is established separately.
//
// SPECIFICATION CATEGORIES (kept separate so a predicate is never asked to carry
// a property it cannot express):
//
//   CONTEXT CONSERVATION        Compose (base -> effective mode) preserves the
//                               host-produced workspace/path evidence and the
//                               independent restrictions without fabricating,
//                               widening, or manufacturing a grant.
//   TOTAL DECISION FUNCTION     Decide (AutoGrant | AskOperator | Deny), with
//                               explicit policy precedence.
//   TRANSITION RELATIONS        AdmitAndDecide / ConsumeResponse / Dispatch /
//                               Revoke / Projection, each total and
//                               state-invariant preserving.
//   LIFECYCLE INVARIANTS        Valid (step preservation + structural exclusion).
//   CONDITIONAL PROGRESS        AA10 (dispatch enabledness after a valid
//                               auto-grant; environment fairness is an
//                               explicit declared assumption, not a theorem).
//
// REFINEMENT OF THE MODEL (honest boundary):
//   - `Context` abstracts the supported facts. Concrete parser/realpath facts of
//     production are qualified separately by executable correspondence tests.
//   - "Freshness" is a boolean fact in the response (`Response.fresh`); the
//     production freshness domain (epoch/task binding) is represented by the
//     explicit `ownerTask`/`ownerEpoch` fields plus the state's active identity.
//   - Dispatch linearization: `Dispatch` is the single irreversible admission.
//     Post-dispatch revocation is modelled as a no-op on the dispatch record
//     (the existing contract: cancellation after admission does not claim the
//     execution did not happen).
//
// TRUST BOUNDARY: this file, Dafny 4.11, Boogie and the effective SMT solver.
// There is no `assume`, no `{:axiom}`, no `{:verify false}` and no bodyless
// declaration in this file; the canonical gate audits that mechanically.

// ------------------------------------------------------------------ context

datatype Mode = Manual | SafeOnly | All

datatype PathEvidence = Present | Missing | Invalid

/**
 * The abstract authorization context. Every field is an EXPLICIT fact; there is
 * no single "safe" boolean that could hide a failed boundary.
 */
datatype Context = Context(
  mode: Mode,
  overrideValid: bool,          // a valid task-scoped ALL override bound to this task
  modelRequiresApproval: bool,  // model `requires_approval` advisory hint
  workspaceRootsPresent: bool,  // host-produced canonical workspace roots
  cwdPresent: bool,             // host-produced canonical cwd
  pathEvidence: PathEvidence,   // host-produced realpath path authority evidence
  pathBearing: bool,            // command carries a path operand (R0 rule class)
  tempRootValid: bool,          // reviewed temp authority evidence (mktemp)
  requiresTempEvidence: bool,   // command is in a host-evidence-bound rule class
  allowRuleMatch: bool,         // a host safe rule matched (safe-only path)
  denyRule: bool,               // independent hard host DENY
  independentRequirement: bool, // separate operator authorization still required
  eligible: bool                // policy-eligible ordinary command
)

datatype Decision = AutoGrant | AskOperator | Deny

/**
 * AA01 COMPOSITION. Changing the effective mode (manual base -> valid task ALL)
 * preserves the host-produced workspace/path evidence and the independent
 * restrictions, and does not fabricate evidence. A valid ALL override sets
 * mode=All and suppresses the model advisory hint (the user explicitly opted
 * into ALL); it never touches the deny rule or the independent requirement.
 * An INVALID/stale override is a no-op on the context (the override is ignored).
 */
function Compose(base: Context, overrideValid: bool): Context
{
  if !overrideValid then
    base
  else
    Context(
      All,
      true,
      false,
      base.workspaceRootsPresent,
      base.cwdPresent,
      base.pathEvidence,
      base.pathBearing,
      base.tempRootValid,
      base.requiresTempEvidence,
      base.allowRuleMatch,
      base.denyRule,
      base.independentRequirement,
      base.eligible)
}

/**
 * TOTAL DECISION FUNCTION with explicit precedence:
 *   1. independent hard deny          -> Deny (absorbing; never convertible)
 *   2. not policy-eligible            -> AskOperator (fail closed)
 *   3. path-bearing missing/bad evidence -> AskOperator (never invented)
 *   4. independent operator requirement -> AskOperator (explicit permission)
 *   5. model advisory hint            -> AskOperator (escalation only)
 *   6. effective mode ALL             -> AutoGrant
 *   7. safe-only + host rule match    -> AutoGrant
 *   8. otherwise                      -> AskOperator
 */
function Decide(c: Context): Decision
{
  if c.denyRule then Deny
  else if !c.eligible then AskOperator
  else if c.pathBearing && (c.pathEvidence != Present || !c.workspaceRootsPresent || !c.cwdPresent) then
    AskOperator
  else if c.requiresTempEvidence && !c.tempRootValid then AskOperator
  else if c.independentRequirement then AskOperator
  else if c.modelRequiresApproval then AskOperator
  else if c.mode == All then AutoGrant
  else if c.mode == SafeOnly && c.allowRuleMatch then AutoGrant
  else AskOperator
}

// ------------------------------------------------------------- identifiers

datatype Occurrence = Occurrence(
  occId: int,       // stable command occurrence identity (unique even for equal text)
  text: int,        // operation fingerprint (equal command text collides here)
  ownerTask: int,   // owning task identity
  ownerEpoch: int   // owning execution epoch
)

datatype GrantKind = AutoGrantKind | ManualGrantKind

datatype Response = Response(
  occurrence: Occurrence,
  approve: bool,
  ownerTask: int,
  ownerEpoch: int,
  isFresh: bool
)


// -------------------------------------------------------------------- state

datatype State = State(
  admitted: set<Occurrence>,
  autoGranted: set<Occurrence>,
  manualGranted: set<Occurrence>,
  pending: set<Occurrence>,
  dispatched: set<Occurrence>,
  revoked: set<Occurrence>,
  activeTask: int,
  activeEpoch: int
)

function Authorized(st: State): set<Occurrence>
{
  st.autoGranted + st.manualGranted
}

/**
 * The lifecycle invariant. Every transition lemma preserves it.
 */
ghost predicate Valid(st: State)
{
  // an auto-granted occurrence NEVER owns a pending manual obligation (AA04)
  (forall o :: o in st.autoGranted ==> o !in st.pending) &&
  // pending, granted and dispatched are disjoint from the invalid shapes
  (forall o :: o in st.pending ==> o !in st.dispatched && o !in st.autoGranted && o !in st.manualGranted) &&
  (forall o :: o in st.manualGranted ==> o !in st.autoGranted) &&
  // every dispatch admission carries a grant and was not revoked before dispatch
  (forall o :: o in st.dispatched ==> (o in st.autoGranted || o in st.manualGranted) && o !in st.revoked) &&
  // grants and pending obligations exist only for admitted occurrences
  (forall o :: (o in st.autoGranted || o in st.manualGranted || o in st.pending) ==> o in st.admitted) &&
  // revoked occurrences carry no live grant or pending obligation
  (forall o :: o in st.revoked ==> o !in st.autoGranted && o !in st.manualGranted && o !in st.pending)
}

/** Mutation freedom: the initial state is empty and bound to (task, epoch). */
function InitialState(task: int, epoch: int): State
{
  State({}, {}, {}, {}, {}, {}, task, epoch)
}

predicate IsActive(st: State, o: Occurrence)
{
  o.ownerTask == st.activeTask && o.ownerEpoch == st.activeEpoch
}

// -------------------------------------------------------------- transitions

/**
 * Admit an occurrence and register the decided authority:
 *   AutoGrant    -> autoGranted (NEVER a pending manual obligation)
 *   AskOperator  -> pending (owned manual obligation)
 *   Deny         -> admitted only (no grant, no pending, no dispatch)
 */
function AdmitAndDecide(st: State, o: Occurrence, c: Context): State
{
  var st1 := st.(admitted := st.admitted + {o});
  if Decide(c) == AutoGrant then
    st1.(autoGranted := st1.autoGranted + {o})
  else if Decide(c) == AskOperator then
    st1.(pending := st1.pending + {o})
  else
    st1
}

/**
 * Whether a response is a VALID matching approval for occurrence `o`:
 * same occurrence, approve=true, same owner task and epoch as the occurrence
 * AND as the live state, fresh, and `o` is currently owned-pending.
 * Foreign, stale, duplicate, mismatched or rejecting responses are not valid.
 */
predicate ValidResponse(st: State, o: Occurrence, r: Response)
{
  r.occurrence == o &&
  r.approve &&
  r.ownerTask == o.ownerTask && r.ownerEpoch == o.ownerEpoch &&
  r.ownerTask == st.activeTask && r.ownerEpoch == st.activeEpoch &&
  r.isFresh &&
  o in st.pending &&
  o !in st.autoGranted &&
  o !in st.manualGranted &&
  o !in st.revoked
}

/**
 * Consume an operator response. A valid matching approval settles the pending
 * obligation into a manual grant; EVERY other response is inert (rejection is
 * not approval; duplicate settlement cannot double-state; foreign/stale cannot
 * authorize another subject).
 */
function ConsumeResponse(st: State, o: Occurrence, r: Response): State
{
  if ValidResponse(st, o, r) then
    st.(pending := st.pending - {o}, manualGranted := st.manualGranted + {o})
  else
    st
}

/** Whether an irreversible dispatch may be admitted for `o`. */
predicate DispatchPermitted(st: State, o: Occurrence)
{
  o in Authorized(st) &&
  o !in st.dispatched &&
  o !in st.revoked &&
  IsActive(st, o)
}

/** Irreversible execution admission. Total; inert when not permitted. */
function Dispatch(st: State, o: Occurrence): State
{
  if DispatchPermitted(st, o) then
    st.(dispatched := st.dispatched + {o})
  else
    st
}

/**
 * Revocation/cancellation. Before the dispatch linearization it removes the
 * grant and the pending obligation; AFTER a dispatch admission it is a no-op on
 * the dispatch record (the execution happened; the existing cancellation
 * contract governs the running job, not the admission record).
 */
function Revoke(st: State, o: Occurrence): State
{
  if o in st.dispatched then
    st
  else
    st.(revoked := st.revoked + {o},
       pending := st.pending - {o},
       autoGranted := st.autoGranted - {o},
       manualGranted := st.manualGranted - {o})
}

/** Operator-facing projection: the owned pending obligations of the viewer. */
function Projected(st: State, viewerTask: int, viewerEpoch: int): set<Occurrence>
{
  set o | o in st.pending && o.ownerTask == viewerTask && o.ownerEpoch == viewerEpoch :: o
}

// -------------------------------------------------------- context lemmas

/** AA01 — COMPOSITION CONSERVES the applicable host evidence and restrictions. */
lemma AA01_CompositionConserves(base: Context, overrideValid: bool)
  ensures var c := Compose(base, overrideValid);
    c.workspaceRootsPresent == base.workspaceRootsPresent &&
    c.cwdPresent == base.cwdPresent &&
    c.pathEvidence == base.pathEvidence &&
    c.pathBearing == base.pathBearing &&
    c.tempRootValid == base.tempRootValid &&
    c.requiresTempEvidence == base.requiresTempEvidence &&
    c.denyRule == base.denyRule &&
    c.independentRequirement == base.independentRequirement &&
    c.eligible == base.eligible
{
}

/** AA01 — a valid task ALL with an eligible ordinary command auto-grants. */
lemma AA01_AutoGrantUnderValidAll(base: Context)
  requires base.eligible
  requires !base.denyRule
  requires !base.independentRequirement
  requires !base.pathBearing || (base.pathEvidence == Present && base.workspaceRootsPresent && base.cwdPresent)
  requires !base.requiresTempEvidence || base.tempRootValid
  ensures Decide(Compose(base, true)) == AutoGrant
{
}

/** AA01 — an invalid/stale override cannot manufacture a grant from manual. */
lemma AA01_StaleOverrideNoGrant(base: Context)
  requires base.mode == Manual
  requires base.eligible && !base.denyRule && !base.independentRequirement
  requires !base.modelRequiresApproval
  ensures Decide(Compose(base, false)) == AskOperator
{
}

/** AA01 — a manual base without a valid ALL override still asks. */
lemma AA01_ManualBaseAsks(base: Context)
  requires base.mode == Manual && base.eligible
  requires !base.denyRule
  requires !base.modelRequiresApproval
  ensures Decide(base) == AskOperator
{
}

/** AA01 / AA02 — missing or invalid path evidence never becomes a grant. */
lemma AA01_MissingEvidenceNeverGrants(base: Context, overrideValid: bool)
  requires !base.denyRule
  requires base.pathBearing
  requires base.pathEvidence == Missing || base.pathEvidence == Invalid
  ensures Decide(Compose(base, overrideValid)) == AskOperator
{
}

/** AA01 — composition never turns missing workspace evidence into an invented one. */
lemma AA01_NoEvidenceFabrication(base: Context)
  requires !base.denyRule
  requires base.pathBearing && (!base.workspaceRootsPresent || !base.cwdPresent)
  ensures Decide(Compose(base, true)) == AskOperator
{
}

/** AA01 — the model advisory hint alone cannot defeat a valid task ALL. */
lemma AA01_ModelHintCannotDefeatAll(base: Context)
  requires base.eligible && !base.denyRule && !base.independentRequirement
  requires !base.pathBearing || (base.pathEvidence == Present && base.workspaceRootsPresent && base.cwdPresent)
  requires !base.requiresTempEvidence || base.tempRootValid
  requires base.modelRequiresApproval
  ensures Decide(Compose(base, true)) == AutoGrant
{
}

/** AA01 — a model hint in manual mode can only escalate, never grant. */
lemma AA01_ModelHintEscalates(base: Context)
  requires base.eligible && base.mode == Manual && base.modelRequiresApproval
  requires !base.denyRule
  ensures Decide(base) == AskOperator
{
}

// ------------------------------------------------------- decision lemmas

/** AA02 — an independent hard deny is absorbing under ANY override. */
lemma AA02_HardDenyAbsorbing(base: Context, overrideValid: bool)
  requires base.denyRule
  ensures Decide(Compose(base, overrideValid)) == Deny
{
}

/** AA02 — an independent requirement is preserved under ALL (cannot be waived). */
lemma AA02_IndependentRequirementPreserved(base: Context)
  requires base.independentRequirement && base.eligible
  requires !base.denyRule
  ensures Decide(Compose(base, true)) == AskOperator
{
}

/** AA02 — a hard deny is never converted to an executable grant by Decide. */
lemma AA02_DenyNotGrantable(c: Context)
  requires Decide(c) == Deny
  ensures Decide(c) != AutoGrant
{
}

/** AA02 — missing mandatory evidence never becomes an executable grant. */
lemma AA02_MissingMandatoryNotGrantable(c: Context)
  requires c.eligible && c.pathBearing && c.pathEvidence != Present
  ensures Decide(c) != AutoGrant
{
}

/** AA03 — an independent requirement yields a legitimate manual obligation. */
lemma AA03_ManualOutcomeIsAsk(c: Context)
  requires !c.denyRule && c.eligible && c.independentRequirement
  ensures Decide(c) == AskOperator
{
}

// ----------------------------------------------------- transition lemmas

/** Step preservation: the initial state satisfies Valid. */
lemma InitSatisfiesValid(task: int, epoch: int)
  ensures Valid(InitialState(task, epoch))
{
}

/** Step preservation: AdmitAndDecide preserves Valid. */
lemma AdmitPreservesValid(st: State, o: Occurrence, c: Context)
  requires Valid(st)
  requires o !in st.admitted
  requires IsActive(st, o)
  requires o !in st.revoked
  ensures Valid(AdmitAndDecide(st, o, c))
{
}

/** AA03 — a manual-required occurrence creates an owned pending obligation. */
lemma AA03_ManualCreatesOwnedPending(st: State, o: Occurrence, c: Context)
  requires Valid(st) && o !in st.admitted && IsActive(st, o) && o !in st.revoked
  requires Decide(c) == AskOperator
  ensures var st1 := AdmitAndDecide(st, o, c);
    o in st1.pending && o !in st1.autoGranted && o !in st1.manualGranted && o !in st1.dispatched
{
}

/** AA04 — AutoGrant NEVER creates an own manual approval obligation. */
lemma AA04_AutoGrantNoOwnPending(st: State, o: Occurrence, c: Context)
  requires Valid(st) && o !in st.admitted && IsActive(st, o) && o !in st.revoked
  requires Decide(c) == AutoGrant
  ensures var st1 := AdmitAndDecide(st, o, c);
    o in st1.autoGranted && o !in st1.pending && o !in st1.manualGranted && o !in st1.dispatched
{
}

/** AA04 — a DENY outcome records neither grant nor pending obligation. */
lemma AA04_DenyRecordsNothing(st: State, o: Occurrence, c: Context)
  requires Valid(st) && o !in st.admitted && IsActive(st, o)
  requires Decide(c) == Deny
  ensures var st1 := AdmitAndDecide(st, o, c);
    o in st1.admitted && o !in st1.autoGranted && o !in st1.manualGranted && o !in st1.pending
{
}

/** Step preservation: ConsumeResponse preserves Valid. */
lemma ConsumePreservesValid(st: State, o: Occurrence, r: Response)
  requires Valid(st)
  ensures Valid(ConsumeResponse(st, o, r))
{
}

/** AA05 — a valid matching approval transitions pending -> manual grant. */
lemma AA05_ValidResponseGrants(st: State, o: Occurrence, r: Response)
  requires Valid(st)
  requires ValidResponse(st, o, r)
  ensures var st1 := ConsumeResponse(st, o, r);
    o in st1.manualGranted && o !in st1.pending && Valid(st1)
{
}

/** AA06 — ANY non-valid response (foreign/stale/duplicate/mismatch/reject) is inert. */
lemma AA06_InvalidResponseInert(st: State, o: Occurrence, r: Response)
  requires Valid(st)
  requires !ValidResponse(st, o, r)
  ensures ConsumeResponse(st, o, r) == st
{
}

/** AA06 — a response for another occurrence cannot authorize `o`. */
lemma AA06_ForeignOccurrenceInert(st: State, o: Occurrence, other: Occurrence, r: Response)
  requires Valid(st)
  requires r.occurrence == other && other != o
  ensures ConsumeResponse(st, o, r) == st
{
}

/** AA06 — stale task/epoch binding makes a response invalid. */
lemma AA06_StaleBindingInert(st: State, o: Occurrence, r: Response)
  requires Valid(st)
  requires r.ownerTask != st.activeTask || r.ownerEpoch != st.activeEpoch
  ensures ConsumeResponse(st, o, r) == st
{
}

/** AA05 — dispatch requires a valid grant for the occurrence. */
lemma AA05_DispatchRequiresValidGrant(st: State, o: Occurrence)
  requires Valid(st)
  requires DispatchPermitted(st, o)
  ensures var st1 := Dispatch(st, o);
    o in st1.dispatched && (o in st1.autoGranted || o in st1.manualGranted) && Valid(st1)
{
}

/** Step preservation: Dispatch preserves Valid. */
lemma DispatchPreservesValid(st: State, o: Occurrence)
  requires Valid(st)
  ensures Valid(Dispatch(st, o))
{
}

/** AA07 — at most one dispatch admission per authorized occurrence. */
lemma AA07_AtMostOneDispatch(st: State, o: Occurrence)
  requires Valid(st)
  requires DispatchPermitted(st, o)
  ensures var st1 := Dispatch(st, o);
    st1.dispatched == st.dispatched + {o} && !DispatchPermitted(st1, o)
{
}

/** AA07 — distinct occurrences with equal command text are never coalesced. */
lemma AA07_DistinctSameTextNotCoalesced(st: State, o1: Occurrence, o2: Occurrence, c: Context)
  requires Valid(st) && o1 !in st.admitted && o2 !in st.admitted
  requires IsActive(st, o1) && IsActive(st, o2)
  requires o1 !in st.revoked && o2 !in st.revoked
  requires o1.occId != o2.occId && o1.text == o2.text
  requires Decide(c) == AutoGrant
  ensures var st1 := AdmitAndDecide(AdmitAndDecide(st, o1, c), o2, c);
    o1 in st1.autoGranted && o2 in st1.autoGranted && o1 != o2 && Valid(st1)
{
}

/** Step preservation: Revoke preserves Valid. */
lemma RevokePreservesValid(st: State, o: Occurrence)
  requires Valid(st)
  ensures Valid(Revoke(st, o))
{
}

/** AA08 — pre-dispatch revocation prevents later use of the invalid grant. */
lemma AA08_PreDispatchRevokeBlocks(st: State, o: Occurrence)
  requires Valid(st) && o !in st.dispatched
  ensures var st1 := Revoke(st, o);
    !DispatchPermitted(st1, o) && o !in st1.dispatched && o !in st1.pending &&
    o !in st1.autoGranted && o !in st1.manualGranted && Valid(st1)
{
}

/** AA08 — pre-dispatch revocation after a pending obligation clears the obligation. */
lemma AA08_PreDispatchRevokeClearsPending(st: State, o: Occurrence, c: Context)
  requires Valid(st) && o !in st.admitted && IsActive(st, o) && o !in st.revoked
  requires Decide(c) == AskOperator
  ensures var st1 := Revoke(AdmitAndDecide(st, o, c), o);
    o !in st1.pending && o !in st1.autoGranted && o !in st1.manualGranted && !DispatchPermitted(st1, o)
{
}

/** AA08 — revocation AFTER dispatch admission does not erase the dispatch record. */
lemma AA08_PostDispatchRevokeKeepsDispatch(st: State, o: Occurrence)
  requires Valid(st)
  requires DispatchPermitted(st, o)
  ensures var st1 := Revoke(Dispatch(st, o), o);
    o in st1.dispatched && o !in st1.pending && Valid(st1)
{
}

/** AA09 — projection shows exactly the owned pending obligations of the viewer. */
lemma AA09_ProjectionIsOwnedPending(st: State, task: int, epoch: int, o: Occurrence)
  requires Valid(st)
  ensures (o in Projected(st, task, epoch)) <==>
    (o in st.pending && o.ownerTask == task && o.ownerEpoch == epoch)
{
}

/** AA09 — an auto-granted occurrence creates no own pending projection. */
lemma AA09_AutoGrantNoProjectedOwnPending(st: State, o: Occurrence, c: Context, t: int, e: int)
  requires Valid(st) && o !in st.admitted && IsActive(st, o) && o !in st.revoked
  requires Decide(c) == AutoGrant
  ensures var st1 := AdmitAndDecide(st, o, c);
    o !in Projected(st1, t, e) && o !in st1.pending
{
}

/** AA09 — ConsumeResponse of a foreign occurrence does not disturb another pending. */
lemma AA09_IndependentPendingSurvivesForeignResponse(st: State, o: Occurrence, r: Response)
  requires Valid(st)
  requires !ValidResponse(st, o, r)
  ensures ConsumeResponse(st, o, r) == st
{
}

/** AA09 — dispatching an auto occurrence preserves an independent pending occurrence. */
lemma AA09_IndependentPendingSurvivesAutoDispatch(st: State, auto: Occurrence, other: Occurrence,
                                                 task: int, epoch: int)
  requires Valid(st)
  requires DispatchPermitted(st, auto)
  requires other in st.pending && other != auto
  ensures var st1 := Dispatch(st, auto);
    other in st1.pending && (other in Projected(st1, task, epoch) <==>
      (other.ownerTask == task && other.ownerEpoch == epoch))
{
}

/** AA10 — conditional progress: a valid auto-grant enables the next dispatch. */
lemma AA10_AutoGrantEnablesDispatch(st: State, o: Occurrence, c: Context)
  requires Valid(st) && o !in st.admitted && IsActive(st, o) && o !in st.revoked
  requires Decide(c) == AutoGrant
  ensures var st1 := AdmitAndDecide(st, o, c);
    DispatchPermitted(st1, o) && o !in st1.pending && o !in st1.manualGranted &&
    (var st2 := Dispatch(st1, o); o in st2.dispatched && Valid(st2))
{
}

/** AA10 — dispatch of an auto-granted occurrence needs no operator response. */
lemma AA10_DispatchNeedsNoResponse(st: State, o: Occurrence, c: Context)
  requires Valid(st) && o !in st.admitted && IsActive(st, o) && o !in st.revoked
  requires Decide(c) == AutoGrant
  ensures var st1 := Dispatch(AdmitAndDecide(st, o, c), o);
    o in st1.dispatched && o !in st1.pending
{
}

// ------------------------------------------------------------ reachability

/** A reachable AutoGrant configuration exists (non-vacuity positive witness). */
method WitnessAutoGrant() returns (st: State)
  ensures Valid(st)
  ensures exists o :: o in st.autoGranted && o in st.dispatched
{
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, false, false, true);
  var o := Occurrence(1, 42, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, Compose(c, true));
  var s2 := Dispatch(s1, o);
  assert Valid(s0);
  assert Valid(s1);
  assert Valid(s2);
  st := s2;
}

/** A reachable manual-wait configuration exists (non-vacuity). */
method WitnessManualWait() returns (st: State)
  ensures Valid(st)
  ensures exists o :: o in st.pending && o !in st.autoGranted && o !in st.dispatched
{
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, false, false, true);
  var o := Occurrence(2, 43, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c);
  assert Valid(s1);
  st := s1;
}

/** A reachable valid manual approval + dispatch exists (non-vacuity). */
method WitnessManualApprovalDispatch() returns (st: State)
  ensures Valid(st)
  ensures exists o :: o in st.manualGranted && o in st.dispatched
{
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, false, false, true);
  var o := Occurrence(3, 44, 7, 1);
  var r := Response(o, true, 7, 1, true);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c);
  var s2 := ConsumeResponse(s1, o, r);
  var s3 := Dispatch(s2, o);
  assert Valid(s1);
  assert Valid(s2);
  assert Valid(s3);
  st := s3;
}

/** A reachable denial exists (non-vacuity negative witness). */
method WitnessDeny() returns (st: State)
  ensures Valid(st)
  ensures exists o :: o in st.admitted && o !in st.autoGranted && o !in st.manualGranted && o !in st.pending
{
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, true, false, true);
  var o := Occurrence(4, 45, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, Compose(c, true));
  assert Valid(s1);
  st := s1;
}

/** A reachable pre-dispatch revocation exists (non-vacuity). */
method WitnessPreDispatchRevoke() returns (st: State)
  ensures Valid(st)
  ensures exists o :: o in st.revoked && o !in st.dispatched && o !in st.autoGranted
{
  var c := Context(Manual, false, false, true, true, Present, true, true, false, true, false, false, true);
  var o := Occurrence(5, 46, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, Compose(c, true));
  var s2 := Revoke(s1, o);
  assert Valid(s1);
  assert Valid(s2);
  st := s2;
}

/**
 * A reachable concurrent-independent-pending configuration exists: two distinct
 * occurrences with equal text, one auto-dispatched while the other stays
 * pending (non-vacuity for AA07/AA09).
 */
method WitnessIndependentPendingSurvivesDispatch() returns (st: State)
  ensures Valid(st)
  ensures exists a: Occurrence, b: Occurrence :: a != b && a.text == b.text && a in st.dispatched && b in st.pending
{
  var cAuto := Context(Manual, false, false, true, true, Present, false, true, false, true, false, false, true);
  var cAsk := Context(Manual, false, false, true, true, Present, true, true, true, false, false, false, true);
  var a := Occurrence(10, 99, 7, 1);
  var b := Occurrence(11, 99, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, a, Compose(cAuto, true));
  var s2 := AdmitAndDecide(s1, b, cAsk);
  var s3 := Dispatch(s2, a);
  assert Valid(s1);
  assert Valid(s2);
  assert Valid(s3);
  st := s3;
}

