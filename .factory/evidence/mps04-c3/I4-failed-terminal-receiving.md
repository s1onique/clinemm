# MPS-04-C3 I4f — the FAILED terminal row carries the optional skill-exposure section

`I4-FAILED-RECEIVING-PATH|WITNESS-EXECUTED`

## Source delta

`apps/vscode/src/sdk/sdk-session-event-coordinator.ts`, in
`stampTerminalTelemetryOnAbnormalRows(messages, subjectSessionId)` — the incumbent seam that
already stamps the ledger telemetry onto the host's ONE canonical abnormal terminal row
(`ask:"api_req_failed"` / `say:"error"`):

- `target.skillExposureReport = cutSkillExposureReportForSession(subjectSessionId, { windowComplete: false })`
- an INDEPENDENT OPTIONAL sibling of the ledger telemetry: it does NOT require TWL;
- bound to `subjectSessionId` — the session the failure belongs to, not "the active session";
- stamped at most once per row (`target.skillExposureReport === undefined` guard);
- inside `try { … } catch { }` and synchronous/pure: no await, no I/O, never throws;
- `windowComplete: false` — no host route-coverage authority exists yet, so the published section
  is the honest `unavailable` state with NULL totals, never a fabricated zero.

The incumbent row semantics are untouched: it never promotes completion, never sets
`isAuthoritativelyCompletedResult`, and never mutates the ledger.

## Executed witness

`apps/vscode/src/sdk/__tests__/mps04c3-i4f-failed-terminal-receiving.test.ts`
Command: `~/.bun/bin/bunx vitest run --root apps/vscode src/sdk/__tests__/mps04c3-i4f-failed-terminal-receiving.test.ts`
Result: **3 passed (3)** — `command-job:cmd_my6yc37ykhffualz`.

The witness drives the REAL provider-error event through the coordinator with the PRODUCTION
translator (`translateSessionEvent`), so the `ask:"api_req_failed"` row is the host's own abnormal
terminal report rather than a fixture. The registry scope is created through the real extension
seam (`skillExposureObserverForSession` + `recordSkillExposureSubmission`).

1. `stamps the host's own api_req_failed row with an honest unavailable section, text untouched`
   — the host's failure text is non-empty and does NOT contain the section text; the section is
   attached with `coverage === "unavailable"`, `totals === null`, `scopeId === SESSION_ID`;
   `isAuthoritativelyCompletedResult` stays undefined, no `completion_result` row is fabricated,
   and exactly ONE row in the batch carries a section.
2. `releases the scope at the failure cut: a LATE observation cannot alter the row`
   — a later submission leaves the published section byte-identical (`JSON.stringify`) and a
   subsequent resolve is `unavailable` with null totals.
3. `an unobserved scope still stamps the failure row with an explicit unavailable section`
   — no observed scope: the row is still published, section explicit `unavailable`, null totals.

## Touched check

`~/.bun/bin/bun -F clinemm check-types` → **exit 0**, `Done in 50.38 s`
(`command-job:cmd_my6yca3xfk1qctiq`).

Honest incident: the first typecheck of this increment FAILED with
`error TS18048: 'failureRow.text' is possibly 'undefined'` (twice) in the NEW TEST FILE — a test
typing defect, not a product defect. Repaired with `(failureRow.text ?? "").length`; the
typecheck above is the post-fix receipt.

## Honest limits

- The section is `unavailable` with NULL totals BY CONSTRUCTION (no host route-completeness
  authority yet): this increment proves the RECEIVING SEAM for the failed terminal path, not a
  populated report.
- History persistence/restore of the section and the remaining routes (hub composition, trusted
  user-only slash expansion, model-facing catalogue vs trusted discovery, slash pass-through
  non-double-count) remain open, so `I3.md` / `I2.md` are still deliberately unwritten.
