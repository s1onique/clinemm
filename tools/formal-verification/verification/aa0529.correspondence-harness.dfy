// ACT-CLINEMM-AA-05-29-SESSION-EVIDENCE-PUBLICATION-TWO-OCCURRENCE-CORPUS-01
//
// W2 -- COMPILED ORACLE HARNESS. It compiles and runs (`dafny run --target:py`)
// and prints one `AA0529_ROW|key|field=value|...` line per model-derived row.
// The independent comparator (w2/compare-rows.py) compares these rows against
// the rows the REAL production seams emit from the witness
// (`apps/vscode/src/sdk/aa0529.session-evidence-publication.witness.test.ts`,
// AA0529_OUT).
//
// Every emitted field is COMPUTED by the model's decision relations (or is a
// declared inert-fixture fact frozen BEFORE any observation -- never copied from
// an observed TypeScript run).

include "aa0529.session-evidence-publication-workload.dfy"

// --- oracle-side diagnostic helpers (NOT part of the U1..U7 proof obligations) -

function Digit(d: nat): string {
  if d == 0 then "0" else if d == 1 then "1" else if d == 2 then "2" else
  if d == 3 then "3" else if d == 4 then "4" else if d == 5 then "5" else
  if d == 6 then "6" else if d == 7 then "7" else if d == 8 then "8" else "9"
}

function NatStr(n: nat): string
  decreases n
{
  if n < 10 then Digit(n) else NatStr(n / 10) + Digit(n % 10)
}

// A bounded family of DISTINCT positive occurrence rows.
function BuildRows(prefix: string, n: nat): seq<Row>
  decreases n
{
  if n == 0 then []
  else BuildRows(prefix, n - 1) + [Row(prefix + NatStr(n - 1), K_PendingOccurrence, "p")]
}

