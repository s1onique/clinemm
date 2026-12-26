# ACT-CLINEMM-AA-05-32-C2-WITNESS-FIRST-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-CORRESPONDENCE-CLOSURE-01

Date: 2026-12-26
Status: **D2 AA05_32_C2_PARTIAL_EXACT_REOPEN_REQUIRED** (partial; explicit reopen required)
PRODUCTION_DELTA=NONE · FROZEN_DENOMINATOR=98 · Production repair NOT authorized

## W0 — custody, conservation, route preflight (EXECUTED, EXIT=0)
- Entry HEAD `8702cd38420d9433867585761279296a4a7a1490`, tree
  `4e51b8f70a03088e70cd370c3a58141f79ca209a`, branch `main`, porcelain CLEAN.
- All 8 frozen artifact digests match the mission's expected SHA-256 exactly.
- Sealed manifests re-hashed from repo root against current committed bytes:
  **PARENT 16/16 OK, C1 19/19 OK**. No ledger rewrite/appends; predecessor
  evidence, models, harnesses and the historical D2 untouched.
- Route resolved ANEW for this checkout (`clinemm-fourth`, not C1's `clinemm`):
  pinned Node → v22.22.3, Dafny 4.11.0, Python 3.12.14, incumbent
  `node_modules/vitest/vitest.mjs` + `apps/vscode/vitest.config.ts`.
  **Pinned Bun 1.4.2 ABSENT** (off-path 1.4.4 only — not a substitute).
  Evidence: `w0/preflight.sh`, `w0/preflight.log`.

## W1 — direct execution-context DI witness (EXECUTED — first new discriminator)
New ACT-owned witness
`apps/vscode/src/sdk/aa0532c2.execution-context-and-exact-output-retention.witness.test.ts`
drives the REAL seam chain: `createToolchainVerificationProducer` (whose
`runFixedCheck` is the incumbent `execFile(shell:false)` fixed-check boundary) →
`mintOperatorToolchainVerificationAuthorization` →
`createHostToolchainReadinessObservationProvider` →
`deriveContextBoundToolchainReadiness`, plus `deriveToolchainFailureDiagnostic`.

Effective child environment is MEASURED, not assumed: each environment's PATH
points at a DIFFERENT inert `/bin/sh` fixture dir whose `node` script appends a
line to its own `start.log` and prints a distinguishable identity
(`v1.2.3-ambient` / `v1.2.3-configureda` / `v1.2.3-configuredb` / `v1.2.3-failing`).
No process-global environment mutation: the AMBIENT fixture is reachable only
through the runner's inherited PATH; configured environments are ordinary values
through the producer's own `resolveChildEnvironment` seam. Fixtures test-owned
and cleaned; provenance in `w1/fixture-provenance.txt`.

Executed on committed subject `5f641c063739bf2eebdbac36a917a2be3e558b66`:
**33/33 tests, VITEST_EXIT=0**, 33 `AA0532C2_OBS` rows
(`w1/w1-observed-rows.txt`), route `w1/run-w1-witness.sh`, log `w1/w1-witness.log`.

**Measured RED (W01)**: `resolveChildEnvironment` THROWING collapses to
`undefined`; `execFile` inherits the AMBIENT environment; a different child
starts, and the observation is still recorded against the DECLARED context:
- `w1d-throwing-resolver`: `executed=true outcome=VERIFIED_AVAILABLE recorded=true
  intakeDelta=1 consumerReadiness=KNOWN_AVAILABLE ambientStarts=1 configuredStarts=0`
- identical for `w1d-undefined-resolver` and `w1d-absent-resolver`
- otherwise-identical CONTROL `w1d-explicit`: `ambient:0,configured-a:1,configured-b:0`
- distinct controls (resolveContext failure is NOT this case):
  `w1d-context-refusal-control` / `w1d-context-undefined-control` →
  `executed=false reason=context_unavailable`, **0 starts** in every fixture.

**Measured RED (W1-C equal-label)**: identical declared labels
(`vscodeTerminal` / `pkg:inert-a` / `cfg:rev-c2`) with different bound
environments produce different actual children (`configured-a:1` vs
`configured-b:1`) but an **IDENTICAL verdict** (`KNOWN_AVAILABLE` /
`TRUSTED_OBSERVATION_OBSERVED_AVAILABLE`, `identicalVerdict=true`). Negative
control: different package → `UNKNOWN` / `WRONG_PACKAGE`.

W1-A (diagnostic), W1-B (producer/provider/consumer incl. absent + failed child,
attempt != start), W1-E (stale, wrong revision, owner replaced/revoked, context
invalidation, disposal, stale intake) measured. W1-F covers the producer's OWN
generated admission decisions (5 refusals, all `totalStarts=0`) and readiness not
manufacturing admission. Full classification: `w1/w1-classification.txt`.
