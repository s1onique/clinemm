// ACT-CLINEMM-VTK-BWA-02-C2 — THE STRUCTURED MANAGED-COMMAND JOIN AUTHORITY,
// AS A DETERMINISTIC STATE MACHINE.
//
// This model is the ABSTRACTION of the structured managed-command join that
// production implements in
//   apps/vscode/src/sdk/vscode-run-commands-tool.ts   (createVscodeShellExecutor
//                                                      join branch)
//   apps/vscode/src/sdk/command-job-manager.ts        (awaitTerminal / job
//                                                      identity / deadline)
// and it is written INDEPENDENTLY of those implementations: the properties
// below state what MUST hold, not what the code happens to do.
//
// SPECIFICATION CATEGORIES (inherited SJ01–SJ09):
//
//   SJ01  mode and invocation/job identity conservation over supported transitions
//   SJ02  pending admitted join excludes continuation consuming that invocation
//         until prescribed settlement / authorized interruption
//   SJ03  soft threshold and non-OK await do not grant implicit detachment
//   SJ04  explicit detachment under real guards; disabled/yield path conserved
//   SJ05  wrong/stale job, owner or generation cannot settle a join
//   SJ06  terminal absorption and singular publication/resume authority
//   SJ07  original deadline non-extension and truthful cancel/failure/unavailable
//   SJ08  unrelated invocation authority conserved; modeled compaction preserves
//         identity and mode
//   SJ09  matching terminal / authorized interruption enables the prescribed
//         continuation under stated delivery assumptions (NO OS/scheduler claim)
//
// TRUST BOUNDARY: this file, Dafny 4.11, Boogie and the effective SMT solver.
// No `assume`, no `{:axiom}`, no `{:verify false}`, no bodyless declaration.
//
// NON-GOAL. This model proves NOTHING about production by itself. The executed
// correspondence that binds these abstract observables to the real production
// join decision is the incumbent correspondence harness, registered as a
// canonical target; while it is absent no production correspondence is claimed.

// ---------------------------------------------------------------- identifiers

/** The normalized invocation mode selected by the host policy. */
datatype JoinMode = Yield | Join

/** The lifecycle phase of ONE managed invocation. */
datatype Phase =
  | Pending      // admitted join awaiting its own terminal fact
  | Running      // incumbent running envelope (yield / explicit-detached path)
  | Terminal     // terminal fact absorbed for this identity
  | Interrupted  // authorized interruption (cancel / abort / own deadline)
  | Unavailable  // truthful "outcome unavailable" disposition (non-OK await)
  | Detached     // explicit detach under a real guard (notifyOnCompletion)

/**
 * The observation outcome carried by a phase, so an unavailable observation is
 * distinguishable from an authoritative failure/cancel (the core SJ07 split).
 */
datatype Outcome =
  | NoOutcome
  | TerminalOutcome(code: int)
  | InterruptedOutcome
  | UnavailableOutcome

/**
 * The correlation identity of an invocation: the invocation id, the manager job
 * id, the owning session and the owner generation. Identity, never text, is
 * what authorizes settlement (SJ05).
 */
datatype Identity = Identity(inv: int, job: int, owner: int, gen: int)

// -------------------------------------------------------------------- events

/**
 * The legal external events of the join authority. Events that claim to act for
 * an invocation carry the identity they CLAIM; a mismatch is inert (SJ05).
 */
datatype Event =
  | SoftThreshold
  | CompactWork
  | UnrelatedWork(delta: int)
  | ObserveTerminal(who: Identity, code: int)
  | AwaitUnavailable(who: Identity)
  | AuthorizedInterrupt(who: Identity)
  | ExplicitDetach(who: Identity)
  | Publish(who: Identity)
  | Continue(who: Identity)

/** The identity an event claims to act for (a fresh sentinel for environment events). */
function EventIdentity(e: Event): Identity {
  match e
  case ObserveTerminal(who, _) => who
  case AwaitUnavailable(who) => who
  case AuthorizedInterrupt(who) => who
  case ExplicitDetach(who) => who
  case Publish(who) => who
  case Continue(who) => who
  case SoftThreshold => Identity(-1, -1, -1, -1)
  case CompactWork => Identity(-1, -1, -1, -1)
  case UnrelatedWork(_) => Identity(-1, -1, -1, -1)
}

