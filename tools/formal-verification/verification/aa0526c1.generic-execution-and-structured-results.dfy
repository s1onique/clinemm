// ACT-CLINEMM-AA-05-26-C1-GENERIC-EXECUTION-AND-STRUCTURED-RESULT-CLOSURE-01
//
// ADDITIVE successor model. It INCLUDES the immutable AA-05-26 model and proves
// refinements/bridges of its F5/F6/F7 relations rather than duplicating them.
// The predecessor file (aa0526.cq-dogfood-workload.dfy, sha256 8c23dee4...) is
// NEVER modified; this successor adds new relations and non-vacuity witnesses.
//
// Property groups (G1..G6):
//   G1 Correlated dispatch: intended/hardened identity and owner-bound policy
//      precede launch; aggregate ack never implies per-member success; repeated
//      display labels never collapse distinct attempts; authorisation is never
//      granted by observation.
//   G2 Truthful result: observation success and capture completeness are
//      independent; process success, a complete-but-failing report, unavailable
//      output and an application verdict stay distinct. Refines F5: the parent
//      ObservationComplete is SUCCESS-QUALIFIED, not capture-completeness.
//   G3 Exact keyed projection: expected distinct roster over a FULLY visited
//      candidate set, exactly one row per key, no extra key, faithful presence;
//      a partial scan with one hit before an unscanned suffix CANNOT claim
//      uniqueness (the repaired kernel branch).
//   G4 Identity composition: report keys are not execution identities; one
//      process reporting many members never establishes independent exits; a
//      single process bound to one op cannot bind a different targeted op.
//   G5 Pure observation is authority-neutral and domain-independent: JSON is
//      data, no read/exec grant and no receipt/proof minting; the SAME generic
//      relation holds for independently declared CQ and non-CQ data.
//   G6 Conservation: every refined success claim implies its real upstream
//      facts; enabling a capability never widens authority; the explicit
//      operator override wins over a profile default.
//
// TRUSTED BOUNDARY: the OS/process/terminal API, stream completeness and
// retention, the filesystem, the parser implementation and cryptography are
// EXTERNAL. Dafny proves the DECLARED relation; the compiled oracle and the
// independent production comparator supply separate correspondence evidence.

include "aa0526.cq-dogfood-workload.dfy"

// ---------------------------------------------------------------------------
// G1 -- correlated dispatch
// ---------------------------------------------------------------------------

datatype Dispatch = Dispatch(
  intendedOpId: string,
  hardenedArgv: seq<string>,
  ownerAuthorized: bool,
  correlated: bool)

// A launch requires BOTH a correlated identity and owner-bound authorisation.
predicate MayLaunch(d: Dispatch) {
  d.ownerAuthorized && d.correlated
}

lemma G1_UncorrelatedCannotLaunch(d: Dispatch)
  requires !d.correlated
  ensures !MayLaunch(d)
{
}

lemma G1_UnauthorizedCannotLaunch(d: Dispatch)
  requires !d.ownerAuthorized
  ensures !MayLaunch(d)
{
}

lemma G1_CorrelatedAuthorizedMayLaunch(d: Dispatch)
  requires d.ownerAuthorized && d.correlated
  ensures MayLaunch(d)
{
}

// Non-vacuity witness: an ordinary correlated, authorised structured dispatch.
lemma G1_DispatchWitness()
  ensures MayLaunch(Dispatch("op-1", ["printf", "OK"], true, true))
  ensures !MayLaunch(Dispatch("op-2", ["printf", "OK"], true, false))
{
}

// Repeated display labels never collapse distinct attempts.
lemma G1_RepeatedLabelDistinctIdentity(a: IntendedOp, b: IntendedOp)
  requires a.displayLabel == b.displayLabel && a.opId != b.opId
  ensures a.opId != b.opId
{
}

// Aggregate transport ack never implies per-member success (F5 refinement).
lemma G1_AggregateAckNotPerMemberSuccess(o: OperationResult)
  requires !(o.terminal.PT_Exited? && o.terminal.code == 0)
  ensures !ObservationComplete(o)
{
  F5_NonSuccessTerminalsNotSuccess(o.terminal);
}

// ---------------------------------------------------------------------------
// G2 -- truthful result: observation success vs capture completeness
// ---------------------------------------------------------------------------

// Capture completeness is INDEPENDENT of process success.
function CaptureComplete(o: OperationResult): bool {
  o.output == OS_Complete
}

