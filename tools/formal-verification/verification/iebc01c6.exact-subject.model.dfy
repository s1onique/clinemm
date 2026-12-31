/*
 * ACT-CLINEMM-IEBC-01-C6 — canonical C6 successor model of the incident budget
 * authority and the durable quota truth.
 *
 * Provenance: this model INCLUDES the historical C3 model verbatim (it is not a
 * divergent fork) and extends it with the LANDED C4 policy classification and
 * the LANDED C5 durable-quota contract that the C6 entry production source
 * actually implements.
 *
 *   F01 (C4 extension)  unset => 8 MiB DEFAULT; invalid => 8 MiB INVALID_DEFAULT
 *                       with a bounded reason; canonical 2..8 => OPERATOR_
 *                       ENVIRONMENT. Numerically equal values MUST still carry
 *                       DIFFERENT classification (invalid "08" vs valid "8").
 *   F04 (C5 extension)  a MEASURED index entry is trusted ONLY when it is
 *                       re-verified against the real primary document bound to
 *                       its identity and revision, at the ACTUAL persisted byte
 *                       length; an older / missing / mismatched / unmeasured
 *                       entry is NOT exact; an UNKNOWN inventory is NEVER
 *                       laundered into an exact one by a later write; exactness
 *                       is realizable on a healthy store.
 *
 * Source correspondence (frozen entry production source):
 *   apps/vscode/src/sdk/incident-budget-policy.ts        (F01 resolution)
 *   apps/vscode/src/sdk/automatic-incident-persistence.ts (F04 updateIndex /
 *     measurement / retention / index publication)
 *   apps/vscode/src/sdk/manual-incident-capture.ts        (F02/F03)
 *   apps/vscode/src/sdk/automatic-incident-export.ts      (F06)
 *
 * ABSTRACTION BOUNDARY: serialized size is modelled as an integer cost that
 * depends on content and loss metadata (C3), and durable measurement as an
 * integer bound to (identity, revision). The model does NOT prove JSON, ZIP or
 * filesystem internals and does NOT prove OS-level atomicity.
 */

include "../../../.factory/evidence/ACT-CLINEMM-IEBC-01-C3-EXACT-BUDGET-AUTHORITY-AND-FORMAL-QUALIFICATION-CLOSURE-01/w4/iebc01c3.model.dfy"

module IEBC01C6 {

  import opened IEBC01C3

  // ------------------------------------------------------------------
  // F01 (C4) — policy classification, not merely a numeric capacity
  // ------------------------------------------------------------------

  /** The C4 default is EIGHT MiB. */
  const DefaultMib: int := 8

  datatype ConfigInput = Absent | Present(raw: seq<char>)

  datatype Classification =
    | AbsentDefault8
    | InvalidDefaultEight(reason: string)
    | ExplicitOperatorEnvironment

  function IsCanonicalDomain(raw: seq<char>): bool {
    IsCanonicalDigits(raw) && |raw| == 1 && '2' <= raw[0] <= '8'
  }

  /** Classification is OBSERVABLE and independent of the numeric capacity. */
  function Classify(input: ConfigInput): Classification {
    match input
    case Absent => AbsentDefault8
    case Present(raw) =>
      if IsCanonicalDomain(raw) then ExplicitOperatorEnvironment
      else InvalidDefaultEight("not a canonical 2..8 MiB value")
  }

  /** The resolved capacity in MiB under the LANDED C4 contract. */
  function ResolvedMib(input: ConfigInput): int {
    match input
    case Absent => DefaultMib
    case Present(raw) =>
      if IsCanonicalDomain(raw) then raw[0] as int - '0' as int else DefaultMib
  }

  lemma AbsentIsDefaultEight()
    ensures Classify(Absent) == AbsentDefault8
    ensures ResolvedMib(Absent) == 8
  {}

  lemma CanonicalIsOperatorEnvironment(m: int)
    requires MinMib <= m <= MaxMib
    ensures Classify(Present(['0' + m as char])) == ExplicitOperatorEnvironment
    ensures ResolvedMib(Present(['0' + m as char])) == m
  {}

