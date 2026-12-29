// ACT-CLINEMM-TWL-TAC-01-C4 (c4-dafny) -- TASK APPLICABILITY AND CONVERSATIONAL
// COMPLETION. A BOUNDED abstract model of the load-bearing decisions this ACT
// qualifies: per-request task applicability, captured occurrence ownership,
// fresh-vs-restore discrimination, accepted-answer occurrence evidence, semantic
// answer settlement, the applied completion-dead-end cause projection, C10
// publication and optional-telemetry independence (F01-F07).
//
// ABSTRACTION LIMITS (declared, not weakened): the model abstracts English
// factual correctness, real UI/runtime behaviour, concurrency, storage durability
// and hashing. It proves the DECISION CONTRACT; the executable obligations live
// in the repository witnesses and in the compiled correspondence oracle.

module TwlTac01TaskApplicability {

  // A bounded option type local to this model (the incumbent models do not
  // depend on a library option).
  datatype Maybe<T> = Nothing | Just(value: T)

  // ===================================================================
  // TASK APPLICABILITY (F01/F02)
  // ===================================================================

  datatype ScopeKind = AnswerOnly | ReadOnly | Engineering | Unestablished
  datatype ScopeSource = OperatorTaskScope | HostTaskAuthorization | UnestablishedDefault

  datatype ApplicabilityDecision =
    ApplicabilityDecision(kind: ScopeKind, source: ScopeSource)

  // The trusted per-request input for ONE start. Both fields are host-owned.
  datatype Request = Request(operatorScope: Maybe<ScopeKind>, hostAuth: bool)

  datatype StartMode = FreshInitiation | RestoreOrReattach

  // An opaque captured ownership minted at binding CREATION (never per value).
  datatype Ownership = Ownership(sid: nat, token: nat)
  datatype Binding = Binding(decision: ApplicabilityDecision, owner: Ownership)

  // THE AUTHORITATIVE RESOLVER. Only a positive per-request field can yield
  // ENGINEERING; an absent request yields UNESTABLISHED.
  //
  // PRECEDENCE (frozen, matches the production shared resolver
  // resolveTaskApplicability): 1. the operator's explicit per-task scope choice;
  // 2. a trusted host engineering task authorization; 3. UNESTABLISHED.
  // An operator's explicit ANSWER_ONLY/READ_ONLY is NEVER overridden by a host
  // engineering authorization — the operator's own choice governs.
  function Resolve(r: Request): ApplicabilityDecision {
    match r.operatorScope
    case Just(k) => ApplicabilityDecision(k, OperatorTaskScope)
    case Nothing =>
      if r.hostAuth then ApplicabilityDecision(Engineering, HostTaskAuthorization)
      else ApplicabilityDecision(Unestablished, UnestablishedDefault)
  }

  // The one legal kind <=> source relation (the restore validation predicate).
  function Legal(d: ApplicabilityDecision): bool {
    match d.source
    case UnestablishedDefault => d.kind == Unestablished
    case HostTaskAuthorization => d.kind == Engineering
    case OperatorTaskScope => true
  }

  // RESTORE vs FRESH. A committed legal record is CONSERVED; an inconsistent
  // record restores NOTHING; an established restore with no record is an
  // explicit fail-closed UNKNOWN and NEVER re-reads the request/environment.
  function Restore(record: Maybe<ApplicabilityDecision>, mode: StartMode, r: Request)
      : ApplicabilityDecision {
    match record
    case Just(d) =>
      if Legal(d) then d
      else ApplicabilityDecision(Unestablished, UnestablishedDefault)
    case Nothing =>
      if mode == RestoreOrReattach then
        ApplicabilityDecision(Unestablished, UnestablishedDefault)
      else Resolve(r)
  }

  // A session's live applicability state. `nextToken` mints ownership per
  // created binding.
  datatype AppState = AppState(binding: Maybe<Binding>, nextToken: nat)

  function EmptyApp(): AppState { AppState(Nothing, 1) }

  // FIRST BINDING WINS: an existing decision is conserved, and a new binding
  // mints a NEW ownership token.
  function Create(s: AppState, d: ApplicabilityDecision): AppState {
    if s.binding.Just? then s
    else AppState(Just(Binding(d, Ownership(0, s.nextToken))), s.nextToken + 1)
  }

