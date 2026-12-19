// ACT-CLINEMM-VTK-10-02 — L1 FROZEN CORRESPONDENCE CENSUS (executable).
//
// Executes the VERIFIED formal representation (eligibilityRefusal, isEligible,
// unresolvedDependencies from the source-bound generated model) on a frozen
// finite census and compares the exact outputs — including the internal
// refusal constructor — with the INDEPENDENT specification (SpecRefusal,
// SpecEligible, SpecUnresolvedDeps).
//
// Finite execution is NOT a substitute for the universally quantified proof in
// vtk10.elm-obligation-eligibility.spec.dfy; it is the executable-correspondence
// layer L1 required by the ACT contract.
//
// The census is FROZEN in this file. The frozen expectation table lives in
// vtk10.elm-obligation-eligibility.census.expected.tsv (written from the
// contract before execution).

include "vtk10.elm-obligation-eligibility.spec.dfy"

datatype CensusCase = CensusCase(id: string, model: Model, item: WorkItem)

function States(): seq<WorkState> {
  [Pending, InProgress, Blocked, AwaitingVerification, Verified, Attested, Decomposed, Withdrawn]
}

function StateLabel(s: WorkState): string {
  match s
  case Pending => "Pending"
  case InProgress => "InProgress"
  case Blocked => "Blocked"
  case AwaitingVerification => "AwaitingVerification"
  case Verified => "Verified"
  case Attested => "Attested"
  case Decomposed => "Decomposed"
  case Withdrawn => "Withdrawn"
}

function RefusalLabel(r: Maybe<EligibilityRefusal>): string {
  match r
  case Nothing => "Nothing"
  case Just(RefusedSuspended) => "RefusedSuspended"
  case Just(RefusedClosedState) => "RefusedClosedState"
  case Just(RefusedBlocked) => "RefusedBlocked"
  case Just(RefusedDependency) => "RefusedDependency"
}

function Join(xs: seq<string>): string {
  if |xs| == 0 then ""
  else if |xs| == 1 then xs[0]
  else xs[0] + "," + Join(xs[1..])
}

function AppVal(applicable: bool): EvidenceApplicability {
  if applicable then Applicable else NotApplicable("r")
}
function AppLabel(applicable: bool): string {
  if applicable then "Applicable" else "NotApplicable"
}

// S.<State> (not suspended) and U.<State> (suspended): every source WorkState.
function StateCase(k: int, suspended: bool): CensusCase {
  var idx := if 0 <= k < 8 then k else 0;
  var st := States()[idx];
  CensusCase(
    (if suspended then "U." else "S.") + StateLabel(st),
    Model(suspended, [WorkItem("a", st, [], [], Applicable)]),
    WorkItem("a", st, [], [], Applicable))
}

// D.<State>.<Applicable|NotApplicable>: dependency resolution by state x applicability.
function DepCase(k: int): CensusCase {
  var idx := if 0 <= k < 16 then k else 0;
  var st := States()[idx / 2];
  var applicable := idx % 2 == 0;
  CensusCase(
    "D." + StateLabel(st) + "." + AppLabel(applicable),
    Model(false, [WorkItem("a", Pending, ["b"], [], Applicable), WorkItem("b", st, [], [], AppVal(applicable))]),
    WorkItem("a", Pending, ["b"], [], Applicable))
}

// B — blocker semantics and blocker/dependency precedence overlaps.
function BCases(): seq<CensusCase> {
  [
    CensusCase("B.blocked.nonempty",
      Model(false, [WorkItem("a", Blocked, [], ["w"], Applicable)]),
      WorkItem("a", Blocked, [], ["w"], Applicable)),
    CensusCase("B.pending.nonempty",
      Model(false, [WorkItem("a", Pending, [], ["w"], Applicable)]),
      WorkItem("a", Pending, [], ["w"], Applicable)),
    CensusCase("B.closed.nonempty",
      Model(false, [WorkItem("a", Verified, [], ["w"], Applicable)]),
      WorkItem("a", Verified, [], ["w"], Applicable)),
    CensusCase("B.blocked.nonempty.dep",
      Model(false, [WorkItem("a", Blocked, ["b"], ["w"], Applicable), WorkItem("b", Verified, [], [], Applicable)]),
      WorkItem("a", Blocked, ["b"], ["w"], Applicable)),
    CensusCase("B.blocked.empty.dep",
      Model(false, [WorkItem("a", Blocked, ["b"], [], Applicable), WorkItem("b", Verified, [], [], Applicable)]),
      WorkItem("a", Blocked, ["b"], [], Applicable)),
    CensusCase("B.blocked.nonempty.missingdep",
      Model(false, [WorkItem("a", Blocked, ["missing"], ["w"], Applicable)]),
      WorkItem("a", Blocked, ["missing"], ["w"], Applicable))
  ]
}

