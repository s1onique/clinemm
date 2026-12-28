// ACT-CLINEMM-MPS-04-C3 — EXECUTABLE CORRESPONDENCE HARNESS (MPS-04 model).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model's own
// accounting functions (`Fold`, `ApplyOne`, `EmptyAcc`) over a REGISTERED,
// FINITE case population, so every emitted row is a PRODUCED value from the
// verified contract — not a value restated in TypeScript.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/mps04c3.correspondence-harness.dfy \
//     -o <disposable-dir>/mps04oracle
//   bun <disposable-dir>/mps04oracle.js
//
// `Main` asserts NOTHING: the correspondence runner compares these rows against
// the REAL production accumulator observed through production functions.
include "mps04.skill-exposure-accounting.dfy"

/** The fixed scope every registered case is folded into. */
const S: ScopeId := 1

/** A foreign scope, used by the isolation case. */
const FOREIGN: ScopeId := 2

/** The three registered material versions. */
function V1(): Version { Version(11, 1, 111) }
function V2(): Version { Version(12, 1, 222) }
function V3(): Version { Version(13, 2, 333) }

/** Canonical projection names: ONE lowercase token per emitted field. */
function BoolName(b: bool): string
{
  if b then "true" else "false"
}

/**
 * Emit ONE canonical row for a registered case:
 *   case|attempts|selected|distinctLoadedVersions|distinctExposedVersions|uniqueRequests|discoveryObserved
 *
 * The projection is TOTAL over the model state, so a missing row can never be
 * confused with a zero row.
 */
method EmitCase(name: string, log: seq<Event>)
{
  var a := Fold(EmptyAcc(), S, log);
  var loaded := |a.loads|;
  var exposed := |a.exposedByVersion|;
  var requests := |a.exposedRequests|;
  print name, "|", a.attempts, "|", a.selected, "|", loaded, "|", exposed, "|", requests, "|",
    BoolName(a.discoveryObserved), "\n";
}

/**
 * Canonical COVERAGE token. The four coverage states are a closed partition,
 * so the correspondence can compare them by name without loss.
 */
function CoverageToken(c: Coverage): string
{
  match c
  case CovComplete => "complete"
  case CovPartial => "partial"
  case CovUnavailable => "unavailable"
  case CovDisabled => "disabled"
}

/**
 * Emit ONE coverage row: name|coverage|omissions
 *
 * The omission count is the model's own omission counter, which the production
 * seam exposes as `overflow`; equal omission counts mean the two sides
 * classified the SAME loss, not merely the same coarse state.
 */
method EmitCoverage(name: string, disabled: bool, omissions: nat, declared: bool)
{
  print name, "|", CoverageToken(CoverageOf(disabled, omissions, declared)), "|", omissions, "\n";
}

/** Fold a LATE event stream into a frozen lifecycle (retirement is sticky). */
function LateFold(l: Lifecycle, s: ScopeId, late: seq<Event>): Lifecycle
  decreases |late|
{
  if |late| == 0 then l else LateFold(StepLifecycle(l, s, late[0]), s, late[1..])
}

/**
 * Emit ONE frozen-receipt row: name|attempts|loadedVersions|exposedVersions|requests
 *
 * The scope is RETIRED before the late stream is applied, so the emitted row is
 * the frozen receipt: a late event must not move it.
 */
method EmitFrozen(name: string, log: seq<Event>, late: seq<Event>)
{
  var l := LateFold(Retired(Fold(EmptyAcc(), S, log)), S, late);
  var a := match l
    case Live(x) => x
    case Retired(x) => x;
  print name, "|", a.attempts, "|", |a.loads|, "|", |a.exposedByVersion|, "|",
    |a.exposedRequests|, "\n";
}

/** Canonical route token matching production `SkillExposureRoute`. */
function RouteName(r: Route): string {
  if r == Direct then "direct" else "user-expansion"
}

/** Canonical metric token matching production `SkillExposureMetric`. */
function MetricName(m: Metric): string {
  match m
  case MDiscovery => "discovery"
  case MInvocation => "invocation"
  case MLoad => "load"
  case MSubmittedExposure => "submitted-exposure"
}

/** Canonical coverage-state token matching production. */
function StateName(c: CovState): string {
  match c
  case V1Exact => "EXACT"
  case V1LowerBound => "OBSERVED_LOWER_BOUND"
  case V1Unavailable => "UNAVAILABLE"
  case V1Disabled => "DISABLED"
}

