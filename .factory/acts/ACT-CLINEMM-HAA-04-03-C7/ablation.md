# ACT-CLINEMM-HAA-04-03-C7 — RED / GREEN / CAUSAL ABLATION

Two production defects were reproduced with a real-route discriminator and
repaired at the incumbent callsite. Each repair was then ABLATED (the original
behaviour restored in a disposable edit) and the corresponding witness was
re-run RED; restoring the exact corrected bytes restored GREEN.

## Repair 1 — PHYSICAL ADMISSION MUST PRECEDE THE SUBMISSION OBSERVATION

File: `sdk/packages/agents/src/agent-runtime.ts` (`openTaskLifecycleStream`).
Bounded move: `this.enforcePhysicalAdmission()` now runs BEFORE
`this.observeProviderRequestSubmitted(request)`; the admission decision, its
charging cardinality and the transport call are unchanged.

Witness: `sdk/packages/agents/src/agent-runtime.haa0403c7-submission-admission-ordering.test.ts`
(REAL `AgentRuntime`, REAL task-scoped `ResourceAdmissionEnvelope`, scripted
offline adapter spy, trace-sink observation spy).

| Step | Fixture | Observed |
| --- | --- | --- |
| RED (incumbent ordering, ablated) | `maxPhysicalAttempts: 2`, retryable failures | `model.requests = 2` (actual adapter invocations) but **3** `onProviderRequestSubmitted` emissions → `AssertionError: expected 3 to be 2`. The DENIED third attempt emitted a submission-looking observation although the adapter was never invoked. |
| GREEN (repaired ordering) | same fixture | `requests = 2`, `submissions = 2`, distinct `modelRequestId` per submission. 3/3 tests pass. |
| CONTROL `C7-CONTROL-PHYSICAL-1` | admitted success | 1 invocation / 1 observation (post-invocation outcomes do not duplicate). |
| CONTROL `C7-CONTROL-PHYSICAL-2` | non-retryable provider error AFTER invocation | 1 invocation / 1 observation (an invocation that fails afterward is still an invocation). |

Ablation receipt (executed): reverting the two calls to the incumbent order
reproduced the exact assertion `expected 3 to be 2`; restoring the corrected
bytes produced `Tests 3 passed (3)`.

## Repair 2 — EVALUATED PREPARATION IS NOT A SUBMITTED REQUEST

File: `sdk/packages/core/src/observability/context-economics-preparation-capture.ts`.
Bounded correction: `observePreparationAttribution` retains ONLY the E2 stage
record (E3 fields `unknown`, `submitted: false`, predecessor scratch NOT
advanced) and indexes the preparation in a bounded pending map by the EXACT
`(sessionId, preparationRequestId)` pair. The new
`observeSubmittedRequestLineage` binds ONE ELIGIBLE submission observation to a
pending preparation, is idempotent per certified attempt, conserves distinct
retry attempts without a second E2 row, compares the FINAL whole-client
representation (`equal` / `differs` / `unknown`) and advances the SUBMITTED
predecessor scratch ONLY there. The TDP dispatch-attribution sink
(`apps/vscode/src/sdk/task-work-ledger/dispatch-attribution-runtime.ts`,
`observeDispatchFromProviderSubmission`) forwards only a CERTIFIED attempt.

Witness: `apps/vscode/src/sdk/__tests__/haa0403c7-final-submission-lineage.witness.test.ts`
(REAL activation authority, REAL `SessionRuntime` beforeModel preparation path,
REAL `AgentRuntime`, REAL `TDP03_DISPATCH_ATTRIBUTION_SINK` + delegation spy,
REAL archive ZIP readback).

| Step | Ablated (incumbent preparation-time lineage advance) | Repaired |
| --- | --- | --- |
| ROW1 admitted submission | `AssertionError: expected 'observed' to be 'none'` (the classification was taken at preparation, not submission) | 1 preparation row, `submitted=true`, `predecessor=none`, `classification=first-observation` |
| ROW2 stopped preparation | `AssertionError: expected 'none' to be 'unknown'` — the evaluated (never dispatched) preparation was classified `first-observation` and became the predecessor | evaluated row stays `submitted=false`, `classification=unknown`; the next real submission is `first-observation` (`predecessor=none`) |
| ROW3 retry ceiling | `expected 'observed' to be 'unknown'` | denied preparation `submitted=false` / `classification=unknown`; emitted eligible identities equal the 2 actual invocations |
| ROW4 later transform | `expected 'same' to be 'distinct'` | FINAL fingerprint differs → `finalRepresentationRelation=differs`, `surface=unknown`, `classification=unknown` (never append/replaced) |
| ROW5 identity/replay | `expected 'unknown' to be 'first-observation'` | absent/foreign/conflicting identity cannot join; duplicate idempotent; distinct attempt adds no E2 row; evicted pending cannot invent a relation |
| ROW6 observer OFF/FAULT | passes in both (non-interference) | passes |

Ablation receipt (executed): `5 failed | 1 passed (6)`; restoring the corrected
bytes produced `6 passed (6)`.

## Regression after both repairs (executed)

- `haa0403c3-dogfood-activation-and-projection.witness.test.ts` — 6 passed
- `haa0403c4-dispatch-identity-binding.witness.test.ts` — 2 passed
- `haa0403c5-binding-adversarial.witness.test.ts` — 7 passed
- `haa0403c6-final-surface-lineage.witness.test.ts` — 2 passed (one expectation
  updated: the C6 message-prefix `surface=equal` is replaced by the FINAL
  whole-representation relation `finalRepresentationRelation=differs` and gate
  `surface=unknown`; documented in the test as the C7 CONTRAST)

## Test-expectation change (measured old semantics were wrong)

ONLY `haa0403c6-final-surface-lineage.witness.test.ts` line ~291 changed:
`expect(r2.surface).toBe("equal")` → `expect(r2.finalRepresentationRelation).toBe("differs")`
+ `expect(r2.surface).toBe("unknown")` + `submitted === true` assertions. The
incumbent C6 classifier (`classifyScopeComparability`,
`classifyGatedRequestSeries`) was NOT rewritten; the changed expectation is the
C7 semantics: submitted lineage compares the AUTHORITATIVE FINAL client
representation, not the earlier message-prefix projection.
