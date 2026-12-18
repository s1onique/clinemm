# ACT-CLINEMM-TWLP-01-PRESENTATION-CAUSAL-CAPTURE-01 — production seams (W0)

Repository root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
Branch: `main`
ENTRY_HEAD: `6bee5b8ae5b0b0d9acf32379e823ba2690727ebb`
ENTRY_TREE: `7aed1e7bbc8b32e461baa4b04f4687b365e3a89c`
Entry porcelain: clean (no tracked dirt). Protected stash `stash@{0}` = `2419b000f533af247bce3457bbfa29118e96eb35` (`On main: SEP01-baseline-vscode`) preserved, untouched.

## 1. The real header path (host -> wire -> webview -> DOM)

| # | Boundary | File:line (entry subject) | Symbol | Authority / semantics |
|---|---|---|---|---|
| T0a | Ledger ownership + binding | `apps/vscode/src/sdk/task-work-ledger/session-host.ts:160,2298,3674` | module `registry: Map<sessionId, TaskWorkLedgerSessionBinding>`, `openTaskWorkLedgerBinding`, `disposeTaskWorkLedgerBinding` | ONE binding per sessionId; `registry.delete` on dispose. Identity domain = `sessionId` (+ `taskId` on the binding). |
| T0b | Transition authority | `apps/vscode/elm/task-work-ledger/src/{Domain,Transition,Codec,Main}.elm` | `Domain.verifiedCount/attestedCount/withdrawnCount/outstandingItems/effectivelyOutstanding`, `Transition.invalidateQualificationEvidence`, `Transition.consume_verification`, `Codec.encodeProjection` | The Elm kernel is the SOLE engineering-transition authority. Revision = `model.revision`, bumped by `advance`. |
| T0c | Projection source | `apps/vscode/src/sdk/task-work-ledger/coordinator.ts:704` | `TaskWorkLedgerCoordinator.operatorProjection()` (returns the projection committed with the step) | Pure committed view; never advances revision. |
| T0d | Header projection (host) | `apps/vscode/src/sdk/task-work-ledger/progress-projection.ts:125,265` | `deriveTwlProgress(projection)`, `unavailableTwlProgress(sessionId, taskId, reason)` | Pure, derived, ephemeral. Distinct identity domains kept separate: `revision` (ledger) vs `schemaVersion`. |
| T0e | Publication accessor | `apps/vscode/src/sdk/task-work-ledger/session-host.ts:3957` | `taskWorkLedgerProgressForSession(sessionId)` | `undefined` = NO ledger for the session (truthful absence). A throw in `projection()` => `unavailableTwlProgress(..., "ledger_projection_unreadable")`, distinct from absence. |
| T1 | Outgoing state publication | `apps/vscode/src/sdk/SdkController.ts:9389` (inside `getStateToPostToWebview()`), sent by `flushStateToWebview()` (`SdkController.ts:8800` -> `sendStateUpdate`) | `twlProgress: taskWorkLedgerProgressForSession(this.sessions.getActiveSession()?.sessionId)` | FULL snapshot rebuilt per publication; `twlProgress` present = a ledger is bound, omitted/undefined = no bound ledger. Publication identity = `stateVersion` (`sharedSeq`, `SdkController.ts:9322`) + `epoch`. A successful send is NOT a reception receipt. |
| T2/T3 | Webview reception + committed application | `apps/vscode/webview-ui/src/context/ExtensionStateContext.tsx:732,754-785,847` | `reducerApplyStateSnapshot(...)`, `incomingIsStaleSameEpochPublication`, `incomingIsStalePublication`, then `twlProgress: incomingIsStalePublication ? prevState.twlProgress : stateData.twlProgress` | A STALE publication (older `stateVersion` same epoch, or older epoch) preserves the committed projection; a FRESH publication adopts the incoming value wholesale (an omitted field therefore CLEARS — a legitimate clear, not loss). No partial-patch merge for this field. |
| T4 | Committed header representation | `apps/vscode/webview-ui/src/components/chat/task-header/TaskHeader.tsx:185,442` -> `TaskHeaderTwlProgress.tsx:385-616` | `const twlProgress = twlProgressProp ?? twlProgressFromContext`; `<TaskHeaderTwlProgress progress={twlProgress} />` | Pure function of props: NO state, NO effect, NO cache, NO subscription. `!progress` => renders NOTHING. Otherwise `percent = hasMeasurement ? settlement.percent : null`, and `percent === null ? "TWL —" : "TWL settled/total"`. Quantum is rendered INDEPENDENTLY from `quantum.roundsUsed/roundLimit` (`quantumCompact` -> `Q used/limit`). |

