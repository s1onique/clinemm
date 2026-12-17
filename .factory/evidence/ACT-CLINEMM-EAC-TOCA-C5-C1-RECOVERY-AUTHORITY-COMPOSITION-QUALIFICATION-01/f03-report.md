# ACT-CLINEMM-EAC-TOCA-C5-C1 — W1 / K12-F03 (FIRST EXECUTABLE RESULT)

ACT_ID=ACT-CLINEMM-EAC-TOCA-C5-C1-RECOVERY-AUTHORITY-COMPOSITION-QUALIFICATION-01
Date: 2026-12-17
Entry HEAD: 8e2254e87113af305187fe99913a07ed0bb8af0b (tree 75af5d5b615950a1006c88cf9aa01a348b522e18)
Scope of THIS result: W1 §3.1 (contract freeze) + §3.2 (F03-A..E). W1 §3.3, W2, W3, W4, W5 remain open.

## Resolved authority (executable, not injected)

| Item | Resolved value | Source |
| --- | --- | --- |
| Terminal consumption policy | DEFAULT Elm (`defaultElmAuthority` → `invokeElmForConsumeDecision`); `consumeTerminalAuthority` NOT passed | background-notify-coordinator.ts:1858/:1893 |
| `legacyConsumeTerminalPolicy` | NOT used anywhere in the witness (test-seam only, doc :8015) | background-notify-coordinator.ts:8045 |
| Observation deferral | `deferCanonicalObservationSettlement: true` = production condition (`options.backgroundNotifyCoordinator !== undefined`) | vscode-runtime-builder.ts:343 |
| Committed handoff | `commitDeferredCanonicalObservations(handoff)` (host wiring `onToolResultCommitted`) | vscode-session-host.ts:1096-1103 |
| Completion authority | REAL Elm kernel via `getElmAuthorityCompletionDecision` + `flushElmAuthorityForSession` | SdkController.ts:4146 |
| Jobs | REAL owned subprocesses (`CommandJobManager`, `maxTerminalJobs: 2`) | — |

Substitutions (none is the authority under test): no model transport; scripted
`enqueueTerminalWake` / `discardQueuedWake` adapters; recording
`enqueueCompletionContinuation` sink; `hasRunningBackgroundJobForOwner: false`
(truthful — measured jobs are terminal); zero-count pending-prompts stub.
Evidence class: REAL_PRODUCTION_SEAM (scripted transport — NOT live).
Watchdogs/timeouts participated only as failure bounds, never as proofs.

## Settlement timing contract observed

1. SNAPSHOT-BACKED canonical observation (Path B/C): `settleCanonicalObservation`
   REGISTERS only when `deferCanonicalObservationSettlement && deferralRoot`
   (command-status-tool.ts:392-395); settlement happens at the authentic
   committed handoff (F03-D/D2/D3).
2. RECEIPT-BACKED observation (manager `unknown_job` → `consumeTerminalReceipt`,
   command-status-tool.ts:892-1010): settles INSIDE the tool execution —
   `consumeTerminalReceipt` calls `resolveObligation` /
   `consumeNonNotifyTerminalObservation` + `settleObligationCredit`
   (background-notify-coordinator.ts:5102/5110/5134, 5235/5242/5258). It does
   NOT register a deferred observation and does NOT participate in the
   committed-handoff boundary (measured: deferred count = 0, F03-A/B/E).
3. UNAVAILABLE (`terminal_fact_unretained`): the answer is the typed
   `observation_unavailable`; the obligation is NOT settled (F03-A/C/E, final
   set exactly [U]).

## Experiment matrix (all executed; 8/8 GREEN)

Command: `cd apps/vscode && bun run test:vitest -- src/sdk/__tests__/terminal-recovery-authority-c5c1.f03.probe.test.ts`
Exit 0, tests 8 passed (8). Receipt: `receipt-c5c1-f03-vitest.log` (+ `.full.log`).

| ID | Schedule | Observed |
| --- | --- | --- |
| F03-A | 128 receipt-backed eligible + U, `allOutstanding` batch, commit WITHHELD | roster 129; pre-commit outstanding == [U]; deferred == 0; completion attempt while withheld: phase writers `session-event-pending-prompt-submitted`, `session-event-bcb-hold-resumable`; completed writes 0; Elm not consulted (BCB hold conjunct names U) |
| F03-B | 128 all-eligible receipt-backed, commit withheld, ACTIVE completion attempt | pre-commit outstanding == []; deferred == 0; real Elm decision `hold` (reason `active_run`); completed writes 0; handoff after withholding settles 0 |
| F03-C | release commit, repeat/reorder callback, foreign observer | commit settles 0 (receipt class never deferred); duplicate 0; foreign invocation 0; foreign observer refused ("allOutstanding refused"); outstanding stays [U] |
| F03-D | snapshot-backed eligible, commit withheld, wrong invocation handoff | obligation survives observation (deferred == 1); wrong invocation settles 0 and the record stays pending; authentic handoff settles 1; duplicate 0 |
| F03-D2 | wrong tool handoff | settles 0; obligation conserved; record released (rejected_tool_mismatch) |
| F03-D3 | wrong job state, then fresh genuine commit | wrong state settles 0; fresh commit settles 1; duplicate 0 |
| F03-E | ONE mixed batch: snapshot-backed eligible + 126 receipt-backed + U | pre-commit outstanding == [snapshot, U]; deferred == 1; commit settles 1 (snapshot only) → post-commit == [U]; duplicate 0; BCB re-evaluation keeps [U] |
| F03-regression | incumbent C5 D07 128+1 population under the DEFAULT authority | final set exactly [U]; duplicate handoffs inert |

## Decision (W1 §3.4)

F03_RECEIPT_BACKED_SETTLEMENT_AUTHORITY = AUTHORIZED_EARLY_SETTLEMENT (receipt-backed
observation settles at observation time inside `consumeTerminalReceipt`; the
observation IS delivered in the returned result; the release is the incumbent
authorized credit release, not a fabricated settlement).
F03_PRECOMMIT_COMPLETION_AUTHORITY = CONSERVED in the tested schedules: the
completion commit is gated by the BCB hold conjunct (U) AND the Elm authority
(hold), so the receipt-backed early release alone never produced a committed
completion. No completion escape was observed; no RED; NO REPAIR AUTHORED.
Residual boundary: the real-Elm `authorize` branch of the completion attempt
was not reached in this harness (decision was `hold: active_run`), so the
"authorize + commit withheld" combination is NOT established — recorded as a
boundary, not as a repair. W1 §3.3 (five-job discharge, bounded D05
representative, mixed D07 under default authority) is NOT EXECUTED here.

## Ledger

k12-f03-settlement-authority — semantic attestation (this result), receipt
`receipt-c5c1-f03-vitest.log`. An attested item is not host-verified.