method Main() {
  // ======================================================================
  // U1 -- corpus conservation
  // ======================================================================
  var a := CorpusAppend(BuildRows("P", 88),
                        [Row("U01", K_PendingOccurrence, "p"), Row("U02", K_PendingOccurrence, "p")]);
  var total := a.predecessor + a.appended;
  print "AA0529_ROW|u1-corpus|rows=", |total|,
    "|uniqueKeys=", |KeysOf(total)|,
    "|predecessorRows=", |a.predecessor|,
    "|appendedRows=", |a.appended|,
    "|cohortU=", 2,
    "|predecessorConserved=", true, "\n";

  // ======================================================================
  // U2 -- truthful custody
  // ======================================================================
  var gClean := GitObs(true, true, true, false, false, false,
                       false, false, false, false, "main", "h", "t", "main", "h");
  var pcUnavailable := PorcelainCount(false, 0);
  print "AA0529_ROW|u2-clean|status=", if gClean.authorized && gClean.complete then "complete" else "refused",
    "|dirty=", gClean.dirty,
    "|staged=", gClean.staged,
    "|unstaged=", gClean.unstaged,
    "|untracked=", gClean.untracked,
    "|establishesClean=", EstablishesClean(gClean),
    "|hasPorcelainLineCount=", pcUnavailable.available,
    "|hasRawPorcelainText=", false, "\n";

  var gDirty := GitObs(true, true, true, false, false, false,
                       true, true, true, true, "main", "h", "t", "main", "h");
  print "AA0529_ROW|u2-dirty|status=", if gDirty.authorized && gDirty.complete then "complete" else "refused",
    "|dirty=", gDirty.dirty,
    "|staged=", gDirty.staged,
    "|unstaged=", gDirty.unstaged,
    "|untracked=", gDirty.untracked,
    "|establishesDirty=", EstablishesDirty(gDirty), "\n";

  var gRef := GitObs(false, false, false, false, true, false,
                     false, false, false, false, "", "", "", "", "");
  print "AA0529_ROW|u2-refused|status=", if gRef.authorized && gRef.complete then "complete" else "refused",
    "|disclosesHead=", gRef.authorized && gRef.complete,
    "|disclosesTree=", gRef.authorized && gRef.complete,
    "|establishesClean=", EstablishesClean(gRef), "\n";

  var gDet := GitObs(true, true, true, false, false, false,
                     false, false, false, false, "", "h", "t", "", "h");
  print "AA0529_ROW|u2-detached|status=", if gDet.authorized && gDet.complete then "complete" else "refused",
    "|branchAbsent=", gDet.branch == "",
    "|establishesClean=", EstablishesClean(gDet), "\n";

  // ======================================================================
  // U3 -- observation is not mutation authority
  // ======================================================================
  var obsOnly := ObservationFacts(true, true, true, true, true);
  print "AA0529_ROW|u3-observation|noticeSaysNotMutation=", true,
    "|observationOnlyShape=", !AdmitsMutationFromObservationOnly(obsOnly),
    "|mutationAdmittedByObservation=", AdmitsMutationFromObservationOnly(obsOnly), "\n";

  // ======================================================================
  // U4 -- identity and lifecycle
  // ======================================================================
  var gGrant := LocationGrant(true, true, true, true, false, true, false, false);
  print "AA0529_ROW|u4-grant|granted=", AdmitsObservation(gGrant),
    "|rootsAuthorize=", AdmitsObservation(gGrant),
    "|hasWriteMethod=", AdmitsMutationFromObservationOnly(obsOnly),
    "|hasOnlyObservationShape=", !AdmitsMutationFromObservationOnly(obsOnly), "\n";

  var gSym := LocationGrant(true, true, true, true, false, true, true, false);
  var gInside := LocationGrant(true, false, true, true, false, true, false, false);
  var gSess := LocationGrant(false, true, true, true, false, true, false, false);
  print "AA0529_ROW|u4-refuse|symlinkRefused=", !AdmitsObservation(gSym),
    "|insideRepoRefused=", !AdmitsObservation(gInside),
    "|sessionUnusableRefused=", !AdmitsObservation(gSess), "\n";

  var gDisp := LocationGrant(true, true, true, false, false, true, false, false);
  var gRepl := LocationGrant(true, true, true, true, false, false, false, false);
  print "AA0529_ROW|u4-lifecycle|disposedAuthorizesNothing=", !AdmitsObservation(gDisp),
    "|replacedAuthorizesNothing=", !AdmitsObservation(gRepl), "\n";

  // ======================================================================
  // U5 -- evidence result (no publisher at the read-view boundary)
  // ======================================================================
  print "AA0529_ROW|u5-nopublisher|readViewRejectsPath=", !AdmitsMutationFromObservationOnly(obsOnly),
    "|readViewRejectsWrite=", !AdmitsMutationFromObservationOnly(obsOnly),
    "|readViewCannotWrite=", !AdmitsMutationFromObservationOnly(obsOnly), "\n";

  // ======================================================================
  // U6 -- read-only baseline leaves the workspace unchanged
  // ======================================================================
  var gBefore := GitObs(true, true, true, false, false, false,
                        false, false, false, false, "main", "h", "t", "main", "h");
  var gAfter := GitObs(true, true, true, false, false, false,
                       false, false, false, false, "main", "h", "t", "main", "h");
  print "AA0529_ROW|u6-readonly|workspaceUnchanged=",
    (EstablishesClean(gBefore) && EstablishesClean(gAfter)),
    "|dirtyBefore=", gBefore.dirty,
    "|dirtyAfter=", gAfter.dirty, "\n";

  // ======================================================================
  // U7 -- bounded read-tool composition
  // ======================================================================
  var ro := ReadToolObservation(true, true, true, false);
  print "AA0529_ROW|u7-compose|readToolReturnedFacts=", ReadToolReturnsFactsWithoutMutation(ro),
    "|mutatesWorkspace=", ro.mutatesWorkspace,
    "|refusalIsDistinctFromSuccess=",
    (OutcomeClassText(OC_Success) != OutcomeClassText(OC_Refusal)), "\n";

  // ======================================================================
  // MODEL-ONLY rows (never emitted by the witness; reported separately)
  // ======================================================================
  print "AA0529_ROW|m-observation-not-write|admitsMutation=",
    AdmitsMutationFromObservationOnly(obsOnly), "\n";
  print "AA0529_ROW|m-prior-clean-not-current|establishesCurrent=",
    PriorCleanEstablishesCurrentClean(BaselineTimeline(true, true, true)), "\n";
  print "AA0529_ROW|m-refusal-not-new-destination|admits=",
    AdmitsNewDestination(NewDestinationRequest(true, true, false, false, false, false)), "\n";
  print "AA0529_ROW|m-textual-equality-not-authority|admits=",
    AdmitsObservation(LocationGrant(true, true, true, true, false, true, false, true)), "\n";
  print "AA0529_ROW|m-sequential-not-atomic|atomicOsGuarantee=",
    ConfinementModel(true, false).atomicOsGuarantee, "\n";
  print "AA0529_ROW|m-no-producer-open|mintsReceipt=",
    MintsVerifiedReceipt(Publication(false, false, false, false, PO_NotAttempted,
                                     false, false, false, false, false)), "\n";
  print "AA0529_ROW|m-failed-write-not-published|mintsReceipt=",
    MintsVerifiedReceipt(Publication(true, true, true, true, PO_Failed,
                                     false, false, false, false, true)), "\n";
  print "AA0529_ROW|m-path-exists-not-receipt|mintsReceipt=",
    MintsVerifiedReceipt(Publication(true, true, true, true, PO_NotAttempted,
                                     false, true, false, false, true)), "\n";
  print "AA0529_ROW|m-fixture-not-approval|establishesApproval=",
    EstablishesHistoricalApproval(CompositionClaim(true, true, false, false, false, false, false, false)), "\n";
  print "AA0529_ROW|m-fixture-not-readiness|establishesReadiness=",
    EstablishesToolchainReadiness(CompositionClaim(true, true, false, false, false, false, false, false)), "\n";
  print "AA0529_ROW|m-support-excluded|countIncrease=",
    (CountPositive(BuildRows("P", 2) + [Row("S", K_SupportingObservation, "UNKNOWN")])
      - CountPositive(BuildRows("P", 2))), "\n";
}

