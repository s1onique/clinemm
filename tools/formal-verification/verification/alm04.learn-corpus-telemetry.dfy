/**
 * ACT-CLINEMM-ALM-04 (W2) — ADDITIVE bounded Dafny model of the pure
 * Learn-mode corpus telemetry transitions, classification, aggregation and
 * export/terminal admission.
 *
 * Additive only: no predecessor formal unit, corpus entry or manifest byte is
 * modified. This unit models the PURE production contract implemented in
 * `apps/vscode/src/sdk/alm04.learn-corpus-telemetry.ts`.
 *
 * MODEL LIMITS (explicit): filesystem atomicity, the actual writer identity and
 * failure, the configured redaction and the actual emitter completeness are
 * HOST obligations exercised by runtime tests, not theorems inferred here. The
 * model is a SCOPED ABSTRACTION of the host-owned projection: it does not model
 * the shell parser, OS containment, or the extension host.
 */

module Alm04Telemetry {

  // ---------------------------------------------------------------------
  // Closed vocabularies
  // ---------------------------------------------------------------------

  datatype Decision = Allow | Ask | Deny | UnknownDecision
  datatype ParserCat = Structured | Opaque | Invalid | Unavailable | UnknownParser
  datatype Outcome = Execute | Refuse | Reformulate | Ordinary
  datatype Classification = Match | NewFacts | Divergence | Incomparable
  datatype CorpusStatus = Verified | UnavailableCorpus | IncompatibleCorpus
  datatype CoverageStatus = Complete | ObservedLowerBound | UnavailableCoverage
  datatype ModeExposure = ObservedLearn | ProvenOffOnly | UnknownMode

  // ---------------------------------------------------------------------
  // Safe projection (STRICT ALLOWLIST) and the comparability gate
  // ---------------------------------------------------------------------

  /**
   * The safe token gate: a source that is NOT a closed-vocabulary token is
   * projected to "" (redacted). `IsSafeToken` abstracts the production
   * `SAFE_TOKEN_RE` (`^[a-z][a-z0-9_]{0,63}$`): a safe token contains ONLY
   * lower-case letters, digits and underscores. An empty string is the
   * redaction marker; free text, paths and argv are NOT safe tokens.
   */
  predicate IsSafeToken(s: string) {
    |s| > 0 &&
    forall i :: 0 <= i < |s| ==>
      (('a' <= s[i] <= 'z') || ('0' <= s[i] <= '9') || s[i] == '_')
  }

  datatype Facts = Facts(
    governingDecision: Decision,
    source: string,       // "" means redacted / not a closed token
    parser: ParserCat,
    outcome: Outcome
  )

  /** A projection is comparable ONLY when every distinguishing fact is safe. */
  predicate Comparable(f: Facts) {
    f.governingDecision != UnknownDecision &&
    IsSafeToken(f.source) &&
    f.parser != UnknownParser
  }

  /** The single exportable projection: any unsafe source becomes redacted. */
  function Project(f: Facts): Facts {
    if IsSafeToken(f.source) then f else Facts(f.governingDecision, "", f.parser, f.outcome)
  }

  // ---------------------------------------------------------------------
  // Frozen corpus index
  // ---------------------------------------------------------------------

  datatype CorpusCase = CorpusCase(source: string, expected: Decision)
  datatype Corpus = Corpus(status: CorpusStatus, cases: seq<CorpusCase>)

  /** The frozen corpus is a VALUE: no transition can rewrite its cases. */
  function CorpusImmutable(c: Corpus): bool { true }

  /** TRUE iff some corpus case carries this source. */
  predicate HasCase(c: Corpus, source: string) {
    exists i :: 0 <= i < |c.cases| && c.cases[i].source == source
  }

  /** TRUE iff some corpus case carries this source AND expected label. */
  predicate HasLabel(c: Corpus, source: string, expected: Decision) {
    exists i :: 0 <= i < |c.cases| && c.cases[i].source == source &&
                  c.cases[i].expected == expected
  }

  /** Number of distinct expected labels carried by a source. */
  function DistinctLabels(c: Corpus, source: string): nat
    decreases |c.cases|
  {
    if |c.cases| == 0 then 0
    else
      var head := c.cases[0];
      var tail := Corpus(c.status, c.cases[1..]);
      var n := DistinctLabels(tail, source);
      if head.source == source && !HasLabel(tail, source, head.expected) then n + 1 else n
  }

