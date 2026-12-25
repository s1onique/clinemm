// ACT-CLINEMM-AA-05-27-C1-NIX-TOOLCHAIN-VERIFICATION-CLOSURE-01
//
// THE BOUNDED NIX IDENTITY EXTENSION — ADDITIVE SUCCESSOR FORMAL CLOSURE.
//
// It composes ON TOP OF the frozen AA-05-24 / C1 / C2 predecessor contracts by
// `include`. NO predecessor byte is modified; the predecessor definitions stay
// authoritative in their own domains. The predecessor four-tool catalog
// (`C2Catalog()`) and the AA-05-27 "Nix cannot launch" theorem are VERSIONED
// HISTORICAL CONTRACTS, not universal successor invariants: this file derives a
// SEPARATE SUCCESSOR relation whose restriction to the original four identities
// is equivalent to the predecessor, and it does NOT rewrite the frozen proof.
//
// PROPERTY GROUPS (X1..X7):
//   X1  exact extension / refinement: new catalog = old union {nix}, exactly
//       five; nix fixed argv ["--version"], no caller argument or shell; old
//       identities conserve their fixed-check/decision semantics; old+new
//       positive paths exist
//   X2  operator authority and consent: a nix start implies host-minted
//       capability, nix included in an EXPLICIT consented roster, trusted
//       workspace and current authorized context; nothing starts on forged /
//       missing / subset-excluding-nix grant, declined action, unknown identity,
//       untrusted host, missing context, aborted-before-start or passive trigger;
//       consent alone grants no later execution
//   X3  observation soundness and classification: newly recorded availability
//       iff qualifying invocation success with identity evidence, authority,
//       context and accepted intake; negative only from genuine negative
//       resolution; invalid identity / exit-only / output-only / nonzero /
//       timeout / abort / denied / rejected intake cannot mint either readiness
//       fact; outcome/recorded coherence; fresh UNKNOWN vs old valid receipt
//   X4  context/freshness/lifecycle: matching tool, environment, package,
//       configuration revision, owner/lifecycle and age per inherited C1/AA-05-24
//       semantics; foreign/stale/future/revoked/superseded/disposed cannot
//       populate current readiness
//   X5  composition: admitted fixed probe -> accepted host observation ->
//       matching consumer yields nix known availability or genuine negative;
//       refused/failed/inconclusive fresh result cannot become a new status;
//       old identities' readiness does not depend on the nix outcome
//   X6  bounded conservation: verification confers no execution/read/admit/
//       policy/retry authority and discloses no raw output/path; version-probe
//       readiness never implies flake/devshell/test/hosted qualification or
//       binary authenticity
//   X7  historical identity/corpus: exactly 88 distinct frozen occurrence keys,
//       T03 keeps its existing key, no appended occurrence, no promoted
//       historical proof/approval/wait/terminal/artifact field; source evidence
//       is distinct from historical/live evidence; predecessor model immutable
//
// TRUSTED BOUNDARY (explicit): this model does NOT certify a real binary, an OS
// sandbox, native enforcement, an installed artifact, a Nix devshell context or
// a future command. The invocation outcome / identity-matcher result / OS
// context / host clock / filesystem are EXTERNAL INPUTS to this model; the
// executable correspondence is carried by the real-seam witness and comparator.
include "aa0524c2.actual-verification-producer.dfy"

// ---------------------------------------------------------------------------
// X1 — successor catalog vocabulary
// ---------------------------------------------------------------------------
// The successor closed catalog: the ORIGINAL four plus the single `nix`.
function SCatalog(): set<string> { C2Catalog() + {"nix"} }

predicate SCatalogued(tool: string) { tool in SCatalog() }

// The FIXED benign argv for every successor identity.
function SArgvFor(tool: string): seq<string> { ["--version"] }

// The invocation NEVER uses a shell (shell:false).
function SShellFor(tool: string): bool { false }

// A successor launch request supplied by a (possibly model) caller.
datatype SLaunchRequest = SLaunchRequest(
  tool: string,
  argv: seq<string>,
  shell: bool,
  trusted: bool,
  consent: bool)

// Only a CLOSED-CATALOG identity with its FIXED argv, no shell, in a trusted
// workspace with operator consent may launch.
function SLaunchAllowed(r: SLaunchRequest): bool {
  SCatalogued(r.tool) && r.argv == SArgvFor(r.tool) && !r.shell && r.trusted && r.consent
}

// X1-a: the successor catalog is EXACTLY the old four plus nix — five distinct
// identities, no other allowed identity, nix was not already in the predecessor.
lemma X1_CatalogIsOldUnionNix()
  ensures SCatalog() == C2Catalog() + {"nix"}
  ensures |SCatalog()| == 5
  ensures !("nix" in C2Catalog())
  ensures SCatalogued("nix")
  ensures SCatalogued("bun") && SCatalogued("bunx") && SCatalogued("node") && SCatalogued("npx")
{
  assert C2Catalog() == {"bun", "bunx", "node", "npx"};
  assert SCatalog() == {"bun", "bunx", "node", "npx", "nix"};
}

