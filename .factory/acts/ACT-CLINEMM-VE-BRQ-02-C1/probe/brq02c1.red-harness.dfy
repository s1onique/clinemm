// ACT-CLINEMM-VE-BRQ-02-C1 — RED REPRODUCTION HARNESS (W0).
//
// PROVES NOTHING. It `include`s the LITERAL PREDECESSOR model
// (brq02.baseline-relative-qualification.dfy, sha256 145f4903...) byte-for-byte
// and EXECUTES the predecessor's own executable functions to reproduce the
// reviewed defects. It contains no reimplementation of the algorithm: every
// printed value is produced by the compiled predecessor model.
//
// The orchestrator brq02c1.red.ts verifies the predecessor digest, copies the
// model + this harness into a disposable directory, compiles with the pinned
// `dafny build --target:js`, runs it under Bun and stores the raw rows.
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

function AuthName(cmp: ComparisonBinding): string {
  match cmp
  case NoComparisonAuth => "noauth"
  case ComparisonAuthorized(_) => "bound"
}

function EpochName(e: nat): string {
  if e == 0 then "0" else if e == 1 then "1" else "N"
}

function StateName(st: BaselineState): string {
  match st
  case NoBaseline => "NO_BASELINE"
  case Admitted(e, _, cmp) => "ADMITTED(e" + EpochName(e) + "," + AuthName(cmp) + ")"
}

// ------------------------------------------------------------------ fixtures
// Same pinned fixture values as the predecessor execution harness.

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

const AUTH: ScopeAuth := ScopeAuth(REPO, BASE_SUBJECT, CUR_SUBJECT, DEF, RUNNER,
  POLICY_REV, ORACLE_ENV, EPOCH, BASE_INV, CUR_INV)
const REQ_AB: seq<string> := ["t/a", "t/b"]
const REQ_A: seq<string> := ["t/a"]

function SigA(): Signature { KnownSig("sig-A") }
function SigB(): Signature { KnownSig("sig-B") }
function SigC(): Signature { KnownSig("sig-C") }

function MkObs(role: Role, subj: SubjectId, inv: string, cases: seq<CaseEntry>): Observation {
  Observation(role, REPO, subj, DEF, RUNNER, POLICY_REV, ORACLE_ENV, inv,
    TASK, SESSION, ITEM, REQREV, EPOCH,
    Complete, TermExit(0), Compatible, Stable, HostAnchored, ValidatedObservation, cases)
}

function BaseObs(cases: seq<CaseEntry>): Observation { MkObs(Baseline, BASE_SUBJECT, BASE_INV, cases) }
function SubjObs(cases: seq<CaseEntry>): Observation { MkObs(Subject, CUR_SUBJECT, CUR_INV, cases) }

function WithTerminal(o: Observation, t: TerminalState): Observation { o.(terminal := t) }

function Binding(): ObligationBinding { ObligationBinding(TASK, SESSION, ITEM, REQREV) }
function RelObligation(): Obligation { Obligation(OKNonRegression, AssuranceLevel(1), Binding()) }
function Authz(present: bool, committed: bool): RelativeAuthorization {
  RelativeAuthorization(present, committed, AUTH, Binding(), AssuranceLevel(1))
}
function AbsEv(ok: bool): AbsoluteEvidence { AbsoluteEvidence(ok, ok, ok, ok) }
function Content1(): BaselineContent {
  BaselineContent(Baseline, REPO, BASE_SUBJECT, DEF, POLICY_REV, true, true)
}
function Admitted0(): BaselineState { Admitted(0, Content1(), NoComparisonAuth) }

function Ctx(
  b: Observation,
  s: Observation,
  auth: RelativeAuthorization,
  st: BaselineState
): CreditContext {
  CreditContext(RelObligation(), b, s, REQ_AB, false,
    ComparisonClaim(Classify(b, s, auth.scope, REQ_AB, false)), auth, AbsEv(false), st)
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


method Main() {
  var cleanAB: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Pass)];
  var cleanA: seq<CaseEntry> := [CaseEntry("t/a", Pass)];
  var failB: seq<CaseEntry> := [CaseEntry("t/a", Pass), CaseEntry("t/b", Fail(SigB()))];
  var bc := BaseObs(cleanAB);
  var sc := SubjObs(cleanAB);

  // ---- R-A1: positive relative credit with NoComparisonAuth in state (W01/W20).
  P("RA1-classify-clean-pair", bc, sc, REQ_AB, false);
  C("RA1-credit-with-nocomparisonauth", Ctx(bc, sc, Authz(true, true), Admitted0()));

  // ---- R-A2: authorize a genuinely distinct candidate after admitting baseline.
  // Predecessor Step requires auth.expectedSubject == content.subjectId (BASELINE).
  S("RA2-authorize-distinct-candidate",
    Step(Admitted0(), OpAuthorizeComparison(ComparisonAuth(0, CUR_SUBJECT), true, true)));
  S("RA2-authorize-baseline-identity",
    Step(Admitted0(), OpAuthorizeComparison(ComparisonAuth(0, BASE_SUBJECT), true, true)));

  // ---- R-A3: stored comparison binding disagrees with consumed authorization,
  // same epoch. Predecessor guard never reads state.comparison.
  P("RA3-classify-clean-pair", bc, sc, REQ_AB, false);
  C("RA3-credit-stored-binding-disagrees",
    Ctx(bc, sc, Authz(true, true),
      Admitted(0, Content1(), ComparisonAuthorized(ComparisonAuth(0, SubjectId("c-other", "t-other", "d-other"))))));

  // ---- R-B1: authoritative baseline universe has A,B; candidate omits B; supplied
  // required selection reduced to [A] with expansion enabled.
  P("RB1-reduced-required-expanded-omitted-B", bc, SubjObs(cleanA), REQ_A, true);
  P("RB1b-closed-inventory-reduced-required", bc, SubjObs(cleanA), REQ_A, false);

  // ---- R-B2: alter expansion permission under otherwise unchanged authority.
  P("RB2-expansion-true", bc, SubjObs(failB), REQ_A, true);
  P("RB2-expansion-false", bc, SubjObs(failB), REQ_A, false);

  // ---- R-C1: terminal/result contradictions.
  // complete observed failures (historical, equivalent baseline failure) carried
  // with a SUCCESSFUL terminal status (exit 0):
  var baseFailB := BaseObs(failB);
  P("RC1a-fail-with-success-exit", baseFailB, WithTerminal(SubjObs(failB), TermExit(0)), REQ_AB, false);
  // inverse: clean all-pass subject carried with a FAILING terminal status (exit 1):
  P("RC1b-clean-with-fail-exit", bc, WithTerminal(sc, TermExit(1)), REQ_AB, false);
}

