// ACT-CLINEMM-DHP-03-03-PREDICTIVE-CONTEXT-PRESSURE-PROJECTION-01
//
// SOURCE-LINKED FORMAL MODEL of the production predictive context-pressure
// projection decision seam:
//
//   sdk/packages/shared/src/runtime/predictive-context-pressure.ts
//     classifyQuantity(raw)                     (KNOWN / UNKNOWN / INVALID)
//     projectPredictiveContextPressure(inputs)  (the pure decision)
//   sdk/packages/core/src/extensions/context/compaction.ts
//     publishCompactionShadowObservation        (the real observation boundary)
//
// ABSTRACTION / EXPLICIT ASSUMPTIONS (stated; NOT axioms):
//
//   A1. INTEGERS. Token counts and capacities are abstracted as `nat` (the
//       production exact-integer domain is [0, 9007199254740991] = MAX_SAFE).
//       `SafeQ` constrains every KNOWN value to <= MAX_SAFE. Overflow beyond
//       MAX_SAFE is not modelled as a value; it is refused (INVALID) exactly as
//       the production `classifyQuantity` refuses an unsafe integer.
//   A2. RAW INPUTS. The production operand is a JS number | undefined. Here it
//       is `Raw` = Absent | Present(v:int) | InvalidRaw: Absent maps to
//       `undefined` (UNKNOWN), InvalidRaw maps to a non-finite/fractional
//       value (INVALID), Present(v) maps to the number v (KNOWN when
//       0 <= v <= MAX_SAFE, else INVALID). The mapping is declared in the
//       correspondence test.
//   A3. ESTIMATOR. The estimator itself (CHARS_PER_TOKEN=3 + per-image flat
//       cost) is NOT modelled: it is an opaque integer operand supplied as
//       `proj`. This model proves the PROJECTION DECISION, not tokenization
//       accuracy or provider cost.
//   A4. PROVIDER NORMALIZATION. The provider-observed prior occupancy is a
//       single already-normalized value (the incumbent authority already
//       combined inclusive/disjoint cache categories exactly once). This model
//       does NOT re-derive that normalization; it proves the projection never
//       combines `observed` into `projected` and never adds a cache subset
//       twice (observed passes through unchanged).
//   A5. AUTHORITY. The projection is OBSERVATIONAL. No admission, submission,
//       compaction, renewal or usage-overwrite transition is encoded as an
//       effect of the projection.

// ---- the exact safe-integer bound ----------------------------------------
const MAX_SAFE: int := 9007199254740991

// ---- raw input abstraction -------------------------------------------------
datatype Raw = Absent | Present(v: int) | InvalidRaw

// ---- typed numeric quantity ------------------------------------------------
datatype Q = Known(value: nat) | Unknown | Invalid

// ---- typed threshold classification ----------------------------------------
datatype ThresholdClass = AboveOrEqual | Below | ClassUnknown

// ---- the identity scope ----------------------------------------------------
datatype Scope = Scope(prepId: string, provider: string, model: string)

// ---- ACT-CLINEMM-DHP-03-03-C1: historical observation provenance -----------
//
// The provenance of the historical observed quantity, kept SEPARATE from the
// current preparation scope. A certified prior receipt carries its OWN
// route/model scope; an UNJOINED historical scalar carries NO receipt identity
// and NO historical scope; an ABSENT observation is UNKNOWN.
datatype ProvenanceStatus = CertifiedPriorReceipt | UnjoinedPriorObservation | ProvenanceUnknown

datatype OptStr = OAbsent | OValue(v: string)
datatype OptBool = OBUnknown | OBValue(v: bool)

// No certified receipt identity was supplied at the seam, or an explicit
// receipt identity + its own route/model scope.
datatype ReceiptOptional = NoReceipt | Receipt(rid: string, prov: string, mdl: string)

datatype Provenance = Provenance(
  status: ProvenanceStatus,
  receiptId: OptStr,
  provider: OptStr,
  model: OptStr,
  sameScopeAsCurrent: OptBool
)

