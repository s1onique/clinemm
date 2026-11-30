# ACT-CLINEMM-TWL-LIVE-REQUEST-DELIVERY-DISCRIMINATOR-01

- PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
- Authority: native FWL (`.leamas/ledger`)
- DOGFOOD_SOURCE_HEAD: `550fb7d60587c5d414108b71f093846c5659c268`
- ENTRY HEAD (discovered): `550fb7d60`
- LIVE_SESSION: `1796080848682_2jbcm` · RUN_ID: `run_GHyaweae` · MODEL: `qwen3.8-flash-next-q2_0`
- Terminal disposition: `PASS_LIVE_REQUEST_DELIVERY_REPAIRED`
- REC-06 acceptance: **pending** (unchanged by this ACT)
- Out of scope, by instruction and unchanged: scheduler, completion protocol,
  mutation authority, Elm architecture, quantum size, prompt policy, the TWL
  kernel, and the separate P1 observation that checkpointing alone does not
  relinquish ownership.

## Objective

Identify — and, if reproduced, repair — the FIRST production boundary at which
the TWL active-objective instruction becomes absent, altered or unavailable.
Primary epistemic purpose: causal discrimination and a bounded integration
repair. No prompt text was added as compensation.

## W0 — frozen live evidence

The live population (74 AI SDK prompt summaries; 54 final tool messages; 20
final user messages; 18 identical 355-byte final user messages recurring every
four iterations; maximum final user message 363 bytes; recurrence surviving the
compaction boundary between iterations 39 and 40) is treated as frozen operator
evidence. The session artifact is not present in the local CLINE data
directories and is NOT committed: it remains outside the repository and
credential-bearing evidence is preserved read-only. The recurring content
fingerprint `81a432d991293e6399e7bf5202e521c0c2e0eec2eef47518545e0765129705d2`
is recorded, not recomputed (the live checkpoint text is unavailable locally).

## W1 — effective production hook ownership

The ordinary fresh-task path was traced end to end. FINDING: `SdkSessionConfigBuilder.build`
line 48 REPLACED `config.hooks` with a freshly constructed incumbent bag,
discarding the TWL composition `buildSessionConfig` had applied. The effective
hook bag therefore contained only the incumbent file-hook adapter (prime +
operator checkpoint) — which is exactly why the live session shows the incumbent
355-byte checkpoint recurring and no active-objective instruction.

The previously qualified connected witness drives `buildSessionConfig` DIRECTLY
and installs `config.hooks` on a `LocalRuntimeHost` it constructs itself, so it
could not observe the replacement; the builder's own unit test mocked the factory
and asserted the replacement as expected behaviour.

## W2/W3 — the failing boundary

Hook INVOKED; identity PRESENT; registry binding PRESENT; active item PRESENT;
ledger not suspended/terminal; renderer HEALTHY — the instruction is simply not
composed onto the bag the runtime invokes. At the effective seam `beforeModel`
returned `undefined`: absence of the bytes, not of the marker in a summary.

The recurring 355-byte message is identified as the incumbent operator checkpoint
by its executable signature (one byte-identical user-role append per milestone,
period = interval) per `LIVE-RD-08`. The exact live bytes could not be compared
because the live configuration is unavailable; that limit is recorded, not papered over.

## W4 — bounded repair

NEW `apps/vscode/src/sdk/task-work-ledger/before-model-composition.ts` is the ONE
authority that composes the ledger contributions onto a hook bag's `beforeModel`.
It is IDEMPOTENT (marker), append-only and failure-isolated. Both configuration
seams apply it: the factory (its own bag) and `SdkSessionConfigBuilder.build` (the
bag that becomes EFFECTIVE).

Necessity demonstrated by reverting ONLY the builder composition
(`02-necessity-revert-correction.txt`): the delivery witnesses return to RED while
the checkpoint and idempotency controls stay green.

## W5 — conservation

47 affected-suite tests, 168 TWL kernel tests and 5 real-`LocalRuntimeHost`
connected-bridge tests pass; `tsc --noEmit` is clean; `biome lint` is clean over
the six touched files. No scheduling, completion, assurance, mutation-authority
or Elm behaviour changed. See `07-conservation.md`.

## W6 — handoff

Qualified request boundary: the `CoreSessionConfig.hooks.beforeModel` returned by
`SdkSessionConfigBuilder.build` — the object `VscodeSessionHost` hands to the local
runtime as `localRuntime.hooks`. Evidence classes distinguished:

- SOURCE qualification: the seam inventory above.
- REAL PRODUCTION-SEAM execution: `twl-live-request-delivery.discriminator01.test.ts`.
- SERIALIZED REQUEST qualification: NOT performed (no wire capture claimed).
- ACTUAL INSTALLED-EXTENSION LIVE observation: NOT performed; NOT claimed.

No VSIX was packaged. No improvement in live-model adherence is claimed. No
temporary instrumentation was added and therefore none remains to remove.

## Evidence index

`.factory/evidence/ACT-CLINEMM-TWL-LIVE-REQUEST-DELIVERY-DISCRIMINATOR-01/`

| File | Content |
| --- | --- |
| `00-recon.md` | W0–W3 sealed recon, seam inventory, discriminations |
| `01-red-witness.txt` | 8-test witness against the UNMODIFIED production tree |
| `02-necessity-revert-correction.txt` | RED restored by reverting only the correction |
| `03-green-witness.txt` | witness + affected suites: 47 passed |
| `04-conservation-kernel.txt` | 15 TWL kernel suites: 168 passed |
| `05-connected-bridge-witnesses.txt` | real `LocalRuntimeHost` bridges: 5 passed |
| `06-typecheck.txt` | `tsc --noEmit` exit 0 |
| `07-conservation.md` | control-by-control conservation matrix |
| `09-repair.md` | the correction, necessity, qualified boundary |
| `10-final-report.md` | handoff |
