# MPS-04-C6 W3 — Dafny model/harness, semantic mutants, compiled correspondence

Subject (sealed source): HEAD `30e74c897fb10ab07bb46ac26eb106ce95db61f2`,
TREE `11ec208a9766d543205042f8d8698a15894f8c6c`.
Toolchain: Dafny `4.11.0` (`/run/current-system/sw/bin/dafny`), Bun `1.4.4`
(`~/.bun/bin/bun`). Native runtime exercised: **Bun only** — `node` is not on
PATH (same environment fact recorded by C5); the incumbent correspondence route
executes the translated artifact with Bun, so no Node gate is silently
substituted.

## 1. Formal gates on the sealed subject

Machine-readable receipt: `admission-gate-receipt.json` (this directory).

| Gate | Command | Exit | Result |
| --- | --- | --- | --- |
| Dafny verify (model + harness) | `dafny verify mps04.skill-exposure-accounting.dfy mps04c3.correspondence-harness.dfy` | 0 | **66 verified, 0 errors** |
| Dafny audit (model + harness) | `dafny audit <same>` | 0 | **0 findings** |
| Dafny verify (model alone, clean mutant baseline) | campaign clean baseline | 0 | **56 verified, 0 errors** |
| Translate | `dafny translate js --include-runtime harness -o /tmp/mps04c6-oracle/mps04oracle.js` | 0 | artifact produced |
| Compiled oracle execution | `bun /tmp/mps04c6-oracle/mps04oracle.js` | 0 | **34 rows** |
| Production producer | `bun mps04c6.production-probe.ts` | 0 | 34 rows emitted |
| Comparator | `compareRows(oracle, producer)` | 0 | ok=true, **compared=34, mismatches=0** |
| Boundary trace | real ingress -> handoff -> cut | — | 433/433/433 chars, identical |

No `assume`, axiom, `{:verify false}` or bodyless proof was introduced; audit
reports zero findings on both files (a missing audit result is a rejection
condition, see N04a/N04b).

Subject digests bound by the gate receipt:

| Artifact | SHA-256 |
| --- | --- |
| model | `3221e5e1c5b72e56d694e43f31caad3086ee177888f581aebe6d106dd734522c` |
| harness | `d2bbed856636188984de7a8a02131cf1a45ec7d69548e7bed77442ebab4f441f` |
| runner | `03001d7f5a7705e1c3d349ac1336a72540cf4540ecf58cfe341866eac9957fa8` |
| registered roster | `a26fabd71d974ce80c0deb9548d4434dad741c1beeb88f6ab13c2ef674be6de9` |
| translated oracle artifact | `a57df6b083ae88caad85fc6d33157801db6eaca96dbf3732a1229ad2c17d29a8` |

## 2. R01 conservation obligations added to the model (C6)

| Id | Location in model | Contract |
| --- | --- | --- |
| `ObservedWindowExact` | `mps04.skill-exposure-accounting.dfy:595` | Strengthened to require `|s.required| > 0`, so an empty applicability set is never an exact window |
| `ObservedSubsetAvailable` | `:606` | Subset of required rows independently observed |
| `ReportPublishesRows` | `:707-708` | `WindowComplete(s) \|\| ObservedWindowExact(s) \|\| ObservedSubsetAvailable(s)` — the receiver publishes an observed partial window instead of erasing it |
| `V1_ObservedWindowExactIsNotGlobalComplete` | `:647` | An observed-exact window never implies global completeness |
| `C6_ObservedSubsetIsPublished` | `:715` | Independently observed subset => report publishes rows |
| `C6_UnavailableOnlyWithoutSupportedRow` | `:726` | `!ReportPublishesRows(s)` => no supported (route, metric) row can be exact or lower-bound |
| `C6_ExactRowIsPublished` | `:738` | Any exact row => report publishes rows |
| `C6_UnrelatedLossPreservesRow` | `:750` | Loss on one (route, metric) preserves a different trustworthy row |
| `C6_DirectRowSurvivesUnattachedRoute` | `:764` | An unattached route does not erase an independently observed direct row |
| `C6_LowerBoundKeepsObservedWindowNotExact` | `:778` | A lower-bound/lost row never promotes the window to observed-exact |
| `C6_ExactZeroNeedsExactRow` | `:786` | An exact zero needs a positively exact row, never an unknown/disabled one |

Predecessor F01–F07 / V1 obligations are retained unchanged (each is targeted
by its own mutant below).

## 3. Semantic mutants (executed on the sealed subject, disposable isolated dirs)

