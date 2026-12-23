# ACT-CLINEMM-CCC-01-C5 — G7 EXACT REAL THRESHOLD BOUNDARY

Witness: `apps/vscode/src/sdk/ccc01c5.g7-boundary.witness.test.ts` (real LocalRuntimeHost -> real compaction prepare-turn decision/estimator/durable install -> real openai-compatible adapter -> injected transport; summarizer body double only).

## Production threshold semantics observed
- `T = (rawMaxInputTokens / underestimateFactor) * 0.9`; `shouldCompact = W >= T`.
- Fixture admitted `rawMaxInputTokens = maxInputTokens = 1500` (no user ceiling), `underestimateFactor = 1`, so effective `T = 1350`.
- `estimateTokens = ceil(chars / 3)` applied by the real production estimator. Exact adjacency achieved by legitimate fixture instruction padding (+3 chars per +1 token), not by copying the estimator or retuning threshold.
- `P = 0` on every fresh-run decision (production resets prior input usage at run start; scripted provider usage is ingested into durable assistant metrics). P is an estimate/provenance field, not billed token count; no broader claim of P-independence is made.

## Measured table (single real-seam probe; actual diagnostics/trace and sidecar readback)
| Case | relation | P | W | T | D | budget | maxInput/rawMax | underestimateFactor | decisionId | decisionOrdinal | iteration | preparationRequestId | summarizerCalls | dispatches | sidecar before -> after sha256 | boundary before -> after | sidecar at dispatch == final | timeline |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| G7- | W=T-1 | 0 | 1349 | 1350 | false | 1500 | 1500/1500 | 1 | ccc01c5-g7-G7minus#1#0 | 0 | 1 | req_smsKm1jN | 0 | 1 | 3ae0fbe2... -> 3ae0fbe2... | 25 -> 25 | true | dispatch#0 |
| G7= | W=T | 0 | 1350 | 1350 | true | 1500 | 1500/1500 | 1 | ccc01c5-g7-G7eq#1#0 | 0 | 1 | req_4Zp9uSrX | 1 | 1 | 26973ab2... -> e8778fd2... | 25 -> 29 | true | summarizer#1, dispatch#0 |
| G7+ | W=T+1 | 0 | 1351 | 1350 | true | 1500 | 1500/1500 | 1 | ccc01c5-g7-G7plus#1#0 | 0 | 1 | req_MKKwzSFO | 1 | 1 | 5e2aa659... -> 2f32f2cf... | 25 -> 29 | true | summarizer#1, dispatch#0 |

Full hashes, exact fixture rows, and trace facts are in `gates/c5-witness.log` lines `G7 measured boundary table` and `G7 case`.

## Outcomes
- G7-: no fresh compaction; valid adopted state retained; one successor dispatch carries the adopted summary + tail; fresh sidecar bytes unchanged and equal to dispatch-time bytes.
- G7=: inclusive threshold decision true; real summarizer invocation; durable replacement installed; fresh `FileSessionService` readback + `projectSessionCompactionState` defined; exact one dispatch.
- G7+: compaction executed and durably installed through production path; no guard bypass; exact one dispatch.
- Exact adjacency was attainable and executed; no omission remains for G7. P observed zero/absent on this fresh-run route only; no universal independence claim.
