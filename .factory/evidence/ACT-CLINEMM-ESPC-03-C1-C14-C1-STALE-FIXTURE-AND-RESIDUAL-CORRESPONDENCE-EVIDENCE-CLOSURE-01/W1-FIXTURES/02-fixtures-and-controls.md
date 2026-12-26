# W1 — Three real evaluated contexts and their controls

Test-only change confined to
`tools/formal-verification/status/selective-requalify.espc.test.ts`.
No production / status / acceptance mechanism, no registered runner source and
no proof input was changed to make any test pass.

## Fixture construction (measured, not fabricated)

The test builds three REAL evaluated contexts from the actual committed
snapshot. No status/reason object is hand-assembled.

| Context | Fixture | Discrimination |
| --- | --- | --- |
| Absent accepted row | `ESPC_INDEX_OVERRIDE` — evaluated index with ONLY the ESPC subject row removed (existing behaviour preserved) | existing first-candidate / unknown admission controls (W3b-03/W3b-04/W3b-07) |
| Historical row | ONLY the ESPC subject row replaced, in memory, by the row read from the IMMUTABLE committed index blob of `QUALIFYING_HEAD 2f8630b0ae9c13f5810eaee50cbb971b7cf591a6` | W3b-09 (historical refusal + fixture-only supersession), W3b-11 (historical tamper) |
| Accepted post-publication row | the LIVE committed accepted index evaluated over the real snapshot | W3b-09b (CURRENT / REUSE, no candidate) |

`fixtureSnapshotWithEspcRow(row)` preserves every unrelated LIVE index entry and
writes no index byte. The historical row is obtained via
`git show 2f8630b0ae9c13f5810eaee50cbb971b7cf591a6:tools/formal-verification/status/accepted-receipts.index.json`
(immutable committed blob), never from the live index and never hand-assembled.

## Historical exact row trust anchor (asserted before evaluate)

Category | Value asserted
--- | ---
acceptanceId | ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-54911181481b
receiptSha256 | 43b88ba844edf2837c5035ec7a3ddc1a2439a1311914200007790d262d6825c3
inputFingerprint | 5a637fddd67e34bb2e0b6389393062af54552bb806f72f49f7d2fc595522d49c
qualifiedSubjectCommit | fc57a85f61df3d42b9bda6775b36f0f6a1ba1427
qualifiedSubjectTree | d267d628acf69829dd6f21862d95fbbe4bbeb91f
qualificationScope / requestedScope | ESPC-02 epistemic progress authority — composed formal-proof qualification campaign

## W3b-09 (historical positive + negative), measured on the real historical fixture

- `applicability.status` = `UNKNOWN` (and not `CURRENT`)
- `action.class` = `ACQUIRE_EVIDENCE`
- `baseline.selection.source` = `REFUSED`
- `baseline.selection.acceptanceId` = historical acceptance id
- `baseline.selection.reasons` length = 2 and EXACTLY:
  - `ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE` / detail = historical acceptance id
  - `ESPC_BINDING_ACCEPTANCE_NOT_INDEXED` / detail = `espc02.epistemic-progress-authority`
- Positive (fixture-only supersession admission): with `selected` + `execute:true`
  + `limit:1` + pinned `ENV_OK` + real registrations +
  `loadAcceptedReceiptIndex(HISTORICAL_SNAPSHOT)` →
  `selectionAction RUN_CANDIDATE`, `willExecute true`, reasons contain
  `SELECTION_RUN_SELECTED_UNKNOWN_UNDERSTOOD` and NOT
  `SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD`. This admits a candidate in the
  fixture only; it accepts/executes nothing.
- Negative (no authoritative index context): same observation without
  `acceptedIndex` → `selectionAction DIAGNOSE`, `willExecute false`, reasons
  contain `SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD`.

## W3b-09b (explicit post-publication positive), measured on the LIVE accepted row

- LIVE row: acceptanceId `ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-32773f95ab24`,
  receiptSha256 `d3c43d42d5d1f71ee46a9b253a8c46fc3d9b6247b854ac6338733f4379511443`,
  fingerprint `b191bad5dc42d131517f63548bdd93f491f0baa82e16561ff5b5c9909d5e1582`,
  receiptPath `.factory/evidence/ACT-CLINEMM-ESPC-03-C1-C14-MEASURED-WITNESS-CLOSURE-AND-CANONICAL-QUALIFICATION-EXECUTION-01/invocation-2f8630b0ae9c/campaign-receipt.json`,
  supersedes `ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-54911181481b`.
- `applicability.status` = `CURRENT`, `action.class` = `REUSE`,
  `baseline.selection.source` = `ACCEPTED_INDEX_ENTRY`.
- Plan with execute intent + valid env + limit 1 → `selectionAction REUSE`,
  `willExecute false`, reasons exactly `["SELECTION_REUSE_CURRENT"]`, and no plan
  entry for the subject will execute. No candidate is requested; the canonical
  campaign is never invoked.

## W3b-11 (historical tamper + isolated tuple-authority guard)

- Part (1) coherent disposable tampered historical fixture (receiptSha256 replaced
  by `0`*64 in a memory fixture) evaluated with its own tampered index →
  status `UNKNOWN` (not CURRENT), plan `DIAGNOSE`, `willExecute false`,
  `SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD`.
- Part (2) isolated tuple-authority guard: the intact historical refusal
  observation (which W3b-09 proved IS understood with the intact index) paired
  with ONLY the supplied evaluated index tuple altered (the fixture-derived
  tampered index: present, no reasons, one row) → plan `DIAGNOSE`,
  `willExecute false`, `SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD`. The admission
  withdraws on the altered tuple alone.
- The historical acceptance never becomes CURRENT; the LIVE C14 row is untouched
  by this in-memory tampering (no index byte written).
