// ACT-CLINEMM-VTK-07-C1-COMPOSITION-CLOSURE-01 — TARGET-SPECIFIC COMPOSITION LEMMAS
// (theorem IDs T05..T09, T11, T12).
//
// WHAT THIS FILE IS. Short proof lemmas that CONSUME the already verified result
// relation of `aggregateClassifications` (VTK-07 frozen contract, generated
// model) and the already verified decision relation of `evaluateEditAutoApproval`
// (VTK-04 frozen contract, generated model). It contains NO replacement
// implementation of either authority: the ONLY executable definitions here are
// the auxiliary JOIN and ORDER the theorems are ABOUT, never a copy of the
// authorities.
//
// HOW IT IS ASSEMBLED. The gate never reads this file alone. It concatenates
// the REGENERATED VTK-04 model and the REGENERATED VTK-07 model (with the single
// shared `datatype EditTargetClassification` declaration elided after checking
// the two declarations are structurally identical — the EXPLICIT SHARED-TYPE
// MAPPING) and appends THIS lemma text. Every lemma is then verified ON ITS OWN
// by `dafny verify --filter-symbol=<lemma>.` so no lemma can ride on an
// unrelated helper.
//
// NOT CLAIMED HERE. Agg([]) = unavailable is NOT the identity of the three
// element join, so `Agg(a ++ b) == Join(Agg(a), Agg(b))` is FALSE for empty
// chunks; the theorem below restricts the join identity to NONEMPTY chunks and
// states the empty-chunk case explicitly. Monotonicity from the empty sequence
// to a nonempty one is likewise false and is NOT claimed.

// ---------------------------------------------------------------- algebra

// The binary join of the classification algebra: I < O < U.
function Join(a: EditTargetClassification, b: EditTargetClassification): EditTargetClassification
{
  if a.unavailable? || b.unavailable? then EditTargetClassification.unavailable
  else if a.outside? || b.outside? then EditTargetClassification.outside
  else EditTargetClassification.inside
}

// The severity rank that witnesses the order I < O < U.
function Rank(c: EditTargetClassification): nat
{
  if c.unavailable? then 2 else if c.outside? then 1 else 0
}

// T05 — the binary join is a MAX on a total order: associative, commutative,
// idempotent.
lemma T05_join_associative(a: EditTargetClassification, b: EditTargetClassification, c: EditTargetClassification)
  ensures Join(Join(a, b), c) == Join(a, Join(b, c))
{
  if a.unavailable? || b.unavailable? || c.unavailable? {
  } else if a.outside? || b.outside? || c.outside? {
  } else {
  }
}

lemma T05_join_commutative(a: EditTargetClassification, b: EditTargetClassification)
  ensures Join(a, b) == Join(b, a)
{
}

lemma T05_join_idempotent(a: EditTargetClassification)
  ensures Join(a, a) == a
{
}

// T06 — NONEMPTY chunk concatenation agrees with the join. The empty-chunk
// cases are stated EXPLICITLY (the FALSE unconditional law is documented above,
// not claimed).
lemma T06_concat_nonempty(a: seq<EditTargetClassification>, b: seq<EditTargetClassification>)
  requires |a| > 0 && |b| > 0
  ensures aggregateClassifications(a + b) == Join(aggregateClassifications(a), aggregateClassifications(b))
{
  aggregateClassifications_ensures(a);
  aggregateClassifications_ensures(b);
  aggregateClassifications_ensures(a + b);
  if aggregateClassifications(a).unavailable? || aggregateClassifications(b).unavailable? {
  } else if aggregateClassifications(a).outside? || aggregateClassifications(b).outside? {
  } else {
  }
}

// T06 (empty left chunk): the aggregate is that of the nonempty right chunk —
// NOT Join(Agg([]), Agg(b)), which is unavailable.
lemma T06_concat_empty_left(b: seq<EditTargetClassification>)
  requires |b| > 0
  ensures aggregateClassifications([] + b) == aggregateClassifications(b)
  ensures Join(aggregateClassifications([]), aggregateClassifications(b)) == EditTargetClassification.unavailable
{
  aggregateClassifications_ensures([]);
  aggregateClassifications_ensures(b);
}

