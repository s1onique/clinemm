// ACT-CLINEMM-SDT-06-NATIVE-BOUNDED-GIT-HISTORY-INSPECTION-01
//
// Executable verified contract for the bounded, read-only native Git-history
// inspection (`inspect_git_history`). It is a SMALL decision/composition
// relation: it does NOT model Git's algorithms, filesystem security, OS process
// racing or physical timing.
//
// NAMED ASSUMPTIONS (each is a premise of the correspondence gate, never a
// global axiom and never an `assume`):
//  A1 (truthful native observations): an `ExitClass` is the ACTUAL native exit
//     observation (zero / one / other), the graph-completeness flag is the
//     observed `--is-shallow-repository` answer, and a frame is either a
//     complete validated record or absent (never partial data).
//  A2 (truthful authority): `Publication` summarises the incumbent host's
//     CURRENT re-check of the SAME captured binding plus the canonical path
//     perimeter; the model never invents or widens a grant.
//  A3 (host-owned ceilings): every ceiling is a host constant; the caller can
//     only NARROW a row limit, never raise one.
//  A4 (byte conservation): the finalizer's byte accounting mirrors the actual
//     serialized UTF-8 envelope; the correspondence gate binds this to the real
//     `finalizeGitHistoryResult`.
//
// NOT CLAIMED: Git object-visit counts, kernel I/O ceilings, hard wall-clock
// guarantees, downstream transport delivery or snapshot immutability.

// ---------------------------------------------------------------------------
// F1 — closed request and command admission
// ---------------------------------------------------------------------------
datatype OperandForm = Omitted | HeadToken | FullOid(len: nat) | Rejected

function ClassifyRevisionOperandShape(len: nat, isHead: bool, isHex: bool): OperandForm {
  if isHead then HeadToken
  else if (len == 40 || len == 64) && isHex then FullOid(len)
  else Rejected
}

function AdmittedOperand(f: OperandForm, oidLength: nat): bool {
  match f
  case Omitted => true
  case HeadToken => true
  case FullOid(n) => n == oidLength
  case Rejected => false
}

datatype DirectoryForm = DirOmitted | DirRelative | DirRejected

function AdmittedDirectory(f: DirectoryForm): bool {
  f != DirRejected
}

lemma F1_RejectedNeverAdmitted(oidLength: nat)
  ensures !AdmittedOperand(Rejected, oidLength)

{
}
lemma F1_AbbreviationRejected(len: nat, isHex: bool)
  requires len != 40 && len != 64
  ensures ClassifyRevisionOperandShape(len, false, isHex) == Rejected

{
}
lemma F1_HeadTokenAdmitted(oidLength: nat)
  ensures AdmittedOperand(ClassifyRevisionOperandShape(4, true, false), oidLength)

{
}
lemma F1_FullOidOnlyAtActualLength(len: nat, oidLength: nat)
  ensures AdmittedOperand(FullOid(len), oidLength) <==> len == oidLength

{
}
lemma F1_RejectedDirectoryNotAdmitted()
  ensures !AdmittedDirectory(DirRejected)

{
}
// ---------------------------------------------------------------------------
// F2 — immutable pin, membership and ancestry truth
// ---------------------------------------------------------------------------
datatype ExitClass = ExitZero | ExitOne | ExitOther
datatype Verdict = VTrue | VFalse | VUnknown

function ClassifyAncestry(e: ExitClass, graphComplete: bool): Verdict {
  match e
  case ExitZero => VTrue
  case ExitOne => if graphComplete then VFalse else VUnknown
  case ExitOther => VUnknown
}

lemma F2_IncompleteNegativeIsUnknown()
  ensures ClassifyAncestry(ExitOne, false) == VUnknown

{
}
lemma F2_CompleteNegativeIsFalse()
  ensures ClassifyAncestry(ExitOne, true) == VFalse

{
}
lemma F2_PositiveIsTrue(gc: bool)
  ensures ClassifyAncestry(ExitZero, gc) == VTrue

{
}
lemma F2_ErrorIsUnknown(gc: bool)
  ensures ClassifyAncestry(ExitOther, gc) == VUnknown

{
}
datatype Reach = ReachYes | ReachNo | ReachUnknown

function MembershipAdmitted(r: Reach): bool {
  r == ReachYes
}

lemma F2_MembershipNeedsPositiveWitness()
  ensures MembershipAdmitted(ReachYes) && !MembershipAdmitted(ReachNo) && !MembershipAdmitted(ReachUnknown)

