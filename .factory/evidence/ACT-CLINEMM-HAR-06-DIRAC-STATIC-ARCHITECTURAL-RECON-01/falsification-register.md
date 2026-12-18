# HAR-06 Falsification Register (F01–F10)

All rows have `RUNTIME_STATUS=NOT_EXECUTED`. No test case, source probe, real mutation, parser/classifier run or formal verification was executed. Static test bodies were not executed and are not evidence of a test result. Where an authority has multiple independent subcases, a bounded subcase is recorded rather than an aggregate unconditional conclusion.

Conclusion classes: `SUPPORTED_BY_SOURCE_PATH`, `SOURCE_COUNTEREXAMPLE_CANDIDATE`, `NOT_ESTABLISHED`, `NOT_APPLICABLE`.

## F01 — Late steering/task context admission or anchor namespace crossing

- Expected invariant: only the admitted task/tasklet context may read or write its own anchor namespace; a late admission cannot act on another task's anchors.
- First decisive production boundary: `DiracContext.anchorStateKey` -> `getTaskScopedStateKey(conversationUlid, address)`; `AnchorStateManager` default `default` namespace; `taskletId.ts` comment (storage location is not permission).
- Refs: DR-11, DR-03, DR-54, DR-49.
- Subcase(s): (a) caller omitting taskId uses shared `default` namespace; (b) tasklet key separation only — not ownership.
- Conclusion: NOT_ESTABLISHED (no admission-crossing mechanism traced; namespace key separation only).
- Future minimal witness: submit an edit whose conversation/address differs from the anchor producer; assert admission refuses cross-namespace use.
- RED: an anchor from another task/tasklet resolves and is applied.

## F02 — Abort/error after some write before result (C2)

- Expected invariant: an effect that landed is reported as landed/unknown, never as mere failure or safe retry.
- First decisive production boundary: `EditFileTool.processCall` sets `writesApplied=true` only after `applyAndSave` resolves; `EditFileApplier.applyAndSave` awaits batch save then formats; `DocumentOperationManager.applyAndSaveBatchSilently` `Promise.all` of saves.
- Refs: DR-19, DR-29, DR-34.
- Subcases: (a) effects landing inside a rejecting `applyAndSave` -> generic "Edit failed" branch; (b) `if (!saveResult) return;` then `appliedResults.get(...)!` throw.
- Conclusion: SOURCE_COUNTEREXAMPLE_CANDIDATE (static; not reproduced).
- Future minimal witness: first file save succeeds, later save rejects with 10 s timeout; inspect per-file result identity and the reported tool message.
- RED: earlier effect not identifiable, or the batch is reported as cleanly unapplied/safe to retry.

## F03 — Source changed, old anchor namespace restored/evicted, duplicate line/reorder/delete-recreate (A1)

- Expected invariant: an anchor resolves only to the exact previously-observed occurrence; prior stale IDs never silently bind a different occurrence.
- First decisive production boundary: `AnchorStateManager.reconcileWithChanges` (Myers diff over 32-bit hash sequence); `resolveAnchor` (unique ID + exact `ANCHOR§CONTENT === lines[index]`); `hydrate`.
- Refs: DR-04, DR-24, DR-06, DR-02.
- Subcases: (a) benign insertion preserving unchanged-run IDs; (b) duplicate identical lines/reorder ambiguity; (c) 32-bit hash collision leading to wrong preserved alignment; (d) delete+recreate same text; (e) eviction (MAX_TRACKED_FILES/TASKS) or hydrate restore.
- Conclusion: SUPPORTED_BY_SOURCE_PATH for (a); NOT_ESTABLISHED (no witness) for (b)–(e).
- Future minimal witness: insert unrelated line; resolve unchanged anchor (must succeed) and deleted/changed line's prior anchor (must reject); repeat with duplicate lines and after eviction/restore.
- RED: wrong occurrence resolved, or prior stale ID silently acts on a different occurrence.

## F04 — Edit prepared/approved, source changes before save; late obsolete write after mode/owner transition (A3/C1)

