# ACT-CLINEMM-VE-BRQ-02 — R1/R2/R3 correspondence table

Model: `tools/formal-verification/verification/brq02.baseline-relative-qualification.dfy`
(sha256 `145f49038348c795fcc51d2989f7bbab9f529ece4430f6e02da1aa9a82b2ced3`).
Evidence classes: **PROVED_BOUNDED_MODEL** (verified in Dafny), **EXECUTED_FORMAL_MODEL**
(printed by the compiled model), **ASSUMED_PRODUCTION_PREMISE / NOT_ESTABLISHED**
(external fact the model takes as an input and BRQ-03/04 must establish).

## R1 — pure comparison classification

| Model input / fact | How the model states it | Current producer observation (BRQ-01) | Missing authority / normalization premise | Successor obligation |
| --- | --- | --- | --- | --- |
| `Observation.role` (Baseline / Subject), ordered | `Comparable` requires `b.role == Baseline && s.role == Subject` | producer returns one run; no paired ordered role exists | paired ordered role binding | BRQ-03 |
| `repoId`, `defId`, `runner`, `policyRev`, `oracleEnv` | `Comparable` equality across the pair + `MatchesScopeAuth` against `ScopeAuth` | BRQ-01 used separate fixture repos; no same-repo paired identity | one-repository paired identity + selected check/oracle/env compatibility fact | BRQ-03 |
| `baseline.subjectId` / `subject.subjectId` | equality with `ScopeAuth.baselineSubject` / `ScopeAuth.subjectSubject` | not established (no authorized baseline revision exists) | authorized source revisions and immutable epoch | BRQ-03 |
| `completeness`, `terminal` | `TerminalOk` + `Complete?` required; timeout/cancel/runner-error/contradiction fail closed | raw JUnit has counts; production parser discards per-case identity | terminal-consistency fact from the actual pinned runner | BRQ-03 |
| `compat`, `stability` | equality to `Compatible` / `Stable`; anything else -> INDETERMINATE | not established in BRQ-01 | bounded compatibility and stability policy fact | BRQ-03 |
| `anchor` (HostAnchored), `validation` (ValidatedObservation) | MUST be HostAnchored / ValidatedObservation for admissibility; **model inputs only** | BRQ-01: incumbent manifest validator yields `outcome_not_pass` for failing runs even with a producer-returned digest | independent host-anchored observation validation **without pass credit** | BRQ-03 |
| `cases: seq<CaseEntry>` (`caseId`, outcome Pass/Fail(Signature)/Skip/Error) | raw sequence keeps duplicates representable; `UniqueIds` required; missing/skip/error/duplicate -> INDETERMINATE | raw JUnit HAS per-case names + failure messages; incumbent parser discards them | per-case structured reporter association, canonical stable ID, duplicate/skip/missing/retry completeness | BRQ-03 |
| `Signature = KnownSig(text) | UnknownSig` | `EqOutcome` needs same case ID + known canonical signature equality; unknown is NOT inequality (`UnknownRel`) | message strings exist in raw JUnit; no canonical signature normalisation | canonical bounded signature key with explicit known/unknown | BRQ-03 |
| `required: seq<string>`, `admitsNewCases: bool` | `InventoryConserved`: nonempty, unique, every required case EXECUTED in both; expansion admitted only when authorized | no selection/inventory policy exists in the producer | authorized selection policy revision + inventory-extension permission | BRQ-03 |
| `Classify(b,s,a,required,admitsNewCases)` | total deterministic function; independent `SpecPass`/`SpecBaselinePreserved`/`SpecRegression`/`SpecIndeterminate`; P01 both-direction correspondence | none (implementation does not exist) | pure TS decision module realizing R1 | BRQ-04 |

Precedence is frozen and conservative: admissibility -> clean subject (PASS) -> unknown equivalence
(INDETERMINATE) -> novel failure (REGRESSION) -> preserved (BASELINE_PRESERVED). No failure-count rule.

