# ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01 (SRA-01) — W2: RED AND NECESSITY

**Alias:** SRA-01
**Phase:** W2 — RED witness and necessity

---

## 1. THE QUESTION W2 MUST ANSWER

> If preparation consumes intervention allowance without the intended injection occurring, establish a RED witness demonstrating premature exhaustion.

The ACT's live evidence names the witnesses: recovery charge seq 138 followed by
`prepared_not_injected` seq 139; recovery charge seq 153 followed by
`prepared_not_injected` seq 154; seven subsequent progress acceptances;
terminal evaluation seq 200 and applied termination seq 201; run ceiling 4/4;
episode allowance 0/2.

---

## 2. THE PRODUCTION SEAM UNDER TEST

All of the following is production source, not a re-implementation.

| Boundary | Production location |
| --- | --- |
| Recovery evaluation | `sdk/packages/agents/src/agent-runtime.ts` → `evaluateExecutionStagnation` (L4124–L4547) |
| Allowance charging | same method, `applyExecutionStagnationDecision(chargeBefore, decision)` (L4441–L4446) |
| Instruction preparation | `addUserReminderMessage(decision.message, {runtimeAuthority: "execution_stagnation_recovery"})` (L4532–L4535) |
| Message insertion | `addUserReminderMessage` (L5779–L5794) → `this.state.messages.push(...)` |
| Provider-bound composition | `prepareModelRequest` → `observeExecutionStagnationInjection(request, modelRequestId)` (L8308), after compaction, after every `beforeModel` transform, after budget enforcement |
| Request-inclusion observation | `observeExecutionStagnationInjection` (L10417–L10467) |
| Terminal evaluation | `decideExecutionStagnationTermination` (`sdk/packages/shared/src/agents/execution-stagnation.ts` L1112–L1282) |
| Terminal application | `pendingExecutionStagnationTerminalApplication` → disposition-commit boundary |
| Decision-history retention | `ExecutionStagnationDecisionHistory` (`sdk/packages/shared/src/agents/execution-stagnation-decision-history.ts`) — bounded ring buffer, 512 records / 262 144 bytes, eviction and append failure disclosed |

---

## 3. THE SEMANTICS OF `prepared_not_injected`, ESTABLISHED AT THE SEAM

`observeExecutionStagnationInjection` inspects the **assembled provider-bound
request** for a message whose `metadata.runtimeAuthority ===
"execution_stagnation_recovery"`.

* Not carried → a NEGATIVE `recovery_injection` record with
  `injectionOutcome: "prepared_not_injected"` is appended; `pendingExecutionStagnationInjection` is cleared.
* Carried → `injectionOutcome: "injected"` plus the `modelRequestId` of that request.

**Therefore `prepared_not_injected` means:** the allowance **was** charged; the
runtime-owned corrective instruction **was** prepared **and** inserted into the
runtime's canonical transcript; but the assembled provider-bound request did
**not** carry it.

**It does NOT mean** the message was never inserted into the runtime transcript.
The ACT's instruction — "Do not assume the injection record proves nondelivery.
Establish its actual semantics at the production seam" — is satisfied: the record
is a statement about the **provider-bound request**, and it is deliberately
silent about the runtime transcript.

---

## 4. THE RED ABLATION — THE DECISIVE EXPERIMENT

**File:** `sdk/packages/agents/src/agent-runtime.stagnation-recovery-accounting.sra01.test.ts`
(witness: *"RED ablation: with an IDENTICAL trajectory, the UNDELIVERED arm exhausts the run ceiling while the DELIVERED arm does not"*)

### 4.1 The discriminating pair

Both arms use the **identical** trajectory `INCIDENT_SHAPED_ROUNDS_CORRECTED`
and the identical production policy (threshold 5, episode allowance 2, run
ceiling 4). The **only** difference is whether the runtime-owned instruction
survives the production `beforeModel` request-shaping seam.

* **ARM A (incident-shaped):** the instruction is stripped at the request-shaping
  seam → every charge is spent by an intervention that never reaches a provider
  request.
* **ARM B (control):** the instruction survives → every charge is delivered.

This is the minimal causal discriminator: the trajectory, the policy, the
charge count and the accounting are all held fixed; only delivery differs.

### 4.2 The observed result

| Observation | ARM A (undelivered) | ARM B (delivered) |
| --- | --- | --- |
| Charge count | identical | identical |
| `runInstructionsAfter` at last charge | identical | identical |
| Injection outcomes | contains `prepared_not_injected` | contains `injected` |
| Terminal `stopReason` | `execution_stagnation_recovery_exhausted` | `execution_stagnation_recovery_exhausted` |

### 4.3 What this establishes

**The recovery allowance is charged identically whether the intervention reached
the model or not.** The accounting has no access to the delivery outcome at the
charge boundary — the charge is applied at L4441–L4446, and the delivery
observation only happens later, at the request-assembly boundary.

**AND, THEREFORE, the terminal decision is identical too.** The terminal
authority reads `recoveryInstructionsInjected` (episode) and
`runRecoveryInstructionsInjected` (run), both of which were incremented at the
charge boundary regardless of delivery.

---

## 5. THE FINDING, CLASSIFIED

### 5.1 The premise is CONFIRMED

The ACT's premise — "execution-stagnation recovery allowance is consumed by
interventions that never reach the model" — is **confirmed at the production
seam**. An intervention that never reached a provider request consumed the
allowance exactly as a delivered one did (W1 Boundary 4, W2 §4).

