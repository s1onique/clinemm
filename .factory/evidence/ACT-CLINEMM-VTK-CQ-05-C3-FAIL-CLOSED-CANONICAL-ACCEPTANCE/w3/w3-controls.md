# W3 — Executable controls census (C3-01..06)

Test file: tools/formal-verification/status/canonical-v2-acceptance.test.ts (10 tests, synthetic fixtures).

| ID | Control | Status | Evidence |
| --- | --- | --- | --- |
| C3-01 | changed dependency commitment cannot be matched/CURRENT; commitment in required closure | PASS | C3-01 test; unrecordedRequired/changed contains commitment path |
| C3-02 | changed proof/consumer input invalidates binding (never CURRENT) | PASS | C3-02 test |
| C3-03 | material-file count mismatch detected; verified material set | PARTIAL | C3-03 test (count mismatch); real isolated build probe NOT executed |
| C3-04 | v1 declined; incomplete v2 declined; complete positive v2 fixture accepted; frozen phase census + fingerprint recomputation discriminated | PASS | C3-04a..f (6 tests) |
| C3-05 | unrelated input change conserves status; canonical scope makes no runtime identity claim | PARTIAL | C3-05 test (conservation + no runtime claim); read-only status does not invoke build/proof by construction |
| C3-06 | selective preflight blocks incomplete inputs + unsafe route (scoped hold) | NOT_EXECUTED as a control | execution hold + dependency preflight implemented in code; dedicated plan-only control NOT authored |

Incumbent regressions (committed subject 459b2abd, `bun test` across the 5 status test files):
84 pass / 2 fail. The 2 failures (C05, IT3 legacy manifest) are PRE-EXISTING — reproduced 38 pass /
2 fail at the parent commit 62ee0055 in a clean worktree (git worktree add /tmp/c3-parent).
C2's 5 external-dependency tests pass. C3's 10 tests pass. Total 86 tests across 5 files, 671 expect calls.

Honest note: the pre-existing legacy-manifest C05/IT3 failures are unrelated to this ACT and were
not "fixed" to make a dashboard green.
