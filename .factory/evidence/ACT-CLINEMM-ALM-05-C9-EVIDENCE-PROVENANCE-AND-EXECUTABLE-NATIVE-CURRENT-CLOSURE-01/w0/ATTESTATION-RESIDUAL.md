# ALM-05 C9 — supersession of the C8 acceptance interpretation and reproduced residual

ACT: `ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01`
Date: 2027-01-01
Disposition: **supersedes the C8 acceptance interpretation only**. No C8
evidence blob is rewritten; no retroactive C8 D1 is claimed.

## 1. What C8 reported

C8 `w3/joined-correspondence-run.json` reported **36 comparable cells** with
`reasons=[]`, composed as `D=13, E=1, R=21, T=1`
(`w3/JOINED-CORRESPONDENCE-RUN.md`, `w3/RECEIVING-WITNESSES.md`).

## 2. Independently reproduced defects in that acceptance path

Reproduced by the C8 review against the exact Git-blob-verified collector,
manifest and validator source, using the actual reported oracle stdout together
with synthetic expected R/T fixtures:

1. **P0-01 foreign D row accepted.** A positive-control fixture was accepted, and
   separately an *appended foreign oracle row* `Q99_foreign_subkey<TAB>UNKNOWN`
   on top of an otherwise valid real oracle stdout (13 original D rows) was
   **also accepted** with `reasons=[]` and `comparableCount=36`. The collector
   silently continued past the unknown row name and the aggregate validator
   admitted the payload.
2. **P0-02 stale R/T observation re-bound.** An otherwise valid R/T observation
   set carrying an *original* producer digest `B` was admitted into a joined run
   that expected a *different* valid digest `A`. The collector constructed rows
   stamped with the caller's `sourceDigest = A`, so the final validator could not
   distinguish stale `B` bytes from fresh `A` bytes.

Both controls are **proof of collector/validator behaviour on controlled
negatives**; they are **not** evidence that the historical C8 run actually used
stale or foreign data.

## 3. Consequence for acceptance

- The 36 cells (`D13/E1/R21/T1`) are **not** 36 D/E semantic comparisons; the
  cell count is a transport-level tally, not a validated semantic relation
  count.
- The C8 acceptance report is therefore **insufficient** and is **not** a basis
  for native `CURRENT`.
- C8's native target `alm05.typed-policy-refusal` remained `PARTIAL`
  (`ACQUIRE_EVIDENCE`, readiness `NOT_ESTABLISHED`, missing receipt/index and
  input/toolchain evidence) and its declared entrypoint was non-executable as a
  campaign. C9 does not inherit any readiness from the C8 toolchain child
  attestation.

## 4. What C9 owes in response (R1..R4 scope, tracked as ledger children)

- `c9-provenance` (R1): strict D-protocol discrimination that rejects unknown,
  malformed, duplicate, missing, ambiguous and extraneous row data; freeze the
  input roster and digest **before** producer invocation; bind each output and
  envelope to source identity, invocation/run ID, command/test/witness ID and
  occurrence; preserve the original producer digest across collection and
  validate against the expected frozen run.
- `c9-semantic-relations` (R2): actual per-key D/E/R/V/T relations with
  comparable normalized fields, independent comparator and adverse controls.
- `c9-input-closure` (R3): complete load-bearing input roster for both
  `ALM05_COMPOSED_SOURCE_INPUTS` and `ALM05_CORRESPONDENCE_INPUT_ROSTER`.
- `c9-native-driver` (R4): actual registered, executable ALM-05 campaign CLI
  over the five ordered phases plus content-derived receipt validation.

## 5. Non-claims

This document does not claim that any C9 repair has been implemented,
executed or verified. It records only the reproduced residual inherited from
C8 and the interpretation supersession that C9 adopts.
