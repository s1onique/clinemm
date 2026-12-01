# ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01 — W3 / W5 / W6: AICE vs CIFR and the Evidence Coverage Matrix

**ENTRY_HEAD:** `2128a66ac45cacf49a2ccdae7a008dbdb748511f`
**Executable witness:** `apps/vscode/src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts` (12 tests, all passing)
**Actual export specimens:** `docs/acts/ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01/evidence/export-specimens.json` and `.../evidence/specimens/`

**Evidence class of the specimens:** `SYNTHETIC_REAL`. The stimuli are synthetic (records
injected directly into the production capture APIs); the capture, selection, serialization
and persistence boundaries under test are the REAL production ones.

---

# PART 1 — W3: AICE versus CIFR at source level

## 1.1 The two mechanisms side by side

| Aspect | **AICE** (Automatic Incident Capture and Export) | **CIFR** (Completion Incident Bundle) |
|---|---|---|
| Operator entry points | `cline.reportTaskProblem` (Command Palette) and the task-header **bug button** (webview RPC `UiServiceClient.reportTaskProblem`) | `cline.debug.dumpCompletionIncidentBundle` (Command Palette only) |
| Runtime | `apps/vscode/src/sdk/automatic-incident-export-runtime.ts` | `apps/vscode/src/sdk/completion-incident-bundle-runtime.ts` |
| Serializer | `apps/vscode/src/sdk/automatic-incident-export.ts` | inline in `completion-incident-bundle-runtime.ts` |
| Source join | `apps/vscode/src/sdk/automatic-incident-export-sources.ts` | inline (reads 5 recorder read APIs directly) |
| Persistence | `apps/vscode/src/sdk/automatic-incident-persistence.ts` | none (a directory write) |
| Output format | **ZIP** | **directory** of JSONL + JSON |
| Output destination | operator-chosen path (native Save dialog) | `<globalStorageUri>/completion-incident-<timestamp>/` |
| Schema version | `AUTOMATIC_INCIDENT_EXPORT_SCHEMA_VERSION` (observed: **1**) | `COMPLETION_INCIDENT_SCHEMA_VERSION` (observed: **1**) |
| What initiates capture | the **automatic** capture seam (`captureAutomaticIncident`) | nothing — the dump re-reads existing recorders |
| Does the export itself capture? | **NO** | **NO** |
| Does a manual invocation create an incident? | **NO** — it exports an existing one or reports `no_incident` | n/a — it never creates anything |
| Subject selection | `getAutomaticIncidentForTask(activeTaskId)` where `activeTaskId = controller.task?.taskId` | **NONE** — every retained capsule is included |
| Frozen vs live records | **frozen**: the persisted `incident.json` snapshot is the export source (with a monotonic-revision guard so an older persisted revision never replaces a newer in-memory snapshot) | **live**: the recorders are read at dump time |
| Epoch association | the incident's own `epoch`; a task-scoped lookup resolves to the **latest** epoch | per-record `epoch` |
| Late-arriving records | the incident's observation list is appended to and the incident is re-persisted on every mutation (durability hook), so a late reconciliation join **can** extend a historical incident | the dump reads whatever is in the ring **now** |
| Network transmission | **NONE** (asserted by the existing AICE01 G16 test) | **NONE** |

## 1.2 What AICE exports that CIFR does not

Observed from the actual specimens:

