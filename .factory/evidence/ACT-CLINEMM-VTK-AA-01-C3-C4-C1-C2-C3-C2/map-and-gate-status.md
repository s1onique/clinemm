# W3 — Map disposition, full AA guard status and gates (actual outputs)

## Map change (only RP-08 touched)

File `tools/formal-verification/verification/aa01c3c4c1.required-coverage.ts`
(sha256 before the ACT `78f3bad05d7c9b4fd4200df37795b342e6ab6bf5ceac43db1c25f4a4b149a341`).
Only the `RP-08-PENDING-CONSERVATION` entry changed:

- before: `disposition: "NOT_ESTABLISHED"`, `variants: []`, evidence
  "no concrete variant yet exercises pending conservation across eligible occurrences";
- after: `disposition: "VERIFIED_ACTUAL_GUARD"`, `variants: []` (no concrete killed mutant
  claimed), evidence = the governing guards, the masking argument, the executed joined witness
  (RP08-1/RP08-2, named assertions), the raw report/artifact/receipt references and the explicit
  limit (VERIFIED_ACTUAL_GUARD, NOT a killed concrete mutant; mutant/receipt join unresolved).

Map commit (commit 2): HEAD `8ef316ab1295e4eeb975bf59da04c119de725896` /
TREE `e3875052f084d05f353a6c59e34e103e487b0b22`.
All other protection entries, independent families (M01..M21, M-CAUSAL) and previous evidence
strings are byte-unchanged.

## Full AA guard status (fail closed, unchanged)

- The full AA01 guard remains **fail closed**: outstanding `NOT_ESTABLISHED` protections remain
  (RP-10, RP-13, RP-15..RP-21 et al.), proof families without a killed variant remain, and the
  canonical gate does not machine-verify a guard record (the same limit recorded for RP-14 M20b).
- RP-13 publication identity, SP-QUEUE-PROJECTION-JOIN and the machine-joined guard-receipt
  integration remain outstanding; nothing in this ACT claims the full AA qualification.
- Gate regression suite after the map change: `bun test tools/formal-verification/gate/vtk-qualify.test.ts`
  → 125 pass / 0 fail (raw log `gate-tests.log`, EXIT=0). RED controls asserting the canonical
  target is coverage-incomplete (including `AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY`) still pass.

## Gates executed for this host-only checkpoint (exact raw logs in this root)

| Gate | Command | Result | Log |
| --- | --- | --- | --- |
| dedicated authentic-queue witness | `apps/vscode: bun x vitest run --config vitest.config.aa01c3c3c4c1.ts` (run `rp08run1`, subject `36038dee`) | 12 total / 12 passed / 0 failed / 0 pending / 0 todo | `rp08-witness-report.json`, `rp08-witness-run.log` |
| gate regression suite (map touched) | `bun test tools/formal-verification/gate/vtk-qualify.test.ts` | 125 pass / 0 fail | `gate-tests.log` |
| repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | PASS, 20283 tracked paths, 0 ephemeral root fixtures, EXIT=0 | `repository-hygiene.log` |
| app changed-file lint | `apps/vscode: bun x biome lint src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1.authentic-queue-consumption.host.test.ts` | EXIT=0 (1 warning, 32 infos — non-null assertions are pre-existing in the file) | `biome-lint-changed.log` |
| extension typecheck | `apps/vscode: bun x tsc --noEmit` | EXIT=0, no diagnostics | `extension-typecheck.log` |

Conserved, NOT re-run (out of scope for this host-only checkpoint): the canonical final gate
(125/125 from the predecessor), paired projection/emitter suites, earlier mutation/proof gates and
the paired UI expansion.

## Explicit unresolved joins (not D1 prerequisites)

1. **M08 mutant/receipt join**: the dedicated authentic-queue config
   (`apps/vscode/vitest.config.aa01c3c3c4c1.ts`) is not a registered source-bound suite config in
   `aa01c3c4.production-mutants.roster.ts`, and the incumbent producer's `bindPhase` requires the
   load-trace plugin roles produced only by `vitest.config.aa01-agents-source.ts`. Binding this
   suite (or a core-source alias/load-trace extension) is a bounded registered harness extension
   that this ACT did not undertake; no mutant kill is claimed for M08.
2. **Machine-joined guard receipts** (RP-08 VERIFIED_ACTUAL_GUARD, RP-14 M20b): the canonical gate
   does not yet machine-verify a guard receipt; the local receipt
   `rp08-actual-guard-receipt.json` is a SCOPE-LOCAL executed receipt, not a canonical machine join.
3. **RP-13 publication identity** and **SP-QUEUE-PROJECTION-JOIN**: OUTSTANDING — the next ACT
   (RP-13 + SP-QUEUE-PROJECTION-JOIN) reuses this actual event artifact, the real host-frame
   producer and the real committed UI consumer/emitter. No projection machine join is claimed here.
