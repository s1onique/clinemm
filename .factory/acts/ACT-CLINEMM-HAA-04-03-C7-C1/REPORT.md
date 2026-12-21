# ACT-CLINEMM-HAA-04-03-C7-C1 — EXACT SUBMISSION SCOPE AND QUALIFICATION CLOSURE

Act: `ACT-CLINEMM-HAA-04-03-C7-C1-EXACT-SUBMISSION-SCOPE-AND-QUALIFICATION-CLOSURE-01`
Epic: HAA-04 — Context economics

## Terminal disposition (this ACT run)

Bounded progress with mandatory evidence incomplete (native OPD gate not
concluded — see §Limitations). `HAA04_03_OVERALL=D2` is UNCHANGED (remaining E3
authoritative scope/prefix/supersession).

## Entry identity and custody

- origin `git@github.com:s1onique/clinemm.git`, branch `main`
- ENTRY_HEAD `22cc86ef2737996b7677b0bcfe25db0df7a44b14`
- ENTRY_TREE `21e85f2280095e071d1dc20d4c1393e69de627d4`
- tracked + staged state CLEAN at entry; no MERGE_HEAD/REBASE_HEAD/CHERRY_PICK_HEAD
- protected stashes preserved: `stash@{0}: daf01-wip`, `stash@{1}: WIP on main: b2bf0c6c1 …`
- C7 predecessor commit `173bdc0d8f7521da5c7e06132521cddc29dbeb82` is an ancestor
  (5 commits behind ENTRY_HEAD); `.factory/acts/ACT-CLINEMM-HAA-04-03-C7/` is
  preserved byte-for-byte and NOT written to by this ACT.

## W0 — entry evidence

Active OPD manifest at entry:
`tools/formal-verification/verification/opd01c5c3.correspondence.manifest.json`
(`OPD_TARGET.targetId = opd01-canonical-adversarial-gate`). The review's stated
mismatch (`production:agent-runtime` expected `a489785e69b22515…`, actual
`c503bbd95643a384…`) had already been repaired by predecessor commit `886cfd2ba`
(OPD C5-C3 successor manifest). Re-executed at entry:

```
validateOpdSourceManifest(opd01c5c3.correspondence.manifest.json) ->
{ ok: true, checked: 40, mismatched: [], missing: [], extra: [],
  duplicateKeys: [], malformedHashes: [], missingFiles: [] }
```

Honest note: the review-era mismatch is NOT the entry state; the successor
manifest already carries `production:agent-runtime = c503bbd95643a384…`.

## New P0 witness — REVIEW_EXECUTED / SYNTHETIC_REAL consumer ingress

New witness: `apps/vscode/src/sdk/__tests__/haa0403c7c1-exact-submission-scope.witness.test.ts`.
Drives the ACTUAL TDP consumer ingress (`observeDispatchFromProviderSubmission`),
the ACTUAL HAA retention module (`observePreparationAttribution` /
`observeSubmittedRequestLineage`) and the EXISTING injectable binding resolver.
No provider invocation, no network, no credential.

- pending HAA preparation: session `s`, task `task-A`, preparation `p`, E2 5→5
- binding resolver at submission: session `s`, task `task-B`, observationEpoch 1,
  committedLedgerRevision 1
- submission observation: run `r`, iteration 1, preparation `p`, attempt `att`
- certified TDP key: `{sessionId:"s", taskId:"task-B", observationEpoch:1, runId:"r",
  iteration:1, preparationRequestId:"p"}` (asserted in the witness)
- BEFORE repair: the retained task-A row mutated to `submitted:true`,
  `predecessor:"none"`, `classification:"first-observation"` — the P0.

RED (entry source, `c7c1-red-entry.log`): **2 failed | 2 passed**
(C7C1-RED and C7C1-MISMATCH fail on `expect(rowA?.submitted).toBe(false)`).

## W1 — minimal repair, ablation and conservation

Production delta (2 files, 31 lines added, 0 removed — additive only):

1. `sdk/packages/core/src/observability/context-economics-preparation-capture.ts`
   — `SubmittedRequestLineageObservation` gains `taskId?: string`;
   `observeSubmittedRequestLineage` now requires BOTH sides to positively
   establish the task identity AND requires equality. Absent/empty task on
   either side, or a known different task, returns `false` BEFORE any attempt
   conservation or record mutation (a true no-op).
2. `apps/vscode/src/sdk/task-work-ledger/dispatch-attribution-runtime.ts`
   — `notifySubmittedLineage` forwards `taskId: key.taskId` VERBATIM from the
   certified `LogicalInvocationKey`.

No second registry, no new public wire field, no change to TDP certification and
no change to the C7 physical-admission decision (agent-runtime.ts untouched).

GREEN (committed subject, `c7c1-green-subject.log`): **4 passed (4)**.

Controlled production ablations (only the repair, nothing else):