  // THE CAPTURED-OWNERSHIP FENCE. Only the exact captured owner may release.
  function Release(s: AppState, owned: Maybe<Ownership>): AppState {
    match owned
    case Nothing => s
    case Just(o) =>
      match s.binding
      case Nothing => s
      case Just(b) => if b.owner == o then AppState(Nothing, s.nextToken) else s
  }

  // The live owner of a binding, if any.
  function Live(s: AppState): Maybe<Ownership> {
    match s.binding
    case Nothing => Nothing
    case Just(b) => Just(b.owner)
  }

  // ===================================================================
  // COMMITTED OBLIGATIONS AND CHECK ELIGIBILITY (F01/F02)
  // ===================================================================

  datatype Obligation = CommittedObligation(id: nat, executable: bool)

  // A scope decision NEVER erases a committed obligation.
  function ObligationsUnderScope(committed: seq<Obligation>, d: ApplicabilityDecision)
      : seq<Obligation> {
    committed
  }

  // Automatic check eligibility: ONLY a positively authorized ENGINEERING task
  // schedules an automatic check.
  function AutomaticChecks(d: ApplicabilityDecision, selectedCount: nat): nat {
    if d.kind == Engineering then selectedCount else 0
  }

  // Qualified completion requires positive engineering applicability, settled
  // evidence AND satisfied qualification — a mandate alone is never evidence.
  function QualifiedCompletion(d: ApplicabilityDecision, evidenceSettled: bool,
      qualificationSatisfied: bool): bool {
    d.kind == Engineering && evidenceSettled && qualificationSatisfied
  }

  // ===================================================================
  // ACCEPTED-ANSWER OCCURRENCE EVIDENCE AND SETTLEMENT (F03/F04)
  // ===================================================================

  datatype ConditionKind =
    AnswerDelivery | ProseClaim | ArtifactExists | MachineCondition | EngineeringObligation

  datatype AnswerObservation = AnswerObservation(
    occurrence: nat,
    accepted: bool,
    nonempty: bool,
    current: bool,
    owner: nat,
    condition: ConditionKind,
    epoch: nat)

  // The ONE narrow answer-occurrence resolver. Fail-closed conjunction.
  function ResolveAnswerRef(obs: Maybe<AnswerObservation>, refOcc: nat, reqOwner: nat,
      reqCondition: ConditionKind, reqEpoch: nat): bool {
    match obs
    case Nothing => false
    case Just(o) =>
      o.occurrence == refOcc && o.accepted && o.nonempty && o.current &&
      o.owner == reqOwner && o.condition == AnswerDelivery &&
      reqCondition == AnswerDelivery && o.epoch == reqEpoch
  }

  datatype SettleRequest = SettleRequest(
    resolved: bool,
    condition: ConditionKind,
    dependenciesSettled: bool,
    actorAuthorized: bool,
    revisionExact: bool)

  // Lawful semantic settlement: only the authorized answer-delivery condition,
  // with resolved evidence, settled dependencies and retained actor/revision
  // predicates.
  function CanSettle(q: SettleRequest): bool {
    q.resolved && q.condition == AnswerDelivery && q.dependenciesSettled &&
    q.actorAuthorized && q.revisionExact
  }

  datatype CompletionState = CompletionState(
    settled: bool,
    qualificationSatisfied: bool,
    committed: bool,
    publishedRows: nat)

  // Evidence precedes C10: the gate is released only by a settled obligation
  // and satisfied qualification.
  function C10Released(c: CompletionState): bool {
    c.settled && c.qualificationSatisfied
  }

  // ONE same-row authoritative publication, only after C10 and commit.
  function PublicationRows(c: CompletionState): nat {
    if C10Released(c) && c.committed then 1 else 0
  }

  // ===================================================================
  // THE APPLIED COMPLETION-DEAD-END CAUSE (F05/F06)
  // ===================================================================

  datatype StopOrigin = RuntimeControlledStop | ExplicitAbortRequest | NoStop
  datatype StopAuthority = CompletionGate | StagnationAuthority | NoAuthority

