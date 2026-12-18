// ACT-CLINEMM-VTK-AA-01-C3 — AUTO-APPROVAL AUTHORITY CONTRACT (REFINED, W0.2)
//
// Hand-authored deterministic state-machine model of the ordinary-command
// authorization authority (task-scoped auto-approval for `run_commands`).
// Written INDEPENDENTLY of the production implementation: the lemmas state
// what MUST hold, not what the code happens to do. Production correspondence
// is a separate C3 obligation.
//
// C3 W0.2 BOUNDED PRECEDENCE CORRECTION (combined-constraint counterexample):
//   * The C2 `Decide` evaluated the waivable ordinary ASK conditions
//     (!eligible, unbound path evidence, missing temp evidence) BEFORE the
//     non-waivable `independentRequirement`, so an ordinary matching YES could
//     grant and dispatch an occurrence that still carried an unfulfilled
//     independent requirement. The independent requirement now sits directly
//     after the absorbing hard deny and cannot be shadowed by ANY ordinary
//     fact (eligibility, path evidence, temp evidence, model hint, mode).
//   * Separate authority is a NECESSARY PREREQUISITE, not an automatic grant
//     of unrelated missing ordinary conditions: `SatisfyRequirement` consults
//     the residual ordinary decision recorded at admission and either
//     satisfies the requirement into `separateGranted` (residual AutoGrant) or
//     re-admits the obligation as an ordinary `pending` obligation with an
//     interaction revision (residual OrdinaryAsk) so appropriate ordinary
//     authorization is still required before dispatch.
//   * `ESatisfy` remains an ABSTRACT premise/event (separate authenticated
//     authority ingress is abstract-only; production correspondence for it is
//     explicitly excluded in the C3 evidence).
//
// C2 REFINEMENT (source-to-contract map in evidence dir):
//   * authority classes retained: AutoGrant | OrdinaryAsk | BlockedAsk | Deny
//   * matching rejection SETTLES the pending obligation (terminal)
//   * ordinary manual YES satisfies only the ordinary-waivable class
//   * admission is total and guarded (no unguarded `requires` on the public
//     transition): stale / re-admitted / revoked / key-substituted attempts
//     are refused and produce no authority
//   * context carries real abstract root/cwd/operand identity, not only
//     presence bits; evidence is BOUND
//   * freshness DERIVED from state (interaction revision), not a supplied bool
//   * dispatch emits a distinct event (sequence log) so cardinality is visible
//   * activeTask/activeEpoch can change and stale responses are inert after
//   * projection is read-only; a stale publication cannot supersede current
//
// TRUST BOUNDARY: this file, Dafny 4.11, Boogie and the effective SMT solver.
// No `assume`, no `{:axiom}`, no `{:verify false}`, no `expect`, no bodyless
// declaration in this file; the producer audits that mechanically.

// ------------------------------------------------------------------ context

datatype Mode = Manual | SafeOnly | All

/**
 * Host-produced path authority evidence. `Evidence` is BOUND to the exact
 * canonical root identity set, the canonical cwd identity and the operation
 * operand identity it was produced for (production:
 * `buildPathAuthorityEvidence`). A presence bit cannot express root/evidence
 * substitution; this datatype can.
 */
datatype Evidence =
  | NoEvidence
  | Evidence(roots: set<int>, cwd: int, operand: int)

/** The abstract authorization context: every field is an EXPLICIT fact. */
datatype Context = Context(
  mode: Mode,
  overrideValid: bool,          // valid task-scoped ALL override bound to this task
  modelRequiresApproval: bool,  // model `requires_approval` advisory hint
  roots: set<int>,              // canonical workspace root identities
  cwd: int,                     // canonical cwd identity
  cwdPresent: bool,             // a canonical cwd was produced
  evidence: Evidence,           // host-produced realpath path authority evidence
  pathBearing: bool,            // command carries a path operand (R0 rule class)
  tempEvidenceValid: bool,      // reviewed temp authority evidence (mktemp)
  requiresTempEvidence: bool,   // command is in a host-evidence-bound rule class
  allowRuleMatch: bool,         // a host safe rule matched (mode-dependent)
  denyRule: bool,               // independent hard host DENY
  independentRequirement: bool, // separate authenticated authority still required
  eligible: bool,               // policy-eligible ordinary command
  operand: int                  // operation path-operand identity
)

/**
 * Evidence BOUND: same root identity set, same cwd identity, same operand
 * identity, non-empty root set and a present cwd. Substitution or widening of
 * any of the three makes `EvidenceBound` false.
 */
predicate EvidenceBound(c: Context)
{
  if c.evidence.NoEvidence? then
    false
  else
    c.evidence.roots == c.roots &&
    c.evidence.cwd == c.cwd &&
    c.evidence.operand == c.operand &&
    c.cwdPresent &&
    c.roots != {}
}

/** Reason class retained on the decision (source-equivalent classification). */
datatype Reason =
  | RHardDeny
  | RNotEligible
  | RPathEvidence
  | RTempEvidence
  | RIndependent
  | RModelHint
  | RModeManual
  | RSafeFallthrough

/**
 * DECISION WITH RETAINED AUTHORITY CLASS:
 *   AutoGrant   — eligible ordinary auto-grant (no human interaction)
 *   OrdinaryAsk — ordinary manual obligation; a matching manual YES satisfies it
 *   BlockedAsk  — requirement-blocked obligation; an ordinary manual YES
 *                 CANNOT satisfy it (only separate authenticated authority)
 *   Deny        — absorbing hard deny (no interaction is created)
 */
datatype Decision =
  | AutoGrant
  | OrdinaryAsk(reason: Reason)
  | BlockedAsk(reason: Reason)
  | Deny(reason: Reason)

/**
 * AA01 COMPOSITION. Changing the effective mode (manual base -> valid task
 * ALL) preserves the host-produced root identity set, the cwd identity, the
 * bound path evidence, the path/temp rule class facts, the hard deny and the
 * independent requirement, and does not fabricate evidence.
 *
 * `ruleMatchAfter` models the MODE-DEPENDENT host allow-rule composition (the
 * ALL projection consults the DEFAULT allow-rule set, so a match may appear
 * that did not exist on the manual base). Rule composition is NOT claimed to
 * be conserved; evidence and authority facts are.
 *
 * An INVALID/stale override is a no-op on the context.
 */
function Compose(base: Context, overrideValid: bool, ruleMatchAfter: bool): Context
{
  if !overrideValid then
    base
  else
    Context(
      All,
      true,
      false,
      base.roots,
      base.cwd,
      base.cwdPresent,
      base.evidence,
      base.pathBearing,
      base.tempEvidenceValid,
      base.requiresTempEvidence,
      ruleMatchAfter,
      base.denyRule,
      base.independentRequirement,
      base.eligible,
      base.operand)
}

/**
 * TOTAL DECISION FUNCTION with explicit precedence:
 *   1. independent hard deny             -> Deny            (absorbing)
 *   2. independent authority required    -> BlockedAsk      (NOT waivable; cannot be
 *                                                            shadowed by any ordinary
 *                                                            ASK, model hint, eligibility,
 *                                                            path or temp fact)
 *   3. not policy-eligible               -> OrdinaryAsk     (fail closed)
 *   4. path-bearing, evidence unbound    -> OrdinaryAsk     (never invented)
 *   5. temp evidence required, invalid   -> OrdinaryAsk
 *   6. model advisory hint               -> OrdinaryAsk     (escalation only)
 *   7. effective mode ALL                -> AutoGrant
 *   8. safe-only + host rule match       -> AutoGrant
 *   9. manual mode                       -> OrdinaryAsk
 *  10. safe-only fall-through            -> OrdinaryAsk
 *
 * C3 W0.2: the non-waivable independent requirement was shadowed by waivable
 * ordinary ASK conditions in C2 (eligible/path/temp preceded it). It now sits
 * directly after the absorbing hard deny, so NO ordinary fact can hide it.
 */
function Decide(c: Context): Decision
{
  if c.denyRule then
    Deny(RHardDeny)
  else if c.independentRequirement then
    BlockedAsk(RIndependent)
  else if !c.eligible then
    OrdinaryAsk(RNotEligible)
  else if c.pathBearing && !EvidenceBound(c) then
    OrdinaryAsk(RPathEvidence)
  else if c.requiresTempEvidence && !c.tempEvidenceValid then
    OrdinaryAsk(RTempEvidence)
  else if c.modelRequiresApproval then
    OrdinaryAsk(RModelHint)
  else if c.mode == All then
    AutoGrant
  else if c.mode == SafeOnly && c.allowRuleMatch then
    AutoGrant
  else if c.mode == Manual then
    OrdinaryAsk(RModeManual)
  else
    OrdinaryAsk(RSafeFallthrough)
}

/**
 * RESIDUAL ORDINARY DECISION: the remaining ordinary constraints of a context
 * once the independent requirement has been satisfied separately. Computed by
 * the SAME decision function with `independentRequirement` cleared, so there
 * is no second policy evaluator and no divergence between the two.
 */
function ResidualDecision(c: Context): Decision
{
  Decide(c.(independentRequirement := false))
}

// ------------------------------------------------------------- identifiers

/**
 * OCCURRENCE IDENTITY. `occId` is the stable occurrence identity (distinct for
 * equal command text); `fingerprint` is the operation fingerprint (equal
 * command text collides here); `ownerTask`/`ownerEpoch` bind the occurrence to
 * one task/execution epoch. A key that appears with a DIFFERENT fingerprint is
 * a substitution attempt and is refused by the admission guard.
 */
datatype Occurrence = Occurrence(
  occId: int,
  fingerprint: int,
  ownerTask: int,
  ownerEpoch: int
)

/** Reply kind: approve / reject / non-answer (production `messageResponse`). */
datatype ReplyKind = Approve | Reject | NonAnswer

