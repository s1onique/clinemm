# ACT-CLINEMM-HAA-02-05-C1 — Conclusion (W4)

## Disposition
`D1 HAA02_05_C1_PRESENTATION_TRANSPORT_ATTRIBUTION_CLOSED`

Both P1 residuals left by the accepted parent D1 presentation improvement are settled by
bounded actual correspondence plus executed controls, and the ONE reproduced defect (P1-A,
attribution strength) was corrected and requalified inside the permitted scope. Parent
capability conserved. Presentation slice CLOSED.

## P1-T — transport and scope: CLOSED
- Selected host→webview route (source + executed): the historical command rows are
  published inside the gRPC `State` frame's opaque `stateJson` string
  (`sendStateUpdate` → `JSON.stringify(state)`), decoded by the real protobuf codec, and
  parsed by the webview's own ingress expression (`JSON.parse(response.stateJson)`).
- X1 executed: the unmatched occurrence's `resultNotRecorded` marker survives projection →
  host publication → codec → ingress → committed webview state → the real
  `ChatRowContent`/`CommandOutputRow` render, on the SAME row (`ts` identity preserved),
  and the rendered status is exactly "No recorded result — outcome unknown".
- X2/X3/X4 executed: the matched row gains nothing; an absent optional field stays
  unclassified (incumbent "Completed", no unknown-outcome claim); row kinds/order/texts,
  the `ask:"completion_result"` row and all action/control inputs are conserved, and no
  new affordance is rendered.
- Scope classification (T4): the field is an INTERNAL presentation property of the shared
  TypeScript `ClineMessage` shape. It crosses a host–webview transport (inside the opaque
  state JSON) while NOT being a public protocol/API field: no proto message, no proto
  converter, no persisted transcript and no provider conversation mentions it. No
  `HALT_SCOPE_VIOLATION`.

## P1-A — attribution across the flush window: CLOSED (corrected)
- Selected flush boundaries (source): `message-translator.ts` flushes unmatched pending
  occurrences at an error-role message (`:3876`), at the START of every assistant message
  (`:3887`) and at the end of the transcript (`:4100`). A result absent from one pending
  window is therefore NOT necessarily absent from the complete available transcript.
- BASELINE COUNTEREXAMPLE REPRODUCED at ENTRY_HEAD: fixture
  `assistant(tool_use call-y3) → assistant(text) → user(tool_result call-y3)` was stamped
  `resultNotRecorded` although the persisted available transcript (messages.json on disk)
  contained the attributable result for that exact occurrence identity
  (`raw/06-attribution-baseline-red.txt`).
- Bounded correction (one, read-only, presentation-only) in
  `apps/vscode/src/sdk/message-translator.ts`: `recordedResultIds` is pre-scanned from the
  projection's own display corpus by `tool_result.tool_use_id`; the marker is stamped only
  when the available transcript holds NO attributable result for that occurrence. No
  ordering/correlation change, no late-result attachment, no new field, no new authority.
- After the correction, Y1–Y5 pass at the committed subject: matched (no marker), genuinely
  unmatched (marker), non-adjacent-after-flush (no absence assertion), distinct occurrence
  identities with identical command text (independent attribution), empty result and
  reported error (observed results, never "missing").

## Strongest delivered scope of the wording
"No recorded result — outcome unknown" now asserts exactly: no `tool_result` attributable
to this EXACT occurrence identity exists anywhere in the AVAILABLE selected transcript
(the array handed to the projection). It does not assert absence across evidence that is
not observable, and it never asserts an effect verdict.

## First remaining limitation
- Whether a LIVE producer can emit an assistant message between a `tool_use` and its
  `tool_result` is NOT ESTABLISHED (writer acceptance of that ordering IS established).
- A result recorded outside the available transcript remains unobservable; absence there
  is still unknown, not proven.
- The live extension host, a live VS Code webview panel, live turns and real tool effects
  were NOT executed; the transport codec and ingress were executed at their real seams.

## Capability conservation
- No new public wire/protocol/API/storage field; no dependency; no scheduler, task
  control, approval, effect execution, persistence schema, completion policy or recovery
  machinery. No competing authority.
- Existing `completion_result` marker, Start New Task / configuration semantics and
  session-status read are unchanged (source-read; inherited parent scope).
- Non-command (`say:"tool"`), MCP, subagent and completion-tool rows remain untouched —
  this ACT did not extend the annotation to any other tool category.

## HAA-02 status (honest)
- `HAA01_I3=PARTIAL`, `DURABLE_ADMISSION=NOT_ESTABLISHED`,
  `EXTERNAL_EFFECT_STATUS=NOT_ESTABLISHED`, `RETRY_AUTHORITY=NOT_ESTABLISHED_OR_OUT_OF_SCOPE`,
  `RECOVERY_IMPLEMENTATION=NONE`, `RESTART_OR_CRASH_DURABILITY=NOT_QUALIFIED`,
  `FORMAL_VERIFICATION_EXECUTION=NOT_EXECUTED`, `LIVE_QUALIFICATION=NOT_EXECUTED`.

## Residual review
- P0: none. P1: none (P1-T closed, P1-A reproduced and corrected).
- P2 (non-blocking): accessibility observation is DOM text only; `buttonConfig` /
  session-status-read consumers remain source-read (inherited).

## Reopen condition
Reopen if the selected state publication/ingress, the `State.stateJson` contract, the
flush boundaries or the `resultNotRecorded` stamp/consumer change; or if a separate ACT
authorizes durable-admission evidence, live-producer ordering qualification, or an
evidence surface for another tool category.
