// ACT-CLINEMM-VE-BRQ-02 — BASELINE-RELATIVE QUALIFICATION: PURE FORMAL DECISION MODEL
//
// Development-only, machine-checked formal contract. This file is NOT a runtime
// dependency and it is NOT the production implementation: the production owner
// remains an incumbent TypeScript pure decision module (BRQ-04 correspondence).
//
// Three relations:
//   R1 Classify   — what two observations can legitimately establish.
//   R2 AdmitCredit— whether a comparison result can satisfy a specifically
//                   authorized obligation (absolute vs committed non-regression).
//   R3 Step       — whether an authorized transition establishes or supersedes
//                   the immutable baseline epoch.
//
// DOMAIN NOTES (declared, not proved here)
//   * Identities (RepoId, SubjectId, DefinitionId, RunnerId, invocation/binding
//     identifiers, signature text) are OPAQUE MODEL VALUES: equality is equality
//     of model values, not cryptographic authenticity.
//   * Observation facts (completeness, terminal state, compatibility, stability,
//     authorization records, trust anchors) are MODEL INPUTS. Dafny observes no
//     runner, no manifest anchor and no OS process. Establishing those facts in
//     production is BRQ-03/BRQ-04, not this ACT.
//   * The model is TOTAL over its typed input domain: invalid, incomplete,
//     incomparable and duplicated observations are all representable and are
//     classified fail-closed; none of them is rejected by an undefined case.
//   * JUnit parsing, structured per-case extraction, I/O, process isolation and
//     cryptographic anchoring are NOT modelled and NOT proved here.

datatype Role = Baseline | Subject

datatype RepoId = RepoId(s: string)
datatype SubjectId = SubjectId(commitOid: string, treeOid: string, contentDigest: string)
// Opaque evidence identity of ONE specific observation. Source-revision equality
// alone does not identify a specific observation; this abstract identity binds
// the exact admitted observation. Authenticity/content correspondence of this
// opaque id remain BRQ-03/BRQ-04 premises.
datatype ObservationId = ObservationId(s: string)
datatype DefinitionId = DefinitionId(family: string, checkId: string, definitionDigest: string)
datatype RunnerId = RunnerId(executableDigest: string, runtimeVersion: string)

datatype Completeness = Complete | Incomplete(reason: string)

datatype TerminalState =
  | TermExit(code: int)
  | TermTimeout
  | TermCancelled
  | TermRunnerError
  | TermUnavailable
  | TermContradictory

datatype Compatibility = Compatible | Incompatible | UnknownCompat
datatype Stability = Stable | Unstable | UnknownStability

// Evidence provenance / anchoring and observation validation are MODEL INPUTS
// (premises), never cryptographic or OS observations proved here. BRQ-03 owns
// establishing a distinct VALIDATED observation path that can admit a genuine
// completed FAILING observation for comparison WITHOUT granting absolute-pass
// credit.
datatype AnchorState = HostAnchored | Unanchored | UnknownAnchor
datatype ValidationState = ValidatedObservation | UnvalidatedObservation | UnknownValidation

// A bounded, independently chosen failure signature. Unknown equivalence is NOT
// inequality: it is modelled as an explicit UnknownSig, never as a distinct text.
datatype Signature = KnownSig(text: string) | UnknownSig

datatype Outcome =
  | Pass
  | Fail(sig: Signature)
  | Skip
  | Error

datatype CaseEntry = CaseEntry(caseId: string, outcome: Outcome)

// One observation of one structured test family. `cases` is a RAW SEQUENCE so a
// duplicate case key stays representable (and is rejected at the admission
// predicate, never coalesced by a lossy map construction).
datatype Observation = Observation(
  role: Role,
  repoId: RepoId,
  subjectId: SubjectId,
  defId: DefinitionId,
  runner: RunnerId,
  policyRev: string,
  oracleEnv: string,
  obsId: ObservationId,
  invocationId: string,
  taskId: string,
  sessionId: string,
  obligationId: string,
  requestRevision: nat,
  baselineEpoch: nat,
  completeness: Completeness,
  terminal: TerminalState,
  compat: Compatibility,
  stability: Stability,
  anchor: AnchorState,
  validation: ValidationState,
  cases: seq<CaseEntry>
)

// Host-authorized comparison scope: the ordered identities and the independent
// invocation binding of the two roles. DIFFERENT baseline and subject source
// revisions are expected; matching source identity between the two roles is NOT
// required and is NOT modelled as a premise.
datatype ScopeAuth = ScopeAuth(
  repoId: RepoId,
  baselineSubject: SubjectId,
  currentSubject: SubjectId,
  defId: DefinitionId,
  runner: RunnerId,
  policyRev: string,
  oracleEnv: string,
  baselineEpoch: nat,
  baselineInvocation: string,
  subjectInvocation: string
)

// ---------------------------------------------------------------- basic shape

predicate UniqueIds(es: seq<CaseEntry>) {
  forall i, j | 0 <= i < j < |es| :: es[i].caseId != es[j].caseId
}

predicate SeenId(es: seq<CaseEntry>, c: string) {
  exists i | 0 <= i < |es| :: es[i].caseId == c
}

predicate ExecutedEntry(e: CaseEntry) {
  e.outcome.Pass? || e.outcome.Fail?
}

predicate ExecutedId(es: seq<CaseEntry>, c: string) {
  exists i | 0 <= i < |es| :: es[i].caseId == c && ExecutedEntry(es[i])
}

predicate AllExecuted(es: seq<CaseEntry>) {
  forall i | 0 <= i < |es| :: ExecutedEntry(es[i])
}

predicate RequiredUnique(required: seq<string>) {
  forall i, j | 0 <= i < j < |required| :: required[i] != required[j]
}

predicate InRequired(required: seq<string>, c: string) {
  exists i | 0 <= i < |required| :: required[i] == c
}

// Bounded v1 terminal/result consistency relation for the narrowly observed Bun
// runner family (NOT a universal runner law):
//   * a complete, fully-executed observation with NO executed test failure must
//     carry exit code 0;
//   * a complete, fully-executed observation WITH at least one executed test
//     failure must carry exit code 1.
// Any other exit code and every non-exit terminal state (timeout / cancelled /
// runner error / unavailable / contradictory) fails closed. A known
// terminal/result contradiction can never be admissible.
predicate HasExecutedFailure(es: seq<CaseEntry>) {
  exists i | 0 <= i < |es| :: es[i].outcome.Fail?
}

predicate TerminalConsistent(t: TerminalState, es: seq<CaseEntry>) {
  match t
  case TermExit(code) => if HasExecutedFailure(es) then code == 1 else code == 0
  case _ => false
}

// ------------------------------------------------------- R1: admissibility

// Two observations are comparable when they describe the SAME admitted check
// definition under the SAME runner/policy/oracle contract, are both complete and
// terminal, are explicitly role-ordered and carry no duplicate/ambiguous case key.
predicate Comparable(b: Observation, s: Observation) {
  b.role == Baseline && s.role == Subject &&
  b.repoId == s.repoId && b.defId == s.defId && b.runner == s.runner &&
  b.policyRev == s.policyRev && b.oracleEnv == s.oracleEnv &&
  b.completeness.Complete? && s.completeness.Complete? &&
  TerminalConsistent(b.terminal, b.cases) && TerminalConsistent(s.terminal, s.cases) &&
  b.compat == Compatible && s.compat == Compatible &&
  b.stability == Stable && s.stability == Stable &&
  b.anchor == HostAnchored && s.anchor == HostAnchored &&
  b.validation == ValidatedObservation && s.validation == ValidatedObservation &&
  UniqueIds(b.cases) && UniqueIds(s.cases)
}

// Both observations must match their RESPECTIVE authorized identities.
predicate MatchesScopeAuth(b: Observation, s: Observation, a: ScopeAuth) {
  b.repoId == a.repoId && s.repoId == a.repoId &&
  b.defId == a.defId && s.defId == a.defId &&
  b.runner == a.runner && s.runner == a.runner &&
  b.policyRev == a.policyRev && s.policyRev == a.policyRev &&
  b.oracleEnv == a.oracleEnv && s.oracleEnv == a.oracleEnv &&
  b.subjectId == a.baselineSubject && s.subjectId == a.currentSubject &&
  b.baselineEpoch == a.baselineEpoch && s.baselineEpoch == a.baselineEpoch &&
  b.invocationId == a.baselineInvocation && s.invocationId == a.subjectInvocation &&
  a.baselineInvocation != a.subjectInvocation
}

// Required-case inventory conservation against the AUTHORITATIVE baseline
// inventory. `required` is the authorized selection scope; `admitsNewCases`
// distinguishes a closed inventory from an authorized additive expansion.
//
//   * the authorized required universe equals the COMPLETE validated baseline
//     case inventory (no unexplained extra baseline case, no silent narrowing);
//   * every required case is EXECUTED in both observations;
//   * every baseline case and every candidate case is executed (no SKIP / ERROR);
//   * a closed inventory admits no unapproved candidate case; an authorized
//     additive extension may only ADD cases, never remove a required one.
predicate InventoryConserved(
  b: Observation,
  s: Observation,
  required: seq<string>,
  admitsNewCases: bool
) {
  |required| > 0 &&
  RequiredUnique(required) &&
  // no unexplained extra baseline case: every baseline case belongs to required
  (forall i | 0 <= i < |b.cases| :: InRequired(required, b.cases[i].caseId)) &&
  // every required case exists and is executed in the baseline
  (forall i | 0 <= i < |required| :: ExecutedId(b.cases, required[i])) &&
  AllExecuted(b.cases) &&
  // every required case is executed in the candidate
  (forall i | 0 <= i < |required| :: ExecutedId(s.cases, required[i])) &&
  AllExecuted(s.cases) &&
  // closed inventory: every candidate case is in the required universe;
  // authorized expansion: additional candidate cases are allowed (additive only)
  (admitsNewCases || (forall i | 0 <= i < |s.cases| :: InRequired(required, s.cases[i].caseId)))
}

// The full admissibility predicate of R1. Every unsupported or unknown premise
// leaves this predicate FALSE, which the classifier maps to INDETERMINATE.
predicate Admissible(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
) {
  Comparable(b, s) && MatchesScopeAuth(b, s, a) &&
  InventoryConserved(b, s, required, admitsNewCases)
}

// ------------------------------------------------------- failure equivalence

function SigOf(o: Outcome): Signature {
  match o
  case Fail(sig) => sig
  case _ => UnknownSig
}

// Same case identity AND known canonical signature equality. A KnownSig on one
// side against UnknownSig on the other is NOT equality and NOT inequality.
function EqOutcome(bo: Outcome, sig: Signature): bool {
  if !sig.KnownSig? then false
  else if !bo.Fail? then false
  else if !bo.sig.KnownSig? then false
  else sig.text == bo.sig.text
}

// Demonstrably non-equivalent for a baseline entry: the baseline entry is not a
// failure at all, or its KNOWN signature demonstrably differs.
function NovelOutcome(bo: Outcome, sig: Signature): bool {
  if !bo.Fail? then true
  else if !bo.sig.KnownSig? then false
  else if !sig.KnownSig? then false
  else sig.text != bo.sig.text
}

// The subject failure (caseId c, signature sig) is an equivalent historical
// baseline failure.
predicate EqRel(b: seq<CaseEntry>, c: string, sig: Signature) {
  exists i | 0 <= i < |b| :: b[i].caseId == c && EqOutcome(b[i].outcome, sig)
}

// The subject failure is demonstrably novel / non-equivalent: the case is absent
// from the baseline, or the baseline case is not a failure, or both signatures
// are known and differ.
predicate NovelRel(b: seq<CaseEntry>, c: string, sig: Signature) {
  (!SeenId(b, c)) ||
  (exists i | 0 <= i < |b| :: b[i].caseId == c && NovelOutcome(b[i].outcome, sig))
}

// Equivalence is UNKNOWN: a baseline failure exists on that case but neither
// known equality nor demonstrable non-equivalence has been established.
predicate UnknownRel(b: seq<CaseEntry>, c: string, sig: Signature) {
  SeenId(b, c) && !EqRel(b, c, sig) && !NovelRel(b, c, sig)
}

predicate SubjectFails(s: seq<CaseEntry>) {
  HasExecutedFailure(s)
}

predicate SubjectHasUnknownEquivalence(b: seq<CaseEntry>, s: seq<CaseEntry>) {
  exists i | 0 <= i < |s| ::
    s[i].outcome.Fail? && UnknownRel(b, s[i].caseId, SigOf(s[i].outcome))
}

