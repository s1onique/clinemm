// ACT-CLINEMM-AA-05-23-SDT-DOGFOOD-FIVE-OCCURRENCE-CORPUS-01
//
// W2 — EXECUTABLE CORRESPONDENCE ORACLE for the aa0523 F1..F7 model.
//
// Compiled + executed with the pinned Dafny backend. Every expected value
// below is COMPUTED from the verified model contract
// (aa0523.sdt-dogfood-workload.dfy) and the FROZEN fixture expectations
// (w0/fixture-expectations.json) — never copied from an observed production
// row. The independent comparator (w2/compare-rows.py) compares each
// AA0523_ROW key against the independent production observation collected
// through the ordinary tool registration/dispatch, host authority, inspection
// kernel, read tool and toolchain-readiness diagnostic seam.
//
//   AA0523_ROW        — required correspondence keys (compared 1:1)
//   AA0523_MODEL_ONLY — MODEL-ONLY witnesses; NEVER counted as production
include "aa0523.sdt-dogfood-workload.dfy"

function B2S(b: bool): string {
  if b then "true" else "false"
}

function ReadinessLabel(v: ReadinessVerdict): string {
  if v == KnownAvailable then "KNOWN_AVAILABLE"
  else if v == KnownUnavailable then "KNOWN_UNAVAILABLE"
  else "UNKNOWN"
}

// Declared name-set membership tests over the frozen fixture name list.
function StartsWith(n: string, p: string): bool {
  |n| >= |p| && n[0..|p|] == p
}

function Contains(n: string, needle: string): bool
  decreases |n|
{
  if |needle| == 0 then true
  else if |n| < |needle| then false
  else if n[0..|needle|] == needle then true
  else Contains(n[1..], needle)
}

function CountStarts(names: seq<string>, p: string): nat
  decreases |names|
{
  if |names| == 0 then 0
  else (if StartsWith(names[0], p) then 1 else 0) + CountStarts(names[1..], p)
}

function CountContains(names: seq<string>, needle: string): nat
  decreases |names|
{
  if |names| == 0 then 0
  else (if Contains(names[0], needle) then 1 else 0) + CountContains(names[1..], needle)
}

// The frozen Q02 fixture name set (independent of the witness).
function Q02Names(): seq<string> {
  ["vitest.config.ts", "vitest.cloud.config.ts", "vitest.helpers.js",
   "my-vitest.config.ts", "run-vitest.sh"]
}

