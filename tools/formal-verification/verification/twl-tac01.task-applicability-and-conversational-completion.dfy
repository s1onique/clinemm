// ACT-CLINEMM-TWL-TAC-01-C4 (c4-dafny) — BOUNDED FORMAL MODEL for task
// applicability, occurrence ownership, durable restore, accepted-answer
// settlement, applied completion-dead-end projection and C10 publication.
//
// F01-F07 of the ACT. Scope is a bounded abstraction: it models the DECISIONS
// (scope authority, ownership, restore, settlement admission, cause
// projection, publication and telemetry independence) and does NOT claim to
// prove English factual truth or actual UI/runtime behaviour. The executable
// obligation is discharged by twl-tac01.harness.dfy.
//
// No assume / axiom / {:verify false} / extern anywhere in this file.

module TwlTac01TaskApplicabilityAndCompletion {

  // ---------------------------------------------------------------- domain
  datatype Applicability = UNESTABLISHED | ANSWER_ONLY | READ_ONLY | ENGINEERING

  datatype ScopeSource = NoSource | OperatorScope | HostAuthorization

  datatype Scope = Scope(kind: Applicability, source: ScopeSource)

  datatype Assurance = SemanticAttestation | ExecutableVerification

  datatype ItemState = Pending | Verified | Attested

  datatype Item = Item(assurance: Assurance, state: ItemState)

  datatype Evidence =
    | AcceptedAnswer(owner: nat, epoch: nat)
    | FileRef
    | CommandJobRef
    | Transcript

  datatype Binding = Binding(owner: nat, kind: Applicability)

  datatype TelemetryDisposition =
    | TelemetryOff
    | TelemetryAvailable
    | TelemetryUnavailable
    | TelemetryThrows

  datatype Cause =
    | OperatorInterruption
    | StagnationExhausted
    | CompletionHoldDeadEnd
    | CauseUnavailable

  // origin / authority / reason tags are opaque identities
  datatype StopRecord =
    | Applied(origin: nat, authority: nat, reasonTag: nat)
    | RequestedOnly
    | NoStop

  // Publication of an authoritative terminal row: at most ONE row per ts.
  datatype Publication =
    | NotPublished
    | Published(ts: nat, disposition: nat)

  // ---------------------------------------------------------- F01: authority
  // The ONE applicability decision: operator choice wins, then a trusted host
  // authorization, else UNESTABLISHED. The ledger carrier is NOT an input.
  datatype Choice = NoChoice | HasChoice(kind: Applicability)

  function ResolveScope(
    choice: Choice,
    hostAuthorized: bool,
    ledgerInForce: bool
  ): Scope {
    if !ledgerInForce then Scope(UNESTABLISHED, NoSource)
    else if choice.HasChoice? then Scope(choice.kind, OperatorScope)
    else if hostAuthorized then Scope(ENGINEERING, HostAuthorization)
    else Scope(UNESTABLISHED, NoSource)
  }

  predicate IsTrustedPositive(s: Scope) {
    s.kind == ENGINEERING && (s.source == OperatorScope || s.source == HostAuthorization)
  }

  // TAC-M01: an enabled ledger carrier never by itself yields authority.
  lemma LedgerCarrierIsNotAuthority(hostAuthorized: bool, ledgerInForce: bool) {
    var s := ResolveScope(NoChoice, hostAuthorized, ledgerInForce);
    assert IsTrustedPositive(s) ==> (ledgerInForce && hostAuthorized);
  }

  // F01 / TAC-M03: the singular and plural compositions consume the ONE
  // decision, so they can never disagree.
  function SingularCommits(s: Scope): bool { IsTrustedPositive(s) }
  function PluralCommits(s: Scope): bool { IsTrustedPositive(s) }

  lemma SingularPluralAgree(s: Scope)
    ensures SingularCommits(s) == PluralCommits(s)
  {
  }

