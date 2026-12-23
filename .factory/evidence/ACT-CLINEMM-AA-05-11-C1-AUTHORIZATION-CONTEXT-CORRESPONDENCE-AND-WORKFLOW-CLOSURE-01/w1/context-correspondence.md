# W1 context correspondence discriminator (executed)

Tool: `tools/formal-verification/verification/aa0511c1.context-correspondence-check.ts` (runs with bun; reads held JSON only; opens no path, spawns nothing, changes no policy/grant/protection/admission semantics).

Inputs
- `w0/occurrence-roster-25.json` (25 frozen keys K01#0..K07#7, derived from parent custody)
- `w1/claims.json`

Result (`w1/context-correspondence-receipt.json`, EXIT=0):
- AA0511C1_CONTEXT_CORRESPONDENCE=PASS
- reconciliation: CORRELATED 0 / COUNTERFACTUAL_ONLY 0 / CONTEXT_UNAVAILABLE 25
- parent 24 ASK / 1 ALLOW: accepted ONLY as COUNTERFACTUAL_ONLY (declared safe-only+DEFAULT comparator context)
- candidate historical-equivalence claims: 0 accepted (per-occurrence decision record is UNAVAILABLE_FROM_TRACE)
- negative controls: 7/7 DETECTED
  - A missing context with agreeing decision -> rejected
  - B differing context with agreeing decision -> rejected, labelled COUNTERFACTUAL_ONLY
  - C stale epoch -> rejected (context_stale)
  - D observed decision unavailable -> rejected
  - E unknown occurrence key -> rejected
  - F subject identity mismatch -> rejected
  - G counterfactual promotion to historical -> rejected

Limits
- The discriminator never infers effective authority/protection from a screenshot, command text, chronology, completion or a matching result.
- No separate production defect was demonstrated; no policy repair is proposed or performed in C1.