/** Canonical reason-code token matching production. */
function ReasonName(r: Reason): string {
  match r
  case ObservedComplete => "OBSERVED_COMPLETE"
  case RouteObserverNotAttached => "ROUTE_OBSERVER_NOT_ATTACHED"
  case RouteObserverPositivelyDisabled => "ROUTE_OBSERVER_POSITIVELY_DISABLED"
  case NoUserMessageHandoffProvenance => "NO_USER_MESSAGE_HANDOFF_PROVENANCE"
  case SubmissionDigestLoss => "SUBMISSION_DIGEST_LOSS"
  case SubmissionToolResultUndigested => "SUBMISSION_TOOL_RESULT_UNDIGESTED"
  case DiscoveryNotObserved => "DISCOVERY_NOT_OBSERVED"
  case DiscoveryObservationOmitted => "DISCOVERY_OBSERVATION_OMITTED"
  case DiscoveryObservationLost => "DISCOVERY_OBSERVATION_LOST"
}

/**
 * Emit ONE canonical V1 coverage row (C5/W3):
 *   name|windowComplete|observedWindowExact|observedSubsetAvailable|r/m/s/re;...
 *
 * Routes are emitted in the SUPPLIED (production-sorted) order and the metrics
 * in the production closed order, so the token order matches production
 * `skillExposureMetricCoverage` EXACTLY.
 */
method EmitV1(name: string, s: V1Scope, routesInOrder: seq<Route>)
{
  var rows := "";
  for i := 0 to |routesInOrder| {
    var route := routesInOrder[i];
    for j := 0 to 4 {
      var metric: Metric :=
        if j == 0 then MDiscovery
        else if j == 1 then MInvocation
        else if j == 2 then MLoad
        else MSubmittedExposure;
      var token := RouteName(route) + "/" + MetricName(metric) + "/" +
        StateName(RowState(s, route, metric)) + "/" + ReasonName(RowReason(s, route, metric));
      if rows != "" { rows := rows + ";"; }
      rows := rows + token;
    }
  }
  print name, "|", BoolName(WindowComplete(s)), "|", BoolName(ObservedWindowExact(s)), "|",
    BoolName(ObservedSubsetAvailable(s)), "|", rows, "\n";
}

/**
 * Emit ONE canonical DISCOVERY row (ACT-CLINEMM-MPS-05 C1/C4):
 *   name|route/discovery/STATE/REASON
 *
 * The row carries the model's DERIVED discovery coverage for the named route,
 * exercised through the VERIFIED `ApplyDiscovery` transition so the executable
 * oracle genuinely produces the discovery values the correspondence compares.
 */
method EmitDiscovery(name: string, s: V1Scope, route: Route)
{
  print name, "|", RouteName(route), "/discovery/",
    StateName(RowState(s, route, MDiscovery)), "/",
    ReasonName(RowReason(s, route, MDiscovery)), "\n";
}

/**
 * Emit ONE canonical RECEIVED-report coverage row: same token grammar as
 * EmitV1, but the row list is DROPPED when the received report would be
 * unavailable (neither complete nor observed-exact), mirroring production
 * reportFromSnapshot's honest-null rule.
 */
method EmitReceiving(name: string, s: V1Scope, routesInOrder: seq<Route>)
{
  var rows := "";
  if ReportPublishesRows(s) {
    for i := 0 to |routesInOrder| {
      var route := routesInOrder[i];
      for j := 0 to 4 {
        var metric: Metric :=
          if j == 0 then MDiscovery
          else if j == 1 then MInvocation
          else if j == 2 then MLoad
          else MSubmittedExposure;
        var token := RouteName(route) + "/" + MetricName(metric) + "/" +
          StateName(RowState(s, route, metric)) + "/" + ReasonName(RowReason(s, route, metric));
        if rows != "" { rows := rows + ";"; }
        rows := rows + token;
      }
    }
  }
  print name, "|", BoolName(WindowComplete(s)), "|", BoolName(ObservedWindowExact(s)), "|",
    BoolName(ObservedSubsetAvailable(s)), "|", rows, "\n";
}

