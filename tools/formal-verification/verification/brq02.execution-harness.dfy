// ACT-CLINEMM-VE-BRQ-02-C1 — TEST-ONLY EXECUTION HARNESS over the CORRECTED
// verified BRQ model.
//
// It PROVES NOTHING: it `include`s the verified model
// (brq02.baseline-relative-qualification.dfy, byte-for-byte) and EXECUTES the
// model's own executable functions on the witness matrix, printing deterministic
// machine-readable rows. Every printed value is computed by the compiled
// verified model.
include "brq02.baseline-relative-qualification.dfy"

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
  if e == 0 then "0" else if e == 1 then "1" else "N"
}

function AuthName(cmp: ComparisonBinding): string {
  match cmp
  case NoComparisonAuth => "noauth"
  case ComparisonAuthorized(_) => "bound"
}

function StateName(st: BaselineState): string {
  match st
  case NoBaseline => "NO_BASELINE"
  case Admitted(e, _, cmp) => "ADMITTED(e" + EpochName(e) + "," + AuthName(cmp) + ")"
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

const BASE_OBS: ObservationId := ObservationId("obs-base-1")
const SUBJ_OBS: ObservationId := ObservationId("obs-subj-1")
const BASE_OBS2: ObservationId := ObservationId("obs-base-2")
const OTHER_OBS: ObservationId := ObservationId("obs-base-other")

const AUTH: ScopeAuth := ScopeAuth(REPO, BASE_SUBJECT, CUR_SUBJECT, DEF, RUNNER,
  POLICY_REV, ORACLE_ENV, EPOCH, BASE_INV, CUR_INV)
const REQ_AB: seq<string> := ["t/a", "t/b"]
const REQ_ABC: seq<string> := ["t/a", "t/b", "t/c"]
const REQ_A: seq<string> := ["t/a"]

function SigA(): Signature { KnownSig("sig-A") }
function SigA2(): Signature { KnownSig("sig-A2") }
function SigB(): Signature { KnownSig("sig-B") }
function SigC(): Signature { KnownSig("sig-C") }

// Normalize the test-execution fixture's terminal to the actual admitted
// terminal status: exit 0 iff no executed failure, exit 1 iff at least one
// executed failure. A positive FAIL fixture is NEVER encoded as a success exit.
function TermFor(cases: seq<CaseEntry>): TerminalState {
  if HasExecutedFailure(cases) then TermExit(1) else TermExit(0)
}

function MkObs(role: Role, subj: SubjectId, obsId: ObservationId, inv: string,
  term: TerminalState, cases: seq<CaseEntry>): Observation {
  Observation(role, REPO, subj, DEF, RUNNER, POLICY_REV, ORACLE_ENV, obsId, inv,
    TASK, SESSION, ITEM, REQREV, EPOCH,
    Complete, term, Compatible, Stable, HostAnchored, ValidatedObservation, cases)
}

function BaseObs(cases: seq<CaseEntry>): Observation {
  MkObs(Baseline, BASE_SUBJECT, BASE_OBS, BASE_INV, TermFor(cases), cases)
}

function SubjObs(cases: seq<CaseEntry>): Observation {
  MkObs(Subject, CUR_SUBJECT, SUBJ_OBS, CUR_INV, TermFor(cases), cases)
}

// baseline observation with an ALTERNATE opaque observation identity (same
// source revision) for identity-substitution negatives.
function BaseObsOtherId(cases: seq<CaseEntry>): Observation {
  MkObs(Baseline, BASE_SUBJECT, OTHER_OBS, BASE_INV, TermFor(cases), cases)
}


function WithTerminal(o: Observation, t: TerminalState): Observation { o.(terminal := t) }
function WithCompleteness(o: Observation, c: Completeness): Observation { o.(completeness := c) }
function WithCompat(o: Observation, c: Compatibility): Observation { o.(compat := c) }
function WithStability(o: Observation, st: Stability): Observation { o.(stability := st) }
function WithAnchor(o: Observation, a: AnchorState): Observation { o.(anchor := a) }
function WithRole(o: Observation, r: Role): Observation { o.(role := r) }
function WithRepo(o: Observation, r: RepoId): Observation { o.(repoId := r) }
function WithSubject(o: Observation, s: SubjectId): Observation { o.(subjectId := s) }
function WithObsId(o: Observation, i: ObservationId): Observation { o.(obsId := i) }
function WithDef(o: Observation, d: DefinitionId): Observation { o.(defId := d) }
function WithPolicy(o: Observation, p: string): Observation { o.(policyRev := p) }
function WithTask(o: Observation, t: string): Observation { o.(taskId := t) }
function WithSession(o: Observation, sn: string): Observation { o.(sessionId := sn) }
function WithItem(o: Observation, i: string): Observation { o.(obligationId := i) }
function WithReqRev(o: Observation, n: nat): Observation { o.(requestRevision := n) }
function WithInvocation(o: Observation, i: string): Observation { o.(invocationId := i) }
function WithEpoch(o: Observation, e: nat): Observation { o.(baselineEpoch := e) }

function Binding(): ObligationBinding { ObligationBinding(TASK, SESSION, ITEM, REQREV) }
function RelObligation(): Obligation { Obligation(OKNonRegression, AssuranceLevel(1), Binding()) }
function AbsObligation(): Obligation { Obligation(OKAbsolute, AssuranceLevel(1), Binding()) }
function AbsEv(ok: bool): AbsoluteEvidence { AbsoluteEvidence(ok, ok, ok, ok) }

function ContentFor(obsId: ObservationId, required: seq<string>): BaselineContent {
  BaselineContent(Baseline, REPO, BASE_SUBJECT, DEF, POLICY_REV, obsId, required, true, true)
}

function AuthFor(rev: nat, obsId: ObservationId, required: seq<string>, admitsNewCases: bool): ComparisonAuth {
  ComparisonAuth(rev, AUTH, obsId, required, admitsNewCases, AssuranceLevel(1), Binding())
}

// Build the authorized lifecycle state ACTUALLY through Step transitions:
// establish the baseline content, then authorize the comparison.
function PosState(auth: ComparisonAuth): BaselineState {
  Step(Step(NoBaseline, OpEstablish(ContentFor(auth.baselineObsId, auth.required), true, true)),
       OpAuthorizeComparison(auth, true, true))
}

// Relative credit context built from the supplied authorization; the claim is the
// DERIVED result under that authorization's scope/inventory/policy.
function RelCtx(b: Observation, s: Observation, auth: ComparisonAuth, st: BaselineState, provided: AssuranceLevel): CreditContext {
  CreditContext(RelObligation(), b, s,
    ComparisonClaim(Classify(b, s, auth.scope, auth.required, auth.admitsNewCases)),
    RelativeAuthorization(true, true, auth, provided), AbsEv(false), st)
}

function AbsCtx(b: Observation, s: Observation, claim: Result, abs: AbsoluteEvidence, auth: ComparisonAuth, st: BaselineState): CreditContext {
  CreditContext(AbsObligation(), b, s, ComparisonClaim(claim),
    RelativeAuthorization(true, true, auth, AssuranceLevel(1)), abs, st)
}

method P(id: string, b: Observation, s: Observation, required: seq<string>, admitsNewCases: bool) {
  print id, "|", ResultName(Classify(b, s, AUTH, required, admitsNewCases)), "\n";
}

method C(id: string, ctx: CreditContext) {
  print id, "|", CreditName(AdmitCredit(ctx)), "\n";
}

method S(id: string, st: BaselineState) {
  print id, "|", StateName(st), "\n";
}


// ------------------------------------------------------------------ W3 matrix

method Main() {
  var cleanAB: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Pass)];
  var cleanA: seq<CaseEntry> := [CaseEntry("t/a", Pass)];
  var persistCases: seq<CaseEntry> := [CaseEntry("t/a", Fail(SigA())), CaseEntry("t/b", Pass)];
  var abCases: seq<CaseEntry> := [CaseEntry("t/a", Fail(SigA())), CaseEntry("t/b", Fail(SigB()))];
  var bOnlyCases: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Fail(SigB()))];
  var abcBBase: seq<CaseEntry> := [CaseEntry("t/a", Fail(SigA())), CaseEntry("t/b", Fail(SigB())), CaseEntry("t/c", Pass)];
  var abcCSubj: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Pass), CaseEntry("t/c", Fail(SigC()))];
  var aBase: seq<CaseEntry> := [CaseEntry("t/a", Fail(SigA())), CaseEntry("t/b", Pass)];
  var bSubj: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Fail(SigB()))];
  var a2Subj: seq<CaseEntry> := [CaseEntry("t/a", Fail(SigA2())), CaseEntry("t/b", Pass)];
  var aUnknownSubj: seq<CaseEntry> := [CaseEntry("t/a", Fail(UnknownSig)), CaseEntry("t/b", Pass)];
  var cleanExpanded: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Pass), CaseEntry("t/c", Pass)];
  var persistExpanded: seq<CaseEntry> := [CaseEntry("t/a", Fail(SigA())), CaseEntry("t/b", Pass), CaseEntry("t/c", Pass)];
  var newFailExpanded: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Pass), CaseEntry("t/c", Fail(SigC()))];
  var removedCases: seq<CaseEntry> := [CaseEntry("t/a", Pass)];
  var skippedCases: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Skip)];
  var errorCases: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Error)];
  var dupSubj: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/a", Pass), CaseEntry("t/b", Pass)];
  var ambiguousSubj: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/a", Fail(SigA())), CaseEntry("t/b", Pass)];
  var permSubjCases: seq<CaseEntry> := [CaseEntry("t/b", Pass), CaseEntry("t/a", Fail(SigA()))];
  var permBaseCases: seq<CaseEntry> := [CaseEntry("t/b", Pass), CaseEntry("t/a", Fail(SigA()))];
  var cleanPerm: seq<CaseEntry> := [CaseEntry("t/b", Pass), CaseEntry("t/a", Pass)];

  // ---- retained R1 classification witnesses (normalized terminals) ----------
  P("W01-clean-pair", BaseObs(cleanAB), SubjObs(cleanAB), REQ_AB, false);
  P("W02-historical-a-persists", BaseObs(persistCases), SubjObs(persistCases), REQ_AB, false);
  P("W03-historical-ab-to-b", BaseObs(abCases), SubjObs(bOnlyCases), REQ_AB, false);
  P("W04-historical-ab-to-c", BaseObs(abcBBase), SubjObs(abcCSubj), REQ_ABC, false);
  P("W05-historical-a-to-b", BaseObs(aBase), SubjObs(bSubj), REQ_AB, false);
  P("W06-same-id-non-equivalent-sig", BaseObs(aBase), SubjObs(a2Subj), REQ_AB, false);
  P("W07-same-id-unknown-equivalence", BaseObs(aBase), SubjObs(aUnknownSubj), REQ_AB, false);
  P("W08-all-old-failures-fixed", BaseObs(aBase), SubjObs(cleanAB), REQ_AB, false);
  P("W09a-new-passing-expanded", BaseObs(cleanAB), SubjObs(cleanExpanded), REQ_AB, true);
  P("W09b-new-passing-expanded-with-debt", BaseObs(aBase), SubjObs(persistExpanded), REQ_AB, true);
  P("W10-new-failing-expanded", BaseObs(cleanAB), SubjObs(newFailExpanded), REQ_AB, true);
  P("W11a-required-removed", BaseObs(cleanAB), SubjObs(removedCases), REQ_AB, false);
  P("W11b-required-skipped", BaseObs(cleanAB), SubjObs(skippedCases), REQ_AB, false);
  P("W11c-required-error", BaseObs(cleanAB), SubjObs(errorCases), REQ_AB, false);
  P("W12a-duplicate-subject-key", BaseObs(cleanAB), SubjObs(dupSubj), REQ_AB, false);
  P("W12b-duplicate-baseline-key", BaseObs(dupSubj), SubjObs(cleanAB), REQ_AB, false);
  P("W12c-ambiguous-id", BaseObs(cleanAB), SubjObs(ambiguousSubj), REQ_AB, false);
  P("W13a-empty-scope", BaseObs(cleanAB), SubjObs(cleanAB), [], false);
  P("W13b-incomplete-report", BaseObs(cleanAB), WithCompleteness(SubjObs(cleanAB), Incomplete("truncated")), REQ_AB, false);
  P("W13c-terminal-contradiction", BaseObs(cleanAB), WithTerminal(SubjObs(cleanAB), TermContradictory), REQ_AB, false);
  P("W14a-timeout", BaseObs(cleanAB), WithTerminal(SubjObs(cleanAB), TermTimeout), REQ_AB, false);
  P("W14b-cancelled", BaseObs(cleanAB), WithTerminal(SubjObs(cleanAB), TermCancelled), REQ_AB, false);
  P("W14c-runner-failure", BaseObs(cleanAB), WithTerminal(SubjObs(cleanAB), TermRunnerError), REQ_AB, false);
  P("W15a-unknown-compat", BaseObs(cleanAB), WithCompat(SubjObs(cleanAB), UnknownCompat), REQ_AB, false);
  P("W15b-unstable", BaseObs(cleanAB), WithStability(SubjObs(cleanAB), Unstable), REQ_AB, false);
  P("W16-original-classification", BaseObs(persistCases), SubjObs(persistCases), REQ_AB, false);
  P("W16-permuted-classification", BaseObs(persistCases), SubjObs(permSubjCases), REQ_AB, false);
  P("W16-clean-permuted-classification", BaseObs(cleanAB), SubjObs(cleanPerm), REQ_AB, false);


  // ---- absolute non-interference (unchanged incumbent branch) ---------------
  var AuthPos: ComparisonAuth := AuthFor(1, BASE_OBS, REQ_AB, false);
  var st0 := Step(NoBaseline, OpEstablish(ContentFor(BASE_OBS, REQ_AB), true, true));
  var stPos := PosState(AuthPos);
  C("W17-pass-no-absolute", AbsCtx(BaseObs(cleanAB), SubjObs(cleanAB), RPass, AbsEv(false), AuthPos, stPos));
  C("W17-baseline-preserved-no-absolute", AbsCtx(BaseObs(persistCases), SubjObs(persistCases), RBaselinePreserved, AbsEv(false), AuthPos, stPos));
  C("W17-regression-no-absolute", AbsCtx(BaseObs(aBase), SubjObs(bSubj), RRegression, AbsEv(false), AuthPos, stPos));
  C("W17-indeterminate-no-absolute", AbsCtx(BaseObs(cleanAB), WithTerminal(SubjObs(cleanAB), TermTimeout), RIndeterminate, AbsEv(false), AuthPos, stPos));
  C("W18a-absolute-varied-no-auth", AbsCtx(BaseObs(cleanAB), SubjObs(cleanAB), RPass, AbsEv(true), AuthPos, NoBaseline));
  C("W18b-absolute-varied-wrong-claim", AbsCtx(BaseObs(cleanAB), SubjObs(cleanAB), RRegression, AbsEv(true), AuthPos, NoBaseline));
  C("W18c-absolute-varied-indeterminate-pair", AbsCtx(BaseObs(cleanAB), WithTerminal(SubjObs(cleanAB), TermTimeout), RIndeterminate, AbsEv(true), AuthPos, NoBaseline));

  // ---- retained relative authorization / binding refusals -------------------
  C("W19a-relative-no-authorization",
    CreditContext(RelObligation(), BaseObs(cleanAB), SubjObs(cleanAB),
      ComparisonClaim(Classify(BaseObs(cleanAB), SubjObs(cleanAB), AUTH, REQ_AB, false)),
      RelativeAuthorization(false, true, AuthPos, AssuranceLevel(1)), AbsEv(false), stPos));
  C("W19b-relative-not-committed",
    CreditContext(RelObligation(), BaseObs(cleanAB), SubjObs(cleanAB),
      ComparisonClaim(Classify(BaseObs(cleanAB), SubjObs(cleanAB), AUTH, REQ_AB, false)),
      RelativeAuthorization(true, false, AuthPos, AssuranceLevel(1)), AbsEv(false), stPos));
  var stE1noauth := Step(stPos, OpReplace(ContentFor(BASE_OBS, REQ_AB), true, true));
  C("W20a-stale-epoch", RelCtx(BaseObs(cleanAB), SubjObs(cleanAB), AuthPos, stE1noauth, AssuranceLevel(1)));
  C("W20b-wrong-role", RelCtx(WithRole(BaseObs(cleanAB), Subject), SubjObs(cleanAB), AuthPos, stPos, AssuranceLevel(1)));
  C("W20c-wrong-repository", RelCtx(WithRepo(BaseObs(cleanAB), RepoId("repo-B")), WithRepo(SubjObs(cleanAB), RepoId("repo-B")), AuthPos, stPos, AssuranceLevel(1)));
  C("W20d-wrong-source", RelCtx(BaseObs(cleanAB), WithSubject(SubjObs(cleanAB), SubjectId("c-other", "t-other", "d-other")), AuthPos, stPos, AssuranceLevel(1)));
  C("W20e-wrong-check", RelCtx(BaseObs(cleanAB), WithDef(SubjObs(cleanAB), DefinitionId("clinemm.commit-subject.bun-test.v1", "check-2", "defdigest-2")), AuthPos, stPos, AssuranceLevel(1)));
  C("W20f-wrong-scope", RelCtx(BaseObs(cleanAB), WithPolicy(SubjObs(cleanAB), "policy-2"), AuthPos, stPos, AssuranceLevel(1)));
  C("W20g-wrong-task", RelCtx(BaseObs(cleanAB), WithTask(SubjObs(cleanAB), "task-2"), AuthPos, stPos, AssuranceLevel(1)));
  C("W20h-wrong-session", RelCtx(BaseObs(cleanAB), WithSession(SubjObs(cleanAB), "session-2"), AuthPos, stPos, AssuranceLevel(1)));
  C("W20i-wrong-item", RelCtx(BaseObs(cleanAB), WithItem(SubjObs(cleanAB), "obligation-2"), AuthPos, stPos, AssuranceLevel(1)));
  C("W20j-wrong-request", RelCtx(BaseObs(cleanAB), WithReqRev(SubjObs(cleanAB), 2), AuthPos, stPos, AssuranceLevel(1)));
  C("W20k-wrong-invocation", RelCtx(BaseObs(cleanAB), WithInvocation(SubjObs(cleanAB), "invocation-other"), AuthPos, stPos, AssuranceLevel(1)));
  C("W21a-missing-anchor", RelCtx(BaseObs(cleanAB), WithAnchor(SubjObs(cleanAB), Unanchored), AuthPos, stPos, AssuranceLevel(1)));
  C("W21b-insufficient-assurance",
    CreditContext(Obligation(OKNonRegression, AssuranceLevel(2), Binding()), BaseObs(cleanAB), SubjObs(cleanAB),
      ComparisonClaim(Classify(BaseObs(cleanAB), SubjObs(cleanAB), AUTH, REQ_AB, false)),
      RelativeAuthorization(true, true, AuthPos, AssuranceLevel(1)), AbsEv(false), stPos));
  S("W22a-establish", st0);
  S("W22b-replace", stE1noauth);
  C("W22c-prior-admission-stale", RelCtx(BaseObs(cleanAB), SubjObs(cleanAB), AuthPos, stE1noauth, AssuranceLevel(1)));
  S("W23a-unauthorized-establish", Step(NoBaseline, OpEstablish(ContentFor(BASE_OBS, REQ_AB), false, true)));
  S("W23b-unauthorized-replace", Step(st0, OpReplace(ContentFor(BASE_OBS, REQ_AB), false, false)));
  S("W23c-candidate-pass-no-advance", Step(st0, OpCandidateEvaluation(RPass)));
  S("W23d-op-unauthorized-no-change", Step(st0, OpUnauthorized));


  // ---- C1 composition: former RED groups now exhibit intended behaviour -----
  // C1-A1: no current comparison authorization in state => refused.
  C("C1A1-no-current-comparison-refused", RelCtx(BaseObs(cleanAB), SubjObs(cleanAB), AuthPos, st0, AssuranceLevel(1)));
  // C1-A2: authorize a genuinely DISTINCT candidate after admitting baseline.
  S("C1A2-authorize-distinct-candidate", stPos);
  // C1-A3: stored comparison binding disagrees with consumed authorization.
  var stAuthOther := Step(st0, OpAuthorizeComparison(AuthFor(2, BASE_OBS, REQ_AB, false), true, true));
  C("C1A3-stored-binding-disagrees", RelCtx(BaseObs(cleanAB), SubjObs(cleanAB), AuthPos, stAuthOther, AssuranceLevel(1)));
  // C1-B1: authoritative baseline inventory has A,B; supplied selection reduced to [A].
  P("C1B1a-reduced-required-expanded-omitted-B", BaseObs(cleanAB), SubjObs(cleanA), REQ_A, true);
  P("C1B1b-closed-reduced-required-omitted-B", BaseObs(cleanAB), SubjObs(cleanA), REQ_A, false);
  // C1-B2: expansion policy.
  P("C1B2a-expansion-true-new-pass", BaseObs(cleanAB), SubjObs(cleanExpanded), REQ_AB, true);
  P("C1B2b-expansion-false-new-pass", BaseObs(cleanAB), SubjObs(cleanExpanded), REQ_AB, false);
  C("C1B2c-policy-change-not-in-authority",
    CreditContext(RelObligation(), BaseObs(cleanAB), SubjObs(cleanExpanded), ComparisonClaim(RPass),
      RelativeAuthorization(true, true, AuthFor(1, BASE_OBS, REQ_AB, true), AssuranceLevel(1)), AbsEv(false), stPos));
  // C1-C1: terminal/result contradictions.
  P("C1C1a-fail-with-success-exit", BaseObs(persistCases), WithTerminal(SubjObs(persistCases), TermExit(0)), REQ_AB, false);
  P("C1C1b-clean-with-fail-exit", BaseObs(cleanAB), WithTerminal(SubjObs(cleanAB), TermExit(1)), REQ_AB, false);
  C("C1C1c-terminal-contradiction-no-credit", RelCtx(BaseObs(persistCases), WithTerminal(SubjObs(persistCases), TermExit(0)), AuthPos, stPos, AssuranceLevel(1)));

  // ---- positive credit through the ACTUAL authorized lifecycle --------------
  C("C1POS-pass-credit-authorized-lifecycle", RelCtx(BaseObs(cleanAB), SubjObs(cleanAB), AuthPos, stPos, AssuranceLevel(1)));
  C("C1POS-baseline-preserved-credit-authorized-lifecycle", RelCtx(BaseObs(persistCases), SubjObs(persistCases), AuthPos, stPos, AssuranceLevel(1)));

  // ---- replacement clears/invalidates; re-authorization requalifies ---------
  var stRep := Step(stPos, OpReplace(ContentFor(BASE_OBS2, REQ_AB), true, true));
  S("C1REP-replace-clears-comparison", stRep);
  C("C1REP-prior-auth-stale-after-replace", RelCtx(BaseObs(cleanAB), SubjObs(cleanAB), AuthPos, stRep, AssuranceLevel(1)));
  var AUTH_E1: ScopeAuth := ScopeAuth(REPO, BASE_SUBJECT, CUR_SUBJECT, DEF, RUNNER, POLICY_REV, ORACLE_ENV, 1, BASE_INV, CUR_INV);
  var Auth2: ComparisonAuth := ComparisonAuth(1, AUTH_E1, BASE_OBS2, REQ_AB, false, AssuranceLevel(1), Binding());
  var stReauth := Step(stRep, OpAuthorizeComparison(Auth2, true, true));
  S("C1REP-reauthorized-state", stReauth);
  var baseE1 := WithEpoch(MkObs(Baseline, BASE_SUBJECT, BASE_OBS2, BASE_INV, TermFor(cleanAB), cleanAB), 1);
  var subjE1 := WithEpoch(SubjObs(cleanAB), 1);
  C("C1REP-requalified-after-replace", RelCtx(baseE1, subjE1, Auth2, stReauth, AssuranceLevel(1)));

  // ---- same-epoch supersession (monotonic revision) -------------------------
  var AuthSup := AuthFor(2, BASE_OBS, REQ_AB, false);
  var stSup := Step(stPos, OpSupersedeComparison(AuthSup, true, true));
  S("C1SUP-supersession-state", stSup);
  C("C1SUP-old-authorization-refused-same-epoch", RelCtx(BaseObs(cleanAB), SubjObs(cleanAB), AuthPos, stSup, AssuranceLevel(1)));
  C("C1SUP-successor-authorization-credit", RelCtx(BaseObs(cleanAB), SubjObs(cleanAB), AuthSup, stSup, AssuranceLevel(1)));

  // ---- distinct source identity vs distinct observation identity ------------
  C("C1OBS-same-source-wrong-observation-identity", RelCtx(BaseObsOtherId(cleanAB), SubjObs(cleanAB), AuthPos, stPos, AssuranceLevel(1)));

  // ---- permutation conserves comparison and admission -----------------------
  P("C1PERM-baseline-permuted-classification", BaseObs(permBaseCases), SubjObs(persistCases), REQ_AB, false);
  C("C1PERM-credit-subject-permuted", RelCtx(BaseObs(persistCases), SubjObs(permSubjCases), AuthPos, stPos, AssuranceLevel(1)));
  C("C1PERM-credit-both-permuted", RelCtx(BaseObs(permBaseCases), SubjObs(permSubjCases), AuthPos, stPos, AssuranceLevel(1)));
}