  datatype StopEvidence = StopEvidence(
    origin: StopOrigin,
    authority: StopAuthority,
    canonicalPrefix: bool)

  // 0 unavailable, 1 operator_interruption, 2 execution_stagnation_exhausted,
  // 3 completion_hold_dead_end. ALL THREE fields must match for the TWL cause.
  function CauseOf(e: Maybe<StopEvidence>): nat {
    match e
    case Nothing => 0
    case Just(x) =>
      if x.origin == ExplicitAbortRequest then 1
      else if x.origin == RuntimeControlledStop && x.authority == StagnationAuthority then 2
      else if x.origin == RuntimeControlledStop && x.authority == CompletionGate &&
        x.canonicalPrefix then 3
      else 0
  }

  // A PRIOR cause is conserved and never overwritten by a later evaluation.
  function ComposeCause(prior: nat, e: Maybe<StopEvidence>): nat {
    if prior != 0 then prior else CauseOf(e)
  }

  // A stop is never a successful commit: only an absent stop with settled
  // evidence commits success.
  function CommitSuccess(cause: nat, evidenceSettled: bool): bool {
    cause == 0 && evidenceSettled
  }

  // ===================================================================
  // OPTIONAL TELEMETRY (F07)
  // ===================================================================

  datatype Telemetry = TelemetryOff | TelemetryOn | TelemetryUnavailable | TelemetryThrows

  // THE AUTHORITY INPUTS — completely independent of any telemetry disposition.
  datatype AuthorityInputs = AuthorityInputs(
    request: Request,
    record: Maybe<ApplicabilityDecision>,
    mode: StartMode,
    condition: ConditionKind,
    answerAccepted: bool,
    qualificationSatisfied: bool)

  datatype AuthorityOutcome = AuthorityOutcome(
    applicability: ScopeKind,
    checks: nat,
    settles: bool,
    completionAuthorized: bool)

  // The telemetry disposition is ACCEPTED and IGNORED by construction: the
  // outcome is a function of the authority inputs alone.
  function AuthorityOf(t: Telemetry, a: AuthorityInputs): AuthorityOutcome {
    var d := Restore(a.record, a.mode, a.request);
    var settled := ResolveAnswerRef(
      Just(AnswerObservation(7, a.answerAccepted, true, true, 0, AnswerDelivery, 4)),
      7, 0, a.condition, 4);
    AuthorityOutcome(
      d.kind,
      AutomaticChecks(d, 2),
      settled,
      C10Released(CompletionState(settled, a.qualificationSatisfied, true, 0)))
  }
}

module TwlTac01Lemmas {

  import M = TwlTac01TaskApplicability

  // The NAMED scenarios the lemmas speak about. Each is DEFINED by the
  // authoritative functions above — there is no expected-value table.
  function EngStart(): M.AppState {
    M.Create(M.EmptyApp(), M.Resolve(M.Request(M.Just(M.Engineering), false)))
  }

  function SecondStart(): M.AppState {
    M.Create(EngStart(), M.Resolve(M.Request(M.Nothing, false)))
  }

  function AfterOwnedRelease(): M.AppState {
    M.Release(EngStart(), M.Just(M.Ownership(0, 1)))
  }

  function FreshEqualValued(): M.AppState {
    M.Create(AfterOwnedRelease(), M.ApplicabilityDecision(M.Engineering, M.OperatorTaskScope))
  }

  function DeliveryObs(): M.AnswerObservation {
    M.AnswerObservation(7, true, true, true, 0, M.AnswerDelivery, 4)
  }