/**
 * ACT-CLINEMM-MPS-04-C6 (W3/R01) — Emit ONE canonical CONSERVATION row that
 * couples the VERIFIED accounting VALUES with the VERIFIED received-report
 * COVERAGE:
 *   name|published|attempts|selected|distinctLoadedVersions|distinctExposedVersions|uniqueRequests|windowComplete|observedWindowExact|observedSubsetAvailable|rows
 *
 * `published` is `ReportPublishesRows(s)`. When the received report would be
 * unavailable the counts are printed as `null` (never a fabricated zero) and
 * the row list is empty. This is the smallest registered case family that
 * covers an INDEPENDENTLY OBSERVED NONZERO value together with its conserved
 * coverage row, the loss downgrade and the never-observed scope.
 */
method EmitConservation(name: string, log: seq<Event>, s: V1Scope, routesInOrder: seq<Route>)
{
  var a := Fold(EmptyAcc(), S, log);
  var rows := "";
  if ReportPublishesRows(s) {
    for i := 0 to |routesInOrder| {
      var route := routesInOrder[i];
      for j := 0 to 4 {
        var metric: Metric :=
          if j == 0 then MDiscovery
          else if j == 1 then MInvocation
          else if j == 2 then MLoad
          else MSubmittedExposure;
        var token := RouteName(route) + "/" + MetricName(metric) + "/" +
          StateName(RowState(s, route, metric)) + "/" + ReasonName(RowReason(s, route, metric));
        if rows != "" { rows := rows + ";"; }
        rows := rows + token;
      }
    }
  }
  if ReportPublishesRows(s) {
    print name, "|true|", a.attempts, "|", a.selected, "|", |a.loads|, "|",
      |a.exposedByVersion|, "|", |a.exposedRequests|, "|",
      BoolName(WindowComplete(s)), "|", BoolName(ObservedWindowExact(s)), "|",
      BoolName(ObservedSubsetAvailable(s)), "|", rows, "\n";
  } else {
    print name, "|false|null|null|null|null|null|",
      BoolName(WindowComplete(s)), "|", BoolName(ObservedWindowExact(s)), "|",
      BoolName(ObservedSubsetAvailable(s)), "|", rows, "\n";
  }
}

