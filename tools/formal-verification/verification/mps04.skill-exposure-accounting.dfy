// ACT-CLINEMM-MPS-04-DETERMINISTIC-SKILL-EXPOSURE-AND-COMPLETION-TELEMETRY-01
//
// BOUNDED FORMAL OBSERVATION/ACCOUNTING CONTRACT for deterministic skill
// exposure telemetry.
//
// SCOPE (bounded). Models ONLY the OBSERVATIONAL accounting projection of
//   sdk/packages/core/src/extensions/config/skill-exposure-telemetry.ts
// (SkillExposureAccumulator.recordAttempt / recordLoad / recordRequestExposure,
//  project, renderSkillExposureSection).
//
// It is NOT a YAML parser, watcher, filesystem reader, request builder or
// provider transport. Incumbent completion authority is a FROZEN EXTERNAL INPUT
// (F06) connected to real source by the differential witness.
//
// TRUST BOUNDARY: this file, Dafny 4.11, Boogie and the effective SMT solver.
// No `assume`, no `{:axiom}`, no `{:verify false}`, no `expect`, and no
// bodyless declaration.

type ScopeId = nat
type SkillId = nat

/** A skill material version: canonical id + source + instruction digest. */
datatype Version = Version(id: SkillId, source: nat, digest: nat)

/** The classified outcome of ONE invocation attempt. */
datatype Outcome =
  | Selected
  | DeniedUserOnly
  | Disabled
  | NotFound
  | Ambiguous
  | AlreadyRunning
  | Failed

/** An OPTIONAL version binding: only a SELECTED attempt may carry one. */
datatype OptVersion =
  | NoneVersion
  | SomeVersion(v: Version)

/** One observed event. Every event carries its OWN scope identity. */
datatype Event =
  | Attempt(scope: ScopeId, attemptId: nat, outcome: Outcome, version: OptVersion)
  | Load(scope: ScopeId, skillVersion: Version)
  | Exposure(scope: ScopeId, requestId: nat, versions: seq<Version>)
  | Discover(scope: ScopeId, model: set<SkillId>, userOnly: set<SkillId>)

/**
 * The bounded accumulator state. `loads` and `exposedByVersion` are keyed maps
 * (bounded in source by SKILL_EXPOSURE_LIMITS); the identity sets implement the
 * idempotent dedupe by explicit event identity.
 */
datatype Acc = Acc(
  attempts: nat,
  selected: nat,
  loads: map<Version, nat>,
  seenAttemptIds: set<nat>,
  seenRequestIds: set<nat>,
  exposedRequests: set<nat>,
  exposedByVersion: map<Version, set<nat>>,
  discoveryObserved: bool,
  modelAvailable: set<SkillId>,
  userOnlyAvailable: set<SkillId>
)

function EmptyAcc(): Acc {
  Acc(0, 0, map[], {}, {}, {}, map[], false, {}, {})
}

function BumpLoads(m: map<Version, nat>, v: Version): map<Version, nat> {
  if v in m then m[v := m[v] + 1] else m[v := 1]
}

function BumpExposed(m: map<Version, set<nat>>, v: Version, rid: nat): map<Version, set<nat>> {
  if v in m then m[v := m[v] + {rid}] else m[v := {rid}]
}

/** Record ONE request-handoff exposure. Returns the new map and binding count. */
function AddExposure(m: map<Version, set<nat>>, rid: nat, versions: seq<Version>): (map<Version, set<nat>>, nat)
  decreases |versions|
{
  if |versions| == 0 then (m, 0)
  else
    var rest := AddExposure(m, rid, versions[1..]);
    (BumpExposed(rest.0, versions[0], rid), rest.1 + 1)
}

/** Apply ONE observed event to the accumulator for scope `s`. */
function ApplyOne(a: Acc, s: ScopeId, e: Event): Acc {
  match e
  case Attempt(scope, id, outcome, version) =>
    if scope != s || id in a.seenAttemptIds then a
    else
      var inc := if outcome == Selected then 1 else 0;
      Acc(a.attempts + 1, a.selected + inc, a.loads, a.seenAttemptIds + {id},
          a.seenRequestIds, a.exposedRequests, a.exposedByVersion,
          a.discoveryObserved, a.modelAvailable, a.userOnlyAvailable)
  case Load(scope, v) =>
    if scope != s then a
    else Acc(a.attempts, a.selected, BumpLoads(a.loads, v), a.seenAttemptIds,
             a.seenRequestIds, a.exposedRequests, a.exposedByVersion,
             a.discoveryObserved, a.modelAvailable, a.userOnlyAvailable)
  case Exposure(scope, rid, versions) =>
    if scope != s || rid in a.seenRequestIds then a
    else
      var add := AddExposure(a.exposedByVersion, rid, versions);
      var reqs := if add.1 > 0 then a.exposedRequests + {rid} else a.exposedRequests;
      Acc(a.attempts, a.selected, a.loads, a.seenAttemptIds,
          a.seenRequestIds + {rid}, reqs, add.0,
          a.discoveryObserved, a.modelAvailable, a.userOnlyAvailable)
  case Discover(scope, model, userOnly) =>
    if scope != s then a
    else Acc(a.attempts, a.selected, a.loads, a.seenAttemptIds, a.seenRequestIds,
             a.exposedRequests, a.exposedByVersion, true,
             a.modelAvailable + model, a.userOnlyAvailable + userOnly)
}