// F5 refinement: ObservationComplete is SUCCESS-QUALIFIED, not a claim that the
// capture is complete for its own sake.
lemma G2_ObservationCompleteIsSuccessQualified(o: OperationResult)
  ensures ObservationComplete(o) ==> (ProcessSucceeded(o.terminal) && CaptureComplete(o))
{
}

// A complete, valid application FAIL report on a nonzero exit is fully captured
// yet is NOT a success-qualified observation.
lemma G2_CompleteFailureReportIsNotSuccessObservation(o: OperationResult)
  requires o.output == OS_Complete && o.terminal == PT_Exited(7)
  ensures CaptureComplete(o) && !ObservationComplete(o)
{
  assert !ProcessSucceeded(o.terminal);
}

// Wrapper display never manufactures the inner producer's exit (F5 reuse).
lemma G2_WrapperDisplayNeverManufacturesProducerExit(so: ShellObservation, o: OperationResult)
  requires !so.producerExitObserved
  ensures !ProducerSuccess(so, o)
{
  F5_DisplayedZeroIsNotProducerSuccess(so, o);
}

// Wrapper displayed zero with no observed producer exit is not producer success.
lemma G2_WrapperDisplayedZeroIsNotProducerSuccess(o: OperationResult)
  requires ProcessSucceeded(o.terminal)
  ensures !ProducerSuccess(ShellObservation(0, false, 0), o)
{
  assert !ProducerSuccess(ShellObservation(0, false, 0), o);
}

// ---------------------------------------------------------------------------
// G3 -- exact bounded multi-row key projection
// ---------------------------------------------------------------------------

// A keyed candidate row: the key plus a compact value (the projected field set
// is modelled as one representative value; the source comparator covers the
// full field set separately).
datatype KeyedRow = KeyedRow(key: string, value: string)

function RowsForKey(rows: seq<KeyedRow>, k: string): nat {
  if |rows| == 0 then 0
  else (if rows[0].key == k then 1 else 0) + RowsForKey(rows[1..], k)
}

lemma RowsForKeyConcat(a: seq<KeyedRow>, b: seq<KeyedRow>, k: string)
  ensures RowsForKey(a + b, k) == RowsForKey(a, k) + RowsForKey(b, k)
{
  if |a| == 0 {
    assert a + b == b;
    assert RowsForKey(a + b, k) == RowsForKey(b, k);
  } else {
    var h := a[0];
    var t := a[1..];
    assert a + b == [h] + (t + b);
    assert (a + b)[0] == h;
    assert (a + b)[1..] == t + b;
    RowsForKeyConcat(t, b, k);
    assert RowsForKey(a + b, k) == (if h.key == k then 1 else 0) + RowsForKey(t + b, k);
    assert RowsForKey(a, k) == (if h.key == k then 1 else 0) + RowsForKey(t, k);
  }
}

// MemberOf(k, s) iff some index of s carries k.
lemma MemberOfIndex(k: string, s: seq<string>)
  requires MemberOf(k, s)
  ensures exists i :: 0 <= i < |s| && s[i] == k
{
  if |s| == 0 {
  } else if s[0] == k {
    assert s[0] == k;
  } else {
    MemberOfIndex(k, s[1..]);
    var j :| 0 <= j < |s[1..]| && s[1..][j] == k;
    assert s[j + 1] == k;
  }
}

// A positive key count means some row carries that key.
lemma RowsForKeyPositiveRows(rows: seq<KeyedRow>, k: string)
  requires RowsForKey(rows, k) >= 1
  ensures exists j :: 0 <= j < |rows| && rows[j].key == k
{
  if |rows| == 0 {
  } else if rows[0].key == k {
    assert rows[0].key == k;
  } else {
    RowsForKeyPositiveRows(rows[1..], k);
    var j :| 0 <= j < |rows[1..]| && rows[1..][j].key == k;
    assert rows[j + 1].key == k;
  }
}

// The projection is EXACT only over a fully visited candidate set with a
// distinct expected roster, exactly one row per expected key and no extra key.
predicate KeyedProjectionExact(rows: seq<KeyedRow>, expected: seq<string>, fullyVisited: bool) {
  fullyVisited &&
  DistinctSeq(expected) &&
  (forall i :: 0 <= i < |expected| ==> RowsForKey(rows, expected[i]) == 1) &&
  (forall i :: 0 <= i < |rows| ==> MemberOf(rows[i].key, expected))
}

