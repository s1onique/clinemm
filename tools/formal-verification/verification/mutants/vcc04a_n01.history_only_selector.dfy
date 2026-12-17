// MUTANT N01 — HISTORICAL C08 DEFECT: the selector iterates ONLY the bounded
// duplicate HISTORY instead of the live receipt store.
//
// Disposition expected: REJECTED at ReclaimCompleteness (postcondition) because
// a live unprotected receipt that is absent from the bounded history makes the
// mutant report "no candidate" while one exists (clause (c)), and because it
// reports "no candidate" while not every live receipt is protected (clause (b)).
//
// This is a MODEL mutation with explicit provenance; the real executable
// production-semantic evidence for the same defect is the VCC-03 C08 witness.
datatype Receipt = Receipt(jobId: string, isProtected: bool)

const MAX_HISTORY: nat := 256

/** The bounded duplicate-suppression history, as the mutant's ONLY index. */
function History(): seq<string> { seq(MAX_HISTORY, i => "history-filler") }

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
  else if r[start].jobId in History() && !r[start].isProtected then start as int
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
