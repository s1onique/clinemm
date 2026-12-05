# TEL-05 CORRECTION-01 — P0 — Canonical archive availability conservation

## The contradiction (RED)

The reviewed subject's exporter derived the observation-capacity member's
MANIFEST availability and record count from the incident's TOP-LEVEL
capacity fields (`incident.observationCapacity` /
`incident.observationCapacityAbsence`) instead of from the resolved
canonical evidence inventory.

The MANUAL route carries its capacity EXCLUSIVELY inside the
authoritative SEAL, so those top-level fields are absent there. For a
real manual capture with capacity limit 4 and occupancy 1 the archive
therefore contradicted itself about the SAME fact:

  - the capacity MEMBER's CONTENT carried the snapshot (limit 4,
    used 1) -> 1 record;
  - the canonical EVIDENCE-INDEX entry reported it AVAILABLE with 1
    record;
  - the MANIFEST's SOURCE-AVAILABILITY entry reported it UNAVAILABLE
    with 0 records.

### Procedure

    cp apps/vscode/src/sdk/automatic-incident-export-runtime.ts /tmp/tel05-runtime-fixed.ts
    git checkout -- apps/vscode/src/sdk/automatic-incident-export-runtime.ts
    cd apps/vscode
    bunx vitest run --config vitest.config.ts src/sdk/__tests__/tel05-observation-capacity-coverage.test.ts

### Observed RED output (verbatim)

     x A01 a manual capture with a LIVE coordinator exports the capacity member and the index entry 40ms
     v A02 a DISPOSED provider yields EXPLICIT unavailability, never a stale historical snapshot 7ms
     v A03 the captured capacity carries the LIVE COORDINATOR's own values and provenance 9ms
     v A04 a capacity change AFTER sealing does NOT change the exported archive 4ms
     v A05 a durably RESTORED incident exports the same evidence and identity 85ms
     x A06 every manifest-bound member verifies 14ms
     v A07 the acknowledgement's gap count agrees with the canonical inventory 4ms
     v A08 historical completion evidence is NOT promoted to incident-exact authority 6ms
     v A09 the AUTOMATIC capture route agrees across member, index and manifest 8ms
     v A10 a HISTORICAL incident predating the capacity acquisition reports NOT CAPTURED, never an absent coordinator 8ms
    Failed Tests 2
    AssertionError: the manifest source entry must agree with the member content: expected false to be true // Object.is equality
    AssertionError: the manifest source entry must agree with the member content: expected false to be true // Object.is equality
     Test Files  1 failed (1)
          Tests  2 failed | 8 passed (10)

## The repair

The exporter now derives the member's availability AND its record count
from the ONE resolved canonical evidence inventory — the same projection
the evidence index and the member are written from — so the three can
never disagree:

  - `apps/vscode/src/sdk/automatic-incident-export-runtime.ts` reads the
    capacity entry out of the resolved inventory and publishes
    `availability`, `reason` and `recordCount` from it. The
    transport-specific fields are NOT an independent availability source.
  - The live coordinator is NEVER reread during export: the exporter
    only reads `incident.observationCapacity` /
    `incident.observationCapacityAbsence` as the CAPTURE-TIME CAPTURED
    COPY handed to the collector, and the collector resolves the
    inventory from that copy.

## Historical incidents predating the acquisition

`OBSERVATION_CAPACITY_NOT_CAPTURED_REASON` is a NEW, distinct reason
(`apps/vscode/src/sdk/observation-capacity-capture.ts`). It states that
the diagnostic was NOT CAPTURED for the incident — it never claims the
coordinator was ABSENT when the historical incident was captured, which
nothing observed. The two absences are kept apart:

  - `OBSERVATION_CAPACITY_UNAVAILABLE_REASON` — the acquisition WAS
    attempted at the capture boundary and observed no live coordinator;
  - `OBSERVATION_CAPACITY_NOT_CAPTURED_REASON` — the acquisition never
    happened for this incident.

## GREEN — the same suite after the repair

    cp /tmp/tel05-runtime-fixed.ts apps/vscode/src/sdk/automatic-incident-export-runtime.ts
    cd apps/vscode
    bunx vitest run --config vitest.config.ts src/sdk/__tests__/tel05-observation-capacity-coverage.test.ts

    v src/sdk/__tests__/tel05-observation-capacity-coverage.test.ts (10 tests) 196ms
     Test Files  1 passed (1)
          Tests  10 passed (10)

## Semantic agreement, not only byte integrity

A01 and A06 now assert that the member's CONTENT, the evidence-index
ENTRY, the manifest's SOURCE-AVAILABILITY entry and the REPORTED RECORD
COUNT agree SEMANTICALLY, in addition to the pre-existing byte-size and
SHA-256 integrity check. `expectCapacityAgreement` in
`apps/vscode/src/sdk/__tests__/tel05-observation-capacity-coverage.test.ts`
is the shared witness helper.

## Coverage

  - A01 — manual route, capacity limit 4 and occupancy 1: agreement.
  - A02 — unavailable capacity: agreement, zero records everywhere.
  - A09 — the AUTOMATIC capture route: agreement, and the CAPTURE-TIME
    evidence stays immutable when the coordinator's state changes after
    the incident was captured (captured `used 1`, never the later
    `used 2`).
  - A10 — a historical incident predating the capacity acquisition
    reports NOT CAPTURED, never an absent coordinator, and the source is
    NAMED rather than silently omitted.