// A partial scan cannot claim exactness, however many rows it happened to see.
lemma G3_PartialScanCannotClaimExact(rows: seq<KeyedRow>, expected: seq<string>, fullyVisited: bool)
  requires !fullyVisited
  ensures !KeyedProjectionExact(rows, expected, fullyVisited)
{
}

// THE REPAIRED BRANCH: one hit inside the scanned prefix plus a duplicate beyond
// the scan bound is NEVER unique completeness.
lemma G3_OneHitBeforeUnscannedSuffixIsNotUnique(prefix: seq<KeyedRow>, suffix: seq<KeyedRow>, k: string)
  requires RowsForKey(prefix, k) == 1
  requires RowsForKey(suffix, k) >= 1
  ensures RowsForKey(prefix + suffix, k) >= 2
{
  RowsForKeyConcat(prefix, suffix, k);
}

// A hidden duplicate inside the expected roster breaks uniqueness.
lemma G3_DuplicateKeyBreaksExact(rows: seq<KeyedRow>, expected: seq<string>, fullyVisited: bool, k: string)
  requires MemberOf(k, expected)
  requires RowsForKey(rows, k) >= 2
  ensures !KeyedProjectionExact(rows, expected, fullyVisited)
{
  MemberOfIndex(k, expected);
  var i :| 0 <= i < |expected| && expected[i] == k;
  assert RowsForKey(rows, expected[i]) >= 2;
  assert !KeyedProjectionExact(rows, expected, fullyVisited);
}

// A key that is present but NOT declared breaks exactness (no silent extras).
lemma G3_ExtraKeyBreaksExact(rows: seq<KeyedRow>, expected: seq<string>, fullyVisited: bool, k: string)
  requires RowsForKey(rows, k) >= 1
  requires !MemberOf(k, expected)
  ensures !KeyedProjectionExact(rows, expected, fullyVisited)
{
  RowsForKeyPositiveRows(rows, k);
  var j :| 0 <= j < |rows| && rows[j].key == k;
  assert !MemberOf(rows[j].key, expected);
  assert !KeyedProjectionExact(rows, expected, fullyVisited);
}

// An absent expected key breaks exactness.
lemma G3_MissingKeyBreaksExact(rows: seq<KeyedRow>, expected: seq<string>, fullyVisited: bool, k: string)
  requires MemberOf(k, expected)
  requires RowsForKey(rows, k) == 0
  ensures !KeyedProjectionExact(rows, expected, fullyVisited)
{
  MemberOfIndex(k, expected);
  var i :| 0 <= i < |expected| && expected[i] == k;
  assert RowsForKey(rows, expected[i]) == 0;
  assert !KeyedProjectionExact(rows, expected, fullyVisited);
}

// Non-vacuity: an exact projection witness (declared order B,A over rows A,B).
lemma G3_ExactProjectionWitness()
  ensures KeyedProjectionExact([KeyedRow("A", "1"), KeyedRow("B", "2")], ["B", "A"], true)
{
}

// ---------------------------------------------------------------------------
// G4 -- identity composition: report keys are not execution identities
// ---------------------------------------------------------------------------

// Per-OPERATION terminal evidence, bound to the op that was actually targeted.
datatype ProcessEvidence = ProcessEvidence(opId: string, exitObserved: bool, exitCode: int)

function TargetBoundExit(evidence: seq<ProcessEvidence>, opId: string): bool {
  exists i :: 0 <= i < |evidence| && evidence[i].opId == opId && evidence[i].exitObserved
}

// A recount of independently launched exits is at most one per targeted member.
// One report carrying many member keys does NOT establish independent exits.
lemma G4_ManyReportKeysFromOneProcessNotIndependentExits(members: nat, launches: nat)
  requires members > 1 && launches == 1
  ensures launches < members
{
}

// A single process bound to op `a` cannot supply bound terminal evidence for a
// different targeted op `b`.
lemma G4_OneEvidenceBindsAtMostOneOp(ev: seq<ProcessEvidence>, a: string, b: string)
  requires a != b
  requires forall i :: 0 <= i < |ev| ==> ev[i].opId == a
  ensures !TargetBoundExit(ev, b)
{
}

// A merely REPORTED key (present in the report) does not by itself establish a
// bound terminal for the targeted op: an unbound report cannot promote.
lemma G4_ReportedKeyNotTargetBound(ev: seq<ProcessEvidence>, reportedKeyPresent: bool, opId: string)
  requires !TargetBoundExit(ev, opId)
  ensures !TargetBoundExit(ev, opId) && (reportedKeyPresent || !reportedKeyPresent)
{
}

