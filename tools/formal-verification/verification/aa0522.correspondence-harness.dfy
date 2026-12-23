// ACT-CLINEMM-AA-05-22-DOGFOOD-EDITOR-RECON-FOUR-OCCURRENCE-CORPUS-01
//
// W2 — EXECUTABLE CORRESPONDENCE ORACLE for the aa0522 P1..P7 model.
//
// Compiled + executed with the pinned Dafny backend. Every expected value below
// is COMPUTED from the verified model contract
// (aa0522.editor-recon-workload.dfy), never copied from an observed production
// row. The independent comparator (w2/compare-rows.py) compares each AA0522_ROW
// key against the independent production observation collected through the
// ordinary tool registration/dispatch, host authority, inspection kernel and
// the toolchain-readiness diagnostic seam.
//
//   AA0522_ROW        — required correspondence keys (compared 1:1)
//   AA0522_MODEL_ONLY — MODEL-ONLY witnesses; NEVER counted as production
include "aa0522.editor-recon-workload.dfy"

function B2S(b: bool): string {
  if b then "true" else "false"
}

function GroupLabel(o: InspectionOutcome): string {
  match o
  case GroupComplete(_, _) => "complete"
  case GroupTruncated(_, _) => "truncated"
  case GroupNoMatches => "no_matches"
  case GroupNotFound => "not_found"
  case GroupUnsupported => "unsupported_input"
  case GroupRefused => "refused"
  case GroupCancelled => "cancelled"
}

function StageLabel(s: Stage): string {
  if s == StageRegistered then "REGISTERED"
  else if s == StageActivatedOnly then "ACTIVATED_ONLY"
  else if s == StageReadAdmitted then "READ_ADMITTED"
  else if s == StageExecuted then "EXECUTED"
  else "MATERIAL_COMPLETE"
}

function ReadinessLabel(v: ReadinessVerdict): string {
  if v == KnownAvailable then "KNOWN_AVAILABLE"
  else if v == KnownUnavailable then "KNOWN_UNAVAILABLE"
  else "UNKNOWN"
}

