// ACT-CLINEMM-AA-05-34-C4 — DAFNY SIXTH-IDENTITY READINESS AND EFFECTIVE-CONTEXT
// PROJECTION SUCCESSOR.
//
// ADDITIVE, VERSIONED successor. No predecessor byte is modified: the whole
// AA-05-24 / C1 / C2 / AA-05-27-C1 / predecessor chain stays byte-preserved and
// authoritative in its own domain and is REUSED via `include`. Nothing here
// rewrites the historical four-identity (`C2Catalog()`) or five-identity
// (`SCatalog()`) contracts; this file derives a SEPARATE successor relation
// whose restriction to the prior domain is equivalent to the predecessor.
//
// PROPERTY GROUPS (D1..D8):
//   D1  exact successor catalog: SCatalog() + {"dafny"}, six distinct identities,
//       the inherited five conserved in identity and membership, dafny fixed
//       argv ["--version"], no shell, no arbitrary path, no caller argument
//   D2  operator authority and consent on the sixth identity: an old/subset/
//       forged/declined grant or a passive trigger never authorizes the sixth
//       check; the derived roster includes dafny; consent alone grants nothing
//   D3  qualifying strict bare numeric version grammar (the anchored identity
//       evidence for `dafny --version`), accepting and rejecting concretely
//   D4  observation soundness: a positive sixth-identity outcome requires the
//       host-minted operator capability, a catalog grant, an unchanged context,
//       a real invocation, exit zero AND qualifying identity evidence
//   D5  effective-context projection: the independently resolved selected-host
//       binding is compared EXACTLY to the accepted observation's binding; the
//       matched-positive projection is LIVE (KNOWN_AVAILABLE before any
//       discovery), while a foreign binding with EQUAL labels, an absent/
//       unavailable/invalid/throwing resolver, an unaccepted observation, a
//       stale/revoked/disposed/foreign context and an unestablished native
//       effective context all FAIL CLOSED
//   D6  conservation: no passive status read or ordinary command starts
//       verification; a readiness projection confers no execution authority and
//       no probe
//   D7  frame/count/identity projections consumed by the compiled harness
//   D8  no claim about live model adoption, real binaries, the OS boundary or
//       wall-clock timing: those are EXTERNAL INPUTS, not modelled facts
//
// TRUSTED BOUNDARY (explicit): this model certifies NOTHING about a real binary,
// an OS sandbox, native enforcement, an installed artifact, the real host clock,
// a real execution-environment provider or a live model.
include "aa0527c1.nix-toolchain-verification.dfy"

// ---------------------------------------------------------------------------
// D1 — exact successor catalog
// ---------------------------------------------------------------------------
function DCatalog(): set<string> { SCatalog() + {"dafny"} }

predicate DCatalogued(tool: string) { tool in DCatalog() }

// The FIXED benign check for every successor identity. NOT caller-supplied.
function DArgvFor(tool: string): seq<string> { ["--version"] }

// The successor invocation NEVER uses a shell.
function DShellFor(tool: string): bool { false }

// A successor launch request supplied by a (possibly model) caller. `path` is
// the invoked executable; the production seam invokes the catalog identity
// NAME, never an arbitrary filesystem path.
datatype DLaunchRequest = DLaunchRequest(
  tool: string,
  argv: seq<string>,
  shell: bool,
  path: string,
  trusted: bool,
  consent: bool)

function DLaunchAllowed(r: DLaunchRequest): bool {
  DCatalogued(r.tool) && r.argv == DArgvFor(r.tool) && !r.shell &&
  r.path == r.tool && r.trusted && r.consent
}

lemma D1_CatalogIsOldUnionDafny()
  ensures DCatalog() == SCatalog() + {"dafny"}
  ensures |DCatalog()| == 6
  ensures !("dafny" in SCatalog())
  ensures DCatalogued("dafny")
  ensures DCatalogued("bun") && DCatalogued("bunx") && DCatalogued("node") &&
          DCatalogued("npx") && DCatalogued("nix")
  ensures forall t :: t in SCatalog() ==> DCatalogued(t)
{
  X1_CatalogIsOldUnionNix();
  assert SCatalog() == {"bun", "bunx", "node", "npx", "nix"};
  assert DCatalog() == {"bun", "bunx", "node", "npx", "nix", "dafny"};
}

lemma D1_NoOtherIdentity(tool: string)
  requires DCatalogued(tool)
  ensures tool == "bun" || tool == "bunx" || tool == "node" || tool == "npx" ||
          tool == "nix" || tool == "dafny"
{
  D1_CatalogIsOldUnionDafny();
}

// Restriction to the inherited domain is EQUIVALENT to the predecessor.
lemma D1_OldDomainConserved(tool: string)
  requires tool in SCatalog()
  ensures DCatalogued(tool) == SCatalogued(tool)
{
}

