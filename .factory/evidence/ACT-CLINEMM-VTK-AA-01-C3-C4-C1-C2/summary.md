# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2 — Batch A partial evidence (D6)

## Subject
- SOURCE_HEAD: `417c082f57738111e988c9c12fba699f61ad74f6`
- SOURCE_TREE: `81230c60d8cafad8ce0ba918fa77906752d76310`
- Branch: `main`, clean tracked state at run time.
- Model (frozen, conserved): SHA-256 `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3`.

## Source increments (committed)
- `5e7286c` — add `PM-M04-NO` stale-NO production mutant (RP-04, R16-3 witness).
- `500e6c3` — mandatory nonempty semantic discriminator tokens for every registered variant; shared pure Vitest report interpreter (`aa01c3c4.production-mutants.report.ts`); producer hardening: all-variant baseline/restoration case checks, zero-skip, per-variant realpath containment / symlink rejection, runId path-safety, duplicate-selector and preexisting-output refusal, scoped cleanup (owned worktree only, no global `git worktree prune`).
- `08f2fc6` — fix shared-interpreter identifiers.
- `417c082f` — scoped cleanup on uncaught producer error.

## Executed isolated production-mutation run (`batchA-run2`, runId `a2run2`)
- Producer: `tools/formal-verification/verification/aa01c3c4.production-mutants.ts`
- Layer: `PASS` — 7/7 registered variants KILLED, baseline and restoration PASS, source conserved.
- Variants: PM-M01, PM-M02, PM-M04, PM-M04-NO, PM-M06, PM-M11, PM-M07.
- NEW kill in this ACT: `PM-M04-NO` (stale NO accepted as the live pending; designated case `R16-3:`, semantic token `to match object`).
- Suites: E01-A executor witness, response-ownership host, R11-P parser boundary — all baseline exit=0 failed=0 skipped=0 PASS and restored PASS.
- Conserved sources: sdk-tool-policies.ts `3b9d6c34…` (matches accepted M-CAUSAL SHA-256), sdk-interaction-coordinator.ts `015d6d76…`, approval-request-identity.ts `cca213f9…`.
- Raw report/log artifacts bound by detail alias + SHA-256 in `batchA-run2/`.

## Honest boundary (NOT D2)
Only the first partial batch increment is established. The full protection campaign (RP-01..RP-19), six scope receipts, correspondence raw-report semantic join, gate negative controls for the semantic boundary, and the fresh four-layer canonical adversarial qualification are NOT complete. Terminal disposition: **D6**.
