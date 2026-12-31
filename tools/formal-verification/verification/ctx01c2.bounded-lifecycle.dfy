// ACT-CLINEMM-CTX-01-C2 — BOUNDED LIFECYCLE, RETENTION AND AUTHORITATIVE ADMISSION
//
// WHY THIS FILE EXISTS. The C1 model proves `F01_RetiredSubjectIgnoresLateIntake`
// against `Registry = map<ScopeId, Lifecycle>`, i.e. an IDEAL UNBOUNDED
// retirement map that retains every retired identity forever. Production keeps
// only BOUNDED caches (MAX_RETIRED_SCOPES 1024, MAX_TERMINAL_SNAPSHOTS 256) and
// therefore FORGETS. A theorem about a map production does not keep proves
// nothing about the bounded system.
//
// This module models the ACTUAL C2 admission authority (production `liveScopes`:
// an owner-administered entry that exists only while the incarnation is LIVE and
// carries the `lostEvidence` marker) beside the bounded caches, and proves:
//   C2-F01  a CLOSED incarnation cannot reopen or republish after ANY cache
//           eviction — the caches are not the authority;
//   C2-F02  lost accounting never becomes complete and the loss marker survives
//           cache eviction, while a FRESH independently authorised incarnation
//           can still admit;
//   C2-F03  overall completeness requires positive, authorised admission.
//
// TRUSTED HOST FACT (declared, not silently assumed): `Authorise` is an OWNER
// action. Its only production caller is the receiving seam (the accepted
// turn-start occurrence in `SdkSessionEventCoordinator`), established by the
// executable seam witnesses. This model takes authorisation as an INPUT and
// proves what follows from it.

type ScopeId = nat

/** The owner-side admission authority for ONE incarnation. */
datatype Authority = Unauthorised | Authorised(lostEvidence: bool)

type AuthorityMap = map<ScopeId, Authority>

/** Bound on simultaneously LIVE authorised scopes (production MAX_LIVE_AUTHORISATIONS). */
const AUTH_BOUND: nat := 4096

/** Bounded caches — optimisations, NEVER authority. */
const RETIRED_BOUND: nat := 1024
const SNAPSHOT_BOUND: nat := 256

/**
 * The bounded observational registry. Only `auth` decides admission.
 * `requests` is the admitted-occurrence count; `retired` and `snapshots` are
 * the bounded caches production keeps for reporting and idempotent recut.
 */
datatype Registry = Registry(
  requests: map<ScopeId, nat>,
  auth: AuthorityMap,
  retired: set<ScopeId>,
  snapshots: map<ScopeId, nat>
)

/** Whether the OWNER currently authorises this incarnation's observational scope. */
predicate IsAuthorised(reg: Registry, s: ScopeId)
{
  s in reg.auth && reg.auth[s].Authorised?
}

/** The authority-borne evidence-loss marker for a scope. */
predicate LostEvidence(reg: Registry, s: ScopeId)
{
  IsAuthorised(reg, s) && reg.auth[s].lostEvidence
}

/** C2-F01 — the OWNER authorises a NEW incarnation. The ONLY way an entry is created. */
function Authorise(reg: Registry, s: ScopeId, lost: bool): Registry
  requires s !in reg.auth
  requires |reg.auth| < AUTH_BOUND
{
  reg.(auth := reg.auth[s := Authorised(lost)])
}

/** Closing an incarnation removes its authority (the production terminal cut). */
function Close(auth: AuthorityMap, s: ScopeId): AuthorityMap
{
  auth - {s}
}

/**
 * Authoritative admission: a scope WITHOUT a live authority entry is REFUSED
 * and the registry is UNCHANGED. No bounded cache participates.
 */
function Admit(reg: Registry, s: ScopeId): Registry
{
  if IsAuthorised(reg, s) then
    if s in reg.requests then reg.(requests := reg.requests[s := reg.requests[s] + 1])
    else reg.(requests := reg.requests[s := 1])
  else reg
}

/** The terminal cut: close the incarnation and record the bounded caches. */
function Cut(reg: Registry, s: ScopeId): Registry
{
  var frozen := if s in reg.requests then reg.requests[s] else 0;
  reg.(auth := Close(reg.auth, s),
       retired := reg.retired + {s},
       snapshots := reg.snapshots[s := frozen])
}

