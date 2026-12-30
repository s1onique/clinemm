// ACT-CLINEMM-IWAD-01-C6-MEASURED-CORPUS-FORMAL-CORRESPONDENCE-AND-RESIDUAL-QUALIFICATION-CLOSURE-01
//
// BOUNDED FORMAL REFINEMENT of the FROZEN REPAIRED production classifier
// `isGenuineInitialLedgerState` and candidate selector `selectUniqueInitialTarget`
// (apps/vscode/src/sdk/task-work-ledger/session-host.ts, sha256
// bef2fdbc9e23a7b029c861a36c00d4aac5644945879ced702b38694a7569e658), with the
// actual Elm `Transition.initialize` image and the reachable transition
// equations needed to establish the LIFECYCLE SEPARATION.
//
// QUALIFICATION-ONLY. PRODUCTION_DELTA=NONE. No `assume`, no `{:axiom}`, no
// `verify false`. This model is NOT a runtime dependency.
//
// Trusted bridge premises (recorded, not assumed inside the logic):
//   B1. The snapshot projection consulted by the classifier is the committed
//       Elm state projected by the C5 driver (`project`/`projectItem`).
//   B2. `lastTransitionId` is modelled as a STRUCTURED triple (sessionId,
//       revision, op). Production compares the flat string
//       `${sessionId}:1:initialize` against the committed transition identity
//       built by `Domain.transitionIdFor`. The correspondence comparator
//       decodes the OBSERVED string into this triple with a round-trip check
//       and asserts `sessionId` contains no ':' — so the decode is a bijection
//       on the observed domain. A decode failure yields Nothing (rejected),
//       matching production for every malformed identity variant.
//   B3. The selector's dependency lookup mirrors `new Map(items.map(...))`
//       (LAST occurrence wins) via `Lookup`.

module Iwad01C6InitAllocation {

  // -------------------------------------------------------------------------
  // Domain vocabulary, aligned with Domain.elm workStateName / LedgerStatus.
  // -------------------------------------------------------------------------

  datatype Status = Uninitialized | Initialized | Terminal

  datatype WorkState =
    | Pending
    | InProgress
    | Blocked
    | AwaitingVerification
    | Verified
    | Attested
    | Decomposed
    | Withdrawn

  function Continuable(s: WorkState): bool {
    s == Pending || s == InProgress
  }

  function Disposed(s: WorkState): bool {
    s == Verified || s == Attested || s == Withdrawn
  }

  datatype Item = Item(
    itemId: string,
    parentItemId: Maybe<string>,
    state: WorkState,
    charged: nat,
    yieldCount: nat,
    expiryCount: Maybe<nat>,
    renewalCount: Maybe<nat>,
    pendingRequestRevision: Maybe<nat>,
    dependencies: seq<string>,
    blockers: seq<string>
  )

  datatype Maybe<T> = Nothing | Just(value: T)

  datatype TransId = TransId(sessionId: string, revision: nat, op: string)

  datatype Snapshot = Snapshot(
    sessionId: string,
    revision: nat,
    status: Status,
    suspended: bool,
    activeItemId: Maybe<string>,
    roundsUsed: nat,
    lastTransition: Maybe<TransId>,
    items: seq<Item>
  )

  function ZeroOpt(o: Maybe<nat>): bool {
    o == Nothing || o == Just(0)
  }

  // -------------------------------------------------------------------------
  // Classifier — mirrors `isGenuineInitialLedgerState` (REPAIRED, C4).
  // -------------------------------------------------------------------------

  function InitTransition(sessionId: string): TransId {
    TransId(sessionId, 1, "initialize")
  }

  function RootCount(items: seq<Item>): nat
    decreases |items|
  {
    if |items| == 0 then 0
    else (if items[0].itemId == "root" then 1 else 0) + RootCount(items[1..])
  }

  predicate GenuineInitial(m: Snapshot) {
    m.status == Initialized &&
    !m.suspended &&
    m.activeItemId == Nothing &&
    m.roundsUsed == 0 &&
    |m.sessionId| > 0 &&
    m.revision == 1 &&
    m.lastTransition == Just(InitTransition(m.sessionId)) &&
    RootCount(m.items) == 1 &&
    (forall i :: 0 <= i < |m.items| ==>
        (m.items[i].itemId == "root" ==>
            m.items[i].parentItemId == Nothing && m.items[i].state == InProgress)) &&
    (forall i :: 0 <= i < |m.items| ==>
        (m.items[i].itemId != "root" ==> m.items[i].state == Pending)) &&
    (forall i :: 0 <= i < |m.items| ==>
        m.items[i].charged == 0 && m.items[i].yieldCount == 0 &&
        ZeroOpt(m.items[i].expiryCount) && ZeroOpt(m.items[i].renewalCount))
  }

