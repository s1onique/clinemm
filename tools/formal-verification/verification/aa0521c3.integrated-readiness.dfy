// ACT-CLINEMM-AA-05-21-C3-INTEGRATED-QUALIFICATION-AND-SDK-FRESHNESS-01
//
// ADDITIVE successor model for the INTEGRATED SOURCE-ADMISSION READINESS
// obligations (Q1-Q8). It INCLUDES the frozen AA-05-21-C1 model and does not
// modify a single byte of it: every F1-F8/AQ symbol reused below is the
// predecessor's own verified symbol.
//
// Q1  a valid readiness receipt requires correct source/package/artifact
//     binding, a SUCCESSFUL build/import observation and applicable toolchain
//     identity
// Q2  missing, stale, mis-bound or failed import evidence cannot establish
//     readiness; absence is DISTINCT from failure
// Q3  source-admission success requires every mandatory scope's actual terminal
//     PASS for the SAME qualifying subject; a partial transcript, timeout or
//     local smoke test is never promoted
// Q4  OPD successor admission and differential readiness are INDEPENDENT
//     requirements; neither substitutes for the other
// Q5  qualification or feature registration does NOT imply authorization;
//     explicit disable and the incumbent owner/consent/scope/protection
//     conditions are conserved (reuses the C1 admission predicate)
// Q6  material completion requires the corresponding admitted/executed typed
//     result AND independent equality; guidance/refusal/unavailable and
//     historical/counterfactual evidence cannot count
// Q7  the frozen 60-row occurrence identity and the five distinct O rows are
//     conserved; model-only and control rows do NOT inflate coverage
// Q8  a source-only qualification receipt cannot imply native enforcement,
//     installed-artifact provenance or live UX improvement
//
// MODEL-ONLY facts: the datatypes/functions/lemmas below. PRODUCTION facts: the
// rows emitted by the W0/W1 probes and the gate receipt validators, compared by
// the independent comparator. Dafny verification is relative to THIS
// specification: it proves nothing about the OS, the compiler, or the truth of
// the external build/read/receipt observations themselves.
include "aa0521c1.repository-inspection-qualification.dfy"

// ---------------------------------------------------------------------------
// Q1/Q2 — readiness receipt vocabulary
// ---------------------------------------------------------------------------

// A byte/identity binding between an EXPECTED and an OBSERVED identity.
// `Bound` is equality plus the non-emptiness condition, so an absent identity
// ("") can never be bound to anything.
datatype Binding = Binding(expected: string, observed: string)

predicate Bound(b: Binding) {
  |b.expected| > 0 && b.expected == b.observed
}

// Three-valued import observation. ABSENCE and FAILURE are DIFFERENT states.
datatype ImportObservation = Imported | Absent | Failed

// The applicable toolchain identity: the declared pin and the observed version.
datatype Toolchain = Toolchain(declared: string, observed: string)

predicate ToolchainMatch(t: Toolchain) {
  |t.declared| > 0 && t.declared == t.observed
}

datatype ReadinessReceipt = ReadinessReceipt(
  source: Binding,
  pkg: Binding,
  artifact: Binding,
  importState: ImportObservation,
  toolchain: Toolchain,
  claimsReady: bool)

predicate ReceiptValid(r: ReadinessReceipt) {
  Bound(r.source) && Bound(r.pkg) && Bound(r.artifact) &&
  r.importState == Imported && ToolchainMatch(r.toolchain)
}

// A receipt ESTABLISHES readiness only when it claims readiness AND carries
// every required piece of evidence.
predicate EstablishesReadiness(r: ReadinessReceipt) {
  r.claimsReady && ReceiptValid(r)
}

// Q1 — a valid readiness receipt requires correct source/package/artifact
// binding, successful import observation and applicable toolchain identity.
lemma Q1_ReadinessRequiresAllEvidence(r: ReadinessReceipt)
  requires EstablishesReadiness(r)
  ensures Bound(r.source)
  ensures Bound(r.pkg)
  ensures Bound(r.artifact)
  ensures r.importState == Imported
  ensures ToolchainMatch(r.toolchain)
{ }

// Q2 — a STALE artifact (the export exists in source and is ABSENT from the
// actually generated JS: the artifact identity binding is broken) can never
// establish readiness, even when the receipt claims it.
lemma Q2_StaleArtifactCannotEstablish()
  ensures !EstablishesReadiness(ReadinessReceipt(
    Binding("head-1", "head-1"),
    Binding("@cline/shared", "@cline/shared"),
    Binding("dist-expected-sha", "dist-observed-sha"),
    Imported,
    Toolchain("4.11.0", "4.11.0"),
    true))
{ }

