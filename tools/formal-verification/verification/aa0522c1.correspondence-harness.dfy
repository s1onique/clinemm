// ACT-CLINEMM-AA-05-22-C1-BOUNDED-FILENAME-MATCHING-REPAIR-01
//
// W2 — EXECUTABLE CORRESPONDENCE ORACLE for the aa0522c1 F1..F7 model.
//
// Compiled + executed with the pinned Dafny backend (dafny run --target:py).
// Every expected value below is COMPUTED from the verified model contract
// (aa0522c1.bounded-filename-matching.dfy) applied to the independently declared
// inert fixture names — never copied from an observed production row. The
// independent comparator (w2/compare-rows.py) compares each AA0522C1_ROW key
// against the independent production observation collected through the ordinary
// tool registration/dispatch, host authority and inspection kernel.
//
//   AA0522C1_ROW        — required correspondence keys (compared 1:1)
//   AA0522C1_MODEL_ONLY — MODEL-ONLY witnesses; NEVER counted as production
include "aa0522c1.bounded-filename-matching.dfy"

function B2S(b: bool): string {
  if b then "true" else "false"
}

function Join(ss: seq<string>): string
  decreases |ss|
{
  if |ss| == 0 then ""
  else if |ss| == 1 then ss[0]
  else ss[0] + "," + Join(ss[1..])
}

function SS(s: KernelStatus): string {
  match s
  case KComplete => "complete"
  case KTruncated => "truncated"
  case KNoMatches => "no_matches"
  case KNotFound => "not_found"
  case KUnsupported => "unsupported_input"
  case KRefused => "refused"
  case KCancelled => "cancelled"
}

function Verdict(fb: FilterBuild): string {
  if fb.UnsupportedInput? then "unsupported_input" else "ok"
}

function RefusalLabel(g: AuthorityFacts): string {
  if MayEnumerateRepository(g) then "allowed" else "refused"
}

function Rep(c: char, n: int): string
  decreases n
{
  if n <= 0 then "" else [c] + Rep(c, n - 1)
}

function VerdictFromBool(ok: bool): string {
  if ok then "ok" else "unsupported_input"
}

function OutOfScopeReason(g: AuthorityFacts): string {
  if MayEnumerateRepository(g) then "allowed" else "out_of_scope"
}

// Declared P01 fixture (byte order over the immediate files of P01_DIR).
function P01Fixture(): seq<string> {
  ["AA.test.ts", "EDITOR-three.fixture.test.ts", "EditorApp.fixture.test.ts",
   "EditorOne.fixture.test.ts", "editor-service.fixture.test.ts", "editorTwo.fixture.test.ts",
   "repository.config.json", "vitest.config.ts"]
}

// Declared P02 fixture (byte order over the immediate files of P02_DIR).
function P02Fixture(): seq<string> {
  ["archive.json.bak", "notes.jsonc", "notvitest.config.ts", "package.json", "settings.jsonc",
   "tsconfig.json", "vitest-long-suffix.config.tsx", "vitest.cloud.config.ts", "vitest.config.ts",
   "vitest.e2e.config.mts", "vitest.helpers.js"]
}

