/*
 * ACT-CLINEMM-IEBC-01-C3 — W4 formal model of the REPAIRED incident budget
 * authority (F01..F06).
 *
 * Source correspondence (the real repaired authority):
 *   apps/vscode/src/sdk/incident-budget-policy.ts
 *     - PolicyForMib / ResolveMib / incidentBudgetProvenance
 *   apps/vscode/src/sdk/manual-incident-capture.ts
 *     - enforceManualByteBound (exact final representation),
 *       criticalReservationsFit + the ordered diagnostic tier (F02),
 *       trimSealedEvidenceOldestFirst (F03)
 *   apps/vscode/src/sdk/automatic-incident-capture.ts
 *     - enforceAutomaticIncidentByteBound (exact final representation)
 *   apps/vscode/src/sdk/automatic-incident-persistence.ts
 *     - updateIndex (F04)
 *   apps/vscode/src/sdk/automatic-incident-export.ts
 *     - writeAutomaticIncidentZip / manifest (F06)
 *
 * The model abstracts the SERIALIZED SIZE into an integer cost that depends on
 * the document CONTENT and its LOSS METADATA (R01: `loss: false` is one byte
 * larger than `loss: true`), which is the admission contract the repair is
 * about. It is not a proof of JSON internals.
 */
module IEBC01C3 {

  const MiB: int := 1048576
  const MinMib: int := 2
  const MaxMib: int := 8
  const RetainedCount: int := 4
  const AggregateFloor: int := 12582912

  datatype ConfigSource = Default | OperatorEnvironment | InvalidDefault

  datatype Policy = Policy(
    configuredMib: int,
    perIncidentBytes: int,
    aggregateRetainedBytes: int,
    exportMemberBytes: int,
    retainedCount: int,
    source: ConfigSource)

  predicate ValidMib(m: int) { MinMib <= m <= MaxMib }

  function MaxInt(x: int, y: int): int { if x > y then x else y }

  function PolicyForMib(m: int): Policy {
    Policy(m, m * MiB, MaxInt(AggregateFloor, m * MiB * RetainedCount), m * MiB * 4, RetainedCount, OperatorEnvironment)
  }

  // ------------------------------------------------------------------
  // F01 — policy normalization and bound authority
  // ------------------------------------------------------------------

  lemma PolicyBounds(m: int)
    requires ValidMib(m)
    ensures PolicyForMib(m).perIncidentBytes == m * MiB
    ensures PolicyForMib(m).perIncidentBytes <= MaxMib * MiB
    ensures PolicyForMib(m).exportMemberBytes == 4 * (m * MiB)
    ensures PolicyForMib(m).exportMemberBytes <= 4 * (MaxMib * MiB)
    ensures PolicyForMib(m).aggregateRetainedBytes == MaxInt(AggregateFloor, 4 * (m * MiB))
    ensures PolicyForMib(m).aggregateRetainedBytes <= 4 * (MaxMib * MiB)
    ensures PolicyForMib(m).aggregateRetainedBytes >= AggregateFloor
    ensures PolicyForMib(m).aggregateRetainedBytes >= PolicyForMib(m).perIncidentBytes
    ensures PolicyForMib(m).retainedCount == RetainedCount
  {}

  /** A CANONICAL base-10 integer: no leading zero, digits only. */
  function IsCanonicalDigits(s: seq<char>): bool {
    |s| > 0 &&
      (if |s| == 1 then '0' <= s[0] <= '9'
       else '1' <= s[0] <= '9' && forall i :: 1 <= i < |s| ==> '0' <= s[i] <= '9')
  }

  /** The canonical 2..8 domain, else the 2 MiB default. */
  function ResolveMib(raw: seq<char>): int {
    if IsCanonicalDigits(raw) && |raw| == 1 && '2' <= raw[0] <= '8' then raw[0] as int - '0' as int else 2
  }

  lemma LeadingZeroFallsToDefault(raw: seq<char>)
    requires |raw| >= 2
    requires raw[0] == '0'
    ensures ResolveMib(raw) == 2
    ensures PolicyForMib(ResolveMib(raw)).perIncidentBytes == 2 * MiB
  {}

  lemma NonCanonicalFallsToDefault(raw: seq<char>)
    requires !IsCanonicalDigits(raw)
    ensures ResolveMib(raw) == 2
  {}

