# W1 — Publication-boundary integrity prerequisite (RED → GREEN)

## Defect (the C1 review P0)

`selectAcceptedReceipt` in `tools/formal-verification/status/freshness-status.ts`
verified that the accepted index entry's `requiredScopes` were *declared* by the
registration, but did not establish that the index entry conserves the **exact
registration-required scope set**. The index list could therefore *replace* the
parser's registered required scopes, so an entry naming a strict subset of the
mandatory scopes could still be selected and reach CURRENT — a policy-weakening
publication boundary.

## RED — reproduced before repair

Method: the pre-repair authority (ENTRY_HEAD `76cf71f7d` blob of
`freshness-status.ts`, blob-preserving replacement) was exercised by the three new
CQ-03 W1 controls (`bun test … -t CQ03-C0`). The file was restored byte-identically
(`sha256` restored == `sha256` of the committed blob, `c1e1c117…`).

Raw transcript: `integrity-red-before-repair.txt` — **0 pass, 3 fail, EXIT=1**.
The discriminating failure is behavioural, not a compile error:

```
Expected: "REFUSED"
Received: "ACCEPTED_INDEX_ENTRY"   (missing mandatory scope)
Expected: "REFUSED"
Received: "ACCEPTED_INDEX_ENTRY"   (duplicate scope)
Expected: "REFUSED"
Received: "ACCEPTED_INDEX_ENTRY"   (unregistered scope in the entry)
```

So the pre-repair authority genuinely accepted an index entry whose required-scope
list had been narrowed below the registered mandatory set. The defect is real and
is closed by the repair below.

## GREEN — repair

Implemented in `tools/formal-verification/status/freshness-status.ts`
(commit `40095ce8e76a57fbe5480135c9ad1c054f09e43e`):

1. **Exact registration-required scope-set conservation.** Scope comparison is
   semantic set equality (`sameScopeSet`), independent of ordering. Duplicates in
   the entry, unregistered scopes, and any entry whose set differs from the
   registration-required set are refused. An index entry can no longer weaken
   `requiredScopes` policy. Requested/declared qualification scope must correspond.
2. **Execution-subject provenance.** New `SubjectProvenance`
   (`GitSnapshot.subjectProvenance`) resolves the recorded
   `qualifiedSubjectCommit` through local Git objects (`rev-parse --verify`,
   `^{commit}`, `^{tree}`). The recorded tree must equal the resolved commit's
   tree; the recorded required-input hashes must equal the input bytes at that
   immutable subject. Missing/unresolvable provenance refuses new CURRENT rather
   than being silently promoted. Legacy limitations are reported, not rewritten.
3. **Scoped composition exclusion preserved.** The C1 witness keeps its exact
   three-scope qualification with composition explicitly excluded; the exclusion is
   represented inside the qualified scope, never by dropping mandatory scope checks.

New typed failure codes (all exercised by the controls):
`ACCEPTED_RECEIPT_REQUIRED_SCOPE_SET_NOT_CONSERVED`,
`ACCEPTED_RECEIPT_REQUIRED_SCOPE_DUPLICATE`,
`ACCEPTED_RECEIPT_REQUIRED_SCOPE_NOT_DECLARED`,
`ACCEPTED_RECEIPT_REQUESTED_SCOPE_MISMATCH`,
`ACCEPTED_RECEIPT_SUBJECT_COMMIT_UNRESOLVED`,
`ACCEPTED_RECEIPT_SUBJECT_TREE_MISMATCH`,
`ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE`,
`ACCEPTED_RECEIPT_INPUT_NOT_BOUND_TO_SUBJECT`,
`ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE`,
`ACCEPTED_RECEIPT_INPUT_FINGERPRINT_MISMATCH`.

## GREEN — observed

`controls-status-observed.txt` — `bun test tools/formal-verification/status/freshness-status.test.ts`
on committed subject `4ac1e19be`: **40 pass, 0 fail, 285 expect() calls, EXIT=0**
(37 incumbent cases + the 3 new CQ-03 W1 cases CQ03-C01/C02/C03).

## C1 witness conserved

The genuine C1 witness still reports CURRENT on the committed subject:
`vtk-kernel.editor-auto-approval`, scope `EDITOR_AUTO_APPROVAL_PROOF_RECEIPT`,
receipt sha256 `b66afb3e1ee0a1d99701f0427df5bcacd8ba372c6bd15d0c60f8b8c7234d43ef`,
accepted-index entry `ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001` — unchanged bytes,
unchanged applicability (`w4/inventory-head.json`). Its provenance resolves
(`qualifiedSubjectCommit 56ed9747…` → tree `6c4c3aa5…`) and all required inputs
still agree, so no unrelated successor makes it stale.

## One bounded repair cycle

The repair was one bounded cycle; no unresolved P0 remains at the publication
boundary. No separate CQ-02-C2 ACT was opened.
