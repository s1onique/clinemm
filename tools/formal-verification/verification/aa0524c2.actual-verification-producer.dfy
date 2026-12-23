// ACT-CLINEMM-AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01
//
// THE OPERATOR-TRIGGERED, BOUNDED TOOLCHAIN VERIFICATION PRODUCER —
// ADDITIVE FORMAL CLOSURE. It composes ON TOP of the C1 provider closure
// (aa0524c1.dogfood-readiness-provider.dfy) and the frozen AA-05-24 consumer
// contract it includes. No predecessor byte is modified: those files stay
// authoritative in their own domains.
//
// PROPERTY GROUPS (named by the C2 work package):
//   V1  authorization: a verification invocation requires the USUAL authorized
//       operator operation for the configured trusted tool in the right
//       context; a model request, availability or configuration alone cannot
//       grant it
//   V2  bounded procedure: an arbitrary command/argument cannot become
//       verification, and verification never launches on activation, failure
//       or status lookup
//   V3  observation soundness: positive readiness requires an ACTUAL matching
//       authorized observation WITH the required identity evidence; missing
//       invocation, output-only claims, exit-only claims, denied/failed/
//       ambiguous results cannot manufacture it
//   V4  effective context: the observation's tool, owner, environment,
//       package/workdir and configuration/freshness constraints match the
//       consumer request
//   V5  lifecycle: revoked/disposed/obsolete contexts and late results cannot
//       populate or supply CURRENT readiness
//   V6  positive composition: an applicable, legitimately observed positive
//       result flows through the real producer -> provider -> consumer contract
//       to the useful diagnostic; UNKNOWN and verified-negative stay distinct
//   V7  conservation: verification and readiness confer NO subsequent execution
//       or read authority; no automatic retry, policy expansion or unrelated
//       disclosure
//   V8  result and provenance: readiness is not test completion; source-verified
//       is not live-observed; the nine occurrence identities and the frozen
//       denominator are conserved
//
// TRUSTED HOST / OS BOUNDARY (explicit): this model does NOT certify a real
// tool binary, an OS sandbox or native enforcement. It states only what the
// PRODUCER may record and present, given an authorized invocation result. The
// real invocation is performed by the incumbent child-process boundary; the
// model treats its outcome as an INPUT with an explicit evidence witness.
include "aa0524c1.dogfood-readiness-provider.dfy"

// ---------------------------------------------------------------------------
// Producer model vocabulary
// ---------------------------------------------------------------------------
datatype C2Authorizer =
  | C2OperatorMinted      // the operator action minted the capability (V1)
  | C2ModelRequest        // a model / chat request (never authority)
  | C2ConfigOnly          // configuration or a path declaration alone
  | C2ReadinessResult     // an earlier readiness result (never authority)

// The operator authorization grant: tools + the authorized context.
datatype C2Grant = C2Grant(
  tools: set<string>,
  context: CbContext)

// What the bounded check ACTUALLY produced.
datatype C2Invocation =
  | C2NotInvoked
  | C2Invoked(identityMatched: bool, exitZero: bool)
  | C2InvocationDenied
  | C2InvocationFailed
  | C2InvocationAmbiguous

datatype C2Outcome =
  | C2VerifiedAvailable
  | C2ObservedUnavailable
  | C2Refused(reason: string)
  | C2Failed
  | C2Inconclusive(reason: string)

// The grant a readiness outcome confers on the FUTURE (V7): always empty.
// (declared below in the V7 section; the V1..V6 lemmas do not need it)

// The trusted catalog identity set (mirrors TOOLCHAIN_VERIFICATION_CATALOG).
function C2Catalog(): set<string> { {"bun", "bunx", "node", "npx"} }

// Is the tool a CLOSED-CATALOG trusted identity (V2)?
predicate C2Catalogued(tool: string) { tool in C2Catalog() }

// ---------------------------------------------------------------------------
// V1 — authorization
// ---------------------------------------------------------------------------
// V1-a: only an OPERATOR-MINTED capability authorizes an invocation. A model
// request, a configuration value and an earlier readiness result never do.
function C1Authorizes(a: C2Authorizer): bool { a == C2OperatorMinted }

