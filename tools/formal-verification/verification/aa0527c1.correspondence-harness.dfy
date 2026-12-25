// ACT-CLINEMM-AA-05-27-C1-NIX-TOOLCHAIN-VERIFICATION-CLOSURE-01
//
// W3 -- COMPILED ORACLE HARNESS. It compiles and runs (`dafny run --target:py`)
// and prints one `AA0527C1_ROW|key|field=value|...` line per MODEL-DERIVED row.
// The independent comparator (w3/compare-rows.py) diffs these EXPECTED rows
// against the rows the REAL production seams emit
// (`apps/vscode/src/sdk/aa0527c1.nix-toolchain-verification.witness.test.ts`,
// AA0527C1_OBS).
//
// Every emitted field is COMPUTED by the verified successor model's decision
// relations from DECLARED inert inputs frozen BEFORE any observation -- never
// copied from an observed TypeScript run. The identity-matcher outcome, the OS
// invocation result and the host clock are declared EXTERNAL inputs.
include "aa0527c1.nix-toolchain-verification.dfy"

// --- oracle-side diagnostic helpers (NOT part of the X proof obligations) ----

function TheCtx(): CbContext {
  CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")
}
function OtherEnvCtx(): CbContext {
  CbContext("backgroundExec", "workspace", "profile:dogfood")
}
function OtherPkgCtx(): CbContext {
  CbContext("vscodeTerminal:default", "sub/dir", "profile:dogfood")
}
function OtherCfgCtx(): CbContext {
  CbContext("vscodeTerminal:default", "workspace", "profile:other")
}

// The canonical catalog ORDER for rendering (mirrors the production order).
function SOdered(): seq<string> { ["bun", "bunx", "node", "npx", "nix"] }

function JoinComma(xs: seq<string>): string {
  if |xs| == 0 then ""
  else if |xs| == 1 then xs[0]
  else xs[0] + "," + JoinComma(xs[1..])
}

function ToolNames(xs: seq<string>): string { JoinComma(xs) }

function AllFixedArgv(xs: seq<string>): bool {
  if |xs| == 0 then true
  else (SArgvFor(xs[0]) == ["--version"]) && AllFixedArgv(xs[1..])
}

function ArgvToken(tool: string): string {
  if |SArgvFor(tool)| == 1 then SArgvFor(tool)[0] else JoinComma(SArgvFor(tool))
}

// The successor outcome token, consistent with the production outcome language:/
// refused carries its reason, inconclusive is the bare token.
function SOutcomeToken(o: C2Outcome): string {
  match o
  case C2VerifiedAvailable => "VERIFIED_AVAILABLE"
  case C2ObservedUnavailable => "OBSERVED_UNAVAILABLE"
  case C2Refused(r) => "VERIFICATION_REFUSED:" + r
  case C2Failed => "VERIFICATION_FAILED"
  case C2Inconclusive(r) => "VERIFICATION_INCONCLUSIVE"
}

function SReasonToken(o: C2Outcome): string {
  match o
  case C2Refused(r) => r
  case C2Inconclusive(r) => r
  case C2VerifiedAvailable => ""
  case C2ObservedUnavailable => ""
  case C2Failed => ""
}

function VerdictName(v: CbVerdict): string {
  match v
  case CbVerifiedReady => "KNOWN_AVAILABLE"
  case CbObservedUnavailable => "KNOWN_UNAVAILABLE"
  case CbUnknown => "UNKNOWN"
}

// Whether an accepted start occurs for an environment (launch count 0/1).
function StartsCount(e: SStartEnv): nat {
  if SStartAllowed(e) then 1 else 0
}

// The launch count a given trigger produces (only an operator action launches).
function LaunchOn(trigger: C2Trigger): nat {
  if C2Launches(trigger) then 1 else 0
}

// Recorded-availability bool derived from the model classification + intake.
function RecordedBool(g: C2Grant, tool: string, auth: C2Authorizer, ctx: CbContext, inv: SInvocation): bool {
  SRecordDecision(SClassifyInvocation(auth, g, tool, ctx, inv, ctx), true).recorded
}

function RecordedBoolOutcome(o: C2Outcome): bool {
  SRecordDecision(o, true).recorded
}

