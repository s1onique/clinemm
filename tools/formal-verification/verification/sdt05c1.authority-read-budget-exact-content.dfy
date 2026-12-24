// ACT-CLINEMM-SDT-05-C1-AUTHORITY-PHYSICAL-READ-BUDGET-AND-EXACT-CONTENT-CLOSURE-01
//
// Executable verified contract for the C1 repair of `search_workspace_text`.
// This is a SUCCESSOR to the frozen parent model
//   tools/formal-verification/verification/sdt05.exact-content-search.dfy
// (SHA-256 5f1233e1013b7e8d293b11f1b6768ea178be21a780e67517a22655a7cc6aba3a),
// which is NOT modified and is re-verified + re-executed with its 22-row
// oracle. The parent proves the pure decision relation; the parent explicitly
// does NOT prove that authority is consumed at the ACTUAL USE and PUBLICATION
// boundary, that the aggregate/per-file allowance is a PRECONDITION of the
// native read, that the PHYSICAL returned bytes are charged, or that exactly
// ONE leading encoding marker is removed. Those are the six families below.
//
// NAMED ASSUMPTIONS (each is a premise of a lemma, never a global axiom):
//  A1 (authority truthfulness): `Authority` values are the INCUMBENT host's
//     CURRENT observations about the SAME bound identity (root/task/owner/
//     grant/decision epoch) and the live per-path policy. The model composes
//     those observations; it does not claim an omniscient filesystem or a
//     security proof.
//  A2 (native read report): the native boundary never transfers more than the
//     allowance it was handed and reports the PHYSICAL transferred count. The
//     model FAILS CLOSED when a report exceeds the allowance.
//  A3 (strict decoded code units): the model operates on the DECODED UTF-16
//     code-unit sequence produced by the strict UTF-8 decoder; that decoder
//     removes AT MOST ONE leading U+FEFF. The decoder itself is qualified by
//     the production fixtures (double/single/no BOM, supplementary code point,
//     invalid UTF-8, NUL).
//
// NOT CLAIMED: atomic filesystem snapshot, OS race immunity, physical-time
// proof, encoder correctness beyond correspondence, native extension execution.

// ---------------------------------------------------------------------------
// C1-F1 — bound authority consumed at the actual USE and PUBLICATION boundary
// ---------------------------------------------------------------------------
datatype Binding = Binding(root: nat, task: nat, owner: nat, grant: nat, epoch: nat)

datatype Authority = Authority(
  bound: Binding,
  current: Binding,
  live: bool,
  valid: bool,
  pathOk: bool
)

function AuthorityCurrent(a: Authority): bool {
  a.live && a.valid && a.bound == a.current
}

/** The single "may this bound authority be USED right now" predicate. */
function UseAuthorized(a: Authority): bool {
  AuthorityCurrent(a) && a.pathOk
}

lemma F1_ChangedBindingIsNotTheBinding(
  bound: Binding, current: Binding, live: bool, valid: bool, pathOk: bool
)
  requires bound != current
  ensures !UseAuthorized(Authority(bound, current, live, valid, pathOk))
{
}

lemma F1_RevokedAuthorityIsNotAuthorized(
  b: Binding, valid: bool, pathOk: bool
)
  requires true
  ensures !UseAuthorized(Authority(b, b, false, valid, pathOk))
{
}

lemma F1_DeniedPathIsNotAuthorized(
  b: Binding, live: bool, valid: bool
)
  ensures !UseAuthorized(Authority(b, b, live, valid, false))
{
}

// ---------------------------------------------------------------------------
// C1-F3 — the aggregate and per-file allowances are PRECONDITIONS of the read
// ---------------------------------------------------------------------------
datatype Budget = Budget(used: nat, totalCap: nat)

function Remaining(b: Budget): nat {
  if b.used >= b.totalCap then 0 else b.totalCap - b.used
}

/** min(remaining per-file allowance, remaining aggregate allowance). */
function Allowance(fileCap: nat, remainingAggregate: nat): nat {
  if fileCap < remainingAggregate then fileCap else remainingAggregate
}

function Charge(b: Budget, actual: nat): Budget {
  Budget(b.used + actual, b.totalCap)
}

lemma F3_AllowanceIsBounded(fileCap: nat, remaining: nat)
  ensures Allowance(fileCap, remaining) <= fileCap
  ensures Allowance(fileCap, remaining) <= remaining
{
}

lemma F3_ChargeConservesAggregateCap(b: Budget, actual: nat)
  requires b.used <= b.totalCap
  requires actual <= Remaining(b)
  ensures Charge(b, actual).used <= b.totalCap
  ensures Charge(b, actual).used == b.used + actual
{
  if b.used >= b.totalCap {
    assert Remaining(b) == 0;
    assert actual == 0;
  }
}

