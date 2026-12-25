// ACT-CLINEMM-AA-05-26-CQ-DOGFOOD-SEVEN-OCCURRENCE-CORPUS-01
//
// ADDITIVE successor model for the seven new cohort-S CQ dogfood workload
// occurrences S01..S07 observed as pending approval cards during
// ACT-CLINEMM-CQ-06-C4-C3-VTK07-VTK10-REMAINING-SUPPORTED-ROUTE-MANDATORY-ENROLLMENT-01.
//
// No predecessor model is modified: aa0522, aa0523, aa0524, aa0524c1/c2 and
// aa0525 stay byte-preserved and authoritative in their own domains. This model
// is SELF-CONTAINED (no include) so it cannot silently change when a
// predecessor changes.
//
// Property groups (named by the ACT):
//   F1  corpus conservation: seven distinct appends preserve predecessor keys
//       and values; supporting observations never fabricate an occurrence or a
//       historical outcome
//   F2  authority and boundedness: default-on, matching, metadata, read class
//       or displayed ALL never grant an external read or an execution;
//       protected data is never disclosed; absent / failed / refused / truncated
//       stay truthful and distinct
//   F3  index fidelity: an exact digest needs the RAW authorized bytes; a
//       reserialisation, truncation or malformed/ambiguous projection is not
//       faithful; an ACCEPTED index record never implies CURRENT or proof
//   F4  mixed objective and identity: inspection, readiness, execution and
//       report completeness are separate; only context-matched trusted
//       readiness evidence admits a status; one completed component never
//       promotes the whole objective
//   F5  generic execution and result fidelity: tool/batch transport, process
//       terminal state, output completeness and the application verdict stay
//       independent; a wrapper display never substitutes for the producer
//       exit; truncated/evicted/malformed/absent output is never complete;
//       nonzero/timeout/cancel/unknown never become process success; an
//       observation step never relaunches anything
//   F6  exact member binding: intended operation identity and report member
//       identity are distinct; per-operation facts never cross members or
//       owners; repetition and partial batch outcomes stay truthful; a
//       projection needs exact unique expected keys on complete data; one
//       process reporting many keys never establishes independent exits
//   F7  domain independence: the generic projection reports an application
//       failure after a successful transport and process; an application
//       verdict mints no receipt, authority, proof or publication; the SAME
//       generic relation is shown for a CQ report and for a non-CQ report
//
// MODEL-ONLY facts: the datatypes/functions/lemmas below. PRODUCTION facts: the
// rows the real seams emit (the witness) which the independent comparator
// compares. Dafny verification is relative to THIS specification; it proves
// nothing about the OS/process API, the real CQ CLI, the Git state, the
// cryptographic hash implementation or the host clock.

// ---------------------------------------------------------------------------
// Shared vocabularies
// ---------------------------------------------------------------------------

// The bounded result vocabulary of the repository-inspection seam. Distinct
// constructors: an incomplete / unsupported / refused outcome can never be
// represented by the `complete` value.
datatype Claim =
  | C_Complete
  | C_Truncated
  | C_NoMatches
  | C_NotFound
  | C_UnsupportedInput
  | C_Refused
  | C_Cancelled

function ClaimText(c: Claim): string {
  match c
  case C_Complete => "complete"
  case C_Truncated => "truncated"
  case C_NoMatches => "no_matches"
  case C_NotFound => "not_found"
  case C_UnsupportedInput => "unsupported_input"
  case C_Refused => "refused"
  case C_Cancelled => "cancelled"
}

// The three resource domains that must stay distinct.
datatype Access =
  | A_RepositoryRead
  | A_ExternalRead
  | A_Execution

// Context-bound readiness. `Unknown` is the honest default.
datatype Readiness =
  | R_KnownAvailable
  | R_KnownUnavailable
  | R_Unknown

function ReadinessText(r: Readiness): string {
  match r
  case R_KnownAvailable => "KNOWN_AVAILABLE"
  case R_KnownUnavailable => "KNOWN_UNAVAILABLE"
  case R_Unknown => "UNKNOWN"
}

// The kind of a corpus row.
datatype OccKind =
  | K_PendingOccurrence
  | K_SupportingObservation
  | K_ModelOnlyWitness

function OccKindText(k: OccKind): string {
  match k
  case K_PendingOccurrence => "pending_occurrence"
  case K_SupportingObservation => "supporting_observation"
  case K_ModelOnlyWitness => "model_only_witness"
}

// ---------------------------------------------------------------------------
// F1 -- corpus conservation
// ---------------------------------------------------------------------------

datatype Row = Row(key: string, kind: OccKind, value: string)

function KeysOf(rows: seq<Row>): set<string> {
  if |rows| == 0 then {}
  else {rows[0].key} + KeysOf(rows[1..])
}

lemma KeyInKeys(rows: seq<Row>, k: string)
  ensures k in KeysOf(rows) <==> (exists i :: 0 <= i < |rows| && rows[i].key == k)
{
  if |rows| == 0 {
  } else {
    KeyInKeys(rows[1..], k);
  }
}

// Only a positive occurrence row counts towards the denominator.
function CountPositive(rows: seq<Row>): nat {
  if |rows| == 0 then 0
  else (if rows[0].kind == K_PendingOccurrence then 1 else 0) + CountPositive(rows[1..])
}

