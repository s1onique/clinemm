# W1 — conservation proof at the W1 commit

ACTUAL ENTRY subject: HEAD `880baccd93a36e672073a217a8cfb750170beb4a`,
TREE `e2cd200d44cc3f569dc5ed1535e8907124c08604` (clean worktree, no stashes).

## Working-tree delta (only these paths)

- Modified: `tools/formal-verification/status/selective-requalify.espc.test.ts`
- Added: this C1 evidence root
  `.factory/evidence/ACT-CLINEMM-ESPC-03-C1-C14-C1-STALE-FIXTURE-AND-RESIDUAL-CORRESPONDENCE-EVIDENCE-CLOSURE-01/`

Observed `git status --porcelain=v1` before committing showed ONLY
` M tools/formal-verification/status/selective-requalify.espc.test.ts`.

## Frozen acceptance fact (measured, unchanged)

Field | Value
--- | ---
accepted-receipts.index.json SHA256 | `8dacf8f34df5e7616a48925743c48969eaf2633f67d1c5e8026cdc5f9e3ecf93`
Accepted ID (ESPC subject row) | `ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-32773f95ab24`
acceptanceState | ACCEPTED
receiptSha256 | `d3c43d42d5d1f71ee46a9b253a8c46fc3d9b6247b854ac6338733f4379511443`
inputFingerprint | `b191bad5dc42d131517f63548bdd93f491f0baa82e16561ff5b5c9909d5e1582`
qualifiedSubjectCommit / Tree | `2f8630b0ae9c13f5810eaee50cbb971b7cf591a6` / `4a483559c7cea61b40c5fdda7439e236b21324a4`
supersedesAcceptanceId | `ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-54911181481b`
acceptedByAct | `ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION`

The campaign receipt at
`.factory/evidence/ACT-CLINEMM-ESPC-03-C1-C14-MEASURED-WITNESS-CLOSURE-AND-CANONICAL-QUALIFICATION-EXECUTION-01/invocation-2f8630b0ae9c/campaign-receipt.json`
recomputes to SHA256 `d3c43d42d5d1f71ee46a9b253a8c46fc3d9b6247b854ac6338733f4379511443`
(the frozen receipt digest). The original C14 evidence root, its 87-member
`SHA256SUMS` seal and the accepted index were NOT edited by W1.

## 564-input closure (measured as arrays)

- `sourceInputs.before` length 564, `sourceInputs.after` length 564.
- before/after path sets identical; 0 digest mismatches.
- `selective-requalify.espc.test.ts` present in before? **false**; in after? **false**.
- `accepted-receipts.index.json` in closure? **false**.
- Only 2 `.factory/` paths in the closure, both unrelated historical ESPC-02
  scripts (`.factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01/w4-correspondence.ts`,
  `.../w3-dafny-mutants.ts`). The new C1 evidence root does not intersect them.
- `frozenCustody` roots: ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01 (18),
  ESPC-02-C1-F02-F08-FORMAL-CORRESPONDENCE-CLOSURE-01 (17),
  CQ-06-C2-C2-C1-ESPC-ENROLLMENT-AND-GUARD-CLOSURE-01 (6),
  CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01 (20) — none is the C1 root.

Conclusion: zero intersection between the W1 delta and the 564 registered
inputs; accepted index bytes, accepted receipt bytes and the C14 seal are
unchanged from ENTRY. PRODUCTION_DELTA=NONE, FORMAL_MODEL_DELTA=NONE,
CANONICAL_QUALIFIED_INPUT_DELTA=NONE, ACCEPTED_RECEIPT_DELTA=NONE.