lemma F3_ZeroRemainingAdmitsZeroAllowance(fileCap: nat)
  ensures Remaining(Budget(0, 0)) == 0
  ensures Allowance(fileCap, Remaining(Budget(0, 0))) == 0
{
  assert Remaining(Budget(0, 0)) == 0;
}

lemma F3_ExactFitAllowanceIsTheRemainder(fileCap: nat, remaining: nat)
  requires remaining <= fileCap
  ensures Allowance(fileCap, remaining) == remaining
{
}

lemma F3_PerFileCapBindsWhenItIsTheSmaller(fileCap: nat, remaining: nat)
  requires fileCap <= remaining
  ensures Allowance(fileCap, remaining) == fileCap
{
}

function MinN(a: nat, b: nat): nat { if a < b then a else b }

// One native read chunk: what the reader was ASKED for, and what it reports.
datatype Chunk = Chunk(requested: nat, returned: nat)

/**
 * The physical budget step. A chunk is admitted ONLY when the request does not
 * exceed the admitted allowance AND the reported transfer does not exceed the
 * request (assumption A2). The bytes charged are the PHYSICAL returned count.
 * A rejected chunk charges NOTHING and is never credited.
 */
function StepBudget(b: Budget, fileCap: nat, c: Chunk): Budget {
  if c.requested <= Allowance(fileCap, Remaining(b)) && c.returned <= c.requested then
    Charge(b, c.returned)
  else b
}

function RunBudget(b: Budget, fileCap: nat, chunks: seq<Chunk>): Budget
  decreases |chunks|
{
  if |chunks| == 0 then b
  else RunBudget(StepBudget(b, fileCap, chunks[0]), fileCap, chunks[1..])
}

lemma F3_StepAdmitsOnlyWithinAllowance(b: Budget, fileCap: nat, c: Chunk)
  requires b.used <= b.totalCap
  requires c.requested <= Allowance(fileCap, Remaining(b))
  requires c.returned <= c.requested
  ensures StepBudget(b, fileCap, c).used == b.used + c.returned
  ensures StepBudget(b, fileCap, c).used <= b.totalCap
{
  F3_AllowanceIsBounded(fileCap, Remaining(b));
  F3_ChargeConservesAggregateCap(b, c.returned);
}

lemma F3_StepNeverCreditsOrUncharges(b: Budget, fileCap: nat, c: Chunk)
  ensures StepBudget(b, fileCap, c).used >= b.used
  ensures StepBudget(b, fileCap, c).used <= b.used + c.returned
{
  if b.used >= b.totalCap {
    assert Remaining(b) == 0;
  }
}

lemma F3_RunConservesAggregateCap(b: Budget, fileCap: nat, chunks: seq<Chunk>)
  requires b.used <= b.totalCap
  ensures RunBudget(b, fileCap, chunks).used <= b.totalCap
  ensures RunBudget(b, fileCap, chunks).used >= b.used
  decreases |chunks|
{
  if |chunks| == 0 {
  } else {
    var c := chunks[0];
    var allow := Allowance(fileCap, Remaining(b));
    if c.requested <= allow && c.returned <= c.requested {
      F3_StepAdmitsOnlyWithinAllowance(b, fileCap, c);
      F3_RunConservesAggregateCap(StepBudget(b, fileCap, c), fileCap, chunks[1..]);
    } else {
      F3_StepNeverCreditsOrUncharges(b, fileCap, c);
      assert StepBudget(b, fileCap, c) == b;
      F3_RunConservesAggregateCap(b, fileCap, chunks[1..]);
    }
  }
}

// ---------------------------------------------------------------------------
// C1-F2 — publication safety: the final disclosure decision is SUBORDINATE to
// CURRENT authority and INDEPENDENT of the terminal scan state.
// ---------------------------------------------------------------------------
datatype Row = Row(
  status: string,
  cause: string,
  disclosed: nat,
  readBytes: nat,
  requested: nat,
  column: nat,
  previewUnits: nat
)

/**
 * The FINAL DISCLOSURE DECISION. It is subordinate to CURRENT authority and
 * independent of the terminal scan state: an unauthorised egress suppresses
 * every retained row, path, preview and counter, while the `requested`
 * observation is kept because it is a transport fact, not disclosed content.
 */
function DiscloseRow(r: Row, egressAuthorized: bool): Row {
  if egressAuthorized then r else Row("refused", "none", 0, 0, r.requested, 0, 0)
}

lemma F2_RefusalDominatesAnyStaleCandidate(r: Row)
  ensures DiscloseRow(r, false).status == "refused"
  ensures DiscloseRow(r, false).cause == "none"
  ensures DiscloseRow(r, false).disclosed == 0
  ensures DiscloseRow(r, false).readBytes == 0
  ensures DiscloseRow(r, false).column == 0
  ensures DiscloseRow(r, false).previewUnits == 0
{
}