/**
 * A response carries the occurrence identity it answers, its own owner
 * task/epoch and the interaction revision (`messageTs`-equivalent) it was
 * produced against. Freshness is DERIVED from the state's recorded interaction
 * revision - it is not an externally supplied boolean.
 */
datatype Response = Response(
  occurrence: Occurrence,
  kind: ReplyKind,
  ownerTask: int,
  ownerEpoch: int,
  interactionRevision: int
)

/** The authority class a grant carries. */
datatype GrantClass = AutoClass | ManualClass | SeparateClass

// -------------------------------------------------------------------- state

/**
 * State of the authorization authority. `dispatchLog` is a SEQUENCE: the set
 * `dispatched` cannot express cardinality, the log can (one emitted dispatch
 * event per authorized occurrence).
 */
datatype State = State(
  admitted: set<Occurrence>,
  admittedClass: map<Occurrence, Decision>,   // retained decision class per admitted occurrence
  autoGranted: set<Occurrence>,
  manualGranted: set<Occurrence>,
  separateGranted: set<Occurrence>,
  pending: set<Occurrence>,                    // owned ordinary-waivable obligations
  blocked: set<Occurrence>,                    // requirement-blocked obligations
  blockedResidual: map<Occurrence, Decision>,  // residual ordinary decision recorded at admission
  pendingRev: map<Occurrence, int>,            // interaction revision per pending obligation
  rejected: set<Occurrence>,                   // terminal rejection settlement
  revoked: set<Occurrence>,
  dispatched: set<Occurrence>,
  dispatchLog: seq<Occurrence>,                // emitted dispatch events (ordered)
  projection: set<Occurrence>,                 // read-only published projection
  publicationRev: int,                         // revision of the published projection
  activeTask: int,
  activeEpoch: int
)

function Authorized(st: State): set<Occurrence>
{
  st.autoGranted + st.manualGranted + st.separateGranted
}

function IsActive(st: State, o: Occurrence): bool
{
  o.ownerTask == st.activeTask && o.ownerEpoch == st.activeEpoch
}

/** The initial state is empty, bound to (task, epoch), with no publication. */
function InitialState(task: int, epoch: int): State
{
  State({}, map[], {}, {}, {}, {}, {}, map[], map[], {}, {}, {}, [], {}, 0, task, epoch)
}

/**
 * LIFECYCLE INVARIANT. Every transition lemma preserves it and the trace
 * induction preserves it from the initial state.
 */
ghost predicate Valid(st: State)
{
  // grants, obligations and terminal settlements exist only for admitted occurrences
  (forall o :: (o in st.autoGranted || o in st.manualGranted || o in st.separateGranted ||
                o in st.pending || o in st.blocked || o in st.rejected) ==> o in st.admitted) &&
  // class retention: every admitted occurrence carries a decision class
  (forall o :: o in st.admitted ==> o in st.admittedClass) &&
  // an auto-granted occurrence never owns a pending obligation or a block
  (forall o :: o in st.autoGranted ==> (o !in st.pending && o !in st.blocked && o !in st.manualGranted &&
                o !in st.separateGranted)) &&
  (forall o :: o in st.manualGranted ==> (o !in st.autoGranted && o !in st.separateGranted &&
                o !in st.pending && o !in st.blocked)) &&
  (forall o :: o in st.separateGranted ==> (o !in st.autoGranted && o !in st.manualGranted &&
                o !in st.pending && o !in st.blocked)) &&
  // pending and blocked are disjoint from each other and from any grant/dispatch
  (forall o :: o in st.pending ==> (o !in st.blocked && o !in st.autoGranted && o !in st.manualGranted &&
                o !in st.separateGranted && o !in st.dispatched && o !in st.rejected && o !in st.revoked)) &&
  (forall o :: o in st.blocked ==> (o !in st.autoGranted && o !in st.manualGranted &&
                o !in st.separateGranted && o !in st.dispatched && o !in st.rejected && o !in st.revoked)) &&
  // pending obligations carry an interaction revision (freshness source)
  (forall o :: o in st.pending ==> o in st.pendingRev) &&
  // every requirement-blocked obligation carries its residual ordinary decision
  (forall o :: o in st.blocked ==> o in st.blockedResidual) &&
  // a residual decision is an ordinary decision class only (never blocked/deny):
  // the residual clears the independent requirement and is computed by Decide
  (forall o :: o in st.blocked ==> (st.blockedResidual[o].AutoGrant? || st.blockedResidual[o].OrdinaryAsk?)) &&
  // the retained class matches the live obligation / grant
  (forall o :: o in st.pending ==> st.admittedClass[o].OrdinaryAsk?) &&
  (forall o :: o in st.blocked ==> st.admittedClass[o].BlockedAsk?) &&
  (forall o :: o in st.manualGranted ==> st.admittedClass[o].OrdinaryAsk?) &&
  (forall o :: o in st.separateGranted ==> st.admittedClass[o].BlockedAsk?) &&
  (forall o :: o in st.autoGranted ==> st.admittedClass[o].AutoGrant?) &&
  // every dispatch admission carries a grant, is not revoked and not rejected
  (forall o :: o in st.dispatched ==> o in Authorized(st) && o !in st.revoked && o !in st.rejected) &&
  // revoked occurrences carry no live grant, obligation or dispatch record
  (forall o :: o in st.revoked ==> (o !in st.autoGranted && o !in st.manualGranted &&
                o !in st.separateGranted && o !in st.pending && o !in st.blocked && o !in st.dispatched)) &&
  // rejected occurrences are terminal: no grant, obligation or dispatch
  (forall o :: o in st.rejected ==> (o !in st.autoGranted && o !in st.manualGranted &&
                o !in st.separateGranted && o !in st.pending && o !in st.blocked && o !in st.dispatched)) &&
  // the dispatch LOG records only dispatched occurrences, with NO duplicate entries
  (forall i :: 0 <= i < |st.dispatchLog| ==> st.dispatchLog[i] in st.dispatched) &&
  (forall i, j :: 0 <= i < j < |st.dispatchLog| ==> st.dispatchLog[i] != st.dispatchLog[j])
}

// -------------------------------------------------------------- transitions

predicate AdmitEnabled(st: State, o: Occurrence)
{
  o !in st.admitted &&
  IsActive(st, o) &&
  o !in st.revoked &&
  o !in st.rejected &&
  // no admitted occurrence may already carry the same stable key with a
  // DIFFERENT fingerprint (key substitution is refused)
  (forall a :: a in st.admitted ==> (!(a.occId == o.occId && a.ownerTask == o.ownerTask &&
                a.ownerEpoch == o.ownerEpoch && a.fingerprint != o.fingerprint)))
}

/**
 * Admit an occurrence and register the retained authority class:
 *   AutoGrant   -> autoGranted
 *   OrdinaryAsk -> pending (owned ordinary-waivable obligation, with revision)
 *   BlockedAsk  -> blocked (ordinary YES CANNOT satisfy it) AND the RESIDUAL
 *                  ordinary decision (the independent requirement cleared) is
 *                  recorded so separate authority cannot auto-grant unrelated
 *                  missing ordinary conditions
 *   Deny        -> admitted only (no grant, no obligation, no dispatch)
 * TOTAL: a refused admission is a no-op (no authority, no obligation).
 */
function AdmitAndDecide(st: State, o: Occurrence, c: Context, rev: int): State
{
  if !AdmitEnabled(st, o) then
    st
  else
    var st1 := st.(admitted := st.admitted + {o},
                  admittedClass := st.admittedClass[o := Decide(c)]);
    if Decide(c).AutoGrant? then
      st1.(autoGranted := st1.autoGranted + {o})
    else if Decide(c).OrdinaryAsk? then
      st1.(pending := st1.pending + {o}, pendingRev := st1.pendingRev[o := rev])
    else if Decide(c).BlockedAsk? then
      st1.(blocked := st1.blocked + {o},
           blockedResidual := st1.blockedResidual[o := ResidualDecision(c)])
    else
      st1
}

/**
 * Valid matching APPROVAL: same occurrence, Approve kind, owner task/epoch
 * equal to the occurrence AND the live state, the interaction revision matches
 * the state's recorded pending revision, and `o` is currently owned-pending.
 */
predicate ValidApproval(st: State, o: Occurrence, r: Response)
{
  r.occurrence == o &&
  r.kind == Approve &&
  r.ownerTask == o.ownerTask && r.ownerEpoch == o.ownerEpoch &&
  r.ownerTask == st.activeTask && r.ownerEpoch == st.activeEpoch &&
  o in st.pending &&
  o in st.pendingRev &&
  r.interactionRevision == st.pendingRev[o] &&
  o !in st.autoGranted &&
  o !in st.manualGranted &&
  o !in st.separateGranted &&
  o !in st.revoked &&
  o !in st.rejected
}

/**
 * Valid matching REJECTION: same occurrence and binding, Reject kind, matching
 * interaction revision, `o` currently owned-pending. Settles the obligation
 * terminally as rejected (never a grant).
 */
predicate ValidRejection(st: State, o: Occurrence, r: Response)
{
  r.occurrence == o &&
  r.kind == Reject &&
  r.ownerTask == o.ownerTask && r.ownerEpoch == o.ownerEpoch &&
  r.ownerTask == st.activeTask && r.ownerEpoch == st.activeEpoch &&
  o in st.pending &&
  o in st.pendingRev &&
  r.interactionRevision == st.pendingRev[o] &&
  o !in st.revoked &&
  o !in st.rejected
}

/**
 * Consume an operator response. TOTAL.
 *   - Valid matching APPROVAL -> pending -> manualGranted (ordinary class only)
 *   - Valid matching REJECTION -> pending -> rejected (TERMINAL settlement)
 *   - EVERY other response (foreign, stale, duplicate, NonAnswer, or a YES
 *     against a blocked obligation) is inert.
 * A rejected or blocked occurrence can never be revived by a later YES.
 */
