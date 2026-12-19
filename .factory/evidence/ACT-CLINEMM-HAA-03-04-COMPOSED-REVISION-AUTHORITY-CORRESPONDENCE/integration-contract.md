# ACT-CLINEMM-HAA-03-04 — Integration Contract

## 1. Declared lossless text-encoding policy (F1)

One explicit policy, in `sdk/packages/core/src/extensions/tools/executors/source-revision.ts`:

- Supported encodings: `utf-8` and `utf8` (the same codec under Node's two
  BufferEncoding spellings). Anything else is an UNSUPPORTED CONFIGURATION.
- Validation: a `TextDecoder("utf-8", { fatal: true, ignoreBOM: true })`
  streaming validator (`createLosslessTextValidator`). Fatal mode rejects
  malformed UTF-8 instead of substituting U+FFFD; `ignoreBOM: true` only keeps
  the validator from rewriting text (the incumbent BOM policy is untouched);
  a legitimate literal U+FFFD character in the source is valid text.
- Streaming correctness: an incomplete multi-byte sequence at a chunk boundary
  is held by the decoder and completed by the next chunk; `complete()` flushes
  the decoder and fails only on a genuinely incomplete/malformed trailing
  sequence. Finalization is required before an assertion may be minted.
- `isLosslesslyDecodableText(rawBytes)` is the guard-side one-shot form.

### Producer (`createFileReadExecutor`)

- The SAME streamed raw chunks are hashed (sha256) AND validated; no second
  read, no buffering.
- `sourceRevision` is minted ONLY when: the observation is complete (existing
  `read.complete`), a reporter is installed, the configured encoding is inside
  policy, and `losslesslyDecodable()` (finalized) is true.
- Otherwise the ordinary legacy read result is returned unchanged and NO
  assertion is reported (absence = "not established", never "unchanged").

### Guard (`createEditorExecutor` → `replaceInFile`, guarded replacement only)

- If `expected_revision` is present and the editor's configured encoding is
  outside policy → refuse `revision_unsupported_scope` (before any read/plan).
- If the destination is not a regular file → refuse `revision_unavailable`.
- If the actual source read for the plan has no lossless UTF-8 interpretation →
  refuse `revision_unsupported_scope`. This is enforced on the GUARD's own
  buffer, independently of the caller's assertion.
- Then the existing subject + content digest verification runs
  (`revision_mismatch`), and the plan is built from the same buffer.
- Ordinary legacy replacement (no `expected_revision`) keeps the incumbent
  decoding behavior byte-for-byte.

## 2. Revision assertion semantics (unchanged from HAA-03-03)

`cline-source-revision:1:<sha256(domain+resolvedPath)>:<sha256(rawBytes)>`.
It binds the resolved source subject and the exact raw bytes. It is not a
credential, approval, model-attention proof, persistent anchor or concurrency
guarantee. Omitted revision = legacy; explicit malformed/mismatching/
unsupported = typed refusal, never silent absence.

## 3. Refusal guidance (F3)

Refusal messages no longer suggest omitting `expected_revision` as a recovery
action. `revision_invalid_assertion` / `revision_unsupported_scope` /
`revision_unavailable` messages direct the caller to re-read and re-issue
against a fresh supported observation, or to state that the scope is
unsupported and require an independently intentional ordinary operation
decision. `expected_revision` remains optional in `EditFileInputSchema`
(legacy omission valid). No global strict mode, no automatic retry/rebase, no
approval rewrite.

## 4. Model-facing delivery (F2) — verified carrier

Path exercised with the REAL production modules:

`createReadFilesTool` (+`createFileReadExecutor`) → `ToolOperationResult[]`
with `sourceRevision` → session `Message` tool_result content →
`MessageBuilder.buildForApi` → `messagesToAgentMessages` →
`agentMessagesToMessages` (`toProviderVisibleMessages`) →
`formatMessagesForAiSdk` (serialized provider body).

- The assertion IS present in the serialized body for an eligible complete read
  (with its query/result association) and ABSENT for an unqualified (range)
  read. No serializer change was needed for that primary path.
- Two REAL shaping leaks were corrected in `MessageBuilder`:
  - `truncateNestedStrings`: when budget truncation changed a structured entry
    (the content the assertion qualified was cut), `sourceRevision` is dropped;
  - `replaceOutdatedReadEntry`: when the stale-read rewrite replaces the
    content with the outdated marker, `sourceRevision` is dropped.
- Declared delivery bound: a shaped result that no longer carries the
  observation content does not advertise a qualified complete observation.

## 5. Producer / consumer / approval / dispatch map (real components)

| Join | Real component | Note |
| --- | --- | --- |
| source observation | `createFileReadExecutor` | raw-byte hash + lossless validator |
| read envelope | `createReadFilesTool` (via `createDefaultTools`) | installs the additive reporter; `sourceRevision` on the result |
| model-facing request | `AgentRuntime` message assembly (`AgentMessage` tool-result part) | scripted transport reads the DELIVERED request |
| edit request | `createEditorTool` + `EditFileInputSchema` | `expected_revision` validated; effective argument dispatched |
| approval authority | `SdkInteractionCoordinator` + `mintApprovalRequestId` | occurrence-bound pending ASK; own YES/NO via real webview ingress (`AskResponseRequest`) |
| dispatch | `AgentRuntime` → editor executor | transparent dispatch observer at the executor boundary |
| guarded replacement | `createEditorExecutor` → `replaceInFile` | digest + lossless source checks before any write |
| result | occurrence-bound `tool-result` part (`toolCallId`, `success`/`error`) + fixture readback | refusal = `success: false`, no effect |

Sequence (CA03): 0 dispatches while the ASK is pending; own YES → exactly 1
dispatch carrying the delivered revision; fixture becomes `alpha\nBETA\ngamma\n`;
edit result `success: true`. CA04: outdated assertion → 1 dispatch → typed
refusal, `success: false`, fixture unchanged. CA05: own NO → 0 dispatches,
fixture unchanged, honest denial result.

## 6. Explicit non-guarantees

- External-writer atomicity (no CAS/lock/transaction): NOT_ESTABLISHED.
- Model attention / seen-source attestation: NOT_ESTABLISHED.
- Cross-context provenance, compaction/resume, durable effect recovery,
  ALS spans: NOT_ESTABLISHED.
- Alternate writers/editors (apply_patch, insert, create, terminal): unchanged;
  explicitly refused where a revision is supplied and scope does not cover.
- Other provider serialization routes: not exercised (only the selected
  AI-SDK-formatted local serialization claim is made).
- Live dogfood / formal verification / VSIX / release / push: NOT_EXECUTED /
  NOT_PERFORMED.
- No global default strict mode.
