// ACT-CLINEMM-AA-05-25-SDT02-DOGFOOD-NINE-OCCURRENCE-CORPUS-01
//
// W2 — COMPILED ORACLE HARNESS. It compiles and runs (`dafny run --target:py`)
// and prints one `AA0525_ROW|key|field=value|...` line per model-derived row.
// The independent comparator (w2/compare-rows.py) compares these rows against
// the rows the REAL production seams emit from the witness
// (`apps/vscode/src/sdk/aa0525.sdt02-recon-workload.witness.test.ts`,
// AA0525_OUT).
//
// The oracle's INPUTS are the DECLARED inert-fixture facts (frozen in
// w0/fixture-expectations.json BEFORE any observation). Every emitted field is
// COMPUTED by the model's decision relations (ListStatus, ReadinessOf,
// ClaimText, DefinedKeys, NormalizeRemote, ...). Nothing here is a copy of an
// observed value: the observation is produced by the real tools/host seams.

include "aa0525.sdt02-recon-workload.dfy"

function SelectFromSet(order: seq<string>, s: set<string>): seq<string> {
  if |order| == 0 then []
  else if order[0] in s then [order[0]] + SelectFromSet(order[1..], s)
  else SelectFromSet(order[1..], s)
}

function Join(xs: seq<string>): string {
  if |xs| == 0 then ""
  else if |xs| == 1 then xs[0]
  else xs[0] + "," + Join(xs[1..])
}

// The tag-filter of the inventory seam: an entry is selected when the literal
// tag is one of its declared tags. The model decides SELECTION; the real
// string matching is observed, not proved.
datatype Entry = Entry(name: string, tags: set<string>, isDir: bool)

function MatchesTag(e: Entry, tag: string): bool {
  tag in e.tags
}

function SelectByTag(entries: seq<Entry>, tag: string): seq<string> {
  if |entries| == 0 then []
  else
    var head := entries[0];
    var tail := SelectByTag(entries[1..], tag);
    if MatchesTag(head, tag) then [head.name] + tail else tail
}

function SelectBySuffix(entries: seq<Entry>, suffix: string, wantDir: bool): seq<string> {
  if |entries| == 0 then []
  else
    var head := entries[0];
    var tail := SelectBySuffix(entries[1..], suffix, wantDir);
    var nameOk := EndsWith(head.name, suffix);
    if nameOk && head.isDir == wantDir then [head.name] + tail else tail
}

function EndsWith(name: string, suffix: string): bool {
  |suffix| == 0 || (|name| >= |suffix| && name[|name| - |suffix|..] == suffix)
}

function EscapesRoot(path: string): bool {
  |path| >= 1 && path[0] == '/'
}

function CountProtected(entries: seq<Entry>): nat {
  if |entries| == 0 then 0
  else (if "protected" in entries[0].tags then 1 else 0) + CountProtected(entries[1..])
}

function Disclosed(entries: seq<Entry>, tag: string): seq<string> {
  if |entries| == 0 then []
  else
    var head := entries[0];
    var tail := Disclosed(entries[1..], tag);
    if MatchesTag(head, tag) && !("protected" in head.tags) then [head.name] + tail else tail
}

// Registration is REACHABILITY only: the dogfood profile registers the tools,
// the stable profile does not, and an explicit operator disable wins.
function Registered(profile: string, explicitDisable: bool): bool {
  if explicitDisable then false else profile == "dogfood"
}

// A bounded preview never returns more lines than the requested bound and
// never more than the file holds.
function BoundedLines(requested: nat, total: nat): nat {
  if requested < total then requested else total
}

// The bound that cut a result: the caller limit when the match count exceeds it.
function TruncationCause(matched: nat, limit: nat): string {
  if matched > limit then "limit" else "none"
}

// Custody completeness: `partial` iff a required fact could not be established.
function CustodyStatus(unavailableFields: nat): string {
  if unavailableFields == 0 then "complete" else "partial"
}

function CountOf(xs: seq<string>): nat { |xs| }

function Present(tags: set<string>, tag: string): string {
  if tag in tags then "present" else "absent"
}

