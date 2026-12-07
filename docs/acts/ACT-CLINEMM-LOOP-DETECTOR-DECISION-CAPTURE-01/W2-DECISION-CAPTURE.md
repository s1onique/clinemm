# ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 — W2 Decision Capture

**Purpose.** The minimal, privacy-safe, DEFAULT_OFF capture of the
**authoritative reason** why a repeated tool call is counted by the loop
detector rather than treated as an eligible bounded observation.

**No execution behaviour is changed.** The capture is read-only observation.

---

## 1. The design in one paragraph

The reason is decided inside the host-supplied eligibility predicate and,
behind it, the job lifecycle authority. The adjudicator can only see a
boolean, so the reason was previously unobservable. The capture therefore
**widens the existing predicate's return shape** so it can report the reason it
already reached, and the adjudicator forwards that reason on the **existing**
`loop_verdict` model-behavior-trace channel. The reason is read from the
**SAME evaluation** that produced the boolean — there is no second evaluation,
and no condition is re-derived by asking the authority again.

## 2. Files changed

| File | Change |
|---|---|
| `sdk/packages/shared/src/runtime/loop-observation-decision.ts` | **NEW.** The canonical source-derived reason vocabulary and the privacy-safe decision record. |
| `sdk/packages/shared/src/index.ts` | Export the new vocabulary types. |
| `sdk/packages/shared/src/agents/types.ts` | The host predicate MAY now return `boolean \| LoopObservationDecision` (a pure widening). |
| `sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts` | The adjudicator reads the widened predicate and forwards the decision to the existing `loop_verdict` channel via a new read-only `observeLoopDecision`. |
| `apps/vscode/src/sdk/observation-eligibility.ts` | The host predicate reports the reason it reached (B1 non-observation, B2 invalid arguments, B3 the authority's reason). |
| `apps/vscode/src/sdk/command-job-manager.ts` | **NEW** `describeAuthorizedBoundedObservationTarget` — the reason-reporting variant of the existing authority. The incumbent `isAuthorizedBoundedObservationTarget` is **unchanged**. |

**No new telemetry infrastructure.** No new recorder, no new dump path, no new
event kind, no new retention policy. The capture rides the **existing**
`loop_verdict` channel (`onLoopVerdict`), which already has the default-OFF
enable bit, the bounded ring (8 192 records / 4 MiB), the privacy sanitizer
and the failure isolation.

## 3. The source-derived reason vocabulary

Every token is read off a production branch (see W1 §1 for the anchors):

| Reason | Production branch |
|---|---|
| `non_observation_operation` | `observation-eligibility.ts` B1 — the call was not `command_status` |
| `invalid_observation_arguments` | `observation-eligibility.ts` B2 — `readStatusInput` threw |
| `unknown_or_stale_target` | `command-job-manager.ts` C2 — no job in the authoritative active map |
| `terminal_target` | `command-job-manager.ts` C3 — `job.state !== "running"` |
| `absent_caller_identity` | `command-job-manager.ts` C4 — no usable caller session id |
| `owner_mismatch` | `command-job-manager.ts` C5 — `job.ownerSessionId !== ownerSessionId` |
| `deadline_expired` | `command-job-manager.ts` C6 — `deadlineAtMs - Date.now() <= 0` |
| `authorized_bounded_observation` | `command-job-manager.ts` C7 — all checks passed |
| `authority_predicate_absent` | `session-runtime-orchestrator.ts` A2 — no predicate was supplied |
| `authority_predicate_threw` | `session-runtime-orchestrator.ts` A3 — the predicate threw |

**No condition absent from production has a token.** `absent_caller_identity`
is deliberately **not** folded into `owner_mismatch`: the source treats them
as two distinct conditions ("An absent caller identity can never authorize
an observation" vs. "the launch-time owner must match the caller").


## 4. The captured fields (privacy contract)

The decision record carries **only**:

| Field | Kind | Why it is privacy-safe |
|---|---|---|
| `observationReason` | closed-vocabulary token | a class label, never prose |
| `observationEligible` | boolean | the decision itself |
| `observationJobId` | the privacy-safe job identifier | the same `cmd_…` id the host already uses everywhere; identifies a job, never its output |
| `observationOperationClass` | `"observation" \| "other"` | a two-valued class label |
| `observationRequestMode` | `"single_read" \| "single_wait" \| "all_outstanding" \| "not_applicable"` | derived from the argument **SHAPE** only — never from argument values |
| `observationJobState` | the authoritative lifecycle state | a class label from `CommandJobState` |

Together with the fields the channel **already** carried (`verdict`,
`toolName`, `hasMessage`) and the existing identity fields (`sessionId`,
`taskId`, `runId`, `providerId`, `modelId`).

**Never captured:** raw command bodies, raw arguments, stdout/stderr,
credentials, model content, or the verdict's prose message.

The existing sanitizer enforces this structurally, not by trust:
`FORBIDDEN_PAYLOAD_KEYS` (`model-behavior-trace.ts:2090-2130`) drops
`command`, `args`, `input`, `output`, `stdout`, `stderr`, `prompt`,
`credentials`, `secret`, `token`, `text` and the rest by name. The value rule
(`sanitizePayloadValue`, `:2159-2164`) keeps only strings of **≤ 64
characters**, so every reason token (longest: `authorized_bounded_observation`
= 31 chars) and every `cmd_…` job id survives, while any long content-bearing
string is replaced by a shape-preserving `[STRING:n]` marker.

## 5. Correlation the ACT requires

| Required correlation | How it is satisfied |
|---|---|
| Tool-call identity | The `loop_verdict` channel's `toolName` plus the record's `seq` and `traceId`. (No per-call tool-call id exists in the incumbent trace; the trace's identity model is session/task/run/request.) |
| Session/run identity | `sessionId`, `taskId`, `runId` — already on the channel. |
| Safe operation identity / class | `toolName` (already carried) **plus** the new `observationOperationClass`. |
| Requested observation mode | The new `observationRequestMode`, derived from argument shape only. |
| Privacy-safe job identity | The new `observationJobId`. |

## 6. Constraints honoured

* **DEFAULT_OFF.** The capture is emitted through the recorder, whose enable
  bit is `private enabled = false` (`model-behavior-trace.ts:1807`). The
  recorder's `record()` returns `undefined` when disabled (`:1865`), so the
  disabled path performs **no** diagnostic I/O at all.
* **Explicitly opt-in.** The recorder is armed through the existing
  operator/dogfood controls (`setModelBehaviorTraceEnabled`,
  `resolveEffectiveModelBehaviorTraceEnabled`, the persisted workspace
  override, the dogfood diagnostic profile's `t` knob). No new switch was
  introduced.
* **Removable.** The capture is a pure widening of an existing return type
  plus one new read-only method. Removing it means reverting those three
  widening sites; no state, no schema, no migration, no persisted data.
* **No second eligibility evaluation.** The reason comes from the branch the
  predicate actually took. `describeAuthorizedBoundedObservationTarget` is
  consulted **instead of** the boolean variant, never in addition to it.
* **No change to admission, waiting, abort, cancellation or continuation.**
  The eligibility boolean is read from the incumbent expression
  (`raw === true`) for a bare-boolean host, and from `raw.eligible === true`
  for a decision-record host — the same decision either way. The tracker, the
  thresholds, the abort call and the escalation path are untouched.
* **Existing recorder retention and dogfood controls.** Reused unchanged.

## 7. Behavior preservation — verified

* `@cline/core` typecheck (`tsc -p tsconfig.dev.json --noEmit`): **0 errors**
  in the changed SDK files (`session-runtime-orchestrator.ts`,
  `loop-observation-decision.ts`, `agents/types.ts`). The 47 remaining errors
  are pre-existing and in unrelated files.
* `apps/vscode` typecheck (`bunx tsc --noEmit`): **0 errors** in
  `observation-eligibility.ts` and `command-job-manager.ts`.
* `sdk/packages/shared` typecheck (`tsc -p tsconfig.json --noEmit`): **clean**.
* Existing focused suites — **35/35 passed**, unchanged from the LDOL-01
  baseline:
  * `session-runtime-orchestrator.async-observation-loop.aol01.test.ts` — 14/14
  * `session-runtime-orchestrator.async-observation-conservation.aol01.test.ts` — 12/12
  * `session-runtime-orchestrator.loop-observation-liveness.ldol01.test.ts` — 9/9

  These suites drive the REAL orchestrator and the REAL tracker, so their
  continued passing is the incumbent-behavior-preservation evidence for W2.

## 8. What W2 does NOT do

* It does **not** change the incident. The capture is **prospective**: the
  original incident's refusal reason remains unobserved (CORRECTION01 §1), and
  only a live operator capture can supply it.
* It does **not** claim live qualification. W2's evidence is source-level and
  type-level; the executable witnesses that exercise the real production
  predicate are W3's scope.
* It does **not** add a new recorder, a new event kind, a new retention
  policy or a new operator switch.
* It does **not** alter the loop thresholds, the tracker, the abort path, the
  continuation machinery, the TWL allocation or the job lifecycle policy.

| Authoritative lifecycle state | The new `observationJobState`, read from the authoritative job record at decision time. |
| Loop verdict and escalation | `verdict` (the existing field) plus the existing `run_abort_requested` event with `abortOrigin: "loop_detector_escalation"`. |
| Existing terminal-cause evidence | The existing `command_job_terminal_committed` / `command_job_containment_failed` / `command_job_primary_group_cleanup` events already carry the job id, so they join to the decision by **job id** — no new instrumentation. |

---