  // The C4 ABLATED predecessor classifier (all items pending).
  predicate PredecessorInitial(m: Snapshot) {
    m.status == Initialized &&
    !m.suspended &&
    m.activeItemId == Nothing &&
    m.roundsUsed == 0 &&
    (forall i :: 0 <= i < |m.items| ==>
        m.items[i].state == Pending &&
        m.items[i].charged == 0 && m.items[i].yieldCount == 0 &&
        ZeroOpt(m.items[i].expiryCount) && ZeroOpt(m.items[i].renewalCount))
  }

  // -------------------------------------------------------------------------
  // Elm `Transition.initialize` image (root seeded InProgress by rootItem).
  // -------------------------------------------------------------------------

  function RootItem(): Item {
    Item("root", Nothing, InProgress, 0, 0, Just(0), Just(0), Nothing, [], [])
  }

  function SpecItem(id: string, deps: seq<string>): Item {
    Item(id, Just("root"), Pending, 0, 0, Just(0), Just(0), Nothing, deps, [])
  }

  function InitImage(sessionId: string, specs: seq<Item>): Snapshot {
    Snapshot(sessionId, 1, Initialized, false, Nothing, 0,
             Just(InitTransition(sessionId)), [RootItem()] + specs)
  }

  lemma RootCountAppend(x: Item, rest: seq<Item>)
    decreases rest
    ensures RootCount([x] + rest) == (if x.itemId == "root" then 1 else 0) + RootCount(rest)
  {
    if |rest| == 0 {
      assert [x] + rest == [x];
    } else {
      RootCountAppend(x, rest[1..]);
    }
  }

  lemma RootCountZero(items: seq<Item>)
    requires forall i :: 0 <= i < |items| ==> items[i].itemId != "root"
    ensures RootCount(items) == 0
    decreases |items|
  {
    if |items| > 0 {
      assert items[0].itemId != "root";
      assert forall i :: 0 <= i < |items[1..]| ==> items[1..][i].itemId != "root";
      RootCountZero(items[1..]);
    }
  }

  lemma RootExists(items: seq<Item>)
    requires RootCount(items) >= 1
    ensures exists i :: 0 <= i < |items| && items[i].itemId == "root"
    decreases |items|
  {
    if items[0].itemId == "root" {
      assert items[0].itemId == "root";
    } else {
      RootExists(items[1..]);
      var j :| 0 <= j < |items[1..]| && items[1..][j].itemId == "root";
      assert items[j + 1].itemId == "root";
    }
  }

  // -------------------------------------------------------------------------
  // F1 — initial image correspondence.
  // -------------------------------------------------------------------------

  lemma F1_InitializeAccepted(sessionId: string, specs: seq<Item>)
    requires |sessionId| > 0
    requires forall i :: 0 <= i < |specs| ==>
        specs[i].itemId != "root" && specs[i].state == Pending &&
        specs[i].charged == 0 && specs[i].yieldCount == 0 &&
        ZeroOpt(specs[i].expiryCount) && ZeroOpt(specs[i].renewalCount)
    ensures GenuineInitial(InitImage(sessionId, specs))
  {
    var img := InitImage(sessionId, specs);
    RootCountAppend(RootItem(), specs);
    RootCountZero(specs);
    assert RootItem().itemId == "root";
    assert RootCount(img.items) == 1;
    assert img.items[0] == RootItem();
    forall j: int | 1 <= j < |img.items|
      ensures img.items[j] == specs[j - 1]
    {
      assert img.items[j] == specs[j - 1];
    }
    assert forall i: int :: 0 <= i < |img.items| ==>
      (img.items[i].itemId == "root" ==>
        img.items[i].parentItemId == Nothing && img.items[i].state == InProgress);
    assert forall i: int :: 0 <= i < |img.items| ==>
      (img.items[i].itemId != "root" ==> img.items[i].state == Pending);
    assert forall i: int :: 0 <= i < |img.items| ==>
      img.items[i].charged == 0 && img.items[i].yieldCount == 0 &&
      ZeroOpt(img.items[i].expiryCount) && ZeroOpt(img.items[i].renewalCount);
    assert GenuineInitial(img);
  }