/** Fold an entire observation log into the accumulator for scope `s`. */
function Fold(a: Acc, s: ScopeId, log: seq<Event>): Acc
  decreases |log|
{
  if |log| == 0 then a else Fold(ApplyOne(a, s, log[0]), s, log[1..])
}

/** The incumbent completion authority — a FROZEN EXTERNAL INPUT. */
datatype Authority = Authorized | Denied

/** The observer's arbitrary condition (healthy, off, throwing, overflow, …). */
datatype ObserverState = Healthy | Off | Throwing | Overflow | Stalled

/**
 * The terminal authority decision. The observer dimension is ERASED: the
 * decision is the frozen incumbent authority, whatever the observer does.
 */
function TerminalAuthority(auth: Authority, obs: ObserverState): Authority {
  auth
}

/** An authoritative terminal row: identity, outcome and model-authored text. */
datatype TerminalRow = TerminalRow(ts: nat, outcome: nat, text: nat, hasReport: bool)

/** Attach the optional bounded host-owned report to the row. */
function AttachReport(row: TerminalRow, emit: bool): TerminalRow {
  TerminalRow(row.ts, row.outcome, row.text, row.hasReport || emit)
}

// ---------------------------------------------------------------------------
// F01 — scope/identity conservation
// ---------------------------------------------------------------------------

/** An event for a FOREIGN scope is an identity: it cannot touch this scope. */
lemma F01_ForeignScopeIsIdentity(a: Acc, s: ScopeId, e: Event)
  requires e.scope != s
  ensures ApplyOne(a, s, e) == a
{
}

/** A log of ONLY foreign events leaves this scope's accumulator untouched. */
lemma F01_FoldForeignIsIdentity(a: Acc, s: ScopeId, log: seq<Event>)
  requires forall e :: e in log ==> e.scope != s
  ensures Fold(a, s, log) == a
  decreases |log|
{
  if |log| > 0 {
    F01_ForeignScopeIsIdentity(a, s, log[0]);
    F01_FoldForeignIsIdentity(ApplyOne(a, s, log[0]), s, log[1..]);
  }
}

/** A NON-selected attempt admits NO version and NO load. */
lemma F01_NonSelectedAdmitsNoLoad(a: Acc, s: ScopeId, id: nat, o: Outcome, v: OptVersion)
  requires o != Selected
  ensures ApplyOne(a, s, Attempt(s, id, o, v)).loads == a.loads
  ensures ApplyOne(a, s, Attempt(s, id, o, v)).selected == a.selected
{
}

// ---------------------------------------------------------------------------
// F02 — occurrence and dedupe conservation
// ---------------------------------------------------------------------------

/** A redelivered attempt identity is idempotent. */
lemma F02_DuplicateAttemptIsIdentity(a: Acc, s: ScopeId, id: nat, o: Outcome, v: OptVersion)
  requires id in a.seenAttemptIds
  ensures ApplyOne(a, s, Attempt(s, id, o, v)) == a
{
}

/** A redelivered request identity is idempotent. */
lemma F02_DuplicateRequestIsIdentity(a: Acc, s: ScopeId, rid: nat, vs: seq<Version>)
  requires rid in a.seenRequestIds
  ensures ApplyOne(a, s, Exposure(s, rid, vs)) == a
{
}

/** A LOAD does not itself expose: exposure needs its own witness. */
lemma F02_LoadDoesNotExpose(a: Acc, s: ScopeId, v: Version)
  ensures ApplyOne(a, s, Load(s, v)).exposedRequests == a.exposedRequests
{
}

/** A DISTINCT request identity is NOT collapsed: it is its own occurrence. */
lemma F02_DistinctRequestIsNewOccurrence(a: Acc, s: ScopeId, rid: nat, v: Version)
  requires !(rid in a.seenRequestIds)
  requires !(rid in a.exposedRequests)
  ensures rid in ApplyOne(a, s, Exposure(s, rid, [v])).exposedRequests
{
}