predicate SubjectHasNovelFailure(b: seq<CaseEntry>, s: seq<CaseEntry>) {
  exists i | 0 <= i < |s| ::
    s[i].outcome.Fail? && NovelRel(b, s[i].caseId, SigOf(s[i].outcome))
}

predicate SubjectAllHistorical(b: seq<CaseEntry>, s: seq<CaseEntry>) {
  forall i | 0 <= i < |s| ::
    s[i].outcome.Fail? ==> EqRel(b, s[i].caseId, SigOf(s[i].outcome))
}

// ------------------------------------------------------- R1: classification

datatype Result = RPass | RBaselinePreserved | RRegression | RIndeterminate

// The EXECUTABLE decision, in the ordered specification of the frozen contract:
//   1. admissibility/comparability first (fail closed);
//   2. clean subject -> PASS;
//   3. any unresolved necessary equivalence -> INDETERMINATE (conservative v1);
//   4. any demonstrably novel/non-equivalent failure -> REGRESSION;
//   5. otherwise a nonempty set of equivalent historical failures -> BASELINE_PRESERVED.
function Classify(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
): Result {
  if !Admissible(b, s, a, required, admitsNewCases) then RIndeterminate
  else if !SubjectFails(s.cases) then RPass
  else if SubjectHasUnknownEquivalence(b.cases, s.cases) then RIndeterminate
  else if SubjectHasNovelFailure(b.cases, s.cases) then RRegression
  else RBaselinePreserved
}

// The INDEPENDENT semantic specification predicates. They are stated from the
// frozen contract, not from the implementation, and the theorem family proves
// the correspondence in both directions over the admitted domain.
predicate SpecPass(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
) {
  Admissible(b, s, a, required, admitsNewCases) && !SubjectFails(s.cases)
}

predicate SpecBaselinePreserved(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
) {
  Admissible(b, s, a, required, admitsNewCases) &&
  SubjectFails(s.cases) && SubjectAllHistorical(b.cases, s.cases)
}

predicate SpecRegression(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
) {
  Admissible(b, s, a, required, admitsNewCases) &&
  SubjectHasNovelFailure(b.cases, s.cases) &&
  !SubjectHasUnknownEquivalence(b.cases, s.cases)
}

predicate SpecIndeterminate(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
) {
  !Admissible(b, s, a, required, admitsNewCases) ||
  (Admissible(b, s, a, required, admitsNewCases) &&
   SubjectFails(s.cases) &&
   SubjectHasUnknownEquivalence(b.cases, s.cases))
}

// ------------------------------------------------------- P01..P04: support

// Exact one of EqRel / NovelRel / UnknownRel holds for any (baseline, case id,
// signature) triple over a UNIQUE-keyed baseline sequence.
lemma FailureTrichotomy(b: seq<CaseEntry>, c: string, sig: Signature)
  requires UniqueIds(b)
  ensures EqRel(b, c, sig) || NovelRel(b, c, sig) || UnknownRel(b, c, sig)
  ensures !(EqRel(b, c, sig) && NovelRel(b, c, sig))
  ensures !(EqRel(b, c, sig) && UnknownRel(b, c, sig))
  ensures !(NovelRel(b, c, sig) && UnknownRel(b, c, sig))
{
  if !SeenId(b, c) {
    assert NovelRel(b, c, sig);
    assert !EqRel(b, c, sig);
    assert !UnknownRel(b, c, sig);
  } else {
    var i0 :| 0 <= i0 < |b| && b[i0].caseId == c;
    UniqueIdAt(b, i0);
    var eq := EqOutcome(b[i0].outcome, sig);
    var nov := NovelOutcome(b[i0].outcome, sig);
    assert EqRel(b, c, sig) <==> eq;
    assert NovelRel(b, c, sig) <==> nov;
    if b[i0].outcome.Pass? || b[i0].outcome.Skip? || b[i0].outcome.Error? {
      assert nov;
      assert !eq;
      assert NovelRel(b, c, sig);
      assert !EqRel(b, c, sig);
      assert SeenId(b, c);
      assert !UnknownRel(b, c, sig);
    } else {
      var bsig := b[i0].outcome.sig;
      if sig.KnownSig? && bsig.KnownSig? {
        if sig.text == bsig.text {
          assert eq;
          assert !nov;
          assert EqRel(b, c, sig);
          assert !NovelRel(b, c, sig);
          assert !UnknownRel(b, c, sig);
        } else {
          assert !eq;
          assert nov;
          assert NovelRel(b, c, sig);
          assert !EqRel(b, c, sig);
          assert !UnknownRel(b, c, sig);
        }
      } else {
        assert !eq;
        assert !nov;
        assert !EqRel(b, c, sig);
        assert !NovelRel(b, c, sig);
        assert UnknownRel(b, c, sig);
      }
    }
  }
}

// With unique keys, the entry at index i0 is the ONLY entry carrying that case id.
lemma UniqueIdAt(b: seq<CaseEntry>, i0: int)
  requires UniqueIds(b)
  requires 0 <= i0 < |b|
  ensures forall j | 0 <= j < |b| :: b[j].caseId == b[i0].caseId ==> j == i0
{
  forall j | 0 <= j < |b| && b[j].caseId == b[i0].caseId
    ensures j == i0
  {
    if j != i0 && j < i0 {
      assert b[j].caseId != b[i0].caseId;
    }
    if j != i0 && i0 < j {
      assert b[i0].caseId != b[j].caseId;
    }
  }
}

lemma EqRelUnique(b: seq<CaseEntry>, c: string, sig: Signature, i0: int)
  requires 0 <= i0 < |b| && b[i0].caseId == c
  requires UniqueIds(b)
  ensures EqRel(b, c, sig) <==> EqOutcome(b[i0].outcome, sig)
{
  if EqRel(b, c, sig) {
    var i :| 0 <= i < |b| && b[i].caseId == c && EqOutcome(b[i].outcome, sig);
    UniqueIdAt(b, i0);
    assert i == i0;
  }
  if EqOutcome(b[i0].outcome, sig) {
    assert EqRel(b, c, sig);
  }
}

lemma NovelRelUnique(b: seq<CaseEntry>, c: string, sig: Signature, i0: int)
  requires 0 <= i0 < |b| && b[i0].caseId == c
  requires UniqueIds(b)
  ensures NovelRel(b, c, sig) <==> NovelOutcome(b[i0].outcome, sig)
{
  if NovelRel(b, c, sig) {
    assert SeenId(b, c);
    var i :| 0 <= i < |b| && b[i].caseId == c && NovelOutcome(b[i].outcome, sig);
    UniqueIdAt(b, i0);
    assert i == i0;
  }
  if NovelOutcome(b[i0].outcome, sig) {
    assert NovelRel(b, c, sig);
  }
}

// A wholly historical subject failure set has neither an unknown nor a novel
// failure relation.
lemma AllHistoricalNoUnknownNorNovel(b: seq<CaseEntry>, s: seq<CaseEntry>)
  requires UniqueIds(b)
  ensures SubjectAllHistorical(b, s) ==> !SubjectHasUnknownEquivalence(b, s)
  ensures SubjectAllHistorical(b, s) ==> !SubjectHasNovelFailure(b, s)
{
  if SubjectAllHistorical(b, s) {
    if SubjectHasUnknownEquivalence(b, s) {
      var i :| 0 <= i < |s| &&
        s[i].outcome.Fail? && UnknownRel(b, s[i].caseId, SigOf(s[i].outcome));
      assert EqRel(b, s[i].caseId, SigOf(s[i].outcome));
      FailureTrichotomy(b, s[i].caseId, SigOf(s[i].outcome));
    }
    if SubjectHasNovelFailure(b, s) {
      var i :| 0 <= i < |s| &&
        s[i].outcome.Fail? && NovelRel(b, s[i].caseId, SigOf(s[i].outcome));
      assert EqRel(b, s[i].caseId, SigOf(s[i].outcome));
      FailureTrichotomy(b, s[i].caseId, SigOf(s[i].outcome));
    }
  }
}

// Absence of both unknown and novel failure relations makes every subject
// failure an equivalent historical failure.
lemma NoUnknownNoNovelIsAllHistorical(b: seq<CaseEntry>, s: seq<CaseEntry>)
  requires UniqueIds(b)
  ensures !SubjectHasUnknownEquivalence(b, s) && !SubjectHasNovelFailure(b, s)
    ==> SubjectAllHistorical(b, s)
{
  if !SubjectHasUnknownEquivalence(b, s) && !SubjectHasNovelFailure(b, s) {
    forall i | 0 <= i < |s| && s[i].outcome.Fail?
      ensures EqRel(b, s[i].caseId, SigOf(s[i].outcome))
    {
      FailureTrichotomy(b, s[i].caseId, SigOf(s[i].outcome));
    }
  }
}

// ------------------------------------------------------- BRQ-P01

// P01(a): the four independent semantic predicates PARTITION the domain:
// exactly one of them holds. Together with the total deterministic Classify
// function this is totality + determinism + mutual exclusivity.
lemma BRQ_P01_ClassificationPartition(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
)
  ensures SpecPass(b, s, a, required, admitsNewCases) ||
    SpecBaselinePreserved(b, s, a, required, admitsNewCases) ||
    SpecRegression(b, s, a, required, admitsNewCases) ||
    SpecIndeterminate(b, s, a, required, admitsNewCases)
  ensures !(SpecPass(b, s, a, required, admitsNewCases) &&
    SpecBaselinePreserved(b, s, a, required, admitsNewCases))
  ensures !(SpecPass(b, s, a, required, admitsNewCases) &&
    SpecRegression(b, s, a, required, admitsNewCases))
  ensures !(SpecPass(b, s, a, required, admitsNewCases) &&
    SpecIndeterminate(b, s, a, required, admitsNewCases))
  ensures !(SpecBaselinePreserved(b, s, a, required, admitsNewCases) &&
    SpecRegression(b, s, a, required, admitsNewCases))
  ensures !(SpecBaselinePreserved(b, s, a, required, admitsNewCases) &&
    SpecIndeterminate(b, s, a, required, admitsNewCases))
  ensures !(SpecRegression(b, s, a, required, admitsNewCases) &&
    SpecIndeterminate(b, s, a, required, admitsNewCases))
{
  var adm := Admissible(b, s, a, required, admitsNewCases);
  if !adm {
    assert SpecIndeterminate(b, s, a, required, admitsNewCases);
    assert !SpecPass(b, s, a, required, admitsNewCases);
    assert !SpecBaselinePreserved(b, s, a, required, admitsNewCases);
    assert !SpecRegression(b, s, a, required, admitsNewCases);
  } else {
    assert UniqueIds(b.cases);
    if !SubjectFails(s.cases) {
      assert SpecPass(b, s, a, required, admitsNewCases);
      assert !SpecBaselinePreserved(b, s, a, required, admitsNewCases);
      assert !SpecRegression(b, s, a, required, admitsNewCases);
      assert !SpecIndeterminate(b, s, a, required, admitsNewCases);
    } else if SubjectHasUnknownEquivalence(b.cases, s.cases) {
      assert SpecIndeterminate(b, s, a, required, admitsNewCases);
      assert !SpecPass(b, s, a, required, admitsNewCases);
      assert !SpecBaselinePreserved(b, s, a, required, admitsNewCases);
      assert !SpecRegression(b, s, a, required, admitsNewCases);
    } else if SubjectHasNovelFailure(b.cases, s.cases) {
      assert SpecRegression(b, s, a, required, admitsNewCases);
      assert !SpecPass(b, s, a, required, admitsNewCases);
      assert !SpecBaselinePreserved(b, s, a, required, admitsNewCases);
      assert !SpecIndeterminate(b, s, a, required, admitsNewCases);
      AllHistoricalNoUnknownNorNovel(b.cases, s.cases);
    } else {
      NoUnknownNoNovelIsAllHistorical(b.cases, s.cases);
      assert SpecBaselinePreserved(b, s, a, required, admitsNewCases);
      assert !SpecPass(b, s, a, required, admitsNewCases);
      assert !SpecRegression(b, s, a, required, admitsNewCases);
      assert !SpecIndeterminate(b, s, a, required, admitsNewCases);
    }
  }
}

