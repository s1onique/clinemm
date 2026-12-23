// ACT-CLINEMM-DHP-03-07-SESSION-FORK-POINT-AND-HISTORY-CONSERVATION-01
//
// FORMAL MODEL — F1..F7 for the incumbent HISTORICAL SESSION-FORK CUT.
//
// The model expresses the ACTUAL supported, READ-ONLY HEAD-ORDERED CUT of the
// incumbent production seam:
//
//   sdk/packages/core/src/session/checkpoint-restore.ts
//     * getUserRunSpan            (user-run span of a persisted message)
//     * findUserRunMessage        (index of the selected user run)
//     * trimMessagesBeforeUserRun (exclusive prefix, before user-run N)
//     * trimMessagesToCheckpoint  (inclusive prefix, through user-run N)
//
// driven by the desktop-kickoff fork point `forkBeforeRunCount` of
// apps/examples/desktop-app/sidecar/chat-session.ts and the persisted lineage
// `buildForkSessionMetadata` / `createForkSessionMetadata`.
//
// SCOPE OF THE MODEL (evidence-backed; see the ACT refinement mapping):
//   * the point identity is a 1-based USER-RUN ORDINAL (occurrence), NOT a
//     display index and NOT a message id;
//   * `beforeRunCount` fork is an EXCLUSIVE cut (prefix strictly before the
//     selected user-run message);
//   * the source history is the authoritative ordered message array; the model
//     NEVER reads any other ("latest") history;
//   * there is NO publication boundary in the incumbent fork read-only
//     projection: the model therefore contains no publication transition, and
//     the authority invariant is structural over the supported read/project
//     steps only. It does NOT prove storage integrity, crash consistency,
//     concurrency or session-start authority.
//
// F1 — POINT PROVENANCE AND ADMISSION: classification of the raw point input
//      on the authoritative source is total and disjoint (accepted cut |
//      full-history | refused). Missing, folded/ambiguous, out-of-range and
//      unrelated point inputs cannot certify a cut. A positive cut binds the
//      exact source session identity and the supported run occurrence.
// F2 — EXACT ORDERED-PREFIX CONSERVATION: every accepted cut's projected
//      sequence equals precisely the source prefix ending at the established
//      boundary (exclusive for BeforeRun, inclusive for TrimTo). Exact length,
//      elementwise equality, no suffix inclusion, omission, duplication,
//      reordering or occurrence-identity aliasing.
// F3 — LINEAGE AND IMMUTABLE PARENT: projection and refusal preserve the source
//      history and its identity; lineage binds the exact accepted source/point;
//      repeated-content occurrences are not conflated; unrelated behaviour is
//      unchanged.
// F4 — CORRELATION, REFERENCE AND FACT CONSERVATION: projected records are the
//      exact source records (correlation identity carried unchanged); nothing
//      is fabricated; historical ownership is the source session and no
//      cross-session access is granted.
// F5 — READ/PUBLICATION AND AUTHORITY SEPARATION: read/refusal/projection grant
//      no authority, publication, replay, admission, settlement or delivery.
// F6 — RECONSTRUCTION AND COMPOSITION: the cut is deterministic; repeated
//      read/projection conserves the accepted meaning for the same retained
//      authoritative source; a changed or unavailable point cannot be silently
//      promoted.
// F7 — NONVACUITY AND NEGATIVE STATES: reachable positive, boundary, refusal,
//      conflicting-identity, differing-content, unsupported and no-authority
//      states, with composed transition cases.

datatype Message = Message(
  id: string,
  role: string,           // "user" | "assistant" | "tool" | ...
  runSpan: nat,
  contentTag: string,
  correlationId: string   // "" when the record participates in no correlation
)

datatype SourceHistory = SourceHistory(
  sessionId: string,      // exact source session identity
  messages: seq<Message>  // authoritative ordered retained history
)

datatype ForkPoint =
  | NoPoint               // forkBeforeRunCount === undefined  -> full history
  | BeforeRun(runCount: int)

// ---------------------------------------------------------------------------
// F1 — the ACTUAL point-resolution / admission boundary.
// ---------------------------------------------------------------------------
datatype FindResult =
  | Found(index: nat, span: nat)
  | NotFound(reason: string)

