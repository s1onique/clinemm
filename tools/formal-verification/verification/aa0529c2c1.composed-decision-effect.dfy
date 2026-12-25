// ACT-CLINEMM-AA-05-29-C2-C1-CONTINUATION-01 (W2).
//
// ADDITIVE composed successor model. INCLUDES the parent decision model
// (aa0529c2.publication-authority-and-receipt-integrity.dfy, byte-preserved and
// unmodified) and adds the COMPOSED decision/effect and bounded-scan relations.
//
// SUPERSEDED OBLIGATIONS (named):
//   * parent `ArtifactsCreated(d)` and `lemma RefusalCreatesNothing`
//   are a DECISION-ONLY effect projection equating every refusal with zero
//   created artifacts. That projection is UNSOUND wrt actual storage effects: a
//   refusal that FOLLOWS a leaf creation — an oversize post-commit readback (R6)
//   is the canonical case — leaves an owned residual receipt on disk even though
//   the decision is `Refused`. This model SUPERSEDES those obligations with a
//   COMPOSED relation that models the created effect SEPARATELY from the
//   decision and NEVER infers zero effect from non-success.
//
// PROPERTY FAMILIES (composed C2-F1..F6):
//   F1 independent grant + observation at use/commit; absent/stale/revoked/
//      cancelled denied with NO storage effect; supported fixture reachable
//   F2 validated persisted candidate; tamper/malformed/oversize rejected;
//      oversize AFTER creation fails with NO success but MAY retain accounted
//      bytes bounded by the receipt budget; a digest is not authority
//   F3 stable invocation identity; replay/conflict create NOTHING; replay
//      preserves the original observation and never grows occupancy
//   F4 unsupported/lost containment withholds write AND replay before storage;
//      created effect is zero for every pre-mutation denial; the supported
//      fixture relation is conditional (an external premise)
//   F5 the BOUNDED SCAN TRANSITION (ReadEntry / ReadEof / ReadFail over a budget
//      of MAX+1 = 33 reads): EOF observed within budget iff complete on a stable
//      inventory premise; no capacity from an exhausted prefix, missing EOF or
//      failed scan; exact count/byte accumulation; below-cap admission; at/over
//      cap denial; retained partials are counted (no false reset on restart)
//   F6 pre-mutation denial creates nothing vs post-creation failure may leave a
//      bounded residual; no false success; frozen corpus conserved
//
// TRUSTED EXTERNAL BOUNDARY (declared, NOT proved): host ingress (session read
// authority, active-owner resolver, workspace trust, evidence-location grant);
// filesystem/OS descriptor semantics (O_CREAT|O_EXCL refuses an existing entry,
// fstat type/nlink/size truthful, O_NOFOLLOW refuses a symlink); the SUPPORTED
// storage-incarnation stability premise; descriptor identity, epochs and sha256
// collision-resistance. The native iterator ORDER and an atomic filesystem
// snapshot are NOT proved: the scan's read sequence is an external input to this
// model. The ordinary route answers `Unsupported`, modelled separately from the
// conditional positive fixture relation.

include "aa0529c2.publication-authority-and-receipt-integrity.dfy"

// ---------------------------------------------------------------------------
// The CREATED EFFECT, modeled separately from the decision.
// ---------------------------------------------------------------------------
datatype Residue =
  | NoResidue
  | Residue(bytes: nat) // an owned leaf occupying `bytes` bytes (0..receiptBytes)

function ResidueCount(r: Residue): nat {
  match r
  case NoResidue => 0
  case Residue(_) => 1
}

function ResidueBytes(r: Residue): nat {
  match r
  case NoResidue => 0
  case Residue(b) => b
}

// ---------------------------------------------------------------------------
// The EXECUTION PHASE of the storage commit, separate from the decision.
// ---------------------------------------------------------------------------
datatype Phase =
  | PreMutation              // refused BEFORE any leaf creation
  | ReplayNoCreate           // existing receipt branch, nothing new written
  | CreatedLeaf(bytes: nat)  // a leaf was CREATED, occupying `bytes` bytes

function ResidueOf(p: Phase): Residue {
  match p
  case PreMutation => NoResidue
  case ReplayNoCreate => NoResidue
  case CreatedLeaf(b) => Residue(b)
}