## R2 — credit admission, separate from comparison

| Model input / fact | How the model states it | Current producer observation (BRQ-01) | Missing authority / normalization premise | Successor obligation |
| --- | --- | --- | --- | --- |
| `obligation.kind` (OKAbsolute / OKNonRegression) | `AdmitCredit` never lets the caller reinterpret: OKAbsolute -> `AdmitAbsolute`, else `AdmitRelative` | incumbent sinks require `outcome === "pass"` (absolute only) | committed NON_REGRESSION obligation kind at the consuming seam | BRQ-04 |
| `absolute: AbsoluteEvidence` (relationHolds, authorized, current, bound) | `AdmitAbsolute` uses ONLY these four facts; P05 non-interference at the abstract composition boundary | incumbent absolute relation = `exit_status_zero` + manifest anchor | production route selection/composition correspondence | BRQ-04 |
| `authorization.present && committed` | first premise of `RelativeCreditGuard`; refusal cause `RCMissingAuthorization` | no such authorization concept exists | explicit committed non-regression authorization | BRQ-04 |
| `claim.result` vs `Derived(ctx)` | accepted result must EQUAL `Classify(...)` over the exact paired inputs; `RCDerivedResultMismatch` | n/a | result-to-pair derivation at settlement | BRQ-04 |
| `MatchesScopeAuth`, `BindingMatches` (task/session/obligation/request revision), invocation correlation | guard + ordered refusal cause `RCBindingMismatch` | task/session/obligation/request binding not established | current binding facts from the real obligation record | BRQ-03/04 |
| `EpochCurrent` (state admitted, epoch, baseline repo/subject/def/policy) | guard premise; `RCStaleEpoch` | no baseline epoch exists anywhere | immutable authorized baseline epoch | BRQ-03 |
| `AssuranceSatisfied(required, provided)` (`provided.n >= req.n`) | guard premise; `RCAssuranceMismatch` | no bounded assurance level | bounded assurance fact (no downgrade) | BRQ-03 |
| `EligibleResult` (PASS / BASELINE_PRESERVED only) | guard premise; `RCResultNotEligible`; P06 shows REGRESSION/INDETERMINATE confer no credit | n/a | — (proved) | — |

## R3 — baseline authority and lifecycle

| Model fact | Statement | Current producer observation | Missing premise | Successor obligation |
| --- | --- | --- | --- | --- |
| `BaselineState = NoBaseline | Admitted(epoch, BaselineContent, ComparisonBinding)` | state distinguishes no baseline, an admitted immutable baseline at an epoch, and a comparison authorization bound to it | no baseline authority/epoch exists | host-owned epoch persistence | BRQ-03 |
| `Step(st, OpEstablish/OpReplace/OpAuthorizeComparison/OpCandidateEvaluation/OpUnauthorized)` | only `authorized && hostOperator && BaselineWellFormed` establishment/replacement changes state; replacement mints `epoch + 1`; candidate verdict (incl. PASS) leaves state unchanged; `OpAuthorizeComparison` requires the CURRENT epoch and expected subject | model at the ACT boundary | persistence, atomicity, race-freedom, real host identity authentication | BRQ-03 implementation premise |
| `BaselineWellFormed` | prior baseline admitted + ordered baseline role + compatible policy | — | — | BRQ-03 |
| Epoch progress and invalidation | P07 monotone epoch, strictly advancing only on authorized replacement; prior admission epoch no longer equals the new state epoch | — | real freshness against time/storage | BRQ-04 |

## Unproved boundaries (explicit)

- Cryptographic authenticity, OS isolation, host identity authentication, storage atomicity, race-freedom.
- XML/JUnit parsing, real-run completeness, retry-history reconstruction.
- Any non-flakiness property beyond the bounded `Stable` input flag.
- Production correspondence: the model is a formal contract, NOT production authority.

