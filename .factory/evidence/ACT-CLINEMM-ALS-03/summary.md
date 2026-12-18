# ACT-CLINEMM-ALS-03 — Decision record

Bounded diagnostic retirement with behavioral conservation. **No protected production delta.**

## 1. Identity

| Field | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch | `main` |
| Remote (sanitized) | `origin git@github.com:s1onique/clinemm.git` |
| ENTRY_HEAD | `3d94c78309e243731eca6cb6e5dc9ec385375405` |
| ENTRY_TREE | `9a8cb2edf7c68b2e7382f4b1556757a7165731ec` |
| SUBJECT_HEAD | `fce81e9f6496075633d9cf3e12b3f29af812d773` |
| SUBJECT_TREE | `1b7c59b5a4896524b47b457f07a5496b5fa61ac5` |
| Tracked status at entry | clean |
| Active Git operation | none |
| Protected stashes | none (`git stash list` empty) |
| Toolchain | bun 1.3.14 (`/opt/homebrew/bin/bun`), node v26.0.0 |
| Ledger authority | `LEDGER_AUTHORITATIVE`; `.leamas/ledger` canonical; `.factory/generated/ledger-board.md` read-only projection |

### ALS-01 predecessor reconciliation

- `.factory/evidence/ACT-CLINEMM-ALS-01/SHA-256SUMS` verified OK (9 files).
- ALS-01 qualification subject HEAD `82e76a772...`, TREE `edd1fb576...` verified.
- `merge-base(ENTRY_HEAD, ALS-01 final evidence/ledger HEAD 90d895c68...) = 82e76a772...`.
- Every relevant seam blob is byte-identical between `82e76a772` and `ENTRY_HEAD`
  (shadow pair, authority runtime/host, replay family, the three fixtures,
  `SdkController.ts`, `continuation-cardinality-authority.ts`, `dogfood-*.ts`,
  `extension.ts`, `package.json`).
- ELM-DEFAULT01 unwiring commit `0b7da0cee` present.
- Candidate size at entry: `completion-authority-elm-shadow.ts` 484 lines +
  `completion-authority-elm-shadow-runtime.ts` 73 lines = 557.

## 2. Removed / retained paths

Removed (authorized): `apps/vscode/src/sdk/completion-authority-elm-shadow.ts`,
`apps/vscode/src/sdk/completion-authority-elm-shadow-runtime.ts`, and the sole
importing fixture `apps/vscode/src/sdk/__tests__/completion-authority-elm-shadow02.test.ts`.

Retained unchanged (protected): the successor authority
`completion-authority-elm-authority-runtime.ts` (`getElmAuthorityCompletionDecision`,
`initializeElmAuthorityRuntime` unconditional activation, fail-closed missing kernel),
the shared replay family (`completion-authority-elm-replay*`), `completion-authority-elm-authority-runtime-host.ts`,
`SdkController.ts`, `continuation-cardinality-authority.ts`, all `dogfood-*` files,
`extension.ts`, `registry.ts`, `package.json`, the Elm kernel sources/vendor assets,
`task-header-elm-shadow.ts` (production kernel loader), and the `task-state-shadow*`
family (active observability).

Added: `apps/vscode/src/sdk/__tests__/completion-authority-elm-shadow-retirement01.test.ts` (19 tests).

Test-only edit: `completion-authority-elm-authority-counter-dump01.test.ts` ELAUTHORITY01.A
(now asserts the exact `${prefix}` template literal at `registry.ts:220`).

## 3. Per-case assertion conservation map (27 original fixture cases)

Legend: KEEP = kept with equivalent-or-stronger witness in the successor suite;
MOVE = relocated to the shared replay seam witness; COVERED = covered by an
existing incumbent suite at least as strong; RETIRE = shadow-only bookkeeping with
no surviving contract; REPLACE_OBSOLETE_EXPECTATION = the literal expectation was
invalidated by the authorized retirement and is replaced by a meaningful
post-retirement absence/authority-conservation witness.

