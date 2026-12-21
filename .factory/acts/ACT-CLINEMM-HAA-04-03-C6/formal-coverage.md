# ACT-CLINEMM-HAA-04-03-C6 — formal coverage map (honest, this pass)

This pass did NOT author the C6 Dafny model or the translated-oracle
correspondence. D1 is therefore NOT claimed. This file records, per contract,
what was executed at source/behaviour level and what remains for W3.

| Contract | What is qualified in THIS pass | Exact symbol / receipt | Remaining for D1 |
| --- | --- | --- | --- |
| L1 explicit required scope roster | Source contract + unit contract test; explicit exhaustive roster; absent-both / absent-one => unknown; changed-over-missing; compatible nonvacuity | `REQUIRED_SCOPE_DIMENSIONS`, `classifyScopeComparability`; `context-economics-bridge.haa0403c6.test.ts` (11/11) | Dafny totality / nonvacuity proof (W3) |
| L2 final surface correspondence | NOT qualified | — | Bind E3 to final client-side submitted surface + representation/version; unknown dims fail closed |
| L3 identity+surface+scope -> kernel decision | Kernel reused unchanged; pure kernel test re-run green | `classifyRequestSeries`; `context-economics-attribution.haa0403.test.ts` (17/17) | Dafny decision-conservation + nonvacuity for all branches |
| L4 submitted-vs-preparation separation | NOT qualified | — | Separate E2 observation from eligible E3 lineage |
| L5 predecessor truth / supersession / history loss | NOT qualified | — | Eviction/re-arm/supersession probes + proof |
| L6 bounded observer / privacy / noninterference | Partial: retained rows carry counts/ids/enums only; malformed profile OFF; C5-OBSERVER-1 re-run green | `haa0403c6-affected-witness-suites.log` | Bounded scratch resource proof; failure-boundary model |

## Predecessor kernel conservation

- E3 kernel `classifyRequestSeries` — UNCHANGED (reused).
- C5 binding/adversarial witnesses re-run green on this subject.
- Predecessor Dafny re-execution (C2 176/0, HAA-04-03 49/0, C5 100/0, 13 mutants,
  oracle runner) — NOT executed in this pass (W3 outstanding).

## Execution evidence class

SYNTHETIC_REAL only (deterministic offline provider transport; no network, no
paid inference, no credentials). No live qualification; VSIX not installed.
