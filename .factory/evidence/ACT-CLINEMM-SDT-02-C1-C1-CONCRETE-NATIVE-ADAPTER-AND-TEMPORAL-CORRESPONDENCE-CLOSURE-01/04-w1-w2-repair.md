# 04 — W1/W2 repair: temporal contract, native host binding, lifecycle, validation

ACT: `ACT-CLINEMM-SDT-02-C1-C1-CONCRETE-NATIVE-ADAPTER-AND-TEMPORAL-CORRESPONDENCE-CLOSURE-01`

## W1 — temporal and causal observation semantics (T1, T5)

`apps/vscode/src/sdk/revision-conditional-editor-mutation.ts` freezes the
five-phase contract in typed form:

| Phase | Production representation |
| --- | --- |
| Proposal baseline | `RevisionConditionalProposal.expectedVersion` + `RevisionConditionalBaseline{documentUri, documentIncarnation, version}` + `RevisionConditionalDocumentSnapshot{documentUri, documentIncarnation, version, lineLengths, text}` (ONE atomic observation) |
| Dispatch | reservation + snapshot + admission + `host.applyEdits(baseline, edits)` in ONE synchronous turn (no `await` between version observation and dispatch) |
| Receiving-side guard | `RevisionConditionalHostDispatchResult.receivingGuardRejected` — set by the host binding ONLY where the host contract establishes the cause; never derived from a post-await readback |
| Acknowledgement | `RevisionConditionalAcknowledgement = "accepted" \| "rejected" \| "ambiguous" \| "none"`; an exception after dispatch maps to `"ambiguous"` |
| Later readback | `RevisionConditionalLaterReadback{boundary:"later_readback", documentUri, documentIncarnation, version, textEqualsBaseline}` — a separate labelled observation that never changes the outcome |

`classifyRevisionConditionalOutcome` reads no `host.version` and no readback:
`accepted + planIsNoOp → no_op`; `accepted + changing plan → committed`;
`rejected + receivingGuardRejected → rejected_stale`; `rejected` without a
qualified cause → `rejected_unknown`; `ambiguous` → `indeterminate`; pre-dispatch
refusal stays `rejected_stale` (stale_revision) / `rejected_refused`.

The exact validated plan/snapshot no-op fact is `isPlanNoOp(baselineText, edits)`
(= `computePlannedResultLines` byte-equal to the frozen baseline under `\n`
buffer edit semantics), never inferred from later text equality.

Late cancellation after a confirmed acceptance, a later readback
change/reversion and an unavailable readback all leave the outcome unchanged; an
in-flight ambiguous outcome returns typed `indeterminate` with `operationId`.

## W2-A — concrete native host binding (T3)

New: `apps/vscode/src/sdk/revision-conditional-editor-mutation-vscode-host.ts`

* `documentIncarnationOf(document)` — a `WeakMap<vscode.TextDocument, string>`
  mints one incarnation per document OBJECT, so close/reopen or replacement at
  the same URI yields a different incarnation and cannot stand in for the prior one.
* `isOrdinaryOpenWorkspaceDocument` — refuses closed, non-`file` or
  outside-workspace documents.
* `createVscodeRevisionConditionalEditorHost({editor, isCancelled?})` — binds ONE
  `TextEditor` + its `TextDocument` by identity; `snapshot()` derives version,
  line lengths and text from ACTUAL host state; `applyEdits(baseline, edits)`
  re-checks editor/document identity, incarnation, URI and version, then uses the
  qualified public native edit route `TextEditor.edit(builder.replace(...))`
  (never `WorkspaceEdit`, which carries no expected-version guard). A bare
  `false` from `edit()` is returned as `{acknowledgement:"rejected"}` WITHOUT
  `receivingGuardRejected` — the public API does not expose the cause, so it
  surfaces as `rejected_unknown`, never `rejected_stale`.
* `applyRevisionConditionalVscodeEdit(entrypoint, registry, proposal)` — the
  production entrypoint: evaluates the INCUMBENT repository-mutation scope
  authority `evaluateEditMutationScope("editor", {path: fsPath}, taskRoot)` and
  requires the incumbent approval record to name THIS `operationId`
  (`approval.operationId === proposal.operationId && approval.approved === true`).
  A blanket `{admitted:true}` is not a grant and is not accepted here.
* `createRevisionConditionalProposalFromLiveDocument(editor, operationId, edits)`
  derives identity/incarnation/version from ACTUAL host state.

## W2-B — operation lifecycle as a production relation (T2)

`RevisionConditionalOperationRegistry` (process-local, bounded, fail-closed):

* `reserve(operationId, baseline)` — synchronous, BEFORE any asynchronous
  dispatch; identical baseline → `duplicate_terminal` / `duplicate_pending`
  replay; DIFFERENT baseline under a used identifier → `identity_conflict`
  (`operation_identity_reused`); at `maxTrackedOperations` (64) → `limit_reached`
  (`operation_limit_reached`). NO blind identifier eviction.
* `consumeDispatch(operationId)` — consumes the single dispatch slot; returns
  false unless the record is `open`.
* `complete(operationId, result)` — enters `terminal`.
* `trackInflight` — duplicate submits share the in-flight promise.
* `applyRevisionConditionalEdit` returns a replay with `duplicateObservation:true`
  and never redispatches. Independent identities stay independent.

Declared scope: process-local life of the qualified operation; no restart-wide
exactly-once and no durable delivery guarantee.

## W2-C — exact proposal validation (T4)

`validateRevisionConditionalProposal(proposal, lineLengths)` validates against
the ACTUAL frozen 0-based UTF-16 line lengths (not merely the line count):

* reasons: `too_many_edits`, `edit_text_too_large`, `total_text_too_large`,
  `document_too_large` (new: `maxLineCount = 2_000_000`), `range_out_of_bounds`
  (line index AND character offset beyond the frozen line length),
  `overlapping_edits`, `ambiguous_insertion` (new: two edits sharing a start
  position), `unsupported_eol` (new: `\r` in `newText`), `malformed_edit`;
* preserved host-owned caps: `maxEdits 256`, `maxNewTextCharsPerEdit 1_000_000`,
  `maxTotalNewTextChars 2_000_000`; new `maxLineCount 2_000_000`,
  `maxTrackedOperations 64`. These are CHARACTER (UTF-16) caps, never byte caps.

## Preserved invariants

* adapter INTERNAL and DEFAULT-INACTIVE: no formatter, no model-facing tool, no
  wire, no save, no disk write; `editor.ts`, HAA-03 revision preflight,
  write-scope authority and the approval lattice are unchanged and not composed;
* `dispatched` / `acknowledgement` / `receivingGuardRejected` are recorded
  separately from the accepted effect and the `committed` flag.