function FindFrom(
  messages: seq<Message>,
  runCount: int,
  index: nat,
  count: int
): FindResult
  decreases |messages| + 1 - index
{
  if index >= |messages| then
    NotFound("not-found")
  else
    var span := messages[index].runSpan;
    if span == 0 then
      FindFrom(messages, runCount, index + 1, count)
    else
      var newCount := count + (span as int);
      if newCount == runCount then
        Found(index, span)
      else if newCount > runCount then
        NotFound("folded")
      else
        FindFrom(messages, runCount, index + 1, newCount)
}

function FindUserRunMessage(messages: seq<Message>, runCount: int): FindResult {
  FindFrom(messages, runCount, 0, 0)
}

datatype TrimResult =
  | Trimmed(prefix: seq<Message>, pointIndex: nat, pointSpan: nat)
  | Refused(reason: string)

function TrimBefore(messages: seq<Message>, runCount: int): TrimResult {
  match FindUserRunMessage(messages, runCount)
  case NotFound(r) => Refused(r)
  case Found(i, s) =>
    if s != 1 then
      Refused("folded")
    else if i <= |messages| then
      Trimmed(messages[..i], i, s)
    else
      Refused("not-found")
}

function TrimTo(messages: seq<Message>, runCount: int): TrimResult {
  match FindUserRunMessage(messages, runCount)
  case NotFound(r) => Refused(r)
  case Found(i, s) =>
    if i < |messages| then
      Trimmed(messages[..i + 1], i, s)
    else
      Refused("not-found")
}

datatype ForkLineage = ForkLineage(
  forkedFromSessionId: string,
  forkedAt: string,
  beforeRunCount: int   // 0 encodes "absent" (NoPoint)
)

datatype ForkOutcome =
  | ForkAccepted(prefix: seq<Message>, lineage: ForkLineage, pointIndex: nat)
  | ForkRefused(reason: string)

function Fork(source: SourceHistory, point: ForkPoint, at: string): ForkOutcome {
  match point
  case NoPoint =>
    ForkAccepted(
      source.messages,
      ForkLineage(source.sessionId, at, 0),
      |source.messages|
    )
  case BeforeRun(rc) =>
    match TrimBefore(source.messages, rc)
    case Refused(r) => ForkRefused(r)
    case Trimmed(p, i, _) =>
      ForkAccepted(p, ForkLineage(source.sessionId, at, rc), i)
}

// ---------------------------------------------------------------------------
// Accessor helpers (used only so specifications never `match` a value inline).
// ---------------------------------------------------------------------------
function TrimPrefix(r: TrimResult): seq<Message> {
  match r
  case Trimmed(p, _, _) => p
  case Refused(_) => []
}
function TrimIndex(r: TrimResult): nat {
  match r
  case Trimmed(_, i, _) => i
  case Refused(_) => 0
}
function TrimSpan(r: TrimResult): nat {
  match r
  case Trimmed(_, _, s) => s
  case Refused(_) => 0
}

function ForkPrefix(r: ForkOutcome): seq<Message> {
  match r
  case ForkAccepted(p, _, _) => p
  case ForkRefused(_) => []
}
function ForkIndex(r: ForkOutcome): nat {
  match r
  case ForkAccepted(_, _, i) => i
  case ForkRefused(_) => 0
}
function ForkLineageOf(r: ForkOutcome): ForkLineage {
  match r
  case ForkAccepted(_, l, _) => l
  case ForkRefused(_) => ForkLineage("", "", 0)
}
function ForkReason(r: ForkOutcome): string {
  match r
  case ForkAccepted(_, _, _) => ""
  case ForkRefused(x) => x
}

// ---------------------------------------------------------------------------
// Bounds helpers.
// ---------------------------------------------------------------------------
lemma FindFrom_in_bounds(
  messages: seq<Message>,
  runCount: int,
  index: nat,
  count: int
)
  ensures FindFrom(messages, runCount, index, count).Found?
    ==> (index <= FindFrom(messages, runCount, index, count).index
      && FindFrom(messages, runCount, index, count).index < |messages|)
  decreases |messages| + 1 - index
{
  if index >= |messages| {
  } else {
    var span := messages[index].runSpan;
    if span == 0 {
      FindFrom_in_bounds(messages, runCount, index + 1, count);
    } else {
      var newCount := count + (span as int);
      if newCount == runCount {
      } else if newCount > runCount {
      } else {
        FindFrom_in_bounds(messages, runCount, index + 1, newCount);
      }
    }
  }
}

