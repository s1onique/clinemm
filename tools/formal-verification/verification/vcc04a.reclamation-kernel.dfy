// ACT-CLINEMM-VCC-04A — TERMINAL OBSERVATION RESOURCE CONSERVATION KERNEL.
//
// WHAT THIS IS. A hand-authored, directly verified model of the ACTUAL
// production reclamation decision in
// `apps/vscode/src/sdk/background-notify-coordinator.ts`
// (`BackgroundNotifyCoordinator.reclaimRetainedUnbackedFact`):
//
//     for (const [jobId, receipt] of this.terminalReceipts) {
//       if (this.ownsOutstandingObligation(jobId, receipt.sessionId, receipt.taskId)) continue
//       this.terminalReceipts.delete(jobId)
//       this.retainedUnbackedFactJobIds.delete(jobId)
//       return true
//     }
//     return false
//
// WHY A HAND-AUTHORED MODEL AND NOT A LemmaScript OVERLAY. The pinned
// translator (lemmascript 0.6.21) translates `while` loops with `//@ invariant`
// but REJECTS quantified contracts: `//@ ensures ... (forall i :: ...)` fails to
// parse. The properties this ACT must establish (completeness, "all prior keys
// are protected", history independence) are quantified statements, so they
// cannot be carried by an overlay contract. The incumbent VTK-05 correspondence
// mechanism exists for exactly this case: a committed state machine whose
// lemmas are verified DIRECTLY, and whose EXECUTED functions are the verified
// functions the production comparison drives.
//
// THE MODEL, AND ITS HONEST LIMIT. `Receipt` carries a job identity and a
// PROTECTION FLAG. The flag is an INPUT, never re-derived here: this file
// proves the SELECTION over protection facts, not the adequacy of the predicate
// that produces them. Adapter adequacy for the claimed receipt classes is
// established separately by executable witnesses, and is reported as such.
//
// The live store is modelled as an ORDERED sequence (Map insertion/iteration
// order, NOT age by timestamp). `History` models the bounded duplicate-
// suppression memory (`retainedUnbackedFactJobIds`, FIFO-bounded at
// `2 * MAX_TERMINAL_RECEIPTS`); it is carried through the state so history
// independence is a statement ABOUT the model, not an assumption external to it.
//
// NOTHING HERE CLAIMS: unbounded behaviour, asynchronous liveness, eventual
// completion, dispatch/abort/continuation properties, or terminal commit
// cardinality.

/**
 * ONE live primary receipt. `protected` is the result of the production
 * ownership predicate (`ownsOutstandingObligation`) for this identity — an
 * INPUT to the selection, deliberately not recomputed.
 */
datatype Receipt = Receipt(jobId: string, isProtected: bool)

/** The real production primary cap (`MAX_TERMINAL_RECEIPTS`). */
const MAX_PRIMARY: nat := 128

/** The real production duplicate-history bound (`2 * MAX_TERMINAL_RECEIPTS`). */
const MAX_HISTORY: nat := 256

/**
 * THE COORDINATOR STATE THE DECISION OBSERVES.
 *
 * `receipts` is the live primary store in ITERATION ORDER; `history` is the
 * bounded duplicate-suppression memory. `disposed` is the production
 * `this.disposed` short circuit, which refuses to reclaim at all.
 */
datatype State = State(receipts: seq<Receipt>, history: seq<string>, disposed: bool)

/** Distinct job identities — the store is a Map, so keys are unique. */
ghost predicate DistinctIds(r: seq<Receipt>) {
  forall i, j :: 0 <= i < j < |r| ==> r[i].jobId != r[j].jobId
}

/** The real production invariants of the live store. */
ghost predicate WellFormed(s: State) {
  && |s.receipts| <= MAX_PRIMARY
  && |s.history| <= MAX_HISTORY
  && DistinctIds(s.receipts)
}

/** Every position from `start` on is protected. */
ghost predicate AllProtectedFrom(r: seq<Receipt>, start: nat) {
  forall i :: start <= i < |r| ==> r[i].isProtected
}

/** Some position from `start` on is unprotected (i.e. reclaimable). */
ghost predicate SomeUnprotectedFrom(r: seq<Receipt>, start: nat) {
  exists i :: start <= i < |r| && !r[i].isProtected
}

/**
 * THE SELECTION KERNEL — the first ELIGIBLE (unisProtected) position in
 * iteration order, or -1 when every live receipt is protected.
 *
 * This is a DIRECT transcription of the production loop: it visits positions in
 * order, skips protected ones, and stops at the first unprotected one. It reads
 * ONLY `s.receipts`; `history` and `disposed` are separate conjuncts of the
 * production decision and are modelled by `Reclaim`.
 */