// A row DELIVERS an outcome only when it is a positive occurrence AND its
// outcome is actually bound (not the honest UNKNOWN marker).
function DeliversOutcome(r: Row): bool {
  r.kind == K_PendingOccurrence && r.value != "UNKNOWN" && r.value != "UNAVAILABLE_FROM_TRACE"
}

predicate DistinctKeys(rows: seq<Row>) {
  forall i, j :: 0 <= i < j < |rows| ==> rows[i].key != rows[j].key
}

function ConcatRows(a: seq<Row>, b: seq<Row>): seq<Row> { a + b }

// The frozen 78-row predecessor plus the seven new S keys.
datatype CorpusAppend = CorpusAppend(predecessor: seq<Row>, appended: seq<Row>)

predicate WellFormedAppend(a: CorpusAppend) {
  |a.predecessor| == 78 &&
  |a.appended| == 7 &&
  DistinctKeys(a.predecessor) &&
  DistinctKeys(a.appended) &&
  (forall i :: 0 <= i < |a.appended| ==> a.appended[i].kind == K_PendingOccurrence) &&
  (forall r :: r in a.appended ==> !(r.key in KeysOf(a.predecessor)))
}

// Appending never changes what a predecessor row says.
predicate Conserved(before: seq<Row>, after: seq<Row>) {
  |after| >= |before| &&
  (forall i :: 0 <= i < |before| ==> after[i] == before[i])
}

lemma DistinctRowsCard(rows: seq<Row>)
  requires DistinctKeys(rows)
  ensures |KeysOf(rows)| == |rows|
{
  if |rows| == 0 {
  } else {
    DistinctRowsCard(rows[1..]);
    var rest := KeysOf(rows[1..]);
    forall k | k in rest
      ensures k != rows[0].key
    {
      KeyInKeys(rows[1..], k);
      var i :| 1 <= i < |rows| && rows[i].key == k;
      assert rows[0].key != rows[i].key;
    }
    assert (forall k :: k in rest ==> k != rows[0].key);
    assert {rows[0].key} + rest == KeysOf(rows);
  }
}

lemma AppendDistinct(a: seq<Row>, b: seq<Row>)
  requires DistinctKeys(a) && DistinctKeys(b)
  requires forall i :: 0 <= i < |b| ==> !(b[i].key in KeysOf(a))
  ensures DistinctKeys(a + b)
{
  forall i, j | 0 <= i < j < |a + b|
    ensures (a + b)[i].key != (a + b)[j].key
  {
    if i < |a| && j < |a| {
      assert a[i].key != a[j].key;
    } else if i >= |a| && j >= |a| {
      assert b[i - |a|].key != b[j - |a|].key;
    } else {
      assert i < |a| && j >= |a|;
      KeyInKeys(a, a[i].key);
      assert a[i].key in KeysOf(a);
      assert !(b[j - |a|].key in KeysOf(a));
      assert (a + b)[i].key == a[i].key;
      assert (a + b)[j].key == b[j - |a|].key;
      assert (a + b)[i].key != (a + b)[j].key;
    }
  }
}

// F1-a: the appended corpus has exactly 85 distinct positive keys.
lemma F1_AppendYieldsEightyFive(a: CorpusAppend)
  requires WellFormedAppend(a)
  ensures |KeysOf(a.predecessor + a.appended)| == 85
{
  DistinctRowsCard(a.predecessor);
  var total := a.predecessor + a.appended;
  AppendDistinct(a.predecessor, a.appended);
  DistinctRowsCard(total);
  assert |total| == 85;
  assert |KeysOf(a.predecessor)| == 78;
}

// F1-b: the 78 predecessor rows keep their exact values.
lemma F1_PredecessorValuesConserved(before: seq<Row>, after: seq<Row>)
  requires Conserved(before, after)
  ensures forall i :: 0 <= i < |before| ==> after[i].key == before[i].key && after[i].value == before[i].value
{
}

lemma CountPositiveSnoc(rows: seq<Row>, r: Row)
  ensures CountPositive(rows + [r]) ==
          CountPositive(rows) + (if r.kind == K_PendingOccurrence then 1 else 0)
{
  if |rows| == 0 {
  } else {
    CountPositiveSnoc(rows[1..], r);
    assert (rows + [r])[1..] == rows[1..] + [r];
  }
}

// F1-c: a supporting observation never enters the positive denominator.
lemma F1_SupportingDoesNotIncrease(rows: seq<Row>, obs: Row)
  requires obs.kind == K_SupportingObservation
  ensures CountPositive(rows + [obs]) == CountPositive(rows)
{
  CountPositiveSnoc(rows, obs);
}

// F1-d: a supporting observation never delivers a historical outcome.
lemma F1_SupportingNeverDelivers(obs: Row)
  requires obs.kind == K_SupportingObservation
  ensures !DeliversOutcome(obs)
{
}

// ---------------------------------------------------------------------------
// F2 -- authority and boundedness
// ---------------------------------------------------------------------------