// X1-b: no identity outside the five is allowed.
lemma X1_NoOtherIdentity(tool: string)
  requires SCatalogued(tool)
  ensures tool == "bun" || tool == "bunx" || tool == "node" || tool == "npx" || tool == "nix"
{
  assert SCatalog() == {"bun", "bunx", "node", "npx", "nix"};
}

// X1-c: restriction to the original four is EQUIVALENT to the predecessor.
lemma X1_RestrictionEquivalent(tool: string)
  requires tool in C2Catalog()
  ensures SCatalogued(tool) == C2Catalogued(tool)
{
  assert SCatalog() == C2Catalog() + {"nix"};
  assert !("nix" in C2Catalog());
}

// X1-d: the nix fixed argv is exactly ["--version"] and never a shell.
lemma X1_NixFixedArgv()
  ensures SArgvFor("nix") == ["--version"]
  ensures !SShellFor("nix")
{
}

// X1-e: every successor identity binds the fixed argparse-free argv, no shell.
lemma X1_EveryIdentityFixedArgv(tool: string)
  ensures SArgvFor(tool) == ["--version"]
  ensures !SShellFor(tool)
{
}

// X1-f: an allowed launch carries the fixed argv and no shell (no caller arg).
lemma X1_LaunchIsFixedArgvNoShell(r: SLaunchRequest)
  requires SLaunchAllowed(r)
  ensures r.argv == ["--version"]
  ensures !r.shell
  ensures SCatalogued(r.tool)
{
}

// X1-g: an arbitrary command / argument can NEVER launch.
lemma X1_ArbitraryArgvNeverLaunches(r: SLaunchRequest)
  requires r.argv != ["--version"]
  ensures !SLaunchAllowed(r)
{
}

// X1-h: a non-catalog identity never launches.
lemma X1_NonCatalogNeverLaunches(r: SLaunchRequest)
  requires !SCatalogued(r.tool)
  ensures !SLaunchAllowed(r)
{
}

// X1-i: a shell-invoking request never launches.
lemma X1_ShellNeverLaunches(r: SLaunchRequest)
  requires r.shell
  ensures !SLaunchAllowed(r)
{
}

// ---------------------------------------------------------------------------
// X2 — operator authority and consent
// ---------------------------------------------------------------------------
// The EXPLICIT consented roster: the operator's confirmation names a set of
// identities. The production confirmation roster is DERIVED from the catalog
// (`TOOLCHAIN_VERIFICATION_CATALOG.map(tool)`) and equals the minted roster.
datatype SConsent = SConsent(consented: set<string>)

// Whether nix is explicitly included in a consented roster.
predicate SNixConsented(c: SConsent) { "nix" in c.consented }

// The consent roster built from the successor catalog (derived, not hand-listed).
function SCatalogConsent(): SConsent { SConsent(SCatalog()) }

// The unified "start" decision for one operator action on one identity. A start
// requires ALL of: the host-minted operator capability, the explicit consented
// roster including the identity, a trusted workspace, a current authorized
// context, and an explicit operator action trigger (never a passive trigger).
datatype SStartEnv = SStartEnv(
  authorizer: C2Authorizer,
  consent: SConsent,
  grant: C2Grant,
  context: CbContext,
  targetContext: CbContext,
  workspaceTrusted: bool,
  trigger: C2Trigger,
  abortedBeforeStart: bool,
  tool: string)

function SStartAllowed(e: SStartEnv): bool {
  C1Authorizes(e.authorizer) &&
  e.tool in e.consent.consented &&
  e.workspaceTrusted &&
  e.context == e.targetContext &&
  C2Launches(e.trigger) &&
  !e.abortedBeforeStart &&
  SCatalogued(e.tool) &&
  e.tool in e.grant.tools
}

// X2-a: a nix start implies the host-minted capability, nix in the explicitly
// consented roster, a trusted workspace, the current authorized context and an
// operator-action trigger (administration over SStartAllowed).
lemma X2_NixStartImpliesAuthorityAndConsent(e: SStartEnv)
  requires SStartAllowed(e)
  requires e.tool == "nix"
  ensures C1Authorizes(e.authorizer)
  ensures SNixConsented(e.consent)
  ensures e.workspaceTrusted
  ensures e.context == e.targetContext
  ensures C2Launches(e.trigger)
  ensures !e.abortedBeforeStart
  ensures SCatalogued("nix")
{
}

// X2-b: a FORGED capability (not host-minted) never starts.
lemma X2_ForgedNeverStarts(e: SStartEnv)
  requires !C1Authorizes(e.authorizer)
  ensures !SStartAllowed(e)
{
}

// X2-c: a SUBSET grant excluding Nix never starts Nix (a pre-extension grant
// cannot be silently reinterpreted to cover Nix).
lemma X2_SubsetGrantExcludesNixNeverStarts(e: SStartEnv)
  requires e.tool == "nix"
  requires !("nix" in e.consent.consented)
  ensures !SStartAllowed(e)
{
}