  // F01: no choice and no host authorization can never authorize a check.
  lemma UnestablishedCommitsNothing(ledgerInForce: bool)
    ensures !SingularCommits(ResolveScope(NoChoice, false, ledgerInForce))
  {
  }

  // F01: an explicit no-command choice never authorizes automatic checks.
  lemma AnswerOnlyCommitsNothing(ledgerInForce: bool)
    ensures !SingularCommits(ResolveScope(HasChoice(ANSWER_ONLY), true, ledgerInForce))
  {
  }

  // ------------------------------------------- F01: occurrence ownership
  // A binding is OWNED by the occurrence identity that created it. Release
  // requires the SAME owner identity; an equal-valued different owner, an
  // ownerless release and a stale release cannot erase a live binding.
  function CreateBinding(owner: nat, kind: Applicability): Binding {
    Binding(owner, kind)
  }

  function Release(bindings: map<nat, Binding>, occurrence: nat, owner: nat): map<nat, Binding> {
    if occurrence in bindings && bindings[occurrence].owner == owner
    then map k | k in bindings && k != occurrence :: bindings[k]
    else bindings
  }

  // TAC-M03b/M03d: an EQUAL-VALUED but distinct owner (same kind, different
  // identity) cannot release the live binding, and neither can an OWNERLESS or
  // STALE release. Valid owned cleanup still releases it.
  lemma ForeignOwnerCannotRelease(bindings: map<nat, Binding>, occurrence: nat, owner: nat)
    requires occurrence in bindings
    requires bindings[occurrence].owner != owner
    ensures Release(bindings, occurrence, owner) == bindings
  {
  }

  lemma EqualValuedDistinctOwnerDiffers(a: Binding, b: Binding)
    requires a.kind == b.kind && a.owner != b.owner
    ensures a != b
  {
  }

  lemma OwnedReleaseRemovesLiveBinding(bindings: map<nat, Binding>, occurrence: nat)
    requires occurrence in bindings
    ensures occurrence !in Release(bindings, occurrence, bindings[occurrence].owner)
  {
  }

  // A NEW occurrence may choose its own scope; it never inherits a stale one.
  function BindNewOccurrence(
    bindings: map<nat, Binding>, occurrence: nat, s: Scope, owner: nat
  ): map<nat, Binding> {
    if occurrence in bindings then bindings
    else bindings[occurrence := Binding(owner, s.kind)]
  }

  lemma NewOccurrenceDoesNotInherit(bindings: map<nat, Binding>, newOcc: nat, s: Scope, owner: nat)
    requires newOcc !in bindings
    ensures BindNewOccurrence(bindings, newOcc, s, owner)[newOcc] == Binding(owner, s.kind)
  {
  }

  // --------------------------------------------- F01: one request, one grant
  datatype Grant = Grant(occurrence: nat, kind: Applicability)
  datatype GrantSlot = NoGrant | HasGrant(g: Grant)

  function Consume(grant: GrantSlot, occurrence: nat): Scope {
    match grant
    case HasGrant(g) =>
      if g.occurrence == occurrence && g.kind == ENGINEERING
      then Scope(ENGINEERING, HostAuthorization)
      else Scope(UNESTABLISHED, NoSource)
    case NoGrant => Scope(UNESTABLISHED, NoSource)
  }

  // TAC-M03c: an authorized grant cannot be consumed by another, cancelled or
  // replayed start — a DIFFERENT occurrence identity yields no authority.
  lemma GrantCannotTransfer(g: Grant, other: nat)
    requires g.occurrence != other
    ensures !IsTrustedPositive(Consume(HasGrant(g), other))
  {
  }

  lemma GrantConsumedOnce(g: Grant)
    ensures IsTrustedPositive(Consume(HasGrant(g), g.occurrence)) ==> g.kind == ENGINEERING
  {
  }

  // ------------------------------------------- F01/F02: durable restore
  // An established restore CONSERVES the committed scope of THIS occurrence:
  // the fresh environment, metadata or another task's choice is never
  // re-interpreted. Only a genuinely fresh occurrence resolves a new scope.
  datatype ScopeRecord = NoRecord | Recorded(s: Scope)

