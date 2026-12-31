# ACT-CLINEMM-TDI-01-C2 — W2 composition evidence

TDI01C2_COMPOSITION_SHARED_BINDING_RED

## R-C2-02 — EXECUTED RED at the REAL host/session construction boundary

Defect P0.2: `VscodeSessionHost` builds the fixed host-verification
execution-environment provider with provenance `default-ambient`
(`vscode-session-host.ts:1292-1294`) REGARDLESS of the host's configured
trusted toolchain selection. The fixed verification route and the managed
receiving path therefore do not share one authoritative configuration
identity, so a configured selection cannot discriminate the route the fixed
check actually measured.

Witness: `apps/vscode/src/sdk/__tests__/tdi01c2.composition-shared-binding.witness.test.ts`

It drives the REAL `VscodeSessionHost.create` and the REAL production prepare
seam (`applyToStartSessionInput`) with a CONFIGURED trusted selection (a
pinned requirement over a provisioned ephemeral `node` shim), using the same
focused module mocks the incumbent `vscode-session-host.test.ts` uses. It does
NOT inject a configured provider into the host — it OBSERVES the provider the
host itself hands to the tool layer through the real
`createVscodeExtraTools(mcpHub, options)` call.

Runner: repository Vitest (`apps/vscode`), config `vitest.config.ts`.

    bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
      src/sdk/__tests__/tdi01c2.composition-shared-binding.witness.test.ts

Result on the committed ENTRY subject: exit 1, 1 failed.

    AssertionError: a CONFIGURED selection must give the shared environment
    CONFIGURED provenance ... expected 'default-ambient' to be 'configured'

This is an actually-executed RED at the composition boundary — not a source
scan. It replaces the earlier structural corroboration for R-C2-02.

## Still owed

R-C2-01 (the trusted selection reaching the real controller → lifecycle →
`VscodeSessionHost.create` chain; `SdkController.ts:3563` constructs
`SdkSessionLifecycle` with no `trustedToolchainSelection` key) is NOT yet an
executed RED. The repair that makes this witness GREEN is NOT applied.