lemma Found_in_bounds(messages: seq<Message>, runCount: int)
  ensures FindUserRunMessage(messages, runCount).Found?
    ==> FindUserRunMessage(messages, runCount).index < |messages|
{
  FindFrom_in_bounds(messages, runCount, 0, 0);
}

// ---------------------------------------------------------------------------
// F1 — total/disjoint admission and provenance binding.
// ---------------------------------------------------------------------------
lemma F1_fork_classification_total(source: SourceHistory, point: ForkPoint, at: string)
  ensures Fork(source, point, at).ForkAccepted?
    || Fork(source, point, at).ForkRefused?
{
}

lemma F1_fork_classification_disjoint(source: SourceHistory, point: ForkPoint, at: string)
  ensures Fork(source, point, at).ForkAccepted? ==> !Fork(source, point, at).ForkRefused?
  ensures Fork(source, point, at).ForkRefused? ==> !Fork(source, point, at).ForkAccepted?
{
}

lemma F1_accepted_binds_source(source: SourceHistory, point: ForkPoint, at: string)
  ensures Fork(source, point, at).ForkAccepted?
    ==> ForkLineageOf(Fork(source, point, at)).forkedFromSessionId == source.sessionId
{
}

lemma F1_missing_point_refused(messages: seq<Message>, runCount: int)
  requires FindUserRunMessage(messages, runCount).NotFound?
  ensures TrimBefore(messages, runCount).Refused?
  ensures TrimTo(messages, runCount).Refused?
{
}

lemma F1_out_of_range_point_refused(source: SourceHistory, runCount: int, at: string)
  requires FindUserRunMessage(source.messages, runCount).NotFound?
  ensures Fork(source, BeforeRun(runCount), at).ForkRefused?
{
}

lemma FindFrom_span_matches(
  messages: seq<Message>,
  runCount: int,
  index: nat,
  count: int
)
  ensures FindFrom(messages, runCount, index, count).Found?
    ==> (FindFrom(messages, runCount, index, count).index < |messages|
      && FindFrom(messages, runCount, index, count).span
          == messages[FindFrom(messages, runCount, index, count).index].runSpan)
  decreases |messages| + 1 - index
{
  if index >= |messages| {
  } else {
    var span := messages[index].runSpan;
    if span == 0 {
      FindFrom_span_matches(messages, runCount, index + 1, count);
    } else {
      var newCount := count + (span as int);
      if newCount == runCount {
      } else if newCount > runCount {
      } else {
        FindFrom_span_matches(messages, runCount, index + 1, newCount);
      }
    }
  }
}

lemma F1_accepted_before_is_singular_span(
  messages: seq<Message>,
  runCount: int
)
  ensures TrimBefore(messages, runCount).Trimmed?
    ==> (TrimSpan(TrimBefore(messages, runCount)) == 1
      && TrimIndex(TrimBefore(messages, runCount)) < |messages|
      && messages[TrimIndex(TrimBefore(messages, runCount))].runSpan == 1)
{
  Found_in_bounds(messages, runCount);
  FindFrom_span_matches(messages, runCount, 0, 0);
}

// ---------------------------------------------------------------------------
// F2 — exact ordered-prefix conservation.
// ---------------------------------------------------------------------------
lemma F2_trim_before_exact_prefix(messages: seq<Message>, runCount: int)
  ensures TrimBefore(messages, runCount).Trimmed?
    ==> (TrimIndex(TrimBefore(messages, runCount)) <= |messages|
      && TrimPrefix(TrimBefore(messages, runCount))
           == messages[..TrimIndex(TrimBefore(messages, runCount))]
      && |TrimPrefix(TrimBefore(messages, runCount))|
           == TrimIndex(TrimBefore(messages, runCount))
      && TrimIndex(TrimBefore(messages, runCount)) < |messages|
      && (forall k :: 0 <= k < |TrimPrefix(TrimBefore(messages, runCount))|
            && k < |messages|
            ==> TrimPrefix(TrimBefore(messages, runCount))[k] == messages[k]))
{
  Found_in_bounds(messages, runCount);
}

