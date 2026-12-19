// ACT-CLINEMM-VTK-CFP-02 — COMPACTION FACT CONSERVATION KERNEL (explicit abstraction).
//
// Hand-authored, source-bound Dafny model of the LocalRuntimeHost compaction
// representation and the INDEPENDENT runtime authority separation. The transition
// is DERIVED from concrete fields: the protected projection A(s) is read from
// the concrete `authority` field, never copied into a ghost postcondition.
// Nothing here says the production implementation is proved; production
// correspondence is a separate, bounded obligation (W4).
//
// PROJECTIONS (see .factory/acts/ACT-CLINEMM-VTK-CFP-02/CFP02-ABSTRACTION.md)
//   A(s)  semantic authority           — s.authority                (map<FactKey, Fact>)
//   T(s)  canonical source transcript  — s.transcript               (seq<Message>)
//   B(s)  concrete compaction boundary — s.boundary                 (InstalledBoundary)
//   C(s)  deterministic carry-forward  — Collect(transcript, boundary.sourceMessageCount)
//   N(s)  untrusted narrative          — s.narrative                (seq<Message>)
//   iteration / consumption            — advance ONLY by an authorized event.
//
// TRUST BOUNDARY: this file, Dafny 4.11, Boogie and the effective SMT solver.
// No `assume`, no `{:axiom}`, no `{:verify false}`, no `expect`, no bodyless
// declaration in this file. Environmental assumptions are explicit:
//   * hash/collision abstraction: `source_prefix_hash` is modelled as the
//     canonical prefix CONTENT (`sourcePrefixIdentity`). Production realises it
//     as a sha256 digest; collision-freedom / canonicalisation of that digest is
//     an explicit TCB assumption recorded in the abstraction document and is
//     NOT proved here. Nothing in the proof derives a fact from the token.
//   * canonical transcript: `s.transcript` models the CANONICAL messages only
//     (display-only messages are excluded, as `canonicalSourceMessages` does).
//   * timestamp ordering: `updated_at` is modelled as a monotone ordinal `nat`.
//   * the storage backend is not modelled as a verified implementation.
// ---------------------------------------------------------------------------

// --------------------------------------------------------------- fact domain

datatype ClassId =
  | SessionTaskEpochIdentity
  | CompactionStateBoundary
  | TwlWorkAndSettlement
  | BackgroundTerminalObservation
  | ResourceBudgetState
  | EvidenceAndVerification
  | RepositoryActIdentity
  | OperatorConstraint
  | ExplicitInvalidationSupersession
  | NarrativeSummaryProse // excluded from authority

// Typed status. `Pending` / `Settled` model the typed pending/settled
// distinction; `Active` is a live authoritative value; `Superseded` / `Revoked`
// are terminal for a value and are never reactivated by a compaction.
datatype FactStatus = Pending | Active | Settled | Superseded | Revoked

// A stable per-fact identity: class + scope + identity. Two facts in the SAME
// class and scope with DIFFERENT `identity` are distinct keys and are conserved
// independently (a class id is not a unique fact key).
datatype FactKey = FactKey(cls: ClassId, scope: string, identity: string)

// Full canonical value + typed status + provenance/record link + revision.
datatype Fact = Fact(value: string, status: FactStatus, provenance: string, revision: nat)

type Authority = map<FactKey, Fact>

// ------------------------------------------------------------- concrete state

datatype Role = User | Assistant | Tool

// One canonical message. `registration` is the typed registration record a
// canonical message may carry (e.g. a verified tool outcome); at most ONE per
// message in this bounded model.
datatype Registration =
  | NoRegistration
  | Register(key: FactKey, fact: Fact)

datatype Message = Message(role: Role, content: string, registration: Registration)

function RegisteredKeys(m: Message): seq<FactKey> {
  match m.registration
  case NoRegistration => []
  case Register(k, _) => [k]
}

function RegisteredFact(m: Message): seq<Fact> {
  match m.registration
  case NoRegistration => []
  case Register(_, f) => [f]
}

function LastKey(t: seq<Message>): string {
  if |t| == 0 then "" else t[|t| - 1].content
}


// The concrete compaction boundary representation (SessionCompactionState).
// `sourcePrefixIdentity` is the hash-model: the canonical prefix content.
datatype Boundary = Boundary(
  version: nat,
  updatedAt: nat,              // updated_at ordinal (monotone)
  conversationId: string,      // scope binding
  sourceMessageCount: nat,     // cutoff into the canonical transcript
  sourcePrefixIdentity: seq<Message>, // source_prefix_hash comparison token model
  sourceLastMessageKey: string
)

datatype InstalledBoundary = NoBoundary | Installed(b: Boundary)

datatype State = State(
  sessionId: string,
  authority: Authority,
  transcript: seq<Message>,
  boundary: InstalledBoundary,
  narrative: seq<Message>,
  iteration: nat,   // decision iteration / ordinal (not semantic authority)
  consumption: nat  // resource consumption (not semantic authority)
)

// ---------------------------------------------------------------- projections

function A(s: State): Authority { s.authority }
function T(s: State): seq<Message> { s.transcript }
function B(s: State): InstalledBoundary { s.boundary }
function N(s: State): seq<Message> { s.narrative }

// Deterministic carry-forward derived from the CANONICAL transcript prefix that
// the installed boundary names. Registration keys are unique in a valid
// transcript (see UniqueRegistrations), so "later wins" cannot mutate a value.
function Collect(t: seq<Message>, count: nat): map<FactKey, Fact> {
  if count == 0 then map[]
  else if count > |t| then Collect(t, count - 1)
  else
    var rest := Collect(t, count - 1);
    if |RegisteredKeys(t[count - 1])| == 1
    then rest[RegisteredKeys(t[count - 1])[0] := RegisteredFact(t[count - 1])[0]]
    else rest
}

function C(s: State): map<FactKey, Fact> {
  match s.boundary
  case NoBoundary => map[]
  case Installed(b) => Collect(s.transcript, b.sourceMessageCount)
}

// ------------------------------------------------------------- valid concrete

predicate UniqueRegistrations(t: seq<Message>) {
  forall i, j: nat ::
    0 <= i < j < |t| && |RegisteredKeys(t[i])| == 1 && |RegisteredKeys(t[j])| == 1
    ==> RegisteredKeys(t[i])[0] != RegisteredKeys(t[j])[0]
}

predicate ValidConcrete(s: State) {
  s.sessionId != "" &&
  UniqueRegistrations(s.transcript) &&
  (match s.boundary
   case NoBoundary => true
   case Installed(b) =>
     b.version == 1 &&
     b.conversationId == s.sessionId &&
     b.sourceMessageCount <= |s.transcript| &&
     b.sourcePrefixIdentity == s.transcript[..b.sourceMessageCount] &&
     (b.sourceMessageCount > 0 ==>
        b.sourceLastMessageKey == LastKey(s.transcript[..b.sourceMessageCount])))
}


// ----------------------------------------------------- source-supported guards

// projectSessionCompactionState: cutoff within the transcript and matching
// prefix identity (and legacy last-message-key match).
predicate Projectable(s: State, c: Candidate) {
  c.boundary.sourceMessageCount <= |s.transcript| &&
  c.boundary.sourcePrefixIdentity == s.transcript[..c.boundary.sourceMessageCount] &&
  (c.boundary.sourceMessageCount > 0 ==>
     c.boundary.sourceLastMessageKey == LastKey(s.transcript[..c.boundary.sourceMessageCount]))
}

// canPersistCompactionState: conversation_id present and bound to the session.
predicate ScopeBound(s: State, c: Candidate) {
  s.sessionId != "" &&
  c.boundary.conversationId != "" &&
  c.boundary.conversationId == s.sessionId &&
  c.boundary.version == 1
}

// isIncomingCompactionStateStale.
predicate IsStale(incoming: Boundary, current: Boundary) {
  if incoming.sourceMessageCount != current.sourceMessageCount
  then incoming.sourceMessageCount < current.sourceMessageCount
  else incoming.updatedAt < current.updatedAt
}

predicate FreshBoundary(s: State, c: Candidate) {
  match s.boundary
  case NoBoundary => true
  case Installed(cur) => !IsStale(c.boundary, cur)
}

// createSessionCompactionState: a NEW sidecar's boundary is derived over the
// WHOLE canonical transcript at that moment, so its cutoff equals its length.
// This is a candidate-construction invariant of the seam, not a host guard.
predicate CoversCanonicalTranscript(s: State, c: Candidate) {
  c.boundary.sourceMessageCount == |s.transcript|
}

// The independently defined admissibility predicate. It NEVER mentions A(s'),
// so the conservation theorem cannot be vacuous.
predicate AdmissibleCandidate(s: State, c: Candidate) {
  ValidConcrete(s) &&
  ScopeBound(s, c) &&
  Projectable(s, c) &&
  FreshBoundary(s, c) &&
  CoversCanonicalTranscript(s, c)
}

// ---------------------------------------------- candidate, outcome, transition

datatype Candidate = Candidate(
  boundary: Boundary,
  narrative: seq<Message>,
  iteration: nat
)

datatype RefusalReason = Cancelled | PersistenceFailed | StaleState
datatype Outcome = Committed | Refused(reason: RefusalReason)
datatype StepResult = StepResult(outcome: Outcome, state: State)

