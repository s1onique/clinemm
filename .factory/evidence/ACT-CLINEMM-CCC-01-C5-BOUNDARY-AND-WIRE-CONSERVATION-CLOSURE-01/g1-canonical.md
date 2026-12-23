# ACT-CLINEMM-CCC-01-C5 — STRENGTHENED G1 CANONICAL AND APPEND CONSERVATION

Witness: `apps/vscode/src/sdk/ccc01c5.g1-canonical.witness.test.ts`.

## Real path executed
Real active-turn cancellation via `host.abort` while the injected transport was pending (abort signal aborted, finishReason not `completed`, abort did not throw) -> fresh `LocalRuntimeHost`/`FileSessionService`/`SdkSessionHistoryLoader` -> production continuation `startSession(prompt)` -> exactly one successor dispatch. Summarizer body and external transport are the only doubles.

## Strengthened canonical comparison
- Compared ordered canonical persisted role/content/agent/sessionId/metadata/modelInfo/metrics for every prior occurrence using the real admitted canonical shape and an independent expected mapping (`canonicalView`/`canonicalViews`). Only genuinely volatile regenerated envelope `id`/`ts` are ignored per C2 correspondence.
- Prefix key/hash conserved: before and after `sha256:d0d9b4d687f209e8e36c31dc37d2616e468c4149e5a7b9579bc6991422d8c197`; boundary 25; owner `ccc01c5-g1canon-session`; sidecar sha256 `72d3472d2465fda81b272a9ef1b4ecba7fe6ef97647d36ad619c155f6c618026` unchanged.
- Exact authorized append asserted (not merely logged): message count 29 -> 32, appended roles `["user","user","assistant"]`, canonical views equal independent expected append:
  1. host displayOnly `completion_authority_provenance_history` marker (expected at this phase),
  2. wrapped user instruction `G1C-NEW-OPERATOR-INSTRUCTION-AFTER-CANCEL` once,
  3. assistant answer `G1C-SUCCESSOR-ANSWER` once with metrics `{inputTokens:140,outputTokens:7,cacheReadTokens:0,cacheWriteTokens:0}`.
  Occurrence markers: instruction 1, answer 1, runtime-control marker text 1 (the substring in metadata also appears as `kind`; assertions use the bracketed marker for exact text occurrence and compare full canonical views).
- Unchanged sidecar bytes/owner/boundary through fresh readback; summarizer calls 0; dispatches 1; W=353 < T=1350, P=0, D=false.

## Test-only sensitivity controls (all executed)
`G1-CANONICAL-SENSITIVITY controls`: valid volatile envelope regeneration accepted; changed canonical role rejected; changed canonical value rejected; changed durable field rejected; changed appended metric rejected; duplicate authorized append rejected; missing authorized append rejected; inserted equal occurrence rejected.
These are test-only predicate controls, not production mutations. C1 guard ablation was not repeated (no production change).