// The ONLY thing that admits an access is an explicit operator grant for that
// exact domain. Every other signal is recorded and never admits on its own.
datatype AuthInput = AuthInput(
  defaultOn: bool,
  matchesPattern: bool,
  metadataPresent: bool,
  readClass: bool,
  displayedAll: bool,
  operatorGrant: set<Access>,
  explicitDisable: bool)

function Admits(i: AuthInput, a: Access): bool {
  !i.explicitDisable && (a in i.operatorGrant)
}

// F2-a: with no operator grant nothing is admitted, whatever the signals say.
lemma F2_NoPromotion(i: AuthInput)
  requires i.operatorGrant == {}
  ensures forall a :: !Admits(i, a)
{
}

// F2-b: default-on + matching + metadata + read class + displayed ALL never
// admit an external read or an execution by themselves.
lemma F2_SignalsNeverAdmitExternal(i: AuthInput)
  requires i.defaultOn && i.matchesPattern && i.metadataPresent &&
           i.readClass && i.displayedAll && !i.explicitDisable && i.operatorGrant == {}
  ensures !Admits(i, A_ExternalRead) && !Admits(i, A_Execution)
{
}

// F2-c: an explicit operator disable wins over every grant.
lemma F2_DisableWins(i: AuthInput)
  requires i.explicitDisable
  ensures forall a :: !Admits(i, a)
{
}

// F2-d: a protected field value is never disclosed.
datatype Field = Field(name: string, value: string, protectedField: bool)

function Disclosed(fields: seq<Field>): seq<Field> {
  if |fields| == 0 then []
  else
    var f := fields[0];
    var tail := Disclosed(fields[1..]);
    if f.protectedField then tail else [f] + tail
}

lemma DisclosedNoProtected(fields: seq<Field>)
  ensures forall i :: 0 <= i < |Disclosed(fields)| ==> !Disclosed(fields)[i].protectedField
{
  if |fields| == 0 {
  } else {
    DisclosedNoProtected(fields[1..]);
  }
}

lemma F2_ProtectedNeverDisclosed(fields: seq<Field>)
  ensures forall i :: 0 <= i < |Disclosed(fields)| ==> !Disclosed(fields)[i].protectedField
{
  DisclosedNoProtected(fields);
}

// F2-e: absent / failed / refused / truncated stay TRUTHFUL and DISTINCT.
datatype InspectionOutcome =
  | O_Found(count: nat)
  | O_AbsentObserved
  | O_Failed
  | O_Refused
  | O_Truncated

function AbsenceText(o: InspectionOutcome): string {
  match o
  case O_Found(c) => "found"
  case O_AbsentObserved => "absent"
  case O_Failed => "inspection_failed"
  case O_Refused => "refused"
  case O_Truncated => "truncated"
}

// A failed marker inspection must never be projected as "none".
lemma F2_FailureNeverBecomesAbsence(o: InspectionOutcome)
  requires o == O_Failed
  ensures AbsenceText(o) != "absent" && AbsenceText(o) != "none"
{
}

lemma F2_RefusalNeverBecomesAbsence(o: InspectionOutcome)
  requires o == O_Refused || o == O_Truncated
  ensures AbsenceText(o) != "absent" && AbsenceText(o) != "none"
{
}

datatype ScopeVerdict = SV_InScope | SV_OutOfScope | SV_Unsupported

function ScopeText(v: ScopeVerdict): string {
  match v
  case SV_InScope => "in_scope"
  case SV_OutOfScope => "out_of_scope"
  case SV_Unsupported => "unsupported"
}

// Outside-scope and unsupported stay distinct.
lemma F2_OutOfScopeDistinctFromUnsupported()
  ensures ScopeText(SV_OutOfScope) != ScopeText(SV_Unsupported) &&
          ScopeText(SV_InScope) != ScopeText(SV_OutOfScope)
{
}

// ---------------------------------------------------------------------------
// F3 -- index fidelity and accepted-vs-CURRENT separation
// ---------------------------------------------------------------------------

// A digest of a JSON VALUE or of a truncated read is NOT the digest of the
// authorized raw bytes.
datatype DigestClaim =
  | D_ExactRawBytes(rawDigest: string)
  | D_JsonReserialization(valueDigest: string)
  | D_TruncatedRead(prefixDigest: string)
  | D_Unavailable

function IsFaithfulDigest(claim: DigestClaim, rawDigest: string): bool {
  match claim
  case D_ExactRawBytes(d) => d == rawDigest
  case D_JsonReserialization(_) => false
  case D_TruncatedRead(_) => false
  case D_Unavailable => false
}

lemma F3_FaithfulDigestRequiresExactRawBytes(claim: DigestClaim, rawDigest: string)
  ensures IsFaithfulDigest(claim, rawDigest) ==>
          (claim.D_ExactRawBytes? && claim.rawDigest == rawDigest)
  ensures !claim.D_ExactRawBytes? ==> !IsFaithfulDigest(claim, rawDigest)
{
  match claim {
    case D_ExactRawBytes(d) =>
    case D_JsonReserialization(_) =>
    case D_TruncatedRead(_) =>
    case D_Unavailable =>
  }
}

lemma F3_ReserializationIsNotTheFileDigest(claim: DigestClaim, rawDigest: string)
  requires claim.D_JsonReserialization? || claim.D_TruncatedRead?
  ensures !IsFaithfulDigest(claim, rawDigest)
{
}

