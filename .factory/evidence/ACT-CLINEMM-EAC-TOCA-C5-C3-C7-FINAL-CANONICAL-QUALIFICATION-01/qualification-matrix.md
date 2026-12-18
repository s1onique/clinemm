# W2 — QUALIFICATION MATRIX (F01–F11) on the frozen subject

Frozen subject: `HEAD = 6bee5b8ae5b0b0d9acf32379e823ba2690727ebb`,
`TREE = 7aed1e7bbc8b32e461baa4b04f4687b365e3a89c` (worktree clean; no source/test/config/gate edit).

| Gate | Mandatory result | Observed | Evidence |
| --- | --- | --- | --- |
| F01 | Direct Dafny verify: 0 errors, measured declaration count | **PASS** — `Dafny program verifier finished with 147 verified, 0 errors` (Dafny 4.11.0, system PATH; nix devshell unavailable — read-only fetcher cache) | `raw/f01-dafny-verify.log` (EXIT=0) |
| F02 | Dafny audit zero findings; static no-bypass scan clean | **PASS** — `Dafny auditor completed with 0 findings`; scan `NO_FORBIDDEN_TOKENS_FOUND` | `raw/f02-dafny-audit.log`, `raw/f02-nobypass-scan.log` |
| F03 | Canonical formal-verify producer fresh PASS, pinned model SHA, verified count, 68 required declarations | **PASS** — `VTK_TOCA_HANDOFF_FORMAL_VERIFY=PASS verified=147`; `MODEL_SHA256=c9b8ec06…`; `ERRORS=0 TIMEOUTS=0 AUDIT_FINDINGS=0 NO_BYPASS_STATIC_SCAN=CLEAN`; `REQUIRED_DECLARATIONS=68`; exact `REQUIRED_ROW_COUNTS` L01=6/6…R07=1/1; controls DETECTED | `raw/f03-formal/formal-verify-receipt.txt`, `raw/f03-formal.process.log` (EXIT=0) |
| F04 | Mutation campaign M01–M08 all killed; parent controls G01–G04 | **PASS** — `VTK_TOCA_HANDOFF_MUTANTS=PASS killed=8/8 controls=4/4` | `raw/f04-mutants/mutants-receipt.txt`, `raw/f04-mutants/mutant-M0N.log`, `raw/f04-mutants.process.log` (EXIT=0) |
| F05 | Composed Vitest + semantic witness tsc EXIT=0; listFilesOnly inclusion; ≥23 incumbent cases | **PASS** — Vitest `numTotalTests 23 / numPassedTests 23 / numFailedTests 0` (single file `committed-handoff-c5c3-c1.composed.witness.test.ts`); `tsc -p tsconfig.c5c3c1.json --noEmit` EXIT=0; `--listFilesOnly` EXIT=0 and includes the witness test | `raw/f05-witness/vitest.json`, `raw/f05-witness/vitest.log`, `raw/f05-typecheck/tsc.log`, `raw/f05-typecheck/listFilesOnly.log` |
| F06 | Correspondence producer fresh EXIT=0; exact 30 rows, no partial/missing/duplicate; digests/nonce/case bindings; validator acceptance | **PASS** — `VTK_TOCA_HANDOFF_CORRESPONDENCE=PASS rows=30`; `ROWS_ESTABLISHED=L01..L08,R01..R07,D01..D09,Q03..Q08`; `ROWS_NOT_ESTABLISHED=NONE`; `BRIDGE_TESTS_PASSED=23`; `TYPECHECK_EXIT=0`; `WITNESS_IN_PROGRAM=YES`; `INVOCATION_NONCE=fed8132b0bbbc7e6ab508b6f54c8cf9d`; MODEL/BRIDGE/BRIDGE_CONFIG/TYPECHECK_PROJECT/GATE SHA bound | `raw/f06-correspondence/correspondence-receipt.txt`, `raw/f06-correspondence.process.log` (EXIT=0) |
| F07 | Scoped canonical target qualification PASS (`--target toca.committed-handoff-settlement`) | **PASS** — `TOCA_HANDOFF_QUALIFICATION_VERDICT=PASS`; model identity matched; no-bypass clean; audit clean; verified=147; all three external gates fresh exit=0 | `raw/f07-scoped/qualify.log`, `raw/f07-scoped/toca-handoff-receipt.txt` |
| F08 | Canonical unscoped `qualify.sh --adversarial` PASS on full default roster | **NOT CONCLUDED at evidence closure** — the run was repeatedly interrupted: attempt1 killed by the 600 s tool deadline (no verdict); attempt2 FAIL ENOENT (harness per-command TMPDIR removed on exit); attempt3 FAIL `TOCA_EXTERNAL_GATE_EXECUTION` because the gitignored Elm `completion-authority.js` kernel was absent; the Elm vendor kernels were then built (pinned Elm 0.19.2) and the previously failing C09 bridges now pass 5/5, and attempt4 (stable TMPDIR) passed all VTK stages, composition, RID (incl. its three external gates) and TOCA proof/formal-verify, but had not reached a verdict when evidence closure was committed (it was still in TOCA external gates). | `raw/f08-unscoped/qualify-adversarial.attempt1-fail.log`, `.attempt2-fail.log`, `.attempt3-fail-missing-elm-kernel.log`, `raw/f08-unscoped/qualify-adversarial.log`, `raw/f09-elm-build/build-elm.log` |
| F09 | D01–D09 / Q01–Q13 matrix incl. Elm vendor build before dependent suites | **PARTIAL** — Elm vendor build ACTUALLY executed (4 kernels, pinned Elm 0.19.2; `EXIT_*=0`); formal Q03–Q08 are covered by the 30-row correspondence receipt (F06). The external Q01–Q13 decisions (Q14 live) are operator-only / not re-executed here. | `raw/f09-elm-build/build-elm.log` |
| F10 | Repository hygiene + extension typecheck | **PASS** — `repository-root hygiene gate PASS: 19060 tracked paths, 0 ephemeral root fixtures` (EXIT=0); `(cd apps/vscode && bun run check-types)` EXIT=0 | `raw/f10-hygiene/repository-hygiene.log`, `raw/f10-hygiene/extension-typecheck.log` |
| F11 | Clean repository, protected stashes conserved, no unrelated changes, distinct closure identity | **PASS** — no tracked dirt (except this evidence root); 0 stashes conserved; no source/test/config/gate delta relative to the qualification subject (worktree tracked status empty before commit) | `git status --porcelain --untracked-files=no` (empty) |

## Original D01–D09 / Q01–Q13

- **D01–D09**: the formal/production correspondence for D01..D09 is established by the F06
  correspondence receipt (`ROWS_ESTABLISHED` includes D01..D09) and the F05 witness set,
  each mapped to exact case identities (see `alignment-matrix.md`).
- **Q03–Q08 (formal)**: established by the F06 receipt rows Q03..Q08.
- **Q01–Q13 (external qualification decisions)**: NOT re-executed in this ACT; the incumbent
  C5-C2 / BWA / RID / VTK-TOCA regression decisions remain historical authority and the
  unscoped gate that re-affirms them (F08) did not reach a verdict. **Unavailable here**:
  recorded honestly as not executed.

## Unresolved / reopen condition

- F08 (unscoped adversarial pass on the full default roster) was not concluded.
  **Reopen condition**: complete one clean `bash tools/formal-verification/qualify.sh --adversarial`
  run to `QUALIFICATION_VERDICT=PASS` with a stable `TMPDIR` and the Elm vendor kernels built
  (all pre-conditions now satisfied: kernels built, previously failing C09 bridges pass 5/5),
  then re-freeze and re-run F08 on the same subject.
