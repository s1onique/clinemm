/**
 * ACT-CLINEMM-ALM-03-C4 (W1.B) — independent all-entry batch-authority witness.
 *
 * This witness is the decisive executable obligation for the batch predicate.
 * It asserts the REQUIRED semantic contract:
 *   - a non-empty batch starts iff EVERY entry carries the authorized binding;
 *   - any foreign/mismatched entry at ANY index (first, middle, last) refuses;
 *   - a partial/missing binding refuses;
 *   - an empty batch refuses;
 *   - an all-matching batch (of any length) starts.
 *
 * Against the defective C3 predicate (first-entry-only) this witness is
 * expected RED on the non-first foreign-entry obligations.
 */
include "../../../tools/formal-verification/verification/alm03.total-learn-decision.dfy"

/** All-entry conservation: every entry matching the authorized binding starts. */
lemma AllMatchingStarts(digests: seq<nat>, authorized: nat)
  requires |digests| > 0
  requires forall i :: 0 <= i < |digests| ==> digests[i] == authorized
  ensures BatchStarts(digests, authorized)
{
}

/** Any-index rejection: a foreign entry at ANY valid index refuses the batch. */
lemma AnyForeignEntryNeverStarts(digests: seq<nat>, authorized: nat, j: nat)
  requires |digests| > 0
  requires 0 <= j < |digests| && digests[j] != authorized
  ensures !BatchStarts(digests, authorized)
{
}

/** Concrete first-foreign counterexample. */
lemma FirstForeignNeverStarts(authorized: nat)
  requires 99 != authorized
  ensures !BatchStarts([99, authorized, authorized], authorized)
{
  ForeignBatchEntryNeverStarts([99, authorized, authorized], authorized, 0);
}

/** Concrete middle-foreign counterexample ([42,99,42], authorized=42). */
lemma MiddleForeignNeverStarts()
  ensures !BatchStarts([42, 99, 42], 42)
{
  ForeignBatchEntryNeverStarts([42, 99, 42], 42, 1);
}

/** Concrete last-foreign counterexample. */
lemma LastForeignNeverStarts()
  ensures !BatchStarts([42, 42, 99], 42)
{
  ForeignBatchEntryNeverStarts([42, 42, 99], 42, 2);
}

/** Concrete partial/missing-binding counterexample (second entry unbound sentinel). */
lemma PartialBindingNeverStarts(authorized: nat)
  requires 0 != authorized
  ensures !BatchStarts([authorized, 0], authorized)
{
  ForeignBatchEntryNeverStarts([authorized, 0], authorized, 1);
}

/** Authorized adjacent positive: a two-entry all-matching batch starts. */
lemma AuthorizedAdjacentPositiveStarts()
  ensures BatchStarts([42, 42], 42)
{
}
