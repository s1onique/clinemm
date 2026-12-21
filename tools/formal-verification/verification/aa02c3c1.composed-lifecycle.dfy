// ACT-CLINEMM-AA-02-C3-C1-COMPOSED-LIFECYCLE-FORMAL-QUALIFICATION-01
//
// COMPOSED LIFECYCLE AUTHORITY CONSERVATION — occurrences, manual publication,
// committed approval phase, executor admission, terminal disposition.
//
// SCOPE (bounded). This file models the LIFECYCLE LEVEL the AA-02-C3 parent
// did not formalize. It composes the parent decision contract
// (`aa02c2.authority-conservation.dfy`, INCLUDED below — reused, never
// restated) with the production-equivalent occurrence transitions that were
// OBSERVED at the real seam in W1:
//
//   canonical decision            `Decide` over the composed context, made ONCE
//                                 per occurrence
//   grant / owner liveness        the bound task ALL grant and the owner
//                                 identity can be lost after the decision
//                                 (`SessionAutoApprovalStore.setOverride`,
//                                  epoch fence / owner switch)
//   manual publication            an approval card row published for the
//                                 occurrence (coordinator manual branch only)
//   committed approval phase      the `awaiting_approval` turn phase committed
//                                 by the coordinator (manual branch only)
//   executor admission            ONE admission per occurrence, and only from a
//                                 live authorized decision or a real operator
//                                 authorization event
//   terminalization               ONE terminal disposition per occurrence
//
// NOT MODELLED (honest restriction): transport delivery, the OS process, the
// containment kernel, provider streaming, retries, and any concurrency beyond
// the sequential interleaving of per-occurrence events modelled here. The
// model is a single-occurrence lifecycle with an occurrence id: events for any
// OTHER occurrence are inert (L6). No claim of eventual completion is made
// (L4 is CONDITIONAL on a completed admitted trace).
//
// AUTHORITY vs OBSERVATION. The counters (`manualPublished`,
// `approvalWaitCommitted`, `admitted`, `terminal`) are OBSERVATIONS. They never
// establish authority: the only authority facts consulted by an admission
// transition are the canonical decision, the liveness of the owner/grant, and
// the real operator authorization event (L1, L5). No transition reads a counter
// to grant permission to anything except the at-most-once / at-most-one-terminal
// guards.
//
// TRUST BOUNDARY: this file, Dafny 4.11, Boogie and the effective SMT solver.
// No `assume`, no `{:axiom}`, no `{:verify false}`, no `expect`, no bodyless
// declaration (audited mechanically by the producer).

include "aa02c2.authority-conservation.dfy"

/**
 * The per-request facts of ONE occurrence at the decision seam: the trusted
 * host facts `evaluateOne` consumes (the included parent model's vocabulary)
 * plus the execution obligations the decision carries.
 *
 * `obligations` are the execution constraints the plan requires for this
 * occurrence (hardened argv, containment obligations). They are an INPUT to the
 * decision and must reach the executor and the terminal disposition unchanged.
 */
datatype ReqFacts = ReqFacts(
  baseMode: Mode,
  denyRule: bool,
  repr: Repr,
  ruleMatched: bool,
  pathBearing: bool,
  evidenceBound: bool,
  structuredDetermination: bool,
  obligations: set<int>
)

/**
 * The composed context for THIS occurrence's live authority state. This is the
 * exact production composition boundary: the task-scoped ALL delegation is
 * applied only while the owner identity and the grant are BOTH live
 * (`SessionAutoApprovalStore.getOverride(activeSessionId)` answers only for the
 * live active id; a stale/revoked binding answers "none").
 */
function DecisionCtx(s: Life, f: ReqFacts): Ctx {
  ComposedCtx(
    if s.ownerLive then IdentityBound else IdentityInvalid,
    if s.grantLive then DelegationGranted else DelegationNone,
    f.baseMode, f.denyRule, f.repr, f.ruleMatched, f.pathBearing, f.evidenceBound,
    f.structuredDetermination)
}

