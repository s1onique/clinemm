# ACT-CLINEMM-HAA-04-03-C7-C2-C1 — FORMAL COVERAGE

Executable model: `tools/formal-verification/verification/haa0403c7c2.archive-scope-qualification.dfy`
(reused UNCHANGED, sha256 `c81f05b9cafa6343390ba31e3c4e241ce234875c45a66a59e09f7faf9cdd0008`),
its predecessor inclusion chain UNCHANGED (`haa0403c7c1.exact-submission-scope.dfy` →
`haa0403c7.submission-lineage-authority.dfy` → `haa0403c6c1.scope-comparability.dfy` →
`haa0403.context-economics-attribution.dfy`).

Executable harness: `tools/formal-verification/verification/haa0403c7c2.harness.dfy`.
Correspondence runner: `tools/formal-verification/verification/haa0403c7c2.formal-correspondence.ts`.
Production correspondence suite:
`apps/vscode/src/sdk/__tests__/haa0403c7c2-archive-scope-oracle-correspondence.test.ts`.

## Contract → proof → oracle row → production observation

| Contract | Required property | Proof (model) | Oracle row | Production observation |
|---|---|---|---|---|
| X1 | Exact session/task/preparation identity; foreign and absent identities cannot join | `Lemma_X1_EligibleImpliesExactScope`, `Lemma_X1_KnownTaskMismatchDominates`, `Lemma_X1_UnknownIdentityNeverJoins`, `Lemma_X1_PreparationOnlyIsNeverEnough` | a01, a02, a05 (foreign preparation), a06 (foreign task), a12 (prefix-only) | `joinPreparationDispatchBindings` exact triple comparison; archive `dispatch.status` / `summary.projectionAttribution.dispatchBinding` |
| X2 | Eligible candidate cardinality; foreign candidates cannot affect association | `Lemma_X2_EligibleSeqMemberIsEligible`, `Lemma_X2_EligibleCandidateIsMember`, `Lemma_X2_ZeroEligibleIsUnjoined`, `Lemma_X2_OneEligibleIsJoined`, `Lemma_X2_ManyEligibleIsAmbiguous`, `Lemma_X2_IneligibleCandidateDoesNotChangePopulation`, `Lemma_X2_DuplicateCandidateIsAmbiguous`, `Lemma_X2_RetryAttemptsConserve`, `Lemma_X2_PositiveNonvacuity` | a04 (zero), a07 (two), a08 (ineligible + eligible) | `dispatch.status` unjoined / ambiguous / joined; `attempts` population |
| X3 | Attempt and usage conservation; duplicate receipt idempotence; known zero vs unknown | `Lemma_X3_NonJoinedCarriesNoAttempts`, `Lemma_X3_JoinedDerivesFromThatCandidateAlone`, `Lemma_X3_KnownZeroConservedAndUnknownNotZero`, `Lemma_X3_KnownPlusUnknownConservesPopulation`, `Lemma_X3_JoinIndependentOfE2Flag` | a03 (known+unknown), a09 (replay), a10 (duplicate receipt), a11 (known non-zero), a13 (known+known) | attempt ids, `usageStatus`, `inputTokens`, `certifiedAttempts` / `attemptsWithKnownUsage` / `attemptsWithUnknownUsage` |
| X4 | Runtime refusal and archive association consistency | `Lemma_X4_RefusedByC7C1IsNeverEligible`, `Lemma_X4_EligibleImpliesC7C1TaskEligible`, `Lemma_X4_ForeignTaskSameSessionPreparationIsRefused`, `Lemma_X4_DecideReadsTheKeyOnly`, `Lemma_X4_UsageProducerPresenceIsNotAnIdentityFact` | a06 (runtime-refused foreign task observed through the archive consumer) | `dispatch.status = unjoined`, `attempts = undefined`, `summary` certifiedAttempts = 0 |
| X5 | Unavailable epoch cannot establish epoch agreement | `Lemma_X5_NoEpochContinuityFromScopeAgreement`, `Lemma_X5_DecisionIndependentOfEpoch`, `Lemma_X5_TaskExactAssociationIsNotAWireClaim` | PROVEN ONLY (no oracle row — see below) | production observation contract carries no epoch field |

## Structurally unreachable model cases (declared, NOT fabricated as oracle rows)

The archive join reads the TDP projection of ONE session's AUTHORITATIVE scope
(`dispatchAttributionProjectionForSession(sessionId)`), and the retained rows are
selected by the incident's OWN session AND task. Therefore:

1. **Mixed-scope candidate population** (a task-A and a task-B certified invocation
   inside ONE projection). The projection is single-scope by construction; the model's
   `EligibleSeq` classifying a foreign candidate is exercised through the
   *incident/projection* scope mismatch (a06), never through a mixed list.
2. **Absent incident identity** (`incident.taskId = "UNOBSERVED"`): `joinCacheEvidence`
   admits NO retained attribution record at all, so there is no per-row `dispatch`
   observation to compare. Conserved by the C7-C2 witness matrix (`C7C2-X03b`:
   a foreign-session row is not selected, `preparationsObserved = 0`).
3. **Absent row identity** (`Record.preparationRequestId === undefined`):
   `buildCacheEvidence` maps it to `{ status: "unknown" }` before the join is consulted,
   so `IdentityEqual(absent, …)` is never reached by an association decision.
4. **Unsubmitted retained row WITH an eligible candidate**: production cannot produce it —
   the same certified submission that makes a candidate eligible also binds the retained
   row (`submitted = true`). Independence is proven (`Lemma_X3_JoinIndependentOfE2Flag`);
   the corpus therefore uses the production-reachable submitted flag per scenario
   (a04/a05/a06/a12 → `F`, the rest → `T`).
5. **Observed-epoch pairs**: the production observation contract carries no epoch field on
   either side, so `EpochObserved` pairs are proven by lemma, never observed.

## Evidence-class honesty

- Dafny verification and audit: ACTUAL execution (4.11.0), closure verified 0 errors,
  no `assume` / `{:axiom}` / `{:verify false}` / `expect` / `{:extern}` in any closure member.
- Oracle rows: ACTUAL execution of the translated JavaScript under Bun (13 rows).
- Production correspondence: SYNTHETIC_REAL — synthetic inert data through the ACTUAL
  archive consumer (`prepareAutomaticIncidentExport`); no mocked association engine, no
  fabricated receipt, no replacement decision implementation.
- X-07: SYNTHETIC_REAL through the real `SessionRuntime` + `AgentRuntime` offline-adapter
  route; never LIVE. `LIVE_QUALIFICATION=NOT_EXECUTED`.
- Finite correspondence (13 rows) is NOT universal JS equivalence.

## Mutation conservation

The six C7-C2 semantic mutants were re-executed against the UNCHANGED model: 6/6 rejected,
baselines green before and after, `model_sha256` identical
(`haa0403c7c2-mutants-receipt.json`).

## Residual honesty

`cache-economics-export01.ce01c01.test.ts > measures the archive growth of the cache
members against the existing fixture` fails deterministically (the bundle grows by 482
bytes while the cache-member content delta is 481 — the manifest `totalBytes` field crosses
a decimal digit boundary). Verified PRE-EXISTING and independent of this ACT: the failure
reproduces with every file this ACT added removed from the tree, and this ACT carries NO
production delta. No repair is authorized by this QUALIFICATION_ONLY ACT.

