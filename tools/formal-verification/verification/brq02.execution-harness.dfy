// ACT-CLINEMM-VE-BRQ-02 — TEST-ONLY EXECUTION HARNESS over the verified BRQ model.
//
// It PROVES NOTHING: it `include`s the unchanged verified model
// (brq02.baseline-relative-qualification.dfy, byte-for-byte conserved) and
// EXECUTES the model's own executable functions on the W2 witness matrix,
// printing deterministic machine-readable rows. There is no hand-written clone of
// the algorithm here: every value printed is computed by the compiled verified
// model.
//
// The gate `brq02.formal-verify.ts` copies this file together with the model
// into a disposable directory, compiles it with `dafny build --target:js`, runs
// the compiled artifact and compares the rows against an INDEPENDENT expected
// map held in the gate.
include "brq02.baseline-relative-qualification.dfy"

// ------------------------------------------------------------------ names

function ResultName(r: Result): string {
  match r
  case RPass => "PASS"
  case RBaselinePreserved => "BASELINE_PRESERVED"
  case RRegression => "REGRESSION"
  case RIndeterminate => "INDETERMINATE"
}

function CauseName(c: RefusalCause): string {
  match c
  case RCMissingAuthorization => "missing_authorization"
  case RCDerivedResultMismatch => "derived_result_mismatch"
  case RCBindingMismatch => "binding_mismatch"
  case RCStaleEpoch => "stale_epoch"
  case RCAssuranceMismatch => "assurance_mismatch"
  case RCResultNotEligible => "result_not_eligible"
  case RCAbsoluteEvidenceNotValid => "absolute_evidence_not_valid"
}

function CreditName(c: Credit): string {
  match c
  case CAbsolutePass => "ABSOLUTE_PASS"
  case CNonRegressionCredit => "NON_REGRESSION_CREDIT"
  case CRefused(cause) => "REFUSED:" + CauseName(cause)
}

function EpochName(e: nat): string {
  if e == 0 then "e0" else if e == 1 then "e1" else if e == 2 then "e2" else "eN"
}

function AuthName(cmp: ComparisonBinding): string {
  match cmp
  case NoComparisonAuth => "noauth"
  case ComparisonAuthorized(_) => "bound"
}

function StateName(st: BaselineState): string {
  match st
  case NoBaseline => "NO_BASELINE"
  case Admitted(e, _, cmp) => "ADMITTED(" + EpochName(e) + "," + AuthName(cmp) + ")"
}

// ------------------------------------------------------------------ fixtures

const REPO: RepoId := RepoId("repo-A")
const BASE_SUBJECT: SubjectId := SubjectId("c-base", "t-base", "d-base")
const CUR_SUBJECT: SubjectId := SubjectId("c-cur", "t-cur", "d-cur")
const DEF: DefinitionId := DefinitionId("clinemm.commit-subject.bun-test.v1", "check-1", "defdigest-1")
const RUNNER: RunnerId := RunnerId("exe-digest-1", "bun-1.4.4")
const POLICY_REV: string := "policy-1"
const ORACLE_ENV: string := "oracle-1"
const BASE_INV: string := "invocation-base"
const CUR_INV: string := "invocation-subject"
const TASK: string := "task-1"
const SESSION: string := "session-1"
const ITEM: string := "obligation-1"
const REQREV: nat := 1
const EPOCH: nat := 0

function MkObs(role: Role, subj: SubjectId, inv: string, cases: seq<CaseEntry>): Observation {
  Observation(role, REPO, subj, DEF, RUNNER, POLICY_REV, ORACLE_ENV, inv,
    TASK, SESSION, ITEM, REQREV, EPOCH,
    Complete, TermExit(0), Compatible, Stable, HostAnchored, ValidatedObservation, cases)
}

function BaseObs(cases: seq<CaseEntry>): Observation {
  MkObs(Baseline, BASE_SUBJECT, BASE_INV, cases)
}

function SubjObs(cases: seq<CaseEntry>): Observation {
  MkObs(Subject, CUR_SUBJECT, CUR_INV, cases)
}