// P01(b): every one of the four results corresponds EXACTLY to its independent
// semantic specification predicate (both directions).
lemma BRQ_P01_ClassificationCorrespondence(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
)
  ensures (Classify(b, s, a, required, admitsNewCases) == RPass)
    <==> SpecPass(b, s, a, required, admitsNewCases)
  ensures (Classify(b, s, a, required, admitsNewCases) == RBaselinePreserved)
    <==> SpecBaselinePreserved(b, s, a, required, admitsNewCases)
  ensures (Classify(b, s, a, required, admitsNewCases) == RRegression)
    <==> SpecRegression(b, s, a, required, admitsNewCases)
  ensures (Classify(b, s, a, required, admitsNewCases) == RIndeterminate)
    <==> SpecIndeterminate(b, s, a, required, admitsNewCases)
{
  var r := Classify(b, s, a, required, admitsNewCases);
  BRQ_P01_ClassificationPartition(b, s, a, required, admitsNewCases);
  if r == RPass {
    assert SpecPass(b, s, a, required, admitsNewCases);
  } else if r == RBaselinePreserved {
    assert SpecBaselinePreserved(b, s, a, required, admitsNewCases);
  } else if r == RRegression {
    assert SpecRegression(b, s, a, required, admitsNewCases);
  } else {
    assert SpecIndeterminate(b, s, a, required, admitsNewCases);
  }
}

// ------------------------------------------------------- BRQ-P02

// P02: PASS implies a nonempty admitted scope, a conserved/complete required
// inventory, genuinely executed SUBJECT cases that all pass, and the absence of
// subject failures. Conversely an admissible clean subject yields PASS.
lemma BRQ_P02_PassCharacterisation(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
)
  ensures (Classify(b, s, a, required, admitsNewCases) == RPass) ==>
    (|required| > 0 &&
     InventoryConserved(b, s, required, admitsNewCases) &&
     AllExecuted(s.cases) &&
     (forall i | 0 <= i < |s.cases| :: s.cases[i].outcome.Pass?) &&
     !SubjectFails(s.cases) &&
     s.completeness.Complete? && b.completeness.Complete?)
  ensures (Admissible(b, s, a, required, admitsNewCases) &&
     (forall i | 0 <= i < |s.cases| :: s.cases[i].outcome.Pass?))
    ==> Classify(b, s, a, required, admitsNewCases) == RPass
  ensures (Admissible(b, s, a, required, admitsNewCases) && !SubjectFails(s.cases))
    ==> Classify(b, s, a, required, admitsNewCases) == RPass
{
  if Classify(b, s, a, required, admitsNewCases) == RPass {
    assert Admissible(b, s, a, required, admitsNewCases);
    assert |required| > 0;
    assert InventoryConserved(b, s, required, admitsNewCases);
    assert AllExecuted(s.cases);
    assert !SubjectFails(s.cases);
    forall i | 0 <= i < |s.cases|
      ensures s.cases[i].outcome.Pass?
    {
      assert ExecutedEntry(s.cases[i]);
    }
  }
  if Admissible(b, s, a, required, admitsNewCases) &&
     (forall i | 0 <= i < |s.cases| :: s.cases[i].outcome.Pass?)
  {
    assert !SubjectFails(s.cases);
  }
}

// ------------------------------------------------------- BRQ-P03

// P03: BASELINE_PRESERVED iff an admissible comparable observation pair with a
// NONEMPTY subject failure set where EVERY subject failure is an equivalent
// admitted baseline failure under a conserved inventory. No failure-count rule
// appears anywhere in the definition; a strict subset of historical failures is
// admitted.
lemma BRQ_P03_BaselinePreservedCharacterisation(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
)
  ensures (Classify(b, s, a, required, admitsNewCases) == RBaselinePreserved) ==>
    (Admissible(b, s, a, required, admitsNewCases) &&
     InventoryConserved(b, s, required, admitsNewCases) &&
     SubjectFails(s.cases) &&
     SubjectAllHistorical(b.cases, s.cases) &&
     !SubjectHasUnknownEquivalence(b.cases, s.cases) &&
     !SubjectHasNovelFailure(b.cases, s.cases))
  ensures (Admissible(b, s, a, required, admitsNewCases) &&
     SubjectFails(s.cases) &&
     SubjectAllHistorical(b.cases, s.cases))
    ==> Classify(b, s, a, required, admitsNewCases) == RBaselinePreserved
  ensures (Admissible(b, s, a, required, admitsNewCases) &&
     SubjectFails(s.cases) &&
     !SubjectHasUnknownEquivalence(b.cases, s.cases) &&
     !SubjectHasNovelFailure(b.cases, s.cases))
    ==> Classify(b, s, a, required, admitsNewCases) == RBaselinePreserved
{
  if Classify(b, s, a, required, admitsNewCases) == RBaselinePreserved {
    assert Admissible(b, s, a, required, admitsNewCases);
    assert InventoryConserved(b, s, required, admitsNewCases);
    assert SubjectFails(s.cases);
    assert !SubjectHasUnknownEquivalence(b.cases, s.cases);
    assert !SubjectHasNovelFailure(b.cases, s.cases);
    assert UniqueIds(b.cases);
    NoUnknownNoNovelIsAllHistorical(b.cases, s.cases);
    assert SubjectAllHistorical(b.cases, s.cases);
  }
  if Admissible(b, s, a, required, admitsNewCases) &&
     SubjectFails(s.cases) &&
     SubjectAllHistorical(b.cases, s.cases)
  {
    assert UniqueIds(b.cases);
    AllHistoricalNoUnknownNorNovel(b.cases, s.cases);
    assert !SubjectHasUnknownEquivalence(b.cases, s.cases);
    assert !SubjectHasNovelFailure(b.cases, s.cases);
  }
}

// ------------------------------------------------------- BRQ-P04

// P04: under established comparability and known required equivalence, a new
// failing case or a demonstrated non-equivalent signature implies REGRESSION,
// independent of the total failure count. Unknown equivalence and coverage loss
// cannot grant credit (they force INDETERMINATE through P01).
lemma BRQ_P04_NovelFailureRegression(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
)
  ensures (Admissible(b, s, a, required, admitsNewCases) &&
     SubjectHasNovelFailure(b.cases, s.cases) &&
     !SubjectHasUnknownEquivalence(b.cases, s.cases))
    ==> Classify(b, s, a, required, admitsNewCases) == RRegression
  ensures (Admissible(b, s, a, required, admitsNewCases) &&
     SubjectHasNovelFailure(b.cases, s.cases) &&
     SubjectHasUnknownEquivalence(b.cases, s.cases))
    ==> Classify(b, s, a, required, admitsNewCases) == RIndeterminate
  ensures (Admissible(b, s, a, required, admitsNewCases) &&
     SubjectHasNovelFailure(b.cases, s.cases))
    ==> Classify(b, s, a, required, admitsNewCases) != RBaselinePreserved
  ensures Classify(b, s, a, required, admitsNewCases) == RRegression ==>
    (Admissible(b, s, a, required, admitsNewCases) &&
     SubjectHasNovelFailure(b.cases, s.cases))
{
  if Classify(b, s, a, required, admitsNewCases) == RRegression {
    assert Admissible(b, s, a, required, admitsNewCases);
    assert !SubjectHasUnknownEquivalence(b.cases, s.cases);
    assert SubjectHasNovelFailure(b.cases, s.cases);
  }
}

// ------------------------------------------------------- P08 (R1 part)

// Permutation of a case sequence: the SAME MULTISET of entries, different order.
// Multiset equality is the honest meaning of an "equivalent reordering" and is
// what the pinned verifier decides without nested-quantifier blow-up.
predicate Perm(a: seq<CaseEntry>, b: seq<CaseEntry>) {
  multiset(a) == multiset(b)
}

lemma PermConcat(a: seq<CaseEntry>, b: seq<CaseEntry>)
  ensures multiset(a + b) == multiset(a) + multiset(b)
{
}

lemma PermStepCount(h: CaseEntry, rest: seq<CaseEntry>, x: CaseEntry)
  ensures multiset([h] + rest)[x] == (if h == x then 1 else 0) + multiset(rest)[x]
{
}

lemma PermCountDup(b: seq<CaseEntry>, i: int, j: int)
  requires 0 <= i < j < |b| && b[i] == b[j]
  ensures multiset(b)[b[i]] >= 2
{
  var x := b[i];
  assert b == b[..i] + [x] + b[i+1..j] + [x] + b[j+1..];
  PermConcat(b[..i] + [x], b[i+1..j] + [x] + b[j+1..]);
  PermConcat(b[..i], [x]);
  PermConcat(b[i+1..j], [x] + b[j+1..]);
  PermConcat([x], b[j+1..]);
}

lemma PermMemberOfMultiset(x: CaseEntry, es: seq<CaseEntry>)
  requires x in multiset(es)
  ensures exists i | 0 <= i < |es| :: es[i] == x
{
}

lemma PermCountNonneg(x: CaseEntry, es: seq<CaseEntry>)
  requires multiset(es)[x] >= 1
  ensures x in multiset(es)
{
}

lemma PermDupFromCount(es: seq<CaseEntry>, x: CaseEntry)
  requires multiset(es)[x] >= 2
  ensures exists k, l | 0 <= k < l < |es| :: es[k] == x && es[l] == x
{
  if |es| == 0 {
  } else {
    var h := es[0];
    var rest := es[1..];
    assert es == [h] + rest;
    PermStepCount(h, rest, x);
    if multiset(rest)[x] >= 2 {
      PermDupFromCount(rest, x);
      var k, l :| 0 <= k < l < |rest| && rest[k] == x && rest[l] == x;
      assert es[k+1] == x && es[l+1] == x;
    } else {
      assert h == x;
      assert multiset(rest)[x] >= 1;
      PermCountNonneg(x, rest);
      PermMemberOfMultiset(x, rest);
      var l :| 0 <= l < |rest| && rest[l] == x;
      assert es[0] == x && es[l+1] == x;
    }
  }
}

lemma PermUnique(a: seq<CaseEntry>, b: seq<CaseEntry>)
  requires Perm(a, b) && UniqueIds(a)
  ensures UniqueIds(b)
{
  forall i, j | 0 <= i < j < |b|
    ensures b[i].caseId != b[j].caseId
  {
    if b[i] == b[j] {
      PermCountDup(b, i, j);
      assert multiset(a)[b[i]] >= 2;
      PermDupFromCount(a, b[i]);
      var k, l :| 0 <= k < l < |a| && a[k] == b[i] && a[l] == b[i];
      assert a[k].caseId == a[l].caseId;
    } else {
      assert b[i] in multiset(b);
      assert b[j] in multiset(b);
      assert b[i] in multiset(a);
      assert b[j] in multiset(a);
      PermMemberOfMultiset(b[i], a);
      PermMemberOfMultiset(b[j], a);
      var k :| 0 <= k < |a| && a[k] == b[i];
      var l :| 0 <= l < |a| && a[l] == b[j];
      assert k != l;
      assert a[k].caseId == b[i].caseId;
      assert a[l].caseId == b[j].caseId;
      if k < l {
        assert a[k].caseId != a[l].caseId;
      } else {
        assert a[l].caseId != a[k].caseId;
      }
    }
  }
}

lemma PermSeenId(a: seq<CaseEntry>, b: seq<CaseEntry>, c: string)
  requires Perm(a, b)
  ensures SeenId(a, c) <==> SeenId(b, c)
{
  if SeenId(a, c) {
    var i :| 0 <= i < |a| && a[i].caseId == c;
    assert a[i] in multiset(a);
    assert a[i] in multiset(b);
    PermMemberOfMultiset(a[i], b);
    var j :| 0 <= j < |b| && b[j] == a[i];
    assert b[j].caseId == c;
  }
  if SeenId(b, c) {
    var j :| 0 <= j < |b| && b[j].caseId == c;
    assert b[j] in multiset(b);
    assert b[j] in multiset(a);
    PermMemberOfMultiset(b[j], a);
    var i :| 0 <= i < |a| && a[i] == b[j];
    assert a[i].caseId == c;
  }
}

