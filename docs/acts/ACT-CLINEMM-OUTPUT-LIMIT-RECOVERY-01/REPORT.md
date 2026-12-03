# ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 — OUTPUT LIMIT RECOVERY

**Disposition: `OUTPUT_LIMIT_RECOVERY_LIVE_QUALIFIED`.**

## 1. What the defect was

The runtime ALREADY recovered automatically from a model output-token
cut-off (`recoverFromIncompleteMaxTokensTurn`, `agent-runtime.ts`). The defect was
that the recovery CONTEXT it injected carried NO provenance: it was a `user`-role
message with only `userRunSpan: 0`, exactly like an operator's turn.

Consequences, both reproduced:

| Consequence | Production authority |
|---|---|
| The runtime's own advisory was read as USER authority | `isRuntimeSyntheticMessage()` (agent-runtime.ts) returned false, so the R2 user-constraint collection consumed the runtime's advisory as a user constraint |
| The recovery context was projected as an operator-authored user bubble | `isSyntheticSdkUserMessage()` (apps/vscode/src/sdk/sdk-user-message-mapping.ts) returned false |

The recovery was also INVISIBLE to the accounting authorities: the ordinary
output-limit recovery path emitted NO telemetry at all — only the
compaction-based recovery reported `task.max_tokens_recovery`.

## 2. The repair

| File | Change |
|---|---|
| `sdk/packages/agents/src/agent-runtime.ts` | The recovery nudge carries the runtime's own provenance (`displayRole: "system"`, `runtimeAuthority: "max_tokens_recovery"`, `kind: "recovery_notice"`). The recovery attempt's ADMISSION and OUTCOME are reported to the existing telemetry authority. The consecutive recovery counter is reset by an authoritative progress event independently of the stagnation policy. The recovery instruction continues from the committed state and forbids repeating completed actions. |
| `sdk/packages/shared/src/services/telemetry.ts` | `TASK_MAX_TOKENS_RECOVERY_NUDGE_EVENT` and the optional recovery accounting fields (`recoveryAttempt`, `recoveryLimit`, `recoveryAdmission`, `recoveryOutcome`, `terminationReason`, usage/cost) on the EXISTING capture contract. |
| `apps/vscode/src/sdk/message-translator.ts` | A recoverable exhaustion is projected as a NON-TERMINAL status row: `Output limit reached · Retrying 1/3`; a successful continuation as `Recovered · Continuing task`. The runtime's internal prose never reaches the transcript. A terminal error stays the only terminal presentation. |

## 3. Upstream identity

`cline/cline` at `upstream/main` = `a6507a62a`. Upstream's
`recoverFromIncompleteMaxTokensTurn` carries the SAME provenance defect (its
nudge is injected with no metadata), and its allowance resets on the PRESENCE of
a tool call — which is the defect the frozen session exposed (17 conciseness
reminders against a nominal allowance of 3). The local repair keeps the local
run-scoped consumable allowance and adds the authoritative-progress reset.

## 4. Witnesses

| File | Result |
|---|---|
| `sdk/packages/agents/src/agent-runtime.output-limit-recovery-red.witness01.test.ts` | 9/9 (R1–R9). The RED defect (R2) is now GREEN. |
| `sdk/packages/agents/src/agent-runtime.output-limit-recovery-green.witness01.test.ts` | 6/6 (G1–G5). |
| `sdk/packages/agents/src/agent-runtime.output-limit-recovery-accounting.witness01.test.ts` | 4/4 (A1–A4). |
| `apps/vscode/src/sdk/message-translator.output-limit-recovery.projection.test.ts` | 7/7 (P1–P5). |
| The existing recovery suites (`output-exhaustion-recovery-lifecycle01`, `-witness01`, `-allowance-forensics01`, `final-bounded-correction01`) | 73/73. |

## 5. Live qualification (bounded, real provider)

`apps/vscode/src/dev/preflight/live-output-limit-recovery-probe.ts` drives the REAL
`AgentRuntime` over the REAL gateway against the REAL MiniMax API with a
DELIBERATELY REDUCED, REQUEST-LOCAL output allowance (`maxTokens: 40`). No
persisted model configuration is read, written or changed, so there is nothing to
restore.

Evidence: `evidence/live-output-limit-recovery.json`.

```text
providerAttempts : 4      (1 initial + 3 automatic recoveries)
recovery notices : attempt 1/3, attempt 2/3, attempt 3/3
recovery reports : recoveryAttempt 1|2|3, recoveryLimit 3,
                   recoveryAdmission "admitted", terminationReason "max-tokens",
                   conserved usage 222/16, 565/17, 984/18
terminal state   : failed — "Model reached the maximum output token limit
                   before completing the turn"
usage            : 1479 input / 19 output
```

The real provider really terminated the turn at the reduced limit; the runtime
recovered THREE times with NO operator intervention; the run then terminated
TRUTHFULLY when the bounded allowance was spent. No false completion verdict.

## 6. Dogfood artifact

Bound in the qualification checkpoint: source HEAD, extension version, path,
byte size and SHA-256 of `apps/vscode/dist/extension.js`. The bundle was probed
for the repair (`max_tokens_recovery_nudge`, `Output limit reached · Retrying`,
`Recovered · Continuing task`) and carries it.

## 7. Regression baseline

Every affected package was compared against a stashed baseline of the same
suites. The agents package (39 pre-existing failures), the core package (48
pre-existing type errors), the observation-capacity suites (5 pre-existing
failures) and the TWL accounting suites (8 pre-existing failures) are UNCHANGED
by this repair; `shared` and `apps/vscode` typecheck clean.
