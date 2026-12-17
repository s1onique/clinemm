# ACT-CLINEMM-VTK-BWA-02-C2 experiment matrix (honest status)

Disposition: D2 — STRUCTURED_JOIN_FORMAL_CORE_QUALIFIED_RUNTIME_OR_ACTIVATION_PENDING

## W1 — formal core + correspondence (EXECUTED, committed ba33b4d03)

| Item | Witness | Result | Receipt |
| --- | --- | --- | --- |
| Dafny model SJ01–SJ09 invariants + reachability | `dafny verify bwa02.structured-join-authority.dfy` | 23 verified, 0 errors | vtk-gate-w1-bwa-target.log (14.correspondence) |
| Correspondence witness (compiled executable) | `harness_bwa02_correspondence.dfy` -> 32 rows | 32/32 cases compared | vtk-gate-w1-bwa-target.log |
| Controls (19) | BWA_CORRESPONDENCE controls | 19 verified | vtk-gate-w1-bwa-target.log |
| 7 adversarial decision mutants (proof-killed) | bwa02_m01..m07 | DM01–DM03: 7 rejected | vtk-gate-w1-bwa-target.log |
| Canonical gate with new target | qualify.sh | QUALIFICATION_VERDICT=PASS, EXIT=0 | receipts/vtk-gate-w1-bwa-target.log |
| Production binding | structured-command-join-policy.ts consumed by seam | tsc EXIT=0 | receipts/extension-typecheck.log |

Mutant → intended-killed lemma mapping (proof-killed):
- M01 soft-threshold→Detached → SJ03_SoftThresholdNoDetach
- M02 Unavailable→Detached → SJ03_NonOkAwaitNoDetach
- M03 Continue without EnablesContinuation guard → SJ02_PendingExcludesContinuation
- M04 drops Matches on ObserveTerminal → SJ05_ForeignIdentityInert
- M05 deadline+1 on SoftThreshold → SJ07_DeadlineNonExtension
- M06 unrelated+1 on CompactWork → SJ08_UnrelatedAuthorityConserved
- M07 toggling publication → SJ06_PublicationSingular

Executable-killed discrimination (Q14) and TS-seam mutation: NOT EXECUTED.

## W2 — runtime residuals Q01–Q15

NOT EXECUTED in this ACT attempt. All C1 runtime witnesses (C02/W1/parent/HOBA/TANC/
TOCA/RID/TWL) remain the incumbent evidence; no new Q01–Q15 witness was produced.
Q14 executable necessity not executed (only proof-killed controls exist).

## W3 — dogfood activation

NOT EXECUTED. Structured-command-join was NOT wired into the Dogfood Feature Profile.
Feature stays default-off / yield. `activation-wiring-pending.patch` not applied.
dogfood-feature-conservation OK (9 switches inventoried) on ba33b4d03.

## W4 — evidence + gates

| Gate | Result | Receipt |
| --- | --- | --- |
| repository-hygiene | PASS (18660 tracked paths, 0 ephemeral) | receipts/repository-hygiene.log |
| extension-typecheck | EXIT=0 | receipts/extension-typecheck.log |
| dogfood-feature-conservation | OK | receipts/dogfood-feature-conservation.log |

## Invariants preserved
HISTORICAL_INCIDENT_CAUSALITY=CAPTURE_INSUFFICIENT
LIVE_QUALIFICATION=NOT_EXECUTED
