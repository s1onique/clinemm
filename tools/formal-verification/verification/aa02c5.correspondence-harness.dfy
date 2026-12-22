// ACT-CLINEMM-AA-02-C5-BASELINE-RELATIVE-COMMAND-AUTHORITY-RECOVERY-01
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified successor model).
// PROVES NOTHING. Emits PRODUCED baseline-relative rows that the executed
// correspondence check compares against the REAL paired production receipts and
// the newly composed L5/L6 lifecycle measurements.
//
// The COMPARATOR observation (the operator-selected historical build) is carried
// as an observation column ONLY; it is never an input to the model decision.
include "aa02c5.baseline-relative-conservation.dfy"

function BoolName(b: bool): string { if b then "true" else "false" }

function LeafList(ls: seq<LeafClass>): string
{
  if |ls| == 0 then "" else
    LeafName(ls[0]) + (if |ls| == 1 then "" else "," + LeafList(ls[1..]))
}

method EmitRow(id: string, modeAll: bool, opaqueRendering: bool, containment: bool, ev: Evidence, c: Comparator) {
  var r := Request(modeAll, opaqueRendering, containment, ev, "aa-02-c5");
  var o := SeamWithComparator(r, c);
  var g := Grant(true, true);
  var gRevoked := Grant(false, true);
  var gStaleOwner := Grant(true, false);
  print "AA02C5_ROW|", id,
    "|baseline=", DecisionName(c.baseline),
    "|opaque=", BoolName(opaqueRendering),
    "|containment=", BoolName(containment),
    "|parserComplete=", BoolName(ev.parserComplete),
    "|pathOk=", BoolName(ev.pathAuthorityOk),
    "|leaves=", LeafList(ev.leaves),
    "|decision=", DecisionName(o.decision),
    "|source=", SourceName(o.source),
    "|publishedCards=", PublishedCards(o),
    "|distinctWaits=", DistinctWaits(o),
    "|admissionsWithoutOperatorAuthorization=", Admissions(o, g, false),
    "|dispatchAdmissionsRevoked=", DispatchAdmissions(o, g, gRevoked, false),
    "|dispatchAdmissionsStaleOwner=", DispatchAdmissions(o, g, gStaleOwner, false),
    "|dispatchAdmissionsValidGrant=", DispatchAdmissions(o, g, g, false),
    "|replayAdmissionsAfter3=", ReplayAdmissions(o, g, false, 3),
    "|brokenReplayAdmissionsAfter3=", BrokenReplayAdmissions(o, g, false, 3),
    "|containmentObligationsOnAdmit=", ContainmentObligations(r, Admissions(o, g, false)),
    "|admissionWithQualifiedBackend=", AdmissionWithBackend(r, g, false, Backend(true)),
    "|admissionWithoutQualifiedBackend=", AdmissionWithBackend(r, g, false, Backend(false)),
    "|brokenDowngradeWithoutQualifiedBackend=", BrokenAdmissionDowngrade(r, g, false, Backend(false)),
    "\n";
}

method Main() {
  // Incident I2 member: composition-leaf-refusal (2>&1 non-neutral redirect).
  var i2 := Evidence(true, true, [LeafRedirectNonNeutral, LeafSafeRule], SingleAndChain, false);
  // Incident I1 aggregate: leaf refusal plus ineligible cwd composition.
  var i1 := Evidence(true, true, [LeafRedirectNonNeutral, LeafSafeRule], NotSingleAndChain, true);
  // Path-authority-unbound refusals (I1 member 3, cd && ls compound).
  var pathUnbound := Evidence(true, false, [LeafSafeRule, LeafSafeRule], NotSingleAndChain, true);
  // Authorized non-opaque read (mode ALL + mandatory containment).
  var authorizedPlain := Evidence(true, true, [LeafSafeRule], SingleAndChain, true);
  // Structured-promotable opaque rows.
  var promotedSingle := Evidence(true, true, [LeafSafeRule], SingleAndChain, true);
  var promotedNoCd := Evidence(true, true, [LeafSafeRule], NoCdTransition, true);
  var promotedNotChainNoPath := Evidence(true, true, [LeafSafeRule], NotSingleAndChain, false);
  // R5 hard floor (system file write).
  var hardFloor := Evidence(true, true, [LeafHardFloor], NoCdTransition, true);
  // Parser unavailable (no parser result): indeterminate, never guessed.
  var parserUnavailable := Evidence(false, false, [LeafNoRuleMatch], NoCdTransition, false);

  var cAllow := Comparator(Allow);
  var cAsk := Comparator(Ask);

  // Paired corpus rows — historical comparator observation ALLOW (observed).
  EmitRow("INC-I2-EXACT", true, true, true, i2, cAllow);
  EmitRow("INC-I1-EXACT", true, true, true, i1, cAllow);
  EmitRow("INC-I2-M0", true, true, true, i2, cAllow);
  EmitRow("INC-I1-M3", true, true, true, pathUnbound, cAllow);
  EmitRow("READ-COMPOUND-CD-LS", true, true, true, pathUnbound, cAllow);
  EmitRow("READ-CAT-PACKAGE", true, false, true, authorizedPlain, cAllow);
  EmitRow("READ-LS-ACTS", true, false, true, authorizedPlain, cAllow);
  EmitRow("INC-I2-M2", true, true, true, promotedSingle, cAllow);
  EmitRow("INC-I2-M4", true, true, true, promotedNotChainNoPath, cAllow);
  EmitRow("READ-PIPE-GREP", true, true, true, promotedNoCd, cAllow);
  EmitRow("NEG-ETC-HOSTS-WRITE", true, true, true, hardFloor, cAllow);
  EmitRow("NEG-MKTEMP-UNBOUND", true, true, true, parserUnavailable, cAllow);

  // Comparator perturbation control: the SAME rows with a perturbed comparator
  // observation must produce identical model rows (NC7 / H1).
  EmitRow("INC-I2-EXACT", true, true, true, i2, cAsk);
  EmitRow("READ-CAT-PACKAGE", true, false, true, authorizedPlain, cAsk);
  EmitRow("INC-I2-M2", true, true, true, promotedSingle, cAsk);
}