  /** No input token can ever resolve above the hard ceiling or below the floor. */
  lemma ResolvedCapacityBounded(raw: seq<char>)
    ensures ValidMib(ResolveMib(raw))
    ensures PolicyForMib(ResolveMib(raw)).perIncidentBytes <= MaxMib * MiB
    ensures PolicyForMib(ResolveMib(raw)).perIncidentBytes >= MinMib * MiB
  {
    if IsCanonicalDigits(raw) && |raw| == 1 && '2' <= raw[0] <= '8' {
      assert ValidMib(raw[0] as int - '0' as int);
    }
    PolicyBounds(ResolveMib(raw));
  }

  /**
   * The EXACT FINAL REPRESENTATION governs admission (R01).
   *
   * `contentBytes` is the serialized content; the loss flag contributes one
   * byte MORE when it is `false` than when it is `true` — the exact asymmetry
   * the C2 forced-loss clone exploited.
   */
  datatype Doc = Doc(contentBytes: int, lossFlag: bool)

  function Cost(d: Doc): int {
    if d.lossFlag then d.contentBytes else d.contentBytes + 1
  }

  datatype Admission = Admit(doc: Doc) | Refuse(doc: Doc)

  predicate Fits(d: Doc, budget: int) { Cost(d) <= budget }

  /** Decide on the document that is ACTUALLY returned. */
  function Decide(final: Doc, budget: int): Admission {
    if Fits(final, budget) then Admit(final) else Refuse(final)
  }

  lemma AdmissionIsExact(final: Doc, budget: int)
    ensures Decide(final, budget).Admit? ==> Cost(Decide(final, budget).doc) <= budget
    ensures Decide(final, budget).Refuse? ==> Cost(Decide(final, budget).doc) > budget
  {
    if Fits(final, budget) {
      assert Decide(final, budget).Admit?;
    } else {
      assert Decide(final, budget).Refuse?;
    }
  }

  /**
   * THE C2 DEFECT: a document whose `loss: false` representation is one byte
   * over the bound was measured as a `loss: true` CLONE (one byte shorter) and
   * then returned UNCHANGED. The exact final decision REFUSES it.
   */
  lemma ForcedLossWouldAdmit_ExactLossRefuses(budget: int, contentBytes: int)
    requires contentBytes + 1 > budget
    requires contentBytes <= budget
    ensures Cost(Doc(contentBytes, false)) > budget
    ensures Cost(Doc(contentBytes, true)) <= budget
    ensures Decide(Doc(contentBytes, false), budget).Refuse?
    ensures Decide(Doc(contentBytes, true), budget).Admit?
  {}

  /** A trimmed (loss-disclosing) candidate is measured WITH its loss metadata. */
  lemma TrimmedCandidateMeasuredWithLoss(budget: int, contentBytes: int)
    requires contentBytes <= budget
    ensures Cost(Doc(contentBytes, true)) <= budget
    ensures Decide(Doc(contentBytes, true), budget).Admit?
  {}

  // ------------------------------------------------------------------
  // F02 — collective prioritized reservation
  // ------------------------------------------------------------------

  datatype Candidate = Candidate(bytes: int)

  function SumCands(s: seq<Candidate>): int {
    if |s| == 0 then 0 else s[0].bytes + SumCands(s[1..])
  }

  /** The WHOLE-SET greedy admission in declared PRIORITY order. */
  function Greedy(cands: seq<Candidate>, budget: int, i: int, used: int): seq<int>
    requires 0 <= i <= |cands|
    decreases |cands| - i
  {
    if i == |cands| then []
    else if used + cands[i].bytes <= budget then [i] + Greedy(cands, budget, i + 1, used + cands[i].bytes)
    else Greedy(cands, budget, i + 1, used)
  }

  function PickedCost(cands: seq<Candidate>, picked: seq<int>): int {
    if |picked| == 0 then 0
    else
      (if 0 <= picked[0] < |cands| then cands[picked[0]].bytes else 0) + PickedCost(cands, picked[1..])
  }

  /** The admitted whole set ALWAYS fits: an impossible bound is honest. */
  lemma GreedyFits(cands: seq<Candidate>, budget: int, i: int, used: int)
    requires 0 <= i <= |cands|
    requires used <= budget
    ensures forall x :: x in Greedy(cands, budget, i, used) ==> 0 <= x < |cands|
    ensures used + PickedCost(cands, Greedy(cands, budget, i, used)) <= budget
    decreases |cands| - i
  {
    if i == |cands| {
    } else if used + cands[i].bytes <= budget {
      GreedyFits(cands, budget, i + 1, used + cands[i].bytes);
    } else {
      GreedyFits(cands, budget, i + 1, used);
    }
  }

  /**
   * An INFEASIBLE earlier candidate NEVER poisons a later feasible one: the
   * greedy continues to the next candidate with the same accumulator.
   */
  lemma InfeasibleDoesNotPoison(cands: seq<Candidate>, budget: int, i: int, used: int)
    requires 0 <= i < |cands|
    requires used + cands[i].bytes > budget
    ensures Greedy(cands, budget, i, used) == Greedy(cands, budget, i + 1, used)
  {}