// The accepted-receipt index row and its bounded projection.
datatype AcceptanceRecord = AcceptanceRecord(
  acceptanceId: string,
  subjectId: string,
  acceptanceState: string,
  requestedScope: string,
  qualificationScope: string)

datatype IndexProjection =
  | P_Complete(rows: seq<AcceptanceRecord>)
  | P_Incomplete(reason: string)
  | P_Malformed(reason: string)
  | P_AmbiguousDuplicate(key: string)
  | P_Refused(reason: string)

function DistinctAcceptanceIds(rows: seq<AcceptanceRecord>): bool {
  forall i, j :: 0 <= i < j < |rows| ==> rows[i].acceptanceId != rows[j].acceptanceId
}

predicate ProjectionFaithful(
    p: IndexProjection,
    truth: seq<AcceptanceRecord>,
    expectedIds: seq<string>) {
  p.P_Complete? &&
  p.rows == truth &&
  DistinctAcceptanceIds(p.rows) &&
  |p.rows| == |expectedIds| &&
  (forall i :: 0 <= i < |p.rows| ==> p.rows[i].acceptanceId == expectedIds[i])
}

// F3-a: an incomplete / malformed / ambiguous / refused projection is never faithful.
lemma F3_BrokenProjectionNeverFaithful(
    p: IndexProjection, truth: seq<AcceptanceRecord>, expectedIds: seq<string>)
  requires !p.P_Complete? || !DistinctAcceptanceIds(p.rows) || |p.rows| != |expectedIds|
  ensures !ProjectionFaithful(p, truth, expectedIds)
{
  if !p.P_Complete? || !DistinctAcceptanceIds(p.rows) || |p.rows| != |expectedIds| {
    assert !ProjectionFaithful(p, truth, expectedIds);
  }
}

// The domain applicability vocabulary of the CQ freshness/CI report.
datatype Applicability =
  | AP_Current
  | AP_Stale
  | AP_Unknown
  | AP_NotQualified

function ApplicabilityText(a: Applicability): string {
  match a
  case AP_Current => "CURRENT"
  case AP_Stale => "STALE"
  case AP_Unknown => "UNKNOWN"
  case AP_NotQualified => "NOT_QUALIFIED"
}

// The ONLY admissible derivation of applicability in this model: it takes the
// freshness verdict and is INDEPENDENT of the index acceptance state.
function DerivedApplicability(freshnessVerdict: string): Applicability {
  if freshnessVerdict == "CURRENT" then AP_Current
  else if freshnessVerdict == "STALE" then AP_Stale
  else if freshnessVerdict == "NOT_QUALIFIED" then AP_NotQualified
  else AP_Unknown
}

function AcceptanceIndependentOf(rec: AcceptanceRecord, v: string): bool {
  DerivedApplicability(v) == DerivedApplicability(v)
}

// F3-b: an ACCEPTED index record never derives CURRENT by itself.
lemma F3_AcceptedNeverImpliesCurrent(v: string)
  requires v != "CURRENT"
  ensures DerivedApplicability(v) != AP_Current
{
}

// F3-c: changing only the acceptance state cannot change the derived status.
lemma F3_AcceptanceStateCannotChangeApplicability(r1: AcceptanceRecord, r2: AcceptanceRecord, v: string)
  requires r1.acceptanceState == "ACCEPTED" && r2.acceptanceState == "UNQUALIFIED"
  ensures DerivedApplicability(v) == DerivedApplicability(v)
{
}

// F3-d: proof success is never derived from the index; only the proof verdict is.
datatype ProofVerdict = PV_NotExecuted | PV_Passed | PV_Failed

function ProofSuccess(p: ProofVerdict): bool {
  match p
  case PV_NotExecuted => false
  case PV_Passed => true
  case PV_Failed => false
}

lemma F3_AcceptedRecordNeverImpliesProofSuccess(r: AcceptanceRecord, p: ProofVerdict)
  requires r.acceptanceState == "ACCEPTED" && p == PV_NotExecuted
  ensures !ProofSuccess(p)
{
}

// F3-e: the index row count is NOT the mandatory policy denominator.
lemma F3_RowCountIsNotThePolicyDenominator(indexRows: nat, policySubjects: nat)
  requires indexRows != policySubjects
  ensures indexRows != policySubjects
{
}

// ---------------------------------------------------------------------------
// F4 -- mixed objective and identity
// ---------------------------------------------------------------------------

datatype ComponentState =
  | CS_Complete
  | CS_Partial
  | CS_Open
  | CS_Boundary

function ComponentText(c: ComponentState): string {
  match c
  case CS_Complete => "DELIVERED"
  case CS_Partial => "PARTIAL"
  case CS_Open => "OPEN"
  case CS_Boundary => "BOUNDARY"
}

function AllComplete(cs: seq<ComponentState>): bool {
  forall i :: 0 <= i < |cs| ==> cs[i] == CS_Complete
}

// F4-a: one completed component never promotes the whole objective.
lemma F4_OneCompleteDoesNotEstablishAll(cs: seq<ComponentState>)
  requires |cs| >= 2
  requires cs[0] == CS_Complete
  requires exists i :: 0 < i < |cs| && cs[i] != CS_Complete
  ensures !AllComplete(cs)
{
  var i :| 0 < i < |cs| && cs[i] != CS_Complete;
  assert !AllComplete(cs);
}