| AICE-only member | Content | Why it is not in CIFR |
|---|---|---|
| `coverage.json` | per-blocking-job coverage verdicts (`reconciliationRegistration`, `reconciliationTerminalOutcome`, `controllerPublication`, `c10Reevaluation`) — each `NOT_OBSERVED` when unobserved | CIFR has no per-job coverage contract |
| `build-identity.json` | the exact build identity + provenance verification (`VERIFIED` / `MISMATCH` / `UNOBSERVED`) | CIFR's manifest carries only `extensionVersion` + `sourceCommit` |
| `containment-provenance.json` | the protected containment store joined on the incident's **exact** blocking job ids | CIFR does not read the containment store |
| `reconciliation-timeline.jsonl` | the detailed reconciliation timeline (original PGID, per-attempt verdicts, exhaustion reason) — only in `detailed` mode | CIFR has no reconciliation source |
| `manifest.json` (AICE flavour) | per-file SHA-256 + byte counts + an explicit `privacy.excluded` list + a `manifestIntegrity` self-exclusion contract | CIFR's manifest is a *recorder* manifest, not an *integrity* manifest |
| `summary.json` (AICE flavour) | `observed` / `notEstablished` lists and an explicit `evidence.classification` | CIFR's `summary.json` is a bundle-wide OVERVIEW that never asserts one incident's outcome |
| `README.txt` | the human-readable privacy statement | CIFR has none |
| `incidentId` scoping | every member is scoped to **one** incident | CIFR members span **all** capsules |

## 1.3 What CIFR exports that AICE does not

| CIFR-only member | Content | Why it is not in AICE |
|---|---|---|
| `barrier-timeline.jsonl` | the **full** completion/barrier causal timeline from the flight recorder | AICE's `completion-timeline.jsonl` carries only the incident's own observations |
| `completion-authority.jsonl` | the `completion_authority` stage as its own file | AICE folds it into the incident timeline |
| `header-selection.jsonl` | the **task-header selector input** records — the only PRESENTATION-layer evidence in the whole surface | AICE has no presentation member |
| `continuation-events.jsonl` | the continuation-cardinality-authority + BCB-observation-unavailable records | AICE carries only a `continuation-summary.json` |
| `incident-summaries.json` | **one independent summary per retained incident** (so an unrelated task's completion can never satisfy another incident's terminality) | AICE is single-incident |
| `turn-state-writers.jsonl` | the state-writer provenance as a full timeline | AICE carries a `phase-writers.jsonl` — this domain IS in both |
| `summary.json` (CIFR flavour) | a bundle-wide overview of **all** capsules | AICE's is single-incident |
| `manifest.json` (CIFR flavour) | per-source `status: available \| unavailable` + `recordCount` + counted evictions + checkpoint-truncation counts + `evidenceLoss` | AICE's `manifest.json` is an integrity manifest; it has **no** per-source availability contract |

## 1.4 The semantic comparison of the actual specimens

From `evidence/export-specimens.json` (subject: task `task-tel01-recon`, epoch 7):

| Property | AICE | CIFR |
|---|---|---|
| Bytes | **4963** | **320** (sum of the 8 member files) |
| SHA-256 | `64b5298ad2b194a8d2d9c1cc48292b088067b568fff1660af771c859a43994eb` | per-member hashes recorded in `verification.cifrMemberHashes` |
| Members | 10 | 8 |
| Schema version | 1 | 1 |
| Subject scoping | exactly one `incidentId`, consistent across `manifest.json` and `summary.json` (`incidentIdMatchesSubject: true`) | **no task filter**: `subjectRecordCount: 2`, `foreignTaskRecordCount: 1`, `incidentSummaryCount: 2` |
| Causal timeline records | `completion-timeline.jsonl`: **1** | `barrier-timeline.jsonl`: **3** |
| State writers | `phase-writers.jsonl`: **1** | `turn-state-writers.jsonl`: **1** |
| Continuation events | `reconciliation-timeline.jsonl`: **0**; `continuation-summary.json`: a single summary object | `continuation-events.jsonl`: **0** (`status: "unavailable"`) |
| Presentation | **absent** | `header-selection.jsonl`: **1** |
| Completion authority | folded into the timeline | `completion-authority.jsonl`: **2** |
| Evidence classification | `CAPTURE_INSUFFICIENT` (honest: 3 observed / 3 not established) | `droppedRecords.evidenceLoss: false`; per-source availability reported |
| Privacy exclusions | an explicit 10-item `privacy.excluded` list | none (but the module documents that it never carries prompt text, credentials, command output, tool arguments or raw provider payloads) |
| Integrity | every member's SHA-256 verified against the actual bytes | none |

### 1.5 The omissions that matter

