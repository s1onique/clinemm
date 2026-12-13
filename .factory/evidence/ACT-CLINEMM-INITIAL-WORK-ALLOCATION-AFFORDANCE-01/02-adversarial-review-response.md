# ACT-CLINEMM-INITIAL-WORK-ALLOCATION-AFFORDANCE-01 (IWA-01)
## 02 — Adversarial review response: witness precision

This document responds to the independent adversarial review of the IWA-01
source delta. It records only what was **re-measured by execution** during the
response, and it distinguishes re-measured facts from the earlier documents'
statements. Nothing here changes allocation, admission, ownership, quantum
accounting or completion authority.

**Production source delta in this response: NONE.** The reviewed production
implementation was accepted as-is. Every change below is confined to the
witness and to documentary reconciliation.

---

## 1. Findings addressed by execution

| Finding | Class | Action | Evidence |
|---|---|---|---|
| F01 — the first-request witness asserted the hook accumulator, not the serialized first request | P1 witness precision | **FIXED** in the witness | §2.1 |
| F02 — `unknown` eligibility is not established eligibility | P1 candidate | **DOCUMENTED**, no production change | §3 |
| F03 — the admission discriminator was an unattributed aggregate | P1 witness precision | **FIXED** in the witness | §2.2 |
| F04 — a fixed 60 × 5ms delay was described as committed-state synchronization | NON-BLOCKING | **REMOVED** | §2.3 |
| P2 documentary residue (RED count, carrier phrasing, §8 reference, artifact freshness) | P2 | **RECONCILED** | §3, §4 |

---

## 2. Witness precision (F01, F03, F04)

### 2.1 F01 — the witness now asserts the SERIALIZED first request

The previous witness accumulated the `beforeModel` hook's output into an array
and asserted on `injected.join("\n")`. That is one seam short of its declared
boundary: it observed what the hook *proposed*, not what the runtime
*dispatched*.

The witness now reads the text off `model.requests[0]` — the `AgentModelRequest`
object the runtime actually handed to the model transport — and the accumulator
is additionally restricted to the **first hook invocation**. Guidance that
appeared only on a later request can satisfy neither the semantic
classification nor the verbatim assertions:

```ts
expect(firstRequestText).toContain("[TWL ALLOCATION PREREQUISITE]")
expect(injected.join("\n")).toContain("[TWL ALLOCATION PREREQUISITE]")
const context = firstRequestText
```

Both readings agree, which is the property the earlier witness could not
establish.

### 2.2 F03 — admission and execution are now attributed per tool call

The discriminator previously reported aggregate counters (`policyDenials >= 1`,
`probeImplementationEntries === 1`). The denial count could not say *which*
proposal was refused.

Every admission decision is now recorded against the tool-call identity that
reached the boundary, and every implementation entry records how many
**committed** allocations already existed when the implementation body ran:

```ts
const ownerless = m.admissions.find((d) => d.toolCallId === "iwa01-ownerless-probe")
expect(ownerless?.disposition).toBe("REFUSED")
const owned = m.admissions.find((d) => d.toolCallId === "iwa01-owned-probe")
expect(owned?.disposition).toBe("ADMITTED")

expect(m.probeExecutions).toHaveLength(1)
expect(m.probeExecutions[0]?.committedSelectionsAtExecution).toBe(1)
```

The last assertion is the discriminating one: the single observed execution
happened **strictly after** a committed allocation, so "the implementation ran
exactly once" can no longer be satisfied by an execution on the wrong side of
the allocation boundary.

### 2.3 F04 — the nominal delay is gone

The `for (let poll = 1; poll <= 60; poll += 1) { await sleep(5) }` loop polled
no predicate. Every counter it preceded is incremented synchronously inside a
hook or an implementation body that `run()` already awaited, so the observation
is complete when `run()` resolves. The loop was **removed**, not re-described.

---

## 3. Eligibility semantics and the honest guarantee (F02)

The affordance is emitted when the incumbent `probeTwlEligibleWork` probe
answers `eligible_work_exists` **or** `unknown`. The second case is not an
established eligibility fact, so the guarantee is stated precisely:

| Probe result | Meaning | Affordance |
|---|---|---|
| `eligible_work_exists` | Eligible work established by the incumbent probe | emitted |
| `unknown` | Eligibility NOT established by that probe | emitted |
| `outstanding_but_none_eligible` | No eligible work established | none |
| `all_obligations_settled` | No outstanding work | none |
| `ledger_suspended` | Suspended ledger | none |

