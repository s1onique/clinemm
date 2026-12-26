# ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C2 — evidence index

Disposition: **D2 — TWL_TERMINAL_DURATION_TELEMETRY_C2_BOUNDED_PARTIAL_QUALIFICATION_GAP**.
F05 is repaired and evidenced RED → GREEN at the real receiving seam. Semantic mutants and
the residual D02–D05/D10–D13 panels, consumer/CQ graph remain NOT EXECUTED; root is
BLOCKED/unattested (prerequisites at the end).

## W0 — custody

Root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`, origin
`git@github.com:s1onique/clinemm.git`, branch `main`. ENTRY_HEAD
`1425a01c639d37f8048b8a21928c28ba5f0c35a6`, tree `8fc455111a0b09da8d46f09fafe2d6a5640c8eb2`,
clean; no MERGE/CHERRY_PICK/REBASE/index.lock; 2 protected stashes and 14 prunable
`/private/tmp` worktrees untouched. `git diff --name-status cfd81e918..HEAD` and
`3bed87885..HEAD` over `apps/vscode/src/sdk/task-work-ledger` + `sdk/__tests__` show NO
change to any C1 subject path. Predecessor evidence untouched.

## W1 — F05 RED → repair → GREEN

Probe `probes/f05-receiving-validation-repro.ts` (SYNTHETIC + REAL_PRODUCTION_CODE):

- RED exit 1: same-subject nonconserving duration admitted and rendered
  (`- accounted task duration: 1ms — active 2ms / human waiting 0s / unclassified 0s`);
  same-subject missing `duration` threw
  `TypeError: undefined is not an object (evaluating 'duration.elapsedMs')`.
- GREEN exit 0: both degrade to `durationAvailability: unavailable, duration: null`.

Permanent regressions `apps/vscode/src/sdk/__tests__/terminal-telemetry-receiving-validation.c2.test.ts`
(12 tests; real binder/builder/resolver/Ledger binding/publisher — only adverse input synthetic):

- RED (production files reverted to ENTRY_HEAD): `Tests 9 failed | 3 passed (12)`, exit 1.
  Assertions: `expected { elapsedMs: 1, activeMs: 2, …(3) } to be null`;
  `expected [Function] to not throw an error but 'TypeError: undefined is not an object
  (evaluating 'duration.elapsedMs')' was thrown`; `expected { elapsedMs: 16000, …(4) } to be null`;
  `expected +0 to be 1`; `expected undefined to be 'available'`.
- GREEN (repair restored, sha256 re-verified): `Tests 12 passed (12)`.

Repair (minimal, ACT-owned):

- `sdk/task-work-ledger/terminal-task-timing.ts`: factored `validateDurationFields` (one
  shared OBS05-field primitive); added `admittedAnchor` (canonical UTC round-trip),
  `readReceivedField` (read-once; throwing getter = unreadable component),
  `admittedReceivedDuration` (unavailable carries no numbers; available⇔complete,
  partial⇔partial; conservation fail-closed), `admitReceivedTaskTimingForSubject`
  (identity+scope all-or-nothing, anchors/duration independent, returns a freshly built
  object); `bindTaskTimingToSubject` routes through it; exported `admitReceivedTaskTiming`.
- `sdk/task-work-ledger/terminal-telemetry-report.ts`: `buildTerminalTelemetryReport`
  re-admits the received timing once and renders from the SAME checked value.

No Elm/Ledger schema, OBS05 semantics, persistence/restore/phase-write, header publication
identity, settlement/authority, webview UI or provider text change.

## W4 — gates executed at the repaired subject

- `bun run --cwd=apps/vscode test:vitest src/sdk/__tests__/terminal-telemetry` → 6 files, **44 passed**
- `bun run --cwd=apps/vscode test:vitest src/sdk/task-work-ledger/terminal` → 3 files, **50 passed**
- `bun x tsc --noEmit -p apps/vscode/tsconfig.json` → exit 0
- `bun factory/scripts/check-repository-hygiene.ts` → PASS (28342 tracked paths)
- scoped `biome check --config-path ./biome.jsonc --diagnostic-level=error` on the 3 ACT-owned
  files → clean after a staged `biome format --write`

## W2 — D01–D14 (honest)

PASS: D01, D04, D07, D08, D09. PARTIAL: D02, D03, D06, D10, D13, D14.
NOT_EXECUTED: D05, D11, D12.

## W3 — semantic mutants

NOT EXECUTED: M1a, M1b, M2, M3a, M3b, M4a, M4b, M5a, M5b. None was applied, so no mutant
residue exists.

## Root settlement — BLOCKED/unattested (D2)

Reopen prerequisites: (1) execute M1a–M5b with before/after hashes and post-restore GREEN;
(2) close D02/D03/D05/D06/D10/D11/D12/D13 witnesses; (3) run webview terminal-footer
consumer, persistence/restore, copy/export and provider/model isolation suites;
(4) establish the native mandatory Dafny/CQ applicability graph for the changed
`sdk/task-work-ledger` subjects and execute applicable qualification; (5) bind
QUALIFYING_HEAD/tree and re-run gates at that identity.

No VSIX build/install, activation, dogfood, live deployment or remote push. Manual artifact
and live qualification are operator actions.