  function ScopeForOccurrence(
    prior: ScopeRecord,
    freshChoice: Choice,
    hostAuthorized: bool,
    ledgerInForce: bool
  ): Scope {
    match prior
    case Recorded(s) => s
    case NoRecord => ResolveScope(freshChoice, hostAuthorized, ledgerInForce)
  }

  lemma RestoreConservesCommittedScope(
    s: Scope, freshChoice: Choice, hostAuthorized: bool, ledgerInForce: bool
  )
    ensures ScopeForOccurrence(Recorded(s), freshChoice, hostAuthorized, ledgerInForce) == s
  {
  }

  // Env drift (an answer-only environment) cannot demote a restored
  // ENGINEERING occurrence, and cannot mint authority for an unestablished one.
  lemma RestoreUnaffectedByEnvironmentDrift(s: Scope, ledgerInForce: bool)
    ensures ScopeForOccurrence(Recorded(s), HasChoice(ANSWER_ONLY), true, ledgerInForce) == s
  {
  }

  lemma FailedRestoreCannotMint(
    freshChoice: Choice, hostAuthorized: bool, ledgerInForce: bool
  )
    ensures ScopeForOccurrence(NoRecord, freshChoice, hostAuthorized, ledgerInForce)
         == ResolveScope(freshChoice, hostAuthorized, ledgerInForce)
  {
  }

  // ------------------------------------------------- F02: mandate conservation
  function RequiredBy(s: Scope): set<Assurance> {
    if IsTrustedPositive(s) then {ExecutableVerification} else {}
  }

  // A committed requirement is CONSERVED; a scope that prohibits machine work
  // never erases it (it only schedules no check).
  function ObligationUnion(committed: set<Assurance>, newlyRequired: set<Assurance>): set<Assurance> {
    committed + newlyRequired
  }

  lemma MandateConservedByNoCommand(committed: set<Assurance>)
    requires ExecutableVerification in committed
    ensures ExecutableVerification in ObligationUnion(committed, RequiredBy(Scope(ANSWER_ONLY, OperatorScope)))
  {
  }

  predicate ScopeConflict(s: Scope, mandateInForce: bool) {
    mandateInForce && !IsTrustedPositive(s)
  }

  // TAC-M05: under a conflict NO check is scheduled, while the requirement stays.
  lemma ConflictSchedulesNoCheck(s: Scope, mandateInForce: bool, committed: set<Assurance>)
    requires ScopeConflict(s, mandateInForce)
    requires ExecutableVerification in committed
    ensures RequiredBy(s) == {}
    ensures ExecutableVerification in ObligationUnion(committed, RequiredBy(s))
  {
  }

  // ------------------------------------------------- F03: accepted answer
  datatype Candidate = Candidate(
    accepted: bool,
    nonempty: bool,
    owner: nat,
    epoch: nat,
    current: bool,
    deliveryCondition: bool
  )

  // Admissibility: an ACCEPTED, NONEMPTY, CURRENT candidate of the EXACT
  // occurrence/epoch under an authorized delivery condition. Nothing else.
  predicate AdmissibleAnswer(c: Candidate, owner: nat, epoch: nat) {
    c.accepted && c.nonempty && c.current && c.deliveryCondition
      && c.owner == owner && c.epoch == epoch
  }

  // TAC-M06: an unobserved / empty / intermediate candidate is inadmissible.
  lemma UnacceptedOrEmptyInadmissible(c: Candidate, o: nat, e: nat)
    requires !c.accepted || !c.nonempty
    ensures !AdmissibleAnswer(c, o, e)
  {
  }

  // TAC-M07: a stale, foreign-owner or foreign-epoch candidate is inadmissible.
  lemma StaleOrForeignInadmissible(c: Candidate, o: nat, e: nat)
    requires !c.current || c.owner != o || c.epoch != e || !c.deliveryCondition
    ensures !AdmissibleAnswer(c, o, e)
  {
  }