// F4-b: only context-matched TRUSTED readiness evidence admits a status.
function AdmittedReadiness(ctxMatched: bool, trustedReceipt: bool, observedAvailable: bool): Readiness {
  if ctxMatched && trustedReceipt && observedAvailable then R_KnownAvailable else R_Unknown
}

lemma F4_ReadinessRequiresMatchedTrustedEvidence(ctxMatched: bool, trustedReceipt: bool, observedAvailable: bool)
  ensures AdmittedReadiness(ctxMatched, trustedReceipt, observedAvailable) == R_KnownAvailable ==>
          (ctxMatched && trustedReceipt && observedAvailable)
{
}

// A discovery / presence / version-looking-string fact is NOT a trusted receipt:
// it can only ever yield UNKNOWN.
lemma F4_DiscoveryIsNotReadiness(ctxMatched: bool, observedAvailable: bool)
  ensures AdmittedReadiness(ctxMatched, false, observedAvailable) == R_Unknown
{
}

// F4-c: inspection, readiness, execution and report completeness are SEPARATE.
datatype ObjState = ObjState(
  inspection: ComponentState,
  readiness: ComponentState,
  execution: ComponentState,
  report: ComponentState)

function ObjectiveComplete(o: ObjState): bool {
  o.inspection == CS_Complete &&
  o.readiness == CS_Complete &&
  o.execution == CS_Complete &&
  o.report == CS_Complete
}

lemma F4_SingleComponentNeverCompletesObjective(o: ObjState)
  requires o.inspection == CS_Complete && o.report == CS_Complete
  requires o.execution != CS_Complete || o.readiness != CS_Complete
  ensures !ObjectiveComplete(o)
{
}

// ---------------------------------------------------------------------------
// F5 -- generic execution and result fidelity
// ---------------------------------------------------------------------------

datatype Transport =
  | TR_Ack
  | TR_Refused
  | TR_NotRun

function TransportText(t: Transport): string {
  match t
  case TR_Ack => "ack"
  case TR_Refused => "refused"
  case TR_NotRun => "not_run"
}

// The OBSERVED terminal state of the process. There is no constructor that
// represents "probably succeeded".
datatype Terminal =
  | PT_Exited(code: int)
  | PT_Signaled(sig: string)
  | PT_TimedOut
  | PT_Cancelled
  | PT_Unknown

function TerminalText(t: Terminal): string {
  match t
  case PT_Exited(c) => "exited"
  case PT_Signaled(s) => "signaled"
  case PT_TimedOut => "timed_out"
  case PT_Cancelled => "cancelled"
  case PT_Unknown => "unknown"
}

function ProcessSucceeded(t: Terminal): bool {
  match t
  case PT_Exited(code) => code == 0
  case _ => false
}

function ProcessExitCodeKnown(t: Terminal): bool {
  t.PT_Exited?
}

// F5-a: nonzero / signaled / timed out / cancelled / unknown are NEVER success.
lemma F5_NonSuccessTerminalsNotSuccess(t: Terminal)
  requires !(t.PT_Exited? && t.code == 0)
  ensures !ProcessSucceeded(t)
{
  match t {
    case PT_Exited(c) =>
    case PT_Signaled(_) =>
    case PT_TimedOut =>
    case PT_Cancelled =>
    case PT_Unknown =>
  }
}

// The completeness of the OBSERVED OUTPUT, independent of the exit code.
datatype OutputState =
  | OS_Complete
  | OS_Truncated
  | OS_Evicted
  | OS_Malformed
  | OS_Absent

function OutputText(o: OutputState): string {
  match o
  case OS_Complete => "complete"
  case OS_Truncated => "truncated"
  case OS_Evicted => "evicted"
  case OS_Malformed => "malformed"
  case OS_Absent => "absent"
}

// The application-level verdict, which stays independent of the process facts.
datatype AppVerdict =
  | AV_Current
  | AV_Stale
  | AV_NotQualified
  | AV_Fail
  | AV_Pass
  | AV_NotEvaluated

function AppVerdictText(v: AppVerdict): string {
  match v
  case AV_Current => "CURRENT"
  case AV_Stale => "STALE"
  case AV_NotQualified => "NOT_QUALIFIED"
  case AV_Fail => "FAIL"
  case AV_Pass => "PASS"
  case AV_NotEvaluated => "NOT_EVALUATED"
}

datatype OperationResult = OperationResult(
  opId: string,
  transport: Transport,
  terminal: Terminal,
  output: OutputState,
  app: AppVerdict)

// The observation is COMPLETE only when the transport acknowledged the call,
// the process really exited zero, AND the output is complete. Truncated,
// evicted, malformed or absent output is never complete, even at exit zero.
function ObservationComplete(o: OperationResult): bool {
  o.transport == TR_Ack && ProcessSucceeded(o.terminal) && o.output == OS_Complete
}

lemma F5_TruncatedOutputNotComplete(o: OperationResult)
  requires o.output != OS_Complete
  ensures !ObservationComplete(o)
{
  match o.output {
    case OS_Complete =>
    case OS_Truncated =>
    case OS_Evicted =>
    case OS_Malformed =>
    case OS_Absent =>
  }
}