lemma F2_trim_to_exact_prefix(messages: seq<Message>, runCount: int)
  ensures TrimTo(messages, runCount).Trimmed?
    ==> (TrimIndex(TrimTo(messages, runCount)) + 1 <= |messages|
      && TrimPrefix(TrimTo(messages, runCount))
           == messages[..TrimIndex(TrimTo(messages, runCount)) + 1]
      && |TrimPrefix(TrimTo(messages, runCount))|
           == TrimIndex(TrimTo(messages, runCount)) + 1
      && TrimIndex(TrimTo(messages, runCount)) < |messages|
      && (forall k :: 0 <= k < |TrimPrefix(TrimTo(messages, runCount))|
            && k < |messages|
            ==> TrimPrefix(TrimTo(messages, runCount))[k] == messages[k]))
{
  Found_in_bounds(messages, runCount);
}

lemma F2_fork_exact_prefix(source: SourceHistory, point: ForkPoint, at: string)
  ensures Fork(source, point, at).ForkAccepted?
    ==> (ForkIndex(Fork(source, point, at)) <= |source.messages|
      && ForkPrefix(Fork(source, point, at))
           == source.messages[..ForkIndex(Fork(source, point, at))]
      && |ForkPrefix(Fork(source, point, at))| == ForkIndex(Fork(source, point, at))
      && (forall k :: 0 <= k < |ForkPrefix(Fork(source, point, at))|
            && k < |source.messages|
            ==> ForkPrefix(Fork(source, point, at))[k] == source.messages[k]))
{
  match point
  case NoPoint =>
  case BeforeRun(rc) =>
    Found_in_bounds(source.messages, rc);
}

lemma F2_before_cut_has_no_suffix(messages: seq<Message>, runCount: int)
  ensures TrimBefore(messages, runCount).Trimmed?
    ==> (TrimIndex(TrimBefore(messages, runCount)) < |messages|
      && |TrimPrefix(TrimBefore(messages, runCount))|
           == TrimIndex(TrimBefore(messages, runCount)))
{
  Found_in_bounds(messages, runCount);
}

lemma F2_boundary_run_one_empty(messages: seq<Message>)
  requires |messages| >= 1 && messages[0].runSpan == 1
  ensures TrimBefore(messages, 1) == Trimmed([], 0, 1)
{
  assert FindFrom(messages, 1, 0, 0) == Found(0, 1);
}

lemma F2_boundary_full_history(source: SourceHistory, at: string)
  ensures Fork(source, NoPoint, at)
    == ForkAccepted(source.messages, ForkLineage(source.sessionId, at, 0), |source.messages|)
{
}

// ---------------------------------------------------------------------------
// F3 — lineage and immutable parent.
// ---------------------------------------------------------------------------
lemma F3_lineage_binds_source_and_point(source: SourceHistory, point: ForkPoint, at: string)
  ensures Fork(source, point, at).ForkAccepted?
    ==> (ForkLineageOf(Fork(source, point, at)).forkedFromSessionId == source.sessionId
      && ForkLineageOf(Fork(source, point, at)).forkedAt == at)
  ensures Fork(source, point, at).ForkAccepted? && point.NoPoint?
    ==> (ForkLineageOf(Fork(source, point, at)).beforeRunCount == 0
      && ForkIndex(Fork(source, point, at)) == |source.messages|
      && ForkPrefix(Fork(source, point, at)) == source.messages)
  ensures Fork(source, point, at).ForkAccepted? && point.BeforeRun?
    ==> (ForkLineageOf(Fork(source, point, at)).beforeRunCount == point.runCount
      && ForkIndex(Fork(source, point, at)) < |source.messages|
      && ForkPrefix(Fork(source, point, at))
           == source.messages[..ForkIndex(Fork(source, point, at))])
{
  match point
  case NoPoint =>
  case BeforeRun(rc) =>
    Found_in_bounds(source.messages, rc);
}

lemma F3_refusal_carries_no_prefix(source: SourceHistory, point: ForkPoint, at: string)
  ensures Fork(source, point, at).ForkRefused?
    ==> ForkPrefix(Fork(source, point, at)) == []
{
}

lemma F3_repeated_content_not_conflated(messages: seq<Message>, runCount: int)
  ensures TrimBefore(messages, runCount).Trimmed?
    ==> (forall k :: 0 <= k < |TrimPrefix(TrimBefore(messages, runCount))|
            && k < |messages|
            ==> (TrimPrefix(TrimBefore(messages, runCount))[k].id == messages[k].id
              && TrimPrefix(TrimBefore(messages, runCount))[k].contentTag
                   == messages[k].contentTag))
{
  Found_in_bounds(messages, runCount);
}