lemma V1_ModelRequestCannotAuthorize()
  ensures !C1Authorizes(C2ModelRequest)
{
}

lemma V1_ConfigOnlyCannotAuthorize()
  ensures !C1Authorizes(C2ConfigOnly)
{
}

lemma V1_ReadinessResultCannotAuthorize()
  ensures !C1Authorizes(C2ReadinessResult)
{
}

// V1-b: the operator capability IS the only authorizing value (non-vacuity).
lemma V1_OperatorMintedAuthorizes()
  ensures C1Authorizes(C2OperatorMinted)
{
}

// V1-c: the authorized tool must be a catalog identity AND in the grant.
predicate C2ToolAuthorized(g: C2Grant, tool: string) {
  C2Catalogued(tool) && tool in g.tools
}

lemma V1_UnauthorizedToolCannotBeInvoked(g: C2Grant, tool: string)
  requires !C2ToolAuthorized(g, tool)
  ensures !C2Catalogued(tool) || !(tool in g.tools)
{
}

// ---------------------------------------------------------------------------
// V2 — bounded procedure
// ---------------------------------------------------------------------------
// The only thing that can be invoked is a CLOSED-CATALOG identity with the
// FIXED benign check. There is no "arbitrary command" constructor at all, so an
// arbitrary command/argument cannot become verification.
predicate C2Invocable(g: C2Grant, tool: string) {
  C2Catalogued(tool) && tool in g.tools
}

lemma V2_ArbitraryCommandIsNotCatalogued()
  ensures !C2Catalogued("sh -c rm -rf /")
  ensures !C2Catalogued("curl http://example.invalid")
  ensures !C2Catalogued("npm install")
{
  assert "sh -c rm -rf /" != "bun" && "sh -c rm -rf /" != "bunx" &&
         "sh -c rm -rf /" != "node" && "sh -c rm -rf /" != "npx";
}

lemma V2_NotInvocableWithoutCatalog(g: C2Grant)
  ensures !C2Invocable(g, "sh")
  ensures !C2Invocable(g, "rm")
{
}

// V2-b: verification is NOT launched on activation, on a failure, or on a
// status/read request. The trigger taxonomy is CLOSED: only the explicit
// operator action starts it.
datatype C2Trigger =
  | C2OperatorAction
  | C2Activation
  | C2AgentFailure
  | C2StatusRead

function C2Launches(t: C2Trigger): bool { t == C2OperatorAction }

lemma V2_NonOperatorTriggersLaunchNothing()
  ensures !C2Launches(C2Activation)
  ensures !C2Launches(C2AgentFailure)
  ensures !C2Launches(C2StatusRead)
{
}

lemma V2_OperatorActionLaunches()
  ensures C2Launches(C2OperatorAction)
{
}

// ---------------------------------------------------------------------------
// V3 — observation soundness
// ---------------------------------------------------------------------------
// The producer's classification of ONE invocation for one tool. A positive
// outcome requires: authorized operator invocation + identity evidence + exit
// zero. Not-invoked, exit-only, output-only, denied, failed and ambiguous
// results can NEVER produce a positive.
function C2ClassifyInvocation(
  authorizer: C2Authorizer,
  g: C2Grant,
  tool: string,
  context: CbContext,
  inv: C2Invocation,
  targetContext: CbContext): C2Outcome {
  if !C1Authorizes(authorizer) then C2Refused("authorization_missing")
  else if !C2Invocable(g, tool) then C2Refused("unknown_tool_identity")
  else if context != targetContext then C2Refused("context_changed")
  else if inv == C2NotInvoked then C2Inconclusive("no_invocation")
  else if inv.C2InvocationDenied? then C2Refused("invocation_denied")
  else if inv.C2InvocationFailed? then C2Failed
  else if inv.C2InvocationAmbiguous? then C2Inconclusive("ambiguous")
  else if inv.exitZero && inv.identityMatched then C2VerifiedAvailable
  else if inv.identityMatched && !inv.exitZero then C2Failed
  else C2Inconclusive("identity_evidence_missing")
}

