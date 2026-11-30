# ACT-CLINEMM-TWL-LIVE-REQUEST-DELIVERY-DISCRIMINATOR-01 — W4 bounded repair

## The defect

`SdkSessionConfigBuilder.build` — the seam `SdkTaskStartCoordinator.initTask`
actually uses — REPLACED `config.hooks` with a freshly constructed incumbent
bag. The TWL composition that `buildSessionConfig` had applied to its own bag
was discarded before the runtime saw it, so the mandatory
`[TWL ACTIVE OBJECTIVE]` instruction had no production consumer. The incumbent
operator checkpoint kept working, which is exactly the live population: 18
identical 355-byte final user messages, no active-objective instruction.

## The correction (single authority, applied at both seams)

NEW `apps/vscode/src/sdk/task-work-ledger/before-model-composition.ts`

- `composeTaskWorkLedgerBeforeModel(hooks)` — the ONE place that wraps a bag's
  `beforeModel` with the ledger contributions (scheduling notice + active
  objective), as bounded appends after the incumbent result.
- IDEMPOTENT via a `taskWorkLedgerBeforeModelComposed` marker, so the builder
  applying it to a bag the factory already composed cannot double-inject the
  instruction or consume the notice twice.
- Failure-isolated: a throwing renderer returns the incumbent result.

`apps/vscode/src/sdk/cline-session-factory.ts`
- the inline wrapper is replaced by `composeTaskWorkLedgerBeforeModel(baseAgentHooks)`.

`apps/vscode/src/sdk/sdk-session-config-builder.ts`
- the bag that becomes EFFECTIVE is now
  `composeTaskWorkLedgerBeforeModel(buildAgentHooks(...))`.

Nothing else changed: no scheduler, no completion protocol, no mutation
authority, no Elm transition, no renderer text, no prompt text.

## Necessity (revert only the correction)

`02-necessity-revert-correction.txt` — with ONLY the builder composition
reverted (factory change kept), the witness returns to RED:

```
× LIVE-RD-01   × LIVE-RD-02   ✓ LIVE-RD-03   × LIVE-RD-04   ✓ LIVE-RD-05
Tests  3 failed | 2 passed (5)
```

`01-red-witness.txt` — the full 8-test witness against the UNMODIFIED production
tree (both source edits stashed):

```
× LIVE-RD-01   × LIVE-RD-02   ✓ LIVE-RD-03   × LIVE-RD-04
✓ LIVE-RD-05   ✓ LIVE-RD-06   ✓ LIVE-RD-07   ✓ LIVE-RD-08
Tests  3 failed | 5 passed (8)
```

## The qualified request boundary

`config.hooks.beforeModel` of the `CoreSessionConfig` returned by
`SdkSessionConfigBuilder.build` — i.e. the exact object
`VscodeSessionHost.prepareStartSessionInput` hands to the local runtime as
`localRuntime.hooks` (vscode-session-host.ts:552-554). The witness invokes that
function with a real `AgentBeforeModelContext` and asserts on the returned
message projection: the PROVIDER-BOUND request, not a summary and not the wire.

EVIDENCE CLASS: REAL_PRODUCTION_SEAM (real builder, real factory, real incumbent
hook bag, real host-owned ledger binding, real request projection). NOT an
installed-extension LIVE observation, and NOT a serialized-wire qualification.