datatype State = State(
  source: SourceHistory,
  authority: nat,        // authority effects: must never increase
  publications: nat      // incumbent fork read-only projection: no publication
)

datatype Step =
  | StepProject(point: ForkPoint, at: string)
  | StepReadHistory

function ApplyStep(s: State, step: Step): State {
  match step
  case StepProject(_, _) => s
  case StepReadHistory => s
}

lemma F3_projection_preserves_source(s: State, point: ForkPoint, at: string)
  ensures ApplyStep(s, StepProject(point, at)).source == s.source
{
}

lemma F3_read_preserves_source(s: State)
  ensures ApplyStep(s, StepReadHistory).source == s.source
{
}

// ---------------------------------------------------------------------------
// F4 — correlation, reference and fact conservation.
// ---------------------------------------------------------------------------
predicate IsToolUse(m: Message) {
  m.role == "assistant" && m.correlationId != ""
}

predicate IsToolResult(m: Message) {
  m.role == "tool" && m.correlationId != ""
}

predicate HasToolUse(ms: seq<Message>, cid: string)
  decreases |ms|
{
  if |ms| == 0 then false
  else (IsToolUse(ms[0]) && ms[0].correlationId == cid) || HasToolUse(ms[1..], cid)
}

predicate HasToolResult(ms: seq<Message>, cid: string)
  decreases |ms|
{
  if |ms| == 0 then false
  else (IsToolResult(ms[0]) && ms[0].correlationId == cid) || HasToolResult(ms[1..], cid)
}

lemma HasToolUse_index(ms: seq<Message>, cid: string)
  ensures HasToolUse(ms, cid)
    ==> (exists k :: 0 <= k < |ms| && IsToolUse(ms[k]) && ms[k].correlationId == cid)
  decreases |ms|
{
  if |ms| == 0 {
  } else {
    HasToolUse_index(ms[1..], cid);
  }
}

lemma HasToolResult_index(ms: seq<Message>, cid: string)
  ensures HasToolResult(ms, cid)
    ==> (exists k :: 0 <= k < |ms| && IsToolResult(ms[k]) && ms[k].correlationId == cid)
  decreases |ms|
{
  if |ms| == 0 {
  } else {
    HasToolResult_index(ms[1..], cid);
  }
}

lemma HasToolUse_of_index(ms: seq<Message>, cid: string, k: int)
  requires 0 <= k < |ms|
  requires IsToolUse(ms[k]) && ms[k].correlationId == cid
  ensures HasToolUse(ms, cid)
  decreases |ms|
{
  if k == 0 {
  } else {
    HasToolUse_of_index(ms[1..], cid, k - 1);
  }
}

lemma HasToolResult_of_index(ms: seq<Message>, cid: string, k: int)
  requires 0 <= k < |ms|
  requires IsToolResult(ms[k]) && ms[k].correlationId == cid
  ensures HasToolResult(ms, cid)
  decreases |ms|
{
  if k == 0 {
  } else {
    HasToolResult_of_index(ms[1..], cid, k - 1);
  }
}

lemma F4_no_fabricated_correlation(
  source: SourceHistory,
  point: ForkPoint,
  at: string,
  cid: string
)
  ensures Fork(source, point, at).ForkAccepted?
    ==> ((HasToolUse(ForkPrefix(Fork(source, point, at)), cid) ==> HasToolUse(source.messages, cid))
      && (HasToolResult(ForkPrefix(Fork(source, point, at)), cid) ==> HasToolResult(source.messages, cid)))
{
  match point
  case NoPoint =>
  case BeforeRun(rc) =>
    Found_in_bounds(source.messages, rc);
  F2_fork_exact_prefix(source, point, at);
  if Fork(source, point, at).ForkAccepted? {
    var r := Fork(source, point, at);
    var i := ForkIndex(r);
    assert ForkPrefix(r) == source.messages[..i];
    if HasToolUse(ForkPrefix(r), cid) {
      HasToolUse_index(ForkPrefix(r), cid);
      var k :| 0 <= k < |ForkPrefix(r)| && IsToolUse(ForkPrefix(r)[k])
                                               && ForkPrefix(r)[k].correlationId == cid;
      assert ForkPrefix(r)[k] == source.messages[k];
      assert 0 <= k < |source.messages|;
      HasToolUse_of_index(source.messages, cid, k);
    }
    if HasToolResult(ForkPrefix(r), cid) {
      HasToolResult_index(ForkPrefix(r), cid);
      var k :| 0 <= k < |ForkPrefix(r)| && IsToolResult(ForkPrefix(r)[k])
                                               && ForkPrefix(r)[k].correlationId == cid;
      assert ForkPrefix(r)[k] == source.messages[k];
      assert 0 <= k < |source.messages|;
      HasToolResult_of_index(source.messages, cid, k);
    }
  }
}