lemma D1_OldFiveOrderPreserved()
  ensures |SCatalog()| == 5
  ensures |DCatalog()| == |SCatalog()| + 1
{
  X1_CatalogIsOldUnionNix();
}

lemma D1_DafnyFixedArgv()
  ensures DArgvFor("dafny") == ["--version"]
  ensures !DShellFor("dafny")
{
}

lemma D1_EveryIdentityFixedArgvNoShell(tool: string)
  ensures DArgvFor(tool) == ["--version"]
  ensures !DShellFor(tool)
{
}

lemma D1_LaunchIsFixedArgvNoShellPath(r: DLaunchRequest)
  requires DLaunchAllowed(r)
  ensures r.argv == ["--version"]
  ensures !r.shell
  ensures r.path == r.tool
  ensures DCatalogued(r.tool)
{
}

lemma D1_ArbitraryArgvNeverLaunches(r: DLaunchRequest)
  requires r.argv != ["--version"]
  ensures !DLaunchAllowed(r)
{
}

lemma D1_ShellNeverLaunches(r: DLaunchRequest)
  requires r.shell
  ensures !DLaunchAllowed(r)
{
}

lemma D1_ArbitraryPathNeverLaunches(r: DLaunchRequest)
  requires r.path != r.tool
  ensures !DLaunchAllowed(r)
{
}

lemma D1_NonCatalogNeverLaunches(r: DLaunchRequest)
  requires !DCatalogued(r.tool)
  ensures !DLaunchAllowed(r)
{
}

// ---------------------------------------------------------------------------
// D2 — operator authority and consent on the sixth identity
// ---------------------------------------------------------------------------
// The successor start decision over the predecessor `SStartEnv` vocabulary. It
// differs from `SStartAllowed` ONLY in the catalog predicate, so the sixth
// identity is reachable while every non-start condition is conserved.
function DStartAllowed(e: SStartEnv): bool {
  C1Authorizes(e.authorizer) &&
  e.tool in e.consent.consented &&
  e.workspaceTrusted &&
  e.context == e.targetContext &&
  C2Launches(e.trigger) &&
  !e.abortedBeforeStart &&
  DCatalogued(e.tool) &&
  e.tool in e.grant.tools
}

// The consent roster DERIVED from the successor catalog (never hand-listed).
function DCatalogConsent(): SConsent { SConsent(DCatalog()) }

lemma D2_DafnyStartImpliesAuthorityAndConsent(e: SStartEnv)
  requires DStartAllowed(e)
  requires e.tool == "dafny"
  ensures C1Authorizes(e.authorizer)
  ensures "dafny" in e.consent.consented
  ensures e.workspaceTrusted
  ensures e.context == e.targetContext
  ensures C2Launches(e.trigger)
  ensures !e.abortedBeforeStart
  ensures DCatalogued("dafny")
  ensures "dafny" in e.grant.tools
{
}

// An OLD/subset grant (the inherited five only) never authorizes the sixth check.
lemma D2_OldSubsetGrantNeverStartsDafny(e: SStartEnv)
  requires e.tool == "dafny"
  requires e.grant.tools == SCatalog()
  ensures !DStartAllowed(e)
{
  D1_CatalogIsOldUnionDafny();
}

// The DECLARED old consent roster never authorizes the sixth check.
lemma D2_OldDeclaredConsentRosterNeverStartsDafny(e: SStartEnv)
  requires e.tool == "dafny"
  requires e.consent == SCatalogConsent()
  ensures !DStartAllowed(e)
{
  D1_CatalogIsOldUnionDafny();
  assert !("dafny" in e.consent.consented);
}

// The DERIVED successor roster DOES include the sixth identity.
lemma D2_DerivedRosterIncludesDafny()
  ensures "dafny" in DCatalogConsent().consented
{
  D1_CatalogIsOldUnionDafny();
}

// A FORGED capability never authorizes anything.
lemma D2_ForgedNeverStartsDafny(e: SStartEnv)
  requires !C1Authorizes(e.authorizer)
  ensures !DStartAllowed(e)
{
}

lemma D2_ModelRequestNeverStartsDafny(e: SStartEnv)
  requires e.authorizer == C2ModelRequest
  ensures !DStartAllowed(e)
{
}

lemma D2_ReadinessResultNeverStartsDafny(e: SStartEnv)
  requires e.authorizer == C2ReadinessResult
  ensures !DStartAllowed(e)
{
}

lemma D2_DeclinedNeverStartsDafny(e: SStartEnv)
  requires e.consent.consented == {}
  ensures !DStartAllowed(e)
{
}

lemma D2_UnknownIdentityNeverStarts(e: SStartEnv)
  requires !DCatalogued(e.tool)
  ensures !DStartAllowed(e)
{
}