method Main()
{
  // ---- ACT-CLINEMM-MPS-05 C1/C4 — DISCOVERY correspondence (D01-D08) -------
  // Base scope: DIRECT declared-applicable and attached, nothing observed.
  EmitDiscovery("D01", V1Scope({Direct}, {Direct}, {}, map[], {}), Direct);
  // valid (known-empty) observation -> EXACT
  EmitDiscovery("D02",
    ApplyDiscovery(V1Scope({Direct}, {Direct}, {}, map[], {}), DiscReal(Direct, true, false, false)),
    Direct);
  // omitted (bound truncation) -> LOWER BOUND / OMITTED
  EmitDiscovery("D03",
    ApplyDiscovery(V1Scope({Direct}, {Direct}, {}, map[], {}), DiscReal(Direct, true, false, true)),
    Direct);
  // valid then attributable-invalid -> LOWER BOUND / LOST (sticky)
  EmitDiscovery("D04",
    ApplyDiscovery(ApplyDiscovery(V1Scope({Direct}, {Direct}, {}, map[], {}), DiscReal(Direct, true, false, false)),
                   DiscReal(Direct, false, true, false)),
    Direct);
  // invalid then valid -> LOWER BOUND / LOST (later valid retained, never exact)
  EmitDiscovery("D05",
    ApplyDiscovery(ApplyDiscovery(V1Scope({Direct}, {Direct}, {}, map[], {}), DiscReal(Direct, false, true, false)),
                   DiscReal(Direct, true, false, false)),
    Direct);
  // invalid only -> UNAVAILABLE / DISCOVERY_NOT_OBSERVED (never positive empty)
  EmitDiscovery("D06",
    ApplyDiscovery(V1Scope({Direct}, {Direct}, {}, map[], {}), DiscReal(Direct, false, true, false)),
    Direct);
  // valid -> invalid -> valid -> still LOWER BOUND / LOST
  EmitDiscovery("D07",
    ApplyDiscovery(
      ApplyDiscovery(
        ApplyDiscovery(V1Scope({Direct}, {Direct}, {}, map[], {}), DiscReal(Direct, true, false, false)),
        DiscReal(Direct, false, true, false)),
      DiscReal(Direct, true, false, false)),
    Direct);
  // disabled discovery metric dominates a positive observation -> DISABLED
  EmitDiscovery("D08",
    ApplyDiscovery(V1Scope({Direct}, {Direct}, {MetricKey(Direct, MDiscovery)}, map[], {}),
                   DiscReal(Direct, true, false, false)),
    Direct);

  // C01 — the empty observation window: every count is zero and discovery was
  // NOT observed (an unobserved window is never a fabricated zero).
  EmitCase("C01", []);

  // C02 — one SELECTED attempt, no load.
  EmitCase("C02", [Attempt(S, 1, Selected, SomeVersion(V1()))]);

  // C03 — selected attempt + an admitted load of V1.
  EmitCase("C03", [Attempt(S, 1, Selected, SomeVersion(V1())), Load(S, V1())]);

  // C04 — the SAME attempt identity delivered twice: idempotent.
  EmitCase("C04", [Attempt(S, 1, Selected, SomeVersion(V1())),
                   Attempt(S, 1, Selected, SomeVersion(V1()))]);

  // C05 — ONE request exposure carrying V1.
  EmitCase("C05", [Exposure(S, 1, [V1()])]);

  // C06 — ONE request exposure carrying TWO distinct versions: the request is
  // counted ONCE and two distinct versions are exposed.
  EmitCase("C06", [Exposure(S, 1, [V1(), V2()])]);

  // C07 — TWO distinct requests carrying the SAME version: a TRUE UNION.
  EmitCase("C07", [Exposure(S, 1, [V1()]), Exposure(S, 2, [V1()])]);

  // C08 — the SAME request identity delivered twice: idempotent.
  EmitCase("C08", [Exposure(S, 1, [V1()]), Exposure(S, 1, [V1()])]);

  // C09 — an event for a FOREIGN scope is an identity.
  EmitCase("C09", [Attempt(FOREIGN, 1, Selected, SomeVersion(V1())),
                   Exposure(FOREIGN, 1, [V1()]), Load(FOREIGN, V1())]);

  // C10 — discovery (model-facing catalogue metadata) is NOT exposure and NOT
  // a load.
  EmitCase("C10", [Discover(S, {11, 12}, {13})]);

  // C11 — a REFUSED attempt (user-only denial) is an attempt but NOT a load.
  EmitCase("C11", [Attempt(S, 1, DeniedUserOnly, SomeVersion(V1()))]);

  // C12 — a LOAD alone: constructed material, never an exposure.
  EmitCase("C12", [Load(S, V3())]);

  // C13 — two loads of DIFFERENT versions, then a load of the SAME version.
  EmitCase("C13", [Load(S, V1()), Load(S, V2()), Load(S, V1())]);

  // C14..C17 — the coverage partition. A window that was never declared
  // COMPLETE is `unavailable`; a declared, loss-free window is `complete`; a
  // disabled observer is `disabled` (and dominates); one recorded omission
  // downgrades a declared window to `partial` with a non-zero omission count.
  EmitCoverage("C14", false, 0, false);
  EmitCoverage("C15", false, 0, true);
  EmitCoverage("C16", true, 0, true);
  EmitCoverage("C17", false, 1, true);

  // C18 — a RETIRED scope: the frozen receipt is immune to a late stream.
  EmitFrozen("C18",
    [Attempt(S, 1, Selected, SomeVersion(V1())), Load(S, V1()), Exposure(S, 1, [V1()])],
    [Attempt(S, 2, Selected, SomeVersion(V2())), Exposure(S, 2, [V2()]), Load(S, V2())]);

  // C19 — a scope retired with NO observation: a late stream cannot create one.
  EmitFrozen("C19", [],
    [Attempt(S, 1, Selected, SomeVersion(V1())), Exposure(S, 1, [V1()])]);

  // ---- C5/W3 — the reduced V1 route/metric coverage contract --------------

  // V01 — DIRECT only, observer attached, no loss: every metric EXACT and the
  // window is complete.
  EmitV1("V01", V1Scope({Direct}, {Direct}, {}, map[], {}), [Direct]);

  // V02 — trusted-user route attached: SUBMITTED EXPOSURE is UNAVAILABLE with
  // its explicit reason, so the GLOBAL window can never complete, yet the
  // observable window is exact and a useful subset is available.
  EmitV1("V02", V1Scope({UserExpansion}, {UserExpansion}, {}, map[], {}), [UserExpansion]);

  // V03 — BOTH routes attached (mixed): global window still NOT complete.
  EmitV1("V03", V1Scope({Direct, UserExpansion}, {Direct, UserExpansion}, {}, map[], {}),
    [Direct, UserExpansion]);

  // V04 — DIRECT submitted-exposure LOSS: OBSERVED LOWER BOUND, never exact.
  EmitV1("V04",
    V1Scope({Direct}, {Direct}, {}, map[MetricKey(Direct, MSubmittedExposure) := SubmissionDigestLoss], {}),
    [Direct]);

  // V05 — trusted-user route NOT attached: UNAVAILABLE, no subset.
  EmitV1("V05", V1Scope({UserExpansion}, {}, {}, map[], {}), [UserExpansion]);

  // V06 — a positively DISABLED metric dominates.
  EmitV1("V06",
    V1Scope({Direct}, {Direct}, {MetricKey(Direct, MSubmittedExposure)}, map[], {}),
    [Direct]);

  // ---- C5/W3 — CONNECTED RECEIVING correspondence (host-owned cut) --------
  // The host path declares BOTH applicable routes; the runner drives the REAL
  // cutHostSkillExposureReportForSession and compares the RECEIVED report's
  // metricCoverage against these oracle rows.

  // R01 — host declares both routes, attach both, no loss.
  EmitReceiving("R01", V1Scope({Direct, UserExpansion}, {Direct, UserExpansion}, {}, map[], {}),
    [Direct, UserExpansion]);

  // R02 — host declares both routes, attach DIRECT only (trusted route unattached).
  EmitReceiving("R02", V1Scope({Direct, UserExpansion}, {Direct}, {}, map[], {}),
    [Direct, UserExpansion]);

  // R03 — host declares both routes, attach both, DIRECT submitted-exposure loss.
  EmitReceiving("R03",
    V1Scope({Direct, UserExpansion}, {Direct, UserExpansion}, {},
      map[MetricKey(Direct, MSubmittedExposure) := SubmissionDigestLoss], {}),
    [Direct, UserExpansion]);

  // ---- C6/R01 — P01-P06 CONSERVATION correspondence (values + coverage) ----

  // P01 — DIRECT observed (1 attempt selected + load + proven submission);
  // user-expansion route declared but NOT attached. The nonzero direct value
  // AND its EXACT coverage row are conserved.
  EmitConservation("P01",
    [Attempt(S, 1, Selected, SomeVersion(V1())), Load(S, V1()), Exposure(S, 1, [V1()])],
    V1Scope({Direct, UserExpansion}, {Direct}, {}, map[], {}),
    [Direct, UserExpansion]);

  // P02 — TRUSTED expansion attached + DIRECT observations, DIRECT submission
  // LOSS: only that metric downgrades to a LOWER BOUND; the rest survives.
  EmitConservation("P02",
    [Attempt(S, 1, Selected, SomeVersion(V1())), Load(S, V1()), Exposure(S, 1, [V1()])],
    V1Scope({Direct, UserExpansion}, {Direct, UserExpansion}, {},
      map[MetricKey(Direct, MSubmittedExposure) := SubmissionDigestLoss], {}),
    [Direct, UserExpansion]);

  // P03 — one positively EXACT (zero-invocation) metric beside a DISABLED
  // metric and an UNATTACHED route: the exact zero is only claimed where the
  // metric is EXACT; the surviving load/exposure value is kept.
  EmitConservation("P03",
    [Load(S, V1()), Exposure(S, 1, [V1()])],
    V1Scope({Direct, UserExpansion}, {Direct}, {MetricKey(Direct, MDiscovery)}, map[], {}),
    [Direct, UserExpansion]);

  // P04 — DUPLICATE identities + unattached route: no inflation, no inference.
  EmitConservation("P04",
    [Attempt(S, 1, Selected, SomeVersion(V1())), Load(S, V1()), Exposure(S, 1, [V1()]),
     Attempt(S, 1, Selected, SomeVersion(V1())), Exposure(S, 1, [V1()])],
    V1Scope({Direct, UserExpansion}, {Direct}, {}, map[], {}),
    [Direct, UserExpansion]);

  // P05 — NEVER observed scope: the report is unavailable and carries NO
  // synthetic counts (null, never zero).
  EmitConservation("P05", [], V1Scope({}, {}, {}, map[], {}), []);

  // P06 — healthy DIRECT + TRUSTED window: the C5 observed-subset result stays
  // (trusted-user submitted exposure explicitly UNAVAILABLE in V1).
  EmitConservation("P06",
    [Attempt(S, 1, Selected, SomeVersion(V1())), Load(S, V1()), Exposure(S, 1, [V1()])],
    V1Scope({Direct, UserExpansion}, {Direct, UserExpansion}, {}, map[], {}),
    [Direct, UserExpansion]);
}
