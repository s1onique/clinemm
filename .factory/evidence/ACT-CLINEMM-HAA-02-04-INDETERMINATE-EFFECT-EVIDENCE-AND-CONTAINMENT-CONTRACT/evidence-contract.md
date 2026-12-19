# ACT-CLINEMM-HAA-02-04 — Conservative evidence contract (W2)

This is a **semantic classification**, not a data structure, event schema, persistence design or state machine.
Labels are conceptual; they are **not** existing runtime states. Incumbent field names are used only where
source-established.

Core invariant, frozen: **missing result ≠ missing effect; reported failure ≠ proof of no effect; completed session ≠
proof of successful effect; persisted transcript ≠ execution authority.** An uncertain outcome is never evidence that an
operation is safe to repeat. Nothing in this contract derives an action from an unknown outcome.

## Observation categories

| Category | Minimum supporting evidence | Honest meaning at the selected boundary | Selected producer / observer | Identity & provenance scope | Process-local vs persisted | Projection loss | Containment owner | Operator-visible wording |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `NOT_ADMITTED_ESTABLISHED` | Selected authoritative pre-admission refusal linked to the exact occurrence | The occurrence did not cross the observed admission boundary; no claim about unrelated effects | `agent-runtime.ts:13728-13749` control-plane host-denied result `code:"admission_authority_invalidated"` | `toolCallId` in the same run context; the guard closure is in-memory (`13453-13454`,`13480`); coverage CONDITIONAL (auto-ALLOW path only) | **Process-local** decision; the *refusal result* is delivered into the conversation like any result | Refusal is reported as text/result; no structured refusal code survives `ClineMessage` | HAA-01/VTK-AA approval/admission authority (not exercised) | Not established as a label; operator sees a denied result row |
| `INVOCATION_OBSERVED` | Actual attributable invocation observation | Invocation observed; outcome may still be unknown | `agent-runtime.ts:13754` `toolExecutionInvoked = true` before `tool.execute` (13755); reported as `executionInvoked` (14010/14033) | Per-occurrence, execution scope only | **In-memory only**, never persisted (HAA-02-01 R2) | Lost entirely after the run | None (no holder for "invoked, outcome unknown") | Not available |
| `RESULT_OBSERVED` | Attributable represented result plus its existing identity/metadata | A result was observed; its reported content is **not** independent proof of external effect | `agent-runtime.ts:13939-13980` `tool-result` part keyed by `toolCallId`; persisted by `session-manifest-store.ts:231-266`; read by `local-runtime-host.ts:3549-3560` | `toolCallId` at source; survives persistence on the seeded/linkage shape (executed: HAA-02-03 P2-error) | Persisted (transcript) | `toolCallId` and `is_error` structure dropped; payload text and row order kept | None (no effect receipt) | Command output text / tool row |
| `ERROR_REPORTED` | Attributable structured or reported error observation | A reported error; does **not** establish that no effect occurred | `is_error` on `tool_result`; projection emits `say:"error"` / `Error: <text>` (`message-translator.ts:680`, `~3826-3836`, `1778`) | Same occurrence as its `toolCallId` | Persisted as `is_error` boolean; **projected only as text/row kind** | Structured flag lost | None | Error row / inline `Error:` text |
| `PARTIAL_OBSERVATION` | Multiple attributable observations with documented missing parts | Known parts stay distinct; unobserved parts are not filled in | Conceptually: a persisted `tool_use` with no matching `tool_result`, or `partial:true` / `commandCompleted:false` presentation flags | Where representable at all: as *absence* plus partial flags | Persisted absence only | No explicit "partial effect" representation | None | Not established as a label |
| `INDETERMINATE` | Insufficient evidence to classify an outcome (including an absent result) | Outcome unknown; no inference of no effect, success, or permission to repeat | No incumbent producer. Observer = whoever reads the persisted transcript | — | Not represented | **Not represented**: the distinction exists only as *absence* of an output section / error row / completion retag | None | Not established |
| `EVIDENCE_UNAVAILABLE` | Record, identity or provenance needed for attribution unavailable or dropped by presentation | Do not pretend to know occurrence-level facts | Observed at the projection boundary: `ClineMessage` carries no `toolCallId`; a deleted/absent `messages.json` removes all rows while status stays readable (HAA-02-02 control) | Attribution lost at projection | — | `toolCallId`, `is_error` structure, admission/invocation facts, per-turn outcome of earlier turns | None | Not established |

## Required rules (frozen)
1. **Never** infer never-admitted from missing admission records or missing result records.
2. **Never** infer absence of effect from an error, cancellation acknowledgment, timeout or completion marker.
3. A display label, the `completion_result` prompt, a transcript row, a work-ledger status or a job notification is
   **not** an effect receipt.
4. Preserve attributable known observations; never combine unrelated occurrence identities, and never silently turn
   absence of evidence into affirmative terminal success.
5. Where occurrence-level attribution is lost, report the **degraded** evidence rather than synthesizing an identity.
6. A presentation finding is not evidence that an enforcement/control boundary exists. No automatic containment, retry
   refusal or continuation safety is claimed for an unexercised control route.
7. This contract grants **no** execution authority, renewed approval, automatic continuation, repair, retry or replay.
   Unknown observations are presented for operator review; no action is derived from them.
8. **No** claim of crash consistency or exactly-once external effects. Durable admission is
   `NOT_ESTABLISHED`; `EXTERNAL_EFFECT_STATUS = NOT_ESTABLISHED`.

## What is actually established vs. not
- **Established (executed, source-direct)**: a represented assistant result reaches the ordinary persistence trigger,
  the real writer, disk and the storage-backed reader with matching identity (HAA-02-03, re-run here 4/4). A persisted
  record's status and result presence are independent. `is_error` and `tool_use`/`tool_result` linkage survive the
  writer→reader roundtrip in structured form.
- **Established (executed, compiled-artifact route with SDK-AFV receipt)**: the parent readback/projection witness
  (9/9, `FRESH_AFTER_REBUILD`) — the projection preserves payload text and order, drops `toolCallId` and structured
  `is_error`, and emits the trailing `ask:"completion_result"` row whenever no error row was recorded.
- **Source-only**: the admission boundary, `toolExecutionInvoked`, the refusal code and their process-local nature; the
  absence of any producer for `INDETERMINATE` / `PARTIAL_OBSERVATION` / `NOT_ADMITTED_ESTABLISHED` on the persisted
  route; the webview meaning of the `completion_result` ask row ("Start New Task").
- **NOT_ESTABLISHED**: durable admission; tool-occurrence identity through the runtime producer; external effect
  status; restart/crash durability; any uncertainty-driven containment; any retry/continuation authority.

## Authority and non-claims
- Operator / approval authority stays with **HAA-01 / VTK-AA**.
- Task completion, background notification and terminal settlement stay with **EAC / TOCA / BWA**.
- Revision-safe editing stays with **HAA-03**; artifact freshness with **SDK-AFV**.
- This contract owns only the **missing distinction** and the evidence needed for truthful reporting. It is not a
  general-purpose execution system, not a journal, not a recovery mechanism, and not an approval authority.