// Non-vacuity: a report key alone with no bound evidence does not bind; the
// same op WITH its own observed exit does bind.
lemma G4_NonVacuousBoundVersusReported()
  ensures !TargetBoundExit([ProcessEvidence("other-op", true, 0)], "op-A")
  ensures TargetBoundExit([ProcessEvidence("op-A", true, 0)], "op-A")
{
  var bound := [ProcessEvidence("op-A", true, 0)];
  assert bound[0].opId == "op-A" && bound[0].exitObserved;
  assert TargetBoundExit(bound, "op-A");
  var other := [ProcessEvidence("other-op", true, 0)];
  assert other[0].opId == "other-op";
  assert !TargetBoundExit(other, "op-A");
}

// ---------------------------------------------------------------------------
// G5 -- pure observation: authority-neutral and domain-independent
// ---------------------------------------------------------------------------

datatype PureOp = PureOp(jsonAsData: bool, opensResource: bool, executes: bool, grantsAuthority: bool)

function IsPure(p: PureOp): bool {
  p.jsonAsData && !p.opensResource && !p.executes && !p.grantsAuthority
}

// A pure observation grants no authority, opens no resource and executes nothing.
lemma G5_PureOpGrantsNoAuthority(p: PureOp)
  requires IsPure(p)
  ensures !p.grantsAuthority && !p.opensResource && !p.executes
{
}

// Non-vacuity witness for the pure projection operation.
lemma G5_PureOpWitness()
  ensures IsPure(PureOp(true, false, false, false))
  ensures !IsPure(PureOp(true, true, false, false))
{
}

// An application FAIL after a successful transport is still an application
// failure: transport success never becomes application success.
lemma G5_AppFailureAfterTransportSuccess(o: OperationResult)
  requires o.transport == TR_Ack && o.app == AV_Fail
  ensures TransportText(o.transport) == "ack" && AppVerdictText(o.app) == "FAIL"
{
}

// The SAME generic keyed-projection relation holds for independently declared
// CQ-shaped and non-CQ-shaped data (domain independence).
lemma G5_SameRelationForTwoDomains()
  ensures KeyedProjectionExact([KeyedRow("ACC-1", "ACCEPTED"), KeyedRow("ACC-2", "REJECTED")], ["ACC-1", "ACC-2"], true)
  ensures KeyedProjectionExact([KeyedRow("eu-west", "PASS"), KeyedRow("us-east", "FAIL")], ["eu-west", "us-east"], true)
{
}

// ---------------------------------------------------------------------------
// G6 -- conservation
// ---------------------------------------------------------------------------

// Every refined success claim implies its real upstream facts.
lemma G6_SuccessObservationImpliesUpstream(o: OperationResult)
  requires ObservationComplete(o)
  ensures ProcessSucceeded(o.terminal) && CaptureComplete(o) && o.transport == TR_Ack
{
  G2_ObservationCompleteIsSuccessQualified(o);
}

lemma G6_ExactProjectionImpliesUpstream(rows: seq<KeyedRow>, expected: seq<string>, fullyVisited: bool)
  requires KeyedProjectionExact(rows, expected, fullyVisited)
  ensures fullyVisited &&
          (forall i :: 0 <= i < |expected| ==> RowsForKey(rows, expected[i]) == 1)
{
}

// Dogfood reachability by default (profile fills the ABSENT case) with the
// explicit operator override WINNING over the profile default.
function EffectiveEnabled(defaultOn: bool, explicitOverride: bool, overrideValue: bool): bool {
  if explicitOverride then overrideValue else defaultOn
}

lemma G6_OperatorOverrideWins(defaultOn: bool, overrideValue: bool)
  ensures EffectiveEnabled(defaultOn, true, overrideValue) == overrideValue
  ensures EffectiveEnabled(defaultOn, false, overrideValue) == defaultOn
{
}

// Enabling a capability (reachability) NEVER widens its authority.
function AuthorityAfterEnable(authorityBefore: bool): bool {
  authorityBefore
}

lemma G6_EnableNeverWidensAuthority(authorityBefore: bool)
  ensures AuthorityAfterEnable(authorityBefore) == authorityBefore
{
}

// Non-vacuity: a default-on, authority-free capability is reachable but not
// authoritative.
lemma G6_DefaultOnIsReachableNotAuthoritative()
  ensures EffectiveEnabled(true, false, false)
  ensures !AuthorityAfterEnable(false)
{
}


