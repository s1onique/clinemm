# ACT-CLINEMM-SDT-05-C1-AUTHORITY-PHYSICAL-READ-BUDGET-AND-EXACT-CONTENT-CLOSURE-01

Subject: `search_workspace_text` (SDT-05) fix-forward successor. Parent ACT-CLINEMM-SDT-05-DETERMINISTIC-EXACT-CONTENT-SEARCH-01 reported SUBJECT/FINAL `6ccc829a…` / tree `d75aed31…`; C1 is a fix-forward successor, not a rewrite.

## Custody
- Repository root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`, origin `s1onique/clinemm`, branch `main`.
- ENTRY_HEAD `9347055ceb562f4760d1351bfa55b1a52d3d3ee4` / TREE `3d3a05ca874b30969542839d88fa46658d7c9f7f`.
- Protected `stash@{0} SEP01-baseline-vscode` and 4 prunable foreign worktrees preserved.
- Toolchain: bun `1.4.4`, node `v26.0.0`, dafny `4.11.0` (`/run/current-system/sw/bin/dafny`).
- Parent model `sdt05.exact-content-search.dfy` SHA-256 `5f1233e1…ba3a` and parent oracle fixture `sdt05.oracle-rows.txt` SHA-256 `2f89b94c…e17c` UNCHANGED; parent re-verified (41/0) and re-executed (22 rows, exit 0).

## W0 — W0 RED (reproduced)
`apps/vscode/src/sdk/sdt05c1.authority-read-budget-exact-content.witness.test.ts` — 20 tests, pre-repair: 14 failed / 6 passed, exit 1 (raw/01-w0-red.txt).

## W1 — Production repair (3 files)
- `exact-content-search.ts`: `ExactContentSearchAuthority.revalidateAuthority`; use-boundary rechecks before each awaited entry read, before queued-directory open, before file read dispatch, after await, after cleanup, per row, and at egress (`disclosurePermitted` → `refusedResult`, suppressing all rows/paths/previews incl. complete/truncated/cancelled); `allowance = min(maxFileBytes, max(0, maxTotalReadBytes − state.readBytes))` passed as precondition into `readFileBounded`; honest `chargedBytes` on ok/too_large/error with fail-closed over-allowance handling; cause tie rule `aggregateBinding ? read_byte_budget : file_size_budget`; default native reader pre-open lstat/no-follow open/descriptor identity/oversize metadata/chunk guard; single BOM policy via strict decoder `ignoreBOM:false` only; CR stripped only before LF.
- `repository-inspection-tool.ts`: `bindSearchAuthority(host, authority)` derives `revalidateAuthority` from `host.resolveAuthorityRevision() === decisionEpoch` plus the full identity tuple; wired into `runExactContentSearch`.
- `exact-content-search-decision.ts`: carried the C1 decision adjustments.

## W2 — Formal qualification (executed)
- Successor model `tools/formal-verification/verification/sdt05c1.authority-read-budget-exact-content.dfy` SHA-256 `e9acc915…b679` — families F1 (bound authority/use), F2 (`DiscloseRow` publication dominance), F3 (Allowance/Charge/Chunk/Step/RunBudget conservation), F4 (Verdict observed-exhaustion), F5 (single BOM, CR-only-before-LF, occurrence column), F6 (conservation), plus Scenario/CandidateRow/ModelRow projection. Named assumptions A1 (authority truthfulness), A2 (native read report), A3 (strict decoded code units).
- Harness `tools/formal-verification/verification/sdt05c1.correspondence-harness.dfy` SHA-256 `3d3ad91d…0e77` — emits 16 `SDT05C1_ROW` rows.
- Executed: parent verify 41/0 exit 0; successor verify 51/0 exit 0; harness verify 2/0 exit 0; `dafny audit` parent/successor/harness 0 findings exit 0; parent oracle re-run 22 rows exit 0; harness run 16 rows exit 0.
- Production correspondence: `apps/vscode/src/sdk/sdt05c1.authority-read-budget-exact-content.correspondence.test.ts` (23 tests) — 16 vectors driven through the real registered operation; observed rows assembled from observed production facts; exact comparison to the executed oracle fixture `apps/vscode/src/sdk/__tests__/fixtures/sdt05c1.oracle-rows.txt` (SHA-256 `31f5d567…f393`). Denominator 16; missing=0 duplicate=0 extra=0 mismatch=0; 4 comparator self-tests.
- Negative controls (isolated `*.mutation.ts`, disposable mutant kernel copies, production restored, each EXIT=1 with predicted mismatch):
  - NC-A `sdt05c1.nc1.publication-authority.mutation.ts` — omit current-authority gate → mutant discloses stale match (complete/disclosed=1) vs oracle refused/0.
  - NC-B `sdt05c1.nc2.read-budget-admission.mutation.ts` — reader given per-file cap ignoring remaining aggregate → mutant requested=1048576 vs oracle requested=1.
  - NC-C `sdt05c1.nc3.single-bom.mutation.ts` — strip both BOM units → mutant column=1/previewUnits=6 vs oracle column=2/previewUnits=7.
  - Receipts: raw/05-nc-a…, raw/06-nc-b…, raw/07-nc-c….

## W3 — Executable GREEN, conservation, host gates
- C1 witness `sdt05c1.authority-read-budget-exact-content.witness.test.ts` 20/20.
- Focused suites 4 files / 99 tests passed (parent witness 27, parent correspondence 29, C1 witness 20, C1 correspondence 23).
- Combined SDT-05/SDT-01: 8 files / 166 tests passed.
- Incumbent repository-inspection regressions: 2 files / 26 tests passed.
- `check-dogfood-feature-conservation.ts`: OK, 10 runtime capability switches inventoried, each enabled in dogfood or justified.
- `bun run verify:repository-hygiene`: PASS (26500 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths), exit 0.
- `apps/vscode` `bun run check-types`: exit 0.

## W4 — Evidence
- Evidence root `.factory/evidence/ACT-CLINEMM-SDT-05-C1-AUTHORITY-PHYSICAL-READ-BUDGET-AND-EXACT-CONTENT-CLOSURE-01/` with `REPORT.md`, `SHA256SUMS`, `raw/` (RED, NC errs, oracle rows, hygiene, check-types) and `w3/` (dafny verify/audit/run logs).
- No push, no release, no VSIX, no install, no GUI. No Seatbelt changes. Parent evidence bytes untouched.