// Q2 — a FAILED import observation can never establish readiness.
lemma Q2_FailedImportCannotEstablish()
  ensures !EstablishesReadiness(ReadinessReceipt(
    Binding("head-1", "head-1"),
    Binding("@cline/shared", "@cline/shared"),
    Binding("dist-observed-sha", "dist-observed-sha"),
    Failed,
    Toolchain("4.11.0", "4.11.0"),
    true))
{ }

// Q2 — an ABSENT import observation can never establish readiness, and absence
// is DISTINCT from failure (they are different constructors).
lemma Q2_AbsenceDistinctFromFailure()
  ensures Absent != Failed
  ensures !EstablishesReadiness(ReadinessReceipt(
    Binding("head-1", "head-1"),
    Binding("@cline/shared", "@cline/shared"),
    Binding("dist-observed-sha", "dist-observed-sha"),
    Absent,
    Toolchain("4.11.0", "4.11.0"),
    true))
{ }

// Q2 — a mis-bound toolchain identity can never establish readiness.
lemma Q2_ToolchainMismatchCannotEstablish()
  ensures !EstablishesReadiness(ReadinessReceipt(
    Binding("head-1", "head-1"),
    Binding("@cline/shared", "@cline/shared"),
    Binding("dist-observed-sha", "dist-observed-sha"),
    Imported,
    Toolchain("4.11.0", "4.10.0"),
    true))
{ }

// Non-vacuity: a fully bound, imported, matching receipt DOES establish it.
lemma W_Q1_ReadinessEstablished()
  ensures EstablishesReadiness(ReadinessReceipt(
    Binding("head-1", "head-1"),
    Binding("@cline/shared", "@cline/shared"),
    Binding("dist-observed-sha", "dist-observed-sha"),
    Imported,
    Toolchain("4.11.0", "4.11.0"),
    true))
{ }

// ---------------------------------------------------------------------------
// Q3 — source-admission success requires every mandatory scope's actual
//       terminal PASS for the SAME qualifying subject
// ---------------------------------------------------------------------------

datatype TerminalStatus = ScopePass | ScopeFail | ScopeTimeout | ScopeNotRun

datatype ScopeResult = ScopeResult(scope: string, status: TerminalStatus, subject: string)

function AllScopesPass(results: seq<ScopeResult>, subject: string): bool
  decreases |results|
{
  if |results| == 0 then true
  else results[0].status == ScopePass && results[0].subject == subject &&
       AllScopesPass(results[1..], subject)
}

// Every scope of an all-pass outcome passed for the SAME subject.
lemma AllScopesPassImpliesAll(results: seq<ScopeResult>, subject: string)
  requires AllScopesPass(results, subject)
  ensures forall i :: 0 <= i < |results| ==> results[i].status == ScopePass
  ensures forall i :: 0 <= i < |results| ==> results[i].subject == subject
  decreases |results|
{
  if |results| > 0 {
    AllScopesPassImpliesAll(results[1..], subject);
  }
}

// A source-admission outcome carries the mandatory scope roster, requires every
// scope's terminal PASS for the SAME subject and records transcript
// completeness.
datatype AdmissionOutcome = AdmissionOutcome(
  results: seq<ScopeResult>,
  subject: string,
  transcriptComplete: bool,
  claimsSuccess: bool)

predicate SourceAdmissionSuccess(a: AdmissionOutcome) {
  a.claimsSuccess && a.transcriptComplete && |a.results| > 0 &&
  AllScopesPass(a.results, a.subject)
}

lemma Q3_SuccessRequiresEveryMandatoryPass(a: AdmissionOutcome)
  requires SourceAdmissionSuccess(a)
  ensures forall i :: 0 <= i < |a.results| ==> a.results[i].status == ScopePass
  ensures forall i :: 0 <= i < |a.results| ==> a.results[i].subject == a.subject
{
  AllScopesPassImpliesAll(a.results, a.subject);
}

// A mandatory scope that TIMED OUT cannot be promoted to pass.
lemma Q3_TimeoutNotPromoted()
  ensures !SourceAdmissionSuccess(AdmissionOutcome(
    [ScopeResult("BASE_PROOF", ScopePass, "head-1"),
     ScopeResult("EXECUTABLE", ScopeTimeout, "head-1")],
    "head-1", true, true))
{ }