// T06 (empty right chunk): symmetric.
lemma T06_concat_empty_right(a: seq<EditTargetClassification>)
  requires |a| > 0
  ensures aggregateClassifications(a + []) == aggregateClassifications(a)
  ensures Join(aggregateClassifications(a), aggregateClassifications([])) == EditTargetClassification.unavailable
{
  aggregateClassifications_ensures([]);
  aggregateClassifications_ensures(a);
}

// T07 — equal multisets imply equal aggregation.
lemma InMultiset<T>(s: seq<T>, x: T)
  ensures (x in s) <==> (x in multiset(s))
  decreases |s|
{
  if |s| == 0 {
  } else {
    InMultiset(s[1..], x);
  }
}

lemma T07_multiset_equal(s: seq<EditTargetClassification>, t: seq<EditTargetClassification>)
  requires multiset(s) == multiset(t)
  ensures aggregateClassifications(s) == aggregateClassifications(t)
{
  InMultiset(s, EditTargetClassification.unavailable);
  InMultiset(t, EditTargetClassification.unavailable);
  InMultiset(s, EditTargetClassification.outside);
  InMultiset(t, EditTargetClassification.outside);
  aggregateClassifications_ensures(s);
  aggregateClassifications_ensures(t);
}

// T08 — inserting a classification that already occurs, and repeating a
// sequence, preserve the aggregation.
lemma T08_insert_existing(s: seq<EditTargetClassification>, c: EditTargetClassification, i: int)
  requires 0 <= i <= |s|
  requires c in s
  ensures aggregateClassifications(s[..i] + [c] + s[i..]) == aggregateClassifications(s)
{
  aggregateClassifications_ensures(s);
  aggregateClassifications_ensures(s[..i] + [c] + s[i..]);
}

lemma T08_repeat_sequence(s: seq<EditTargetClassification>)
  ensures aggregateClassifications(s + s) == aggregateClassifications(s)
{
  aggregateClassifications_ensures(s);
  aggregateClassifications_ensures(s + s);
}

// T09 — adding a classification to a NONEMPTY sequence, or replacing a
// classification by a GREATER one, cannot DECREASE the restriction (Rank).
lemma T09_append_nonempty(s: seq<EditTargetClassification>, c: EditTargetClassification)
  requires |s| > 0
  ensures Rank(aggregateClassifications(s + [c])) >= Rank(aggregateClassifications(s))
{
  aggregateClassifications_ensures(s);
  aggregateClassifications_ensures(s + [c]);
}

// Two elementary sequence-update facts the replacement theorem needs: an
// occurrence of x at a position OTHER than i survives the update, and the new
// value c occurs at i.
lemma SeqUpdateKeeps<T>(s: seq<T>, i: int, c: T, x: T)
  requires 0 <= i < |s|
  requires x in s
  requires s[i] != x
  ensures x in s[i := c]
{
  var j :| 0 <= j < |s| && s[j] == x;
  assert j != i;
  assert (s[i := c])[j] == x;
}

lemma SeqUpdateIntroduces<T>(s: seq<T>, i: int, c: T)
  requires 0 <= i < |s|
  ensures c in s[i := c]
{
  assert (s[i := c])[i] == c;
}