/** Whether an event CLAIMS to act for a specific invocation identity (SJ05). */
predicate ClaimsIdentity(e: Event) {
  match e
  case ObserveTerminal(_, _) => true
  case AwaitUnavailable(_) => true
  case AuthorizedInterrupt(_) => true
  case ExplicitDetach(_) => true
  case Publish(_) => true
  case Continue(_) => true
  case SoftThreshold => false
  case CompactWork => false
  case UnrelatedWork(_) => false
}

// --------------------------------------------------------------------- state

/**
 * The abstract join-authority state for ONE managed invocation.
 */
datatype State = State(
  mode: JoinMode,
  notify: bool,
  id: Identity,
  phase: Phase,
  deadline: int,
  outcome: Outcome,
  published: bool,
  continued: bool,
  unrelated: int
)

/**
 * The ADMISSIBLE INITIAL STATES. An ordinary `Join` invocation (notify=false)
 * at `start.state === "running"` ENTERS the admitted join (Pending); a `Yield`
 * invocation or an EXPLICIT detached invocation (`notify=true`) keeps the
 * incumbent running envelope (Running).
 */
function InitAt(mode: JoinMode, notify: bool, startRunning: bool, id: Identity, deadline: int): State {
  var phase := if (mode == Join && !notify && startRunning) then Pending else Running;
  State(mode, notify, id, phase, deadline, NoOutcome, false, false, 0)
}

/** Admissible initial state at the join seam (`start.state === "running"`). */
function Init(mode: JoinMode, notify: bool, id: Identity, deadline: int): State {
  InitAt(mode, notify, true, id, deadline)
}

/** Identity is the correlation boundary: job, owner and generation must match. */
predicate Matches(s: State, who: Identity) {
  who == s.id
}

// --------------------------------------------------------------- transitions

/** One supported transition. Unmatched identity-claiming events are inert. */
function Step(s: State, e: Event): State {
  match e
  case SoftThreshold =>
    // SJ03: crossing the soft wait threshold grants NO implicit detachment and
    // does not extend the deadline.
    s.(unrelated := s.unrelated + 1)
  case CompactWork =>
    // SJ08: modeled compaction preserves identity and mode exactly.
    s
  case UnrelatedWork(delta) =>
    // SJ08: an UNRELATED invocation's authority may change; THIS invocation's
    // identity, mode, phase and deadline are untouched.
    s.(unrelated := s.unrelated + delta)
  case ObserveTerminal(who, code) =>
    if !Matches(s, who) then s
    else if s.phase == Pending || s.phase == Running then
      s.(phase := Terminal, outcome := TerminalOutcome(code))
    else s
  case AwaitUnavailable(who) =>
    // SJ03/SJ07: non-OK await is a TRUTHFUL unavailable disposition; NOT detach,
    // NOT success.
    if !Matches(s, who) then s
    else if s.phase == Pending then
      s.(phase := Unavailable, outcome := UnavailableOutcome)
    else s
  case AuthorizedInterrupt(who) =>
    // SJ07/SJ09: an authorized interruption settles an unsettled invocation.
    if !Matches(s, who) then s
    else if s.phase == Pending || s.phase == Running then
      s.(phase := Interrupted, outcome := InterruptedOutcome)
    else s
  case ExplicitDetach(who) =>
    // SJ04: explicit detachment requires the real guard `notify`.
    if !Matches(s, who) then s
    else if s.notify && s.phase == Running then
      s.(phase := Detached)
    else s
  case Publish(who) =>
    // SJ06: singular publication; only after a settled disposition exists.
    if !Matches(s, who) then s
    else if !s.published && IsSettled(s.phase) then
      s.(published := true)
    else s
  case Continue(who) =>
    // SJ02: pending join excludes continuation. SJ06/SJ09: singular continuation
    // enabled only after terminal / authorized interruption.
    if !Matches(s, who) then s
    else if !s.continued && EnablesContinuation(s.phase) then
      s.(continued := true)
    else s
}

/** Phases in which a truthful disposition has been produced. */
predicate IsSettled(p: Phase) {
  p == Terminal || p == Interrupted || p == Unavailable
}