| Original test/ID | Verified property | Disposition | Surviving witness / rationale |
| --- | --- | --- | --- |
| ELS02-01.A | default off (`isElmShadowEnabled()===false`) | RETIRE | shadow activation bookkeeping; module deleted; absence asserted by successor `ALS03-ABS-01` |
| ELS02-01.B | disabled observe is a no-op | RETIRE | shadow bookkeeping; module deleted |
| ELS02-01.C | CCARD ring works while shadow disabled | COVERED | `continuation-cardinality-authority01.ccard01.test.ts` CCARD-CTL-03 (capture ON writes record); shadow-ring-zero part retired |
| ELS02-02 | task_started DIRECT adapt→inbound→state | MOVE | successor `ELS02-02` via direct `adaptRecord`+`loadKernel` |
| ELS02-03 | canonical 5-event REAL projection final model | MOVE | successor `ELS02-03` (same projection file, direct replay seam) |
| ELS02-04 | execute_turn_prelude_enter w/o runId → INSUFFICIENT_IDENTITY | MOVE | successor `ELS02-04` (`adaptRecord` DIRECT-less status asserted) |
| ELS02-05 | terminal_committed w/o terminalKind → INSUFFICIENT_IDENTITY | MOVE | successor `ELS02-05` |
| ELS02-06 | interleaved S1/S2 session isolation | MOVE | successor `ELS02-06` (two independent kernels) |
| ELS02-07 | same-session FIFO 1:1 in-order correspondence | MOVE | successor `ELS02-07` (source order + mapped tag order + state count) |
| ELS02-08 | Elm violation/model-shape keys | MOVE | successor `ELS02-08` model-shape keys; ring-length assertion covered by CCARD-CTL-03 |
| ELS02-09 | invalid kernel path fail-open + CCARD unchanged | REPLACE_OBSOLETE_EXPECTATION | shadow fail-open retired; successor `ELS02-09` asserts shared-loader fail-closed `KERNEL_LOAD_FAIL`; authority failure→0 commit covered by REAL-ELM-FAILURE (real-provider01) |
| ELS02-10 | fresh session starts from emptyModel | MOVE | successor `ELS02-10` (fresh kernel instance empty model); shadow teardown-marker retired |
| ELS02-11 | disable mid-session stops shadow, CCARD unaffected | RETIRE | shadow-only disable lifecycle; CCARD unaffected covered by CCARD-CTL-03 |
| ELS02-12 | shadow module imports adaptRecord; no second switch | REPLACE_OBSOLETE_EXPECTATION | retired module absent; adapter reuse of surviving authority asserted by successor `ALS03-ABS-03` |
| ELS02-13 | capture synchronous when shadow ring busy | RETIRE | shadow-only backpressure; CCARD synchronous capture covered by CCARD-CTL-03 |
| ELS02-14.A | capture synchronous when shadow kernel fails to load | RETIRE | shadow-only error containment; module deleted |
| ELS02-14.B | malformed outbound decode_error does not block observer | COVERED | decode_error→authority failure (0 commit) covered by `EAS01-RED-C2` (`completion-authority-elm-first-seam01.case01.test.ts`); shadow observer-continues part retired |
| ELS02-15.A | shadow imports adaptRecord; switchCount 0 | REPLACE_OBSOLETE_EXPECTATION | retired module absent; successor `ALS03-ABS-03` asserts authority imports `adaptRecord` |
| ELS02-15.B | shadow never imports mutating authorities | REPLACE_OBSOLETE_EXPECTATION | retired module absent; predecessor logic `ALS03-ABS-01` supersedes (no observer exists) |
| ELS02-16-DEFAULT01.A | `applyElmShadowDiagnosticProfile` removed + env var absent | KEEP | successor `ELS02-16-DEFAULT01.A` |
| ELS02-16-DEFAULT01.B | extension.ts no shadow call/registration | KEEP | successor `ELS02-16-DEFAULT01.B` |
| ELS02-16-DEFAULT01.B2 | extension.ts kernel path + `initializeElmAuthorityRuntime` | KEEP | successor `ELS02-16-DEFAULT01.B2` |
| ELS02-16-DEFAULT01.B3 | compiled kernel bundle exists | KEEP | successor `ELS02-16-DEFAULT01.B3` |
| ELS02-16-DEFAULT01.C | registry.ts does not expose shadow dump | KEEP (strengthened) | successor `ELS02-16-DEFAULT01.C` (asserts identifier absence, not a regex form) |
| ELS02-16-DEFAULT01.D | package.json does not declare shadow dump | KEEP | successor `ELS02-16-DEFAULT01.D` |
| ELS02-16-DEFAULT01.E | dump runtime module RETAINED (`fs.existsSync` true) | REPLACE_OBSOLETE_EXPECTATION | successor `ALS03-ABS-01` asserts BOTH retired modules ABSENT (post-retirement non-reintroduction); `ALS03-ABS-02` asserts no production importer |
| ELS02-16-DEFAULT01.F | `initializeElmAuthorityRuntime` UNCONDITIONAL (no env gate) | KEEP | successor `ELS02-16-DEFAULT01.F` |