  // ===================================================================
  // F01 — ONLY a trusted per-request positive scope authorizes automatic
  // checks; one request cannot transfer a grant; distinct equal-valued owners
  // differ; ownership is conserved under late/missing release; a valid restore
  // conserves scope and a failed restore mints no grant.
  // ===================================================================
  lemma F01_TrustedPerRequestScopeOnly()
    ensures
      M.Resolve(M.Request(M.Nothing, false)).kind == M.Unestablished &&
      (forall r: M.Request ::
        M.Resolve(r).kind == M.Engineering ==> (r.hostAuth || r.operatorScope == M.Just(M.Engineering))) &&
      M.Resolve(M.Request(M.Nothing, true)).kind == M.Engineering &&
      M.Resolve(M.Request(M.Just(M.Engineering), false)).kind == M.Engineering &&
      M.AutomaticChecks(M.Resolve(M.Request(M.Nothing, false)), 3) == 0 &&
      M.AutomaticChecks(M.Resolve(M.Request(M.Just(M.Engineering), false)), 3) == 3 &&
      SecondStart().binding == EngStart().binding &&
      FreshEqualValued().binding.Just? &&
      FreshEqualValued().binding.value.owner.token == 2 &&
      M.Release(FreshEqualValued(), M.Just(M.Ownership(0, 1))).binding
        == FreshEqualValued().binding &&
      M.Release(FreshEqualValued(), M.Nothing).binding == FreshEqualValued().binding &&
      M.Release(FreshEqualValued(), M.Live(FreshEqualValued())).binding.Nothing? &&
      M.Restore(M.Just(M.ApplicabilityDecision(M.Engineering, M.OperatorTaskScope)),
        M.RestoreOrReattach, M.Request(M.Nothing, false)).kind == M.Engineering &&
      M.Restore(M.Nothing, M.RestoreOrReattach, M.Request(M.Nothing, true)).kind
        == M.Unestablished &&
      M.Restore(M.Just(M.ApplicabilityDecision(M.Engineering, M.UnestablishedDefault)),
        M.RestoreOrReattach, M.Request(M.Nothing, true)).kind == M.Unestablished
  { }

  // ===================================================================
  // F02 — committed obligations are never erased by a scope/restore decision;
  // a conflict can neither permit a forbidden check nor produce a false
  // qualified completion; mandatory engineering still requires evidence.
  // ===================================================================
  lemma F02_CommittedObligationsAndConflict()
    ensures
      (forall committed: seq<M.Obligation>, d: M.ApplicabilityDecision ::
        M.ObligationsUnderScope(committed, d) == committed) &&
      // ANSWER_ONLY + an explicit mandate schedules NO check and cannot qualify
      M.AutomaticChecks(M.ApplicabilityDecision(M.AnswerOnly, M.OperatorTaskScope), 2) == 0 &&
      !M.QualifiedCompletion(M.ApplicabilityDecision(M.AnswerOnly, M.OperatorTaskScope), true, true) &&
      // a mandate alone is never evidence, even in the engineering lane
      !M.QualifiedCompletion(M.ApplicabilityDecision(M.Engineering, M.OperatorTaskScope), false, true) &&
      // engineering with settled evidence and qualification IS qualified
      M.QualifiedCompletion(M.ApplicabilityDecision(M.Engineering, M.OperatorTaskScope), true, true)
  { }

  // ===================================================================
  // F03 — an accepted, retained, nonempty, CURRENT answer with the exact
  // task/epoch/occurrence/condition provenance is necessary; incomplete or
  // stale candidates are inadmissible; evidence precedes C10 with no cycle.
  // ===================================================================
  lemma F03_AcceptedAnswerOccurrenceEvidence()
    ensures
      M.ResolveAnswerRef(M.Just(DeliveryObs()), 7, 0, M.AnswerDelivery, 4) &&
      (forall o: M.AnswerObservation, refOcc: nat, reqOwner: nat, reqCondition: M.ConditionKind, reqEpoch: nat :: M.ResolveAnswerRef(M.Just(o), refOcc, reqOwner, reqCondition, reqEpoch) ==> (o.accepted && o.nonempty && o.current && o.occurrence == refOcc && o.owner == reqOwner && o.epoch == reqEpoch && o.condition == M.AnswerDelivery && reqCondition == M.AnswerDelivery)) &&
      // unaccepted (truncated/interrupted/error) candidate
      !M.ResolveAnswerRef(M.Just(M.AnswerObservation(7, false, true, true, 0, M.AnswerDelivery, 4)), 7, 0, M.AnswerDelivery, 4) &&
      // empty answer
      !M.ResolveAnswerRef(M.Just(M.AnswerObservation(7, true, false, true, 0, M.AnswerDelivery, 4)), 7, 0, M.AnswerDelivery, 4) &&
      // superseded (not current) candidate
      !M.ResolveAnswerRef(M.Just(M.AnswerObservation(7, true, true, false, 0, M.AnswerDelivery, 4)), 7, 0, M.AnswerDelivery, 4) &&
      // wrong epoch / wrong occurrence / wrong owner / absent candidate
      !M.ResolveAnswerRef(M.Just(M.AnswerObservation(7, true, true, true, 0, M.AnswerDelivery, 5)), 7, 0, M.AnswerDelivery, 4) &&
      !M.ResolveAnswerRef(M.Just(DeliveryObs()), 8, 0, M.AnswerDelivery, 4) &&
      !M.ResolveAnswerRef(M.Just(DeliveryObs()), 7, 1, M.AnswerDelivery, 4) &&
      !M.ResolveAnswerRef(M.Nothing, 7, 0, M.AnswerDelivery, 4) &&
      // evidence precedes C10, and publication cannot precede C10
      (forall c: M.CompletionState :: M.C10Released(c) ==> c.settled) &&
      (forall c: M.CompletionState :: M.PublicationRows(c) == 1 ==> (M.C10Released(c) && c.committed))
  { }

