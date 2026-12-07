# ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 — Correction 01

## LDOL-01 predecessor evidence claims (bounded correction)

**Predecessor:** ACT-CLINEMM-LOOP-DETECTOR-OBSERVATION-LIVENESS-01 (LDOL-01)
**Predecessor delivery:** `f45389f36a72638f8e4362bc2e47eded63e96d71`
**Predecessor accepted disposition:** `HALT_RED_NOT_REPRODUCED`
**Original incident classification:** `CAPTURE_INSUFFICIENT` (unchanged by this correction)

This document corrects the **claims** made by LDOL-01. It does **not** alter any
LDOL-01 artifact, does **not** change any production behaviour, and does **not**
promote any hypothesis to a finding. The frozen incident bytes under
`docs/acts/ACT-CLINEMM-LOOP-DETECTOR-OBSERVATION-LIVENESS-01/evidence/incident-manual-incident-mxd1qag1-1-cfplxb/`
are preserved byte-untouched by this ACT.

---

## 1. Stale-identity diagnosis — `HYPOTHESIS_ONLY`

**LDOL-01 asserted (§4 "Residual gap carried forward"):**

> The incident's repeated operation was a fast, equal-length, successful,
> non-waiting read of a job that was **not** in the authoritative live map /
> not running / not owned / past deadline — i.e. an observation of an
> **already-terminal or unknown job**, which the production predicate correctly
> refuses and which therefore escalates as an ordinary repeated call. […] The
> behaviour the ACT set out to repair can therefore only arise from the model
> repeating an observation of a job that no longer exists in the live map — a
> **stale-identity observation**.

**Correction.** This is a **HYPOTHESIS_ONLY** inference, not an established
fact, and it is demoted accordingly.

* The archive carries **no `toolName`** on any of its 1768 trace records (LDOL-01
  §2, stated limitation). The premise that the repeated operation was a
  `command_status` observation is therefore **not established**.
* The trace `argumentFingerprint` is an ephemeral per-capture keyed HMAC
  (LDOL-01 §2) and is **not reconstructible**; the bounded fingerprint
  reconstruction the ACT permitted is **exhausted** (LDOL-01 §2).
* LDOL-01's own discriminator (§2) established only the *negative*: the call
  **was counted by the tracker**, which proves the host predicate **refused**
  it. Refusal is necessary but **not** sufficient to conclude *which* refusal
  condition held (unknown target vs. terminal target vs. owner mismatch vs.
  expired deadline vs. non-observation operation).
* Consequently the residual gap in LDOL-01 §4 may be **any** of the
  source-supported refusal reasons. "Stale identity" is one candidate among
  several, and the archive does not discriminate between them.

**Downgraded claim.** *HYPOTHESIS_ONLY:* the incident's repeated operation may
have been an observation of a job no longer present in the authoritative live
map. **Not established.** This is precisely the discrimination the current ACT
(`LOOP-DETECTOR-DECISION-CAPTURE-01`) exists to make, by capturing the
authoritative refusal reason at the production decision boundary.

---

## 2. Abort-driven terminal publication — unproven

**LDOL-01 asserted (§2):**

> **Terminal publication was abort-driven cleanup, not natural completion.**
> `cmd_mxd1l0oejobg9w0l` published terminal at 09:03:28 and
> `cmd_mxd1lc9eb2tkaoxk` at 09:03:43, both **after** the 09:03:25 escalation
> abort; no job remained in the active map at abort time.

**Correction.** This causal claim is **unproven** and is withdrawn as a
finding.

* Temporal ordering (terminal publication *after* the escalation abort) is
  consistent with abort-driven cleanup, but **ordering alone does not establish
  causation**: a job whose own lifetime naturally expired in the same interval
  would produce the same ordering.
* The claim "no job remained in the active map at abort time" is a
  **point-in-time snapshot** read at abort time. It does not establish the
  **transition** that produced terminal publication, and the LDOL-01 evidence
  does not carry the job terminal-cause provenance that would discriminate
  "aborted because the run was aborted" from "completed / expired on its own".
* LDOL-01 recorded terminal-cause provenance as **not established**; the
  current ACT's W1 scope item ("existing job terminal-cause provenance")
  exists because that provenance was the missing discriminator.

**Downgraded claim.** *Unproven:* the terminal publication of
`cmd_mxd1l0oejobg9w0l` and `cmd_mxd1lc9eb2tkaoxk` may have been abort-driven
cleanup, but the preserved bytes do not discriminate that from natural
completion or independent expiry.

---


## 3. Common-timeout hypothesis — recorded, not promoted to causality

Four captured jobs had **insertion-to-terminal-publication lifetimes** of:

| Job | Lifetime (s) |
|---|---|
| (job 1) | 60.710 |
| (job 2) | 60.656 |
| (job 3) | 60.487 |
| (job 4) | 60.499 |

These four lifetimes cluster within **0.223 s** of one another around
**~60.5 s**, which is **consistent with** a common timeout governing terminal
publication.

**Recorded as:** *COMMON-TIMEOUT HYPOTHESIS* — the four jobs' terminal
publication is consistent with a shared ~60 s timeout.

**Explicitly NOT promoted to causality.** The clustering does not establish:

* that a timeout is the operative mechanism (a shared deadline, a shared
  scheduling quantum, an abort cleanup latency, or four coincidentally similar
  lifetimes all produce the same clustering);
* that the timeout is the **cause** of the incident's loop-detector escalation;
* that the timeout and the escalation share a cause.

The discrimination between these readings requires the production-side
lifecycle/terminal-cause capture scoped by the current ACT (W1/W2), not
retrospective arithmetic on four samples.

---