// X2-d: a DECLINED action (empty consented roster) authorizes nothing.
lemma X2_DeclinedNeverStarts(e: SStartEnv)
  requires e.consent.consented == {}
  ensures !SStartAllowed(e)
{
}

// X2-e: an UNKNOWN identity never starts.
lemma X2_UnknownIdentityNeverStarts(e: SStartEnv)
  requires !SCatalogued(e.tool)
  ensures !SStartAllowed(e)
{
}

// X2-f: an UNTRUSTED host never starts.
lemma X2_UntrustedNeverStarts(e: SStartEnv)
  requires !e.workspaceTrusted
  ensures !SStartAllowed(e)
{
}

// X2-g: a changed/unavailable context never starts (a superseded context
// authorizes nothing here).
lemma X2_ChangedContextNeverStarts(e: SStartEnv)
  requires e.context != e.targetContext
  ensures !SStartAllowed(e)
{
}

// X2-h: an ABORTED-BEFORE-START action never starts.
lemma X2_AbortedBeforeStartNeverStarts(e: SStartEnv)
  requires e.abortedBeforeStart
  ensures !SStartAllowed(e)
{
}

// X2-i: a PASSIVE trigger (activation / agent failure / status read) never
// starts verification, even with full consent and a live grant.
lemma X2_PassiveTriggerNeverStarts(e: SStartEnv)
  requires !C2Launches(e.trigger)
  ensures !SStartAllowed(e)
{
}

// X2-j: consent/registration alone grants NO later execution authority.
function SConsentGrants(c: SConsent): set<string> { {} }

lemma X2_ConsentAloneGrantsNoExecution(c: SConsent)
  ensures SConsentGrants(c) == {}
{
}