/** The provenance of the historical observation (mirrors production exactly). */
function ProvenanceOf(obs: Raw, r: ReceiptOptional, currentScope: Scope): Provenance {
  var o := Classify(obs);
  if o.Unknown? then
    // No historical quantity at all.
    Provenance(ProvenanceUnknown, OAbsent, OAbsent, OAbsent, OBUnknown)
  else
    match r
      case NoReceipt =>
        // A scalar with NO attributable receipt identity: UNJOINED, historical
        // scope UNKNOWN (never the current route/model), never "same scope".
        Provenance(UnjoinedPriorObservation, OAbsent, OAbsent, OAbsent, OBUnknown)
      case Receipt(rid, prov, mdl) =>
        if rid == "" then
          Provenance(UnjoinedPriorObservation, OAbsent, OAbsent, OAbsent, OBUnknown)
        else
          Provenance(
            CertifiedPriorReceipt,
            OValue(rid),
            OValue(prov),
            OValue(mdl),
            if prov == "" || mdl == "" || currentScope.provider == "" || currentScope.model == "" then
              OBUnknown
            else
              OBValue(prov == currentScope.provider && mdl == currentScope.model)
          )
}

// ---- the typed projection ---------------------------------------------------
datatype Projection = Projection(
  scope: Scope,
  observed: Q,
  projected: Q,
  capacity: Q,
  threshold: Q,
  budget: Q,
  ratioPermille: Q,
  tclass: ThresholdClass,
  // F5: the fixed estimation basis / coverage labels, and F6: the
  // observational (no-authority) flag. All three are CONSTANTS of the decision.
  estimatedBasis: string,
  observedBasis: string,
  coverage: string,
  observational: bool,
  // ACT-CLINEMM-DHP-03-03-C1: the historical observation provenance.
  observedProvenance: Provenance
)

// ---- classification (mirrors production classifyQuantity) ------------------
function Classify(r: Raw): Q {
  match r
  case Absent => Unknown
  case InvalidRaw => Invalid
  case Present(v) => if 0 <= v && v <= MAX_SAFE then Known(v as nat) else Invalid
}

/** A KNOWN quantity is always within the exact safe-integer domain. */
predicate SafeQ(q: Q) {
  match q
  case Known(value) => value <= MAX_SAFE
  case _ => true
}

/** The value carried by a KNOWN quantity (0 otherwise). */
function ValOf(q: Q): nat {
  match q
  case Known(value) => value
  case _ => 0
}

/** Available input budget B = max(0, W − H), R=0 at this seam. */
function BudgetOf(cap: Q, head: Q): Q {
  if !(cap.Known?) then Unknown
  else if head.Invalid? then Unknown
  else if head.Unknown? then Known(cap.value)
  else Known(if cap.value >= ValOf(head) then cap.value - ValOf(head) else 0)
}

/** Non-load-bearing occupancy ratio floor(P*1000/B). */
function RatioOf(proj: Q, budget: Q): Q {
  if !(proj.Known?) then Unknown
  else if !(budget.Known?) then Unknown
  else if budget.value == 0 then Unknown
  else
    var num := proj.value * 1000;
    if num <= MAX_SAFE then Known(num / budget.value) else Invalid
}

/** Exact-integer threshold comparison P >= T. */
function TClassOf(proj: Q, thr: Q): ThresholdClass {
  if !(proj.Known?) then ClassUnknown
  else if !(thr.Known?) then ClassUnknown
  else if proj.value >= thr.value then AboveOrEqual else Below
}

/** THE PURE PROJECTION DECISION. */
function Project(scope: Scope, obs: Raw, proj: Raw, cap: Raw, thr: Raw, head: Raw, receipt: ReceiptOptional): Projection {
  var o := Classify(obs);
  var p := Classify(proj);
  var c := Classify(cap);
  var t := Classify(thr);
  var h := Classify(head);
  var b := BudgetOf(c, h);
  var r := RatioOf(p, b);
  var tc := TClassOf(p, t);
  var prov := ProvenanceOf(obs, receipt, scope);
  Projection(
    scope,
    o,
    p,
    c,
    t,
    b,
    r,
    tc,
    "CHARS_PER_TOKEN_3_PLUS_IMAGE_FLAT_1600",
    "PROVIDER_REPORTED_PREVIOUS_REQUEST",
    "PREPARED_SURFACE_SYSTEM_PROMPT_MESSAGES_TOOLS",
    true,
    prov
  )
}

// ============================================================================
// F1 — measurement separation and epistemic integrity
// ============================================================================

