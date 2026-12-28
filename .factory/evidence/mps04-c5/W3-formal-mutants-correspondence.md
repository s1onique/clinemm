# MPS-04-C5 W3 — Dafny verify/audit, V1 coverage correspondence, mutant campaign

PRE-SEAL receipts, observed on HEAD `4ac2128dd` (chain `44ef8643b` ->
`92833433f` -> `358cf4a13` -> `4cd60785c` -> `ef5fe009a` -> `4ac2128dd`). These
MUST be renewed on the sealed subject in W4; historical C3 receipts are not current.

Toolchain: `Dafny 4.11.0` at `/run/current-system/sw/bin/dafny`; Bun `1.4.4`
(`~/.bun/bin/bun`).

Subject files (SHA-256):

```
a7c4773fb9db7861e81ece7eacedc12b557f16bbcd2447db66123889704b04e9  mps04.skill-exposure-accounting.dfy
4b606ffca9b815916cbbb2032d9b578eebc4a7c99930e3ac103931bbaf7fee72  mps04c3.correspondence-harness.dfy
338788d5571bf5a2b8fb6072789421df90dc97d0d70c0cefca295c084b988579  mps04c3.correspondence.ts
5ee25c8ec6520547ad5e292d48bfd2972389bde8f2deb31105d25c6fe7a737ed  mps04c5.mutant-campaign.ts
```

## 1. V1 route/metric coverage contract (model extension)

The reduced V1 observation-coverage contract was added to
`mps04.skill-exposure-accounting.dfy` and mirrors the production authority
`apps/vscode/src/sdk/skill-exposure-coverage.ts`:

- datatypes `Route` (Direct|UserExpansion), `Metric` (MDiscovery|MInvocation|
  MLoad|MSubmittedExposure), `MetricKey`, `CovState` (V1Exact|V1LowerBound|
  V1Unavailable|V1Disabled), `Reason` (6 bounded codes), `V1Scope`;
- derived `RowState`/`RowReason` mirroring production branch order
  (disabled > unattached > structurally-unobservable > loss > exact);
- `WindowComplete`, `ObservedWindowExact`, `ObservedSubsetAvailable`,
  `ExactZeroPermitted`, `RecordLoss`;
- 8 V1 lemmas: `V1_TrustedSubmittedExposureNeverExact`,
  `V1_TrustedRouteBlocksGlobalComplete`,
  `V1_ObservedWindowExactIsNotGlobalComplete`, `V1_LossIsLowerBoundNeverExact`,
  `V1_DisabledMetricDominates`, `V1_UnattachedRouteIsUnavailable`,
  `V1_KnownSubsetSurvivesUnrelatedUnknown`, `V1_LossOnOneRowPreservesAnother`,
  `V1_NonExactRowBlocksGlobalComplete`, `V1_ExactZeroRequiresExactRow`.

## 2. Verify + audit

| Command | Exit | Output |
| --- | --- | --- |
| `dafny verify <model> <harness>` | 0 | `Dafny program verifier finished with 58 verified, 0 errors` (cmd_my729jkjo333e8ah) |
| `dafny verify <model>` (alone) | 0 | `Dafny program verifier finished with 49 verified, 0 errors` (mutant runner clean baseline) |
| `dafny audit <model> <harness>` | 0 | `Dafny auditor completed with 0 findings` (cmd_my729wc2yti3xu3p) |

No `assume`, no `{:axiom}`, no `{:verify false}`, no `expect`, no bodyless
declaration.

## 3. V1 route/metric coverage executable correspondence

The harness (`mps04c3.correspondence-harness.dfy`) now also emits canonical V1
coverage rows via `EmitV1` for the new registered cases `V01`–`V06`. The runner
(`mps04c3.correspondence.ts`) drives the REAL production authority
(`declareSkillExposureRoutes` / `recordSkillExposureRouteAttached` /
`recordSkillExposureMetricLoss` / `disableSkillExposureMetric` /
`skillExposureWindowFacts`) and requires an EXACT row match. The historical 19
accounting cases (`C01`–`C19`) are preserved unchanged.

Translation + execution:

```
dafny translate js --include-runtime mps04c3.correspondence-harness.dfy -o /tmp/mps04oracle/mps04oracle
bun mps04c3.correspondence.ts /tmp/mps04oracle/mps04oracle.js
```

Result (cmd_my723uzcggibggl0): oracle exit `0`; `correspondence: compared=25
mismatches=0`; `negative controls: all rejected structurally`; `CORRESPONDENCE
OK`. (Abstraction note: the compiled Dafny JS runtime needs `bignumber.js`,
resolved by symlinking `tools/formal-verification/node_modules/bignumber.js` into
the disposable `/tmp/mps04oracle/node_modules`; the oracle artifact itself is
disposable and outside the repo.)

V1 coverage semantics witnessed (oracle == production):