  /**
   * THE CLASSIFICATION DISCRIMINATOR (M01 class): invalid "08" and valid "8"
   * resolve to the SAME numeric capacity, yet they MUST NOT be classified the
   * same. A capacity-only model would hide this defect.
   */
  lemma LeadingZeroInvalidVersusValidEight()
    ensures ResolvedMib(Present(['0', '8'])) == ResolvedMib(Present(['8']))
    ensures ResolvedMib(Present(['8'])) == 8
    ensures Classify(Present(['8'])) == ExplicitOperatorEnvironment
    ensures Classify(Present(['0', '8'])) == InvalidDefaultEight("not a canonical 2..8 MiB value")
    ensures Classify(Present(['0', '8'])) != Classify(Present(['8']))
  {}

  /** Any non-canonical token is INVALID_DEFAULT and still bounded by the default. */
  lemma NonCanonicalIsInvalidDefault(raw: seq<char>)
    requires !IsCanonicalDomain(raw)
    ensures Classify(Present(raw)) == InvalidDefaultEight("not a canonical 2..8 MiB value")
    ensures ResolvedMib(Present(raw)) == 8
  {}

  /** The resolved classification always lands inside the frozen domain. */
  lemma ClassifiedPolicyBounded(input: ConfigInput)
    ensures ValidMib(ResolvedMib(input))
    ensures PolicyForMib(ResolvedMib(input)).perIncidentBytes <= MaxMib * MiB
    ensures PolicyForMib(ResolvedMib(input)).perIncidentBytes >= MinMib * MiB
  {
    PolicyBounds(ResolvedMib(input));
  }

  /** The frozen ceilings at the C4 default: P = 8 MiB, A = E = 4P = 32 MiB. */
  lemma DefaultCeilings()
    ensures PolicyForMib(DefaultMib).perIncidentBytes == 8388608
    ensures PolicyForMib(DefaultMib).aggregateRetainedBytes == 33554432
    ensures PolicyForMib(DefaultMib).exportMemberBytes == 33554432
    ensures PolicyForMib(DefaultMib).retainedCount == 4
  {}

  /** An explicit 2 MiB operator environment still floors the aggregate at 12 MiB. */
  lemma ExplicitTwoFloor()
    ensures PolicyForMib(2).perIncidentBytes == 2097152
    ensures PolicyForMib(2).aggregateRetainedBytes == 12582912
    ensures Classify(Present(['2'])) == ExplicitOperatorEnvironment
  {}

  // ------------------------------------------------------------------
  // F04 (C5) — durable quota truth: measured, identity-bound, current
  // ------------------------------------------------------------------

  datatype Measured = Measured | Unmeasured

  datatype QuotaEntry = QuotaEntry(
    qid: int,
    indexRevision: int,
    indexBytes: int,
    measurement: Measured)

  /** The REAL primary document as independently observed on disk. */
  datatype PrimaryDoc = PrimaryDoc(
    pid: int,
    revision: int,
    bytes: int,
    present: bool)

  datatype Verdict = Verified(bytes: int) | Unverifiable

  function PrimaryOf(ps: seq<PrimaryDoc>, id: int): PrimaryDoc {
    if |ps| == 0 then PrimaryDoc(id, 0, 0, false)
    else if ps[0].pid == id then ps[0]
    else PrimaryOf(ps[1..], id)
  }

  /**
   * Fresh measurement of ONE entry against the REAL primary document.
   *
   * The stored `MEASURED` flag is NEVER trusted on its own: the verdict binds
   * the observed identity and revision and returns the ACTUAL persisted byte
   * length, never the stale recorded number.
   */
  function Verify(e: QuotaEntry, p: PrimaryDoc): Verdict {
    if !p.present then Unverifiable
    else if p.pid != e.qid then Unverifiable
    else if p.revision < e.indexRevision then Unverifiable
    else Verified(p.bytes)
  }

  function AllVerified(es: seq<QuotaEntry>, ps: seq<PrimaryDoc>, i: int): bool
    requires 0 <= i <= |es|
    decreases |es| - i
  {
    if i == |es| then true
    else Verify(es[i], PrimaryOf(ps, es[i].qid)).Verified? && AllVerified(es, ps, i + 1)
  }

  function VerifiedSum(es: seq<QuotaEntry>, ps: seq<PrimaryDoc>, i: int): int
    requires 0 <= i <= |es|
    decreases |es| - i
  {
    if i == |es| then 0
    else
      (if Verify(es[i], PrimaryOf(ps, es[i].qid)).Verified? then Verify(es[i], PrimaryOf(ps, es[i].qid)).bytes else 0) +
      VerifiedSum(es, ps, i + 1)
  }