// A mandatory scope that was never run cannot be promoted to pass.
lemma Q3_UnrunScopeNotPromoted()
  ensures !SourceAdmissionSuccess(AdmissionOutcome(
    [ScopeResult("BASE_PROOF", ScopePass, "head-1"),
     ScopeResult("EXECUTABLE", ScopeNotRun, "head-1")],
    "head-1", true, true))
{ }

// A PARTIAL transcript is never promoted to source-admission success, even when
// every scope it does contain passed.
lemma Q3_PartialTranscriptNotPromoted()
  ensures !SourceAdmissionSuccess(AdmissionOutcome(
    [ScopeResult("BASE_PROOF", ScopePass, "head-1")],
    "head-1", false, true))
{ }

// A scope that passed for a DIFFERENT subject cannot be counted for this one.
lemma Q3_WrongSubjectScopeNotPromoted()
  ensures !SourceAdmissionSuccess(AdmissionOutcome(
    [ScopeResult("BASE_PROOF", ScopePass, "head-1"),
     ScopeResult("EXECUTABLE", ScopePass, "head-2")],
    "head-1", true, true))
{ }

// A local smoke test is not a substitute for a mandatory scope's terminal PASS.
lemma Q3_LocalSmokeNotSubstitute(a: AdmissionOutcome)
  requires a.claimsSuccess && a.transcriptComplete
  requires exists i :: 0 <= i < |a.results| && a.results[i].status != ScopePass
  ensures !SourceAdmissionSuccess(a)
{
  if SourceAdmissionSuccess(a) {
    AllScopesPassImpliesAll(a.results, a.subject);
  }
}

// Non-vacuity: a complete same-subject all-pass outcome IS success.
lemma W_Q3_CompleteOutcomeIsSuccess()
  ensures SourceAdmissionSuccess(AdmissionOutcome(
    [ScopeResult("BASE_PROOF", ScopePass, "head-1"),
     ScopeResult("EXECUTABLE", ScopePass, "head-1")],
    "head-1", true, true))
{ }

// ---------------------------------------------------------------------------
// Q4 — OPD successor admission and differential readiness are INDEPENDENT
// ---------------------------------------------------------------------------

datatype IndependenceFacts = IndependenceFacts(
  opdSuccessorAdmitted: bool,
  differentialReady: bool,
  artifactFresh: bool)

// Readiness as the gate defines it: BOTH independent requirements AND the
// artifact-freshness prerequisite.
predicate IntegratedReady(f: IndependenceFacts) {
  f.opdSuccessorAdmitted && f.differentialReady && f.artifactFresh
}

// OPD admission alone is never differential readiness.
lemma Q4_OpdAloneIsNotDifferentialReadiness()
  ensures !IntegratedReady(IndependenceFacts(true, false, true))
{ }

// Differential readiness alone is never OPD successor admission.
lemma Q4_DifferentialAloneIsNotOpdAdmission()
  ensures !IntegratedReady(IndependenceFacts(false, true, true))
{ }

// Freshness alone substitutes for neither.
lemma Q4_FreshnessAloneSubstitutesForNeither()
  ensures !IntegratedReady(IndependenceFacts(false, false, true))
{ }

// Neither requirement implies the other: each has a model witness where it holds
// alone.
lemma Q4_NeitherImpliesTheOther()
  ensures exists f: IndependenceFacts :: f.opdSuccessorAdmitted && !f.differentialReady
  ensures exists f: IndependenceFacts :: f.differentialReady && !f.opdSuccessorAdmitted
{
  var opdOnly := IndependenceFacts(true, false, true);
  var diffOnly := IndependenceFacts(false, true, true);
  assert opdOnly.opdSuccessorAdmitted && !opdOnly.differentialReady;
  assert diffOnly.differentialReady && !diffOnly.opdSuccessorAdmitted;
}

// Non-vacuity: all three facts together ARE integrated readiness.
lemma W_Q4_FullyIndependentFactsReady()
  ensures IntegratedReady(IndependenceFacts(true, true, true))
{ }

// ---------------------------------------------------------------------------
// Q5 — qualification or registration does NOT imply authorization (reuses the
//       C1 activation/admission vocabulary)
// ---------------------------------------------------------------------------

datatype FeatureSwitch = FeatureEnabled | FeatureDisabled

// Reachability: the activation state makes the capability reachable AND the
// feature switch is not explicitly disabled (explicit disable WINS).
function Reachable(a: ActivationState, sw: FeatureSwitch): bool {
  Activated(a) && sw == FeatureEnabled
}

// Admission requires reachability AND independently valid authority. This is
// the C1 predicate composed with the explicit-disable condition.
predicate AdmittedInspection(a: ActivationState, sw: FeatureSwitch, s: Selection, auth: AuthState) {
  Reachable(a, sw) && AuthValid(auth)
}

