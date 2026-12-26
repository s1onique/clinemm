# W3 — conservation proof (accepted C14 receipt, index, seal, 564-input closure)

ACT: ACT-CLINEMM-ESPC-03-C1-C14-C1-STALE-FIXTURE-AND-RESIDUAL-CORRESPONDENCE-EVIDENCE-CLOSURE-01

## Custody at ENTRY

Fact | Value
--- | ---
Repository root | /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review
ENTRY_HEAD | 880baccd93a36e672073a217a8cfb750170beb4a
ENTRY_TREE | e2cd200d44cc3f569dc5ed1535e8907124c08604
Worktree at ENTRY | clean (`git status --porcelain=v1` empty)
Stashes / worktrees | none / single worktree (main)
Bun | /Volumes/UserData/Users/chistyakov/.bun/bin/bun — 1.4.4

## Accepted C14 identity preserved (measured, unchanged)

Fact | Measured value
--- | ---
AccEPTED ID (ESPC subject row) | ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-32773f95ab24
acceptanceState | ACCEPTED
receiptSha256 | d3c43d42d5d1f71ee46a9b253a8c46fc3d9b6247b854ac6338733f4379511443
inputFingerprint | b191bad5dc42d131517f63548bdd93f491f0baa82e16561ff5b5c9909d5e1582
qualifiedSubjectCommit | 2f8630b0ae9c13f5810eaee50cbb971b7cf591a6
qualifiedSubjectTree | 4a483559c7cea61b40c5fdda7439e236b21324a4
supersedesAcceptanceId | ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-54911181481b
acceptedByAct | ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION
accepted-receipts.index.json SHA256 | 8dacf8f34df5e7616a48925743c48969eaf2633f67d1c5e8026cdc5f9e3ecf93

The accepted index row is unique for the subject; the index bytes are unchanged
from ENTRY through the W1 and W2 commits (no index edit, no new accepted row, no
supersession change).

## Campaign receipt byte identity

Recomputed SHA256 of
`.factory/evidence/ACT-CLINEMM-ESPC-03-C1-C14-MEASURED-WITNESS-CLOSURE-AND-CANONICAL-QUALIFICATION-EXECUTION-01/invocation-2f8630b0ae9c/campaign-receipt.json`
= `d3c43d42d5d1f71ee46a9b253a8c46fc3d9b6247b854ac6338733f4379511443`
(equals the frozen receipt digest). C14 continues to own the canonical receipt;
C1 published no new receipt and ran no canonical campaign.

## Original 87-member C14 evidence seal (verified read-only)

`.factory/evidence/ACT-CLINEMM-ESPC-03-C1-C14-MEASURED-WITNESS-CLOSURE-AND-CANONICAL-QUALIFICATION-EXECUTION-01/SHA256SUMS`
was recomputed member-by-member: **members=87 ok=87 bad=0 missing=0**.
The original seal and the whole original C14 evidence root are byte-preserved;
C1 evidence lives only in its own additive root. No retroactive insertion into
the C14 root and no modified-in-place seal.

## 564-input registered closure (measured as arrays, path identity + digest)

- `sourceInputs.before` length 564; `sourceInputs.after` length 564.
- before/after path sets identical; `drift=[]`, `failures=[]`; 0 digest mismatches.
- Every one of the 564 registered `sha256` digests was recomputed from the
  committed worktree at the C1 subject: **registered=564 matching=564
  mismatched=0 missing=0**.
- Registered-input intersection with the committed delta:

Metric | Value
--- | ---
Committed changed paths ENTRY→C1 subject | 8
Intersection with the 564 registered inputs | **0**

The 8 changed paths are exactly:
1. `tools/formal-verification/status/selective-requalify.espc.test.ts` (W1 test fixture fix)
2–6. C1 `W1-FIXTURES/01..05` evidence files
7–8. C1 `W2-CORRESPONDENCE/CORRESPONDENCE-CROSSWALK.md`, `FOCUSED-RUN-LOG.md`

`selective-requalify.espc.test.ts` and `accepted-receipts.index.json` are NOT
among the 564 registered inputs; the only two `.factory/` paths in the closure
are unrelated historical ESPC-02 scripts; the four `frozenCustody` roots exclude
the additive C1 root.

## Frozen models (verified, not re-executed)

Model | SHA256 | Obligations
--- | --- | ---
parent `espc02.epistemic-progress-authority.dfy` | bbaaa8713f2d771ce6edc24eeedcc121c12f59eadd65e0fb9dc2824c17075c65 | 113
F02 `espc02c1.bounded-observation-history.dfy` | 27bfada113604651a2a6ef76d4d5b0f5335c10bb090b4986ab8e151b793756ee | 58
F08 `espc02c1.terminal-absorption.dfy` | 407951448e41c085078b3a3d22834be5bb7002ba349b3b61a8b5053bd68a7c79 | 47

## Deltas

- PRODUCTION_DELTA = NONE
- FORMAL_MODEL_DELTA = NONE
- CANONICAL_QUALIFIED_INPUT_DELTA = NONE
- ACCEPTED_RECEIPT_DELTA = NONE
- CANONICAL_CAMPAIGN_RERUN = NOT_EXECUTED (no Dafny, audit, mutant or correspondence phase re-executed)
- VSIX_BUILD = NOT_EXECUTED · INSTALL = NOT_EXECUTED
- LIVE_CAUSAL_ATTRIBUTION = CAPTURE_INSUFFICIENT · LIVE_DOGFOOD = OPERATOR_PENDING
