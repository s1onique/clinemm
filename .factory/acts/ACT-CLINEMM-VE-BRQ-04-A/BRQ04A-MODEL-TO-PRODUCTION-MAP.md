# ACT-CLINEMM-VE-BRQ-04-A — Model → Production decision mapping and row-coverage plan

Frozen at ENTRY_HEAD `0f7d94fedf42359f7d321de1cbb324892d7760e7` / tree
`4b019884a08cb05d37ae420d062d67b181fa063d`.

## 1. Pure production module (the correspondence surface)

`apps/vscode/src/sdk/task-work-ledger/baseline-relative-decision.ts`
SHA-256 `cc4496babf2824dafa4e1b2a2c53982b6b318a2f67a34cd8ba03f963d3a2367e`.
Pure, total, deterministic; **no imports**, no I/O, no global state, no time, no
randomness, no callbacks with effects, no ledger writes. Ordinary-data outputs:
`non_regression_credit` / `absolute_pass` denote **conditional semantic
eligibility given all modeled pure premises**, not a host capability, receipt,
or permission to settle.

### R1 — classification (model: `Comparable`, `MatchesScopeAuth`,
`InventoryConserved`, `TerminalConsistent`, `Classify`, failure equivalence)

| Model declaration | Production function | Closed typed domain |
| --- | --- | --- |
| `Role`/`RepoId`/`SubjectId`/`DefinitionId`/`RunnerId`/`ObservationId` | `BroDecision*` identity types | opaque strings / structured identity |
| `Completeness`, `TerminalState`, `Compatibility`, `Stability`, `AnchorState`, `ValidationState` | `BroDecision*` fact types | closed tagged unions |
| `Signature` (`KnownSig`/`UnknownSig`), `Outcome` (`Pass`/`Fail`/`Skip`/`Error`), `CaseEntry` | `BroDecisionSignature`, `BroDecisionOutcome`, `BroDecisionCaseEntry` | closed tagged unions; raw sequence keeps duplicates |
| `Observation` | `BroDecisionObservation` | all fields, raw `cases` sequence |
| `ScopeAuth` | `BroDecisionScopeAuth` | ordered identities + independent invocation |
| `HasExecutedFailure` / `TerminalConsistent` | `broHasExecutedFailure` / `broTerminalConsistent` | exit 0 iff no fail; exit 1 iff ≥1 fail; else false |
| `Comparable` | `broComparable` | requires complete, terminal-consistent, compatible, **stable**, host-anchored, validated, unique-keyed |
| `MatchesScopeAuth` | `broMatchesScopeAuth` | both sides bind repo/def/runner/policy/oracle, role subjects, epoch, distinct invocations |
| `InventoryConserved` | `broInventoryConserved` | `required` = complete authoritative baseline; every required executed both sides; closed/authorized-additive |
| `Admissible` | `broAdmissible` | conjunction |
| `Classify` | `classifyBroPair` | ordered: inadmissible→INDETERMINATE; clean→PASS; unknown→INDETERMINATE; novel→REGRESSION; else BASELINE_PRESERVED |
| `broFailureEquivalence` (incumbent) | `broDecisionSignatureFromBroFailure` | known→`{known, digest}`; unknown/null→`unknown` (never forced equal) |

### R3 — lifecycle (model: `BaselineContent`, `ComparisonAuth`,
`BaselineState`, `Step`)

| Model declaration | Production function/type |
| --- | --- |
| `BaselineContent` / `BaselineWellFormed` | `BroDecisionBaselineContent` / `broBaselineWellFormed` |
| `ComparisonAuth` / `ComparisonAuthWellFormed` | `BroDecisionComparisonAuth` / `broComparisonAuthWellFormed` |
| `CanSupersede` | `broCanSupersede` (existing binding + strictly greater revision) |
| `Step` | `stepBroBaselineState` (establish/replace/authorize/supersede; candidate verdict & unauthorized no-op) |

### R2 — conditional credit admission (model: `AuthAuthority`,
`DerivedResult`, `CurrentComparisonMatches`, `EpochAndBaselineCurrent`,
`BaselineObservationMatches`, `BindingMatches`, `RelativeCreditGuard`,
`RelativeRefusalCause`, `AdmitRelative`, `AdmitAbsolute`, `AdmitCredit`)

| Model declaration | Production function/type |
| --- | --- |
| `ObligationKind`/`Obligation`/`AssuranceLevel`/`ObligationBinding` | `BroDecision*` types |
| `AbsoluteEvidence`, `ComparisonClaim`, `RelativeAuthorization`, `CreditContext` | `BroDecision*` types |
| `AuthAuthority` | `broAuthAuthority` (stored comparison else supplied) |
| `DerivedResult` | `broDerivedResult` (classify under authority-owned scope/required/admits) |
| `CurrentComparisonMatches` | `broCurrentComparisonMatches` |
| `EpochAndBaselineCurrent` / `EpochCurrent` | `broEpochAndBaselineCurrent` / `broEpochCurrent` |
| `BaselineObservationMatches` / `BindingMatches` | `broBaselineObservationMatches` / `broBindingMatches` |
| `AssuranceSatisfied` | `broAssuranceSatisfied` (`provided.n >= req.n`) |
| `EligibleResult` | `broEligibleResult` (PASS or BASELINE_PRESERVED only) |
| `RelativeCreditGuard` / `RelativeRefusalCause` | `broRelativeCreditGuard` / `broRelativeRefusalCause` (ordered causes) |
| `AdmitAbsolute` / `AdmitRelative` / `AdmitCredit` | `admitBroAbsolute` / `admitBroRelative` / `admitBroCredit` |

## 2. Actual source gaps (facts the producer does NOT establish — modeled as pure inputs)

Recorded, never synthesized as host-authoritative facts:

1. **Stability** — the BRQ-03-C1 handoff carries `single_observation_not_nondeterminism_proof`
   / `consistent_repeat`, neither of which is a proof of absence of nondeterminism.
   Mapped honestly to `unknown` ⇒ `Comparable=false` ⇒ `INDETERMINATE`.
2. **Full obligation binding** — the producer supplies `taskId` only; no
   `sessionId`, `obligationId`, `requestRevision` (BRQ-03-C1 binding is task-identity v1).
3. **Numeric assurance level** — no `requiredAssurance`/`providedAssurance` integers.
4. **Current stored comparison authorization state + obligation kind** — no host
   settlement authority exists on the selected route (BRQ-04-B/C).
5. **Observation `oracleEnv`** — no separate oracle environment identity emitted;
   mapped to the bounded observation schema constant in the W3 witness.

## 3. Row-coverage plan (all 81 `EXPECTED_ROWS` accounted; no omissions/duplicates)

- **Classification executed (P)**: 35 rows.
- **Credit executed (C)**: 36 rows.
- **Lifecycle executed (S)**: 10 rows.
- **Nonrepresentable**: 0 rows.
- Total = 81. Every row executes the real production module; expected results come
  from the unchanged frozen oracle `brq02.formal-verify.ts` (never from the TS module).
