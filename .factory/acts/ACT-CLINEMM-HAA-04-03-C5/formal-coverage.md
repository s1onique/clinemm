# ACT-CLINEMM-HAA-04-03-C5 — formal coverage map (source ↔ theorem ↔ executed receipt)

Model: `tools/formal-verification/verification/haa0403c5.binding-qualification.dfy`
(includes parent `haa0403.context-economics-attribution.dfy`).
Harness: `tools/formal-verification/verification/haa0403c5.harness.dfy` (translated JS + bun).
Mutants: `tools/formal-verification/verification/haa0403c5.mutants.ts`.
Runner: `tools/formal-verification/verification/haa0403c5.formal-correspondence.ts`.
Oracle test: `apps/vscode/src/sdk/__tests__/haa0403c5-binding-oracle-correspondence.test.ts`.
Archive witness: `apps/vscode/src/sdk/__tests__/haa0403c5-binding-adversarial.witness.test.ts`.

## C3-A01 — dogfood activation gate

| Actual source seam | Model theorem | Executed receipt |
| --- | --- | --- |
| `apps/vscode/src/sdk/dogfood-feature-activation.ts::applyDogfoodFeatureActivationProfile`; `apps/vscode/src/sdk/dogfood-feature-profile.ts::DOGFOOD_FEATURE_REGISTRY`; `isPreparationAttributionCaptureArmed` | `Theorems_C3_A01_*` (known dogfood+no disable→enabled; disable wins; non-dogfood/unset/unknown/malformed/unresolved never arms incl. attempted enable; observer bit never changes request outcome) | `haa0403c5-dafny-model.txt` (100/0); oracle A01 rows (6) in `haa0403c5-correspondence-receipt.txt`; C5-OBSERVER-1 in `haa0403c5-adversarial-witness.txt`; mutant `a01-ignore-explicit-disable`, `a01-ignore-profile-gate` |

## C1-I1 / C4-B1 — preparation identity and exact join

| Actual source seam | Model theorem | Executed receipt |
| --- | --- | --- |
| `apps/vscode/src/sdk/automatic-incident-export-sources.ts::joinPreparationDispatchBindings` (via `joinAutomaticIncidentExportSources`); retained ring `observePreparationAttribution` (`sdk/packages/core/src/observability/context-economics-preparation-capture.ts`) | `Matches`, `JoinOne`; `Theorem_B1_Exact*`, `Zero*`, `Multi*` (ambiguous), `MissingIdentity*` (unknown), `ForeignScope*`, `UnrelatedRequest*`, `DuplicateObservation*`, `PreparationNetSeparate*` | oracle B1 rows (6); C5-SCOPE-1, C5-STOP-1; mutants `b1-ambiguous-joined`, `b1-missing-identity-joined`, `b1-wrong-scope-joins` |

## C1-I3 / C4-B2 — attempts, receipts, usage, archive counts

| Actual source seam | Model theorem | Executed receipt |
| --- | --- | --- |
| `TDP03_DISPATCH_ATTRIBUTION_SINK` + `dispatch-attribution-runtime.ts` (real TWL binding resolver); `buildCacheEvidence` summary reduce (counts only, no summed total) | `CountRows`, `Counts`, `Theorem_B2_CountsPartitionRows`, `KnownPlusUnknownEqualsCertified`, `NonJoinedRowsCarryNoAttempts`, `UnknownUsageNeverKnownZero`, `DistinctEqualValueAttemptsRetained`, `FailedAttemptRetainsKnownUsage`, `UnjoinedDoesNotEstablishRefusal`, `UnknownIdentityCarriesNoUsage` | oracle B2 rows (7); C5-RETRY-1 (two distinct attempts, per-attempt known/unknown), C5-REPLAY-1 (idempotent replay), C5-CONFLICT-1 (disputed, no second charge), C5-UNKNOWN-1; `tdp03c4.usage-receipt-provenance.test.ts` (3 passed); mutants `b2-duplicate-counted-twice`, `b2-equal-value-attempts-collapsed`, `b2-unjoined-declared-delivered`, `b2-unknown-usage-known-zero` |

## C1-I4 / C4-B3 — observer boundary, retention, fault isolation, coverage

| Actual source seam | Model theorem | Executed receipt |
| --- | --- | --- |
| `buildCacheEvidence` projection-attribution availability/coverage disclosure; `joinCacheEvidence` early-return and fault-isolated catch; incident-identity admission | `AttributionAvailability`, `RowsFor`, `BindingsOrFault`, `CoverageCode`; `Theorem_B3_TruncatedIsNeverComplete`, `TruncatedNeverAvailable`, `MissingProducerIsNotCaptureDisabled`, `UnknownIncidentAdmitsNothing`, `RowsFromOwnScopeOnly`, `JoinFaultFabricatesNoJoin`, `RowsBoundedByRecords` | oracle B3 rows (6) + B3R rows (4); C5-SCOPE-1 (`GLOBAL_RING` disclosed); C5-OBSERVER-1; mutants `b3-fault-fabricates-join`, `b3-missing-producer-capture-disabled`, `b3-retention-partial-complete`, `b3-unknown-incident-admits-row` |

## Parent conservation (225)

| Parent | Command | Receipt |
| --- | --- | --- |
| C2 historical (176) | `dafny verify --verify-included-files haa0402c2.composed-omission-conservation.dfy` | `haa0403c5-dafny-c2-conservation.txt` (176 verified, 0 errors) |
| HAA-04-03 (49) | `dafny verify haa0403.context-economics-attribution.dfy` | `haa0403c5-dafny-parent-0403.txt` (49 verified, 0 errors) |

## Audit, discriminators, correspondence

| Artifact | Outcome |
| --- | --- |
| `haa0403c5-dafny-audit.txt` / `haa0403c5-dafny-audit-parent.txt` | 0 findings each |
| `haa0403c5-dafny-version.txt` | 4.11.0 |
| `haa0403c5-mutants-campaign.txt` + `haa0403c5-mutant-*.txt` | 13 mutants rejected; pristine before/after 0 errors |
| `haa0403c5-correspondence-receipt.txt` | PASS; ORACLE_ROWS=29; VITEST_TOTAL=30 PASSED=30 FAILED=0 SKIPPED=0 |
| `haa0403c5-adversarial-witness.txt` | 7/7 PASS |
| `haa0403c5-affected-suites-without-oracle-env.log` | 4 files / 18 tests PASS (oracle suite skipped without env; its PASS is the runner receipt) |
| `haa0403c5-extension-typecheck.txt` | EXIT=0 |
| `haa0403c5-repository-hygiene.txt` | PASS |

## Stated limitations

- The model is an abstract deterministic decision model over a finite grid. It
  does not model provider behavior, the full mutable JS runtime, scheduling, or
  universal JS equivalence.
- B3R|fault row is matched against the builder's own default over the empty
  binding map produced by the join catch (the private catch path is not forced
  to throw through the public seam); fault isolation is asserted via the
  builder's disclosure over empty bindings.
- Full E3 final-surface classification (fresh/append/replaced/model/scope-change)
  and the supersession-specific stress campaign are NOT qualified here;
  HAA04_03_OVERALL remains D2.
- No live/paid inference, no token or cost savings claim, no VSIX install, no push.
