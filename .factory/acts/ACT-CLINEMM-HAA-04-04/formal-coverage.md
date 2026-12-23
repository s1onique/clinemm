# ACT-CLINEMM-HAA-04-04 — FORMAL COVERAGE

Model: `tools/formal-verification/verification/haa0404.compaction-economics-composition.dfy`
Harness: `tools/formal-verification/verification/haa0404.harness.dfy`
Mutants: `tools/formal-verification/verification/haa0404.mutants.ts`
Correspondence: `tools/formal-verification/verification/haa0404.cross-check.ts`

## Verification receipts (pinned Dafny 4.11.0)

| Step | Command | Result |
|---|---|---|
| verify | `dafny verify --verify-included-files haa0404.compaction-economics-composition.dfy` | exit 0 — **239 verified, 0 errors** |
| audit | `dafny audit haa0404.compaction-economics-composition.dfy` | exit 0 — **0 findings** |
| no-bypass | static scan of model + harness (comment-stripped) | no `assume` / `{:axiom}` / `{:verify false}` / `expect` / `{:extern}` |
| mutants | `bun tools/formal-verification/verification/haa0404.mutants.ts` | **6/6 rejected**, pristine model green before and after |
| correspondence | `bun tools/formal-verification/verification/haa0404.cross-check.ts` | **21 rows, 26 oracle rows, 0 failures** |

## Composition (what is reused, what is added)

The model `include`s `haa0403c7c2.archive-scope-qualification.dfy`, which
transitively includes `haa0403c7c1.exact-submission-scope.dfy` →
`haa0403c7.submission-lineage-authority.dfy` →
`haa0403c6c1.scope-comparability.dfy` →
`haa0403.context-economics-attribution.dfy`.

Reused **unchanged**: `AttemptRec`, `ReceiptSet`, `SumTokens`, `DistinctReceipts`,
`Rollup`, `RollupOutcome`, `ConflictDuplicate`, `StageEdge`, `EdgeStatus`,
`SignedDelta`, `Present`/`Absent`, `MaybeNat`, `IdentityFact`, `IdentityEqual`,
`IdentityKnownMismatch`.

Added (ONLY the missing compaction composition):

| Kernel | Added declaration | Production counterpart |
|---|---|---|
| K1 | `CompactionDecisionRecord`, `DecisionEligible`, `EligibleDecisions`, `DecisionJoin`, `JoinDecision` | `compaction.ts` decision identity (`decisionOrdinal`/`decisionId`), `preparationRequestId` forwarding, `decisionJoinAuthority` |
| K2 | `EstimateProvenance`, `EstimateObservation`, `ProvenanceCompatible`, `CompositeDelta`, `AttributeDelta` | same estimator `estimateRequestInputTokens` on both sides; `estimatedFinalInputTokens` (dispatch record) |
| K3 | `InstallationOutcome`, `LifecycleEvent`, `LifecycleState`, `Step`, `Replay`, `AuxiliaryCharge`, `DedicatedAttempts` | `shouldCompact`, `compactionInitiated`, `compactionOutcome`, early `return undefined` |
| K4 | `ObservedCharge` (= incumbent `Rollup`) | HAA-04-03 E1/E4/E5 certified-attempt attribution |
| K5 | `EconomicClaim`, `DerivableClaims`, `ShouldCompact`, `ShouldCompactWithObserver` | `requestInputTokens >= requestTriggerTokens`; sanitized-trace allowlist |

## Named proof roster (K1–K5)

### K1 — Identity and non-vacuity
- `Theorem_K1_AbsentPreparationNeverJoins` (absent identity never joins)
- `Theorem_K1_ForeignPreparationNeverJoins` (foreign identity never joins, even with equal counts/timing)
- `Theorem_K1_AmbiguousRecompactionNeverJoins` (two eligible decisions → AMBIGUOUS)
- `Theorem_K1_PositiveNonvacuity` (unique established match DOES join)
- support: `Lemma_K1_AbsentNeverEligible`, `Lemma_K1_ForeignNeverEligible`

### K2 — SignedDelta / Provenance
- `Theorem_K2_ExactDeltaPreservesGrowth` (growth negative, never clipped)
- `Theorem_K2_MissingEstimateUnknown`
- `Theorem_K2_IncompatibleProvenanceNoDelta`
- `Theorem_K2_AgreesWithE2SignedDelta` (agrees with incumbent E2 `SignedDelta` on the comparable branch)
- `Theorem_K2_NoIsolationWhenTransformIntervened` (composite, never isolated)