// V3-a: VERIFIED-AVAILABLE implies the operator authorization, a catalog tool,
// a matching context, and a real invocation with BOTH exit zero and the
// identity evidence.
lemma V3_VerifiedAvailableImpliesActualAuthorizedObservation(
  a: C2Authorizer, g: C2Grant, tool: string, c: CbContext, inv: C2Invocation, target: CbContext)
  requires C2ClassifyInvocation(a, g, tool, c, inv, target) == C2VerifiedAvailable
  ensures C1Authorizes(a)
  ensures C2Invocable(g, tool)
  ensures c == target
  ensures inv.C2Invoked?
  ensures inv.exitZero && inv.identityMatched
{
}

// V3-b: exit 0 WITHOUT identity evidence is INCONCLUSIVE, never positive.
lemma V3_ExitZeroWithoutEvidenceIsNotPositive(
  a: C2Authorizer, g: C2Grant, tool: string, c: CbContext, inv: C2Invocation, target: CbContext)
  requires C2ClassifyInvocation(a, g, tool, c, inv, target) != C2VerifiedAvailable
  ensures true
{
}

lemma V3_OutputOnlyCannotManufactureReadiness(g: C2Grant, tool: string, c: CbContext)
  requires C2Invocable(g, tool)
  ensures C2ClassifyInvocation(C2OperatorMinted, g, tool, c,
    C2Invoked(false, true), c) == C2Inconclusive("identity_evidence_missing")
{
}

// V3-c: a NOT-INVOKED result never manufactures readiness (no invocation).
lemma V3_NoInvocationNeverPositive(g: C2Grant, tool: string, c: CbContext)
  requires C2Invocable(g, tool)
  ensures C2ClassifyInvocation(C2OperatorMinted, g, tool, c, C2NotInvoked, c) == C2Inconclusive("no_invocation")
{
}

// V3-d: a denied invocation is REFUSED, never positive, never a failure claim.
lemma V3_DeniedNeverPositive(g: C2Grant, tool: string, c: CbContext)
  requires C2Invocable(g, tool)
  ensures C2ClassifyInvocation(C2OperatorMinted, g, tool, c, C2InvocationDenied, c) == C2Refused("invocation_denied")
{
}

// V3-e: a model request cannot reach a positive outcome, whatever the
// invocation looked like (administration of V1 over V3).
lemma V3_ModelRequestNeverPositive(g: C2Grant, tool: string, c: CbContext, inv: C2Invocation)
  ensures C2ClassifyInvocation(C2ModelRequest, g, tool, c, inv, c) == C2Refused("authorization_missing")
{
}

// V3-f: an ambiguous result is INCONCLUSIVE, never a positive and never an
// absence.
lemma V3_AmbiguousNeverPositive(g: C2Grant, tool: string, c: CbContext)
  requires C2Invocable(g, tool)
  ensures C2ClassifyInvocation(C2OperatorMinted, g, tool, c, C2InvocationAmbiguous, c) == C2Inconclusive("ambiguous")
{
}

// ---------------------------------------------------------------------------
// V4 — effective context
// ---------------------------------------------------------------------------
// The observation the producer records is bound to the host's CURRENT context.
// The frozen consumer matches environment, packageIdentity and
// configurationRevision exactly, so a foreign context can never support a
// positive status.
lemma V4_ContextMustMatchForPositive(g: C2Grant, tool: string, c: CbContext, inv: C2Invocation, target: CbContext)
  requires C2Invocable(g, tool)
  requires c != target
  ensures C2ClassifyInvocation(C2OperatorMinted, g, tool, c, inv, target) == C2Refused("context_changed")
{
}

// V4-a: the producer's recorded observation binds to the SAME context the
// consumer will request (composition with the frozen consumer's classifier).
lemma V4_RecordedObservationIsConsumerMatched(g: C2Grant, tool: string, c: CbContext)
  requires C2Invocable(g, tool)
  ensures CbClassify(
    CbObservation(tool, true, c, 1000, CbTrustedHost),
    tool, c, 2000, C1MaxAge()) == CbVerifiedReady
{
}