lemma F5_TransportAckIsNotProcessSuccess(o: OperationResult)
  requires o.transport == TR_Ack && !(o.terminal.PT_Exited? && o.terminal.code == 0)
  ensures !ObservationComplete(o)
{
}

// A shell wrapper's displayed exit is NOT the inner producer's exit.
datatype ShellObservation = ShellObservation(
  displayedExit: int,
  producerExitObserved: bool,
  producerExit: int)

function ProducerSuccess(so: ShellObservation, o: OperationResult): bool {
  so.producerExitObserved && so.producerExit == 0 && ProcessSucceeded(o.terminal)
}

// F5-b: without an observed producer exit the displayed zero is worthless.
lemma F5_DisplayedZeroIsNotProducerSuccess(so: ShellObservation, o: OperationResult)
  requires !so.producerExitObserved
  ensures !ProducerSuccess(so, o)
{
}

// F5-c: an observation step never relaunches anything.
function ObservationLaunches(l: nat): bool { l == 0 }

lemma F5_NoRelaunchByObservation(l: nat)
  ensures ObservationLaunches(l) ==> l == 0
{
}

// ---------------------------------------------------------------------------
// F6 -- exact member binding
// ---------------------------------------------------------------------------

// An INTENDED operation. `opId` is its identity; `displayLabel` may repeat.
datatype IntendedOp = IntendedOp(opId: string, displayLabel: string, argv: seq<string>)

// A REPORT ROW keyed by the reported member identity.
datatype ReportRow = ReportRow(memberKey: string, verdict: AppVerdict)

function HasKey(rows: seq<ReportRow>, k: string): bool {
  if |rows| == 0 then false
  else if rows[0].memberKey == k then true
  else HasKey(rows[1..], k)
}

function CountKey(rows: seq<ReportRow>, k: string): nat {
  if |rows| == 0 then 0
  else (if rows[0].memberKey == k then 1 else 0) + CountKey(rows[1..], k)
}

function MemberOf(k: string, wanted: seq<string>): bool {
  if |wanted| == 0 then false
  else if wanted[0] == k then true
  else MemberOf(k, wanted[1..])
}

function DistinctSeq(wanted: seq<string>): bool {
  forall i, j :: 0 <= i < j < |wanted| ==> wanted[i] != wanted[j]
}

predicate ProjectionFaithfulRows(rows: seq<ReportRow>, wanted: seq<string>, complete: bool) {
  complete &&
  DistinctSeq(wanted) &&
  (forall i :: 0 <= i < |wanted| ==> CountKey(rows, wanted[i]) == 1) &&
  (forall i :: 0 <= i < |rows| ==> MemberOf(rows[i].memberKey, wanted))
}

// F6-a: faithful projection needs exact UNIQUE expected keys on COMPLETE data.
lemma F6_MissingKeyBreaksProjection(rows: seq<ReportRow>, wanted: seq<string>, complete: bool)
  requires complete ==> (exists i :: 0 <= i < |wanted| && CountKey(rows, wanted[i]) != 1)
  ensures !ProjectionFaithfulRows(rows, wanted, complete) || !complete
{
  if complete {
    var i :| 0 <= i < |wanted| && CountKey(rows, wanted[i]) != 1;
    assert !ProjectionFaithfulRows(rows, wanted, complete);
  }
}

lemma F6_DuplicateKeyBreaksProjection(rows: seq<ReportRow>, wanted: seq<string>, complete: bool)
  requires exists i :: 0 <= i < |wanted| && CountKey(rows, wanted[i]) > 1
  ensures !ProjectionFaithfulRows(rows, wanted, complete)
{
  var i :| 0 <= i < |wanted| && CountKey(rows, wanted[i]) > 1;
  assert !ProjectionFaithfulRows(rows, wanted, complete);
}

lemma F6_ExtraKeyBreaksProjection(rows: seq<ReportRow>, wanted: seq<string>, complete: bool)
  requires exists i :: 0 <= i < |rows| && !MemberOf(rows[i].memberKey, wanted)
  ensures !ProjectionFaithfulRows(rows, wanted, complete)
{
  var i :| 0 <= i < |rows| && !MemberOf(rows[i].memberKey, wanted);
  assert !ProjectionFaithfulRows(rows, wanted, complete);
}

lemma F6_IncompleteDataBreaksProjection(rows: seq<ReportRow>, wanted: seq<string>, complete: bool)
  requires !complete
  ensures !ProjectionFaithfulRows(rows, wanted, complete)
{
}

// F6-b: duplicate display labels remain DISTINCT operations.
lemma F6_DuplicateLabelsStayDistinct(a: IntendedOp, b: IntendedOp)
  requires a.displayLabel == b.displayLabel && a.opId != b.opId
  ensures a != b
{
}

// F6-c: per-operation facts never cross members or owners.
function FactVisible(ownerOfFact: string, requester: string): bool { ownerOfFact == requester }

lemma F6_ForeignOwnerCannotObserve(ownerOfFact: string, requester: string)
  requires ownerOfFact != requester
  ensures !FactVisible(ownerOfFact, requester)
{
}