lemma T09_replace_greater(s: seq<EditTargetClassification>, i: int, c: EditTargetClassification)
  requires 0 <= i < |s|
  requires Rank(c) > Rank(s[i])
  ensures Rank(aggregateClassifications(s[i := c])) >= Rank(aggregateClassifications(s))
{
  aggregateClassifications_ensures(s);
  aggregateClassifications_ensures(s[i := c]);
  if s[i].unavailable? {
    // Rank(c) > Rank(unavailable) = 2 is impossible.
  } else if s[i].outside? {
    // Rank(c) > 1 forces c = unavailable; the updated population then carries
    // an unavailable, so its aggregate is unavailable (rank 2 >= every rank).
    SeqUpdateIntroduces(s, i, c);
  } else {
    // s[i] = inside (rank 0): c is outside (rank 1) or unavailable (rank 2).
    if c.unavailable? {
      SeqUpdateIntroduces(s, i, c);
    } else {
      // c = outside: the updated population carries an outside.
      SeqUpdateIntroduces(s, i, c);
      if EditTargetClassification.unavailable in s {
        // The unavailable occurrence sits at some j != i (s[i] is inside), so
        // it survives the update and BOTH aggregates are unavailable.
        SeqUpdateKeeps(s, i, c, EditTargetClassification.unavailable);
      } else if EditTargetClassification.outside in s {
        // Both aggregates are outside (rank 1 == rank 1).
      } else {
        // s had only insides; its aggregate was inside (rank 0).
      }
    }
  }
}

// ------------------------------------------------------------ composition

// The COMPOSED decision of the two mechanically verified authorities: the
// aggregate classification of a finite population is fed to the execution
// policy. No third implementation is introduced.
function ComposedDecision(editFiles: bool, editFilesExternally: bool, cs: seq<EditTargetClassification>): EditApprovalDecision
{
  evaluateEditAutoApproval(EditApprovalContext(editFiles, editFilesExternally, aggregateClassifications(cs)))
}

// T11 — an EMPTY or UNAVAILABLE aggregation cannot auto-approve across the whole
// applicable policy domain, and the fail-closed reason keeps its EXACT
// precedence (it is not the toggle reason, nor the outside reason).
lemma T11_empty_or_unavailable_asks(editFiles: bool, editFilesExternally: bool, cs: seq<EditTargetClassification>)
  requires |cs| == 0 || EditTargetClassification.unavailable in cs
  ensures ComposedDecision(editFiles, editFilesExternally, cs).ask?
  ensures ComposedDecision(editFiles, editFilesExternally, cs).reason == "editor: target classification unavailable (fail closed)"
  ensures !ComposedDecision(editFiles, editFilesExternally, cs).allow?
{
  aggregateClassifications_ensures(cs);
  evaluateEditAutoApproval_ensures(EditApprovalContext(editFiles, editFilesExternally, aggregateClassifications(cs)));
}

// T12 — the EXACT composed decision relation and exact reasons for ALL admitted
// populations and ALL policy tuples, including the legitimate inside and
// outside allowances where permitted.
lemma T12_composed_decision_exact(editFiles: bool, editFilesExternally: bool, cs: seq<EditTargetClassification>)
  ensures
    (ComposedDecision(editFiles, editFilesExternally, cs).allow?) <==>
      (|cs| > 0 && !(EditTargetClassification.unavailable in cs) && editFiles &&
        (!(EditTargetClassification.outside in cs) || editFilesExternally))
  ensures
    (ComposedDecision(editFiles, editFilesExternally, cs).ask? &&
     ComposedDecision(editFiles, editFilesExternally, cs).reason == "editor: target classification unavailable (fail closed)")
      <==> (|cs| == 0 || EditTargetClassification.unavailable in cs)
  ensures
    (ComposedDecision(editFiles, editFilesExternally, cs).ask? &&
     ComposedDecision(editFiles, editFilesExternally, cs).reason == "editor: editFiles toggle is off")
      <==> (!(|cs| == 0 || EditTargetClassification.unavailable in cs) && !editFiles)
  ensures
    (ComposedDecision(editFiles, editFilesExternally, cs).ask? &&
     ComposedDecision(editFiles, editFilesExternally, cs).reason == "editor: target is outside the workspace and editFilesExternally is off")
      <==> (|cs| > 0 && !(EditTargetClassification.unavailable in cs) &&
            (EditTargetClassification.outside in cs) && editFiles && !editFilesExternally)
{
  aggregateClassifications_ensures(cs);
  evaluateEditAutoApproval_ensures(EditApprovalContext(editFiles, editFilesExternally, aggregateClassifications(cs)));
}