/** The lifecycle events of ONE occurrence. */
datatype Ev =
  /** The canonical decision for the occurrence (the atomic evaluator call). */
  | EvDecide(f: ReqFacts)
  /** An approval card row was published (manual branch only). */
  | EvManualPublish
  /** The committed `awaiting_approval` turn phase (manual branch only). */
  | EvCommitApprovalWait
  /** A REAL operator authorization event consumed for this occurrence. */
  | EvManualAuthorize
  /** Executor admission on AUTOMATIC authority. */
  | EvAdmitAuto
  /** Executor admission on a real operator authorization event. */
  | EvAdmitManual
  /** Terminal tool result / disposition for the occurrence. */
  | EvTerminalize
  /** The bound task ALL grant was revoked. */
  | EvRevoke
  /** The owner identity changed (epoch fence / owner switch). */
  | EvSwitchOwner

/**
 * The modelled state of ONE occurrence lifecycle.
 *
 * Authority facts:    decided, decision, ownerLive, grantLive, manualAuthorized
 * Observation counts: manualPublished, approvalWaitCommitted, admitted, terminal
 * Constraints:        constraints (required), admittedConstraints (handed to the
 *                     executor), terminalConstraints (carried to the terminal
 *                     disposition)
 */
datatype Life = Life(
  occ: int,
  decided: bool,
  decision: Decision,
  ownerLive: bool,
  grantLive: bool,
  manualPublished: nat,
  approvalWaitCommitted: nat,
  manualAuthorized: bool,
  admitted: nat,
  terminal: nat,
  constraints: set<int>,
  admittedConstraints: set<int>,
  terminalConstraints: set<int>
)

/**
 * The initial state of a fresh occurrence: no decision, both authority facts
 * live (the production base state of a fresh task), and no lifecycle event.
 */
function Initial(occ: int): Life {
  Life(occ, false, Ask, true, true, 0, 0, false, 0, 0, {}, {}, {})
}

/**
 * One transition of the occurrence lifecycle.
 *
 * `occ` is the occurrence this event is addressed to. An event addressed to a
 * DIFFERENT occurrence is inert (the state is unchanged): the model tracks one
 * occurrence, so cross-occurrence attribution is impossible by construction and
 * is proven as L6_ForeignOccurrenceInert.
 *
 * Guard rationale (each guard is a production fact observed in W1):
 *   - the canonical decision is made ONCE (`if s.decided then s`) — the
 *     coordinator consumes the atomic evaluator once per request;
 *   - manual publication and the committed approval phase exist ONLY for an
 *     unresolved ASK (the coordinator returns early on the automatic ALLOW path
 *     BEFORE `approval.ui.published.v2` and BEFORE `setTurnPhase`);
 *   - a real operator authorization event exists only for an ASK occurrence
 *     that actually reached the committed approval wait;
 *   - automatic admission requires the canonical ALLOW decision AND a still-live
 *     owner + grant (the composed `admissionRevalidation` guard);
 *   - manual admission requires the real operator authorization event;
 *   - at most one admission and at most one terminal disposition per occurrence;
 *   - revocation clears the grant; an owner switch clears the owner liveness.
 */