  // ===================================================================
  // F04 — only the authorized semantic delivery condition with accepted
  // evidence and settled dependencies settles; a transcript cannot discharge a
  // machine/engineering/artifact condition or an unresolved child; actor and
  // revision predicates are retained.
  // ===================================================================
  lemma F04_SemanticDeliveryConditionAndDependencies()
    ensures
      M.CanSettle(M.SettleRequest(true, M.AnswerDelivery, true, true, true)) &&
      (forall q: M.SettleRequest :: M.CanSettle(q) ==> (q.resolved && q.condition == M.AnswerDelivery && q.dependenciesSettled && q.actorAuthorized && q.revisionExact)) &&
      // a transcript cannot discharge an artifact/machine/engineering/prose claim
      !M.ResolveAnswerRef(M.Just(M.AnswerObservation(7, true, true, true, 0, M.ArtifactExists, 4)), 7, 0, M.AnswerDelivery, 4) &&
      !M.ResolveAnswerRef(M.Just(DeliveryObs()), 7, 0, M.EngineeringObligation, 4) &&
      !M.ResolveAnswerRef(M.Just(DeliveryObs()), 7, 0, M.MachineCondition, 4) &&
      !M.ResolveAnswerRef(M.Just(DeliveryObs()), 7, 0, M.ProseClaim, 4) &&
      // an unresolved mandatory child cannot settle
      !M.CanSettle(M.SettleRequest(true, M.AnswerDelivery, false, true, true)) &&
      // an unauthorized actor or an inexact revision cannot settle
      !M.CanSettle(M.SettleRequest(true, M.AnswerDelivery, true, false, true)) &&
      !M.CanSettle(M.SettleRequest(true, M.AnswerDelivery, true, true, false))
  { }

  // ===================================================================
  // F05 — the applied CURRENT completion-dead-end projects the correct cause;
  // requested-only / wrong-authority / missing-prefix / unknown evidence falls
  // back to unavailable; earlier causes are preserved; a stop never commits
  // success.
  // ===================================================================
  lemma F05_AppliedCompletionDeadEndCause()
    ensures
      M.CauseOf(M.Just(M.StopEvidence(M.RuntimeControlledStop, M.CompletionGate, true))) == 3 &&
      // requested-only / not applied
      M.CauseOf(M.Just(M.StopEvidence(M.NoStop, M.CompletionGate, true))) == 0 &&
      M.CauseOf(M.Nothing) == 0 &&
      // wrong authority, and a missing canonical prefix
      M.CauseOf(M.Just(M.StopEvidence(M.RuntimeControlledStop, M.NoAuthority, true))) == 0 &&
      M.CauseOf(M.Just(M.StopEvidence(M.RuntimeControlledStop, M.CompletionGate, false))) == 0 &&
      // the incumbent operator and stagnation causes are conserved
      M.CauseOf(M.Just(M.StopEvidence(M.ExplicitAbortRequest, M.CompletionGate, true))) == 1 &&
      M.CauseOf(M.Just(M.StopEvidence(M.RuntimeControlledStop, M.StagnationAuthority, true))) == 2 &&
      // an EARLIER cause survives a later evaluation
      M.ComposeCause(2, M.Just(M.StopEvidence(M.RuntimeControlledStop, M.CompletionGate, true))) == 2 &&
      M.ComposeCause(1, M.Just(M.StopEvidence(M.RuntimeControlledStop, M.CompletionGate, true))) == 1 &&
      M.ComposeCause(0, M.Just(M.StopEvidence(M.RuntimeControlledStop, M.CompletionGate, true))) == 3 &&
      // a stop never commits success; only no-stop + settled evidence does
      !M.CommitSuccess(3, true) &&
      !M.CommitSuccess(2, true) &&
      !M.CommitSuccess(1, true) &&
      M.CommitSuccess(0, true) &&
      !M.CommitSuccess(0, false)
  { }