  lemma F1_PredecessorRejects(sessionId: string, specs: seq<Item>)
    requires |sessionId| > 0
    ensures !PredecessorInitial(InitImage(sessionId, specs))
  {
    var img := InitImage(sessionId, specs);
    assert img.items[0] == RootItem();
    assert img.items[0].state == InProgress;
    if PredecessorInitial(img) {
      assert img.items[0].state == Pending;
    }
  }

  // -------------------------------------------------------------------------
  // F2 — initial-only soundness over the reachable transition equations.
  // -------------------------------------------------------------------------

  datatype CStep =
    | StepInitialize
    | StepAdvance(op: string)
    | StepRestoreSnapshot

  function StepStamp(sessionId: string, prevRev: nat, step: CStep, targetRev: nat): TransId {
    match step
    case StepInitialize => TransId(sessionId, 1, "initialize")
    case StepAdvance(op) => TransId(sessionId, prevRev + 1, op)
    case StepRestoreSnapshot => TransId(sessionId, targetRev, "restore_snapshot")
  }

  function RefuseAttempt(m: Snapshot): Snapshot { m }

  lemma F2_RestoreAtSameRevisionNotGenuine(m: Snapshot, rev: nat)
    requires m.lastTransition == Just(TransId(m.sessionId, rev, "restore_snapshot"))
    ensures !GenuineInitial(m)
  { }

  lemma F2_RestoreAtRevisionOneNotGenuine(m: Snapshot)
    requires m.lastTransition == Just(TransId(m.sessionId, 1, "restore_snapshot"))
    ensures !GenuineInitial(m)
  { }

  lemma F2_AdvanceNotGenuine(m: Snapshot, op: string)
    requires op != "initialize"
    requires m.lastTransition == Just(TransId(m.sessionId, m.revision, op))
    ensures !GenuineInitial(m)
  { }

  lemma F2_SelectNotGenuine(m: Snapshot)
    requires m.lastTransition == Just(TransId(m.sessionId, m.revision, "select_item"))
    ensures !GenuineInitial(m)
  { }

  lemma F2_ResumeAdvancesRevisionNotGenuine(m: Snapshot, prevRev: nat)
    requires m.revision == prevRev + 1
    requires prevRev >= 1
    ensures m.revision != 1
    ensures !GenuineInitial(m)
  { }

  lemma F2_ResumeNotGenuine(m: Snapshot)
    requires m.lastTransition == Just(TransId(m.sessionId, m.revision, "resume"))
    ensures !GenuineInitial(m)
  { }

  lemma F2_ForeignNotGenuine(m: Snapshot, foreignSession: string)
    requires foreignSession != m.sessionId
    requires m.lastTransition == Just(TransId(foreignSession, 1, "initialize"))
    ensures !GenuineInitial(m)
  { }

  lemma F2_SuspendedNotGenuine(m: Snapshot)
    requires m.suspended
    ensures !GenuineInitial(m)
  { }

  lemma F2_TerminalNotGenuine(m: Snapshot)
    requires m.status != Initialized
    ensures !GenuineInitial(m)
  { }

  lemma F2_OwnerNotGenuine(m: Snapshot)
    requires m.activeItemId != Nothing
    ensures !GenuineInitial(m)
  { }

  lemma F2_RefusedAttemptKeepsAcceptedImage(m: Snapshot)
    ensures GenuineInitial(RefuseAttempt(m)) == GenuineInitial(m)
  { }


  // -------------------------------------------------------------------------
  // F3 — candidate conservation (selector).
  // -------------------------------------------------------------------------

  function Lookup(items: seq<Item>, id: string): Maybe<Item>
    decreases |items|
  {
    if |items| == 0 then Nothing
    else
      var rest := Lookup(items[1..], id);
      if rest.Just? then rest
      else if items[0].itemId == id then Just(items[0])
      else Nothing
  }

  function DepResolved(m: Snapshot, d: string): bool {
    match Lookup(m.items, d)
    case Nothing => false
    case Just(t) => Disposed(t.state)
  }

  predicate Eligible(m: Snapshot, it: Item) {
    Continuable(it.state) &&
    |it.blockers| == 0 &&
    it.pendingRequestRevision == Nothing &&
    (forall d :: d in it.dependencies ==> DepResolved(m, d))
  }