## 4. LDOL-01 witness classification — `SYNTHETIC_REAL`

LDOL-01 §2 described the witness as being "at the **real** production seam in
`sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.loop-observation-liveness.ldol01.test.ts`
(REAL `SessionRuntime` orchestrator, REAL `LoopDetectionTracker`, REAL
`tool-started` boundary, REAL abort writer)."

**Correction — the witness is `SYNTHETIC_REAL`, not `REAL`.**

| Component | LDOL-01 witness | Classification |
|---|---|---|
| `SessionRuntime` orchestrator | real | REAL |
| `LoopDetectionTracker` | real | REAL |
| `tool-started` boundary / abort writer | real | REAL |
| **Eligibility predicate** (`isAuthorizedBoundedObservation`) | **substituted** (locally constructed `makeEligibilityPredicate`) | **SUBSTITUTED** |
| **`AgentRuntime`** | **scripted** (test double, not the production runtime) | **SCRIPTED** |

`SYNTHETIC_REAL` = real orchestrator and real tracker driving a **substituted**
eligibility predicate and a **scripted** `AgentRuntime`. The witness therefore
does **not** qualify the real production eligibility predicate
(`apps/vscode/src/sdk/observation-eligibility.ts` →
`CommandJobManager.isAuthorizedBoundedObservationTarget()`), which is the
production seam whose refusal reason the incident turns on.

**Consequence.** LDOL-01's scenario-B/B2 results (both escalating at the
incumbent hard threshold) demonstrate that *a predicate that refuses* yields
escalation. They do **not** demonstrate that the **production** predicate
refuses for the reason the incident hypothesis requires. The current ACT's W3

## 5. Narrowed W4 assertions

LDOL-01 §5 reported 9/9 passing adversarial cases, including:

| Case | LDOL-01 assertion | Narrowed status |
|---|---|---|
| W4-b | "epoch transition during wait: the counter never survives a run/epoch boundary" | **NARROWED** — asserted from a *test observation* of the reset behaviour, not from a production epoch-transition trace. No epoch transition occurred in the incident archive, so this covers no incident-reachable behaviour. |
| W4-c | "duplicate terminal notification: escalates exactly once (no duplicate continuation cardinality)" | **NARROWED** — the *escalation* is asserted exactly once. "No duplicate continuation cardinality" asserts a **continuation** property that this ACT does not own and that the witness does not exercise end-to-end (the continuation machinery is `BackgroundNotifyCoordinator`'s, outside the loop-detector seam). The continuation cardinality claim is **not** established by W4-c. |
| W4-f | "observation-capacity conservation: an exhausted budget withdraws eligibility fail-closed" | **NARROWED** — the *capacity* dimension is a real source-supported discriminator, but "conservation" across the incident was **not** exercised: the incident's own capacity was **limit 256, used 2, outstanding 2** (LDOL-01 §1), i.e. nowhere near exhausted. The W4-f result is a property of the source, not of the incident. |

Additional narrowing:

* LDOL-01 §5 asserted "no lost terminal evidence, correct continuation
  cardinality […] irrecoverable states explicitly blocked" as "properties held
  throughout". These are **not** properties of the incident capture; they are
  properties of the source under the incident *shapes*. They are retained as
  source-level statements and **not** carried as incident findings.
* LDOL-01 §1's "The ACT premise that observation capacity was not exhausted is
  confirmed" is **retained** — it is directly readable from the preserved
  bytes (`evidence-observation-capacity.jsonl`) and is not affected by this
  correction.

**The one W4 assertion that is retained as an incident-relevant discriminator**
is W4-d (stale identity): its *shape* is the incident shape, and it is
retained only as the **HYPOTHESIS_ONLY** restated in §1 above — i.e. a
plausible shape that the archive cannot confirm.

---

## 6. What is NOT changed by this correction

* The frozen incident archive bytes are **untouched**; no file under
  `docs/acts/ACT-CLINEMM-LOOP-DETECTOR-OBSERVATION-LIVENESS-01/evidence/incident-manual-incident-mxd1qag1-1-cfplxb/`
  is modified, moved or re-derived by this ACT.
* LDOL-01's source-gate results (focused suites, `@cline/core` full unit
  suite, lint, format, typecheck, repository hygiene) are **not** re-litigated
  here; they are historical facts about the LDOL-01 delivery.
* **No production behaviour is changed** by this correction. This is a
  documentation-only correction.
* The original incident remains **`CAPTURE_INSUFFICIENT`**: the corrected
  claims do not reduce the insufficiency, and this correction adds no
  incident-side evidence. The incident's authoritative refusal reason remains
  **unobserved**, which is exactly the gap the current ACT addresses.

---

## 7. Summary of the corrected position

| LDOL-01 claim | Corrected status |
|---|---|
| Stale-identity diagnosis | `HYPOTHESIS_ONLY` (not established) |
| Abort-driven terminal publication | **unproven** (ordering is not causation) |
| Four ~60.5 s insertion-to-terminal lifetimes | `COMMON-TIMEOUT HYPOTHESIS` (not causal) |
| Witness at the "real" production seam | `SYNTHETIC_REAL` (predicate substituted, AgentRuntime scripted) |
| W4-b epoch reset | narrowed to a source property, no incident coverage |
| W4-c duplicate continuation cardinality | narrowed — escalation asserted; continuation cardinality not established |
| W4-f capacity conservation | narrowed — source property; the incident was nowhere near exhaustion |
| Incident classification | `CAPTURE_INSUFFICIENT` (unchanged) |
| LDOL-01 disposition | `HALT_RED_NOT_REPRODUCED` (unchanged) |

witnesses must therefore exercise the **real** production predicate, and must
not substitute the predicate under investigation.

---
