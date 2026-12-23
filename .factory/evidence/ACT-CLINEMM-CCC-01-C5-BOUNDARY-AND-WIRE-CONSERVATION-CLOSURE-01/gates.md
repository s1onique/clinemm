# ACT-CLINEMM-CCC-01-C5 — EXACT-SUBJECT GATES AND BASELINES

All gates executed on committed C5 SUBJECT `ee858b475ea55ea8576e881596215210275bfdf4` / tree `793331fc425258cdfaea8c32728306e56c2feda7` (witness + tsconfigs). Logs in `gates/`. Node v26.0.0, Bun 1.3.14 (PATH `/opt/homebrew/bin`).

| Gate | Command | Exit | Result |
|---|---|---|---|
| C5 witness suite (G7, G1-CANONICAL, G4-POSITIVE, G4-EQUAL, G6, WIRE, PAIRING) | `cd apps/vscode && bunx vitest run --config vitest.config.ts src/sdk/ccc01c5.g7-boundary.witness.test.ts src/sdk/ccc01c5.g1-canonical.witness.test.ts src/sdk/ccc01c5.g4-positive-regeneration.witness.test.ts src/sdk/ccc01c5.g4-equal-values.witness.test.ts src/sdk/ccc01c5.g6-durable-ack.witness.test.ts src/sdk/ccc01c5.wire-variants.witness.test.ts src/sdk/ccc01c5.pairing-defects.witness.test.ts` | 0 | PASS 7 files / 8 tests (G1 has 2 tests) |
| C4 witness suite retained | `cd apps/vscode && bunx vitest run --config vitest.config.ts src/sdk/ccc01c4.successor.dispatch.witness.test.ts` | 0 | PASS 6/6 |
| C1+C2+C3 focused regression | `cd apps/vscode && bunx vitest run --config vitest.config.ts src/sdk/ccc01c1... src/sdk/ccc01c2... src/sdk/ccc01c3...` | 0 | PASS 4/4 |
| CMP06 durable-commit composition (G5/G6) | `cd sdk/packages/core && bunx vitest run --config vitest.config.ts src/runtime/host/local-runtime-host.cmp06-durable-commit-authority01.test.ts` | 0 | PASS 6/6 |
| extension typecheck (base project) | `cd apps/vscode && bunx tsc --noEmit -p tsconfig.json` | 0 | PASS (empty log) |
| C4 witness dedicated typecheck | `cd apps/vscode && bunx tsc --noEmit -p tsconfig.ccc01c4.json` | 0 | PASS (empty log) |
| C5 witness dedicated typecheck | `cd apps/vscode && bunx tsc --noEmit -p tsconfig.ccc01c5.json` | 0 | PASS (empty log; includes harness + 7 witnesses + C4 witness) |
| repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | 0 | PASS (25110 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths) |
| core typecheck | `cd sdk/packages/core && bunx tsc --noEmit -p tsconfig.json` | 2 | PRE-EXISTING baseline only: 113 diagnostics in the SAME 48 incumbent files as C4 baseline; file-set diff vs C4 = empty; 0 ccc01c5 diagnostics. Proven unchanged baseline, NOT called PASS. |

## tsconfig changes (honest)
- `apps/vscode/tsconfig.json`: added the C5 shared harness and seven C5 witness files to the incumbent deep-relative-witness exclude list (TS6059 rootDir, same as C1-C4).
- `apps/vscode/tsconfig.ccc01c5.json` (NEW): dedicated project extending `tsconfig.ccc01c4.json` with rootDir `../..`, owning static typecheck of the C5 harness + witnesses (positive type qualification).
- Existing `apps/vscode/tsconfig.ccc01c4.json` unchanged; C1-C4 witness sources unchanged.

## Baseline comparison evidence
C5 core typecheck: 113 `error TS` lines across 48 files; C4 evidence core baseline: 113 across 48; sorted file-set difference empty; `ccc01c5` diagnostics = 0. C4 recorded this as reported pre-existing baseline, not a success gate. No new attributable diagnostics or hidden exclusions.

## Formal receipt / TCB
No new formal campaign, no premise change, no production delta. C2 source-bound receipts and correspondence remain accepted (Dafny 4.11.0 reported kernel 68 verified / 0 errors, harness 2 verified / 27 rows, 13 aligned cases, 6/6 mutants); receipt file sha256 `7a35fc00ce43605bce95a3f518d504990f74e3e7f1799d93aaa538e7e5589ce4` unchanged and C2 SHA256SUMS 9/9 OK. The formal result remains an abstract bounded model with finite executable correspondence, not a proof of all TypeScript or OS durability, and does not fill uncovered cases silently.