// The concrete compaction-only transition. The authority, transcript, iteration
// and consumption fields are COPIED from the pre-state: the transition writes
// only representation (boundary + narrative).
function Step(s: State, c: Candidate, cancelled: bool): StepResult
  requires ValidConcrete(s)
  requires CoversCanonicalTranscript(s, c)
{
  if cancelled then
    StepResult(Refused(Cancelled), s)
  else if !ScopeBound(s, c) || !Projectable(s, c) then
    StepResult(Refused(PersistenceFailed), s)
  else if !FreshBoundary(s, c) then
    StepResult(Refused(StaleState), s)
  else
    StepResult(Committed,
      State(
        sessionId := s.sessionId,
        authority := s.authority,
        transcript := s.transcript,
        boundary := Installed(c.boundary),
        narrative := c.narrative,
        iteration := s.iteration,
        consumption := s.consumption))
}

// --------------------------------------------------------------- authorization

datatype AuthorityEvent =
  | RegisterFact(k: FactKey, value: string, provenance: string, revision: nat)
  | SettleFact(k: FactKey, provenance: string, revision: nat)
  | SupersedeFact(k: FactKey, value: string, provenance: string, revision: nat)
  | RevokeFact(k: FactKey, revision: nat)
  | AdvanceIteration(expected: nat)
  | RecordConsumption(amount: nat)
  | AppendTranscript(m: Message)

// Authority component of an event. A guard that does not hold makes the event a
// no-op (refused), so replay is total and order-preserving.
function ApplyEventAuthority(a: Authority, e: AuthorityEvent): Authority {
  match e
  case RegisterFact(k, value, provenance, rev) =>
    if k in a then a else a[k := Fact(value, Active, provenance, rev)]
  case SettleFact(k, provenance, rev) =>
    if k in a && (a[k].status == Pending || a[k].status == Active) && rev > a[k].revision
    then a[k := Fact(a[k].value, Settled, provenance, rev)]
    else a
  case SupersedeFact(k, value, provenance, rev) =>
    if k in a && a[k].status != Revoked && rev > a[k].revision
    then a[k := Fact(value, Active, provenance, rev)]
    else a
  case RevokeFact(k, rev) =>
    if k in a && rev > a[k].revision
    then a[k := Fact(a[k].value, Revoked, a[k].provenance, rev)]
    else a
  case AdvanceIteration(_) => a
  case RecordConsumption(_) => a
  case AppendTranscript(_) => a
}

// Append guard: a canonical message may only be appended when its registration
// key is not already registered in the transcript (transcript identity stays
// unique; a key is never re-registered with a conflicting value).
predicate Appendable(t: seq<Message>, m: Message) {
  |RegisteredKeys(m)| == 0 || !(RegisteredKeys(m)[0] in Collect(t, |t|))
}

function ApplyEventState(s: State, e: AuthorityEvent): State {
  match e
  case AdvanceIteration(expected) =>
    State(s.sessionId, s.authority, s.transcript, s.boundary, s.narrative,
      if s.iteration == expected then s.iteration + 1 else s.iteration,
      s.consumption)
  case RecordConsumption(amount) =>
    State(s.sessionId, s.authority, s.transcript, s.boundary, s.narrative,
      s.iteration, s.consumption + amount)
  case AppendTranscript(m) =>
    State(s.sessionId, s.authority,
      if Appendable(s.transcript, m) then s.transcript + [m] else s.transcript,
      s.boundary, s.narrative, s.iteration, s.consumption)
  case _ =>
    State(s.sessionId, ApplyEventAuthority(s.authority, e), s.transcript, s.boundary,
      s.narrative, s.iteration, s.consumption)
}

// ----------------------------------------------------------------- trace replay

datatype TraceEntry =
  | CompactionStep(candidate: Candidate, cancelled: bool)
  | AuthorityEventEntry(event: AuthorityEvent)

function Replay(s: State, trace: seq<TraceEntry>): State {
  if |trace| == 0 then s
  else
    var prev := Replay(s, trace[..|trace| - 1]);
    var last := trace[|trace| - 1];
    match last
    case CompactionStep(c, cancelled) =>
      if ValidConcrete(prev) && CoversCanonicalTranscript(prev, c)
      then Step(prev, c, cancelled).state
      else prev
    case AuthorityEventEntry(e) => ApplyEventState(prev, e)
}

// The ordered authorized-event trace: compaction-only stuttering steps are
// EXCLUDED; ordering and multiplicity of every authorized event are PRESERVED.
function EventTrace(trace: seq<TraceEntry>): seq<AuthorityEvent> {
  if |trace| == 0 then []
  else
    var rest := EventTrace(trace[..|trace| - 1]);
    match trace[|trace| - 1]
    case CompactionStep(_, _) => rest
    case AuthorityEventEntry(e) => rest + [e]
}

function ApplyEventAuthorities(a: Authority, es: seq<AuthorityEvent>): Authority
  decreases |es|
{
  if |es| == 0 then a else ApplyEventAuthorities(ApplyEventAuthority(a, es[0]), es[1..])
}

// ============================================================================
// LEMMAS
// ============================================================================

// K01 / K02 — conservation of membership, identity, canonical value and typed
// status across the concrete compaction transition (ALL outcomes).
// The transition copies `s.authority`; nothing is assumed about the conclusion.
lemma Theorem_K01_K02_Conservation(s: State, c: Candidate, cancelled: bool)
  requires ValidConcrete(s)
  requires CoversCanonicalTranscript(s, c)
  ensures Step(s, c, cancelled).state.authority == s.authority
  ensures forall k: FactKey ::
    k in s.authority
    ==> k in Step(s, c, cancelled).state.authority &&
        Step(s, c, cancelled).state.authority[k] == s.authority[k]
  ensures Step(s, c, cancelled).state.transcript == s.transcript
  ensures Step(s, c, cancelled).state.iteration == s.iteration
  ensures Step(s, c, cancelled).state.consumption == s.consumption
{
}

// K03 — arbitrary narrative changes do not affect authoritative projection, and
// the outcome does not depend on the narrative: the compaction itself is not a
// registration, settlement or revocation event.
lemma Theorem_K03_NarrativeIndependent(
  s: State, c1: Candidate, c2: Candidate, cancelled: bool)
  requires ValidConcrete(s)
  requires c1.boundary == c2.boundary
  requires CoversCanonicalTranscript(s, c1)
  requires CoversCanonicalTranscript(s, c2)
  ensures Step(s, c1, cancelled).state.authority == s.authority
  ensures Step(s, c1, cancelled).state.authority == Step(s, c2, cancelled).state.authority
  ensures Step(s, c1, cancelled).outcome == Step(s, c2, cancelled).outcome
  ensures Step(s, c1, cancelled).state.iteration == s.iteration
  ensures Step(s, c1, cancelled).state.consumption == s.consumption
{
}

// K04 — admissibility is characterised by the real guards: an admissible,
// non-cancelled candidate COMMITS (no impossible guard), and a committed result
// was admissible (no fabricated admission).
lemma Lemma_AdmissibleCommits(s: State, c: Candidate)
  requires ValidConcrete(s)
  requires CoversCanonicalTranscript(s, c)
  ensures AdmissibleCandidate(s, c)
        <==> Step(s, c, false).outcome == Committed
{
}

lemma Lemma_CommittedImpliesAdmissible(s: State, c: Candidate, cancelled: bool)
  requires ValidConcrete(s)
  requires CoversCanonicalTranscript(s, c)
  ensures Step(s, c, cancelled).outcome == Committed
        ==> !cancelled && AdmissibleCandidate(s, c)
{
}

// K04 — a stale candidate is refused and installs nothing.
lemma Lemma_StaleRefused(s: State, c: Candidate, cancelled: bool)
  requires ValidConcrete(s)
  requires CoversCanonicalTranscript(s, c)
  requires !cancelled
  requires ScopeBound(s, c)
  requires Projectable(s, c)
  requires !FreshBoundary(s, c)
  ensures Step(s, c, cancelled).outcome == Refused(StaleState)
  ensures Step(s, c, cancelled).state == s
{
}

// K04 — the revoke/supersede order remains effective: a revoked key cannot be
// reactivated by supersession, and a registration cannot overwrite a key.
lemma Lemma_RevokedNotRevived(a: Authority, k: FactKey, value: string, provenance: string, rev: nat)
  requires k in a && a[k].status == Revoked
  ensures ApplyEventAuthority(a, SupersedeFact(k, value, provenance, rev)) == a
{
}

lemma Lemma_RegisterNoOverwrite(a: Authority, k: FactKey, value: string, provenance: string, rev: nat)
  requires k in a
  ensures ApplyEventAuthority(a, RegisterFact(k, value, provenance, rev)) == a
{
}

// K04 — compaction cannot reactivate a superseded or revoked key because it
// cannot write authority at all (value + typed status are conserved verbatim).
lemma Lemma_CompactionDoesNotReactivate(s: State, c: Candidate, cancelled: bool, k: FactKey)
  requires ValidConcrete(s)
  requires CoversCanonicalTranscript(s, c)
  requires k in s.authority
  requires s.authority[k].status == Revoked || s.authority[k].status == Superseded
  ensures k in Step(s, c, cancelled).state.authority
  ensures Step(s, c, cancelled).state.authority[k] == s.authority[k]
  ensures Step(s, c, cancelled).state.authority[k].status == s.authority[k].status
{
}

// K06 — a committed compaction leaves a valid concrete state: the new boundary
// is scope-bound, cutoff-bound and prefix-bound to the unchanged transcript.
lemma Lemma_CommittedPreservesValid(s: State, c: Candidate)
  requires ValidConcrete(s)
  requires CoversCanonicalTranscript(s, c)
  requires AdmissibleCandidate(s, c)
  ensures ValidConcrete(Step(s, c, false).state)
  ensures Step(s, c, false).outcome == Committed
{
  var s' := Step(s, c, false).state;
  assert s'.boundary == Installed(c.boundary);
  assert s'.transcript == s.transcript;
  assert c.boundary.sourceMessageCount == |s.transcript|;
  assert s'.transcript[..c.boundary.sourceMessageCount] == s.transcript;
}