// The two quantities are DRAWN FROM THEIR OWN OPERAND: `projected` is the
// classification of `proj` only, `observed` the classification of `obs` only.
// No path feeds the historical observation into the next-prompt projection.
lemma F1_QuantitySeparation(scope: Scope, obs: Raw, proj: Raw, cap: Raw, thr: Raw, head: Raw, receipt: ReceiptOptional)
  ensures Project(scope, obs, proj, cap, thr, head, receipt).observed == Classify(obs)
  ensures Project(scope, obs, proj, cap, thr, head, receipt).projected == Classify(proj)
{
}

// An absence is NEVER a known zero.
lemma F1_AbsentIsUnknown()
  ensures Classify(Absent) == Unknown
  ensures !Classify(Absent).Known?
{
}

// A malformed value is NEVER a known zero.
lemma F1_InvalidIsInvalid()
  ensures Classify(InvalidRaw) == Invalid
  ensures !Classify(InvalidRaw).Known?
{
}

// A genuinely observed zero is PRESERVED as a known zero.
lemma F1_KnownZeroPreserved()
  ensures Classify(Present(0)) == Known(0)
{
}

// The estimator basis and the provider-observation basis are DISTINCT labels.
lemma F1_BasisLabels(scope: Scope, obs: Raw, proj: Raw, cap: Raw, thr: Raw, head: Raw, receipt: ReceiptOptional)
  ensures Project(scope, obs, proj, cap, thr, head, receipt).estimatedBasis == "CHARS_PER_TOKEN_3_PLUS_IMAGE_FLAT_1600"
  ensures Project(scope, obs, proj, cap, thr, head, receipt).observedBasis == "PROVIDER_REPORTED_PREVIOUS_REQUEST"
  ensures Project(scope, obs, proj, cap, thr, head, receipt).estimatedBasis != Project(scope, obs, proj, cap, thr, head, receipt).observedBasis
{
}

// ============================================================================
// F1' — ACT-CLINEMM-DHP-03-03-C1: historical observation PROVENANCE
// ============================================================================

// Provenance is NOT manufactured from the numeric value: two different known
// values with the SAME receipt/scope yield the SAME provenance.
lemma F1_ProvenanceNotFromValue(scope: Scope, v1: int, v2: int, receipt: ReceiptOptional)
  requires 0 <= v1 <= MAX_SAFE && 0 <= v2 <= MAX_SAFE
  ensures ProvenanceOf(Present(v1), receipt, scope) == ProvenanceOf(Present(v2), receipt, scope)
{
}

// Provenance status is NOT manufactured from the CANDIDATE identity: the status
// depends only on the observation's presence and the receipt — never on the
// current scope's route/model.
lemma F1_ProvenanceStatusIndependentOfCandidate(obs: Raw, receipt: ReceiptOptional, s1: Scope, s2: Scope)
  ensures ProvenanceOf(obs, receipt, s1).status == ProvenanceOf(obs, receipt, s2).status
{
}

// An absent observation yields UNKNOWN provenance (never a certified receipt).
lemma F1_AbsentProvenanceUnknown(receipt: ReceiptOptional, scope: Scope)
  ensures ProvenanceOf(Absent, receipt, scope).status == ProvenanceUnknown
  ensures ProvenanceOf(Absent, receipt, scope).receiptId == OAbsent
{
}

// A known observation with NO attributable receipt is explicitly UNJOINED, its
// historical scope is UNKNOWN (never the current route/model), and it is never
// certified or "same scope".
lemma F1_UnjoinedHasNoScope(scope: Scope, v: int)
  requires 0 <= v <= MAX_SAFE
  ensures ProvenanceOf(Present(v), NoReceipt, scope).status == UnjoinedPriorObservation
  ensures ProvenanceOf(Present(v), NoReceipt, scope).receiptId == OAbsent
  ensures ProvenanceOf(Present(v), NoReceipt, scope).provider == OAbsent
  ensures ProvenanceOf(Present(v), NoReceipt, scope).model == OAbsent
  ensures ProvenanceOf(Present(v), NoReceipt, scope).sameScopeAsCurrent == OBUnknown
{
}

// An EMPTY receipt identity cannot certify: it stays UNJOINED.
lemma F1_EmptyReceiptCannotCertify(scope: Scope, prov: string, mdl: string)
  ensures ProvenanceOf(Present(12000), Receipt("", prov, mdl), scope).status == UnjoinedPriorObservation
{
}

