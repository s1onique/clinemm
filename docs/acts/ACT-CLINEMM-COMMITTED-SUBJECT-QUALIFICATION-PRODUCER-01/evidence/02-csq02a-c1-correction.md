# CSQ-02A-C1 — False-PASS repairs and the evidence trust boundary

ACT: `ACT-CLINEMM-COMMITTED-SUBJECT-QUALIFICATION-PRODUCER-01-CORRECTION-01`
Short ID: **CSQ-02A-C1**
Entry HEAD: `3d176991a` (CSQ-02A delivery, reviewed subject `a28005cd5`)
Production module: `apps/vscode/src/sdk/task-work-ledger/committed-subject-qualification.ts`

The CSQ-02A producer really did execute engineering checks against materialized
committed subjects. The correction preserves that implementation and repairs only
its bounded false-PASS paths and evidence-status claims. **No Elm kernel change, no
completion authority, no new sandbox infrastructure.**

## W1 — The validator no longer trusts `producerOutcome`

Reproduced first: a manifest carrying `producerOutcome="pass"` while recording
`exitCode=1`, `checkCriteria.satisfied=false`, `tests=0` and
`sourceIntegrity.conserved=false` was accepted (`valid:true`) when all correlation
identities matched, and an empty `artifacts` array also passed because the artifact
loop executed zero iterations.

Repair: the validator now separates **structural validity**
(`inspectEvidenceManifestShape`), **artifact integrity**, **correlation**, and
**PASS eligibility** (`inspectPassEligibility`), which re-derives sufficiency from
the manifest's own facts: terminal `exited`, no timeout/cancellation, `exitCode=0`,
criteria satisfied, `tests >= minimum >= 1`, no failures/errors, **executed** tests
(`tests - skipped`) meeting the minimum, conserved source integrity with zero
violations and equal pre/post digests, `producerCause=null`, and a mandatory
`structured_result` artifact. New causes: `outcome_not_supported_by_manifest`,
`required_artifact_absent`.

Witnesses `C21` (contradictory manifest) and `C22` (no artifacts) use a REAL passing
qualification and rewrite only the facts under test: both are now refused.

## W2 — Exact selection, well-formedness, executed accounting

- **Selection.** A standalone probe showed Bun treats a bare positional argument as
  a **substring filter**: `bun test test/calc.test.ts` actually ran both
  `test/calc.test.ts` and `fixtures/test/calc.test.ts` (2 tests, 1 failure), while
  `bun test ./test/calc.test.ts` ran one. The definition now emits `./`-prefixed
  argv entries, and the criteria predicate compares the **actual reported suite
  inventory** with the authorized selection, refusing
  `check_result_includes_unauthorized_test_file:<file>` and
  `check_authorized_test_file_not_reported:<file>`.
- **Skipped tests.** Bun reports `tests="1" skipped="1"` with a `<skipped />`
  element and exits 0, which the CSQ-02A count predicate accepted. The predicate now
  requires executed tests to reach the minimum
  (`check_executed_insufficient_tests`) and requires the counters to agree with the
  elements.
- **Well-formedness.** No incumbent structured XML parser exists in the tree, so the
  regex extraction was replaced by a bounded strict scanner requiring one root,
  balanced nesting, quoted unique attributes, decodable entities and nothing outside
  the root; violations parse to `null`.

Witnesses `C23` (five ill-formed documents refused, one well-formed control
accepted), `C24` (skip-only subject → `invalid_evidence`), `C25` (committed failing
copy at `fixtures/test/calc.test.ts` excluded; reported suites exactly
`["test/calc.test.ts"]`; outcome `pass`).

## W3 — Source integrity and publication

- **Unexpected workspace entries.** The verifier walked only the committed manifest,
  so an extra file was invisible. `verifyMaterializedContent` now also walks the
  actual tree and records `kind:"unexpected"` violations (witness `C26`).
- **Narrowed claim.** Endpoint comparison cannot observe a modify-then-restore. The
  record now states its exact scope: `sourceIntegrity.scope =
  "pre_post_endpoint_comparison"`, `continuousIntegrity = "NOT_ESTABLISHED"`
  (witness `C28`).
- **Publication failure.** A would-be `pass` with `evidence:null` now returns
  `invalid_evidence` / `evidence_manifest_not_published` (witness `C27`).

## W4 — Lifecycle settlement

A nonterminal observation no longer abandons the workspace: the producer cancels
through the incumbent `manager.cancel`, drains ONE bounded terminal observation
(`CSQ_SETTLEMENT_WAIT_MS = 10_000`) and disposes once terminal, reporting the
truthful `cancelled`. If settlement still does not complete, retention stays the
disposition **and the cause records it**. Witness `C29` uses the 6-second slow
fixture with a 300 ms observation budget: outcome `cancelled`,
`terminalState="cancelled"`, `workspaceDisposed=true`, no leftover workspace.

## W5 — Evidence trust boundary (the remaining prerequisite)

```text
PRODUCER_EVIDENCE_CLASSIFICATION     = NON_AUTHORITATIVE_UNBOUND
PRODUCER_CLASSIFICATION_CAUSE        = workload_shares_evidence_filesystem_authority
CONSUMER_UPGRADE_CONDITION           = CommittedSubjectEvidenceExpectation.manifestSha256
                                       (an anchor the workload could not rewrite)
VALID_WITHOUT_ANCHOR                 = consistent, NON_AUTHORITATIVE
VALID_WITH_MISMATCHED_ANCHOR         = refused (manifest_not_host_bound)
WORKLOAD_CONTAINMENT                 = NOT_ESTABLISHED
CONTINUOUS_SOURCE_INTEGRITY          = NOT_ESTABLISHED
AUTHORITATIVE_CREDIT_INTEGRATION     = PROHIBITED
```

Witness `C30` rewrites an artifact **and** the manifest digests for it (internal
consistency preserved): validation without an anchor returns
`valid:true / authority:"non_authoritative"`, and validation against the anchored
digest recorded before the rewrite is refused with `manifest_not_host_bound`.

## W6 — Frozen remaining prerequisite for authoritative qualification

Not attempted in C1, deliberately:

1. **Workload containment.** The accepted witnesses run with
   `CLINEMM_EXPERIMENTAL_SANDBOX=off` because the Seatbelt default refuses the spawn
   in that environment. Filesystem, network and evidence-store confinement are
   therefore **NOT_ESTABLISHED**; the manifest says so.
2. **Host-owned authenticity anchor.** A durable host record of the manifest digest,
   captured outside the workload-writable filesystem, must exist before a consumer
   may treat any bundle as authoritative. The validator accepts such an anchor; the
   producer has no store of its own to write it into.

These two are the exact, frozen prerequisites for CSQ-02B. Until then the correct
disposition is `PRODUCER_MECHANICS = QUALIFIED`,
`UNTRUSTED_WORKLOAD_QUALIFICATION = NOT_QUALIFIED`,
`CSQ02B = NOT_AUTHORIZED`.

## Focused regression result

All four CSQ-02A suites execute against real committed fixtures through the
incumbent `CommandJobManager`; the real ClineMM committed-subject run is among them.
`31/31` passing at the delivery commit.

`C08` (`spawn_failed`) and F10 remain unexercised and are reported as such rather
than inferred.
