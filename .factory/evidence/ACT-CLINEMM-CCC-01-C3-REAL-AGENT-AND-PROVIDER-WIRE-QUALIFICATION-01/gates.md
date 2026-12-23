# ACT-CLINEMM-CCC-01-C3 — EXACT-SUBJECT GATES

All gates executed on the C3 subject tree (test files + tsconfig exclusion). Logs in `gates/`.

| Gate | Command | Exit | Result |
|---|---|---|---|
| repository-hygiene | `bun factory/scripts/check-repository-hygiene.ts` | 0 | PASS (25002 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths) |
| extension typecheck | `cd apps/vscode && bunx tsc --noEmit -p tsconfig.json` | 0 | PASS (no diagnostics) |
| core typecheck | `cd sdk/packages/core && bunx tsc --noEmit -p tsconfig.json` | 2 | PRE-EXISTING baseline failures only; **0 ccc01c3 diagnostics** (see below) |
| C3 W0 probe | `cd sdk/packages/core && bunx vitest run --config vitest.config.ts src/runtime/config/ccc01c3.w0.provider-seam-admission.test.ts` | 0 | PASS 1/1 |
| C3 G1 + G1-WIRE | `cd apps/vscode && bunx vitest run --config vitest.config.ts src/sdk/ccc01c3.integrated.dispatch.witness.test.ts` | 0 | PASS 2/2 |
| C1 witness regression | `ccc01c1.resume-sanitizer-continuity.witness.test.ts` | 0 | PASS 1/1 |
| C2 witness regression | `ccc01c2.resume-loader.witness.test.ts` | 0 | PASS 1/1 |
| provider-reasoning-session-restore (compat baseline) | `sdk/packages/core/src/runtime/config/provider-reasoning-session-restore.test.ts` | 0 | PASS 14/14 |
| c1 persistence (compat baseline) | `sdk/packages/core/src/runtime/host/local-runtime-host.compaction-continuity01.c1.persistence.test.ts` | 0 | PASS 1/1 |

## Core typecheck nuance (honest)
`sdk/packages/core` `tsc` exits 2 with 113 errors ALL in pre-existing incumbent test files
(e.g. `bash.supervised.bash-startup-env.test.ts`, `compaction.token-evidence-capture01.test.ts`,
`session-runtime-orchestrator.tool-outcome-hook.tes02.test.ts`). `grep ccc01c3` over the log
→ NO C3 diagnostics. This ACT adds only a new diagnostic-free core test file; it modified no
core production source. The owning extension gate (`apps/vscode`) is exit 0.

## tsconfig change
`apps/vscode/tsconfig.json`: added `src/sdk/ccc01c3.integrated.dispatch.witness.test.ts` to the
existing deep-relative-witness `exclude` list, following the incumbent ccc01c1/ccc01c2 entries.
Justified by the same TS6059 rootDir rule (the witness reaches real core source via
`../../../../sdk/packages/core/src/...`). No other exclusions added; no production source changed.

## Formal receipt / F1–F6
No new formal kernel campaign (not required). The C2 formal receipts remain the source-bound
acceptance for the PrefixIdentity model (kernel 68/0, harness 2/27 rows, 13 aligned cases,
6/6 mutants). No premise (F1–F6) was changed by C3 (PRODUCTION_DELTA=NONE; no new real
counterexample). C3 did not re-run the Dafny campaign.

## Custody of the frozen predecessor evidence
C1 SHA256SUMS 13/13 OK; C2 SHA256SUMS 9/9 OK (verified at entry, unchanged).
