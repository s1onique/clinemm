# W4 — Conditional live replay: **NOT EXECUTED**

**Disposition:** `NOT_EXECUTED — existing evidence sufficient`.
**Outbound provider requests made by this ACT: ZERO.**
**No private incident content was retransmitted to any provider or destination.**

## 4.1 The gate, and why the gate closed

W4 is conditional on two things: *"Execute only if existing incident evidence
is insufficient and a suitable original request can be recovered or a new
equivalent incident is observed."* The ACT also states the governing rule
directly:

> *"If existing evidence is sufficient, STOP acquisition and proceed to
> terminal classification. Do not require replay merely because it was
> anticipated in a previous ACT."*

Both conditions fail, so no replay was performed:

| Condition | Result |
|---|---|
| Is existing incident evidence sufficient? | **YES.** The original task's own production diagnostics classify the incident directly (§4.2). |
| Is a suitable original request recoverable? | **YES, and it was already captured** — the 209 provider-request captures and 209 usage-observability records of the incident session. Nothing had to be re-sent. |
| Would a replay discriminate anything new? | **NO.** See §4.3. |

## 4.2 The incident was classified from the original artifacts themselves

The decisive measurements come from the incident session's own records, not from
a synthetic matrix and not from a re-execution:

| Question the incident had to answer | Answer from the original artifacts |
|---|---|
| How many provider invocations? | **209**, 209 distinct `modelRequestId`s, zero retries |
| How much reasoning? | **162,956** provider-reported reasoning tokens; **774,112** observed UTF-8 bytes (correlation 0.9989) |
| Was reasoning the dominant cost? | **76.0 %** of all 214,316 output tokens |
| Was one invocation runaway? | No — the largest was **2.98 %** of total reasoning |
| Did output exhaustion or retry amplify it? | No — **0** retries, **0** invocations reached 8192 output tokens (max 4,982) |
| Was latency the cost? | No — 99.27 % of input was cache-read; the inter-invocation gap correlates **0.943** with that invocation's own output tokens |
| Did work-selection control amplify it? | Yes — **27 of 209** tool calls (11.0 %) were task-work-ledger operations, **16 `select`s for 4 distinct items** (one item re-selected 7×); phase reasoning ratio 0.94 (`root`), 0.76, 0.69, 0.60 |

The four named symptoms of the report — repeated deliberation about
`getStateToPostToWebview`, `publishTaskWorkLedgerProjection`, `postStateToWebview`
and progress-specific synchronization — are reproduced in the incident
transcript itself (233 / 72 / 102 / 1,570 occurrences), so the subject is
identified without any replay.

## 4.3 Why a replay could not have improved the classification

A bounded replay was considered and rejected on evidence, not on preference:

1. **The counterfactual it would test is already answered.** MM-RG-01 qualified
   the LOW-effort wire contract on the same route and observed 39–74 provider
   reasoning tokens with a 193–494 byte streamed band. The incident shows a
   median of **294** tokens per invocation and a maximum of **4,856**. The
   question "is LOW effort correctly serialized?" is answered; the question
   "why was the incident's reasoning this high?" is answered by C2/C6/C7 — it
   is **cumulative, over a growing transcript, amplified by work-selection
   re-entry**. Re-running a bounded arm would reproduce the already-known
   low-effort behaviour and add nothing to that explanation.
2. **It could not reproduce the C7 mechanism.** The 16 `select` operations and
   the 27-operation ledger control surface are properties of the *actual task
   and its work ledger*, not of a provider request. A synthetic replay has no
   work-item ledger to re-enter.
3. **It risks contaminating the evidence.** W4.2 forbids sending recovered
   private task contents to a different provider or destination without explicit
   authorization; none was sought, and none is needed. Zero private content was
   transmitted.
4. **W4.1 explicitly releases the harness work.** *"If the existing production
   incident-capture path supplies sufficient evidence, skip experimental-harness
   corrections entirely."* The production incident-capture path **did** supply
   sufficient evidence, so the four MM-RG P1 harness defects
   (`minimax-live-harness-boundaries`) were **not** repaired — doing so would
   have been unrequested scope creep on a harness the ACT no longer needs.
5. **The experimental limits were therefore never approached:** 0 of 6 baseline
   replay invocations, 0 of 6 targeted discriminator invocations, **0 of 12**
   permitted outbound provider requests, no retries, no effort ladder.

## 4.4 What remains genuinely unavailable (and why it did not block)

| Field | Why it is unavailable | Why it did not block classification |
|---|---|---|
| Serialized wire effort at incident time | The captures are `mode: "summary"` and carry no raw wire body | The **requested** and **resolved** control were both `low` (persisted `providers.json`, written 48 s before the session started, plus `globalState` plan/act effort `low`), and MM-RG-01 independently qualified the LOW-effort serialization on this route. The classification does not depend on re-reading the wire. |
| Effective output ceiling | Same cause | Every invocation's output is bounded at **4,982** tokens — far below any plausible ceiling — and no invocation was truncated, so the ceiling cannot explain the symptom. |
| Compaction boundary | No compaction event appears in the transcript or captures | The context grew to 420 messages with **no** compaction, so its absence does not hide a mechanism. |
| First-event / actionable-output / terminal-event sub-timings | The capture records only the usage-observation timestamp | Timing was addressed by the **output-token correlation** (0.943), which identifies generation volume — not queueing or rendering — as the driver of wall time. |
| The 23 invocations without `thinking_tokens` | **Provider omission** (W3 §3.4): the raw usage carries no `output_tokens_details` parent at all | Recorded as **UNAVAILABLE, never as zero**; they are exactly the low-output invocations, so the true reasoning total is a **lower bound** of 162,956 and the 76 % share cannot be overstated by this gap. |

## 4.5 Terminal properties

| Property | Value |
|---|---|
| Live replay executed | **NO** |
| Outbound provider requests | **ZERO** |
| Private incident content retransmitted | **NONE** |
| Experimental-harness corrections (W4.1) | **SKIPPED**, as the ACT directs when the production capture path suffices |
| Mutating tool calls against the original workspace | **NONE** (no replay; isolated execution not required) |
