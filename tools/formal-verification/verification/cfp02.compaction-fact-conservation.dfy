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