| # | Omission | Severity |
|---|---|---|
| **O-1** | **The AICE ZIP contains no PRESENTATION evidence.** The operator reporting a wrong `Your turn` / `Paused` label from the bug button gets no selector-input record. | **P1** |
| **O-2** | **The AICE ZIP loses causal-timeline records**: 1 record where the bundle carried 3 for the same subject. | **P1** |
| **O-3** | **The CIFR bundle has no task filter**: foreign-task evidence is present in the same artifact, separated only by `incident-summaries.json`. | **P1** |
| **O-4** | **Neither export contains the provider, continuation-delivery, continuation-upstream, background-owner, background-liveness, host-ownership, hotloop, cancel-liveness, lifecycle-clear or performance evidence.** | **P1** |
| **O-5** | The AICE ZIP has **no per-source availability contract** (it has an integrity manifest instead), so an empty domain inside the ZIP is not self-describing the way the CIFR manifest is. | **P2** |
| **O-6** | The CIFR bundle has **no build-identity or privacy-exclusion contract**. | **P2** |
| **O-7** | Neither export carries the counter-only collectors (elm-authority, continuation-delivery, continuation-upstream, hotloop, cancel-liveness, lifecycle-clear, myc-prime). | **P1** |

---

# PART 2 — W5: The evidence coverage matrix

**The question:** *If an erroneous `Your turn` or `Paused` occurs today, what can we
actually establish from the resulting incident bundle?*

## 2.1 The thirteen required domains