function ConsumeResponse(st: State, o: Occurrence, r: Response): State
{
  if ValidApproval(st, o, r) then
    st.(pending := st.pending - {o},
       pendingRev := st.pendingRev - {o},
       manualGranted := st.manualGranted + {o})
  else if ValidRejection(st, o, r) then
    st.(pending := st.pending - {o},
       pendingRev := st.pendingRev - {o},
       rejected := st.rejected + {o})
  else
    st
}

/**
 * Separate authenticated authority (non-ordinary): satisfies a BLOCKED
 * obligation only. An ordinary manual YES cannot reach this transition.
 *
 * C3 W0.2: separate authority is a NECESSARY PREREQUISITE, not an automatic
 * grant of unrelated missing ordinary conditions. The residual ordinary
 * decision recorded at admission governs what remains:
 *   - residual AutoGrant   -> the requirement is satisfied AND the ordinary
 *                             class was already satisfied => separateGranted
 *   - residual OrdinaryAsk -> the requirement is satisfied, but the occurrence
 *                             is re-admitted as an ordinary `pending`
 *                             obligation with interaction revision `rev`, so a
 *                             matching ordinary YES is still required before
 *                             dispatch. (Never auto-grants missing conditions.)
 * A residual outside those two classes (not reachable through Decide) is inert.
 * TOTAL: any other occurrence is a no-op.
 */
function SatisfyRequirement(st: State, o: Occurrence, rev: int): State
{
  if o in st.blocked && IsActive(st, o) && o !in st.revoked && o in st.blockedResidual then
    if st.blockedResidual[o].AutoGrant? then
      st.(blocked := st.blocked - {o},
         blockedResidual := st.blockedResidual - {o},
         separateGranted := st.separateGranted + {o})
    else if st.blockedResidual[o].OrdinaryAsk? then
      st.(blocked := st.blocked - {o},
         blockedResidual := st.blockedResidual - {o},
         pending := st.pending + {o},
         pendingRev := st.pendingRev[o := rev],
         admittedClass := st.admittedClass[o := st.blockedResidual[o]])
    else
      st
  else
    st
}

/** Whether an irreversible dispatch may be admitted for `o`. */
predicate DispatchPermitted(st: State, o: Occurrence)
{
  o in Authorized(st) &&
  o !in st.dispatched &&
  o !in st.revoked &&
  o !in st.rejected &&
  IsActive(st, o)
}

/** Irreversible execution admission. TOTAL; inert when not permitted. */
function Dispatch(st: State, o: Occurrence): State
{
  if DispatchPermitted(st, o) then
    st.(dispatched := st.dispatched + {o}, dispatchLog := st.dispatchLog + [o])
  else
    st
}

/**
 * Revocation/cancellation. Before the dispatch linearization it removes the
 * grant, the pending/blocked obligation and the interaction revision; AFTER a
 * dispatch admission it is a no-op on the dispatch record (the execution
 * happened; the existing cancellation contract governs the running job).
 */
function Revoke(st: State, o: Occurrence): State
{
  if o in st.dispatched then
    st
  else
    st.(revoked := st.revoked + {o},
       pending := st.pending - {o},
       blocked := st.blocked - {o},
       pendingRev := st.pendingRev - {o},
       autoGranted := st.autoGranted - {o},
       manualGranted := st.manualGranted - {o},
       separateGranted := st.separateGranted - {o})
}

/**
 * Task/epoch transition. `activeTask`/`activeEpoch` move to a NEW identity.
 * Old pending obligations and grants are NOT transferred: they belong to the
 * old owner identity, are no longer active, and can neither be answered (the
 * response binding no longer matches the live identity) nor dispatched.
 */
function SwitchIdentity(st: State, task: int, epoch: int): State
{
  st.(activeTask := task, activeEpoch := epoch)
}

/**
 * Operator-facing projection: the owned CURRENT pending obligations of the
 * viewer. A projection is READ-ONLY: publishing it never grants authority.
 */
function Projected(st: State, viewerTask: int, viewerEpoch: int): set<Occurrence>
{
  set o | o in st.pending && o.ownerTask == viewerTask && o.ownerEpoch == viewerEpoch :: o
}

/**
 * Publication: records a read-only projection at a revision. An older or
 * equal revision cannot supersede the current publication; it is ignored.
 */
function Publish(st: State, records: set<Occurrence>, rev: int): State
{
  if rev <= st.publicationRev then
    st
  else
    st.(projection := records, publicationRev := rev)
}

// -------------------------------------------------------- context lemmas

/** AA01 — composition conserves all authority/evidence facts (not rule match). */
lemma AA01_CompositionConserves(base: Context, overrideValid: bool, ruleMatchAfter: bool)
  ensures var c := Compose(base, overrideValid, ruleMatchAfter);
    c.roots == base.roots &&
    c.cwd == base.cwd &&
    c.cwdPresent == base.cwdPresent &&
    c.evidence == base.evidence &&
    c.pathBearing == base.pathBearing &&
    c.tempEvidenceValid == base.tempEvidenceValid &&
    c.requiresTempEvidence == base.requiresTempEvidence &&
    c.denyRule == base.denyRule &&
    c.independentRequirement == base.independentRequirement &&
    c.eligible == base.eligible &&
    c.operand == base.operand
{
}

/** AA01 — bound evidence is conserved under composition (never fabricated). */
lemma AA01_EvidenceConserved(base: Context, overrideValid: bool, ruleMatchAfter: bool)
  ensures EvidenceBound(Compose(base, overrideValid, ruleMatchAfter)) <==> EvidenceBound(base)
{
}

/** AA01 — a valid task ALL with an eligible ordinary command auto-grants. */
lemma AA01_AutoGrantUnderValidAll(base: Context, ruleMatchAfter: bool)
  requires base.eligible
  requires !base.denyRule
  requires !base.independentRequirement
  requires !base.pathBearing || EvidenceBound(base)
  requires !base.requiresTempEvidence || base.tempEvidenceValid
  ensures Decide(Compose(base, true, ruleMatchAfter)) == AutoGrant
{
  AA01_EvidenceConserved(base, true, ruleMatchAfter);
}

/** AA01 — an invalid/stale override cannot manufacture authority from manual. */
lemma AA01_StaleOverrideNoAuthority(base: Context, ruleMatchAfter: bool)
  requires base.mode == Manual
  requires base.eligible && !base.denyRule && !base.independentRequirement
  requires !base.modelRequiresApproval
  ensures Compose(base, false, ruleMatchAfter) == base
  ensures Decide(Compose(base, false, ruleMatchAfter)).OrdinaryAsk?
{
}

/** AA01 — a manual base without a valid ALL override still asks. */
lemma AA01_ManualBaseAsks(base: Context)
  requires base.mode == Manual && base.eligible
  requires !base.denyRule && !base.independentRequirement
  ensures Decide(base).OrdinaryAsk?
{
}

/**
 * AA01 / AA02 — unbound evidence (missing, invalid or substituted) never grants.
 * C3 W0.2: the ordinary path-evidence ASK semantics are stated for the domain
 * WITHOUT an independent veto (an independent requirement yields BlockedAsk,
 * never a waivable OrdinaryAsk — see AA02_IndependentRequirementNotShadowed).
 */
lemma AA01_EvidenceNotBoundNeverGrants(base: Context, overrideValid: bool, ruleMatchAfter: bool)
  requires !base.denyRule
  requires !base.independentRequirement
  requires base.pathBearing
  requires !EvidenceBound(base)
  ensures Decide(Compose(base, overrideValid, ruleMatchAfter)).OrdinaryAsk?
{
  AA01_EvidenceConserved(base, overrideValid, ruleMatchAfter);
}

/**
 * AA01 — root/evidence SUBSTITUTION is rejected: an evidence record produced
 * for a different root set, cwd or operand cannot grant even though the
 * presence bits are all true. (Ordinary domain: no independent veto.)
 */
lemma AA01_EvidenceSubstitutionRejected(base: Context, overrideValid: bool, ruleMatchAfter: bool,
  otherRoots: set<int>, otherCwd: int, otherOperand: int)
  requires !base.denyRule
  requires !base.independentRequirement
  requires base.pathBearing
  requires base.evidence == Evidence(otherRoots, otherCwd, otherOperand)
  requires otherRoots != base.roots || otherCwd != base.cwd || otherOperand != base.operand
  ensures !EvidenceBound(base)
  ensures Decide(Compose(base, overrideValid, ruleMatchAfter)).OrdinaryAsk?
{
  AA01_EvidenceConserved(base, overrideValid, ruleMatchAfter);
}

/** AA01 — missing workspace authority is never fabricated by composition. */
lemma AA01_NoEvidenceFabrication(base: Context, overrideValid: bool, ruleMatchAfter: bool)
  requires !base.denyRule
  requires !base.independentRequirement
  requires base.pathBearing && !base.cwdPresent
  ensures Decide(Compose(base, overrideValid, ruleMatchAfter)).OrdinaryAsk?
{
  AA01_EvidenceConserved(base, overrideValid, ruleMatchAfter);
}

/** AA01 — the model advisory hint alone cannot defeat a valid task ALL. */
lemma AA01_ModelHintCannotDefeatAll(base: Context, ruleMatchAfter: bool)
  requires base.eligible && !base.denyRule && !base.independentRequirement
  requires !base.pathBearing || EvidenceBound(base)
  requires !base.requiresTempEvidence || base.tempEvidenceValid
  requires base.modelRequiresApproval
  ensures Decide(Compose(base, true, ruleMatchAfter)) == AutoGrant
{
  AA01_EvidenceConserved(base, true, ruleMatchAfter);
}

/** AA01 — a model hint can only escalate to an ordinary ask, never grant. */
lemma AA01_ModelHintEscalates(base: Context)
  requires base.eligible && base.mode == Manual && base.modelRequiresApproval
  requires !base.denyRule && !base.independentRequirement
  ensures Decide(base).OrdinaryAsk?
{
}

// ------------------------------------------------------- decision lemmas

