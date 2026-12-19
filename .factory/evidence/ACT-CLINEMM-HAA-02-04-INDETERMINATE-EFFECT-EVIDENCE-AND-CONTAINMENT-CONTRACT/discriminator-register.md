# ACT-CLINEMM-HAA-02-04 — Discriminator register (W3, K1–K4)

## Seam selected
The selected evidence-to-presentation consumer is the qualified readback/translation route:
`FileSessionService` writer → persisted `messages.json` → `LocalRuntimeHost.readSessionMessages`
(`local-runtime-host.ts:3549-3560`) → `SdkTaskHistory.getClineMessages` (`sdk-task-history.ts:614-649`) →
`sdkMessagesToClineMessages` (`message-translator.ts:3409-4054`), plus the webview consumers
(`messageUtils.filterVisibleMessages`, `buttonConfig`).

## Execution decision
**No new passive test file was written.** K1–K4 are already answered by the executed parent witness
`apps/vscode/src/sdk/__tests__/act-clinemm-haa-02-02.persisted-transcript-readback-correspondence.test.ts`
(writer→reader→projection, 9 assertions). Rather than duplicate it, the parent witness was **re-executed at the
current subject** through the incumbent SDK-AFV qualified-witness launcher, which rebuilt the consumed compiled SDK
closure and bound source↔artifact identity:

- command: `bun factory/scripts/run-sdk-qualified-witness.ts --test src/sdk/__tests__/act-clinemm-haa-02-02.persisted-transcript-readback-correspondence.test.ts --expect-passed 9` (run from repo root; the launcher refuses from `apps/vscode`)
- exit **0**, outcome **`FRESH_AFTER_REBUILD`**, `receiptDigest = postRunReceiptDigest = 46ee656105fe6e36766d233daa1631231b4aee1176b40c3b8de02717819b4e2a`, `postRunReverificationMismatch: null`
- witness result: **9 passed / 0 failed**
- receipt: `raw/02-parent-afv-witness-summary.txt`

Source correspondence for the composed categories: the projection and reader files are byte-identical to the blobs
used by the executed witness (see `admission.md` blob table; `git diff` empty for `message-translator.ts`,
`sdk-task-history.ts`, `local-runtime-host.ts`, `session-manifest-store.ts`, `file-session-service.ts`).

## Case register

| Case | Input (synthetic persisted record / passive observation) | Question | Classification | What was actually observed |
| --- | --- | --- | --- | --- |
| **K1** | Valid matched result of a distinguishable occurrence (persisted `tool_use` + matched `tool_result` keyed by `tool_use_id`) | What appears at the selected consumer? | **EXECUTED_AT_SELECTED_SEAM** (parent witness, re-run here) | The result payload is projected **into the same row as its tool input** (command text + `Output:` section containing `ALPHA-OBSERVED`); two distinguishable occurrences stay separate and non-crossed. The structured `toolCallId` is **not** carried by the projected row. |
| **K2** | Same status and occurrence representation, **no matching result** | Is a result invented? Is uncertainty discernible? | **EXECUTED_AT_SELECTED_SEAM** | **Nothing is invented**: the unmatched call projects its tool/command input only — no `Output:` section, no error row — flushed after the trailing ask row. Uncertainty is **not labelled explicitly**; it is discernible only as *absence*. The `ask:"completion_result"` row is still emitted, so a missing result does **not** suppress the completion marker. Not inferable: whether the call was never admitted, invoked with unknown outcome, or lost. |
| **K3** | Same missing-result evidence, different supported session status (`completed` vs a non-terminal status) | Does status alter the presentation, independently of evidence? | **EXECUTED_AT_SELECTED_SEAM** | Changing only the persisted status leaves the projected rows **identical** for the tested non-error fixtures; status only gates whether the trailing assistant text may be **retagged** as completion (`finalTurnCompleted`, `sdk-task-history.ts:640`; gate `message-translator.ts:4033`), and it is readable independently via `getSessionStatus` (685-691). Status adds or removes **no** result evidence. |
| **K4** | Attributable reported error (`is_error: true` on the matched `tool_result`) | Does the representation preserve the reported error without claiming no effect? | **EXECUTED_AT_SELECTED_SEAM** | The error **is preserved as text**: `Error: <text>` inside the command row's output section, or a `say:"error"` row for a generic tool; it makes `wasErrorSeen()` true (which suppresses the later `completion_result` ask row and the completion retag). It is **not** preserved as a structured boolean, and nothing in the projection states or implies that no external effect occurred. |

## Explicitly excluded / unreachable cells
- **`NOT_ADMITTED_ESTABLISHED` presentation**: no selected producer emits a structured pre-admission refusal into the
  persisted transcript. The refusal exists only as a runtime-produced result (`admission_authority_invalidated`,
  source only: `agent-runtime.ts:13743`) and would need an approval/admission round-trip and an executor seam, both
  forbidden here → **source-only / NOT_ESTABLISHED at the persisted boundary**.
- **`INVOCATION_OBSERVED` presentation**: `toolExecutionInvoked` is in-memory only (`agent-runtime.ts:13754`, reported
  at 14010/14033); it never reaches persistence → **unreachable at this seam**.
- **Explicit indeterminate label**: the real projection has no such label. Its absence is reported here as a
  **representation gap**, not treated as a pre-existing invariant; no label was manufactured.
- **Runtime-produced tool occurrence identity**: still NOT_ESTABLISHED (HAA-02-03); K1–K4 operate on the persisted
  writer/reader shapes.

## Limits of these results
- All inputs are inert synthetic persisted data in a disposable test directory produced by the real writer; no tool
  executed, no shell ran, no provider contacted, no real session touched.
- The witness is a **read-only display** path: no enforcement or containment authority is exercised or claimed.
- Ordering is ordered-input only; permutation/concurrency/redelivery were not exercised.
- K3's status independence holds for the tested statuses and non-error fixtures; a status-independent *labelled*
  indeterminate presentation does not exist to be tested.