function Step(s: Life, occ: int, e: Ev): Life {
  if occ != s.occ then s
  else
    match e
    case EvDecide(f) =>
      if s.decided then s
      else
        var d := Decide(DecisionCtx(s, f));
        Life(s.occ, true, d, s.ownerLive, s.grantLive, s.manualPublished, s.approvalWaitCommitted,
          s.manualAuthorized, s.admitted, s.terminal, f.obligations, s.admittedConstraints,
          s.terminalConstraints)
    case EvManualPublish =>
      if s.decided && s.decision == Ask then
        Life(s.occ, s.decided, s.decision, s.ownerLive, s.grantLive, s.manualPublished + 1,
          s.approvalWaitCommitted, s.manualAuthorized, s.admitted, s.terminal, s.constraints,
          s.admittedConstraints, s.terminalConstraints)
      else s
    case EvCommitApprovalWait =>
      if s.decided && s.decision == Ask then
        Life(s.occ, s.decided, s.decision, s.ownerLive, s.grantLive, s.manualPublished,
          s.approvalWaitCommitted + 1, s.manualAuthorized, s.admitted, s.terminal, s.constraints,
          s.admittedConstraints, s.terminalConstraints)
      else s
    case EvManualAuthorize =>
      if s.decided && s.decision == Ask && s.approvalWaitCommitted > 0 then
        Life(s.occ, s.decided, s.decision, s.ownerLive, s.grantLive, s.manualPublished,
          s.approvalWaitCommitted, true, s.admitted, s.terminal, s.constraints,
          s.admittedConstraints, s.terminalConstraints)
      else s
    case EvAdmitAuto =>
      if s.decided && s.decision == Allow && s.ownerLive && s.grantLive && s.admitted == 0 then
        Life(s.occ, s.decided, s.decision, s.ownerLive, s.grantLive, s.manualPublished,
          s.approvalWaitCommitted, s.manualAuthorized, 1, s.terminal, s.constraints, s.constraints,
          s.terminalConstraints)
      else s
    case EvAdmitManual =>
      if s.decided && s.decision == Ask && s.manualAuthorized && s.admitted == 0 then
        Life(s.occ, s.decided, s.decision, s.ownerLive, s.grantLive, s.manualPublished,
          s.approvalWaitCommitted, s.manualAuthorized, 1, s.terminal, s.constraints, s.constraints,
          s.terminalConstraints)
      else s
    case EvTerminalize =>
      if s.admitted == 1 && s.terminal == 0 then
        Life(s.occ, s.decided, s.decision, s.ownerLive, s.grantLive, s.manualPublished,
          s.approvalWaitCommitted, s.manualAuthorized, s.admitted, 1, s.constraints,
          s.admittedConstraints, s.admittedConstraints)
      else s
    case EvRevoke =>
      Life(s.occ, s.decided, s.decision, s.ownerLive, false, s.manualPublished,
        s.approvalWaitCommitted, s.manualAuthorized, s.admitted, s.terminal, s.constraints,
        s.admittedConstraints, s.terminalConstraints)
    case EvSwitchOwner =>
      Life(s.occ, s.decided, s.decision, false, s.grantLive, s.manualPublished,
        s.approvalWaitCommitted, s.manualAuthorized, s.admitted, s.terminal, s.constraints,
        s.admittedConstraints, s.terminalConstraints)
}

// ----------------------------------------------------------- the invariant

/**
 * LIFECYCLE INVARIANT. Every transition preserves it (StepPreservesValid) and
 * every trace from an initial state satisfies it (TraceFromInitialSatisfiesValid).
 *
 * The invariant deliberately does NOT read the observation counters for
 * authority. It records what the counters can legitimately show, and what an
 * admission / terminal disposition requires.
 */
predicate Valid(s: Life) {
  // at most one executor admission and at most one terminal disposition
  s.admitted <= 1 &&
  s.terminal <= s.admitted &&
  // an occurrence with no canonical decision has no lifecycle facts yet
  (!s.decided ==> (s.manualPublished == 0 && s.approvalWaitCommitted == 0 && !s.manualAuthorized &&
    s.admitted == 0 && s.terminal == 0)) &&
  // manual interaction exists only for an unresolved ASK decision
  (s.manualPublished > 0 ==> s.decided && s.decision == Ask) &&
  (s.approvalWaitCommitted > 0 ==> s.decided && s.decision == Ask) &&
  (s.manualAuthorized ==> s.decided && s.decision == Ask) &&
  // admission requires an authorized decision of the matching kind
  (s.admitted > 0 ==> s.decision == Allow || (s.decision == Ask && s.manualAuthorized)) &&
  // execution obligations are conserved into admission and terminalization
  (s.admitted > 0 ==> s.admittedConstraints == s.constraints) &&
  (s.terminal > 0 ==> s.terminalConstraints == s.admittedConstraints)
}

/** The initial state satisfies the invariant. */
lemma InitSatisfiesValid(occ: int)
  ensures Valid(Initial(occ))
{
}

/**
 * INDUCTIVE PRESERVATION: every single transition of the model preserves the
 * lifecycle invariant. This is the inductive step — the proofs below are NOT
 * example checks, they hold for symbolic state and symbolic event.
 */