| Domain | Actual source producer | Collector | Activation | Captured fields | Correlation authority | AICE | CIFR | Individual dump | Executable witness | Missing evidence | Availability |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Provider** | the model-request boundary | `model-behavior-trace`; `provider-request-capture` | dogfood (MBT) / dogfood (provider) | model-agnostic behavior record; provider request/response capture | **NONE** — no task/epoch identity established at ENTRY_HEAD | NO | NO | MBT: yes; provider: **no dump command** | not exercised (no provider credential) | Did inference start / terminate / abort / fail **for this task** | `LIVE_UNOBSERVABLE` from a bundle |
| **SDK execution** | `sdk-session-event-coordinator` | `automatic-incident-capture`; `completion-incident-flight-recorder` | always armed (incident); dogfood (recorder) | run/execution state, stage, outcome | `sessionId` + `taskId` + `epoch` + `barrierId` | **YES** | **YES** | yes | **W4.1** | — | `AVAILABLE` |
| **Task lifecycle** | the task lifecycle-clear boundary | `lifecycle-clear-recorder` | dogfood | `enabled` / `total` / `lastClearReason` / `lastUnrecognizedReason` | **NONE** — counters only | NO | NO | yes (`cline.debug.dumpLifecycleClear`) | not exercised | *which* task was cleared, and the clear **timeline** (only the last reason is kept) | `IDENTITY_UNBOUND` |
| **Background execution** | the background-command owner/liveness boundaries | `background-owner-correlation`; `background-job-liveness-authority` | dogfood | owner correlation verdicts; liveness verdicts + provenance | `jobId` + `taskId` | NO | NO | yes | not exercised | Which jobs were live / terminal / held / consumed, **for the incident's blocking set** | `AVAILABLE` (individual) / absent from a bundle |
| **Completion barrier** | the BCB decision boundary | `bcb-observation-unavailable-capture`; `completion-incident-flight-recorder` | dogfood | BCB decision predicates; the `completion_authority` / `completion_held` stages | `taskId` + `epoch` + `sessionId` | **YES** (timeline) | **YES** | yes | **W4.1** | — | `AVAILABLE` |
| **Continuation authority** | the continuation-cardinality authority boundary | `continuation-cardinality-authority` | dogfood | per-stage cardinality records + stage counters | `taskId` + `epoch` + `sessionId` (+ `runId` / `ownerId` / `submitId` / `completionId` when supplied) | NO | **YES** | yes | exercised (empty) | — | `AVAILABLE` (CIFR) |
| **Continuation delivery** | the live continuation-delivery callback | `completion-continuation-delivery` | dogfood | `callbackEntered` / `delivered` / `rejected` / `sessionGone` / `noHeldJobIds` / `sendThrew` / `lastOutcome` / `pendingPromptEnqueuedObserved` | **sessionId only** (`lastRequestedSessionMatched`) | NO | NO | yes | not exercised | Attribution of a delivery failure **to the incident** | `IDENTITY_UNBOUND` |
| **State authority** | the legacy TurnStateTracker mutation boundary | `turn-state-writer-provenance` | env > workspace > profile | `writerId` + `previous` / `requested` / `committed` phase + seq | `writerId` + `phase` | **YES** (`phase-writers.jsonl`) | **YES** (`turn-state-writers.jsonl`) | yes | **W4.1** | — | `AVAILABLE` |
| **State commitment** | the same boundary (the `committed` phase) | `turn-state-writer-provenance` | as above | the committed phase + seq | `writerId` | **YES** | **YES** | yes | **W4.1** | — | `AVAILABLE` |
| **Publication** | the webview publication boundary | `task-header-selector-input-capture` (the shadow binding) | env > dogfood | `stateVersion` / `publicationShadowBinding` / `canonicalShadowPhase` / `localShadowTurnSeq` | `PUBLICATION_SHADOW_BINDING` + `LOCAL_SHADOW_TURNSEQ` | NO | **YES** | yes | **W4.1** | Publication is observable **only** via the selector-input capture; there is no general publication-revision recorder | `AVAILABLE` (CIFR only) |
| **Presentation** | the task-header selector input | `task-header-selector-input-capture` | env > dogfood | `currentLegacyPhase` / `seq` / `selectedPhase` / `selectedSource` | `PUBLICATION_SHADOW_BINDING` + `LOCAL_SHADOW_TURNSEQ` | NO | **YES** | yes | **W4.1** | — | `AVAILABLE` (CIFR only) |
| **Host ownership** | the state-post boundary | `host-ownership-diagnostic` | **workspace toggle only (OFF in dogfood)** | ownership observation identities | **NONE** established | NO | NO | yes | not exercised | Whether the responsible runtime/host changed | `DISABLED` in dogfood; absent from both exports |
| **Performance** | the latency sink | `roundc-latency-trace`; `extension-host-hotloop-diagnostic` | dogfood | latency events + a truncation block; hotloop counters | **NONE** — session-level | NO | NO | yes | not exercised | Whether latency / hotloop / resource pressure explains the observation | `AVAILABLE` (individual) / absent from a bundle |

## 2.2 The domains that a single incident bundle cannot answer

Nine of the thirteen domains are **absent from the AICE ZIP**, and six are absent from the
CIFR bundle as well:

| Domain | AICE | CIFR | Requires an individual command |
|---|---|---|---|
| Provider | absent | absent | `cline.debug.dumpModelBehaviorTrace` (no provider-capture dump exists) |
| Task lifecycle | absent | absent | `cline.debug.dumpLifecycleClear` |
| Background execution | absent | absent | `cline.debug.dumpBackgroundJobLivenessAuthority`, `cline.debug.dumpBackgroundOwnerCorrelation` |
| Continuation delivery | absent | absent | `cline.debug.dumpCompletionContinuationDelivery` |
| Continuation upstream | absent | absent | `cline.debug.dumpCompletionContinuationUpstream` |
| Host ownership | absent | absent | `cline.debug.dumpHostOwnershipDiagnostic` (also OFF in dogfood) |
| Performance | absent | absent | `cline.debug.dumpRoundcLatencyTrace`, `cline.debug.dumpExtensionHostHotloopDiagnostic` |
| Publication | absent | **present** | - |
| Presentation | absent | **present** | - |

**Answer to the W5 question:** from a single AICE incident bundle the operator can
establish the **SDK execution**, **completion barrier**, **state authority** and **state
commitment** domains. They can establish **nothing** about the provider, the task
lifecycle, background execution, continuation delivery, host ownership or performance.
The **publication** and **presentation** domains — precisely the domains that decide what
label the user actually sees (`Your turn` vs `Paused`) — are available **only** from the
CIFR bundle, never from the artifact the bug button produces.