So the correct claim is **not** "emitted only where a lawful selection exists".
It is: *emitted wherever the probe cannot rule eligibility out*. The emitted
text is conditional ("inspect first to identify the eligible items, then select
one"), and it never names an item, so the kernel retains final selection
authority and a model that inspects and finds nothing eligible simply does not
select.

**No production repair was made.** Per the review, this becomes a wording
question only if dogfood exposes unnecessary selection attempts.

---

## 4. Documentary reconciliation

### 4.1 The RED counts, re-measured

Document 01 §2.1 recorded the RED as **1 failed / 5 passed**. The final witness
revision, re-executed against the incumbent production source
(`git show HEAD~1:apps/vscode/src/sdk/task-work-ledger/request-instruction.ts`),
measures:

```
x the REAL first-request context carries the allocation affordance
x the OWNERLESS first-request context now carries the prerequisite (the GREEN of the empty-context characterization)
v CHARACTERIZATION - the incumbent ALLOCATED context names select only as a handover
v REFUSES an ownerless work-plane operation, and ADMITS it after a legitimate selection
v the admission authority and its exemption registry are UNCHANGED
v the model-facing correction grants NO authority of its own

Tests  2 failed | 4 passed (6)
```

Both counts are true of **different revisions of the witness**, and this is the
source of the apparent contradiction with the baseline identity comparison:

- at RED time the empty-context characterization asserted that the incumbent
  ownerless context **is empty** — it therefore **passed** on the incumbent, and
  only the affordance witness failed (1 failed / 5 passed);
- the final revision flips that characterization into a GREEN witness that
  asserts the corrected behaviour, so it now **fails** on the incumbent as well
  (2 failed / 4 passed).

That is exactly why the baseline-vs-candidate identity diff contained **two**
IWA-specific entries. Re-measured on the candidate, the same file is **6/6
passed**.

### 4.2 The focused suite, re-measured

```bash
cd apps/vscode && /opt/homebrew/bin/node ../../node_modules/vitest/vitest.mjs run \
  --config vitest.config.ts \
  src/sdk/__tests__/task-work-ledger.initial-allocation-affordance01.iwa01.test.ts \
  src/sdk/__tests__/twl-external-blocker-quiescence.twlq01.test.ts \
  src/sdk/__tests__/task-work-ledger.work-plane-admission01.test.ts \
  src/sdk/__tests__/task-work-ledger.active-objective-delivery.test.ts
```

Result: **4 files passed, 45 tests passed, 0 failed**. The 45/45 figure in
document 01 §2.3 is therefore still accurate after the witness changes: the
witness got stricter, not weaker.

### 4.3 Carrier phrasing

"Only ordinary-round instruction carrier" is a statement about **ordinary
rounds** — the active-objective instruction is the one surface emitted on every
ordinary model request. It is not a claim that the ledger has a single
model-facing surface: the transition-only scheduling notice
(`consumeTaskWorkLedgerSchedulingNotice`, `session-host.ts`) is the second, and
it never reaches an ordinary round that has no committed ownership transition.
Document 00 §3.1 now states this explicitly.

### 4.4 Artifact freshness and the §8 reference

- **Freshness.** The earlier build qualification inferred SDK artifact freshness
  from `dist` timestamps. That is a weak identity: a timestamp says when a file
  was written, not what it contains. Freshness is therefore recorded by
  **content identity**, taken at the committed subject with a clean SDK tree:

  ```
  sdk/packages/shared/dist/index.js  79295f1068713a5e570680d9020c3c64144e24d449923b8ba8ad2478fbb4062f
  sdk/packages/agents/dist/index.js  748a07e6241b2d58d600bcf707c60b4108bf6b800881024a83c10ed917b9b5bf
  git status --short sdk/            (empty — SDK source tree clean)
  ```

- **The §8 reference.** Document 01 §6 referenced "the committed subject
  recorded in §8" while the document ended at §7. §8 now exists, and it defines
  the subject **resolvably** rather than transcribing a hash into a document
  that the hash would then have to contain.

---

## 5. Non-claims

- The witness changes are **observational precision**, not new authority. The
  production delta remains the single accepted renderer block, unmodified.
- Re-executing the incumbent source proves the RED is caused by the production
  omission, at the **serialized first request**. It still does **not** prove
  that a live model will follow the affordance — that remains the operator's
  live workload.
- The full SDK suite remains **NON_GREEN**. Its ~203 pre-existing failures are
  unchanged and separately classified. The parallel-load explanation for the
  three candidate-only failures remains a **hypothesis**, not an established
  root cause; it is not evidence that the SDK suite is qualified.
- No VSIX was packaged, installed or launched. Nothing was pushed or merged.