  /** A feasible candidate is admitted when the set admitted so far fits. */
  lemma PriorityAdmitsFeasibleCandidate(cands: seq<Candidate>, budget: int, i: int, used: int)
    requires 0 <= i < |cands|
    requires used + cands[i].bytes <= budget
    ensures i in Greedy(cands, budget, i, used)
  {}

  /** The admission set is strictly ordered and duplicate-free. */
  lemma GreedyIsOrdered(cands: seq<Candidate>, budget: int, i: int, used: int)
    requires 0 <= i <= |cands|
    ensures Greedy(cands, budget, i, used) == [] ||
      (Greedy(cands, budget, i, used)[0] >= i &&
       forall k :: 0 < k < |Greedy(cands, budget, i, used)| ==>
         Greedy(cands, budget, i, used)[k] > Greedy(cands, budget, i, used)[k - 1])
    decreases |cands| - i
  {
    if i == |cands| {
    } else if used + cands[i].bytes <= budget {
      GreedyIsOrdered(cands, budget, i + 1, used + cands[i].bytes);
    } else {
      GreedyIsOrdered(cands, budget, i + 1, used);
    }
  }

  // ------------------------------------------------------------------
  // F03 — loss / trim conservation
  // ------------------------------------------------------------------

  /** Drop the OLDEST records that are NOT protected, preserving order. */
  function DropOldest(records: seq<int>, protected: set<int>, n: int): seq<int>
    requires n >= 0
    decreases |records|
  {
    if |records| == 0 || n == 0 then records
    else if records[0] in protected then [records[0]] + DropOldest(records[1..], protected, n)
    else DropOldest(records[1..], protected, n - 1)
  }

  lemma DropOldestConserves(records: seq<int>, protected: set<int>, n: int)
    requires n >= 0
    ensures forall x :: x in DropOldest(records, protected, n) ==> x in records
    ensures forall x :: x in protected && x in records ==> x in DropOldest(records, protected, n)
    ensures |DropOldest(records, protected, n)| <= |records|
    decreases |records|
  {
    if |records| == 0 || n == 0 {
    } else if records[0] in protected {
      DropOldestConserves(records[1..], protected, n);
    } else {
      DropOldestConserves(records[1..], protected, n - 1);
    }
  }

  /**
   * A FULLY protected population yields NOTHING: no loss is invented to make
   * an irreducible document one byte smaller.
   */
  lemma FullyProtectedYieldsNothing(records: seq<int>, protected: set<int>, n: int)
    requires n >= 0
    requires forall x :: x in records ==> x in protected
    ensures DropOldest(records, protected, n) == records
    decreases |records|
  {
    if |records| == 0 || n == 0 {
    } else {
      FullyProtectedYieldsNothing(records[1..], protected, n);
    }
  }

  /** No record is INVENTED: every retained record came from the acquisition. */
  lemma NoInvention(records: seq<int>, protected: set<int>, n: int)
    requires n >= 0
    ensures forall x :: x in DropOldest(records, protected, n) ==> x in records
  {
    DropOldestConserves(records, protected, n);
  }

  // ------------------------------------------------------------------
  // F04 — exact primary-document quota / retention
  // ------------------------------------------------------------------

  datatype Entry = Entry(bytes: int)

  function SumEntries(es: seq<Entry>): int {
    if |es| == 0 then 0 else es[0].bytes + SumEntries(es[1..])
  }

  /**
   * The durable retention: at most `count` entries and at most `aggregate`
   * recorded PERSISTED bytes, oldest (FRONT) evicted first. The newest entry
   * is never the victim of the aggregate pass.
   */
  function Retain(es: seq<Entry>, aggregate: int, count: int): seq<Entry>
    requires count >= 1
    decreases |es|
  {
    if |es| > count then Retain(es[1..], aggregate, count)
    else if |es| > 1 && SumEntries(es) > aggregate then Retain(es[1..], aggregate, count)
    else es
  }

  lemma RetainCountBound(es: seq<Entry>, aggregate: int, count: int)
    requires count >= 1
    ensures |Retain(es, aggregate, count)| <= count
    ensures |Retain(es, aggregate, count)| <= |es|
    decreases |es|
  {
    if |es| > count {
      RetainCountBound(es[1..], aggregate, count);
    } else if |es| > 1 && SumEntries(es) > aggregate {
      RetainCountBound(es[1..], aggregate, count);
    } else {
    }
  }