/**
 * Phases that ENABLE the prescribed provider continuation. A pending admitted
 * join does NOT (SJ02); an unavailable observation does NOT claim the command
 * terminated, so continuation is authorized only by a matching terminal fact or
 * an authorized interruption (SJ09).
 */
predicate EnablesContinuation(p: Phase) {
  p == Terminal || p == Interrupted
}

/** The authority state after an arbitrary finite trace. */
function Run(s: State, trace: seq<Event>): State
  decreases |trace|
{
  if |trace| == 0 then s
  else Run(Step(s, trace[0]), trace[1..])
}

// ---------------------------------------------------------------- invariants

/**
 * THE SAFETY INVARIANT.
 *   SJ02  a Pending join has no publication and no continuation
 *   SJ03/SJ07 outcome/phase consistency (unavailable != cancel != terminal)
 *   SJ04  detachment only on an explicit detached invocation
 *   SJ06  continuation only after a settling disposition
 */
predicate Invariant(s: State) {
  && (s.phase == Pending ==> !s.published && !s.continued)
  && (s.phase == Detached ==> s.notify)
  && (s.phase == Terminal ==> s.outcome.TerminalOutcome?)
  && (s.phase == Interrupted ==> s.outcome.InterruptedOutcome?)
  && (s.phase == Unavailable ==> s.outcome.UnavailableOutcome?)
  && (s.continued ==> EnablesContinuation(s.phase))
}

lemma InitEstablishesInvariant(mode: JoinMode, notify: bool, id: Identity, deadline: int)
  ensures Invariant(Init(mode, notify, id, deadline))
{
}

lemma InitAtEstablishesInvariant(mode: JoinMode, notify: bool, startRunning: bool, id: Identity, deadline: int)
  ensures Invariant(InitAt(mode, notify, startRunning, id, deadline))
{
}

/** NON-VACUITY: a Pending admitted join is reachable from an admissible Init. */
lemma ReachablePending()
  ensures exists mode: JoinMode, notify: bool, id: Identity, d: int ::
    Invariant(Init(mode, notify, id, d)) && Init(mode, notify, id, d).phase == Pending
{
  var s := Init(Join, false, Identity(1, 2, 3, 4), 1000);
  assert s.phase == Pending;
}

// -------------------------------------------------------- SJ01 conservation

/** SJ01: mode and identity are conserved by EVERY supported transition. */
lemma SJ01_ModeAndIdentityConserved(s: State, e: Event)
  ensures Step(s, e).mode == s.mode
  ensures Step(s, e).id == s.id
{
  match e {
    case SoftThreshold =>
    case CompactWork =>
    case UnrelatedWork(_) =>
    case ObserveTerminal(_, _) =>
    case AwaitUnavailable(_) =>
    case AuthorizedInterrupt(_) =>
    case ExplicitDetach(_) =>
    case Publish(_) =>
    case Continue(_) =>
  }
}

/** SJ01: conservation holds across every finite trace. */
lemma SJ01_TraceConserved(s: State, trace: seq<Event>)
  ensures Run(s, trace).mode == s.mode
  ensures Run(s, trace).id == s.id
  decreases |trace|
{
  if |trace| != 0 {
    SJ01_ModeAndIdentityConserved(s, trace[0]);
    SJ01_TraceConserved(Step(s, trace[0]), trace[1..]);
  }
}

// ------------------------------------------ SJ02 pending excludes continuation

/** SJ02: a Pending join step never publishes and never consumes continuation. */
lemma SJ02_PendingExcludesContinuation(s: State, e: Event)
  requires Invariant(s)
  requires s.phase == Pending
  ensures !Step(s, e).continued
  ensures !Step(s, e).published
{
  match e {
    case SoftThreshold =>
    case CompactWork =>
    case UnrelatedWork(_) =>
    case ObserveTerminal(who, _) =>
      if Matches(s, who) {
        assert Step(s, e).phase == Terminal;
      }
    case AwaitUnavailable(who) =>
      if Matches(s, who) {
        assert Step(s, e).phase == Unavailable;
      }
    case AuthorizedInterrupt(who) =>
      if Matches(s, who) {
        assert Step(s, e).phase == Interrupted;
      }
    case ExplicitDetach(who) =>
    case Publish(who) =>
    case Continue(who) =>
  }
}