lemma StepPreservesValid(s: Life, occ: int, e: Ev)
  requires Valid(s)
  ensures Valid(Step(s, occ, e))
{
}

/**
 * A trace is a sequence of (occurrence, event) pairs applied in order. Events
 * for a foreign occurrence are inert (Step returns the state unchanged), so a
 * trace may interleave arbitrary other occurrences without affecting this one.
 */
function Run(s: Life, evs: seq<(int, Ev)>): Life
  decreases |evs|
{
  if |evs| == 0 then s else Run(Step(s, evs[0].0, evs[0].1), evs[1..])
}

/** Trace-level induction: preservation over any finite interleaving. */
lemma TracePreservesValid(s: Life, evs: seq<(int, Ev)>)
  requires Valid(s)
  ensures Valid(Run(s, evs))
  decreases |evs|
{
  if |evs| == 0 {
  } else {
    StepPreservesValid(s, evs[0].0, evs[0].1);
    TracePreservesValid(Step(s, evs[0].0, evs[0].1), evs[1..]);
  }
}

/** Every trace from a fresh occurrence satisfies the lifecycle invariant. */
lemma TraceFromInitialSatisfiesValid(occ: int, evs: seq<(int, Ev)>)
  ensures Valid(Run(Initial(occ), evs))
{
  InitSatisfiesValid(occ);
  TracePreservesValid(Initial(occ), evs);
}

// ------------------------------------------------------- L1..L6 obligations

/**
 * L1 — DECISION-AUTHORITY CONSERVATION.
 *
 * Any automatic admission derives from a canonical ALLOW decision made for this
 * occurrence over a STILL-LIVE owner identity and grant. A manual admission
 * derives from a real operator authorization event. No other route to an
 * admission exists: the transition is the only way `admitted` can change.
 */
lemma L1_AutomaticAdmissionRequiresLiveAuthorizedDecision(s: Life, occ: int)
  requires Valid(s)
  ensures
    var n := Step(s, occ, EvAdmitAuto);
    n.admitted > s.admitted ==>
      s.decided && s.decision == Allow && s.ownerLive && s.grantLive
{
}

lemma L1_ManualAdmissionRequiresOperatorAuthorization(s: Life, occ: int)
  requires Valid(s)
  ensures
    var n := Step(s, occ, EvAdmitManual);
    n.admitted > s.admitted ==> s.decided && s.decision == Ask && s.manualAuthorized
{
}

/**
 * L1 corollary — ABSENCE OF EVIDENCE CANNOT ESTABLISH ADMISSION. When the
 * governed facts establish neither a safe rule with bound evidence nor a
 * complete structured determination, the canonical decision is NOT ALLOW
 * (parent F3), so the very next automatic admission transition cannot admit.
 */
lemma L1_AbsentEvidenceCannotEstablishAdmission(s: Life, occ: int, f: ReqFacts)
  requires Valid(s)
  requires !s.decided
  requires WellFormed(DecisionCtx(s, f))
  requires (f.repr == Opaque && !f.structuredDetermination)
        || (f.ruleMatched && f.pathBearing && !f.evidenceBound)
  ensures
    var d := Step(s, occ, EvDecide(f));
    var a := Step(d, occ, EvAdmitAuto);
    a.admitted == s.admitted
{
  F3_UnknownAuthoritySafety(DecisionCtx(s, f));
}

/**
 * L1 corollary — publication and committed approval-wait counters confer NO
 * authority: an unresolved ASK without a real operator authorization event can
 * never be admitted, no matter how many manual interactions were observed.
 */
lemma L1_PublicationConfersNoAuthority(s: Life, occ: int)
  requires Valid(s)
  requires s.decided && s.decision == Ask && !s.manualAuthorized
  ensures Step(s, occ, EvAdmitAuto).admitted == s.admitted
  ensures Step(s, occ, EvAdmitManual).admitted == s.admitted
{
}