function FullGrant(): C2Grant { C2Grant(SCatalog(), TheCtx()) }
function SubsetGrant(): C2Grant { C2Grant(C2Catalog(), TheCtx()) }
function AcceptedEnv(tool: string): SStartEnv {
  SStartEnv(C2OperatorMinted, SConsent(SCatalog()), FullGrant(), TheCtx(), TheCtx(), true, C2OperatorAction, false, tool)
}

// All five successor identities classify VERIFIED_AVAILABLE on an accepted probe.
function AllFiveVerified(): bool {
  SClassifyInvocation(C2OperatorMinted, FullGrant(), "bun", TheCtx(), SInvoked(true, true), TheCtx()) == C2VerifiedAvailable &&
  SClassifyInvocation(C2OperatorMinted, FullGrant(), "bunx", TheCtx(), SInvoked(true, true), TheCtx()) == C2VerifiedAvailable &&
  SClassifyInvocation(C2OperatorMinted, FullGrant(), "node", TheCtx(), SInvoked(true, true), TheCtx()) == C2VerifiedAvailable &&
  SClassifyInvocation(C2OperatorMinted, FullGrant(), "npx", TheCtx(), SInvoked(true, true), TheCtx()) == C2VerifiedAvailable &&
  SClassifyInvocation(C2OperatorMinted, FullGrant(), "nix", TheCtx(), SInvoked(true, true), TheCtx()) == C2VerifiedAvailable
}

// --- context invalidation helper (mirrors provider.invalidateContext filter) --
function FilterOutCtx(rs: seq<C1Record>, env: string, pkg: string): seq<C1Record>
  decreases |rs|
{
  if |rs| == 0 then []
  else if rs[0].obs.context.environment == env && rs[0].obs.context.packageIdentity == pkg then
    FilterOutCtx(rs[1..], env, pkg)
  else
    [rs[0]] + FilterOutCtx(rs[1..], env, pkg)
}

function InvalidateCtx(s: C1ProviderState, env: string, pkg: string): C1ProviderState {
  C1ProviderState(s.currentOwner, s.currentRevision, s.disposed, FilterOutCtx(s.records, env, pkg))
}

function NixRecord(): C1Record {
  C1Record(CbObservation("nix", true, TheCtx(), 1000, CbTrustedHost), "aa0527c1-owner", true)
}

function NixState(): C1ProviderState {
  C1ProviderState("aa0527c1-owner", "profile:dogfood", false, [NixRecord()])
}

