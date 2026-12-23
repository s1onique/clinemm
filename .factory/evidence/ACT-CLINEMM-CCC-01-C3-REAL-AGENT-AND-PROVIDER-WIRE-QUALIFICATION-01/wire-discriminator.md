# ACT-CLINEMM-CCC-01-C3 — SELECTED OPENAI-COMPATIBLE WIRE DISCRIMINATOR

Case: G1-WIRE (in `apps/vscode/src/sdk/ccc01c3.integrated.dispatch.witness.test.ts`).
Route: incident-relevant openai-compatible (`providerId: "openai-compatible"`,
`modelId: "gpt-4o"`, `baseUrl: "http://fake.local/v1"`), no external transport.
Transport edge intercepted ONLY at the injected `fetch` (`config.providerConfig.fetch` →
`resolveConnectionProviderConfig` → `createGateway({fetch})` → `providerConfigs[].fetch`).

## Real path exercised
`LocalRuntimeHost.startSession` → default real `SessionRuntime` → `createAgentModelFromConfig`
→ `createGateway({fetch})` → `createAgentModel` → real `@ai-sdk/openai-compatible` adapter →
injected `fetch` → captured decoded JSON request body.

## Observed (executed)
`{"wireDispatch":1,"assistantToolCallIds":["call_t1","call_t2"],"toolMessageIds":["call_t1","call_t2"],"hasMarker":true}`

- Assistant `tool_calls` ids == `["call_t1","call_t2"]` (present, in order).
- `role:"tool"` messages' `tool_call_id` == `["call_t1","call_t2"]`, cardinality 2
  (no missing, duplicate, or wrong association).
- Both results (`WIRE-RESULT-ONE`, `WIRE-RESULT-TWO`) and the marker
  (`WIRE-ASSOCIATION-MARKER`) appear on the wire.
- Exit: 0 (included in 2/2 fixture pass).

## Scope limits
- Valid split parallel tool-result span: EXECUTED (this case).
- Summarized-prefix identity / never-replayed originals: asserted structurally in G1
  (dispatch[0] has no filler prefix) but the wire-level split-span-in-summarized-prefix
  pairing is NOT separately re-asserted at the wire layer here.
- Genuine missing/duplicate/out-of-order pairing defect controls: NOT_EXECUTED in C3
  (covered by incumbent sanitizer tests / C1 causal predicate acceptance).
- Pure canonical persistence vs provider-only normalization: no persisted source rewrite
  observed (dispatched body only); wire==disk byte equality is NOT required nor asserted.

## P / W / T provenance
NOT separately captured (see case-matrix.md). Provider-reported previous input (P), the
prospective selected estimate (W) at the compaction decision, and the effective trigger /
model budget (T) are not recorded with provenance in this ACT. Wire token count unavailable
(tokenizer not exercised); reported as unavailable rather than fabricated.