lemma F2_ValidAuthorityPublishesTheOriginalCandidate(r: Row)
  ensures DiscloseRow(r, true) == r
{
}

lemma F2_RefusalDominatesATruncatedCandidate(r: Row)
  requires r.status == "truncated"
  ensures DiscloseRow(r, false).status == "refused"
  ensures DiscloseRow(r, false).cause == "none"
  ensures DiscloseRow(r, false).disclosed == 0
{
}

lemma F2_RefusalDominatesACompleteCandidate(r: Row)
  requires r.status == "complete"
  ensures DiscloseRow(r, false).status == "refused"
  ensures DiscloseRow(r, false).disclosed == 0
{
}

// ---------------------------------------------------------------------------
// C1-F5 — exact byte-to-text and line identity (strict decoded code units)
// ---------------------------------------------------------------------------
function StripOneBom(cs: seq<int>): seq<int> {
  if |cs| > 0 && cs[0] == 0xFEFF then cs[1..] else cs
}

lemma F5_AtMostOneMarkerRemoved(cs: seq<int>)
  ensures |StripOneBom(cs)| == |cs| || (|cs| > 0 && |StripOneBom(cs)| == |cs| - 1)
  ensures |StripOneBom(cs)| >= |cs| - 1
{
}

lemma F5_DoubleBomKeepsTheSecondMarker(cs: seq<int>)
  requires |cs| >= 2 && cs[0] == 0xFEFF && cs[1] == 0xFEFF
  ensures |StripOneBom(cs)| == |cs| - 1
  ensures StripOneBom(cs)[0] == 0xFEFF
{
}

lemma F5_SingleBomIsRemoved(cs: seq<int>)
  requires |cs| >= 1 && cs[0] == 0xFEFF
  ensures |StripOneBom(cs)| == |cs| - 1
{
}

lemma F5_NoLeadingBomIsPreserved(cs: seq<int>)
  requires |cs| == 0 || cs[0] != 0xFEFF
  ensures StripOneBom(cs) == cs
{
}

function FindLf(text: seq<int>): nat
  decreases |text|
{
  if |text| == 0 then 0
  else if text[0] == 0x0A then 0
  else 1 + FindLf(text[1..])
}

function LineEnd(text: seq<int>): nat {
  var nl := FindLf(text);
  if nl >= |text| then |text|
  else if nl > 0 && text[nl - 1] == 0x0D then nl - 1
  else nl
}

function FirstLine(text: seq<int>): seq<int> {
  text[0..LineEnd(text)]
}

function SplitLines(text: seq<int>): seq<seq<int>>
  decreases |text|
{
  if |text| == 0 then []
  else if FindLf(text) >= |text| then [FirstLine(text)]
  else [FirstLine(text)] + SplitLines(text[FindLf(text) + 1..])
}

lemma F5_LoneCrAtEofIsRetained(cs: seq<int>)
  requires |cs| > 0
  requires FindLf(cs) >= |cs|
  requires cs[|cs| - 1] == 0x0D
  ensures FirstLine(cs) == cs
{
}

lemma F5_CrlfTerminatorIsStripped(cs: seq<int>)
  requires FindLf(cs) < |cs|
  requires FindLf(cs) > 0
  requires cs[FindLf(cs) - 1] == 0x0D
  ensures FirstLine(cs) == cs[0 .. FindLf(cs) - 1]
{
}

lemma F5_LoneCrInsideLineIsRetained(cs: seq<int>)
  requires FindLf(cs) < |cs|
  requires FindLf(cs) > 0
  requires cs[FindLf(cs) - 1] != 0x0D
  ensures FirstLine(cs) == cs[0 .. FindLf(cs)]
{
}

/** First occurrence of `literal` in `line` at or after `i`, or -1. */
function OccurrenceFrom(line: seq<int>, literal: seq<int>, i: nat): int
  decreases |line| - i
{
  if |literal| == 0 then -1
  else if i + |literal| > |line| then -1
  else if line[i .. i + |literal|] == literal then i as int
  else OccurrenceFrom(line, literal, i + 1)
}

function MatchedLines(lines: seq<seq<int>>, literal: seq<int>): nat
  decreases |lines|
{
  if |lines| == 0 then 0
  else
    var rest := MatchedLines(lines[1..], literal);
    if OccurrenceFrom(lines[0], literal, 0) >= 0 then 1 + rest else rest
}

/** One-based UTF-16 code-unit column of the FIRST matching line (0 if none). */
function FirstColumn(lines: seq<seq<int>>, literal: seq<int>): nat
  decreases |lines|
{
  if |lines| == 0 then 0
  else
    var idx := OccurrenceFrom(lines[0], literal, 0);
    if idx >= 0 then (idx + 1) as nat else FirstColumn(lines[1..], literal)
}