// The preamble gates that run BEFORE the storage relation in `Decide`.
predicate PreambleOK(m: ModInput) {
  m.req.closedShape && m.req.operationIdPresent
    && !m.ctx.cancelled
    && m.containment == Supported
    && m.obs.present && m.obs.live
    && GrantCovers(m.grant, m.principal, m.containment, m.dest)
    && m.grant.revision == m.commitGrantRevision
    && m.obsComplete && m.subjectValid
    && m.receiptBytes <= MaxReceiptBytes()
}

// The admission gates inside `DecideStorage` before the replay/create branch:
// a complete exact scan, count/byte capacity and the in-flight guard.
predicate StorageGatesOK(m: ModInput) {
  ScanComplete(m.scan)
    && ScanCount(m.scan) < MaxPublications()
    && ScanBytes(m.scan) + m.receiptBytes <= MaxTotalRetainedBytes()
    && !m.inflightHeld
}

// Fresh-create phase consistency: which execution phase is physically possible
// for each write outcome on the `ExistingAbsent` path. `WWriteFailed` may be an
// open failure (PreMutation) OR a write-after-create failure leaving an owned
// EMPTY / PARTIAL / FULL residual; every other outcome is deterministic.
predicate FreshCreatePhaseConsistent(m: ModInput, p: Phase) {
  match m.writeOutcome
  case WOk => p == CreatedLeaf(m.receiptBytes)
  case WReadbackMismatch => p == CreatedLeaf(m.receiptBytes)
  case WReadbackOversize => p == CreatedLeaf(m.receiptBytes)
  case WWriteFailed =>
    (match p
     case PreMutation => true
     case CreatedLeaf(b) => b <= m.receiptBytes
     case ReplayNoCreate => false)
  case WCollision => p == PreMutation
  case WSymlink => p == PreMutation
  case WHardLink => p == PreMutation
  case WIncarnationLost => p == PreMutation
  case WPersistedOversize => p == PreMutation
  case WPersistedIntegrity => p == PreMutation
}

predicate PhaseConsistent(m: ModInput, p: Phase) {
  if !PreambleOK(m) then p == PreMutation
  else if !StorageGatesOK(m) then p == PreMutation
  else if m.existing.ExistingPresent? then p == ReplayNoCreate
  else FreshCreatePhaseConsistent(m, p)
}

// ---------------------------------------------------------------------------
// The COMPOSED outcome: decision (from the reused parent relation) paired with
// the CREATED EFFECT. Non-success never implies zero residue.
// ---------------------------------------------------------------------------
datatype Composed = Composed(decision: Decision, residue: Residue)

function Compose(m: ModInput, p: Phase): Composed {
  Composed(Decide(m), ResidueOf(p))
}

// ===========================================================================
// C2-F5 — THE BOUNDED SCAN TRANSITION MODEL
// ===========================================================================
//
// The retention inventory is a bounded read sequence of MAX+1 = 33 `readSync`
// calls. Each call yields one of three transitions:
//
//   ReadEntry(isRetained, size) — a directory entry; only a name matching the
//                                 fixed receipt grammar accumulates count/bytes
//   ReadEof                     — end-of-directory marker: the inventory is EXACT
//   ReadFail                    — a read/stat failure: the inventory is UNAVAILABLE
//
// The sequence order is EXTERNAL (the native iterator order, not proved here).
// What is proved: a count/byte summary is a capacity fact ONLY when a ReadEof
// was actually observed WITHIN the budget; an exhausted prefix with no observed
// EOF is INCOMPLETE and never capacity; a failure is UNAVAILABLE and never zero.

datatype ScanEvent =
  | ReadEntry(isRetained: bool, size: nat)
  | ReadEof
  | ReadFail

const SCAN_BUDGET: nat := 33 // MaxPublications() + 1

/** Fuel-bounded transition: consume `events[0..budget)` up to the first Eof/Fail. */
function ScanStep(events: seq<ScanEvent>, budget: nat, count: nat, bytes: nat): Scan
  decreases budget
{
  if budget == 0 then ScanIncomplete(count, bytes)
  else if |events| == 0 then ScanIncomplete(count, bytes)
  else
    match events[0]
    case ReadEof => ScanExact(count, bytes)
    case ReadFail => ScanFailed
    case ReadEntry(isRetained, size) =>
      if isRetained then ScanStep(events[1..], budget - 1, count + 1, bytes + size)
      else ScanStep(events[1..], budget - 1, count, bytes)
}