/**
 * L2 — TRANSPARENT AUTOMATIC PATH.
 *
 * For a qualified ALLOW with live authority following a completed admitted
 * trace, the manual approval publication count is 0 AND the committed
 * approval-wait count is 0: the operator is not shown an approval workflow.
 */
lemma L2_TransparentAutomaticPath(s: Life, evs: seq<(int, Ev)>)
  requires Valid(s)
  ensures
    var r := Run(s, evs);
    (r.decided && r.decision == Allow && r.admitted == 1 && r.terminal == 1) ==>
      r.manualPublished == 0 && r.approvalWaitCommitted == 0
{
  TracePreservesValid(s, evs);
}

/**
 * L3 — AT-MOST-ONCE ADMISSION. Within one occurrence no legal transition trace
 * admits execution more than once (and no trace produces more than one terminal
 * disposition).
 */
lemma L3_AtMostOnceAdmission(s: Life, evs: seq<(int, Ev)>)
  requires Valid(s)
  ensures
    var r := Run(s, evs);
    r.admitted <= 1 && r.terminal <= r.admitted && r.terminal <= 1
{
  TracePreservesValid(s, evs);
}

/**
 * L4 — CONDITIONAL PROGRESS / CARDINALITY. For the SELECTED successfully
 * completed admitted trace (admitted == 1 and terminal == 1), exactly one
 * admission and one terminal disposition occurred and the terminal disposition
 * carries the same obligations. This is CONDITIONAL: the model claims NO
 * eventual completion and NO transport liveness.
 */
lemma L4_CompletedAdmittedCardinality(s: Life, evs: seq<(int, Ev)>)
  requires Valid(s)
  ensures
    var r := Run(s, evs);
    (r.admitted == 1 && r.terminal == 1) ==>
      r.admittedConstraints == r.constraints &&
      r.terminalConstraints == r.constraints
{
  TracePreservesValid(s, evs);
}

/**
 * L5 — REFUSAL AND REVOCATION.
 *   (a) a canonical DENY never admits, under any following event;
 *   (b) a pending ASK without a real operator authorization event never admits;
 *   (c) a revoked grant blocks automatic dispatch even after a canonical ALLOW;
 *   (d) an owner switch blocks automatic dispatch for the stale occurrence.
 */
lemma L5_DenialNeverAdmits(s: Life, occ: int, e: Ev)
  requires Valid(s)
  requires s.decided && s.decision == Deny
  ensures Step(s, occ, e).admitted == s.admitted
{
}

lemma L5_PendingAskWithoutAuthorizationNeverAdmits(s: Life, occ: int)
  requires Valid(s)
  requires s.decided && s.decision == Ask && !s.manualAuthorized
  ensures Step(s, occ, EvAdmitAuto).admitted == s.admitted
  ensures Step(s, occ, EvAdmitManual).admitted == s.admitted
{
}

lemma L5_RevocationBlocksAutomaticDispatch(s: Life, occ: int)
  requires Valid(s)
  ensures
    var r := Step(s, occ, EvRevoke);
    var a := Step(r, occ, EvAdmitAuto);
    a.admitted == s.admitted
{
}

lemma L5_OwnerSwitchBlocksAutomaticDispatch(s: Life, occ: int)
  requires Valid(s)
  ensures
    var r := Step(s, occ, EvSwitchOwner);
    var a := Step(r, occ, EvAdmitAuto);
    a.admitted == s.admitted
{
}

/**
 * L6 — IDENTITY / CONSTRAINT CONSERVATION.
 *   (a) events for a foreign occurrence are inert;
 *   (b) the occurrence identity of the tracked lifecycle is immutable;
 *   (c) the required execution obligations are conserved into admission and
 *       into the terminal disposition.
 */
lemma L6_ForeignOccurrenceInert(s: Life, occ: int, e: Ev)
  requires occ != s.occ
  ensures Step(s, occ, e) == s
{
}

lemma StepOccKeepsOcc(s: Life, occ: int, e: Ev)
  ensures Step(s, occ, e).occ == s.occ
{
}