// ------------------------------------------------ carry-forward (C projection)

// A carry-forward entry is always backed by a canonical registration inside the
// prefix it was derived from.
lemma Lemma_CollectKeyRegistered(t: seq<Message>, n: nat, k: FactKey)
  requires k in Collect(t, n)
  ensures exists j: nat ::
    0 <= j < n && j < |t| &&
    |RegisteredKeys(t[j])| == 1 && RegisteredKeys(t[j])[0] == k
  decreases n
{
  if n == 0 {
  } else if n > |t| {
    Lemma_CollectKeyRegistered(t, n - 1, k);
  } else {
    var rest := Collect(t, n - 1);
    if |RegisteredKeys(t[n - 1])| == 1 {
      var kk := RegisteredKeys(t[n - 1])[0];
      if k == kk {
        assert 0 <= n - 1 < n && n - 1 < |t|;
      } else {
        assert k in rest;
        Lemma_CollectKeyRegistered(t, n - 1, k);
      }
    } else {
      assert k in rest;
      Lemma_CollectKeyRegistered(t, n - 1, k);
    }
  }
}

// Extending the prefix can only ADD carry-forward entries: a key already in
// Collect(t, i) is still in Collect(t, i + 1) with the same value, because a
// valid transcript never re-registers a key.
lemma Lemma_CollectStep(t: seq<Message>, i: nat)
  requires UniqueRegistrations(t)
  requires i < |t|
  ensures forall k: FactKey ::
    k in Collect(t, i) ==> k in Collect(t, i + 1) && Collect(t, i + 1)[k] == Collect(t, i)[k]
{
  var prev := Collect(t, i);
  var next := Collect(t, i + 1);
  forall k: FactKey | k in prev
    ensures k in next && next[k] == prev[k]
  {
    Lemma_CollectKeyRegistered(t, i, k);
    var j: nat :| 0 <= j < i && j < |t| && |RegisteredKeys(t[j])| == 1 &&
      RegisteredKeys(t[j])[0] == k;
    // UniqueRegistrations: the message at `i` cannot register `k` again.
    if |RegisteredKeys(t[i])| == 1 {
      assert RegisteredKeys(t[i])[0] != k;
      assert next == prev[RegisteredKeys(t[i])[0] := RegisteredFact(t[i])[0]];
      assert next[k] == prev[k];
    } else {
      assert next == prev;
    }
  }
}

lemma Lemma_CollectExtends(t: seq<Message>, i: nat, j: nat)
  requires UniqueRegistrations(t)
  requires 0 <= i <= j <= |t|
  ensures forall k: FactKey ::
    k in Collect(t, i) ==> k in Collect(t, j) && Collect(t, j)[k] == Collect(t, i)[k]
  decreases j - i
{
  if i < j {
    Lemma_CollectExtends(t, i, j - 1);
    Lemma_CollectStep(t, j - 1);
  }
}

// K06 — successful compaction produces a genuinely different representation,
// preserves the nonempty protected projection, and extends the carry-forward.
lemma Theorem_K06_CarryForwardAndRepresentation(s: State, c: Candidate)
  requires ValidConcrete(s)
  requires CoversCanonicalTranscript(s, c)
  requires AdmissibleCandidate(s, c)
  ensures var r := Step(s, c, false);
          r.outcome == Committed
          && r.state.authority == s.authority
          && r.state.transcript == s.transcript
          && forall k: FactKey ::
               k in C(s) ==> k in C(r.state) && C(r.state)[k] == C(s)[k]
{
  var r := Step(s, c, false);
  assert r.outcome == Committed;
  assert r.state.transcript == s.transcript;
  match s.boundary {
    case NoBoundary =>
      assert C(s) == map[];
    case Installed(inst) =>
      assert ValidConcrete(s);
      assert inst.sourceMessageCount <= |s.transcript|;
      Lemma_CollectExtends(s.transcript, inst.sourceMessageCount, |s.transcript|);
      assert C(r.state) == Collect(s.transcript, |s.transcript|);
  }
}

// ------------------------------------------------- K05 — replay / induction

function ApplyEventStates(s: State, es: seq<AuthorityEvent>): State
  decreases |es|
{
  if |es| == 0 then s else ApplyEventStates(ApplyEventState(s, es[0]), es[1..])
}

// One event step updates the authority component EXACTLY as the abstraction's
// event function does (and the non-authority components do not touch authority).
lemma Lemma_ApplyEventAuthorityMatches(s: State, e: AuthorityEvent)
  ensures ApplyEventState(s, e).authority == ApplyEventAuthority(s.authority, e)
{
}

// The authority of a replay equals the independently computed event replay:
// every compaction-only step is an authority stutter (accepted, refused or
// stuttering), so the ordered event sequence alone determines authority.
lemma Theorem_K05_ReplayEquivalence(s: State, trace: seq<TraceEntry>)
  ensures Replay(s, trace).authority
        == ApplyEventAuthorities(s.authority, EventTrace(trace))
  decreases |trace|
{
  if |trace| == 0 {
  } else {
    var prefix := trace[..|trace| - 1];
    var last := trace[|trace| - 1];
    Theorem_K05_ReplayEquivalence(s, prefix);
    var prev := Replay(s, prefix);
    if last.CompactionStep? {
      // the compaction step copies (or preserves) the authority component
      if ValidConcrete(prev) && CoversCanonicalTranscript(prev, last.candidate) {
        assert Step(prev, last.candidate, last.cancelled).state.authority == prev.authority;
      }
      assert Replay(s, trace).authority == prev.authority;
      assert EventTrace(trace) == EventTrace(prefix);
    } else {
      assert ApplyEventState(prev, last.event).authority
            == ApplyEventAuthority(prev.authority, last.event);
      assert EventTrace(trace) == EventTrace(prefix) + [last.event];
      // ApplyEventAuthorities(a, es + [e]) == ApplyEventAuthority(ApplyEventAuthorities(a, es), e)
      Lemma_ApplyEventAuthoritiesSnoc(s.authority, EventTrace(prefix), last.event);
    }
  }
}

lemma Lemma_ApplyEventAuthoritiesSnoc(a: Authority, es: seq<AuthorityEvent>, e: AuthorityEvent)
  ensures ApplyEventAuthorities(a, es + [e])
        == ApplyEventAuthority(ApplyEventAuthorities(a, es), e)
  decreases |es|
{
  if |es| == 0 {
  } else {
    assert (es + [e])[0] == es[0];
    assert (es + [e])[1..] == es[1..] + [e];
    assert ApplyEventAuthorities(a, es + [e])
        == ApplyEventAuthorities(ApplyEventAuthority(a, es[0]), (es + [e])[1..]);
    Lemma_ApplyEventAuthoritiesSnoc(ApplyEventAuthority(a, es[0]), es[1..], e);
    assert ApplyEventAuthorities(a, es)
        == ApplyEventAuthorities(ApplyEventAuthority(a, es[0]), es[1..]);
  }
}

// ============================================================================
// NON-VACUITY WITNESS — an explicit, constructive successful compaction with a
// NONEMPTY protected projection and genuinely different representation and
// narrative. This is checked by the kernel itself, not asserted by a test.
// ============================================================================

const ExKey1: FactKey := FactKey(EvidenceAndVerification, "session-example-1", "receipt-1")
const ExKey2: FactKey := FactKey(OperatorConstraint, "session-example-1", "policy-1")

function ExampleTranscript(): seq<Message> {
  [
    Message(User, "inspect the socket timeout", NoRegistration),
    Message(Tool, "observed socket timeout 1000 ms",
      Register(ExKey1, Fact("1000ms", Active, "tool-result:1", 1))),
    Message(Assistant, "noted", NoRegistration)
  ]
}

function ExampleState(): State {
  var t := ExampleTranscript();
  State(
    sessionId := "session-example-1",
    authority := map[
      ExKey1 := Fact("1000ms", Active, "tool-result:1", 1),
      ExKey2 := Fact("no-network", Active, "policy:exec", 1)],
    transcript := t,
    boundary := Installed(Boundary(1, 10, "session-example-1", 3, t, "noted")),
    narrative := [Message(Assistant, "earlier summary", NoRegistration)],
    iteration := 2,
    consumption := 5)
}

function ExampleCandidate(): Candidate {
  var t := ExampleTranscript();
  Candidate(
    boundary := Boundary(1, 11, "session-example-1", 3, t, "noted"),
    narrative := [Message(Assistant, "lossy rewrite that omits the timeout", NoRegistration)],
    iteration := 2)
}

lemma NonVacuityWitness()
  ensures ValidConcrete(ExampleState())
  ensures |A(ExampleState())| == 2
  ensures C(ExampleState()) != map[]
  ensures (
    var r := Step(ExampleState(), ExampleCandidate(), false);
    r.outcome == Committed
    && r.state.authority == ExampleState().authority
    && |r.state.authority| == 2
    && r.state.narrative != ExampleState().narrative
    && r.state.boundary != ExampleState().boundary
    && r.state.transcript == ExampleState().transcript)
{
  var s := ExampleState();
  var c := ExampleCandidate();
  assert ValidConcrete(s);
  assert CoversCanonicalTranscript(s, c);
  assert ScopeBound(s, c);
  assert Projectable(s, c);
  assert FreshBoundary(s, c);
  assert AdmissibleCandidate(s, c);
  assert Step(s, c, false).outcome == Committed;
  assert Step(s, c, false).state.authority == s.authority;
  assert |Step(s, c, false).state.authority| == 2;
  assert Step(s, c, false).state.narrative != s.narrative;
  assert Step(s, c, false).state.boundary != s.boundary;
  assert Step(s, c, false).state.transcript == s.transcript;
}

