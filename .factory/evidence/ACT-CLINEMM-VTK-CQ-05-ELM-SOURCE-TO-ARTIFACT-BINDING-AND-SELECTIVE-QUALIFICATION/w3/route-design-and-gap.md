# W3 — Selective route: design and measured gap (NOT IMPLEMENTED in this ACT)

Terminal state of W3 in this ACT: **not implemented**. No source change was
committed. This document records the exact seam, the bounded design, and why it
was not landed, so a successor can complete it without re-discovery.

## Measured status-authority gap for `vtk10.elm-obligation-eligibility`

`evaluateOwn` in `tools/formal-verification/status/freshness-status.ts` yields,
for the VTK-10 subject on ENTRY_HEAD:

- baseline valid; selection `HISTORICAL_REGISTERED_BINDING`;
- `sourceFreshness.status = INCOMPLETE`, `completeness = LEGACY_PARTIAL`;
- single reason `ARTIFACT_INPUT_UNOBSERVABLE` for
  `apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`;
- applicability **UNKNOWN**.

Root cause: `ManifestBinding.uncommittedArtifacts` puts the gitignored compiled
bundle into `inputs.unobservable`, and `deriveCompleteness` /
`deriveSourceFreshness` deliberately keep that class out of CURRENT. This is the
LEGACY handling the ACT forbids relaxing.

Additionally `selectAcceptedReceipt` refuses any accepted-receipt-index entry for
a binding that is not `gate-canonical-receipt-json`
(`ACCEPTED_RECEIPT_SUBJECT_NOT_BINDABLE`), so no successor acceptance can be
selected for the manifest-bound VTK-10 subject.

`selective-requalify.ts:unsupportedClassReason` reports
`UNSUPPORTED_ACT_LOCAL_COMPILED_ARTIFACT` for the subject, and
`supportedRouteRoster` admits only `GATE_KERNEL` subjects with a complete
gate-kernel required-input closure.

## Bounded design prepared (not landed)

A new typed binding kind `canonical-compiled-artifact` for the SAME subject with a
DISTINCT narrower scope name, preserving the historical V3 scope and the legacy
`COMPILED_CONSUMER_ARTIFACT` handling for arbitrary uncommitted artifacts:

- a committed ACT-owned descriptor recording: qualified subject commit/tree,
  complete build-input fingerprint (`buildInputDigest`), compiler identity,
  exact artifact digest + byte size, reproducibility witness (two independent
  builds, raw byte equality), consumer-correspondence witness, and the complete
  committed load-bearing closure (build + proof + consumer) as whole-file pins;
- status evaluation that compares every recorded input identity against the
  evaluated committed snapshot (changed build/proof/consumer input → STALE;
  unavailable provenance/tool identity/binding evidence → UNKNOWN) and REUSES
  only for the exact accepted canonical scope; the local vendor file is NOT
  required for the Git-only canonical scope and no local/installed/executing
  artifact claim is granted;
- a repository-owned route entry in `supportedRouteRoster` with fixed
  entrypoint/argv, `unsupportedClassReason` extended for the new binding, and
  `validateCandidate`/`publishCandidate` adapted to the descriptor receipt.

Why not landed: the extension touches `registrations.ts`, `freshness-status.ts`
(2635 lines) and `selective-requalify.ts` (1663 lines), changes the VTK-10
subject's applicability surface, and requires an accompanied campaign runner plus
the E01–E12 controls and the genuine committed before/after/reuse witness. That
work did not fit inside this ACT's remaining execution budget, and landing it
half-wired would have produced exactly the false-CURRENT risk the ACT forbids.

## Exact reopen condition (successor)

1. implement the typed `canonical-compiled-artifact` binding + status evaluation
   + route + candidate validation and publish the ACT-owned descriptor/index;
2. run the genuine selective route at the subject's actual UNKNOWN state with the
   W1 two-build witness and the W2 campaign, then commit and observe the
   resulting committed CURRENT for the exact canonical scope, and repeat for
   REUSE with zero build/proof invocations;
3. re-run the incumbent status/selective/CI regressions plus the E01–E12
   controls.