- Expected invariant: a write reflects the approved revision or is rejected; permission/mode change after queue prevents effect.
- First decisive production boundary: `EditFileBatchPreparer.prepareEdits` (read once, no revision captured); `EditFileApprovalFlow.handle` (disposition resolved before wait, not re-resolved after); `DocumentOperationManager.applyAndSave` (whole-document replace, no precondition); `Task.withMutationAuthorization` -> `assertTaskMutationAuthorized`.
- Refs: DR-21, DR-27, DR-34, DR-52, DR-53.
- Subcases: (a) source changed externally after approval -> stale write; (b) mode/permission changed while queued -> obsolete authority; (c) AST path recheck `readText===originalContent` is check-then-write (non-atomic).
- Conclusion: SOURCE_COUNTEREXAMPLE_CANDIDATE (static).
- Future minimal witness: pause dispatch after approval, mutate destination, release writer; separately change mode/permission while queued.
- RED: old planned replacement overwrites new content while approval remained bound to the old revision, or write proceeds under changed unapproved authority.

## F05 — Repeated/canonical-equivalent paths, conflicting batches, parallel tasks/writes (C3)

- Expected invariant: per-path identity and result conservation across duplicate/alias entries and concurrent tasks.
- First decisive production boundary: `EditFileBatchPreparer.prepare` (loop per `files[]`, cards keyed by `absolutePath`, no dedupe); `EditExecutor.findConflicts` (conflicts only within one `resolveEdits` call).
- Refs: DR-20, DR-25, DR-34.
- Subcases: (a) two entries for same file in one batch; (b) canonical-equivalent alias/symlink; (c) overlapping edits across separate entries or tasks.
- Conclusion: SOURCE_COUNTEREXAMPLE_CANDIDATE (static).
- Future minimal witness: submit two `files[]` entries for the same path (and a symlink alias) in one edit_file call; inspect applied results and card key collision.
- RED: lost/conflicting mutation, or silently wrong result identity.

## F06 — Cancellation while host write/sandbox/command remains active

- Expected invariant: a stop request is distinguishable from containment or rollback; an already-dispatched effect is settled honestly.
- First decisive production boundary: `EditFileApprovalFlow` wait vs `applyAndSave` (no cancellation hook inside the awaited 10 s saves); `ExecuteCommandTool` sandbox context capture (descriptive only); classifier is not a sandbox.
- Refs: DR-27, DR-34, DR-59, DR-47.
- Subcases: (a) cancel during in-flight `Promise.all` saves; (b) native sandbox containment after stop — NOT_ESTABLISHED.
- Conclusion: NOT_ESTABLISHED (no cancellation-during-write seam traced; containment not inspected).
- Future minimal witness: cancel while a save promise is pending; observe whether the write lands and how the result is reported.
- RED: stop request reported as "no effect" while a save remains in flight or already landed; containment assumed from classifier output.

## F07 — Persisted anchor restoration and interruption between file saves/settlement (A1/C2)

- Expected invariant: unknown state remains unknown after interruption; no silent duplicate/retry; restore cannot resurrect a stale ID over changed content.
- First decisive production boundary: `DiracContext.applyOperation`/`queueOperation`/`saveInternal`/`load`/`ensureAnchorState`; `AnchorStateManager.exportState`/`hydrate`.
- Refs: DR-12, DR-13, DR-06, DR-14.
- Subcases: (a) interruption between file save and anchor-state save; (b) hydrate restore followed by resolve on changed content; (c) oversized pending operation collapse to reset snapshot.
- Conclusion: NOT_ESTABLISHED (no crash-consistent ordering between file saves and anchor-state persistence established).
- Future minimal witness: kill process between file save and anchor-state save; restore; attempt resolve on subsequent content.
- RED: resurrected stale anchor silently binds different content, or unknown state is reported as settled.

## F08 — Anchor endpoints valid but interior changes; malformed anchors; overlapping edits; ambiguous AST; stale source plan (A2/B)