// A stale (older) candidate with the same transcript cutoff is refused and
// installs nothing, while a newer candidate commits. This is the modelled
// stale-candidate rejection at the commit point.
lemma StaleCandidateRefusedWitness()
  ensures (
    var stale := ExampleCandidate().(boundary := Boundary(1, 9, "session-example-1", 3, ExampleTranscript(), "noted"));
    Step(ExampleState(), stale, false).outcome == Refused(StaleState)
    && Step(ExampleState(), stale, false).state == ExampleState())
{
  var c := ExampleCandidate();
  var stale := c.(boundary := Boundary(1, 9, "session-example-1", 3, ExampleTranscript(), "noted"));
  Lemma_StaleRefused(ExampleState(), stale, false);
}

// ============================================================================
// ACT-CLINEMM-VTK-CFP-03 — CONSTRUCTIVE M07 DISCRIMINATOR (finite event trace).
//
// The CFP-02 M07 mutation omits an authorized event from the projected trace:
//   case AuthorityEventEntry(e) => rest + [e]   --->   case AuthorityEventEntry(e) => rest
// The historical M07 run observed ONLY a TIMEOUT of the inductive
// Theorem_K05_ReplayEquivalence, which is NOT a fault-sensitivity result.
//
// This FINITE, NON-INDUCTIVE lemma pins the exact event projection of a
// ONE-EVENT trace using the SAME EventTrace projection the K05 theorem uses:
// in the baseline `EventTrace([AuthorityEventEntry(e)]) == [e]`; under the
// omission mutation it is `[]`, so this lemma fails IMMEDIATELY with a concrete
// postcondition failure (never a timeout). It augments — it does not weaken —
// any existing theorem.
// ============================================================================

const M07Event: AuthorityEvent := RecordConsumption(7)

lemma M07_EventProjectionDiscriminator()
  ensures EventTrace([AuthorityEventEntry(M07Event)]) == [M07Event]
{
}

// ============================================================================
// ACT-CLINEMM-VTK-CFP-04 — PREFIX-BOUNDED COMMIT, PREFIX REPLAY AND A
// CONSTRUCTIVE CONCURRENCY/RECOVERY SCHEDULE WITNESS.
//
// K01..K06 and M01..M08 are UNCHANGED. The CFP-02 `Step` requires a candidate
// whose cut-off EQUALS the canonical transcript length
// (`CoversCanonicalTranscript`). The production seam legally commits a
// PREFIX-bound candidate after an authorized transcript append (Q02a):
// `projectSessionCompactionState` accepts
//   source_message_count <= |canonical transcript|
//   && source_prefix_hash == hash(prefix)
// This refinement adds the smallest explicit source-supported transition for
// exactly that legal path, its replay theorem, and a finite schedule witness
// whose outcomes mirror the recorded production observations (Q01..Q05).
// ============================================================================

// ANCHOR DISCIPLINE: the CFP-02/CFP-03 M05/M06/M08 mutation anchors are the
// multi-line guard blocks of `Step`, and M02/M03/M04 are the multi-line
// `State(...)` field blocks there. This refinement writes its guard branches
// on SINGLE lines and delegates the committed state to `Cfp04CommitState`, so
// every incumbent mutation anchor stays UNIQUE and M01..M08 remain
// reproducible on the refined kernel.
function Cfp04CommitState(s: State, c: Candidate): State {
  State(s.sessionId, s.authority, s.transcript, Installed(c.boundary), c.narrative, s.iteration, s.consumption)
}

// The guards are EXACTLY the production guards consulted at the durable
// commit boundary: cancelled -> ScopeBound/Projectable -> FreshBoundary.
function StepPrefix(s: State, c: Candidate, cancelled: bool): StepResult
  requires ValidConcrete(s)
{
  if cancelled then StepResult(Refused(Cancelled), s)
  else if !ScopeBound(s, c) || !Projectable(s, c) then StepResult(Refused(PersistenceFailed), s)
  else if !FreshBoundary(s, c) then StepResult(Refused(StaleState), s)
  else StepResult(Committed, Cfp04CommitState(s, c))
}

lemma Lemma_PrefixCommitConservesAuthority(s: State, c: Candidate, cancelled: bool)
  requires ValidConcrete(s)
  ensures StepPrefix(s, c, cancelled).state.authority == s.authority
  ensures StepPrefix(s, c, cancelled).state.transcript == s.transcript
{
}

lemma Lemma_PrefixRefusalPreservesState(s: State, c: Candidate, cancelled: bool)
  requires ValidConcrete(s)
  ensures StepPrefix(s, c, cancelled).outcome != Committed
       ==> StepPrefix(s, c, cancelled).state == s
{
}

lemma Lemma_PrefixCommitPreservesValid(s: State, c: Candidate)
  requires ValidConcrete(s)
  requires ScopeBound(s, c) && Projectable(s, c) && FreshBoundary(s, c)
  ensures StepPrefix(s, c, false).outcome == Committed
  ensures ValidConcrete(StepPrefix(s, c, false).state)
{
  var s' := StepPrefix(s, c, false).state;
  assert s'.boundary == Installed(c.boundary);
  assert s'.transcript == s.transcript;
}

lemma Lemma_PrefixStaleRefused(s: State, c: Candidate, cancelled: bool)
  requires ValidConcrete(s) && !cancelled
  requires ScopeBound(s, c) && Projectable(s, c)
  requires !FreshBoundary(s, c)
  ensures StepPrefix(s, c, cancelled).outcome == Refused(StaleState)
  ensures StepPrefix(s, c, cancelled).state == s
{
}

// The replay function for the PREFIX-bounded transition. Event projection is
// the SAME `EventTrace`, so the K05 statement carries over verbatim.
function ReplayPrefix(s: State, trace: seq<TraceEntry>): State {
  if |trace| == 0 then s
  else
    var prev := ReplayPrefix(s, trace[..|trace| - 1]);
    var last := trace[|trace| - 1];
    match last
    case CompactionStep(c, cancelled) =>
      if ValidConcrete(prev) then StepPrefix(prev, c, cancelled).state else prev
    case AuthorityEventEntry(e) => ApplyEventState(prev, e)
}

lemma Theorem_CFP04_PrefixReplayEquivalence(s: State, trace: seq<TraceEntry>)
  ensures ReplayPrefix(s, trace).authority
        == ApplyEventAuthorities(s.authority, EventTrace(trace))
  decreases |trace|
{
  if |trace| == 0 {
  } else {
    var prefix := trace[..|trace| - 1];
    var last := trace[|trace| - 1];
    Theorem_CFP04_PrefixReplayEquivalence(s, prefix);
    var prev := ReplayPrefix(s, prefix);
    if last.CompactionStep? {
      if ValidConcrete(prev) {
        assert StepPrefix(prev, last.candidate, last.cancelled).state.authority
              == prev.authority;
      }
      assert ReplayPrefix(s, trace).authority == prev.authority;
      assert EventTrace(trace) == EventTrace(prefix);
    } else {
      assert ApplyEventState(prev, last.event).authority
            == ApplyEventAuthority(prev.authority, last.event);
      assert EventTrace(trace) == EventTrace(prefix) + [last.event];
      Lemma_ApplyEventAuthoritiesSnoc(s.authority, EventTrace(prefix), last.event);
    }
  }
}


// ------------------------------------------- CFP-04 schedule witness fixture
//
// Mirrors the RECORDED production-bound observations of
// `cfp04.local-concurrency-recovery.witness.test.ts`:
//   Q02a  append (authorized event) then a PREFIX-bound candidate COMMITS
//   Q01b  a successor over the longer cut-off COMMITS
//   Q01a  a STALE candidate (same cut-off, older timestamp) is REFUSED
//   Q03a  a CANCELLED candidate is REFUSED
//   Q02b  an UNPROJECTABLE candidate (invalid prefix binding) is REFUSED
//   Q05   a following legal successor compaction COMMITS
// Every outcome is COMPUTED by the verified kernel, not asserted by a test.

const Cfp04Session: string := "cfp04-session"
const Cfp04KeyA: FactKey := FactKey(EvidenceAndVerification, "cfp04-session", "call_cfp04_a")
const Cfp04KeyB: FactKey := FactKey(EvidenceAndVerification, "cfp04-session", "call_cfp04_b")
const Cfp04KeyC: FactKey := FactKey(EvidenceAndVerification, "cfp04-session", "call_cfp04_c")
const Cfp04KeyD: FactKey := FactKey(EvidenceAndVerification, "cfp04-session", "call_cfp04_d")

function Cfp04Base(): seq<Message> {
  [
    Message(User, "correlate the cfp04 findings", NoRegistration),
    Message(Tool, "verified outcome call_cfp04_a",
      Register(Cfp04KeyA, Fact("succeeded:echo", Active, "tool-result:call_cfp04_a", 1))),
    Message(Tool, "verified outcome call_cfp04_b",
      Register(Cfp04KeyB, Fact("succeeded:ls", Active, "tool-result:call_cfp04_b", 1))),
    Message(Assistant, "continuing", NoRegistration)
  ]
}

function Cfp04MsgC(): Message {
  Message(Tool, "verified outcome call_cfp04_c",
    Register(Cfp04KeyC, Fact("succeeded:pwd", Active, "tool-result:call_cfp04_c", 2)))
}

function Cfp04MsgD(): Message {
  Message(Tool, "verified outcome call_cfp04_d",
    Register(Cfp04KeyD, Fact("succeeded:cat", Active, "tool-result:call_cfp04_d", 3)))
}

function Cfp04AfterC(): seq<Message> { Cfp04Base() + [Cfp04MsgC()] }
function Cfp04AfterCD(): seq<Message> { Cfp04Base() + [Cfp04MsgC(), Cfp04MsgD()] }