## 2.3 Safe observability constraints

| Constraint | Reason |
|---|---|
| No diagnostic side effect inside a React functional updater | The updater must stay pure; a side effect there would double-invoke under StrictMode and would corrupt the causal chain by construction. |
| Request-time evidence must not be substituted for updater-time evidence | The two are different points on the chain; conflating them manufactures a causal link that does not exist. |
| Causal identity must not be inferred from chronological proximity | The CIFR `incident-summaries.json` contract exists precisely to prevent one task's completion from satisfying another incident's terminality. |
| Counter-only collectors must not be presented as per-task attribution | `sessionId`/`taskId`/`epoch` appear in the continuation-upstream counters only as **mismatch counts**. |
| An empty dump must not be reported as a successful capture | 12 of 23 collectors write a bare file with no availability annotation (see the activation matrix §5). |
| An unobserved value must be `NOT_OBSERVED` / `UNOBSERVED`, never inferred | The AICE `coverage.json` contract enforces this per blocking job. |

---

# PART 3 — W6: Lifecycle causal observability

## 3.1 The conceptual chain mapped onto actual source

    provider/runtime event
      -> execution obligation
      -> completion/continuation authority
      -> state transition request
      -> state evaluation
      -> canonical commitment
      -> publication
      -> presentation
      -> user-observed symptom

| Chain link | Actual source | Observable? | Collector | Evidence class |
|---|---|---|---|---|
| provider/runtime event | the model-request boundary / `sdk-session-event-coordinator` | **PARTIAL** — `model-behavior-trace` (dogfood) and `provider-request-capture` (dogfood, no dump command). Neither carries a task/epoch identity. | MBT, provider-request-capture | `LIVE_UNOBSERVABLE` from a bundle |
| execution obligation | the background-command owner/liveness boundaries | **YES, individually**; **NO** from either export | `background-owner-correlation`, `background-job-liveness-authority` | `AVAILABLE` |
| completion/continuation authority | the BCB decision + the continuation-cardinality authority | **YES** — AICE (timeline) and CIFR (timeline + continuation-events) | BCAPT, CCARD, CIFR | `AVAILABLE` |
| state transition request | the legacy TurnStateTracker `requested.phase` | **YES** — both exports | `turn-state-writer-provenance` | `AVAILABLE` |
| state evaluation | the Elm authority kernel | **PARTIAL** — counter-only, no task identity | `completion-authority-elm-authority` | `IDENTITY_UNBOUND` |
| canonical commitment | the TurnStateTracker `committed.phase` + seq | **YES** — both exports | `turn-state-writer-provenance` | `AVAILABLE` |
| publication | the shadow binding at the publication boundary | **CIFR ONLY** | `task-header-selector-input-capture` | `AVAILABLE` (CIFR only) |
| presentation | the task-header selector input | **CIFR ONLY** | `task-header-selector-input-capture` | `AVAILABLE` (CIFR only) |
| user-observed symptom | the rendered header label | **NO** — the label itself is not recorded | none | `LIVE_UNOBSERVABLE` |

**The two links that decide the symptom are the two the bug button cannot reach.** The
`publication` and `presentation` links are recorded only by
`task-header-selector-input-capture`, which is a **CIFR-only** member. The user-visible
`Your turn` / `Paused` label is the *output* of the presentation link, and the label text
itself is never recorded.

## 3.2 Erroneous `Your turn` — can the evidence discriminate?