- `c7c1-ablation-A-adapter-forwarding-removed.log` — adapter task forwarding
  removed: C7C1-POSITIVE fails (1 failed | 3 passed) because the binder's task
  guard fails closed. Forwarding is load-bearing.
- `c7c1-ablation-B-task-guard-removed.log` — binder task-equality guard removed
  (forwarding retained): the review RED RETURNS exactly (2 failed | 2 passed:
  C7C1-RED + C7C1-MISMATCH). The guard is load-bearing.

Exact bytes restored and hash-verified after both ablations:
`context-economics-preparation-capture.ts` `295bd768…5bf8`,
`dispatch-attribution-runtime.ts` `f6f7ec90…14ac` → GREEN again.

## W2 — formal proof and executable correspondence

Model: `tools/formal-verification/verification/haa0403c7c1.exact-submission-scope.dfy`
(INCLUDES the verified C7 model, and through it C6-C1 and the HAA-04-03 E3
kernel; reuses `BindingFacts`, `BindsNewSubmission`, `StepSubmission`,
`LineageScratch`, `RepresentationFact`, `AdmitPhysical` UNCHANGED).
Dafny 4.11.0: `dafny verify --verify-included-files` → **158 verified, 0 errors**
(`c7c1-dafny-include-set-verify.log`). No assume / axiom / verify-false / extern
/ expect. The abstract `scopeConflicts` boolean is REPLACED by explicit
`TaskFact` (TaskAbsent | TaskEstablished(id)) and `EpochFact` (EpochAbsent |
EpochObserved(n)) facts; `ComposedScopeConflicts(f) = !TaskEligible(f) || f.factConflict`
composes the DERIVED task-scope fact with the incumbent model/provider conflict.

Harness: `haa0403c7c1.harness.dfy` (translated `dafny translate js --include-runtime`,
run under bun) → 28 canonical rows (`haa0403c7c1-model-oracle-rows.txt`).
Correspondence suite:
`apps/vscode/src/sdk/__tests__/haa0403c7c1-exact-submission-scope-oracle-correspondence.test.ts`
→ **29 passed (29)** (28 unique rows + ORACLE_ROSTER), every row decided by the
REAL core binder. A direct-core oracle does NOT prove adapter forwarding: the
real TDP ingress consumer is witnessed separately (above). Finite correspondence
is NOT universal JS equivalence.

Mutants: `haa0403c7c1.mutants.ts` → **5/5 rejected**
(`haa0403c7c1-mutants-receipt.json` + per-mutant `.txt`), pristine baseline
verified before/after (status 0, errors 0).

## W3 — predecessor conservation

- C7 translated-oracle correspondence PASS on the repaired subject:
  `ORACLE_ROWS=94`, `VITEST_TOTAL=95`, `PASSED=95`, `FAILED=0`, `SKIPPED=0`
  (`haa0403c7-correspondence-receipt.txt`; receipts written under THIS ACT's
  evidence root, the C7 root is untouched).
- C7 semantic mutants: **12/12 rejected** (`haa0403c7-mutants-receipt.json`).
- Dafny include sets (`c7c1-dafny-include-set-verify.log`):
  C7 **130/0**, C6-C1 **100/0**, C5 **100/0**, HAA-04-03 E1–E5 kernel **49/0**,
  C7-C1 **158/0**.
  Honest discrepancy: the C7 `REPORT.md` (and this ACT brief) state 138; the C7
  committed receipt `haar0403c7-dafny-verify.log` itself records **130** and
  re-execution reproduces 130.
- Affected suites (`c7c1-affected-tests.log`): **11 files, 53 tests passed**
  (C5 adversarial witness, C6 witness, C7 witness, C7-C1 witness, TDP C4/C5/C6/C8/C9).
- `build:sdk` rebuilt so the `@cline/core` dist declarations carry the new
  optional `taskId` field (`c7c1-build-sdk.log`); extension typecheck passes
  (`tsc --noEmit` exit 0); repository-hygiene PASS.

## Limitations (why this run is not the D1 disposition)

- The native OPD scoped target `opd01-canonical-adversarial-gate` was launched
  but NOT concluded within this run's budget; see `opd-native-gate.log` in this
  root for the exact terminal state of that invocation. No D1 claim is made.
- Observation-epoch comparability is NOT claimed: the preparation-side epoch is
  unavailable in the production contract (`PreparationObservationContext` has no
  epoch field) and no epoch field was invented; the model proves that an absent
  epoch never asserts agreement.
- Broader same-task supersession/history and the full E3 authoritative
  scope/prefix/supersession are OUT OF SCOPE (deferred).
- No live provider call, no VSIX packaging/install, no push.

## Source identity

- SUBJECT_HEAD `4e32a0a2543f70d2f69e80e844a97ef20d597478`
- SUBJECT_TREE `5a39f508ea87164c313d82da8ab56e58fe09b8a5`
- FINAL_HEAD / FINAL_TREE — the evidence commit (see FINAL-IDENTITY.txt)
