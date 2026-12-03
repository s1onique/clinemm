# ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01-CORRECTION-01 — RECOVERY LIFECYCLE ACCOUNTING AND THE TWL ALLOCATION BOUNDARY

**Disposition: `OUTPUT_LIMIT_RECOVERY_CLOSED_WITH_QUALIFIED_SCOPE`.**

This is a CORRECTION of ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01. It preserves
that ACT's accepted provenance repair, the existing retry mechanism, the
run-scoped allowance, the escalation policy and the UI projection. It changes
exactly one thing in the production runtime — the recovery lifecycle
ACCOUNTING — and it QUALIFIES one boundary the predecessor did not exercise.

## 1. What remained open

The predecessor's live evidence (`evidence/live-output-limit-recovery.json`)
recorded **three admissions and zero explicit settlements**:

```text
recovery reports : recoveryAttempt 1|2|3, recoveryAdmission "admitted",
                   terminationReason "max-tokens"   (no settlement reports)
```

Every admitted recovery attempt was reported when it was ADMITTED, but only an
attempt that produced AUTHORITATIVE PROGRESS was ever reported as settled. An
attempt that was admitted and then ended without progress — because the
recovery round was itself exhausted, because the run was cancelled, or because
the run ended — was never settled. The admission therefore had no
counterpart, and the accounting authority could not close the pair.

The predecessor also never exercised the output-limit recovery AT a genuine
TWL allocation boundary.

## 2. W0 — the repair: one causally correlated settlement per admitted attempt

`sdk/packages/agents/src/agent-runtime.ts` gains ONE new private seam:

```ts
private settleOutstandingMaxTokensRecoveryAttempt(
    outcome: "recovered" | "exhausted" | "cancelled",
): boolean
```

It clears the outstanding attempt identity FIRST and then emits exactly ONE
settlement report on the EXISTING `task.max_tokens_recovery_nudge` lifecycle
event, with the EXISTING property vocabulary: the same `recoveryAttempt`
ordinal as the admission, `recoveryAdmission: "admitted"`,
`recoveryOutcome` in `{recovered, exhausted, cancelled}`,
`terminationReason: "max-tokens"`, and the conserved cumulative
`inputTokens` / `outputTokens` / `totalCost`.

**No new telemetry store and no new retry framework.** The seam reuses the
existing capture contract and the existing outcome vocabulary.

Its call sites:

| Site | Settlement |
|---|---|
| The authoritative-progress boundary | `recovered` |
| Immediately BEFORE a new ordinary attempt is admitted | `exhausted` (the previous attempt is closed, never silently OVERWRITTEN) |
| The cancellation refusal branch | `cancelled` |
| The defensive-ceiling refusal branch | `exhausted` |
| `finishRun` (the run ends with an attempt outstanding) | `exhausted` |
| The run-level catch | `cancelled` when aborted, `exhausted` otherwise |

**LOCAL RECOVERY ELIGIBILITY vs ACTUAL ADMISSION.** A refusal report never
carries a settlement: it stays `recoveryAdmission: "refused"`, phase
`"refused"`, and names the attempt that was NOT admitted. A settlement report
is only ever emitted for an attempt that WAS admitted, and it carries that
attempt's ordinal. The two are therefore distinguishable by construction, and
the attempt identity is never overwritten without a settlement.

### The executable RED

`sdk/packages/agents/src/agent-runtime.output-limit-recovery-lifecycle.witness02.test.ts`
is the new focused witness (L1–L6). With the production repair reverted
(`git stash push -- sdk/packages/agents/src/agent-runtime.ts`), the RED is
observable and exact:

| Witness | Reverted | Repaired |
|---|---|---|
| L2 — exhaustion of an admitted recovery followed by another recovery | FAIL | pass |
| L3 — exhaustion of the FINAL admitted recovery (the run ends) | FAIL | pass |
| L4 — cancellation while a recovery is outstanding | FAIL | pass |
| L5/L6 — successful recovery after authoritative progress (the control) | pass | pass |

L5/L6 was already green before the repair: it is the control that proves the
repair did not change the successful path. The RED therefore isolates the
defect exactly.