| Candidate cause | Distinguishable today? | Evidence | Gap |
|---|---|---|---|
| Legitimate user-input handoff | **YES** | the `completion_authority` stage (outcome `authorize`) vs `completion_held` | - |
| Premature terminal authority | **YES** | the `completion_authority` stage's `predicates.hold` + the BCAPT decision record | - |
| Outstanding required background result | **PARTIAL** | the incident's `blockingJobIds` + the AICE `coverage.json` per-job verdicts | the **liveness** of each blocking job is not in the bundle; it needs the BJLA/BOCOR commands |
| Lost continuation scheduling | **YES** | `continuation-cardinality-authority` (CIFR) + the continuation-upstream counters (individual) | the upstream counters are **not** in either export |
| Failed continuation delivery | **PARTIAL** | the continuation-delivery counters (individual) | counter-only; `sessionId`-scoped, not incident-scoped; **not** in either export |
| Provider termination | **NO** | `model-behavior-trace` (individual, dogfood) | **not** in either export; no task identity |
| SDK/runtime divergence | **PARTIAL** | the incident identity carries `coordinatorInstanceId` + `extensionHostInstanceId` | there is no host-ownership evidence (the collector is OFF in dogfood) |
| Canonical state vs displayed state divergence | **PARTIAL** | `turn-state-writers.jsonl` (committed phase) vs `header-selection.jsonl` (selected phase) — but **only in the CIFR bundle** | the AICE ZIP contains only the first half |
| Stale publication / presentation | **PARTIAL** | `publicationShadowBinding` + `localShadowTurnSeq` + `stateVersion` in the selector-input capture | **CIFR only**; no publication-revision recorder exists for a general state publication |

**Sufficiency verdict for `Your turn`:** a single AICE incident bundle can distinguish
"legitimate handoff" from "premature terminal authority" and can show an outstanding
blocking set. It **cannot** discriminate lost scheduling vs failed delivery vs provider
termination vs stale presentation, because those four domains live exclusively in
collectors that no aggregate export selects.

## 3.3 Erroneous `Paused` — can the evidence discriminate?

| Candidate cause | Distinguishable today? | Evidence | Gap |
|---|---|---|---|
| Explicitly requested pause | **YES** | the incident `stage` / `outcome` + the `completion_held` stage | - |
| Legitimate resumable state | **YES** | `turn-state-writers.jsonl` `committed.phase === resumable` + the writer id | - |
| Premature resumability authorization | **YES** | the writer id (`session-event-bcb-hold-resumable`) + the BCAPT decision predicates | - |
| Completion-barrier blockage | **YES** | the `completion_held` stage + BCAPT | - |
| Background execution continuing under an incorrect task state | **PARTIAL** | the incident's `blockingJobIds` + `coverage.json` | the per-job liveness/ownership verdict is **not** in the bundle |
| Cancellation / lifecycle-clear interaction | **PARTIAL** | `lifecycle-clear.counters.json` (individual) | **counter-only**: `lastClearReason` with **no task identity** and **no timeline**; **not** in either export |
| Lost continuation | **PARTIAL** | CCARD (CIFR) + the upstream counters (individual) | the upstream counters are not in either export |
| Stale state publication | **PARTIAL** | the selector-input capture | **CIFR only** |
| Incorrect presentation selection | **YES, in CIFR** | `selectedPhase` + `selectedSource` + `currentLegacyPhase` | **not** in the AICE ZIP |

**Sufficiency verdict for `Paused`:** the discrimination is materially better than for
`Your turn` on the state-authority side (the writer provenance is in both exports), but the
**cancellation-interaction** and **stale-publication** legs require collectors that the
bug button's artifact does not contain.

## 3.4 The ownership / continuation obligation

Two distinct obligations exist, and the evidence must not conflate them:

| Obligation | Meaning | Where observed |
|---|---|---|
| **Completion obligation** | the barrier may allow the task to complete | the `completion_authority` stage + the Elm authority counters |
| **Continuation obligation** | another execution step is required and must be delivered | the BCAPT `heldObligationForC10` / `outstandingAutonomousWork` predicates + CCARD |

The ACT warns: *do not assume every background job is required work.* The production
contract distinguishes them via `heldObligationForC10` (BCAPT) and `outstandingAutonomousWork`
(BCAPT) — both present in the BCAPT record and therefore in the CIFR `continuation-events.jsonl`,
but **not** in the AICE ZIP.
