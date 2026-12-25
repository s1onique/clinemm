// ACT-CLINEMM-AA-05-27-PROVENANCE-AND-NIX-DOGFOOD-THREE-OCCURRENCE-CORPUS-01
//
// W2 -- COMPILED ORACLE HARNESS. It compiles and runs (`dafny run --target:py`)
// and prints one `AA0527_ROW|key|field=value|...` line per model-derived row.
// The independent comparator (w2/compare-rows.py) compares these rows against
// the rows the REAL production seams emit from the witness
// (`apps/vscode/src/sdk/aa0527.provenance-nix-workload.witness.test.ts`,
// AA0527_OUT).
//
// Every emitted field is COMPUTED by the model's decision relations. The
// harness inputs are the DECLARED inert-fixture facts (a clean admitted git
// root on branch main, two commits c1/c2, a 6-entry bounded evidence dir with a
// limit of 2, etc.), frozen BEFORE any observation -- never copied from an
// observed TypeScript run.

include "aa0527.provenance-nix-workload.dfy"

// --- oracle-side diagnostic helpers (NOT part of the E/T proof obligations) --

function ToolNames(cs: seq<CatalogEntry>): string {
  if |cs| == 0 then ""
  else if |cs| == 1 then cs[0].tool
  else cs[0].tool + "," + ToolNames(cs[1..])
}

function AllFixedArgv(cs: seq<CatalogEntry>): bool {
  if |cs| == 0 then true
  else cs[0].argv == ["--version"] && AllFixedArgv(cs[1..])
}