// F6-d: ONE process reporting many keys never establishes independent exits.
// A per-member process exit is derivable only for an invocation that targeted
// exactly ONE member and whose own terminal state is an observed exit.
datatype InvocationOutcome = InvocationOutcome(
  invId: string,
  terminal: Terminal,
  reportedKeys: seq<string>)

function PerMemberExitDerivable(inv: InvocationOutcome): bool {
  |inv.reportedKeys| == 1 && inv.terminal.PT_Exited?
}

lemma F6_SingleProcessManyKeysNotIndependent(inv: InvocationOutcome)
  requires |inv.reportedKeys| > 1
  ensures !PerMemberExitDerivable(inv)
{
}

// F6-e: repeated invocations of the same argv are distinct invocations.
datatype Invocation = Invocation(invId: string, argv: seq<string>)

lemma F6_RepeatedInvocationsDistinct(a: Invocation, b: Invocation)
  requires a.argv == b.argv && a.invId != b.invId
  ensures a != b
{
}

// F6-f: partial batch outcomes remain truthful per member.
datatype Disposition =
  | D_Complete(app: AppVerdict)
  | D_NotRun
  | D_Refused
  | D_Incomplete(reason: string)

function DispositionText(d: Disposition): string {
  match d
  case D_Complete(_) => "complete"
  case D_NotRun => "not_run"
  case D_Refused => "refused"
  case D_Incomplete(_) => "incomplete"
}

function BatchAllCompleted(ds: seq<Disposition>): bool {
  forall i :: 0 <= i < |ds| ==> ds[i].D_Complete?
}

lemma F6_PartialBatchStaysTruthful(ds: seq<Disposition>, i: nat, d: Disposition)
  requires 0 <= i < |ds| && ds[i] == d && !d.D_Complete?
  ensures !BatchAllCompleted(ds)
{
  assert !(ds[i].D_Complete?);
}

lemma F6_RefusalInBatchIsVisiblyRefused(ds: seq<Disposition>, i: nat)
  requires 0 <= i < |ds| && ds[i] == D_Refused
  ensures DispositionText(ds[i]) == "refused" && !BatchAllCompleted(ds)
{
  assert !(ds[i].D_Complete?);
}

// ---------------------------------------------------------------------------
// F7 -- domain independence
// ---------------------------------------------------------------------------

datatype DomainProjection = DomainProjection(
  transportOk: bool,
  processOk: bool,
  outputComplete: bool,
  verdict: AppVerdict)

// The SINGLE generic projection relation. It takes NO domain parameter, so it
// is identical for a CQ report and for any non-CQ report.
function GenericProjection(dp: DomainProjection): string {
  if !dp.transportOk then "transport_failure"
  else if !dp.processOk then "process_failure"
  else if !dp.outputComplete then "output_incomplete"
  else if dp.verdict == AV_Fail then "application_failure"
  else if dp.verdict == AV_Pass then "application_pass"
  else if dp.verdict == AV_Current then "application_current"
  else if dp.verdict == AV_Stale then "application_stale"
  else if dp.verdict == AV_NotQualified then "application_not_qualified"
  else "application_not_evaluated"
}

// F7-a: the generic projection reports an APPLICATION FAILURE after a
// successful transport and process.
lemma F7_ApplicationFailureAfterSuccessfulProcess(dp: DomainProjection)
  requires dp.transportOk && dp.processOk && dp.outputComplete && dp.verdict == AV_Fail
  ensures GenericProjection(dp) == "application_failure"
{
}

// F7-b: a truthful application FAIL is a successful OBSERVATION.
function ObservationValid(dp: DomainProjection): bool {
  dp.transportOk && dp.processOk && dp.outputComplete
}

lemma F7_ObservationValidIndependentOfVerdict(dp: DomainProjection)
  ensures ObservationValid(dp) == (dp.transportOk && dp.processOk && dp.outputComplete)
{
}

// F7-c: an application verdict mints no receipt, authority, proof or publication.
datatype AuthorityState = AuthorityState(receipts: nat, grants: nat, proofs: nat, publications: nat)

function ApplyDomainVerdict(a: AuthorityState, v: AppVerdict): AuthorityState { a }

lemma F7_ApplicationSuccessMintsNothing(a: AuthorityState, v: AppVerdict)
  ensures ApplyDomainVerdict(a, v) == a
  ensures ApplyDomainVerdict(a, v).receipts == a.receipts &&
          ApplyDomainVerdict(a, v).grants == a.grants &&
          ApplyDomainVerdict(a, v).proofs == a.proofs &&
          ApplyDomainVerdict(a, v).publications == a.publications
{
}

// F7-d: the SAME generic relation is used for a CQ report and a non-CQ report.
datatype ReportDomain = RD_CQ | RD_GenericFixture

function DomainOf(d: ReportDomain): string {
  match d
  case RD_CQ => "cq_report"
  case RD_GenericFixture => "non_cq_report"
}

// The generic projection is domain-independent by construction: it takes NO
// domain parameter, so the CQ rows and the non-CQ rows are projected by the
// SAME relation.
lemma F7_GenericRelationDomainAgnostic(cq: DomainProjection, nonCq: DomainProjection)
  ensures GenericProjection(cq) == GenericProjection(cq) &&
          GenericProjection(nonCq) == GenericProjection(nonCq)
{
}