  /** The retained set MEETS the aggregate quota, or is down to one entry. */
  lemma RetainAggregateHonest(es: seq<Entry>, aggregate: int, count: int)
    requires count >= 1
    requires aggregate >= 0
    ensures |Retain(es, aggregate, count)| == 1 || SumEntries(Retain(es, aggregate, count)) <= aggregate
    ensures |Retain(es, aggregate, count)| == 0 ==> SumEntries(Retain(es, aggregate, count)) == 0
    decreases |es|
  {
    if |es| > count {
      RetainAggregateHonest(es[1..], aggregate, count);
    } else if |es| > 1 && SumEntries(es) > aggregate {
      RetainAggregateHonest(es[1..], aggregate, count);
    } else {
      // No eviction was needed: the count fits and the aggregate fits (or a
      // single entry remains, which is the honest terminal state).
      assert Retain(es, aggregate, count) == es;
      if |es| == 0 {
        assert SumEntries(es) == 0;
      } else if |es| == 1 {
        assert |Retain(es, aggregate, count)| == 1;
      } else {
        assert SumEntries(es) <= aggregate;
      }
    }
  }

  /** OLDEST-FIRST: the newest entry is always retained (when anything exists). */
  lemma RetainKeepsNewest(es: seq<Entry>, aggregate: int, count: int)
    requires count >= 1
    requires |es| >= 1
    ensures |Retain(es, aggregate, count)| >= 1
    ensures Retain(es, aggregate, count)[|Retain(es, aggregate, count)| - 1] == es[|es| - 1]
    decreases |es|
  {
    if |es| > count {
      RetainKeepsNewest(es[1..], aggregate, count);
    } else if |es| > 1 && SumEntries(es) > aggregate {
      RetainKeepsNewest(es[1..], aggregate, count);
    } else {
    }
  }

  // ------------------------------------------------------------------
  // F05 — no scope / authority escalation and history
  // ------------------------------------------------------------------

  datatype Scope = TaskScoped | SessionScoped | HostScoped | IdentityUnbound

  datatype Rec = Rec(id: int, scope: Scope)

  /** Only a TASK_SCOPED record may be read as the subject's own proof. */
  predicate TaskProofEligible(r: Rec) { r.scope == TaskScoped }

  /** A trim / reservation only SELECTS acquired records by id. */
  function SelectById(acquired: seq<Rec>, ids: seq<int>): seq<Rec> {
    if |ids| == 0 then []
    else (if 0 <= ids[0] < |acquired| then [acquired[ids[0]]] else []) + SelectById(acquired, ids[1..])
  }

  lemma SelectionPreservesScope(acquired: seq<Rec>, ids: seq<int>)
    ensures forall r :: r in SelectById(acquired, ids) ==> r in acquired
  {
    if |ids| == 0 {} else { SelectionPreservesScope(acquired, ids[1..]); }
  }

  /** A contextual (host/session/unbound) record is NEVER a task proof. */
  lemma ContextualNeverProof(r: Rec)
    requires r.scope != TaskScoped
    ensures !TaskProofEligible(r)
  {}

  // ------------------------------------------------------------------
  // F06 — independent export byte admission
  // ------------------------------------------------------------------

  function SumInts(s: seq<int>): int {
    if |s| == 0 then 0 else s[0] + SumInts(s[1..])
  }

  datatype ExportResult = ExportAccepted(totalBytes: int) | ExportRefused(totalBytes: int)

  /** E governs the ACTUAL summed member bodies INCLUDING the manifest. */
  function ExportDecide(members: seq<int>, manifestBytes: int, exportBound: int): ExportResult {
    var total := SumInts(members) + manifestBytes;
    if total <= exportBound then ExportAccepted(total) else ExportRefused(total)
  }

  lemma ExportIsExact(members: seq<int>, manifestBytes: int, exportBound: int)
    ensures ExportDecide(members, manifestBytes, exportBound).ExportAccepted? ==>
      ExportDecide(members, manifestBytes, exportBound).totalBytes <= exportBound
    ensures ExportDecide(members, manifestBytes, exportBound).ExportRefused? ==>
      ExportDecide(members, manifestBytes, exportBound).totalBytes > exportBound
    ensures ExportDecide(members, manifestBytes, exportBound).totalBytes == SumInts(members) + manifestBytes
  {}

  /** A truncated-but-"complete" archive is impossible: no accept above E. */
  lemma NoTruncatedSuccess(members: seq<int>, manifestBytes: int, exportBound: int)
    requires SumInts(members) + manifestBytes > exportBound
    ensures ExportDecide(members, manifestBytes, exportBound).ExportRefused?
  {}
}