**CUMULATIVE USAGE SEMANTICS AND NONZERO COST.** Conservation is verified
with a nonzero synthetic cost (0.5 + 0.25 + 0.125 per round). The settlement
carries `inputTokens: 150`, `outputTokens: 920`, `totalCost: 0.75` — the
exhausted round AND the recovery round are both accounted, and the run's own
`usage.totalCost` agrees.

## 3. W1 — the actual TWL allocation boundary

`apps/vscode/src/sdk/__tests__/task-work-ledger.output-limit-recovery-boundary.test.ts`
is the new witness. It REUSES the existing TWL integration fixtures and
exercises the REAL production seam: the REAL `AgentRuntime`, the REAL SDK
tool dispatch (the `editor` production engineering tool and the
`task_work_ledger` model tool), the REAL `SidecarTWLSnapshotStore`, the REAL
`TaskWorkLedgerCoordinator` and its compiled Elm kernel, the REAL production
round subscription (`subscribeCanonicalRuntimeEventsToShadow`, whose
`turn-started` feed is the sole chargeable-round seam), the REAL `beforeModel`
request-shaping seam that consumes the committed scheduling effect, and the
REAL TWL completion gate. **A mocked completion gate is not a substitute** and
is not used. The only replaced boundary is model transport (a deterministic
scripted model).

**THE SCENARIO.** Output exhaustion occurs EXACTLY at the ledger's quantum
boundary: the eighth chargeable round is the turn whose response is cut off at
the model's output limit, so the runtime's ordinary recovery continuation IS
the boundary round.

**ACTUAL EXECUTION ROUNDS AND ALLOCATION BOUNDARIES.**

| Fact | Value |
|---|---|
| Provider requests | **14** (2 ledger turns + 6 editor turns + 1 exhausted turn + **1 recovery continuation** + 5 tail turns) |
| Recovery cost in provider requests | **exactly one** additional request |
| Ledger charge sequence for the item | `roundsUsed` 1 → 7 across the owned turns; the boundary entry is the unique `roundsUsed === 7` |
| The boundary round's owner | still `impl` — the recovery continuation was **not** an unauthorized request |
| The turn AFTER the boundary | `roundsUsed: 0`, `activeItemId: null` — the quantum expired and the item was returned to the parent |
| Expiry notice | `quantum for "impl" expired (quantum_expired, 8/8 chargeable rounds)` — the boundary is named, never a reset `0/8` |
| Expiry semantics | `UNFINISHED`, "not completion, not abandonment and not cancellation" |
| Ownerless-round observation | `window: "binding_lifetime"`, `ownerlessRounds <= ownerlessRoundObservations` — distinct identities, never counted twice |
| Double charge | `ledger.quantum.roundsUsed <= ledger.quantum.roundLimit` — the quantum never exceeded its limit |
| Terminal state | `completed`, ledger `terminal` / `completed`, durable sidecar agrees with the runtime disposition and revision |

A second witness covers the cancellation authority at the same boundary: the
run is cancelled at the boundary request, it really aborts
(`status: "aborted"`), the quantum still never exceeds its limit, the
boundary round is charged at most once, and the cancelled run makes no
request beyond the cancelled one.

## 4. W2 — the fresh exact-head artifact

`evidence/live-output-limit-recovery-correction01.json` is the fresh
exact-head artifact. It was produced by the SAME bounded live probe
(`apps/vscode/src/dev/preflight/live-output-limit-recovery-probe.ts`) against
the REAL MiniMax API, over the REAL `@cline/agents` runtime REBUILT from the
repaired source.

```text
source HEAD      : a35ee5da76543441c50e15dc05f0a921d8d7ca42 (clean tree)
                  — the commit that carries the W0 repair and both new
                    witnesses. The artifact itself is committed by the
                    immediately following documentation commit; it names
                    the code commit it observed, not the commit that
                    stores it.
providerAttempts : 4      (1 initial + 3 automatic recoveries)
recovery notices : attempt 1/3, attempt 2/3, attempt 3/3
ADMISSIONS       : 3      (recoveryAttempt 1|2|3, recoveryAdmission "admitted")
SETTLEMENTS      : 3      (recoveryOutcome "exhausted", same ordinals 1|2|3)
terminal state   : failed — "Model reached the maximum output token limit
                   before completing the turn"
usage            : 1479 input / 27 output
```