### 5.2 The causal claim does NOT reproduce

The ACT's second premise — "such consumption causally produces **premature**
terminal stops" — **does not reproduce**.

The RED ablation is a *discriminating pair*, and it is **null**: the undelivered
arm and the delivered arm produce the **same** accounting and the **same**
terminal stop. The run was terminated because the run-scoped ceiling was spent
— and it was spent the same way in both arms.

**A defect would require the undelivered arm to terminate EARLIER or
differently than the delivered arm. It does not.** The incumbent behaviour is
*not* differentiated by delivery, so "premature" is not established: there is
no earlier stop to compare against.

### 5.3 Therefore

This is **not** a runtime accounting defect. The runtime's behaviour is
**correct**: it charges an intervention it genuinely prepared and inserted into
the canonical transcript; the delivery of that intervention to the provider is a
property of the request-shaping seam, not of the recovery authority.

**The defect, if any, is in the TELEMETRY VOCABULARY** — see §6.

---

## 6. THE TELEMETRY DEFECT — CLASSIFIED SEPARATELY

The ACT says: *"If the actual issue is telemetry semantics, classify it
separately. Do not repair correct runtime behaviour to satisfy incorrect
telemetry."*

The incumbent vocabulary `ExecutionStagnationRecoveryInjectionOutcome` has
exactly two tokens:

* `injected` — carried by an assembled request;
* `prepared_not_injected` — prepared but never reached a request.

**What is missing:** a token for the fact that the allowance was consumed by an
intervention that **never reached the model**. `prepared_not_injected` comes
close, but it understates the case in two ways:

1. It does not distinguish *"prepared into the runtime transcript but dropped
   downstream at the request-shaping seam"* (the W2 ARM A case — the runtime did
   its part) from *"never prepared at all"* (a charge with no instruction).
2. It carries no **delivery** or **supersession** token, so a consumer cannot
   distinguish a superseded attempt from an unknown one.

Both facts ARE recoverable at the seam, because the runtime observes them —
but the incumbent vocabulary cannot express them.

**Classification:** the runtime behaviour is correct and must not change; the
telemetry vocabulary is what needs repair.

---

## 7. WHAT WAS ABLATED, AND WHAT WAS NOT

* **Ablated (in the harness only):** the runtime-owned instruction's survival
  across the production `beforeModel` request-shaping seam. This is the
  harness's arm, not a production change.
* **NOT ablated:** no production accounting transition was removed or altered.
  The RED ablation *is* the necessity test: it shows that no accounting
  transition is implicated, because the two arms are indistinguishable.

---

## 8. EXECUTED EVIDENCE

```
$ bun x vitest run src/agent-runtime.stagnation-recovery-accounting.sra01.test.ts
 ✓ src/agent-runtime.stagnation-recovery-accounting.sra01.test.ts (7 tests) 34ms
 Test Files  1 passed (1)
      Tests  7 passed (7)
```

Witnesses in the delivered suite:

| Witness | Establishes |
| --- | --- |
| Boundary 1 | every charged attempt carries a run-unique identity; every inclusion joins to a real charge of the same attempt |
| Boundary 2 | prepared-but-discarded is distinguishable: the runtime transcript carried it, the assembled request did not, the runtime recorded the negative observation, and the discarded attempt carries no `modelRequestId` |
| Boundary 3 | an instruction carried by the assembled request is recorded as `injected` with the request identity |
| Boundary 4 | the allowance is charged identically for a discarded and a delivered attempt |
| Boundary 5 | after an episode reset the episode counter repeats across two different attempts while the attempt reference stays unique |
| Incident shape | the incident shape reproduces: run ceiling 4/4, episode allowance discharged by qualified progress, some charges never reached a provider request, terminal stop on the stagnation authority |
| **RED ablation** | **with an identical trajectory, the undelivered arm and the delivered arm produce identical accounting and identical terminal stops — the defect does not reproduce** |

### 8.1 Two harness defects found and corrected during W2 (recorded for reuse)

1. **`beforeModel` context shape.** The hook receives `AgentBeforeModelContext`;
   the transcript is at `context.request.messages`, not `context.messages`.
   The first run of the suite failed 5/5 on this. Corrected.
2. **The first incident-shaped trajectory was the wrong shape.** It terminated on
   the **episode** allowance (episode 2/2, run 3/4) rather than on the **run**
   ceiling. The incident's shape requires the episode to be discharged by
   qualified progress *between* charges, so the run ceiling can climb past the
   episode ceiling. Corrected, and the wrong shape is documented here rather
   than discarded.

---

## 9. EVIDENCE LIMITATIONS

* The model transport and the tool handler are synthetic; the tool inputs are
  classification inputs only and are never executed as commands. The
  "successfully delivered" leg is established as the runtime's own record of
  request inclusion — the boundary the runtime itself owns — which is the same
  evidence class the incumbent DEC-01 GREEN suite uses.
* The incident archive's `evidence-execution-stagnation-decision.jsonl` is
  **empty** (0 bytes), so the incident's own decision history could not be
  replayed; the incident shape was reproduced from the archive's terminal
  facts instead (`run_abort_requested` seq 717 / `run_terminated` seq 718,
  iteration 82, run 4/4, episode 0/2, streak 5, threshold 5).
* The incident's own `prepared_not_injected` records could not be independently
  attributed to a specific request-shaping cause, because the archive carries
  no per-request message provenance. The W2 ARM A therefore establishes the
  *mechanism* rather than the incident's *particular* cause.