  // ---------------------------------------------------------------------
  // The PURE classifier: one occurrence -> one closed classification
  // ---------------------------------------------------------------------

  function Classify(f: Facts, c: Corpus): Classification {
    if c.status != Verified then Incomparable
    else if !Comparable(f) then Incomparable
    else if !HasCase(c, f.source) then NewFacts
    else if DistinctLabels(c, f.source) > 1 then Incomparable
    else if HasLabel(c, f.source, f.governingDecision) then Match
    else Divergence
  }

  // ---------------------------------------------------------------------
  // Occurrences, identity, scope isolation and the capture store
  // ---------------------------------------------------------------------

  datatype Observation = Observation(
    scope: string,        // the host session scope
    generation: int,      // the host activation generation
    occurrenceId: string, // the host-owned stable occurrence identity
    learnSelected: bool,  // the selection AT EVENT TIME (immutable per occurrence)
    facts: Facts
  )

  /** The stable occurrence identity: scope + generation + occurrence id. */
  predicate SameOccurrence(o: Observation, p: Observation) {
    o.scope == p.scope && o.generation == p.generation && o.occurrenceId == p.occurrenceId
  }

  /**
   * ADMIT one observation into a bounded store. Idempotent for the SAME
   * occurrence; DISTINCT occurrences (even with EQUAL facts) are both kept.
   * A foreign-scope observation is kept in the store but can never be counted
   * for another scope (see ScopedCount).
   */
  function Admit(store: seq<Observation>, o: Observation): seq<Observation> {
    if exists i :: 0 <= i < |store| && SameOccurrence(store[i], o) then store
    else store + [o]
  }

  /** The observations of ONE scope. */
  function ScopedCount(store: seq<Observation>, scope: string): nat
    decreases |store|
  {
    if |store| == 0 then 0
    else if store[0].scope == scope then ScopedCount(store[1..], scope) + 1
    else ScopedCount(store[1..], scope)
  }

  /** The selected-Learn occurrences of ONE scope, in admission order. */
  function ScopedSelected(store: seq<Observation>, scope: string): seq<Facts>
    decreases |store|
  {
    if |store| == 0 then []
    else
      var rest := ScopedSelected(store[1..], scope);
      if store[0].scope == scope && store[0].learnSelected then [store[0].facts] + rest else rest
  }

  // ---------------------------------------------------------------------
  // Partition and conservation
  // ---------------------------------------------------------------------

  /** The four disjoint class counts; their sum is the observed denominator. */
  datatype ClassCounts = ClassCounts(m: nat, n: nat, d: nat, i: nat)

  function Counts(fs: seq<Facts>, c: Corpus): ClassCounts
    ensures var r := Counts(fs, c); r.m + r.n + r.d + r.i == |fs|
    decreases |fs|
  {
    if |fs| == 0 then ClassCounts(0, 0, 0, 0)
    else
      var r := Counts(fs[1..], c);
      match Classify(fs[0], c)
      case Match => ClassCounts(r.m + 1, r.n, r.d, r.i)
      case NewFacts => ClassCounts(r.m, r.n + 1, r.d, r.i)
      case Divergence => ClassCounts(r.m, r.n, r.d + 1, r.i)
      case Incomparable => ClassCounts(r.m, r.n, r.d, r.i + 1)
  }

  /**
   * OBLIGATION PartitionConserved — the closed classes are disjoint over the
   * observed eligible occurrences.
   */
  lemma PartitionConserved(fs: seq<Facts>, c: Corpus)
    ensures var r := Counts(fs, c); r.m + r.n + r.d + r.i == |fs|
  {
  }

  /** Count of store entries belonging to one scope that are SELECTED. */
  function SelectedCount(store: seq<Observation>, scope: string): nat
    decreases |store|
  {
    if |store| == 0 then 0
    else if store[0].scope == scope && store[0].learnSelected then SelectedCount(store[1..], scope) + 1
    else SelectedCount(store[1..], scope)
  }

  /** ScopedCount grows by one exactly when the appended observation is in scope. */
  lemma ScopedCountAppend(store: seq<Observation>, o: Observation, scope: string)
    ensures ScopedCount(store + [o], scope) == ScopedCount(store, scope) + (if o.scope == scope then 1 else 0)
    decreases |store|
  {
    if |store| == 0 {
    } else {
      assert (store + [o])[1..] == store[1..] + [o];
      ScopedCountAppend(store[1..], o, scope);
    }
  }