function SelectFirstUnprotected(r: seq<Receipt>, start: nat): int
  requires start <= |r|
  // F09 TERMINATION: the recursion measure strictly decreases and is bounded.
  decreases |r| - start
{
  if start >= |r| then -1
  else if !r[start].isProtected then start as int
  else SelectFirstUnprotected(r, start + 1)
}

/** The production entry decision, INCLUDING the `disposed` short circuit. */
function Reclaim(s: State): int {
  if s.disposed then -1
  else SelectFirstUnprotected(s.receipts, 0)
}

/**
 * F02 — RECLAIM SAFETY. A selected position is live and unprotected.
 *
 * The "every protected receipt and all other mappings unchanged" half is
 * `ReclaimDeleteFrame` below, which is about the DELETE, not the selection.
 */
lemma ReclaimSelectionIsSafe(r: seq<Receipt>, start: nat)
  requires start <= |r|
  ensures var k := SelectFirstUnprotected(r, start);
          k >= 0 ==> (k < |r| && !r[k].isProtected)
  decreases |r| - start
{
  if start >= |r| {
  } else if !r[start].isProtected {
  } else {
    ReclaimSelectionIsSafe(r, start + 1);
  }
}

/**
 * THE SELECTION IS ALWAYS IN BOUNDS OR ABSENT (`-1`).
 *
 * Stated on its own because every FRAME lemma needs `-1 <= k < |r|` to use the
 * sequence operations, and because "the scan never runs past the end" is the
 * finite-view property F09 depends on.
 */
lemma SelectBound(r: seq<Receipt>, start: nat)
  requires start <= |r|
  ensures -1 <= SelectFirstUnprotected(r, start) < |r|
  decreases |r| - start
{
  if start >= |r| {
  } else if !r[start].isProtected {
  } else {
    SelectBound(r, start + 1);
  }
}

/**
 * F03 — COMPLETENESS AND FIRST-ELIGIBLE ORDERING (the property C08 needs).
 *
 *   (a) every position BEFORE the selection is protected;
 *   (b) no selection (-1) iff every live receipt is protected;
 *   (c) some unprotected receipt exists iff a candidate is found.
 *
 * Historical C08 defect: a selector that scans only the BOUNDED HISTORY picks
 * nothing while a live unprotected receipt is present. That is exactly what
 * clause (b)/(c) refuses.
 */
lemma ReclaimCompleteness(r: seq<Receipt>, start: nat)
  requires start <= |r|
  ensures var k := SelectFirstUnprotected(r, start);
          // (a) all prior keys are protected
          (forall i :: start <= i < k && i < |r| ==> r[i].isProtected)
          // (b) no candidate iff every remaining receipt is protected
          && ((k == -1) == AllProtectedFrom(r, start))
          // (c) a candidate exists iff some remaining receipt is unprotected
          && ((k >= 0) == SomeUnprotectedFrom(r, start))
  decreases |r| - start
{
  if start >= |r| {
  } else if !r[start].isProtected {
  } else {
    ReclaimCompleteness(r, start + 1);
  }
}

/**
 * F04 — HISTORY INDEPENDENCE.
 *
 * Two states that differ ONLY in the duplicate-suppression history select the
 * SAME candidate. This is the exact property VCC-03 established (RED C08 ->
 * GREEN): reclamation discoverability must not be a finite-horizon property of
 * bounded history.
 */
lemma ReclaimIndependentOfHistory(s: State, h: seq<string>)
  ensures Reclaim(State(s.receipts, h, s.disposed)) == Reclaim(s)
{
}

/**
 * F05 — CAPACITY ADMISSION (CONDITIONAL LEMMA).
 *
 * At the production cap, an eligible (unisProtected) live receipt makes the
 * reclaim SUCCEED, so capacity ALONE cannot force the truthful-but-degraded
 * `capacity_drop` disposition for an otherwise admissible receipt.
 *
 * THE CONDITION IS THE WHOLE POINT: this is a lemma about the reclamation
 * PREDICATE. The production admission path has other guards (containment
 * failure, running state, secondary-store mutual exclusion, owner attribution)
 * that are OUTSIDE this model and are exercised by executable witnesses,
 * never assumed.
 */
lemma ReclaimSucceedsUnderPressure(s: State)
  requires WellFormed(s)
  requires !s.disposed
  requires |s.receipts| == MAX_PRIMARY
  requires SomeUnprotectedFrom(s.receipts, 0)
  ensures Reclaim(s) >= 0
{
  ReclaimCompleteness(s.receipts, 0);
}

