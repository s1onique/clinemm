# ACT-CLINEMM-SDK-AFV-01-C1 — Executable row matrix and qualification

QUALIFICATION_SUBJECT_HEAD=b3d985599121836c50f9c5429412b86443276325
QUALIFICATION_SUBJECT_TREE=d629c06aa2cc33fb051056e56ff0c20d576be1c8

## Supported route profile (gate-owned)
- name: vscode-vitest-base-sdk-route (SUPPORTED_ROUTE_PROFILE in factory/scripts/sdk-artifact-freshness.ts)
- config: apps/vscode/vitest.config.ts ; baseDir: apps/vscode
- requiredSpecifiers (complete coverage): @cline/shared, @cline/llms, @cline/agents (all verified compiled-dist)
- optionalClassified: @cline/core (verified source-direct: apps/vscode/src/test/cline-core-vitest-stub.ts)
- observation: the installed Vite (8.2.1, the instance Vitest 4.1.10 uses) config+pluginContainer resolver is observed; runner realpath must equal the resolved required artifact identity.
- other configs (c2-4-c-bridge, AA source-aliased, twqc01, atwr01, ...) are UNSUPPORTED / NOT_QUALIFIED; alternate config/base is refused before any build/witness.

## Row matrix (post-fix executed controls)
| Row | Status | Executed evidence |
| --- | --- | --- |
| G01 new generation vs old output | PASS | tests: G01 (pre-existing v1 dist + no-op builder -> BUILD_FAILED, dist removed as owned generated root, ok=false; valid builder -> FRESH_AFTER_REBUILD with new bytes; generation.cleanedOutputRoot recorded). Pre-fix RED: raw/01. Process-level: prerequisite refusal exits 3 without witness launch (run-sdk-qualified-witness.ts prerequisite_refused branch). |
| G02 required produced outputs | PASS | tests: G02 (declared types dist/index.d.ts missing -> BUILD_FAILED; complete builder -> requiredOutputs contains dist/index.d.ts and qualifies; symlinked dist root -> validateOwnedOutputRoot false + BUILD_FAILED 'symlink'). Real route positive: generation log lists required outputs for shared/llms/agents (raw/20). |
| G03 transitive dependency build conservation | PASS | incumbent AFV-03 preserved; tests: G03 (fa built status 0 then fb no-op -> BUILD_FAILED, buildLog [fa,fb], fa dist present, fb dist absent with exit 0). Real closure order shared->llms->agents built status 0 (raw/20 buildLog durations 2198/3167/1070 ms). |
| R01 required route closure | PASS | tests: R01 (caller narrowing to ['@cline/shared'] under profile -> UNSUPPORTED_ROUTE; unresolved required identity -> refusal, never diagnostic). Pre-fix RED: raw/01 F2. |
| R02 unsupported profile refusal | PASS | process-level: raw/10 unsupported profile exit 2 route_refused; raw/11 --config override exit 2 route_refused; Q02 test also covers argument_refused. Diagnostic-only is explicitly non-qualifying: raw/12 qualified=false diagnosticOnly=true. |
| R03 actual runner resolution and module identity | PASS | real route: raw/12 + raw/20 runnerObservations realpath == artifacts realpath for shared/llms/agents (matchesArtifact true x3). test R03: strict fixture positive matches; controlled benign divergence (pre plugin redirecting @cline/agents) -> RESOLUTION_MISMATCH, not qualified. |
| Q01 complete receipt and pre/post revalidation | PASS | receipt schema afv-freshness-receipt-v2 binds routeProfile, configDigest, runnerIdentity, baseDir, artifact fileSha256, sourceDirectFiles, generation, closure inputs/dist, buildLog. tests Q01: unchanged holds; config edit, artifact content change and source-direct change each invalidate. Real run: receiptDigest == postRunReceiptDigest (raw/20). |
| Q02 meaningful witness result validation | PASS | launcher requires vitest JSON reporter structured result, requested test file executed, passed>0, failed=0, exit 0, finite positive --expect-passed; witnesses report exact counts (raw/20: 3,7,11,12). tests Q02: bogus profile, route override, missing witness, non-positive expect-passed each exit 2 with no witness launched. |
| Q03 actual canonical integration | PARTIAL (INTEGRATION_PARTIAL) | No pre-existing central Factory/VTK qualification-receipt ingress exists to register against (grep: only factory/scripts/sdk-artifact-freshness* reference 'qualified'); the launcher is the sole path emitting qualified:true for the supported route and raw vitest is not labelled qualified. Not claimed as mandatory integration for historical VTK producers. |

## Real integrated witnesses (one fresh invocation, raw/20)
qualified=true, outcome=FRESH_AFTER_REBUILD, totalPassed=33, totalFailed=0
- HAA-01 parent tool-call-authority-c10: 3 passed (expected 3)
- HAA-01-C1 approval-revision-dispatch-correspondence: 7 passed (expected 7)
- HAA-01-C2 composite-decline-stop-result-correlation: 11 passed (expected 11)
- VTK-AA-01-C3-C3-C2-C2 approval-lifecycle: 12 passed (expected 12)

## Source gates on frozen subject (raw/02,30-34)
- bun test factory/scripts/sdk-artifact-freshness.test.ts: 15 pass / 0 fail, exit 0 (8 incumbent unchanged + 7 C1)
- factory/scripts tsc --noEmit: exit 0 (raw/33)
- apps/vscode bunx tsc --noEmit: exit 0 (raw/30, after protos present)
- apps/vscode bun run lint: exit 0 (raw/31)
- apps/vscode bun run check-types: exit 0 (raw/32)
- verify:repository-hygiene: PASS 21252 tracked paths, 0 ephemeral root fixtures, exit 0 (raw/34)

## Source delta (subject commit b3d9855991)
- factory/scripts/sdk-artifact-freshness.ts
- factory/scripts/run-sdk-qualified-witness.ts
- factory/scripts/sdk-artifact-freshness.test.ts
Production runtime, model, protocol, dependencies and defaults: unchanged (PRODUCTION_RUNTIME_DELTA=NONE_REQUIRED).

## Receipt scope and concurrency limitations
Local qualification integrity gate for a trusted checkout. No OS isolation, no adversarial supply-chain attestation, no cryptographic trust service, no all-runner support, no atomic concurrent-builder exclusion. Observed inconsistencies are refused. A gitignored artifact is not admitted by existence. Fresh-only semantics preserved (identical content on unchanged rebuilds is legitimate; generation provenance is demonstrated by owned-root preparation plus required-output verification, not by digest inequality).
