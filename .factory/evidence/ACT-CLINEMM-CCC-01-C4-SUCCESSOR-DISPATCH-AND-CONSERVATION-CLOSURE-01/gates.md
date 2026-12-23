# ACT-CLINEMM-CCC-01-C4 — EXACT-SUBJECT GATES

All gates executed on the C4 subject tree (witness source + tsconfig exclusion + dedicated tsconfig). Logs in `gates/`.

| Gate | Command | Exit | Result |
|---|---|---|---|
| C4 witness (G1, G1-SENSITIVITY, G1-WIRE, G2, G3, G4) | `cd apps/vscode && bunx vitest run --config vitest.config.ts src/sdk/ccc01c4.successor.dispatch.witness.test.ts` | 0 | PASS 6/6 |
| C1+C2+C3 witness regression | `cd apps/vscode && bunx vitest run --config vitest.config.ts src/sdk/ccc01c1... src/sdk/ccc01c2... src/sdk/ccc01c3...` | 0 | PASS 4/4 |
| CMP06 durable-commit composition (G5/G6) | `cd sdk/packages/core && bunx vitest run --config vitest.config.ts src/runtime/host/local-runtime-host.cmp06-durable-commit-authority01.test.ts` | 0 | PASS 6/6 |
| extension typecheck (base project) | `cd apps/vscode && bunx tsc --noEmit -p tsconfig.json` | 0 | PASS (no diagnostics; empty log) |
| C4 witness dedicated typecheck | `cd apps/vscode && bunx tsc --noEmit -p tsconfig.ccc01c4.json` | 0 | PASS (no diagnostics; positive type qualification of the C4 witness, not only an exclusion) |
| repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | 0 | PASS (25035 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths) |
| core typecheck | `cd sdk/packages/core && bunx tsc --noEmit -p tsconfig.json` | 2 | PRE-EXISTING baseline only: 113 diagnostics in the SAME 48 incumbent test files as the C3 baseline log (file-set diff C3 vs C4 = empty); 0 ccc01c4 diagnostics. Proven unchanged baseline, not called PASS. |

## tsconfig change (honest)
- `apps/vscode/tsconfig.json`: added `src/sdk/ccc01c4.successor.dispatch.witness.test.ts` to the incumbent deep-relative-witness `exclude` list (TS6059 rootDir, same as ccc01c1/2/3).
- `apps/vscode/tsconfig.ccc01c4.json` (NEW): dedicated project with `rootDir: "../.."` that OWNs the witness static typecheck; exit 0 closes the C3 gap ("a successful extension typecheck does not independently establish that an excluded witness typechecks").

## Formal receipt / TCB
No new formal campaign. C2 receipts remain the source-bound acceptance (Dafny 4.11.0, kernel 68 verified / 0 errors, harness 2 verified / 27 rows, 13 aligned cases, 6/6 mutants). No premise (F1–F6) changed; C4 PRODUCTION_DELTA = NONE means the modelled canonical prefix semantics and the accepted C1 guard are untouched. The theorem remains an abstract bounded model with finite executable correspondence, not a proof of the whole runtime.
