# ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01 (SRA-01) — RESULTS

**Alias:** SRA-01
**Terminal disposition:** `RECOVERY_TELEMETRY_SOURCE_REPAIRED`

---

## 1. THE ANSWER

**Is the execution-stagnation recovery allowance consumed by interventions that
never reach the model?** — **YES**, confirmed at the production seam.

**Does such consumption causally produce premature terminal stops?** — **NO.**
The defect does not reproduce. The recovery allowance is charged identically
whether the intervention reached the model or not, and the terminal decision is
therefore identical in both arms. There is no earlier stop to call premature.

**Where is the actual defect?** — In the **TELEMETRY VOCABULARY**, not in the
runtime accounting. The runtime's behaviour is correct and was left unchanged.

---

## 2. WHAT WAS DELIVERED

| Artifact | Role |
| --- | --- |
| `sdk/packages/agents/src/agent-runtime.stagnation-recovery-accounting.sra01.test.ts` | the W1/W2 discriminator and RED ablation (7 witnesses) |
| `sdk/packages/shared/src/agents/execution-stagnation-decision-history.ts` | the extended recovery-outcome vocabulary |
| `sdk/packages/agents/src/agent-runtime.ts` | the refined token emission at the request-assembly boundary |
| `apps/vscode/src/sdk/incident-evidence-mbt-facts.ts` | the export projection's closed vocabulary |
| `docs/acts/ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01/W2-RED.md` | the RED and necessity record |
| `docs/acts/ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01/W4-EVIDENCE.md` | the evidence-survivability record |
| `docs/acts/ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01/RESULTS.md` | this document |

---

## 3. THE PRODUCTION SEMANTICS OF `prepared_not_injected`

Established at the seam, as the ACT required ("Do not assume the injection
record proves nondelivery. Establish its actual semantics at the production
seam.").

`observeExecutionStagnationInjection` (`agent-runtime.ts` L10417–L10467)
inspects the **assembled provider-bound request** for a message whose
`metadata.runtimeAuthority === "execution_stagnation_recovery"`.

**`prepared_not_injected` means:** the allowance **was** charged; the
runtime-owned corrective instruction **was** prepared **and** inserted into the
runtime's canonical transcript (`addUserReminderMessage` →
`this.state.messages.push`); but the assembled provider-bound request did
**not** carry it.

**It does NOT mean** the message was never inserted into the runtime transcript.
The record is a statement about the **provider-bound request** and is
deliberately silent about the runtime transcript.

---

## 4. THE BOUNDED CORRECTION (W3)

Because the runtime accounting is correct, the correction is confined to the
telemetry source. **No accounting transition was changed**, no threshold was
raised, and no run ceiling was reset.

### 4.1 The vocabulary

`ExecutionStagnationRecoveryInjectionOutcome` gains the states the runtime
actually observes but could not previously express:

| Token | Meaning |
| --- | --- |
| `injected` | the instruction carried the assembled request |
| `prepared_not_injected` | **retained** for backward compatibility: prepared, and the assembled request did not carry it (cause not distinguished) |
| `prepared_transcript_not_delivered` | **new**: prepared and inserted into the runtime's canonical transcript, but the assembled provider-bound request did not carry it — **the runtime's part was done** |
| `superseded` | **new**: a later attempt replaced this one before the request was assembled |
| `unknown` | **new**: the attempt was never observed at the assembly boundary, so its outcome is genuinely unknown |

### 4.2 The emission

`observeExecutionStagnationInjection` now emits
`prepared_transcript_not_delivered` for the negative case.

### 4.3 The export projection

`apps/vscode/src/sdk/incident-evidence-mbt-facts.ts`'s closed vocabulary
`MBT_DECISION_HISTORY_INJECTION_OUTCOMES` accepts all five tokens. This is
load-bearing: a closed vocabulary that dropped a token the runtime emits would
silently discard the very fact the repair exists to record — and the loss would
be indistinguishable from "never happened".

---

## 5. WHAT WAS PRESERVED (W3)

