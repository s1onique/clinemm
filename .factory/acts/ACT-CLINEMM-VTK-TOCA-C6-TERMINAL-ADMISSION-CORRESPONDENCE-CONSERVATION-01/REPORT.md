# ACT-CLINEMM-VTK-TOCA-C6-TERMINAL-ADMISSION-CORRESPONDENCE-CONSERVATION-01

TERMINAL_DISPOSITION = D1 TOCA_C6_TERMINAL_ADMISSION_CORRESPONDENCE_SOURCE_QUALIFIED (local TOCA correspondence + formal/authority conservation). DOGFOOD ARTIFACT READINESS: NOT ESTABLISHED — the full canonical adversarial qualification / packaging was NOT executed by the agent and is delegated to the operator (see section 12).

## 1. Entry custody and historical failure receipt

- ENTRY_HEAD = `daccc6217b0bd520a0b4e9750d23c85f13cb0ce3`
- ENTRY_TREE = `e3e985d1ea638b6bb4efcafe86a410d6effc3881`
- Entry tracked tree clean; no active git operation; protected stash `stash@{0}` = `2419b000f533af247bce3457bbfa29118e96eb35` ("On main: SEP01-baseline-vscode") preserved through the whole ACT.
- Historical failure receipt (recovered from the operator's failed canonical dogfood build, disposable worktree `clinemm-dogfood-0s4l9kbt/worktree/apps/vscode`):
  - raw log `/private/tmp/nix-shell.kVsVWj/vtk-toca-run-054oaa/correspondence/correspondence.log`, SHA-256 `777d6c68a2eb82aa380317e302435150fe27b537f497033f391c3b0b1843de38`
  - receipt `correspondence-receipt.txt` (reported prefix `f7944a33…`), process log `correspondence.process.log` (reported prefix `ad504e4a…`)
  - Actual Vitest: 11 files (2 failed / 9 passed), 18 tests (3 failed / 15 passed).
  - Gate failure: `FAIL TOCA_EXTERNAL_GATE_EXECUTION: gate 'correspondence' exited 1`; PROTOCOL blocks `TOCA_C4_C01_RESULT`, `TOCA_C4_C03_RESULT` missing; ROSTER scenarios `SCN_C01_GENERATION_FENCE`, `SCN_C03_INTERVENTION_PUBLICATION`, `SCN_C03_NEW_EPISODE_ADMITS` missing.

## 2. Entry RED — three scenarios and exact assertions

Focused re-run of the two incumbent bridge files under `apps/vscode/vitest.config.toca-correspondence.ts` reproduced the exact RED (`w1-entry-red.log`):

| Bridge / scenario | Assertion |
| --- | --- |
| C01 `SCN_C01_GENERATION_FENCE` | `blockedOutcomeStalledNoProgress` expected 1, received 0 |
| C03 `SCN_C03_INTERVENTION_PUBLICATION` | `publishes()` expected 1, received 0 |
| C03 `SCN_C03_NEW_EPISODE_ADMITS` | `publishes()` expected 1, received 0 |

The absent PROTOCOL/ROSTER blocks were a downstream consequence of the failing assertions (the result blocks are emitted only after real model==production equality), not a parser defect.

## 3. Actual selected runtime-event producer and coordinator ingress

- Producer/adaptor: `sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts` — `turn-started.snapshot.runId` -> legacy `iteration_start.runId`; `run-finished.result.runId` -> legacy `done.runId`.
- Coordinator ingress: `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` — `handleSessionEvent` -> `supersedeAcceptedOwner` (on `pending_prompt_submitted`), `bindAcceptedOwnerOccurrence` (on `iteration_start`), `isTerminalOccurrenceAuthorized` / `terminalEventOccurrence` (at the OPD-01-C3-C8 admission boundary), `applyBlockedCompletionContinuationOutcome`, `reevaluateDeferredCompletionBarrier`.

## 4. Causal discriminator (owner admission vs publication)

A narrowly scoped test-only probe (temporary `apps/vscode/src/sdk/__tests__/zz-toca-c6-discriminator.probe.test.ts`, DELETED before commit) drove the real coordinator ingress (`w1-causal-discriminator.log`, PASS):

1. `pending_prompt_submitted` -> `bcbSuccessorAdmissionGeneration=1`, `acceptedOwnerPendingStart=true`, `acceptedOwnerRunId=undefined`.
2. Anonymous `done` -> refused at the C8 admission boundary with `Logger.warn("stale/unidentified terminal rejected at the admission boundary before translation; preserving current lifecycle (C8 admission atomicity)")`; `blockedOutcomeStalledNoProgress=0` (no publication).
3. Legitimate `iteration_start(runId)` binds the accepted owner; matching `done(runId)` reaches the real BCB/Elm intervention seam -> `publishes=1`, marker reason `stalled_no_progress`, phase `error`, writer `session-event-bcb-blocked-stalled-no-progress`.

Conclusion: production correctly refuses an anonymous terminal; the defect was the OUTDATED FIXTURE CHRONOLOGY (pending prompt -> anonymous done with no accepted start), NOT a production authority defect. No production behaviour was changed.

Sequencing note: the explicit `reevaluateDeferredCompletionBarrier()` must be preceded by `await flush()` (as the incumbent `attemptCompletionWithBarrier` does); otherwise it returns `dedupe_suppressed` because the done-handler enqueue is fire-and-forget.

## 5. Bounded fixture repair and production diff

Fixture-only delta — two bridge files, +152/-4, NO production source touched (the entry->subject diff touches only the two test files):

- `apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c01.generation-fence.bridge.test.ts` (SHA-256 `fedef4cf6a91978fb795ebc5be18a7163cdfba1ef8365e57e45dd953b9241ee0`)
- `apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c03.intervention-publication.bridge.test.ts` (SHA-256 `5c6a480dc41057e080a5327fd6186345cf6b30148aafe50ebc87589f9da1c347`)

Repair content:
- explicit run identities (`RUN_ID`, `FOREIGN_RUN_ID`, `NEW_EPISODE_RUN_ID`) kept independent of TOCA successor-admission generation and episode epoch;
- `bindAcceptedOwnerStart(h, runId)` delivering a legitimate `iteration_start(runId)` through the incumbent ingress;
- `attemptCompletionWithBarrier(h, runId?)` carrying the matching `runId` (anonymous when omitted = negative control);
- `admissionRefusalCount()` helper; focused negative controls: anonymous terminal in the pending-start interval and a mismatched run identity are both refused at the C8 admission boundary with zero publication;
- all original scenarios/steps/rows/assertions preserved.

## 6. Actual GREEN, ablation, restored GREEN

- Focused GREEN (both files, dedicated config): 2 files passed, 3 tests passed, all three mandatory blocks emitted with exact model==prod equality (`w2-two-files-green.log`; C01 `w2-c01-green.log`).
- Ablation: in the repaired files, removed ONLY the owner-start binding and reverted the positive terminal to anonymous (kept all negative controls) -> `w2-ablation-red.log`, EXIT=1, 2 files failed, 3 tests failed, each `expected +0 to be 1` (the original RED assertions returned).
- Restored exact bytes (SHA-256 pre==post verified) -> `w2-restored-green.log`, EXIT=0, 2 files passed, 3 tests passed.

## 7. OPD stale/unidentified/current-owner controls

Existing OPD C7/C8 owner-admission tests run under their ACT-owned route `apps/vscode/vitest.config.opd01c3c8.ts` (aliases `@cline/core` to the compiled artifact; composes C3C5+C3C7+C3C8): `w3-opd-c7c8-route.log` — EXIT=0, 3 files passed, 30 tests passed (c3c5 8, c3c7 12, c3c8 10). NOTE: under the default config these fail with `ClineCore.create` undefined (stale-dist/module-load artifact, not owner-admission RED). All OPD stale/foreign/unidentified/current-owner refusals preserved.

## 8. TOCA exact roster and model/production correspondence

Full dedicated TOCA correspondence gate (`vtk_toca.correspondence.ts`, fresh invocation-owned `TOCA_EVIDENCE_OUT`, nonce `7d33fa86f2fb0c59d2da0a87161d6dfc`): `VTK_TOCA_CORRESPONDENCE=PASS exact=true` (`w3-toca-correspondence-receipt.txt`):

- `BRIDGE_COUNT=11`, `TEST_FILES_PASSED=11`, `TESTS_PASSED=18`
- `SCENARIO_COUNT=22`, `SCENARIOS_VERIFIED=22`, `STEP_COUNT=162`
- `EXACT_ORDERED_EQUALITY=EXACT`
- `CONTROLS_DETECTED=7/7`, `GATE_CONTROLS_DETECTED=7/7`
- `VITEST_EXIT=0`
- `MODEL_SHA256=fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f` (unchanged)

## 9. TOCA Dafny verify/audit/mutants and OPD formal conservation

- TOCA formal gate (`vtk_toca.formal-verify.ts`, `w3-toca-formal-verify-receipt.txt`): `VTK_TOCA_FORMAL_VERIFY=PASS`, `VERIFIED=130`, `ERRORS=0`, `TIMEOUTS=0`, `AUDIT_FINDINGS=0`, `NO_BYPASS_STATIC_SCAN=CLEAN`, `HARNESS_EXPECTED_EQUALITY=EXACT`, `SEMANTIC_PAIR_SENSITIVITY=ALL_DIFFER`. `MODEL_SHA256=fab72cc5…`, `HARNESS_SHA256=0619be4c3f4249ea202f9f81164f0758e42366e8a8ca1fac9884402d710b12ad` unchanged.
- TOCA mutation campaign (`vtk_toca.mutants.ts`): `VTK_TOCA_MUTANTS=PASS killed=10/10` (10 targeted model mutants semantically rejected + M11–M13 comparator/roster/evidence controls detected).
- OPD predecessor formal (`opd01c3c8.formal-verify.ts`, `w3-opd-formal-verify.log`): 76/77 rows pass. ALL substantive authority rows PASS (A01 verify/audit both frozen models, all 13 mutants, CORP, and the full C7/C8/C9 owner-admission SEAM corpus O2/O3/T1a-d/T2a-c/O4a-b/T3/A1a-b/A2a-d/A3a-b/A3-excl/A3c/E1/E2-a/E2-b + aggregate). SINGLE failing row `A02`: `production:agent-runtime` manifest mismatch (expected `d8597bd9…` observed `a489785e…`). PROVEN PRE-EXISTING and NOT ACT-owned: `agent-runtime.ts` is unmodified (working SHA-256 == git HEAD version), the manifest file is clean, and git history shows `agent-runtime.ts` last changed by predecessor `cf91c683d` (ACT-CLINEMM-HAA-04-03-C4, 15:29) AFTER the OPD manifest was committed at `6d3fce1be` (12:46). ACT forbids reopening HAA-04. `opd01c3c8.formal-verify.ts` is NOT invoked by the canonical VTK gate.

## 10. Uncovered / unobservable formal scope

No new semantic Dafny theorem was required: the change is fixture-only (test chronology), and the TOCA model/harness bytes are unchanged (`fab72cc5…`, `0619be4c…`). `formal-coverage.md` maps the conserved obligations to the affected producer/consumer bridge. The only formal gap observed is the pre-existing, out-of-scope OPD `A02` manifest drift (section 9).

## 11. Affected lint / typecheck / hygiene and artifact gates

- repository hygiene gate: EXIT=0 — `repository-root hygiene gate PASS: 23981 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths` (`w3-hygiene.log`)
- biome lint (both repaired files): EXIT=0 — `Checked 2 files. No fixes applied.` zero diagnostics (`w3-lint.log`)
- apps/vscode `bunx tsc --noEmit`: EXIT=0, zero errors (`w3-tsc.log`)

Zero ACT-owned diagnostics.

## 12. Full canonical adversarial qualification and next boundary

The full canonical adversarial VTK qualification (`qualify.sh --adversarial`) and dogfood packaging were NOT executed by the agent — the operator halted the dogfood build and will perform it manually. An earlier agent-started background packaging attempt (`python3 scripts/build-dogfood-vsix.py`, build-only) exited before reaching VTK qualification at its `bun install --frozen-lockfile` step (`better-sqlite3` install script exit 1, a pre-existing packaging-dependency environment artifact), cleaned up its detached worktree, and left the main tree clean.

- FULL_CANONICAL_ADVERSARIAL_QUALIFICATION_VERDICT_AND_NEXT_BOUNDARY = NOT_EXECUTED_BY_AGENT (operator manual). Next boundary = operator runs `python3 scripts/build-dogfood-vsix.py` (build-only) from clean FINAL_HEAD; it internally executes `qualify.sh --adversarial`.
- NORMALIZATION_CAMPAIGN_CONSERVATION = NOT_REOBSERVED_BY_AGENT in this session (last observed PASS 3/3 in the operator's entry receipt; the operator's manual full gate will re-confirm).
- DOGFOOD_PACKAGING_OUTCOME_AND_ARTIFACT_IDENTITY = NOT_PRODUCED_BY_AGENT (no VSIX built by the agent).
- VSIX_INSTALL = NOT_AUTHORIZED; LIVE_QUALIFICATION = NOT_EXECUTED; PUSH = NOT_PERFORMED; HAA04_SCOPE = UNCHANGED.

## 13. Subject and final identity

- SUBJECT_HEAD = `4535f7b1b76709469a6780063cdd977f1b48f0e6`
- SUBJECT_TREE = `ae05da44f963b8f001b3cb7c0affc230e1b3147a`
- FINAL_HEAD/TREE = this evidence commit (discovered after committing; recorded in the terminal report).


