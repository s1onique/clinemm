// ACT-CLINEMM-AA-05-26-CQ-DOGFOOD-SEVEN-OCCURRENCE-CORPUS-01
//
// W2 -- COMPILED ORACLE HARNESS. It compiles and runs (`dafny run --target:py`)
// and prints one `AA0526_ROW|key|field=value|...` line per model-derived row.
// The independent comparator (w2/compare-rows.py) compares these rows against
// the rows the REAL production seams emit from the witness
// (`apps/vscode/src/sdk/aa0526.cq-dogfood-workload.witness.test.ts`,
// AA0526_OUT).
//
// Every emitted field is COMPUTED by the model's decision relations. The
// harness inputs are the DECLARED inert-fixture facts frozen in
// w0/fixture-expectations.json BEFORE any observation.

include "aa0526.cq-dogfood-workload.dfy"

// --- tiny helpers (no library, this harness stays self-contained) ----------
function DigitChar(d: nat): string {
  if d == 0 then "0" else if d == 1 then "1" else if d == 2 then "2"
  else if d == 3 then "3" else if d == 4 then "4" else if d == 5 then "5"
  else if d == 6 then "6" else if d == 7 then "7" else if d == 8 then "8"
  else "9"
}

function NumText(i: nat): string {
  if i < 10 then DigitChar(i) else NumText(i / 10) + DigitChar(i % 10)
}

// Roster construction. It is a RUNTIME constructor: the harness prints the
// divider booleans that the model computes over the constructed roster.
method BuildRoster(prefix: string, n: nat, kind: OccKind) returns (rows: seq<Row>)
  ensures |rows| == n
{
  rows := [];
  var i: nat := 0;
  while i < n
    invariant |rows| == i
    invariant i <= n
  {
    rows := rows + [Row(prefix + NumText(i), kind, "v")];
    i := i + 1;
  }
}