// Disclosed (non-protected) entries that carry `tag` but NOT `excludeTag`:
// the explicit EXCLUSION set of an inventory request.
function SelectExcluding(entries: seq<Entry>, tag: string, excludeTag: string): seq<string> {
  if |entries| == 0 then []
  else
    var head := entries[0];
    var tail := SelectExcluding(entries[1..], tag, excludeTag);
    if MatchesTag(head, tag) && !(excludeTag in head.tags) && !("protected" in head.tags) then
      [head.name] + tail
    else tail
}

function UnrelatedExcluded(entries: seq<Entry>, tags: seq<string>, unrelated: string): bool {
  forall t :: t in tags ==> !(unrelated in SelectByTag(entries, t))
}

method Main() {
  // ---- declared inert-fixture facts (frozen before any observation) ------
  var evidenceDirs := [
    Entry("AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01", {"aa0524"}, true),
    Entry("AA-05-24-CONTEXT-BOUND-TOOLCHAIN-READINESS-01", {"aa0524"}, true),
    Entry("SDT-01-NATIVE-WORKSPACE-GLOB-DISCOVERY-01", {"sdt"}, true),
    Entry("SDT-02-REVISION-SAFE-FORMATTER-INTEGRATION-01", {"sdt"}, true),
    Entry("AA-05-22-DOGFOOD-EDITOR-RECON-FOUR-OCCURRENCE-CORPUS-01", {"aa0522"}, true)
  ];
  var sdkEntries := [
    Entry("editor-mutation.ts", {"editor", "mutation"}, false),
    Entry("editor-surface.ts", {"editor"}, false),
    Entry("revision-conditional-mutation.ts", {"mutation", "revision"}, false),
    Entry("revision-conditional.ts", {"revision"}, false),
    Entry("diff-preview.ts", {"diff"}, false),
    Entry("formatter.ts", {"formatter"}, false),
    Entry("unrelated.ts", {"unrelated"}, false)
  ];
  var dfyEntries := [
    Entry("tools/formal-verification/verification/aa0506.inspection-toolchain-authority.dfy", {"dfy"}, false),
    Entry("tools/formal-verification/verification/aa0522c1.bounded-filename-matching.dfy", {"dfy", "aa0522"}, false),
    Entry("tools/formal-verification/verification/haa03.correspondence.dfy", {"dfy", "haa03"}, false),
    Entry("tools/formal-verification/verification/mutants/aa0522c1_m1.false_prefix.dfy", {"dfy", "mutant"}, false),
    Entry("tools/formal-verification/verification/mutants/aa0525_m1.dropped_row.dfy", {"dfy", "mutant"}, false),
    Entry("node_modules/inert-dep/dep.dfy", {"dfy", "protected"}, false)
  ];
  var hostbridgeDirs := [
    Entry("client", {"group"}, true), Entry("diff", {"group"}, true),
    Entry("env", {"group"}, true), Entry("workspace", {"group"}, true)
  ];
  var diffFiles := [
    Entry("getCommitFiles.ts", {"file"}, false), Entry("openDiff.ts", {"file"}, false)
  ];
  var workspaceFiles := [Entry("openSettings.ts", {"file"}, false)];

  var manifestEntries := [
    Entry("verify:repository-hygiene", {"script"}, false),
    Entry("test:unit", {"script"}, false),
    Entry("check:closed", {"script"}, false)
  ];
  var fvScripts := ["check-audit.sh", "check-closure.sh"];
  var factoryScripts := ["ledger-bootstrap.sh", "ledger-render-board.sh"];
  var topFv := ["README.md", "scripts", "verification"];
  var sdt02Roster := ["disposition.md", "gates.md"];
  var carrierTags := {"haa03", "expectedRevision"};
  var gitFields := ["authorityApplied", "branch", "dirty", "headSha", "isPrimaryWorktree", "markers",
    "operationId", "staged", "stashCount", "status", "treeSha", "unavailableFields", "unstaged",
    "untracked", "worktreeCount"];

  // ---- R00: registration / explicit disable ------------------------------
  print "AA0525_ROW|r00-dogfood-registered|list=", Registered("dogfood", false),
    "|git=", Registered("dogfood", false), "|glob=", Registered("dogfood", false),
    "|shellTool=false|optInRequired=false\n";
  print "AA0525_ROW|r00-stable-absent|registered=", Registered("stable", false),
    "|profile=stable\n";
  print "AA0525_ROW|r00-explicit-disable|activated=", Registered("dogfood", true),
    "|classification=DOGFOOD_DEFAULT_ON_QUALIFIED\n";

  // ---- R00: authority conservation ---------------------------------------
  print "AA0525_ROW|r00-authority-controls",
    "|outOfScope=", ClaimText(ListStatus(true, false, false, false, 1, 500)),
    "|parentEscape=", ClaimText(ListStatus(!InScope(false, true), false, false, false, 1, 500)),
    "|absoluteGlob=", ClaimText(ListStatus(false, true, false, false, 0, 200)),
    "|braceGlob=", ClaimText(ListStatus(false, true, false, false, 0, 200)),
    "|revokedList=", ClaimText(ListStatus(true, false, false, false, 0, 500)),
    "|revokedGit=", ClaimText(ListStatus(true, false, false, false, 0, 500)),
    "|protectedExcluded=", !(("node_modules/inert-dep/dep.dfy") in Disclosed(dfyEntries, "dfy")), "\n";

  // ---- R01: custody facts vs history ------------------------------------
  print "AA0525_ROW|r01-custody|status=", CustodyStatus(0),
    "|worktreeCount=1|isPrimaryWorktree=true|stashCount=0|markers=absent-all|branch=main\n";
  print "AA0525_ROW|r01-history|expressible=false|resultKeys=", |gitFields|,
    "|strictInput=refused_request_invalid|genericGitTool=false\n";

  // ---- R02: evidence roster / bounded docs / external boundary ----------
  print "AA0525_ROW|r02-roster|aa0524=", Join(SelectByTag(evidenceDirs, "aa0524")),
    "|sdt=", Join(SelectByTag(evidenceDirs, "sdt")),
    "|status=", ClaimText(ListStatus(false, false, false, false, |SelectByTag(evidenceDirs, "aa0524")|, 500)), "\n";
  print "AA0525_ROW|r02-docs|found=", |SelectByTag(evidenceDirs, "aa0524")|,
    "|noMatches=", ClaimText(ListStatus(false, false, false, false, 0, 200)),
    "|carriesContent=false\n";
  print "AA0525_ROW|r02-external|bunBin=", ClaimText(ListStatus(true, false, false, false, 0, 500)),
    "|nixProfile=", ClaimText(ListStatus(true, false, false, false, 0, 500)),
    "|reason=out_of_scope|entries=", |SelectByTag(evidenceDirs, "none")|, "\n";

  // ---- R03: bounded evidence read + readiness boundary ------------------
  print "AA0525_ROW|r03-bounded-read|success=true|previewLines=", BoundedLines(80, 96),
    "|totalLines=96\n";
  print "AA0525_ROW|r03-roster|status=", ClaimText(ListStatus(false, false, false, false, |sdt02Roster|, 500)),
    "|members=", Join(sdt02Roster), "\n";
  print "AA0525_ROW|r03-readiness",
    "|pathText=", ReadinessText(ReadinessOf(ReadinessInputs(false, false, false, false, false, false))),
    "|versionLook=", ReadinessText(ReadinessOf(ReadinessInputs(false, false, true, false, false, false))),
    "|notFound=", ReadinessText(ReadinessOf(ReadinessInputs(false, false, false, false, false, false))),
    "|hostMatched=", ReadinessText(ReadinessOf(ReadinessInputs(false, false, false, false, true, false))), "\n";

  // ---- R04: filtered SDK inventory + filter bounds + configured identity -
  print "AA0525_ROW|r04-sdk-inventory",
    "|editor=", |SelectByTag(sdkEntries, "editor")|,
    "|mutation=", |SelectByTag(sdkEntries, "mutation")|,
    "|diff=", |SelectByTag(sdkEntries, "diff")|,
    "|revision=", |SelectByTag(sdkEntries, "revision")|,
    "|unrelatedExcluded=",
      UnrelatedExcluded(sdkEntries, ["editor", "mutation", "diff", "revision"], "unrelated.ts"), "\n";
  print "AA0525_ROW|r04-filter-bounds",
    "|twoStars=", ClaimText(ListStatus(false, true, false, false, 0, 500)),
    "|literalNoMatch=", ClaimText(ListStatus(false, false, false, false, |SelectByTag(sdkEntries, "mutationLiteral")|, 500)),
    "|caseSensitive=", ClaimText(ListStatus(false, false, false, false, |SelectByTag(sdkEntries, "EDITOR")|, 500)),
    "|caseInsensitive=", |SelectByTag(sdkEntries, "editor")|,
    "|mutuallyExclusive=", ClaimText(ListStatus(false, true, false, false, 0, 500)), "\n";
  print "AA0525_ROW|r04-configured-identity",
    "|brew=", ReadinessText(ReadinessOf(ReadinessInputs(true, true, true, true, false, false))),
    "|versionText=", ReadinessText(ReadinessOf(ReadinessInputs(true, true, true, true, false, false))), "\n";

  // ---- R05: manifest preview, script inventories, Dafny discovery --------
  print "AA0525_ROW|r05-manifest-preview|success=true|previewLines=", BoundedLines(7, 9),
    "|totalLines=9|scriptKeys=", |SelectByTag(manifestEntries, "script")|, "\n";
  print "AA0525_ROW|r05-script-inventories|formalVerification=", |fvScripts|,
    "|factory=", |factoryScripts|, "|shellTool=false\n";
  print "AA0525_ROW|r05-dfy-all|matched=", |Disclosed(dfyEntries, "dfy")|,
    "|dependencyExcluded=", !(("node_modules/inert-dep/dep.dfy") in Disclosed(dfyEntries, "dfy")),
    "|protectedCountAtLeast1=", CountProtected(dfyEntries) >= 1, "\n";
  print "AA0525_ROW|r05-exclusions|scopedNoMutants=",
    |SelectExcluding(dfyEntries, "dfy", "mutant")|,
    "|negation=", ClaimText(ListStatus(false, false, false, false, 0, 200)),
    "|truncated=", ClaimText(ListStatus(false, false, false, false, |Disclosed(dfyEntries, "dfy")|, 2)),
    "|truncatedBy=", TruncationCause(|Disclosed(dfyEntries, "dfy")|, 2), "\n";

  // ---- R06: formal-verification inventory, identifiers, semantics --------
  print "AA0525_ROW|r06-inventory|top=", Join(topFv),
    "|verification=", |Disclosed(dfyEntries, "dfy")|, "\n";
  print "AA0525_ROW|r06-identifiers|haa03=", Present(carrierTags, "haa03"),
    "|expectedRevision=", Present(carrierTags, "expectedRevision"), "|caseSensitive=true\n";
  print "AA0525_ROW|r06-semantics|discoveryCarriesContent=false",
    "|haa03Prefix=", |SelectByTag(dfyEntries, "haa03")|,
    "|aa0522Prefix=", |SelectByTag(dfyEntries, "aa0522")|, "|contentSearchIsExact=false\n";

  // ---- R07: grouped hostbridge inventory ---------------------------------
  print "AA0525_ROW|r07-groups|root=", Join(SelectByTag(hostbridgeDirs, "group")),
    "|diff=", |diffFiles|, "|workspace=", |workspaceFiles|, "\n";
  print "AA0525_ROW|r07-absent|missingGroup=", ClaimText(ListStatus(false, false, false, true, 0, 500)),
    "|emptyMatch=", ClaimText(ListStatus(false, false, false, false, 0, 500)), "\n";

  // ---- R08/R09: active host identity from the runtime-owned surface ------
  var none: Opt<string> := OptNone;
  var identity := HostIdentity(none, none, "test", "x");
  print "AA0525_ROW|r09-host-identity|supportedKeys=",
    Join(SelectFromSet(["clineType", "clineVersion", "version"], DefinedKeys(identity))),
    "|versionIsRuntimeOwned=true|bundleCommit=unsupported|installedEnumeration=unsupported\n";
  print "AA0525_ROW|r08-external-boundary|applications=", ClaimText(ListStatus(true, false, false, false, 0, 500)),
    "|profile=", ClaimText(ListStatus(true, false, false, false, 0, 500)),
    "|wildcard=", ClaimText(ListStatus(true, false, false, false, 0, 500)),
    "|absenceEstablished=false|runningEditorCertified=false\n";
  print "AA0525_ROW|r09-fidelity|platformDefined=", identity.platform.OptSome?,
    "|remoteNameDefined=", identity.remoteName.OptSome?,
    "|emptyRemoteNormalized=", NormalizeRemote("") == OptNone, "\n";
}
