# ACT-CLINEMM-OPD-01-C3-C6 — Stale Terminal Ingress Authority Repair

ACT_ID=ACT-CLINEMM-OPD-01-C3-C6-STALE-TERMINAL-INGRESS-AUTHORITY-REPAIR-01
DATE=2026-12-21
PREDECESSOR=ACT-CLINEMM-OPD-01-C3-C5-CONTROLLER-TO-UI-CORRESPONDENCE-AND-CANONICAL-GATE-CLOSURE-01

## Disposition

**D2 — OPD01_C3_C6_AUTHORITY_REPAIR_PARTIAL** (bounded runtime repair executed and
qualified at the demonstrated seam; several D1 predicates named below are NOT yet
discharged — see "Named missing qualifications").

OPD01_OVERALL=D2
CANONICAL_GATE=PENDING
UI_RENDER_RESUME_ACTION_QUALIFICATION=PENDING
DURABILITY=NOT_DELIVERED
INCIDENT_EXPORT=NOT_DELIVERED
LIVE_QUALIFICATION=PENDING_OPERATOR

## Source identity

- ENTRY_HEAD = `342f1db6cdd8c04bd29acad75f9eb67034720827`
- ENTRY_TREE = `7a4622f4289228acf4953c10bbea9d8b6038847b`
- SUBJECT_HEAD/TREE recorded at commit (see `evidence/w5-commit.txt`, written at commit time).

## W1 — RED reproduced and causal boundary located

- Existing C2 RED reproduced on the dedicated fixture
  `apps/vscode/src/sdk/__tests__/opd01c3c5.controller-ui-authority.test.ts`:
  `expected 'streaming' received 'resumable'` (phase corruption of current B by a
  late A terminal in the same session).
- Causal boundary: `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`, the `done`
  + `wasTurnInterrupted()` branch (was L7629–7646). Its only guard rejected when the
  committed phase was ALREADY terminal (`resumable|error|completed`); a `streaming`
  B accepted the stale A occurrence and published `resumable` with A's reason.
- Identity gap: the legacy transport dropped `run-started`; `iteration_start` carried
  no runId; only the terminal `done` carried a runId, so there was NO independent
  "accepted current owner" identity available before the terminal.

## W2 — Bounded accepted-owner authority repair

Files changed (pre/post SHA-256 in `evidence/w2-source-hashes.txt`, diff in
`evidence/w2-source.diff`):

1. `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`
   - New authority state: `acceptedOwnerRunId`, `acceptedOwnerPendingStart`, plus
     helpers `supersedeAcceptedOwner()`, `bindAcceptedOwnerOccurrence()`,
     `isTerminalOccurrenceAuthorized()`, `terminalEventOccurrence()`.
   - Supersede at the `pending_prompt_submitted` -> `streaming` activation write (a
     newer activation supersedes prior ownership even before its runId binds).
   - Bind the accepted owner from the INDEPENDENT `iteration_start.runId` identity at
     `handleSessionEvent` entry.
   - Guard the `wasTurnInterrupted()` (`resumable`) writer and the ordinary
     `awaiting_followup` writer: a terminal is authorized iff (phase not idle) and
     either the bound owner matches the occurrence or the occurrence is missing
     (diagnostic-provenance-unavailable fallback, NOT lifecycle denial). Rejection is
     a NO-OP: no phase, seq, publication or writer change.
2. `sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts`
   - `turn-started` now transports `snapshot.runId` onto the legacy `iteration_start`.
3. `sdk/packages/shared/src/agents/types.ts`
   - `AgentIterationStartEvent.runId?: string` (independent identity publication).

`apps/vscode/src/sdk/__tests__/opd01c3c5.controller-ui-authority.test.ts`
- Preserved C1–C4; added the R2 positive current-owner witness.

No global consumed-run set, no stop-snapshot, no phase-only/reason-label/wall-clock
inference, and the terminal event never proves its own ownership.

## W3 — Executable GREEN and positives

- Dedicated C3-C5 fixture: **8 passed (8)** (C1–C4 + R2) — `evidence/w3-c3c5-fixture.txt`
- C2 now GREEN: phase remains `streaming`, `pauseReason` undefined.
- R2 positive current-owner: `iteration_start.runId == producerB.runId`; stale A
  rejected (phase `streaming`, `pauseReason` undefined, seq unchanged); B's OWN
  terminal commits `resumable` with B's cause `execution_stagnation_exhausted`,
  `sourceOccurrence == producerB.runId`, detail `execution_stagnation_recovery_exhausted`.
- C3-C4 dedicated route: **11 passed (11)** — `evidence/w3-c3c4-fixture.txt`
- Prior OPD host cases (c1/c2/c3/detail projection): **29 passed (29)**.
- Repository hygiene: `PASS` — `evidence/w3-hygiene.txt`
- Extension `check-types`: `EXIT=0` — `evidence/w3-check-types.log`
- SDK `@cline/shared` typecheck: `EXIT=0` — `evidence/w3-shared-tsc.log`

## W4 — Selected artifact freshness

`sdk-artifact-freshness.ts` on `vitest.config.opd01c3c5.ts` with explicit
`@cline/shared,@cline/llms,@cline/agents,@cline/core`:
`outcome=FRESH_AFTER_REBUILD`, `ok=true`, EXIT=0 — `evidence/w4-freshness-receipt.json`.

## Named missing qualifications (why D2, not D1)

- Existing C3-C3 Dafny `verify`/`audit`/M1–M10 rerun not executed in this cycle.
- Versioned successor source-bound correspondence rebind not produced.
- Dedicated narrow causal ablation (revert guard -> reproduce R1 -> restore) not run.
- Full R3–R7 adversarial matrix (legacy no-runId compatibility, duplicate idempotency,
  Q5 deferred-marker supersession by B, manual-cancel/resume cardinality) not yet
  added beyond what C3/C4 already exercise.

## Classification

REAL_PRODUCTION_SEAM + SYNTHETIC_REAL (real SdkController + real AgentRuntime
producer + real RuntimeEventAdapter; scripted model transport only). No LIVE, no paid
provider, no dogfood/VSIX/release/push.