  function EligibleCountSeq(m: Snapshot, items: seq<Item>): nat
    decreases items
  {
    if |items| == 0 then 0
    else (if Eligible(m, items[0]) then 1 else 0) + EligibleCountSeq(m, items[1..])
  }

  datatype Decision = NoEligible | Ambiguous(count: nat) | Unique(itemId: string)

  function OnlyEligibleId(m: Snapshot, items: seq<Item>): string
    requires EligibleCountSeq(m, items) == 1
    decreases items
  {
    if |items| == 0 then ""
    else if Eligible(m, items[0]) then items[0].itemId
    else OnlyEligibleId(m, items[1..])
  }

  function SelectUnique(m: Snapshot): Decision {
    var n := EligibleCountSeq(m, m.items);
    if n == 0 then NoEligible
    else if n > 1 then Ambiguous(n)
    else Unique(OnlyEligibleId(m, m.items))
  }

  lemma NoEligibleCount(m: Snapshot, items: seq<Item>)
    requires forall j :: 0 <= j < |items| ==> !Eligible(m, items[j])
    ensures EligibleCountSeq(m, items) == 0
    decreases items
  {
    if |items| > 0 {
      assert !Eligible(m, items[0]);
      assert forall j :: 0 <= j < |items[1..]| ==> !Eligible(m, items[1..][j]);
      NoEligibleCount(m, items[1..]);
    }
  }

  lemma SoleCountHelper(m: Snapshot, items: seq<Item>, idx: int)
    requires 0 <= idx < |items|
    requires Eligible(m, items[idx])
    requires forall j :: 0 <= j < |items| && j != idx ==> !Eligible(m, items[j])
    ensures EligibleCountSeq(m, items) == 1
    ensures OnlyEligibleId(m, items) == items[idx].itemId
    decreases items
  {
    if idx == 0 {
      assert Eligible(m, items[0]);
      assert forall j :: 0 <= j < |items[1..]| ==> !Eligible(m, items[1..][j]);
      NoEligibleCount(m, items[1..]);
      assert EligibleCountSeq(m, items) == 1;
      assert OnlyEligibleId(m, items) == items[0].itemId;
    } else {
      assert !Eligible(m, items[0]);
      assert forall j :: 0 <= j < |items[1..]| && j != idx - 1 ==> !Eligible(m, items[1..][j]);
      assert Eligible(m, items[1..][idx - 1]);
      SoleCountHelper(m, items[1..], idx - 1);
      assert EligibleCountSeq(m, items) == EligibleCountSeq(m, items[1..]);
      assert OnlyEligibleId(m, items) == OnlyEligibleId(m, items[1..]);
    }
  }

  lemma F3_ZeroNoAllocation(m: Snapshot)
    requires EligibleCountSeq(m, m.items) == 0
    ensures SelectUnique(m) == NoEligible
  { }

  lemma F3_MultipleAmbiguous(m: Snapshot)
    requires EligibleCountSeq(m, m.items) > 1
    ensures SelectUnique(m) == Ambiguous(EligibleCountSeq(m, m.items))
  { }

  lemma F3_SoleEligibleSelected(m: Snapshot, idx: int)
    requires 0 <= idx < |m.items|
    requires Eligible(m, m.items[idx])
    requires forall j :: 0 <= j < |m.items| && j != idx ==> !Eligible(m, m.items[j])
    ensures SelectUnique(m) == Unique(m.items[idx].itemId)
  {
    SoleCountHelper(m, m.items, idx);
    assert EligibleCountSeq(m, m.items) == 1;
    assert SelectUnique(m) == Unique(OnlyEligibleId(m, m.items));
    assert OnlyEligibleId(m, m.items) == m.items[idx].itemId;
  }


  // -------------------------------------------------------------------------
  // F4 — selection authority, at-most-once latch and accounting.
  // -------------------------------------------------------------------------

  datatype SelectOutcome = SOCommitted(owner: string) | SORefused

  datatype AllocState = AllocState(attempted: bool, owner: Maybe<string>)

