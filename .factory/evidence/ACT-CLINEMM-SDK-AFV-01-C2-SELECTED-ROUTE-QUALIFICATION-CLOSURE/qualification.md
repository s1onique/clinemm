# ACT-CLINEMM-SDK-AFV-01-C2 — Executable row matrix and qualification

QUALIFICATION_SUBJECT_HEAD=eee2aaa0c33688e09ce40703d1d46c2716b2c853
QUALIFICATION_SUBJECT_TREE=c968cbc9dc8d72e699542c62608c135dad17027e

## Supported route profile (gate-owned, unchanged)
- name: vscode-vitest-base-sdk-route (SUPPORTED_ROUTE_PROFILE in factory/scripts/sdk-artifact-freshness.ts)
- config: apps/vscode/vitest.config.ts ; baseDir: apps/vscode
- requiredSpecifiers (compiled): @cline/shared, @cline/llms, @cline/agents
- requiredSourceDirectSpecifiers: @cline/core (source stub apps/vscode/src/test/cline-core-vitest-stub.ts)
- installed runner: vitest 4.1.10, vite 8.2.1, bun 1.3.14
- other configs (c2-4-c-bridge, AA source-aliased, twqc01, atwr01, ...) remain
  UNSUPPORTED / NOT_QUALIFIED; alternate config/base is refused before any build/witness.

## Before/after findings (bounded)
- C2-F1 REPRODUCED then repaired: `isProducedRegularOutput` tested sha256 hex-string length
  (always 64) so a zero-byte builder output qualified. Now lstat size>0 + readFileSync byte
  length>0 + regular/non-symlink (sdk-artifact-freshness.ts).
- C2-F2 REPRODUCED then repaired: `@cline/core` aliased to the source stub was classified
  `foreign`; C1's receipt had sourceDirectFiles:[]. classifyResolvedArtifact now treats
  repo-internal non-sdk/packages files as `source-direct`; the profile binds `@cline/core`,
  resolves it without adding it to the compiled closure, and binds realpath+sha into the
  receipt sourceDirectFiles.
- C2-F3 established by observation: compiled @cline/{shared,llms,agents}/dist are
  LOADED+TRANSFORMED (inlined via the Vitest module runner); a default-off, env-gated Vite
  plugin in apps/vscode/vitest.config.ts records RESOLVED/LOADED/TRANSFORMED for the
  qualification invocation only. No resolver/alias/selection behaviour change.
- C2-F4: launcher validates per-file reporter assertions (finite non-negative integer
  counters, per-file assertion statuses, counter<->assertion consistency, skip/todo separate,
  canonical realpath), binds --expect-file counts, and requires module consumption.

## Row matrix (post-fix executed controls; see witness-matrix.json)
| Row | Status | Executed evidence |
| --- | --- | --- |
| C2-G01 | PASS | raw/02 C2-G01: zero-byte builder -> BUILD_FAILED ok=false exitCode!=0; isProducedRegularOutput(zero)=false, (nonzero)=true; positive FRESH_AFTER_REBUILD |
| C2-G02 | PASS | raw/02 C2-G02: symlinked/non-regular output -> BUILD_FAILED; predicate false for symlink/dir/unreadable; positive accepted; incumbent G02/AFV-03 ownership+dependency order preserved |
| C2-R01 | PASS | raw/02 C2-R01: positive binds @cline/core source-direct, closureOrder [shared,llms,agents]; persistent source edit invalidates reverify; missing alias -> RESOLUTION_MISMATCH; divergent compiled-dist -> RESOLUTION_MISMATCH. Real canonical receipt raw/20 binds the stub with realPath+sha256 |
| C2-R02 | PASS | real canonical route raw/20: moduleConsumption.ok=true, 4/4 required compiled+source-direct identities observed LOADED/TRANSFORMED in the genuine witness processes; raw/02 C2-R02 positive correspondence |
| C2-R03 | PASS | raw/02 C2-R03: RESOLVED-only / NOT_OBSERVED / unverified-id refusals exercised by test and enforced by evaluateModuleConsumption; matching control accepted |
| C2-Q01 | PASS | raw/02 C2-Q01 helper + launched process boundary on isolated fixture: empty generation exit 3 prerequisite_refused, stderr "Witness was NOT launched", witness marker absent; valid generation reaches runner |
| C2-Q02 | PASS | raw/02 C2-Q02/Q03 with real installed Vitest; raw/20 canonical route 3/7/11/12 = 33 with expectedFiles enforced |
| C2-Q03 | PASS | raw/02 C2-Q02/Q03: malformed JSON, missing testResults, negative counter, counter/assertion inconsistency each refused by parseReporterJson |
| C2-Q04 | PASS | raw/02 C2-Q04: unchanged reverify null; persistent compiled-source edit rejects. raw/20 canonical route postRunReverificationMismatch=null, receiptDigest==postRunReceiptDigest |

