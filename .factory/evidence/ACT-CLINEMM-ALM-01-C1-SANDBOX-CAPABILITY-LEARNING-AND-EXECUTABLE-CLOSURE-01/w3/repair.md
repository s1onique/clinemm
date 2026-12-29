# W3 — flagged learning observations in incumbent dump and terminal completion

Item: `c1-learning-evidence`
Evidence class: REAL_PRODUCTION_SEAM (real `dumpCompletionIncidentBundle` + real terminal cut renderer, filesystem read-back) / SYNTHETIC_INERT (inputs recorded at the host-owned boundary; no OS spawn, no live model call).

## What was added (all additive; incumbent semantics unchanged)

1. `apps/vscode/src/sdk/alm01c1.learning-telemetry.ts` (new)
   - Bounded host-owned in-memory ring (MAX_RECORDS = 512) of `ApprovalLearningRecord`.
   - `recordApprovalLearningOccurrence(input)`: dedupe by `(sessionId, toolCallId, subjectDigest)` so a duplicate callback never inflates counts; distinct occurrences get distinct `occurrenceId`/`sequence`; never throws.
   - Fields: `sessionId`, `toolCallId`, `mode`, `envelopeDigest`, shadow `kind/source/reason` + `refusalClasses`, `subjectDigest`, `disposition`, `reason`, `admitted`; explicit `UNKNOWN` for card publication/settlement, receiving admission/prepare/start, command outcome.
   - `buildApprovalLearningSummary(sessionId)`: counts admissions / protected refusals / no-intervention / ordinary ALLOW, shadow kind & source counts, reason histogram, coverage (`available` / `partial` on drop / `unavailable` when zero), duplicate callbacks, dump availability.
   - `renderApprovalLearningTelemetrySection(summary)`: bounded privacy-safe Markdown; heading `Approval learning telemetry`; states UNKNOWN (not zero) for unmeasured dimensions; states "a shadow ASK count is NOT a count of cards saved; no human wait saving is claimed".
   - `cutApprovalLearningTelemetryForSession(sessionId)`: terminal cut; returns undefined for blank/unobserved scope (absent is not zero); task-isolated; pure and idempotent (same text on repeat).
   - `resetApprovalLearningTelemetryForTests()`.

2. `apps/vscode/src/shared/ExtensionMessage.ts`
   - New `ClineApprovalLearningReport` interface; optional `approvalLearningReport?` field on `ClineMessage` (sibling of `terminalTelemetryReport` / `skillExposureReport` / `filesystemPermissionReport`; never part of `text`).

3. `apps/vscode/src/sdk/SdkController.ts`
   - At the Learn composition site (~1226): `recordApprovalLearningOccurrence(...)` for EVERY ASK evaluated under Learn (admitted or not) so the denominator is explicit and protected refusals are preserved. `sessionId/toolCallId` coerced with `?? ""` to satisfy the record input.

4. `apps/vscode/src/sdk/completion-incident-bundle-runtime.ts`
   - `dumpCompletionIncidentBundle` now also writes `approval-learning.jsonl` (records) and `approval-learning-summary.json` (bounded summary with coverage/drop counts/dump availability), and adds an ADDITIVE manifest field `approvalLearning { file, summaryFile, status, recordCount, coverage }`.
   - It is NOT added to the incumbent `sources` roster (that roster and its count are unchanged).

5. `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`
   - At the completion promotion seam (after `skillExposureReport`): attaches `promoted.approvalLearningReport = cutApprovalLearningTelemetryForSession(scope)` only when the scope has recorded occurrences; guarded try/catch (observation cannot change an outcome).

## Executable evidence

- W3 telemetry test: `src/sdk/__tests__/alm01c1.w3.learning-telemetry.test.ts` — 7/7 GREEN.
  - W3-1.1 duplicate callback deduplicated; distinct occurrences distinct ids; summary counts (admissions 1, protected 1, duplicates 1, coverage available).
  - W3-1.2 unmeasured dimensions are UNKNOWN (not zero).
  - W3-2.1 dump writes `approval-learning.jsonl` + `approval-learning-summary.json`; INDEPENDENT disk read-back: 2 rows, distinct occurrence ids, summary totalRecords 2 / admissions 1 / noIntervention 1 / dumpAvailability OBSERVED; manifest `approvalLearning.status === "available"`, recordCount 2; `sources` roster unchanged.
  - W3-2.2 with no occurrences summary totalRecords 0 / coverage unavailable; manifest status unavailable (never a fabricated zero).
  - W3-3.1 terminal cut renders the section for the observed scope; cross-task isolation (other session separate); repeated cut idempotent (identical markdown).
  - W3-3.2 unobserved/blank scope yields no report; undefined scope declines.
  - W3-3.3 privacy — no raw command text/credential tokens; only digest/source vocabulary.
- W2 regression: `alm01c1.w2.learn-admission.test.ts` — 22/22 GREEN (recording call at the composition site does not alter W2 behavior).
- Typecheck: `bun x tsc --noEmit --project apps/vscode/tsconfig.json` — clean (exit 0).

## Pre-existing (not caused by this change)

`completion-incident-bundle.bundle01.test.ts` BUNDLE-01.3 asserts `manifest.sources.length === 5` while the unmodified code already emits 6 source entries (observation-capacity member). Baseline fails identically before and after this change; this change does NOT add a `sources` entry (additive `approvalLearning` field only).

## Honesty limitations

- Live/model adoption, OS starts and human wait reduction are NOT observed here.
- Card publication/settlement, reformulation interventions, receiving lifecycle and command outcome are UNKNOWN at this boundary (stated as UNKNOWN in both dump summary and terminal section) — they are measured in W4/W5, not claimed here.