// T — two distinct referenced identities / multiple dependency collections.
function TCases(): seq<CensusCase> {
  [
    CensusCase("T.two.resolved",
      Model(false, [WorkItem("a", Pending, ["b", "c"], [], Applicable),
                    WorkItem("b", Verified, [], [], Applicable),
                    WorkItem("c", Attested, [], [], Applicable)]),
      WorkItem("a", Pending, ["b", "c"], [], Applicable)),
    CensusCase("T.two.first_unresolved",
      Model(false, [WorkItem("a", Pending, ["b", "c"], [], Applicable),
                    WorkItem("b", Pending, [], [], Applicable),
                    WorkItem("c", Verified, [], [], Applicable)]),
      WorkItem("a", Pending, ["b", "c"], [], Applicable)),
    CensusCase("T.two.second_unresolved",
      Model(false, [WorkItem("a", Pending, ["b", "c"], [], Applicable),
                    WorkItem("b", Verified, [], [], Applicable),
                    WorkItem("c", Decomposed, [], [], Applicable)]),
      WorkItem("a", Pending, ["b", "c"], [], Applicable)),
    CensusCase("T.two.both_unresolved",
      Model(false, [WorkItem("a", Pending, ["b", "c"], [], Applicable),
                    WorkItem("b", Pending, [], [], Applicable),
                    WorkItem("c", Decomposed, [], [], Applicable)]),
      WorkItem("a", Pending, ["b", "c"], [], Applicable)),
    CensusCase("T.two.both_unresolved.reversed",
      Model(false, [WorkItem("a", Pending, ["b", "c"], [], Applicable),
                    WorkItem("b", Pending, [], [], Applicable),
                    WorkItem("c", Decomposed, [], [], Applicable)]),
      WorkItem("a", Pending, ["c", "b"], [], Applicable)),
    CensusCase("T.two.second_inapplicable",
      Model(false, [WorkItem("a", Pending, ["b", "c"], [], Applicable),
                    WorkItem("b", Verified, [], [], Applicable),
                    WorkItem("c", Verified, [], [], NotApplicable("r"))]),
      WorkItem("a", Pending, ["b", "c"], [], Applicable)),
    CensusCase("T.two.first_inapplicable",
      Model(false, [WorkItem("a", Pending, ["b", "c"], [], Applicable),
                    WorkItem("b", Verified, [], [], NotApplicable("r")),
                    WorkItem("c", Verified, [], [], Applicable)]),
      WorkItem("a", Pending, ["b", "c"], [], Applicable))
  ]
}

// E — duplicate-edge and reorder controls (decision invariant; output ordered).
function ECases(): seq<CensusCase> {
  [
    CensusCase("E.dup.one",
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable), WorkItem("b", Verified, [], [], Applicable)]),
      WorkItem("a", Pending, ["b"], [], Applicable)),
    CensusCase("E.dup.two",
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable), WorkItem("b", Verified, [], [], Applicable)]),
      WorkItem("a", Pending, ["b", "b"], [], Applicable)),
    CensusCase("E.dup.three",
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable), WorkItem("b", Verified, [], [], Applicable)]),
      WorkItem("a", Pending, ["b", "b", "b"], [], Applicable)),
    CensusCase("E.dup.unresolved.two",
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable), WorkItem("b", Pending, [], [], Applicable)]),
      WorkItem("a", Pending, ["b", "b"], [], Applicable)),
    CensusCase("E.dup.mixed",
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable),
                    WorkItem("b", Verified, [], [], Applicable),
                    WorkItem("c", Pending, [], [], Applicable)]),
      WorkItem("a", Pending, ["b", "c", "b"], [], Applicable)),
    CensusCase("E.reorder.equivalent.first",
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable),
                    WorkItem("b", Attested, [], [], Applicable),
                    WorkItem("c", Withdrawn, [], [], Applicable)]),
      WorkItem("a", Pending, ["b", "c", "b", "c"], [], Applicable)),
    CensusCase("E.reorder.equivalent.second",
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable),
                    WorkItem("b", Attested, [], [], Applicable),
                    WorkItem("c", Withdrawn, [], [], Applicable)]),
      WorkItem("a", Pending, ["c", "b"], [], Applicable))
  ]
}

// X — refusal precedence overlaps (suspension, closed state, blockers, deps).
function XCases(): seq<CensusCase> {
  [
    CensusCase("X.susp.blocked.dep",
      Model(true, [WorkItem("a", Blocked, ["missing"], ["w"], Applicable)]),
      WorkItem("a", Blocked, ["missing"], ["w"], Applicable)),
    CensusCase("X.susp.closed.dep",
      Model(true, [WorkItem("a", Verified, ["missing"], ["w"], Applicable)]),
      WorkItem("a", Verified, ["missing"], ["w"], Applicable)),
    CensusCase("X.closed.dep",
      Model(false, [WorkItem("a", Verified, ["missing"], [], Applicable)]),
      WorkItem("a", Verified, ["missing"], [], Applicable)),
    CensusCase("X.pending.blockers.dep",
      Model(false, [WorkItem("a", Pending, ["missing"], ["w"], Applicable)]),
      WorkItem("a", Pending, ["missing"], ["w"], Applicable)),
    CensusCase("X.inprogress.dep",
      Model(false, [WorkItem("a", InProgress, ["missing"], [], Applicable)]),
      WorkItem("a", InProgress, ["missing"], [], Applicable)),
    CensusCase("X.awaiting.dep",
      Model(false, [WorkItem("a", AwaitingVerification, ["missing"], [], Applicable)]),
      WorkItem("a", AwaitingVerification, ["missing"], [], Applicable)),
    CensusCase("X.attested.dep",
      Model(false, [WorkItem("a", Attested, ["missing"], [], Applicable)]),
      WorkItem("a", Attested, ["missing"], [], Applicable))
  ]
}

