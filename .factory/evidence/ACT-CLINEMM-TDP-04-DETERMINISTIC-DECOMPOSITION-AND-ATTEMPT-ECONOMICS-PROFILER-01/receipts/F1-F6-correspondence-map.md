# F1–F6 formal-to-runtime correspondence map

Model: `tools/formal-verification/verification/tdp04.decomposition-profiler.dfy`
Digest (sha256): `b0cbe3a45407e9a2c2b61d5e301bb1c073ccbb0dd02388648aa57d5b71ad31ab`
Verifier: Dafny 4.11.0 — `dafny verify tools/formal-verification/verification/tdp04.decomposition-profiler.dfy`
Result: 29 verified, 0 errors, exit 0 (`receipts/dafny-verify.log`).

Runtime under test (ACTUAL consumer, not duplicated formulas):
`apps/vscode/src/sdk/tdp04/core.ts`, `profile.ts`, `reader.ts`, `render.ts`,
`scripts/tdp04/cli.ts`.
Executed witnesses: `receipts/tdp04-tests.log` (47 tests, 2 files) and the CLI
sample in `receipts/sample-profile.json` / `receipts/sample-report.md`.

| Family | Verified theorem(s) | Non-vacuity / counterexample witness | Runtime correspondence (test names) | Public artifact |
| --- | --- | --- | --- | --- |
| F1 partition conservation | `F1_MetricConserves`, `F1_PartitionConservesSum`, `F1_UnknownCannotReduceDenominator`, `F1_CacheSubsetNeverAugmented` | `BuildMetric(2,1,1).Some?`; `PartitionConserved(10,[10],0,0)`; `InclusiveInput(prompt,cacheRead)=prompt` and `cacheRead>0 ==> != prompt+cacheRead` | `F1 — partition conservation`: "known+unknown=eligible and partition sums to subtotal", "a non-conserved metric row is flagged", "inclusive input is not augmented by the cache subset"; Q01 asserts `eligibleAttempts=1`, `input knownCount=1 unknownCount=0 knownSubtotal=10` | `sample-report.md` `attemptEconomics` partition `provider_reported knownCount=1 subtotal=10 conserved=true`; Q01 real ZIP |
| F2 knownness + arithmetic | `F2_ZeroDistinctFromAbsent`, `F2_KnownSubtotalSumsKnownOnly`, `F2_KnownSumNonNegative`, `F2_ZeroDenominatorUndefined`, `F2_SharePreservesExactRatio`, `F2_OverflowNeverExact` | `ValueOf(Known(0))=Some(0)` vs `ValueOf(Unknown)=None`; `KnownSum([Known(10),Unknown])=10` vs `[Known(100),Unknown]=100`; `ShareOf(num,0)=Unavailable`; `Sum>MaxSafe ==> CheckedSum=None` | `F2 — knownness and arithmetic soundness`: "exact zero is a value; absent is null (unavailable)", zero-denominator, overflow and `shareOf` tests; Q04 root share `8/10` exact | `sample-report.md` `rootShare=8/10 (exact)`; known-zero vs absent typed |
| F3 coverage monotonicity | `F3_OmissionCannotBeExact`, `F3_RootAbsentDepthUnavailable`, `F3_CoverageMonotone` | `GQ(true,true,1,true)` depth is `LowerBound`; `!rootPresent` depth is `Unavailable(None)`; losing omitted==0 cannot strengthen an Exact claim | `F3 — coverage monotonicity`: truncated graph → `lower_bound`, unresolved root → `unavailable`, gap/eviction/scope-mismatch tests; Q02 truncation/unresolved-root/cycle/duplicate → no exact depth | `sample-report.md` `maxDepth=1 (exact) [path_witness]` vs lower-bound formatting on truncated graphs |
| F4 schema/basis compatibility | `F4_LegacyV1NotPromoted`, `F4_DifferentBasisNeverShared` | `ComparableDenominator(1)=false`, `(0)=false`, `(2)=true`, `(3)=false`; `CanAcquireSharedDenominator(TokensAttempt,Milliseconds)=false` | `F4 — schema/basis compatibility`: legacy v1 economics typed `non_comparable` (v2-shaped v1 not promoted), failed future version isolated, unit/basis mismatch; Q06 scope+version | `sample-report.md` `attemptEconomics.class=v2 comparableAsSubmittedAttemptDenominator=true`; legacy rows `non_comparable` |
| F5 identity / no invented join | `F5_NoWitnessNoJoin`, `F5_CrossNamespaceNoJoin` | `JoinOf(false,*,*)=Unavailable`; `JoinOf(true, GraphNode, EconomicsOwner)=Unavailable` | `F5 — identity / no invented join`: colliding aliases across namespaces remain unjoined, same-revision different-scope rejected, `graphEconomicsJoin`/`graphTimelineJoin` always `unavailable`; Q01 asserts both joins unavailable; Q06 alias-collision + cut controls | `sample-report.md` `graphEconomicsJoin=unavailable […]`, `graphTimelineJoin=unavailable […]`, `sameCutJuxtaposition=true` |
| F6 claim soundness (graph + time) | `F6_ServiceSumIsNotWallTime`, `F6_FirstSettlementNeedsClockAndHistory`, `F6_NonVacuity` | `WallTimeClaim(ms, overlap, clocks)` = Unavailable unless overlap AND comparable clocks; `FirstSettlementClaim` needs clock AND complete history; `DepthClaim(...,3)!=DepthClaim(...,2)`; incomplete → LowerBound | `F6 — claim soundness`: service-duration sum vs unavailable wall/overlap/logical time, known-zero duration vs missing endpoints, first-settlement / right-censor statuses; Q07 timing/absent/censoring | `sample-report.md` `serviceDuration=120 [… not_wall_time]`, `wallTime=unavailable […]`, `firstSettlement=unavailable […]` |

Coverage honesty: F1–F6 are proved over the abstract `Kind`/`Count`/`Share` model
with unbounded `nat`/`int` arithmetic. Parser preconditions (ZIP/UTF-8, raw-byte
SHA-256, bounded reader, JSON parse, TypeScript runtime) are NOT proved and are
exercised only as executed tests (Q01, Q08). The correspondence rows above name
actual consumer functions and executed tests; no theorem is claimed for the
parser or the runtime.