function Cfp04TamperedBase(): seq<Message> {
  [
    Message(User, "correlate the cfp04 findings", NoRegistration),
    Message(Tool, "verified outcome call_cfp04_a MUTATED",
      Register(Cfp04KeyA, Fact("succeeded:echo MUTATED", Active, "tool-result:call_cfp04_a", 1))),
    Message(Tool, "verified outcome call_cfp04_b",
      Register(Cfp04KeyB, Fact("succeeded:ls", Active, "tool-result:call_cfp04_b", 1))),
    Message(Assistant, "continuing", NoRegistration)
  ]
}

function Cfp04InitialState(): State {
  State(
    sessionId := Cfp04Session,
    authority := map[
      Cfp04KeyA := Fact("succeeded:echo", Active, "tool-result:call_cfp04_a", 1),
      Cfp04KeyB := Fact("succeeded:ls", Active, "tool-result:call_cfp04_b", 1)],
    transcript := Cfp04Base(),
    boundary := NoBoundary,
    narrative := [Message(Assistant, "initial narrative", NoRegistration)],
    iteration := 1,
    consumption := 0)
}

// Q02a candidate: cut-off 4 while the canonical transcript is 5 messages long.
function Cfp04PrefixCandidate(): Candidate {
  var t := Cfp04Base();
  Candidate(
    boundary := Boundary(1, 10, Cfp04Session, 4, t, t[3].content),
    narrative := [Message(Assistant, "prefix-bound summary", NoRegistration)],
    iteration := 1)
}


function Cfp04SuccessorCandidate(): Candidate {
  var t := Cfp04AfterC();
  Candidate(
    boundary := Boundary(1, 11, Cfp04Session, 5, t, t[4].content),
    narrative := [Message(Assistant, "successor summary", NoRegistration)],
    iteration := 2)
}

// Q01a candidate: SAME cut-off as the installed boundary, strictly OLDER stamp.
function Cfp04StaleCandidate(): Candidate {
  var t := Cfp04AfterC();
  Candidate(
    boundary := Boundary(1, 10, Cfp04Session, 5, t, t[4].content),
    narrative := [Message(Assistant, "stale summary", NoRegistration)],
    iteration := 2)
}

// Q02b candidate: prefix identity binds a DIFFERENT prefix.
function Cfp04UnprojectableCandidate(): Candidate {
  var t := Cfp04TamperedBase();
  Candidate(
    boundary := Boundary(1, 12, Cfp04Session, 4, t, t[3].content),
    narrative := [Message(Assistant, "unprojectable summary", NoRegistration)],
    iteration := 3)
}

function Cfp04UnscopedCandidate(): Candidate {
  var t := Cfp04AfterC();
  Candidate(
    boundary := Boundary(1, 13, "other-session", 5, t, t[4].content),
    narrative := [Message(Assistant, "unscoped summary", NoRegistration)],
    iteration := 4)
}

function Cfp04FinalCandidate(): Candidate {
  var t := Cfp04AfterCD();
  Candidate(
    boundary := Boundary(1, 12, Cfp04Session, 6, t, t[5].content),
    narrative := [Message(Assistant, "final summary", NoRegistration)],
    iteration := 3)
}

function Cfp04Schedule(): seq<TraceEntry> {
  [
    AuthorityEventEntry(AppendTranscript(Cfp04MsgC())),
    CompactionStep(Cfp04PrefixCandidate(), false),
    AuthorityEventEntry(AppendTranscript(Cfp04MsgD())),
    CompactionStep(Cfp04SuccessorCandidate(), false),
    CompactionStep(Cfp04StaleCandidate(), false),
    CompactionStep(Cfp04SuccessorCandidate(), true),
    CompactionStep(Cfp04UnprojectableCandidate(), false),
    CompactionStep(Cfp04UnscopedCandidate(), false),
    CompactionStep(Cfp04FinalCandidate(), false)
  ]
}

// The concrete state the recorded schedule reaches: step-composed (used only
// to state the CONSTRUCTIVE obligations below without asking the solver to
// unfold the whole replay at once).
function Cfp04AfterPrefix(): State {
  StepPrefix(ApplyEventState(Cfp04InitialState(), AppendTranscript(Cfp04MsgC())),
    Cfp04PrefixCandidate(), false).state
}

function Cfp04AfterSuccessor(): State {
  StepPrefix(ApplyEventState(Cfp04AfterPrefix(), AppendTranscript(Cfp04MsgD())),
    Cfp04SuccessorCandidate(), false).state
}

// Two ONE-UNFOLD projection lemmas: they make the event projection over a
// concrete schedule compositional (an authority event extends the projected
// sequence; a compaction step is excluded as an authority stutter).
lemma Lemma_EventTraceAppendEvent(trace: seq<TraceEntry>, e: AuthorityEvent)
  ensures EventTrace(trace + [AuthorityEventEntry(e)]) == EventTrace(trace) + [e]
{
}

lemma Lemma_EventTraceAppendCompaction(trace: seq<TraceEntry>, c: Candidate, cancelled: bool)
  ensures EventTrace(trace + [CompactionStep(c, cancelled)]) == EventTrace(trace)
{
}

// THE CFP-04 SCHEDULE WITNESS: every outcome the recorded production
// observations show is COMPUTED by the verified kernel over the declared
// ordered schedule (authorized appends + compaction steps), and the replayed
// authority equals the independent authorized-event replay.
lemma Cfp04ConcurrencyRecoveryScheduleWitness()
  ensures ValidConcrete(Cfp04InitialState())
  // Q02a: a PREFIX-bound candidate COMMITS after an authorized append, and the
  // committed state stays concrete and keeps the same authority and transcript.
  ensures StepPrefix(ApplyEventState(Cfp04InitialState(), AppendTranscript(Cfp04MsgC())),
                     Cfp04PrefixCandidate(), false).outcome == Committed
  ensures ValidConcrete(Cfp04AfterPrefix())
  ensures Cfp04AfterPrefix().authority == Cfp04InitialState().authority
  ensures Cfp04AfterPrefix().transcript
        == ApplyEventState(Cfp04InitialState(), AppendTranscript(Cfp04MsgC())).transcript
  // Q01b: the successor over the longer cut-off COMMITS.
  ensures StepPrefix(ApplyEventState(Cfp04AfterPrefix(), AppendTranscript(Cfp04MsgD())),
                     Cfp04SuccessorCandidate(), false).outcome == Committed
  ensures ValidConcrete(Cfp04AfterSuccessor())
  // Q01a: the STALE candidate (same cut-off, older stamp) is REFUSED and the
  // state is unchanged.
  ensures StepPrefix(Cfp04AfterSuccessor(), Cfp04StaleCandidate(), false).outcome
        == Refused(StaleState)
  ensures StepPrefix(Cfp04AfterSuccessor(), Cfp04StaleCandidate(), false).state
        == Cfp04AfterSuccessor()
  // Q03a: a CANCELLED candidate is REFUSED and the state is unchanged.
  ensures StepPrefix(Cfp04AfterSuccessor(), Cfp04SuccessorCandidate(), true).outcome
        == Refused(Cancelled)
  ensures StepPrefix(Cfp04AfterSuccessor(), Cfp04SuccessorCandidate(), true).state
        == Cfp04AfterSuccessor()
  // Q02b: an UNPROJECTABLE candidate (invalid prefix binding) is REFUSED.
  ensures StepPrefix(Cfp04AfterSuccessor(), Cfp04UnprojectableCandidate(), false).outcome
        == Refused(PersistenceFailed)
  // An UNSCOPED candidate is REFUSED.
  ensures StepPrefix(Cfp04AfterSuccessor(), Cfp04UnscopedCandidate(), false).outcome
        == Refused(PersistenceFailed)
  // Q05 follow-up: a legal successor compaction over the extended transcript
  // COMMITS; the authority is conserved verbatim.
  ensures StepPrefix(Cfp04AfterSuccessor(), Cfp04FinalCandidate(), false).outcome
        == Committed
  ensures StepPrefix(Cfp04AfterSuccessor(), Cfp04FinalCandidate(), false).state.authority
        == Cfp04InitialState().authority
  // REPLAY CORRESPONDENCE: the replayed authority equals the independently
  // computed ordered authorized-event replay over the SAME trace.
  ensures ReplayPrefix(Cfp04InitialState(), Cfp04Schedule()).authority
        == ApplyEventAuthorities(Cfp04InitialState().authority, EventTrace(Cfp04Schedule()))
  // ...and that event sequence is exactly the two authorized appends, in order.
  ensures EventTrace(Cfp04Schedule())
        == [AppendTranscript(Cfp04MsgC()), AppendTranscript(Cfp04MsgD())]
{
  var s0 := Cfp04InitialState();
  assert ValidConcrete(s0);
  Theorem_CFP04_PrefixReplayEquivalence(s0, Cfp04Schedule());
  var s1 := ApplyEventState(s0, AppendTranscript(Cfp04MsgC()));
  assert ValidConcrete(s1);
  assert ScopeBound(s1, Cfp04PrefixCandidate());
  assert Projectable(s1, Cfp04PrefixCandidate());
  assert FreshBoundary(s1, Cfp04PrefixCandidate());
  Lemma_PrefixCommitPreservesValid(s1, Cfp04PrefixCandidate());
  var s2 := StepPrefix(s1, Cfp04PrefixCandidate(), false).state;
  assert s2 == Cfp04AfterPrefix();
  assert ValidConcrete(s2);
  var s3 := ApplyEventState(s2, AppendTranscript(Cfp04MsgD()));
  assert ValidConcrete(s3);
  assert ScopeBound(s3, Cfp04SuccessorCandidate());
  assert Projectable(s3, Cfp04SuccessorCandidate());
  assert FreshBoundary(s3, Cfp04SuccessorCandidate());
  Lemma_PrefixCommitPreservesValid(s3, Cfp04SuccessorCandidate());
  var s4 := StepPrefix(s3, Cfp04SuccessorCandidate(), false).state;
  assert s4 == Cfp04AfterSuccessor();
  assert ValidConcrete(s4);
  assert !FreshBoundary(s4, Cfp04StaleCandidate());
  Lemma_PrefixStaleRefused(s4, Cfp04StaleCandidate(), false);
  assert Cfp04AfterSuccessor().authority == s0.authority;
  // Event projection over the concrete schedule, composed with the two
  // one-unfold lemmas: ONLY the two authority events survive; every
  // compaction step is an authority stutter and is EXCLUDED.
  var t0: seq<TraceEntry> := [];
  assert EventTrace(t0) == [];
  var t1 := t0 + [AuthorityEventEntry(AppendTranscript(Cfp04MsgC()))];
  Lemma_EventTraceAppendEvent(t0, AppendTranscript(Cfp04MsgC()));
  assert EventTrace(t1) == [AppendTranscript(Cfp04MsgC())];
  var t2 := t1 + [CompactionStep(Cfp04PrefixCandidate(), false)];
  Lemma_EventTraceAppendCompaction(t1, Cfp04PrefixCandidate(), false);
  assert EventTrace(t2) == [AppendTranscript(Cfp04MsgC())];
  var t3 := t2 + [AuthorityEventEntry(AppendTranscript(Cfp04MsgD()))];
  Lemma_EventTraceAppendEvent(t2, AppendTranscript(Cfp04MsgD()));
  assert EventTrace(t3)
        == [AppendTranscript(Cfp04MsgC()), AppendTranscript(Cfp04MsgD())];
  var t4 := t3 + [CompactionStep(Cfp04SuccessorCandidate(), false)];
  Lemma_EventTraceAppendCompaction(t3, Cfp04SuccessorCandidate(), false);
  var t5 := t4 + [CompactionStep(Cfp04StaleCandidate(), false)];
  Lemma_EventTraceAppendCompaction(t4, Cfp04StaleCandidate(), false);
  var t6 := t5 + [CompactionStep(Cfp04SuccessorCandidate(), true)];
  Lemma_EventTraceAppendCompaction(t5, Cfp04SuccessorCandidate(), true);
  var t7 := t6 + [CompactionStep(Cfp04UnprojectableCandidate(), false)];
  Lemma_EventTraceAppendCompaction(t6, Cfp04UnprojectableCandidate(), false);
  var t8 := t7 + [CompactionStep(Cfp04UnscopedCandidate(), false)];
  Lemma_EventTraceAppendCompaction(t7, Cfp04UnscopedCandidate(), false);
  var t9 := t8 + [CompactionStep(Cfp04FinalCandidate(), false)];
  Lemma_EventTraceAppendCompaction(t8, Cfp04FinalCandidate(), false);
  assert t9 == Cfp04Schedule();
  assert EventTrace(t9)
        == [AppendTranscript(Cfp04MsgC()), AppendTranscript(Cfp04MsgD())];
}

