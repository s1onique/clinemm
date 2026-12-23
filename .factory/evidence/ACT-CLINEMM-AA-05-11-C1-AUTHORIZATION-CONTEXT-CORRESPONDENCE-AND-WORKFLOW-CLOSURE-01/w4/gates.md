# W4 executed gates on this custody checkout

| Gate | Result | Log |
|---|---|---|
| repository hygiene | PASS (24824 tracked paths, 0 ephemeral root fixtures, 0 non-portable), EXIT=0 | w4/gate-repository-hygiene.log |
| extension typecheck (`bun run check-types`) | PASS, EXIT=0 | w4/gate-extension-typecheck.log |
| AA-05-10 structured-data-inspection focused tests | 18/18 PASS | w4/structured-data-inspection.tests.log |
| AA-05-01 frozen 30-row composed roster (22 ALLOW / 8 ASK) | 30/30 PASS, EXIT=0 (22 allow / 8 ask observed) | w4/aa0501-roster30-composed.log |
| AA-05-05 parser witness (17) + correspondence (1 test, all frozen keys) + AA-05-01 baseline (7) | 25/25 PASS, EXIT=0 | w4/parser-corpus-regression.log |
| AA-02/AA-03 authority, revocation + AA-05-02-C2 fail-closed | 49/49 PASS (6 files), EXIT=0 | w4/aa02-aa03-aa0502c2-regression.log |

Notes
- The AA-05-01 30-row composed harness was copied into apps/vscode/src/sdk/__tests__/ only for the run and removed afterwards (no source change retained).
- The 107-row AA-05-05 successor parser corpus was NOT fully enumerated this cycle; the correspondence test exercised all of its frozen fixture keys in one test (1 test) plus the 17 focused witnesses and the 7 AA-05-01 baseline tests. Whether that equals the full 107-row roster is NOT_CONCLUDED in this cycle and is named as an open obligation.
- AA-05-06 / AA-05-07 / AA-05-08 / AA-05-09 formal correspondence campaigns were NOT re-executed this cycle (open obligation).
- SDK artifact freshness (`verify:sdk-artifact-freshness`) was NOT executed this cycle; no generated SDK dist was repaired.
