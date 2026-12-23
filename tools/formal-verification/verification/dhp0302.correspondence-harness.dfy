// ACT-CLINEMM-DHP-03-02-DURABLE-TOOL-RESULT-REFERENCE-RECOVERY-01
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified decision contract).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model's own
// `Resolve`, `NoticeAvailable` and `ApplySteps` over a frozen roster of
// abstract cases, so each row's model outcome is a PRODUCED value from the
// verified contract — not a value restated in TypeScript.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/dhp0302.correspondence-harness.dfy \
//     -o <clean-disposable-dir>/dhp0302witness
//   bun <clean-disposable-dir>/dhp0302witness.js
//
// ABSTRACT CONTENT TAGS: production canonical content is UTF-8 text; the model
// abstracts content as seq<nat> and this roster uses two distinct abstract
// payload values tagged "A" and "B". The tag→production-string mapping is
// declared in the correspondence test. Exact byte-level correspondence is
// established by the real-seam R1–R8 tests, not by this harness.
//
// Each row carries the INITIAL abstract state (retained occurrences, resident
// entries) and the abstract STEP sequence, so the production adapter replays
// the SAME normalized case through the real ToolResultCache seam.
include "dhp0302.durable-reference.model.dfy"

function ContentOf(tag: string): seq<nat> {
  if tag == "A" then [65, 66, 67]
  else if tag == "B" then [68, 69, 70]
  else []
}

function TagOf(c: seq<nat>): string {
  if c == [65, 66, 67] then "A"
  else if c == [68, 69, 70] then "B"
  else "?"
}

function OccOf(toolUseId: string, tag: string): Occurrence {
  Occurrence(toolUseId, ContentOf(tag))
}

function BoolName(b: bool): string {
  if b then "true" else "false"
}

function ReasonName(r: Reason): string {
  match r
  case OwnerMismatch => "owner_mismatch"
  case NoCanonicalMatch => "no_canonical_match"
  case AmbiguousCanonicalMatch => "ambiguous_canonical_match"
}

function OutcomeName(r: Resolution): string {
  match r
  case ResolvedFromResident(_) => "available"
  case ResolvedFromCanonical(_) => "available"
  case Unavailable(_) => "unavailable"
}

function ResolutionTarget(r: Resolution): string {
  match r
  case ResolvedFromResident(occ) => occ.toolUseId + ":" + TagOf(occ.content)
  case ResolvedFromCanonical(occ) => occ.toolUseId + ":" + TagOf(occ.content)
  case Unavailable(_) => "none"
}

function ResolutionReason(r: Resolution): string {
  match r
  case Unavailable(reason) => ReasonName(reason)
  case _ => "none"
}

// ACT-CLINEMM-DHP-03-02-C1: the EXACT occurrence identity the notice emits, or
// "none". The production adapter compares this semantically (the emitted
// reference must derive from exactly this occurrence identity), not as a
// presence boolean.
function NoticeTargetName(d: NoticeDecision): string {
  match d
  case NoNotice => "none"
  case Notice(occ) => occ.toolUseId + ":" + TagOf(occ.content)
}

function RenderOcc(occ: Occurrence): string {
  occ.toolUseId + "=" + TagOf(occ.content)
}

function RenderOccs(xs: seq<Occurrence>): string
  decreases |xs|
{
  if |xs| == 0 then "-"
  else if |xs| == 1 then RenderOcc(xs[0])
  else RenderOcc(xs[0]) + "," + RenderOccs(xs[1..])
}

function RenderEntries(xs: seq<CachedEntry>): string
  decreases |xs|
{
  if |xs| == 0 then "-"
  else if |xs| == 1 then RenderOcc(xs[0].occurrence)
  else RenderOcc(xs[0].occurrence) + "," + RenderEntries(xs[1..])
}

function RenderStep(step: Step): string {
  match step
  case Publish(occ, committed) =>
    "publish:" + RenderOcc(occ) + ":" + BoolName(committed)
  case Reconstruct => "reconstruct"
  case Evict => "evict"
  case RemoveAuthoritative(occ) => "remove:" + RenderOcc(occ)
}

function RenderSteps(steps: seq<Step>): string
  decreases |steps|
{
  if |steps| == 0 then "-"
  else if |steps| == 1 then RenderStep(steps[0])
  else RenderStep(steps[0]) + ";" + RenderSteps(steps[1..])
}