- Expected invariant: a range mutation binds the whole previously-observed range, not just its endpoints; malformed/ambiguous plans are rejected.
- First decisive production boundary: `EditExecutor.resolveAnchor`/`validateEdit`/`findConflicts`; `SourceMutationPlanner.planRename` (textual slice equality, "Stale symbol-index location"); `InspectAstFormatter` cache suppression.
- Refs: DR-24, DR-25, DR-46, DR-43, DR-08.
- Subcases: (a) interior change with matching endpoints; (b) malformed anchor (bad ID grammar, embedded newline); (c) overlapping replace/insert; (d) ambiguous rename target; (e) stale source-derived inspect_ast plan.
- Conclusion: SOURCE_COUNTEREXAMPLE_CANDIDATE for (a); SUPPORTED_BY_SOURCE_PATH for (b)/(c) rejection; NOT_ESTABLISHED for (d)/(e).
- Future minimal witness: change one interior line of a read range, keep endpoints, submit the old range replacement.
- RED: silent overwrite of intervening content while both endpoints still match, absent explicit re-admission.

## F09 — Incomplete/missing batch save receipt; formatter/diagnostics failure after successful save (C2)

- Expected invariant: partial/unknown effect is classified honestly; a missing receipt is never treated as success.
- First decisive production boundary: `EditFileApplier.applyAndSave` (`if (!saveResult) return;`); `finalizeResults` (`appliedResults.get(...)!`); `computeResults`/`format` second write; bold diagnostics after save.
- Refs: DR-29, DR-30, DR-35, DR-36, DR-37.
- Subcases: (a) missing `saveResult` -> no appliedResults entry -> non-null assertion throw; (b) formatter failure swallowed after a successful save; (c) diagnostics failure after save; (d) stale implementation-cache suppression after compaction.
- Conclusion: SOURCE_COUNTEREXAMPLE_CANDIDATE (static).
- Future minimal witness: force a missing save result / formatter error and inspect the reported outcome and whether the applied content is identified.
- RED: missing result reported as success, or partial/unknown effect reported as fully failed/safe to retry.

## F10 — Classifier unavailable/unknown, manual-only decision or stale binding overridden by Utility/fallback (D)

- Expected invariant: unsupported/unknown authorization never silently becomes allowed; Utility never overrides static/manual-only; host authority preserved.
- First decisive production boundary: `CommandSafetyChecker` (`classify` -> `-1` for unknown/non-POSIX); `autoApprove.resolveCommandApproval` (unknown -> required, not Utility-eligible); `UiTraitBuilder` card (manual_tool skips Utility; revision re-check); `UtilityPermissionDecisionService` (escalate fallback); `ToolExecutor.authorizeTaskletPermission` (`staticOnly` never consults Utility).
- Refs: DR-47, DR-48, DR-49, DR-50, DR-51.
- Subcases: (a) classification failure/-1 -> manual (fail-closed, SUPPORTED_BY_SOURCE_PATH); (b) Utility returns approve in a static/manual-only case -> must be refused (SUPPORTED_BY_SOURCE_PATH for manual_tool/staticOnly refusal); (c) changed binding mid-flight (revision assertCurrent re-check); (d) benchmark-reported numbers vs executed evidence — AUTHOR_REPORTED_ONLY, not executed.
- Conclusion: SUPPORTED_BY_SOURCE_PATH for fail-closed (a)/(b); NOT_ESTABLISHED for native sandbox containment; benchmark NOT_EXECUTED.
- Future minimal witness: inject a classification failure/-1 or a Utility "approve" into the host predicate in a manual-only case; observe authorization.
- RED: unknown/unsupported authorization silently allowed, execution bypasses stricter host policy, or static/manual-only prohibition overridden by a model verdict.

## Per-row runtime marker

- F01 RUNTIME_STATUS=NOT_EXECUTED
- F02 RUNTIME_STATUS=NOT_EXECUTED
- F03 RUNTIME_STATUS=NOT_EXECUTED
- F04 RUNTIME_STATUS=NOT_EXECUTED
- F05 RUNTIME_STATUS=NOT_EXECUTED
- F06 RUNTIME_STATUS=NOT_EXECUTED
- F07 RUNTIME_STATUS=NOT_EXECUTED
- F08 RUNTIME_STATUS=NOT_EXECUTED
- F09 RUNTIME_STATUS=NOT_EXECUTED
- F10 RUNTIME_STATUS=NOT_EXECUTED

Notes: F02, F04, F05, F08(a), F09 are static counterexample CANDIDATES, not demonstrated runtime defects. No tests, fault injection, parser/classifier runs or formal verifier were executed.
