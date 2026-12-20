# ACT-CLINEMM-HAA-02-07 — Seam map (frozen BEFORE the witness was added)

Entry commit identity for all source citations:
`3c4a4124b16817e3717aad8bb25703fb7d6b4825` (ENTRY_TREE
`b10ccf652e3c3a1f19058d57caa0cc64a8a88ed2`, branch `main`, origin
`git@github.com:s1onique/clinemm.git`).

## S1 — Selected admission decision boundary — SELECTED / REAL_PRODUCTION_SEAM
Source: `sdk/packages/agents/src/agent-runtime.ts`.

Two layers form the selected admission decision on this route:

1. **Approval decision** in `prepareToolExecution` (`:13378-13462`). With
   `toolPolicies = { "*": { autoApprove: false } }` the runtime calls
   `requestToolApproval(...)` (`:13378`). If `!approval.approved` (`:13383`) it sets
   `approvalOutcome = "rejected"`, `controlPlaneOutcome =
   selectControlPlaneOutcome({hostDenied: kind==="deny", userRejected:true})` and
   `skipReason = <reason> + " -- " + TOOL_REJECTION_SUFFIX` (`:13386-13397`). On the
   approved path it captures `admissionRevalidation` (`:13453-13455`) — attached only when
   the host authority produced one (the automatic ALLOW path; the manual ASK route does not
   attach one).
2. **Invocation gate** in `executePreparedTool`. `toolExecutionInvoked` is a per-call
   IN-MEMORY `let` (`:13633`) set ONLY at `:13754`, immediately before
   `await prepared.tool.execute(...)` (`:13755`). The `skipReason` branch (`:13657`)
   produces the denial result without entering the executor; the last-synchronous admission
   revalidation (`:13728`) fails closed as `admission_authority_invalidated` without entering
   the executor. `executionDisposition` is stamped post-hoc (`:13897-13903`) on in-memory
   metadata; `executionInvoked` appears only in the in-memory observation trace (`:14010`).

**Observed on this route** (`raw/04-observations.jsonl`): the host authority evaluation
returns `kind:"ask"`, `source:"host_mode_manual"`, `approved:false` for BOTH histories (the
authority asks the operator). The *differing* admission decision is the resolved approval
delivered through the REAL webview ingress (own YES vs own NO) and consumed by the runtime:
- H-DENIED: `approval.approved === false` → `skipReason` → executor NOT entered; typed
  outcome `control_plane`.
- H-ADMITTED: `approval.approved === true` → callback entered once; typed outcome `success`.

## S2 — Occurrence identity namespace — SELECTED
The model-proposed `toolCallId` is carried unchanged into the runtime's `toolCall` and into
the real `AgentToolContext.toolCallId` passed to the executor (`:13761`), and into the
persisted `tool-call` / `tool-result` parts. The witness attributes every record only by that
id (never by position or whole-file equality). Occurrence ids are distinct per history
(`tc_haa0207_denied_a`, `tc_haa0207_admitted_a`, `tc_haa0207_r4_denied`,
`tc_haa0207_r4_admitted`, `tc_haa0207_r4_sibling_denied`).

## S3 — Persistence trigger and ordering — SELECTED / REAL_PRODUCTION_SEAM
- Ordinary trigger: `local-runtime-host.ts:2114-2126` — `agentConfig.hooks.onEvent` guarded
  by `if (event.type !== "assistant-message") return;` → `persistSessionMessages(sessionId,
  liveSession.agent.getMessages(), systemPrompt)`.
- **Ordering fact (source-read, decisive):** `recordAssistantMessage`
  (`agent-runtime.ts:8951-8968`) pushes the assistant message and emits `message-added`
  then `assistant-message`, and it runs BEFORE the model loop calls
  `executeToolCalls` (`:7383`). The runtime awaits `hooks.onEvent` in `emit()` (`:14708`).
  Therefore the assistant `tool-call` part is persisted BEFORE tool dispatch and BEFORE any
  outcome exists. The tool-result part is created only at `:13968-13988` after execution and
  reaches the file on the NEXT assistant-message trigger.
