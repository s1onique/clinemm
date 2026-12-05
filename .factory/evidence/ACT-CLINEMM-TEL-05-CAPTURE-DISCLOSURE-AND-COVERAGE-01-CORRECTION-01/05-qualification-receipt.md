# TEL-05 CORRECTION-01 — QUALIFICATION RECEIPT

## The corrected tested source

The correction is committed as the successor of the predecessor's
reviewed HEAD. The receipts below are bound to the COMMITTED source
identity, not to a working tree.

    git rev-parse HEAD        -> the correction commit (see the ACT)
    git rev-parse HEAD^{tree} -> the tested tree

See `06-source-identity.txt` for the exact committed identities.

## The focused gate set — ACTUAL TRANSCRIPTS

### Host — the 10 ACT + predecessor SDK suites

    cd apps/vscode
    bunx vitest run --config vitest.config.ts \
      src/sdk/__tests__/tel05-observation-capacity-coverage.test.ts \
      src/sdk/__tests__/tel05-selection-truth.test.ts \
      src/sdk/__tests__/automatic-incident-export-gap01.aice01.test.ts \
      src/sdk/__tests__/flight-recorder-consolidation01.tel04-w4-acknowledgement.test.ts \
      src/sdk/__tests__/flight-recorder-consolidation01.tel04-w5-matrix.test.ts \
      src/sdk/__tests__/flight-recorder-consolidation01.tel04-w2-evidence.test.ts \
      src/sdk/__tests__/flight-recorder-consolidation01.tel04-w3-mbt.test.ts \
      src/sdk/__tests__/flight-recorder-consolidation01.tel04-w1-identity.test.ts \
      src/sdk/__tests__/flight-recorder-consolidation01.tel04-a-loss-authority.test.ts \
      src/sdk/__tests__/flight-recorder-consolidation01.tel03-w2-qualification.test.ts

WITH the correction:

     v flight-recorder-consolidation01.tel04-w3-mbt.test.ts (7 tests) 22ms
     v flight-recorder-consolidation01.tel04-w4-acknowledgement.test.ts (6 tests) 47ms
     v flight-recorder-consolidation01.tel04-w1-identity.test.ts (14 tests) 47ms
     v flight-recorder-consolidation01.tel04-w2-evidence.test.ts (9 tests) 58ms
     v flight-recorder-consolidation01.tel04-a-loss-authority.test.ts (14 tests) 79ms
     v tel05-selection-truth.test.ts (22 tests) 34ms
     v tel05-observation-capacity-coverage.test.ts (10 tests) 229ms
     v flight-recorder-consolidation01.tel04-w5-matrix.test.ts (12 tests) 302ms
     v automatic-incident-export-gap01.aice01.test.ts (24 tests) 2261ms
     Test Files  1 failed | 9 passed (10)
          Tests  6 failed | 124 passed (130)

AT HEAD (the correction stashed) — the same command:

     Test Files  1 failed | 9 passed (10)
          Tests  6 failed | 117 passed (123)

## RECONCILIATION OF THE REPORTED SDK TEST COUNTS

The predecessor ACT reported, for this exact 10-suite gate set:
"118 passed, 6 failed (pre-existing, see below)".

The ACTUAL transcripts are:

  - AT HEAD (correction stashed): 117 passed, 6 failed, 123 total;
  - WITH the correction:           124 passed, 6 failed, 130 total.

The reported "118" does NOT correspond to either actual figure, so it
is NOT carried forward as a fact. The reconciliation is:

  - the PREDECESSOR's own 6 failures are reproduced IDENTICALLY on the
    committed tree and with the correction — same six test identities,
    same cause;
  - the ACTUAL counts are 117/123 at HEAD and 124/130 with the
    correction;
  - the DELTA of +7 passing tests is exactly the witnesses this
    correction adds: E07 (recorder reset consistency), E07 (shrink
    accounting), E11 (four retention states), E12 (eviction + unknown
    subject-specific loss), E13 (owner-session attribution) in
    `tel05-selection-truth.test.ts`, and A09 (the automatic capture
    route) and A10 (the historical pre-acquisition incident) in
    `tel05-observation-capacity-coverage.test.ts`.

The predecessor's reported "118" is therefore SUPERSEDED by the actual
transcripts above. This receipt is the authority for the counts.