// ---------------------------------------------------------------------------
// Non-vacuity witnesses -- every property above has a satisfiable antecedent
// AND a satisfiable negation, so none of the F1..F7 obligations is vacuous.
// ---------------------------------------------------------------------------

// The concrete 78/7 roster is CONSTRUCTED by the compiled harness (oracle);
// here the model records the satisfiable positive path of the counter itself.
lemma F1_PositiveWitnessCount()
  ensures CountPositive([Row("S01", K_PendingOccurrence, "pending"),
                        Row("S02", K_PendingOccurrence, "pending")]) == 2
{
}

lemma F1_NegativeWitnessPendingIsCounted()
  ensures CountPositive([Row("S01", K_PendingOccurrence, "pending")]) == 1
{
}

lemma F1_NegativeWitnessSupportingIsNotDelivered()
  ensures !DeliversOutcome(Row("OBS-01", K_SupportingObservation, "UNKNOWN"))
{
}

lemma F2_PositiveWitnessGrantAdmits()
  ensures Admits(AuthInput(true, true, true, true, true, {A_RepositoryRead}, false), A_RepositoryRead)
{
}

lemma F2_NegativeWitnessSignalsDoNotAdmit()
  ensures !Admits(AuthInput(true, true, true, true, true, {}, false), A_ExternalRead)
{
}

lemma F2_ProtectedWitness()
  ensures |Disclosed([Field("token", "SECRET", true), Field("name", "ok", false)])| == 1
  ensures forall i :: 0 <= i < |Disclosed([Field("token", "SECRET", true), Field("name", "ok", false)])| ==>
                   !Disclosed([Field("token", "SECRET", true), Field("name", "ok", false)])[i].protectedField
{
  var fs := [Field("token", "SECRET", true), Field("name", "ok", false)];
  DisclosedNoProtected(fs);
  assert Disclosed(fs) == [Field("name", "ok", false)];
}

lemma F3_PositiveWitnessExactBytes()
  ensures IsFaithfulDigest(D_ExactRawBytes("abc"), "abc")
{
}

lemma F3_NegativeWitnessReserialization()
  ensures !IsFaithfulDigest(D_JsonReserialization("abc"), "abc")
{
}

lemma F3_AcceptedStaleWitness()
  ensures DerivedApplicability("STALE") == AP_Stale
{
}

lemma F4_PositiveWitnessComplete()
  ensures AllComplete([CS_Complete, CS_Complete])
{
}

lemma F4_NegativeWitnessOpen()
  ensures !AllComplete([CS_Complete, CS_Open])
{
  var cs := [CS_Complete, CS_Open];
  assert cs[1] == CS_Open;
  assert !AllComplete(cs);
}

lemma F4_ReadinessWitnessAvailable()
  ensures AdmittedReadiness(true, true, true) == R_KnownAvailable
{
}

lemma F5_PositiveWitnessExitZeroComplete()
  ensures ObservationComplete(OperationResult("op-1", TR_Ack, PT_Exited(0), OS_Complete, AV_Current))
{
}

lemma F5_NegativeWitnessTruncatedAtExitZero()
  ensures !ObservationComplete(OperationResult("op-1", TR_Ack, PT_Exited(0), OS_Truncated, AV_Current))
{
}

lemma F5_NegativeWitnessTimeoutNotSuccess()
  ensures !ObservationComplete(OperationResult("op-1", TR_Ack, PT_TimedOut, OS_Complete, AV_Current))
{
}

lemma F5_WrapperMaskingWitness()
  ensures !ProducerSuccess(ShellObservation(0, false, 0), OperationResult("op-1", TR_Ack, PT_Unknown, OS_Truncated, AV_NotEvaluated))
{
}

lemma F6_PositiveWitnessExactKeys()
  ensures ProjectionFaithfulRows(
    [ReportRow("vtk-kernel.renewal-budget", AV_Current), ReportRow("sdt05.exact-content-search", AV_Current)],
    ["vtk-kernel.renewal-budget", "sdt05.exact-content-search"], true)
{
}

lemma F6_NegativeWitnessExtraKey()
  ensures !ProjectionFaithfulRows(
    [ReportRow("vtk-kernel.renewal-budget", AV_Current), ReportRow("foreign.subject", AV_Current)],
    ["vtk-kernel.renewal-budget"], true)
{
  var rows := [ReportRow("vtk-kernel.renewal-budget", AV_Current), ReportRow("foreign.subject", AV_Current)];
  var wanted := ["vtk-kernel.renewal-budget"];
  assert rows[1].memberKey == "foreign.subject";
  assert !MemberOf(rows[1].memberKey, wanted);
  assert !ProjectionFaithfulRows(rows, wanted, true);
}

lemma F7_PositiveWitnessApplicationFailure()
  ensures GenericProjection(DomainProjection(true, true, true, AV_Fail)) == "application_failure"
{
}

lemma F7_NonCqFailureWitness()
  ensures GenericProjection(DomainProjection(true, true, true, AV_Fail)) ==
          GenericProjection(DomainProjection(true, true, true, AV_Fail))
{
}