function RunBoundedScan(events: seq<ScanEvent>): Scan {
  ScanStep(events, SCAN_BUDGET, 0, 0)
}

/**
 * C2-F5: a COMPLETE scan (ScanExact) is possible ONLY when a ReadEof was
 * actually OBSERVED within the budget. No capacity fact from an exhausted
 * prefix, a missing EOF or a failure.
 */
lemma ScanExactWitnessesObservedEof(events: seq<ScanEvent>, budget: nat, count: nat, bytes: nat)
  requires ScanStep(events, budget, count, bytes).ScanExact?
  ensures exists k :: 0 <= k < budget && k < |events| && events[k] == ReadEof
  decreases budget
{
  if budget == 0 || |events| == 0 {
    assert ScanStep(events, budget, count, bytes) == ScanIncomplete(count, bytes);
  } else if events[0].ReadEof? {
    assert events[0] == ReadEof;
  } else if events[0].ReadFail? {
    assert ScanStep(events, budget, count, bytes) == ScanFailed;
  } else {
    assert events[0].ReadEntry?;
    var isR := events[0].isRetained;
    var sz := events[0].size;
    if isR {
      ScanExactWitnessesObservedEof(events[1..], budget - 1, count + 1, bytes + sz);
    } else {
      ScanExactWitnessesObservedEof(events[1..], budget - 1, count, bytes);
    }
    var k' :| 0 <= k' < budget - 1 && k' < |events[1..]| && events[1..][k'] == ReadEof;
    assert 1 + k' < budget && 1 + k' < |events| && events[1 + k'] == ReadEof;
  }
}

/** A complete scan is EXACT: an observed EOF inside the budget. */
lemma NoObservedEofIsNeverExact(events: seq<ScanEvent>, budget: nat, count: nat, bytes: nat)
  requires forall k :: 0 <= k < |events| && k < budget ==> events[k].ReadEntry?
  ensures !ScanStep(events, budget, count, bytes).ScanExact?
  ensures ScanStep(events, budget, count, bytes).ScanIncomplete?
  decreases budget
{
  if budget == 0 || |events| == 0 {
    assert ScanStep(events, budget, count, bytes) == ScanIncomplete(count, bytes);
  } else {
    assert events[0].ReadEntry?;
    if events[0].isRetained {
      NoObservedEofIsNeverExact(events[1..], budget - 1, count + 1, bytes + events[0].size);
    } else {
      NoObservedEofIsNeverExact(events[1..], budget - 1, count, bytes);
    }
  }
}

/** A scan that observes a failure BEFORE any EOF is UNAVAILABLE, never exact. */
lemma ObservedFailureIsUnavailable(events: seq<ScanEvent>, budget: nat, count: nat, bytes: nat)
  requires budget > 0 && |events| > 0 && events[0] == ReadFail
  ensures ScanStep(events, budget, count, bytes) == ScanFailed
{
}

/** Accumulation: a retained entry contributes exactly 1 to count and its size to bytes. */
lemma RetainedEntryAccumulates(size: nat, rest: seq<ScanEvent>)
  requires SCAN_BUDGET > 0
  ensures ScanStep([ReadEntry(true, size)] + rest, SCAN_BUDGET, 0, 0) ==
          ScanStep(rest, SCAN_BUDGET - 1, 1, size)
{
}

/** An unrelated entry is scan WORK but contributes nothing to occupancy. */
lemma UnrelatedEntryDoesNotAccumulate(size: nat, rest: seq<ScanEvent>)
  requires SCAN_BUDGET > 0
  ensures ScanStep([ReadEntry(false, size)] + rest, SCAN_BUDGET, 0, 0) ==
          ScanStep(rest, SCAN_BUDGET - 1, 0, 0)
{
}