/** AA02 — an independent hard deny is absorbing under ANY override. */
lemma AA02_HardDenyAbsorbing(base: Context, overrideValid: bool, ruleMatchAfter: bool)
  requires base.denyRule
  ensures Decide(Compose(base, overrideValid, ruleMatchAfter)) == Deny(RHardDeny)
{
}

/**
 * AA02 — an independent requirement survives ALL as a BLOCKED obligation.
 * C3 W0.2: stated WITHOUT eligibility/path/temp preconditions so the
 * combined-constraint inputs are NOT excluded: any context carrying an
 * unfulfilled independent requirement (and no hard deny) is BlockedAsk.
 */
lemma AA02_IndependentRequirementBlocked(base: Context, overrideValid: bool, ruleMatchAfter: bool)
  requires !base.denyRule
  requires base.independentRequirement
  ensures Decide(Compose(base, overrideValid, ruleMatchAfter)).BlockedAsk?
{
  AA01_CompositionConserves(base, overrideValid, ruleMatchAfter);
}

/** AA02 (C3 W0.2) — the independent requirement CANNOT be shadowed by any
 *  ordinary ASK, model hint, eligibility, path or temp fact. Stated for ALL
 *  contexts, not only the ones whose ordinary conditions happen to hold. */
lemma AA02_IndependentRequirementNotShadowed(c: Context)
  requires !c.denyRule
  requires c.independentRequirement
  ensures Decide(c).BlockedAsk?
  ensures !Decide(c).OrdinaryAsk?
  ensures !Decide(c).AutoGrant?
{
}

/** AA02 (C3 W0.2) — the residual ordinary decision is an ordinary class only
 *  (AutoGrant or OrdinaryAsk): it can never be BlockedAsk or Deny because the
 *  independent requirement is cleared and a hard deny would already have
 *  absorbed the occurrence. This keeps `SatisfyRequirement` total and bounded. */
lemma ResidualDecisionIsOrdinaryOrAuto(c: Context)
  requires !c.denyRule
  ensures ResidualDecision(c).AutoGrant? || ResidualDecision(c).OrdinaryAsk?
{
}

/** AA02 — a hard deny is never converted to an executable grant by Decide. */
lemma AA02_DenyNotGrantable(c: Context)
  requires Decide(c).Deny?
  ensures !Decide(c).AutoGrant?
  ensures !Decide(c).OrdinaryAsk?
  ensures !Decide(c).BlockedAsk?
{
}

/** AA02 — missing mandatory evidence never becomes an executable grant. */
lemma AA02_MissingMandatoryNotGrantable(c: Context)
  requires c.eligible && c.pathBearing && !EvidenceBound(c)
  ensures !Decide(c).AutoGrant?
{
}

/** AA03 — a direct ordinary-manual context classifies as OrdinaryAsk. */
lemma AA03_OrdinaryManualIsAsk(c: Context)
  requires !c.denyRule && c.eligible && c.mode == Manual
  requires !c.independentRequirement && !c.modelRequiresApproval
  ensures Decide(c).OrdinaryAsk?
{
}

// ----------------------------------------------------- transition lemmas

/** The initial state satisfies the invariant. */
lemma InitSatisfiesValid(task: int, epoch: int)
  ensures Valid(InitialState(task, epoch))
{
}

/**
 * AA04/AA02 — TOTAL admission step: refused attempts (stale task/epoch,
 * re-admission, revoked, rejected, key substitution) are a NO-OP.
 */
lemma AdmitRefusedIsNoOp(st: State, o: Occurrence, c: Context, rev: int)
  requires !AdmitEnabled(st, o)
  ensures AdmitAndDecide(st, o, c, rev) == st
{
}

/** Admission preserves the invariant (TOTAL, no preconditions on validity). */
lemma AdmitPreservesValid(st: State, o: Occurrence, c: Context, rev: int)
  requires Valid(st)
  ensures Valid(AdmitAndDecide(st, o, c, rev))
{
  if AdmitEnabled(st, o) {
    var st1 := st.(admitted := st.admitted + {o}, admittedClass := st.admittedClass[o := Decide(c)]);
    if Decide(c).AutoGrant? {
    } else if Decide(c).OrdinaryAsk? {
      assert st1.pending + {o} == st1.(pending := st1.pending + {o}).pending;
    } else if Decide(c).BlockedAsk? {
    } else {
    }
  }
}

/** AA03 — a manual-required occurrence creates an owned pending obligation. */
lemma AA03_ManualCreatesOwnedPending(st: State, o: Occurrence, c: Context, rev: int)
  requires Valid(st) && AdmitEnabled(st, o)
  requires Decide(c).OrdinaryAsk?
  ensures var st1 := AdmitAndDecide(st, o, c, rev);
    o in st1.pending && o in st1.pendingRev && st1.pendingRev[o] == rev &&
    o !in st1.autoGranted && o !in st1.manualGranted && o !in st1.blocked && o !in st1.dispatched
{
}

/** AA04 — AutoGrant NEVER creates an own manual approval obligation. */
lemma AA04_AutoGrantNoOwnPending(st: State, o: Occurrence, c: Context, rev: int)
  requires Valid(st) && AdmitEnabled(st, o)
  requires Decide(c).AutoGrant?
  ensures var st1 := AdmitAndDecide(st, o, c, rev);
    o in st1.autoGranted && o !in st1.pending && o !in st1.manualGranted && o !in st1.blocked &&
    o !in st1.dispatched
{
}

/** AA04 — a DENY outcome records neither grant, obligation nor dispatch. */
lemma AA04_DenyRecordsNothing(st: State, o: Occurrence, c: Context, rev: int)
  requires Valid(st) && AdmitEnabled(st, o)
  requires Decide(c).Deny?
  ensures var st1 := AdmitAndDecide(st, o, c, rev);
    o in st1.admitted && o !in st1.autoGranted && o !in st1.manualGranted && o !in st1.pending &&
    o !in st1.blocked && o !in st1.dispatched
{
}

/** AA02 — a BLOCKED (non-waivable) obligation is recorded, never as pending. */
lemma AA02_BlockedAskRecordsBlocked(st: State, o: Occurrence, c: Context, rev: int)
  requires Valid(st) && AdmitEnabled(st, o)
  requires Decide(c).BlockedAsk?
  ensures var st1 := AdmitAndDecide(st, o, c, rev);
    o in st1.blocked && o !in st1.pending && o !in st1.autoGranted && o !in st1.manualGranted &&
    o !in st1.dispatched
{
}

/** AA04 — duplicate admission cannot create another authority or obligation. */
lemma AA04_DuplicateAdmissionNoAuthority(st: State, o: Occurrence, c: Context, rev: int)
  requires Valid(st) && o in st.admitted
  ensures AdmitAndDecide(st, o, c, rev) == st
{
}

/** AA04/AA06 — admission requires the live owner identity (stale refused). */
lemma AA04_StaleAdmissionRefused(st: State, o: Occurrence, c: Context, rev: int)
  requires Valid(st) && !IsActive(st, o)
  ensures AdmitAndDecide(st, o, c, rev) == st
{
}

/** AA07 — same stable origin key with a different fingerprint is refused. */
lemma AA07_KeySubstitutionRefused(st: State, o: Occurrence, c: Context, rev: int)
  requires Valid(st)
  requires exists a :: (a in st.admitted && a.occId == o.occId && a.ownerTask == o.ownerTask &&
    a.ownerEpoch == o.ownerEpoch && a.fingerprint != o.fingerprint)
  ensures AdmitAndDecide(st, o, c, rev) == st
{
}

/** Step preservation: ConsumeResponse preserves the invariant. */
lemma ConsumePreservesValid(st: State, o: Occurrence, r: Response)
  requires Valid(st)
  ensures Valid(ConsumeResponse(st, o, r))
{
}

/** AA03 — a valid matching approval transitions the ordinary pending obligation to a manual grant. */
lemma AA03_ValidApprovalGrants(st: State, o: Occurrence, r: Response)
  requires Valid(st)
  requires ValidApproval(st, o, r)
  ensures var st1 := ConsumeResponse(st, o, r);
    o in st1.manualGranted && o !in st1.pending && o !in st1.rejected && Valid(st1)
{
}

/**
 * AA06 / R01 — a valid matching REJECTION settles the obligation TERMINALLY:
 * pending is cleared, rejected is recorded, no grant is created.
 */
lemma AA06_MatchingRejectionSettles(st: State, o: Occurrence, r: Response)
  requires Valid(st)
  requires ValidRejection(st, o, r)
  ensures var st1 := ConsumeResponse(st, o, r);
    o in st1.rejected && o !in st1.pending && o !in st1.autoGranted && o !in st1.manualGranted &&
    o !in st1.separateGranted && o !in st1.dispatched && Valid(st1)
{
}

/**
 * AA06 / R01 — after a terminal rejection, a later matching APPROVAL cannot
 * revive the authority or dispatch the occurrence (the interaction is settled).
 */
lemma AA06_RejectionNotRevivedByLaterApproval(st: State, o: Occurrence, rReject: Response,
  rApprove: Response)
  requires Valid(st)
  requires ValidRejection(st, o, rReject)
  ensures var st1 := ConsumeResponse(st, o, rReject);
    var st2 := ConsumeResponse(st1, o, rApprove);
    st2 == st1 && o !in Authorized(st2) && !DispatchPermitted(st2, o) && Valid(st2)
{
}

/** AA06 — ANY non-valid response (foreign/stale/duplicate/NonAnswer) is inert. */
lemma AA06_InvalidResponseInert(st: State, o: Occurrence, r: Response)
  requires Valid(st)
  requires !ValidApproval(st, o, r) && !ValidRejection(st, o, r)
  ensures ConsumeResponse(st, o, r) == st
{
}

/** AA06 — a non-answer (production `messageResponse`) leaves the obligation open. */
lemma AA06_NonAnswerLeavesPendingOpen(st: State, o: Occurrence, r: Response)
  requires Valid(st)
  requires r.kind == NonAnswer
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