/** Emit one model row: initial abstract state, steps, query AND verified outcome. */
method EmitRow(
  id: string,
  owner: string,
  initialRetained: seq<Occurrence>,
  initialResident: seq<CachedEntry>,
  steps: seq<Step>,
  ref: Reference
) {
  var s := ApplySteps(State(owner, initialRetained, initialResident, 0), steps);
  var r := Resolve(s, ref);
  var queryOcc := Occurrence(ref.toolUseId, ref.content);
  var notice := NoticeAvailable(s, queryOcc);
  print "DHP0302_ROW|", id,
    "|owner=", owner,
    "|retained=", RenderOccs(initialRetained),
    "|resident=", RenderEntries(initialResident),
    "|steps=", RenderSteps(steps),
    "|ref=", ref.sessionId, "/", ref.toolUseId, "/", TagOf(ref.content),
    "|outcome=", OutcomeName(r),
    "|target=", ResolutionTarget(r),
    "|reason=", ResolutionReason(r),
    "|notice=", BoolName(notice),
    "|notice_target=", NoticeTargetName(NoticeDecisionOf(s, queryOcc)),
    "\n";
}



method Main() {
  var s := "s";
  var t1A := OccOf("t1", "A");
  var t2A := OccOf("t2", "A");
  var keepA := OccOf("keep", "A");
  var otherB := OccOf("other", "B");
  var histA := OccOf("hist_0", "A");
  var res1A := CachedEntry(RefOf(s, t1A), t1A);

  // ---- lifecycle: prior reference, reconstructed service, eviction ----
  EmitRow("PRIOR_RESIDENT", s, [t1A], [res1A], [], RefOf(s, t1A));
  EmitRow("PRIOR_RECONSTRUCTED", s, [t1A], [res1A], [Reconstruct], RefOf(s, t1A));
  EmitRow("EVICTED_RETAINED", s, [t1A], [res1A], [Evict], RefOf(s, t1A));

  // ---- two independent occurrences with EQUAL content ----
  EmitRow("TWO_EQUAL_CONTENT_FIRST", s, [t1A, t2A], [], [], RefOf(s, t1A));
  EmitRow("TWO_EQUAL_CONTENT_SECOND", s, [t1A, t2A], [], [], RefOf(s, t2A));

  // ---- unavailable / ambiguous / historical-unmapped ----
  EmitRow("AMBIGUOUS_DUPLICATE", s, [t1A, t1A], [], [], RefOf(s, t1A));
  EmitRow("AMBIGUOUS_FROM_PUBLISH", s, [t1A], [], [Publish(t1A, true)], RefOf(s, t1A));
  EmitRow("AMBIGUOUS_AFTER_EVICT", s, [t1A], [res1A], [Publish(t1A, true), Evict], RefOf(s, t1A));
  EmitRow("HISTORICAL_UNMAPPED", s, [histA], [], [], Reference(s, "legacy_0", ContentOf("B")));
  EmitRow("HISTORICAL_REISSUED_BOUND", s, [histA], [], [], RefOf(s, histA));

  // ---- owning-session isolation ----
  EmitRow("OTHER_SESSION_REJECTED", s, [t1A], [], [], Reference("other", "t1", ContentOf("A")));

  // ---- authoritative removal ends availability ----
  EmitRow("AUTHORITATIVE_REMOVAL", s, [t1A], [res1A], [RemoveAuthoritative(t1A)], RefOf(s, t1A));

  // ---- missing / uncommitted persistence and publication disposition ----
  EmitRow("UNCOMMITTED_PUBLISH", s, [], [], [Publish(t1A, false)], RefOf(s, t1A));
  EmitRow("COMMITTED_PUBLISH", s, [], [], [Publish(t1A, true)], RefOf(s, t1A));

  // ---- F6 composition: admit/publish -> reconstruct/evict -> lookup ----
  EmitRow(
    "COMPOSED_PUBLISH_RECONSTRUCT_EVICT",
    s, [], [], [Publish(t1A, true), Reconstruct, Evict], RefOf(s, t1A)
  );
  EmitRow(
    "COMPOSED_CLEANUP_AFTER_PUBLISH",
    s, [], [], [Publish(t1A, true), Reconstruct, Evict, RemoveAuthoritative(t1A)],
    RefOf(s, t1A)
  );
  EmitRow(
    "UNRELATED_OCCURRENCE_PRESERVED",
    s, [keepA], [], [Publish(otherB, true), Reconstruct, Evict], RefOf(s, keepA)
  );

  // ---- ACT-CLINEMM-DHP-03-02-C1: occurrence-bound projection + lifecycle ----
  // A resident entry bound to (t1, A) does NOT make a query for (t1, B)
  // available, and no notice is emitted for (t1, B).
  EmitRow("RESIDENT_DIFFERENT_CONTENT", s, [t1A], [res1A], [], Reference(s, "t1", ContentOf("B")));
  // Authoritative removal leaves the stale resident entry in the cache; it is
  // filtered out by authoritative retention, so availability ends.
  EmitRow("RESIDENT_REMOVED_AUTHORITATIVE", s, [t1A], [res1A], [RemoveAuthoritative(t1A)], RefOf(s, t1A));
  // A stored-but-uncommitted occurrence (resident, never authoritatively
  // retained) is never published as durably recoverable.
  EmitRow("RESIDENT_UNCOMMITTED", s, [], [res1A], [], RefOf(s, t1A));
}