/**
 * Every AUTHORITY entry that is still AUTHORISED becomes a LOST-EVIDENCE entry.
 * Mirrors production: when a live accumulator is evicted under registry
 * pressure, `live.lostEvidence` is set on the authority entry — the evidence is
 * lost, the admission authority SURVIVES.
 */
function MarkAllLost(auth: AuthorityMap): AuthorityMap
{
  map s | s in auth :: s := (if auth[s].Authorised? then Authorised(true) else auth[s])
}

/**
 * ALL bounded caches AND the live registry are FORGOTTEN (the real eviction
 * boundary, D01/D02): retired markers, retained terminal snapshots and live
 * admitted counts are dropped. The AUTHORITY entries SURVIVE and their loss is
 * recorded — production evicts the accumulator on bounded-registry pressure and
 * marks `lostEvidence` on the authority entry, never the other way round.
 */
function EvictCaches(reg: Registry): Registry
{
  reg.(retired := {}, snapshots := map[], requests := map[], auth := MarkAllLost(reg.auth))
}

/** The live count of ONE scope (0 when absent). */
function ReadCount(reg: Registry, s: ScopeId): nat
{
  if s in reg.requests then reg.requests[s] else 0
}

/**
 * The REPORTED count projection — the production RESOLUTION order: a retained
 * TERMINAL snapshot is reported; otherwise a LIVE authorised scope reports its
 * admitted count; otherwise the scope is observationally unavailable (0).
 */
function ReportedCount(reg: Registry, s: ScopeId): nat
{
  if s in reg.snapshots then reg.snapshots[s]
  else if IsAuthorised(reg, s) then ReadCount(reg, s)
  else 0
}

/** Overall completeness: authorised, not evidence-lost, at least one admitted observation. */
predicate Complete(reg: Registry, s: ScopeId)
{
  IsAuthorised(reg, s) && !reg.auth[s].lostEvidence && s in reg.requests && reg.requests[s] > 0
}

// ---------------------------------------------------------------------------
// C2-F01 — a CLOSED incarnation cannot reopen, whatever the caches forget
// ---------------------------------------------------------------------------

/** D01: after the cut AND the eviction of BOTH bounded caches, admission is identity. */
lemma C2_F01_ClosedCannotReopenAfterCacheEviction(reg: Registry, s: ScopeId)
  ensures Admit(EvictCaches(Cut(reg, s)), s) == EvictCaches(Cut(reg, s))
{
  assert !IsAuthorised(EvictCaches(Cut(reg, s)), s);
}

/**
 * D01: after the cut AND the eviction of the bounded caches AND the live
 * registry, a late delivery can neither restore nor rewrite the reported
 * count of the closed incarnation (the projection stays exactly 0).
 */
lemma C2_F01_EvictedCountCannotBeRestored(reg: Registry, s: ScopeId)
  ensures ReportedCount(Admit(EvictCaches(Cut(reg, s)), s), s) ==
    ReportedCount(EvictCaches(Cut(reg, s)), s)
{
  assert !IsAuthorised(EvictCaches(Cut(reg, s)), s);
}

/** The retirement MARKER cache is not the authority: forgetting it alone does not reopen. */
lemma C2_F01_RetiredMarkerNotAuthority(reg: Registry, s: ScopeId)
  ensures IsAuthorised(reg.(retired := {}, snapshots := reg.snapshots), s) == IsAuthorised(reg, s)
{
}

/** The SNAPSHOT cache is not the authority: forgetting it alone does not reopen. */
lemma C2_F01_SnapshotCacheNotAuthority(reg: Registry, s: ScopeId)
  ensures IsAuthorised(reg.(snapshots := map[]), s) == IsAuthorised(reg, s)
{
}

/** The authorisation bound is respected (boundedness conservation). */
lemma C2_F01_AuthorisationRespectsBound(reg: Registry, s: ScopeId, lost: bool)
  requires s !in reg.auth
  requires |reg.auth| < AUTH_BOUND
  ensures |Authorise(reg, s, lost).auth| == |reg.auth| + 1
  ensures |Authorise(reg, s, lost).auth| <= AUTH_BOUND
{
}