Counts: ORIGINAL_FIXTURE_CASES=27; KEPT=7; MOVED=8; COVERED=2; RETIRED=5;
REPLACED=5; UNACCOUNTED_RELEVANT_ASSERTIONS=0. Shadow-only bookkeeping tests were
retired only where no surviving contract exists; shared-kernel/behavioral
assertions were relocated, never dropped merely because a shadow harness hosted
them.

## 4. Reachability and dependency review

- Only active importer of the pair was `completion-authority-elm-shadow02.test.ts`
  (now retired). Remaining mentions are comments only, in protected production
  files (`completion-authority-elm-authority-runtime.ts`,
  `completion-authority-elm-authority-runtime-host.ts`,
  `continuation-cardinality-authority.ts`, `dogfood-diagnostic-profile.ts`);
  P2 historical comments left alone per scope.
- No tracked production file imports/exports, dynamically registers, lists in a
  build input, or otherwise consumes the retired modules.
- Successor is the production-selected mandatory authority
  (`completion-authority-elm-authority-runtime.ts`): unconditional
  `initializeElmAuthorityRuntime`, fail-closed missing-kernel path (`loadKernel`
  throws `KERNEL_LOAD_FAIL`), no silent default-Authorize; it shares
  `adaptRecord`/`loadKernel` from the replay family, which is unchanged and not
  dependent on either shadow file.
- No formal verification / VTK / Dafny correspondence artifact references the
  shadow pair (`git grep -l 'elm-shadow'` over `tools/formal-verification/` and
  repo-wide tracked non-evidence sources finds none); existing correspondence
  obligations sit on the authority runtime and are unchanged.

## 5. Test accounting (old / current / new)

- original fixture (shadow02): 27 tests (27/27 PASS baseline).
- successor `completion-authority-elm-shadow-retirement01.test.ts`: 19 tests
  (19/19 PASS after).
- `completion-authority-elm-real-provider01.test.ts`: 5/5 → 5/5 (baseline retained).
- `completion-authority-elm-authority-counter-dump01.test.ts`: 4/5 (1 pre-existing
  stale regex) → 5/5 (bounded test-only correction).

## 6. Protected delta and worktree conservation

- `git diff --name-status ENTRY_HEAD SUBJECT_HEAD` = exactly the 5 authorized paths
  (2 production deletions, 1 retired fixture deletion, 1 successor test add,
  1 test-only edit).
- `git diff --exit-code ENTRY_HEAD SUBJECT_HEAD -- <protected paths>` = empty.
- No protected stash created or popped (`git stash list` empty). Untracked
  evidence/ACT/ledger-projection files only, to be committed as metadata.

## 7. Ledger reconciliation scope

- ALS-01 settled to D1 against the verified predecessor receipts.
- ALS-03 closed/accepted for the bounded retirement (D1).
- ALS-07 readiness corrected as a roadmap alias of the existing
  `EPIC-CLINEMM-FACTORY-INFRASTRUCTURE/UPSTREAM-CATCHUP-RECON01` item (not
  independently dispatchable work).
- No unrelated ledger rows touched; ELMIZATION02, TEL-01..05 and pre-existing
  work ownership preserved.

## 8. Terminal disposition

**D1 SUPERSEDED_ELM_COMPLETION_AUTHORITY_SHADOW_RETIRED_SOURCE_QUALIFIED**
(all mandatory R01–R08 satisfied; source-qualified only, no live/installed claim).

