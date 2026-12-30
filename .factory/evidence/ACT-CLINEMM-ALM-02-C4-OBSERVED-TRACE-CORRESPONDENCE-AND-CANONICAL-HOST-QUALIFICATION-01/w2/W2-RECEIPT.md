# ACT-CLINEMM-ALM-02-C4 — W2 observed-input relation receipt (qualification-only)

Additive only. Frozen C2/C3 formal bytes unchanged.

## Files (ACT-owned)

- tools/formal-verification/verification/alm02c4.observed-relation.dfy
  typed `TraceOccurrence` relation discriminating THREE independent admission paths:
  OrdinaryAllowAdmits (no card + shadow allow + prepared), HumanConfirmedAdmits (carded +
  matched positive approval + prepared; Learn state NOT used), LearnAdmittedAdmits
  (card suppressed + learn-eligible + Learn ON + bound consent + attempted AND succeeded
  reservation + prepared). `PermittedStarts(o) = 1` only when ChronologyHolds AND a path admits;
  `StartsWithinBound(o) = observedStarts <= PermittedStarts(o)`; trace-level
  `TraceInBound` and `TraceBoundConserved` (aggregate conservation).
  Dafny verify on the model: 22 verified, 0 errors.
- tools/formal-verification/verification/alm02c4.relation-harness.dfy
  compiled evaluator; it never supplies inputs, it computes
  `ALM02C4_REL|<key>|<observed>|<permitted>|<ordinary>|<human>|<learn>|<chronology>|<withinBound>`
  and `ALM02C4_REL_TRACE|<rows>|<inBound>|<sumObserved>|<sumPermitted>` from the typed
  trace supplied by the caller.
- tools/formal-verification/verification/alm02c4.trace-admission.ts
  explicit JSON decoding + type validation of the captured rows, projection onto the typed
  `TraceOccurrence` fields, input sha256, generated transient Dafny trace file (imports the
  verified contract) and a provenance receipt carrying every projected typed input.
- tools/formal-verification/verification/alm02c4.relation-controls.ts
  seven compiled negative controls; each generates an invalid typed trace and runs the ACTUAL
  compiled evaluator (`dafny run --target:py`).

## Projection is measured, never mapped to expected answers

- C3-AP2.decline / C3-AP3.foreign: prepareAttempts 0 (observed), reservationAttempted false
  (no reserve() call observed) — NOT silently mapped to 1/true as the frozen C3 harness did.
- F07b.root-exact / F02: Learn-admitted rows observed with reservationAttempted true and
  reservationSucceeded true (actual registry record returned) and cards 0 (suppression).
- C4-EX2.learn-reserve-refused: reservationAttempted true, reservationSucceeded false.
- learnEligible derives from the measured reserve() attempt / learn_admitted disposition;
  consentBound derives from measured consentTokenGeneration != null && learnEnvelopeBound.

## Compiled normal evaluation on the admitted trace (rows-c4-w1.jsonl, 19 rows)

ALM02C4_REL_TRACE|19|true|8|8 — every row within bound; observed starts 8, permitted 8.
Per-row results include: F01.semicolon ordinary=true withinBound=true; F07.exact human=true;
F07b.root-exact learn=true; C3-AP1.approve human=true; C4-EX1.human-learn-off human=true;
C3-AP2.decline / C3-AP3.foreign / C4-EX2 / C4-EX3 withinBound=true with 0 observed starts.

## Compiled semantic negative controls (compiled-relation-controls.json)

7/7 rejected by the COMPILED evaluator by the intended semantic cause:
N1 decline forged start, N2 foreign forged start, N3 prepare-failure start,
N4 missing Learn reservation start, N5 Learn revoked start, N6 wrong chronology start,
N7 ordinary ALLOW absent prepare.