| Requirement | How it is preserved | Evidence |
| --- | --- | --- |
| Operator stop authority | no stop path was touched; only an observational record's token changed | incumbent stop suites pass |
| Genuine stagnation termination | the charge transition at L4441–L4446 is untouched, so the run ceiling and episode allowance behave exactly as before | incident-shape witness still terminates with `execution_stagnation_recovery_exhausted`; the RED ablation shows the terminal decision is unchanged |
| Bounded recovery | no threshold, allowance or ceiling was altered | effective policy is still reported as threshold 5 / episode 2 / run ceiling 4 |
| Retry idempotency | the attempt reference and the charge identity are untouched; a repeated observation still joins to the same charge | W1 Boundary 1 |
| TWL execution authority | no ledger or scheduling surface was touched | no TWL file modified |
| ESPC-01-C1 observation conservation | the observation identities and the fold are untouched | `execution-stagnation.progress-conservation-espc01-c01.test.ts` and the ESFP suites pass |

---

## 6. THE EXECUTED EVIDENCE

```
$ bun x vitest run src/agent-runtime.stagnation-recovery-accounting.sra01.test.ts
 ✓ src/agent-runtime.stagnation-recovery-accounting.sra01.test.ts (7 tests) 38ms
 Test Files  1 passed (1)
      Tests  7 passed (7)

$ bun x vitest run <the six incumbent decision-evidence suites>
 ✓ src/agent-runtime.execution-stagnation-decision-composition.dec01.c1.test.ts (1 test)
 ✓ src/agent-runtime.execution-stagnation-decision-evidence.esfp02.test.ts (2 tests)
 ✓ src/agent-runtime.execution-stagnation-decision-history.dec01.red01.test.ts (2 tests)
 ✓ src/agent-runtime.execution-stagnation-decision-evidence.dec01.green01.test.ts (5 tests)
 ✓ src/agent-runtime.execution-stagnation-decision-reconstruction.dec01.green04.test.ts (2 tests)
 ✓ src/agent-runtime.execution-stagnation-decision-retention.dec01.green02.test.ts (6 tests)
 Test Files  6 passed (6)
      Tests  18 passed (18)
```

The incumbent consumers pass UNCHANGED — the correction is additive to the
vocabulary and does not alter the accounting any of them observe.

---

## 7. WHY THE RUNTIME WAS NOT CHANGED

The ACT says: *"Do not repair correct runtime behaviour to satisfy incorrect
telemetry."*

The W2 RED ablation is a **null** discriminator: the undelivered arm and the
delivered arm produce identical accounting and an identical terminal stop.
There is no premature stop to prevent, so changing the charge transition would
have been a repair of correct behaviour in pursuit of a claim the evidence does
not support — and it would have weakened the containment envelope for no
demonstrated benefit.

What the evidence DOES support is that the incident's consumer could not read
the outcome it needed: `prepared_not_injected` cannot distinguish "the runtime
prepared it and the request-shaping seam dropped it" from "the runtime never
prepared it", and it cannot express supersession or an unknown outcome. That is
a telemetry defect, and it is repaired as one.

---

## 8. EVIDENCE LIMITATIONS

* The model transport and the tool handler are synthetic; the tool inputs are
  classification inputs only and are never executed as commands. The
  "successfully delivered" leg is established as the runtime's own record of
  request inclusion — the boundary the runtime itself owns — which is the same
  evidence class the incumbent DEC-01 GREEN suite uses.
* The incident archive's `evidence-execution-stagnation-decision.jsonl` is
  **empty** (0 bytes), so the incident's own decision history could not be
  replayed. The incident shape was reproduced from the archive's terminal facts
  (`run_abort_requested` seq 717 / `run_terminated` seq 718, iteration 82,
  run 4/4, episode 0/2, streak 5, threshold 5).
* The incident's particular `prepared_not_injected` cause could not be
  attributed: the archive carries no per-request message provenance. The W2
  ARM A establishes the **mechanism**, not the incident's specific cause. The
  correction therefore makes the outcome **expressible**; it does not assert
  what caused the incident's two dropped instructions.
* The `superseded` and `unknown` tokens are vocabulary available to the
  runtime's observation; the incumbent runtime does not currently emit them,
  because no production path was found that abandons a pending injection
  between the charge and the request assembly. They are available to a
  consumer and to any future path that does.