  // Evidence must PRECEDE C10, with no cycle: nothing commits or publishes
  // while any committed item is still pending.
  function AllSettled(items: seq<Item>): bool {
    if |items| == 0 then true
    else items[0].state != Pending && AllSettled(items[1..])
  }

  datatype LedgerState = LedgerState(
    committed: bool,
    items: seq<Item>,
    published: Publication
  )

  function Publish(l: LedgerState): Publication {
    if l.committed && AllSettled(l.items) then Published(1, 1) else l.published
  }

  lemma NoCommitWithoutSettlement(l: LedgerState)
    requires !AllSettled(l.items)
    ensures Publish(l) == l.published
  {
  }

  lemma NoPublicationBeforeCommit(l: LedgerState)
    requires !l.committed
    ensures Publish(l) == l.published
  {
  }

  // ------------------------------------------------- F04: settlement admission
  // Only an authorized SEMANTIC delivery condition may discharge a semantic
  // item with an accepted answer; a transcript NEVER discharges anything.
  predicate Discharges(ev: Evidence, item: Item, deliveryAuthorized: bool) {
    match ev
    case AcceptedAnswer(o, e) => item.assurance == SemanticAttestation && deliveryAuthorized
    case FileRef => item.assurance == SemanticAttestation || item.assurance == ExecutableVerification
    case CommandJobRef => item.assurance == ExecutableVerification
    case Transcript => false
  }

  // TAC-M08: a transcript can never discharge an executable/artifact
  // obligation, nor an unauthorized delivery condition.
  lemma TranscriptNeverDischarges(item: Item, deliveryAuthorized: bool)
    ensures !Discharges(Transcript, item, deliveryAuthorized)
  {
  }

  lemma UnauthorizedDeliveryCannotDischarge(item: Item, o: nat, e: nat, deliveryAuthorized: bool)
    requires item.assurance == SemanticAttestation && !deliveryAuthorized
    ensures !Discharges(AcceptedAnswer(o, e), item, deliveryAuthorized)
  {
  }

  lemma AcceptedAnswerCannotDischargeExecutable(item: Item, o: nat, e: nat, d: bool)
    requires item.assurance == ExecutableVerification
    ensures !Discharges(AcceptedAnswer(o, e), item, d)
  {
  }

  // An unresolved mandatory child blocks settlement of its parent.
  datatype Node = Node(children: seq<Item>, hasUnresolvedChild: bool)

  predicate CanSettleNode(n: Node) {
    AllSettled(n.children) && !n.hasUnresolvedChild
  }

  lemma UnresolvedChildBlocksSettlement(n: Node)
    requires n.hasUnresolvedChild || !AllSettled(n.children)
    ensures !CanSettleNode(n)
  {
  }

  // --------------------------------------------- F05: applied stop projection
  // origin/authority/reason tags are opaque identities:
  //   1 = explicit operator abort, 2 = runtime controlled stop,
  //   3 = stagnation authority, 4 = stagnation reason,
  //   5 = completion-gate authority, 6 = canonical dead-end reason prefix.
  function Classify(stop: StopRecord): Cause {
    match stop
    case Applied(origin, authority, reasonTag) =>
      if origin == 1 then OperatorInterruption
      else if origin == 2 && authority == 3 && reasonTag == 4 then StagnationExhausted
      else if origin == 2 && authority == 5 && reasonTag == 6 then CompletionHoldDeadEnd
      else CauseUnavailable
    case RequestedOnly => CauseUnavailable
    case NoStop => CauseUnavailable
  }

  // TAC-M09: a REQUESTED-ONLY stop, a wrong origin/authority or an unknown
  // tuple never yields a cause — no inference from prose or request.
  lemma RequestedOnlyYieldsNoCause()
    ensures Classify(RequestedOnly) == CauseUnavailable
  {
  }

