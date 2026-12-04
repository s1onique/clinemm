# ACT-CLINEMM-TEL-04-INCIDENT-CAPTURE-INTEGRITY-01-CORRECTION-01

**Short ID:** TEL-04-CORRECTION-01
**Predecessor:** TEL-04 (commits 81d4bbbbc, 67cbeff25)
**Authorization:** C1: GO for bounded correction
**Purpose:** Make the already implemented TEL-04 correction internally consistent.

## Entry

    git rev-parse --show-toplevel = /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
    ENTRY_HEAD                   = b1ca88d57dd018a5da68afcf00a3328225a8969a
    git status --porcelain       = clean at entry
    SUBJECT_HEAD                 = 6534c7100f2acda6e0b1cfaeebc48fabf79fa8fe

## W0 — RED at the production seams (before any repair)

New witness file `apps/vscode/src/sdk/__tests__/flight-recorder-consolidation01.tel04-c1-w0-red.test.ts`,
executed with vitest: **7 failed | 1 passed**.

* **D1** `captureManualIncident` with a validated `liveIdentity {taskId, sessionId, epoch}`
  left `subject.capturedSessionId` undefined: the seal subject had NO session, so the sealed
  inventory's `subject.sessionId` was undefined and the production-shaped, session-only
  model-behavior records selected 0.
* **D2** `buildIncidentGapAcknowledgement` over a retained incident with
  `cifrEvictedRecords: 11` / `incidentSnapshotTruncations: 3` / `exportOmissions: 3` and NO
  canonical inventory returned the clean `Capture retained (id).` headline with no loss and no
  coverage statement.
* **D3** `resolveManualIncidentIdentity` returned coordinator `C1` for `[C1, C2]` and `C2` for
  `[C2, C1]`: the resolution was ORDER-DEPENDENT.

## W1 — one subject authority through acquisition

`resolveCapturedSession()` now binds the validated LIVE session for the seal
(`CURRENT_EXECUTION`) instead of only `observed ?? hostResolved`; an observed/host-resolved
contradiction is classified `CONFLICTING` and binds NO session; a historical session is
classified `HISTORICAL_WITHHELD` and is never passed into an incident-exact acquisition path.
The resolution travels with the durable incident (additive `AutomaticIncident.identityResolution`)
and in the export manifest, so its weaker scope survives persist/reopen/export.

## W2 — one authoritative capture-coverage interpretation

`incident-gap-report.ts` owns the single omission predicate (`isSubjectScopedOmission`),
the acquisition-failure predicate, the record-loss interpretation over the EXISTING loss
counters, and `buildIncidentCaptureCoverage`. The capture stage, summary, export manifest and
acknowledgement all consume it. Missing inventory means coverage details UNAVAILABLE and never
zero established gaps; omissions, acquisition failures and actual record loss are separate axes;
the webview maps every capture status explicitly (only `persisted` claims retention).

## W3 — order-independent historical identity

`distinctExecutions()` aggregates secondary dimensions as SETS per `(sessionId, epoch)`, so
reversing/rotating candidates cannot change the outcome. A contradicted coordinator is left
unresolved and reported in `contradictions`; multiple barriers are never bound; missing secondary
identity is preserved as missing; a historical binding never becomes live authority.

## W4 — qualification and conservation

Misleading witnesses repaired: persistence vs acquisition (C12/C12b), durable reopen (C16),
explicit-ID selection boundary (C17), durable index validation (C19), live->cleared transition,
and zero-events + known-loss injection. TEL-02 witnesses reused, not duplicated.

**TEL-03 conservation is PARTIALLY QUALIFIED:** the eight pre-existing TEL-03 failures remain
failing and are out of scope. ACT-owned failures: **zero**.

## W5 — packaging and closure

VSIX assembly was attempted. `vsce` execs `npm` (absent by design); a bun shim restored the
mandated task runner without weakening any security control. `vscode:prepublish` then failed in
`check-types` on the pre-existing baseline:

    filesystem-permission-observation.correction02.test.ts(188,16): TS2551
    filesystem-permission-observation.correction02.test.ts(209,31): TS2551
    filesystem-permission-observation.correction02.test.ts(230,16): TS2551
    filesystem-permission-observation.correction02.test.ts(333,16): TS2551
    hep-compaction-shadow.ts(552,93): TS2339

None of these files is touched by this correction and no unrelated baseline remediation was
performed. **VSIX artifact: NOT PRODUCED**, recorded with its actual blocker.
Live L1–L4 qualification remains operator-pending; no live qualification is claimed.

## Terminal disposition

`INCIDENT_CAPTURE_INTEGRITY_SOURCE_QUALIFIED_LIVE_PENDING`
