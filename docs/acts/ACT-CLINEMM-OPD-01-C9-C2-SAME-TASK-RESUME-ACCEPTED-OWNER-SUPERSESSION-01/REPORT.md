# ACT-CLINEMM-OPD-01-C9-C2-SAME-TASK-RESUME-ACCEPTED-OWNER-SUPERSESSION-01

Bounded disposition: **D2** (bounded partial — source repair + real-seam RED/GREEN/ablation/controls
+ C18 conservation delivered; mandatory W4 formal qualification NOT performed).

## 1. Custody (W0)
- Entry root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`
- origin: `git@github.com:s1onique/clinemm.git`; branch `main`
- ENTRY_HEAD: `2d7b3730ad8afe7e9e3b48628ca66a4d537c8b75`; ENTRY_TREE: `47a6db38584a872d0e835b11a962fb9c628a165e`
- git status clean at entry (0 tracked/untracked entries), no stashes, single worktree, no active git op.
- Incident archive `clinemm-incident-manual-incident-my3ms0ja-1-a0aypo.zip` sha256
  `5bbea310c9dcd6e4b3a1c170997af64f4d8513393ca9a7aabce166ae84be801c` (33 files).

## 2. Source map (frozen seams)
- `SdkController.askResponse` (6896) -> `performCanonicalTurnStart` (7030; writes `streaming`
  writer `controller-ask-response` at 7088) -> `followups.askResponse` (7097).
- `SdkFollowupCoordinator.askResponse` (93): pending tool approval -> bound stale approval no-op ->
  ask-question -> queue if active / submittedDuringActiveTurn -> runExclusive recheck -> queue ->
  `continueIdleSession` (idle matching session) -> else `resumeSessionFromTask`.
- `continueIdleSession`: establishResumedActivationBaseline, setRunning(true), resetMessageTranslator,
  resolveContextMentions, fireAndForgetSend. **No** accepted-owner supersession (the defect).
- `resumeSessionFromTask`: startNewSession, onCanonicalRuntimeRebind, resetMessageTranslator,
  fireAndForgetSend. **No** accepted-owner supersession (closely related route).
- `sdk-session-event-coordinator`: `supersedeAcceptedOwner` (1277), `notifyTrustedTaskActivation`
  (1308), `bindAcceptedOwnerOccurrence` (1327), `isTerminalOccurrenceAuthorized` (1358).
- C9 had wired `onTrustedTaskActivation` ONLY into `SdkTaskStartCoordinator` (initTask/reinit).

## 3. Real-seam RED (W1)
Witness: `apps/vscode/src/sdk/__tests__/opd01c9c2.resume-owner-correspondence.test.ts` (trace R).
Run: `apps/vscode/node_modules/.bin/vitest run --config vitest.config.opd01c9c2.ts --root apps/vscode`
with node `/opt/homebrew/bin/node` (v26) on PATH.
On pre-repair source: `expect(sendEntry[0]?.authority.pendingStart).toBe(true)` FAILED — at the
`sdkHost.send` dispatch boundary (before any B emission) the predecessor accepted owner A was
retained (pendingStart=false); the successor's own `iteration_start` could not bind and its
authentic terminal was rejected at the admission fence (incident shape).

## 4. Bounded repair (W2)
Production delta (2 files):
- `apps/vscode/src/sdk/sdk-followup-coordinator.ts`
  - `SdkFollowupCoordinatorOptions.onTrustedTaskActivation?: () => void`
  - `continueIdleSession`: current-operation identity fence after mention resolution
    (`liveSession !== activeSession || liveTask.taskId !== sessionId` -> abandon), then
    `this.options.onTrustedTaskActivation?.()` synchronously before `fireAndForgetSend`.
  - `resumeSessionFromTask`: `this.options.onTrustedTaskActivation?.()` immediately before
    `fireAndForgetSend` (after all task/session/rebind guards).
- `apps/vscode/src/sdk/SdkController.ts`
  - wires `onTrustedTaskActivation: () => this.sessionEvents?.notifyTrustedTaskActivation()` in the
    `SdkFollowupCoordinator` construction.

Same authority kernel (`notifyTrustedTaskActivation` -> `supersedeAcceptedOwner`); no new store,
counter, epoch-derived binding, public/wire type, or blanket behaviour change.

## 5. Same-trace GREEN + ablation (W2)
- GREEN (trace R): at dispatch `pendingStart=true`, `generation` advanced (2->3),
  `displacedRunId=A`; B binds its own independent start; B's own authentic terminal settles
  `resumable` with cause `execution_stagnation_exhausted`, sourceOccurrence=B.
- Ablation (continueIdleSession hook removed) -> same trace RED at the intended admission
  (`pendingStart` false). Restored exact bytes
  (`sdk-followup-coordinator.ts` sha256 `7039c36aa0e1d05825e7a2f2b8a9f4171c03dfcbfb9b507246242ab2c8de163b`)
  and re-ran GREEN.
- Ablation (resumeSessionFromTask hook removed) -> H trace RED at `pendingStart`; restored.

## 6. Conservation controls (W3)
All 17 tests GREEN on committed source (6 C9-C2 + 11 C18 F1):
- R: in-place same-task bare Resume — supersede A before B binds; B terminal resumable.
- H: history-rebuild resume — supersede A before rebuilt run binds; own start/terminal.
- P: stale bound approval decision — consumed no-op (dispatch 1->1, owner/gen/phase unchanged).
- Q: queued follow-up while streaming — dispatch `delivery="queue"`, authority unchanged
  (`pendingStart=true`, `gen=1`).
- X: abandoned resume during deferred mention resolution — newer owner/gen/phase/seq/dispatch
  intact (authAfterNewer==authFinal, dispatch 2->2).
- T: post-binding conservation — same-B repeated start conserves generation, late A terminal no-op,
  B own terminal resumable.
- C18 F1 conservation: 20-row observed table unchanged (schema/values).

## 7. NOT DONE — mandatory W4 formal qualification (the D2 blocker)
No fresh Dafny model/harness (`opd01c9c2.*`), no `dafny verify` / `dafny audit` closure, no compiled
JS oracle, no strict source correspondence, no comparator corruption controls, no receipt/replay.
Therefore W4 is not qualified and D1 is not claimed.

## 8. Gates on committed subject
- `bun factory/scripts/check-repository-hygiene.ts` -> PASS.
- `bunx tsc --noEmit -p apps/vscode/tsconfig.json` -> exit 0 (after fixing two test-file type errors).
- Committed subject: HEAD `9bf860d6b9d25df6734916810a8a48a705f36b21`,
  tree `ff28d3c473fe28d33952d434714ac9561846e179`.

## 9. Exact reopen condition
Perform W4: author `opd01c9c2.resume-owner-supersession.dfy` + harness over frozen C10/C18; fresh
transitive `dafny verify` + `dafny audit` closure (exit 0, zero findings); freshly compiled JS oracle;
strict source-mapped correspondence with comparator corruption controls; receipt + replay; then
re-run the frozen C18 oracle for conservation, all on the committed subject bytes.

