# ACT-CLINEMM-CCC-01-C3 — G1–G7 CASE MATRIX (honest status)

Disposition summary: G1 and the selected wire discriminator are EXECUTED on the real seam.
G2–G7 are NOT_EXECUTED in this ACT (covered only structurally by prior C1/C2 acceptances
and the real G1 fixture components). No D1.

| Case | Status | What actually ran | Assertion / omission | Proof property | Subject | Exit |
|---|---|---|---|---|---|---|
| G1 | EXECUTED (REAL_PRODUCTION_SEAM / SYNTHETIC_REAL) | `apps/vscode/src/sdk/ccc01c3.integrated.dispatch.witness.test.ts` (G1 it) | Real FileSessionService + LocalRuntimeHost(default real SessionRuntime→real AgentRuntime) + real chunked compaction (`config.compaction.compact` double) + injected `providerConfig.fetch` + real `@ai-sdk/openai-compatible`; canonical has a valid split parallel tool-result span | Ordered typed projection of dispatch[0] = `[system, user(COMPACTED SUMMARY OF THE CANONICAL HISTORY)]`; no summarized filler prefix replay; summarizer cardinality 1; sidecar (compaction.json) parses; after cancel + fresh FileSessionService + real SdkSessionHistoryLoader + successor startSession/runTurn: summarizer cardinality unchanged (C1 continuity across resume) | `ccc01c3.integrated.dispatch.witness.test.ts` (apps/vscode) | 0 (2/2) |
| G1-WIRE (selected wire discriminator) | EXECUTED | same fixture (G1-WIRE it) | Valid split parallel tool results in visible history; real host→SessionRuntime→AgentRuntime→gateway→adapter; large budget, compaction disabled | assistant tool_calls ids == `[call_t1, call_t2]` in order; role:tool messages tool_call_id == `[call_t1, call_t2]`; cardinality 2; marker + both results on the wire | same | 0 |
| G2 | NOT_EXECUTED | — | Two successive Cancel→Resume cycles with prompt-free and new-instruction routes not both driven; reopen with a multi-cycle fixture | not established | — | — |
| G3 | NOT_EXECUTED | — | Valid adopted projection exceeding effective trigger → necessary re-compaction through production decision/summarizer/commit not driven | not established | — | — |
| G4 | NOT_EXECUTED | — | Missing/foreign/malformed/truncated/changed-prefix controls at real admission/restore; foreign-owner boundary not driven | not established | — | — |
| G5 | NOT_EXECUTED | — | Cancellation before durable installation (deterministic pause at install boundary; prior sidecar survives) not driven | not established | — | — |
| G6 | NOT_EXECUTED | — | Cancellation after durable acknowledgement + codec round trip + diverse shapes + genuine-change refusal not driven | not established | — | — |
| G7 | NOT_EXECUTED | — | Threshold−1 / threshold / threshold+1 at the prospective W/T decision seam (W used, not P) not driven | not established | — | — |

P/W/T provenance: NOT separately captured in this ACT. The fixture uses a legitimate small
admitted budget (`providerConfig.maxInputTokens: 400`, modelInfo max 400) and observes that
the prospective estimated request triggered one compaction; the provider-reported previous
input (P), the prospective estimator value (W) and the effective trigger/model budget (T)
are NOT separately recorded here. Reopen for G7 to capture them with provenance.

REAL vs SYNTHETIC: fixture provider result is SYNTHETIC_REAL; neither LIVE.
PRODUCTION_DELTA: NONE (no production source changed; accepted C1 repair preserved).
