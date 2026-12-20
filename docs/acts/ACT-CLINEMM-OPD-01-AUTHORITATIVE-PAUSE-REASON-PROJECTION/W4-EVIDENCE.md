# ACT-CLINEMM-OPD-01 — W4 EXECUTION EVIDENCE (observed)

Toolchain: bun at /opt/homebrew/bin/bun, git 2.54.0, vitest 4.1.10.

## Entry custody

- REPO = /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
- BRANCH = main (origin s1onique/clinemm; upstream cline/cline)
- ENTRY_HEAD = 5c71c0ca775c669484e22d50e102a70d7dca0b1d
- ENTRY_TREE = 39fccd0fda84a6b2aea3ca81718f181cef47f419
- `git status --short` at entry: clean (no tracked/staged dirt)
- No active git operation (no MERGE_HEAD / rebase / *.lock)
- Protected stashes preserved: stash@{0} (daf01-wip), stash@{1} (b2bf0c6c1 WIP)
- Worktrees: 13 pre-existing prunable /private/tmp worktrees preserved, untouched

## RED

Command/exit: see W1-RED.md; ablation run exit 1, `Tests 3 failed (3)`.
Transcript: `evidence/RED-ablation-transcript.txt`.

## Focused + regression suites (host, vitest)

```
cd apps/vscode && bun x vitest run --config vitest.config.ts \
  src/sdk/__tests__/authoritative-pause-reason-projection.opd01.test.ts \
  src/sdk/turn-state-tracker.test.ts \
  src/sdk/__tests__/turn-phase-contract01.tpc01.test.ts \
  src/sdk/__tests__/abort-origin-boundary-classification.aboc01.test.ts \
  src/sdk/__tests__/turn-ownership-closure01.matrix.test.ts
-> Test Files 5 passed (5) ; Tests 101 passed (101) ; exit 0
```

## Focused + regression suites (webview, vitest)

```
cd apps/vscode/webview-ui && bun x vitest run \
  src/components/chat/task-header/taskHeaderTelemetryHelpers.test.ts \
  src/components/chat/task-header/TaskHeaderTelemetry.test.tsx \
  src/components/chat/chat-view/shared/turnStateSelectors.test.ts
-> Test Files 3 passed (3) ; Tests 111 passed (111) ; exit 0
```

BASELINE NOT-PASS (honest, NOT normalized): `buttonConfig.test.ts` has 2 failing tests
at HEAD unrelated to this ACT:

```
FAIL buttonConfig.test.ts > Mistake Limit Advisory — ACT-CLINEMM > via TurnState error phase, mistake_limit anchored message does NOT escalate to api_req_failed
FAIL buttonConfig.test.ts > buttonsForPhase (TurnState-driven) > error phase with mistake_limit anchor falls back to api_req_failed
-> expected api_req_failed (Retry/Start New Task) but received Continue/Dismiss
Tests 2 failed | 147 passed (149)
```

`buttonConfig.ts` / `buttonConfig.test.ts` are untouched by this ACT and import none of
its files; the failure is a pre-existing baseline condition and is left as observed.

## Typecheck / lint

```
cd apps/vscode && bun x tsc --noEmit                         -> exit 0 (no output)
cd apps/vscode/webview-ui && bun x tsc -p tsconfig.app.json --noEmit -> exit 0 (no output)
cd apps/vscode && bun x biome lint --config-path ./biome.jsonc \
  --diagnostic-level=error <8 changed files>                 -> 0 errors
```

## Canonical repository gate

```
bun run verify:repository-hygiene
-> repository-root hygiene gate PASS: 23024 tracked paths, 0 ephemeral root fixtures ; exit 0
```

## Repair delta (files owned by this ACT)

- `apps/vscode/src/shared/pause-reason.ts` (NEW) — closed cause vocabulary, writer/
  applied-stop classification, total label mapping, bounded detail + presentation.
- `apps/vscode/src/shared/ExtensionMessage.ts` — optional `TurnState.pauseReason`.
- `apps/vscode/src/sdk/turn-state-tracker.ts` — commits `pauseReason` in the SAME
  mutation as the phase/seq/writerId/epoch; cleared by ANY non-resumable phase.
- `apps/vscode/src/sdk/turn-abort-origin.ts` — `getRetainedAppliedStopEvidence`,
  `resolvePauseCauseForWriter` (reads the retained applied stop of the ACTIVE session).
- `apps/vscode/src/sdk/SdkController.ts` — wires the resolver into the tracker.
- `apps/vscode/webview-ui/.../taskHeaderTelemetryHelpers.ts` — TaskHeader label reads
  the shared pause mapping when the resolved phase is `resumable`.
- `apps/vscode/webview-ui/.../ActionButtons.tsx` — resume panel renders the same
  label + bounded detail next to the unchanged Resume Task button.
- Tests: new OPD-01 witness; two expectations updated for the new explicit
  "Paused — reason unavailable" legacy fallback.

Not changed: resume action/dispatch/eligibility, runtime stop authority, stagnation
thresholds/budgets, TWL accounting, recovery policy, verification safeguard, incident
exporter.