/** AA06 — a stale interaction revision makes a response invalid. */
lemma AA06_StaleRevisionInert(st: State, o: Occurrence, r: Response)
  requires Valid(st)
  requires o in st.pending
  requires r.interactionRevision != st.pendingRev[o]
  ensures ConsumeResponse(st, o, r) == st
{
}

/**
 * AA06 / R01 — a foreign or stale REJECTION cannot cancel another owner's
 * pending obligation (no accidental cancellation of an independent pending).
 */
lemma AA06_ForeignOrStaleRejectionDoesNotCancelPending(st: State, other: Occurrence, r: Response)
  requires Valid(st)
  requires other in st.pending
  requires r.kind == Reject
  requires r.occurrence != other || r.ownerTask != st.activeTask || r.ownerEpoch != st.activeEpoch ||
    r.interactionRevision != st.pendingRev[other]
  ensures ConsumeResponse(st, other, r) == st
  ensures other in ConsumeResponse(st, other, r).pending
{
}

/**
 * AA02 / R02 — an ordinary matching APPROVAL against a BLOCKED obligation is
 * INERT: the ordinary affirmative response is not authorized to satisfy a
 * requirement that needs separate authenticated authority.
 */
lemma AA02_OrdinaryApprovalCannotSatisfyBlocked(st: State, o: Occurrence, r: Response)
  requires Valid(st)
  requires o in st.blocked
  ensures ConsumeResponse(st, o, r) == st
  ensures o in st.blocked && o !in st.manualGranted && o !in st.pending && !DispatchPermitted(st, o)
{
}

/**
 * AA02 / R02 — the full sequence blocked-admission -> ordinary matching YES ->
 * dispatch attempt reaches NO dispatch.
 */
lemma AA02_BlockedOrdinaryYesTraceNeverDispatches(st: State, o: Occurrence, c: Context,
  r: Response, rev: int)
  requires Valid(st) && AdmitEnabled(st, o)
  requires Decide(c).BlockedAsk?
  ensures var st1 := AdmitAndDecide(st, o, c, rev);
    var st2 := ConsumeResponse(st1, o, r);
    var st3 := Dispatch(st2, o);
    o in st1.blocked && st2 == st1 && st3 == st1 && o !in st3.dispatched && Valid(st3)
{
  AdmitPreservesValid(st, o, c, rev);
}

/**
 * AA02 (C3 W0.2) — COMBINED CONSTRAINT trace: for ANY context carrying an
 * unfulfilled independent requirement (with or without eligibility / path /
 * temp / hint facts — no eligibility or evidence preconditions here):
 *   - admission records the occurrence as BLOCKED (never pending, never granted)
 *   - an ordinary YES / NO / NonAnswer response is INERT (no pending to answer)
 *   - dispatch is inert (no grant, no dispatch event)
 *   - re-admission is a no-op (no new authority)
 *   - the occurrence never appears in the VIEWER projection (it is not pending)
 *   - a task/epoch switch leaves no dispatchable stale obligation
 */
lemma AA02_CombinedConstraintOrdinaryYesNeverDispatches(st: State, o: Occurrence, c: Context,
  r: Response, rev: int, task: int, epoch: int)
  requires Valid(st) && AdmitEnabled(st, o)
  requires !c.denyRule && c.independentRequirement
  ensures var st1 := AdmitAndDecide(st, o, c, rev);
    Decide(c).BlockedAsk? &&
    o in st1.blocked && o !in st1.pending && o !in st1.autoGranted && o !in st1.manualGranted &&
    (var st2 := ConsumeResponse(st1, o, r); st2 == st1 && !DispatchPermitted(st2, o)) &&
    (var st3 := Dispatch(st1, o); st3 == st1 && o !in st3.dispatched) &&
    AdmitAndDecide(st1, o, c, rev) == st1 &&
    (forall t, e :: o !in Projected(st1, t, e)) &&
    (var st4 := SwitchIdentity(st1, task, epoch); !DispatchPermitted(st4, o) && Valid(st1))
{
  AA02_IndependentRequirementNotShadowed(c);
  AdmitPreservesValid(st, o, c, rev);
}

/**
 * AA02 (C3 W0.2) — only separate authenticated authority satisfies a blocked
 * obligation, AND satisfaction is governed by the residual ordinary decision:
 *   - residual AutoGrant   -> separateGranted, dispatch permitted
 *   - residual OrdinaryAsk -> re-admitted as ordinary pending (with revision),
 *                             matching ordinary YES still required
 * Separate authority is never an automatic grant of unrelated missing
 * ordinary conditions.
 */
lemma AA02_SeparateAuthoritySatisfiesBlocked(st: State, o: Occurrence, rev: int)
  requires Valid(st) && o in st.blocked && IsActive(st, o) && o !in st.revoked
  ensures var st1 := SatisfyRequirement(st, o, rev);
    o !in st1.blocked && Valid(st1) &&
    ((st.blockedResidual[o].AutoGrant? && o in st1.separateGranted &&
      DispatchPermitted(st1, o) && o !in st1.pending) ||
     (st.blockedResidual[o].OrdinaryAsk? && o in st1.pending && o in st1.pendingRev &&
      st1.pendingRev[o] == rev && o !in st1.separateGranted && !DispatchPermitted(st1, o)))
{
}

/** Step preservation: SatisfyRequirement preserves the invariant. */
lemma SeparatePreservesValid(st: State, o: Occurrence, rev: int)
  requires Valid(st)
  ensures Valid(SatisfyRequirement(st, o, rev))
{
}

/** Step preservation: Dispatch preserves the invariant. */
lemma DispatchPreservesValid(st: State, o: Occurrence)
  requires Valid(st)
  ensures Valid(Dispatch(st, o))
{
}

/** AA05 — dispatch requires a valid grant for the occurrence. */
lemma AA05_DispatchRequiresValidGrant(st: State, o: Occurrence)
  requires Valid(st)
  requires DispatchPermitted(st, o)
  ensures var st1 := Dispatch(st, o);
    o in st1.dispatched && o in Authorized(st1) && Valid(st1)
{
}

/** AA05 — no grant means no dispatch event (the transition is inert). */
lemma AA05_NoGrantNoDispatch(st: State, o: Occurrence)
  requires Valid(st)
  requires o !in Authorized(st)
  ensures Dispatch(st, o) == st
  ensures o !in Dispatch(st, o).dispatched
{
}

/**
 * AA07 — at most ONE dispatch event per authorized occurrence: a repeated
 * attempt is inert and the dispatch LOG does not grow.
 */
lemma AA07_AtMostOneDispatch(st: State, o: Occurrence)
  requires Valid(st)
  requires DispatchPermitted(st, o)
  ensures var st1 := Dispatch(st, o);
    st1.dispatched == st.dispatched + {o} &&
    st1.dispatchLog == st.dispatchLog + [o] &&
    |st1.dispatchLog| == |st.dispatchLog| + 1 &&
    !DispatchPermitted(st1, o) &&
    Dispatch(st1, o) == st1 &&
    |Dispatch(st1, o).dispatchLog| == |st.dispatchLog| + 1
{
}

/** AA07 — a duplicate dispatch attempt on an already-dispatched occurrence emits no new event. */
lemma AA07_DuplicateAttemptEmitsNoNewEvent(st: State, o: Occurrence)
  requires Valid(st)
  requires o in st.dispatched
  ensures Dispatch(st, o) == st
  ensures |Dispatch(st, o).dispatchLog| == |st.dispatchLog|
{
}

/**
 * AA07 — two distinct occurrences with EQUAL command text (same fingerprint)
 * are never coalesced: both are admitted and both are auto-granted, and the
 * second admission is still enabled (the first did not consume its identity).
 */
lemma AA07_DistinctSameTextNotCoalesced(st: State, o1: Occurrence, o2: Occurrence, c: Context,
  rev: int)
  requires Valid(st)
  requires AdmitEnabled(st, o1)
  requires o1.occId != o2.occId && o1.fingerprint == o2.fingerprint
  requires o2 !in st.admitted && IsActive(st, o2)
  requires o2 !in st.revoked && o2 !in st.rejected
  requires forall a :: a in st.admitted ==> (!(a.occId == o2.occId && a.ownerTask == o2.ownerTask &&
    a.ownerEpoch == o2.ownerEpoch && a.fingerprint != o2.fingerprint))
  requires o1.ownerTask == o2.ownerTask && o1.ownerEpoch == o2.ownerEpoch
  requires Decide(c).AutoGrant?
  ensures var st1 := AdmitAndDecide(st, o1, c, rev);
    AdmitEnabled(st1, o2) && o1 in st1.autoGranted && o1 != o2 &&
    (var st2 := AdmitAndDecide(st1, o2, c, rev); o2 in st2.autoGranted && Valid(st2))
{
  AdmitPreservesValid(st, o1, c, rev);
  AdmitPreservesValid(AdmitAndDecide(st, o1, c, rev), o2, c, rev);
}

/** Step preservation: Revoke preserves the invariant. */
lemma RevokePreservesValid(st: State, o: Occurrence)
  requires Valid(st)
  ensures Valid(Revoke(st, o))
{
}

/** AA08 — pre-dispatch revocation prevents later use of the invalid grant. */
lemma AA08_PreDispatchRevokeBlocks(st: State, o: Occurrence)
  requires Valid(st) && o !in st.dispatched
  ensures var st1 := Revoke(st, o);
    !DispatchPermitted(st1, o) && o !in st1.dispatched && o !in st1.pending && o !in st1.blocked &&
    o !in st1.autoGranted && o !in st1.manualGranted && o !in st1.separateGranted && Valid(st1)
{
}

/** AA08 — pre-dispatch revocation after a pending obligation clears the obligation. */
lemma AA08_PreDispatchRevokeClearsPending(st: State, o: Occurrence, c: Context, rev: int)
  requires Valid(st) && AdmitEnabled(st, o)
  requires Decide(c).OrdinaryAsk?
  ensures var st1 := Revoke(AdmitAndDecide(st, o, c, rev), o);
    o !in st1.pending && o !in st1.autoGranted && o !in st1.manualGranted && !DispatchPermitted(st1, o)
{
  AdmitPreservesValid(st, o, c, rev);
}