## Real integrated witnesses (one fresh canonical invocation, raw/20)
qualified=true, outcome=FRESH_AFTER_REBUILD, totalPassed=33, totalFailed=0, exit 0
- HAA-01 tool-call-authority-c10: 3 passed (expected 3)
- HAA-01-C1 approval-revision-dispatch-correspondence: 7 passed (expected 7)
- HAA-01-C2 composite-decline-stop-result-correlation: 11 passed (expected 11)
- VTK-AA-01-C3-C3-C2-C2 approval-lifecycle: 12 passed (expected 12)
moduleConsumption: required 4, observed 4 (3 compiled dist + core stub), problems=[]
postRunReverificationMismatch=null; subjectHead/Tree == frozen subject above.
receiptDigest=postRunReceiptDigest=90d0f8fa75ef47db03d0bd641fd4564132a5a9e39272dc31538cc1be3dd736a1
sourceDirectFiles: apps/vscode/src/test/cline-core-vitest-stub.ts sha256 a6b1e64d...

## Observed vs inferred module identities
- OBSERVED (LOADED/TRANSFORMED) in the genuine Vitest module runner: @cline/shared,
  @cline/llms, @cline/agents dist artifacts and the @cline/core source stub.
- NOT claimed: module EVALUATION (transform/load hook observation is not proof of
  evaluation); EXTERNALIZED/native loading is not claimed for these inlined modules.
- Preflight RESOLVED-only observation (observeRunnerResolution) is retained as separate
  resolver evidence and is NOT counted as consumption.

## Source gates on frozen subject (raw/02,30-34)
- bun test factory/scripts/sdk-artifact-freshness.test.ts: 24 pass / 0 fail, exit 0 (15 incumbent + 9 C2)
- factory/scripts tsc --noEmit: exit 0 (raw/33)
- apps/vscode bunx tsc --noEmit: exit 0 (raw/30)
- apps/vscode bun run lint: exit 0 (raw/31)
- apps/vscode bun run check-types: exit 0 (raw/32; no tracked generation drift)
- verify:repository-hygiene: PASS 21685 tracked paths, 0 ephemeral root fixtures, exit 0 (raw/34)

## Source delta (present at frozen subject eee2aaa0c)
- factory/scripts/sdk-artifact-freshness.ts
- factory/scripts/run-sdk-qualified-witness.ts
- factory/scripts/sdk-artifact-freshness.test.ts
- factory/scripts/SDK-ARTIFACT-FRESHNESS.md (concise usage note)
- apps/vscode/vitest.config.ts (default-off qualification-only observation seam)
Production runtime, model, protocol, dependencies and defaults unchanged
(SDK_RUNTIME_BEHAVIOR_DELTA=NONE; observation seam default-off, never alters resolution).

## Guarded exclusions and concurrency limits
- @cline/core transitively loads sdk/packages/core/src/**; that transitive source closure is
  GUARDED-EXCLUDED from the bound required identities (only the @cline/core alias target is
  bound). Recorded as an explicit exclusion, not full core coverage.
- Central Factory/VTK receipt ingress: EXCLUDED_NO_NEW_PLATFORM (Q03 scope).
- Local qualification integrity gate for a trusted checkout. No OS isolation, no adversarial
  supply-chain attestation, no cryptographic trust service, no all-runner support, no atomic
  concurrent-builder exclusion. Concurrent source/artifact changes are reported as
  INPUT_CHANGED. No claim of atomic observation or concurrent-writer exclusion.