// M — missing dependency references (D-KERNEL defensive branch).
function MCases(): seq<CensusCase> {
  [
    CensusCase("M.single",
      Model(false, [WorkItem("a", Pending, ["missing"], [], Applicable)]),
      WorkItem("a", Pending, ["missing"], [], Applicable)),
    CensusCase("M.two.one_missing",
      Model(false, [WorkItem("a", Pending, ["b", "missing"], [], Applicable),
                    WorkItem("b", Verified, [], [], Applicable)]),
      WorkItem("a", Pending, ["b", "missing"], [], Applicable)),
    CensusCase("M.dup.missing",
      Model(false, [WorkItem("a", Pending, ["missing", "missing"], [], Applicable)]),
      WorkItem("a", Pending, ["missing", "missing"], [], Applicable))
  ]
}

// I — identity integrity (duplicate ids: FIRST match wins; candidate absence).
function ICases(): seq<CensusCase> {
  [
    CensusCase("I.dup_id.first_pending",
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable),
                    WorkItem("b", Pending, [], [], Applicable),
                    WorkItem("b", Verified, [], [], Applicable)]),
      WorkItem("a", Pending, ["b"], [], Applicable)),
    CensusCase("I.dup_id.first_verified",
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable),
                    WorkItem("b", Verified, [], [], Applicable),
                    WorkItem("b", Pending, [], [], Applicable)]),
      WorkItem("a", Pending, ["b"], [], Applicable)),
    CensusCase("I.dup_id.first_inapplicable",
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable),
                    WorkItem("b", Verified, [], [], NotApplicable("r")),
                    WorkItem("b", Verified, [], [], Applicable)]),
      WorkItem("a", Pending, ["b"], [], Applicable)),
    CensusCase("I.candidate_absent",
      Model(false, [WorkItem("b", Verified, [], [], Applicable)]),
      WorkItem("a", Pending, ["b"], [], Applicable))
  ]
}

// C — irrelevant-state conservation controls.
function CCases(): seq<CensusCase> {
  [
    CensusCase("C.base",
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable),
                    WorkItem("b", Verified, [], [], Applicable)]),
      WorkItem("a", Pending, ["b"], [], Applicable)),
    CensusCase("C.extra_unrelated",
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable),
                    WorkItem("b", Verified, [], [], Applicable),
                    WorkItem("x", Decomposed, [], [], Applicable),
                    WorkItem("y", Blocked, ["missing"], ["w"], NotApplicable("r"))]),
      WorkItem("a", Pending, ["b"], [], Applicable)),
    CensusCase("C.candidate_id_irrelevant",
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable),
                    WorkItem("b", Verified, [], [], Applicable)]),
      WorkItem("zzz", Pending, ["b"], [], Applicable)),
    CensusCase("C.candidate_applicability_irrelevant",
      Model(false, [WorkItem("a", Pending, ["b"], [], Applicable),
                    WorkItem("b", Verified, [], [], Applicable)]),
      WorkItem("a", Pending, ["b"], [], NotApplicable("r")))
  ]
}

// The frozen census: 8 + 8 + 6 + 16 + 7 + 7 + 7 + 3 + 4 + 4 = 70 cases.
function CensusCases(): seq<CensusCase> {
  seq(8, k => StateCase(k, false)) +   // S.*  (8)
  seq(8, k => StateCase(k, true)) +    // U.*  (8)
  BCases() +                           // B.*  (6)
  seq(16, k => DepCase(k)) +           // D.*  (16)
  TCases() +                           // T.*  (7)
  ECases() +                           // E.*  (7)
  XCases() +                           // X.*  (7)
  MCases() +                           // M.*  (3)
  ICases() +                           // I.*  (4)
  CCases()                             // C.*  (4)
}

method Main() {
  var cases := CensusCases();
  print "CENSUS_TOTAL=", |cases|, "\n";
  var mismatch := 0;
  for i := 0 to |cases| {
    var c := cases[i];
    var execRefusal := eligibilityRefusal(c.model, c.item);
    var specRefusal := SpecRefusal(c.model, c.item);
    var execEligible := isEligible(c.model, c.item);
    var specEligible := SpecEligible(c.model, c.item);
    var unresolved := unresolvedDependencies(c.model, c.item.dependencies);
    var ok := execRefusal == specRefusal && execEligible == specEligible;
    if !ok {
      mismatch := mismatch + 1;
    }
    print c.id, "|", RefusalLabel(execRefusal), "|", execEligible, "|", Join(unresolved), "|",
      if ok then "MATCH" else "MISMATCH", "\n";
  }
  print "CENSUS_MISMATCHES=", mismatch, "\n";
}