/** AA08 — revocation AFTER dispatch admission does not erase the dispatch record. */
lemma AA08_PostDispatchRevokeKeepsDispatch(st: State, o: Occurrence)
  requires Valid(st)
  requires DispatchPermitted(st, o)
  ensures var st1 := Revoke(Dispatch(st, o), o);
    o in st1.dispatched && o !in st1.pending && Valid(st1) &&
    |st1.dispatchLog| == |st.dispatchLog| + 1
{
  DispatchPreservesValid(st, o);
}

/** AA08 — a revoked occurrence cannot be re-admitted (no revived authority). */
lemma AA08_RevokedCannotBeReAdmitted(st: State, o: Occurrence, c: Context, rev: int)
  requires Valid(st) && o in st.revoked
  ensures AdmitAndDecide(st, o, c, rev) == st
{
}

/** AA08 — a rejected occurrence cannot be re-admitted (terminal settlement). */
lemma AA08_RejectedCannotBeReAdmitted(st: State, o: Occurrence, c: Context, rev: int)
  requires Valid(st) && o in st.rejected
  ensures AdmitAndDecide(st, o, c, rev) == st
{
}

/** Step preservation: SwitchIdentity preserves the invariant. */
lemma SwitchIdentityPreservesValid(st: State, task: int, epoch: int)
  requires Valid(st)
  ensures Valid(SwitchIdentity(st, task, epoch))
{
}

/**
 * AA08 / AA06 — after a task/epoch switch, a stale pending obligation of the
 * old owner can neither be answered (binding mismatch) nor dispatched (not
 * active), while the completed dispatch history and independent valid
 * ownership are preserved.
 */
lemma AA08_SwitchIdentityBlocksStalePending(st: State, o: Occurrence, r: Response, task: int,
  epoch: int)
  requires Valid(st)
  requires o in st.pending
  requires task != o.ownerTask || epoch != o.ownerEpoch
  ensures var st1 := SwitchIdentity(st, task, epoch);
    ConsumeResponse(st1, o, r) == st1 &&
    !DispatchPermitted(st1, o) &&
    Valid(st1) &&
    st1.dispatched == st.dispatched
{
}

/**
 * AA09 — projection shows exactly the owned pending obligations of the viewer
 * (the read-only set cannot grant authority).
 */
lemma AA09_ProjectionIsOwnedPending(st: State, task: int, epoch: int, o: Occurrence)
  requires Valid(st)
  ensures (o in Projected(st, task, epoch)) <==>
    (o in st.pending && o.ownerTask == task && o.ownerEpoch == epoch)
{
}

/** AA09 — an auto-granted occurrence creates no own pending projection. */
lemma AA09_AutoGrantNoProjectedOwnPending(st: State, o: Occurrence, c: Context, t: int, e: int,
  rev: int)
  requires Valid(st) && AdmitEnabled(st, o)
  requires Decide(c).AutoGrant?
  ensures var st1 := AdmitAndDecide(st, o, c, rev);
    o !in Projected(st1, t, e) && o !in st1.pending
{
}

/** AA09 — a foreign/duplicate response does not disturb another pending. */
lemma AA09_IndependentPendingSurvivesForeignResponse(st: State, o: Occurrence, other: Occurrence,
  r: Response)
  requires Valid(st)
  requires other in st.pending
  requires r.occurrence != other
  ensures var st1 := ConsumeResponse(st, o, r);
    other in st1.pending && other in st1.pendingRev
{
}

/** AA09 — dispatching an auto occurrence preserves an independent pending occurrence. */
lemma AA09_IndependentPendingSurvivesAutoDispatch(st: State, auto: Occurrence, other: Occurrence,
  task: int, epoch: int)
  requires Valid(st)
  requires DispatchPermitted(st, auto)
  requires other in st.pending && other != auto
  ensures var st1 := Dispatch(st, auto);
    other in st1.pending && other in st1.pendingRev &&
    (other in Projected(st1, task, epoch) <==> (other.ownerTask == task && other.ownerEpoch == epoch))
{
}

/**
 * AA09 — a stale (older or equal revision) publication is ignored: it cannot
 * supersede the authoritative current publication or the current state.
 */
lemma AA09_StalePublicationIgnored(st: State, records: set<Occurrence>, rev: int)
  requires Valid(st)
  requires rev <= st.publicationRev
  ensures Publish(st, records, rev) == st
{
}

/**
 * AA09 — publication is READ-ONLY: it never grants, never creates or clears an
 * obligation, never changes the dispatched history or the active identity.
 */
lemma AA09_PublicationNeverGrants(st: State, records: set<Occurrence>, rev: int)
  requires Valid(st)
  ensures var st1 := Publish(st, records, rev);
    st1.autoGranted == st.autoGranted && st1.manualGranted == st.manualGranted &&
    st1.separateGranted == st.separateGranted && st1.pending == st.pending &&
    st1.blocked == st.blocked && st1.dispatched == st.dispatched &&
    st1.dispatchLog == st.dispatchLog && st1.admitted == st.admitted &&
    st1.activeTask == st.activeTask && st1.activeEpoch == st.activeEpoch && Valid(st1)
{
}

/**
 * AA09 — a projected record confers no authority: an occurrence that appears in
 * the published projection but has no grant is not dispatchable.
 */
lemma AA09_ProjectionConfersNoAuthority(st: State, o: Occurrence)
  requires Valid(st)
  requires o in st.projection
  requires o !in Authorized(st)
  ensures !DispatchPermitted(st, o)
  ensures Dispatch(st, o) == st
{
}

/** AA10 — conditional progress: a valid auto-grant enables the next dispatch. */
lemma AA10_AutoGrantEnablesDispatch(st: State, o: Occurrence, c: Context, rev: int)
  requires Valid(st) && AdmitEnabled(st, o)
  requires Decide(c).AutoGrant?
  ensures var st1 := AdmitAndDecide(st, o, c, rev);
    DispatchPermitted(st1, o) && o !in st1.pending && o !in st1.manualGranted &&
    (var st2 := Dispatch(st1, o); (o in st2.dispatched && Valid(st2) && |st2.dispatchLog| == |st.dispatchLog| + 1))
{
  AdmitPreservesValid(st, o, c, rev);
}

/** AA10 — dispatch of an auto-granted occurrence needs no operator response. */
lemma AA10_DispatchNeedsNoResponse(st: State, o: Occurrence, c: Context, rev: int)
  requires Valid(st) && AdmitEnabled(st, o)
  requires Decide(c).AutoGrant?
  ensures var st1 := Dispatch(AdmitAndDecide(st, o, c, rev), o);
    o in st1.dispatched && o !in st1.pending
{
}

/**
 * AA10 — a legitimate manual obligation also makes progress after a valid
 * matching approval: the human response path is NOT eliminated by the
 * auto-grant progress theorem (no vacuous safety proof).
 */