## The pre-existing failures, by EXACT test identity

All six are in
`src/sdk/__tests__/flight-recorder-consolidation01.tel03-w2-qualification.test.ts`
and are in the TWL ledger's committed-history expectations
(`'unavailable'` vs `'tracked'`, `'unavailable'` vs `'partial'`, `null`
vs `1` counts). They are reproduced identically on the committed tree
with this correction stashed, so they are PRE-EXISTING and UNRELATED to
the correction:

  1. TEL-03 W2 S1 — an active TWL task with tracked allocation history >
     carries the tracked committed history into the pack
  2. TEL-03 W2 S2 — a committed expiry and a subsequent renewal >
     carries both boundaries in their own namespaces
  3. TEL-03 W2 S4 — a legacy ledger with unavailable or partial coverage >
     reports a RESTORED legacy ledger as PARTIAL: the earlier history is
     unknown, not resurrected
  4. TEL-03 W2 S6 — a disposed runtime binding > retains the committed
     accounting and the observed window across the disposal
  5. TEL-03 W2 S8 — a persisted incident exported after a host restart >
     carries the captured allocation evidence out of the durable store
  6. TEL-03 W2 — the export never reacquires the current telemetry >
     exports the CAPTURED accounting, not the ledger's later state

That suite's own fixed-member-set assertion ("keeps the fixed member set
and the bounded archive") PASSES with the capacity member.

## Webview — the task-header suites

    cd apps/vscode/webview-ui
    bunx vitest run src/components/chat/task-header/

    v src/components/chat/task-header/buttons/ReportTaskProblemButton.tel05.test.tsx (20 tests) 545ms
     Test Files  19 passed (19)
          Tests  284 passed (284)

(The predecessor ACT reported 276/276 for this gate; the ACTUAL count is
284/284 — the +8 are the witnesses this correction adds: U13, U13b, U14,
U15, U15b, U15c, U16 and U17.)

## Host typecheck

    cd apps/vscode
    bunx tsc --noEmit

WITH the correction: 25 errors.
AT HEAD (correction stashed): 27 errors.

    WITH the correction            AT HEAD
    --------------------------     --------------------------
    21 control-seam-proxy.ts       21 control-seam-proxy.ts
     4 McpHub.ts                    4 McpHub.ts
                                    2 tel05-observation-capacity-coverage.test.ts

The 25 remaining errors are PRE-EXISTING zod typing errors in
`src/sdk/control-seam/control-seam-proxy.ts` and
`src/services/mcp/McpHub.ts` — neither touched by this correction.

The two errors the HEAD tree carries in
`tel05-observation-capacity-coverage.test.ts` are FIXED by this
correction (they were introduced by the predecessor's own A01/A06
witnesses). There is NO typecheck error in ANY file this correction
owns.

## Webview typecheck

    cd apps/vscode/webview-ui
    bunx tsc --noEmit

    (no output — clean)

## Scoped lint

    cd apps/vscode
    bunx biome lint --config-path ./biome.jsonc --no-errors-on-unmatched \
      --files-ignore-unknown=true --diagnostic-level=error \
      src/sdk/automatic-incident-export-runtime.ts \
      src/sdk/incident-evidence-inventory.ts \
      src/sdk/incident-gap-report.ts \
      src/sdk/observation-capacity-capture.ts \
      src/sdk/background-owner-correlation.ts \
      src/sdk/background-job-liveness-authority.ts \
      src/sdk/__tests__/tel05-selection-truth.test.ts \
      src/sdk/__tests__/tel05-observation-capacity-coverage.test.ts

    Checked 8 files in 111ms. No fixes applied.

    cd apps/vscode/webview-ui
    bunx biome lint --config-path ../biome.jsonc --no-errors-on-unmatched \
      --files-ignore-unknown=true --diagnostic-level=error \
      src/components/chat/task-header/buttons/ReportTaskProblemButton.tsx \
      src/components/chat/task-header/buttons/ReportTaskProblemButton.tel05.test.tsx \
      src/components/chat/task-header/incidentCaptureAcknowledgementStore.ts \
      src/components/chat/task-header/incidentCaptureAcknowledgementText.ts

    Checked 4 files in 118ms. No fixes applied.