// ---------------------------------------------------------------------------
// C2-F02 — lost evidence never becomes complete; a FRESH incarnation still can
// ---------------------------------------------------------------------------

/** D02: an evidence-lost live scope is NEVER complete, however many samples arrive. */
lemma C2_F02_LostEvidenceNeverComplete(reg: Registry, s: ScopeId)
  requires LostEvidence(reg, s)
  ensures !Complete(reg, s)
{
}

/** D02: evicting every bounded cache leaves the authority and the loss marker intact. */
lemma C2_F02_LossSurvivesCacheEviction(reg: Registry, s: ScopeId)
  requires IsAuthorised(reg, s)
  ensures IsAuthorised(EvictCaches(reg), s)
  ensures EvictCaches(reg).auth[s] == Authorised(true)
  ensures LostEvidence(reg, s) ==> LostEvidence(EvictCaches(reg), s)
{
}

/** D02: loss degrades completeness but never blocks admission — the count still grows. */
lemma C2_F02_LostScopeStillAdmits(reg: Registry, s: ScopeId)
  requires IsAuthorised(reg, s)
  ensures IsAuthorised(Admit(reg, s), s)
{
}

/** A FRESH independently authorised incarnation (clean authority) can admit and complete. */
lemma C2_F02_FreshAuthorisedIncarnationAdmits(reg: Registry, s: ScopeId)
  requires s !in reg.auth
  requires s !in reg.requests
  requires |reg.auth| < AUTH_BOUND
  ensures IsAuthorised(Authorise(reg, s, false), s)
  ensures Admit(Authorise(reg, s, false), s).requests[s] == 1
  ensures Complete(Admit(Authorise(reg, s, false), s), s)
{
}

/** A fresh incarnation NEVER inherits a foreign incarnation's admitted count. */
lemma C2_F02_FreshIncarnationNoStaleFacts(reg: Registry, s: ScopeId, latest: ScopeId)
  requires s != latest
  requires latest !in reg.auth
  requires latest !in reg.requests
  requires |reg.auth| < AUTH_BOUND
  ensures Admit(Authorise(reg, latest, false), latest).requests[latest] == 1
  ensures s in reg.requests ==> Admit(Authorise(reg, latest, false), latest).requests[s] == reg.requests[s]
{
}

// ---------------------------------------------------------------------------
// C2-F03 — completeness requires positive, authorised admission
// ---------------------------------------------------------------------------

/** An UNAUTHORISED scope is never complete and never gains a count (D03 identity gate). */
lemma C2_F03_UnauthorisedNeverComplete(reg: Registry, s: ScopeId)
  requires !IsAuthorised(reg, s)
  ensures !Complete(reg, s)
  ensures Admit(reg, s) == reg
{
}

/** A scope with NO positively admitted observation is never complete (no fabricated zero). */
lemma C2_F03_NoAdmittedObservationNeverComplete(reg: Registry, s: ScopeId)
  requires s !in reg.requests || reg.requests[s] == 0
  ensures !Complete(reg, s)
{
}

// ---------------------------------------------------------------------------
// C2-F04 — cumulative expenditure completeness needs continuity and a final
// ---------------------------------------------------------------------------

/** The cumulative reported-input sequence DECREASED somewhere (a reset / new epoch). */
function Decreased(sequence: seq<nat>): bool
{
  exists i :: 0 <= i < |sequence| - 1 && sequence[i] > sequence[i + 1]
}

/**
 * Reported-input coverage is `available` ONLY when the sequence is non-empty,
 * the FINAL occurrence reported its own cumulative value, the sequence did not
 * decrease (no reset / incompatible epoch) and nothing was lost.
 */
predicate ReportedAvailable(sequence: seq<nat>, finalKnown: bool, lost: bool)
{
  |sequence| > 0 && finalKnown && !Decreased(sequence) && !lost
}

/** D04: a MISSING final cumulative observation is never an exact total. */
lemma C2_F04_MissingFinalNotExact(sequence: seq<nat>, finalKnown: bool, lost: bool)
  requires !finalKnown
  ensures !ReportedAvailable(sequence, finalKnown, lost)
{
}