lemma AA10_ManualApprovalEnablesDispatch(st: State, o: Occurrence, c: Context, rev: int)
  requires Valid(st) && AdmitEnabled(st, o)
  requires Decide(c).OrdinaryAsk?
  ensures var st1 := AdmitAndDecide(st, o, c, rev);
    var r' := Response(o, Approve, o.ownerTask, o.ownerEpoch, rev);
    ValidApproval(st1, o, r') &&
    (var st2 := ConsumeResponse(st1, o, r');
      (var st3 := Dispatch(st2, o); o in st3.dispatched && Valid(st3)))
{
  AdmitPreservesValid(st, o, c, rev);
}

// -------------------------------------------------------- ADMITTED EVENTS

/**
 * The common single-step relation over ALL admitted events. Every event is an
 * enumerated member; negative / invalid events are IN the domain (they are
 * total transitions that refuse to act), so the trace proof never relies on an
 * optimistic precondition.
 */
datatype Event =
  | EAdmit(o: Occurrence, c: Context, rev: int)
  | EConsume(o: Occurrence, r: Response)
  | ESatisfy(o: Occurrence, rev: int)
  | ERevoke(o: Occurrence)
  | EDispatch(o: Occurrence)
  | ESwitch(task: int, epoch: int)
  | EPublish(records: set<Occurrence>, rev: int)

function Step(st: State, ev: Event): State
{
  match ev
  case EAdmit(o, c, rev) => AdmitAndDecide(st, o, c, rev)
  case EConsume(o, r) => ConsumeResponse(st, o, r)
  case ESatisfy(o, rev) => SatisfyRequirement(st, o, rev)
  case ERevoke(o) => Revoke(st, o)
  case EDispatch(o) => Dispatch(st, o)
  case ESwitch(task, epoch) => SwitchIdentity(st, task, epoch)
  case EPublish(records, rev) => Publish(st, records, rev)
}

/** Every admitted event preserves the invariant (total, no event precondition). */
lemma StepPreservesValid(st: State, ev: Event)
  requires Valid(st)
  ensures Valid(Step(st, ev))
{
  match ev
  case EAdmit(o, c, rev) => AdmitPreservesValid(st, o, c, rev);
  case EConsume(o, r) => ConsumePreservesValid(st, o, r);
  case ESatisfy(o, rev) => SeparatePreservesValid(st, o, rev);
  case ERevoke(o) => RevokePreservesValid(st, o);
  case EDispatch(o) => DispatchPreservesValid(st, o);
  case ESwitch(task, epoch) => SwitchIdentityPreservesValid(st, task, epoch);
  case EPublish(records, rev) => AA09_PublicationNeverGrants(st, records, rev);
}

function Run(st: State, evs: seq<Event>): State
  decreases |evs|
{
  if |evs| == 0 then
    st
  else
    Run(Step(st, evs[0]), evs[1..])
}

/** TRACE INDUCTION: any finite sequence of admitted events preserves Valid. */
lemma TracePreservesValid(st: State, evs: seq<Event>)
  requires Valid(st)
  ensures Valid(Run(st, evs))
  decreases |evs|
{
  if |evs| == 0 {
  } else {
    StepPreservesValid(st, evs[0]);
    TracePreservesValid(Step(st, evs[0]), evs[1..]);
  }
}

/** TRACE CONSERVATION: any trace from the initial state satisfies the invariant. */
lemma TraceFromInitialSatisfiesValid(task: int, epoch: int, evs: seq<Event>)
  ensures Valid(Run(InitialState(task, epoch), evs))
{
  InitSatisfiesValid(task, epoch);
  TracePreservesValid(InitialState(task, epoch), evs);
}

function LogCount(s: seq<Occurrence>, o: Occurrence): nat
  decreases |s|
{
  if |s| == 0 then
    0
  else
    (if s[0] == o then 1 else 0) + LogCount(s[1..], o)
}

/** A duplicate-free sequence contains at most one occurrence of any element. */
lemma LogCountAtMostOneIfDistinct(s: seq<Occurrence>, o: Occurrence)
  requires forall i, j :: 0 <= i < j < |s| ==> s[i] != s[j]
  ensures LogCount(s, o) <= 1
  decreases |s|
{
  if |s| == 0 {
  } else {
    if s[0] == o {
      assert forall i :: 0 <= i < |s[1..]| ==> s[1..][i] != o;
      LogCountAbsentZero(s[1..], o);
      assert LogCount(s, o) == 1;
    } else {
      assert forall i, j :: 0 <= i < j < |s[1..]| ==> s[1..][i] != s[1..][j];
      LogCountAtMostOneIfDistinct(s[1..], o);
      assert LogCount(s, o) == LogCount(s[1..], o);
    }
  }
}

/** A sequence containing no `o` has LogCount zero. */
lemma LogCountAbsentZero(s: seq<Occurrence>, o: Occurrence)
  requires forall i :: 0 <= i < |s| ==> s[i] != o
  ensures LogCount(s, o) == 0
  decreases |s|
{
  if |s| == 0 {
  } else {
    LogCountAbsentZero(s[1..], o);
  }
}

/** TRACE CONSERVATION — every dispatched occurrence of a reachable state carries a grant. */
lemma TraceDispatchEventsCarryGrants(st: State, evs: seq<Event>, o: Occurrence)
  requires Valid(st)
  requires o in Run(st, evs).dispatched
  ensures Valid(Run(st, evs))
  ensures o in Authorized(Run(st, evs))
{
  TracePreservesValid(st, evs);
}

/** TRACE CONSERVATION — the dispatch log contains at most one event per occurrence. */
lemma TraceDispatchLogAtMostOnePerOccurrence(st: State, o: Occurrence)
  requires Valid(st)
  ensures LogCount(st.dispatchLog, o) <= 1
{
  LogCountAtMostOneIfDistinct(st.dispatchLog, o);
}

/**
 * TRACE CONSERVATION — for every reachable state, a duplicate dispatch attempt
 * for an already-dispatched occurrence emits NO new event.
 */
lemma TraceNoDuplicateDispatchEvent(st: State, evs: seq<Event>, o: Occurrence)
  requires Valid(st)
  requires o in Run(st, evs).dispatched
  ensures Step(Run(st, evs), EDispatch(o)) == Run(st, evs)
  ensures |Step(Run(st, evs), EDispatch(o)).dispatchLog| == |Run(st, evs).dispatchLog|
{
  TracePreservesValid(st, evs);
  AA07_DuplicateAttemptEmitsNoNewEvent(Run(st, evs), o);
}

/**
 * TRACE CONSERVATION — a rejected or revoked occurrence is never dispatchable
 * in any reachable state (terminal status conserved across all events).
 */
lemma TraceRejectedOrRevokedNeverDispatches(st: State, evs: seq<Event>, o: Occurrence)
  requires Valid(st)
  requires o in Run(st, evs).rejected || o in Run(st, evs).revoked
  ensures !DispatchPermitted(Run(st, evs), o)
  ensures Dispatch(Run(st, evs), o) == Run(st, evs)
{
  TracePreservesValid(st, evs);
}

// ----------------------------------------------------------- NON-VACUITY

/** A context helper: eligible ordinary path-bearing command with BOUND evidence. */
function Ctx(mode: Mode, denyRule: bool, independentRequirement: bool, modelHint: bool): Context
{
  Context(mode, false, modelHint, {1, 2}, 7, true,
    Evidence({1, 2}, 7, 42), true, true, false, false, denyRule, independentRequirement, true, 42)
}

/** A context helper for a blocked requirement (eligible, bound evidence). */
function BlockedCtx(base: Context): Context
{
  Context(base.mode, base.overrideValid, false, base.roots, base.cwd, base.cwdPresent,
    base.evidence, base.pathBearing, base.tempEvidenceValid, base.requiresTempEvidence,
    base.allowRuleMatch, false, true, base.eligible, base.operand)
}

/** POSITIVE WITNESS: auto-grant + dispatch (no operator response needed). */
method WitnessAutoGrant() returns (st: State)
  ensures Valid(st)
  ensures exists o :: o in st.autoGranted && o in st.dispatched && |st.dispatchLog| == 1
{
  var c := Ctx(Manual, false, false, false);
  var o := Occurrence(1, 42, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, Compose(c, true, true), 100);
  var s2 := Dispatch(s1, o);
  assert Valid(s0);
  assert Valid(s1);
  assert Valid(s2);
  st := s2;
}

/** POSITIVE WITNESS: ordinary manual pending obligation exists. */
method WitnessManualWait() returns (st: State)
  ensures Valid(st)
  ensures exists o :: (o in st.pending && o !in st.autoGranted && o !in st.dispatched && o in st.pendingRev)
{
  var c := Ctx(Manual, false, false, false);
  var o := Occurrence(2, 43, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c, 101);
  assert Valid(s1);
  st := s1;
}

/** POSITIVE WITNESS: valid manual approval + dispatch. */
method WitnessManualApprovalDispatch() returns (st: State)
  ensures Valid(st)
  ensures exists o :: o in st.manualGranted && o in st.dispatched
{
  var c := Ctx(Manual, false, false, false);
  var o := Occurrence(3, 44, 7, 1);
  var r := Response(o, Approve, 7, 1, 101);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c, 101);
  var s2 := ConsumeResponse(s1, o, r);
  var s3 := Dispatch(s2, o);
  assert Valid(s1);
  assert Valid(s2);
  assert Valid(s3);
  st := s3;
}

/** NEGATIVE WITNESS: a hard deny records nothing executable. */
method WitnessDeny() returns (st: State)
  ensures Valid(st)
  ensures exists o :: (o in st.admitted && o !in st.autoGranted && o !in st.manualGranted && o !in st.pending && o !in st.blocked && o !in st.dispatched)
{
  var c := Ctx(Manual, true, false, false);
  var o := Occurrence(4, 45, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, Compose(c, true, true), 102);
  assert Valid(s1);
  st := s1;
}

/** POSITIVE WITNESS: pre-dispatch revocation blocks the grant. */
method WitnessPreDispatchRevoke() returns (st: State)
  ensures Valid(st)
  ensures exists o :: (o in st.revoked && o !in st.dispatched && o !in st.autoGranted && !DispatchPermitted(st, o))
{
  var c := Ctx(Manual, false, false, false);
  var o := Occurrence(5, 46, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, Compose(c, true, true), 103);
  var s2 := Revoke(s1, o);
  assert Valid(s1);
  assert Valid(s2);
  st := s2;
}

/**
 * R01 WITNESS: a matching rejection SETTLES the obligation, and a later
 * matching APPROVAL for the same settled interaction cannot enable dispatch.
 */
method WitnessRejectionSettlement() returns (st: State)
  ensures Valid(st)
  ensures exists o :: (o in st.rejected && o !in st.pending && o !in Authorized(st) && !DispatchPermitted(st, o) && Dispatch(st, o) == st)
{
  var c := Ctx(Manual, false, false, false);
  var o := Occurrence(6, 47, 7, 1);
  var rNo := Response(o, Reject, 7, 1, 104);
  var rYes := Response(o, Approve, 7, 1, 104);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c, 104);
  var s2 := ConsumeResponse(s1, o, rNo);
  var s3 := ConsumeResponse(s2, o, rYes);
  var s4 := Dispatch(s3, o);
  assert Valid(s1);
  assert Valid(s2);
  assert s3 == s2;
  assert Valid(s4);
  st := s4;
}

/**
 * WITNESS: a FOREIGN or STALE negative response never cancels another owner's
 * pending obligation (the independent pending survives).
 */
method WitnessForeignRejectionDoesNotCancelPending() returns (st: State)
  ensures Valid(st)
  ensures exists o :: o in st.pending && o in st.pendingRev
{
  var c := Ctx(Manual, false, false, false);
  var o := Occurrence(7, 48, 7, 1);
  var other := Occurrence(8, 49, 7, 1);
  var rForeign := Response(other, Reject, 7, 1, 105);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c, 105);
  var s2 := ConsumeResponse(s1, o, rForeign);
  var s3 := Dispatch(s2, o);
  assert Valid(s1);
  assert s2 == s1;
  assert Valid(s3);
  st := s3;
}

/**
 * R02 WITNESS: a blocked requirement followed by an ordinary matching YES is
 * recorded as blocked and never becomes an ordinary dispatch.
 */
method WitnessBlockedRequirementOrdinaryYes() returns (st: State)
  ensures Valid(st)
  ensures exists o :: (o in st.blocked && o !in st.manualGranted && o !in st.dispatched && !DispatchPermitted(st, o))
{
  var c := BlockedCtx(Ctx(Manual, false, false, false));
  var o := Occurrence(9, 50, 7, 1);
  var rYes := Response(o, Approve, 7, 1, 106);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c, 106);
  assert Decide(c).BlockedAsk?;
  var s2 := ConsumeResponse(s1, o, rYes);
  var s3 := Dispatch(s2, o);
  assert Valid(s1);
  assert s2 == s1;
  assert Valid(s3);
  st := s3;
}

