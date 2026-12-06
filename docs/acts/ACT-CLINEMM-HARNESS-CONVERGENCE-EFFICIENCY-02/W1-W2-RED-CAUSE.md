# HCE-02 / W1–W2 — Reproduced RED and causal discriminator

Witness file: `sdk/packages/agents/src/agent-runtime.resource-admission.red01.test.ts`
Runner: `vitest run` (deterministic scripted `AgentModel`; ZERO paid provider requests).
Execution: real production `AgentRuntime.run()` turn loop and `withProviderErrorRetry`.

## W1.1 — Logical-request amplification (RED)

Deterministic execution: a scripted model that emits 25 consecutive `tool-calls` turns
then a terminal `stop` turn. Runtime config sets a test-only admission witness
`resourceLimits: { maxLogicalRequests: 3 }`; production session identity is otherwise
unchanged (`maxIterations` unset → unbounded).

Observed on unrepaired ENTRY_HEAD:

| Fact | Value |
| --- | --- |
| Request proposal | 26 turns scripted |
| Request admission | **26** (every turn admitted) |
| Physical transport dispatch | 26 |
| Ceiling requested | 3 |
| Result status | completed |

The runtime admits 26 logical model requests despite an operator-authorized ceiling of
3. **RED reproduced**: no task-scoped logical admission authority exists.

## W1.3 — Retry amplification (RED)

Deterministic execution: a scripted model whose every turn returns a `finish` event
with `reason: "error"`, `errorClass: "unknown"`, `errorRetryable: true` — the exact
shape the loop's `isRetryableProviderErrorTurn` consults. Config sets
`resourceLimits: { maxPhysicalAttempts: 1 }`.

Observed on unrepaired ENTRY_HEAD:

| Fact | Value |
| --- | --- |
| Authorized physical attempts | 1 |
| Physical transport dispatches | **4** (initial + `PROVIDER_ERROR_MAX_RETRIES`=3) |
| Result status | failed |

The agent-level retry re-issues the whole turn 3 additional times with no task-wide
attempt budget. **RED reproduced**: physical retries are independently unbounded by
task authorization. (SDK-internal transport retries — `maxRetries` / `streamRetries` /
`emptyResponseAttempts` — remain opaque here; see W0.)

## W1.4 — Deadline behaviour

No task-scoped elapsed deadline exists in the runtime (W0.2). A `deadline` witness
cannot be authored against a pre-existing field; it becomes part of the W3 repair and is
qualified in W4. Distinction preserved for W3/W4: deadline exhaustion denies NEW logical
admission and NEW retry dispatch, but does not forcibly cancel an in-flight request
(existing cancellation authority governs that).

## W2 — Causal discriminator

The first violated resource-authority invariant:

- **Logical admission — Mechanism A: NO TASK-WIDE LOGICAL ADMISSION AUTHORITY.**
  Missing feature, not a policy bypass. The turn loop (`agent-runtime.ts:4803-4806`) is
  bounded only by `config.maxIterations`, which production sets to `undefined`
  (`cline-session-factory.ts:2022`). There is no counter, no owner, no refusal path.
  Necessary for the reproduced failure: with a charged admission counter keyed on the
  task, the 4th logical admission would be denied before `model.stream`.
- **Physical attempts — Mechanism D: TRANSPORT RETRIES INDEPENDENTLY UNBOUNDED BY TASK
  AUTHORIZATION.** `withProviderErrorRetry` (`agent-runtime.ts:6123-6161`) re-issues up
  to `PROVIDER_ERROR_MAX_RETRIES` with no task-scoped attempt budget. Necessary: an
  attempt counter checked before each dispatch bounds it to the authorized count.

Neither is an accounting defect (no late receipts involved at admission time) nor a
recovery-state reset (the budget does not yet exist). Mechanism E (quota exhaustion
misclassified as throttling) is a *latent observability* limitation confirmed in W0.3 but
is NOT necessary for either reproduced RED; it is corrected in W3.6 as a truthful-
classification improvement, not as the controlling cause.

Disposition: **RESOURCE_ADMISSION_CAUSE_ISOLATED** for the minimum bounded contract
(logical + physical + deadline + quota classification).