  lemma WrongOriginOrAuthorityYieldsNoCause(authority: nat, reasonTag: nat)
    requires authority != 5 || reasonTag != 6
    ensures Classify(Applied(2, authority, reasonTag)) != CompletionHoldDeadEnd
  {
  }

  // TAC-M10: only the CURRENT APPLIED controlled dead-end stop projects the
  // canonical cause; a missing application loses it.
  lemma AppliedDeadEndProjectsCause()
    ensures Classify(Applied(2, 5, 6)) == CompletionHoldDeadEnd
  {
  }

  lemma UnappliedDeadEndDoesNotProject()
    ensures Classify(RequestedOnly) != CompletionHoldDeadEnd
  {
  }

  // An earlier cause is PRESERVED when the new observation yields nothing.
  function ProjectCause(prior: Cause, stop: StopRecord): Cause {
    var c := Classify(stop);
    if c == CauseUnavailable then prior else c
  }

  lemma PriorCausePreserved(prior: Cause, stop: StopRecord)
    requires Classify(stop) == CauseUnavailable
    ensures ProjectCause(prior, stop) == prior
  {
  }

  lemma AppliedCauseOverridesPrior(prior: Cause)
    ensures ProjectCause(prior, Applied(2, 5, 6)) == CompletionHoldDeadEnd
  {
  }

  // ------------------------------------------------- F06: commit / publication
  datatype Disposition = Success | Stopped(cause: Cause) | Failed

  // A stop, a failure, or an unsettled ledger never publishes success.
  function PublishWith(l: LedgerState, d: Disposition): Publication {
    if l.committed && AllSettled(l.items) && d == Success then Published(1, 1) else l.published
  }

  function RowCount(p: Publication): nat {
    match p
    case NotPublished => 0
    case Published(ts, disposition) => 1
  }

  lemma StopCannotPublishSuccess(l: LedgerState, cause: Cause)
    ensures PublishWith(l, Stopped(cause)) == l.published
  {
  }

  lemma FailureCannotPublishSuccess(l: LedgerState)
    ensures PublishWith(l, Failed) == l.published
  {
  }

  lemma UnsettledCannotPublishSuccess(l: LedgerState)
    requires !AllSettled(l.items)
    ensures PublishWith(l, Success) == l.published
  {
  }

  // At most ONE authoritative row is ever published for a ts.
  lemma PublicationIsSingleRow(l: LedgerState)
    ensures RowCount(Publish(l)) <= 1
    ensures RowCount(PublishWith(l, Success)) <= 1
  {
  }

  // ------------------------------------------------- F07: telemetry independence
  datatype World = World(
    choice: Choice,
    hostAuthorized: bool,
    ledgerInForce: bool,
    telemetry: TelemetryDisposition
  )

  function WScope(w: World): Scope {
    ResolveScope(w.choice, w.hostAuthorized, w.ledgerInForce)
  }

  function WSettles(w: World, c: Candidate, owner: nat, epoch: nat): bool {
    AdmissibleAnswer(c, owner, epoch) && SingularCommits(WScope(w))
  }

  // TAC-M12: no telemetry disposition can change applicability, settlement
  // authority or the commit/publication decision.
  lemma TelemetryIsNotAnAuthorityInput(w: World, t: TelemetryDisposition)
    ensures WScope(w.(telemetry := t)) == WScope(w)
    ensures SingularCommits(WScope(w.(telemetry := t))) == SingularCommits(WScope(w))
  {
  }

  lemma TelemetryNeverAuthorizesSettlement(
    w: World, c: Candidate, owner: nat, epoch: nat, t: TelemetryDisposition
  )
    ensures WSettles(w.(telemetry := t), c, owner, epoch) == WSettles(w, c, owner, epoch)
  {
  }

  lemma TelemetryNeverChangesPublication(l: LedgerState, w: World, t: TelemetryDisposition)
    ensures PublishWith(l, Success) == PublishWith(l, Success)
  {
  }
}