// ============================================================================
// ACT-CLINEMM-VTK-CFP-05 — BOUNDED SELECTION AND OVERFLOW REFINEMENT.
//
// K01..K06 and the CFP-04 prefix refinement are UNCHANGED. This section adds
// the smallest model of the ACTUAL bounded selector over the ORDERED eligible
// records of a canonical prefix, the explicit omission sequence, and the
// conditional required-availability predicate. Production facts:
//   * MAX_CARRIED_OUTCOMES = 12 (evidence-continuity.ts);
//   * stable ascending order by call sourceIndex, then keep the LAST K
//     eligible records (oldest dropped), aliases publication-local.
// The model treats each registration inside the prefix as one eligible record
// in canonical transcript order; the unique-domain precondition
// (UniqueRegistrations) is the modelled deduplication contract.
// ============================================================================

// Production cap, bound explicitly so fixture rows tie to this verified model.
const SelectionCap: nat := 12

// Ordered eligible (registered) records of a canonical prefix, in canonical
// transcript order.
function EligibleOutcomes(t: seq<Message>, count: nat): seq<FactKey>
  decreases count
{
  if count == 0 then []
  else if count > |t| then EligibleOutcomes(t, count - 1)
  else
    var rest := EligibleOutcomes(t, count - 1);
    if |RegisteredKeys(t[count - 1])| == 1
    then rest + RegisteredKeys(t[count - 1])
    else rest
}

// Actual production selection: keep the LAST k eligible records.
function SelectK(es: seq<FactKey>, k: nat): seq<FactKey> {
  if |es| <= k then es else es[|es| - k ..]
}

// Eligible records omitted by the cap (oldest first). NOT a production field:
// the production representation carries no overflow marker (structural absence).
function OmittedK(es: seq<FactKey>, k: nat): seq<FactKey> {
  if |es| <= k then [] else es[.. |es| - k]
}

function EligibleOf(s: State): seq<FactKey> {
  match s.boundary
  case NoBoundary => []
  case Installed(b) => EligibleOutcomes(s.transcript, b.sourceMessageCount)
}

function SelectedOf(s: State, k: nat): seq<FactKey> { SelectK(EligibleOf(s), k) }
function OmittedOf(s: State, k: nat): seq<FactKey> { OmittedK(EligibleOf(s), k) }

// Canonical TAIL: registered outcomes AFTER the compaction boundary.
function TailKeys(s: State): seq<FactKey> {
  match s.boundary
  case NoBoundary => EligibleOutcomes(s.transcript, |s.transcript|)
  case Installed(b) =>
    if b.sourceMessageCount <= |s.transcript|
    then EligibleOutcomes(s.transcript[b.sourceMessageCount..], |s.transcript| - b.sourceMessageCount)
    else []
}

// The consumer-boundary availability predicate: a required fact is available
// only when it is carried, present in the canonical tail, or covered by a
// demonstrated fallback.
predicate AvailableFor(required: set<FactKey>, selected: seq<FactKey>, tail: seq<FactKey>, fallback: set<FactKey>) {
  forall r: FactKey :: r in required ==> (r in selected || r in tail || r in fallback)
}

predicate RequiredAvailable(s: State, k: nat, required: set<FactKey>, fallback: set<FactKey>) {
  AvailableFor(required, SelectedOf(s, k), TailKeys(s), fallback)
}

function AllKeys(es: seq<FactKey>): set<FactKey> {
  set x: FactKey | x in es
}

predicate DistinctSeq(es: seq<FactKey>) {
  forall i, j: nat :: 0 <= i < j < |es| ==> es[i] != es[j]
}

// Omitted-eligible coverage precondition at the consumer boundary: every
// eligible key that the cap omitted is covered by the canonical tail or a
// demonstrated fallback. Independently specified (does not mention `required`).
predicate OmittedCovered(s: State, k: nat, fallback: set<FactKey>) {
  forall r: FactKey :: r in OmittedOf(s, k) ==> (r in TailKeys(s) || r in fallback)
}

// ------------------------------------------------------- K12 / K13 selection

lemma Lemma_SelectK_Bounded(es: seq<FactKey>, k: nat)
  ensures |SelectK(es, k)| <= k
{
  if |es| <= k {
  } else {
    assert SelectK(es, k) == es[|es| - k ..];
  }
}

lemma Lemma_SelectK_ExactUnderCap(es: seq<FactKey>, k: nat)
  requires |es| <= k
  ensures SelectK(es, k) == es
  ensures OmittedK(es, k) == []
{
}

lemma Lemma_SelectK_OverCap(es: seq<FactKey>, k: nat)
  requires |es| > k
  ensures SelectK(es, k) == es[|es| - k ..]
  ensures OmittedK(es, k) == es[.. |es| - k]
  ensures |SelectK(es, k)| == k
  ensures |OmittedK(es, k)| == |es| - k
{
}

lemma Lemma_OverflowPartition(es: seq<FactKey>, k: nat)
  ensures OmittedK(es, k) + SelectK(es, k) == es
{
  if |es| <= k {
    assert SelectK(es, k) == es;
    assert OmittedK(es, k) == [];
  } else {
    assert OmittedK(es, k) == es[.. |es| - k];
    assert SelectK(es, k) == es[|es| - k ..];
    assert es[.. |es| - k] + es[|es| - k ..] == es;
  }
}

lemma Lemma_SelectedMemberOfEligible(es: seq<FactKey>, k: nat, x: FactKey)
  ensures x in SelectK(es, k) ==> x in es
{
  if |es| <= k {
  } else {
    assert SelectK(es, k) == es[|es| - k ..];
  }
}

lemma Lemma_OmittedMemberOfEligible(es: seq<FactKey>, k: nat, x: FactKey)
  ensures x in OmittedK(es, k) ==> x in es
{
  if |es| <= k {
  } else {
    assert OmittedK(es, k) == es[.. |es| - k];
  }
}

lemma Lemma_OmittedNotSelected(es: seq<FactKey>, k: nat, x: FactKey)
  requires DistinctSeq(es)
  ensures x in OmittedK(es, k) ==> !(x in SelectK(es, k))
{
  if |es| <= k {
  } else {
    assert OmittedK(es, k) == es[.. |es| - k];
    assert SelectK(es, k) == es[|es| - k ..];
    if x in OmittedK(es, k) && x in SelectK(es, k) {
      var a: nat :| a < |es| - k && es[a] == x;
      var b: nat :| |es| - k <= b < |es| && es[b] == x;
      assert a < b;
    }
  }
}

