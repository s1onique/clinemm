// MUTANT N02 — PROTECTION PREDICATE INVERTED: the selector chooses PROTECTED
// backing instead of refusing it.
//
// Disposition expected: REJECTED at ReclaimCompleteness (postcondition) because
// a state in which every live receipt is unprotected yields "no candidate"
// while an eligible receipt exists (clause (c)).
datatype Receipt = Receipt(jobId: string, isProtected: bool)

ghost predicate AllProtectedFrom(r: seq<Receipt>, start: nat) {
  forall i :: start <= i < |r| ==> r[i].isProtected
}

ghost predicate SomeUnprotectedFrom(r: seq<Receipt>, start: nat) {
  exists i :: start <= i < |r| && !r[i].isProtected
}

function SelectFirstUnprotected(r: seq<Receipt>, start: nat): int
  requires start <= |r|
  decreases |r| - start
{
  if start >= |r| then -1
  else if r[start].isProtected then start as int
  else SelectFirstUnprotected(r, start + 1)
}

lemma ReclaimCompleteness(r: seq<Receipt>, start: nat)
  requires start <= |r|
  ensures var k := SelectFirstUnprotected(r, start);
          (forall i :: start <= i < k && i < |r| ==> r[i].isProtected)
          && ((k == -1) == AllProtectedFrom(r, start))
          && ((k >= 0) == SomeUnprotectedFrom(r, start))
  decreases |r| - start
{
}
