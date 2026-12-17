// MUTANT N03 — SCAN STOPS AT THE FIRST PROTECTED KEY: completeness failure.
//
// Disposition expected: REJECTED at ReclaimCompleteness (postcondition) because
// a protected first key followed by an unprotected one yields "no candidate"
// while an eligible receipt exists (clauses (b) and (c)).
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
  else if r[start].isProtected then -1
  else start as int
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