| Case | Window | Meaning |
| --- | --- | --- |
| V01 | complete | direct-only, all 4 metrics EXACT |
| V02 | not complete; observedWindowExact, subset available | trusted-user submitted-exposure UNAVAILABLE / NO_USER_MESSAGE_HANDOFF_PROVENANCE (never a complete zero) |
| V03 | not complete | both routes attached; mixed window still never global-exact |
| V04 | not complete | direct submitted-exposure LOSS -> OBSERVED_LOWER_BOUND / SUBMISSION_DIGEST_LOSS |
| V05 | not complete; no subset | trusted-user route NOT attached -> UNAVAILABLE / ROUTE_OBSERVER_NOT_ATTACHED |
| V06 | not complete | DISABLED dominates (ROUTE_OBSERVER_POSITIVELY_DISABLED) |

### Connected RECEIVING correspondence (R01–R03)

The runner drives the REAL host-owned terminal cut
(`cutHostSkillExposureReportForSession`; the host path declares BOTH applicable
routes) and compares the RECEIVED report's own `metricCoverage` + window facts
against oracle rows emitted by `EmitReceiving`:

| Case | host setup | received report metricCoverage |
| --- | --- | --- |
| R01 | both routes attached, no loss | populated: direct all EXACT; user-expansion submitted-exposure UNAVAILABLE/NO_USER_MESSAGE_HANDOFF_PROVENANCE (observed-subset) |
| R02 | direct attached only | EMPTY (report unavailable: window neither complete nor observed-exact) |
| R03 | both attached, direct submitted-exposure loss | EMPTY (report unavailable) |

Result: `compared=28 mismatches=0`, `negative controls: all rejected
structurally`, `CORRESPONDENCE OK` (cmd_my729sqf3hoeyqfj, Bun 1.4.4).

IMPORTANT FINDING surfaced by the receiving correspondence: production
`reportFromSnapshot` drops `metricCoverage`
(`unavailable ? EMPTY_METRIC_COVERAGE : rows`) when the window is neither
complete nor observed-exact. The oracle now models this via
`ReportPublishesRows(s) = WindowComplete(s) || ObservedWindowExact(s)`, so the
received report matches exactly. This is honest behaviour: an unavailable window
publishes NO rows (never a fabricated zero), while the observed-subset case
(R01/V03) DOES publish the useful direct subset with the trusted-user submitted
exposure visibly UNAVAILABLE.

## 4. Semantic mutant campaign (M01–M08 + M03b + V1 M06b/M06c)

Runner: `mps04c5.mutant-campaign.ts`. Each mutant is ONE textual substitution on
the clean model, materialized to isolated `/tmp/mps04c5-mutants/` (outside the
repo green gates), verified with `dafny verify`. Clean baseline: `49 verified, 0
errors`. Result: **every mutant KILLED by its intended obligation** (exit 4,
postcondition/assertion error — no syntax/type/import error, no timeout, no
audit-only finding).

| Mutant | Mutation | Intended obligation | Result |
| --- | --- | --- | --- |
| M01 | refusal admitted as selection | F01_NonSelectedAdmitsNoLoad | KILLED |
| M02 | load material becomes exposure | C3_CappedLoadIsNotExposure | KILLED |
| M03 | attempt dedupe removed | F02_DuplicateAttemptIsIdentity + F04 | KILLED (2 errors) |
| M03b | request identity collapsed | F02_DuplicateRequestIsIdentity/Distinct/Union | KILLED (2 errors) |
| M04 | per-skill sum vs request union | C3_DistinctRequestsAreTwoOccurrences | KILLED |
| M05 | retired scope admits late event | C3_RetiredScopeIgnoresLateEvent | KILLED |
| M06 | partial/saturation becomes exact | C3_OmissionIsNeverExact | KILLED |
| M06b | trusted submitted-exposure promoted to EXACT (V1) | V1_TrustedSubmittedExposureNeverExact | KILLED (3 errors) |
| M06c | lost submitted exposure becomes exact zero (V1) | V1_LossIsLowerBoundNeverExact | KILLED |
| M07 | observer readiness gates completion | F06_ObserverErasedFromAuthority | KILLED (3 errors) |
| M08 | report changes incumbent row text | F07_AttachConservesPresentation | KILLED |

Mutant digests (SHA-256) are captured in the runner output; the isolated mutant
files are disposable and never committed.

## 5. What this does NOT establish (honest limits)

- PRE-SEAL: all receipts above are on `4cd60785c`; W4 must re-run them on the
  sealed subject.
- The mutant/lemma set proves the MODEL obligations; the E10 paired real-runtime
  non-interference and the E12 comparator negative-controls remain the
  production-link evidence (tracked under W2/W4).
- Runtime classification: the correspondence above ran under Bun (`~/.bun/bin/bun`).
  Node availability vs inapplicability is a separate W4 classification.

