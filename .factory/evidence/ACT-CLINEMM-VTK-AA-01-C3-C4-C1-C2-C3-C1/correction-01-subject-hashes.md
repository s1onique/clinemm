# Correction 01 — subject-hash accuracy and fresh-subject re-execution

ACT: ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C1 (Real Completion Barrier Witness)

## P2 documentary defect found at closure review (no work product affected)

The `subject-hashes.txt` committed in `a7c7f69ef` recorded, for the two test-side files this
ACT changed:

- `53c135063cb081b5a7f9c8e4b579c58165537dde3aee1c739ce244aa91b937d3` — fixture
- `c457d5faebe0f9920418df3ce17a6e4420afa07ca5546c5bba7c0e8f4a9e7ce7` — witness test

Neither value matches the ENTRY blob nor the COMMITTED blob, i.e. they were captured from an
intermediate working-tree state and never refreshed after the final edit. Recomputed from the
committed git objects:

| rev | fixture `aa01-c3-c3-c2-host-response-seam.ts` | witness test `act-...c1.authentic-queue-consumption.host.test.ts` |
| --- | --- | --- |
| ENTRY `529fa1bd6` (== pre-rebase `470f7f149`) | `33b55aa45623201dc736c8079169e7333503dafbf9fbb766abac37d517cff660` | `356fadd92e7651c89542d66d4a5a2f64184e4bc60edd77b5be6e7cd9f943f971` |
| COMMITTED `17c813305` / `a7c7f69ef` | `fdff567922f1bebb660f3c83ac8c010aaa5fdca2c50951f87b4acf4f4bec941e` | `9fa0ea83835a85c96c1f40d4b4619e49f9f44c5f8494c16e28ff9dcb67c1e3b7` |

All production-source, config and frozen-model hashes in the original file were already correct
and are byte-identical at ENTRY and COMMITTED (`sdk-session-event-coordinator.ts`
`89a78d1b…`, `SdkController.ts` `802d8595…`, `vitest.config.aa01c3c3c4c1.ts` `6d51d27f…`,
`local-runtime-host.ts` `6c8b6458…`, `pending-prompt-service.ts` `dab15f62…`, frozen model
`aa01.auto-approval-authority.dfy` `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3`).
`subject-hashes.txt` is replaced with the corrected record; the witness, the assertions, the
gates and the terminal disposition are unchanged by this correction.

## Rebase reconciliation (lineage)

Task-stated accepted W0 evidence-only subject `470f7f149de3fbb5256a58d71b35eacb83236e82` /
tree `3e2e573b44474494e1f3883c174c1639cb56245a` is not an ancestor of the current `main`; its
lineage re-applied on the newer base `a83c61ecd` as `529fa1bd6d2bb27e2aab1d3e666dc5a85278f2bb`
/ tree `47800594eda5c7200ac9952a2b1d07a1c35c4c7a`. Reconciled by committed blob identity:
the W0 evidence root is identical (SHA-256SUMS blob `f3bae609…`, `admission-custody.md`
`9566adab…`, `terminal-decision.md` `9af3c3cf…`, `w0-baseline` tree `1f71a96d…`) and the two
witness files plus every production file listed above are byte-identical. No work was lost by
the rebase.

## Fresh-subject re-execution (closure review, committed working copy `a7c7f69ef`)

Re-run on the committed subject to confirm the closure state (raw logs alongside this note):

- `w1-witness-vitest-rerun.log` — `bun x vitest run --config vitest.config.aa01c3c3c4c1.ts`
  in `apps/vscode`: **1 file passed, 10 tests passed, 0 failed, 0 skipped, EXIT=0**.
- `repository-hygiene-rerun.log` — `bun factory/scripts/check-repository-hygiene.ts`:
  **PASS, 20278 tracked paths, 0 ephemeral root fixtures, EXIT=0** (the +9 over the
  `repository-hygiene.log` count of 20269 is exactly this ACT's nine evidence files, which did
  not exist when that log was captured).
- `extension-typecheck-rerun.log` — `bun x tsc --noEmit` in `apps/vscode`: **EXIT=0**, no diagnostics.
- `biome-lint-changed-rerun.log` — `bun x biome lint --config-path ./biome.jsonc …` in
  `apps/vscode` on the two changed files: **Checked 2 files, EXIT=0**. (Running `biome check`
  from the repository root fails with a configuration error because the repo-root `biome.json`
  does not apply to this app; the app-scoped invocation above is the project's `lint` form.)

Not re-run (out of scope for a test-only checkpoint, conserved from W0): canonical gate 125/125,
paired projection/emitter 4+10 with negatives, authentic-queue 8/8 baseline.
Provenance of the stale values: an intermediate working-tree snapshot; no assertion, no gate
and no terminal disposition depended on them.
