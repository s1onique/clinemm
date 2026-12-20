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

// A terminal exit attributable to the test run (including a non-zero exit
// attributable to test failures) may support a RELATIVE comparison. It is never
// absolute pass. Every other terminal state fails closed.
predicate TerminalOk(t: TerminalState) {
  t.TermExit?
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
  TerminalOk(b.terminal) && TerminalOk(s.terminal) &&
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

// Required-case inventory conservation. `required` is the authorized selection
// policy; `admitsNewCases` distinguishes a closed inventory from an authorized
// additive expansion. Every required case must be EXECUTED in both observations.
// All subject entries must be executed (no SKIP / ERROR / unknown outcome).
predicate InventoryConserved(
  b: Observation,
  s: Observation,
  required: seq<string>,
  admitsNewCases: bool
) {
  |required| > 0 &&
  RequiredUnique(required) &&
  (forall i | 0 <= i < |required| ::
    ExecutedId(b.cases, required[i]) && ExecutedId(s.cases, required[i])) &&
  AllExecuted(s.cases) &&
  (admitsNewCases || (forall i | 0 <= i < |s.cases| :: InRequired(required, s.cases[i].caseId))) &&
  (admitsNewCases || (forall i | 0 <= i < |b.cases| :: InRequired(required, b.cases[i].caseId)))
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
  exists i | 0 <= i < |s| :: s[i].outcome.Fail?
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
    o.invocationId, o.taskId, o.sessionId, o.obligationId, o.requestRevision, o.baselineEpoch,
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
    s2.oracleEnv == s.oracleEnv && s2.invocationId == s.invocationId &&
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

// ------------------------------------------------------- R2: credit admission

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

// A host-minted, explicitly committed non-regression authorization. `present`
// and `committed` distinguish an absent authorization from an explicit one.
datatype RelativeAuthorization = RelativeAuthorization(
  present: bool,
  committed: bool,
  scope: ScopeAuth,
  binding: ObligationBinding,
  providedAssurance: AssuranceLevel
)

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
// admission relation requires it to be DERIVED from the exact paired inputs.
datatype ComparisonClaim = ComparisonClaim(result: Result)

datatype RefusalCause =
  | RCMissingAuthorization
  | RCDerivedResultMismatch
  | RCBindingMismatch
  | RCStaleEpoch
  | RCAssuranceMismatch
  | RCResultNotEligible
  | RCAbsoluteEvidenceNotValid

datatype Credit = CAbsolutePass | CNonRegressionCredit | CRefused(cause: RefusalCause)

// ------------------------------------------------------- R3: baseline lifecycle

datatype BaselineContent = BaselineContent(
  role: Role,
  repoId: RepoId,
  subjectId: SubjectId,
  defId: DefinitionId,
  policyRev: string,
  authorizedObservation: bool,
  compatiblePolicy: bool
)

predicate BaselineWellFormed(c: BaselineContent) {
  c.role == Baseline && c.authorizedObservation && c.compatiblePolicy
}

datatype ComparisonAuth = ComparisonAuth(epoch: nat, expectedSubject: SubjectId)

datatype ComparisonBinding = NoComparisonAuth | ComparisonAuthorized(auth: ComparisonAuth)

datatype BaselineState =
  | NoBaseline
  | Admitted(epoch: nat, baseline: BaselineContent, comparison: ComparisonBinding)

datatype LifecycleOp =
  | OpEstablish(content: BaselineContent, authorized: bool, hostOperator: bool)
  | OpReplace(content: BaselineContent, authorized: bool, hostOperator: bool)
  | OpAuthorizeComparison(auth: ComparisonAuth, authorized: bool, hostOperator: bool)
  | OpCandidateEvaluation(verdict: Result)
  | OpUnauthorized

// The pure baseline transition relation. Only an explicitly authorized
// host/operator establishment or replacement changes the baseline; replacement
// mints a FRESH epoch; candidate evaluation/verdict — including PASS — never
// changes state.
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
          if authorized && hostOperator && auth.epoch == epoch && auth.expectedSubject == content.subjectId then
            Admitted(epoch, content, ComparisonAuthorized(auth))
          else st
        case _ => st

      }
  }
}

// --------------------------------------------------- R2: credit admission body

datatype CreditContext = CreditContext(
  obligation: Obligation,
  baseline: Observation,
  subject: Observation,
  required: seq<string>,
  admitsNewCases: bool,
  claim: ComparisonClaim,
  authorization: RelativeAuthorization,
  absolute: AbsoluteEvidence,
  state: BaselineState
)