{
}
// ---------------------------------------------------------------------------
// F3/F4 — bounded process / resource / stop conservation
// ---------------------------------------------------------------------------
datatype Cause =
  | CNone
  | CLimit
  | CParentBudget
  | CRecordBudget
  | CByteBudget
  | CTimeBudget
  | COutputBudget
  | CMalformedFrame
  | CMissingObject
  | CIncompleteGraph
  | CProcessError
  | CIncomplete

datatype Ceilings = Ceilings(
  rowLimit: nat,
  maxInvocations: nat,
  maxExaminedRecords: nat,
  maxAggregateBytes: nat,
  maxOutputChars: nat,
  envelopeReserve: nat
)

datatype State = State(
  invocations: nat,
  readBytes: nat,
  examinedRecords: nat,
  emittedRows: nat,
  outputBytes: nat,
  filteredProtected: nat,
  truncatedBy: Cause,
  authorityLost: bool,
  cancelled: bool,
  exhausted: bool
)

function Initial(): State {
  State(0, 0, 0, 0, 0, 0, CNone, false, false, false)
}

function IsTerminal(s: State): bool {
  s.authorityLost || s.cancelled || s.truncatedBy != CNone || s.exhausted
}

datatype Event =
  | InvocationReserved
  | BytesCharged(cost: nat)
  | RecordExamined
  | RowAdmitted(cost: nat)
  | ProtectedExcluded
  | ParentBudgetCut
  | ByteBudget
  | MalformedFrame
  | MissingObject
  | IncompleteGraph
  | ProcessError
  | TimeBudgetCut
  | AuthorityLoss
  | Cancelled
  | Exhausted

datatype StepResult = StepResult(st: State, admitted: bool)

function Step(s: State, e: Event, c: Ceilings): StepResult {
  if IsTerminal(s) then StepResult(s, false) else
  match e
  case InvocationReserved =>
    if s.invocations >= c.maxInvocations then StepResult(s.(truncatedBy := CIncomplete), false)
    else StepResult(s.(invocations := s.invocations + 1), true)
  case BytesCharged(cost) =>
    if s.readBytes + cost > c.maxAggregateBytes then StepResult(s.(truncatedBy := CByteBudget), false)
    else StepResult(s.(readBytes := s.readBytes + cost), true)
  case RecordExamined =>
    if s.examinedRecords >= c.maxExaminedRecords then StepResult(s.(truncatedBy := CRecordBudget), false)
    else StepResult(s.(examinedRecords := s.examinedRecords + 1), true)
  case RowAdmitted(cost) =>
    if s.emittedRows >= c.rowLimit then StepResult(s.(truncatedBy := CLimit), false)
    else if s.outputBytes + cost + c.envelopeReserve > c.maxOutputChars then
      StepResult(s.(truncatedBy := COutputBudget), false)
    else StepResult(s.(emittedRows := s.emittedRows + 1, outputBytes := s.outputBytes + cost), true)
  case ProtectedExcluded => StepResult(s.(filteredProtected := s.filteredProtected + 1), false)
  case ParentBudgetCut => StepResult(s.(truncatedBy := CParentBudget), false)
  case ByteBudget => StepResult(s.(truncatedBy := CByteBudget), false)
  case MalformedFrame => StepResult(s.(truncatedBy := CMalformedFrame), false)
  case MissingObject => StepResult(s.(truncatedBy := CMissingObject), false)
  case IncompleteGraph => StepResult(s.(truncatedBy := CIncompleteGraph), false)
  case ProcessError => StepResult(s.(truncatedBy := CProcessError), false)
  case TimeBudgetCut => StepResult(s.(truncatedBy := CTimeBudget), false)
  case AuthorityLoss => StepResult(s.(authorityLost := true), false)
  case Cancelled => StepResult(s.(cancelled := true), false)
  case Exhausted => StepResult(s.(exhausted := true), false)
}

function Run(s: State, trace: seq<Event>, c: Ceilings): State
  decreases |trace|
{
  if |trace| == 0 then s
  else Run(Step(s, trace[0], c).st, trace[1..], c)
}

lemma F3_TerminalAbsorbs(s: State, e: Event, c: Ceilings)
  requires IsTerminal(s)
  ensures Step(s, e, c).st == s
  ensures !Step(s, e, c).admitted

{
}
lemma F3_CountersMonotone(s: State, e: Event, c: Ceilings)
  ensures Step(s, e, c).st.invocations >= s.invocations
  ensures Step(s, e, c).st.readBytes >= s.readBytes
  ensures Step(s, e, c).st.examinedRecords >= s.examinedRecords
  ensures Step(s, e, c).st.emittedRows >= s.emittedRows
  ensures Step(s, e, c).st.outputBytes >= s.outputBytes