lemma PermExistsSame(a: seq<CaseEntry>, b: seq<CaseEntry>, c: string, sig: Signature)
  requires Perm(a, b)
  ensures EqRel(a, c, sig) <==> EqRel(b, c, sig)
  ensures NovelRel(a, c, sig) <==> NovelRel(b, c, sig)
{
  PermSeenId(a, b, c);
  if EqRel(a, c, sig) {
    var i :| 0 <= i < |a| && a[i].caseId == c && EqOutcome(a[i].outcome, sig);
    assert a[i] in multiset(a);
    assert a[i] in multiset(b);
    PermMemberOfMultiset(a[i], b);
    var j :| 0 <= j < |b| && b[j] == a[i];
    assert b[j].caseId == c;
    assert EqOutcome(b[j].outcome, sig);
    assert EqRel(b, c, sig);
  }
  if EqRel(b, c, sig) {
    var j :| 0 <= j < |b| && b[j].caseId == c && EqOutcome(b[j].outcome, sig);
    assert b[j] in multiset(b);
    assert b[j] in multiset(a);
    PermMemberOfMultiset(b[j], a);
    var i :| 0 <= i < |a| && a[i] == b[j];
    assert a[i].caseId == c;
    assert EqOutcome(a[i].outcome, sig);
    assert EqRel(a, c, sig);
  }
  if NovelRel(a, c, sig) {
    if !SeenId(a, c) {
      assert !SeenId(b, c);
      assert NovelRel(b, c, sig);
    } else {
      var i :| 0 <= i < |a| && a[i].caseId == c && NovelOutcome(a[i].outcome, sig);
      assert a[i] in multiset(a);
      assert a[i] in multiset(b);
      PermMemberOfMultiset(a[i], b);
      var j :| 0 <= j < |b| && b[j] == a[i];
      assert b[j].caseId == c;
      assert NovelOutcome(b[j].outcome, sig);
      assert NovelRel(b, c, sig);
    }
  }
  if NovelRel(b, c, sig) {
    if !SeenId(b, c) {
      assert !SeenId(a, c);
      assert NovelRel(a, c, sig);
    } else {
      var j :| 0 <= j < |b| && b[j].caseId == c && NovelOutcome(b[j].outcome, sig);
      assert b[j] in multiset(b);
      assert b[j] in multiset(a);
      PermMemberOfMultiset(b[j], a);
      var i :| 0 <= i < |a| && a[i] == b[j];
      assert a[i].caseId == c;
      assert NovelOutcome(a[i].outcome, sig);
      assert NovelRel(a, c, sig);
    }
  }
}

lemma PermSym(a: seq<CaseEntry>, b: seq<CaseEntry>)
  requires Perm(a, b)
  ensures Perm(b, a)
{
}

lemma PermUniqueIff(a: seq<CaseEntry>, b: seq<CaseEntry>)
  requires Perm(a, b)
  ensures UniqueIds(a) <==> UniqueIds(b)
{
  if UniqueIds(a) {
    PermUnique(a, b);
  }
  if UniqueIds(b) {
    PermSym(a, b);
    PermUnique(b, a);
  }
}

lemma PermSubjectFails(s: seq<CaseEntry>, es: seq<CaseEntry>)
  requires Perm(s, es)
  ensures SubjectFails(s) <==> SubjectFails(es)
{
  if SubjectFails(s) {
    var i :| 0 <= i < |s| && s[i].outcome.Fail?;
    assert s[i] in multiset(s);
    assert s[i] in multiset(es);
    PermMemberOfMultiset(s[i], es);
    var j :| 0 <= j < |es| && es[j] == s[i];
    assert es[j].outcome.Fail?;
    assert SubjectFails(es);
  }
  if SubjectFails(es) {
    var j :| 0 <= j < |es| && es[j].outcome.Fail?;
    assert es[j] in multiset(es);
    assert es[j] in multiset(s);
    PermMemberOfMultiset(es[j], s);
    var i :| 0 <= i < |s| && s[i] == es[j];
    assert s[i].outcome.Fail?;
    assert SubjectFails(s);
  }
}

lemma PermTerminalConsistent(t: TerminalState, s: seq<CaseEntry>, es: seq<CaseEntry>)
  requires Perm(s, es)
  ensures TerminalConsistent(t, s) <==> TerminalConsistent(t, es)
{
  PermSubjectFails(s, es);
  assert HasExecutedFailure(s) <==> HasExecutedFailure(es);
  if t.TermExit? {
    assert TerminalConsistent(t, s) <==> TerminalConsistent(t, es);
  }
}

lemma PermHasUnknownEquivalence(b: seq<CaseEntry>, s: seq<CaseEntry>, es: seq<CaseEntry>)
  requires Perm(s, es)
  ensures SubjectHasUnknownEquivalence(b, s) <==> SubjectHasUnknownEquivalence(b, es)
{
  if SubjectHasUnknownEquivalence(b, s) {
    var i :| 0 <= i < |s| &&
      s[i].outcome.Fail? && UnknownRel(b, s[i].caseId, SigOf(s[i].outcome));
    assert s[i] in multiset(s);
    assert s[i] in multiset(es);
    PermMemberOfMultiset(s[i], es);
    var j :| 0 <= j < |es| && es[j] == s[i];
    assert es[j].outcome.Fail? && UnknownRel(b, es[j].caseId, SigOf(es[j].outcome));
    assert SubjectHasUnknownEquivalence(b, es);
  }
  if SubjectHasUnknownEquivalence(b, es) {
    var j :| 0 <= j < |es| &&
      es[j].outcome.Fail? && UnknownRel(b, es[j].caseId, SigOf(es[j].outcome));
    assert es[j] in multiset(es);
    assert es[j] in multiset(s);
    PermMemberOfMultiset(es[j], s);
    var i :| 0 <= i < |s| && s[i] == es[j];
    assert s[i].outcome.Fail? && UnknownRel(b, s[i].caseId, SigOf(s[i].outcome));
    assert SubjectHasUnknownEquivalence(b, s);
  }
}

lemma PermHasNovelFailure(b: seq<CaseEntry>, s: seq<CaseEntry>, es: seq<CaseEntry>)
  requires Perm(s, es)
  ensures SubjectHasNovelFailure(b, s) <==> SubjectHasNovelFailure(b, es)
{
  if SubjectHasNovelFailure(b, s) {
    var i :| 0 <= i < |s| &&
      s[i].outcome.Fail? && NovelRel(b, s[i].caseId, SigOf(s[i].outcome));
    assert s[i] in multiset(s);
    assert s[i] in multiset(es);
    PermMemberOfMultiset(s[i], es);
    var j :| 0 <= j < |es| && es[j] == s[i];
    assert es[j].outcome.Fail? && NovelRel(b, es[j].caseId, SigOf(es[j].outcome));
    assert SubjectHasNovelFailure(b, es);
  }
  if SubjectHasNovelFailure(b, es) {
    var j :| 0 <= j < |es| &&
      es[j].outcome.Fail? && NovelRel(b, es[j].caseId, SigOf(es[j].outcome));
    assert es[j] in multiset(es);
    assert es[j] in multiset(s);
    PermMemberOfMultiset(es[j], s);
    var i :| 0 <= i < |s| && s[i] == es[j];
    assert s[i].outcome.Fail? && NovelRel(b, s[i].caseId, SigOf(s[i].outcome));
    assert SubjectHasNovelFailure(b, s);
  }
}

lemma PermAllExecuted(s: seq<CaseEntry>, es: seq<CaseEntry>)
  requires Perm(s, es)
  ensures AllExecuted(s) <==> AllExecuted(es)
{
  if AllExecuted(s) {
    forall j | 0 <= j < |es|
      ensures ExecutedEntry(es[j])
    {
      assert es[j] in multiset(es);
      assert es[j] in multiset(s);
      PermMemberOfMultiset(es[j], s);
      var i :| 0 <= i < |s| && s[i] == es[j];
      assert ExecutedEntry(s[i]);
    }
  }
  if AllExecuted(es) {
    forall i | 0 <= i < |s|
      ensures ExecutedEntry(s[i])
    {
      assert s[i] in multiset(s);
      assert s[i] in multiset(es);
      PermMemberOfMultiset(s[i], es);
      var j :| 0 <= j < |es| && es[j] == s[i];
      assert ExecutedEntry(es[j]);
    }
  }
}

lemma PermExecutedId(es: seq<CaseEntry>, es2: seq<CaseEntry>, c: string)
  requires Perm(es, es2)
  ensures ExecutedId(es, c) <==> ExecutedId(es2, c)
{
  if ExecutedId(es, c) {
    var i :| 0 <= i < |es| && es[i].caseId == c && ExecutedEntry(es[i]);
    assert es[i] in multiset(es);
    assert es[i] in multiset(es2);
    PermMemberOfMultiset(es[i], es2);
    var j :| 0 <= j < |es2| && es2[j] == es[i];
    assert es2[j].caseId == c && ExecutedEntry(es2[j]);
    assert ExecutedId(es2, c);
  }
  if ExecutedId(es2, c) {
    var j :| 0 <= j < |es2| && es2[j].caseId == c && ExecutedEntry(es2[j]);
    assert es2[j] in multiset(es2);
    assert es2[j] in multiset(es);
    PermMemberOfMultiset(es2[j], es);
    var i :| 0 <= i < |es| && es[i] == es2[j];
    assert es[i].caseId == c && ExecutedEntry(es[i]);
    assert ExecutedId(es, c);
  }
}

lemma PermAllInRequired(s: seq<CaseEntry>, es: seq<CaseEntry>, required: seq<string>)
  requires Perm(s, es)
  ensures (forall i | 0 <= i < |s| :: InRequired(required, s[i].caseId))
    <==> (forall j | 0 <= j < |es| :: InRequired(required, es[j].caseId))
{
  if forall i | 0 <= i < |s| :: InRequired(required, s[i].caseId) {
    forall j | 0 <= j < |es|
      ensures InRequired(required, es[j].caseId)
    {
      assert es[j] in multiset(es);
      assert es[j] in multiset(s);
      PermMemberOfMultiset(es[j], s);
      var i :| 0 <= i < |s| && s[i] == es[j];
      assert InRequired(required, s[i].caseId);
    }
  }
  if forall j | 0 <= j < |es| :: InRequired(required, es[j].caseId) {
    forall i | 0 <= i < |s|
      ensures InRequired(required, s[i].caseId)
    {
      assert s[i] in multiset(s);
      assert s[i] in multiset(es);
      PermMemberOfMultiset(s[i], es);
      var j :| 0 <= j < |es| && es[j] == s[i];
      assert InRequired(required, es[j].caseId);
    }
  }
}

function WithCases(o: Observation, es: seq<CaseEntry>): Observation {
  Observation(o.role, o.repoId, o.subjectId, o.defId, o.runner, o.policyRev, o.oracleEnv,
    o.obsId, o.invocationId, o.taskId, o.sessionId, o.obligationId, o.requestRevision, o.baselineEpoch,
    o.completeness, o.terminal, o.compat, o.stability, o.anchor, o.validation, es)
}

// P08 (R1 part): equivalent reorderings of uniquely-keyed subject entries
// conserve the classification. Duplicate/ambiguous keys are rejected at
// admission, never coalesced.
lemma BRQ_P08_PermutationInvariance(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool,
  es: seq<CaseEntry>
)
  requires Perm(s.cases, es)
  ensures Classify(b, WithCases(s, es), a, required, admitsNewCases)
    == Classify(b, s, a, required, admitsNewCases)
{
  var s2 := WithCases(s, es);
  assert s2.cases == es;
  // The non-case fields are identical by construction.
  PermUniqueIff(s.cases, es);
  PermSubjectFails(s.cases, es);
  PermHasUnknownEquivalence(b.cases, s.cases, es);
  PermHasNovelFailure(b.cases, s.cases, es);
  PermAllExecuted(s.cases, es);
  assert AllExecuted(s.cases) <==> AllExecuted(es);
  PermExecutedId(s.cases, es, "");
  // Comparable: the only case-dependent conjunct is UniqueIds.
  assert Comparable(b, s2) <==> Comparable(b, s);
  // MatchesScopeAuth does not read `cases`.
  assert MatchesScopeAuth(b, s2, a) <==> MatchesScopeAuth(b, s, a);
  InventoryConservedInvariant(b, s, s2, es, required, admitsNewCases);
  assert Admissible(b, s2, a, required, admitsNewCases)
    <==> Admissible(b, s, a, required, admitsNewCases);
}

