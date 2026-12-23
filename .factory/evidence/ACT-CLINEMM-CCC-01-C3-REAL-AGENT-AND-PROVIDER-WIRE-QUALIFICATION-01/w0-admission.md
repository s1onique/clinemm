# ACT-CLINEMM-CCC-01-C3 — W0 PROVIDER SEAM ADMISSION RECEIPT

RESULT: ADMITTED (PASS).

## Route map (actual real edges vs omissions)
Documented precedent seams (confirmed by source at ENTRY):
- `sdk/packages/core/src/runtime/config/provider-reasoning-session-restore.test.ts`
  (`createAgentRuntime` + injected `fetch`, captured calls).
- `sdk/packages/llms/src/providers/vendors/openai-compatible.wire.test.ts`
  (`createGateway(providerConfigs)` + fetch stub, asserts serialized body).

W0 probe (new, this ACT):
- File: `sdk/packages/core/src/runtime/config/ccc01c3.w0.provider-seam-admission.test.ts`
- Config: `sdk/packages/core/vitest.config.ts` (aliases `@cline/agents`, `@cline/llms`,
  `@cline/shared` to SOURCE → real runtime/gateway/adapter).
- REAL (not double): `createAgentRuntime` (`@cline/agents`); `createGateway` (`@cline/llms`);
  `providerId: "openai-compatible"` → real `@ai-sdk/openai-compatible` adapter.
- SUBSTITUTED: the injected `fetch` only (external transport edge). Deterministic local
  SSE (`chat.completion.chunk`, `finish_reason:"stop"`, `data: [DONE]`). No external network.

## Observed admission evidence (actual captured request)
- Route: `http://fake.local/v1/chat/completions`
- dispatchCount: `1`
- bodyShape (keys): `[messages, model, stream, stream_options]`
- Unique fixture marker `CCC01C3-W0-PROVIDER-MARKER-7f3a1c9e` found in the typed user
  message of the serialized body: `true`.
- Exit: 0; 1/1 passed.

The probe fails if transport is not called, route is substituted, or the marker is absent
from the typed user message (assertions on dispatchCount/url/model/messages/marker).

## Omitted / not established by W0 alone
- The Cancel→Resume coordinator driving a real dispatch (covered by G1, this ACT).
- G2–G7 controls (see `case-matrix.md`).
- UI event ingress (omitted; G1 drives the production backing coordinator
  `LocalRuntimeHost.startSession` + `runTurn`).
- LIVE operation (not executed; operator-owned).
