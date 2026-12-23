# ACT-CLINEMM-CCC-01-C5 — P/W/T/D DIAGNOSTICS AND PROVENANCE

## Observed production quantities (from real `Context compaction diagnostics` logger and model behavior trace)
| case | P (prior provider-reported input usage) | W (prospective selected working-request estimate) | T (effective trigger) | D (decision/outcome) | budget/rawMax | underestimateFactor | source |
|---|---|---|---|---|---|---|---|
| G7- | 0 (reset/absent on fresh run) | 1349 | 1350 | false (no compaction) | 1500/1500 | 1 | G7 real seam |
| G7= | 0 | 1350 | 1350 | true (inclusive; summarizer invoked, durable replace) | 1500/1500 | 1 | G7 real seam |
| G7+ | 0 | 1351 | 1350 | true (summarizer invoked, durable replace) | 1500/1500 | 1 | G7 real seam |
| G1-CANONICAL successor | 0 | 353 | 1350 | false | 1500/1500 | 1 | G1 real seam |
| C4 retained rows | 0 on fresh-run decisions | G1 primary 4397; G1 successor 368; G3 445; G4 valid 175 | 1350; 1350; 405; 1350 | true; false; true; false | respective fixtures | 1 | C4 evidence |

## Estimate vs billed usage
- All values are actual estimator observations, not provider-billed token counts. No unavailable exact provider-billed count is claimed.
- P is zero/absent on the fresh-run decision route because the production runtime resets last-request input usage at run start; scripted provider usage IS ingested into durable assistant metrics (fixture observed metrics e.g. `{inputTokens:140,outputTokens:7}`). This does not establish universal P-independence for all possible same-run decisions or live provider routes.
- Threshold semantics observed in production: `T = (rawMaxInputTokens / underestimateFactor) * 0.9`, `shouldCompact = W >= T`; admitted budget/rawMax 1500 gives T=1350; no user ceiling in fixture; estimator `estimateTokens = ceil(chars/3)`; exact adjacency reached by legitimate fixture instruction padding (+3 chars per +1 token), no copied estimator oracle, no threshold/ceiling retune, no test-only production behavior.

## Decision identity and causality
- G7 decision identities: `ccc01c5-g7-G7minus#1#0` / `ccc01c5-g7-G7eq#1#0` / `ccc01c5-g7-G7plus#1#0`; decisionOrdinal 0; iteration 1; preparationRequestIds `req_smsKm1jN`, `req_4Zp9uSrX`, `req_MKKwzSFO`; phase diagnostics then dispatch; G7= and G7+ timeline `summarizer#1` -> `dispatch#0`; G7- timeline `dispatch#0`.
- G6 ack/cancel causality: durable_ack index 1 < cancel-requested 5 < cancel-settled 6 < successor dispatch 7; ack sha == dispatch-time sha == final sha; fresh summarizer calls 0.
- Sidecar hashes and boundary transitions for G7 rows are recorded in `g7-boundary.md`; complete raw log in `gates/c5-witness.log`.