// Registration/qualification alone never authorizes: with an INVALID authority
// no feature state admits the call, whatever the reachability is.
lemma Q5_RegistrationDoesNotAuthorize(a: ActivationState, sw: FeatureSwitch, s: Selection, auth: AuthState)
  requires !AuthValid(auth)
  ensures !AdmittedInspection(a, sw, s, auth)
{ }

// Explicit disable WINS: a disabled feature is never reachable, whatever the
// activation state and whatever the authority.
lemma Q5_ExplicitDisableWins(a: ActivationState, s: Selection, auth: AuthState)
  ensures !AdmittedInspection(a, FeatureDisabled, s, auth)
{ }

// The C1 conservation is preserved: qualification never widens authority.
lemma Q5_QualificationNeverWidensAuthority(sw: FeatureSwitch, s: Selection, auth: AuthState)
  requires !AuthValid(auth)
  ensures AdmittedInspection(ActivationState(Unqualified, false, true), sw, s, auth) ==
        AdmittedInspection(ActivationState(Qualified, true, false), sw, s, auth)
{ }

// Non-vacuity: reachable + enabled + valid authority IS admitted.
lemma W_Q5_AdmittedWithAuthority()
  ensures AdmittedInspection(ActivationState(Unqualified, false, true), FeatureEnabled, Selected, Valid)
{ }

// ---------------------------------------------------------------------------
// Q6 — material completion requires the admitted/executed typed result AND
//       independent equality
// ---------------------------------------------------------------------------

datatype ResultClass = TypedComplete | GuidanceResult | RefusalResult | UnavailableResult | HistoricalCounterfactual

datatype ExecutionFacts = ExecutionFacts(
  resultClass: ResultClass,
  admitted: bool,
  executed: bool,
  independentlyEqual: bool)

predicate MaterialCompletion(e: ExecutionFacts) {
  e.resultClass == TypedComplete && e.admitted && e.executed && e.independentlyEqual
}

lemma Q6_MaterialCompletionRequiresAllFacts(e: ExecutionFacts)
  requires MaterialCompletion(e)
  ensures e.resultClass == TypedComplete
  ensures e.admitted && e.executed && e.independentlyEqual
{ }

lemma Q6_GuidanceCannotCount()
  ensures !MaterialCompletion(ExecutionFacts(GuidanceResult, true, true, true))
{ }

lemma Q6_RefusalCannotCount()
  ensures !MaterialCompletion(ExecutionFacts(RefusalResult, true, true, true))
{ }

lemma Q6_UnavailableCannotCount()
  ensures !MaterialCompletion(ExecutionFacts(UnavailableResult, true, true, true))
{ }

lemma Q6_HistoricalCannotCount()
  ensures !MaterialCompletion(ExecutionFacts(HistoricalCounterfactual, true, true, true))
{ }

// An executed typed result WITHOUT independent equality is not material.
lemma Q6_NoIndependentEqualityIsNotMaterial()
  ensures !MaterialCompletion(ExecutionFacts(TypedComplete, true, true, false))
{ }

// A typed result that was never admitted/executed is not material.
lemma Q6_NotAdmittedIsNotMaterial()
  ensures !MaterialCompletion(ExecutionFacts(TypedComplete, false, true, true))
  ensures !MaterialCompletion(ExecutionFacts(TypedComplete, true, false, true))
{ }

// Non-vacuity: an admitted, executed, independently equal typed result IS
// material completion.
lemma W_Q6_MaterialComplete()
  ensures MaterialCompletion(ExecutionFacts(TypedComplete, true, true, true))
{ }

// ---------------------------------------------------------------------------
// Q7 — frozen 60-row occurrence identity and five distinct O rows conserved;
//       model-only / control rows do NOT inflate coverage
// ---------------------------------------------------------------------------

datatype RowKind = ProductionRow | ModelOnlyRow | ControlRow
datatype Row = Row(key: string, kind: RowKind)

function CountKind(rows: seq<Row>, k: RowKind): nat
  decreases |rows|
{
  if |rows| == 0 then 0
  else (if rows[0].kind == k then 1 else 0) + CountKind(rows[1..], k)
}