// ---------------------------------------------------------------------------
// F03 — accounting (monotonicity, true union, partition)
// ---------------------------------------------------------------------------

/** The attempt count never decreases. */
lemma F03_AttemptsMonotone(a: Acc, s: ScopeId, e: Event)
  ensures ApplyOne(a, s, e).attempts >= a.attempts
{
}

/** Two versions in ONE request count that request ONCE (true union). */
lemma F03_UnionCountsRequestOnce(a: Acc, s: ScopeId, rid: nat, v1: Version, v2: Version)
  requires v1 != v2
  requires !(rid in a.seenRequestIds)
  requires !(rid in a.exposedRequests)
  ensures |ApplyOne(a, s, Exposure(s, rid, [v1, v2])).exposedRequests| == |a.exposedRequests| + 1
{
}

/** The selected/attempt partition invariant is PRESERVED by any event. */
lemma F03_SelectedBoundedByAttempts(a: Acc, s: ScopeId, e: Event)
  requires a.selected <= a.attempts
  ensures ApplyOne(a, s, e).selected <= ApplyOne(a, s, e).attempts
{
}

// ---------------------------------------------------------------------------
// F04 — determinism, dedupe idempotence, frozen snapshot
// ---------------------------------------------------------------------------

/** Duplicate delivery of the SAME attempt never inflates the projection. */
lemma F04_DuplicateAttemptDeliveryIdempotent(a: Acc, s: ScopeId, e: Event)
  requires e.Attempt?
  ensures ApplyOne(ApplyOne(a, s, e), s, e) == ApplyOne(a, s, e)
{
}

/** Duplicate delivery of the SAME request never inflates the projection. */
lemma F04_DuplicateRequestDeliveryIdempotent(a: Acc, s: ScopeId, e: Event)
  requires e.Exposure?
  ensures ApplyOne(ApplyOne(a, s, e), s, e) == ApplyOne(a, s, e)
{
}

// ---------------------------------------------------------------------------
// F05 — availability honesty
// ---------------------------------------------------------------------------

/** A non-Discovery event never fabricates availability knowledge. */
lemma F05_NonDiscoverPreservesAvailability(a: Acc, s: ScopeId, e: Event)
  requires !e.Discover?
  ensures ApplyOne(a, s, e).discoveryObserved == a.discoveryObserved
{
}

/** With no discovery anywhere in the log, availability stays UNKNOWN. */
lemma F05_NoDiscoveryStaysUnknown(a: Acc, s: ScopeId, log: seq<Event>)
  requires !a.discoveryObserved
  requires forall e :: e in log ==> !e.Discover?
  ensures !Fold(a, s, log).discoveryObserved
  decreases |log|
{
  if |log| > 0 {
    F05_NonDiscoverPreservesAvailability(a, s, log[0]);
    F05_NoDiscoveryStaysUnknown(ApplyOne(a, s, log[0]), s, log[1..]);
  }
}

// ---------------------------------------------------------------------------
// F06 — completion non-interference
// ---------------------------------------------------------------------------

/** The observer dimension never changes the incumbent authority decision. */
lemma F06_ObserverErasedFromAuthority(auth: Authority, o1: ObserverState, o2: ObserverState)
  ensures TerminalAuthority(auth, o1) == TerminalAuthority(auth, o2)
  ensures TerminalAuthority(auth, o1) == auth
{
}

/** PROGRESS: an authorized publication stays authorized for ANY observer state. */
lemma F06_AuthorizedProgressesUnderAnyObserver(o: ObserverState)
  ensures TerminalAuthority(Authorized, o) == Authorized
{
}

/** An incumbent DENIAL stays a denial — the observer cannot authorize. */
lemma F06_DenialStaysDenial(o: ObserverState)
  ensures TerminalAuthority(Denied, o) == Denied
{
}

// ---------------------------------------------------------------------------
// F07 — terminal presentation conservation
// ---------------------------------------------------------------------------

/** Attaching a bounded report never changes row identity, outcome or text. */
lemma F07_AttachConservesPresentation(row: TerminalRow, emit: bool)
  ensures AttachReport(row, emit).ts == row.ts
  ensures AttachReport(row, emit).outcome == row.outcome
  ensures AttachReport(row, emit).text == row.text
{
}

/** Attaching twice is the same as attaching once (no double publication). */
lemma F07_AttachIsIdempotent(row: TerminalRow, emit: bool)
  ensures AttachReport(AttachReport(row, emit), emit) == AttachReport(row, emit)
{
}

// ===========================================================================
// ACT-CLINEMM-MPS-04-C3 — contract strengthening for the C3 producer/consumer
// (R02, R03, R04, R06, R07, R08). Still bounded: the same observational scope.
// ===========================================================================