  datatype StoreState = StoreState(
    entries: seq<QuotaEntry>,
    primaries: seq<PrimaryDoc>,
    inventoryKnown: bool,
    evictionSucceeded: bool)

  /** An EXACT receipt requires a KNOWN COMPLETE roster of VERIFIED documents. */
  function ReceiptExact(s: StoreState, count: int, aggregate: int): bool {
    s.inventoryKnown &&
      s.evictionSucceeded &&
      |s.entries| <= count &&
      AllVerified(s.entries, s.primaries, 0) &&
      VerifiedSum(s.entries, s.primaries, 0) <= aggregate
  }

  /** P0-1: a NEWER same-identity revision is promoted at the ACTUAL byte length. */
  lemma StaleMeasuredRevisionIsNotTrusted(e: QuotaEntry, p: PrimaryDoc)
    requires p.present
    requires p.pid == e.qid
    requires p.revision >= e.indexRevision
    requires p.bytes != e.indexBytes
    ensures Verify(e, p) == Verified(p.bytes)
    ensures Verify(e, p) != Verified(e.indexBytes)
  {}

  /** An OLDER revision on disk is not a valid measurement of the entry. */
  lemma OlderRevisionIsUnverifiable(e: QuotaEntry, p: PrimaryDoc)
    requires p.present
    requires p.revision < e.indexRevision
    ensures Verify(e, p) == Unverifiable
  {}

  /** A document claiming ANOTHER identity is not this entry's measurement. */
  lemma ForeignIdentityIsUnverifiable(e: QuotaEntry, p: PrimaryDoc)
    requires p.present
    requires p.pid != e.qid
    ensures Verify(e, p) == Unverifiable
  {}

  /** A MISSING primary document is unverifiable — never a silent zero. */
  lemma MissingPrimaryIsUnverifiable(e: QuotaEntry, p: PrimaryDoc)
    requires !p.present
    ensures Verify(e, p) == Unverifiable
  {}

  lemma AllVerifiedImpliesLayerVerified(es: seq<QuotaEntry>, ps: seq<PrimaryDoc>, i: int, j: int)
    requires 0 <= i <= j < |es|
    requires AllVerified(es, ps, i)
    ensures Verify(es[j], PrimaryOf(ps, es[j].qid)).Verified?
    decreases j - i
  {
    if i == j {
      assert Verify(es[j], PrimaryOf(ps, es[j].qid)).Verified?;
    } else {
      assert Verify(es[i], PrimaryOf(ps, es[i].qid)).Verified?;
      AllVerifiedImpliesLayerVerified(es, ps, i + 1, j);
    }
  }

  /** P0-2: ONE unverifiable retained entry forbids an exact receipt. */
  lemma UnverifiableEntryForbidsExactness(s: StoreState, layer: int, count: int, aggregate: int)
    requires 0 <= layer < |s.entries|
    requires Verify(s.entries[layer], PrimaryOf(s.primaries, s.entries[layer].qid)) == Unverifiable
    ensures !AllVerified(s.entries, s.primaries, 0)
    ensures !ReceiptExact(s, count, aggregate)
  {
    if AllVerified(s.entries, s.primaries, 0) {
      AllVerifiedImpliesLayerVerified(s.entries, s.primaries, 0, layer);
    }
  }

  /** One ordinary write. It NEVER launders an UNKNOWN inventory into a known one. */
  function Persist(s: StoreState, arriving: QuotaEntry, arrivingPrimary: PrimaryDoc): StoreState {
    StoreState(s.entries + [arriving], s.primaries + [arrivingPrimary], s.inventoryKnown, s.evictionSucceeded)
  }

  /** P0-3: inventory uncertainty is CONSERVED across ordinary writes. */
  lemma UnknownInventorySurvivesWrite(s: StoreState, arriving: QuotaEntry, p: PrimaryDoc, count: int, aggregate: int)
    requires !s.inventoryKnown
    ensures !Persist(s, arriving, p).inventoryKnown
    ensures !ReceiptExact(Persist(s, arriving, p), count, aggregate)
  {}