// The pair-derived result. The credit relation never accepts an unbound
// outcome: it requires the claim to equal THIS computation over the exact
// paired observations, scope, required inventory and selection policy.
function DerivedResult(ctx: CreditContext): Result {
  Classify(ctx.baseline, ctx.subject, ctx.authorization.scope, ctx.required, ctx.admitsNewCases)
}

predicate Derived(ctx: CreditContext) {
  ctx.claim.result == DerivedResult(ctx)
}

predicate AssuranceSatisfied(req: AssuranceLevel, provided: AssuranceLevel) {
  provided.n >= req.n
}

predicate BindingMatches(ctx: CreditContext) {
  ctx.authorization.binding == ctx.obligation.binding &&
  ctx.baseline.taskId == ctx.authorization.binding.taskId &&
  ctx.baseline.sessionId == ctx.authorization.binding.sessionId &&
  ctx.baseline.obligationId == ctx.authorization.binding.obligationId &&
  ctx.baseline.requestRevision == ctx.authorization.binding.requestRevision &&
  ctx.subject.taskId == ctx.authorization.binding.taskId &&
  ctx.subject.sessionId == ctx.authorization.binding.sessionId &&
  ctx.subject.obligationId == ctx.authorization.binding.obligationId &&
  ctx.subject.requestRevision == ctx.authorization.binding.requestRevision
}

predicate EpochCurrent(ctx: CreditContext) {
  ctx.state.Admitted? &&
  ctx.state.epoch == ctx.authorization.scope.baselineEpoch &&
  ctx.state.baseline.repoId == ctx.authorization.scope.repoId &&
  ctx.state.baseline.subjectId == ctx.authorization.scope.baselineSubject &&
  ctx.state.baseline.defId == ctx.authorization.scope.defId &&
  ctx.state.baseline.policyRev == ctx.authorization.scope.policyRev
}

predicate EligibleResult(r: Result) {
  r == RPass || r == RBaselinePreserved
}

predicate RelativeCreditGuard(ctx: CreditContext) {
  ctx.authorization.present && ctx.authorization.committed &&
  Derived(ctx) &&
  MatchesScopeAuth(ctx.baseline, ctx.subject, ctx.authorization.scope) &&
  BindingMatches(ctx) &&
  EpochCurrent(ctx) &&
  AssuranceSatisfied(ctx.obligation.requiredAssurance, ctx.authorization.providedAssurance) &&
  EligibleResult(ctx.claim.result)
}

