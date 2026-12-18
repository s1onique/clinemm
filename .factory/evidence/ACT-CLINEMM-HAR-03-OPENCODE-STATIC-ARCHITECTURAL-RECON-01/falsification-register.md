# Falsification Register — ACT-CLINEMM-HAR-03 (OpenCode, static)

F01–F10 reused from ACT-CLINEMM-HAR-01 so results can be compared. Every row: **RUNTIME_STATUS=NOT_EXECUTED**. Static source reasoning only; no runtime execution, fault injection, synthetic trace or formal model. Outcomes are bounded by pinned OpenCode `285ae0a4e7d11efa8591fed211fa4183957a5802` and ClineMM `0e0d1380ac3b6de5b60fe3e706e4eb400511e312`. Allowed outcomes: SUPPORTED_BY_SOURCE_PATH, SOURCE_COUNTEREXAMPLE_CANDIDATE, NOT_ESTABLISHED, NOT_APPLICABLE. References resolve in `source-index.json`.

## F01 — Prompt/steer admitted while session closes or changes owner: durably queued, delivered once, or silently lost?

- **Controlling invariant**: an admitted prompt is conserved (pending or visible), never silently lost or duplicated; ownership change does not drop it.
- **First decisive boundary**: `Session.prompt` uninterruptible around reconcile/admit (OC-27); `admit` publishes durable `InboxEnqueued` with commit hook ringing the durable doorbell (OC-06); projector inserts pending row (OC-07, OC-20); first-admission-wins reconcile (OC-06); promotion deletes pending row and inserts message in one event transaction (OC-08, OC-20); cancel only removes queue/steer pending (OC-09); `Session.remove` interrupts, awaits idle, cancels jobs, closes transport, deletes parent before children (OC-04).
- **ClineMM correspondence**: CM-01, CM-14, CM-15 (structural; not re-verified in production this pass).
- **Prior HAR comparison**: HAR-01 F01 SOURCE_COUNTEREXAMPLE_CANDIDATE (DSH); HAR-02 F01 SUPPORTED_BY_SOURCE_PATH (Sakana).
- **Missing link**: the exact race between prompt admission and `Session.remove` deletion was not executed; the per-Session `KeyedMutex` is in-process (OC-05), so cross-process exclusion is NOT_ESTABLISHED. Delivery-once rests on message-ID equality, not content identity.
- **Minimal future executable witness**: admit a prompt concurrently with session close; assert exactly one of pending/visible exists, and no duplicate after restart.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: SUPPORTED_BY_SOURCE_PATH (admission conservation and reconcile; close-race subpath bounded).

## F02 — Provider error/cancel after partial response or compaction failure: preserve attempt evidence/usage without fabricating committed assistant history or double terminal

- **Controlling invariant**: a failed/aborted attempt leaves evidence without a fabricated committed message; usage is accounted; the terminal is singular.
- **First decisive boundary**: `settleAssistant` publishes aborted `Step.Failed` to close an assistant without a terminal (OC-32); interaction outcome calls `stopReason(user)` and interrupts (OC-36); `classifyToolExits` separates typed interaction reasons from die causes (OC-38); manual compaction failure publishes `Compaction.Failed` (OC-34); held compaction usage added to spent (OC-68); retry uses `freshAssistant` (OC-36).
- **ClineMM correspondence**: CM-02, CM-16, CM-17.
- **Prior HAR comparison**: HAR-01 F02 SUPPORTED_BY_SOURCE_PATH; HAR-02 F02 SUPPORTED_BY_SOURCE_PATH.
- **Missing link**: full stream-reduction and failed-attempt usage accounting were not inspected; double-terminal cardinality across all exits is NOT_ESTABLISHED.
- **Minimal future executable witness**: abort a step after partial text; assert one aborted Step.Failed, no committed assistant message, one terminal.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: SUPPORTED_BY_SOURCE_PATH (settlement path for open assistant and compaction failure).

## F03 — Same prompt retried/replayed or context replaced: input conserved; request/tool snapshot and fresh series distinguished; stale held compaction at apply time

- **Controlling invariant**: replayed input is idempotent; a fresh series is distinguished from retry; a stale held summary is rejected at apply time.
- **First decisive boundary**: reconcile first-admission-wins (OC-06); replay validates sequence/owner and dies on divergence (OC-17); `usePrecomputed` discards on native/history-changed/tail-too-long and interrupts the fiber (OC-68, OC-69); retry `freshAssistant` (OC-36).
- **ClineMM correspondence**: CM-04, CM-06, CM-08.
- **Prior HAR comparison**: HAR-01 F03 SOURCE_COUNTEREXAMPLE_CANDIDATE; HAR-02 F03 SUPPORTED_BY_SOURCE_PATH (snapshot only; series NOT_ESTABLISHED).
- **Missing link**: no request-series/epoch identity was observed in OpenCode (H04); stale held-summary rejection is source-supported, but series distinction is NOT_ESTABLISHED.
- **Minimal future executable witness**: replay the same prompt id and assert one message; hold a summary then change history and assert discard with reason.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: SUPPORTED_BY_SOURCE_PATH (admission conservation and stale held-summary rejection); request series NOT_ESTABLISHED.