/**
 * The coverage class of ONE scope's observation window.
 *
 * `Partial` is deliberately NOT a lower bound: a saturated de-duplication
 * identity set lets a REPEATED occurrence be counted again, so a partial count
 * can be inflated (R02/R03).
 */
datatype Coverage =
  | CovComplete
  | CovPartial
  | CovUnavailable
  | CovDisabled

/**
 * Coverage is DERIVED from the observation state, never assumed (R07/C3):
 * a positive disable dominates; ANY omission (capacity saturation, counter
 * saturation, rejected oversized identity) is `Partial` and can never be
 * presented as exact; and a window that was never asserted complete is
 * `Unavailable` — never a fabricated zero.
 */
function CoverageOf(disabled: bool, omissions: nat, declaredComplete: bool): Coverage {
  if disabled then CovDisabled
  else if omissions > 0 then CovPartial
  else if declaredComplete then CovComplete
  else CovUnavailable
}

/** F05/F07: an UNDECLARED window with no omission is `Unavailable`, not zero. */
lemma C3_UndeclaredWindowIsUnavailable(disabled: bool)
  ensures CoverageOf(disabled, 0, false) == CovUnavailable || CoverageOf(disabled, 0, false) == CovDisabled
{
}

/** F03: ANY omission makes the window `Partial` — never exact. */
lemma C3_OmissionIsNeverExact(omissions: nat, declared: bool)
  requires omissions > 0
  ensures CoverageOf(false, omissions, declared) == CovPartial
{
}

/** F05: a positively disabled observer dominates every other state. */
lemma C3_DisabledDominates(omissions: nat, declared: bool)
  ensures CoverageOf(true, omissions, declared) == CovDisabled
{
}

/**
 * One bounded step: the new accumulator plus the number of OMISSIONS the step
 * recorded. A `cap` bounds the attributed-identity sets (R02).
 */
datatype Step = Step(acc: Acc, omissions: nat)

/** Apply ONE event under a bounded attributed-identity ceiling. */
function ApplyOneCapped(a: Acc, s: ScopeId, e: Event, cap: nat): Step {
  match e
  case Attempt(es, id, outcome, version) =>
    if es != s || id in a.seenAttemptIds then Step(a, 0)
    else if |a.seenAttemptIds| >= cap then Step(a, 1)
    else Step(ApplyOne(a, s, e), 0)
  case Load(es, v) => Step(ApplyOne(a, s, e), 0)
  case Exposure(es, rid, vs) =>
    if es != s || rid in a.seenRequestIds then Step(a, 0)
    else if |a.seenRequestIds| >= cap then Step(a, 1)
    else Step(ApplyOne(a, s, e), 0)
  case Discover(es, m, u) => Step(ApplyOne(a, s, e), 0)
}

/**
 * F03/C3: at saturation a NEW attempt identity is OMITTED — the accumulator is
 * untouched and one omission is recorded. A saturated set therefore never
 * inflates a count and never silently presents the omission as exact.
 */
lemma C3_SaturatedAttemptIsOmitted(a: Acc, s: ScopeId, id: nat, o: Outcome, v: OptVersion, cap: nat)
  requires !(id in a.seenAttemptIds)
  requires |a.seenAttemptIds| >= cap
  ensures ApplyOneCapped(a, s, Attempt(s, id, o, v), cap).omissions == 1
  ensures ApplyOneCapped(a, s, Attempt(s, id, o, v), cap).acc == a
{
}

/** F03/C3: that omission FORCES the coverage class to `Partial`. */
lemma C3_SaturationDowngradesCoverage(a: Acc, s: ScopeId, id: nat, o: Outcome, v: OptVersion, cap: nat,
                                       declared: bool)
  requires !(id in a.seenAttemptIds)
  requires |a.seenAttemptIds| >= cap
  ensures CoverageOf(false, ApplyOneCapped(a, s, Attempt(s, id, o, v), cap).omissions, declared) == CovPartial
{
  C3_SaturatedAttemptIsOmitted(a, s, id, o, v, cap);
}

/** F03/C3: a saturated REQUEST identity set omits rather than double counting. */
lemma C3_SaturatedRequestIsOmitted(a: Acc, s: ScopeId, rid: nat, v: Version, cap: nat)
  requires !(rid in a.seenRequestIds)
  requires |a.seenRequestIds| >= cap
  ensures ApplyOneCapped(a, s, Exposure(s, rid, [v]), cap).omissions == 1
  ensures ApplyOneCapped(a, s, Exposure(s, rid, [v]), cap).acc == a
{
}