/** EOF inside budget => EXACT with the accumulated count/bytes. */
lemma ObservedEofIsExact(prefix: seq<ScanEvent>, budget: nat, count: nat, bytes: nat)
  requires |prefix| < budget
  requires forall k :: 0 <= k < |prefix| ==> prefix[k].ReadEntry?
  ensures ScanStep(prefix + [ReadEof], budget, count, bytes).ScanExact?
  decreases |prefix|
{
  if |prefix| == 0 {
    assert (prefix + [ReadEof])[0] == ReadEof;
  } else {
    assert (prefix + [ReadEof])[0] == prefix[0];
    assert prefix[0].ReadEntry?;
    if prefix[0].isRetained {
      ObservedEofIsExact(prefix[1..], budget - 1, count + 1, bytes + prefix[0].size);
    } else {
      ObservedEofIsExact(prefix[1..], budget - 1, count, bytes);
    }
    assert (prefix + [ReadEof])[1..] == prefix[1..] + [ReadEof];
  }
}

/** EOF inside SCAN_BUDGET => EXACT (the budget the production scan actually has). */
lemma ObservedEofWithinBudgetIsExact(prefix: seq<ScanEvent>, count: nat, bytes: nat)
  requires |prefix| < SCAN_BUDGET
  requires forall k :: 0 <= k < |prefix| ==> prefix[k].ReadEntry?
  ensures ScanStep(prefix + [ReadEof], SCAN_BUDGET, count, bytes).ScanExact?
{
  ObservedEofIsExact(prefix, SCAN_BUDGET, count, bytes);
}

/** The bounded scan is total: it always yields one of the three outcomes. */
lemma BoundedScanIsTotal(events: seq<ScanEvent>)
  ensures RunBoundedScan(events).ScanExact? || RunBoundedScan(events).ScanIncomplete?
    || RunBoundedScan(events) == ScanFailed
{
}

// ===========================================================================
// Composed C2-F1..F6 obligation lemmas
// ===========================================================================

/** A verified positive fixture baseline: authorized, supported, exact inventory
 *  under cap. `receiptBytes` is the receipt the host produced (1323 in fixtures). */
function PosBase(scan: Scan, existing: Existing, wo: WriteOutcome): ModInput {
  ModInput(
    Request(true, true), Context(false), Supported, ObsAuthority(true, true),
    Principal("s", "t", "s"),
    Grant(true, true, true, true, "s", "t", "s", 7, 1), 1,
    Destination(true, true, 7),
    true, true, 1323, existing, scan, false, wo)
}

/** C2-F6 / C2-F4. A refusal BEFORE storage mutation (denied authority /
 *  containment / observation / pre-storage gate) creates NOTHING. */
lemma PreMutationDeniedCreatesNothing(m: ModInput, p: Phase)
  requires PhaseConsistent(m, p)
  requires !PreambleOK(m)
  ensures ResidueOf(p) == NoResidue
{
}

/** C2-F4. An unsupported containment premise denies BOTH storage paths before
 *  any authority resolution, and creates nothing. */
lemma UnsupportedWithholdsBothAndCreatesNothing(m: ModInput, p: Phase)
  requires PhaseConsistent(m, p)
  requires m.containment == Unsupported
  ensures ResidueOf(p) == NoResidue
  ensures !Compose(m, p).decision.Published?
{
  if !PreambleOK(m) {
  } else {
    assert m.containment == Supported;
  }
}

/** C2-F1. Publication requires an INDEPENDENT covering grant; the observation
 *  authority alone confers nothing (reuses the parent relation via `Decide`). */
lemma ComposedGrantRequired(m: ModInput, p: Phase)
  requires PhaseConsistent(m, p)
  requires Compose(m, p).decision.Published?
  ensures GrantCovers(m.grant, m.principal, m.containment, m.dest)
{
  if !PreambleOK(m) {
  } else if !StorageGatesOK(m) {
  } else if m.existing.ExistingPresent? {
  } else {
  }
}

/** C2-F3. A replay/conflict is on the `ReplayNoCreate` phase: it creates NO new
 *  artifact and never grows occupancy. */
lemma ReplayCreatesNothing(m: ModInput, p: Phase)
  requires PhaseConsistent(m, p)
  requires m.existing.ExistingPresent?
  ensures ResidueOf(p) == NoResidue
{
}

/** C2-F2. A persisted candidate that is NOT a validated exact replay can never
 *  become success; the outcome binds the candidate, not a claimed digest. */
