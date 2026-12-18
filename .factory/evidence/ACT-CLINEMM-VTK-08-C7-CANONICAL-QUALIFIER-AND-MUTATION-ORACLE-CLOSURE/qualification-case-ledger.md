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