lemma CountKindAppend(a: seq<Row>, b: seq<Row>, k: RowKind)
  ensures CountKind(a + b, k) == CountKind(a, k) + CountKind(b, k)
  decreases |a|
{
  if |a| == 0 {
    assert a + b == b;
    assert CountKind(a, k) == 0;
  } else {
    assert (a + b)[0] == a[0];
    assert (a + b)[1..] == a[1..] + b;
    assert CountKind(a + b, k) == (if a[0].kind == k then 1 else 0) + CountKind(a[1..] + b, k);
    assert CountKind(a, k) == (if a[0].kind == k then 1 else 0) + CountKind(a[1..], k);
    CountKindAppend(a[1..], b, k);
  }
}

lemma CountKindNoRows(rows: seq<Row>, k: RowKind)
  requires forall r :: r in rows ==> r.kind != k
  ensures CountKind(rows, k) == 0
  decreases |rows|
{
  if |rows| > 0 {
    CountKindNoRows(rows[1..], k);
  }
}

predicate DistinctRowKeys(rows: seq<Row>) {
  forall i, j :: 0 <= i < j < |rows| ==> rows[i].key != rows[j].key
}

// The FROZEN word: 60 production occurrence rows with distinct identities and
// five distinct O-objective keys among them.
predicate FrozenDenominator(rows: seq<Row>, oKeys: seq<string>) {
  |rows| == 60 &&
  CountKind(rows, ProductionRow) == 60 &&
  DistinctRowKeys(rows) &&
  |oKeys| == 5 &&
  (forall i, j :: 0 <= i < j < |oKeys| ==> oKeys[i] != oKeys[j]) &&
  (forall k :: k in oKeys ==> exists r :: r in rows && r.key == k)
}

// Coverage is the count of PRODUCTION rows only.
function Coverage(rows: seq<Row>): nat {
  CountKind(rows, ProductionRow)
}

// Adding model-only or control rows does NOT inflate production coverage.
lemma Q7_ModelOnlyDoesNotInflateCoverage(rows: seq<Row>, extra: seq<Row>)
  requires forall r :: r in extra ==> r.kind == ModelOnlyRow || r.kind == ControlRow
  ensures Coverage(rows + extra) == Coverage(rows)
{
  CountKindAppend(rows, extra, ProductionRow);
  assert forall r :: r in extra ==> r.kind != ProductionRow;
  CountKindNoRows(extra, ProductionRow);
}

// The frozen 60-row denominator is conserved: coverage is exactly 60.
lemma Q7_FrozenDenominatorConserved(rows: seq<Row>, oKeys: seq<string>)
  requires FrozenDenominator(rows, oKeys)
  ensures Coverage(rows) == 60
{ }

// Collapsing an occurrence loses a row: the denominator cannot silently shrink.
lemma Q7_OccurrenceCollapseLosesRow(rows: seq<Row>, j: int)
  requires 0 <= j < |rows|
  ensures |(rows[..j] + rows[j+1..])| == |rows| - 1
{ }

// A model-only row counted as production would be an inflation: it is not.
lemma Q7_ModelOnlyRowIsNotProduction()
  ensures CountKind([Row("mw-1", ModelOnlyRow)], ProductionRow) == 0
  ensures Coverage([Row("mw-1", ModelOnlyRow)]) == 0
{ }

// ---------------------------------------------------------------------------
// Q8 — a source-only qualification receipt cannot imply native enforcement,
//       installed-artifact provenance or live UX improvement
// ---------------------------------------------------------------------------

datatype Claim = SourceQualified | NativeEnforced | InstalledArtifactProvenance | LiveUxImproved

// Which claims a SOURCE-ONLY receipt supports.
predicate SourceOnlySupports(c: Claim) {
  c == SourceQualified
}

lemma Q8_SourceOnlyDoesNotImplyNative()
  ensures !SourceOnlySupports(NativeEnforced)
{ }

lemma Q8_SourceOnlyDoesNotImplyInstalledProvenance()
  ensures !SourceOnlySupports(InstalledArtifactProvenance)
{ }

lemma Q8_SourceOnlyDoesNotImplyLiveUx()
  ensures !SourceOnlySupports(LiveUxImproved)
{ }

// The C1 F8 UX conservation is inherited unchanged: a measured UX decrease
// needs a complete materially equivalent authorized pair with evidence on BOTH
// sides; missing evidence never becomes a positive claim.
lemma Q8_UxImprovementNeedsPairedEvidence(p: PairedResult)
  requires !(EvidencePresent(p.beforeEvidence) && EvidencePresent(p.afterEvidence))
  ensures !UxDecreaseEstablished(p)
{ }

// Non-vacuity: the source-only claim itself IS supported by a source-only
// receipt.
lemma W_Q8_SourceClaimSupported()
  ensures SourceOnlySupports(SourceQualified)
{ }