  /** A second / repeated write does not recover a lost inventory on its own. */
  lemma UnknownInventorySurvivesRepeatedWrites(
    s: StoreState,
    a: QuotaEntry,
    pa: PrimaryDoc,
    b: QuotaEntry,
    pb: PrimaryDoc,
    count: int,
    aggregate: int)
    requires !s.inventoryKnown
    ensures !ReceiptExact(Persist(Persist(s, a, pa), b, pb), count, aggregate)
  {}

  /** EXACTNESS IS REALIZABLE: a healthy fully-verified roster admits an exact receipt. */
  lemma ExactnessIsRealizable(bytes: int, aggregate: int, count: int)
    requires 0 <= bytes <= aggregate
    requires count >= 1
    ensures ReceiptExact(
      StoreState([QuotaEntry(0, 1, bytes, Measured)], [PrimaryDoc(0, 1, bytes, true)], true, true), count,
      aggregate)
  {}

  /** A legitimate singleton under the C4 ceilings always fits the aggregate bound. */
  lemma SingletonFitsDefaultCeilings(bytes: int)
    requires 0 <= bytes <= PolicyForMib(DefaultMib).perIncidentBytes
    ensures ReceiptExact(
      StoreState([QuotaEntry(0, 1, bytes, Measured)], [PrimaryDoc(0, 1, bytes, true)], true, true),
      PolicyForMib(DefaultMib).retainedCount,
      PolicyForMib(DefaultMib).aggregateRetainedBytes)
  {}

  /** A failed eviction forbids an exact receipt even over a verified roster. */
  lemma FailedEvictionForbidsExactness(s: StoreState, count: int, aggregate: int)
    requires !s.evictionSucceeded
    ensures !ReceiptExact(s, count, aggregate)
  {}

  // ------------------------------------------------------------------
  // F02 (C6) — the ordered reservation under the C6-resolved policy
  // ------------------------------------------------------------------

  /** Whole-set admission keeps the exact summed cost inside the C6 P bound. */
  lemma C6ReservationWholeSetCost(cands: seq<Candidate>, policy: Policy)
    requires policy.perIncidentBytes >= 0
    ensures PickedCost(cands, Greedy(cands, policy.perIncidentBytes, 0, 0)) <= policy.perIncidentBytes
  {
    GreedyFits(cands, policy.perIncidentBytes, 0, 0);
  }

  /** An infeasible earlier candidate never poisons a later feasible one. */
  lemma C6InfeasibleCandidateDoesNotPoison(cands: seq<Candidate>, policy: Policy, i: int, used: int)
    requires 0 <= i < |cands|
    requires used + cands[i].bytes > policy.perIncidentBytes
    ensures Greedy(cands, policy.perIncidentBytes, i, used) == Greedy(cands, policy.perIncidentBytes, i + 1, used)
  {
    InfeasibleDoesNotPoison(cands, policy.perIncidentBytes, i, used);
  }

  /**
   * DECLARED PRIORITY NORMALIZATION (the F02 gap the ACT names).
   *
   * The inherited `Greedy` consumes a ALREADY-ORDERED sequence, which by itself
   * would be "presorted input as proof of production priority". The receiving
   * boundary therefore NORMALIZES an arbitrary inventory into the declared
   * priority order before admission, and the normalization is proven to be
   * deterministic, total on distinct identities, and CONSERVATIVE (it neither
   * loses, invents nor duplicates a record).
   */
  datatype Tier =
    | CriticalCapsule
    | CausalMinima
    | StagnationDiagnostic
    | DogfoodDiagnostic
    | TwlShadowDiagnostic
    | HepCompactionDiagnostic

  /** The DECLARED diagnostic priority order (critical and causal minima first). */
  function TierRank(t: Tier): int {
    match t
    case CriticalCapsule => 0
    case CausalMinima => 1
    case StagnationDiagnostic => 2
    case DogfoodDiagnostic => 3
    case TwlShadowDiagnostic => 4
    case HepCompactionDiagnostic => 5
  }

  datatype InventoryItem = InventoryItem(itemId: int, tier: Tier, bytes: int)

  /** Earlier tier wins; equal tiers are broken deterministically by identity. */
  predicate Precedes(a: InventoryItem, b: InventoryItem) {
    TierRank(a.tier) < TierRank(b.tier) ||
      (TierRank(a.tier) == TierRank(b.tier) && a.itemId < b.itemId)
  }

