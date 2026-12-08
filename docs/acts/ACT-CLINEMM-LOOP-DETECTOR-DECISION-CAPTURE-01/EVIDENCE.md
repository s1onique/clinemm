# ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 — Evidence

**Terminal disposition: `LOOP_DECISION_CAPTURE_CORRECTED_SOURCE_QUALIFIED`**

> **ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C1).**
>
> The disposition above is the **single** terminal disposition of this ACT
> and of its CORRECTION-01. It supersedes the predecessor's
> `LOOP_DECISION_CAPTURE_SOURCE_QUALIFIED`, which was the disposition of the
> **uncorrected** LDC-01 delivery and was never re-declared after the
> correction landed.
>
> The CORRECTION-01 delivery (`d1a6ca48d`, equivalently the `026983df2`
> tree on `main`) changed **no** document under this directory, so the
> correction's own disposition was never written into the ACT record and the
> header continued to name the uncorrected value. That gap is the
> documentary residue this section closes.
>
> **There is exactly ONE terminal disposition.** The two `HALT_*` shapes
> that appear elsewhere in this ACT's record are **NOT** co-equal outcomes of
> this ACT and did **NOT** occur:
>
> * `HALT_RED_NOT_REPRODUCED` — the **predecessor** LDOL-01's accepted
>   disposition, recorded below for provenance. It is the disposition of a
>   DIFFERENT ACT.
> * `CAPTURE_INSUFFICIENT` — the **original incident's** classification,
>   recorded below. It is the classification of the INCIDENT, not a
>   disposition of this ACT.
>
> Neither is an alternative terminal disposition of LDC-01 or of its
> CORRECTION-01, and neither is reported as having occurred here.

**Predecessor:** ACT-CLINEMM-LOOP-DETECTOR-OBSERVATION-LIVENESS-01 (LDOL-01),
delivery `f45389f36a72638f8e4362bc2e47eded63e96d71`, accepted disposition
`HALT_RED_NOT_REPRODUCED`.

**Original incident:** `manual-incident-mxd1qag1-1-cfplxb`, source HEAD
`bb11cc017540b60e38bcca126c4774c11351679e`, classification
**`CAPTURE_INSUFFICIENT`** — unchanged by this ACT.

> **No live qualification is claimed.** VSIX packaging, extension
> installation and live dogfood remain operator-owned. See
> `OPERATOR-HANDOFF.md`.

---

## 1. What this ACT delivered

A **DEFAULT_OFF, privacy-safe capture of the authoritative reason** why a
repeated tool call is counted by the loop detector rather than treated as an
eligible bounded observation — captured **at the actual production decision
boundary**, on the **existing** model-behavior-trace channel, with **no
production behaviour change** and **no new telemetry infrastructure**.

| Document | Content |
|---|---|
| `CORRECTION01-LDOL-01-EVIDENCE-CLAIMS.md` | W0 — the bounded correction of the predecessor's evidence claims |
| `W1-DECISION-BOUNDARY-INSPECTION.md` | W1 — the source-derived inventory of the decision boundary |
| `W2-DECISION-CAPTURE.md` | W2 — the capture design and its constraint compliance |
| `W3-EXECUTABLE-QUALIFICATION.md` | W3 — the executable qualification and the measured baselines |
| `OPERATOR-HANDOFF.md` | the operator's packaging and live-capture handoff |

## 2. W0 — The predecessor's claims, corrected

One bounded correction, recorded in full in
`CORRECTION01-LDOL-01-EVIDENCE-CLAIMS.md`:

| LDOL-01 claim | Corrected status |
|---|---|
| Stale-identity diagnosis | **`HYPOTHESIS_ONLY`** — the archive carries no `toolName` and no reconstructible fingerprint, so it proves *that* the predicate refused but not *which* condition refused |
| Abort-driven terminal publication | **unproven** — temporal ordering is not causation; the active-map read is a point-in-time snapshot |
| Four ~60.5 s insertion-to-terminal lifetimes | **`COMMON-TIMEOUT HYPOTHESIS`** — recorded, explicitly **not** promoted to causality |
| The witness was "at the real production seam" | **`SYNTHETIC_REAL`** — real orchestrator and tracker, **substituted** eligibility predicate, **scripted** `AgentRuntime` |
| W4-b epoch reset / W4-c duplicate continuation cardinality / W4-f capacity conservation | **narrowed** to source-level properties; the incident's capacity was limit 256 / used 2 / outstanding 2 |

The frozen incident bytes are **untouched**: `git status --porcelain` over
`docs/acts/ACT-CLINEMM-LOOP-DETECTOR-OBSERVATION-LIVENESS-01/` returns empty.

## 3. W1 — The actual decision boundary

The three production seams were read with exact line anchors (full inventory in
`W1-DECISION-BOUNDARY-INSPECTION.md`):

| Seam | Location |
|---|---|
| A — the adjudicator | `session-runtime-orchestrator.ts:2546-2626` (`inspectLoopForToolCall`), steps A1–A8 |
| B — the host predicate | `observation-eligibility.ts:68-120`, steps B1–B3, with `readStatusInput` (`command-status-tool.ts:180-189`) as the single production input-validation authority |
| C — the job authority | `command-job-manager.ts:3685-3711` (`isAuthorizedBoundedObservationTarget`), checks C1–C7 |

**The material finding:** the incumbent capture is sufficient for the verdict
and the identity and **entirely insufficient for the refusal reason** — which
is precisely the question this ACT exists to answer. An eligible observation
produced **no** trace record at all, so "eligible" was invisible; and a
refused observation was indistinguishable from an ordinary repeated action.