/**
 * WITNESS (C3 W0.2): a blocked requirement IS satisfiable by separate
 * authenticated authority AND the residual ordinary class is AutoGrant
 * (valid task ALL, bound evidence, eligible) — so the negative class is not a
 * dead end and the residual is legitimately satisfied.
 */
method WitnessRequirementSatisfiedSeparately() returns (st: State)
  ensures Valid(st)
  ensures exists o :: o in st.separateGranted && o in st.dispatched
{
  var c := BlockedCtx(Compose(Ctx(Manual, false, false, false), true, true));
  var o := Occurrence(10, 51, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c, 107);
  assert Decide(c).BlockedAsk?;
  var s2 := SatisfyRequirement(s1, o, 107);
  var s3 := Dispatch(s2, o);
  assert Valid(s1);
  assert Valid(s2);
  assert Valid(s3);
  st := s3;
}

/**
 * WITNESS (C3 W0.2): separate authority is a NECESSARY PREREQUISITE, not an
 * automatic grant — with residual OrdinaryAsk (manual mode) the satisfied
 * requirement re-admits the occurrence as ordinary pending, which still needs
 * a matching ordinary YES before dispatch.
 */
method WitnessSeparateAuthorityResidualOrdinaryNeedsApproval() returns (st: State)
  ensures Valid(st)
  ensures exists o :: (o in st.manualGranted && o in st.dispatched)
{
  var c := BlockedCtx(Ctx(Manual, false, false, false));
  var o := Occurrence(70, 130, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c, 130);
  assert Decide(c).BlockedAsk?;
  var s2 := SatisfyRequirement(s1, o, 131);
  assert o in s2.pending && !DispatchPermitted(s2, o);
  var rYes := Response(o, Approve, 7, 1, 131);
  var s3 := ConsumeResponse(s2, o, rYes);
  var s4 := Dispatch(s3, o);
  assert Valid(s1);
  assert Valid(s2);
  assert Valid(s3);
  assert Valid(s4);
  st := s4;
}

/**
 * WITNESS (C3 W0.2): a COMBINED-CONSTRAINT context (independent requirement +
 * unbound path evidence, no hard deny) is blocked and an ordinary matching YES
 * never dispatches it; the block survives the response.
 */
method WitnessCombinedConstraintBlocked() returns (st: State)
  ensures Valid(st)
  ensures exists o :: (o in st.blocked && o !in st.pending && o !in st.manualGranted &&
    o !in st.dispatched && !DispatchPermitted(st, o))
{
  var c := Context(Manual, false, false, {1, 2}, 7, true, NoEvidence, true, true,
    false, false, false, true, true, 42);
  var o := Occurrence(71, 131, 7, 1);
  var rYes := Response(o, Approve, 7, 1, 132);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, c, 132);
  assert Decide(c).BlockedAsk?;
  var s2 := ConsumeResponse(s1, o, rYes);
  var s3 := Dispatch(s2, o);
  assert Valid(s1);
  assert s2 == s1;
  assert Valid(s3);
  st := s3;
}

/** WITNESS: an admission attempt after revocation creates no authority. */
method WitnessInvalidAdmissionAfterRevocation() returns (st: State)
  ensures Valid(st)
  ensures exists o :: (o in st.revoked && o !in st.autoGranted && o !in st.dispatched && o !in st.manualGranted && !DispatchPermitted(st, o))
{
  var c := Ctx(Manual, false, false, false);
  var o := Occurrence(11, 52, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, Compose(c, true, true), 108);
  var s2 := Revoke(s1, o);
  var s3 := AdmitAndDecide(s2, o, Compose(c, true, true), 109);
  assert Valid(s1);
  assert Valid(s2);
  assert s3 == s2;
  assert Valid(s3);
  st := s3;
}

/**
 * WITNESS: a task/epoch switch leaves an old pending obligation stale: a
 * response carrying the old identity is inert and dispatch is blocked, while
 * the completed dispatch history is preserved.
 */
method WitnessStaleTaskSwitch() returns (st: State)
  ensures Valid(st)
  ensures exists o :: (o in st.pending && o !in st.dispatched && !DispatchPermitted(st, o) && |st.dispatchLog| == 1)
{
  var c := Ctx(Manual, false, false, false);
  var oDone := Occurrence(12, 53, 7, 1);
  var oPend := Occurrence(13, 54, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, oDone, Compose(c, true, true), 110);
  var s2 := Dispatch(s1, oDone);
  var s3 := AdmitAndDecide(s2, oPend, c, 111);
  var s4 := SwitchIdentity(s3, 8, 2);
  var rOld := Response(oPend, Approve, 7, 1, 111);
  var s5 := ConsumeResponse(s4, oPend, rOld);
  assert Valid(s3);
  assert Valid(s4);
  assert s5 == s4;
  assert Valid(s5);
  st := s5;
}

/**
 * WITNESS: two distinct occurrences with EQUAL command text (equal
 * fingerprint) are admitted, dispatched, and appear as TWO distinguishable
 * dispatch events; and a duplicate attempt adds no event.
 */
method WitnessEqualTextDistinctDispatchEvents() returns (st: State)
  ensures Valid(st)
  ensures exists a: Occurrence, b: Occurrence ::
    a != b && a.fingerprint == b.fingerprint &&
    a in st.dispatched && b in st.dispatched && |st.dispatchLog| == 2
{
  var c := Ctx(Manual, false, false, false);
  var a := Occurrence(20, 99, 7, 1);
  var b := Occurrence(21, 99, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, a, Compose(c, true, true), 112);
  var s2 := AdmitAndDecide(s1, b, Compose(c, true, true), 113);
  var s3 := Dispatch(s2, a);
  var s4 := Dispatch(s3, a);
  var s5 := Dispatch(s4, b);
  assert Valid(s3);
  assert s4 == s3;
  assert Valid(s5);
  st := s5;
}

/** WITNESS: evidence for a substituted root set is refused even with all presence bits true. */
method WitnessEvidenceSubstitutionRefused() returns (st: State)
  ensures Valid(st)
  ensures Decide(Compose(Ctx(Manual, false, false, false), true, true)).AutoGrant?
  ensures !EvidenceBound(
    Context(Manual, false, false, {1, 2}, 7, true, Evidence({1}, 7, 42), true, true, false, false,
      false, false, true, 42))
  ensures !Decide(
    Context(Manual, false, false, {1, 2}, 7, true, Evidence({1}, 7, 42), true, true, false, false,
      false, false, true, 42)).AutoGrant?
  ensures Valid(st)
{
  var c := Ctx(Manual, false, false, false);
  var s0 := InitialState(7, 1);
  var a := Occurrence(30, 100, 7, 1);
  var s1 := AdmitAndDecide(s0, a, Compose(c, true, true), 114);
  assert Valid(s1);
  st := s1;
}

/**
 * WITNESS: a valid independent pending obligation survives an unrelated
 * auto-dispatch and is still projected to its own owner.
 */
method WitnessIndependentPendingSurvivesDispatch() returns (st: State)
  ensures Valid(st)
  ensures exists a: Occurrence, b: Occurrence :: (a != b && a.fingerprint == b.fingerprint && a in st.dispatched && b in st.pending && b in Projected(st, 7, 1))
{
  var cAuto := Ctx(Manual, false, false, false);
  var cPend := Context(Manual, false, false, {1, 2}, 7, true, Evidence({1, 2}, 7, 42), true, true,
    false, false, false, false, true, 42);
  var a := Occurrence(40, 99, 7, 1);
  var b := Occurrence(41, 99, 7, 1);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, a, Compose(cAuto, true, true), 115);
  var s2 := AdmitAndDecide(s1, b, cPend, 116);
  var s3 := Dispatch(s2, a);
  assert Valid(s2);
  assert Valid(s3);
  st := s3;
}

/** WITNESS: a hard deny cannot be dispatched by any ordinary or override path. */
method WitnessHardDenyNoDispatch() returns (st: State)
  ensures Valid(st)
  ensures exists o :: (o in st.admitted && o !in st.autoGranted && o !in st.pending && o !in st.blocked && !DispatchPermitted(st, o) && Dispatch(st, o) == st)
{
  var c := Ctx(Manual, true, false, false);
  var o := Occurrence(50, 101, 7, 1);
  var rYes := Response(o, Approve, 7, 1, 117);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o, Compose(c, true, true), 117);
  var s2 := ConsumeResponse(s1, o, rYes);
  var s3 := Dispatch(s2, o);
  assert Valid(s1);
  assert s2 == s1;
  assert Valid(s3);
  st := s3;
}

/**
 * WITNESS (R01 positive side): a legitimately FRESH new occurrence after a
 * terminal rejection is admitted and auto-dispatched normally — rejection
 * settles ONLY the rejected interaction, it does not block later work.
 */
method WitnessFreshOccurrenceAfterRejection() returns (st: State)
  ensures Valid(st)
  ensures exists a: Occurrence, b: Occurrence ::
    (a in st.rejected && b in st.dispatched && a != b && b !in st.rejected)
{
  var c := Ctx(Manual, false, false, false);
  var o1 := Occurrence(60, 120, 7, 1);
  var o2 := Occurrence(61, 121, 7, 1);
  var rNo := Response(o1, Reject, 7, 1, 120);
  var s0 := InitialState(7, 1);
  var s1 := AdmitAndDecide(s0, o1, c, 120);
  var s2 := ConsumeResponse(s1, o1, rNo);
  var s3 := AdmitAndDecide(s2, o2, Compose(c, true, true), 121);
  var s4 := Dispatch(s3, o2);
  assert Valid(s1);
  assert Valid(s2);
  assert Valid(s3);
  assert Valid(s4);
  st := s4;
}