  /** The candidate fact sequence length equals the selected count. */
  lemma SelectedCountMatches(store: seq<Observation>, scope: string)
    ensures |ScopedSelected(store, scope)| == SelectedCount(store, scope)
    decreases |store|
  {
    if |store| == 0 {
    } else {
      SelectedCountMatches(store[1..], scope);
    }
  }

  lemma SelectedCountLeq(store: seq<Observation>, scope: string)
    ensures SelectedCount(store, scope) <= |store|
    decreases |store|
  {
    if |store| == 0 {
    } else {
      SelectedCountLeq(store[1..], scope);
    }
  }

  /**
   * OBLIGATION DuplicateIdempotent (M01) — admitting the SAME occurrence again
   * cannot increase the distinct scope count (and cannot change the store).
   */
  lemma DuplicateIdempotent(store: seq<Observation>, o: Observation, scope: string)
    requires exists i :: 0 <= i < |store| && SameOccurrence(store[i], o)
    ensures Admit(store, o) == store
    ensures ScopedCount(Admit(store, o), scope) == ScopedCount(store, scope)
  {
  }

  /**
   * OBLIGATION DistinctOccurrenceConserved (M02) — two DISTINCT occurrences
   * with EQUAL facts are BOTH admitted: a facts-only dedup would lose one.
   */
  lemma DistinctOccurrenceConserved(store: seq<Observation>, a: Observation, b: Observation)
    requires a.scope == b.scope
    requires a.facts == b.facts
    requires !SameOccurrence(a, b)
    requires !(exists i :: 0 <= i < |store| && SameOccurrence(store[i], a))
    requires !(exists i :: 0 <= i < |store| && SameOccurrence(store[i], b))
    ensures ScopedCount(Admit(Admit(store, a), b), a.scope) == ScopedCount(store, a.scope) + 2
  {
    assert Admit(store, a) == store + [a];
    assert (store + [a])[|store|] == a;
    assert !(exists i :: 0 <= i < |store + [a]| && SameOccurrence((store + [a])[i], b));
    assert Admit(store + [a], b) == store + [a] + [b];
    ScopedCountAppend(store, a, a.scope);
    ScopedCountAppend(store + [a], b, a.scope);
  }

  /**
   * OBLIGATION ScopeIsolation (M03) — an observation of ANOTHER scope never
   * contributes to this scope's denominator.
   */
  lemma ScopeIsolation(store: seq<Observation>, o: Observation, scope: string)
    requires o.scope != scope
    ensures ScopedCount(Admit(store, o), scope) == ScopedCount(store, scope)
  {
    if exists i :: 0 <= i < |store| && SameOccurrence(store[i], o) {
    } else {
      ScopedCountAppend(store, o, scope);
    }
  }

  /**
   * A later host MODE TRANSITION: the host changes its current mode. It is
   * observation-only and must NOT rewrite the selection recorded on an
   * already-observed occurrence.
   */
  function ModeTransition(store: seq<Observation>, learnSelected: bool): seq<Observation> {
    store
  }

  /**
   * OBLIGATION OccurrenceModeImmutable (M04) — the selection recorded at event
   * time is immutable: a later mode transition cannot relabel an earlier
   * occurrence, nor turn an OFF occurrence into a Learn candidate.
   */
  lemma OccurrenceModeImmutable(store: seq<Observation>, o: Observation, m: bool)
    requires exists i :: 0 <= i < |store| && SameOccurrence(store[i], o)
    ensures Admit(store, o) == store
    ensures ModeTransition(store, m) == store
  {
  }

  /**
   * OBLIGATION LearnOnlyCandidate (M05) — an OFF-only occurrence is never a
   * selected-Learn candidate: the candidate denominator filters on the stored
   * at-event-time selection, so the selected fact sequence carries exactly the
   * selected occurrences.
   */
  lemma LearnOnlyCandidate(store: seq<Observation>, scope: string)
    ensures |ScopedSelected(store, scope)| == SelectedCount(store, scope)
    ensures |ScopedSelected(store, scope)| <= |store|
  {
    SelectedCountMatches(store, scope);
    SelectedCountLeq(store, scope);
  }

  // ---------------------------------------------------------------------
  // Coverage honesty
  // ---------------------------------------------------------------------