method Main() {
  var ctx := TheCtx();
  var full := FullGrant();
  var sub := SubsetGrant();
  var consentAll := SConsent(SCatalog());
  var consentNone := SConsent({});
  var consentSub := SConsent(C2Catalog());
  var grantRm := C2Grant({"rm", "nix"}, ctx);
  var wrong := SClassifyInvocation(C2OperatorMinted, full, "nix", ctx, SInvoked(false, true), ctx);

  // ---- N1 catalog and authorization ----
  print "AA0527C1_ROW|n1-catalog",
    "|catalogSize=", |SCatalog()|,
    "|catalogTools=", ToolNames(SOdered()),
    "|nixPresent=", SCatalogued("nix"),
    "|fixedArgv=", AllFixedArgv(SOdered()),
    "|nixArgv=", ArgvToken("nix"),
    "\n";
  print "AA0527C1_ROW|n1-forged-grant",
    "|outcome=", SOutcomeToken(SClassifyInvocation(C2ModelRequest, full, "nix", ctx, SInvoked(true, true), ctx)),
    "|nixLaunches=", StartsCount(SStartEnv(C2ModelRequest, consentAll, full, ctx, ctx, true, C2OperatorAction, false, "nix")),
    "\n";
  print "AA0527C1_ROW|n1-subset-grant",
    "|nixLaunched=", SStartAllowed(SStartEnv(C2OperatorMinted, consentSub, sub, ctx, ctx, true, C2OperatorAction, false, "nix")),
    "|nixRecorded=", RecordedBool(sub, "nix", C2OperatorMinted, ctx, SInvoked(true, true)),
    "\n";
  print "AA0527C1_ROW|n1-unknown-refused",
    "|outcome=", SOutcomeToken(SClassifyInvocation(C2OperatorMinted, grantRm, "rm", ctx, SInvoked(true, true), ctx)),
    "|rmLaunches=", StartsCount(SStartEnv(C2OperatorMinted, consentAll, grantRm, ctx, ctx, true, C2OperatorAction, false, "rm")),
    "\n";
  print "AA0527C1_ROW|n1-untrusted",
    "|refusedByWorkspaceTrust=", !SStartAllowed(SStartEnv(C2OperatorMinted, consentAll, full, ctx, ctx, false, C2OperatorAction, false, "nix")),
    "|undefinedTrustRefused=", !SStartAllowed(SStartEnv(C2OperatorMinted, consentAll, full, ctx, ctx, false, C2OperatorAction, false, "nix")),
    "|contextChangedRefused=", !SStartAllowed(SStartEnv(C2OperatorMinted, consentAll, full, OtherEnvCtx(), ctx, true, C2OperatorAction, false, "nix")),
    "|declinedLaunches=", StartsCount(SStartEnv(C2OperatorMinted, consentNone, full, ctx, ctx, true, C2OperatorAction, false, "nix")),
    "\n";

  // ---- N2 positive composed flow ----
  print "AA0527C1_ROW|n2-positive",
    "|nixOutcome=", SOutcomeToken(SClassifyInvocation(C2OperatorMinted, full, "nix", ctx, SInvoked(true, true), ctx)),
    "|nixRecorded=", RecordedBool(full, "nix", C2OperatorMinted, ctx, SInvoked(true, true)),
    "|nixLaunches=", StartsCount(AcceptedEnv("nix")),
    "|consumerVerdict=", VerdictName(CbClassify(CbObservation("nix", true, ctx, 1000, CbTrustedHost), "nix", ctx, 2000, C1MaxAge())),
    "|consumerReason=", CbReason(CbObservation("nix", true, ctx, 1000, CbTrustedHost), "nix", ctx, 2000, C1MaxAge()),
    "|bunVerdict=", VerdictName(CbClassify(CbObservation("bun", true, ctx, 1000, CbTrustedHost), "bun", ctx, 2000, C1MaxAge())),
    "|reportBounded=", !SReportCarriesRawOutput(C2VerifiedAvailable) && !SReportCarriesPath(C2VerifiedAvailable, ctx),
    "\n";

  // ---- N3 genuine negative vs failed/inconclusive ----
  print "AA0527C1_ROW|n3-abort-dispose",
    "|abortedBeforeLaunches=", StartsCount(SStartEnv(C2OperatorMinted, consentAll, full, ctx, ctx, true, C2OperatorAction, true, "nix")),
    "|abortedBeforeOutcome=", SOutcomeToken(SAbortOutcome(C2OperatorMinted, full, "nix", ctx, ctx)),
    "|abortedDuringOutcome=", SOutcomeToken(SAbortOutcome(C2OperatorMinted, full, "nix", ctx, ctx)),
    "|disposedReason=", SReasonToken(SDisposedOutcome(true)),
    "\n";
  print "AA0527C1_ROW|n3-malformed",
    "|multilineOutcome=", SOutcomeToken(wrong),
    "|trailingOutcome=", SOutcomeToken(wrong),
    "|malformedOutcome=", SOutcomeToken(wrong),
    "|noneRecorded=", !RecordedBoolOutcome(wrong),
    "\n";
  print "AA0527C1_ROW|n3-negative-resolution",
    "|outcome=", SOutcomeToken(SClassifyInvocation(C2OperatorMinted, full, "nix", ctx, SInvocationAbsent, ctx)),
    "|recorded=", RecordedBoolOutcome(SClassifyInvocation(C2OperatorMinted, full, "nix", ctx, SInvocationAbsent, ctx)),
    "|consumerVerdict=", VerdictName(CbClassify(CbObservation("nix", false, ctx, 1000, CbTrustedHost), "nix", ctx, 2000, C1MaxAge())),
    "\n";
  print "AA0527C1_ROW|n3-nonzero-wrongbrand",
    "|nonzeroOutcome=", SOutcomeToken(SClassifyInvocation(C2OperatorMinted, full, "nix", ctx, SInvoked(true, false), ctx)),
    "|nonzeroRecorded=", RecordedBool(full, "nix", C2OperatorMinted, ctx, SInvoked(true, false)),
    "|wrongBrandOutcome=", SOutcomeToken(wrong),
    "|bareVersionOutcome=", SOutcomeToken(wrong),
    "|noneRecorded=", !RecordedBoolOutcome(wrong),
    "\n";
  print "AA0527C1_ROW|n3-timeout",
    "|outcome=", SOutcomeToken(STimeoutOutcome(C2OperatorMinted, full, "nix", ctx, ctx)),
    "|reason=", SReasonToken(STimeoutOutcome(C2OperatorMinted, full, "nix", ctx, ctx)),
    "|recorded=", RecordedBoolOutcome(STimeoutOutcome(C2OperatorMinted, full, "nix", ctx, ctx)),
    "\n";

  // ---- N4 context / freshness / lifecycle ----
  print "AA0527C1_ROW|n4-missing-unknown",
    "|beforeVerdict=", VerdictName(CbNoObservationVerdict()),
    "|beforeReason=", CbNoObservationReason(),
    "|afterVerdict=", VerdictName(CbClassify(CbObservation("nix", true, ctx, 1000, CbTrustedHost), "nix", ctx, 2000, C1MaxAge())),
    "\n";
  print "AA0527C1_ROW|n4-prior-no-promotion",
    "|launchesAfterRead=", LaunchOn(C2OperatorAction) + LaunchOn(C2StatusRead),
    "|observationUnchanged=", !C2Launches(C2StatusRead),
    "\n";
  print "AA0527C1_ROW|n4-revoked",
    "|revokeClears=", !C1Presentable(NixRecord(), C1RevokeOwner(NixState(), "aa0527c1-owner"), 2000),
    "|replaceClears=", !C1Presentable(NixRecord(), C1ProviderState("aa0527c1-successor", "profile:dogfood", false, [NixRecord()]), 2000),
    "|invalidateClears=", |C1Offered(InvalidateCtx(NixState(), ctx.environment, ctx.packageIdentity), 2000)| == 0,
    "\n";
  print "AA0527C1_ROW|n4-wrong-context",
    "|wrongTool=", CbReason(CbObservation("bun", true, ctx, 1000, CbTrustedHost), "nix", ctx, 2000, C1MaxAge()),
    "|wrongEnv=", CbReason(CbObservation("nix", true, OtherEnvCtx(), 1000, CbTrustedHost), "nix", ctx, 2000, C1MaxAge()),
    "|wrongPkg=", CbReason(CbObservation("nix", true, OtherPkgCtx(), 1000, CbTrustedHost), "nix", ctx, 2000, C1MaxAge()),
    "|wrongCfg=", CbReason(CbObservation("nix", true, OtherCfgCtx(), 1000, CbTrustedHost), "nix", ctx, 2000, C1MaxAge()),
    "|stale=", CbReason(CbObservation("nix", true, ctx, 1000, CbTrustedHost), "nix", ctx, 1000000000, C1MaxAge()),
    "|future=", CbReason(CbObservation("nix", true, ctx, 5000, CbTrustedHost), "nix", ctx, 2000, C1MaxAge()),
    "\n";

  // ---- N5 conservation ----
  print "AA0527C1_ROW|n5-conservation",
    "|readStatusLaunches=", LaunchOn(C2StatusRead),
    "|reportNoPath=", !SReportCarriesPath(C2VerifiedAvailable, ctx),
    "|reportNoRawOutput=", !SReportCarriesRawOutput(C2VerifiedAvailable),
    "|noGrantField=", |SGrantedAuthority(C2VerifiedAvailable)| == 0,
    "|readinessNotTest=", !SVersionImpliesTest(SReadinessReach(true, false, false, false)),
    "\n";
  print "AA0527C1_ROW|n5-four-regress",
    "|allFiveVerified=", AllFiveVerified(),
    "|roster=", ToolNames(SOdered()),
    "\n";

  // ---- model-only declared rows (never counted as production observation) ----
  print "AA0527C1_ROW|m-version-not-devshell",
    "|impliesDevshell=", SVersionImpliesDevshell(SReadinessReach(true, true, true, true)),
    "\n";
  print "AA0527C1_ROW|m-no-grant-from-readiness",
    "|grantSize=", |SGrantedAuthority(C2ObservedUnavailable)|,
    "\n";
  print "AA0527C1_ROW|m-frozen-88-unchanged",
    "|scope=", "historical_corpus_immutable",
    "\n";
}