lemma ComposedPersistedCandidateMustReplay(m: ModInput, c: Candidate, p: Phase)
  requires PhaseConsistent(m, p)
  requires m.existing == ExistingPresent(c)
  requires !CandidateReplays(c)
  ensures !Compose(m, p).decision.Published?
  ensures ResidueOf(p) == NoResidue
{
}

/** C2-F2 / C2-F6. THE SUPERSESSION: an oversize AFTER-creation readback fails
 *  with NO success, yet the created leaf remains as an ACCOUNTED, BOUNDED
 *  residual. Non-success does NOT imply zero created effect. */
lemma PostCreationFailureRetainsBoundedResidue(m: ModInput, p: Phase)
  requires PhaseConsistent(m, p)
  requires PreambleOK(m) && StorageGatesOK(m)
  requires m.existing == ExistingAbsent
  requires m.writeOutcome == WReadbackOversize
  ensures Compose(m, p).decision == Refused(RReadbackOversize)
  ensures Compose(m, p).residue == Residue(m.receiptBytes)
  ensures ResidueCount(Compose(m, p).residue) == 1
  ensures ResidueBytes(Compose(m, p).residue) <= MaxReceiptBytes()
{
  assert FreshCreatePhaseConsistent(m, p);
  assert p == CreatedLeaf(m.receiptBytes);
}

/** C2-F6. The created effect for any consistent execution is bounded by the
 *  receipt byte budget: a residual is an owned, bounded partial/full receipt. */
lemma ResidueBoundedByReceiptBudget(m: ModInput, p: Phase)
  requires PhaseConsistent(m, p)
  requires m.receiptBytes <= MaxReceiptBytes()
  ensures ResidueBytes(ResidueOf(p)) <= MaxReceiptBytes()
{
  if !PreambleOK(m) {
  } else if !StorageGatesOK(m) {
  } else if m.existing.ExistingPresent? {
  } else {
    match m.writeOutcome
    case WOk => assert p == CreatedLeaf(m.receiptBytes);
    case WReadbackMismatch => assert p == CreatedLeaf(m.receiptBytes);
    case WReadbackOversize => assert p == CreatedLeaf(m.receiptBytes);
    case WWriteFailed => {
      match p
      case PreMutation => {}
      case CreatedLeaf(b) => assert b <= m.receiptBytes;
      case ReplayNoCreate => {}
    }
    case WCollision => assert p == PreMutation;
    case WSymlink => assert p == PreMutation;
    case WHardLink => assert p == PreMutation;
    case WIncarnationLost => assert p == PreMutation;
    case WPersistedOversize => assert p == PreMutation;
    case WPersistedIntegrity => assert p == PreMutation;
  }
}

// ===========================================================================
// NON-VACUITY witnesses (a model refusing everything would be vacuous)
// ===========================================================================

/** C2-F1 positive fixture relation is REACHABLE (authorized + supported +
 *  exact inventory => fresh publication with one created full receipt). */
lemma FreshPublicationReachable()
  ensures exists m: ModInput, p: Phase ::
    PhaseConsistent(m, p)
    && Compose(m, p).decision == Published(1323, false)
    && Compose(m, p).residue == Residue(1323)
{
  var m := PosBase(ScanExact(5, 64), ExistingAbsent, WOk);
  var p := CreatedLeaf(1323);
  assert PhaseConsistent(m, p);
  assert Decide(m) == Published(1323, false);
}

/** C2-F3 replay relation is REACHABLE and creates nothing. */
lemma ReplayReachable()
  ensures exists m: ModInput, p: Phase ::
    PhaseConsistent(m, p)
    && Compose(m, p).decision.Published?
    && Compose(m, p).decision.duplicate
    && Compose(m, p).residue == NoResidue
{
  var c := Candidate(true, true, true, true, true, true, true, true, true);
  var m := PosBase(ScanExact(5, 64), ExistingPresent(c), WOk);
  var p := ReplayNoCreate;
  assert PhaseConsistent(m, p);
  assert Decide(m) == Published(1323, true);
}

/** C2-F4 the ORDINARY route (Unsupported containment) is REACHABLE and denies
 *  BOTH paths with NO created effect. */