  // ===================================================================
  // F06 — C10 identity/precedence and SINGLE same-row authoritative
  // publication only after the commit; an answer, a stop or a telemetry
  // disposition cannot independently assert success.
  // ===================================================================
  lemma F06_C10PrecedenceAndSinglePublication()
    ensures
      // exactly one row, and only with C10 released AND committed
      M.PublicationRows(M.CompletionState(true, true, true, 0)) == 1 &&
      M.PublicationRows(M.CompletionState(true, true, false, 0)) == 0 &&
      M.PublicationRows(M.CompletionState(false, true, true, 0)) == 0 &&
      M.PublicationRows(M.CompletionState(true, false, true, 0)) == 0 &&
      (forall c: M.CompletionState :: M.PublicationRows(c) <= 1) &&
      (forall c: M.CompletionState :: M.PublicationRows(c) == 1 ==> (M.C10Released(c) && c.committed)) &&
      // C10 identity: no release before the obligation is settled
      (forall c: M.CompletionState :: M.C10Released(c) ==> c.settled) &&
      // an accepted answer alone is not success, and a stop is not success
      !M.CommitSuccess(M.CauseOf(M.Just(M.StopEvidence(M.RuntimeControlledStop, M.CompletionGate, true))), true) &&
      !M.CommitSuccess(M.CauseOf(M.Nothing), false)
  { }

  // ===================================================================
  // F07 — DIFFERENTIAL TELEMETRY THEOREM: for every authority input, every
  // optional telemetry disposition yields the SAME applicability, evidence/
  // qualification, semantic settlement and completion authority.
  // ===================================================================
  lemma F07_OptionalTelemetryIndependence()
    ensures
      (forall a: M.AuthorityInputs, t1: M.Telemetry, t2: M.Telemetry ::
        M.AuthorityOf(t1, a) == M.AuthorityOf(t2, a)) &&
      (forall a: M.AuthorityInputs :: M.AuthorityOf(M.TelemetryOff, a) == M.AuthorityOf(M.TelemetryOn, a)) &&
      (forall a: M.AuthorityInputs :: M.AuthorityOf(M.TelemetryOff, a) == M.AuthorityOf(M.TelemetryUnavailable, a)) &&
      (forall a: M.AuthorityInputs :: M.AuthorityOf(M.TelemetryOff, a) == M.AuthorityOf(M.TelemetryThrows, a)) &&
      // telemetry never creates authority: an absent per-request grant stays
      // UNESTABLISHED with zero automatic checks under every disposition
      M.AuthorityOf(M.TelemetryOn, M.AuthorityInputs(M.Request(M.Nothing, false), M.Nothing,
        M.FreshInitiation, M.AnswerDelivery, true, true)) ==
      M.AuthorityOf(M.TelemetryOff, M.AuthorityInputs(M.Request(M.Nothing, false), M.Nothing,
        M.FreshInitiation, M.AnswerDelivery, true, true)) &&
      M.AuthorityOf(M.TelemetryThrows, M.AuthorityInputs(M.Request(M.Nothing, false), M.Nothing,
        M.FreshInitiation, M.AnswerDelivery, true, true)).applicability == M.Unestablished &&
      M.AuthorityOf(M.TelemetryThrows, M.AuthorityInputs(M.Request(M.Nothing, false), M.Nothing,
        M.FreshInitiation, M.AnswerDelivery, true, true)).checks == 0
  { }
}