lemma Lemma_AtKPlusOneOmitted(es: seq<FactKey>, k: nat)
  requires |es| == k + 1
  ensures |OmittedK(es, k)| == 1
  ensures exists x: FactKey :: x in OmittedK(es, k)
{
  assert |es| > k;
  assert OmittedK(es, k) == es[.. |es| - k];
  assert |es| - k == 1;
  assert OmittedK(es, k) == es[.. 1];
  assert |OmittedK(es, k)| == 1;
  assert es[0] in OmittedK(es, k);
  assert OmittedK(es, k)[0] in OmittedK(es, k);
}

// ------------------------------------------------- CFP-05 eligibility / backing

lemma Lemma_EligibleKeysInPrefix(t: seq<Message>, n: nat, x: FactKey)
  requires x in EligibleOutcomes(t, n)
  ensures exists j: nat :: 0 <= j < n && j < |t| && |RegisteredKeys(t[j])| == 1 && RegisteredKeys(t[j])[0] == x
  decreases n
{
  if n == 0 {
  } else if n > |t| {
    Lemma_EligibleKeysInPrefix(t, n - 1, x);
  } else {
    var rest := EligibleOutcomes(t, n - 1);
    if |RegisteredKeys(t[n - 1])| == 1 {
      if x == RegisteredKeys(t[n - 1])[0] {
        assert 0 <= n - 1 < n && n - 1 < |t| && |RegisteredKeys(t[n - 1])| == 1 && RegisteredKeys(t[n - 1])[0] == x;
      } else {
        assert x in rest;
        Lemma_EligibleKeysInPrefix(t, n - 1, x);
      }
    } else {
      assert x in rest;
      Lemma_EligibleKeysInPrefix(t, n - 1, x);
    }
  }
}

lemma Lemma_EligibleDistinct(t: seq<Message>, n: nat)
  requires UniqueRegistrations(t)
  ensures DistinctSeq(EligibleOutcomes(t, n))
  decreases n
{
  var es := EligibleOutcomes(t, n);
  if n == 0 {
  } else if n > |t| {
    Lemma_EligibleDistinct(t, n - 1);
  } else {
    var rest := EligibleOutcomes(t, n - 1);
    Lemma_EligibleDistinct(t, n - 1);
    if |RegisteredKeys(t[n - 1])| == 1 {
      var kk := RegisteredKeys(t[n - 1])[0];
      assert es == rest + [kk];
      if kk in rest {
        Lemma_EligibleKeysInPrefix(t, n - 1, kk);
        var j: nat :| 0 <= j < n - 1 && j < |t| && |RegisteredKeys(t[j])| == 1 && RegisteredKeys(t[j])[0] == kk;
        assert j < n - 1 && n - 1 < |t| && RegisteredKeys(t[j])[0] == RegisteredKeys(t[n - 1])[0];
      }
      assert !(kk in rest);
      assert forall i: nat :: 0 <= i < |rest| ==> rest[i] != kk;
      forall i, j: nat | 0 <= i < j < |es|
        ensures es[i] != es[j]
      {
        if j < |rest| {
          assert es[i] == rest[i] && es[j] == rest[j];
        } else {
          assert j == |rest|;
          assert es[j] == kk && es[i] == rest[i];
        }
      }
    } else {
      assert es == rest;
    }
  }
}

lemma Lemma_SelectKDistinct(es: seq<FactKey>, k: nat)
  requires DistinctSeq(es)
  ensures DistinctSeq(SelectK(es, k))
{
  if |es| <= k {
  } else {
    var sel := SelectK(es, k);
    assert sel == es[|es| - k ..];
    forall i, j: nat | 0 <= i < j < |sel|
      ensures sel[i] != sel[j]
    {
      assert sel[i] == es[|es| - k + i];
      assert sel[j] == es[|es| - k + j];
    }
  }
}

lemma Lemma_EligibleOfDistinct(s: State)
  requires ValidConcrete(s)
  ensures DistinctSeq(EligibleOf(s))
{
  match s.boundary {
    case NoBoundary =>
    case Installed(b) => Lemma_EligibleDistinct(s.transcript, b.sourceMessageCount);
  }
}

lemma Lemma_StepPrefixPreservesValid(s: State, c: Candidate, cancelled: bool)
  requires ValidConcrete(s)
  ensures ValidConcrete(StepPrefix(s, c, cancelled).state)
{
  if cancelled {
  } else if !ScopeBound(s, c) || !Projectable(s, c) {
  } else if !FreshBoundary(s, c) {
  } else {
    var s' := StepPrefix(s, c, cancelled).state;
    assert s' == Cfp04CommitState(s, c);
    assert s'.boundary == Installed(c.boundary);
    assert s'.transcript == s.transcript;
    assert c.boundary.sourceMessageCount <= |s.transcript|;
    assert c.boundary.sourcePrefixIdentity == s.transcript[..c.boundary.sourceMessageCount];
    assert c.boundary.sourceMessageCount > 0 ==>
      c.boundary.sourceLastMessageKey == LastKey(s.transcript[..c.boundary.sourceMessageCount]);
    assert s'.boundary.Installed? && s'.boundary.b.version == 1;
  }
}

lemma Lemma_SelectedBackedByTranscript(s: State, k: nat, x: FactKey)
  requires ValidConcrete(s)
  requires x in SelectedOf(s, k)
  ensures exists j: nat :: 0 <= j < |s.transcript| && |RegisteredKeys(s.transcript[j])| == 1 && RegisteredKeys(s.transcript[j])[0] == x
{
  Lemma_SelectedMemberOfEligible(EligibleOf(s), k, x);
  match s.boundary {
    case NoBoundary =>
      assert EligibleOf(s) == [];
    case Installed(b) =>
      assert x in EligibleOutcomes(s.transcript, b.sourceMessageCount);
      Lemma_EligibleKeysInPrefix(s.transcript, b.sourceMessageCount, x);
  }
}

// ============================================================================
// K11 — AUTHORITY FRAME
// A compaction-only bounded selection copies A and T and fabricates no
// authoritative identity: every selected key is backed by a canonical
// registration inside the unchanged transcript.
// ============================================================================

lemma Theorem_K11_AuthorityFrame(s: State, c: Candidate, cancelled: bool, k: nat)
  requires ValidConcrete(s)
  ensures StepPrefix(s, c, cancelled).state.authority == s.authority
  ensures StepPrefix(s, c, cancelled).state.transcript == s.transcript
  ensures forall x: FactKey :: x in SelectedOf(StepPrefix(s, c, cancelled).state, k) ==>
    (exists j: nat :: 0 <= j < |s.transcript| && |RegisteredKeys(s.transcript[j])| == 1 && RegisteredKeys(s.transcript[j])[0] == x)
{
  Lemma_PrefixCommitConservesAuthority(s, c, cancelled);
  Lemma_StepPrefixPreservesValid(s, c, cancelled);
  forall x: FactKey | x in SelectedOf(StepPrefix(s, c, cancelled).state, k)
    ensures exists j: nat :: 0 <= j < |s.transcript| && |RegisteredKeys(s.transcript[j])| == 1 && RegisteredKeys(s.transcript[j])[0] == x
  {
    assert StepPrefix(s, c, cancelled).state.transcript == s.transcript;
    Lemma_SelectedBackedByTranscript(StepPrefix(s, c, cancelled).state, k, x);
  }
}

// ============================================================================
// K12 — BOUND AND EXACTNESS
// ============================================================================

lemma Theorem_K12_BoundAndExactness(s: State, k: nat)
  requires ValidConcrete(s)
  ensures |SelectedOf(s, k)| <= k
  ensures forall x: FactKey :: x in SelectedOf(s, k) ==> x in EligibleOf(s)
  ensures DistinctSeq(SelectedOf(s, k))
  ensures |EligibleOf(s)| <= k ==> SelectedOf(s, k) == EligibleOf(s) && OmittedOf(s, k) == []
  ensures |EligibleOf(s)| > k ==> SelectedOf(s, k) == EligibleOf(s)[|EligibleOf(s)| - k ..]
{
  Lemma_SelectK_Bounded(EligibleOf(s), k);
  forall x: FactKey | x in SelectedOf(s, k)
    ensures x in EligibleOf(s)
  {
    Lemma_SelectedMemberOfEligible(EligibleOf(s), k, x);
  }
  Lemma_EligibleOfDistinct(s);
  Lemma_SelectKDistinct(EligibleOf(s), k);
  if |EligibleOf(s)| <= k {
    Lemma_SelectK_ExactUnderCap(EligibleOf(s), k);
  } else {
    Lemma_SelectK_OverCap(EligibleOf(s), k);
  }
}

// ============================================================================
// K13 — OVERFLOW ACCOUNTING
// ============================================================================

lemma Theorem_K13_OverflowAccounting(s: State, k: nat)
  requires ValidConcrete(s)
  ensures OmittedOf(s, k) + SelectedOf(s, k) == EligibleOf(s)
  ensures |EligibleOf(s)| == k + 1 ==> |OmittedOf(s, k)| == 1
  ensures forall x: FactKey :: x in OmittedOf(s, k) ==> x in EligibleOf(s) && !(x in SelectedOf(s, k))
{
  Lemma_OverflowPartition(EligibleOf(s), k);
  if |EligibleOf(s)| == k + 1 {
    Lemma_AtKPlusOneOmitted(EligibleOf(s), k);
  }
  Lemma_EligibleOfDistinct(s);
  forall x: FactKey | x in OmittedOf(s, k)
    ensures x in EligibleOf(s) && !(x in SelectedOf(s, k))
  {
    Lemma_OmittedMemberOfEligible(EligibleOf(s), k, x);
    Lemma_OmittedNotSelected(EligibleOf(s), k, x);
  }
}