// A genuinely observed zero with no receipt is conserved as a KNOWN zero AND is
// UNJOINED (known zero is never lost, never certified).
lemma F1_KnownZeroUnjoinedConserved(scope: Scope)
  ensures Classify(Present(0)) == Known(0)
  ensures ProvenanceOf(Present(0), NoReceipt, scope).status == UnjoinedPriorObservation
{
}

// A certified receipt carries ITS OWN scope and reports an exact same-scope
// comparison — true when equal, false when the historical differs.
lemma F1_CertifiedCarriesOwnScope()
  ensures ProvenanceOf(Present(12000), Receipt("r1", "anthropic", "claude-test"), Scope("cur", "anthropic", "claude-test")).status == CertifiedPriorReceipt
  ensures ProvenanceOf(Present(12000), Receipt("r1", "anthropic", "claude-test"), Scope("cur", "anthropic", "claude-test")).provider == OValue("anthropic")
  ensures ProvenanceOf(Present(12000), Receipt("r1", "anthropic", "claude-test"), Scope("cur", "anthropic", "claude-test")).sameScopeAsCurrent == OBValue(true)
  ensures ProvenanceOf(Present(12000), Receipt("r1", "anthropic", "claude-test"), Scope("cur", "openai", "gpt-test")).sameScopeAsCurrent == OBValue(false)
{
}

// ============================================================================
// F3 — normalized prompt accounting
// ============================================================================

// `observed` passes through unchanged (the incumbent normalization is the
// authority); it is NEVER added into `projected`. This shows the cache subset
// can never be counted twice: changing `obs` cannot change `projected`.
lemma F3_ProjectedIndependentOfObserved(scope: Scope, obs1: Raw, obs2: Raw, proj: Raw, cap: Raw, thr: Raw, head: Raw, receipt: ReceiptOptional)
  ensures Project(scope, obs1, proj, cap, thr, head, receipt).projected
        == Project(scope, obs2, proj, cap, thr, head, receipt).projected
{
}

// ============================================================================
// F4 — budget arithmetic safety
// ============================================================================

lemma F4_BudgetClampsAtZero()
  ensures BudgetOf(Known(5), Known(10)) == Known(0)
  ensures BudgetOf(Known(10), Known(5)) == Known(5)
  ensures BudgetOf(Known(10), Unknown) == Known(10)
{
}

lemma F4_SafeBudget(cap: Q, head: Q)
  requires SafeQ(cap) && SafeQ(head)
  ensures SafeQ(BudgetOf(cap, head))
{
  if cap.Known? {
    if head.Known? {
    } else if head.Invalid? {
    } else {
    }
  }
}

// Increasing an independent reserve cannot INCREASE the available budget.
lemma F4_BudgetMonotoneDecreasingInReserve(w: nat, h1: nat, h2: nat)
  requires h1 <= h2
  ensures ValOf(BudgetOf(Known(w), Known(h2))) <= ValOf(BudgetOf(Known(w), Known(h1)))
{
}

// Increasing projected input cannot TURN an over-budget classification into an
// under-budget one.
lemma F4_TClassMonotoneInProjected(p1: nat, p2: nat, t: nat)
  requires p1 <= p2
  ensures TClassOf(Known(p1), Known(t)) == AboveOrEqual ==> TClassOf(Known(p2), Known(t)) == AboveOrEqual
{
}

// An invalid/unknown denominator yields an UNKNOWN ratio, never a division.
lemma F4_RatioUnknownDenominator(proj: Q, budget: Q)
  requires !budget.Known? || ValOf(budget) == 0
  ensures RatioOf(proj, budget) == Unknown
{
}

// The load-bearing classification is the exact integer test, not a rounded ratio.
lemma F4_ExactThresholdTest(t: nat)
  ensures TClassOf(Known(t), Known(t)) == AboveOrEqual
  ensures TClassOf(Known(t + 1), Known(t)) == AboveOrEqual
{
}

// ============================================================================
// F5 — estimate classification and compatibility (direct-estimate case)
// ============================================================================

// A known estimate is INDEPENDENTLY available while the historical anchor is
// unknown (the direct estimate does not require an anchor).
lemma F5_DirectEstimateWhileAnchorUnknown(scope: Scope, proj: Raw, cap: Raw, thr: Raw, head: Raw, receipt: ReceiptOptional)
  ensures Project(scope, Absent, proj, cap, thr, head, receipt).projected == Classify(proj)
{
}