lemma OrdinaryRouteDeniedReachable()
  ensures exists m: ModInput, p: Phase ::
    PhaseConsistent(m, p)
    && m.containment == Unsupported
    && Compose(m, p).decision == Refused(RContainmentUnsupported)
    && Compose(m, p).residue == NoResidue
{
  var m := ModInput(
    Request(true, true), Context(false), Unsupported, ObsAuthority(true, true),
    Principal("s", "t", "s"),
    Grant(true, true, true, true, "s", "t", "s", 7, 1), 1,
    Destination(true, true, 7),
    true, true, 1323, ExistingAbsent, ScanExact(5, 64), false, WOk);
  var p := PreMutation;
  assert PhaseConsistent(m, p);
  assert Decide(m) == Refused(RContainmentUnsupported);
}

/** C2-F2 / C2-F6 THE R6 COUNTEREXAMPLE (non-vacuity of the supersession): a
 *  reachable composed state where the decision is `Refused` AND the created
 *  effect is a positive, bounded residual — the exact witness that falsifies
 *  the parent decision-only projection `ArtifactsCreated(Refused) == 0`. */
lemma R6RefusedWithPositiveResidueReachable()
  ensures exists m: ModInput, p: Phase ::
    PhaseConsistent(m, p)
    && Compose(m, p).decision == Refused(RReadbackOversize)
    && Compose(m, p).residue == Residue(1323)
    && ResidueCount(Compose(m, p).residue) == 1
    && ResidueBytes(Compose(m, p).residue) == 1323
    && ResidueBytes(Compose(m, p).residue) > 0
    && ArtifactsCreated(Compose(m, p).decision) == 0
{
  var m := PosBase(ScanExact(5, 64), ExistingAbsent, WReadbackOversize);
  var p := CreatedLeaf(1323);
  assert PhaseConsistent(m, p);
  assert Decide(m) == Refused(RReadbackOversize);
  assert Compose(m, p).residue == Residue(1323);
  assert ArtifactsCreated(Refused(RReadbackOversize)) == 0;
}

/** C2-F5 NON-VACUITY of a complete under-cap scan admitting. */
lemma CompleteUnderCapScanAdmits()
  ensures exists m: ModInput, p: Phase ::
    PhaseConsistent(m, p)
    && Compose(m, p).decision.Published?
    && Compose(m, p).residue == Residue(1323)
{
  var m := PosBase(ScanExact(5, 64), ExistingAbsent, WOk);
  var p := CreatedLeaf(1323);
  assert PhaseConsistent(m, p);
  assert Decide(m).Published?;
}

/** C2-F5 NON-VACUITY of the retention-exactness refusal: an INCOMPLETE scan
 *  (below cap) refuses and creates nothing. */
lemma IncompleteBelowCapScanRefuses()
  ensures exists m: ModInput, p: Phase ::
    PhaseConsistent(m, p)
    && Compose(m, p).decision == Refused(RScanIncomplete)
    && Compose(m, p).residue == NoResidue
{
  var m := PosBase(ScanIncomplete(2, 4), ExistingAbsent, WOk);
  var p := PreMutation;
  assert PhaseConsistent(m, p);
  assert Decide(m) == Refused(RScanIncomplete);
}

/** C2-F1. A stale/revoked grant (its OWN revision moved before the commit point)
 *  is DENIED, and the covering grant must still name this principal at commit. */
lemma ComposedGrantAndRevisionRequired(m: ModInput, p: Phase)
  requires PhaseConsistent(m, p)
  requires Compose(m, p).decision.Published?
  ensures GrantCovers(m.grant, m.principal, m.containment, m.dest)
  ensures m.grant.revision == m.commitGrantRevision
{
  if !PreambleOK(m) {
  } else if !StorageGatesOK(m) {
  } else if m.existing.ExistingPresent? {
  } else {
  }
}

/** C2-F1. A cancelled signal before the commit point publishes nothing and
 *  creates nothing. */
lemma ComposedCancelledDenied(m: ModInput, p: Phase)
  requires PhaseConsistent(m, p)
  requires m.ctx.cancelled
  ensures !Compose(m, p).decision.Published?
  ensures ResidueOf(p) == NoResidue
{
}

/** C2-F5: the production bounded budget is exactly MAX publications + 1 = 33. */
lemma ScanBudgetIsMaxPlusOne()
  ensures SCAN_BUDGET == MaxPublications() + 1
  ensures SCAN_BUDGET == 33
{
}