const AUTH: ScopeAuth := ScopeAuth(REPO, BASE_SUBJECT, CUR_SUBJECT, DEF, RUNNER,
  POLICY_REV, ORACLE_ENV, EPOCH, BASE_INV, CUR_INV)

const REQ_AB: seq<string> := ["t/a", "t/b"]
const REQ_ABC: seq<string> := ["t/a", "t/b", "t/c"]

function SigA(): Signature { KnownSig("sig-A") }
function SigA2(): Signature { KnownSig("sig-A2") }
function SigB(): Signature { KnownSig("sig-B") }
function SigC(): Signature { KnownSig("sig-C") }

// ------------------------------------------------------------------ printers

method P(id: string, b: Observation, s: Observation, a: ScopeAuth, required: seq<string>, admitsNewCases: bool) {
  print id, "|", ResultName(Classify(b, s, a, required, admitsNewCases)), "\n";
}

method C(id: string, ctx: CreditContext) {
  print id, "|", CreditName(AdmitCredit(ctx)), "\n";
}

method S(id: string, st: BaselineState) {
  print id, "|", StateName(st), "\n";
}

// ------------------------------------------------------------------ context builders

function Binding(): ObligationBinding {
  ObligationBinding(TASK, SESSION, ITEM, REQREV)
}

function RelObligation(): Obligation {
  Obligation(OKNonRegression, AssuranceLevel(1), Binding())
}

function AbsObligation(): Obligation {
  Obligation(OKAbsolute, AssuranceLevel(1), Binding())
}

function Authz(present: bool, committed: bool): RelativeAuthorization {
  RelativeAuthorization(present, committed, AUTH, Binding(), AssuranceLevel(1))
}

function AbsEv(ok: bool): AbsoluteEvidence {
  AbsoluteEvidence(ok, ok, ok, ok)
}

function Content1(): BaselineContent {
  BaselineContent(Baseline, REPO, BASE_SUBJECT, DEF, POLICY_REV, true, true)
}

function Content2(): BaselineContent {
  BaselineContent(Baseline, REPO, CUR_SUBJECT, DEF, POLICY_REV, true, true)
}

function Admitted0(): BaselineState {
  Admitted(0, Content1(), NoComparisonAuth)
}

// The claim is the DERIVED result for this exact paired input (a bound claim).
function Ctx(
  oblig: Obligation,
  b: Observation,
  s: Observation,
  auth: RelativeAuthorization,
  abs: AbsoluteEvidence,
  st: BaselineState
): CreditContext {
  CreditContext(oblig, b, s, REQ_AB, false,
    ComparisonClaim(Classify(b, s, auth.scope, REQ_AB, false)), auth, abs, st)
}

// ---------------------------------------------------------------- observation variants

function WithTerminal(o: Observation, t: TerminalState): Observation { o.(terminal := t) }
function WithCompleteness(o: Observation, c: Completeness): Observation { o.(completeness := c) }
function WithCompat(o: Observation, c: Compatibility): Observation { o.(compat := c) }
function WithStability(o: Observation, st: Stability): Observation { o.(stability := st) }
function WithAnchor(o: Observation, a: AnchorState): Observation { o.(anchor := a) }
function WithRole(o: Observation, r: Role): Observation { o.(role := r) }
function WithRepo(o: Observation, r: RepoId): Observation { o.(repoId := r) }
function WithSubject(o: Observation, s: SubjectId): Observation { o.(subjectId := s) }
function WithDef(o: Observation, d: DefinitionId): Observation { o.(defId := d) }
function WithPolicy(o: Observation, p: string): Observation { o.(policyRev := p) }
function WithTask(o: Observation, t: string): Observation { o.(taskId := t) }
function WithSession(o: Observation, sn: string): Observation { o.(sessionId := sn) }
function WithItem(o: Observation, i: string): Observation { o.(obligationId := i) }
function WithReqRev(o: Observation, n: nat): Observation { o.(requestRevision := n) }
function WithInvocation(o: Observation, i: string): Observation { o.(invocationId := i) }
function WithCasesOf(o: Observation, es: seq<CaseEntry>): Observation { o.(cases := es) }

// ------------------------------------------------------------------ W2 matrix