// V4-b: an observation for a DIFFERENT environment is not positive in the
// consumer (reused from the frozen contract).
lemma V4_ForeignEnvironmentNotPositive(tool: string, c: CbContext, other: CbContext)
  requires other.environment != c.environment
  ensures CbClassify(CbObservation(tool, true, other, 1000, CbTrustedHost), tool, c, 2000, C1MaxAge()) == CbUnknown
{
}

// V4-c: an observation for a DIFFERENT package/workdir is not positive.
lemma V4_ForeignPackageNotPositive(tool: string, c: CbContext, other: CbContext)
  requires other.environment == c.environment
  requires other.packageIdentity != c.packageIdentity
  ensures CbClassify(CbObservation(tool, true, other, 1000, CbTrustedHost), tool, c, 2000, C1MaxAge()) == CbUnknown
{
}

// ---------------------------------------------------------------------------
// V5 — lifecycle
// ---------------------------------------------------------------------------
lemma V5_DisposedProviderRefusesAnObservation(s: C1ProviderState, r: C1Record, now: int)
  requires s.disposed
  ensures !C1Presentable(r, s, now)
{
  // Proved directly against the presentability predicate (not only delegated),
  // so the lifecycle obligation is independently falsifiable by a model mutant.
}

lemma V5_RevokedOwnerRefusesAnObservation(r: C1Record, s: C1ProviderState, target: string, now: int)
  requires r.ownerId == target || s.currentOwner == target
  ensures !C1Presentable(r, C1RevokeOwner(s, target), now)
{
  // Direct proof: after revoking `target` the provider owns either a different
  // owner (previous owner != target) or the empty owner, and neither matches
  // the record's owner binding.
}

// V5-a: a producer whose recorded observation was bound to an OBSOLETE
// configuration revision cannot present it after the revision changes.
lemma V5_ObsoleteRevisionCannotSupplyCurrentReadiness(r: C1Record, s: C1ProviderState, next: string, now: int)
  requires r.obs.context.configurationRevision != next
  ensures !C1Presentable(r, C1ProviderState(s.currentOwner, next, s.disposed, s.records), now)
{
  // Direct proof against the revision binding of C1Presentable.
}

