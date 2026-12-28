# ACT-CLINEMM-MPS-04-C3 — I2 final adapter handoff (PARTIAL, not closed)

STATUS: PARTIAL — the I2 witness is NOT established. The `I2.md` artifact with
`I2-FINAL-SUBMISSION-WITNESS|WITNESS-EXECUTED` is deliberately NOT written,
because no executable production-seam witness of the host exposure decision
exists yet.

## What IS committed here (safe, green, producer-side)

The provider-SUBMISSION observation seam now exists in the agent runtime and is
bound to the provider-ATTEMPT identity, separate from preparation:

- `sdk/packages/shared/src/runtime/model-behavior-trace.ts`
  - new OPTIONAL sink channel `onProviderSubmission?`.
- `sdk/packages/agents/src/agent-runtime.ts`
  - `observeProviderSubmission(request)` — failure-isolated, producer-guarded
    (`if (!sink?.onProviderSubmission) return;` so no digest work happens when
    nobody listens), bounded (`maxToolResults = 64`,
    `maxDigestBytes = 1_048_576`, truncation counted, non-string bodies counted
    as UNDIGESTED rather than serialized into a look-alike digest).
  - it reports, per PROVIDER-VISIBLE `tool_result`, the originating
    `tool_use_id` and the SHA-256 of the EXACT content string bound for the
    provider — a digest of the exact bytes, not a length comparison.
  - called in `streamPreparedRequest` AFTER `this.modelRequestId =
    createUID("model_request", 21)` (attempt identity bound) and AFTER
    preparation/compaction/`beforeModel`/budget, i.e. at the real submission
    point — never at `observeProviderReady`, which is preparation only.
  - identity is carried by the incumbent `modelBehaviorTraceIdentity()`, so the
    payload keeps the preparation-vs-provider-attempt distinction.

### Observed checks (real receipts, this working tree)

```
~/.bun/bin/bunx tsc -p sdk/packages/agents/tsconfig.dev.json --noEmit   # exit 0, no diagnostics
~/.bun/bin/bunx tsc -p sdk/packages/shared/tsconfig.dev.json --noEmit   # exit 0, no diagnostics
```

## What is NOT done (exactly why I2 stays open)

1. The HOST-side exposure decision is not wired: nothing yet compares a recorded
   load (occurrence/tool-call id + delivered-material digest) against the
   submission-time `toolResults` digests, and nothing calls
   `recordSkillExposureRequest`. `skill-exposure-report.ts` still has no
   submission intake and `skillExposureObserverForSession` still drops
   `attemptId`/`loadId`.
2. The delivered-material digest lineage from I1 is currently only the
   instruction-body digest (`sha256(instructions)`); a submission-time digest is
   over the WHOLE provider-visible tool result string. Proving identical
   material therefore needs the recorded lineage to be over the exact delivered
   material bytes — this is a required correction before any exposure claim.
3. No executable production-seam witness through the real `AgentRuntime` with a
   deterministic `ScriptedModel` adapter (positive path + the negative paths:
   load-only, prepared-but-discarded, compacted/rewritten incl. equal-length
   change, duplicate callback, genuine later request, observer off/throw).
4. No coverage/omission classification at the handoff.

## Second committed tranche: delivered-material digest lineage + submission intake

SECOND-TRANCHE-COMMITTED
LINEAGE-TEST-3-PASSED

- `sdk/packages/core/src/extensions/config/user-instruction-plugin.ts`
  - `observedLoad` now carries `materialDigest` — SHA-256 of the EXACT material
    string the invocation DELIVERED (the string returned to the dispatcher),
    computed INSIDE the optional observer boundary (an observer-less run hashes
    nothing).
- `apps/vscode/src/sdk/skill-exposure-report.ts`
  - `skillExposureObserverForSession` now forwards `attemptId` / `loadId` to the
    accumulator (this closes the R06 "identity dropped at the sink" gap) and
    records a bounded PER-SESSION delivery lineage
    (bare tool-call id -> { version, materialDigest }).
  - NEW `recordSkillExposureSubmission(sessionId, providerAttemptId, toolResults)`:
    an exposure is recorded ONLY when a submission-time `contentDigest` equals
    the `materialDigest` of material this scope actually delivered (exact bytes).
    Equal length, a rewritten body, or a prepared-but-never-submitted request
    therefore yields NO exposure. Request identity is the provider attempt, so a
    genuine later attempt is its own request and a repeat is idempotent.

Observed receipt for the lineage assertion (extended I1 witness, same seam):

```
~/.bun/bin/bunx vitest run --root sdk/packages/core \
  src/extensions/config/__tests__/mps04c3-i1-composed-observer.test.ts

 ✓ src/extensions/config/__tests__/mps04c3-i1-composed-observer.test.ts (3 tests) 115ms
 Test Files  1 passed (1)
      Tests  3 passed (3)
```

New assertions executed there: `materialDigest === sha256HexUtf8(returnedMaterial)`
and `loadId === "<sessionId>\u0000<toolCallId>"`.

STILL NOT DONE (why I2 remains open): the PRODUCTION WIRING that connects the
runtime's `onProviderSubmission` observation to `recordSkillExposureSubmission`
(the session coordinator / task-control path), and the executable
production-seam witness through the real `AgentRuntime` with a deterministic
`ScriptedModel` adapter — positive plus all required negative paths. The
extension-side intake has no production-seam executable witness yet.

## Third committed tranche: extension sink wiring (I2b1)

SINK-WIRING-COMMITTED
EXTENSION-TSC-GREEN

- `apps/vscode/src/sdk/model-behavior-trace-runtime.ts`
  - imports `recordSkillExposureSubmission` from `./skill-exposure-report`.
  - the production `modelBehaviorTraceSink` now implements the OPTIONAL
    `onProviderSubmission` channel: it takes the runtime's submission-time
    `payload.toolResults` (`{ toolUseId, contentDigest }`) and forwards them to
    `recordSkillExposureSubmission(sessionId, modelRequestId ?? preparationRequestId, toolResults)`.
  - synchronous, failure-isolated (try/catch), never awaited — it can neither
    delay nor alter a provider request.
  - when the observation carries no `sessionId` or no attempt identity it does
    NOTHING: an unattributable observation is dropped rather than attributed to
    a guessed scope or identity.
  - guards `Array.isArray(payload.toolResults)` and returns early on an empty
    list, so the no-material case costs one array check.

Observed receipt:

```
~/.bun/bin/bunx tsc --project apps/vscode/tsconfig.json --noEmit   # exit 0, no diagnostics
```

NOTE (a real defect found and fixed in this tranche): the first version of the
handler passed `observation.sessionId` directly and FAILED to compile with
`TS2345: Argument of type 'string | undefined' is not assignable to parameter of
type 'string'`. The guard above is the fix.

## Honest effect on the ACT

I2 is an unfinished obligation. No exposure is claimed anywhere; the committed
work is a bounded, non-interfering observation seam only.
