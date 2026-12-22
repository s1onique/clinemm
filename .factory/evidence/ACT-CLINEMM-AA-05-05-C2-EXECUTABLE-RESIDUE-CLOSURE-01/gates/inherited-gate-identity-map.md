# Inherited gate identity map (C1 → C2)

These are INHERITED observations bound to the C1 qualifying subject
`ac299ee3c84e8ca05e637a31766adee5bab05fe9` / tree
`341665e7306c7a4b0ed3d9488d84d57ea6d066d4` (source-equivalent to the C2 entry
subject `5e766cd4e48657e45bc165e6a75406615e350f80`). They are NOT fresh C2
executions.

| Channel | Receipt (C1 evidence root) | Summary |
| --- | --- | --- |
| Formal successor producer | `w1/aa0505c1.w1-formal-verify.json` | 44 verified / 0 errors / 0 timeouts; audit clean; no-bypass clean; roster 27/27 |
| Formal predecessor C5 rerun | `w1/aa02c5.predecessor-formal-verify.log`, `w1/aa02c5.predecessor-formal-receipt.json` | 32 verified / 0 errors |
| Executed oracle ↔ real helper correspondence | `w2/aa0505c1.w2-correspondence-receipt.json` | 13/13 keys, 0 mismatch/omission/duplicate, 6/6 negative controls detected, PASS |
| Focused parser-fidelity witnesses | `w3` focused run (C1 report) | 17/17 PASS |
| AA-02/AA-03 + lifecycle | `w3/gate-aa02-aa03-authority.log` | 6 suites, 53 passed / 0 failed |
| Command-policy suite | `w3/gate-command-policy-suite.log` | 1130 passed / 15 skipped; 1 failing file `path-authority.temporary-external.test.ts` (ReferenceError: mkdirSync is not defined) |
| Native integrity fail-closed | C1 report | 8/8 passed; capability unavailable under missing protection |
| Repository hygiene (C1) | `w3/gate-repository-hygiene.log` | PASS, EXIT=0 |
| Extension typecheck (C1) | `w3/gate-extension-typecheck.log` | EXIT=0 |

C2 executes fresh: E1 roster correspondence (`e1/`), E2 baseline-failure
discriminator (`e2/`), and the habitual repository-hygiene / extension-typecheck
host gates (`gates/`). No full proof campaign, no full-suite repetition.