/** R06: a scope is either LIVE or RETIRED at its terminal cut. */
datatype Lifecycle =
  | Live(acc: Acc)
  | Retired(acc: Acc)

/** An event applied to a lifecycle: a RETIRED scope ignores it entirely. */
function StepLifecycle(l: Lifecycle, s: ScopeId, e: Event): Lifecycle {
  match l
  case Live(a) => Live(ApplyOne(a, s, e))
  case Retired(a) => Retired(a)
}

/** R06/F04: the terminal cut is FINAL — a late event cannot reopen the scope. */
lemma C3_RetiredScopeIgnoresLateEvent(a: Acc, s: ScopeId, e: Event)
  ensures StepLifecycle(Retired(a), s, e) == Retired(a)
{
}

/** R06/F04: a frozen receipt is immutable across ANY later sequence of events. */
lemma C3_FrozenReceiptImmutable(a: Acc, s: ScopeId, e1: Event, e2: Event)
  ensures StepLifecycle(StepLifecycle(Retired(a), s, e1), s, e2) == Retired(a)
{
  C3_RetiredScopeIgnoresLateEvent(a, s, e1);
}

/**
 * R08/F02: a DISCOVERY snapshot (the model-facing catalogue metadata) is NOT an
 * exposure — it never touches the exposure set.
 */
lemma C3_DiscoveryIsNotExposure(a: Acc, s: ScopeId, m: set<SkillId>, u: set<SkillId>)
  ensures ApplyOne(a, s, Discover(s, m, u)).exposedRequests == a.exposedRequests
{
}

/** R08/F02: a DISCOVERY snapshot is NOT a load either. */
lemma C3_DiscoveryIsNotLoad(a: Acc, s: ScopeId, m: set<SkillId>, u: set<SkillId>)
  ensures ApplyOne(a, s, Discover(s, m, u)).loads == a.loads
{
}

/**
 * R08/F02 (C3): a LOAD of CONSTRUCTED material is NOT an exposure. The
 * material was built and delivered to the tool dispatcher; exposure needs its
 * own witness at the final provider handoff.
 */
lemma C3_LoadIsNotExposure(a: Acc, s: ScopeId, v: Version)
  ensures ApplyOne(a, s, Load(s, v)).exposedRequests == a.exposedRequests
{
}

/** C3: the same on the CAPPED step — a bounded load never becomes exposure. */
lemma C3_CappedLoadIsNotExposure(a: Acc, s: ScopeId, v: Version, cap: nat)
  ensures ApplyOneCapped(a, s, Load(s, v), cap).acc.exposedRequests == a.exposedRequests
{
}

/**
 * F03/R03: the global unique-request count is a TRUE UNION over requests — two
 * DISTINCT requests carrying the same version are TWO occurrences.
 */
lemma C3_DistinctRequestsAreTwoOccurrences(a: Acc, s: ScopeId, r1: nat, r2: nat, v: Version)
  requires r1 != r2
  requires !(r1 in a.seenRequestIds)
  requires !(r2 in a.seenRequestIds)
  requires !(r1 in a.exposedRequests)
  requires !(r2 in a.exposedRequests)
  ensures |ApplyOne(ApplyOne(a, s, Exposure(s, r1, [v])), s, Exposure(s, r2, [v])).exposedRequests|
        == |a.exposedRequests| + 2
{
}

/** F03/R03: the SAME version twice in ONE request counts that request ONCE. */
lemma C3_RepeatedVersionOneRequestCountsOnce(a: Acc, s: ScopeId, rid: nat, v: Version)
  requires !(rid in a.seenRequestIds)
  requires !(rid in a.exposedRequests)
  ensures |ApplyOne(a, s, Exposure(s, rid, [v, v])).exposedRequests| == |a.exposedRequests| + 1
{
}

// ===========================================================================
// ACT-CLINEMM-MPS-04-C5 (W3) — REDUCED V1 ROUTE/METRIC COVERAGE CONTRACT.
//
// BOUNDED EXTENSION of the same observational scope. It models ONLY the
// per-(route, metric) observation-coverage projection of
//   apps/vscode/src/sdk/skill-exposure-coverage.ts
// (SkillExposureMetricCoverageState / SkillExposureMetricReasonCode /
//  metricCoverageRows / skillExposureWindowFacts).
//
// The V1 contract is DELIBERATELY PARTIAL: the trusted-user route has NO
// user-message handoff provenance, so its `submitted-exposure` metric is
// STRUCTURALLY UNAVAILABLE. That must never be reported as a complete zero,
// and it must never erase a useful DIRECT observation (F03/F05).
// ===========================================================================

/** A skill-exposure route applicable to the extension's local backend. */
datatype Route = Direct | UserExpansion

