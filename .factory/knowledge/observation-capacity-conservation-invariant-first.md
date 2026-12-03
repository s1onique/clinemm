# Test the complete conservation invariant at the real capacity first

**Fact class:** engineering lesson retained from
`ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01`
(ledger item `EPIC-CLINEMM-TOOL-RUNTIME-RELIABILITY/ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01`).
**Status:** retained as knowledge; deliberately NOT a new improvement ACT.

## The lesson

Test the COMPLETE conservation invariant at the REAL capacity before decomposing a
resource-accounting defect into many individual witnesses.

## What happened

The observation-capacity repair chain cost **753 charged rounds**
(original ACT 159, CORRECTION-01 421, final continuation 173) — **78.9 %** of the
rounds came after the initial ACT.

The chain shipped **83 passing tests** that were green and still missed the
defect. The defect was only found when a single strengthened witness (Q08) was
rewritten to assert the whole invariant at full production capacity: saturate the
budget to 256 outstanding obligations, settle every one of them through the
authoritative path, and assert that occupancy returns to **0** and that every
backing representation is reclaimed. That one witness found what 83 green tests
missed.

## The concrete pattern that failed

Individual, per-representation witnesses each passed, because each only checked
its own representation:

- primary receipt store reclaimed its own credit,
- secondary receipt store reclaimed its own credit,
- one store's settlement did not release the *other* store's representation,
- a held notification could be flushed again and recreate an already-settled
  obligation.

None of them asserted the invariant that actually matters: **occupancy == the
count of DISTINCT unsettled logical obligation identities, and every capacity
release happens exactly once, for every representation of the same obligation.**

## The rule to apply

For any resource-accounting / liveness defect:

1. Write the conservation invariant as a single equation over the *observable
   quantity* (here: occupancy, and the identity of what holds a credit).
2. Assert it at the REAL configured capacity — not a small fixture, not one
   representation at a time.
3. Assert the REGRESSION, not the mechanism: the final occupancy must be 0 and
   the reclaimed set must be complete.
4. Only THEN decompose into per-representation witnesses to localise a failure.

The cost curve is steeply non-linear: the invariant-at-capacity witness is
cheap to write and expensive to omit.
