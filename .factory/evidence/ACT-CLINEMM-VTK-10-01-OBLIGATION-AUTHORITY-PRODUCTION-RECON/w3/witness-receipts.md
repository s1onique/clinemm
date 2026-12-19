# W3 — PRODUCTION-SEAM WITNESS RECEIPTS

Evidence class: **SYNTHETIC_REAL_PRODUCTION_SEAM** — deterministic local fixtures
driven through the compiled production kernel via `TaskWorkLedgerCoordinator`
(the production selector/wiring). NOT live, NOT UI, NOT model-driven.

Subject: HEAD `5d26a3b32ef27c3ca49391f7a93bcb55d325876e` / tree
`e95263e8261de5dc085ead45667a9f1fd9df83bc`. Kernel artifact
`apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`
sha256 `3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c`
(230399 B), matches `build.json artifactDigest` and the `.sha256` sidecar.

## R0 — incumbent production-seam suite (baseline)

    command:  NODE ./node_modules/vitest/vitest.mjs run --config vitest.config.ts \
              src/sdk/__tests__/task-work-ledger.dependency-settlement-recovery01.production-seam.test.ts
    cwd:      apps/vscode
    expected: all 7 tests pass
    observed: "✓ src/sdk/__tests__/task-work-ledger.dependency-settlement-recovery01.production-seam.test.ts (7 tests)"
              "Tests 7 passed (7)"; exit code 0
    log:      w3/witness-incumbent-dsr01.log

## V1–V5 — ACT-local witness

    file:     apps/vscode/src/sdk/__tests__/act-clinemm-vtk-10-01.obligation-eligibility.production-seam.test.ts
              (8300 B, sha256 8fa769d65010c655e7fffaca3e3e549cd47809a052f6dce1b787e506ea912bfe)
    command:  NODE ./node_modules/vitest/vitest.mjs run --config vitest.config.ts \
              src/sdk/__tests__/act-clinemm-vtk-10-01.obligation-eligibility.production-seam.test.ts
    cwd:      apps/vscode
    expected: 2 tests pass
    observed: "✓ ... (2 tests)"; "Test Files 1 passed (1)"; "Tests 2 passed (2)"; exit code 0
    log:      w3/witness-vtk10-local.log

| case | class | scenario | expected | observed |
| --- | --- | --- | --- | --- |
| V1 | REAL_PRODUCTION_SEAM | eligible case, dependency satisfied (dep Verified/Attested) | eligible, select commits | PASS |
| V2 | REAL_PRODUCTION_SEAM | ineligible case: dep Pending ⇒ unresolved dependency | refused, reason names dependent | PASS |
| V3 | REAL_PRODUCTION_SEAM | unknown id | refused `unknown_item:<id>` | PASS |
| V4 | REAL_PRODUCTION_SEAM | change a single dependency fact (Pending→satisfied), unrelated inputs constant | flip refused→eligible | PASS |
| V5 | REAL_PRODUCTION_SEAM (control) | dependency on `Decomposed` container: kernel refuses, `probeTwlEligibleWork` says eligible_work_exists | kernel refusal; proxy divergence recorded | PASS |
| R0a-R0g | incumbent | settlement recovery / blocked / suspension / withdraw etc. | all pass | PASS (7) |

Witness classes expected (per contract): 5 (eligible / unsatisfied-dep / identity /
single-fact flip / control). Executed: 5 ACT-local (+7 incumbent). Fail: 0.
NOT_EXECUTED: cycles, self-dep, duplicate-id, applicability revocation (upstream-
admitted domain restrictions; see w2 census).