/** The four metrics whose observation coverage is judged PER ROUTE. */
datatype Metric = MDiscovery | MInvocation | MLoad | MSubmittedExposure

/** The bounded (route, metric) key of one coverage row. */
datatype MetricKey = MetricKey(route: Route, metric: Metric)

/**
 * The discriminated per-(route, metric) coverage vocabulary. Prefixed to avoid
 * colliding with the legacy `Coverage` constructors above.
 */
datatype CovState =
  | V1Exact
  | V1LowerBound
  | V1Unavailable
  | V1Disabled

/** Bounded reason codes explaining a non-EXACT coverage row. */
datatype Reason =
  | ObservedComplete
  | RouteObserverNotAttached
  | RouteObserverPositivelyDisabled
  | NoUserMessageHandoffProvenance
  | SubmissionDigestLoss
  | SubmissionToolResultUndigested
  // ACT-CLINEMM-MPS-05 (R01/R02/R03/R04): the discovery-metric reasons.
  | DiscoveryNotObserved
  | DiscoveryObservationOmitted
  | DiscoveryObservationLost

/** The bounded per-scope coverage state that derives every row.
 *
 * ACT-CLINEMM-MPS-05 (W1/R01): `discoveryObserved` carries the routes for
 * which a POSITIVE discovery snapshot was actually observed. Attachment alone
 * is not discovery evidence, so the discovery metric is EXACT only when its
 * route appears here.
 */
datatype V1Scope = V1Scope(
  required: set<Route>,
  attached: set<Route>,
  disabledMetrics: set<MetricKey>,
  lossReasons: map<MetricKey, Reason>,
  discoveryObserved: set<Route>
)

/** The trusted-user route cannot observe SUBMITTED EXPOSURE in V1. */
function StructurallyUnobservable(route: Route, metric: Metric): bool {
  route == UserExpansion && metric == MSubmittedExposure
}

/**
 * DERIVED coverage state of ONE (route, metric) row, never assumed. The branch
 * ORDER mirrors production metricCoverageRows: disabled > unattached >
 * structurally unobservable > discovery-not-observed > loss > exact.
 */
function RowState(s: V1Scope, route: Route, metric: Metric): CovState {
  var key := MetricKey(route, metric);
  if key in s.disabledMetrics then V1Disabled
  else if !(route in s.attached) then V1Unavailable
  else if StructurallyUnobservable(route, metric) then V1Unavailable
  else if metric == MDiscovery && !(route in s.discoveryObserved) then V1Unavailable
  else if key in s.lossReasons then V1LowerBound
  else V1Exact
}

/** DERIVED reason code of ONE (route, metric) row. */
function RowReason(s: V1Scope, route: Route, metric: Metric): Reason {
  var key := MetricKey(route, metric);
  if key in s.disabledMetrics then RouteObserverPositivelyDisabled
  else if !(route in s.attached) then RouteObserverNotAttached
  else if StructurallyUnobservable(route, metric) then NoUserMessageHandoffProvenance
  else if metric == MDiscovery && !(route in s.discoveryObserved) then DiscoveryNotObserved
  else if key in s.lossReasons then s.lossReasons[key]
  else ObservedComplete
}

/** GLOBAL EXACT: every applicable (route, metric) is EXACT. */
function WindowComplete(s: V1Scope): bool {
  |s.required| > 0 &&
  (forall route: Route, metric: Metric ::
     route in s.required ==> RowState(s, route, metric) == V1Exact)
}

/** OBSERVABLE WINDOW: every route attached and no OBSERVABLE metric lost.
 *
 * ACT-CLINEMM-MPS-04-C6 (W3/R01): a scope that declares NO applicable route is
 * NOT "observed exact" — production `skillExposureWindowFacts` returns all-false
 * facts when the declared required route set is empty (a never-observed scope
 * stays honestly UNAVAILABLE, never a vacuously-true observed window).
 */
function ObservedWindowExact(s: V1Scope): bool {
  |s.required| > 0 &&
  (forall route: Route :: route in s.required ==> route in s.attached) &&
  (forall route: Route, metric: Metric ::
     route in s.required ==>
       RowState(s, route, metric) == V1Exact ||
       (RowState(s, route, metric) == V1Unavailable &&
        RowReason(s, route, metric) == NoUserMessageHandoffProvenance))
}

/** A useful observed SUBSET exists (an EXACT or a valid lower-bound row). */
function ObservedSubsetAvailable(s: V1Scope): bool {
  exists route: Route, metric: Metric ::
    route in s.required &&
    (RowState(s, route, metric) == V1Exact || RowState(s, route, metric) == V1LowerBound)
}

