# VTK-08-C2 — W1 authority-map DELTA (mandatory-work / completion authority)

ACT_ID=ACT-CLINEMM-VTK-08-C2-MANDATORY-WORK-AUTHORITY-AND-FORMAL-CONTRACT-RECONCILIATION
Subject: HEAD a4e0268ebb1d4c554f66ac3da4f898d536020a8b, tree 5954d737511da15b6356299af17a30bf16c0a0f8
(branch main -> origin/main). Line numbers are observations, declaration NAMES are the subject.

## 1. The decisive new finding (delta over C1)

C1 recorded correctly that `readMandatoryOutstanding` / `deriveTwlProgress`
(`task-work-ledger/progress-projection.ts:230,265`) is reader-only and does NOT
reach `reevaluateDeferredCompletionBarrier`.

C2 adds the missing upstream fact: TWL DOES authoritatively refuse completion
at the SDK runtime's own completion decision seam, through the REAL production
installation:

| Element | Source (observed at subject) |
| --- | --- |
| policy installation | `apps/vscode/src/sdk/cline-session-factory.ts:1920-1928` — `completionPolicy: { completionGate: async (sessionId) => taskWorkLedgerCompletionGate(sessionId) }` |
| gate implementation | `apps/vscode/src/sdk/task-work-ledger/session-host.ts:2871` `taskWorkLedgerCompletionGate` → `taskWorkLedgerCompletionHold` (:2618) → `evaluateTaskWorkLedgerCompletionHold` (:2632) |
| gate consumption (the REAL completion decision) | `sdk/packages/agents/src/agent-runtime.ts:3780` `getCompletionGateHold()`; called at `:4145` (`getCompletionReminderMessages`, zero-tool-call success path) and `:7529` (terminal-completion-tool success path, `submit_and_exit` / `attempt_completion`) |
| hold semantics | a string HOLD → delivered as a runtime reminder and the loop `continue`s (never terminates); `{terminate:true, reason}` → `applyStopControl` → authoritative `aborted`; a throw → conservative HOLD |
| authoritative settlement of the kernel state | `evaluateCompletion()` / `verifyItem()` / `attestSemanticCompletion()` (kernel-authorised transitions); terminal ledger state short-circuits only through the same gate (`session-host.ts:2425`) |

So: **the exclusion of an outstanding genuinely-mandatory obligation is UPSTREAM
of the deferred completion barrier** (SDK runtime completion gate), NOT a
predicate of `reevaluateDeferredCompletionBarrier`.

## 2. The deferred barrier remains a SEPARATE downstream seam

`SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier()`
(`apps/vscode/src/sdk/sdk-session-event-coordinator.ts:3161`) contains no TWL
reference (grep for `taskWorkLedger|TaskWorkLedger|completionGate|mandatoryOutstanding`
in that file: no hits). Its conjuncts are the TS/observation/containment facts
(C1 §3 list, revalidated) and its final gates are
`checkElmCompletionAuthority` (:2747/:2768) and the CFC10AR01 commit-boundary
containment revalidation (:3971-3987) before
`setTurnPhase("completed", undefined, "session-event-turn-complete-completed")`
(:4016). The immediate `turn_complete` commit site (:7063) is a separate path
and is NOT covered by a deferred-only result.

## 3. Correlation and identity

- TWL gate correlation key: `sessionId` (the ledger binds `taskId: sessionId`
  at the identity-boundary attachment seam; the gate is asked with
  `config.sessionId`).
- Deferred barrier correlation key: `{sessionId, taskId, epoch}` marker triple
  (`deferredCompletionBarrier`), preserved across re-registration
  (`marker.completionAuthorityRow`, VCC-03I-R, :3941/:3977).
- The two seams share the session identity; neither reads the other's private
  projection. `mandatoryOutstanding` is a presentation/reader projection only.

## 4. What is NOT established by this delta

- No theorem that every completion caller is guarded (only the observed
  success paths in the SDK runtime and the deferred barrier).
- No claim about the immediate path, cross-epoch isolation, or global
  commitment cardinality.
- Unobservable in this ACT: live model behaviour, installed VSIX behaviour.
