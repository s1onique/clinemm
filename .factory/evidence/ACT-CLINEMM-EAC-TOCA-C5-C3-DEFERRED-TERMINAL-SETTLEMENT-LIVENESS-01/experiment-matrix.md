# ACT-CLINEMM-EAC-TOCA-C5-C3 — Experiment Matrix

Qualification subject: HEAD `960ec34f5da5956fba1c5c2213065d849e4f130b` / tree `61e7956b3c650eb5e27d262c0f85fc58012cfff9`
Evidence class: REAL_PRODUCTION_SEAM (real host, real config builder, real AgentRuntime; only the
provider transport is scripted). Not LIVE.

| ID | Witness | Seam | Entry (RED) | Repaired (GREEN) |
| --- | --- | --- | --- | --- |
| C5C3-A | `deferred-terminal-settlement-commit-handoff.c5c3.probe.test.ts` | real `LocalRuntimeHost.startSession` -> `agentConfig` literal | `expected undefined to be [Function hook]` | PASS |
| C5C3-B | same | real `createAgentRuntimeConfig` | `expected undefined to be [Function hook]` | PASS |
| C5C3-C | same | real `createAgentRuntimeConfig` -> real `AgentRuntime.run` -> `notifyToolResultCommitted` | `expected vi.fn() to be called 1 times, but got 0 times` | PASS |
| control | same | no hook configured | absence preserved | PASS |
| regression | `agent-runtime-config-builder.test.ts` | builder unit suite | 16/16 | 16/16 |

## Receipts

| Receipt | Command | Exit | Result |
| --- | --- | --- | --- |
| `receipt-c5c3-red-vitest.log` | `cd sdk/packages/core && bunx vitest run src/runtime/host/deferred-terminal-settlement-commit-handoff.c5c3.probe.test.ts --config vitest.config.ts` (at ENTRY_HEAD) | 1 | 3 failed / 1 passed (4) — RED |
| `receipt-c5c3-green-vitest.log` | same (working tree with repair) | 0 | 4/4 GREEN |
| `receipt-c5c3-final-witness-vitest.log` | witness + builder test on committed subject `960ec34f` | 0 | 20/20 GREEN |
| `receipt-c5c3-final-typecheck.log` | `cd apps/vscode && bun run check-types` on `960ec34f` | 0 | PASS |
| `receipt-c5c3-final-hygiene.log` | `bun run verify:repository-hygiene` on `960ec34f` | 0 | PASS (18779 tracked paths) |

## Necessity / ablation

- The entry subject IS the baseline before the repair: RED was captured on unmodified ENTRY_HEAD
  (3/4 assertions fail), then the three forwarding edits were applied and the SAME witness passed
  4/4. Single-factor contrast: each of A (host literal) and B (builder) fails independently on entry;
  C fails because neither forwards the hook.
- No temporary diagnostics were added; none to remove.

## Not executed / limits

- W3 Dafny/VTK formal proof + correspondence: NOT EXECUTED (see terminal report).
- Full discriminator matrix D01-D09 and Q04-Q09 breadth: NOT EXECUTED beyond the witnesses above.
- Q14 operator dogfood/live qualification: NOT_EXECUTED (operator-only).