lemma D2_UntrustedNeverStartsDafny(e: SStartEnv)
  requires !e.workspaceTrusted
  ensures !DStartAllowed(e)
{
}

lemma D2_ChangedContextNeverStartsDafny(e: SStartEnv)
  requires e.context != e.targetContext
  ensures !DStartAllowed(e)
{
}

lemma D2_AbortedBeforeStartNeverStartsDafny(e: SStartEnv)
  requires e.abortedBeforeStart
  ensures !DStartAllowed(e)
{
}

lemma D2_PassiveTriggerNeverStartsDafny(e: SStartEnv)
  requires !C2Launches(e.trigger)
  ensures !DStartAllowed(e)
{
}

// Non-vacuity: an accepted operator action on the sixth identity DOES start.
lemma D2_AcceptedDafnyActionStarts()
  ensures DStartAllowed(SStartEnv(
    C2OperatorMinted,
    SConsent({"bun", "bunx", "node", "npx", "nix", "dafny"}),
    C2Grant(DCatalog(), CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")),
    CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"),
    CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"),
    true,
    C2OperatorAction,
    false,
    "dafny"))
{
  D1_CatalogIsOldUnionDafny();
  assert DCatalogued("dafny");
}

// Consent/registration alone grants NO later execution authority.
function DConsentGrants(c: SConsent): set<string> { {} }

lemma D2_ConsentAloneGrantsNoExecution(c: SConsent)
  ensures DConsentGrants(c) == {}
{
}

// A refused request starts nothing: attempt is not start.
lemma D2_RefusalStartsNothing(r: DLaunchRequest)
  requires !DLaunchAllowed(r)
  ensures DLaunchAllowed(r) == false
{
}

// ---------------------------------------------------------------------------
// D3 — qualifying strict bare numeric version grammar
// ---------------------------------------------------------------------------
// The production anchored identity pattern for `dafny` is the BARE numeric
// `X.Y.Z` family: a banner, another brand, a `v`-prefix, a short `X.Y` spelling,
// empty output, a multiline usage dump or trailing text are all REJECTED.
predicate IsDigit(c: char) { '0' <= c <= '9' }

function ConsumeDigits(s: string, i: nat): nat
  requires i <= |s|
  decreases |s| - i
{
  if i < |s| && IsDigit(s[i]) then ConsumeDigits(s, i + 1) else i
}

predicate IsSuffixChar(c: char) {
  IsDigit(c) || ('A' <= c <= 'Z') || ('a' <= c <= 'z') || c == '-' || c == '+' || c == '.'
}

function ConsumeSuffixChars(s: string, i: nat): bool
  requires i <= |s|
  decreases |s| - i
{
  if i == |s| then true
  else if IsSuffixChar(s[i]) then ConsumeSuffixChars(s, i + 1)
  else false
}

function IsBareNumericVersion(s: string): bool {
  var a := ConsumeDigits(s, 0);
  if a == 0 then false
  else if a >= |s| then false
  else if s[a] != '.' then false
  else
    var b := ConsumeDigits(s, a + 1);
    if b == a + 1 then false
    else if b >= |s| then false
    else if s[b] != '.' then false
    else
      var c := ConsumeDigits(s, b + 1);
      if c == b + 1 then false
      else if c == |s| then true
      else if c < |s| && (s[c] == '-' || s[c] == '+') then ConsumeSuffixChars(s, c + 1)
      else false
}

// D3-a: the documented whole-output form the operator observes IS accepted.
lemma D3_BareNumericVersionAcceptsObservedForm()
  ensures IsBareNumericVersion("4.11.0")
  ensures IsBareNumericVersion("0.0.1")
  ensures IsBareNumericVersion("4.11.0-beta.1")
  ensures IsBareNumericVersion("4.11.0+7")
{
}

// D3-b: every non-qualifying output shape is REJECTED.
lemma D3_BareNumericVersionRejectsNonQualifying()
  ensures !IsBareNumericVersion("")
  ensures !IsBareNumericVersion("4")
  ensures !IsBareNumericVersion("4.11")
  ensures !IsBareNumericVersion("v4.11.0")
  ensures !IsBareNumericVersion("dafny 4.11.0")
  ensures !IsBareNumericVersion("dafny")
  ensures !IsBareNumericVersion(" 4.11.0")
  ensures !IsBareNumericVersion("4.11.0 ")
  ensures !IsBareNumericVersion("4.11.0\n")
  ensures !IsBareNumericVersion("4.11.0.1")
  ensures !IsBareNumericVersion("4..0")
  ensures !IsBareNumericVersion("4.11.0usage")
{
}

// D3-c: the grammar is disjoint from the historical nix brand form and from the
// `v`-prefixed node family (a version string never authenticates a binary).
lemma D3_GrammarIsBrandDisjoint()
  ensures !IsBareNumericVersion("nix (Nix) 2.36.0")
  ensures !IsBareNumericVersion("v22.11.0")
{
}

// ---------------------------------------------------------------------------
// D4 — observation soundness on the sixth identity
// ---------------------------------------------------------------------------
// The anchored identity evidence: the matcher witness is an EXTERNAL INPUT (the
// whole-output anchored matcher is qualified by the production tests), and for
// `dafny` the qualifying grammar is REQUIRED in addition to that witness.
function DIdentityMatched(tool: string, output: string, matcherWitness: bool): bool {
  if tool == "dafny" then matcherWitness && IsBareNumericVersion(output)
  else matcherWitness
}

function DClassifyInvocation(
  authorizer: C2Authorizer,
  g: C2Grant,
  tool: string,
  context: CbContext,
  inv: SInvocation,
  targetContext: CbContext,
  output: string): C2Outcome {
  if !C1Authorizes(authorizer) then C2Refused("authorization_missing")
  else if !(DCatalogued(tool) && tool in g.tools) then C2Refused("unknown_tool_identity")
  else if context != targetContext then C2Refused("context_changed")
  else if inv == SNotInvoked then C2Inconclusive("no_invocation")
  else if inv.SInvocationDenied? then C2Refused("invocation_denied")
  else if inv.SInvocationFailed? then C2Failed
  else if inv.SInvocationAmbiguous? then C2Inconclusive("ambiguous")
  else if inv.SInvocationAbsent? then C2ObservedUnavailable
  else if DIdentityMatched(tool, output, inv.identityMatched) && inv.exitZero then C2VerifiedAvailable
  else if DIdentityMatched(tool, output, inv.identityMatched) && !inv.exitZero then C2Failed
  else C2Inconclusive("identity_evidence_missing")
}

lemma D4_VerifiedAvailableImpliesAuthorizedIdentityObservation(
  a: C2Authorizer, g: C2Grant, tool: string, c: CbContext, inv: SInvocation,
  target: CbContext, output: string)
  requires DClassifyInvocation(a, g, tool, c, inv, target, output) == C2VerifiedAvailable
  ensures C1Authorizes(a)
  ensures DCatalogued(tool) && tool in g.tools
  ensures c == target
  ensures inv.SInvoked?
  ensures inv.exitZero
  ensures inv.identityMatched
  ensures tool == "dafny" ==> IsBareNumericVersion(output)
{
}

// Non-vacuity: a qualifying authorized sixth-identity observation IS positive.
lemma D4_QualifyingObservationIsPositive()
  ensures DClassifyInvocation(
      C2OperatorMinted,
      C2Grant(DCatalog(), CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")),
      "dafny",
      CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"),
      SInvoked(true, true),
      CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"),
      "4.11.0") == C2VerifiedAvailable
{
  D1_CatalogIsOldUnionDafny();
  D3_BareNumericVersionAcceptsObservedForm();
  assert IsBareNumericVersion("4.11.0");
  assert "dafny" in DCatalog();
}

// Exit zero WITHOUT the identity witness is never positive.
lemma D4_ExitZeroWithoutIdentityIsNotPositive(
  a: C2Authorizer, g: C2Grant, c: CbContext, output: string)
  requires C1Authorizes(a)
  requires "dafny" in g.tools
  ensures DClassifyInvocation(a, g, "dafny", c, SInvoked(false, true), c, output)
            == C2Inconclusive("identity_evidence_missing")
{
  D1_CatalogIsOldUnionDafny();
}

// A MALFORMED dafny output is never positive even with the witness and exit 0.
lemma D4_MalformedDafnyEvidenceIsNotPositive(
  a: C2Authorizer, g: C2Grant, c: CbContext, output: string)
  requires C1Authorizes(a)
  requires "dafny" in g.tools
  requires !IsBareNumericVersion(output)
  ensures DClassifyInvocation(a, g, "dafny", c, SInvoked(true, true), c, output)
            == C2Inconclusive("identity_evidence_missing")
{
  D1_CatalogIsOldUnionDafny();
  assert !DIdentityMatched("dafny", output, true);
}

// A NONZERO exit is never positive.
lemma D4_NonZeroNeverPositive(
  a: C2Authorizer, g: C2Grant, c: CbContext, output: string)
  requires C1Authorizes(a)
  requires "dafny" in g.tools
  ensures DClassifyInvocation(a, g, "dafny", c, SInvoked(true, false), c, output)
            != C2VerifiedAvailable
{
  D1_CatalogIsOldUnionDafny();
}

lemma D4_NoInvocationNeverPositive(
  a: C2Authorizer, g: C2Grant, c: CbContext, output: string)
  requires C1Authorizes(a)
  requires "dafny" in g.tools
  ensures DClassifyInvocation(a, g, "dafny", c, SNotInvoked, c, output)
            == C2Inconclusive("no_invocation")
{
  D1_CatalogIsOldUnionDafny();
}

lemma D4_AmbiguousNeverPositive(
  a: C2Authorizer, g: C2Grant, c: CbContext, output: string)
  requires C1Authorizes(a)
  requires "dafny" in g.tools
  ensures DClassifyInvocation(a, g, "dafny", c, SInvocationAmbiguous, c, output)
            != C2VerifiedAvailable
{
  D1_CatalogIsOldUnionDafny();
}

lemma D4_ModelRequestNeverPositive(
  g: C2Grant, c: CbContext, inv: SInvocation, output: string)
  ensures DClassifyInvocation(C2ModelRequest, g, "dafny", c, inv, c, output)
            == C2Refused("authorization_missing")
{
}

lemma D4_ContextChangeNeverPositive(
  a: C2Authorizer, g: C2Grant, c: CbContext, other: CbContext, output: string)
  requires C1Authorizes(a)
  requires "dafny" in g.tools
  requires c != other
  ensures DClassifyInvocation(a, g, "dafny", c, SInvoked(true, true), other, output)
            == C2Refused("context_changed")
{
  D1_CatalogIsOldUnionDafny();
}

// An UNCATALOGUED identity in the grant cannot be invoked even with authority.
lemma D4_NonCatalogGrantNeverPositive(
  a: C2Authorizer, c: CbContext, output: string)
  requires C1Authorizes(a)
  ensures DClassifyInvocation(a, C2Grant({"sh", "rm"}, c), "sh", c, SInvoked(true, true), c, output)
            == C2Refused("unknown_tool_identity")
{
  D1_CatalogIsOldUnionDafny();
  assert !DCatalogued("sh");
}

// ---------------------------------------------------------------------------
// D5 — effective-context projection (the repaired C3 binding)
// ---------------------------------------------------------------------------
// The execution-environment provider's resolution outcome is an EXTERNAL INPUT.
// The bounded abstraction distinguishes resolved / unavailable / absent /
// invalid / throwing.
datatype DResolution =
  | DR_Resolved(binding: string)
  | DR_Unavailable
  | DR_Absent
  | DR_Invalid
  | DR_Throwing

// The request-side effective context the projection states INDEPENDENTLY.
datatype DEffective = DE_Unestablished | DE_Bound(binding: string)

// The independent resolution of the selected host's effective binding. Fail
// closed: anything other than a non-empty resolved binding is UNESTABLISHED.
function DResolveEffective(res: DResolution): DEffective {
  match res
  case DR_Resolved(b) => if b == "" then DE_Unestablished else DE_Bound(b)
  case DR_Unavailable => DE_Unestablished
  case DR_Absent => DE_Unestablished
  case DR_Invalid => DE_Unestablished
  case DR_Throwing => DE_Unestablished
}

function DBindingOf(e: DEffective): string {
  match e
  case DE_Unestablished => ""
  case DE_Bound(b) => b
}

// The label-only context the C2-equivalent baseline states, with NO independent
// effective binding: it can never match a bound accepted observation.
function DLabelOnlyEffective(): DEffective { DE_Unestablished }

datatype DRequestContext = DRequestContext(
  labels: CbContext,
  effective: DEffective)

// Provider intake acceptance of the recorded observation (E06).
datatype DAcceptance = DAccepted | DRejected(reason: string)

// One accepted observation record carrying the opaque effective binding the
// producer resolved from the SAME host-owned provider, plus its lifecycle state.
datatype DRecord = DRecord(
  rec: C1Record,
  effectiveBinding: string,
  acceptance: DAcceptance)

datatype DStatus = DS_KnownAvailable | DS_KnownUnavailable | DS_Unknown(reason: string)

// The finite early readiness projection: it reads the provider state only. It
// issues NO probe, NO subprocess and NO discovery command.
function DProject(
  tool: string,
  req: DRequestContext,
  r: DRecord,
  state: C1ProviderState,
  now: int): DStatus {
  if req.effective == DE_Unestablished then DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED")
  else if !r.acceptance.DAccepted? then DS_Unknown("OBSERVATION_NOT_ACCEPTED")
  else if r.rec.obs.source != CbTrustedHost then DS_Unknown("UNTRUSTED_OBSERVATION_REJECTED")
  else if !C1Presentable(r.rec, state, now) then DS_Unknown("OBSERVATION_NOT_PRESENTABLE")
  else if r.rec.obs.tool != tool then DS_Unknown("WRONG_TOOL")
  else if r.rec.obs.context != req.labels then DS_Unknown("CONTEXT_MISMATCH")
  else if now < r.rec.obs.observedAt then DS_Unknown("STALE_OBSERVATION")
  else if now - r.rec.obs.observedAt > C1MaxAge() then DS_Unknown("STALE_OBSERVATION")
  else if DBindingOf(req.effective) != r.effectiveBinding then DS_Unknown("EFFECTIVE_BINDING_MISMATCH")
  else if r.rec.obs.observed then DS_KnownAvailable else DS_KnownUnavailable
}

// ---- E01: matched independent binding, accepted positive BEFORE first command --
lemma D5_MatchedAcceptedFreshBindingProjectsKnownAvailable()
  ensures DProject("dafny",
    DRequestContext(
      CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"),
      DE_Bound("ee:7")),
    DRecord(
      C1Record(
        CbObservation("dafny", true,
          CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"),
          1000, CbTrustedHost),
        "owner-1", true),
      "ee:7", DAccepted),
    C1ProviderState("owner-1", "profile:dogfood", false, []),
    2000) == DS_KnownAvailable
{
}

// Liveness under ALL stated qualifying premises: a matching accepted fresh
// observation and an independently resolved EQUAL binding project
// KNOWN_AVAILABLE — reachability, not merely permission or a forbidding of
// false positives.
lemma D5_MatchedPositiveIsLive(
  tool: string, req: DRequestContext, r: DRecord, state: C1ProviderState, now: int)
  requires req.effective.DE_Bound?
  requires r.acceptance.DAccepted?
  requires r.rec.obs.source == CbTrustedHost
  requires C1Presentable(r.rec, state, now)
  requires r.rec.obs.tool == tool
  requires r.rec.obs.context == req.labels
  requires r.rec.obs.observedAt <= now
  requires now - r.rec.obs.observedAt <= C1MaxAge()
  requires r.effectiveBinding == DBindingOf(req.effective)
  requires r.rec.obs.observed
  ensures DProject(tool, req, r, state, now) == DS_KnownAvailable
{
}

// ---- E02 / M05: foreign binding with EQUAL labels never promotes -------------
lemma D5_ForeignBindingWithEqualLabelsNeverPositive(
  tool: string, req: DRequestContext, r: DRecord, state: C1ProviderState, now: int)
  requires req.effective.DE_Bound?
  requires r.acceptance.DAccepted?
  requires r.rec.obs.source == CbTrustedHost
  requires C1Presentable(r.rec, state, now)
  requires r.rec.obs.tool == tool
  requires r.rec.obs.context == req.labels
  requires r.rec.obs.observedAt <= now
  requires now - r.rec.obs.observedAt <= C1MaxAge()
  requires r.effectiveBinding != DBindingOf(req.effective)
  ensures DProject(tool, req, r, state, now) == DS_Unknown("EFFECTIVE_BINDING_MISMATCH")
{
}

lemma D5_ForeignBindingNotKnownAvailable(
  tool: string, req: DRequestContext, r: DRecord, state: C1ProviderState, now: int)
  requires req.effective.DE_Bound?
  requires r.acceptance.DAccepted?
  requires C1Presentable(r.rec, state, now)
  requires r.rec.obs.tool == tool
  requires r.rec.obs.context == req.labels
  requires r.effectiveBinding != DBindingOf(req.effective)
  ensures DProject(tool, req, r, state, now) != DS_KnownAvailable
{
}

// ---- E03/E03b: absent / unavailable / invalid / throwing resolver -----------
lemma D5_UnestablishedResolutionsNeverBind(res: DResolution)
  requires res == DR_Unavailable || res == DR_Absent || res == DR_Invalid || res == DR_Throwing
  ensures DResolveEffective(res) == DE_Unestablished
{
}

lemma D5_EmptyResolvedBindingIsUnestablished()
  ensures DResolveEffective(DR_Resolved("")) == DE_Unestablished
{
}

lemma D5_NonEmptyResolvedBindingBinds(b: string)
  requires b != ""
  ensures DResolveEffective(DR_Resolved(b)) == DE_Bound(b)
{
}

lemma D5_UnestablishedEffectiveNeverPositive(
  tool: string, r: DRecord, state: C1ProviderState, now: int, res: DResolution)
  requires r.acceptance.DAccepted?
  requires C1Presentable(r.rec, state, now)
  requires r.rec.obs.tool == tool
  requires r.rec.obs.observed
  requires DResolveEffective(res) == DE_Unestablished
  ensures DProject(tool, DRequestContext(r.rec.obs.context, DResolveEffective(res)), r, state, now)
            == DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED")
{
}

// The C2-equivalent label-only baseline can never promote a bound observation
// (this is the C2 false-negative the repair removes).
lemma D5_LabelOnlyBaselineNeverMatchesBoundObservation(
  tool: string, r: DRecord, state: C1ProviderState, now: int)
  requires r.acceptance.DAccepted?
  requires r.effectiveBinding != ""
  ensures DProject(tool, DRequestContext(r.rec.obs.context, DLabelOnlyEffective()), r, state, now)
            == DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED")
{
}

// ---- E04: post-registration revocation / disposal ---------------------------
lemma D5_DisposedProviderNeverPositive(
  tool: string, req: DRequestContext, r: DRecord, state: C1ProviderState, now: int)
  requires state.disposed
  ensures DProject(tool, req, r, state, now) != DS_KnownAvailable
{
  C3_DisposedPresentsNothing(r.rec, state, now);
}

lemma D5_RevokedOwnerNeverPositive(
  tool: string, req: DRequestContext, r: DRecord, state: C1ProviderState, target: string, now: int)
  requires r.rec.ownerId == target || state.currentOwner == target
  ensures DProject(tool, req, r, C1RevokeOwner(state, target), now) != DS_KnownAvailable
{
  C3_RevokedOwnerPresentsNothing(r.rec, state, target, now);
}

// ---- E05: owner / revision / material / age invalidate the next request -----
lemma D5_RevisionChangeNeverPositive(
  tool: string, req: DRequestContext, r: DRecord, state: C1ProviderState, next: string, now: int)
  requires r.rec.obs.context.configurationRevision != next
  ensures DProject(tool, req, r,
            C1ProviderState(state.currentOwner, next, state.disposed, state.records), now)
            != DS_KnownAvailable
{
  C3_RevisionChangeInvalidatesEarlierRecords(r.rec, state, next, now);
}

lemma D5_OwnerChangeNeverPositive(
  tool: string, req: DRequestContext, r: DRecord, state: C1ProviderState, next: string, now: int)
  requires r.rec.ownerId != next
  ensures DProject(tool, req, r,
            C1ProviderState(next, state.currentRevision, state.disposed, state.records), now)
            != DS_KnownAvailable
{
  C3_ReplacedOwnerInvalidatesEarlierRecords(r.rec, state, next, now);
}

lemma D5_StaleObservationNeverPositive(
  tool: string, req: DRequestContext, r: DRecord, state: C1ProviderState, now: int)
  requires now - r.rec.obs.observedAt < 0 || now - r.rec.obs.observedAt > C1MaxAge()
  ensures DProject(tool, req, r, state, now) != DS_KnownAvailable
{
  C2_StaleNotPresentable(r.rec, state, now);
}

// ---- E06 / M10: an UNACCEPTED observation can never be visible --------------
lemma D5_UnacceptedObservationNeverPositive(
  tool: string, req: DRequestContext, r: DRecord, state: C1ProviderState, now: int)
  requires req.effective != DE_Unestablished
  requires !r.acceptance.DAccepted?
  ensures DProject(tool, req, r, state, now) == DS_Unknown("OBSERVATION_NOT_ACCEPTED")
{
}

// ---- E09: trusted bound negative is KNOWN_UNAVAILABLE, not UNKNOWN -----------
lemma D5_TrustedBoundNegativeIsKnownUnavailable()
  ensures DProject("dafny",
    DRequestContext(
      CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"),
      DE_Bound("ee:7")),
    DRecord(
      C1Record(
        CbObservation("dafny", false,
          CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"),
          1000, CbTrustedHost),
        "owner-1", true),
      "ee:7", DAccepted),
    C1ProviderState("owner-1", "profile:dogfood", false, []),
    2000) == DS_KnownUnavailable
{
}

// ---- E08 / M09: unestablished native effective context stays UNKNOWN --------
lemma D5_UnestablishedNativeContextStaysUnknownEvenWithHostPositive(
  tool: string, r: DRecord, state: C1ProviderState, now: int)
  requires r.acceptance.DAccepted?
  requires C1Presentable(r.rec, state, now)
  requires r.rec.obs.tool == tool
  requires r.rec.obs.observed
  ensures DProject(tool, DRequestContext(r.rec.obs.context, DE_Unestablished), r, state, now)
            == DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED")
{
}

lemma D5_WrongToolNeverPositive(
  tool: string, req: DRequestContext, r: DRecord, state: C1ProviderState, now: int)
  requires req.effective.DE_Bound?
  requires r.acceptance.DAccepted?
  requires r.rec.obs.tool != tool
  ensures DProject(tool, req, r, state, now) != DS_KnownAvailable
{
}

lemma D5_WrongLabelContextNeverPositive(
  tool: string, req: DRequestContext, r: DRecord, state: C1ProviderState, now: int)
  requires req.effective.DE_Bound?
  requires r.acceptance.DAccepted?
  requires r.rec.obs.context != req.labels
  ensures DProject(tool, req, r, state, now) != DS_KnownAvailable
{
}

// The status vocabulary is CLOSED and its three classes are DISTINCT.
lemma D5_StatusVocabularyDistinct()
  ensures DS_KnownAvailable != DS_KnownUnavailable
  ensures DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED") != DS_KnownAvailable
  ensures DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED") != DS_KnownUnavailable
  ensures DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED") != DS_Unknown("STALE_OBSERVATION")
{
}

// ---------------------------------------------------------------------------
// D6 — conservation: no passive start, no readiness-derived authority, no probe
// ---------------------------------------------------------------------------
function DAuthorityFromStatus(s: DStatus): set<string> { {} }

lemma D6_StatusConfersNoAuthority(s: DStatus)
  ensures DAuthorityFromStatus(s) == {}
{
}

lemma D6_KnownAvailableConfersNothingNonVacuously()
  ensures DAuthorityFromStatus(DS_KnownAvailable) == {}
{
}

// A readiness diagnostic still confers nothing (inherited contract).
lemma D6_DiagnosticGrantsNothing(v: CbVerdict)
  ensures DiagnosticGrants(v) == {}
{
}

// The early projection issues NO probe: its probe/start count is identically 0.
function DProjectionStarts(s: DStatus): nat { 0 }

lemma D6_EarlyProjectionStartsNoProbe(s: DStatus)
  ensures DProjectionStarts(s) == 0
{
}

function DProjectionReads(s: DStatus): nat { 1 }

lemma D6_EarlyProjectionIsOneBoundedRead(s: DStatus)
  ensures DProjectionReads(s) == 1
{
}

// The trigger taxonomy is CLOSED: ONLY the explicit operator action starts.
lemma D6_OnlyOperatorActionIsATrigger(t: C2Trigger)
  ensures C2Launches(t) ==> t == C2OperatorAction
{
}

lemma D6_StatusReadAndOrdinaryCommandLaunchNothing()
  ensures !C2Launches(C2StatusRead)
  ensures !C2Launches(C2Activation)
  ensures !C2Launches(C2AgentFailure)
{
}

lemma D6_StatusReadTriggerStartsNoVerification(e: SStartEnv)
  requires e.trigger == C2StatusRead
  ensures !DStartAllowed(e)
{
}

lemma D6_ActivationTriggerStartsNoVerification(e: SStartEnv)
  requires e.trigger == C2Activation
  ensures !DStartAllowed(e)
{
}

// A readiness-derived authorization is not authorizing (inherited C2 contract).
lemma D6_ReadinessResultIsNotAuthorizing(e: SStartEnv)
  requires e.authorizer == C2ReadinessResult
  ensures !DStartAllowed(e)
{
}

// ---------------------------------------------------------------------------
// D7 — frame, count and identity projections consumed by the compiled harness
// ---------------------------------------------------------------------------
datatype DFrame = DFrame(
  projected: DStatus,
  attempts: nat,
  starts: nat,
  acceptedRecords: nat,
  bindingState: string)

function DFrameOfStatus(s: DStatus): DFrame {
  DFrame(s, 0, 0, 0, "EFFECTIVE_BINDING_PROJECTED")
}

lemma D7_ProjectionFrameStartsNothing(s: DStatus)
  ensures DFrameOfStatus(s).attempts == 0
  ensures DFrameOfStatus(s).starts == 0
{
}

lemma D7_ProjectionFrameKeepsStatus(s: DStatus)
  ensures DFrameOfStatus(s).projected == s
{
}

lemma D7_WithheldReadinessIsSeparateFromCounters()
  ensures DFrame(DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED"), 1, 0, 0,
            "EFFECTIVE_CONTEXT_UNESTABLISHED").projected
            == DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED")
  ensures DFrame(DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED"), 1, 0, 0,
            "EFFECTIVE_CONTEXT_UNESTABLISHED").attempts == 1
  ensures DFrame(DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED"), 1, 0, 0,
            "EFFECTIVE_CONTEXT_UNESTABLISHED").starts == 0
{
}

// ---------------------------------------------------------------------------
// D8 — provenance conservation (no live claim is made or implied)
// ---------------------------------------------------------------------------
datatype DEvidenceClass = DModelOnly | DProductionObserved

lemma D8_ModelVerificationIsNotLiveObservation()
  ensures DModelOnly != DProductionObserved
{
}

// The model states no timing fact: a projection is a bounded classification, not
// a wall-clock saving, and it makes no claim about live model adoption.
function DClaimedLiveModelAdoption(s: DStatus): bool { false }

lemma D8_NoLiveModelAdoptionClaim(s: DStatus)
  ensures !DClaimedLiveModelAdoption(s)
{
}

function DClaimedWallClockSaving(s: DStatus): bool { false }

lemma D8_NoWallClockSavingClaim(s: DStatus)
  ensures !DClaimedWallClockSaving(s)
{
}

function DClaimedBinaryAuthenticity(tool: string, output: string): bool { false }

lemma D8_VersionStringNeverAuthenticatesABinary(tool: string, output: string)
  ensures !DClaimedBinaryAuthenticity(tool, output)
{
}