lemma F4_incomplete_correlation_conserved(
  source: SourceHistory,
  at: string,
  runCount: int,
  cid: string
)
  ensures Fork(source, BeforeRun(runCount), at).ForkAccepted?
    ==> (ForkIndex(Fork(source, BeforeRun(runCount), at)) <= |source.messages|
      && HasToolUse(ForkPrefix(Fork(source, BeforeRun(runCount), at)), cid)
           == HasToolUse(source.messages[..ForkIndex(Fork(source, BeforeRun(runCount), at))], cid)
      && HasToolResult(ForkPrefix(Fork(source, BeforeRun(runCount), at)), cid)
           == HasToolResult(source.messages[..ForkIndex(Fork(source, BeforeRun(runCount), at))], cid))
{
  Found_in_bounds(source.messages, runCount);
}

lemma F4_ownership_not_transferred(source: SourceHistory, point: ForkPoint, at: string)
  ensures Fork(source, point, at).ForkAccepted?
    ==> ForkLineageOf(Fork(source, point, at)).forkedFromSessionId == source.sessionId
{
}

// ---------------------------------------------------------------------------
// F5 — read/publication and authority separation.
// ---------------------------------------------------------------------------
lemma F5_projection_grants_no_authority(s: State, point: ForkPoint, at: string)
  ensures ApplyStep(s, StepProject(point, at)).authority == s.authority
  ensures ApplyStep(s, StepProject(point, at)).publications == s.publications
{
}

lemma F5_read_grants_no_authority(s: State)
  ensures ApplyStep(s, StepReadHistory).authority == s.authority
  ensures ApplyStep(s, StepReadHistory).publications == s.publications
{
}

function ApplySteps(s: State, steps: seq<Step>): State
  decreases |steps|
{
  if |steps| == 0 then s
  else ApplySteps(ApplyStep(s, steps[0]), steps[1..])
}

lemma F5_no_authority_over_steps(s: State, steps: seq<Step>)
  ensures ApplySteps(s, steps).authority == s.authority
  ensures ApplySteps(s, steps).publications == s.publications
  ensures ApplySteps(s, steps).source == s.source
  decreases |steps|
{
  if |steps| == 0 {
  } else {
    match steps[0]
    case StepProject(point, at) =>
      F5_projection_grants_no_authority(s, point, at);
    case StepReadHistory =>
      F5_read_grants_no_authority(s);
    F5_no_authority_over_steps(ApplyStep(s, steps[0]), steps[1..]);
  }
}

// ---------------------------------------------------------------------------
// F6 — reconstruction and composition.
// ---------------------------------------------------------------------------
lemma F6_deterministic(source: SourceHistory, point: ForkPoint, at: string)
  ensures Fork(source, point, at) == Fork(source, point, at)
{
}

lemma F6_repeated_projection_conserves(s: State, point: ForkPoint, at: string)
  ensures ApplySteps(s, [StepProject(point, at), StepProject(point, at)]) == s
{
  var a := StepProject(point, at);
  assert ApplyStep(s, a) == s;
  assert ApplySteps(s, [a, a]) == ApplySteps(ApplyStep(s, a), [a]);
  assert ApplySteps(ApplyStep(s, a), [a])
    == ApplySteps(ApplyStep(ApplyStep(s, a), a), []);
  assert ApplySteps(ApplyStep(ApplyStep(s, a), a), []) == ApplyStep(ApplyStep(s, a), a);
  assert ApplyStep(ApplyStep(s, a), a) == s;
}

lemma F6_unavailable_point_not_promoted(source: SourceHistory, runCount: int, at: string)
  requires FindUserRunMessage(source.messages, runCount).NotFound?
  ensures Fork(source, BeforeRun(runCount), at).ForkRefused?
{
}