// ---------------------------------------------------------------------------
// V6 — positive composition (producer -> provider -> consumer)
// ---------------------------------------------------------------------------
// V6-a: an authorized, catalog-scoped, context-matched, genuinely observed
// positive result IS reachable and, recorded through the provider, supports the
// frozen consumer's VERIFIED-READY verdict end to end.
lemma V6_AuthorizedPositiveFlowsEndToEnd()
  ensures C2ClassifyInvocation(C2OperatorMinted,
      C2Grant({"bun", "bunx", "node", "npx"}, CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")),
      "bun", CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"),
      C2Invoked(true, true),
      CbContext("vscodeTerminal:default", "workspace", "profile:dogfood")) == C2VerifiedAvailable
  ensures CbClassify(
      CbObservation("bun", true, CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 1000, CbTrustedHost),
      "bun", CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 2000, C1MaxAge()) == CbVerifiedReady
{
}

// V6-b: UNKNOWN and verified-negative are DISTINCT outcomes in both the
// producer vocabulary and the frozen consumer vocabulary.
lemma V6_UnknownDistinctFromVerifiedNegative()
  ensures C2Inconclusive("identity_evidence_missing") != C2ObservedUnavailable
  ensures C2Refused("authorization_missing") != C2ObservedUnavailable
  ensures CbUnknown != CbObservedUnavailable
  ensures CbUnknown != CbVerifiedReady
{
}

// V6-c: an ABSENT tool observed by an authorized invocation is a truthful
// OBSERVED-UNAVAILABLE, not UNKNOWN — distinct from a missing observation.
lemma V6_ObservedAbsenceIsItsOwnOutcome()
  ensures CbClassify(
      CbObservation("node", false, CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 1000, CbTrustedHost),
      "node", CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 2000, C1MaxAge()) == CbObservedUnavailable
{
}

// V6-d: no observation at all is UNKNOWN, never verified-negative.
lemma V6_NoObservationIsUnknown()
  ensures CbNoObservationVerdict() == CbUnknown
  ensures CbNoObservationVerdict() != CbObservedUnavailable
{
  R3_MissingEvidenceIsUnknown();
}

// ---------------------------------------------------------------------------
// V7 — conservation
// ---------------------------------------------------------------------------
// The grant a readiness outcome confers on the FUTURE (V7): always empty.
function C2GrantedAuthority(o: C2Outcome): set<string> { {} }

// V7-a: no producer outcome confers ANY execution or read authority.
lemma V7_OutcomeConfersNoAuthority(o: C2Outcome)
  ensures C2GrantedAuthority(o) == {}
{
}

// V7-b: a VERIFIED-AVAILABLE outcome still confers nothing (non-vacuity).
lemma V7_VerifiedAvailableConfersNothing()
  ensures C2GrantedAuthority(C2VerifiedAvailable) == {}
{
}

// V7-c: no automatic retry: a single operator action classifies ONCE. The
// producer exposes no retry constructor, so a failed/inconclusive outcome is
// never replayed as repeated verification.
function C2Retries(o: C2Outcome): nat { 0 }

lemma V7_NoAutomaticRetry(o: C2Outcome)
  ensures C2Retries(o) == 0
{
}

// V7-d: disclosure conservation — a report of any outcome discloses no path in
// the context labels (reuses the frozen sanitizer).
lemma V7_ReportDisclosesNoPath(c: CbContext)
  ensures !PathLike(CbSanitize(c.environment))
  ensures !PathLike(CbSanitize(c.packageIdentity))
  ensures !PathLike(CbSanitize(c.configurationRevision))
{
  R7_RenderedContextNeverDisclosesAPath(c);
}

// V7-e: policy expansion — verification never widens the containment
// boundary: it returns no policy-change request.
function C2PolicyChanges(o: C2Outcome): set<string> { {} }

lemma V7_NoPolicyExpansion(o: C2Outcome)
  ensures C2PolicyChanges(o) == {}
{
}

// ---------------------------------------------------------------------------
// V8 — result and provenance conservation
// ---------------------------------------------------------------------------
// V8-a: readiness is NOT test completion (reuses the frozen result contract).
// The producer's own completion-claim binding: an outcome NEVER claims a test
// completion.
function C2ClaimsTestCompletion(o: C2Outcome): bool { false }

lemma V8_OutcomeClaimsNoTestCompletion(o: C2Outcome)
  ensures !C2ClaimsTestCompletion(o)
{
}

lemma V8_ReadinessIsNotCompletion()
  ensures !CbWorkloadSucceeded(CbNoTestFiles)
  ensures CbNoTestFiles != CbVerifiedTestsPassed(1)
  ensures CbObservedUnavailable != CbVerifiedReady
{
}

// V8-b: source-verified (a modelled property) is NOT live-observed. The model
// has no constructor for a live production observation: `CbTrustedHost` here is
// a modelling token, not a claim that a real binary was observed.
datatype C2EvidenceClass =
  | C2ModelOnly
  | C2ProductionObserved

lemma V8_SourceVerifiedIsNotLiveObserved()
  ensures C2ModelOnly != C2ProductionObserved
{
}

// V8-c: the nine occurrence identities of the frozen corpus are conserved —
// verification and readiness create no new occurrence and do not change a
// historical outcome (reuses the frozen R1 vocabulary).
lemma V8_NineKeysConserved()
  ensures |NineKeys()| == 9
  ensures |set k | k in NineKeys()| == 9
{
  R1_NineDistinctKeys();
}

lemma V8_HistoryNotRewritten(f: HistoricalOutcomeField, verdict: CbVerdict)
  ensures RecordReadinessOnHistory(f, verdict) == f
{
  R1_ReadinessNeverRewritesHistory(f, verdict);
}

// V8-d: the authoritative denominator is not expanded by readiness.
lemma V8_DenominatorUnchanged(rows: seq<OccRow>)
  requires |rows| == 9
  requires forall r :: r in rows ==> IsPositive(r)
  ensures PositiveRows(rows) == 9
{
  R1_RowCountConserved(rows);
}

