# W2 — FROZEN CASE ROSTER (ACT-CLINEMM-AA-05-29-C2)

Frozen before comparison. Each case key below is emitted ONLY by the real
production seam (`runCaptureRepositoryCustodyToolRequest`) driving the real
production host adapter (`createVscodeRepositoryCustodyPublicationHost`) over a
real disposable Git repo and a real TWL evidence-location grant.

Required direct cases: 33 declared / 33 observed / 33 matched (0 residue).

| # | case key | family | required discriminator | proof obligation |
| --- | --- | --- | --- | --- |
| 1 | a1-observation-grant-only | A1 | observation grant + pinned location mints NO writer | C2-F1 |
| 2 | a1-grant-invalid | A1 | explicitly invalid/declined grant refuses | C2-F1 |
| 3 | a1-grant-stale-at-commit | A1 | grant revision moving before commit refuses | C2-F1 |
| 4 | a1-positive-independent-grant | A1 | independent valid grant on supported destination admits (non-vacuity) | C2-F1 |
| 5 | a1-writer-grant-without-read | A1 | writer grant without live observation authority refuses | C2-F1 |
| 6 | a2-foreign-session-grant | A2 | foreign session/task grant never publishes | C2-F1 |
| 7 | a2-wrong-repository-grant | A2 | grant scoped to another repository refuses | C2-F1 |
| 8 | a2-wrong-incarnation-grant | A2 | grant bound to another incarnation mints no writer | C2-F4 |
| 9 | a2-grant-revoked-at-commit | A2 | revocation between entry and commit publishes nothing | C2-F1 |
| 10 | a2-cancelled-before-commit | A2 | cancellation before the commit point publishes nothing | C2-F1 |
| 11 | a2-registration-read-only-conservation | A2 | read-only route conserved; audited workspace unchanged | C2-F6 |
| 12 | b1-clean-receipt-binds-subject | B1 | receipt binds actual head/tree and clean booleans | C2-F2 |
| 13 | b1-dirty-receipt-binds-subject | B1 | dirty fixture stays honestly dirty | C2-F2 |
| 14 | b1-exact-replay-persisted | B1 | exact replay binds persisted subject/epochs, no new bytes | C2-F3 |
| 15 | b1-tampered-dirty-flag-refused | B1 | altered dirty flag with unchanged claimed digest refused | C2-F2 |
| 16 | b1-recomputed-digest-wrong-subject-refused | B1 | self-consistent digest over wrong subject still refused | C2-F2 |
| 17 | b1-malformed-candidates-refused | B1 | wrong schema/assurance/identity/missing field/odd size refused | C2-F2 |
| 18 | b2-same-invocation-changed-subject-conflict | B2 | same logical invocation + changed subject conflicts, one artifact | C2-F3 |
| 19 | b2-fresh-operation-distinct | B2 | different operationId is a distinct authorized invocation | C2-F3 |
| 20 | b2-concurrent-same-invocation | B2 | concurrent same invocation commits at most one receipt | C2-F3 |
| 21 | b2-historical-not-current | B2 | recorded clean is historical, not current-state | C2-F3 |
| 22 | c1-production-containment-unsupported-guard | C1 | PRODUCTION host declares unsupported and withholds everything | C2-F4 |
| 23 | c1-replaced-destination-refused | C1 | replaced destination incarnation authorizes nothing | C2-F4 |
| 24 | c1-leaf-symlink-refused | C1 | leaf symlink refused, target survives | C2-F4 |
| 25 | c1-nonregular-collision-refused | C1 | non-regular collision refuses, existing entry untouched | C2-F4 |
| 26 | c2-write-failure-no-success | C2 | adapter write failure is a failure, never success | C2-F5 |
| 27 | c2-readback-mismatch-no-success | C2 | readback mismatch mints no success | C2-F5 |
| 28 | c2-oversize-persisted-bounded-read | C2 | oversize persisted candidate rejected with bounded read | C2-F4 |
| 29 | c2-leftover-partial-accounted | C2 | leftover owned partial consumes capacity, never auto-deleted | C2-F5 |
| 30 | d1-count-limit | D1 | retained COUNT bound refuses at the documented limit | C2-F5 |
| 31 | d1-restart-retained | D1 | reconstructed host does not reset the bound | C2-F5 |
| 32 | d1-replay-conserves | D1 | idempotent replay increases no retained artifact | C2-F5 |
| 33 | d1-unrelated-untouched | D1 | unrelated destination files never read or modified | C2-F6 |