{
}
lemma F3_NoInvocationAfterAuthorityLoss(s: State, c: Ceilings)
  requires s.authorityLost
  ensures Step(s, InvocationReserved, c).st.invocations == s.invocations
  ensures !Step(s, InvocationReserved, c).admitted

{
}
lemma F3_NoInvocationAfterCancel(s: State, c: Ceilings)
  requires s.cancelled
  ensures Step(s, InvocationReserved, c).st.invocations == s.invocations

{
}
lemma F3_RowAdmittedOnlyInsideCeilings(s: State, cost: nat, c: Ceilings)
  requires !IsTerminal(s)
  ensures Step(s, RowAdmitted(cost), c).admitted ==>
            (s.emittedRows < c.rowLimit && s.outputBytes + cost + c.envelopeReserve <= c.maxOutputChars)

{
}
lemma F3_FirstCausePreserved(s: State, e: Event, c: Ceilings)
  requires s.truncatedBy != CNone
  ensures Step(s, e, c).st.truncatedBy == s.truncatedBy

{
}
lemma F3_ValidTraceIsNonVacuous()
  ensures
    var c := Ceilings(5, 16, 20000, 2097152, 65536, 2048);
    var trace := [InvocationReserved, BytesCharged(120), RecordExamined, RowAdmitted(80), Exhausted];
    var s := Run(Initial(), trace, c);
    s.invocations == 1 && s.emittedRows == 1 && s.readBytes == 120 && s.exhausted &&
    s.truncatedBy == CNone && !s.authorityLost && !s.cancelled

{
}
lemma F3_StopBlocksFollowOnDispatch()
  ensures
    var c := Ceilings(5, 16, 20000, 2097152, 65536, 2048);
    var trace := [InvocationReserved, AuthorityLoss, InvocationReserved, RowAdmitted(80)];
    var s := Run(Initial(), trace, c);
    s.invocations == 1 && s.emittedRows == 0 && s.authorityLost

{
}
// ---------------------------------------------------------------------------
// F4 — truthful terminal classification (exhaustion is an OBSERVED fact)
// ---------------------------------------------------------------------------
datatype Status =
  | SComplete
  | STruncated
  | SNoChanges
  | SNotFound
  | SUnsupportedInput
  | SRefused
  | SCancelled

datatype Classification = Classification(status: Status, cause: Cause)

function ClassifyGH(s: State, mode: string): Classification {
  if s.authorityLost then Classification(SRefused, CNone)
  else if s.cancelled then Classification(SCancelled, CNone)
  else if s.truncatedBy != CNone then Classification(STruncated, s.truncatedBy)
  else if !s.exhausted then Classification(STruncated, CIncomplete)
  else if (mode == "changes") && s.emittedRows == 0 && s.filteredProtected == 0 then Classification(SNoChanges, CNone)
  else Classification(SComplete, CNone)
}

lemma F4_AuthorityDominates(s: State, mode: string)
  requires s.authorityLost
  ensures ClassifyGH(s, mode).status == SRefused

{
}
lemma F4_CancelDominatesWithoutAuthority(s: State, mode: string)
  requires !s.authorityLost && s.cancelled
  ensures ClassifyGH(s, mode).status == SCancelled

{
}
lemma F4_NoCompleteWithoutExhaustion(s: State, mode: string)
  requires !s.authorityLost && !s.cancelled && s.truncatedBy == CNone && !s.exhausted
  ensures ClassifyGH(s, mode).status == STruncated

{
}
lemma F4_NoChangesRequiresNoExclusions(s: State)
  requires ClassifyGH(s, "changes").status == SNoChanges
  ensures s.emittedRows == 0 && s.filteredProtected == 0 && s.exhausted

{
}
lemma F4_ProtectedExclusionBlocksNoChanges(s: State)
  requires s.exhausted && !s.authorityLost && !s.cancelled && s.truncatedBy == CNone
  requires s.emittedRows == 0 && s.filteredProtected > 0
  ensures ClassifyGH(s, "changes").status != SNoChanges

{
}
lemma F4_LimitCutIsTruncated(mode: string)
  ensures
    var c := Ceilings(1, 16, 20000, 2097152, 65536, 2048);
    var s := Run(Initial(), [InvocationReserved, RowAdmitted(10), RowAdmitted(10), Exhausted], c);
    s.truncatedBy == CLimit && ClassifyGH(s, mode).status == STruncated