/** D05: a DECREASING / reset cumulative sequence is never an exact total. */
lemma C2_F04_DecreasedNotExact(sequence: seq<nat>, finalKnown: bool, lost: bool)
  requires Decreased(sequence)
  ensures !ReportedAvailable(sequence, finalKnown, lost)
{
}

/** A positive measured ZERO is a real value (not `unavailable`). */
lemma C2_F04_PositiveZeroIsMeasured(sequence: seq<nat>, lost: bool)
  requires |sequence| == 1 && sequence[0] == 0
  requires !lost
  ensures ReportedAvailable(sequence, true, lost)
{
}

/** A monotone increasing sequence with a known final stays exact. */
lemma C2_F04_MonotoneStaysExact(sequence: seq<nat>, lost: bool)
  requires !Decreased(sequence)
  requires |sequence| > 0
  requires !lost
  ensures ReportedAvailable(sequence, true, lost)
{
}

// ---------------------------------------------------------------------------
// C2-F05 — denominator/model/request association and safe percentage
// ---------------------------------------------------------------------------

/** The overflow-safe FLOORED percentage (mirrors production occupancyPercentage). */
function Percentage(value: nat, denominator: nat): nat
{
  if denominator == 0 then 0
  else (value / denominator) * 100 + ((value % denominator) * 100) / denominator
}

/** ONE request-bound occupancy reading: its OWN value, model and denominator. */
datatype OccupancyReading =
  | OccupancyKnown(value: nat, model: nat, denominator: nat)
  | OccupancyUnknown

/** A percentage is rendered ONLY when the reading is known AND a denominator exists. */
predicate HasPercentage(reading: OccupancyReading)
{
  reading.OccupancyKnown? && reading.denominator > 0
}

/** The percentage of ONE reading uses THAT reading's own denominator (no mixing). */
function ReadingPercentage(reading: OccupancyReading): nat
{
  match reading
  case OccupancyKnown(v, m, d) => if d > 0 then Percentage(v, d) else 0
  case OccupancyUnknown => 0
}

/** An UNKNOWN reading (or a missing denominator) renders NO percentage and NO bar. */
lemma C2_F05_UnknownOrAbsentDenominatorNoPercentage()
  ensures !HasPercentage(OccupancyUnknown)
{
}

lemma C2_F05_AbsentDenominatorNoPercentage(v: nat, m: nat)
  ensures !HasPercentage(OccupancyKnown(v, m, 0))
  ensures ReadingPercentage(OccupancyKnown(v, m, 0)) == 0
{
}

/** The percentage is a function of the SAME reading's denominator, not another's. */
lemma C2_F05_DenominatorAssociationDiscriminates(v: nat, m: nat, d1: nat, d2: nat)
  requires d1 > 0 && d2 > 0
  requires Percentage(v, d1) != Percentage(v, d2)
  ensures ReadingPercentage(OccupancyKnown(v, m, d1)) != ReadingPercentage(OccupancyKnown(v, m, d2))
{
}

// ---------------------------------------------------------------------------
// C2-F06 — purity, idempotent cut, bounded resources
// ---------------------------------------------------------------------------

/** A terminal cut is IDEMPOTENT: a repeated cut cannot change the outcome. */
lemma C2_F06_CutIdempotent(reg: Registry, s: ScopeId)
  ensures Cut(Cut(reg, s), s) == Cut(reg, s)
{
}

/** A cut never GROWS the authority set (bounded resources conserved). */
lemma C2_F06_CutNeverGrowsAuthority(reg: Registry, s: ScopeId)
  ensures |Cut(reg, s).auth| <= |reg.auth|
{
}

/** Reading then cutting yields the SAME frozen count as cutting alone. */
lemma C2_F06_ReadCommutesWithCut(reg: Registry, s: ScopeId)
  ensures ReadCount(Cut(reg, s), s) == ReadCount(reg, s)
{
}

/** Admission never grows the authority set (it never authorises anything). */
lemma C2_F06_AdmitNeverGrowsAuthority(reg: Registry, s: ScopeId)
  ensures |Admit(reg, s).auth| == |reg.auth|
{
}