/**
 * THE PRODUCTION DECISION IS ALWAYS IN BOUNDS OR ABSENT.
 *
 * Every frame statement needs this, so it is a named lemma rather than an
 * inline assertion: `Reclaim(s) < |s.receipts|` must be available BEFORE any
 * sequence operation is applied to the selected index.
 */
lemma ReclaimBound(s: State)
  requires !s.disposed
  ensures -1 <= Reclaim(s) < |s.receipts|
{
  SelectBound(s.receipts, 0);
}

/**
 * THE DELETE — exactly the production effect of ONE successful reclaim: the
 * selected key is removed from the live store and from the bounded duplicate
 * history; every OTHER mapping is preserved in order.
 *
 * F02 (frame half) and F06 (no debt manufactured or discharged) live here: no
 * obligation, disposition or marker is touched, because the model has no
 * representation of them and the effect is confined to the two named columns.
 */
function DeleteAt(r: seq<Receipt>, k: int): seq<Receipt>
  requires 0 <= k < |r|
{
  r[..k] + r[k + 1..]
}

function DeleteId(h: seq<string>, jobId: string): seq<string>
  decreases |h|
{
  if |h| == 0 then h
  else if h[0] == jobId then h[1..]
  else [h[0]] + DeleteId(h[1..], jobId)
}

/**
 * F02 (frame) / F06 — EXACT FRAME OF EFFECT.
 *
 * After a successful reclaim:
 *   - the store shrank by EXACTLY one;
 *   - the selected identity is GONE;
 *   - every other identity survives, in its original relative order;
 *   - the auxiliary history lost AT MOST that one identity.
 */
lemma ReclaimDeleteFrame(s: State, k: int)
  requires WellFormed(s)
  requires !s.disposed
  requires k == Reclaim(s)
  requires 0 <= k < |s.receipts|
  ensures var after := DeleteAt(s.receipts, k);
          |after| == |s.receipts| - 1
          && (forall i :: 0 <= i < |after| ==> after[i].jobId != s.receipts[k].jobId)
          && (forall i :: 0 <= i < k ==> after[i] == s.receipts[i])
          && (forall i :: k <= i < |after| ==> after[i] == s.receipts[i + 1])
          && |DeleteId(s.history, s.receipts[k].jobId)| <= |s.history|
{
  ReclaimCompleteness(s.receipts, 0);
  var after := DeleteAt(s.receipts, k);
  assert after == s.receipts[..k] + s.receipts[k + 1..];
  assert |after| == |s.receipts| - 1;
  assert forall i :: 0 <= i < k ==> after[i] == s.receipts[i];
  assert forall i :: k <= i < |after| ==> after[i] == s.receipts[i + 1];
  assert forall i :: 0 <= i < |after| ==> after[i].jobId != s.receipts[k].jobId by {
    forall i | 0 <= i < |after|
      ensures after[i].jobId != s.receipts[k].jobId
    {
      if i < k {
        assert after[i] == s.receipts[i];
      } else {
        assert after[i] == s.receipts[i + 1];
      }
    }
  }
  DeleteIdLength(s.history, s.receipts[k].jobId);
}

/** The history delete never GROWS the history (bounded-memory conservation). */
lemma DeleteIdLength(h: seq<string>, jobId: string)
  ensures |DeleteId(h, jobId)| <= |h|
  decreases |h|
{
  if |h| == 0 {
  } else if h[0] == jobId {
  } else {
    DeleteIdLength(h[1..], jobId);
  }
}

/**
 * WELL-FORMEDNESS PRESERVATION of one reclaim step. Capacity can only decrease,
 * history stays bounded by the delete-one effect, and distinctness is inherited
 * by a subsequence. Arbitrary reclaim SEQUENCES follow by induction over this
 * step, which is why the step is stated on its own.
 */
lemma ReclaimPreservesWellFormed(s: State, k: int)
  requires WellFormed(s)
  requires !s.disposed
  requires k == Reclaim(s)
  requires 0 <= k < |s.receipts|
  ensures WellFormed(State(DeleteAt(s.receipts, k),
                           DeleteId(s.history, s.receipts[k].jobId),
                           s.disposed))
{
  ReclaimDeleteFrame(s, k);
  var after := DeleteAt(s.receipts, k);
  assert |after| == |s.receipts| - 1;
  assert |after| <= MAX_PRIMARY;
  assert |DeleteId(s.history, s.receipts[k].jobId)| <= |s.history| <= MAX_HISTORY;
  assert forall i, j :: 0 <= i < j < |after| ==> after[i].jobId != after[j].jobId;
}