// Inventory conservation is invariant under permutation of the subject cases.
lemma InventoryConservedInvariant(
  b: Observation,
  s: Observation,
  s2: Observation,
  es: seq<CaseEntry>,
  required: seq<string>,
  admitsNewCases: bool
)
  requires Perm(s.cases, es)
  requires s2.cases == es
  requires s2.role == s.role && s2.repoId == s.repoId && s2.subjectId == s.subjectId &&
    s2.defId == s.defId && s2.runner == s.runner && s2.policyRev == s.policyRev &&
    s2.oracleEnv == s.oracleEnv && s2.obsId == s.obsId && s2.invocationId == s.invocationId &&
    s2.taskId == s.taskId && s2.sessionId == s.sessionId &&
    s2.obligationId == s.obligationId && s2.requestRevision == s.requestRevision &&
    s2.baselineEpoch == s.baselineEpoch && s2.completeness == s.completeness &&
    s2.terminal == s.terminal && s2.compat == s.compat && s2.stability == s.stability &&
    s2.anchor == s.anchor && s2.validation == s.validation
  ensures InventoryConserved(b, s, required, admitsNewCases)
    <==> InventoryConserved(b, s2, required, admitsNewCases)
{
  forall k | 0 <= k < |required|
    ensures ExecutedId(s.cases, required[k]) <==> ExecutedId(es, required[k])
  {
    PermExecutedId(s.cases, es, required[k]);
  }
  PermAllExecuted(s.cases, es);
  PermAllInRequired(s.cases, es, required);
}

// P08: duplicate/ambiguous subject or baseline case keys are REJECTED, not
// coalesced — the classifier fails closed to INDETERMINATE.
lemma BRQ_P08_DuplicateRejectedSubject(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
)
  requires !UniqueIds(s.cases)
  ensures Classify(b, s, a, required, admitsNewCases) == RIndeterminate
{
  assert !Comparable(b, s);
  assert !Admissible(b, s, a, required, admitsNewCases);
}

lemma BRQ_P08_DuplicateRejectedBaseline(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
)
  requires !UniqueIds(b.cases)
  ensures Classify(b, s, a, required, admitsNewCases) == RIndeterminate
{
  assert !Comparable(b, s);
  assert !Admissible(b, s, a, required, admitsNewCases);
}

// P08: a newly failing required case that is NOT an equivalent historical
// failure can never preserve baseline debt.
lemma BRQ_P08_NewFailureNotPreserved(
  b: Observation,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool,
  i: int
)
  requires 0 <= i < |s.cases|
  requires s.cases[i].outcome.Fail?
  requires NovelRel(b.cases, s.cases[i].caseId, SigOf(s.cases[i].outcome))
  ensures Classify(b, s, a, required, admitsNewCases) != RBaselinePreserved
{
  if Admissible(b, s, a, required, admitsNewCases) {
    assert SubjectHasNovelFailure(b.cases, s.cases);
    assert SubjectFails(s.cases);
    if SubjectHasUnknownEquivalence(b.cases, s.cases) {
      assert Classify(b, s, a, required, admitsNewCases) == RIndeterminate;
    } else {
      assert Classify(b, s, a, required, admitsNewCases) == RRegression;
    }
  } else {
    assert Classify(b, s, a, required, admitsNewCases) == RIndeterminate;
  }
}


// =====================================================================
// ACT-CLINEMM-VE-BRQ-02-C1 — COMPOSED BASELINE AND COMPARISON AUTHORITY
// =====================================================================
//
// R3 (authoritative lifecycle and current comparison) and R2 (single-source-of-
// authority relative credit) are recomposed so that non-regression credit
// requires the ONE current, immutable, authorized comparison of the established
// baseline observation against the authorized candidate observation under the
// authorized inventory and check policy.
//
// The independent incumbent absolute relation (AbsoluteEvidence) is unchanged:
// this model preserves absolute non-interference.

datatype ObligationKind = OKAbsolute | OKNonRegression

datatype AssuranceLevel = AssuranceLevel(n: nat)

datatype ObligationBinding = ObligationBinding(
  taskId: string,
  sessionId: string,
  obligationId: string,
  requestRevision: nat
)

datatype Obligation = Obligation(
  kind: ObligationKind,
  requiredAssurance: AssuranceLevel,
  binding: ObligationBinding
)

// ------------------------------------------------------- R3: baseline lifecycle

// An immutable established baseline record. `obsId` is the OPAQUE evidence
// identity of the exact admitted baseline observation (source-revision equality
// alone does not identify a specific observation). `required` is the immutable
// authoritative baseline case universe bound to this baseline record.
datatype BaselineContent = BaselineContent(
  role: Role,
  repoId: RepoId,
  subjectId: SubjectId,
  defId: DefinitionId,
  policyRev: string,
  obsId: ObservationId,
  required: seq<string>,
  authorizedObservation: bool,
  compatiblePolicy: bool
)

predicate BaselineWellFormed(c: BaselineContent) {
  c.role == Baseline && c.authorizedObservation && c.compatiblePolicy &&
  |c.required| > 0 && RequiredUnique(c.required)
}


// The ONE current authorized comparison (v1 bounded choice). It binds the
// current baseline epoch and the EXACT established baseline observation
// identity, the expected candidate source and its evaluation invocation, the
// selected definition/policy and the authorized required inventory + expansion
// policy, the obligation binding and the required assurance. `revision` is a
// monotonic comparison-authorization revision.
datatype ComparisonAuth = ComparisonAuth(
  revision: nat,
  scope: ScopeAuth,
  baselineObsId: ObservationId,
  required: seq<string>,
  admitsNewCases: bool,
  requiredAssurance: AssuranceLevel,
  binding: ObligationBinding
)

// A comparison authorization is well-formed for an admitted baseline when it
// is bound to that exact epoch/baseline observation/authorized inventory.
predicate ComparisonAuthWellFormed(content: BaselineContent, epoch: nat, auth: ComparisonAuth) {
  auth.scope.baselineEpoch == epoch &&
  auth.scope.repoId == content.repoId &&
  auth.scope.defId == content.defId &&
  auth.scope.policyRev == content.policyRev &&
  auth.scope.baselineSubject == content.subjectId &&
  auth.baselineObsId == content.obsId &&
  auth.required == content.required &&
  |auth.required| > 0 && RequiredUnique(auth.required) &&
  auth.scope.baselineInvocation != auth.scope.subjectInvocation
}

datatype ComparisonBinding = NoComparisonAuth | ComparisonAuthorized(auth: ComparisonAuth)

datatype BaselineState =
  | NoBaseline
  | Admitted(epoch: nat, baseline: BaselineContent, comparison: ComparisonBinding)

datatype LifecycleOp =
  | OpEstablish(content: BaselineContent, authorized: bool, hostOperator: bool)
  | OpReplace(content: BaselineContent, authorized: bool, hostOperator: bool)
  | OpAuthorizeComparison(auth: ComparisonAuth, authorized: bool, hostOperator: bool)
  | OpSupersedeComparison(auth: ComparisonAuth, authorized: bool, hostOperator: bool)
  | OpCandidateEvaluation(verdict: Result)
  | OpUnauthorized

// Can a monotonic supersession of an existing comparison binding proceed? It is
// permitted only over an EXISTING binding and only with a STRICTLY GREATER
// authorization revision.
predicate CanSupersede(cmp: ComparisonBinding, auth: ComparisonAuth) {
  match cmp
  case NoComparisonAuth => false
  case ComparisonAuthorized(prev) => auth.revision > prev.revision
}


// The pure baseline transition relation.
//   * Establish/replace: ONLY an explicitly authorized host/operator transition
//     with a well-formed admitted baseline changes the baseline; replacement
//     mints a fresh (strictly increasing) epoch and CLEARS the old comparison.
//   * Authorize comparison: only in an admitted epoch with NO existing
//     comparison binding, bound to that exact baseline, with the intended
//     (possibly DISTINCT) candidate identity. Invalid/unknown premise => no
//     change. A conflicting second authorization is refused until an explicit
//     authorized supersession.
//   * Supersede comparison: only an explicitly authorized monotonic successor
//     (strictly greater revision) over an existing binding; the old
//     authorization is invalid under the successor.
//   * Candidate evaluation/verdict — including PASS — NEVER changes state.
function Step(st: BaselineState, op: LifecycleOp): BaselineState {
  match st {
    case NoBaseline =>
      match op {
        case OpEstablish(content, authorized, hostOperator) =>
          if authorized && hostOperator && BaselineWellFormed(content) then
            Admitted(0, content, NoComparisonAuth)
          else st
        case _ => st
      }
    case Admitted(epoch, content, cmp) =>
      match op {
        case OpReplace(content2, authorized, hostOperator) =>
          if authorized && hostOperator && BaselineWellFormed(content2) then
            Admitted(epoch + 1, content2, NoComparisonAuth)
          else st
        case OpAuthorizeComparison(auth, authorized, hostOperator) =>
          if authorized && hostOperator && cmp.NoComparisonAuth? &&
             ComparisonAuthWellFormed(content, epoch, auth) then
            Admitted(epoch, content, ComparisonAuthorized(auth))
          else st
        case OpSupersedeComparison(auth, authorized, hostOperator) =>
          if authorized && hostOperator && ComparisonAuthWellFormed(content, epoch, auth) &&
             CanSupersede(cmp, auth) then
            Admitted(epoch, content, ComparisonAuthorized(auth))
          else st
        case _ => st
      }
  }
}


// ------------------------------------------------------- R2: credit admission

// The INCUMBENT absolute relation and its receipt authority, abstracted. The
// four flags are model INPUTS established by the incumbent gate; this proof
// conserves the composition boundary, not the incumbent implementation.
datatype AbsoluteEvidence = AbsoluteEvidence(
  relationHolds: bool,
  authorized: bool,
  current: bool,
  bound: bool
)

// A caller-supplied comparison outcome. It is never trusted on its own: the
// admission relation requires it to be DERIVED from the exact paired inputs
// under the AUTHORITY-OWNED inventory/policy.
datatype ComparisonClaim = ComparisonClaim(result: Result)

// A host-minted, explicitly committed non-regression authorization. It carries
// the FULL authorized comparison identity `auth`: the exact established baseline
// observation, the expected candidate source/evaluation, the authoritative
// required inventory + expansion policy, the obligation binding and the required
// assurance. `present` and `committed` distinguish an absent authorization from
// an explicit one.
datatype RelativeAuthorization = RelativeAuthorization(
  present: bool,
  committed: bool,
  auth: ComparisonAuth,
  providedAssurance: AssuranceLevel
)

datatype RefusalCause =
  | RCMissingAuthorization
  | RCDerivedResultMismatch
  | RCBindingMismatch
  | RCStaleEpoch
  | RCAssuranceMismatch
  | RCResultNotEligible
  | RCAbsoluteEvidenceNotValid

datatype Credit = CAbsolutePass | CNonRegressionCredit | CRefused(cause: RefusalCause)

// The relative credit context. There are NO independent caller-visible required
// inventory / expansion-policy fields: those are derived from the CURRENT STORED
// comparison authorization (authority-owned). `authorization` is a duplicate
// authorization value that must correspond EXACTLY to the stored authority.
datatype CreditContext = CreditContext(
  obligation: Obligation,
  baseline: Observation,
  subject: Observation,
  claim: ComparisonClaim,
  authorization: RelativeAuthorization,
  absolute: AbsoluteEvidence,
  state: BaselineState
)


// --------------------------------------------- R2: authority-owned derivation

// The authority-owned comparison authorization for this context: the CURRENT
// STORED comparison authorization when the state carries one, otherwise the
// supplied authorization (which the guard then refuses because no current stored
// binding exists / does not correspond).
function AuthAuthority(ctx: CreditContext): ComparisonAuth {
  match ctx.state {
    case Admitted(_, _, cmp) =>
      match cmp {
        case ComparisonAuthorized(a) => a
        case NoComparisonAuth => ctx.authorization.auth
      }
    case NoBaseline => ctx.authorization.auth
  }
}

// The pair-derived result, computed from the EXACT paired observations under the
// AUTHORITY-OWNED scope / required inventory / expansion policy — never an
// independent caller-visible value.
function DerivedResult(ctx: CreditContext): Result {
  Classify(ctx.baseline, ctx.subject, AuthAuthority(ctx).scope,
    AuthAuthority(ctx).required, AuthAuthority(ctx).admitsNewCases)
}

predicate Derived(ctx: CreditContext) {
  ctx.claim.result == DerivedResult(ctx)
}

predicate AssuranceSatisfied(req: AssuranceLevel, provided: AssuranceLevel) {
  provided.n >= req.n
}

// The current STORED comparison EXISTS and the supplied (duplicate)
// authorization corresponds EXACTLY to it (including the monotonic revision).
predicate CurrentComparisonMatches(ctx: CreditContext) {
  ctx.state.Admitted? &&
  ctx.state.comparison.ComparisonAuthorized? &&
  ctx.authorization.auth == ctx.state.comparison.auth
}

