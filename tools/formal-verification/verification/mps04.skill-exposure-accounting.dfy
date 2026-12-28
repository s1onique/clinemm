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