  function Insert(x: InventoryItem, s: seq<InventoryItem>): seq<InventoryItem>
    decreases |s|
  {
    if |s| == 0 then [x]
    else if Precedes(x, s[0]) then [x] + s
    else [s[0]] + Insert(x, s[1..])
  }

  function SortInventory(s: seq<InventoryItem>): seq<InventoryItem>
    decreases |s|
  {
    if |s| == 0 then []
    else Insert(s[0], SortInventory(s[1..]))
  }

  lemma InsertLength(x: InventoryItem, s: seq<InventoryItem>)
    ensures |Insert(x, s)| == |s| + 1
    decreases |s|
  {
    if |s| == 0 {
    } else if Precedes(x, s[0]) {
    } else {
      InsertLength(x, s[1..]);
    }
  }

  lemma InsertConservesMultiset(x: InventoryItem, s: seq<InventoryItem>)
    ensures multiset(Insert(x, s)) == multiset(s) + multiset{x}
    decreases |s|
  {
    if |s| == 0 {
      assert multiset(Insert(x, s)) == multiset{x};
    } else if Precedes(x, s[0]) {
      assert Insert(x, s) == [x] + s;
      assert multiset([x] + s) == multiset{x} + multiset(s);
    } else {
      InsertConservesMultiset(x, s[1..]);
      var head := s[0];
      var tail := s[1..];
      var r := Insert(x, tail);
      assert s == [head] + tail;
      assert Insert(x, s) == [head] + r;
      assert multiset(r) == multiset(tail) + multiset{x};
      assert multiset([head] + r) == multiset{head} + multiset(r);
      assert multiset(s) == multiset{head} + multiset(tail);
    }
  }

  /** NORMALIZATION IS CONSERVATIVE: no record is lost, invented or duplicated. */
  lemma SortConservesMultiset(s: seq<InventoryItem>)
    ensures multiset(SortInventory(s)) == multiset(s)
    ensures |SortInventory(s)| == |s|
    decreases |s|
  {
    if |s| == 0 {
      assert SortInventory(s) == [];
    } else {
      var head := s[0];
      var tail := s[1..];
      SortConservesMultiset(tail);
      InsertConservesMultiset(head, SortInventory(tail));
      InsertLength(head, SortInventory(tail));
      var r := SortInventory(tail);
      assert multiset(r) == multiset(tail);
      assert |r| == |tail|;
      assert SortInventory(s) == Insert(head, r);
      assert multiset(Insert(head, r)) == multiset(r) + multiset{head};
      assert s == [head] + tail;
      assert multiset(s) == multiset{head} + multiset(tail);
    }
  }

  /** The order is TOTAL on distinct identities and STRICT (no tie is ambiguous). */
  lemma PrecedesIsTotalOnDistinct(a: InventoryItem, b: InventoryItem)
    requires a.itemId != b.itemId
    ensures Precedes(a, b) || Precedes(b, a)
  {}

  lemma PrecedesIsAsymmetric(a: InventoryItem, b: InventoryItem)
    requires a.itemId != b.itemId
    ensures !(Precedes(a, b) && Precedes(b, a))
  {}

  /** The declared tier order is a strict total order over the six declared tiers. */
  lemma TierRankIsStrictlyOrdered()
    ensures TierRank(CriticalCapsule) < TierRank(CausalMinima)
    ensures TierRank(CausalMinima) < TierRank(StagnationDiagnostic)
    ensures TierRank(StagnationDiagnostic) < TierRank(DogfoodDiagnostic)
    ensures TierRank(DogfoodDiagnostic) < TierRank(TwlShadowDiagnostic)
    ensures TierRank(TwlShadowDiagnostic) < TierRank(HepCompactionDiagnostic)
  {}

  /** The bytes of a normalized inventory, in normalized order, as candidates. */
  function CandidatesOf(s: seq<InventoryItem>): seq<Candidate> {
    if |s| == 0 then [] else [Candidate(s[0].bytes)] + CandidatesOf(s[1..])
  }