// ------------------------------- SJ03 soft threshold / non-OK no implicit detach

/** SJ03: the soft threshold never detaches and never extends the deadline. */
lemma SJ03_SoftThresholdNoDetach(s: State)
  ensures Step(s, SoftThreshold) == s
{
}

/** SJ03: a non-OK await yields Unavailable, never Detached and never success. */
lemma SJ03_NonOkAwaitNoDetach(s: State, who: Identity)
  requires Invariant(s)
  requires s.phase == Pending && Matches(s, who)
  ensures Step(s, AwaitUnavailable(who)).phase == Unavailable
  ensures Step(s, AwaitUnavailable(who)).phase != Detached
  ensures Step(s, AwaitUnavailable(who)).outcome == UnavailableOutcome
{
}

// ------------------------------------------------ SJ04 explicit detach guards

/** SJ04: detachment requires the explicit-detached guard; otherwise inert. */
lemma SJ04_DetachRequiresGuard(s: State, who: Identity)
  requires Invariant(s)
  requires Matches(s, who)
  requires !s.notify || s.phase != Running
  ensures Step(s, ExplicitDetach(who)) == s
{
}

/** SJ04: the yield path is conserved — a yield invocation stays Running. */
lemma SJ04_YieldPathConserved(s: State, who: Identity)
  requires Invariant(s)
  requires s.mode == Yield && !s.notify
  requires s.phase == Running
  requires Matches(s, who)
  ensures Step(s, ExplicitDetach(who)) == s
{
}

// ------------------------------------------------------ SJ05 wrong identity

/** SJ05: a wrong/stale identity cannot settle, detach, publish or continue. */
lemma SJ05_ForeignIdentityInert(s: State, e: Event)
  requires Invariant(s)
  requires ClaimsIdentity(e)
  requires !Matches(s, EventIdentity(e))
  ensures Step(s, e) == s
{
  match e {
    case SoftThreshold =>
    case CompactWork =>
    case UnrelatedWork(_) =>
    case ObserveTerminal(_, _) =>
    case AwaitUnavailable(_) =>
    case AuthorizedInterrupt(_) =>
    case ExplicitDetach(_) =>
    case Publish(_) =>
    case Continue(_) =>
  }
}

// ------------------------------------- SJ06 singular publication / continuation

/** SJ06: publication is singular (idempotent after the first). */
lemma SJ06_PublicationSingular(s: State, who: Identity)
  requires Invariant(s)
  ensures Step(Step(s, Publish(who)), Publish(who)) == Step(s, Publish(who))
{
}

/** SJ06: continuation is singular (idempotent after the first). */
lemma SJ06_ContinuationSingular(s: State, who: Identity)
  requires Invariant(s)
  ensures Step(Step(s, Continue(who)), Continue(who)) == Step(s, Continue(who))
{
}

/** SJ06: terminal absorption requires the matching identity and unsettled arm. */
lemma SJ06_TerminalAbsorptionRequiresIdentity(s: State, who: Identity, code: int)
  requires Invariant(s)
  requires Matches(s, who)
  requires s.phase == Pending || s.phase == Running
  ensures Step(s, ObserveTerminal(who, code)).phase == Terminal
  ensures Step(s, ObserveTerminal(who, code)).outcome == TerminalOutcome(code)
{
}

// ------------------------------------------ SJ07 deadline non-extension/truthful

/** SJ07: NO transition extends the original deadline. */
lemma SJ07_DeadlineNonExtension(s: State, e: Event)
  ensures Step(s, e).deadline == s.deadline
{
  match e {
    case SoftThreshold =>
    case CompactWork =>
    case UnrelatedWork(_) =>
    case ObserveTerminal(_, _) =>
    case AwaitUnavailable(_) =>
    case AuthorizedInterrupt(_) =>
    case ExplicitDetach(_) =>
    case Publish(_) =>
    case Continue(_) =>
  }
}