// The projection is never promoted to provider-exact: it is observational and
// keeps its estimator basis.
lemma F5_ObservationalAndBasis(scope: Scope, obs: Raw, proj: Raw, cap: Raw, thr: Raw, head: Raw, receipt: ReceiptOptional)
  ensures Project(scope, obs, proj, cap, thr, head, receipt).observational == true
  ensures Project(scope, obs, proj, cap, thr, head, receipt).estimatedBasis == "CHARS_PER_TOKEN_3_PLUS_IMAGE_FLAT_1600"
{
}

// ============================================================================
// F2 + F6 — lifecycle composition and noninterference
// ============================================================================
//
// A finite abstract lifecycle over the SUPPORTED transitions:
//   Prepare → RouteSwitch(supersede) → Classify(project) → Deny | Receipt → Retry
//
// `submitted` counts PHYSICAL submissions; only a Receipt increments it. A
// prepared-but-denied candidate never becomes a submitted attempt, a Retry
// conserves identity, and a Classify is OBSERVATIONAL (it changes no authority).

datatype Event =
  | Prepare(sc: Scope)
  | RouteSwitch(sc: Scope)
  | ClassifyEv(o: Raw, p: Raw, c: Raw, t: Raw, h: Raw, receipt: ReceiptOptional)
  // ACT-CLINEMM-DHP-03-03-C1: a COMPACTION DECLINE (the candidate's compaction
  // strategy declined, e.g. below threshold). This is a PROJECTION-DECISION
  // outcome — it is NOT an admission denial and NOT a submission.
  | CompactionDecline
  // An ACTUAL refusal of PHYSICAL provider submission.
  | Deny
  // An ACTUAL certified submission/receipt: the ONLY transition that supplies
  // a submitted attempt and its historical accounting.
  | CertifiedReceipt(obs: Raw)
  | Retry

datatype OptProjection = NoProjection | SomeProjection(value: Projection)

datatype LifecycleState = LifecycleState(
  currentScope: Scope,
  projection: OptProjection,
  submitted: nat,
  // The HISTORICAL provider accounting, advanced ONLY by an actual certified
  // submission/receipt (`Receipt`). A prepared candidate — even a declined
  // compaction — never modifies it.
  accounted: Q
)

function Step(s: LifecycleState, e: Event): LifecycleState {
  match e
  case Prepare(sc) => LifecycleState(sc, NoProjection, s.submitted, s.accounted)
  case RouteSwitch(sc) => LifecycleState(sc, NoProjection, s.submitted, s.accounted)
  case ClassifyEv(o, p, c, t, h, receipt) =>
    LifecycleState(
      s.currentScope,
      SomeProjection(Project(s.currentScope, o, p, c, t, h, receipt)),
      s.submitted,
      s.accounted
    )
  case CompactionDecline => LifecycleState(s.currentScope, s.projection, s.submitted, s.accounted)
  case Deny => LifecycleState(s.currentScope, s.projection, s.submitted, s.accounted)
  case CertifiedReceipt(obs) => LifecycleState(s.currentScope, s.projection, s.submitted + 1, Classify(obs))
  case Retry => LifecycleState(s.currentScope, s.projection, s.submitted, s.accounted)
}

predicate ProjectionCurrent(s: LifecycleState, p: Projection) {
  p.scope == s.currentScope
}

/** A stored projection is always bound to the current eligible scope. */
predicate ScopeInvariant(s: LifecycleState) {
  s.projection.SomeProjection? ==> ProjectionCurrent(s, s.projection.value)
}

// F2: a projection produced for an OLD scope is not current after a route
// switch / supersede to a different scope.
lemma F2_SupersessionInvalidates(p: Projection, newScope: Scope)
  requires p.scope != newScope
  ensures !ProjectionCurrent(LifecycleState(newScope, SomeProjection(p), 0, Unknown), p)
{
}

// F2: a Classify binds its projection to the CURRENT eligible scope only.
lemma F2_ClassifyBindsCurrentScope(s: LifecycleState, o: Raw, p: Raw, c: Raw, t: Raw, h: Raw, receipt: ReceiptOptional)
  ensures Step(s, ClassifyEv(o, p, c, t, h, receipt)).projection.SomeProjection?
  ensures Step(s, ClassifyEv(o, p, c, t, h, receipt)).projection.value.scope == s.currentScope
{
}