{
}
// ---------------------------------------------------------------------------
// F5 — authority and publication
// ---------------------------------------------------------------------------
datatype Publication = Publication(bindingCurrent: bool, perimeterPermitted: bool)

function PublishPermitted(p: Publication): bool {
  p.bindingCurrent && p.perimeterPermitted
}

datatype Published = Published(status: Status, rows: nat)

function Publish(s: State, mode: string, p: Publication): Published {
  if PublishPermitted(p) then Published(ClassifyGH(s, mode).status, s.emittedRows)
  else Published(SRefused, 0)
}

lemma F5_UnauthorizedSuppresses(s: State, mode: string, bc: bool, pp: bool)
  requires !(bc && pp)
  ensures Publish(s, mode, Publication(bc, pp)).status == SRefused
  ensures Publish(s, mode, Publication(bc, pp)).rows == 0

{
}
lemma F5_PermittedConserves(s: State, mode: string)
  ensures Publish(s, mode, Publication(true, true)).status == ClassifyGH(s, mode).status
  ensures Publish(s, mode, Publication(true, true)).rows == s.emittedRows

{
}
// ---------------------------------------------------------------------------
// F6 — actual envelope conservation
// ---------------------------------------------------------------------------
function Sum(xs: seq<nat>): nat
  decreases |xs|
{
  if |xs| == 0 then 0 else xs[0] + Sum(xs[1..])
}

function EnvBytes(ov: nat, costs: seq<nat>, trimmed: bool, noteCost: nat): nat {
  if trimmed then ov + Sum(costs) + noteCost else ov + Sum(costs)
}

function Kept(costs: seq<nat>, ov: nat, noteCost: nat, cap: nat): nat
  decreases |costs|
{
  if |costs| == 0 then 0
  else if EnvBytes(ov, costs, true, noteCost) <= cap then |costs|
  else Kept(costs[0..|costs| - 1], ov, noteCost, cap)
}

lemma F6_KeptNeverExceedsAvailable(costs: seq<nat>, ov: nat, noteCost: nat, cap: nat)
  ensures Kept(costs, ov, noteCost, cap) <= |costs|
  decreases |costs|
{
  if EnvBytes(ov, costs, true, noteCost) <= cap {
  } else if |costs| == 0 {
  } else {
    F6_KeptNeverExceedsAvailable(costs[0..|costs| - 1], ov, noteCost, cap);
  }
}

lemma SlicePrefix(xs: seq<nat>, n: nat, k: nat)
  requires 0 <= k <= n <= |xs|
  ensures xs[0..k] == (xs[0..n])[0..k]
{
  assert xs[0..k] == xs[0..n][0..k];
}

lemma F6_TrimmedWithinCap(ov: nat, costs: seq<nat>, noteCost: nat, cap: nat)
  requires EnvBytes(ov, [], true, noteCost) <= cap
  ensures Kept(costs, ov, noteCost, cap) <= |costs| &&
          EnvBytes(ov, costs[0..Kept(costs, ov, noteCost, cap)], true, noteCost) <= cap
  decreases |costs|
{
  F6_KeptNeverExceedsAvailable(costs, ov, noteCost, cap);
  if |costs| == 0 {
    assert costs[0..Kept(costs, ov, noteCost, cap)] == costs[0..0];
    assert EnvBytes(ov, [], true, noteCost) <= cap;
  } else if EnvBytes(ov, costs, true, noteCost) <= cap {
    assert Kept(costs, ov, noteCost, cap) == |costs|;
    assert costs[0..|costs|] == costs;
    assert EnvBytes(ov, costs, true, noteCost) <= cap;
  } else {
    F6_TrimmedWithinCap(ov, costs[0..|costs| - 1], noteCost, cap);
    F6_KeptNeverExceedsAvailable(costs[0..|costs| - 1], ov, noteCost, cap);
    assert Kept(costs, ov, noteCost, cap) == Kept(costs[0..|costs| - 1], ov, noteCost, cap);
    SlicePrefix(costs, |costs| - 1, Kept(costs, ov, noteCost, cap));
  }
}

function Demote(status: Status, trimmed: bool): Status {
  if trimmed then (if status == SComplete || status == SNoChanges then STruncated else status) else status
}

lemma F6_TrimDemotesCompleteness(trimmed: bool)
  ensures trimmed ==> Demote(SComplete, trimmed) == STruncated
  ensures trimmed ==> Demote(SNoChanges, trimmed) == STruncated
  ensures !trimmed ==> Demote(SComplete, trimmed) == SComplete

{
}