// The established baseline and current epoch are consistent with the supplied
// (== stored) authorization.
predicate EpochAndBaselineCurrent(ctx: CreditContext) {
  ctx.state.Admitted? &&
  ctx.state.epoch == ctx.authorization.auth.scope.baselineEpoch &&
  ComparisonAuthWellFormed(ctx.state.baseline, ctx.state.epoch, ctx.authorization.auth)
}

// Current-epoch premise: a current stored comparison that corresponds exactly to
// the supplied authorization AND is bound to the current epoch/baseline.
predicate EpochCurrent(ctx: CreditContext) {
  CurrentComparisonMatches(ctx) && EpochAndBaselineCurrent(ctx)
}

// The baseline observation is the EXACT established baseline observation (its
// opaque identity), not merely a same-source observation.
predicate BaselineObservationMatches(ctx: CreditContext) {
  ctx.baseline.obsId == ctx.authorization.auth.baselineObsId
}

predicate BindingMatches(ctx: CreditContext) {
  ctx.authorization.auth.binding == ctx.obligation.binding &&
  ctx.baseline.taskId == ctx.authorization.auth.binding.taskId &&
  ctx.baseline.sessionId == ctx.authorization.auth.binding.sessionId &&
  ctx.baseline.obligationId == ctx.authorization.auth.binding.obligationId &&
  ctx.baseline.requestRevision == ctx.authorization.auth.binding.requestRevision &&
  ctx.subject.taskId == ctx.authorization.auth.binding.taskId &&
  ctx.subject.sessionId == ctx.authorization.auth.binding.sessionId &&
  ctx.subject.obligationId == ctx.authorization.auth.binding.obligationId &&
  ctx.subject.requestRevision == ctx.authorization.auth.binding.requestRevision
}

predicate EligibleResult(r: Result) {
  r == RPass || r == RBaselinePreserved
}

predicate RelativeCreditGuard(ctx: CreditContext) {
  ctx.authorization.present && ctx.authorization.committed &&
  Derived(ctx) &&
  EpochCurrent(ctx) &&
  BaselineObservationMatches(ctx) &&
  MatchesScopeAuth(ctx.baseline, ctx.subject, ctx.authorization.auth.scope) &&
  BindingMatches(ctx) &&
  AssuranceSatisfied(ctx.obligation.requiredAssurance, ctx.authorization.providedAssurance) &&
  AssuranceSatisfied(ctx.authorization.auth.requiredAssurance, ctx.authorization.providedAssurance) &&
  EligibleResult(ctx.claim.result)
}

// Ordered refusal causes; the first failing premise names the refusal. The order
// matches the guard's conjunction order.
function RelativeRefusalCause(ctx: CreditContext): RefusalCause {
  if !(ctx.authorization.present && ctx.authorization.committed) then RCMissingAuthorization
  else if !Derived(ctx) then RCDerivedResultMismatch
  else if !EpochCurrent(ctx) then RCStaleEpoch
  else if !BaselineObservationMatches(ctx) then RCBindingMismatch
  else if !MatchesScopeAuth(ctx.baseline, ctx.subject, ctx.authorization.auth.scope) then RCBindingMismatch
  else if !BindingMatches(ctx) then RCBindingMismatch
  else if !AssuranceSatisfied(ctx.obligation.requiredAssurance, ctx.authorization.providedAssurance) then RCAssuranceMismatch
  else if !AssuranceSatisfied(ctx.authorization.auth.requiredAssurance, ctx.authorization.providedAssurance) then RCAssuranceMismatch
  else if !EligibleResult(ctx.claim.result) then RCResultNotEligible
  else RCAbsoluteEvidenceNotValid
}

function AdmitAbsolute(ctx: CreditContext): Credit {
  if ctx.absolute.relationHolds && ctx.absolute.authorized && ctx.absolute.current && ctx.absolute.bound then
    CAbsolutePass
  else
    CRefused(RCAbsoluteEvidenceNotValid)
}

function AdmitRelative(ctx: CreditContext): Credit {
  if RelativeCreditGuard(ctx) then CNonRegressionCredit
  else CRefused(RelativeRefusalCause(ctx))
}

// The obligation kind is NOT chosen or reinterpreted at consumption: an
// absolute obligation takes ONLY the incumbent absolute branch.
function AdmitCredit(ctx: CreditContext): Credit {
  if ctx.obligation.kind == OKAbsolute then AdmitAbsolute(ctx) else AdmitRelative(ctx)
}


// ------------------------------------------------------- BRQ-P05

// P05: absolute credit depends ONLY on the incumbent absolute evidence and its
// authority. Altering any relative/lifecycle input cannot create, revoke or
// replace it.
lemma BRQ_P05_AbsoluteCreditConservation(ctx1: CreditContext, ctx2: CreditContext)
  requires ctx1.obligation.kind == OKAbsolute && ctx2.obligation.kind == OKAbsolute
  requires ctx1.absolute == ctx2.absolute
  ensures AdmitCredit(ctx1) == AdmitCredit(ctx2)
{
  assert AdmitCredit(ctx1) == AdmitAbsolute(ctx1);
  assert AdmitCredit(ctx2) == AdmitAbsolute(ctx2);
}

lemma BRQ_P05_ValidAbsoluteReceiptSufficient(ctx: CreditContext)
  requires ctx.obligation.kind == OKAbsolute
  requires ctx.absolute.relationHolds && ctx.absolute.authorized &&
    ctx.absolute.current && ctx.absolute.bound
  ensures AdmitCredit(ctx) == CAbsolutePass
{
  assert AdmitCredit(ctx) == AdmitAbsolute(ctx);
}

lemma BRQ_P05_RelativeResultNeverGrantsAbsoluteCredit(ctx: CreditContext)
  requires ctx.obligation.kind == OKAbsolute
  requires !(ctx.absolute.relationHolds && ctx.absolute.authorized &&
    ctx.absolute.current && ctx.absolute.bound)
  ensures AdmitCredit(ctx) != CAbsolutePass
{
  assert AdmitCredit(ctx) == AdmitAbsolute(ctx);
}

// ------------------------------------------------------- BRQ-P06

lemma BRQ_P06_RelativeCreditCharacterisation(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  ensures (AdmitCredit(ctx) == CNonRegressionCredit) <==> RelativeCreditGuard(ctx)
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
}

lemma BRQ_P06_RelativeCreditNecessaryPremises(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  ensures AdmitCredit(ctx) == CNonRegressionCredit ==>
    (ctx.authorization.present && ctx.authorization.committed &&
     Derived(ctx) &&
     EpochCurrent(ctx) &&
     BaselineObservationMatches(ctx) &&
     MatchesScopeAuth(ctx.baseline, ctx.subject, ctx.authorization.auth.scope) &&
     BindingMatches(ctx) &&
     AssuranceSatisfied(ctx.obligation.requiredAssurance, ctx.authorization.providedAssurance) &&
     AssuranceSatisfied(ctx.authorization.auth.requiredAssurance, ctx.authorization.providedAssurance) &&
     EligibleResult(ctx.claim.result))
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
}

lemma BRQ_P06_UnboundClaimRefused(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  requires !Derived(ctx)
  ensures AdmitCredit(ctx) != CNonRegressionCredit
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
  assert !RelativeCreditGuard(ctx);
}

lemma BRQ_P06_RegressionNoCredit(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  requires ctx.claim.result == RRegression
  ensures AdmitCredit(ctx) != CNonRegressionCredit
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
  assert !EligibleResult(RRegression);
  assert !RelativeCreditGuard(ctx);
}

lemma BRQ_P06_IndeterminateNoCredit(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  requires ctx.claim.result == RIndeterminate
  ensures AdmitCredit(ctx) != CNonRegressionCredit
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
  assert !EligibleResult(RIndeterminate);
  assert !RelativeCreditGuard(ctx);
}

// ------------------------------------------------------- BRQ-P07

// P07: a candidate evaluation/verdict — including candidate PASS — can never
// establish or advance the baseline state.
lemma BRQ_P07_CandidateVerdictCannotChangeState(st: BaselineState, verdict: Result)
  ensures Step(st, OpCandidateEvaluation(verdict)) == st
{
  if st.NoBaseline? {
  } else {
    var epoch := st.epoch;
    var content := st.baseline;
    var cmp := st.comparison;
    assert Step(st, OpCandidateEvaluation(verdict)) == st;
  }
}

lemma BRQ_P07_UnauthorizedOperationNoChange(st: BaselineState)
  ensures Step(st, OpUnauthorized) == st
{
  if st.NoBaseline? {
  } else {
    var epoch := st.epoch;
    var content := st.baseline;
    var cmp := st.comparison;
    assert Step(st, OpUnauthorized) == st;
  }
}

lemma BRQ_P07_EstablishAuthorized(st: BaselineState, content: BaselineContent)
  requires st == NoBaseline
  requires BaselineWellFormed(content)
  ensures Step(st, OpEstablish(content, true, true)) == Admitted(0, content, NoComparisonAuth)
{
}

lemma BRQ_P07_EstablishUnauthorized(st: BaselineState, content: BaselineContent, authorized: bool, hostOperator: bool)
  requires st == NoBaseline
  requires !(authorized && hostOperator)
  ensures Step(st, OpEstablish(content, authorized, hostOperator)) == st
{
}

lemma BRQ_P07_ReplaceAuthorizedAdvancesEpoch(st: BaselineState, content: BaselineContent)
  requires st.Admitted?
  requires BaselineWellFormed(content)
  ensures Step(st, OpReplace(content, true, true)) == Admitted(st.epoch + 1, content, NoComparisonAuth)
  ensures Step(st, OpReplace(content, true, true)).epoch == st.epoch + 1
  ensures Step(st, OpReplace(content, true, true)).epoch > st.epoch
{
}

lemma BRQ_P07_ReplaceUnauthorizedNoChange(st: BaselineState, content: BaselineContent, authorized: bool, hostOperator: bool)
  requires st.Admitted?
  requires !(authorized && hostOperator)
  ensures Step(st, OpReplace(content, authorized, hostOperator)) == st
{
}

lemma BRQ_P07_EstablishDoesNotReplaceAdmitted(st: BaselineState, content: BaselineContent, authorized: bool, hostOperator: bool)
  requires st.Admitted?
  ensures Step(st, OpEstablish(content, authorized, hostOperator)) == st
{
}

lemma BRQ_P07_EpochProgress(st: BaselineState, op: LifecycleOp)
  ensures st.NoBaseline? ==> (Step(st, op) == st || Step(st, op).Admitted?)
  ensures st.Admitted? ==>
    (Step(st, op) == st || (Step(st, op).Admitted? && Step(st, op).epoch >= st.epoch))
  ensures st.Admitted? && Step(st, op).Admitted? && Step(st, op).epoch != st.epoch ==>
    Step(st, op).epoch == st.epoch + 1
  ensures st.Admitted? && Step(st, op).Admitted? && Step(st, op).epoch != st.epoch ==>
    op.OpReplace? && op.authorized && op.hostOperator
{
  if st.NoBaseline? {
  } else {
    var epoch := st.epoch;
    var content := st.baseline;
    var cmp := st.comparison;
    match op
    case OpEstablish(_, _, _) => {}
    case OpReplace(content2, authorized, hostOperator) => {}
    case OpAuthorizeComparison(_, _, _) => {}
    case OpSupersedeComparison(_, _, _) => {}
    case OpCandidateEvaluation(_) => {}
    case OpUnauthorized => {}
  }
}

// P07: a comparison authorization is accepted only in an admitted epoch with NO
// existing comparison binding, bound to the exact current baseline (epoch,
// observation identity, authorized inventory). A submitted candidate identity is
// NOT constrained to the baseline identity. A mismatched/conflicting or
// unauthorized authorization changes nothing.
lemma BRQ_P07_ComparisonAuthorizationBoundToEpoch(
  st: BaselineState,
  auth: ComparisonAuth,
  authorized: bool,
  hostOperator: bool
)
  requires st.Admitted?
  ensures Step(st, OpAuthorizeComparison(auth, authorized, hostOperator)) == st ||
    (authorized && hostOperator && st.comparison.NoComparisonAuth? &&
     ComparisonAuthWellFormed(st.baseline, st.epoch, auth) &&
     Step(st, OpAuthorizeComparison(auth, authorized, hostOperator))
       == Admitted(st.epoch, st.baseline, ComparisonAuthorized(auth)))
{
}

