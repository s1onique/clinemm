# ACT-CLINEMM-TWL-LIVE-REQUEST-DELIVERY-DISCRIMINATOR-01 — 10 final report

TERMINAL DISPOSITION: `PASS_LIVE_REQUEST_DELIVERY_REPAIRED`

## What was established

1. **The first failing production boundary is hook-bag ownership at session
   configuration**, not the ledger, not the identity join, not the renderer and
   not prompt policy: `SdkSessionConfigBuilder.build` replaced the
   TWL-composed `config.hooks` with a freshly constructed incumbent bag.
2. The renderer and the incumbent hook were both healthy: the identical
   composition delivers `[TWL ACTIVE OBJECTIVE]` when invoked through the factory
   seam (`LIVE-RD-02a`) and delivers nothing at the effective seam before the
   repair (`01-red-witness.txt`).
3. The incumbent checkpoint (the live recurring 355-byte user message) kept
   working throughout — reproducing the observed population (checkpoint present,
   instruction absent).

## What was repaired

One integration seam: a single idempotent composer
(`task-work-ledger/before-model-composition.ts`) applied at BOTH configuration
seams, so whichever bag is EFFECTIVE carries the instruction exactly once.
Nothing else was touched.

## What is NOT claimed

- Not a live installed-extension observation: the qualified boundary is the
  provider-bound request (`config.hooks.beforeModel` output), not the wire.
- Not an improvement in live-model adherence.
- Not REC-06 acceptance: acceptance remains pending.
- The exact live 355-byte checkpoint body could not be byte-compared (the live
  configuration is not available locally); the cadence/role/uniqueness signature
  is established executably instead.
- Compaction-transparency is CONSTRUCTIVE here (the instruction is re-derived
  from committed state on every request); it is not re-observed live.

## Regressions

None. Baseline failures in `cline-session-factory.test.ts` (46) and
`vscode-session-host.test.ts` (13) are pre-existing and identical before and
after (both re-measured with the source edits stashed); they are caused by the
base vitest `@cline/core` stub, which was deliberately not widened.
