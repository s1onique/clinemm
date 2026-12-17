// MUTANT N04 — ORDERING FAILURE: chooses the LAST eligible key (scan from the
// end) instead of the FIRST eligible in iteration order.
//
// Disposition expected: REJECTED at ReclaimCompleteness (postcondition) because
// a state with an earlier unprotected receipt yields a selection preceded by an
// unprotected key (clause (a)).
datatype Receipt = Receipt(jobId: string, isProtected: bool)

ghost predicate AllProtectedFrom(r: seq<Receipt>, start: nat) {
  forall i :: start <= i < |r| ==> r[i].isProtected
}

ghost predicate SomeUnprotectedFrom(r: seq<Receipt>, start: nat) {
  exists i :: start <= i < |r| && !r[i].isProtected
}

function SelectFromEnd(r: seq<Receipt>, i: int): int
  requires -1 <= i < |r|
  decreases i + 1
{
  if i < 0 then -1
  else if !r[i].isProtected then i
  else SelectFromEnd(r, i - 1)
}

function SelectFirstUnprotected(r: seq<Receipt>, start: nat): int
  requires start <= |r|
{
  SelectFromEnd(r, |r| - 1)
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