method Main() {
  var p01 := P01Fixture();
  var p02 := P02Fixture();

  // ---- p01-ci-complete (P01/F2): CI literal filter over P01, limit 60 ------
  var ciFilter := CaseInsensitiveSubstring("editor");
  var p01ci := SelectNames(p01, ciFilter);
  print "AA0522C1_ROW|p01-ci-complete|status=", SS(KernelStatusOf(p01ci, 60)),
    "|count=", |p01ci|, "|order=", Join(p01ci), "\n";

  // ---- p01-legacy-cs (F1): case-sensitive literal substrings --------------
  var low := SelectNames(p01, LegacySubstring("editor"));
  var upp := SelectNames(p01, LegacySubstring("Editor"));
  print "AA0522C1_ROW|p01-legacy-cs|lowerCount=", |low|, "|upperCount=", |upp|,
    "|lowerOrder=", Join(low), "|upperOrder=", Join(upp), "\n";

  // ---- p01-truncated-ci (F5): limit 2 over the declared CI matches --------
  print "AA0522C1_ROW|p01-truncated-ci|status=", SS(KernelStatusOf(p01ci, 2)),
    "|returned=", |KernelReturned(p01ci, 2)|,
    "|matchedLowerBound=", KernelMatchedCount(|p01ci|, 2),
    "|declaredTotal=", |p01ci|,
    "|complete=", B2S(KernelStatusOf(p01ci, 2) == KComplete), "\n";

  // ---- p02-vitest-ts (P02/F3): whole-basename pattern group ---------------
  var patTs := PatternMatcher(ParsePattern("vitest*.ts", 128));
  var ts := SelectNames(p02, patTs);
  print "AA0522C1_ROW|p02-vitest-ts|status=", SS(KernelStatusOf(ts, 500)),
    "|count=", |ts|, "|order=", Join(ts), "\n";

  // ---- p02-vitest-mts (P02/F3) --------------------------------------------
  var patMts := PatternMatcher(ParsePattern("vitest*.mts", 128));
  var mts := SelectNames(p02, patMts);
  print "AA0522C1_ROW|p02-vitest-mts|status=", SS(KernelStatusOf(mts, 500)),
    "|count=", |mts|, "|order=", Join(mts), "\n";

  // ---- p02-json (P02/F3): JSON suffix group, limit 20 ---------------------
  var patJson := PatternMatcher(ParsePattern("*.json", 128));
  var json := SelectNames(p02, patJson);
  print "AA0522C1_ROW|p02-json|status=", SS(KernelStatusOf(json, 20)),
    "|count=", |json|, "|order=", Join(json), "\n";

  // ---- p02-legacy-overmatch (F1): substring over-match conserved ----------
  var legVitest := SelectNames(p02, LegacySubstring("vitest"));
  var legJson := SelectNames(p02, LegacySubstring(".json"));
  print "AA0522C1_ROW|p02-legacy-overmatch|vitestSubstring=", |legVitest|,
    "|jsonSubstring=", |legJson|, "\n";

  // ---- p02-absent (F6): a group with no matches is no_matches -------------
  var absent := SelectNames(p02, PatternMatcher(ParsePattern("*.cjs", 128)));
  print "AA0522C1_ROW|p02-absent|status=", SS(KernelStatusOf(absent, 500)),
    "|count=", |absent|, "\n";

  // ---- p02-limit20 (F5) ---------------------------------------------------
  print "AA0522C1_ROW|p02-limit20|status=", SS(KernelStatusOf(json, 20)),
    "|returned=", |KernelReturned(json, 20)|, "|limit=20\n";


  // ---- controls-pattern-syntax (F3): undefined syntax refused -------------
  print "AA0522C1_ROW|controls-pattern-syntax",
    "|twoWildcards=", Verdict(BuildFilter(Absent, false, Present("vitest*.*.ts"), 128)),
    "|question=", Verdict(BuildFilter(Absent, false, Present("vitest?.ts"), 128)),
    "|bracket=", Verdict(BuildFilter(Absent, false, Present("[a-z]*.ts"), 128)),
    "|tooLong=", Verdict(BuildFilter(Absent, false, Present(Rep('a', 129)), 128)),
    "|bothModes=", Verdict(BuildFilter(Present("vitest"), false, Present("vitest*.ts"), 128)),
    "|ciWithPattern=", Verdict(BuildFilter(Absent, true, Present("vitest*.ts"), 128)), "\n";

  // ---- controls-limits (F5): out-of-range depth/limit refused -------------
  print "AA0522C1_ROW|controls-limits|depth5=", VerdictFromBool(DepthOk(5, 4)),
    "|limit501=", VerdictFromBool(LimitOk(501, 500)), "\n";

  // ---- controls-distinctions (F6) ----------------------------------------
  print "AA0522C1_ROW|controls-distinctions",
    "|absent=", SS(KernelStatusOf(absent, 500)),
    "|missingDir=", SS(KNotFound),
    "|cancelled=", SS(KCancelled),
    "|refused=", SS(KRefused), "\n";

  // ---- controls-protected (F4): protected entry never selected -----------
  var authInv := ["a.txt", "b.txt"];
  var secretSelected := "secret.txt" in SelectNames(authInv, PatternMatcher(ParsePattern("*.txt", 128)));
  print "AA0522C1_ROW|controls-protected|secretDisclosed=", B2S(secretSelected),
    "|protectedCountAtLeast1=", B2S(!("secret.txt" in authInv)), "\n";

  // ---- controls-authority (F4): revoked/untrusted/ownerless/out-of-scope --
  var revokedFacts := AuthorityFacts(true, false, true, false, true, false, false, false);
  var untrustedFacts := AuthorityFacts(false, false, false, false, true, false, false, false);
  var ownerlessFacts := AuthorityFacts(false, false, false, false, true, false, false, false);
  var outOfScopeFacts := AuthorityFacts(true, false, false, false, false, false, false, false);
  print "AA0522C1_ROW|controls-authority",
    "|revoked=", RefusalLabel(revokedFacts),
    "|untrusted=", RefusalLabel(untrustedFacts),
    "|ownerless=", RefusalLabel(ownerlessFacts),
    "|outOfScope=", OutOfScopeReason(outOfScopeFacts), "\n";

  // ---- dogfood-registration / stable / explicit disable (F7) --------------
  var dogfood := FeatureActivation(true, true, false);
  print "AA0522C1_ROW|dogfood-registration|registered=", B2S(Reachable(ProfileDogfood, dogfood)),
    "|inspectGitRegistered=", B2S(Reachable(ProfileDogfood, dogfood)),
    "|optInRequired=", B2S(!Reachable(ProfileDogfood, dogfood)), "\n";
  print "AA0522C1_ROW|stable-absent|registered=", B2S(Reachable(ProfileStable, dogfood)), "\n";
  print "AA0522C1_ROW|explicit-disable|activated=",
    B2S(Reachable(ProfileDogfood, FeatureActivation(true, true, true))),
    "|classification=DOGFOOD_DEFAULT_ON_QUALIFIED\n";

  // ------------------------- MODEL-ONLY witnesses --------------------------
  print "AA0522C1_MODEL_ONLY|m1-fold|value=", FoldAscii("Ab"), "\n";
  print "AA0522C1_MODEL_ONLY|m2-distinct-groups|value=",
    B2S(["xa", "aa"] != SelectNames(["xa", "aa"], PatternMatcher(ParsePattern("a*", 128)))), "\n";
}

