# C2-Q05 — Executed correspondence map: Dafny F1–F6 + C2-F1..C2-F4 → actual runtime

Subject: SUBJECT_HEAD fec3f234b66b45fa1de37f9da1840fe9ee9d3879 / tree 63a3e9307074a01a34751b909ac4a9137544402d.
Dafny model: tools/formal-verification/verification/tdp04.decomposition-profiler.dfy (blob a2345461060b9ee978cccfe28e8aad53ab49fc18, SHA-256 5a588fbeca5e987b13693bf6994a646a70a9e7b186bac42ea0f5246f0024f1ef).
Formal receipt: receipts/C2-Q05-formal-dafny-verify.txt — Dafny 4.11.0, "81 verified, 0 errors", exit 0.
Runtime correspondence = EXECUTED via the actual consumer (`profileRecord`, `admitRecord`,
`readIncidentInput`, `renderJson`) in tdp04.decomposition-profiler.test.ts and
tdp04.real-capture.test.ts — 62/62 passed (receipts/C2-Q01-green-unit-tests.txt) — plus the
actual public CLI campaign (receipts/C2-Q03-cli-campaign.json) and the R09–R12 harness
(receipts/C2-R09-R12-{red-pre-repair,green-subject}.json).

## Prior families F1–F6 (preserved; 38 predecessor lemmas still verify)
| Family | Model functions | Runtime guard (actual code) | Test case IDs | Receipt |
|---|---|---|---|---|
| F1 partition conservation | MetricConserved, PartitionConserved, BuildMetric | parseAttemptMetric conservation; shared PartitionConserved checks | "F1 — partition conservation (correspondence)" (3 tests); R06 tests | C2-Q01-green-unit-tests.txt |
| F2 knownness/arithmetic | BuildMetric/error algebra, Count, shareOf | exactCount/knownSubtotalCount/lowerBoundCount/unavailableCount, shareOf in core.ts | "F2 — knownness and arithmetic soundness" (3 tests); R07; Q05, Q07, Q08 | same |
| F3 coverage monotonicity | TimelineFacts, GraphFacts lemmas | analyzeGraph validity/coverage; analyzeEvolution chain/origin/loss | "F3 — coverage monotonicity" (4 tests); R01–R03, R08 | same |
| F4 schema/basis | EconAdmission, LegacyV1/V2 classification | classifyRecordVersions / classifyAttemptEconomicsVersion (exact safe integer) | "F4 — schema / basis compatibility" (3 tests); R04, R05; Q06 | same + C2-Q04 legacy receipts |
| F5 identity / no invented join | ScopeCut lemmas, Namespace no-join | joins.sameCutJuxtaposition + reasons; joins graphEconomics/graphTimeline typed unavailable | "F5 — identity / no invented join" (4 tests) | same |
| F6 claim soundness (graph/time) | service/wall-time, first-settlement, depth lemmas | settlementRenewal.timing/wallTime/cost unavailable; depth needs whole graph | "F6 — claim soundness for graph and time" (3 tests); Q07 | same |

## C2 composition families
| ID | Model functions / lemmas | Runtime guard (actual code) | Negative witness | Positive control | Receipt |
|---|---|---|---|---|---|
| C2-F1 Composed envelope admission | AdmitComponent, ComponentQualified, NestedClaim; C2_F1_*; C2_R11_* | core.ts admitRecord: envelope `supported` gates every component; version-first classification; legacy stays historical | R11 outer schemaVersion 99 → graph/econ/timeline invalid/unavailable, comparable=false, no legacy promotion; C2_F1_LegacyRemainsHistoricallyNonComparable | unchanged sample + real capture admitted | C2-R09-R12-{red,green}; C2-Q03-cli-campaign.json (R11); tests "R11: unsupported outer envelope…" |
| C2-F2 Scope/cut authority | SelectedCaptureAdmitted; C2_F2_*; C2_R09_*, C2_R10_* | admitRecord graph/timeline/economics scope+cut admission; reasons graph_identity_missing_or_mismatch, attempt_economics_capture_cut_mismatch, *_cut_missing | R09 graph other task → graph claims withheld, economics survives; R10 capture cut 4≠5 → economics/metric/partition/owner/service denied, graph exact; C2-F2 controls (missing cut, equal-revision other task, mismatched timeline cut) | real capture scope/cut admitted (C2-Q02) | same + C2-Q02-real-capture-witness.json |
| C2-F3 Hierarchical conservation | MetricPopulationConserved, MetricCrossConserved, MetricCertified, PartitionClaim; C2_F3_*; C2_R12_* | profile.ts parseAttemptMetric cross-level checked conservation + uniqueness/semantics + checkedSum | R12 partition 50 vs metric 10: metric invalid, partition/owner subtotal invalid, comparable=false; C2-F3 controls (absent, duplicate semantics, malformed); malformed/overflow partitions never certify | consistent 10 and 100 metrics certify both levels (unit tests + C2_R12_PositiveConsistentStillCertified) | same + C2-Q03-cli-campaign.json (R12) |
| C2-F4 Claim propagation / non-vacuity | DepthClaim, ShareClaim, SettledClaim, ServiceDurationClaim; C2_F4_* | graph `qualified` gate on depth/fanout/states/checkpoints/root charge/share; econ admission gate on service duration; share `right_censored` for emitted-set denominator | R09/R10/R11/R12 dependent claims (metrics, partition/owner subtotals, ratios, settlement, service duration) invalidated; emitted share not labelled lower_bound | positive control exact depth 1, share exact 8/10, comparable=true, metric 10, partition/owner 10, service duration 120 (ms, sum-not-wall-time) | same |

## Non-vacuity
Every C2 family has at least one executable negative and one executable positive instance in
both the Dafny model (checked finite witnesses in the verified file) and the actual TypeScript
consumer (unit tests + CLI + real capture). No claim is proved over an assumed boolean: the
claim functions compute from normalized inputs; the negative witnesses show denial, the
positive controls show admission and useful qualified values.