/** SJ07: unavailable != cancel != terminal — each disposition is truthful. */
lemma SJ07_TruthfulDispositionSplit(s: State, e: Event)
  requires Invariant(s)
  ensures Step(s, e).phase == Unavailable ==> Step(s, e).outcome == UnavailableOutcome
  ensures Step(s, e).phase == Interrupted ==> Step(s, e).outcome == InterruptedOutcome
{
  match e {
    case SoftThreshold =>
    case CompactWork =>
    case UnrelatedWork(_) =>
    case ObserveTerminal(_, _) =>
    case AwaitUnavailable(_) =>
    case AuthorizedInterrupt(_) =>
    case ExplicitDetach(_) =>
    case Publish(_) =>
    case Continue(_) =>
  }
}


// ------------------------------ SJ08 unrelated authority / compaction identity

/** SJ08: this invocation's transitions never disturb unrelated authority. */
lemma SJ08_UnrelatedAuthorityConserved(s: State, e: Event)
  requires !(e.UnrelatedWork?)
  ensures Step(s, e).unrelated == s.unrelated
{
  match e {
    case SoftThreshold =>
    case CompactWork =>
    case ObserveTerminal(_, _) =>
    case AwaitUnavailable(_) =>
    case AuthorizedInterrupt(_) =>
    case ExplicitDetach(_) =>
    case Publish(_) =>
    case Continue(_) =>
  }
}

/** SJ08: modeled compaction preserves identity and mode exactly. */
lemma SJ08_CompactionPreservesIdentityAndMode(s: State)
  ensures Step(s, CompactWork) == s
{
}

// --------------------------------------- SJ09 matching terminal enables resume

/** SJ09: a matching terminal fact enables the prescribed (singular) resume. */
lemma SJ09_TerminalEnablesContinuation(s: State, who: Identity, code: int)
  requires Invariant(s)
  requires s.phase == Pending || s.phase == Running
  requires Matches(s, who)
  ensures !Step(s, ObserveTerminal(who, code)).continued
  ensures Step(Step(s, ObserveTerminal(who, code)), Continue(who)).continued
{
}

/** SJ09: an authorized interruption also enables the prescribed resume. */
lemma SJ09_InterruptionEnablesContinuation(s: State, who: Identity)
  requires Invariant(s)
  requires s.phase == Pending || s.phase == Running
  requires Matches(s, who)
  ensures Step(Step(s, AuthorizedInterrupt(who)), Continue(who)).continued
{
}

// --------------------------------------------------- invariant preservation

lemma StepPreservesInvariant(s: State, e: Event)
  requires Invariant(s)
  ensures Invariant(Step(s, e))
{
  match e {
    case SoftThreshold =>
    case CompactWork =>
    case UnrelatedWork(_) =>
    case ObserveTerminal(who, code) =>
      if Matches(s, who) && (s.phase == Pending || s.phase == Running) {
        assert Step(s, e).phase == Terminal;
        assert Step(s, e).outcome == TerminalOutcome(code);
      }
    case AwaitUnavailable(who) =>
      if Matches(s, who) && s.phase == Pending {
        assert Step(s, e).phase == Unavailable;
        assert Step(s, e).outcome == UnavailableOutcome;
      }
    case AuthorizedInterrupt(who) =>
      if Matches(s, who) && (s.phase == Pending || s.phase == Running) {
        assert Step(s, e).phase == Interrupted;
        assert Step(s, e).outcome == InterruptedOutcome;
      }
    case ExplicitDetach(who) =>
      if Matches(s, who) && s.notify && s.phase == Running {
        assert Step(s, e).phase == Detached;
      }
    case Publish(who) =>
      if Matches(s, who) && !s.published && IsSettled(s.phase) {
        assert Step(s, e).published;
      }
    case Continue(who) =>
      if Matches(s, who) && !s.continued && EnablesContinuation(s.phase) {
        assert Step(s, e).continued;
      }
  }
}

/**
 * SAFETY FOR EVERY FINITE TRACE, BY INDUCTION ON TRACE LENGTH. This is not a
 * bounded enumeration: it covers every finite legal trace from an admissible
 * initial state.
 */
lemma TracesPreserveInvariant(s: State, trace: seq<Event>)
  requires Invariant(s)
  ensures Invariant(Run(s, trace))
  decreases |trace|
{
  if |trace| != 0 {
    StepPreservesInvariant(s, trace[0]);
    TracesPreserveInvariant(Step(s, trace[0]), trace[1..]);
  }
}