lemma L6_OccurrenceIdentityImmutable(s: Life, evs: seq<(int, Ev)>)
  ensures Run(s, evs).occ == s.occ
  decreases |evs|
{
  if |evs| == 0 {
  } else {
    StepOccKeepsOcc(s, evs[0].0, evs[0].1);
    L6_OccurrenceIdentityImmutable(Step(s, evs[0].0, evs[0].1), evs[1..]);
  }
}

lemma L6_ConstraintConservation(s: Life, evs: seq<(int, Ev)>)
  requires Valid(s)
  ensures
    var r := Run(s, evs);
    (r.admitted > 0 ==> r.admittedConstraints == r.constraints) &&
    (r.terminal > 0 ==> r.terminalConstraints == r.constraints)
{
  TracePreservesValid(s, evs);
}

// ------------------------------------------------- formal witnesses

/**
 * The governed facts of a qualified compound repository inspection under the
 * live task-scoped ALL grant (the AA-02-C3 promoted surface S1/S2/S3): an
 * OPAQUE composition with a COMPLETE, source-bound structured determination and
 * bound workspace evidence. Every operand is authorized, no leaf is unsafe.
 */
function QualifiedCompound(): ReqFacts {
  ReqFacts(Manual, false, Opaque, false, true, true, true, {7})
}

/** The same compound WITHOUT the structured determination (parent ablation). */
function UndeterminedCompound(): ReqFacts {
  ReqFacts(Manual, false, Opaque, false, true, true, false, {7})
}

/** A hard-denied compound (controlling explicit host DENY). */
function DeniedCompound(): ReqFacts {
  ReqFacts(Manual, true, Opaque, false, true, true, true, {7})
}

/**
 * WITNESS (non-vacuity, S1): the automatic path is REACHABLE. Under the live
 * bound task ALL grant a qualified compound decides ALLOW, is admitted once and
 * terminalizes once, with ZERO manual publication and ZERO committed
 * approval-wait phases.
 */
method WitnessS1AutoPath() returns (r: Life)
  ensures Valid(r)
  ensures r.occ == 11
  ensures r.decided && r.decision == Allow
  ensures r.manualPublished == 0 && r.approvalWaitCommitted == 0
  ensures r.admitted == 1 && r.terminal == 1
  ensures r.admittedConstraints == r.constraints && r.terminalConstraints == r.constraints
{
  var evs: seq<(int, Ev)> := [
    (11, EvDecide(QualifiedCompound())),
    (11, EvAdmitAuto),
    (11, EvTerminalize)
  ];
  r := Run(Initial(11), evs);
  assert Valid(r);
}

/** WITNESS (non-vacuity, S2): independent occurrence on the same path. */
method WitnessS2AutoPath() returns (r: Life)
  ensures Valid(r)
  ensures r.occ == 12
  ensures r.decided && r.decision == Allow
  ensures r.manualPublished == 0 && r.approvalWaitCommitted == 0
  ensures r.admitted == 1 && r.terminal == 1
{
  var evs: seq<(int, Ev)> := [
    (12, EvDecide(QualifiedCompound())),
    (12, EvAdmitAuto),
    (12, EvTerminalize)
  ];
  r := Run(Initial(12), evs);
  assert Valid(r);
}

/** WITNESS (non-vacuity, S3): independent occurrence on the same path. */
method WitnessS3AutoPath() returns (r: Life)
  ensures Valid(r)
  ensures r.occ == 13
  ensures r.decided && r.decision == Allow
  ensures r.manualPublished == 0 && r.approvalWaitCommitted == 0
  ensures r.admitted == 1 && r.terminal == 1
{
  var evs: seq<(int, Ev)> := [
    (13, EvDecide(QualifiedCompound())),
    (13, EvAdmitAuto),
    (13, EvTerminalize)
  ];
  r := Run(Initial(13), evs);
  assert Valid(r);
}

/**
 * WITNESS (refusal control): WITHOUT the structured determination the same
 * compound decides ASK, the automatic admission transition cannot admit, and a
 * manual publication / committed approval wait may exist — but admission then
 * requires the REAL operator authorization event.
 */