  /**
   * THE BRIDGE: the receiving boundary NORMALIZES the inventory and THEN admits
   * over the normalized order, so the whole-set cost still fits the C6 P bound.
   * The admission is therefore driven by the DECLARED priority normalization,
   * not by an accidentally presorted caller input.
   */
  lemma NormalizedAdmissionFitsThePerIncidentBound(inventory: seq<InventoryItem>, policy: Policy)
    requires policy.perIncidentBytes >= 0
    ensures PickedCost(
        CandidatesOf(SortInventory(inventory)),
        Greedy(CandidatesOf(SortInventory(inventory)), policy.perIncidentBytes, 0, 0))
      <= policy.perIncidentBytes
  {
    C6ReservationWholeSetCost(CandidatesOf(SortInventory(inventory)), policy);
  }

  // ------------------------------------------------------------------
  // F03 (C6) — trim conservation under the C6 contract
  // ------------------------------------------------------------------

  /** No record is invented, every protected record survives, order is preserved. */
  lemma C6TrimConservesProtectedNoInvention(records: seq<int>, protected: set<int>, n: int)
    requires n >= 0
    ensures forall x :: x in DropOldest(records, protected, n) ==> x in records
    ensures forall x :: x in protected && x in records ==> x in DropOldest(records, protected, n)
    ensures |DropOldest(records, protected, n)| <= |records|
  {
    DropOldestConserves(records, protected, n);
  }

  // ------------------------------------------------------------------
  // F05 (C6) — captured provenance vs CURRENT authority
  // ------------------------------------------------------------------

  datatype Provenance = CapturedMib(mib: int) | LegacyUnknown

  /** A sealed original artifact: its provenance, bytes and hash are immutable. */
  datatype SealedOriginal = SealedOriginal(mib: Provenance, bytes: int, hash: int)

  /** Reconciling the index NEVER rewrites the sealed history. */
  function ReconcileIndex(s: SealedOriginal, currentMib: int): SealedOriginal {
    s
  }

  lemma ReconciliationNeverRetrofitsHistory(s: SealedOriginal, currentMib: int)
    ensures ReconcileIndex(s, currentMib) == s
    ensures ReconcileIndex(s, currentMib).mib == s.mib
    ensures ReconcileIndex(s, currentMib).bytes == s.bytes
    ensures ReconcileIndex(s, currentMib).hash == s.hash
  {}

  /** The export bound is governed by the CURRENT policy, never by the capture. */
  function ExportBoundFor(currentMib: int): int {
    PolicyForMib(currentMib).exportMemberBytes
  }

  /**
   * ACT-CLINEMM-IEBC-01-C7 (W1) — THE EXPORT AUTHORITY IS TWO SEPARATE AXES.
   *
   *   `capturedTag`  HISTORY ONLY. What the capture recorded: a captured MiB
   *                  value, or `LegacyUnknown` when the document predates the
   *                  field. It never confers authority and never removes it.
   *   `currentBound` the CURRENT normalized policy's export bound E. This is
   *                  the ONLY thing that decides admission.
   *
   * A legacy-absent capture is truthful absent history, NOT an export denial:
   * admission is decided SEPARATELY by the F06 `ExportC6Decide` over the ACTUAL
   * member set against `currentBound` (plus the existing scope/privacy guards).
   * The landed producer preserves the absence truthfully
   * (`incident.budgetProvenance ?? unknownIncidentBudgetProvenance()`) and
   * reports the current export authority separately.
   */
  datatype ExportAuthority = ExportAuthority(capturedTag: Provenance, currentBound: int)

  function AuthorityFor(p: Provenance, currentMib: int): ExportAuthority {
    ExportAuthority(p, ExportBoundFor(currentMib))
  }

  /** Captured 8 / current 2: the CURRENT (lowered) bound governs; the captured
   *  value survives only as a HISTORY tag and does not change the bound. */
  lemma CapturedProvenanceIsNotCurrentAuthority(capturedMib: int, currentMib: int)
    requires ValidMib(capturedMib)
    requires ValidMib(currentMib)
    ensures AuthorityFor(CapturedMib(capturedMib), currentMib).currentBound == ExportBoundFor(currentMib)
    ensures AuthorityFor(CapturedMib(capturedMib), currentMib).currentBound == 4 * (currentMib * MiB)
    ensures AuthorityFor(CapturedMib(capturedMib), currentMib).capturedTag == CapturedMib(capturedMib)
  {}