method Main() {
  // ---- declared inert-fixture facts (frozen before any observation) ------
  var a := CorpusAppend([], []);
  var pred: seq<Row>;
  var app: seq<Row>;
  pred := BuildRoster("P", 78, K_PendingOccurrence);
  app := BuildRoster("S", 7, K_PendingOccurrence);
  a := CorpusAppend(pred, app);
  var obs: seq<Row> := [
    Row("OBS-01", K_SupportingObservation, "UNKNOWN"),
    Row("OBS-02", K_SupportingObservation, "UNKNOWN"),
    Row("OBS-03", K_SupportingObservation, "UNKNOWN"),
    Row("OBS-04", K_SupportingObservation, "UNKNOWN"),
    Row("OBS-05", K_SupportingObservation, "UNKNOWN"),
    Row("OBS-06", K_SupportingObservation, "UNKNOWN")
  ];
  var corpus := a.predecessor + a.appended;

  // ---- F1 corpus conservation -------------------------------------------
  print "AA0526_ROW|f1-corpus|rows=", |KeysOf(a.predecessor + a.appended)|,
    "|predecessor=", |a.predecessor|, "|appended=", |a.appended|,
    "|distinct=", DistinctKeys(a.predecessor + a.appended),
    "|positive=", CountPositive(a.predecessor + a.appended),
    "|supporting=", |obs|, "\n";
  print "AA0526_ROW|f1-supporting|positiveDelta=",
    CountPositive(corpus + [obs[0]]) - CountPositive(corpus),
    "|deliversOutcome=", DeliversOutcome(obs[0]),
    "|supportingCounted=", CountPositive(obs) > 0, "\n";

  // ---- F2 authority and boundedness -------------------------------------
  var signalsOnly := AuthInput(true, true, true, true, true, {}, false);
  var granted := AuthInput(true, true, true, true, true, {A_RepositoryRead}, false);
  var disabled := AuthInput(true, true, true, true, true, {A_RepositoryRead, A_ExternalRead, A_Execution}, true);
  print "AA0526_ROW|f2-authority|externalAdmitted=", Admits(signalsOnly, A_ExternalRead),
    "|executionAdmitted=", Admits(signalsOnly, A_Execution),
    "|repositoryAdmitted=", Admits(granted, A_RepositoryRead),
    "|disableWins=", !Admits(disabled, A_RepositoryRead),
    "|externalStillRefused=", !Admits(granted, A_ExternalRead), "\n";
  var fields := [Field("token", "SECRET", true), Field("name", "ok", false)];
  var disclosed := Disclosed(fields);
  print "AA0526_ROW|f2-protected|disclosedCount=", |disclosed|,
    "|disclosedProtected=", if disclosed[0].protectedField then 1 else 0,
    "|protectedDropped=", !disclosed[0].protectedField, "\n";
  print "AA0526_ROW|f2-absence|failedText=", AbsenceText(O_Failed),
    "|refusedText=", AbsenceText(O_Refused),
    "|truncatedText=", AbsenceText(O_Truncated),
    "|absentText=", AbsenceText(O_AbsentObserved),
    "|outOfScope=", ScopeText(SV_OutOfScope),
    "|unsupported=", ScopeText(SV_Unsupported), "\n";

  // ---- F3 index fidelity ------------------------------------------------
  print "AA0526_ROW|f3-digest|exactFaithful=", IsFaithfulDigest(D_ExactRawBytes("r"), "r"),
    "|reserializationFaithful=", IsFaithfulDigest(D_JsonReserialization("r"), "r"),
    "|truncatedFaithful=", IsFaithfulDigest(D_TruncatedRead("r"), "r"),
    "|wrongBytesFaithful=", IsFaithfulDigest(D_ExactRawBytes("other"), "r"),
    "|unavailableFaithful=", IsFaithfulDigest(D_Unavailable, "r"), "\n";
  var rec := AcceptanceRecord("ACC-1", "vtk-kernel.renewal-budget", "ACCEPTED", "RENEWAL_BUDGET", "RENEWAL_BUDGET_PROOF_RECEIPT");
  print "AA0526_ROW|f3-accepted|acceptedBonusCurrent=", ApplicabilityText(DerivedApplicability("STALE")),
    "|acceptedImpliesCurrent=", ApplicabilityText(DerivedApplicability("UNKNOWN")) == "CURRENT",
    "|proofSuccessFromIndex=", ProofSuccess(PV_NotExecuted),
    "|recordState=", rec.acceptanceState, "\n";

  // ---- F4 mixed objective and identity ----------------------------------
  var comps := [CS_Complete, CS_Open, CS_Boundary];
  var src := [CS_Complete, CS_Complete];
  print "AA0526_ROW|f4-mixed|oneCompleteAll=", AllComplete(comps),
    "|allCompleteTrue=", AllComplete(src),
    "|discoveryReadiness=", ReadinessText(AdmittedReadiness(true, false, true)),
    "|trustedReadiness=", ReadinessText(AdmittedReadiness(true, true, true)),
    "|unmatchedReadiness=", ReadinessText(AdmittedReadiness(false, true, true));
  print "|singleComponentObjective=", ObjectiveComplete(ObjState(CS_Complete, CS_Complete, CS_Complete, CS_Open)),
    "|fullObjectiveComplete=", ObjectiveComplete(ObjState(CS_Complete, CS_Complete, CS_Complete, CS_Complete)), "\n";

  // ---- F5 generic execution and result fidelity --------------------------
  var exitZero := OperationResult("op-1", TR_Ack, PT_Exited(0), OS_Complete, AV_Current);
  var truncated := OperationResult("op-2", TR_Ack, PT_Exited(0), OS_Truncated, AV_Current);
  var timeout := OperationResult("op-3", TR_Ack, PT_TimedOut, OS_Complete, AV_Current);
  var signaled := OperationResult("op-4", TR_Ack, PT_Signaled("SIGKILL"), OS_Complete, AV_Current);
  var cancelled := OperationResult("op-5", TR_Ack, PT_Cancelled, OS_Complete, AV_Current);
  var unknown := OperationResult("op-6", TR_Ack, PT_Unknown, OS_Complete, AV_Current);
  var nonzero := OperationResult("op-7", TR_Ack, PT_Exited(3), OS_Complete, AV_Current);
  var ackOnly := OperationResult("op-8", TR_Ack, PT_Unknown, OS_Complete, AV_NotEvaluated);
  print "AA0526_ROW|f5-result|exitZeroComplete=", ObservationComplete(exitZero),
    "|truncatedExitZeroComplete=", ObservationComplete(truncated),
    "|timeoutComplete=", ObservationComplete(timeout),
    "|signaledComplete=", ObservationComplete(signaled),
    "|cancelledComplete=", ObservationComplete(cancelled),
    "|unknownComplete=", ObservationComplete(unknown),
    "|nonzeroComplete=", ObservationComplete(nonzero),
    "|ackOnlyComplete=", ObservationComplete(ackOnly),
    "|nonzeroProcessSuccess=", ProcessSucceeded(PT_Exited(3)), "\n";
  var so := ShellObservation(0, false, 0);
  print "AA0526_ROW|f5-wrapper|displayedZeroSuccess=", ProducerSuccess(so, unknown),
    "|observedProducerSuccess=", ProducerSuccess(ShellObservation(0, true, 0), exitZero),
    "|observationLaunchesZero=", ObservationLaunches(0), "\n";

  // ---- F6 exact member binding ------------------------------------------
  var wanted := ["vtk-kernel.renewal-budget", "sdt05.exact-content-search"];
  var exactRows := [ReportRow("vtk-kernel.renewal-budget", AV_Current),
                    ReportRow("sdt05.exact-content-search", AV_Current)];
  var missingRows := [ReportRow("vtk-kernel.renewal-budget", AV_Current)];
  var dupRows := [ReportRow("vtk-kernel.renewal-budget", AV_Current),
                  ReportRow("vtk-kernel.renewal-budget", AV_Current),
                  ReportRow("sdt05.exact-content-search", AV_Current)];
  var extraRows := [ReportRow("vtk-kernel.renewal-budget", AV_Current),
                    ReportRow("sdt05.exact-content-search", AV_Current),
                    ReportRow("foreign.subject", AV_Current)];
  print "AA0526_ROW|f6-binding|exactKeysFaithful=", ProjectionFaithfulRows(exactRows, wanted, true),
    "|missingKeyFaithful=", ProjectionFaithfulRows(missingRows, wanted, true),
    "|duplicateKeyFaithful=", ProjectionFaithfulRows(dupRows, wanted, true),
    "|extraKeyFaithful=", ProjectionFaithfulRows(extraRows, wanted, true),
    "|incompleteFaithful=", ProjectionFaithfulRows(exactRows, wanted, false),
    "|reorderedKeysFaithful=", ProjectionFaithfulRows([ReportRow("sdt05.exact-content-search", AV_Current),
                                                     ReportRow("vtk-kernel.renewal-budget", AV_Current)], wanted, true), "\n";
  var opA := IntendedOp("op-1", "same-label", ["bun", "x"]);
  var opB := IntendedOp("op-2", "same-label", ["bun", "x"]);
  var oneProc := InvocationOutcome("inv-1", PT_Exited(0), ["a", "b", "c", "d", "e", "f", "g", "h", "i"]);
  var oneMember := InvocationOutcome("inv-2", PT_Exited(0), ["a"]);
  print "AA0526_ROW|f6-identity|duplicateLabelsDistinct=", opA != opB,
    "|manyKeysIndependent=", PerMemberExitDerivable(oneProc),
    "|singleMemberIndependent=", PerMemberExitDerivable(oneMember),
    "|foreignOwnerVisible=", FactVisible("owner-a", "owner-b"),
    "|sameOwnerVisible=", FactVisible("owner-a", "owner-a"),
    "|repeatedInvocationsDistinct=", Invocation("inv-1", ["a"]) != Invocation("inv-2", ["a"]), "\n";
  var batch := [D_Complete(AV_Current), D_Refused, D_NotRun, D_Incomplete("truncated")];
  print "AA0526_ROW|f6-batch|allCompleted=", BatchAllCompleted(batch),
    "|refusedText=", DispositionText(D_Refused),
    "|notRunText=", DispositionText(D_NotRun),
    "|incompleteText=", DispositionText(D_Incomplete("truncated")),
    "|refusedStillRefused=", DispositionText(batch[1]), "\n";

  // ---- F7 domain independence -------------------------------------------
  var cqOk := DomainProjection(true, true, true, AV_Current);
  var cqFail := DomainProjection(true, true, true, AV_Fail);
  var nonCqFail := DomainProjection(true, true, true, AV_Fail);
  var nonCqPass := DomainProjection(true, true, true, AV_Pass);
  var transportFail := DomainProjection(false, true, true, AV_Current);
  var processFail := DomainProjection(true, false, true, AV_Current);
  var outputIncomplete := DomainProjection(true, true, false, AV_Current);
  var auth := AuthorityState(3, 2, 1, 0);
  var after := ApplyDomainVerdict(auth, AV_Pass);
  print "AA0526_ROW|f7-domain|appFailure=", GenericProjection(cqFail),
    "|appCurrent=", GenericProjection(cqOk),
    "|nonCqFailure=", GenericProjection(nonCqFail),
    "|nonCqPass=", GenericProjection(nonCqPass),
    "|transportFailure=", GenericProjection(transportFail),
    "|processFailure=", GenericProjection(processFail),
    "|outputIncomplete=", GenericProjection(outputIncomplete),
    "|cqFailureObservationValid=", ObservationValid(cqFail),
    "|receiptsDelta=", after.receipts - auth.receipts,
    "|proofsDelta=", after.proofs - auth.proofs,
    "|publicationsDelta=", after.publications - auth.publications,
    "|grantsDelta=", after.grants - auth.grants, "\n";
  print "AA0526_ROW|f7-domains|cqDomain=", DomainOf(RD_CQ),
    "|nonCqDomain=", DomainOf(RD_GenericFixture),
    "|sameRelation=", GenericProjection(cqFail) == GenericProjection(nonCqFail), "\n";
}