## F04 — Late event from obsolete turn/owner/provider/compaction attempt or location; terminal publication cannot commit stale or duplicate state

- **Controlling invariant**: only the owner of the current turn/attempt may commit terminal state; stale or duplicate publication is rejected.
- **First decisive boundary**: durable sequence/owner replay validation (OC-17), `latestSequence` max across tables (OC-15); job settle generation/scope check (OC-39) and cancel generation (OC-44); monotone `time_viewed` (OC-22).
- **ClineMM correspondence**: CM-02, CM-04, CM-05, CM-20, CM-21.
- **Prior HAR comparison**: HAR-01 F04 SUPPORTED_BY_SOURCE_PATH; HAR-02 F04 SOURCE_COUNTEREXAMPLE_CANDIDATE (residual).
- **Missing link**: no explicit turn/attempt/epoch field was observed in the event envelope (H01); owner validation is on the replay input path; provider/compaction attempt identity not observed.
- **Minimal future executable witness**: publish a late terminal from a superseded generation and assert rejection/one terminal.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: NOT_ESTABLISHED.

## F05 — J is joined and K detached; job/tool terminal during close or successor admission; exactly-one consumption, owner, no global drain

- **Controlling invariant**: joined and detached work are independently owned; exactly one consumption and one notification; no global drain required.
- **First decisive boundary**: `Job.block` races done/backgrounded and consumes on finish (OC-42); `wait` consumes (OC-41); settle checks scope/generation/consumed (OC-39); `backgroundAll` per session (OC-43); cancel modes (OC-44); rehydrate preserves notificationID/generation (OC-47); `blocking()` lists per-session obligations (OC-74).
- **ClineMM correspondence**: CM-07, CM-18, CM-19.
- **Prior HAR comparison**: HAR-01 F05 SUPPORTED_BY_SOURCE_PATH; HAR-02 F05 SUPPORTED_BY_SOURCE_PATH.
- **Missing link**: cross-process concurrent settlement and exactly-one notification after crash/restart are NOT_ESTABLISHED.
- **Minimal future executable witness**: background K, block on J, complete both; assert J's join consumes once, K's notification is admitted once and independently.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: SUPPORTED_BY_SOURCE_PATH (in-process structured ownership; per-job ownership).

## F06 — Cancellation while child process/fiber/job/REPL remains alive; requested vs observed termination vs unknown effect vs blocked work

- **Controlling invariant**: a cancel is not proof an effect stopped; requested stop, observed termination and unknown outcome are distinct.
- **First decisive boundary**: `interrupt` resolves once accepted, settlement async (OC-25); run coordinator interrupt doc (OC-80); `cancelInternal` closes Scope and resolves `acknowledged` after close (OC-44); cancel hook failures ignored.
- **ClineMM correspondence**: CM-07, CM-12, CM-19.
- **Prior HAR comparison**: HAR-01 F06 SUPPORTED_BY_SOURCE_PATH; HAR-02 F06 SOURCE_COUNTEREXAMPLE_CANDIDATE (plugin not cancel-aware).
- **Missing link**: observed termination (kill confirmation) of a child process/REPL was not established; only Scope/Fiber interruption and hooks were observed; unknown effect classification NOT_ESTABLISHED.
- **Minimal future executable witness**: cancel a job owning a child process, assert Scope close is not proof of process termination and record the unknown outcome.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: NOT_ESTABLISHED.

## F07 — Failure/crash around enqueue/promotion, event append, transaction/projector, effect, result, notification and replay; first unprotected boundary; unknown results retried?

- **Controlling invariant**: no effect before its authorising state is durable; transaction ack is logical atomicity only; an unknown outcome is not blindly retried.
- **First decisive boundary**: `commitDurableEvent` transaction immediate includes projectors, commit hook, sequence upsert, event insert (OC-17); notify only after commit (OC-18); PRAGMAs WAL/NORMAL (OC-75); execution claim write-ahead (OC-23); doorbell two-column state in one SQLite transaction (OC-26); background job row persisted before fork (OC-40); rehydrate (OC-47).
- **ClineMM correspondence**: CM-06, CM-07, CM-13, CM-19.
- **Prior HAR comparison**: HAR-01 F07 SOURCE_COUNTEREXAMPLE_CANDIDATE; HAR-02 F07 SOURCE_COUNTEREXAMPLE_CANDIDATE.
- **Missing link**: `synchronous=NORMAL` is not a documented physical durability guarantee; the external effect boundary (provider/tool body) after commit and its retry policy were not inspected; unknown-result retry NOT_ESTABLISHED.
- **Minimal future executable witness**: crash after commit before notify; assert one event/seq/projection and claim-based recovery; separately observe whether an unacknowledged external effect is retried.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: SUPPORTED_BY_SOURCE_PATH (logical transaction atomicity and pre-effect claim); physical/external-effect boundary NOT_ESTABLISHED.