The actual `command_status` argument variants were enumerated from the
production schema, including the `allOutstanding` batch drain — which is
source-supported and reachable, and which the production input-validation
authority refuses because the batch shape carries no `jobId`.

---


## 4. W2 — The minimal capture

The capture **widens** the existing predicate's surface so it can report the
reason it already reached, and the adjudicator forwards that reason on the
**existing** `loop_verdict` channel.

| File | Change |
|---|---|
| `sdk/packages/shared/src/runtime/loop-observation-decision.ts` | **NEW** — the canonical source-derived reason vocabulary |
| `sdk/packages/shared/src/index.ts` | export the vocabulary types |
| `sdk/packages/shared/src/agents/types.ts` | **NEW** optional `describeObservationDecision`; `isAuthorizedBoundedObservation` **unchanged** |
| `sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts` | the adjudicator consults the reason-reporting companion **instead of** the boolean predicate and forwards it via the new read-only `observeLoopDecision` |
| `apps/vscode/src/sdk/observation-eligibility.ts` | the predicate reports the reason it reached; both surfaces share **one** `evaluate()` function |
| `apps/vscode/src/sdk/command-job-manager.ts` | **NEW** `describeAuthorizedBoundedObservationTarget`; the incumbent boolean method is **unchanged** |

**The ten source-derived reason tokens** — every one read off a production
branch, none invented:

`non_observation_operation` (B1) · `invalid_observation_arguments` (B2) ·
`unknown_or_stale_target` (C2) · `terminal_target` (C3) ·
`absent_caller_identity` (C4) · `owner_mismatch` (C5) · `deadline_expired`
(C6) · `authorized_bounded_observation` (C7) · `authority_predicate_absent`
(A2) · `authority_predicate_threw` (A3).

**Constraint compliance:**

* **DEFAULT_OFF** — the recorder's enable bit is `private enabled = false`
  (`model-behavior-trace.ts:1807`); `record()` returns `undefined` when
  disabled (`:1865`), so the disabled path performs **no** diagnostic I/O.
* **Explicitly opt-in** — the existing operator/dogfood controls; **no new
  switch**.
* **Removable** — an interface widening plus one new read-only method; no
  state, schema, migration or persisted data.
* **No second eligibility evaluation** — the reason-reporting companion is
  consulted **instead of** the boolean predicate, and both share **one**
  `evaluate()` function, so the boolean and the reason can never disagree.
* **No change** to admission, waiting, abort, cancellation or continuation.
* **No new telemetry infrastructure** — no new recorder, event kind, dump path
  or retention policy.

## 5. W3 — Executable qualification

12 witnesses in
`apps/vscode/src/sdk/__tests__/loop-decision-capture.ldc01.c24-c-bridge.test.ts`,
driving the **real** predicate, the **real** orchestrator and the **real**
`CommandJobManager` (real subprocesses). The predicate under investigation is
**not** substituted.

All eight required minimum witnesses are covered and pass. Full detail and the
measured baselines are in `W3-EXECUTABLE-QUALIFICATION.md`.

**A real regression was found and fixed during W3:** the first implementation
widened the incumbent predicate's return type, which broke the pre-existing
AOL-01 connected witness (12 failures). The fix restored the incumbent boolean
contract byte-for-byte and moved the reason onto a separate companion.

**Measured against a stashed baseline**, the full bridge suite is
**15 failed files / 23 failed tests** both with and without the change, while
the passing count rises from **326 to 338** — exactly the 12 new witnesses.

## 6. Canonical source gates

| Gate | Result |
|---|---|
| LDC-01 witness | **12/12 passed** |
| AOL-01 connected witness (regression check) | **14/14 passed** |
| `@cline/core` focused suites (AOL-01 loop, AOL-01 conservation, LDOL-01 liveness) | **35/35 passed** |
| Full bridge suite vs. stashed baseline | **23 failed / 23 failed** (identical), **326 → 338 passed** (+12) |
| `@cline/core` typecheck | **0 errors** in the changed SDK files |
| `apps/vscode` base + bridge typecheck | **0 errors** in the changed files |
| `sdk/packages/shared` typecheck | **clean** |
| Canonical lint (biome) on the changed files | **0 new** (the 2 infos in `command-job-manager.ts` are pre-existing, verified at HEAD) |
| Canonical format (biome) on the changed files | **clean** (the repo's own formatter was applied) |
| Repository hygiene | **PASS** — 16 969 tracked paths, 0 ephemeral root fixtures |

The 23 baseline bridge failures and the 116 unrelated `@cline/core` baseline
failures were **not** repaired — an explicit non-goal of this ACT.

## 7. Delivery

**Added**

* `sdk/packages/shared/src/runtime/loop-observation-decision.ts`
* `apps/vscode/src/sdk/__tests__/loop-decision-capture.ldc01.c24-c-bridge.test.ts`
* `docs/acts/ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01/` (5 documents)

**Modified**

* `sdk/packages/shared/src/agents/types.ts`
* `sdk/packages/shared/src/index.ts`
* `sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts`
* `apps/vscode/src/sdk/observation-eligibility.ts`
* `apps/vscode/src/sdk/command-job-manager.ts`
* `apps/vscode/vitest.config.c2-4-c-bridge.ts`
* `apps/vscode/tsconfig.c2-4-c-bridge.json`
* `apps/vscode/tsconfig.json`

**No production behavior was changed.**

**Not done (operator-owned):** VSIX packaging, extension installation, live
dogfood capture.

## 8. Not claimed

* **No live qualification.** The capture is prospective.
* **No incident conclusion.** The incident's authoritative refusal reason
  remains **unobserved**; only a live operator capture can supply it.
* **No repair** of any execution behavior, threshold, escalation, continuation
  or recovery policy.