## 2. Frozen field semantics (as implemented, not as wished)

- `TwlProgress.authority`: `"available"` iff `Number.isFinite(projection.revision) && Number.isFinite(projection.schemaVersion)`, else `"unavailable"`.
- `settlement`: `deriveSettlement` returns `unavailable` when authority unavailable, a participating count is unreadable, `total === 0`, `settled > total`, or `anomalies.length > 0` (`accounting_defect`).
- `quantum`: read from `projection.roundsUsed/roundLimit` via `readCount` — ORTHOGONAL to the settlement; an unavailable count becomes `twlUnavailable`, never zero.
- Header text: `TWL —` is rendered when the progress value EXISTS but the settlement is not `known`. A missing `twlProgress` renders NOTHING (the component returns `null`), so a visible `TWL —` PROVES a progress value reached the webview.
- Observed incident presentation (both screenshots): `TWL —` beside a LIVE quantum (`Q 2/8` in A, `Q 5/8` in B). That is exactly "progress present, settlement unavailable, quantum readable".

## 3. Writers / clear / replacement inventory for `twlProgress`

| Writer | Path | Effect |
|---|---|---|
| Host publication | `SdkController.getStateToPostToWebview()` (`SdkController.ts:9389`) | Only producer. Rebuilt per publication from the live binding. |
| Webview adoption | `ExtensionStateContext.tsx:847` | Fresh publication adopts `stateData.twlProgress` wholesale (undefined => cleared). |
| Webview stale fence | `ExtensionStateContext.tsx:781-785,847` | Stale same-epoch or older-epoch publication preserves the committed value. |
| Task switch / teardown | `disposeTaskWorkLedgerBinding` (`session-host.ts:3674` -> `registry.delete`) | The accessor then returns `undefined` => the field is absent => header renders nothing (truthful absence). |

The header does NOT depend on the transcript, derived messages, bounded caches, view mount or unrelated updates other than the ordinary state publication.

## 4. Incident anchor provenance (local artifacts)

| Artifact | Path | SHA-256 | Notes |
|---|---|---|---|
| Incident A archive | `/Volumes/UserData/Users/chistyakov/Downloads/clinemm-incident-manual-incident-mxrj3u2x-2-v34hwi.zip` | `3964a4456c180346bb722dd2290cfc6b7889c6c0932d93a284b86e9a881c7fdf` | 32 members, captured `2026-12-17T12:21:43.988Z`. build-identity `provenanceVerification: VERIFIED`, `sourceQualification: SOURCE_QUALIFIED`, `LIVE_RUNTIME_QUALIFICATION: NOT_CLAIMED`, `sourceHead: 0b8e1670b95ab1e25cf70c67865271253244c0a7`, ext `4.1.26-0b8e1670b`. |
| Incident B archive | `/Volumes/UserData/Users/chistyakov/Downloads/clinemm-incident-manual-incident-mxrnwyik-1-gilrn4.zip` | `5b6c2c458491c6b228dd76d496b25f5a90ad8b49e1e2d04960268c20f3a325fc` | 32 members, captured `2026-12-17T14:36:16.764Z`. `sourceHead: b5aaed65878527a45645ffc21e5b3a4a1fa21f0a` (IS an ancestor of ENTRY_HEAD), ext `4.1.26-b5aaed658`. |
| Screenshot A | `/Volumes/UserData/Users/chistyakov/Desktop/Screenshot 2026-12-17 at 15.21.27.png` | read directly | Header shows `TWL —` with `Q 2/8`. |
| Screenshot B | `/Volumes/UserData/Users/chistyakov/Desktop/Screenshot 2026-12-17 at 17.36.12.png` | read directly | Header shows `TWL —` with `Q 5/8`. |

Corroboration limits (honest):

- A's `sourceHead` `0b8e1670b...` is NOT present in this repository's object database (`git cat-file -t` refused). B's is an ancestor. Recon proceeded on current main (permitted by the ACT).
- Neither archive contains any TWL HEADER/PRESENTATION record. `evidence-twl-allocation.jsonl` holds the terminal telemetry + allocation accounting only; `evidence-task-header-selector-input.jsonl` carries phase selection, no TWL fields; the archives contain NO `qualificationApplicability` / `not_applicable` records. The historical incidents are therefore HYPOTHESIS_ONLY with respect to the reproduced mechanism: the archives cannot confirm the per-item applicability state at the time of the screenshot.


## 5. The reproduced defect (the first divergent boundary)