lemma Theorem_K13_NarrativeIndependence(s: State, c1: Candidate, c2: Candidate, k: nat)
  requires ValidConcrete(s)
  requires c1.boundary == c2.boundary
  ensures SelectedOf(StepPrefix(s, c1, false).state, k)
        == SelectedOf(StepPrefix(s, c2, false).state, k)
{
  assert ScopeBound(s, c1) == ScopeBound(s, c2);
  assert Projectable(s, c1) == Projectable(s, c2);
  assert FreshBoundary(s, c1) == FreshBoundary(s, c2);
  if !ScopeBound(s, c1) || !Projectable(s, c1) {
    assert StepPrefix(s, c1, false).state == s && StepPrefix(s, c2, false).state == s;
  } else if !FreshBoundary(s, c1) {
    assert StepPrefix(s, c1, false).state == s && StepPrefix(s, c2, false).state == s;
  } else {
    assert StepPrefix(s, c1, false).state.boundary == Installed(c1.boundary);
    assert StepPrefix(s, c2, false).state.boundary == Installed(c2.boundary);
    assert StepPrefix(s, c1, false).state.transcript == s.transcript;
    assert StepPrefix(s, c2, false).state.transcript == s.transcript;
  }
}

// ============================================================================
// K14 — SEQUENTIAL COMPOSITION (legal append followed by compaction)
// A legal append is an AUTHORIZED EVENT. A following compaction conserves
// A and T, and RECOMPUTES the bounded selection under the actual policy:
// an old selected member is evicted and the new member is included. Selection
// is not globally monotonic.
// ============================================================================

const Cfp05Cap: nat := 2
const Cfp05Session: string := "cfp05-session"
const Cfp05KeyA: FactKey := FactKey(EvidenceAndVerification, "cfp05-session", "call_cfp05_a")
const Cfp05KeyB: FactKey := FactKey(EvidenceAndVerification, "cfp05-session", "call_cfp05_b")
const Cfp05KeyC: FactKey := FactKey(EvidenceAndVerification, "cfp05-session", "call_cfp05_c")

function Cfp05Base(): seq<Message> {
  [
    Message(User, "correlate the cfp05 capacity findings", NoRegistration),
    Message(Tool, "verified outcome call_cfp05_a",
      Register(Cfp05KeyA, Fact("succeeded:echo", Active, "tool-result:call_cfp05_a", 1))),
    Message(Tool, "verified outcome call_cfp05_b",
      Register(Cfp05KeyB, Fact("succeeded:ls", Active, "tool-result:call_cfp05_b", 1))),
    Message(Assistant, "continuing", NoRegistration)
  ]
}

function Cfp05MsgC(): Message {
  Message(Tool, "verified outcome call_cfp05_c",
    Register(Cfp05KeyC, Fact("succeeded:pwd", Active, "tool-result:call_cfp05_c", 2)))
}

function Cfp05InitialState(): State {
  var t := Cfp05Base();
  State(
    sessionId := Cfp05Session,
    authority := map[
      Cfp05KeyA := Fact("succeeded:echo", Active, "tool-result:call_cfp05_a", 1),
      Cfp05KeyB := Fact("succeeded:ls", Active, "tool-result:call_cfp05_b", 1)],
    transcript := t,
    boundary := Installed(Boundary(1, 10, Cfp05Session, 4, t, "continuing")),
    narrative := [Message(Assistant, "initial narrative", NoRegistration)],
    iteration := 1,
    consumption := 0)
}

function Cfp05CandidateC(): Candidate {
  var t := Cfp05Base() + [Cfp05MsgC()];
  Candidate(
    boundary := Boundary(1, 11, Cfp05Session, 5, t, "verified outcome call_cfp05_c"),
    narrative := [Message(Assistant, "successor summary", NoRegistration)],
    iteration := 2)
}

function Cfp05Schedule(): seq<TraceEntry> {
  [
    AuthorityEventEntry(AppendTranscript(Cfp05MsgC())),
    CompactionStep(Cfp05CandidateC(), false)
  ]
}

// The verified kernel COMPUTES the eviction/inclusion witness: cap 2, the
// installed selection is [a, b]; a legal append adds c; the following
// compaction selects [b, c] and omits [a], while A and T are conserved and the
// replayed authority equals the event-only replay.
lemma Cfp05SequentialCompositionWitness()
  ensures ValidConcrete(Cfp05InitialState())
  ensures SelectedOf(Cfp05InitialState(), Cfp05Cap) == [Cfp05KeyA, Cfp05KeyB]
  ensures OmittedOf(Cfp05InitialState(), Cfp05Cap) == []
  ensures var s1 := ApplyEventState(Cfp05InitialState(), AppendTranscript(Cfp05MsgC()));
          s1.transcript == Cfp05Base() + [Cfp05MsgC()]
          && s1.authority == Cfp05InitialState().authority
  ensures var r := StepPrefix(ApplyEventState(Cfp05InitialState(), AppendTranscript(Cfp05MsgC())), Cfp05CandidateC(), false);
          r.outcome == Committed
          && r.state.transcript == Cfp05Base() + [Cfp05MsgC()]
          && r.state.authority == Cfp05InitialState().authority
          && SelectedOf(r.state, Cfp05Cap) == [Cfp05KeyB, Cfp05KeyC]
          && OmittedOf(r.state, Cfp05Cap) == [Cfp05KeyA]
          && !(Cfp05KeyA in SelectedOf(r.state, Cfp05Cap))
          && Cfp05KeyC in SelectedOf(r.state, Cfp05Cap)
  ensures ReplayPrefix(Cfp05InitialState(), Cfp05Schedule()).authority
        == ApplyEventAuthorities(Cfp05InitialState().authority, EventTrace(Cfp05Schedule()))
{
  var s0 := Cfp05InitialState();
  assert EligibleOutcomes(Cfp05Base(), 4) == [Cfp05KeyA, Cfp05KeyB];
  assert EligibleOf(s0) == [Cfp05KeyA, Cfp05KeyB];
  assert SelectedOf(s0, Cfp05Cap) == [Cfp05KeyA, Cfp05KeyB];
  assert OmittedOf(s0, Cfp05Cap) == [];
  var s1 := ApplyEventState(s0, AppendTranscript(Cfp05MsgC()));
  assert s1.transcript == Cfp05Base() + [Cfp05MsgC()];
  assert s1.transcript == Cfp05Base() + [Cfp05MsgC()];
  assert s1.authority == s0.authority;
  assert ScopeBound(s1, Cfp05CandidateC());
  assert Projectable(s1, Cfp05CandidateC());
  assert FreshBoundary(s1, Cfp05CandidateC());
  Lemma_PrefixCommitPreservesValid(s1, Cfp05CandidateC());
  var r := StepPrefix(s1, Cfp05CandidateC(), false);
  assert r.outcome == Committed;
  assert r.state.boundary == Installed(Cfp05CandidateC().boundary);
  assert r.state.transcript == Cfp05Base() + [Cfp05MsgC()];
  assert EligibleOutcomes(Cfp05Base() + [Cfp05MsgC()], 5)
         == [Cfp05KeyA, Cfp05KeyB, Cfp05KeyC];
  assert EligibleOf(r.state) == [Cfp05KeyA, Cfp05KeyB, Cfp05KeyC];
  assert SelectK([Cfp05KeyA, Cfp05KeyB, Cfp05KeyC], Cfp05Cap) == [Cfp05KeyB, Cfp05KeyC];
  assert OmittedK([Cfp05KeyA, Cfp05KeyB, Cfp05KeyC], Cfp05Cap) == [Cfp05KeyA];
  Theorem_CFP04_PrefixReplayEquivalence(s0, Cfp05Schedule());
  assert EventTrace(Cfp05Schedule()) == [AppendTranscript(Cfp05MsgC())];
  assert ReplayPrefix(s0, Cfp05Schedule()).authority == s0.authority;
}

// ============================================================================
// K15 — CONDITIONAL REQUIRED AVAILABILITY
// Required ⊆ Selected ∪ Tail ∪ DemonstratedFallback at the consumer boundary.
// Proved ONLY under the independently specified coverage/fallback precondition
// (`OmittedCovered` + required covered by eligible/tail/fallback). A finite
// counterexample shows UNCONDITIONAL availability fails at K+1.
// ============================================================================

lemma Theorem_K15_ConditionalAvailability(s: State, k: nat, required: set<FactKey>, fallback: set<FactKey>)
  requires ValidConcrete(s)
  requires forall r: FactKey :: r in required ==> (r in EligibleOf(s) || r in TailKeys(s) || r in fallback)
  requires OmittedCovered(s, k, fallback)
  ensures RequiredAvailable(s, k, required, fallback)
{
  Lemma_OverflowPartition(EligibleOf(s), k);
  forall r: FactKey | r in required
    ensures r in SelectedOf(s, k) || r in TailKeys(s) || r in fallback
  {
    if r in TailKeys(s) || r in fallback {
    } else {
      assert r in EligibleOf(s);
      assert r in OmittedOf(s, k) + SelectedOf(s, k);
      if r in OmittedOf(s, k) {
        assert r in TailKeys(s) || r in fallback;
      }
    }
  }
}

lemma Theorem_K15_UnconditionalAvailabilityCounterexample(es: seq<FactKey>, k: nat)
  requires DistinctSeq(es)
  requires |es| == k + 1
  ensures !AvailableFor(AllKeys(es), SelectK(es, k), [], {})
{
  Lemma_AtKPlusOneOmitted(es, k);
  var x: FactKey :| x in OmittedK(es, k);
  Lemma_OmittedMemberOfEligible(es, k, x);
  Lemma_OmittedNotSelected(es, k, x);
  assert x in AllKeys(es);
  if AvailableFor(AllKeys(es), SelectK(es, k), [], {}) {
    assert x in SelectK(es, k) || x in [] || x in {};
  }
}