lemma BRQ_P07_StaleEpochPrecludesRelativeCredit(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  requires !EpochCurrent(ctx)
  ensures AdmitCredit(ctx) != CNonRegressionCredit
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
  assert !RelativeCreditGuard(ctx);
}

lemma BRQ_P07_EpochAdvanceInvalidatesPriorAdmission(
  st: BaselineState,
  content: BaselineContent,
  ctx: CreditContext
)
  requires st.Admitted?
  requires BaselineWellFormed(content)
  requires ctx.obligation.kind == OKNonRegression
  requires ctx.authorization.auth.scope.baselineEpoch == st.epoch
  ensures ctx.authorization.auth.scope.baselineEpoch != Step(st, OpReplace(content, true, true)).epoch
{
}



// ------------------------------------------------------- C1-P05 permutation support

lemma PermUnknownRel(b0: seq<CaseEntry>, eb: seq<CaseEntry>, c: string, sig: Signature)
  requires Perm(b0, eb)
  ensures UnknownRel(b0, c, sig) <==> UnknownRel(eb, c, sig)
{
  PermSeenId(b0, eb, c);
  PermExistsSame(b0, eb, c, sig);
}

lemma PermBaselineHasUnknownEquivalence(b0: seq<CaseEntry>, eb: seq<CaseEntry>, s: seq<CaseEntry>)
  requires Perm(b0, eb)
  ensures SubjectHasUnknownEquivalence(b0, s) <==> SubjectHasUnknownEquivalence(eb, s)
{
  forall i | 0 <= i < |s|
    ensures (s[i].outcome.Fail? && UnknownRel(b0, s[i].caseId, SigOf(s[i].outcome)))
      <==> (s[i].outcome.Fail? && UnknownRel(eb, s[i].caseId, SigOf(s[i].outcome)))
  {
    PermUnknownRel(b0, eb, s[i].caseId, SigOf(s[i].outcome));
  }
}

lemma PermBaselineHasNovelFailure(b0: seq<CaseEntry>, eb: seq<CaseEntry>, s: seq<CaseEntry>)
  requires Perm(b0, eb)
  ensures SubjectHasNovelFailure(b0, s) <==> SubjectHasNovelFailure(eb, s)
{
  forall i | 0 <= i < |s|
    ensures (s[i].outcome.Fail? && NovelRel(b0, s[i].caseId, SigOf(s[i].outcome)))
      <==> (s[i].outcome.Fail? && NovelRel(eb, s[i].caseId, SigOf(s[i].outcome)))
  {
    PermExistsSame(b0, eb, s[i].caseId, SigOf(s[i].outcome));
  }
}

lemma InventoryConservedBaselineInvariant(
  b0: Observation,
  b2: Observation,
  s: Observation,
  eb: seq<CaseEntry>,
  required: seq<string>,
  admitsNewCases: bool
)
  requires Perm(b0.cases, eb)
  requires b2.cases == eb
  ensures InventoryConserved(b0, s, required, admitsNewCases)
    <==> InventoryConserved(b2, s, required, admitsNewCases)
{
  PermAllInRequired(b0.cases, eb, required);
  PermAllExecuted(b0.cases, eb);
  forall k | 0 <= k < |required|
    ensures ExecutedId(b0.cases, required[k]) <==> ExecutedId(eb, required[k])
  {
    PermExecutedId(b0.cases, eb, required[k]);
  }
}

lemma PermutationInvarianceBaseline(
  b: Observation,
  eb: seq<CaseEntry>,
  s: Observation,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
)
  requires Perm(b.cases, eb)
  ensures Classify(WithCases(b, eb), s, a, required, admitsNewCases)
    == Classify(b, s, a, required, admitsNewCases)
{
  var b2 := WithCases(b, eb);
  assert b2.cases == eb;
  PermUniqueIff(b.cases, eb);
  PermTerminalConsistent(b.terminal, b.cases, eb);
  assert Comparable(b2, s) <==> Comparable(b, s);
  assert MatchesScopeAuth(b2, s, a) <==> MatchesScopeAuth(b, s, a);
  InventoryConservedBaselineInvariant(b, b2, s, eb, required, admitsNewCases);
  PermBaselineHasUnknownEquivalence(b.cases, eb, s.cases);
  PermBaselineHasNovelFailure(b.cases, eb, s.cases);
  assert Admissible(b2, s, a, required, admitsNewCases)
    <==> Admissible(b, s, a, required, admitsNewCases);
  if !Admissible(b, s, a, required, admitsNewCases) {
    assert Classify(b2, s, a, required, admitsNewCases) == RIndeterminate;
    assert Classify(b, s, a, required, admitsNewCases) == RIndeterminate;
  } else if !SubjectFails(s.cases) {
    assert Classify(b2, s, a, required, admitsNewCases) == RPass;
    assert Classify(b, s, a, required, admitsNewCases) == RPass;
  } else if SubjectHasUnknownEquivalence(b.cases, s.cases) {
    assert Classify(b2, s, a, required, admitsNewCases) == RIndeterminate;
    assert Classify(b, s, a, required, admitsNewCases) == RIndeterminate;
  } else if SubjectHasNovelFailure(b.cases, s.cases) {
    assert Classify(b2, s, a, required, admitsNewCases) == RRegression;
    assert Classify(b, s, a, required, admitsNewCases) == RRegression;
  } else {
    assert Classify(b2, s, a, required, admitsNewCases) == RBaselinePreserved;
    assert Classify(b, s, a, required, admitsNewCases) == RBaselinePreserved;
  }
}

// C1-P05: reordering EITHER or BOTH unique case sequences with unchanged
// semantic content and authority preserves the classifier output.
lemma C1_P05_PermutationBothSides(
  b: Observation,
  eb: seq<CaseEntry>,
  s: Observation,
  es: seq<CaseEntry>,
  a: ScopeAuth,
  required: seq<string>,
  admitsNewCases: bool
)
  requires Perm(b.cases, eb)
  requires Perm(s.cases, es)
  ensures Classify(WithCases(b, eb), WithCases(s, es), a, required, admitsNewCases)
    == Classify(b, s, a, required, admitsNewCases)
{
  BRQ_P08_PermutationInvariance(b, s, a, required, admitsNewCases, es);
  PermutationInvarianceBaseline(b, eb, WithCases(s, es), a, required, admitsNewCases);
}


// ------------------------------------------------------- C1-P01

// C1-P01: no current comparison authorization, or a mismatched comparison
// identity/revision, implies no relative credit, regardless of the claimed
// result or a current-looking epoch.
lemma C1_P01_NoCurrentComparisonNoCredit(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  requires !CurrentComparisonMatches(ctx)
  ensures AdmitCredit(ctx) != CNonRegressionCredit
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
  assert !RelativeCreditGuard(ctx);
}

lemma C1_P01_BadEpochOrBaselineNoCredit(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  requires !EpochAndBaselineCurrent(ctx)
  ensures AdmitCredit(ctx) != CNonRegressionCredit
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
  assert !RelativeCreditGuard(ctx);
}

// C1-P01: a creditable comparison necessarily references the STORED current
// baseline and the STORED current comparison authority, and its claim equals the
// derived result under the authority-owned inventory/policy.
lemma C1_P01_CreditableReferencesStoredAuthority(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  ensures AdmitCredit(ctx) == CNonRegressionCredit ==>
    (ctx.state.Admitted? &&
     ctx.state.comparison.ComparisonAuthorized? &&
     ctx.authorization.auth == ctx.state.comparison.auth &&
     ctx.state.epoch == ctx.authorization.auth.scope.baselineEpoch &&
     ComparisonAuthWellFormed(ctx.state.baseline, ctx.state.epoch, ctx.authorization.auth) &&
     ctx.baseline.obsId == ctx.authorization.auth.baselineObsId &&
     ctx.claim.result == Classify(ctx.baseline, ctx.subject, ctx.authorization.auth.scope,
        ctx.authorization.auth.required, ctx.authorization.auth.admitsNewCases) &&
     EligibleResult(ctx.claim.result))
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
  if AdmitCredit(ctx) == CNonRegressionCredit {
    assert RelativeCreditGuard(ctx);
    assert CurrentComparisonMatches(ctx);
    assert EpochAndBaselineCurrent(ctx);
    var a := ctx.authorization.auth;
    assert ctx.state.comparison == ComparisonAuthorized(a);
    assert AuthAuthority(ctx) == a;
    assert Derived(ctx);
  }
}

// ------------------------------------------------------- C1-P02

// C1-P02: actual authorized establish -> authorize-distinct-candidate is
// reachable, preserves baseline/epoch, and does NOT require candidate == baseline.
lemma C1_P02_EstablishThenAuthorizeDistinctCandidate(content: BaselineContent, auth: ComparisonAuth)
  requires BaselineWellFormed(content)
  requires ComparisonAuthWellFormed(content, 0, auth)
  requires auth.scope.currentSubject != content.subjectId
  ensures Step(Step(NoBaseline, OpEstablish(content, true, true)), OpAuthorizeComparison(auth, true, true))
    == Admitted(0, content, ComparisonAuthorized(auth))
  ensures Step(Step(NoBaseline, OpEstablish(content, true, true)), OpAuthorizeComparison(auth, true, true)).Admitted?
{
  assert Step(NoBaseline, OpEstablish(content, true, true)) == Admitted(0, content, NoComparisonAuth);
}

// C1-P02: an incorrect or unauthorized authorization transition preserves state.
lemma C1_P02_UnauthorizedAuthorizeRefused(st: BaselineState, auth: ComparisonAuth, authorized: bool, hostOperator: bool)
  requires st.Admitted?
  requires !(authorized && hostOperator && st.comparison.NoComparisonAuth? &&
             ComparisonAuthWellFormed(st.baseline, st.epoch, auth))
  ensures Step(st, OpAuthorizeComparison(auth, authorized, hostOperator)) == st
{
}


// C1-P02: a conflicting second authorization under an existing binding is
// refused until an explicit authorized supersession.
lemma C1_P02_ConflictingAuthorizeRefused(st: BaselineState, auth: ComparisonAuth, authorized: bool, hostOperator: bool)
  requires st.Admitted?
  requires st.comparison.ComparisonAuthorized?
  ensures Step(st, OpAuthorizeComparison(auth, authorized, hostOperator)) == st
{
}

// C1-P02: a candidate verdict can never authorize or advance the baseline.
lemma C1_P02_CandidateVerdictCannotAuthorizeOrAdvance(st: BaselineState, verdict: Result)
  ensures Step(st, OpCandidateEvaluation(verdict)) == st
{
  if st.NoBaseline? {
  } else {
    var epoch := st.epoch;
    var content := st.baseline;
    var cmp := st.comparison;
  }
}

// C1-P02: an authorized replacement CLEARS the old comparison and advances the
// epoch, invalidating the prior authorization/receipt.
lemma C1_P02_AuthorizedReplaceClearsComparison(st: BaselineState, content: BaselineContent)
  requires st.Admitted?
  requires BaselineWellFormed(content)
  ensures Step(st, OpReplace(content, true, true)) == Admitted(st.epoch + 1, content, NoComparisonAuth)
{
}

// C1-P02: same-epoch supersession (strictly greater revision) replaces the
// authorization and INVALIDATES the old authorization value.
lemma C1_P02_SupersessionInvalidatesOldAuthorization(st: BaselineState, newAuth: ComparisonAuth)
  requires st.Admitted?
  requires st.comparison.ComparisonAuthorized?
  requires ComparisonAuthWellFormed(st.baseline, st.epoch, newAuth)
  requires newAuth.revision > st.comparison.auth.revision
  ensures Step(st, OpSupersedeComparison(newAuth, true, true))
    == Admitted(st.epoch, st.baseline, ComparisonAuthorized(newAuth))
  ensures newAuth != st.comparison.auth
{
  assert CanSupersede(st.comparison, newAuth);
  assert newAuth.revision != st.comparison.auth.revision;
  assert newAuth != st.comparison.auth;
}

// C1-P02: after a same-epoch supersession, the OLD authorization cannot confer
// credit (it no longer corresponds to the stored authority).
lemma C1_P02_SupersededAuthorizationRefused(ctx: CreditContext, oldAuth: ComparisonAuth, newAuth: ComparisonAuth)
  requires ctx.obligation.kind == OKNonRegression
  requires ctx.state.Admitted?
  requires ctx.state.comparison == ComparisonAuthorized(newAuth)
  requires ctx.authorization.auth == oldAuth
  requires newAuth.revision > oldAuth.revision
  ensures AdmitCredit(ctx) != CNonRegressionCredit
{
  assert oldAuth != newAuth;
  assert !CurrentComparisonMatches(ctx);
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
  assert !RelativeCreditGuard(ctx);
}