// F6: Prepare and RouteSwitch clear the (now stale) stored projection, so no
// stale preparation identity can be reused.
lemma F6_PrepareClearsProjection(s: LifecycleState, sc: Scope)
  ensures Step(s, Prepare(sc)).projection.NoProjection?
  ensures Step(s, RouteSwitch(sc)).projection.NoProjection?
{
}

// F6: Deny (an ACTUAL refused physical submission) never creates a phantom
// submission and never modifies historical accounting.
lemma F6_DenyNoPhantomAttempt(s: LifecycleState)
  ensures Step(s, Deny).submitted == s.submitted
  ensures Step(s, Deny).accounted == s.accounted
{
}

// F6': a COMPACTION DECLINE (a projection-decision outcome) is NOT an admission
// denial or a submission: it advances neither the submitted count nor the
// historical accounting.
lemma F6_CompactionDeclineIsNotSubmission(s: LifecycleState)
  ensures Step(s, CompactionDecline).submitted == s.submitted
  ensures Step(s, CompactionDecline).accounted == s.accounted
  ensures Step(s, CompactionDecline).projection == s.projection
{
}

// F6: Classify is OBSERVATIONAL — it changes no authority (scope), submits
// nothing and modifies no historical accounting.
lemma F6_ClassifyNoAuthorityEffect(s: LifecycleState, o: Raw, p: Raw, c: Raw, t: Raw, h: Raw, receipt: ReceiptOptional)
  ensures Step(s, ClassifyEv(o, p, c, t, h, receipt)).submitted == s.submitted
  ensures Step(s, ClassifyEv(o, p, c, t, h, receipt)).currentScope == s.currentScope
  ensures Step(s, ClassifyEv(o, p, c, t, h, receipt)).accounted == s.accounted
{
}

// F6': ONLY an actual certified submission/receipt transition (`Receipt`)
// supplies a submitted attempt and its historical accounting. Every other
// supported transition conserves BOTH.
lemma F6_OnlyReceiptSuppliesSubmission(s: LifecycleState, e: Event)
  requires !e.CertifiedReceipt?
  ensures Step(s, e).submitted == s.submitted
  ensures Step(s, e).accounted == s.accounted
{
  match e
  case Prepare(sc) =>
  case RouteSwitch(sc) =>
  case ClassifyEv(o, p, c, t, h, receipt) =>
  case CompactionDecline =>
  case Deny =>
  case CertifiedReceipt(obs) =>
  case Retry =>
}

// F6': a Receipt advances the submitted count by exactly ONE and captures the
// receipt's OWN observation as the historical accounting (never fabricated).
lemma F6_ReceiptAdvancesOnceAndAccountsObs(s: LifecycleState, obs: Raw)
  ensures Step(s, CertifiedReceipt(obs)).submitted == s.submitted + 1
  ensures Step(s, CertifiedReceipt(obs)).accounted == Classify(obs)
{
}

// F6: a Retry conserves the state (no duplicate receipt, no phantom attempt).
lemma F6_RetryConservesIdentity(s: LifecycleState)
  ensures Step(s, Retry) == s
{
}

// F6: the scope invariant is preserved by every supported transition.
lemma F6_StepPreservesScopeInvariant(s: LifecycleState, e: Event)
  requires ScopeInvariant(s)
  ensures ScopeInvariant(Step(s, e))
{
  match e
  case Prepare(sc) =>
  case RouteSwitch(sc) =>
  case ClassifyEv(o, p, c, t, h, receipt) =>
  case CompactionDecline =>
  case Deny =>
  case CertifiedReceipt(obs) =>
  case Retry =>
}

function ApplyEvents(s: LifecycleState, es: seq<Event>): LifecycleState
  decreases |es|
{
  if |es| == 0 then s else ApplyEvents(Step(s, es[0]), es[1..])
}

// F6 composition: the invariant holds after ANY finite sequence of supported
// transitions.
lemma F6_Composition(s: LifecycleState, es: seq<Event>)
  requires ScopeInvariant(s)
  ensures ScopeInvariant(ApplyEvents(s, es))
  decreases |es|
{
  if |es| > 0 {
    F6_StepPreservesScopeInvariant(s, es[0]);
    F6_Composition(Step(s, es[0]), es[1..]);
  }
}