lemma F6_projection_from_provided_source(source: SourceHistory, point: ForkPoint, at: string)
  ensures Fork(source, point, at).ForkAccepted?
    ==> (ForkIndex(Fork(source, point, at)) <= |source.messages|
      && ForkPrefix(Fork(source, point, at))
           == source.messages[..ForkIndex(Fork(source, point, at))])
{
  match point
  case NoPoint =>
  case BeforeRun(rc) =>
    Found_in_bounds(source.messages, rc);
}

// ---------------------------------------------------------------------------
// F7 — nonvacuity and negative states.
// ---------------------------------------------------------------------------
function SampleHistory(): seq<Message> {
  [
    Message("m1", "user", 1, "alpha", ""),
    Message("m2", "assistant", 0, "beta", "call-1"),
    Message("m3", "tool", 0, "gamma", "call-1"),
    Message("m4", "user", 1, "alpha", ""),
    Message("m5", "assistant", 0, "delta", "call-2"),
    Message("m6", "user", 1, "epsilon", "")
  ]
}

lemma F7_positive_cut()
  ensures Fork(SourceHistory("src", SampleHistory()), BeforeRun(2), "t")
    == ForkAccepted(
      [SampleHistory()[0], SampleHistory()[1], SampleHistory()[2]],
      ForkLineage("src", "t", 2),
      3)
{
  assert FindFrom(SampleHistory(), 2, 0, 0) == Found(3, 1);
}

lemma F7_boundary_run_one()
  ensures Fork(SourceHistory("src", SampleHistory()), BeforeRun(1), "t")
    == ForkAccepted([], ForkLineage("src", "t", 1), 0)
{
  assert FindFrom(SampleHistory(), 1, 0, 0) == Found(0, 1);
}

lemma F7_boundary_full_history()
  ensures Fork(SourceHistory("src", SampleHistory()), NoPoint, "t")
    == ForkAccepted(SampleHistory(), ForkLineage("src", "t", 0), |SampleHistory()|)
{
}

lemma F7_refusal_out_of_range()
  ensures Fork(SourceHistory("src", SampleHistory()), BeforeRun(99), "t")
    == ForkRefused("not-found")
{
  assert FindFrom(SampleHistory(), 99, 0, 0).NotFound?;
}

lemma F7_refusal_folded_compaction()
  ensures Fork(
      SourceHistory("src", [Message("c1", "user", 3, "compacted", "")]),
      BeforeRun(3),
      "t")
    == ForkRefused("folded")
{
  assert FindFrom([Message("c1", "user", 3, "compacted", "")], 3, 0, 0) == Found(0, 3);
}

lemma F7_refusal_nonpositive_point()
  ensures Fork(SourceHistory("src", SampleHistory()), BeforeRun(0), "t")
    == ForkRefused("folded")
{
  assert FindFrom(SampleHistory(), 0, 0, 0) == NotFound("folded");
}

lemma F7_conflicting_identity_binds_provided_source()
  ensures ForkLineageOf(Fork(SourceHistory("other", SampleHistory()), BeforeRun(2), "t"))
            .forkedFromSessionId == "other"
{
  assert FindFrom(SampleHistory(), 2, 0, 0) == Found(3, 1);
}

lemma F7_differing_content_distinct_records()
  ensures Fork(SourceHistory("src", SampleHistory()), BeforeRun(2), "t").ForkAccepted?
  ensures |ForkPrefix(Fork(SourceHistory("src", SampleHistory()), BeforeRun(2), "t"))| == 3
  ensures ForkPrefix(Fork(SourceHistory("src", SampleHistory()), BeforeRun(2), "t"))[0].id == "m1"
  ensures ForkPrefix(Fork(SourceHistory("src", SampleHistory()), BeforeRun(2), "t"))[1].id == "m2"
  ensures ForkPrefix(Fork(SourceHistory("src", SampleHistory()), BeforeRun(2), "t"))[2].id == "m3"
{
  assert FindFrom(SampleHistory(), 2, 0, 0) == Found(3, 1);
}

lemma F7_no_authority_state()
  ensures ApplySteps(
            State(SourceHistory("src", SampleHistory()), 0, 0),
            [StepProject(BeforeRun(2), "t"), StepReadHistory])
          == State(SourceHistory("src", SampleHistory()), 0, 0)
{
  F5_no_authority_over_steps(
    State(SourceHistory("src", SampleHistory()), 0, 0),
    [StepProject(BeforeRun(2), "t"), StepReadHistory]);
}