method WitnessUndeterminedManualAsk() returns (r: Life)
  ensures Valid(r)
  ensures r.decided && r.decision == Ask
  ensures r.admitted == 0
  ensures r.manualPublished == 1 && r.approvalWaitCommitted == 1
  ensures !r.manualAuthorized
{
  var evs: seq<(int, Ev)> := [
    (21, EvDecide(UndeterminedCompound())),
    (21, EvManualPublish),
    (21, EvCommitApprovalWait),
    (21, EvAdmitAuto)
  ];
  r := Run(Initial(21), evs);
  assert Valid(r);
}

/** WITNESS (refusal control): a hard DENY admits nothing under any event. */
method WitnessHardDenyNeverAdmits() returns (r: Life)
  ensures Valid(r)
  ensures r.decided && r.decision == Deny
  ensures r.admitted == 0 && r.terminal == 0
  ensures r.manualPublished == 0 && r.approvalWaitCommitted == 0
{
  var evs: seq<(int, Ev)> := [
    (31, EvDecide(DeniedCompound())),
    (31, EvAdmitAuto),
    (31, EvAdmitManual),
    (31, EvManualPublish),
    (31, EvCommitApprovalWait),
    (31, EvManualAuthorize),
    (31, EvTerminalize)
  ];
  r := Run(Initial(31), evs);
  assert Valid(r);
}

/**
 * WITNESS (revocation control): a grant revoked AFTER the canonical ALLOW and
 * BEFORE dispatch blocks the automatic admission; the occurrence is not
 * admitted by any stale authority.
 */
method WitnessRevocationBeforeDispatch() returns (r: Life)
  ensures Valid(r)
  ensures r.decided && r.decision == Allow
  ensures !r.grantLive
  ensures r.admitted == 0
{
  var evs: seq<(int, Ev)> := [
    (41, EvDecide(QualifiedCompound())),
    (41, EvRevoke),
    (41, EvAdmitAuto)
  ];
  r := Run(Initial(41), evs);
  assert Valid(r);
}

/** WITNESS (owner-change control): an owner switch blocks the stale admission. */
method WitnessOwnerSwitchBeforeDispatch() returns (r: Life)
  ensures Valid(r)
  ensures r.decided && r.decision == Allow
  ensures !r.ownerLive
  ensures r.admitted == 0
{
  var evs: seq<(int, Ev)> := [
    (51, EvDecide(QualifiedCompound())),
    (51, EvSwitchOwner),
    (51, EvAdmitAuto)
  ];
  r := Run(Initial(51), evs);
  assert Valid(r);
}

/**
 * WITNESS (at-most-once, duplicate/replay control): a duplicate automatic
 * admission attempt does NOT admit a second time and does not duplicate the
 * terminal disposition.
 */
method WitnessDuplicateAdmissionAttempt() returns (r: Life)
  ensures Valid(r)
  ensures r.admitted == 1 && r.terminal == 1
  ensures r.manualPublished == 0 && r.approvalWaitCommitted == 0
{
  var evs: seq<(int, Ev)> := [
    (61, EvDecide(QualifiedCompound())),
    (61, EvAdmitAuto),
    (61, EvAdmitAuto),
    (61, EvTerminalize),
    (61, EvTerminalize),
    (61, EvAdmitManual)
  ];
  r := Run(Initial(61), evs);
  assert Valid(r);
}

/**
 * WITNESS (foreign-occurrence control): a full lifecycle for another
 * occurrence leaves this occurrence's lifecycle entirely untouched.
 */
method WitnessForeignOccurrenceInert() returns (r: Life)
  ensures Valid(r)
  ensures r.occ == 71
  ensures r.admitted == 1 && r.terminal == 1
  ensures r.manualPublished == 0 && r.approvalWaitCommitted == 0
{
  var evs: seq<(int, Ev)> := [
    (71, EvDecide(QualifiedCompound())),
    (72, EvDecide(DeniedCompound())),
    (72, EvManualPublish),
    (72, EvAdmitAuto),
    (71, EvAdmitAuto),
    (71, EvTerminalize)
  ];
  r := Run(Initial(71), evs);
  assert Valid(r);
}

// ------------------------------------------- counterfactual negative controls

