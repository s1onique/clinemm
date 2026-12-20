# W2 — Strict v2 acceptance (fail closed) + frozen v2 producer contract

Extends the incumbent `evaluateStatus` canonical receipt path (`parseCanonicalArtifactReceipt`), not a parallel engine.

- Frozen v2 schema: `cq05c3-canonical-compiled-artifact-descriptor-v2` (`VTK10_CANONICAL_DESCRIPTOR_SCHEMA_V2`).
  The registration binding now requires v2. The historical v1 schema is explicitly DECLINED for this
  scope (`DESCRIPTOR_V1_DECLINED_FOR_SCOPE`). Historical v1 receipts / index records are preserved
  byte-for-byte (never mutated or removed).
- Frozen mandatory phase roster + FIXED counts (`VTK10_CANONICAL_FROZEN_PHASES`), validated
  INDEPENDENTLY of any candidate's own self-declared expected totals:
  adapter exit 0 + byteIdentical; theorems expected/verified 10, failed 0, notExecuted 0 with formal
  groups model 3 / spec 53 / census 5 (errors 0); L1 70/70 mismatches 0; L2 70/70; L3 5/5 on the
  exact artifact; adverse 12/12 semantic kills, 0 survived/invalid, non-zero notExecuted refused;
  source-binding 5/5 rejected, 0 notRejected/invalid. No silent phase exclusions.
- Independent recomputation: build + proof/consumer closure fingerprints recomputed from
  `recordedInputs`; external dependency package-set fingerprint recomputed; the committed
  commitment digest must be recorded in the closure (`DESCRIPTOR_EXTERNAL_COMMITMENT_NOT_IN_CLOSURE`).
- Provenance: v2 requires a 40-hex `qualifiedSubjectCommit`/`qualifiedSubjectTree` and the exact
  `buildArguments`. The accepted index + local-git object provenance correspondence is unchanged.
- v2 producer contract emitter adjustment: the campaign now emits the v2 schema + resolver metadata;
  no synthetic acceptance was published and no full campaign was run.

NOT implemented (honest): acceptance-receipt/manifest binding to RAW phase receipt/log identities
was deferred to the C4 producer (the emitter is not v2-provenance-complete yet). Until C4 delivers a
genuine v2 descriptor, the real subject is declined (UNKNOWN) — fail closed.