/** F05: an EXACT-ZERO claim for a metric requires that row to be EXACT. */
function ExactZeroPermitted(s: V1Scope, route: Route, metric: Metric): bool {
  RowState(s, route, metric) == V1Exact
}

// --- F05 — trusted-user submitted exposure is permanently UNAVAILABLE ------

/**
 * F05: the trusted-user SUBMITTED EXPOSURE row is NEVER EXACT — whatever the
 * attachment, disabled or loss state of the scope. This is the structural fact
 * that closes the false-complete defect: even a perfectly attached trusted-user
 * route cannot claim a proven submitted-exposure measurement.
 */
lemma V1_TrustedSubmittedExposureNeverExact(s: V1Scope)
  ensures RowState(s, UserExpansion, MSubmittedExposure) != V1Exact
{
}

/**
 * F05: a trusted-user route therefore keeps the GLOBAL window from ever
 * completing — a partial direct-only metric can never be published as a
 * complete all-route metric.
 */
lemma V1_TrustedRouteBlocksGlobalComplete(s: V1Scope)
  requires UserExpansion in s.required
  ensures !WindowComplete(s)
{
  assert RowState(s, UserExpansion, MSubmittedExposure) != V1Exact;
}

/**
 * F05: the reduced V1 contract — the OBSERVABLE window may be EXACT while the
 * GLOBAL window is still NOT complete, because the trusted-user metric is
 * structurally unavailable rather than lost.
 */
lemma V1_ObservedWindowExactIsNotGlobalComplete(s: V1Scope)
  requires UserExpansion in s.required
  requires ObservedWindowExact(s)
  ensures !WindowComplete(s)
{
  assert RowState(s, UserExpansion, MSubmittedExposure) != V1Exact;
}

// --- F05/F03 — loss downgrades to a LOWER BOUND, never EXACT ---------------

/**
 * F05: a recorded submission loss on an attached, non-disabled, observable row
 * makes it an OBSERVED LOWER BOUND — never EXACT, so never an exact zero.
 */
lemma V1_LossIsLowerBoundNeverExact(s: V1Scope, route: Route, metric: Metric)
  requires route in s.attached
  requires !(MetricKey(route, metric) in s.disabledMetrics)
  requires !StructurallyUnobservable(route, metric)
  // ACT-CLINEMM-MPS-05 (R01): the discovery metric is EXACT-bearing only after
  // a POSITIVE observation; the earlier discovery-not-observed branch renders
  // an unobserved discovery row UNAVAILABLE. This condition reflects that
  // production branch order and keeps the loss→LOWER_BOUND property precise.
  requires metric == MDiscovery ==> route in s.discoveryObserved
  requires MetricKey(route, metric) in s.lossReasons
  ensures RowState(s, route, metric) == V1LowerBound
  ensures RowReason(s, route, metric) == s.lossReasons[MetricKey(route, metric)]
  ensures RowState(s, route, metric) != V1Exact
{
}

/**
 * F05 (unconditional): a recorded loss NEVER yields EXACT — whatever route or
 * metric, and whether or not a discovery observation was positively observed
 * (an unobserved discovery loss stays UNAVAILABLE, a loss-downgraded observed
 * row is a LOWER BOUND; both are non-EXACT).
 */
lemma V1_LossIsNeverExact(s: V1Scope, route: Route, metric: Metric)
  requires MetricKey(route, metric) in s.lossReasons
  ensures RowState(s, route, metric) != V1Exact
{
}

/** F05: a DISABLED metric dominates every other coverage state. */
lemma V1_DisabledMetricDominates(s: V1Scope, route: Route, metric: Metric)
  requires MetricKey(route, metric) in s.disabledMetrics
  ensures RowState(s, route, metric) == V1Disabled
  ensures RowReason(s, route, metric) == RouteObserverPositivelyDisabled
{
}

/** F05: an UNATTACHED (and non-disabled) route is UNAVAILABLE, never EXACT. */
lemma V1_UnattachedRouteIsUnavailable(s: V1Scope, route: Route, metric: Metric)
  requires !(route in s.attached)
  requires !(MetricKey(route, metric) in s.disabledMetrics)
  ensures RowState(s, route, metric) == V1Unavailable
  ensures RowReason(s, route, metric) == RouteObserverNotAttached
  ensures RowState(s, route, metric) != V1Exact
{
}