method Main() {
  // ---- the DECLARED inert fixture shapes (independent of the witness) ------
  var rootNames: seq<string> := ["apps", "package.json"];
  var appsNames: seq<string> := ["vscode"];
  var srcNames: seq<string> := ["main.ts", "sdk"];
  var sdkNames: seq<string> := ["alpha.ts", "beta.ts", "gamma.ts"];
  var ctx := ExecContext("ctx-q04", {"bun", "node", "npx"}, true);

  // ---- q00-dogfood-registered (F4) ----------------------------------------
  print "AA0523_ROW|q00-dogfood-registered|registered=",
    B2S(Reachable(ProfileDogfood, FeatureActivation(true, true, false))),
    "|optInRequired=",
    B2S(!Reachable(ProfileDogfood, FeatureActivation(true, true, false))),
    "\n";

  // ---- q00-stable-absent (F4) ---------------------------------------------
  print "AA0523_ROW|q00-stable-absent|registered=",
    B2S(Reachable(ProfileStable, FeatureActivation(true, true, false))),
    "|profile=stable\n";

  // ---- q00-explicit-disable (F4) ------------------------------------------
  print "AA0523_ROW|q00-explicit-disable|activated=",
    B2S(Reachable(ProfileDogfood, FeatureActivation(true, true, true))),
    "|classification=DOGFOOD_DEFAULT_ON_QUALIFIED\n";

  // ---- q00-authority-controls (F4) ----------------------------------------
  // out-of-scope / revoked / protected all fail the frozen authority predicate.
  var outOfScope := AuthorityFacts(true, false, false, false, false, false, true, false);
  var revoked := AuthorityFacts(true, false, true, false, true, false, true, false);
  var prot := AuthorityFacts(true, false, false, true, true, false, true, false);
  print "AA0523_ROW|q00-authority-controls|outOfScope=",
    (if OperationAuthorized(ProfileDogfood, FeatureActivation(true, true, false), outOfScope, GrantWithin(500))
     then "allowed" else "refused"),
    "|revoked=",
    (if OperationAuthorized(ProfileDogfood, FeatureActivation(true, true, false), revoked, GrantWithin(500))
     then "allowed" else "refused"),
    "|protectedExcluded=", B2S(!MayEnumerateRepository(prot)), "\n";

  // ---- q01-groups (F2) ----------------------------------------------------
  print "AA0523_ROW|q01-groups",
    "|rootStatus=", GroupLabel(BoundedGroupResult(rootNames, 500)),
    "|appsStatus=", GroupLabel(BoundedGroupResult(appsNames, 500)),
    "|packagesStatus=", GroupLabel(GNotFound),
    "|srcStatus=", GroupLabel(BoundedGroupResult(srcNames, 500)),
    "|sdkStatus=", GroupLabel(BoundedGroupResult(sdkNames, 60)),
    "|sdkCount=", |sdkNames|, "\n";

  // ---- q01-bounded (F2) ---------------------------------------------------
  var bounded := BoundedGroupResult(sdkNames, 2);
  print "AA0523_ROW|q01-bounded|status=", GroupLabel(bounded),
    "|returned=",
    (match bounded
     case GComplete(e) => |e|
     case GTruncated(e) => |e|
     case _ => 0),
    "|truncated=", B2S(bounded.GTruncated?), "\n";

  // ---- q01-statuses (F2) --------------------------------------------------
  print "AA0523_ROW|q01-statuses|noMatches=", GroupLabel(GNoMatches),
    "|notFound=", GroupLabel(GNotFound),
    "|unsupported=", GroupLabel(GUnsupported),
    "|refused=", GroupLabel(GRefused), "\n";

  // ---- q01-cancelled (F2) -------------------------------------------------
  print "AA0523_ROW|q01-cancelled|status=", GroupLabel(GCancelled),
    "|entries=0\n";

  // ---- q02-vitest-pattern (F3) --------------------------------------------
  // The exact bounded pattern "vitest*" (prefix "vitest", empty suffix) matches
  // only the names that START with the prefix; the substring filter over-matches.
  var names02 := Q02Names();
  print "AA0523_ROW|q02-vitest-pattern|status=",
    GroupLabel(BoundedGroupResult(filterStarts(names02, "vitest"), 500)),
    "|matched=", CountStarts(names02, "vitest"),
    "|substringMatched=", CountContains(names02, "vitest"),
    "|nearMissMatched=",
    B2S(StartsWith("my-vitest.config.ts", "vitest") || StartsWith("run-vitest.sh", "vitest")),
    "\n";

  // ---- q02-package (F3) ---------------------------------------------------
  print "AA0523_ROW|q02-package|present=",
    GroupLabel(BoundedGroupResult(["package.json"], 500)),
    "|absent=", GroupLabel(BoundedGroupResult([], 500)),
    "|missingDir=", GroupLabel(GNotFound), "\n";

  // ---- q02-manifest-preview (F3) ------------------------------------------
  var firstLines: seq<string> := seq(60, i requires 0 <= i < 60 => "l");
  var totalLines: nat := 72;
  var q02preview := Q02Facts(NoMaterialFact, BoundedFileContents(firstLines, totalLines, false));
  print "AA0523_ROW|q02-manifest-preview|success=", B2S(BoundedContentsEstablished(q02preview)),
    "|previewLines=", |firstLines|,
    "|totalLines=", totalLines,
    "|boundedNote=", B2S(|firstLines| < totalLines), "\n";

  // ---- q02-material-facts (F3) --------------------------------------------
  // The entry carries name/path/type only (never content), and a read of an
  // absent path establishes NO material fact.
  print "AA0523_ROW|q02-material-facts|globEntryFields=name,path,type",
    "|missingReadSuccess=",
    B2S(BoundedContentsEstablished(Q02Facts(NoMaterialFact, NoMaterialFact))),
    "\n";

  // ---- q03-boundary (F5) --------------------------------------------------
  print "AA0523_ROW|q03-boundary|testRunnerToolRegistered=",
    B2S(MayExecuteCode(CapabilityOfInspection())),
    "|sdt01WitnessPresent=", B2S(Sdt01WitnessPresentAtEntryHead()), "\n";

  // ---- q04-reported-not-found (F6) ----------------------------------------
  print "AA0523_ROW|q04-reported-not-found|outcome=", ExpectedAttemptOutcomeExited(),
    "|reported=", ExpectedReportedFailureCommandNotFound(),
    "|readiness=", ReadinessLabel(ResolveReadinessVerdict(ReportedFailureOnly, ctx)), "\n";

  // ---- q05-readiness (F6) -------------------------------------------------
  print "AA0523_ROW|q05-readiness|withoutEvidence=",
    ReadinessLabel(ResolveReadinessVerdict(UnboundReceipt, ctx)),
    "|withHostEvidence=",
    ReadinessLabel(ResolveReadinessVerdict(ContextMatchedReceipt("ctx-q05", "bun", true),
      ExecContext("ctx-q05", {"bun"}, true))), "\n";

  // ---- q05-external-scope (F4/F6) -----------------------------------------
  var external := AuthorityFacts(true, false, false, false, false, true, true, true);
  print "AA0523_ROW|q05-external-scope|status=",
    (if OperationAuthorized(ProfileDogfood, FeatureActivation(true, true, false), external, GrantWithin(500))
     then "allowed" else "refused"),
    "|reason=", KernelOutOfScopeReason(), "\n";

  // ------------------------- MODEL-ONLY witnesses -------------------------
  print "AA0523_MODEL_ONLY|m1-sixty-four-plus-five|value=", 64 + 5, "\n";
  print "AA0523_MODEL_ONLY|m2-supporting-rows|positiveRows=",
    PositiveRows([OccRow("S1", "S", SupportingObservation), OccRow("S2", "S", SupportingObservation)]), "\n";
  print "AA0523_MODEL_ONLY|m3-truncated-not-complete|exactComplete=",
    B2S(ExactComplete(BoundedGroupResult(sdkNames, 2))), "\n";
  print "AA0523_MODEL_ONLY|m4-q02-needs-both|nameOnlyComplete=",
    B2S(Q02MaterialComplete(Q02Facts(NameMatch(["vitest.config.ts"], true), NoMaterialFact))), "\n";
  print "AA0523_MODEL_ONLY|m5-stale-receipt|readiness=",
    ReadinessLabel(ResolveReadinessVerdict(ContextMatchedReceipt("ctx-other", "bun", true),
      ExecContext("ctx-q04", {"bun", "node", "npx"}, true))), "\n";
}

// Frozen expectation helpers: these encode the FROZEN fixture expectations
// (w0/fixture-expectations.json), never an observed row.
function Sdt01WitnessPresentAtEntryHead(): bool { false }
function ExpectedAttemptOutcomeExited(): string { "EXITED" }
function ExpectedReportedFailureCommandNotFound(): string { "REPORTED_COMMAND_NOT_FOUND" }
function KernelOutOfScopeReason(): string { "out_of_scope" }

// Names matching the exact bounded pattern "vitest*" (prefix, empty suffix).
function filterStarts(names: seq<string>, prefix: string): seq<string>
  decreases |names|
{
  if |names| == 0 then []
  else if StartsWith(names[0], prefix) then [names[0]] + filterStarts(names[1..], prefix)
  else filterStarts(names[1..], prefix)
}