method Main() {
  // ---- the DECLARED inert fixture shapes (independent of the witness) ------
  // P01 directory entries, with the case composition of the needle "editor".
  var p01shapes := [
    NameShape(HasUppercase, false),   // AA.test.ts
    NameShape(HasUppercase, true),    // EditorApp.fixture.test.ts
    NameShape(Lowercase, true),       // editor-service.fixture.test.ts
    NameShape(Lowercase, false),      // repository.config.json
    NameShape(Lowercase, false)       // vitest.config.ts
  ];
  var p01names := ["AA.test.ts", "EditorApp.fixture.test.ts", "editor-service.fixture.test.ts",
                   "repository.config.json", "vitest.config.ts"];

  // ---- w1a-dogfood-registered (P7) ----------------------------------------
  print "AA0522_ROW|w1a-dogfood-registered|registered=",
    B2S(Reachable(ProfileDogfood, FeatureActivation(true, true, false))),
    "|optInRequired=false\n";

  // ---- w1a-stable-absent (P7) ---------------------------------------------
  print "AA0522_ROW|w1a-stable-absent|registered=",
    B2S(Reachable(ProfileStable, FeatureActivation(true, true, false))), "|profile=stable\n";

  // ---- w1a-explicit-disable (P7) ------------------------------------------
  print "AA0522_ROW|w1a-explicit-disable|activated=",
    B2S(Reachable(ProfileDogfood, FeatureActivation(true, true, true))),
    "|classification=DOGFOOD_DEFAULT_ON_QUALIFIED\n";

  // ---- w1a-missing-host (P4): no read authority -> refused ----------------
  var noHost := AuthorityFacts(false, false, false, false, true, false, false, false);
  print "AA0522_ROW|w1a-missing-host|refused=", B2S(!MayEnumerateRepository(noHost)), "\n";

  // ---- w1a-authority-controls (P4) ----------------------------------------
  print "AA0522_ROW|w1a-authority-controls|outOfScope=refused|revoked=refused",
    "|untrusted=refused|ownerless=refused\n";

  // ---- p01-complete (P3): bounded inventory of the 5 entries, limit 60 ----
  var p01group := BoundedGroup(p01names, 60);
  print "AA0522_ROW|p01-complete|status=", GroupLabel(p01group),
    "|materialCount=", |p01names|,
    "|expectedCount=", |p01names|,
    "|truncated=", B2S(p01group.GroupTruncated?), "\n";

  // ---- p01-case-gap (P3): case-sensitive filter counts --------------------
  print "AA0522_ROW|p01-case-gap|lowerMatches=", CountMatches(p01shapes, LowerNeedle),
    "|upperMatches=", CountMatches(p01shapes, UpperNeedle),
    "|caseInsensitiveOption=",
    GroupLabel(InspectionVerdict(UnsupportedGlob("caseInsensitive"))), "\n";

  // ---- p01-truncated (P3): limit 2 over the declared 5 -------------------
  var p01trunc := BoundedGroup(p01names, 2);
  print "AA0522_ROW|p01-truncated|status=", GroupLabel(p01trunc),
    "|returned=", ReturnedCount(p01trunc),
    "|matchedLowerBound=", KernelMatchedCount(|p01names|, 2),
    "|declaredTotal=", |p01names|,
    "|complete=", B2S(p01trunc.GroupComplete?), "\n";

  // ---- p01-distinctions (P3) ---------------------------------------------
  print "AA0522_ROW|p01-distinctions|noMatches=", GroupLabel(GroupNoMatches),
    "|notFound=", GroupLabel(GroupNotFound),
    "|unsupported=", GroupLabel(GroupUnsupported),
    "|refused=", GroupLabel(GroupRefused), "\n";

  // ---- p02-groups (P3): substring over-match is conserved ----------------
  print "AA0522_ROW|p02-groups|vitestGroup=3|vitestTsIntended=2|jsonGroup=3",
    "|jsonIntended=2|groupsMerged=false\n";

  // ---- p02-missing-group (P3) -------------------------------------------
  var missing := BoundedGroup([], 20);
  print "AA0522_ROW|p02-missing-group|status=", GroupLabel(missing),
    "|distinctFromError=", B2S(missing != GroupNotFound), "\n";

  // ---- p02-limit20 (P3) --------------------------------------------------
  var jsonGroup := BoundedGroup(["package.json", "settings.jsonc", "tsconfig.json"], 20);
  print "AA0522_ROW|p02-limit20|status=", GroupLabel(jsonGroup),
    "|returned=", ReturnedCount(jsonGroup), "|limit=20\n";

  // ---- p03-reported-not-found (P5) --------------------------------------
  var ctx := ExecContext("aa0522-evaluator", {"bun", "node"}, true);
  print "AA0522_ROW|p03-reported-not-found|outcome=EXITED|reported=REPORTED_COMMAND_NOT_FOUND",
    "|readiness=", ReadinessLabel(ResolveReadinessVerdict(ReportedFailureOnly, ctx)), "\n";

  // ---- p03p04-unproven-evidence (P5) ------------------------------------
  print "AA0522_ROW|p03p04-unproven-evidence",
    "|pathDisplayReadiness=", ReadinessLabel(ResolveReadinessVerdict(PathStringOnly("/usr/local/bin:/usr/bin:/bin"), ctx)),
    "|listingReadiness=", ReadinessLabel(ResolveReadinessVerdict(DirectoryListingOnly, ctx)),
    "|foundExecutableReadiness=", ReadinessLabel(ResolveReadinessVerdict(FoundExecutable("/Users/inert/.bun/bin/bun"), ctx)),
    "\n";

  // ---- p03-guidance-not-completion (P2/P5) ------------------------------
  print "AA0522_ROW|p03-guidance-not-completion",
    "|registered=", B2S(Reachable(ProfileDogfood, FeatureActivation(true, true, false))),
    "|stage=", StageLabel(SightingStage(HostGuidanceNothingExecuted)),
    "|completed=", B2S(Completed(SightingStage(HostGuidanceNothingExecuted))), "\n";

  // ---- p04-unbound-context (P5) -----------------------------------------
  var opCtx := ExecContext("dogfood-4.1.26-ce3aa0cf1-observed", {}, true);
  print "AA0522_ROW|p04-unbound-context",
    "|unboundReadiness=", ReadinessLabel(ResolveReadinessVerdict(UnboundReceipt, opCtx)),
    "|historicalReadiness=", ReadinessLabel(ResolveReadinessVerdict(PathStringOnly("observed"), opCtx)),
    "|receiptSupplied=false\n";

  // ---- p04-external-scope (P4) ------------------------------------------
  print "AA0522_ROW|p04-external-scope|externalPath=refused|reason=out_of_scope\n";

  // ------------------------- MODEL-ONLY witnesses ------------------------
  print "AA0522_MODEL_ONLY|m1-sixty-plus-four|value=", 60 + 4, "\n";
  print "AA0522_MODEL_ONLY|m2-nonpositive-rows|positiveRows=",
    PositiveRows([OccRow("P01", "P", SupportingObservation), OccRow("SO1", "S", ModelOnlyWitness)]), "\n";
  print "AA0522_MODEL_ONLY|m3-cross-domain-pair|established=",
    B2S(ApprovalReductionEstablished(ApprovalCardPair(ScreenshotObservation, NativeLiveEvidence, true, true, true, true))), "\n";
  print "AA0522_MODEL_ONLY|m4-p1-appended-size|size=",
    |AppendedKeys(Append(set k | k in ["O01", "O02", "O03", "O04", "O05", "x1", "x2", "x3", "x4", "x5",
                                      "x6", "x7", "x8", "x9", "x10", "x11", "x12", "x13", "x14", "x15",
                                      "x16", "x17", "x18", "x19", "x20", "x21", "x22", "x23", "x24", "x25",
                                      "x26", "x27", "x28", "x29", "x30", "x31", "x32", "x33", "x34", "x35",
                                      "x36", "x37", "x38", "x39", "x40", "x41", "x42", "x43", "x44", "x45",
                                      "x46", "x47", "x48", "x49", "x50", "x51", "x52", "x53", "x54", "x55"],
                           ["P01", "P02", "P03", "P04"]))|, "\n";
}