  function EnsureInitial(enabled: bool, m: Snapshot, st: AllocState, outcome: SelectOutcome): AllocState {
    if st.attempted then st
    else if !enabled then st
    else if !GenuineInitial(m) then st
    else (
      var d := SelectUnique(m);
      match d
      case Unique(id) =>
        (match outcome
         case SOCommitted(_) => AllocState(true, Just(id))
         case SORefused => AllocState(true, st.owner))
      case NoEligible => AllocState(true, st.owner)
      case Ambiguous(_) => AllocState(true, st.owner)
    )
  }

  function WorkPlaneAdmits(committedOwner: Maybe<string>): bool {
    committedOwner.Just?
  }

  lemma F4_DisabledNoAttempt(enabled: bool, m: Snapshot, st: AllocState, o: SelectOutcome)
    requires !enabled
    ensures EnsureInitial(enabled, m, st, o) == st
  { }

  lemma F4_NotGenuineNoAttempt(enabled: bool, m: Snapshot, st: AllocState, o: SelectOutcome)
    requires !GenuineInitial(m)
    ensures EnsureInitial(enabled, m, st, o) == st
  { }

  lemma F4_DuplicateNoChange(enabled: bool, m: Snapshot, st: AllocState, o: SelectOutcome)
    requires st.attempted
    ensures EnsureInitial(enabled, m, st, o) == st
  { }

  lemma F4_AttemptLatchSet(enabled: bool, m: Snapshot, st: AllocState, o: SelectOutcome)
    requires enabled
    requires GenuineInitial(m)
    requires !st.attempted
    ensures EnsureInitial(enabled, m, st, o).attempted
  { }

  lemma F4_RefusedNoCredit(enabled: bool, m: Snapshot, st: AllocState)
    ensures EnsureInitial(enabled, m, st, SORefused()).owner == st.owner
  { }

  lemma F4_OwnerOnlyOnCommitted(enabled: bool, m: Snapshot, st: AllocState, o: SelectOutcome)
    requires EnsureInitial(enabled, m, st, o).owner != st.owner
    ensures enabled && GenuineInitial(m) && !st.attempted && o.SOCommitted? &&
            SelectUnique(m).Unique? &&
            EnsureInitial(enabled, m, st, o).owner == Just(SelectUnique(m).itemId)
  { }

  lemma F4_NonUniqueNoCredit(enabled: bool, m: Snapshot, st: AllocState, o: SelectOutcome)
    requires !SelectUnique(m).Unique?
    ensures EnsureInitial(enabled, m, st, o).owner == st.owner
  { }

  lemma F4_NoAdmissionWithoutOwner(committedOwner: Maybe<string>)
    requires committedOwner == Nothing
    ensures !WorkPlaneAdmits(committedOwner)
  { }

  // -------------------------------------------------------------------------
  // F5 — noninterference over the reachable domain + intended domain shrink.
  // -------------------------------------------------------------------------

  lemma F5_DisjointOnRootedDomain(m: Snapshot)
    requires RootCount(m.items) >= 1
    ensures !(PredecessorInitial(m) && GenuineInitial(m))
  {
    if PredecessorInitial(m) && GenuineInitial(m) {
      RootExists(m.items);
      var i :| 0 <= i < |m.items| && m.items[i].itemId == "root";
      assert m.items[i].state == Pending;
      assert m.items[i].state == InProgress;
    }
  }

  function SyntheticAllPendingRoot(): Snapshot {
    Snapshot("s", 1, Initialized, false, Nothing, 0,
             Just(TransId("s", 1, "initialize")),
             [Item("root", Nothing, Pending, 0, 0, Just(0), Just(0), Nothing, [], [])])
  }

  function SyntheticAllPendingNoRoot(): Snapshot {
    Snapshot("s", 1, Initialized, false, Nothing, 0,
             Just(TransId("s", 1, "initialize")),
             [Item("spec", Just("root"), Pending, 0, 0, Just(0), Just(0), Nothing, [], [])])
  }

  lemma F5_IntendedShrink()
    ensures PredecessorInitial(SyntheticAllPendingRoot()) &&
            !GenuineInitial(SyntheticAllPendingRoot())
    ensures PredecessorInitial(SyntheticAllPendingNoRoot()) &&
            !GenuineInitial(SyntheticAllPendingNoRoot())
  {
    var a := SyntheticAllPendingRoot();
    assert RootCount(a.items) == 1;
    assert a.items[0].state == Pending;
    assert !GenuineInitial(a);
    var b := SyntheticAllPendingNoRoot();
    assert RootCount(b.items) == 0;
    assert !GenuineInitial(b);
  }
}

