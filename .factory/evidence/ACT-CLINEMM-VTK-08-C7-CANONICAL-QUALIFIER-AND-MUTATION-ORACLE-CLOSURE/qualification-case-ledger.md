# ACT-CLINEMM-VTK-08-C7 — qualification case ledger (CP roster on b9506f5a350ad69f9d6e6d9ae7f47f4dc814ecd2)

Witness roster executed: 31 required case ids across 4 suites. Baseline run logs/g03-witness-roster.log (4 files, 30 tests at eb976f54...); the current subject adds CP04b -> 13/13 in the C6 suite (logs/g07-m02-restored-positive.log) plus the three C2/C3/C4 suites unchanged.

| ID | Contract | Status | Evidence |
| --- | --- | --- | --- |
| CP01 | Eligible real deferred entry/commit | PARTIAL (C4/C6 cases only) | C6 evidence root |
| CP02 | Genuine mandatory outstanding -> runtime/TWL HOLD | ESTABLISHED (A01, CP04, CP04b) | logs/g06-cp04b-baseline.log |
| CP03 | Valid qualification -> release | ESTABLISHED (A02, CP04b current positive) | logs/g06-cp04b-baseline.log |
| CP04 | Invalid/stale/foreign qualification refusal + current positive | ESTABLISHED — CP04 (missing artifact) + CP04b (wrong oracle, wrong subject, replayed receipt refusal, current positive) | logs/g06-cp04b-baseline.log |
| CP05 | Required observation pending -> veto | ESTABLISHED (CP11a/CP11d) | C6 evidence + logs/g07-m06-restored-positive.log |
| CP06 | Receipt/delivery != settlement | ESTABLISHED (B03/T03 model + CP10) | C6 evidence root |
| CP07 | Both clearing orders conserve other blocker | ESTABLISHED (A05-W/A05-O) | C6 evidence root |
| CP08 | Multiple observation identities, partial/duplicate, provider coherence | ESTABLISHED (CP08) | C6 evidence root |
| CP09 | Optional/foreign locality both directions | ESTABLISHED (B02/CP09, A04) | C6 evidence root |
| CP10 | Held candidate conservation, continuation, mismatch | ESTABLISHED — CP10, CP10b (stale epoch), CP10c (promoted row identity across re-registration) | logs/g07-m06-restored-positive.log |
| CP11 | Reachable guards, non-success, precedence | PARTIAL — CP11a/b/c/d executed; PER-JOB guard not independently isolated (live marker also raises activeNotifyCount, C6 honest note); Elm failure/precedence partially exercised (CP11d hold/precedence; failure path not exercised) | C6 evidence root |
| CP12 | Correlated real handoff, freeze through bounded deferred commitment | ESTABLISHED at bounded seam (B01 freeze same transition, B02 session routing, B03 deferred writer) | C6 evidence root |

T01–T08: PROVED in the immutable C5 model (67 verified / 0 errors, Dafny 4.11.0, logs/g05-dafny-verify.log). T->CP correspondence: conserved C5/C6 ledger.

B01–B04 actual mapping: conserved from C6 (B01 freeze/authorization in the same Elm transition and host release only on committed authorize; B02 envelope session routing + coordinator-local marker triple; B03 deferred writer and repeated evaluation; B04 synchronous count/list readers with retained fail-closed guard). No new contradiction observed in this ACT.

## C7-W3 addendum — CP11 residuals closed (subject 850cf38181156f6d0879ccbefaf52bb46f2bcb53 / tree e19c43a6757b5d1e2972ea1e4a7ebb2ab0baef85)

- CP11e (apps/vscode/src/sdk/__tests__/vtk08c6.adversarial-correspondence.witness.test.ts): PER-JOB dispatch-requested/ack-pending guard INDEPENDENTLY isolated. Real producers only: `recordLaunchedBackgroundJob` + `registerMarker` (aggregate count 1) -> real `consumeTerminal({terminalState:"exited"})` returns `kind:"drained"` (the marker moves from `notificationMarkers` to `reservedMarkers` at entry) -> asserted `hasActiveNotify(jobId)===false`, `activeNotifyCountForOwner(SESSION_ID,TASK_ID)===0`, `wasWakeDispatchRequested(jobId)===true`, `wasWakeDelivered===false`, `wasWakeDispatchFailed===false` -> deferred commit HELD by the per-job guard alone (completionCommits 0, completedPhaseWrites 0) -> `markWakeDispatchFailed(jobId)` (LOST wake) clears it and the SAME target commits exactly once. Fixture change is an OPTIONAL `DownstreamControls.wakeAck` control (default "delivered" = prior behaviour).
- CP11f: production-selected compiled Elm completion authority FAILURE path. `resetElmAuthorityForTests(); setElmAuthorityProvider(null)` -> `isElmAuthorityAvailable()===false`, `getElmAuthorityCompletionDecision(SESSION_ID)` is `kind:"failure"`, `classification:"elm_authority_unavailable"` (no TS fallback exists) -> real attempt delivers with completionCommits 0 and completedPhaseWrites 0 -> restoring the SAME compiled kernel (`setElmAuthorityProvider(REAL_KERNEL_PATH)`) commits the SAME target exactly once.
- Mandatory witness roster is now 33 required case IDs across 4 suites (C2 4, C3 3, C4 11, C6 15). C7 additions: CP04b, CP10c, CP11e, CP11f.
- Executed on the committed subject: witness suite 15/15 (vitest); incumbent gate suite 71 pass / 0 fail (bun test tools/formal-verification/gate/vtk-qualify.test.ts); gate witness-correspondence producer exit 0 with `VTK08C7_WITNESS_VITEST_EXIT=0`, 33 `VTK08C7_CASE_*=PASS` lines incl. `VTK08C7_CASE_CP11E=PASS` and `VTK08C7_CASE_CP11F=PASS`, and `VTK08C7_WITNESS_CORRESPONDENCE=PASS` (receipts: logs/c7-witness-correspondence-33case-receipt.txt, logs/c7-witness-correspondence-33case-vitest.json; the earlier 32-case pair is retained as logs/c7-witness-correspondence-32case-*).