- Substitution (declared): the witness reproduces ONLY the trigger wiring, calling the real
  writer from `hooks.onEvent` under the identical guard.

## S4 — Production writer — SELECTED / REAL_PRODUCTION_SEAM
`FileSessionService.persistSessionMessages`
(`sdk/packages/core/src/session/services/persistence-service.ts:323-333`) →
`SessionManifestStore.persistSessionMessages`
(`sdk/packages/core/src/session/stores/session-manifest-store.ts:231-249`):
`resolveSessionRow`, `buildMessagesFilePayload`, `JSON.stringify(payload, null, 2)`,
`mkdirSync`, `writeFileSync(path, contents, "utf8")` to `row.messagesPath`.
Acknowledgment is a synchronous ordinary write returned after the kernel accepted it; there
is no `flush`/`fsync` and no atomic rename on this path. This is an ordinary write, NOT
crash-safe storage commitment.

## S5 — Fresh reader — SELECTED / REAL_PRODUCTION_SEAM
`LocalRuntimeHost.readSessionMessages` (`local-runtime-host.ts:3549-3560`) → resolves the row
`messagesPath` (or manifest `messages_path`) → `readPersistedMessagesFile`
(`runtime-host-support.ts:53-75`, returns `[]` when missing/empty/malformed).
The witness constructs a SEPARATE `LocalRuntimeHost` over a separate `FileSessionService`
instance on the same isolated directory; it shares no in-memory conversation with the writer.

## S6 — Candidate persisted authority records (checked, NOT admission authority)
- Persisted message transcript (`StoredMessageWithMetadata`, `types/session.ts:93`): carries
  only `tool-call` / `tool-result` content parts plus ordinary message metadata. No
  admission/decision field was observed in any history
  (`persistedAdmissionFieldPresent=false` everywhere).
- `executionDisposition` / `executionInvoked` (`:13900-13903`, `:14010`): in-memory / display
  only; never written to the session messages file.
- The typed runtime outcome (`onToolRuntimeOutcome`, `:14098`): an in-memory hook observation;
  the witness uses it as evidence of the decision's consequence, not as a persisted record.
- V2 audit / approval capture records exist on other ACTs' routes; they are not part of this
  selected route and are not admission authority for the persisted transcript.

## Declared observation cut (the ONLY comparison cut used)
**Post-decision, pre-outcome, deterministic.** The inert callback (which is a pure test
function) is held at a witness-owned deferred; the admitted occurrence therefore has been
admitted AND its callback entered, but no outcome exists yet (`outcomesSoFar=[]`,
`persistedResultCount=0`). Synchronization is a deferred resolved by the witness plus the
incumbent pending-owner wait — no sleeps, no approximate chronology, no forced writes.
The denied-not-invoked sibling is captured at the SAME instant (sequential execution: its
denial result is not formed while the admitted callback is held).

## Substituted components (complete list)
1. OS command executor → pure in-memory counting `vi.fn` callback (`createShellTool(cb)`).
2. Model transport → `ScriptedModel` with fixed steps (no gateway/provider).
3. Persistence trigger wiring → `hooks.onEvent` invoking the real writer under the incumbent
   guard. Writer, storage, reader, authority and runtime are real.
4. Session row creation uses the production `createRootSessionWithArtifacts`, not a hand
   written index.

## First unestablished edge (source-localized)
There is NO occurrence-correlated, persisted admission fact at the selected cut. A fresh
reader sees at most a persisted `tool-call` part (an intent) and later a `tool-result` part
(an outcome). At the cut, an admitted-and-invoked occurrence and a denied-not-invoked
occurrence have IDENTICAL persisted records. Admission evidence is transient in memory.