// Ordered refusal causes; the first failing premise names the refusal.
function RelativeRefusalCause(ctx: CreditContext): RefusalCause {
  if !(ctx.authorization.present && ctx.authorization.committed) then RCMissingAuthorization
  else if !Derived(ctx) then RCDerivedResultMismatch
  else if !MatchesScopeAuth(ctx.baseline, ctx.subject, ctx.authorization.scope) then RCBindingMismatch
  else if !BindingMatches(ctx) then RCBindingMismatch
  else if !EpochCurrent(ctx) then RCStaleEpoch
  else if !AssuranceSatisfied(ctx.obligation.requiredAssurance, ctx.authorization.providedAssurance) then RCAssuranceMismatch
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
// authority. Altering any relative input — the paired observations, the
// required inventory, the selection policy, the claimed result, the relative
// authorization or the lifecycle state — cannot create, revoke or replace it.
lemma BRQ_P05_AbsoluteCreditConservation(ctx1: CreditContext, ctx2: CreditContext)
  requires ctx1.obligation.kind == OKAbsolute && ctx2.obligation.kind == OKAbsolute
  requires ctx1.absolute == ctx2.absolute
  ensures AdmitCredit(ctx1) == AdmitCredit(ctx2)
{
  assert AdmitCredit(ctx1) == AdmitAbsolute(ctx1);
  assert AdmitCredit(ctx2) == AdmitAbsolute(ctx2);
}

// P05: a valid incumbent absolute receipt remains valid even when the relative
// inputs are absent, refused or indeterminate.
lemma BRQ_P05_ValidAbsoluteReceiptSufficient(ctx: CreditContext)
  requires ctx.obligation.kind == OKAbsolute
  requires ctx.absolute.relationHolds && ctx.absolute.authorized &&
    ctx.absolute.current && ctx.absolute.bound
  ensures AdmitCredit(ctx) == CAbsolutePass
{
  assert AdmitCredit(ctx) == AdmitAbsolute(ctx);
}

// P05: BRQ PASS — or any other relative result — never grants absolute credit.
lemma BRQ_P05_RelativeResultNeverGrantsAbsoluteCredit(ctx: CreditContext)
  requires ctx.obligation.kind == OKAbsolute
  requires !(ctx.absolute.relationHolds && ctx.absolute.authorized &&
    ctx.absolute.current && ctx.absolute.bound)
  ensures AdmitCredit(ctx) != CAbsolutePass
{
  assert AdmitCredit(ctx) == AdmitAbsolute(ctx);
}

// ------------------------------------------------------- BRQ-P06

// P06: non-regression credit holds EXACTLY when a committed relative
// authorization, a derived eligible result from the exact paired inputs, scope
// and binding, the current epoch, the required assurance and the eligible result
// are all present.
lemma BRQ_P06_RelativeCreditCharacterisation(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  ensures (AdmitCredit(ctx) == CNonRegressionCredit) <==> RelativeCreditGuard(ctx)
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
}

// P06: every premise of the guard is NECESSARY for relative credit.
lemma BRQ_P06_RelativeCreditNecessaryPremises(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  ensures AdmitCredit(ctx) == CNonRegressionCredit ==>
    (ctx.authorization.present && ctx.authorization.committed &&
     Derived(ctx) &&
     MatchesScopeAuth(ctx.baseline, ctx.subject, ctx.authorization.scope) &&
     BindingMatches(ctx) &&
     EpochCurrent(ctx) &&
     AssuranceSatisfied(ctx.obligation.requiredAssurance, ctx.authorization.providedAssurance) &&
     EligibleResult(ctx.claim.result))
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
}

// P06: a caller-supplied outcome that is NOT derived from the exact paired
// inputs is refused.
lemma BRQ_P06_UnboundClaimRefused(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  requires !Derived(ctx)
  ensures AdmitCredit(ctx) != CNonRegressionCredit
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
  assert !RelativeCreditGuard(ctx);
}

// P06: REGRESSION and INDETERMINATE cannot confer relative credit.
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

// P07: an unauthorized operation leaves the authoritative state unchanged.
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

// P07: authorized host/operator establishment creates the immutable baseline at
// epoch 0; unauthorized establishment changes nothing.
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

// P07: authorized replacement mints a FRESH epoch (strictly greater), and
// unauthorized replacement leaves the state unchanged.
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

// P07: establishment does not replace an admitted baseline; only OpReplace can.
lemma BRQ_P07_EstablishDoesNotReplaceAdmitted(st: BaselineState, content: BaselineContent, authorized: bool, hostOperator: bool)
  requires st.Admitted?
  ensures Step(st, OpEstablish(content, authorized, hostOperator)) == st
{
}

// P07: the epoch is monotonically non-decreasing under every transition, and it
// strictly advances only on an authorized replacement.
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
    case OpAuthorizeComparison(auth, authorized, hostOperator) => {}
    case OpCandidateEvaluation(_) => {}
    case OpUnauthorized => {}
  }
}

// P07: a comparison authorization is bound to the CURRENT epoch and to the
// baseline subject; a mismatched or unauthorized authorization changes nothing.
lemma BRQ_P07_ComparisonAuthorizationBoundToEpoch(
  st: BaselineState,
  auth: ComparisonAuth,
  authorized: bool,
  hostOperator: bool
)
  requires st.Admitted?
  ensures Step(st, OpAuthorizeComparison(auth, authorized, hostOperator)) == st ||
    (authorized && hostOperator && auth.epoch == st.epoch &&
     auth.expectedSubject == st.baseline.subjectId &&
     Step(st, OpAuthorizeComparison(auth, authorized, hostOperator))
       == Admitted(st.epoch, st.baseline, ComparisonAuthorized(auth)))
{
}

// P07: changing the epoch/binding or invalidating the current epoch precludes
// relative credit under the old authority.
lemma BRQ_P07_StaleEpochPrecludesRelativeCredit(ctx: CreditContext)
  requires ctx.obligation.kind == OKNonRegression
  requires !EpochCurrent(ctx)
  ensures AdmitCredit(ctx) != CNonRegressionCredit
{
  assert AdmitCredit(ctx) == AdmitRelative(ctx);
  assert !RelativeCreditGuard(ctx);
}

// P07: after an epoch advance the previous authorization's epoch no longer
// equals the current state epoch, so old admissions cannot be reused.
lemma BRQ_P07_EpochAdvanceInvalidatesPriorAdmission(
  st: BaselineState,
  content: BaselineContent,
  priorScopeEpoch: nat,
  ctx: CreditContext
)
  requires st.Admitted?
  requires BaselineWellFormed(content)
  requires priorScopeEpoch == st.epoch
  requires ctx.obligation.kind == OKNonRegression
  requires ctx.authorization.scope.baselineEpoch == priorScopeEpoch
  ensures ctx.authorization.scope.baselineEpoch != Step(st, OpReplace(content, true, true)).epoch
{
}
