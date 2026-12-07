# ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 — Operator Handoff

**What the operator owns:** VSIX packaging, extension installation, and the
live dogfood capture that will supply the incident's missing evidence.

**What this ACT delivered:** the production capture that makes the
authoritative loop-adjudication reason observable, and the source-level and
executable qualification of that capture.

---

## 1. The gap the operator's capture closes

The original incident (`manual-incident-mxd1qag1-1-cfplxb`) remains
**`CAPTURE_INSUFFICIENT`**. Its archive carries **no `toolName`** on any of
its 1768 trace records, and the trace `argumentFingerprint` is an ephemeral
per-capture keyed HMAC that is **not reconstructible**.

Consequently the incident proves only that the host predicate **refused** the
repeated call. It does **not** establish *which* refusal condition held. The
candidates the incident cannot discriminate between are exactly the ones the
LDC-01 capture now reports:

- `non_observation_operation` — the repeated call was not an observation at all;
- `invalid_observation_arguments` — it was an observation, but malformed (or
  the `allOutstanding` batch shape);
- `unknown_or_stale_target` — the target was not in the authoritative live map;
- `terminal_target` — the target was present but no longer running;
- `absent_caller_identity` / `owner_mismatch` — the caller was not authorized;
- `deadline_expired` — the target's budget had elapsed.

**The LDC-01 capture reports which of these the production boundary actually
reached.** A live capture is therefore the only way to close the incident's
gap, and it is now available.

## 2. How to arm the capture

The capture rides the **existing** model-behavior-trace recorder. There is no
new switch, no new recorder and no new dump command.

| Step | Action |
|---|---|
| 1 | Enable the model-behavior-trace recorder through the **existing** operator controls: the persisted workspace override (`modelBehaviorTraceEnabled`), the dogfood diagnostic profile's `t` knob, or `setModelBehaviorTraceEnabled(true)`. |
| 2 | Reproduce the incident's shape: a repeated tool call against a background job. |
| 3 | Dump the model-behavior-trace records through the **existing** dump command. |
| 4 | Read the `loop_verdict` records: each carries `observationReason` and its privacy-safe correlates. |
| 5 | Correlate the decision with the loop verdict, the escalation (`run_abort_requested` with `abortOrigin: "loop_detector_escalation"`) and the job's terminal-cause events (`command_job_terminal_committed` / `command_job_containment_failed` / `command_job_primary_group_cleanup`) **by job id**. |

The recorder is **DEFAULT_OFF**: its enable bit is `private enabled = false`
(`sdk/packages/shared/src/runtime/model-behavior-trace.ts:1807`) and
`record()` returns `undefined` when disabled (`:1865`), so an un-armed
installation performs **no** diagnostic I/O at all.

## 3. What the operator will see

A `loop_verdict` record for an adjudicated tool call now carries, in addition
to the incumbent fields (`verdict`, `toolName`, `hasMessage`):

| Field | Meaning |
|---|---|
| `observationReason` | the source-derived reason (closed vocabulary) |
| `observationEligible` | whether the call was treated as an authorized bounded observation |
| `observationJobId` | the privacy-safe job id |
| `observationOperationClass` | `observation` or `other` |
| `observationRequestMode` | `single_read` / `single_wait` / `all_outstanding` / `not_applicable` |
| `observationJobState` | the authoritative lifecycle state at decision time |

Two record kinds share the `loop_verdict` channel: the incumbent verdict-only
record and the LDC-01 decision record. They are distinguished by the presence
of `observationReason`.

**Privacy.** The capture carries class labels and opaque identifiers only. No
command body, no arguments, no stdout/stderr, no credentials, no model
content. The recorder's own sanitizer enforces this structurally.

## 4. Removal

The capture is **removable**. It is a widening of an existing interface plus
one new read-only method:

| To remove | Revert |
|---|---|
| the reason vocabulary | `sdk/packages/shared/src/runtime/loop-observation-decision.ts` (new file) and its export in `sdk/packages/shared/src/index.ts` |
| the host-side reason reporting | the `describeObservationDecision` member of `ObservationEligibility` and the `describeAuthorizedBoundedObservationTarget` method on `CommandJobManager` |
| the SDK-side forwarding | `AgentConfig.execution.describeObservationDecision`, the orchestrator's `describeObservationDecision` field, and `observeLoopDecision` |

There is **no** persisted state, no schema, no migration and no data to
clean up. Removing it leaves the incumbent behavior exactly.

**Removal trigger (per the ACT):** remove once the incident cause is isolated,
once the capture proves insufficient, or once successor evidence supersedes it.

## 5. Explicit non-goals — NOT changed by this ACT

Loop thresholds; automatic resume after loop escalation; stale-job recovery
policy; TWL allocation; new telemetry infrastructure; the 116 unrelated
`@cline/core` baseline failures; broad Factory cleanup.

**No production behavior was changed.** The eligibility boolean is read from
the incumbent expression, the tracker is untouched, the abort path is
untouched, and the continuation machinery is untouched.

## 6. What the operator must NOT assume

* The capture is **prospective**. It does not retroactively explain the
  original incident; only a live capture can do that.
* The witnesses are **source-level and executable** evidence, not live
  qualification. The ACT makes no live claim.
* The LDOL-01 witness was **`SYNTHETIC_REAL`** (real orchestrator and tracker,
  substituted predicate, scripted `AgentRuntime`) — see CORRECTION01 §4. The
  LDC-01 witness does **not** have that limitation: it drives the real
  predicate and the real manager.
