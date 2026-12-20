# ACT-CLINEMM-AA-02-C2-C1 — W4 bounded source qualification

All gates executed on the committed subject
`0cb418af5e601682b6238039c62bae6a02537076` / tree `1010a927a09457a019fdcb99400b2566ec41a745`
(clean tracked tree; only this ACT's untracked evidence root was added afterwards).

| Gate | Command | Exit | Result | Log |
| --- | --- | --- | --- | --- |
| formal verify + audit + roster | `bun tools/formal-verification/verification/aa02c2.formal-verify.ts` | 0 | PASS (22 verified, 0 errors, 0 timeouts, audit 0, no-bypass CLEAN, 15 lemmas / 7 witnesses complete) | raw/01-formal-verify.log |
| executable model oracle | `dafny translate js --include-runtime aa02c2c1.correspondence-harness.dfy` + `bun <artifact>.js` | 0 | 14 rows emitted | raw/02-harness-translate-run.log |
| executed formal-to-production correspondence | `bun tools/formal-verification/verification/aa02c2c1.formal-correspondence.ts` | 0 | PASS (ORACLE_ROWS=14, VITEST_TOTAL=16, PASSED=16, FAILED=0, SKIPPED=0, FAILURES=0) | raw/03-correspondence-vitest.log + .json, aa02c2c1-correspondence-receipt.txt |
| repository-hygiene | `bun run verify:repository-hygiene` | 0 | PASS: 23068 tracked paths, 0 ephemeral root fixtures | raw/04-repository-hygiene.log |
| extension-typecheck | `apps/vscode` `tsc --noEmit` | 0 | PASS (empty output) | raw/05-extension-typecheck.log |
| targeted C2 regression suite | vitest on the 6 C2 suites | 0 | 39 passed (39) | raw/06-targeted-vitest.log |

## Targeted vitest (raw/06, unchanged C2 behavior)
- `act-clinemm-aa-02-c2.authority-conservation.test.ts` — 6 passed (hand-authored regression
  assertions preserved; finding-1/finding-2 comments corrected only).
- `act-clinemm-aa-02-c1.authorization-representation-invariance.test.ts` — 7 passed.
- `act-clinemm-aa-02.passive-evidence-approval-recon.test.ts` — 6 passed.
- `seatbelt-all-workspace-realpath-authority-correction01.test.ts` — 11 passed.
- `seatbelt-all-workspace-realpath-authority-correction02.live-compound-shape.red.test.ts` — 5 passed.
- `seatbelt-all-workspace-realpath-authority-correction02.live-two-element-red.test.ts` — 4 passed.
Total 39 passed (39), exit 0.

## Production runtime delta = NONE
Changed files in the source commit `0cb418af5` (checked with `git show --stat`):
- `tools/formal-verification/verification/aa02c2.authority-conservation.dfy` (verification model)
- `tools/formal-verification/verification/aa02c2.formal-verify.ts` (producer binding/roster)
- `tools/formal-verification/verification/aa02c2c1.correspondence-harness.dfy` (new; verification-only)
- `tools/formal-verification/verification/aa02c2c1.formal-correspondence.ts` (new; verification-only)
- `apps/vscode/src/sdk/__tests__/act-clinemm-aa-02-c2.authority-conservation.test.ts` (comments only)
- `apps/vscode/src/sdk/__tests__/act-clinemm-aa-02-c2-c1.formal-correspondence.test.ts` (new test)
No production runtime source file was modified (no `sdk/packages/**`, no
`apps/vscode/src/sdk/*.ts` runtime module). No unrelated pre-existing tracked changes were
present at entry or introduced.

## Parent/evidence custody
- parent AA-02-C2 evidence root SHA256SUMS verified 10/10 OK at entry and is untouched by
  this ACT (the parent model bytes were changed only in the tracked model file, never in the
  parent evidence root).
- protected stash preserved (`stash@{0}: On main: SEP01-baseline-vscode`).

## Evidence classes
REAL_PRODUCTION_SEAM / SYNTHETIC_REAL for the exercised fixture comparisons; MODEL_PROOF for
the verified theorems; no LIVE and no OS containment claim.
