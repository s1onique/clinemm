# C2 W4 — P09 same-occurrence admission and exactly-once effect

EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT_LIVE. Executor admission counted; no OS execution claimed.

## Same-occurrence matrix (C2 host suite GREEN)
- Duplicate while pending/after settlement: two matching bound deliveries for the SAME occurrence (concurrent delivery of identical canonical AskResponseRequest) produce executor calls = 1, executor admissions for occurrence = 1, decision records for occurrence = 1, queued follow-ups unchanged, pending owner cleared; post-settlement duplicate YES/NO adds no admission, no decision, no queue.
- Rejected terminal occurrence: bound NO settles as denied (0 admission, 1 decision); later bound YES for the same occurrence cannot revive it (0 admission, decision count unchanged, pending undefined).
- Two distinct same-text occurrences: A and B share command text but have distinct messageTs/approvalRequestId; each dispatches exactly once from its own bound response (1 admission each). Stale A response, foreign identity, and legacy identity-less YES while B pending conserve B owner/identity and add 0 admissions.
- P13 conservation scope: single-slot pending owner conserved under competing stale/foreign/legacy events; full current-occurrence revoke-before-dispatch (P11), background terminal ingress (P12), production mutation family campaign and canonical gate (C3-C4) remain out of scope / parent obligations.
