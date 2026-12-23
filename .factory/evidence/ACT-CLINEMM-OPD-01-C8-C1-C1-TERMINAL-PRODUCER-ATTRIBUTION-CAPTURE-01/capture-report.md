# ACT-CLINEMM-OPD-01-C8-C1-C1-TERMINAL-PRODUCER-ATTRIBUTION-CAPTURE-01

Status: bounded P1 capture correction. Observation-only. No production repair,
no authority change, no wire change.

ACT_ID=ACT-CLINEMM-OPD-01-C8-C1-C1-TERMINAL-PRODUCER-ATTRIBUTION-CAPTURE-01
TERMINAL_DISPOSITION=D2 TERMINAL_PRODUCER_ATTRIBUTION_CAPTURE_PARTIAL

ACTUAL_REPOSITORY_ROOT=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth

ENTRY_HEAD=9cd775b2562f17fae5db71ac628b133bce7f47fb
ENTRY_TREE=937502a348056c999252b600290fbcb1bb5d3738
custody: branch main; `git status --short` EMPTY at admission; no in-progress
Git operation; protected `stash@{0}` preserved untouched; prunable foreign
worktrees left alone.

## W0 — CUSTODY AND SEAMS

C1 custody verified at entry: the C1 recorder / coordinator / inventory /
witness files and the parent evidence directory are present at HEAD
(`ACT-CLINEMM-OPD-01-C8-C1-TERMINAL-OCCURRENCE-CAPTURE-01`, 13 files,
`terminal_occurrence_admission` stage preserved). No C1 semantics lost.

Producer / ingress seams confirmed at entry:

Stage | Anchor
Runtime-derived terminal | `sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts` `translateRunFinished` — emits legacy `done` carrying its own `runId` when present and `statusToLegacyFinishReason(status)`; NO producer tag.
Direct host abort terminal | `sdk/packages/core/src/runtime/host/local-runtime-host.ts` `completeAbortedInteractiveTurn` — emits legacy `done` reason `aborted`, text `""`, iterations 0, NO `runId`.
Common host delivery | `sdk/packages/core/src/runtime/host/local/agent-event-bridge.ts` `dispatchAgentEvent` -> `handleAgentEvent` -> `CoreSessionEvent` `agent_event`.
C8 ingress | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` `observeTerminalOccurrenceAdmission` (called from the `done` branch of `handleSessionEvent`).
Existing bounded recorder/export | `apps/vscode/src/shared/completion-incident-flight-recorder.ts` (`recordCompletionIncident`, DEFAULT_OFF, bounded capsule ring + loss accounting); `apps/vscode/src/sdk/incident-evidence-inventory.ts`.

## W1 — BOUNDED OBSERVATION CORRECTION (IMPLEMENTED)

NEW pure, failure-isolated projection module:
`apps/vscode/src/sdk/terminal-occurrence-attribution.ts`

Extended the EXISTING C1 CIFR record (`terminal_occurrence_admission`, same
stage, same authority, same DEFAULT_OFF gate, same caps) with FINITE
observation-only detail fields:

- `terminalEventKind` — `done` | `UNKNOWN` (the ACTUAL terminal event kind at ingress).
- `terminalReasonClass` — `completed` | `max_iterations` | `aborted` | `mistake_limit` | `error` | `UNKNOWN` | `REASON_REDACTED` (the ACTUAL legacy `done.reason`, bounded; free-form content REDACTED, never recorded raw).
- `terminalProducerOrigin` — `RUNTIME_TERMINAL_RECORD` | `UNKNOWN`.
- `terminalProducerIngressLinkage` — `BOUND_EXACT_OCCURRENCE` | `UNBOUND`.
- `runtimeTerminalStatusClass` / `runtimeStopReasonClass` / `runtimeStagnationOutcomeClass` — present ONLY when bound; the RUNTIME controlled-stop cause, kept strictly DISTINCT from the legacy terminal reason.

Correlation source: the EXISTING SDK retained abnormal-terminal snapshot read
through the EXISTING exact-occurrence join `getRetainedAppliedStopEvidence` ->
`uniqueSnapshotForOccurrence`, which admits a retained record ONLY when exactly
ONE snapshot carries that `sessionId` AND that `runId` as its own identity;
zero matches and ambiguous matches both fail closed. No new correlation system,
no new identity, no timestamp / recency / owner / session-association inference.

MISSING IDENTITY: a terminal with NO `runId` (the direct host abort settlement
shape) yields explicit `terminalProducerIngressLinkage=UNBOUND` and
`terminalProducerOrigin=UNKNOWN`; the occurrence is NEVER backfilled and no
runtime class is recorded.

## W2 — EXECUTED WITNESSES

`vitest run --config vitest.config.ts` on
`src/sdk/__tests__/opd-01-c8-c1-c1-terminal-producer-attribution.capture.test.ts`
(5 new tests) + `src/sdk/__tests__/opd-01-c8-c1-terminal-occurrence-admission.capture.test.ts`
(8 C1 tests) -> 13 passed / 13, `WITNESS_EXIT=0` (`witness-p1-1-4.txt`).

- P1-1 REAL_PRODUCTION_SEAM — real `RuntimeEventAdapter` terminal + real C8 ingress with a retained runtime terminal record for the exact occurrence: `terminalEventKind=done`, `terminalReasonClass=aborted`, `terminalProducerOrigin=RUNTIME_TERMINAL_RECORD`, `terminalProducerIngressLinkage=BOUND_EXACT_OCCURRENCE`, `runtimeStopReasonClass=execution_stagnation_recovery_exhausted`, `runtimeStagnationOutcomeClass=applied`; emitted `runId` preserved. Negative: a record for a DIFFERENT occurrence yields UNKNOWN/UNBOUND.
- P1-2 SYNTHETIC_REAL — inert in-memory `done` with the direct-host-abort shape (reason aborted, no runId): outcome `rejected`, `incomingTerminalOccurrence` ABSENT, origin UNKNOWN, linkage UNBOUND. **The host-internal producer `completeAbortedInteractiveTurn` was NOT invoked** (private to `LocalRuntimeHost`; no safe invocation in this bounded run).
- P1-3 conservation — capture OFF vs ON on identical inputs: phase, writer, phase-write count, publication count and refusal count identical; OFF produces 0 records; ON produces exactly the 3 admission records with identical verdicts (1 admitted / 2 rejected); a foreign terminal is still rejected although a runtime record exists for it.
- P1-4 export/privacy — incumbent capsule cap (8) honoured, no raw sentinel/usage/text in any record, free-form reason classified `REASON_REDACTED`.

Incumbent C3-C8 controls re-run under their own route
`vitest.config.opd01c3c8.ts` -> 30 passed / 30 (`regression-c8-controls.txt`).
NOTE: running that file under the BASE `vitest.config.ts` fails 10/10 with a
pre-existing harness error (`VscodeSessionHost.create` undefined `ClineCore`)
because the base config excludes it by design; the dedicated route is green.

SOURCE GATES:
- `apps/vscode` `tsc --noEmit` -> EXIT=0, 0 errors (`typecheck.txt`).
- `bun factory/scripts/check-repository-hygiene.ts` -> PASS, HYGIENE_EXIT=0 (`hygiene.txt`).
- biome lint on the three touched source files -> clean.
- The separate host `typecheck-oracle` / ledger authorization blocker is
  UNCHANGED and was not reattempted; these are manual checks, not host verification.

## W3 — DOGFOOD HANDOFF

- Qualified subject: this commit (see SUBJECT/FINAL below).
- Enable: the existing dogfood diagnostic profile arms CIFR —
  `setCompletionIncidentFlightRecorderEnabled(true)` via the incumbent dogfood
  feature registry (`apps/vscode/src/sdk/dogfood-feature-profile.ts`); NO new knob.
- Disable: the same incumbent flag off (public default) -> zero records, zero state change.
- Inspect at the next natural occurrence: `getCompletionIncidentRecords()` (and
  the incident export / `incident-evidence-inventory`) filtered to
  `stage === "terminal_occurrence_admission"`, fields
  `detail.terminalEventKind`, `detail.terminalReasonClass`,
  `detail.terminalProducerOrigin`, `detail.terminalProducerIngressLinkage`,
  `detail.incomingTerminalOccurrence`, `detail.acceptedOwnerOccurrence`,
  `detail.runtimeStopReasonClass`.
- Temporary-removal trigger: when a naturally captured terminal supplies causal
  evidence, or when later evidence supersedes these fields.

## REMAINING GAP (D2)

The ACTUAL EMITTER of a legacy `done` is still not attributable from existing
local observation infrastructure: no producer-side emission record exists for
either producer, and the direct-host-abort path emits NO run identity at all,
so no trustworthy producer<->ingress join exists for it (recorded as explicit
UNBOUND/UNKNOWN, never correlated). This correction is INSUFFICIENT to answer
"which producer emitted this terminal" for an occurrence-absent terminal.
Safe reopen condition: a future natural occurrence, or an operator-authorized
bounded producer-side emission observation (a new SDK-side observation channel
with its own arming) — outside this ACT's scope.

NO_PRODUCTION_REPAIR / NO_AUTHORITY_EXPANSION / NO_NEW_WIRE_FIELDS / NO_PROVIDER /
NO_REAL_TOOL_STIMULUS / NO_LIVE_MUTATION / NO_PUSH_RELEASE_VSIX.