### K3 — Lifecycle / Population
- `Theorem_K3_NoInstallationWithoutInitiation` (inductive invariant over `Replay`; `Lemma_K3_InstalledRequiresInitiated`)
- `Theorem_K3_EligibilityCheckIsNotInstallation`
- `Theorem_K3_InitiationIsNotInstallation`
- `Theorem_K3_UninstalledCarriesNoInstalledEffect`
- `Theorem_K3_AuxiliaryChargeConservedOnFailure` (incurred auxiliary work is not erased)
- `Theorem_K3_NoOpInventsNoAttempts`

### K4 — UsageConservation
- `Theorem_K4_ChargeIndependentOfEstimateDelta`
- `Theorem_K4_KnownZeroAndPartialSemantics`
- `Theorem_K4_ReplayAddsNoCharge`
- `Theorem_K4_PartialNeverZero`

### K5 — NonClaims / Noninterference
- `Theorem_K5_NoCounterfactualSavingsClaim`
- `Theorem_K5_NoMonetaryCostClaim`
- `Theorem_K5_NoProviderWireCacheHitClaim`
- `Theorem_K5_NoSemanticPreservationClaim`
- `Theorem_K5_DerivableClaimsNonvacuity` (non-vacuity of the non-claim theorems)
- `Theorem_K5_ObserverCannotChangeDecision`
- `Theorem_K5_DeltaClaimDoesNotConferUsageClaim`

## Negative discriminators (M1–M5) — all rejected

| id | class | property | errors |
|---|---|---|---|
| `m1-accept-absent-identity` | M1 | an absent preparation identity can never contribute a positive association | 1 |
| `m2-clip-growth` | M2 | growth is preserved as a NEGATIVE composite delta | 2 |
| `m2-compare-incompatible-estimates` | M2 | incompatible/missing estimates yield NO delta | 1 |
| `m3-eligibility-is-installation` | M3 | an eligibility CHECK is not an installation | 2 |
| `m4-duplicate-double-counted` | M4 | a repeated receipt is counted once | 1 |
| `m5-delta-confers-usage` | M5 | an estimated composite delta never confers provider-reported usage | 1 |

Each mutant is applied to a DISPOSABLE copy; the pristine model verifies green
before and after (`haa0404-mutants.log`).

## Executable correspondence (Dafny → JS → Bun)

`dafny translate js --include-runtime haa0404.harness.dfy` then `bun harness.js`
emits 26 deterministic rows. `haa0404.cross-check.ts` compares them against:

| Kernel | Bound to |
|---|---|
| K1 | the REAL `createContextCompactionPrepareTurn` + `LatencyTraceSink`: `UNAVAILABLE` vs `AUTHORITATIVE`, and two decisions for one preparation with distinct ordinals |
| K2 | the production estimator's integer arithmetic + exact provenance equality |
| K3 | the REAL seam: auto no-op `compactionInitiated=false` with NO span; manual `compactionInitiated=true` with observed `compactionOutcome=completed` |
| K4 | the incumbent HAA-04-03 E5 rollup semantics (`exact:150` / `partial` / `conflict` / `exact:0`) |
| K5 | the production trigger rule `requestInputTokens >= requestTriggerTokens` |

21/21 comparison rows OK, 0 failures (`haa0404-correspondence-rows.txt`).

## Honest class separation

- **Model-only / structural**: `K2|scope-mismatch`, `K2|missing-*`,
  `K3|install-without-init`, `K3|initiated-failed`, `K4|partial`,
  `K4|conflict`. These are abstract-domain obligations; the model does not
  claim the JS runtime reaches every one of them.
- **Actual correspondence**: K1/K3 rows bind to the real seam; K5 binds to the
  production trigger; K4 binds to the incumbent E5 rollup; K2 binds to the
  shared estimator's arithmetic.
- **Explicitly NOT proved**: provider billing, provider-wire cache identity,
  counterfactual savings, live quality, semantic preservation, JS scheduler
  ordering. `IdentityFact` equality is the declared producer namespace equality.
- `EstimateProvenance` is an OPAQUE producer observation; comparability is
  exact structural equality of its declared fields. An ABSENT scope
  (`IdentityAbsent`) is not a positively established equality, so the K2 exact
  lemmas require `p.scope.IdentityEstablished?` — matching the fail-closed
  production semantics.