Command: `bun tools/formal-verification/verification/mps04c6.mutant-campaign.ts`
receipt `cmd_my764dh8nl7i1ywf`, exit 0, `CAMPAIGN OK: ... (13 executed, 1 mapped)`.
Clean baseline: model sha256
`3221e5e1c5b72e56d694e43f31caad3086ee177888f581aebe6d106dd734522c`,
`Dafny program verifier finished with 56 verified, 0 errors`.
Every mutant exited nonzero from the **verifier** with a postcondition /
assertion diagnostic (not a syntax, type, import, timeout or audit-only error).
Mutant files live only under `/tmp/mps04c6-mutants` (never committed).

| Mutant | Intended failing obligation | Verifier result | Mutant SHA-256 (short) |
| --- | --- | --- | --- |
| M01 (refusal/unresolved attempt admitted) | `F01_NonSelectedAdmitsNoLoad` | exit 4, 1 postcondition error | `dfc560de…` |
| M02 (constructed load becomes submitted exposure) | `C3_CappedLoadIsNotExposure` | exit 4, 1 postcondition error | `eab6ee95…` |
| M03 (attempt dedupe removed — also covers MC6-03) | `F02_DuplicateAttemptIsIdentity` | exit 4, 54 verified 2 errors | `7227b0f2…` |
| M03b (request identity collapsed) | `F02_DuplicateRequestIsIdentity` | exit 4, 54 verified 2 errors | `5b16b1a7…` |
| M04 (per-skill sum replaces true request union) | `C3_DistinctRequestsAreTwoOccurrences` | exit 4, 1 postcondition error | `1b728b89…` |
| M05 (retired scope admits late event) | `C3_RetiredScopeIgnoresLateEvent` | exit 4, 1 postcondition error | `bcee2b10…` |
| M06 (partial/saturation becomes exact) | `C3_OmissionIsNeverExact` | exit 4, 1 postcondition error | `0745bb44…` |
| M06b (trusted submitted exposure promoted to EXACT) | `V1_TrustedSubmittedExposureNeverExact` | exit 4, 53 verified 3 errors | `b4b1304c…` |
| M06c (lost/partial submitted exposure becomes exact zero) | `V1_LossIsLowerBoundNeverExact` | exit 4, 1 postcondition error | `86449e95…` |
| M07 (telemetry readiness gates completion) | `F06_ObserverErasedFromAuthority` | exit 4, 54 verified 3 errors | `9bafcec7…` |
| M08 (report changes incumbent row text) | `F07_AttachConservesPresentation` | exit 4, 1 postcondition error | `fa724bef…` |
| **MC6-01** (revert to the old ERASING projection `ReportPublishesRows := WindowComplete \|\| ObservedWindowExact`) | `C6_ObservedSubsetIsPublished` | exit 4, 52 verified 5 errors | `df5579bd…` |
| **MC6-02** (promote a lost/lower-bound metric into the OBSERVED-EXACT window) | `C6_LowerBoundKeepsObservedWindowNotExact` | exit 4, 1 postcondition error | `96054830…` |
| **MC6-03 → M03 (mapped, no syntactic duplicate)** | post-dedupe count inflation | covered by M03 (`F02_DuplicateAttemptIsIdentity`); C6 introduced no new count path | — |

## 4. Compiled executable correspondence

Frozen registered roster (sha256 `a26fabd7…`, 34 cases, multiplicity 1 each):

| Family | Keys | Count |
| --- | --- | --- |
| Accounting (historical C01–C19) | C01…C19 | 19 |
| V1 coverage | V01…V06 | 6 |
| Receiving | R01…R03 | 3 |
| **C6 conservation (new, P01–P06)** | P01…P06 | 6 |
| **Total** | | **34** |

The oracle is the **translated verified Dafny harness** (compiled by
`dafny translate js --include-runtime`, executed as an artifact). The producer
row for the conservation family (`productionConservationRow` in
`mps04c3.correspondence.ts`) drives the real production ingress
(`beginSessionSkillExposureObservation`,
`beginUserExpansionSkillExposureObservation`, `recordSkillExposureSubmission`,
`disableSkillExposureMetric`) and reads the report back from
`cutHostSkillExposureReportForSession` — no copied production arithmetic.

Result: oracle exit 0 with 34 rows; producer exit 0; comparator ok=true,
compared=34, mismatches=0 => **CORRESPONDENCE OK**. Zero missing, extra,
duplicate or malformed rows. Negative controls N01–N10 (see
`W2-e01-e12-n01-n10-matrix.md` and `admission-gate-receipt.json`) all reject at
their intended predicate (26/26).