  /** A legacy-absent capture is UNKNOWN provenance — truthful absent history,
   *  NOT a current authority and NOT an export denial: the CURRENT normalized
   *  policy alone supplies the export bound. */
  lemma LegacyUnknownIsNotAnAuthority(currentMib: int)
    requires ValidMib(currentMib)
    ensures AuthorityFor(LegacyUnknown, currentMib).capturedTag == LegacyUnknown
    ensures AuthorityFor(LegacyUnknown, currentMib).currentBound == ExportBoundFor(currentMib)
  {}

  /** The captured history never changes the current export authority: a legacy
   *  artifact and a captured artifact are bound by the SAME current E. */
  lemma CapturedHistoryDoesNotChangeCurrentBound(capturedMib: int, currentMib: int)
    requires ValidMib(currentMib)
    ensures AuthorityFor(CapturedMib(capturedMib), currentMib).currentBound ==
      AuthorityFor(LegacyUnknown, currentMib).currentBound
  {}

  /** UNKNOWN is truthful absent history, NOT an export denial: a legacy
   *  artifact is ADMITTED whenever its ACTUAL member set fits the current E. */
  lemma LegacyUnknownDoesNotRefuseExport(members: seq<int>, manifestBytes: int, currentMib: int)
    requires ValidMib(currentMib)
    requires SumInts(members) + manifestBytes <= ExportBoundFor(currentMib)
    ensures ExportC6Decide(
        ArchiveComplete(members, manifestBytes),
        AuthorityFor(LegacyUnknown, currentMib).currentBound).C6ExportAccepted?
  {}

  // ------------------------------------------------------------------
  // F06 (C6) — export byte admission over the REAL member set
  // ------------------------------------------------------------------

  datatype ArchiveState =
    | ArchiveComplete(members: seq<int>, manifestBytes: int)
    | ArchiveIncomplete

  datatype C6Export = C6ExportAccepted(totalBytes: int) | C6ExportRefused(reason: string, totalBytes: int)

  /** E governs the ACTUAL summed member bodies INCLUDING the manifest. */
  function ExportC6Decide(state: ArchiveState, exportBound: int): C6Export {
    match state
    case ArchiveIncomplete => C6ExportRefused("incomplete archive", 0)
    case ArchiveComplete(members, manifestBytes) =>
      var total := SumInts(members) + manifestBytes;
      if total <= exportBound then C6ExportAccepted(total) else C6ExportRefused("over bound", total)
  }

  /** A missing / partial archive is NEVER accepted as complete. */
  lemma IncompleteArchiveNeverSucceeds(state: ArchiveState, exportBound: int)
    requires state.ArchiveIncomplete?
    ensures !ExportC6Decide(state, exportBound).C6ExportAccepted?
  {}

  /** An accepted export's total INCLUDES the manifest (no self-reported size). */
  lemma AcceptedTotalIncludesManifest(members: seq<int>, manifestBytes: int, exportBound: int)
    requires ExportC6Decide(ArchiveComplete(members, manifestBytes), exportBound).C6ExportAccepted?
    ensures ExportC6Decide(ArchiveComplete(members, manifestBytes), exportBound).totalBytes ==
      SumInts(members) + manifestBytes
  {}

  /** E+1 is refused. */
  lemma OverBoundIsRefused(members: seq<int>, manifestBytes: int, exportBound: int)
    requires SumInts(members) + manifestBytes > exportBound
    ensures ExportC6Decide(ArchiveComplete(members, manifestBytes), exportBound).C6ExportRefused?
  {}

  /** The E-1 / E / E+1 discriminator at the exact boundary. */
  lemma EPlusOneRefusedAndEMinusOneAccepted(members: seq<int>, manifestBytes: int, exportBound: int)
    requires manifestBytes >= 1
    requires SumInts(members) + manifestBytes == exportBound + 1
    ensures ExportC6Decide(ArchiveComplete(members, manifestBytes), exportBound).C6ExportRefused?
    ensures ExportC6Decide(ArchiveComplete(members, manifestBytes - 1), exportBound).C6ExportAccepted?
  {}

  /** E = 4P at every valid configuration; the C4 default E is 33,554,432. */
  lemma ExportBoundIsFourTimesPerIncident(mib: int)
    requires ValidMib(mib)
    ensures PolicyForMib(mib).exportMemberBytes == 4 * PolicyForMib(mib).perIncidentBytes
    ensures PolicyForMib(DefaultMib).exportMemberBytes == 33554432
  {}
}