/**
 * COUNTERFACTUAL NEGATIVE CONTROLS — sensitivity of the proved invariants.
 *
 * A MUTANT transition system is defined with exactly ONE guard removed per
 * mutant. Each mutant is then shown to reach a state that the lifecycle
 * invariant REJECTS or that admits without authority, establishing that the
 * corresponding guard (and hence the corresponding proof obligation) is
 * load-bearing rather than vacuous. These are proof-sensitivity witnesses, NOT
 * production behaviour: the mutants are not reachable from the production path.
 */
function StepMutant(s: Life, occ: int, e: Ev): Life {
  if occ != s.occ then s
  else
    match e
    case EvAdmitAuto =>
      // MUTANT A: the automatic admission guard drops the decision == Allow and
      // the owner/grant liveness requirement (the L1/L5 authority guard).
      if s.admitted == 0 then
        Life(s.occ, s.decided, s.decision, s.ownerLive, s.grantLive, s.manualPublished,
          s.approvalWaitCommitted, s.manualAuthorized, 1, s.terminal, s.constraints, s.constraints,
          s.terminalConstraints)
      else s
    case EvManualPublish =>
      // MUTANT B: publication guard drops the decision == Ask requirement
      // (permits a manual approval publication for an automatic ALLOW).
      Life(s.occ, s.decided, s.decision, s.ownerLive, s.grantLive, s.manualPublished + 1,
        s.approvalWaitCommitted, s.manualAuthorized, s.admitted, s.terminal, s.constraints,
        s.admittedConstraints, s.terminalConstraints)
    case EvAdmitManual =>
      // MUTANT C: manual admission guard drops the operator authorization
      // requirement (permits admission on a pending ASK).
      if s.admitted == 0 then
        Life(s.occ, s.decided, s.decision, s.ownerLive, s.grantLive, s.manualPublished,
          s.approvalWaitCommitted, s.manualAuthorized, 1, s.terminal, s.constraints, s.constraints,
          s.terminalConstraints)
      else s
    case _ => Step(s, occ, e)
}

/**
 * NEGATIVE CONTROL A — without the L1/L5 authority guard a DENIED occurrence
 * is admitted, and the lifecycle invariant rejects the resulting state.
 */
lemma NegativeControl_AdmissionAuthorityGuardLoadBearing() {
  var evs: seq<(int, Ev)> := [(81, EvDecide(DeniedCompound())), (81, EvAdmitAuto)];
  var r := RunMutant(Initial(81), evs);
  assert r.admitted == 1;
  assert r.decision == Deny;
  assert !Valid(r);
}

/**
 * NEGATIVE CONTROL B — without the L2 publication guard an ALLOW occurrence
 * publishes a manual approval card, breaking the L2 transparency conclusion.
 */
lemma NegativeControl_ManualPublicationGuardLoadBearing() {
  var evs: seq<(int, Ev)> := [
    (82, EvDecide(QualifiedCompound())),
    (82, EvManualPublish),
    (82, EvAdmitAuto),
    (82, EvTerminalize)
  ];
  var r := RunMutant(Initial(82), evs);
  assert r.decision == Allow;
  assert r.admitted == 1 && r.terminal == 1;
  assert r.manualPublished == 1;
  assert !Valid(r);
}

/**
 * NEGATIVE CONTROL C — without the L5 operator-authorization guard an
 * unresolved ASK is admitted on publication alone.
 */
lemma NegativeControl_ManualAuthorizationGuardLoadBearing() {
  var evs: seq<(int, Ev)> := [
    (83, EvDecide(UndeterminedCompound())),
    (83, EvManualPublish),
    (83, EvCommitApprovalWait),
    (83, EvAdmitManual)
  ];
  var r := RunMutant(Initial(83), evs);
  assert r.decision == Ask;
  assert r.admitted == 1;
  assert !r.manualAuthorized;
  assert !Valid(r);
}

/** Mutant trace runner. */
function RunMutant(s: Life, evs: seq<(int, Ev)>): Life
  decreases |evs|
{
  if |evs| == 0 then s else RunMutant(StepMutant(s, evs[0].0, evs[0].1), evs[1..])
}