The predecessor recorded three admissions and ZERO settlements at this very
boundary. The same live scenario on the repaired runtime records three
admissions and three explicit settlements, each correlated to its admission by
ordinal, each carrying the conserved cumulative usage.

**PREDECESSOR EVIDENCE REUSE.** The predecessor's live provider observation
is reused for the parts whose exercised implementation boundary is unchanged:
the real provider really terminated the turn at the reduced allowance, the
runtime recovered three times with no operator intervention, and the run then
terminated truthfully when the bounded allowance was spent. Only the
ACCOUNTING — the settlement reports — is new.

## 5. THE NARROWED QUALIFICATION

The predecessor's disposition was `OUTPUT_LIMIT_RECOVERY_LIVE_QUALIFIED`,
which was accurate for the provenance repair. This ACT's disposition is
`OUTPUT_LIMIT_RECOVERY_CLOSED_WITH_QUALIFIED_SCOPE`, and the scope is
deliberately narrower than a blanket "recovery is qualified". Three
distinct things are now separated, and only the first two are LIVE:

| Claim | Evidence class | Qualified? |
|---|---|---|
| The runtime automatically retries after a REAL provider output-limit cut-off, up to the bounded allowance, and then terminates truthfully | **LIVE** (real MiniMax API, real gateway, real runtime, reduced request-local allowance) | **yes** |
| The bounded allowance is exhausted truthfully: the live run ends `failed` with "Model reached the maximum output token limit before completing the turn", and no false completion verdict is issued | **LIVE** | **yes** |
| Every admitted recovery attempt is settled exactly once, causally correlated with its admission | **SYNTHETIC_REAL production seam** — the live probe confirms 3 admissions → 3 settlements, and the focused witness proves the conservation invariant over the exhausted / finally-exhausted / cancelled / recovered scenarios | **yes, as a seam invariant** — not as a claim that any provider produces a given number of attempts |
| A recovery SUCCEEDS and the task continues | **SYNTHETIC ONLY** — the scripted-model witness establishes that an admitted attempt that produces authoritative progress is settled `recovered` | **NOT live-qualified** |

**The explicit limitation.** The live provider never produced a successful
continuation: with the reduced output allowance it exhausts the allowance and
the run terminates truthfully. Therefore the LIVE evidence covers live
automatic retry and bounded exhaustion, and it does NOT cover a successful
recovery. The successful-continuation path is established only by the
synthetic production-seam witness (L5/L6), where the model is scripted to make
authoritative progress. No live claim is made about it.

**The other explicit limitation.** The W1 TWL boundary witness is a
`SYNTHETIC_REAL / REAL_PRODUCTION_SEAM` qualification: the TWL machinery, the
ledger kernel, the round subscription, the completion gate and the runtime are
all real, but the MODEL is scripted. It establishes what the production
wiring DOES when output exhaustion lands on the quantum boundary; it is not a
statement about any particular provider's behaviour at that boundary.

## 6. Witnesses and regression baseline

| File | Result |
|---|---|
| `sdk/packages/agents/src/agent-runtime.output-limit-recovery-lifecycle.witness02.test.ts` (new) | 4/4 (L2, L3, L4, L5/L6); 3 of them are RED without the repair |
| `sdk/packages/agents/src/agent-runtime.output-limit-recovery-accounting.witness01.test.ts` | 4/4 (A1–A4) — unchanged |
| `sdk/packages/agents/src/agent-runtime.output-limit-recovery-green.witness01.test.ts` | 6/6 (G1–G5) — unchanged |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.output-limit-recovery-boundary.test.ts` (new) | 2/2 (the allocation boundary, the cancellation authority at the boundary) |

The agents package's eight failing suites were compared against a stashed
baseline of the same suites and are IDENTICAL with and without the repair
(**39 failed / 14 passed** either way): they are pre-existing historical
baseline failures, not regressions. The `agents` and `apps/vscode` TypeScript
projects report no diagnostic for the changed or added files, and `biome
check` reports no finding for the two new witness files.

## 7. Terminal disposition

`OUTPUT_LIMIT_RECOVERY_CLOSED_WITH_QUALIFIED_SCOPE`