method Main() {
  // Clean pair (all required cases pass).
  var cleanCases: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Pass)];
  var bc := BaseObs(cleanCases);
  var sc := SubjObs(cleanCases);

  P("W01-clean-pair", bc, sc, AUTH, REQ_AB, false);
  C("W01-clean-pair-relative-credit", Ctx(RelObligation(), bc, sc, Authz(true, true), AbsEv(false), Admitted0()));

  // Historical A persists (same signature).
  var persistCases: seq<CaseEntry> := [CaseEntry("t/a", Fail(SigA())), CaseEntry("t/b", Pass)];
  P("W02-historical-a-persists", BaseObs(persistCases), SubjObs(persistCases), AUTH, REQ_AB, false);

  // Historical A,B -> B: lower failure count, still BASELINE_PRESERVED.
  var abCases: seq<CaseEntry> := [CaseEntry("t/a", Fail(SigA())), CaseEntry("t/b", Fail(SigB()))];
  var bOnlyCases: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Fail(SigB()))];
  P("W03-historical-ab-to-b", BaseObs(abCases), SubjObs(bOnlyCases), AUTH, REQ_AB, false);

  // Historical A,B -> C: lower total failure count, still REGRESSION.
  var abcBBase: seq<CaseEntry> := [CaseEntry("t/a", Fail(SigA())), CaseEntry("t/b", Fail(SigB())), CaseEntry("t/c", Pass)];
  var abcCSubj: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Pass), CaseEntry("t/c", Fail(SigC()))];
  P("W04-historical-ab-to-c", BaseObs(abcBBase), SubjObs(abcCSubj), AUTH, REQ_ABC, false);

  // Historical A -> B: equal total failure count, REGRESSION.
  var aBase: seq<CaseEntry> := [CaseEntry("t/a", Fail(SigA())), CaseEntry("t/b", Pass)];
  var bSubj: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Fail(SigB()))];
  P("W05-historical-a-to-b", BaseObs(aBase), SubjObs(bSubj), AUTH, REQ_AB, false);

  // Same ID, known non-equivalent signature -> REGRESSION.
  var a2Subj: seq<CaseEntry> := [CaseEntry("t/a", Fail(SigA2())), CaseEntry("t/b", Pass)];
  P("W06-same-id-non-equivalent-sig", BaseObs(aBase), SubjObs(a2Subj), AUTH, REQ_AB, false);

  // Same ID, unknown necessary equivalence -> INDETERMINATE.
  var aUnknownSubj: seq<CaseEntry> := [CaseEntry("t/a", Fail(UnknownSig)), CaseEntry("t/b", Pass)];
  P("W07-same-id-unknown-equivalence", BaseObs(aBase), SubjObs(aUnknownSubj), AUTH, REQ_AB, false);

  // All old failures fixed, all required tests executed -> PASS.
  P("W08-all-old-failures-fixed", BaseObs(aBase), SubjObs(cleanCases), AUTH, REQ_AB, false);

  // New passing case under authorized expanded inventory.
  var cleanExpanded: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Pass), CaseEntry("t/c", Pass)];
  P("W09a-new-passing-expanded", bc, SubjObs(cleanExpanded), AUTH, REQ_AB, true);
  var persistExpanded: seq<CaseEntry> := [CaseEntry("t/a", Fail(SigA())), CaseEntry("t/b", Pass), CaseEntry("t/c", Pass)];
  P("W09b-new-passing-expanded-with-debt", BaseObs(aBase), SubjObs(persistExpanded), AUTH, REQ_AB, true);

  // New failing case under authorized expansion -> REGRESSION.
  var newFailExpanded: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Pass), CaseEntry("t/c", Fail(SigC()))];
  P("W10-new-failing-expanded", bc, SubjObs(newFailExpanded), AUTH, REQ_AB, true);

  // Required baseline case removed / skipped / unexecuted -> INDETERMINATE.
  var removedCases: seq<CaseEntry> := [CaseEntry("t/a", Pass)];
  P("W11a-required-removed", bc, SubjObs(removedCases), AUTH, REQ_AB, false);
  var skippedCases: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Skip)];
  P("W11b-required-skipped", bc, SubjObs(skippedCases), AUTH, REQ_AB, false);
  var errorCases: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Error)];
  P("W11c-required-error", bc, SubjObs(errorCases), AUTH, REQ_AB, false);

  // Duplicate / ambiguous case keys -> INDETERMINATE.
  var dupSubj: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/a", Pass), CaseEntry("t/b", Pass)];
  P("W12a-duplicate-subject-key", bc, SubjObs(dupSubj), AUTH, REQ_AB, false);
  var dupBase: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/a", Pass), CaseEntry("t/b", Pass)];
  P("W12b-duplicate-baseline-key", BaseObs(dupBase), sc, AUTH, REQ_AB, false);
  var ambiguousSubj: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/a", Fail(SigA())), CaseEntry("t/b", Pass)];
  P("W12c-ambiguous-id", bc, SubjObs(ambiguousSubj), AUTH, REQ_AB, false);

  // Empty scope / incomplete report / terminal contradiction -> INDETERMINATE.
  P("W13a-empty-scope", bc, sc, AUTH, [], false);
  P("W13b-incomplete-report", bc, WithCompleteness(sc, Incomplete("truncated")), AUTH, REQ_AB, false);
  P("W13c-terminal-contradiction", bc, WithTerminal(sc, TermContradictory), AUTH, REQ_AB, false);

  // Timeout / cancellation / runner failure -> INDETERMINATE.
  P("W14a-timeout", bc, WithTerminal(sc, TermTimeout), AUTH, REQ_AB, false);
  P("W14b-cancelled", bc, WithTerminal(sc, TermCancelled), AUTH, REQ_AB, false);
  P("W14c-runner-failure", bc, WithTerminal(sc, TermRunnerError), AUTH, REQ_AB, false);

  // Unknown comparison compatibility / unstable result -> INDETERMINATE.
  P("W15a-unknown-compat", bc, WithCompat(sc, UnknownCompat), AUTH, REQ_AB, false);
  P("W15b-unstable", bc, WithStability(sc, Unstable), AUTH, REQ_AB, false);

  // Permuted unique entries conserve classification and credit.
  var permSubjCases: seq<CaseEntry> := [CaseEntry("t/b", Pass), CaseEntry("t/a", Fail(SigA()))];
  var persistBase := BaseObs(persistCases);
  var persistSubj := SubjObs(persistCases);
  P("W16-original-classification", persistBase, persistSubj, AUTH, REQ_AB, false);
  P("W16-permuted-classification", persistBase, SubjObs(permSubjCases), AUTH, REQ_AB, false);
  C("W16-permuted-credit", Ctx(RelObligation(), persistBase, SubjObs(permSubjCases), Authz(true, true), AbsEv(false), Admitted0()));

  // All four results with no absolute evidence -> no absolute credit.
  C("W17-pass-no-absolute",
    CreditContext(AbsObligation(), bc, sc, REQ_AB, false, ComparisonClaim(RPass), Authz(true, true), AbsEv(false), Admitted0()));
  C("W17-baseline-preserved-no-absolute",
    CreditContext(AbsObligation(), persistBase, persistSubj, REQ_AB, false, ComparisonClaim(RBaselinePreserved), Authz(true, true), AbsEv(false), Admitted0()));
  C("W17-regression-no-absolute",
    CreditContext(AbsObligation(), BaseObs(aBase), SubjObs(bSubj), REQ_AB, false, ComparisonClaim(RRegression), Authz(true, true), AbsEv(false), Admitted0()));
  C("W17-indeterminate-no-absolute",
    CreditContext(AbsObligation(), bc, WithTerminal(sc, TermTimeout), REQ_AB, false, ComparisonClaim(RIndeterminate), Authz(true, true), AbsEv(false), Admitted0()));

  // Valid incumbent absolute receipt with relative inputs varied -> same credit.
  C("W18a-absolute-varied-no-auth",
    CreditContext(AbsObligation(), bc, sc, REQ_AB, false, ComparisonClaim(RPass), Authz(false, false), AbsEv(true), Admitted0()));
  C("W18b-absolute-varied-wrong-claim",
    CreditContext(AbsObligation(), bc, sc, REQ_AB, false, ComparisonClaim(RRegression), Authz(true, true), AbsEv(true), NoBaseline));
  C("W18c-absolute-varied-indeterminate-pair",
    CreditContext(AbsObligation(), bc, WithTerminal(sc, TermTimeout), REQ_AB, false, ComparisonClaim(RIndeterminate), Authz(false, false), AbsEv(true), NoBaseline));

  // Valid relative result but no explicit authorization -> refused.
  C("W19a-relative-no-authorization", Ctx(RelObligation(), bc, sc, Authz(false, true), AbsEv(false), Admitted0()));
  C("W19b-relative-not-committed", Ctx(RelObligation(), bc, sc, Authz(true, false), AbsEv(false), Admitted0()));

  // W20: valid relative result; isolate each required binding dimension.
  C("W20-base-relative-credit", Ctx(RelObligation(), bc, sc, Authz(true, true), AbsEv(false), Admitted0()));
  C("W20a-stale-epoch", Ctx(RelObligation(), bc, sc, Authz(true, true), AbsEv(false), Admitted(1, Content1(), NoComparisonAuth)));
  C("W20b-wrong-role", Ctx(RelObligation(), WithRole(bc, Subject), sc, Authz(true, true), AbsEv(false), Admitted0()));
  C("W20c-wrong-repository", Ctx(RelObligation(), WithRepo(bc, RepoId("repo-B")), WithRepo(sc, RepoId("repo-B")), Authz(true, true), AbsEv(false), Admitted0()));
  C("W20d-wrong-source", Ctx(RelObligation(), bc, WithSubject(sc, SubjectId("c-other", "t-other", "d-other")), Authz(true, true), AbsEv(false), Admitted0()));
  C("W20e-wrong-check", Ctx(RelObligation(), bc, WithDef(sc, DefinitionId("clinemm.commit-subject.bun-test.v1", "check-2", "defdigest-2")), Authz(true, true), AbsEv(false), Admitted0()));
  C("W20f-wrong-scope", Ctx(RelObligation(), bc, WithPolicy(sc, "policy-2"), Authz(true, true), AbsEv(false), Admitted0()));
  C("W20g-wrong-task", Ctx(RelObligation(), bc, WithTask(sc, "task-2"), Authz(true, true), AbsEv(false), Admitted0()));
  C("W20h-wrong-session", Ctx(RelObligation(), bc, WithSession(sc, "session-2"), Authz(true, true), AbsEv(false), Admitted0()));
  C("W20i-wrong-item", Ctx(RelObligation(), bc, WithItem(sc, "obligation-2"), Authz(true, true), AbsEv(false), Admitted0()));
  C("W20j-wrong-request", Ctx(RelObligation(), bc, WithReqRev(sc, 2), Authz(true, true), AbsEv(false), Admitted0()));
  C("W20k-wrong-invocation", Ctx(RelObligation(), bc, WithInvocation(sc, "invocation-other"), Authz(true, true), AbsEv(false), Admitted0()));

  // W21: missing trust anchor / insufficient assurance -> refused.
  C("W21a-missing-anchor", Ctx(RelObligation(), bc, WithAnchor(sc, Unanchored), Authz(true, true), AbsEv(false), Admitted0()));
  C("W21b-insufficient-assurance",
    Ctx(Obligation(OKNonRegression, AssuranceLevel(2), Binding()), bc, sc, Authz(true, true), AbsEv(false), Admitted0()));

  // W22: authorized baseline establishment and later authorized replacement.
  var st0 := Step(NoBaseline, OpEstablish(Content1(), true, true));
  S("W22a-establish", st0);
  var st1 := Step(st0, OpReplace(Content2(), true, true));
  S("W22b-replace", st1);
  C("W22c-prior-admission-stale", Ctx(RelObligation(), bc, sc, Authz(true, true), AbsEv(false), st1));

  // W23: unauthorized update or candidate PASS attempting advancement.
  S("W23a-unauthorized-establish", Step(NoBaseline, OpEstablish(Content1(), false, true)));
  S("W23b-unauthorized-replace", Step(st0, OpReplace(Content2(), false, false)));
  S("W23c-candidate-pass-no-advance", Step(st0, OpCandidateEvaluation(RPass)));
  S("W23d-op-unauthorized-no-change", Step(st0, OpUnauthorized));
}