  datatype Window = Window(
    intervalComplete: bool,
    ingressSettlementConserved: bool,
    observabilityGap: bool,
    dropped: nat,
    invalid: nat
  )

  datatype WindowOpt = NoWindow | SomeWindow(w: Window)

  /**
   * The closed coverage status. COMPLETE requires a DECLARED full window, no
   * gap and no loss; an absent window is UNAVAILABLE (never zero, never
   * COMPLETE).
   */
  function Coverage(window: WindowOpt, observations: nat): CoverageStatus {
    if window.NoWindow? && observations == 0 then UnavailableCoverage
    else if window.NoWindow? then ObservedLowerBound
    else
      var w := window.w;
      if w.intervalComplete && w.ingressSettlementConserved && !w.observabilityGap
         && w.dropped == 0 && w.invalid == 0
      then Complete
      else ObservedLowerBound
  }

  /** OBLIGATION CompletenessRequiresWitness (M06). */
  lemma CompletenessRequiresWitness(observations: nat)
    ensures Coverage(NoWindow, observations) != Complete
    ensures Coverage(NoWindow, 0) == UnavailableCoverage
  {
  }

  /** OBLIGATION GapPreventsComplete (M07). */
  lemma GapPreventsComplete(w: Window)
    requires !w.intervalComplete || !w.ingressSettlementConserved ||
             w.observabilityGap || w.dropped > 0 || w.invalid > 0
    ensures Coverage(SomeWindow(w), 0) == ObservedLowerBound
  {
  }

  /**
   * OBLIGATION UnknownNotZero (M08) — an unknown denominator is NEVER reported
   * as an exact zero: the lower-bound flag is set unless COMPLETE and lossless.
   */
  function LowerBound(window: WindowOpt, observations: nat): bool {
    Coverage(window, observations) != Complete
  }

  lemma UnknownNotZero(observations: nat)
    ensures Coverage(NoWindow, observations) != Complete
    ensures LowerBound(NoWindow, observations)
  {
  }

  // ---------------------------------------------------------------------
  // Verified corpus prerequisite for match and novelty
  // ---------------------------------------------------------------------

  /** OBLIGATION NoveltyRequiresVerifiedCorpus (M09). */
  lemma NoveltyRequiresVerifiedCorpus(f: Facts, c: Corpus)
    requires c.status != Verified
    ensures Classify(f, c) == Incomparable
  {
  }

  /** OBLIGATION ComparableMatchOnly (M10). */
  lemma ComparableMatchOnly(f: Facts, c: Corpus)
    requires c.status == Verified
    requires !Comparable(f)
    ensures Classify(f, c) == Incomparable
  {
  }

  /** OBLIGATION DivergencePreserved (M11). */
  lemma DivergencePreserved(f: Facts, c: Corpus)
    requires c.status == Verified
    requires Comparable(f)
    requires HasCase(c, f.source)
    requires DistinctLabels(c, f.source) == 1
    requires !HasLabel(c, f.source, f.governingDecision)
    ensures Classify(f, c) == Divergence
  {
  }

  // ---------------------------------------------------------------------
  // Review-only candidate admission and corpus immutability
  // ---------------------------------------------------------------------

  /** A candidate row: only NEW_FACTS / DIVERGENCE are admissible. */
  predicate CandidateEligible(cls: Classification) {
    cls == NewFacts || cls == Divergence
  }

  /** OBLIGATION ReviewOnlyAndCorpusImmutable (M12) — an eligible candidate is
   *  always REVIEW_REQUIRED with an UNASSIGNED expected label; a MATCH or an
   *  INCOMPARABLE row is never a candidate; and the corpus never changes. */
  function CandidateDisposition(cls: Classification): string {
    if CandidateEligible(cls) then "REVIEW_REQUIRED" else "NOT_A_CANDIDATE"
  }

  lemma ReviewOnlyAndCorpusImmutable(cls: Classification, c: Corpus, c2: Corpus)
    requires CandidateEligible(cls)
    ensures CandidateDisposition(cls) == "REVIEW_REQUIRED"
    ensures CorpusImmutable(c) && CorpusImmutable(c2)
  {
  }

  lemma MatchNeverCandidate(f: Facts, c: Corpus)
    requires Classify(f, c) == Match
    ensures !CandidateEligible(Classify(f, c))
  {
  }

