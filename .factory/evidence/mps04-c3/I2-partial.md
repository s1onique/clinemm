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

## Honest effect on the ACT

I2 is an unfinished obligation. No exposure is claimed anywhere; the committed
work is a bounded, non-interfering observation seam only.