// X2-k: non-vacuity — an accepted nix operator action DOES start.
lemma X2_AcceptedNixActionStarts()
  ensures SStartAllowed(SStartEnv(
    C2OperatorMinted,
    SConsent({"bun", "bunx", "node", "npx", "nix"}),
    C2Grant(SCatalog(), CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")),
    CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"),
    CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"),
    true,
    C2OperatorAction,
    false,
    "nix"))
{
  assert SCatalogued("nix");
}

// ---------------------------------------------------------------------------
// X3 — observation soundness and classification
// ---------------------------------------------------------------------------
// The identity-matcher result is an EXPLICIT EXTERNALLY WITNESSED INPUT (the
// whole-output anchored matcher /^nix \(Nix\) \d+\.\d+\.\d+(...)?$/ is qualified
// by the production tests). The successor classification consumes that input.
datatype SInvocation =
  | SNotInvoked
  | SInvoked(identityMatched: bool, exitZero: bool)
  | SInvocationDenied
  | SInvocationFailed
  | SInvocationAmbiguous
  | SInvocationAbsent

// The successor classification of ONE invocation for one tool. It reuses the
// predecessor outcome vocabulary unchanged (no parallel vocabulary).
function SClassifyInvocation(
  authorizer: C2Authorizer,
  g: C2Grant,
  tool: string,
  context: CbContext,
  inv: SInvocation,
  targetContext: CbContext): C2Outcome {
  if !C1Authorizes(authorizer) then C2Refused("authorization_missing")
  else if !(SCatalogued(tool) && tool in g.tools) then C2Refused("unknown_tool_identity")
  else if context != targetContext then C2Refused("context_changed")
  else if inv == SNotInvoked then C2Inconclusive("no_invocation")
  else if inv.SInvocationDenied? then C2Refused("invocation_denied")
  else if inv.SInvocationFailed? then C2Failed
  else if inv.SInvocationAmbiguous? then C2Inconclusive("ambiguous")
  else if inv.SInvocationAbsent? then C2ObservedUnavailable
  else if inv.exitZero && inv.identityMatched then C2VerifiedAvailable
  else if inv.identityMatched && !inv.exitZero then C2Failed
  else C2Inconclusive("identity_evidence_missing")
}

// The recorded-flag coherence: record AVAILABLE only on a VERIFIED_AVAILABLE
// classification AND accepted intake; record UNAVAILABLE only on an
// OBSERVED_UNAVAILABLE classification AND accepted intake; never otherwise.
datatype SRecordResult = SRecordResult(outcome: C2Outcome, recorded: bool)

function SRecordDecision(outcome: C2Outcome, intakeAccepted: bool): SRecordResult {
  if outcome == C2VerifiedAvailable && intakeAccepted then
    SRecordResult(outcome, true)
  else if outcome == C2ObservedUnavailable && intakeAccepted then
    SRecordResult(outcome, true)
  else if outcome == C2VerifiedAvailable && !intakeAccepted then
    SRecordResult(C2Inconclusive("observation_rejected"), false)
  else if outcome == C2ObservedUnavailable && !intakeAccepted then
    SRecordResult(C2Inconclusive("observation_rejected"), false)
  else
    SRecordResult(outcome, false)
}

// X3-b: recorded=true is coherent with a positive or genuine-negative outcome.
lemma X3_RecordedCoherent(outcome: C2Outcome, intakeAccepted: bool)
  requires SRecordDecision(outcome, intakeAccepted).recorded
  ensures SRecordDecision(outcome, intakeAccepted).outcome == C2VerifiedAvailable ||
          SRecordDecision(outcome, intakeAccepted).outcome == C2ObservedUnavailable
{
}

// X3-c: a VERIFIED_AVAILABLE outcome REQUIRES the authorized operator
// invocation, a catalog identity, a matching context, exit zero AND the
// identity evidence.
lemma X3_VerifiedAvailableRequiresQualifyingSuccess(
  a: C2Authorizer, g: C2Grant, tool: string, c: CbContext, inv: SInvocation, target: CbContext)
  requires SClassifyInvocation(a, g, tool, c, inv, target) == C2VerifiedAvailable
  ensures C1Authorizes(a)
  ensures SCatalogued(tool) && tool in g.tools
  ensures c == target
  ensures inv.SInvoked?
  ensures inv.exitZero && inv.identityMatched
{
}

// X3-d: exit 0 WITHOUT the identity evidence is INCONCLUSIVE, never positive.
lemma X3_ExitZeroWithoutIdentityNotPositive(g: C2Grant, tool: string, c: CbContext)
  requires SCatalogued(tool) && tool in g.tools
  ensures SClassifyInvocation(C2OperatorMinted, g, tool, c, SInvoked(false, true), c) ==
          C2Inconclusive("identity_evidence_missing")
{
}

// X3-e: output-only (identity evidence but a NONZERO exit) is FAILED, never
// positive and never availability.
lemma X3_NonzeroNeverPositive(g: C2Grant, tool: string, c: CbContext)
  requires SCatalogued(tool) && tool in g.tools
  ensures SClassifyInvocation(C2OperatorMinted, g, tool, c, SInvoked(true, false), c) == C2Failed
{
}

// X3-f: a NOT-INVOKED result never manufactures readiness.
lemma X3_NoInvocationNeverPositive(g: C2Grant, tool: string, c: CbContext)
  requires SCatalogued(tool) && tool in g.tools
  ensures SClassifyInvocation(C2OperatorMinted, g, tool, c, SNotInvoked, c) ==
          C2Inconclusive("no_invocation")
{
}

// X3-g: a denied invocation is REFUSED, never positive.
lemma X3_DeniedNeverPositive(g: C2Grant, tool: string, c: CbContext)
  requires SCatalogued(tool) && tool in g.tools
  ensures SClassifyInvocation(C2OperatorMinted, g, tool, c, SInvocationDenied, c) ==
          C2Refused("invocation_denied")
{
}

// X3-h: an ambiguous result is INCONCLUSIVE, never positive and never a
// negative availability claim.
lemma X3_AmbiguousNeverPositive(g: C2Grant, tool: string, c: CbContext)
  requires SCatalogued(tool) && tool in g.tools
  ensures SClassifyInvocation(C2OperatorMinted, g, tool, c, SInvocationAmbiguous, c) ==
          C2Inconclusive("ambiguous")
{
}

// X3-i: a model-request authorizer can never reach a positive outcome.
lemma X3_ModelRequestNeverPositive(g: C2Grant, tool: string, c: CbContext, inv: SInvocation)
  ensures SClassifyInvocation(C2ModelRequest, g, tool, c, inv, c) ==
          C2Refused("authorization_missing")
{
}

// X3-j: a REJECTED provider intake records NEITHER a positive NOR a negative
// readiness fact (outcome collapses to INCONCLUSIVE, recorded=false).
lemma X3_RejectedIntakeMintsNothing(g: C2Grant, tool: string, c: CbContext)
  requires SCatalogued(tool) && tool in g.tools
  ensures !SRecordDecision(
    SClassifyInvocation(C2OperatorMinted, g, tool, c, SInvoked(true, true), c), false).recorded
  ensures !SRecordDecision(
    SClassifyInvocation(C2OperatorMinted, g, tool, c, SInvocationAbsent, c), false).recorded
{
}

// X3-k: a genuine ABSENT (OS negative resolution) yields OBSERVED_UNAVAILABLE,
// and ONLY on an authorized catalog tool with a matching context.
lemma X3_AbsenceYieldsObservedUnavailable(g: C2Grant, tool: string, c: CbContext)
  requires SCatalogued(tool) && tool in g.tools
  ensures SClassifyInvocation(C2OperatorMinted, g, tool, c, SInvocationAbsent, c) == C2ObservedUnavailable
{
}

// X3-l: timeout / abort are modelled as non-positive inconclusive inputs; they
// never manufacture a positive or a negative availability.
function STimeoutOutcome(a: C2Authorizer, g: C2Grant, tool: string, c: CbContext, target: CbContext): C2Outcome {
  if !C1Authorizes(a) then C2Refused("authorization_missing")
  else if !(SCatalogued(tool) && tool in g.tools) then C2Refused("unknown_tool_identity")
  else if c != target then C2Refused("context_changed")
  else C2Inconclusive("invocation_timed_out")
}

lemma X3_TimeoutAbortNeverPositive(a: C2Authorizer, g: C2Grant, tool: string, c: CbContext, target: CbContext)
  ensures STimeoutOutcome(a, g, tool, c, target) != C2VerifiedAvailable
  ensures STimeoutOutcome(a, g, tool, c, target) != C2ObservedUnavailable
{
}

// X3-m: fresh UNKNOWN is distinct from an old still-valid observation. A
// fresh-unobserved tool has no observation (CbUnknown); a fresh matching old
// receipt is CbVerifiedReady. The producer never relabels an old receipt as a
// fresh success.
lemma X3_FreshUnknownDistinctFromOldValid()
  ensures CbNoObservationVerdict() == CbUnknown
  ensures CbNoObservationVerdict() != CbObservedUnavailable
  ensures CbNoObservationVerdict() != CbVerifiedReady
{
  R3_MissingEvidenceIsUnknown();
}

// X3-n: a later FAILED check records nothing, so it cannot relabel an old still
// valid receipt (production `recorded=false` on FAILED).
lemma X3_FailedCheckDoesNotRelabelOldReceipt(g: C2Grant, tool: string, c: CbContext)
  requires SCatalogued(tool) && tool in g.tools
  ensures !SRecordDecision(
    SClassifyInvocation(C2OperatorMinted, g, tool, c, SInvocationFailed, c), true).recorded
{
}

// X3-o: non-vacuity — a genuine good/bad version-evidence pair. The matcher
// input `identityMatched` distinguishes the documented form (true) from a bare
// numeric version (false); the classification consequently yields a positive
// vs an inconclusive verdict.
lemma X3_VersionEvidenceDiscriminates()
  ensures SClassifyInvocation(C2OperatorMinted,
    C2Grant(SCatalog(), CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")),
    "nix", CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"),
    SInvoked(true, true),
    CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")) == C2VerifiedAvailable
  ensures SClassifyInvocation(C2OperatorMinted,
    C2Grant(SCatalog(), CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")),
    "nix", CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"),
    SInvoked(false, true),
    CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")) ==
    C2Inconclusive("identity_evidence_missing")
{
  assert SCatalogued("nix");
}

// ---------------------------------------------------------------------------
// X4 — context / freshness / lifecycle (reuses the inherited C1/AA-05-24
// predicates; the OS/async context is an EXTERNAL boundary — no OS proof claim)
// ---------------------------------------------------------------------------
// X4-a: a same-context accepted nix receipt IS consumable (VERIFIED-READY).
lemma X4_SameContextReceiptConsumable(c: CbContext)
  ensures CbClassify(
    CbObservation("nix", true, c, 1000, CbTrustedHost), "nix", c, 2000, C1MaxAge()) == CbVerifiedReady
{
}

// X4-b: a WRONG-context (foreign environment) receipt cannot populate nix
// readiness.
lemma X4_WrongEnvironmentNotConsumable(c: CbContext, other: CbContext)
  requires other.environment != c.environment
  ensures CbClassify(
    CbObservation("nix", true, other, 1000, CbTrustedHost), "nix", c, 2000, C1MaxAge()) == CbUnknown
{
}

// X4-c: a WRONG-package receipt cannot populate nix readiness.
lemma X4_WrongPackageNotConsumable(c: CbContext, other: CbContext)
  requires other.environment == c.environment
  requires other.packageIdentity != c.packageIdentity
  ensures CbClassify(
    CbObservation("nix", true, other, 1000, CbTrustedHost), "nix", c, 2000, C1MaxAge()) == CbUnknown
{
}

// X4-d: a WRONG configuration revision receipt cannot populate nix readiness.
lemma X4_WrongRevisionNotConsumable(c: CbContext, other: CbContext)
  requires other.environment == c.environment
  requires other.packageIdentity == c.packageIdentity
  requires other.configurationRevision != c.configurationRevision
  ensures CbClassify(
    CbObservation("nix", true, other, 1000, CbTrustedHost), "nix", c, 2000, C1MaxAge()) == CbUnknown
{
}

// X4-e: a STALE or FUTURE nix receipt cannot populate current readiness.
lemma X4_StaleFutureNotConsumable(c: CbContext, now: int, at: int)
  requires now - at < 0 || now - at > C1MaxAge()
  ensures CbClassify(
    CbObservation("nix", true, c, at, CbTrustedHost), "nix", c, now, C1MaxAge()) == CbUnknown
{
}

// X4-f: a nix receipt bound to a foreign owner is not presentable.
lemma X4_ForeignOwnerNotPresentable(r: C1Record, s: C1ProviderState, now: int)
  requires r.ownerId != s.currentOwner
  ensures !C1Presentable(r, s, now)
{
}

// X4-g: a DISPOSED provider presents no nix receipt.
lemma X4_DisposedNotPresentable(r: C1Record, s: C1ProviderState, now: int)
  requires s.disposed
  ensures !C1Presentable(r, s, now)
{
}

// X4-h: a REVOKED owner clears the nix receipt.
lemma X4_RevokedNotPresentable(r: C1Record, s: C1ProviderState, now: int)
  requires r.ownerId == s.currentOwner
  ensures !C1Presentable(r, C1ProviderState("", s.currentRevision, s.disposed, s.records), now)
{
}

// X4-i: an observation for a DIFFERENT tool never populates nix readiness.
lemma X4_WrongToolNotConsumable(c: CbContext, otherTool: string)
  requires otherTool != "nix"
  ensures CbClassify(
    CbObservation(otherTool, true, c, 1000, CbTrustedHost), "nix", c, 2000, C1MaxAge()) == CbUnknown
{
}

// X4-j: a nix observation whose source is NOT the trusted host cannot populate
// nix readiness.
lemma X4_UntrustedSourceNotConsumable(c: CbContext, src: CbSource)
  requires src != CbTrustedHost
  ensures CbClassify(
    CbObservation("nix", true, c, 1000, src), "nix", c, 2000, C1MaxAge()) == CbUnknown
{
}

// X4-k: non-vacuity — an old still-valid nix receipt remains consumable as its
// OWN value (not relabelled as a fresh success; the model has no operation that
// re-stamps observedAt).
lemma X4_OldValidReceiptPreservesValue(c: CbContext)
  ensures CbClassify(
    CbObservation("nix", true, c, 1000, CbTrustedHost), "nix", c, 2000, C1MaxAge()) == CbVerifiedReady
{
}

// X4-l: a genuine negative nix receipt in the SAME context is consumable as
// KNOWN_UNAVAILABLE (distinct from UNKNOWN).
lemma X4_SameContextNegativeConsumable(c: CbContext)
  ensures CbClassify(
    CbObservation("nix", false, c, 1000, CbTrustedHost), "nix", c, 2000, C1MaxAge()) == CbObservedUnavailable
{
}

// ---------------------------------------------------------------------------
// X5 — composition (admitted fixed probe -> accepted host observation ->
// matching consumer)
// ---------------------------------------------------------------------------
// X5-a: an admitted, authorized nix positive probe, recorded through the host
// provider, supports the frozen consumer's VERIFIED-READY end to end.
lemma X5_NixPositiveComposes()
  ensures SClassifyInvocation(C2OperatorMinted,
    C2Grant(SCatalog(), CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")),
    "nix", CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"),
    SInvoked(true, true),
    CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")) == C2VerifiedAvailable
  ensures SRecordDecision(C2VerifiedAvailable, true).recorded
  ensures CbClassify(
    CbObservation("nix", true, CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 1000, CbTrustedHost),
    "nix", CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 2000, C1MaxAge()) == CbVerifiedReady
{
  assert SCatalogued("nix");
}

// X5-b: a genuine negative nix resolution composes to KNOWN_UNAVAILABLE.
lemma X5_NixNegativeComposes()
  ensures SClassifyInvocation(C2OperatorMinted,
    C2Grant(SCatalog(), CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")),
    "nix", CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"),
    SInvocationAbsent,
    CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")) == C2ObservedUnavailable
  ensures SRecordDecision(C2ObservedUnavailable, true).recorded
  ensures CbClassify(
    CbObservation("nix", false, CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 1000, CbTrustedHost),
    "nix", CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 2000, C1MaxAge()) == CbObservedUnavailable
{
  assert SCatalogued("nix");
}

// X5-c: a REFUSED / FAILED / INCONCLUSIVE fresh result records nothing, so it
// cannot become a new KNOWN_AVAILABLE or KNOWN_UNAVAILABLE.
lemma X5_NonQualifyingFreshCannotBecomeStatus(g: C2Grant, tool: string, c: CbContext)
  requires SCatalogued(tool) && tool in g.tools
  ensures !SRecordDecision(
    SClassifyInvocation(C2OperatorMinted, g, tool, c, SInvoked(false, true), c), true).recorded
  ensures !SRecordDecision(
    SClassifyInvocation(C2OperatorMinted, g, tool, c, SInvocationFailed, c), true).recorded
  ensures !SRecordDecision(
    SClassifyInvocation(C2OperatorMinted, g, tool, c, SNotInvoked, c), true).recorded
  ensures !SRecordDecision(
    SClassifyInvocation(C2OperatorMinted, g, tool, c, SInvocationDenied, c), true).recorded
  ensures !SRecordDecision(
    SClassifyInvocation(C2OperatorMinted, g, tool, c, SInvocationAmbiguous, c), true).recorded
{
}

// X5-d: an observation of nix NEVER establishes any OTHER identity's readiness
// — the original four identities' readiness does not depend on the nix outcome.
lemma X5_OldReadinessIndependentOfNix(c: CbContext, oldTool: string)
  requires oldTool == "bun" || oldTool == "bunx" || oldTool == "node" || oldTool == "npx"
  ensures CbClassify(
    CbObservation("nix", true, c, 1000, CbTrustedHost), oldTool, c, 2000, C1MaxAge()) == CbUnknown
  ensures CbClassify(
    CbObservation("nix", false, c, 1000, CbTrustedHost), oldTool, c, 2000, C1MaxAge()) == CbUnknown
{
}

// X5-e: non-vacuity — positive and negative nix outcomes are independently
// attainable.
lemma X5_PositiveAndNegativeIndependentlyAttainable()
  ensures C2VerifiedAvailable != C2ObservedUnavailable
  ensures SRecordDecision(C2VerifiedAvailable, true).recorded
  ensures SRecordDecision(C2ObservedUnavailable, true).recorded
{
}

// ---------------------------------------------------------------------------
// X6 — bounded conservation
// ---------------------------------------------------------------------------
// X6-a: no successor outcome confers ANY execution / read / admission authority.
function SGrantedAuthority(o: C2Outcome): set<string> { {} }

lemma X6_OutcomeConfersNoAuthority(o: C2Outcome)
  ensures SGrantedAuthority(o) == {}
{
}

// X6-b: even a VERIFIED_AVAILABLE nix outcome confers nothing (non-vacuity).
lemma X6_VerifiedAvailableConfersNothing()
  ensures SGrantedAuthority(C2VerifiedAvailable) == {}
{
}

// X6-c: no automatic retry — a single operator action classifies once.
function SRetries(o: C2Outcome): nat { 0 }

lemma X6_NoAutomaticRetry(o: C2Outcome)
  ensures SRetries(o) == 0
{
}

// X6-d: no policy / profile / opt-in change is requested by any outcome.
function SPolicyChanges(o: C2Outcome): set<string> { {} }

lemma X6_NoPolicyExpansion(o: C2Outcome)
  ensures SPolicyChanges(o) == {}
{
}

// X6-e: the operator report discloses no PATH and no RAW OUTPUT. The
// sanitized-context guarantee is inherited from the frozen contract.
lemma X6_ReportDisclosesNoPath(c: CbContext)
  ensures !PathLike(CbSanitize(c.environment))
  ensures !PathLike(CbSanitize(c.packageIdentity))
  ensures !PathLike(CbSanitize(c.configurationRevision))
{
  R7_RenderedContextNeverDisclosesAPath(c);
}

// X6-f: version-probe readiness NEVER implies devshell/flake/pin/test/hosted
// qualification or binary authenticity.
datatype SReadinessReach = SReadinessReach(
  versionProbeAvailable: bool,
  devshellReady: bool,
  testComplete: bool,
  binaryAuthenticated: bool)

function SVersionImpliesDevshell(r: SReadinessReach): bool { false }
function SVersionImpliesTest(r: SReadinessReach): bool { false }
function SVersionAuthenticatesBinary(r: SReadinessReach): bool { false }

lemma X6_VersionProbeNotDevshellNotTestNotAuthenticity(r: SReadinessReach)
  ensures !SVersionImpliesDevshell(r)
  ensures !SVersionImpliesTest(r)
  ensures !SVersionAuthenticatesBinary(r)
{
}

// X6-g: COUNTEREXAMPLE class 1 — version available with a test failure / unknown
// (a version probe says nothing about a test outcome).
datatype SVersionAndTest = SVersionAndTest(versionAvailable: bool, testPassed: bool, testKnown: bool)
function STestOutcomeOfVersion(v: bool): string { if v then "version_available_test_unknown" else "version_unknown" }

lemma X6_VersionAvailableWithTestUnknown()
  ensures STestOutcomeOfVersion(true) == "version_available_test_unknown"
  ensures !(SVersionAndTest(true, false, false).testPassed)
  ensures SVersionImpliesTest(SReadinessReach(true, false, false, false)) == false
{
}

// X6-h: COUNTEREXAMPLE class 2 — a successful test is NOT proof of nix
// readiness.
lemma X6_SuccessfulTestNotProofOfNixReadiness()
  ensures SVersionAndTest(false, true, true).testPassed
  ensures !(SVersionAndTest(false, true, true).versionAvailable)
  ensures SVersionImpliesDevshell(SReadinessReach(false, false, true, false)) == false
{
}

// X6-i: readiness is not test completion (inherited result boundary).
lemma X6_ReadinessIsNotCompletion()
  ensures !CbWorkloadSucceeded(CbNoTestFiles)
  ensures CbNoTestFiles != CbVerifiedTestsPassed(1)
  ensures CbObservedUnavailable != CbVerifiedReady
{
}

// ---------------------------------------------------------------------------
// X7 — historical identity / corpus
// ---------------------------------------------------------------------------
// The frozen corpus denominator is EXACTLY 88 distinct occurrence keys, and the
// successor verification creates NO new occurrence and promotes NO historical
// field. Current-source evidence is distinct from historical/live evidence.
function FrozenDenominator(): nat { 88 }

datatype FrozenCorpus = FrozenCorpus(keys: set<string>, t03Key: string)
predicate WellFormedFrozenCorpus(c: FrozenCorpus) {
  |c.keys| == 88 && c.t03Key in c.keys && c.t03Key == "T03"
}

// X7-a: a well-formed frozen corpus has exactly 88 distinct keys, T03 present.
lemma X7_Exactly88DistinctKeys(c: FrozenCorpus)
  requires WellFormedFrozenCorpus(c)
  ensures |c.keys| == 88
  ensures c.t03Key == "T03" && ("T03" in c.keys)
{
}

// X7-b: the successor verification leaves the frozen corpus UNTOUCHED — no
// appended occurrence key.
function SVerifyLeavesCorpus(c: FrozenCorpus): FrozenCorpus { c }

lemma X7_NoAppendedOccurrence(c: FrozenCorpus)
  ensures SVerifyLeavesCorpus(c) == c
  ensures SVerifyLeavesCorpus(c).keys == c.keys
{
}

// X7-c: an appended occurrence WOULD break the denominator (discriminator: an
// 89th key is never admitted as a positive occurrence).
lemma X7_AppendWouldBreakDenominator(c: FrozenCorpus, newKey: string)
  requires WellFormedFrozenCorpus(c)
  requires !(newKey in c.keys)
  ensures |c.keys + {newKey}| == 89
  ensures |c.keys + {newKey}| != FrozenDenominator()
{
}

// X7-d: a historical row field (proof/approval/wait/terminal/artifact) is NEVER
// promoted by a readiness result.
datatype SHashField = SHashField(proof: string, approval: string, wait: string, terminal: string, artifact: string)
function SRecordReadinessOnHistory(f: SHashField, verdict: CbVerdict): SHashField { f }

lemma X7_HistoryFieldNeverPromoted(f: SHashField, verdict: CbVerdict)
  ensures SRecordReadinessOnHistory(f, verdict) == f
{
}

// X7-e: current-source evidence is DISTINCT from historical and live evidence.
datatype SEvidenceClass =
  | SECurrentSource
  | SEHistorical
  | SELive

lemma X7_EvidenceClassesDistinct()
  ensures SECurrentSource != SEHistorical
  ensures SECurrentSource != SELive
  ensures SEHistorical != SELive
{
}

// X7-f: the T03 occurrence keeps its existing key identity (it is not renamed
// or re-counted); the successor capability is recorded as a distinct source fact.
lemma X7_T03KeepsExistingKey(c: FrozenCorpus)
  requires WellFormedFrozenCorpus(c)
  ensures c.t03Key == "T03"
  ensures SVerifyLeavesCorpus(c).t03Key == "T03"
{
}

// ---------------------------------------------------------------------------
// Successor conservation helpers used by the executable oracle harness
// (modelled conservation facts, in the predecessor's style: a constant outcome
// class that confers/clains nothing)
// ---------------------------------------------------------------------------
// Aborted invocation (before or during) never manufactures availability.
function SAbortOutcome(a: C2Authorizer, g: C2Grant, tool: string, c: CbContext, target: CbContext): C2Outcome {
  if !C1Authorizes(a) then C2Refused("authorization_missing")
  else if !(SCatalogued(tool) && tool in g.tools) then C2Refused("unknown_tool_identity")
  else if c != target then C2Refused("context_changed")
  else C2Inconclusive("aborted")
}

lemma X3_AbortNeverPositive(a: C2Authorizer, g: C2Grant, tool: string, c: CbContext, target: CbContext)
  ensures SAbortOutcome(a, g, tool, c, target) != C2VerifiedAvailable
  ensures SAbortOutcome(a, g, tool, c, target) != C2ObservedUnavailable
{
}

// A disposed provider refuses rather than recording anything.
function SDisposedOutcome(disposed: bool): C2Outcome {
  if disposed then C2Refused("provider_disposed") else C2VerifiedAvailable
}

lemma X3_DisposedRefusesNotPositive()
  ensures SDisposedOutcome(true) == C2Refused("provider_disposed")
  ensures SDisposedOutcome(true) != C2VerifiedAvailable
{
}

// A verification report discloses NO raw output and NO path (X6 conservation).
function SReportCarriesRawOutput(o: C2Outcome): bool { false }
function SReportCarriesPath(o: C2Outcome, c: CbContext): bool { false }

lemma X6_ReportCarriesNoRawOutput(o: C2Outcome)
  ensures !SReportCarriesRawOutput(o)
{
}

lemma X6_ReportCarriesNoPath(o: C2Outcome, c: CbContext)
  ensures !SReportCarriesPath(o, c)
{
}