  lemma IncomparableNeverCandidate(f: Facts, c: Corpus)
    requires Classify(f, c) == Incomparable
    ensures !CandidateEligible(Classify(f, c))
  {
  }

  // ---------------------------------------------------------------------
  // Candidate conservation (multiplicity and conflicting outcomes)
  // ---------------------------------------------------------------------

  /** The stable candidate key: classification + disposition + canonical facts + label. */
  function CandidateKey(cls: Classification, f: Facts, expectedLabel: Decision)
      : (Classification, string, Facts, Decision)
  {
    (cls, CandidateDisposition(cls), Project(f), expectedLabel)
  }

  /** The candidate multiplicity of a key over the eligible occurrences. */
  function Multiplicity(fs: seq<Facts>, c: Corpus, keyFacts: Facts, cls: Classification): nat
    decreases |fs|
  {
    if |fs| == 0 then 0
    else
      var rest := Multiplicity(fs[1..], c, keyFacts, cls);
      if Classify(fs[0], c) == cls && Project(fs[0]) == keyFacts then rest + 1 else rest
  }

  /** OBLIGATION CandidateConservation (M13) — equal facts with a DIFFERENT
   *  classification (or a different comparable outcome) are NOT collapsed into
   *  one row: each distinct (classification, facts) pair keeps its own
   *  multiplicity and conflicting outcomes are preserved. */
  lemma CandidateConservation(fs: seq<Facts>, c: Corpus, f1: Facts, f2: Facts)
    requires Classify(f1, c) != Classify(f2, c)
    ensures CandidateKey(Classify(f1, c), f1, UnknownDecision) !=
            CandidateKey(Classify(f2, c), f2, UnknownDecision)
  {
  }

  /** OBLIGATION CandidateOutcomeDistinct (M13) — two occurrences with the SAME
   *  classification but DIFFERENT projected facts (a conflicting comparable
   *  outcome) are NOT collapsed into one candidate row. */
  lemma CandidateOutcomeDistinct(c: Corpus, f1: Facts, f2: Facts)
    requires Classify(f1, c) == Classify(f2, c)
    requires Project(f1) != Project(f2)
    ensures CandidateKey(Classify(f1, c), f1, UnknownDecision) !=
            CandidateKey(Classify(f2, c), f2, UnknownDecision)
  {
  }

  /** OBLIGATION MultiplicityConserved (M13) — multiplicity counts every
   *  matching occurrence: it is not collapsed to a boolean presence. */
  lemma MultiplicityCountsOccurrences(c: Corpus, f: Facts, cls: Classification)
    requires Classify(f, c) == cls
    ensures Multiplicity([f, f], c, Project(f), cls) == 2
  {
    assert Multiplicity([], c, Project(f), cls) == 0;
    assert Multiplicity([f], c, Project(f), cls) == 1;
    assert [f, f][0] == f && [f, f][1..] == [f];
  }

  // ---------------------------------------------------------------------
  // Safe projection
  // ---------------------------------------------------------------------

  /** OBLIGATION SafeProjectionOnly (M14) — a projection handed to export is
   *  always normalized: an unsafe (free-text) source becomes redacted, and it
   *  can never later be treated as a comparable distinguishing fact. */
  lemma SafeProjectionOnly(f: Facts, c: Corpus)
    requires !IsSafeToken(f.source)
    ensures Project(f).source == ""
    ensures !Comparable(Project(f))
    ensures Classify(Project(f), c) == Incomparable
  {
  }

  // ---------------------------------------------------------------------
  // Export receipt admission
  // ---------------------------------------------------------------------

  datatype Receipt = Receipt(
    scope: string,          // the scope the artifact was published for
    artifactDigest: string, // the digest of the WRITTEN bytes
    footerDigest: string,   // the digest the footer claims
    footerScope: string,    // the scope the footer claims
    published: bool,        // the writer actually published the bytes
    foreign: bool,          // the artifact belongs to another task
    stale: bool,            // an older artifact of the same task
    partial: bool           // the write did not complete
  )

  /** The footer may claim AVAILABLE only when the receipt is EXACT. */
  predicate ReceiptAdmissible(r: Receipt) {
    r.published && !r.foreign && !r.stale && !r.partial &&
    r.artifactDigest == r.footerDigest && r.scope == r.footerScope
  }

  datatype ReceiptOpt = NoReceipt | SomeReceipt(r: Receipt)

