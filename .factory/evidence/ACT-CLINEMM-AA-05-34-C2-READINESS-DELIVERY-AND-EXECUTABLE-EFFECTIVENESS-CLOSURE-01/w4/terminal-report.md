# AA-05-34-C2 — terminal report (bounded residual)

ACT: `ACT-CLINEMM-AA-05-34-C2-READINESS-DELIVERY-AND-EXECUTABLE-EFFECTIVENESS-CLOSURE-01`
Date: 2026-12-27

## Terminal decision: **D2 — AA05_34_C2_BOUNDED_RESIDUAL_EXECUTION_OR_EFFECTIVENESS_GAP**

Not D1. Only W0 and W1 were executed in this cycle. W2, W3 and the W4
gate/seal/readback arms were NOT executed. No D1 claim is made.

## Identity

| Fact | Value |
| --- | --- |
| ENTRY HEAD | `02536d2e918d87528f8436311c8e8ddf5dc35e60` (C1 subject, clean) |
| ENTRY tree | `39008e3e74c0759f7bad14f008eb6204ae60bc65` |
| COMMIT (source + evidence) | `cff7ba0faec10754baae897d4cdb9ae773c0ddde` |
| COMMIT tree | `97a400aaf1dd5275cb85dc8a2165974211d081a6` |
| Working tree after commit | clean (`git status --short` empty) |
| Push | none |

## W0 — frozen 108-row corpus custody (DONE)

- Companion received in the admitted workspace:
  `~/Downloads/AA-05-34-frozen-workload-ledger-108.json`
- Byte-for-byte custody copy (exclusive create, never reserialised):
  `w0/frozen-AA05-34-workload-ledger-108.json`
- SHA-256 `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad`,
  196249 bytes — **MATCH**.
- 108 rows, 108 unique keys, `Y01`..`Y05` exactly once each,
  `denominators.per_cohort.Y = 5`, `per_cohort` sum = 108.
- Frozen 103-row prefix ledger present in the checkout matches
  `ab9b04c2fc7496bf7b35df8c9c5d2455e675a20cafe594cb00b84a696437347d` and has
  **0** semantic/field-order diffs against the first 103 rows.
- `CORPUS_DELTA = NONE`, denominator **108**. No append builder ran, no
  successor ledger created, no row reclassified.
- Reproducible check: `w0/validate-corpus-108.mjs` → `"admitted": true`,
  `"mismatches": []`, exit 0.

## W1 — early model-visible readiness delivery (RED → GREEN)

RED (real seam, before any command):

```
FAIL src/sdk/aa0534c2.early-readiness-delivery.witness.test.ts
AssertionError: expected '[{"name":"run_commands","description": …}]' to contain 'tool=dafny'
```

The provider held the accepted `dafny` observation, yet the model-visible
surface carried no readiness.

GREEN (smallest incumbent read-only projection):

- `apps/vscode/src/sdk/vscode-run-commands-tool.ts` — export the EXISTING
  consumer roster constant (members/order unchanged).
- `apps/vscode/src/sdk/vscode-runtime-builder.ts` — in
  `createVscodeExtraTools`, install a getter on the registered `run_commands`
  tool description that appends a bounded, read-only projection from the
  incumbent provider via `deriveContextBoundToolchainReadiness` /
  `formatToolchainReadinessStatusLines` over the host-selected context.
  Side-effect-free: only `getObservations()`; no probe, no subprocess, no
  authorization, no command dispatch. AA-05-32 `effectiveContextUnestablished`
  stays fail-closed (host-selected context readiness is DISTINCT).
- `apps/vscode/src/sdk/aa0534c2.early-readiness-delivery.witness.test.ts`
  (new C2 witness) → **1 passed**.

Conserved witnesses re-run: `aa0534c1` (16) + `aa0527c1` (17) → 33 passed.

Membership is inherited from C1 and is NOT counted as new C2 implementation.

## NOT executed (exact replayable residual)

1. **Ablations A1/A2** (catalog-membership removal; early-edge disable) and
   restore verification — no receipts.
2. **W2 paired friction panel** F01..F07 (no paired request/approval totals, no
   absolute deltas measured).
3. **W3a** Dafny verify + separate audit on selected contracts/new successor.
4. **W3b** ten executable semantic mutant families (M01..M10) with kills.
5. **W3c** compiled strict correspondence (D01..D16 + N01..N16 + early-delivery
   keys), typed field comparator and sensitivity controls.
6. **W4** scoped lint / repository-hygiene / extension-typecheck gate receipts,
   SHA256SUMS seal and independent checksum readback.

## Honest classifications

`LIVE = NOT_OBSERVED`, `WAIT_REDUCTION = NOT_MEASURED`, installed artifact
`UNBOUND`, live model adoption `NOT_OBSERVED`. AA-05-32 W02 A05 and AA-05-29
publication remain OPEN/PARKED. No package, no push, no GUI/dogfood.
