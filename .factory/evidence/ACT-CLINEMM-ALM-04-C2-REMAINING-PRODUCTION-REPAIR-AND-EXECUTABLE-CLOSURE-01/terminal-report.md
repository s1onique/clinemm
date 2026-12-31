# ACT-CLINEMM-ALM-04-C2 — Terminal report (bounded production repair)

Date: 2026-12-31
Disposition: **D2** — ALM04_C2_BOUNDED_REPAIR_OR_EXECUTABLE_QUALIFICATION_RESIDUAL
Source-qualified only. LIVE_BEHAVIOR_NOT_OBSERVED.

## Custody

| Fact | Value |
| --- | --- |
| ENTRY_HEAD (C1) | `1c9dea341d76f18025e9e456a0f59c512a5ec079` / tree `9d5b5392dcc4cee24a0b5f3b0661b284b707c2a4` |
| Parent work base | `6688dd3edffce476c0fceb292190ea961585947a` |
| QUALIFYING (this ACT) | `9fcc9515c0c3bb5e6bb3a163a5ae334c4718e528` / tree `b16469ffe3a28e8342168fd6fd3c3c872d575510` |
| Branch / remote | `main` / `git@github.com:s1onique/clinemm.git` |
| Protected stashes | `stash@{0}` daf01-wip, `stash@{1}` WIP on main — both untouched |
| Frozen corpus | 196249 bytes, SHA-256 `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad` (unchanged before/after) |

## Toolchain

`node v26.0.0`, `bun 1.3.14` found at `/opt/homebrew/bin` (not on the default
PATH). `dafny` is absent from the authorized routes.

## Reproduced residuals (RED, before repair)

Reproduced on the committed C1 module (`bun run` scratch probe, later removed):

- **R1** production-like observation without taskId → task A count 0, session fallback 1, task mode UNKNOWN; duplicate in A incremented B and C counters (A=1,B=1,C=1).
- **R2** token-shaped `synthetic_private_token_9f3a` in `hostMode` yielded a candidate and leaked into the artifact and summary.
- **R3** fabricated foreign receipt `not-real.json/bogus` rendered `AVAILABLE`; existing target symlink to an identical-byte sibling was accepted and remained a symlink.
- **R4** footer contained literal `exact matches` and `divergent outcomes`.

## Repairs (W1)

Changed files (all owned):
- `apps/vscode/src/sdk/alm04.learn-corpus-telemetry.ts`
- `apps/vscode/src/sdk/SdkController.ts`
- `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`
- `apps/vscode/src/sdk/__tests__/alm04.c2.residual-repair.test.ts` (new)

- **R1**: per-scope counters; `sealLearnCorpusTaskScope` (immutable terminal snapshot + reclaim of active per-task storage); sealed scopes reject late callbacks; production capture wired with real `taskId` (`this.task?.taskId`) and activation generation (`getAuthorityGeneration()`), no hardcoded 0.
- **R2**: closed incumbent allowlists — `CLOSED_HOST_MODES {manual, safe-only, all}` (mirrors `CommandHostMode`) and `CLOSED_DECISION_SOURCES` (18-member `CommandDecisionSource` union) — with the token shape gate kept as defence-in-depth.
- **R3**: writer-issued `snapshotDigest`; target symlink/non-regular rejected; exclusive atomic no-clobber via `link(tmp,target)` with EEXIST race handling (accepts only exact same-bytes regular file); own temp cleaned in `finally`; in-process issued-receipt registry; `admitLearnCorpusArtifactReceipt` refuses fabricated/foreign/forged/stale receipts and the renderer renders `FAILED(receipt_not_admitted)`.
- **R4**: footer reports `historical-label agreement` / `historical-label conflict` / `review-candidate new fact occurrences` plus an explicit comparable-domain line (3 of 108 frozen rows).
- **R5**: `promoteCompletionAuthorityMarker` now seals the scope and invokes a bounded async `exportLearnCorpusCandidateForTerminal` that builds the artifact, resolves the trusted host task diagnostics root (`taskHistory.getTaskDirPath`), calls the ACTUAL writer, and re-emits the SAME row in place (by `ts`) with the admitted receipt or honest failure reason.

## Executed evidence (GREEN)

- C2 witness `alm04.c2.residual-repair.test.ts`: **5/5 PASS**.
- C1 witness (preserved): `alm04.c1.p0-repair.test.ts` **8/8 PASS**.
- W1 witness (preserved): `alm04.w1.learn-corpus-telemetry.test.ts` **16/16 PASS**.
- `apps/vscode` `bunx tsc --noEmit`: **PASS** (exit 0).
- `factory/scripts/check-repository-hygiene.ts`: **PASS** (30947 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths).
- Canonical `bun run check-types`: **BLOCKED** on the documented pre-existing ALM-05 blocker — `sdk/packages/shared/src/agent.ts(127,18)` and `(655,18)` `TS2304 Cannot find name 'PolicyRefusal'`. Not fixed (out of C2 scope).

## Residual / NOT EXECUTED (honest)

- **W2** Dafny verification, oracle/audit, and the 16 original mutants: NOT EXECUTED (no `dafny` on the authorized routes; model/oracle unchanged).
- **W3** correspondence runner (D/E/R/V/T) and full Q01–Q22 subkey manifest with adversarial controls: NOT EXECUTED.
- **W4** immutable evidence manifest + SHA256SUMS seal: partial (this report only).
- **R5** integrated renderer/view-model witness and actual-file readback during a real controller completion: NOT evidenced beyond the module-level writer/receipt admission witness. The writer IS invoked from the real completion seam, but no live end-to-end controller run was executed.
- Canonical extension-typecheck mandatory child: **blocked** on ALM-05.

## Boundaries preserved

ALM-03-C6 (direct-argv authorized-positive residual) and ALM-05 (shared `agent.ts`
`PolicyRefusal`) are independent and untouched. Frozen 108 corpus, labels,
fixtures, old manifests and approval behaviour unchanged. No corpus mutation, no
additional LLM call, no human approval interaction, no push/merge.