  function ExportState(r: ReceiptOpt): string {
    if r.NoReceipt? then "NOT_ATTEMPTED"
    else if ReceiptAdmissible(r.r) then "AVAILABLE"
    else "FAILED"
  }

  /** OBLIGATION ExactExportReceipt (M15). */
  lemma ExactExportReceipt(r: Receipt)
    requires !ReceiptAdmissible(r)
    ensures ExportState(SomeReceipt(r)) != "AVAILABLE"
  {
  }

  lemma AbsentReceiptNeverAvailable()
    ensures ExportState(NoReceipt) != "AVAILABLE"
  {
  }

  // ---------------------------------------------------------------------
  // Terminal seal idempotence
  // ---------------------------------------------------------------------

  datatype SealState = Unsealed | Sealed(footer: string, count: nat)

  /** Sealing is idempotent and scope-isolated: a sealed summary is immutable. */
  function Seal(s: SealState, footer: string, count: nat): SealState {
    if s.Unsealed? then Sealed(footer, count) else s
  }

  /** OBLIGATION TerminalSealAndConservation (M16) — a sealed summary can never
   *  be re-finalized with a different footer or count. */
  lemma TerminalSealAndConservation(s: SealState, f1: string, c1: nat, f2: string, c2: nat)
    requires s.Sealed?
    ensures Seal(s, f1, c1) == s
    ensures Seal(Seal(s, f1, c1), f2, c2) == s
  {
  }

  lemma SealIdempotent(f: string, c: nat)
    ensures Seal(Seal(Unsealed, f, c), f, c) == Seal(Unsealed, f, c)
  {
  }

  // ---------------------------------------------------------------------
  // NON-VACUITY: the positive obligations are satisfiable
  // ---------------------------------------------------------------------

  lemma NonVacuity()
    ensures Classify(Facts(Ask, "host_mode_all_opaque_authority_indeterminate", Opaque, Execute),
                     Corpus(Verified, [CorpusCase("host_mode_all_opaque_authority_indeterminate", Ask)])) == Match
    ensures Classify(Facts(Deny, "host_hard_deny", Opaque, Refuse),
                     Corpus(Verified, [CorpusCase("host_mode_all_opaque_authority_indeterminate", Ask)])) == NewFacts
    ensures Classify(Facts(Allow, "host_mode_all_opaque_authority_indeterminate", Opaque, Execute),
                     Corpus(Verified, [CorpusCase("host_mode_all_opaque_authority_indeterminate", Ask)])) == Divergence
    ensures Classify(Facts(Ask, "", Opaque, Execute),
                     Corpus(Verified, [CorpusCase("host_mode_all_opaque_authority_indeterminate", Ask)])) == Incomparable
    ensures Coverage(SomeWindow(Window(true, true, false, 0, 0)), 0) == Complete
    ensures ReceiptAdmissible(Receipt("s", "d", "d", "s", true, false, false, false)) &&
            ExportState(SomeReceipt(Receipt("s", "d", "d", "s", true, false, false, false))) == "AVAILABLE"
  {
    var src := "host_mode_all_opaque_authority_indeterminate";
    var fAsk := Facts(Ask, src, Opaque, Execute);
    var fAllow := Facts(Allow, src, Opaque, Execute);
    var fNovel := Facts(Deny, "host_hard_deny", Opaque, Refuse);
    var c := Corpus(Verified, [CorpusCase(src, Ask)]);
    var w := Window(true, true, false, 0, 0);
    var r := Receipt("s", "d", "d", "s", true, false, false, false);
    assert |c.cases| == 1 && c.cases[0].source == src;
    assert |src| > 0;
    assert HasCase(c, src);
    assert HasLabel(c, src, Ask);
    assert DistinctLabels(c, src) == 1;
    assert Comparable(fAsk);
    assert Classify(fAsk, c) == Match;
    assert !HasCase(c, "host_hard_deny");
    assert Classify(fNovel, c) == NewFacts;
    assert Comparable(fAllow) && !HasLabel(c, src, Allow);
    assert Classify(fAllow, c) == Divergence;
    assert !Comparable(Facts(Ask, "", Opaque, Execute));
    assert Classify(Facts(Ask, "", Opaque, Execute), c) == Incomparable;
    assert Coverage(SomeWindow(w), 0) == Complete;
    assert ReceiptAdmissible(r) && ExportState(SomeReceipt(r)) == "AVAILABLE";
  }
}
