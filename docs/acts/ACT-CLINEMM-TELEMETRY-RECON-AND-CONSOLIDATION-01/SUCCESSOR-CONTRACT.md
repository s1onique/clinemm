# ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 — Bounded Successor Contract

**Status:** FROZEN successor contract, derived exclusively from the reconnaissance evidence
of ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01.

**Evidence base (all in this ACT's directory):**

| Artefact | What it grounds |
|---|---|
| `diagnostic-inventory.json` | the 28 commands / 23 collectors / 2 exporters |
| `activation-retention-matrix.md` | the activation ladder, retention bounds, the 7 negative controls, deficiencies D-1..D-10 |
| `evidence-coverage-matrix.md` | the AICE-vs-CIFR comparison, the 13-domain coverage matrix, omissions O-1..O-7 |
| `command-disposition.md` | the 4-level duplication analysis, the 28+23 dispositions, the before/after inventory |
| `evidence/export-specimens.json` | the actual produced artifacts with byte sizes and SHA-256 |
| `apps/vscode/src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts` | the executable witnesses |

**ENTRY_HEAD of the reconnaissance:** `2128a66ac45cacf49a2ccdae7a008dbdb748511f`

This contract is **source-grounded**. It does not freeze speculative infrastructure.

---

## 1. The problem, in one paragraph

ClineMM has 28 diagnostic commands and 23 collectors. The evidence they produce is
**partitioned across two aggregate exporters that do not cover the same ground**, and
neither exporter contains the provider, delivery, background, ownership, lifecycle or
performance evidence. The task-header bug button — the operator's one-click path — **does
not capture anything**: it exports an incident that the automatic capture already
retained, resolves its subject through the **mutable active-task reference** *after* the
dialogs have opened, and resolves through the **in-memory** store so that a lifecycle
change can make a retained on-disk incident unreachable. As a result, a correct diagnosis of
an erroneous `Your turn` or `Paused` requires the operator to run between **1 and 19**
commands and correlate the artifacts by hand.

---

## 2. Requirements, and how much of each is already satisfiable

Each requirement is marked with the evidence for its satisfiability.

### 2.1 Capture

| # | Requirement | Already satisfiable? | Evidence |
|---|---|---|---|
| C-1 | One-click incident capture from the task header | **PARTIAL** | The button exists (`ReportTaskProblemButton`) and reaches the export runtime. What is missing is that it does not capture. |
| C-2 | Capture initiated **before** export dialogs | **NO** | The current flow resolves the subject, then opens the confirm dialog, then the Save dialog, and only then writes. The subject is read *after* the dialogs. (Deficiency D-2.) |
| C-3 | Immutable incident subject identity | **PARTIAL** | The incident already carries an immutable identity (`incidentId` + `sessionId` + `taskId` + `epoch` + `barrierId` + `coordinatorInstanceId` + `extensionHostInstanceId`). What is missing is that the *export* re-resolves a mutable reference instead of using it. |
| C-4 | Bounded local evidence retention | **YES** | Already implemented and bounded: 4 incidents, 2 MiB per incident, 12 MiB total, 8 MiB archive, counted evictions in the flight recorder. |
| C-5 | Availability independent of subsequent task lifecycle changes | **NO** | The export resolves through the **in-memory** store; a cleared store yields `no_incident` even when the persisted artifact exists. (Deficiency D-1.) |

### 2.2 Visibility

| # | Requirement | Already satisfiable? | Evidence |
|---|---|---|---|
| V-1 | Truthful recording status in dogfood mode | **PARTIAL** | The activation seams already log an explicit `enabled=` line per collector, and the CIFR manifest already carries per-source `status` + `recordCount`. 12 of 23 collectors still write a bare file with no annotation. |
| V-2 | Immediate capture acknowledgement | **NO** | The current flow's only feedback is the *end* of the export ("incident report saved → …"). There is no acknowledgement at capture time. |
| V-3 | Visible capture failures and evidence gaps | **PARTIAL** | The incident ZIP already carries `observed` / `notEstablished` and `coverage.json` with `NOT_OBSERVED` verdicts, and it already classifies itself `CAPTURE_INSUFFICIENT`. What is missing is a **pre-capture** statement of what *would* be captured. |
| V-4 | Discoverable retained incidents | **NO** | The retained incidents are listed internally (`listAutomaticIncidentsForExport`) but there is no operator surface that shows them. |

### 2.3 Export

| # | Requirement | Already satisfiable? | Evidence |
|---|---|---|---|
| E-1 | One canonical operator workflow | **NO** | Two aggregate exporters plus 19 individual dumps. |
| E-2 | Correlated evidence across applicable domains | **NO** | The AICE ZIP and the CIFR bundle **partition** the collector set; no artifact contains both the causal timeline and the presentation records. (Omissions O-1, O-2, O-4.) |
| E-3 | Explicit missing-evidence classifications | **PARTIAL** | The CIFR manifest already has a per-source `available`/`unavailable` + `reason` contract, and the AICE ZIP has `coverage.json`. Neither is applied uniformly. |
| E-4 | Non-destructive export | **YES** | Verified by executable control: a failed export leaves the captured incident intact with the same id and observation count. |
| E-5 | Inspectable artifact location | **PARTIAL** | The ZIP path is reported; the bundle directory is reported. A single consolidated artifact would report one location. |
| E-6 | No automatic network transmission | **YES** | Already true and asserted by an executable test. |

### 2.4 Consolidation

| # | Requirement | Already satisfiable? | Evidence |
|---|---|---|---|
| S-1 | Reduce normal Command Palette exposure to the smallest useful set | **NO** | 28 diagnostic commands are visible today. |
| S-2 | Preserve necessary compatibility aliases | **YES** | The existing `contributes.menus.commandPalette` with a false `when` clause hides a command while keeping the ID callable. |
| S-3 | Preserve unique evidence | **YES** | The duplication analysis proved no two collectors observe the same boundary; no collector needs deleting. |
| S-4 | Remove redundant serialization / selection only with equivalence evidence | **YES** | Exactly four commands are demonstrably redundant with the CIFR membership, with the specific read API cited for each. |

### 2.5 Documentation

| # | Requirement | Already satisfiable? | Evidence |
|---|---|---|---|
| D-1 | One canonical operator reference | **YES** | `docs/diagnostics.md` now exists and is linked from the dogfood documentation. |
| D-2 | Inventory consistent with implementation | **YES** | `diagnostic-inventory.json` is derived from the implementation, not from a design. |

### 2.6 Constraints (binding on the successor)

| Constraint | Status at ENTRY_HEAD |
|---|---|
| Reuse existing collectors, persistence and export machinery | Satisfied — the contract is built on them |
| No new generalized telemetry framework | Satisfied — no such framework is proposed |
| No database or telemetry backend | Satisfied |
| No lifecycle state-machine redesign | Satisfied — no state machine is touched |
| No new permanent wire/protocol fields without demonstrated necessity | Satisfied — **no new wire field is proposed**; the only new surface is a Command Palette entry |
| No automatic lifecycle repair | Satisfied |
| No additional diagnostic side effects in state updaters | Satisfied — the contract adds capture at the **command boundary**, not in a React updater |

---

## 3. The smallest necessary production delta

Everything below is the **minimum** that satisfies the requirements. Anything not listed
here is out of scope.

### 3.1 Delta 1 — capture at the command boundary (fixes C-1, C-2, C-3, V-2)

Add a **capture step** to the existing `reportTaskProblem` flow, executed **before** any
dialog:

```
reportTaskProblem
  1. resolve the SUBJECT ONCE  -> { taskId, sessionId, epoch } (frozen into a local)
  2. captureAutomaticIncident({ identity: frozen subject, stage: "manual_report", ... })
       -> if an incident for this exact subject already exists, it is COALESCED (the
          capture seam already coalesces identical observations); otherwise one is created
  3. acknowledge IMMEDIATELY (a toast: "ClineMM: incident captured <id>")
  4. confirm dialog (preview)
  5. Save dialog
  6. write the ZIP using the FROZEN incident id, NOT a re-resolution
```

**Why this is the minimum.** The capture seam (`captureAutomaticIncident`) already exists,
already coalesces repeated identical holds, and already keys incidents by
`sessionId`/`taskId`/`epoch`/`barrierId`. The delta is the **ordering** and the **freezing**
of the subject — not a new capture mechanism.

**Constraint honoured:** no new wire field. The webview request stays `EmptyRequest`; the
subject is resolved host-side exactly once.

### 3.2 Delta 2 — resolve through the persisted store (fixes C-5)

`resolveAutomaticIncidentForExport` must fall back to the **persisted** store
(`readAutomaticIncidentIndex` / `restoreAutomaticIncidents`) when the in-memory store has no
match, instead of returning `no_incident`.

**Why this is the minimum.** `automatic-incident-persistence.ts` already implements
`readAutomaticIncidentIndex`, `readPersistedAutomaticIncident` and
`restoreAutomaticIncidents`. The delta is to *use* them as a fallback in the resolution
path.

### 3.3 Delta 3 — one canonical export that unions both membership sets (fixes E-1, E-2)

Extend the **existing** `buildAutomaticIncidentExportBundle` to include the CIFR
membership:

| New member | Source | Replaces |
|---|---|---|
| `barrier-timeline.jsonl` | `getCompletionIncidentRecords()` | nothing (the AICE timeline is the incident-scoped subset) |
| `completion-authority.jsonl` | the `completion_authority` stage | nothing |
| `continuation-events.jsonl` | `getContinuationCardinalityAuthorityCaptureRecords()` + `getBcbObservationUnavailableCaptureRecords()` | the single-object `continuation-summary.json` |
| `header-selection.jsonl` | `getTaskHeaderSelectorInputRecords()` | nothing |
| `incident-summaries.json` | `buildCompletionIncidentBundleSummaries()` | nothing |

and add the counter-only collectors' snapshots as members:
`completion-authority-elm-authority.counters.json`,
`completion-continuation-delivery.counters.json`,
`completion-continuation-upstream.counters.json`,
`extension-host-hotloop-diagnostic.json`,
`cancel-liveness-diagnostic.json`,
`lifecycle-clear.counters.json`,
`background-job-liveness-authority.jsonl`,
`background-owner-correlation.jsonl`.

**Why this is the minimum.** Both membership sets are already implemented and already
read from the same recorder read APIs. The delta is a **serialization union**, not a new
collection pass. The AICE ZIP is the natural host because it already has the integrity
manifest, the privacy exclusion contract and the operator-chosen destination.

**Equivalence evidence required before removal.** The four demonstrably-redundant commands
(`dumpTurnStateWriterProvenanceDiagnostic`, `dumpBcbObservationUnavailableCapture`,
`dumpTaskHeaderSelectorInputDiagnostic`, `dumpContinuationCardinalityAuthority`) may only
be hidden — **not removed** — and only once a test proves that for each of them the
canonical export contains the same records.

### 3.4 Delta 4 — task filtering (fixes O-3)

The canonical export must scope every member to the **frozen subject's** `taskId`/`sessionId`
where the underlying records carry that identity, and must record the foreign records it
excluded **explicitly** rather than silently dropping them.

### 3.5 Delta 5 — two Command Palette entries (fixes S-1)

| New command | Implementation |
|---|---|
| `ClineMM: Capture Task Incident` | the existing `cline.reportTaskProblem` flow, with Delta 1 applied. The **task-header bug button keeps calling the existing RPC**; only the palette entry is new. |
| `ClineMM: Open Diagnostics` | a new view exposing: retained incidents (V-4), the canonical export, the specialized traces, the activation settings, and explicit deletion. |

All 28 existing diagnostic command IDs are **hidden from the palette** via
`contributes.menus.commandPalette` with a false `when` clause and **remain callable**.

### 3.6 Delta 6 — availability annotations (fixes V-1, D-8)

For the 12 collectors whose dump currently writes a bare file, the canonical export must
carry a **per-collector availability block** using the vocabulary the repository already
uses:

```
{ collector, enabled, recordCount, availability, reason }
```

with `availability` ∈ `AVAILABLE | ENABLED_NO_EVENTS | DISABLED | EVICTED | NOT_APPLICABLE |
CAPTURE_FAILED | IDENTITY_UNBOUND | LIVE_UNOBSERVABLE`.

This reuses the CIFR manifest's existing `available | unavailable` + `reason` +
`recordCount` shape, generalised. **No new collector is added to produce it** — the
availability of each collector is already knowable from its existing enable seam.

---

## 4. What is explicitly NOT in scope

- No new collector.
- No new general-purpose telemetry framework, event bus, or record schema.
- No database, no telemetry backend, no remote sink.
- No lifecycle state-machine redesign and **no automatic lifecycle repair**.
- No change to any React functional updater — in particular, **no diagnostic side effect
  inside an updater**.
- No new permanent wire/protocol field.
- No removal of any command ID.
- No removal of any collector: the duplication analysis proved that no two collectors
  observe the same boundary.
- No change to the automatic incident capture's retention bounds.

---

## 5. Acceptance criteria for the successor ACT

| ID | Criterion | Grounded in |
|---|---|---|
| S-C1 | Pressing the task-header button (or `ClineMM: Capture Task Incident`) with **no** prior incident produces a ZIP that contains the subject's evidence | C-1, D-3, W4.2 |
| S-C2 | The exported subject is the task the operator was observing, even if the active task changes during the dialogs | C-2, C-3, D-2 |
| S-C3 | A retained incident survives a task lifecycle change and remains exportable | C-5, D-1, W4.3 |
| S-C4 | The canonical export contains **every** applicable domain, including the presentation records and the counter-only snapshots | E-2, O-1, O-2, O-4, O-7 |
| S-C5 | Every member of the canonical export carries an explicit availability classification | E-3, V-1, D-8 |
| S-C6 | The export contains no foreign-task record, and states what it excluded | O-3, E-2 |
| S-C7 | The Command Palette shows **2** diagnostic commands; all 28 existing IDs remain callable | S-1, S-2 |
| S-C8 | The export remains non-destructive and performs no network call | E-4, E-6 |
| S-C9 | `docs/diagnostics.md` describes the shipped behaviour and its inventory matches the implementation | D-1, D-2 |
| S-C10 | The four demonstrably-redundant commands are hidden, **not removed**, and a test proves record-equivalence with the canonical export | S-4 |

---

## 6. Open decisions the successor ACT must take

These are **not** frozen here, because the reconnaissance evidence does not determine them.

| # | Decision | Why it is open |
|---|---|---|
| O-1 | Arm `host-ownership-diagnostic` in dogfood, or record the HOST OWNERSHIP domain as `LIVE_UNOBSERVABLE`? | It is the only collector for the domain and is OFF in dogfood (workspace-toggle only). |
| O-2 | Arm `post-terminal-authority-diagnostic` in dogfood, or accept that the domain is unobservable? | Same shape. It is the only collector spanning the extension and webview boundaries. |
| O-3 | Give `provider-request-capture` a dump command and a retention policy, or exclude the provider domain entirely? | It is enabled in dogfood at `full` mode but has no registered dump command and no aggregate membership. |
| O-4 | Should the canonical export carry the **counter-only** collectors, or should they stay as separate specialized traces? | Counters are session-scoped and identity-less; including them risks the appearance of per-task attribution. |
| O-5 | Should the counter-only collectors be given a per-task identity, or explicitly labelled `IDENTITY_UNBOUND` in the export? | Adding an identity is a production change to those collectors. |

---

## 7. Explicit successor repair candidates (not authorised here)

The reconnaissance produced **no RED reproduction** of a `Your turn` or `Paused` defect, so
there is **no** repair candidate to preserve. The executable controls produced three
**counterexamples of the diagnostic surface** (not of the lifecycle):

| Counterexample | Classification |
|---|---|
| A cleared in-memory store makes a retained on-disk incident unreachable through the export | **P1 diagnostic-surface defect** → successor repair candidate (Delta 2) |
| The export subject is re-resolved from a mutable reference *after* the dialogs | **P1 diagnostic-surface defect** → successor repair candidate (Delta 1) |
| Manual reporting can never create an incident | **P1 diagnostic-surface defect** → successor repair candidate (Delta 1) |

**None of these is a `Your turn` / `Paused` lifecycle bug.** They are defects in the
*observability* of the lifecycle. The reconnaissance did **not** attempt to reproduce the
lifecycle symptom, and no statement in this ACT should be read as claiming that the
lifecycle is or is not defective.
