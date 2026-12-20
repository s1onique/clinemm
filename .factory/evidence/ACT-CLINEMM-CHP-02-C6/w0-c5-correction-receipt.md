# C6 — bounded W0 successor correction of two C5 claims

Successor correction only. C5 evidence under `.factory/evidence/ACT-CLINEMM-CHP-02-C5/`
and its report/receipts are preserved byte-identical (17/17 SHA256SUMS OK). No standalone
C5 corrective ACT was created and no other C5 row was requalified.

## W0-P0 — `cm.semantic.navigation` semantic-navigation scope overstated

Pinned source (clinemm-current 20a7e05108e92839a271618815cb31de9ea8c14a):

| object | value |
|---|---|
| `apps/vscode/src/sdk/code-intelligence-tool.ts` | blob `4c5b2ea074ad899507567c13ebcb7e4b4bc93033` |
| `apps/vscode/src/sdk/vscode-runtime-builder.ts` | blob `43381b55bc2a82b6bef277e17577d3ef50de0c21` |

Observed spans:

- tool descriptor `CODE_INTELLIGENCE_TOOL_DESCRIPTION` (L207-213): operations are
  `definition` and `references`; the description states the `hover` operation is
  **intentionally unavailable** and "refused without dispatching a provider" (L210).
- request path `runCodeIntelligenceRequest`: `if (operation === "hover") return
  { status: "unavailable", operation, reason: "hover_not_authorized" }` before any
  authority/document/provider work (L324-331, return at L330; comment L321-328:
  "zero dispatch, no document open, no payload. No hidden raw hover route.").
- fixed provider-command map `CODE_INTELLIGENCE_PROVIDER_COMMANDS` (L37-41):
  definition=`vscode.executeDefinitionProvider`, references=`vscode.executeReferenceProvider`,
  hover=`vscode.executeHoverProvider`; operation enum `CODE_INTELLIGENCE_OPERATIONS` (L45)
  still NAMES hover, but the request path refuses it before dispatch — the enum/constant is
  NOT availability.
- module header (L1-12): the tool is "over the editor's EXISTING language-provider
  infrastructure ... No LSP daemon, index, language client or retrieval framework is created".
  Hence the mechanism is EDITOR-BACKED (host VS Code language-provider commands); that the
  host/provider implementation is itself LSP-backed is NOT established from this source.
- host registration is gated: vscode-runtime-builder L466-479 adds the tool via
  `createCodeIntelligenceTool` only when `resolveCodeIntelligenceEnabled()` is true (imported
  from `./dogfood-feature-activation`, L12); Logger L479.

Before (C5 claim, capabilities.json):

- commonDimensions: "ClineMM exposes an editor/LSP-backed semantic navigation tool; no
  LSP/semantic-navigation tool was located on the OpenCode side".
- differingDimensions: "`code_intelligence` ... runs definition/references/hover through VS Code
  provider commands ... CODE_INTELLIGENCE_MAX_HOVER_CHARS 2 048; the read decision is
  allowed/denied/unavailable with a containment branch; ... registered ... (createCodeIntelligenceTool),
  so it is a HOST tool rather than an SDK-default tool".

After (C6 correction):

- commonDimensions: "ClineMM exposes an editor-backed (host VS Code language-provider command)
  semantic definition/reference navigation tool — hover is a deliberately refused operation and
  no dedicated LSP client/daemon is claimed; no semantic-navigation/LSP tool was located on the
  OpenCode side in the declared perimeter".
- differingDimensions: narrows to definition/references dispatch under the 5 s deadline, 50
  locations and 8 KiB output cap; records hover as deliberately refused (reason
  `hover_not_authorized`, zero provider dispatch) with `CODE_INTELLIGENCE_MAX_HOVER_CHARS 2 048`
  only a normalizer bound; states the mechanism is EDITOR-BACKED and that an LSP-backed provider
  is NOT established from this source; records the `resolveCodeIntelligenceEnabled()` gate.

Preserved: the ID `cm.semantic.navigation`, comparison `CLINEMM_ONLY`, intent `KEEP`, the
OpenCode negative-search scope (packages/core/src tool + config surface only; uninspected LSP
wiring elsewhere is NOT claimed absent), and the existing anchors. No hover was implemented.

## W0-P1 — `context.compaction.background` latency boundary

Pinned source (opencode-v2.6.6 bd15a6c20e7fc1af357e209f5627f184e644c40c):

| object | value |
|---|---|
| `packages/core/src/session/compaction.ts` | blob `d9f068fc122bae1575e3666ec7324ea4d73632cc` |
| `packages/core/src/session/compaction-background.ts` | blob `511d58d91809061d15504d519defa547c250cda4` |

Observed spans in compaction.ts:

- ARM/START is non-waiting: background guards `if (!settings.auto || !settings.background ||
  context.session.parentID) return` (L340) and `if (!settings.background || !settings.auto) return`
  (L440); the summary fiber is forked into the session scope `Effect.forkIn(scope)` (L545).
- PROMOTION can wait: `usePrecomputed` (L564-593) validates the held summary (discard when
  native compaction, history changed at `heldIndex` L571/1161, or the tail since keepID is too
  long), then `const pending = held.fiber.pollUnsafe() === undefined` (L582) and
  `yield* Fiber.await(held.fiber)` (L584), annotating `compaction.background.pending` (L586) and
  `compaction.background.wait_ms` (L587). A still-running summary therefore blocks the compaction
  that promotes it.
- role of compaction-background.ts: it is background-job CHECKPOINT metadata — `collect()`
  gathers this session's running background jobs for the compaction event, `MAX = 20`,
  `MAX_COMMAND_CHARS = 200`, rendered as a `<background-work>` block by `format()`. It is NOT the
  primary summary scheduler.

Before (C5 claim):

- action: "a scheduler runs the summary in the background, holds it until automatic compaction
  is due, and only then promotes it; the model's turn is not blocked".
- differingDimensions: "the arm path never waits ... session/compaction-background.ts bounds it
  (MAX 20 command chars context objects, MAX_COMMAND_CHARS 200)".

After (C6 correction):

- action: the arm/start path does not wait; promotion may wait for an unfinished summary fiber,
  so background precomputation reduces potential blocking but does NOT guarantee compaction
  never pauses.
- differingDimensions: separates non-waiting ARM/START (forkIn(scope) L545; guards L340/L440)
  from possibly-waiting PROMOTION (usePrecomputed L564-593; Fiber.await L584; pending/wait_ms
  L582-588), and reassigns compaction-background.ts to background-job checkpoint metadata.
- No speed or economic claim is made; the C5 disposition/intent (OPENCODE_ONLY / ADAPT) is
  unchanged.

## C5 cohort subtotal correction (successor summary only)

C5 cohort summary mis-stated the subtotal as 16 PARTIAL_OVERLAP. Corrected in this successor
summary: 14 PARTIAL_OVERLAP + 5 OPENCODE_ONLY + 2 CLINEMM_ONLY = 21 qualified rows in C5.
Aggregate counts and the 16 KEEP (14+2) are consistent; P2 documentary residue is nonblocking.