// ------------------------------------------------------- C1-P03

// C1-P03: every valid baseline case in an admissible (non-INDETERMINATE)
// comparison belongs to the authoritative required universe and is executed on
// both sides.
lemma C1_P03_BaselineInventoryAuthoritative(
  b: Observation, s: Observation, a: ScopeAuth, required: seq<string>,
  admitsNewCases: bool, i: int
)
  requires Classify(b, s, a, required, admitsNewCases) != RIndeterminate
  requires 0 <= i < |b.cases|
  ensures InRequired(required, b.cases[i].caseId)
  ensures ExecutedId(b.cases, b.cases[i].caseId) && ExecutedId(s.cases, b.cases[i].caseId)
{
  assert Admissible(b, s, a, required, admitsNewCases);
  assert InventoryConserved(b, s, required, admitsNewCases);
  assert InRequired(required, b.cases[i].caseId);
  var k :| 0 <= k < |required| && required[k] == b.cases[i].caseId;
  assert ExecutedId(b.cases, required[k]);
  assert ExecutedId(s.cases, required[k]);
}

// C1-P03: relative credit is only possible when the AUTHORITY-OWNED inventory is
// conserved against the established baseline and candidate and the claim equals
// the classifier result under that authority-owned inventory/policy.
lemma C1_P03_CreditRequiresAuthorizedInventory(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  requires AdmitCredit(ctx) == CNonRegressionCredit
  ensures ctx.claim.result == Classify(ctx.baseline, ctx.subject, ctx.authorization.auth.scope,
            ctx.authorization.auth.required, ctx.authorization.auth.admitsNewCases)
  ensures InventoryConserved(ctx.baseline, ctx.subject, ctx.authorization.auth.required,
            ctx.authorization.auth.admitsNewCases)
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
  assert RelativeCreditGuard(ctx);
  assert CurrentComparisonMatches(ctx);
  assert AuthAuthority(ctx) == ctx.authorization.auth;
  assert Derived(ctx);
  assert EligibleResult(ctx.claim.result);
  var r := ctx.claim.result;
  assert Classify(ctx.baseline, ctx.subject, ctx.authorization.auth.scope,
            ctx.authorization.auth.required, ctx.authorization.auth.admitsNewCases) == r;
  assert r == RPass || r == RBaselinePreserved;
  assert Classify(ctx.baseline, ctx.subject, ctx.authorization.auth.scope,
            ctx.authorization.auth.required, ctx.authorization.auth.admitsNewCases) != RIndeterminate;
  assert Admissible(ctx.baseline, ctx.subject, ctx.authorization.auth.scope,
            ctx.authorization.auth.required, ctx.authorization.auth.admitsNewCases);
  assert InventoryConserved(ctx.baseline, ctx.subject, ctx.authorization.auth.required,
            ctx.authorization.auth.admitsNewCases);
}

// C1-P03: an additive PASSING extension is genuinely admitted when the authority
// authorizes expansion.
lemma C1_P03_AdditivePassingExtensionAdmitted(
  b: Observation, s: Observation, a: ScopeAuth, required: seq<string>
)
  requires Admissible(b, s, a, required, true)
  requires !SubjectFails(s.cases)
  ensures Classify(b, s, a, required, true) == RPass
{
  assert Classify(b, s, a, required, true) == RPass;
}

// C1-P03: a NEW failing additive case yields REGRESSION when comparable.
lemma C1_P03_NewFailingAdditiveCaseRegression(
  b: Observation, s: Observation, a: ScopeAuth, required: seq<string>, i: int
)
  requires Admissible(b, s, a, required, true)
  requires 0 <= i < |s.cases|
  requires s.cases[i].outcome.Fail?
  requires !SeenId(b.cases, s.cases[i].caseId)
  requires !SubjectHasUnknownEquivalence(b.cases, s.cases)
  ensures Classify(b, s, a, required, true) == RRegression
{
  assert NovelRel(b.cases, s.cases[i].caseId, SigOf(s.cases[i].outcome));
  assert SubjectHasNovelFailure(b.cases, s.cases);
  assert Classify(b, s, a, required, true) == RRegression;
}


// ------------------------------------------------------- C1-P04

// C1-P04: a terminal/result contradiction on the candidate observation implies
// INDETERMINATE (not admissible, not creditable).
lemma C1_P04_SubjectTerminalContradictionIndeterminate(
  b: Observation, s: Observation, a: ScopeAuth, required: seq<string>, admitsNewCases: bool
)
  requires !TerminalConsistent(s.terminal, s.cases)
  ensures Classify(b, s, a, required, admitsNewCases) == RIndeterminate
{
  assert !Comparable(b, s);
  assert !Admissible(b, s, a, required, admitsNewCases);
}

lemma C1_P04_BaselineTerminalContradictionIndeterminate(
  b: Observation, s: Observation, a: ScopeAuth, required: seq<string>, admitsNewCases: bool
)
  requires !TerminalConsistent(b.terminal, b.cases)
  ensures Classify(b, s, a, required, admitsNewCases) == RIndeterminate
{
  assert !Comparable(b, s);
  assert !Admissible(b, s, a, required, admitsNewCases);
}

// C1-P04: an unsupported (non-exit) terminal state fails closed to INDETERMINATE.
lemma C1_P04_UnsupportedTerminalIndeterminate(
  b: Observation, s: Observation, a: ScopeAuth, required: seq<string>, admitsNewCases: bool
)
  requires !s.terminal.TermExit?
  ensures Classify(b, s, a, required, admitsNewCases) == RIndeterminate
{
  assert !TerminalConsistent(s.terminal, s.cases);
  assert !Comparable(b, s);
  assert !Admissible(b, s, a, required, admitsNewCases);
}

// C1-P04: an incomplete report or duplicate/ambiguous input implies INDETERMINATE.
lemma C1_P04_IncompleteOrDuplicateIndeterminate(
  b: Observation, s: Observation, a: ScopeAuth, required: seq<string>, admitsNewCases: bool
)
  requires !s.completeness.Complete? || !UniqueIds(s.cases)
  ensures Classify(b, s, a, required, admitsNewCases) == RIndeterminate
{
  assert !Comparable(b, s);
  assert !Admissible(b, s, a, required, admitsNewCases);
}

// C1-P04: a valid completed failing run may support a RELATIVE comparison, but a
// relative obligation never yields absolute credit.
lemma C1_P04_RelativeRunNeverAbsolutePass(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  ensures AdmitCredit(ctx) != CAbsolutePass
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
}

// C1-P04: an exit code INCONSISTENT with the executed outcomes — stated
// INDEPENDENTLY of TerminalConsistent itself — implies INDETERMINATE. Exit 0 is
// incompatible with an executed failure.
lemma C1_P04_ExitResultMismatchIndeterminate(
  b: Observation, s: Observation, a: ScopeAuth, required: seq<string>, admitsNewCases: bool, code: int
)
  requires s.terminal == TermExit(code)
  requires HasExecutedFailure(s.cases) && code != 1
  ensures Classify(b, s, a, required, admitsNewCases) == RIndeterminate
{
  assert !TerminalConsistent(s.terminal, s.cases);
  assert !Comparable(b, s);
  assert !Admissible(b, s, a, required, admitsNewCases);
}

// C1-P04: the inverse contradiction — a clean all-executed-pass observation with a
// FAILING exit code (code != 0) — implies INDETERMINATE.
lemma C1_P04_CleanExitMismatchIndeterminate(
  b: Observation, s: Observation, a: ScopeAuth, required: seq<string>, admitsNewCases: bool, code: int
)
  requires s.terminal == TermExit(code)
  requires !HasExecutedFailure(s.cases) && code != 0
  ensures Classify(b, s, a, required, admitsNewCases) == RIndeterminate
{
  assert !TerminalConsistent(s.terminal, s.cases);
  assert !Comparable(b, s);
  assert !Admissible(b, s, a, required, admitsNewCases);
}

// ------------------------------------------------------- C1-P06

// C1-P06: composition is non-vacuous. The exact authorized lifecycle state, an
// admitted pair, an eligible outcome and the required assurance jointly give
// relative credit (converse of the necessary-premises characterisation).
lemma C1_P06_GuardGivesCredit(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  requires RelativeCreditGuard(ctx)
  ensures AdmitCredit(ctx) == CNonRegressionCredit
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
}

// C1-P06: credit implies an INDEPENDENT semantic classification fact (PASS or
// BASELINE_PRESERVED under the authority-owned scope/inventory/policy), not just
// a self-referential guard.
lemma C1_P06_CreditImpliesIndependentSpec(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  requires AdmitCredit(ctx) == CNonRegressionCredit
  ensures
    SpecPass(ctx.baseline, ctx.subject, ctx.authorization.auth.scope,
      ctx.authorization.auth.required, ctx.authorization.auth.admitsNewCases) ||
    SpecBaselinePreserved(ctx.baseline, ctx.subject, ctx.authorization.auth.scope,
      ctx.authorization.auth.required, ctx.authorization.auth.admitsNewCases)
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
  assert RelativeCreditGuard(ctx);
  assert CurrentComparisonMatches(ctx);
  assert AuthAuthority(ctx) == ctx.authorization.auth;
  assert Derived(ctx);
  assert EligibleResult(ctx.claim.result);
  var a := ctx.authorization.auth;
  assert ctx.claim.result == Classify(ctx.baseline, ctx.subject, a.scope, a.required, a.admitsNewCases);
  BRQ_P01_ClassificationCorrespondence(ctx.baseline, ctx.subject, a.scope, a.required, a.admitsNewCases);
  if ctx.claim.result == RPass {
    assert SpecPass(ctx.baseline, ctx.subject, a.scope, a.required, a.admitsNewCases);
  } else {
    assert SpecBaselinePreserved(ctx.baseline, ctx.subject, a.scope, a.required, a.admitsNewCases);
  }
}

// C1-P06: independent characterization — the exact authorized facts imply credit.
lemma C1_P06_AuthorizedFactsGiveCredit(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  requires ctx.authorization.present && ctx.authorization.committed
  requires CurrentComparisonMatches(ctx)
  requires EpochAndBaselineCurrent(ctx)
  requires BaselineObservationMatches(ctx)
  requires MatchesScopeAuth(ctx.baseline, ctx.subject, ctx.authorization.auth.scope)
  requires BindingMatches(ctx)
  requires AssuranceSatisfied(ctx.obligation.requiredAssurance, ctx.authorization.providedAssurance)
  requires AssuranceSatisfied(ctx.authorization.auth.requiredAssurance, ctx.authorization.providedAssurance)
  requires ctx.claim.result == Classify(ctx.baseline, ctx.subject, ctx.authorization.auth.scope,
      ctx.authorization.auth.required, ctx.authorization.auth.admitsNewCases)
  requires EligibleResult(ctx.claim.result)
  ensures AdmitCredit(ctx) == CNonRegressionCredit
{
  assert EpochCurrent(ctx);
  assert AuthAuthority(ctx) == ctx.authorization.auth;
  assert Derived(ctx);
  assert RelativeCreditGuard(ctx);
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
}

// C1-P06: independent incumbent absolute credit is unchanged for ALL relative/
// lifecycle inputs; no relative-only evidence provides absolute credit.
lemma C1_P06_AbsoluteNonInterference(ctx1: CreditContext, ctx2: CreditContext)
  requires ctx1.obligation.kind == OKAbsolute && ctx2.obligation.kind == OKAbsolute
  requires ctx1.absolute == ctx2.absolute
  ensures AdmitCredit(ctx1) == AdmitCredit(ctx2)
{
  assert AdmitCredit(ctx1) == AdmitAbsolute(ctx1);
  assert AdmitCredit(ctx2) == AdmitAbsolute(ctx2);
}

lemma C1_P06_NoRelativeEvidenceGrantsAbsolute(ctx: CreditContext)
  requires ctx.obligation.kind == OKAbsolute
  ensures AdmitCredit(ctx) == CAbsolutePass <==>
    (ctx.absolute.relationHolds && ctx.absolute.authorized &&
     ctx.absolute.current && ctx.absolute.bound)
{
  assert AdmitCredit(ctx) == AdmitAbsolute(ctx);
}

