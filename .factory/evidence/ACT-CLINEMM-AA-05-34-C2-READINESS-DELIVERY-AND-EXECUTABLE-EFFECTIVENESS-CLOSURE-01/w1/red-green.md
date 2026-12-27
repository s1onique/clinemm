# AA-05-34-C2 — W1 early readiness delivery (RED / GREEN, bounded repair)

ACT: `ACT-CLINEMM-AA-05-34-C2-READINESS-DELIVERY-AND-EXECUTABLE-EFFECTIVENESS-CLOSURE-01`

Subject at RED: HEAD `02536d2e918d87528f8436311c8e8ddf5dc35e60` / tree
`39008e3e74c0759f7bad14f008eb6204ae60bc65` (the accepted C1 subject).

## Exact defect

C1 delivered the six-member catalog/consumer membership only. The operator
authorized verification produces a genuine context-bound observation in the
incumbent host provider, but the ONLY readiness projection is appended to a
`run_commands` **RESULT** (`appendToolchainDiagnosticLine` / the readiness
request at command completion). So the model could not see readiness until it
had already spent a discovery command. `createVscodeExtraTools` added no early
projection, guidance or registration.

## RED (reproduced, 1 failed)

Witness: `apps/vscode/src/sdk/aa0534c2.early-readiness-delivery.witness.test.ts`

Real seam driven: host-minted operator capability →
`createToolchainVerificationProducer().verify(...)` → real fixture `dafny`
→ real `createHostToolchainReadinessObservationProvider` →
real `createVscodeExtraTools(...)` → the model-visible tool surface read
**before any command**.

Observed (RED, exit 1):

```
FAIL src/sdk/aa0534c2.early-readiness-delivery.witness.test.ts
AssertionError: expected '[{"name":"run_commands","description": …}]' to contain 'tool=dafny'
```

The provider already held the accepted `dafny` observation
(`getObservations()` non-empty, `VERIFIED_AVAILABLE`, `recorded: true`), yet the
model-visible surface carried NO readiness at all — only the ordinary
`run_commands` description.

## GREEN (smallest incumbent read-only projection)

Production change (C2 delta only — membership is inherited from C1):

- `apps/vscode/src/sdk/vscode-run-commands-tool.ts`: export the EXISTING
  console roster constant `TOOLCHAIN_READINESS_REQUIRED_TOOLS` (unchanged
  members/order: `bun, bunx, node, npx, nix, dafny`). No roster change.
- `apps/vscode/src/sdk/vscode-runtime-builder.ts` (`createVscodeExtraTools`):
  when the host supplies `toolchainReadinessObservationProvider`, install a
  **getter** on the registered `run_commands` tool's `description` that appends
  a bounded, read-only readiness projection computed at read time through the
  incumbent `deriveContextBoundToolchainReadiness` +
  `formatToolchainReadinessStatusLines` over the incumbent provider's
  `getObservations()` with the host-selected context
  (`resolveToolchainVerificationContext(cwd)`).

Properties of the projection (as implemented):

- read-only, side-effect-free: only `getObservations()` is read; no probe, no
  subprocess, no authorization, no command dispatch, no authority amplification;
- reports the **host-selected execution context** readiness, which stays
  DISTINCT from the foreground/native launch readiness that remains fail-closed
  (`effectiveContextUnestablished`, AA-05-32 conserved — never promoted);
- the producer is never started here, so an absent observation is an explicit
  `UNKNOWN` row carrying the incumbent operator next step;
- emits only sanitized context labels, tool identities and bounded readiness
  tokens — never PATH, a personal path, raw producer output or a grant token.

Observed (GREEN, exit 0):

```
✓ src/sdk/aa0534c2.early-readiness-delivery.witness.test.ts (1 test) 138ms
Test Files  1 passed (1)
     Tests  1 passed (1)
```

## Conserved incumbent witnesses (re-run green)

```
✓ src/sdk/aa0534c1.dafny-toolchain-readiness.witness.test.ts (16 tests)
✓ src/sdk/aa0527c1.nix-toolchain-verification.witness.test.ts (17 tests)
Test Files  2 passed (2)
     Tests  33 passed (33)
```

## NOT executed in this cycle (honest residual)

- ablation A1 / A2 receipts (catalog-membership removal, early-edge disable),
- W2 paired F01..F07 friction panel (no measured paired request/approval totals),
- W3a Dafny verify/audit, W3b ten executable semantic mutants, W3c compiled strict
  correspondence and sensitivity controls,
- W4 lint / repository-hygiene / extension-typecheck gate receipts and the
  SHA256SUMS seal + independent readback.

`LIVE = NOT_OBSERVED`, `WAIT_REDUCTION = NOT_MEASURED`, installed artifact
UNBOUND.