## F08 — Plugin rewrite, policy change, or nested permission decline inside composite tool after earlier approval; effect authorization vs turn-stop propagation (includes issue #69433 discriminator)

- **Controlling invariant**: a denied/declined effect never executes; decline remains distinguishable from ordinary tool failure and preserves turn-stop propagation at every composite boundary.
- **First decisive boundary**: `evaluateInput` precedence (OC-51); `assert` deny->BlockedError, ask deferred, decline->`Effect.die` defect (OC-52); `reply` batch/always (OC-53); model-request `executeTool` interaction recovery (OC-55); step `classifyInteraction` (OC-37) and stop/interrupt (OC-36); nested `permission.nested` parent row (OC-50); nested `executeTool` with `cancel: undefined` (OC-60); Code Mode `tool-runtime.failure()` `catchCause` -> `toolError` for every non-interrupt cause (OC-56, OC-57, OC-59); tool boundary defects tunnel (OC-66, OC-67).
- **ClineMM correspondence**: CM-05, CM-09, CM-11, CM-12.
- **Prior HAR comparison**: HAR-01 F08 SUPPORTED_BY_SOURCE_PATH; HAR-02 F08 SUPPORTED_BY_SOURCE_PATH.
- **Missing link**: the exact dynamic layer converting the nested decline defect to `ToolError` is bounded statically (`toResult` catches only typed `Tool.Error`; `failure()` catches all causes); no execution/reproduction; Code Mode activation default NOT_ESTABLISHED. Issue #69433 classification: **STILL_SOURCE_CANDIDATE** (reported against 2.5.0/dev e2e421ce; pinned HEAD is 2.6.4 285ae0a4; issue status/PR not checked, no network). Denied effect is prevented; turn continuation permitted after conversion.
- **Minimal future executable witness**: deny a permission inside a nested composite tool call; assert the denied effect did not execute AND the decline remains distinguishable from an ordinary tool failure (turn stops or is surfaced as decline).
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: SOURCE_COUNTEREXAMPLE_CANDIDATE.

## F09 — Incomplete tool call/result, reconnect cursor gap, duplicate/reordered notifications or partial provider response; do not fabricate success or blindly rerun

- **Controlling invariant**: unknown outcomes classified conservatively; cursor gaps/duplicates handled; no speculative success.
- **First decisive boundary**: `settleAssistant` aborted Step.Failed (OC-32); `Session.log` cursor after (OC-03); replay sequence/owner validation (OC-17); job `notification_id` uniqueness (OC-40, OC-48); rehydrate (OC-47).
- **ClineMM correspondence**: CM-16, CM-17, CM-19.
- **Prior HAR comparison**: HAR-01 F09 NOT_ESTABLISHED; HAR-02 F09 SUPPORTED_BY_SOURCE_PATH (missing-result classification only).
- **Missing link**: reconnect cursor-gap detection and partial provider response resolution were not inspected; duplicate notification consumption beyond the Deferred is NOT_ESTABLISHED.
- **Minimal future executable witness**: interrupt a tool between effect and result, reconnect from a stale cursor; assert unknown classification and no duplicate/skipped event.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: NOT_ESTABLISHED.

## F10 — Plugin/extension/location scope fails, unloads or returns invalid action; finalizers, ownership, failure propagation and host enforcement independent of guest cooperation

- **Controlling invariant**: host authority and cleanup must not disappear when a replaceable component fails or misbehaves; host validation independent of guest cooperation.
- **First decisive boundary**: permission close finalizer rejects pending with `CancelledError` (OC-85); job Scope fork/close (OC-40, OC-44); codemode `failure()` (OC-56); hooks `tool.before/after` (OC-57); permission nested (OC-50).
- **ClineMM correspondence**: CM-09, CM-10, CM-11, CM-12.
- **Prior HAR comparison**: HAR-01 F10 SUPPORTED_BY_SOURCE_PATH; HAR-02 F10 SUPPORTED_BY_SOURCE_PATH.
- **Missing link**: manifest-scoped action authorization was not observed (H10); plugin/extension unload and invalid-action failure behavior not inspected; host enforcement independent of guest cooperation NOT_ESTABLISHED.
- **Minimal future executable witness**: load a plugin/extension returning an invalid action; assert rejection is host-side and audited with no effect.
- **RUNTIME_STATUS**: NOT_EXECUTED
- **Outcome**: NOT_ESTABLISHED.