`progress-projection.ts` rule 6 (entry subject) asserted a PARTITION:

```
settled + withdrawn + outstanding === total
```

The kernel's own semantics do not provide a partition:

- `Domain.verifiedCount/attestedCount/withdrawnCount` count committed STATE only.
- `Domain.outstandingItems` filters `effectivelyOutstanding item = isOutstanding item || not (applicabilityApplies item)`.
- `Transition.invalidate_qualification_evidence` (item-scoped form, `Transition.elm:269`, host-reachable via `coordinator.invalidateItemQualificationEvidence` from `reconcileCurrentEvidenceApplicability`, `coordinator.ts:1460`) keeps the settled STATE and sets `qualificationApplicability = NotApplicable`.

So a settled obligation whose current applicability was withdrawn is counted in BOTH settled and outstanding. Rule 6 reported that legitimate kernel state as `obligation_counts_do_not_conserve`, which made `deriveSettlement` refuse to measure (`accounting_defect`), which made the header render `TWL —` while `quantum` stayed readable (exactly the incident presentation). `Transition.consume_verification` restores `Applicable` on a fresh `VerdictVerified` — re-qualification — consistent with incident A's recovery without a restart.

Classification oracle (5.4): T0 (kernel) valid -> T1 (publication) structurally valid and present (the header renders a VALUE, not nothing) -> T2/T3 valid (a value with correct task binding reached committed webview state) -> T4 commits `TWL —`. The first failed boundary is therefore T0->T1: the HOST PROJECTION (`deriveTwlProgress` conservation rule), not transport, not merge, not selector/presentation.

## 6. Safely observable vs LIVE_UNOBSERVABLE

- Safely observable in production seams: T0d/T0e (`deriveTwlProgress`, `taskWorkLedgerProgressForSession`), T1 (`getStateToPostToWebview` output), T3 (the committed context value in the webview reducer), T4 (rendered DOM/text).
- LIVE_UNOBSERVABLE without new instrumentation or operator live capture: the exact per-item `qualificationApplicability` at the instant of a historical screenshot, the exact committed `stateVersion` at that instant, and the actual webview reception/mount timing. No telemetry was added: W1 established causality, so W2 (conditional capture) was not justified.

## 7. Incumbent diagnostics / recorder inventory

- Incident exporter: `apps/vscode/src/sdk/automatic-incident-export.ts` + `incident-evidence-inventory.ts` (member map at `incident-evidence-inventory.ts:1825-1830`), driven by `automatic-incident-export-runtime.ts` / `automatic-incident-capture.ts`. Existing archive members include `evidence-twl-allocation.jsonl` (`TWL_ALLOCATION_TEVIDENCE_SOURCE_ID`, `incident-evidence-inventory.ts:419,424`), `evidence-task-header-selector-input.jsonl` (`task-header-selector-input-capture.ts`, `SdkController.ts:9708`), `evidence-hep-twl-allocation-shadow-availability.jsonl`, `evidence-dogfood-feature-configuration.jsonl`.
- There is NO incumbent TWL-header presentation record (T0-T4). The selector-input record is phase selection only and is IDENTITY_UNBOUND (all rows in both incident archives have `publicationShadowBinding = UNBOUND`, which must NOT be read as proof that the TWL binding is absent).
- State-publication identity: `stateVersion` from `sharedSeq` (`SdkController.ts:9322`), `epoch`, and the publication-identity carrier read by `published-task-state.ts` / `capturePublishedTaskState` (`SdkController.ts:8877`).
- Dogfood feature profile seam: `apps/vscode/src/sdk/dogfood-feature-profile.ts` (`DOGFOOD_FEATURE_REGISTRY`) + `dogfood-feature-activation.ts` (`applyDogfoodFeatureActivationProfile`, called from `src/extension.ts`); recurrence guard `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts`. No new capability was delivered by this ACT, so no registry entry was added.

## 8. Real-seam reproduction strategy actually used

`apps/vscode/src/sdk/task-work-ledger/progress-projection.applicability-withdrawal.twlp01.test.ts` — `openTaskWorkLedgerBinding` (real compiled Elm kernel, real `SidecarTWLSnapshotStore`, real `defaultVerificationDeps(workspace)`) -> `proposeBreakdown(child)` -> `selectItem(child)` -> `verifyItem(child)` -> positive control -> `invalidateItemQualificationEvidence(child, "local_subject_advanced")` (the exact host transition) -> `taskWorkLedgerProgressForSession(sessionId)` (the exact producer the state publication calls). No production path is re-implemented and nothing is stubbed except the temporary filesystem roots and the ledger store location.