/**
 * ACT-CLINEMM-MPS-04-C6 (W3/R01) — CONSERVATION OF INDEPENDENTLY OBSERVED ROWS.
 *
 * The RECEIVED report publishes its per-(route, metric) rows whenever the host
 * POSITIVELY established ANY independently observed row (EXACT or a valid
 * LOWER BOUND), not only when the whole window was complete/observed-exact. An
 * unrelated unattached route, a disabled metric or a capture loss on another
 * row therefore leaves a proven metric PUBLISHED rather than erasing it; the
 * report is unavailable only when NO row is independently trustworthy (honest
 * null, never a fabricated zero).
 *
 * This mirrors the W1-repaired production: skill-exposure-report.ts
 * cutSkillExposureReportForSession declares an `observed-partial` window when
 * the coverage authority positively established an independently observed
 * subset, and reportFromSnapshot keeps the rows unless the snapshot coverage is
 * `unavailable`.
 */
function ReportPublishesRows(s: V1Scope): bool {
  WindowComplete(s) || ObservedWindowExact(s) || ObservedSubsetAvailable(s)
}

/**
 * C6/R01 — a positively established observed SUBSET is PUBLISHED, never erased
 * because another applicable route/metric is unattached, disabled or lost.
 */
lemma C6_ObservedSubsetIsPublished(s: V1Scope)
  requires ObservedSubsetAvailable(s)
  ensures ReportPublishesRows(s)
{
  assert ObservedSubsetAvailable(s);
}

/**
 * C6/R01 — the report stays UNAVAILABLE only when NO applicable row is
 * independently trustworthy; it never erases a proven metric.
 */
lemma C6_UnavailableOnlyWithoutSupportedRow(s: V1Scope, route: Route, metric: Metric)
  requires !ReportPublishesRows(s)
  requires route in s.required
  ensures RowState(s, route, metric) != V1Exact
  ensures RowState(s, route, metric) != V1LowerBound
{
}

/**
 * C6/R01 — an EXACT applicable row is published AND makes the observed subset
 * available: a proven direct metric survives an unrelated loss/route gap.
 */
lemma C6_ExactRowIsPublished(s: V1Scope, route: Route, metric: Metric)
  requires route in s.required
  requires RowState(s, route, metric) == V1Exact
  ensures ObservedSubsetAvailable(s)
  ensures ReportPublishesRows(s)
{
}

/**
 * C6/R01 — a recorded LOSS on ONE (route, metric) never changes an UNRELATED
 * row's coverage state or bounded reason: loss downgrades only its own row.
 */
lemma C6_UnrelatedLossPreservesRow(s: V1Scope, route: Route, metric: Metric,
                                   otherRoute: Route, otherMetric: Metric, reason: Reason)
  requires MetricKey(otherRoute, otherMetric) != MetricKey(route, metric)
  ensures RowState(RecordLoss(s, route, metric, reason), otherRoute, otherMetric)
        == RowState(s, otherRoute, otherMetric)
  ensures RowReason(RecordLoss(s, route, metric, reason), otherRoute, otherMetric)
        == RowReason(s, otherRoute, otherMetric)
{
}

/**
 * C6/R01 — an UNATTACHED unrelated route does not touch a DIRECT row: the
 * direct observation is judged only by its OWN attachment/disable/loss state.
 */
lemma C6_DirectRowSurvivesUnattachedRoute(s: V1Scope, metric: Metric)
  requires Direct in s.required
  requires Direct in s.attached
  requires !(MetricKey(Direct, metric) in s.disabledMetrics)
  requires !(MetricKey(Direct, metric) in s.lossReasons)
  // ACT-CLINEMM-MPS-05 (R01): Direct discovery is EXACT only after a positive
  // discovery snapshot; an unobserved discovery row is UNAVAILABLE.
  requires metric == MDiscovery ==> Direct in s.discoveryObserved
  ensures RowState(s, Direct, metric) == V1Exact
  ensures ReportPublishesRows(s)
{
}

/**
 * C6/R01 — a LOWER BOUND (loss) row is NOT an exact claim and keeps the
 * OBSERVABLE window from claiming exactness.
 */
lemma C6_LowerBoundKeepsObservedWindowNotExact(s: V1Scope, route: Route, metric: Metric)
  requires route in s.required
  requires RowState(s, route, metric) == V1LowerBound
  ensures !ObservedWindowExact(s)
{
}

/** C6/R01 — an exact-ZERO claim is permitted ONLY where the row is EXACT. */
lemma C6_ExactZeroNeedsExactRow(s: V1Scope, route: Route, metric: Metric)
  requires RowState(s, route, metric) != V1Exact
  ensures !ExactZeroPermitted(s, route, metric)
{
}

/** Record ONE bounded submission-loss reason on one (route, metric) row. */
function RecordLoss(s: V1Scope, route: Route, metric: Metric, reason: Reason): V1Scope {
  var key := MetricKey(route, metric);
  V1Scope(s.required, s.attached, s.disabledMetrics, s.lossReasons[key := reason], s.discoveryObserved)
}

