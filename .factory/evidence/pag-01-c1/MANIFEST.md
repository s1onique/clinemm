# PAG-01 C1 — ACT-CLINEMM-PAG-01-C1-ADMISSION-COMPATIBILITY-AND-EXECUTABLE-BOUNDARY-CLOSURE-01

Date: 2026-12-30. Local-only; PUSH=NONE.

## Custody

- ENTRY_HEAD `2163d9b9bd36fcd37a62106ac7ffadb334cc9548`, tree `b7401ca62e83cf26d71cca299243bed75b34f163`, branch `main`.
- Protected stash preserved: `stash@{0}: On main: SEP01-baseline-vscode`.

## Fixture identities (byte-exact)

| Fixture | Bytes | SHA-256 |
|---|---|---|
| K01 `.factory/evidence/pag-01-c1/k01-original-act.md` | 23656 | `9aaf25352176448d875faf0b44eb37ce441c8ff29dcc48886a61a05a5d238f9b` |
| K01 `apps/vscode/src/sdk/__tests__/fixtures/pag01/k01-original-act.md` | 23656 | `9aaf25352176448d875faf0b44eb37ce441c8ff29dcc48886a61a05a5d238f9b` |
| N01 `apps/vscode/src/sdk/__tests__/fixtures/pag01/n01-incident-act.md` (UNCHANGED) | 13824 | `f8595403aa2aa3e8d7bd6ab5ab62ca3db61ed67418970539ebefb76cba3b39b0` |

K01 was acquired byte-exact from the operator session message (wrapper stripped); it was NOT invented or rewritten.

## R1 — Elm compatibility repair

- Discriminator (declaration-grounded, not positional): Strict = ACT heading + >=1 `**Field:**` declaration; Legacy = ACT heading (`# ACT-` or bare `ACT-`) + non-empty contiguous plain `Field: value` header block; otherwise None (unsupported legacy prose stays incumbent, never malformed).
- Legacy field aliases: `Disposition sought` (alias of `Target disposition`) and `Scope`. Delta declarations absent in the legacy dialect remain an absence (never `NONE`), so `sourceChange` stays true and no atomic verdict can be manufactured.
- RED: current kernel returned `ADMIT_INCUMBENT / incumbent_unstructured / structured=false` for K01.
- GREEN: `ADMIT_INCUMBENT / incumbent_source_change / structured=true / dialect=legacy`; facts `{gitRefAlignment:false, readOnlyRecon:false, sourceChange:true, formalQualification:false, unclassified:false}`, obligations `unknown=true`.
- Controls preserved: N01 `REJECT_OVERSCOPED/overscoped_formal_campaign`; P01 `ADMIT_ATOMIC`; P02a `incumbent_source_change`; P02b `incumbent_qualification`; P03 `incumbent_unstructured`; six N03 malformed variants `REJECT_INVALID_ACT`; strict `**Scope:**` still `invalid_unknown_field`.
- Compiled artifact: `apps/vscode/elm/prompt-work-scope-admission/vendor/prompt-work-scope-admission.js` sha256 `1f241c83d67a459ac18e68a89ef87055cf2ddbf84f14cb03a8165a64371b2a43` (verified by `check-elm-policy-kernels`).

## R2 — lifecycle / host boundary

- `apps/vscode/src/sdk/prompt-work-scope-admission-c1-boundary.test.ts` — 10 tests, all pass.
- Host witnesses exercise the REAL production seam: `VscodeSessionHost.create` -> `ClineCore.create({prepare})` -> `prepare.applyToStartSessionInput` (= `prepareStartSessionInput`), which calls `consumePromptWorkScopeAdmissionForHostStart` before `attachTaskWorkLedgerForStartedSession`. Only external edges substituted (ClineCore runtime, extra-tool factory, storage).
  - N01-host: refused with `Prompt admission refused at host start: overscoped_formal_campaign`; zero outstanding bindings left.
  - K01-host: accepted path reached.
  - N04-host: restore (`sessionMetadata`) not reclassified.
  - P04-host: prompt-less (`initialMessages`) start not reclassified.
  - N05-host: substituted prompt cannot consume a stale admitted grant; binding consumed, zero outstanding.
- Coordinator-seam witnesses: refused N01 start leaves `clearTaskForOperation`/`clearTask`/`startNewSession`/`setTask` uncalled (older active work untouched); accepted K01 start reaches `clearTaskForOperation` once and `startNewSession` once.

## R4 — deterministic race/cancellation

- Replayed start: a consumed grant is never transferred twice (`source` bound -> `boundary_evaluated`).
- Cross-occurrence: a grant for occurrence A never authorizes a different prompt (`refuse`).
- Cancellation while pending: no lingering grant; a later start consults the same authority.
- NOT_REPRODUCED under these schedules — no production change made.

## W3 — formal verification, mutants, correspondence, performance

- `dafny verify` model 16 verified / harness 1 verified, 0 errors; `dafny audit` both 0 findings.
- Oracle: 2061 rows (`.factory/evidence/pag-01-c1/oracle-rows.txt`).
- Corresponding receipt `.factory/evidence/pag-01-c1/correspondence-receipt.json`: `ok=true`, 19 roster entries compared, mismatches `[]`, exit 0; C1–C4 + C4b full-rejection controls; C5 genuine negative wire control (foreign-occurrence fault-injected decision -> `structured_failure/response_timeout`, `occurrenceMismatch=1`, `pendingCount=0`, then a correctly correlated response accepted `ADMIT_ATOMIC`).
- Mutants M1–M6: all six killed by the solver at the intended property (`mutant-M{1..6}.txt`, each `EXIT=4` with a postcondition failure; no syntax/type/tool failure).
- Performance (`perf-receipt.json`, bun 1.3.14 / node v24.3.0 / darwin-arm64, 50 samples): warm p95 N01 1.238 ms, K01 0.929 ms, P01 0.295 ms (default target < 10 ms).

## W4 — gates

- `apps/vscode` `tsc --noEmit -p tsconfig.json` exit 0.
- `check-elm-policy-kernels` OK (7 kernels hash-verified; prompt-work-scope-admission `1f241c83…`).
- `check-dogfood-feature-conservation` OK.
- Scoped Biome: the repository's pre-existing nested-root-configuration diagnostic (`apps/vscode/biome.jsonc` + root `biome.json`) makes any path-scoped `biome check` exit 1 — reproduced identically on an untouched file (`sdk-task-start-coordinator.ts`), so it is a baseline diagnostic, not an ACT-owned regression.
- Tests: `prompt-work-scope-admission.test.ts` 16/16; `prompt-work-scope-admission-c1-boundary.test.ts` 10/10.