/** UTF-16 code units of the FIRST matching line preview (0 if none). */
function FirstPreviewUnits(lines: seq<seq<int>>, literal: seq<int>): nat
  decreases |lines|
{
  if |lines| == 0 then 0
  else
    var idx := OccurrenceFrom(lines[0], literal, 0);
    if idx >= 0 then |lines[0]| else FirstPreviewUnits(lines[1..], literal)
}

lemma F5_ColumnIsEarliestOneBased(line: seq<int>, literal: seq<int>)
  requires |literal| > 0
  requires OccurrenceFrom(line, literal, 0) >= 0
  ensures FirstColumn([line], literal) == (OccurrenceFrom(line, literal, 0) + 1) as nat
{
}

// ---------------------------------------------------------------------------
// C1-F4 — truthful completion: only an OBSERVED exhaustion may complete
// ---------------------------------------------------------------------------
function Verdict(exhaustedObserved: bool, matchedRows: nat): string {
  if !exhaustedObserved then "truncated"
  else if matchedRows == 0 then "no_matches"
  else "complete"
}

lemma F4_SuccessRequiresObservedExhaustion(ex: bool, rows: nat)
  requires Verdict(ex, rows) == "complete" || Verdict(ex, rows) == "no_matches"
  ensures ex
{
}

lemma F4_UnexhaustedFrontierIsNeverSuccess(ex: bool, rows: nat)
  requires !ex
  ensures Verdict(ex, rows) == "truncated"
{
}

// ---------------------------------------------------------------------------
// C1-F6 — conservation: no branch invents disclosure, bytes or authority
// ---------------------------------------------------------------------------
lemma F6_RequestedNeverExceedsAllowance(s: Scenario)
  ensures ModelRow(s).requested <= Allowance(s.fileCap, Remaining(Budget(s.usedBefore, s.totalCap)))
{
}

lemma F6_DisclosedNeverExceedsMatched(s: Scenario)
  ensures ModelRow(s).disclosed <= MatchedLines(SplitLines(StripOneBom(s.text)), s.literal)
{
}

lemma F6_UnauthorizedEgressDisclosesNoRow(s: Scenario)
  requires !UseAuthorized(s.authEgress)
  ensures ModelRow(s).disclosed == 0
  ensures ModelRow(s).readBytes == 0
  ensures ModelRow(s).column == 0
  ensures ModelRow(s).previewUnits == 0
{
}

// ---------------------------------------------------------------------------
// Row projection — the exact oracle row a scenario produces
// ---------------------------------------------------------------------------
datatype Scenario = Scenario(
  text: seq<int>,
  literal: seq<int>,
  fileBytes: nat,
  fileCap: nat,
  totalCap: nat,
  usedBefore: nat,
  authUse: Authority,
  authEgress: Authority,
  readErrorReported: bool,
  chargedOnError: nat,
  cancelledAfterRead: bool,
  exhaustedObserved: bool
)

/** The scan candidate of a read that WAS authorized at the use boundary. */
function CandidateRow(s: Scenario): Row {
  var remaining := Remaining(Budget(s.usedBefore, s.totalCap));
  var allowance := Allowance(s.fileCap, remaining);
  if s.readErrorReported then
    Row("truncated", "read_error", 0, s.usedBefore + MinN(s.chargedOnError, allowance), allowance, 0, 0)
  else if s.fileBytes > allowance then
    Row("truncated", if remaining < s.fileCap then "read_byte_budget" else "file_size_budget",
        0, s.usedBefore, allowance, 0, 0)
  else if s.cancelledAfterRead then
    Row("cancelled", "none", 0, 0, allowance, 0, 0)
  else
    var lines := SplitLines(StripOneBom(s.text));
    var count := MatchedLines(lines, s.literal);
    Row(
      Verdict(s.exhaustedObserved, count),
      if s.exhaustedObserved then "none" else "incomplete",
      count, s.usedBefore + s.fileBytes, allowance,
      FirstColumn(lines, s.literal), FirstPreviewUnits(lines, s.literal))
}

/**
 * The published row for a scenario: no read is dispatched at all unless the
 * bound authority was usable at the USE boundary, and the FINAL DISCLOSURE
 * DECISION (DiscloseRow) is applied to every candidate, so an unauthorised
 * egress dominates every terminal scan state.
 */
function ModelRow(s: Scenario): Row {
  if !UseAuthorized(s.authUse) then
    Row("refused", "none", 0, 0, 0, 0, 0)
  else
    DiscloseRow(CandidateRow(s), UseAuthorized(s.authEgress))
}