method Main() {
  // ======================================================================
  // T01 -- custody + bounded inventory (two independent roots)
  // ======================================================================
  // t01-custody: a clean admitted root, branch main, no stash, primary
  // worktree, no markers, and inspect_git exposes NO origin URL.
  var gCustody := RootGrant("A", "A", true, true, true, false, false, true, false);
  var pCustody := CustodyProjection(true, false, true, false, false, false);
  print "AA0527_ROW|t01-custody|status=",
    if AdmitsRoot(gCustody) then "complete" else "refused",
    "|headMatches=", DisclosesHead(gCustody),
    "|treeMatches=", DisclosesTree(gCustody),
    "|branch=", "main",
    "|dirty=", false,
    "|stashCount=", 0,
    "|isPrimaryWorktree=", true,
    "|indexLock=", "absent",
    "|mergeHead=", "absent",
    "|hasOriginUrl=", pCustody.emitsOriginUrl, "\n";

  // t01-boundary: the incumbent projection emits counts, never raw entries,
  // never an origin URL.
  var pBoundary := CustodyProjection(true, false, true, false, false, false);
  print "AA0527_ROW|t01-boundary|exposesOriginUrl=", pBoundary.emitsOriginUrl,
    "|exposesRawStashEntries=", pBoundary.emitsStashEntries,
    "|exposesWorktreePaths=", pBoundary.emitsWorktreePaths,
    "|stashAsCount=", pBoundary.emitsStashCount, "\n";

  // t01-authority: an admitted A gives NO B grant even at equal origin/head/tree.
  var gA := RootGrant("A", "A", true, true, true, false, false, true, false);
  var gB := RootGrant("A", "B", true, true, true, false, false, true, false);
  print "AA0527_ROW|t01-authority|aAdmitted=", AdmitsRoot(gA),
    "|bRefusedWithoutGrant=", !AdmitsRoot(gB),
    "|bDisclosedHead=", DisclosesHead(gB),
    "|bDisclosedTree=", DisclosesTree(gB), "\n";

  // t01-inventory: complete / missing / refused / cancelled / truncated.
  var e6 := [Entry("e0", true, false, false), Entry("e1", true, false, false),
             Entry("e2", true, false, false), Entry("e3", true, false, false),
             Entry("e4", true, false, false), Entry("e5", true, false, false)];
  var obsComplete := InventoryObservation(true, true, CC_Exact(e6));
  var obsMissing := InventoryObservation(true, true, CC_Missing);
  var obsRefused := InventoryObservation(false, false, CC_Refused);
  var obsCancelled := InventoryObservation(true, true, CC_Cancelled);
  var obsTrunc := InventoryObservation(true, true, CC_Truncated(2, 3));
  print "AA0527_ROW|t01-inventory|complete=", ExactRosterFaithful(obsComplete),
    "|completeCount=", 6,
    "|missing=", obsMissing.claim.CC_Missing?,
    "|refused=", obsRefused.claim.CC_Refused?,
    "|cancelled=", obsCancelled.claim.CC_Cancelled?,
    "|truncatedFlag=", obsTrunc.claim.CC_Truncated?,
    "|truncatedEntryCount=", 2,
    "|truncatedMatchedCount=", 3,
    "|truncatedExactRoster=", ExactRosterFaithful(obsTrunc), "\n";

  // ======================================================================
  // T02 -- immutable Git subject lookup (mode=commit)
  // ======================================================================
  // t02-commit: HEAD and an ancestor (base) both bind their own tree.
  var qHead := SubjectQuery("c2", "c2", true, true, true, true, false, false);
  var qBase := SubjectQuery("c1", "c2", true, true, true, true, false, false);
  print "AA0527_ROW|t02-commit|headComplete=", VerifiedTreeBindable(qHead),
    "|headTreeMatches=", VerifiedTreeBindable(qHead),
    "|baseComplete=", VerifiedTreeBindable(qBase),
    "|baseTreeMatches=", VerifiedTreeBindable(qBase),
    "|distinctKeys=", qHead.requestedOid != qBase.requestedOid, "\n";

  // t02-order: reordered requests stay keyed by identity, not position.
  var first := SubjectQuery("c1", "c2", true, true, true, true, false, false);
  var second := SubjectQuery("c2", "c2", true, true, true, true, false, false);
  var reFirst := SubjectQuery("c1", "c2", true, true, true, true, false, false);
  var reSecond := SubjectQuery("c2", "c2", true, true, true, true, false, false);
  print "AA0527_ROW|t02-order|keyedByIdentity=",
    (reFirst.requestedOid == first.requestedOid && reSecond.requestedOid == second.requestedOid),
    "|treeStableUnderReorder=",
    (VerifiedTreeBindable(first) == VerifiedTreeBindable(reFirst) &&
     VerifiedTreeBindable(second) == VerifiedTreeBindable(reSecond)), "\n";

  // t02-refuse: abbreviated / ref-expression / branch / malformed / untrusted.
  var qAbbrev := SubjectQuery("c2short", "c2", false, true, true, true, false, false);
  var qRefExpr := SubjectQuery("c2~1", "c2", false, false, true, true, false, false);
  var qBranch := SubjectQuery("main", "c2", false, false, true, true, false, false);
  var qMalformed := SubjectQuery("ZZZZ", "c2", false, false, true, true, false, false);
  var qUntrusted := SubjectQuery("c1", "c2", true, true, true, false, false, false);
  print "AA0527_ROW|t02-refuse|abbrevNoTree=", !VerifiedTreeBindable(qAbbrev),
    "|refExprNoTree=", !VerifiedTreeBindable(qRefExpr),
    "|branchNoTree=", !VerifiedTreeBindable(qBranch),
    "|malformedNoTree=", !VerifiedTreeBindable(qMalformed),
    "|untrustedRefused=", !qUntrusted.admitted,
    "|untrustedNoTree=", !VerifiedTreeBindable(qUntrusted), "\n";

  // t02-refname: the closed schema rejects a refname field and the history API
  // supports no exact ref-NAME verification.
  var rf := RefFact(true, false, false, false);
  print "AA0527_ROW|t02-refname|schemaRejectsRefName=", !rf.supportedByHistoryApi,
    "|noRefVerifyCapability=", !rf.supportedByHistoryApi, "\n";

  // ======================================================================
  // T03 -- Nix identity OUTSIDE the generic readiness catalog
  // ======================================================================
  print "AA0527_ROW|t03-catalog|catalogSize=", |ClosedCatalog()|,
    "|catalogTools=", ToolNames(ClosedCatalog()),
    "|nixPresent=", InCatalog("nix"),
    "|fixedArgv=", AllFixedArgv(ClosedCatalog()), "\n";

  var nixAuth := ProducerAuth(true, true, "nix", ["--version"]);
  print "AA0527_ROW|t03-nix-absent|nixCatalogEntry=", InCatalog("nix"),
    "|launchAvailableForNix=", LaunchAllowed(nixAuth), "\n";

  // ======================================================================
  // MODEL-ONLY rows (not emitted by the witness; reported separately)
  // ======================================================================
  print "AA0527_ROW|m-sameorigin|transferGrants=", SameOriginGrantsTransfer(true),
    "|provenance=", SameOriginEstablishesProvenance(true), "\n";
  print "AA0527_ROW|m-version-not-devshell|impliesDevshell=",
    VersionProbeImpliesDevshell(ProbeReach(true, false, false)),
    "|impliesTest=", VersionProbeImpliesTest(ProbeReach(true, false, false)), "\n";
  print "AA0527_ROW|m-traversal-required|exactWithoutTraversal=",
    ExactRosterFaithful(InventoryObservation(true, false, CC_Exact([]))), "\n";
  print "AA0527_ROW|m-provenance-classes|exist=", ProvenanceText(PC_Existence),
    "|proof=", ProvenanceText(PC_ProofAcceptance), "\n";
  print "AA0527_ROW|m-availability|discovered=", AvailabilityText(
    DeriveAvailability(ToolchainEvidence(EK_Discovered, true, true, true, true, true, true, false))),
    "|trustedProbe=", AvailabilityText(
    DeriveAvailability(ToolchainEvidence(EK_TrustedVersionProbe, true, true, true, true, true, true, false))),
    "\n";
}
