# ClineMM Diagnostics — Operator Reference

**Status:** describes the **actual current behaviour** of ClineMM's diagnostic surface as of
source commit `2128a66ac45cacf49a2ccdae7a008dbdb748511f`.

This document is the canonical operator reference for capturing diagnostic evidence from
ClineMM. It does **not** describe the intended Flight Recorder behaviour — that is a
successor design, not a shipped feature.

> **Read this first.** The single most important fact on this page: **the bug button does
> not capture anything, and it cannot capture anything.** It exports an incident that the
> automatic capture already retained — and if no incident was retained, it exports nothing
> and tells you so. See [Quick start](#quick-start) and
> [What the bug button actually does](#what-the-bug-button-actually-does).

---

## Contents

- [Quick start](#quick-start)
- [What the bug button actually does](#what-the-bug-button-actually-does)
- [Diagnostic catalog](#diagnostic-catalog)
- [Dogfood mode](#dogfood-mode)
- [Incident exports](#incident-exports)
- [Symptom-oriented guide](#symptom-oriented-guide)
- [Privacy and retention](#privacy-and-retention)
- [Where everything is written](#where-everything-is-written)

---

## Quick start

### Reporting a broken task today

1. **Press the bug button** in the task header (the bug icon), or run
   `ClineMM: Report Task Problem` from the Command Palette.
2. You get a **preview dialog** describing what will be in the report, then a **native Save
   dialog**. Choose a path; a single **ZIP** is written.
3. **If the task has no retained incident, you get an error and no file.** The message is
   either:
   - `"No retained incident is available for this task."` — nothing was ever retained, or
   - `"No retained incident matches the current task. Select one of the retained incidents."`
     — incidents exist, but none for this task.

   In both cases **no artifact is produced**. Retained incidents are created by the
   automatic capture when the extension detects a completion hold or an equivalent
   lifecycle event — **not** by your click. A manual report can never bootstrap evidence.

### What to capture BEFORE you resume, cancel or reload

The evidence is in-memory until it is persisted, and several collectors are reset by a
reload. **Before you resume, cancel, switch tasks or reload the extension, run these
commands:**

| Order | Command | Why |
|---|---|---|
| 1 | `Cline Debug: Dump Completion Incident Bundle` | This is the **richest** artifact: the causal timeline, the state writers, the continuation events and the presentation records. It is the only artifact containing the **presentation** evidence. |
| 2 | `Cline Debug: Dump Background Job Liveness Authority` | Which background jobs were live, terminal, held or consumed. Not in any bundle. |
| 3 | `Cline Debug: Dump Background Owner Correlation` | The owner decision at the "done without completion" boundary. Not in any bundle. |
| 4 | `Cline Debug: Dump Completion Continuation Delivery` | Whether a continuation was scheduled, dispatched and accepted. Not in any bundle. |
| 5 | `Cline Debug: Dump Completion Continuation Upstream` | The upstream discriminator counters (U0..U11). Not in any bundle. |
| 6 | `Cline Debug: Dump Model Behavior Trace` | The only provider-side evidence reachable by an operator. Not in any bundle. |
| 7 | `Cline Debug: Dump Lifecycle Clear` | Whether and why the task lifecycle was cleared. Not in any bundle. |
| 8 | `ClineMM: Report Task Problem` | The incident ZIP — **if** an incident was retained. Do it **last**, because it is the only step that can fail for lack of evidence. |

> **There is no single command that produces all of this.** The reconciliation of these
> artifacts is currently manual. This is the central limitation of the current diagnostic
> surface.

### Where to find the resulting artifacts

All artifacts are written **locally**, under the extension's global storage directory.
Nothing is uploaded. See [Where everything is written](#where-everything-is-written).

- The **ZIP** goes wherever you chose in the Save dialog.
- The **bundle** and every **individual dump** go into the global storage directory.

### How to tell whether evidence was actually collected

This matters, because **an empty file is not proof of a successful capture**.

| Artifact | How to tell |
|---|---|
| CIFR bundle | Open `manifest.json`. It carries `recorderCoverage.flightRecorderEnabled` and, for every source, a `status` of `available` or `unavailable` plus a `recordCount`. An `unavailable` source with `recordCount: 0` means **enabled but empty** — a real, honest distinction. |
| AICE ZIP | Open `summary.json`. It carries `observed` and `notEstablished` lists and an `evidence.classification`. A classification of `CAPTURE_INSUFFICIENT` means the incident was captured but **could not establish** the causal question. |
| BCB observation-unavailable dump | The extension logs `enabled=` and `recordsAtDump=` before writing the file. |
| Most other individual dumps | **No annotation.** An empty JSONL is indistinguishable from a disabled collector. Do not read emptiness as a finding. |
| Counter-only dumps | **No annotation.** A counter of `0` is indistinguishable from a collector that was never armed. |

---

## What the bug button actually does

The bug button in the task header is `ReportTaskProblemButton`
(`apps/vscode/webview-ui/src/components/chat/task-header/buttons/ReportTaskProblemButton.tsx`).
It sends a **narrow request with no parameters** to the extension host.

**The full chain:**

```
bug button (webview)
  -> UiServiceClient.reportTaskProblem(EmptyRequest)     [no incident id, no task id, no path]
  -> reportTaskProblem(controller)                        [src/core/controller/ui/reportTaskProblem.ts]
  -> runAutomaticIncidentExport({ activeTaskId: controller.task?.taskId, ... })
  -> resolveAutomaticIncidentForExport({ activeTaskId })
       -> getAutomaticIncidentForTask(activeTaskId)       [the MUTABLE active-task reference]
  -> readPersistedAutomaticIncident(...)                  [the persisted snapshot, if newer]
  -> joinAutomaticIncidentExportSources(incident)         [joins the host-realm diagnostic rings]
  -> buildAutomaticIncidentExportBundle(...)
  -> confirm dialog  ->  Save dialog  ->  writeAutomaticIncidentZip(...)
```

**Four facts an operator must know:**

1. **It exports; it does not capture.** The capture is done by the automatic incident
   capture seam, independently, when the extension detects a lifecycle event. Your click
   cannot create an incident.
2. **The subject is the *active* task, not the task you were looking at.** The resolution
   reads `controller.task?.taskId` — a mutable reference. If the active task changes
   between your click and the resolution, the exported subject changes with it.
3. **The subject is read *after* the dialogs.** The confirm and Save dialogs open before
   the artifact is written, so a task switch during that window can change what is
   exported.
4. **The export resolves through the in-memory incident store.** If that store has been
   cleared (for example by a task lifecycle change) while the on-disk artifact still
   exists, the export reports `no_incident` even though evidence was retained on disk.

**What the ZIP contains:** `manifest.json`, `summary.json`, `coverage.json`,
`build-identity.json`, `containment-provenance.json`, `completion-timeline.jsonl`,
`phase-writers.jsonl`, `continuation-summary.json`, `reconciliation-timeline.jsonl`,
`README.txt`.

**What it does NOT contain:** any presentation-layer evidence (the task-header selector
input), the provider trace, the continuation-delivery or continuation-upstream counters,
the background-owner or background-liveness verdicts, the host-ownership observation, the
hotloop counters, the cancel-liveness counters, the lifecycle-clear reason, or the
latency trace.

---

## Diagnostic catalog

Every diagnostic mechanism that exists today. "Activation" is the condition under which the
collector records anything.

### Command Palette — diagnostic commands

| Mechanism | Captures | Activation | Access | Output | Limitations |
|---|---|---|---|---|---|
| `ClineMM: Report Task Problem` | the retained incident + joined source rings | always (capture is always armed) | palette + task-header bug button | ZIP at a chosen path | **Exports only**; cannot create an incident; subject is the mutable active task; no presentation evidence |
| `ClineMM: Toggle Detailed Local Diagnostics` | raises the capture depth to `detailed` | always armed; depth varies | palette | notification | Applies to **future** captures only |
| `ClineMM: Delete Retained Incident Reports` | deletes every retained incident (memory + disk) | always | palette | notification | **Irreversible**; the export never deletes, this is the only deletion |
| `Cline Debug: Dump Completion Incident Bundle` | the causal timeline, state writers, continuation events, presentation records | always reachable; content depends on the collectors | palette | directory `<globalStorage>/completion-incident-<ts>/` | **No task filter** — it contains other tasks' records too |
| `Cline Debug: Dump Model Behavior Trace` | provider/model-request behaviour | dogfood default ON; workspace toggle | palette | `<globalStorage>/model-behavior-trace.jsonl` | Not in any bundle; the file carries no enabled annotation |
| `Cline Debug: Dump Latency Trace` | round-C latency events | dogfood only | palette | `<globalStorage>/roundc-latency-trace.json` | Not in any bundle; carries a truncation block |
| `Cline Debug: Dump Post-Terminal Authority Diagnostic` | post-terminal authority, extension **and** webview side | workspace toggle (OFF by default) | palette | two JSONL files | The only mechanism spanning both process boundaries; needs an open webview |
| `Cline Debug: Dump Turn State Writer Provenance Diagnostic` | the state-authority / state-commitment boundary | env > workspace toggle > profile | palette | `<globalStorage>/turn-state-writer-provenance.jsonl` | Its records are already in the bundle |
| `Cline Debug: Dump BCB Observation-Unavailable Capture` | the completion-barrier decision | workspace toggle (ON in dogfood) | palette | `<globalStorage>/bcb-observation-unavailable-capture.jsonl` | Already in the bundle; but **does** annotate `enabled=` |
| `Cline Debug: Dump W Carrier Trace` | the working-context carrier | env `CLINEMM_W_TRACE` > dogfood | palette | `<globalStorage>/w-carrier-trace.jsonl` | Temporary diagnostic with its own removal trigger |
| `Cline Debug: Dump Host Ownership Diagnostic` | host-ownership observations at the state-post boundary | workspace toggle (OFF in dogfood) | palette | `<globalStorage>/host-ownership-diagnostic.jsonl` | **OFF in dogfood** — the domain is effectively unobservable |
| `Cline Debug: Dump TaskHeader Selector Input Diagnostic` | the publication / presentation boundary | env > dogfood | palette | `<globalStorage>/task-header-selector-input-capture.jsonl` | The **only** presentation evidence; already in the bundle |
| `Cline Debug: Clear TaskHeader Selector Input Diagnostic` | — (destroys evidence) | always | palette | truncates the JSONL | The only destructive diagnostic command |
| `Cline Debug: Dump Background Owner Correlation` | the background owner decision | dogfood only | palette | `<globalStorage>/background-owner-correlation.jsonl` | Not in any bundle |
| `Cline Debug: Dump Background Job Liveness Authority` | background job liveness + provenance | dogfood only | palette | two files | Not in any bundle |
| `Cline Debug: Dump Continuation Cardinality Authority` | the continuation-authority boundary | dogfood only | palette | ring + counters | Already in the bundle |
| `Cline Debug: Dump Completion Authority Elm Authority` | the Elm authority kernel counters | always | palette | counters JSON | **Counter-only** — cannot be attributed to a task |
| `Cline Debug: Dump Completion Continuation Delivery` | the delivery-outcome counters | dogfood only | palette | counters JSON | Counter-only; not in any bundle |
| `Cline Debug: Dump Completion Continuation Upstream` | the upstream discriminator counters (U0..U11) | dogfood only | palette | counters JSON | Counter-only; not in any bundle |
| `Cline Debug: Dump Extension Host Hotloop Diagnostic` | extension-host event-loop counters | dogfood only | palette | counters JSON | Counter-only; not in any bundle |
| `Cline Debug: Dump Cancel Liveness Diagnostic` | cancel-liveness counters | dogfood only | palette | counters JSON | Counter-only; not in any bundle |
| `Cline Debug: Dump Lifecycle Clear` | the lifecycle-clear reason | dogfood only | palette | counters JSON | Counter-only; keeps only the **last** reason |
| `Cline Debug: Dump myc Prime Diagnostic` | the MYC prime live snapshot | env > dogfood | palette | counters JSON | Session-scoped; outside the lifecycle-causality scope |

### Toggles

| Mechanism | Effect | Default |
|---|---|---|
| `Cline Debug: Toggle Model Behavior Trace` | flips the effective state (dogfood starts ON, so the first toggle turns it OFF) | dogfood ON |
| `Cline Debug: Toggle Turn State Writer Provenance Diagnostic` | workspace flag; env still wins | OFF |
| `Cline Debug: Toggle BCB Observation-Unavailable Capture` | workspace flag; profile wins if unset | dogfood ON |
| `Cline Debug: Toggle Post-Terminal Authority Diagnostic` | workspace flag | OFF |
| `Cline Debug: Toggle Host Ownership Diagnostic` | workspace flag | OFF |

Disabling a collector **preserves** the evidence already recorded. It only stops future
recording.

### Automatic triggers (no command needed)

| Trigger | What it captures |
|---|---|
| The automatic incident capture seam | An incident is created when the extension detects a completion hold or an equivalent lifecycle event. This is the **only** way a retained incident comes into existence. |
| The reconciliation diagnostic capture | Registration, per-attempt verdicts and exhaustion for a contained background process's owned process group. Developer-grade (carries the original PGID). |

### Other diagnostic surfaces

| Surface | What it is |
|---|---|
| The extension `Logger` channel | Every activation change is logged with an explicit `enabled=` / `mode=` / `source=` line. **This is the cheapest way to confirm what was armed.** |
| `~/.cline/data/` | The shared file-backed storage: global state, secrets, task history, per-workspace state. |
| The extension's global storage directory | Every diagnostic dump artifact and the retained incident store. |

---

## Dogfood mode

Dogfood mode is the **closed runtime profile** that arms the developer-grade diagnostics.

### How to activate it

```bash
CLINEMM_RUNTIME_PROFILE=dogfood
```

The resolver (`apps/vscode/src/sdk/dogfood-runtime-profile.ts`) is **fail-closed**: only the
exact value `dogfood` enables it. Unset, empty, or **any other value** resolves to the
public profile and arms nothing. A typo in the variable name silently gives you the public
profile.

### What dogfood mode changes

| | Public | Dogfood |
|---|---|---|
| Automatic incident capture | armed at `minimal` depth | armed at `detailed` depth (adds the per-key detail map and the reconciliation timeline) |
| Reconciliation diagnostic capture | off unless the user opts in to detailed diagnostics | on |
| Causal flight recorder, background owner/liveness, continuation authority/delivery/upstream, hotloop, cancel-liveness, lifecycle-clear, latency trace | off | **on** |
| Model behavior trace, task-header selector input, W carrier trace, MYC prime | off | **on** (subject to env override) |
| Elm authority counters | on | on |
| Post-terminal authority, host ownership | **off** | **off** (workspace toggle only — never profile-armed) |

### How to verify what was armed

The extension logs one explicit line per activation at startup. Look for the `Logger`
channel in the extension output:

```
[AICE01] automatic incident capture: enabled=true mode=detailed flipped=... source=profile-on
```

Each collector logs its own `[TAG] ...` line. **This is the most reliable way to confirm
that a collector was armed** — more reliable than inspecting an artifact, because most
artifacts carry no availability annotation.

You can also confirm from the artifacts themselves:

- the CIFR bundle's `manifest.json` → `recorderCoverage.flightRecorderEnabled` and the
  per-source `status` / `recordCount`;
- the BCB dump's `enabled=` / `recordsAtDump=` log line.

### Environment overrides

| Variable | Effect |
|---|---|
| `CLINEMM_RUNTIME_PROFILE` | `dogfood` arms the profile. Anything else → public. |
| `CLINEMM_W_TRACE` | Overrides the W carrier trace (on/off). |
| `CLINEMM_DIAG_TASKHEADER_SELECTOR_INPUT_V1` | Overrides the task-header selector-input capture. |
| `CLINEMM_DIAG_TURNSTATE_WRITER_PROVENANCE` | Overrides the turn-state writer provenance capture. |
| `CLINEMM_MYC_PRIME_DIAG` | Overrides the MYC prime live diagnostic. |
| `CLINEMM_DIAG_HOTLOOP_DIAGNOSTIC`, `CLINEMM_DIAG_HOTLOOP_QUEUE_LOG` | Override the hotloop diagnostic. |

---

## Incident exports

There are **two** aggregate export paths today. They are not alternatives to each other —
they cover **different** evidence.

### AICE — the incident export (the bug button)

| | |
|---|---|
| **What it is** | A single **ZIP** built from one retained incident plus joined source rings. |
| **When it is created** | The incident is created **automatically** by the capture seam. The export is a separate, later operation. |
| **Does clicking the bug button capture?** | **No.** |
| **Subject** | The **active** task's most recent incident. |
| **Evidence** | The incident's own causal identity, stage/outcome verdicts, blocking-set identity, per-job coverage verdicts, the reconciliation timeline (detailed mode), the joined state-writer records, the containment provenance and the build identity. |
| **Output** | A ZIP at a path the operator chooses. |
| **Privacy** | An explicit 10-item exclusion list is published in `manifest.json`: command bodies, stdout/stderr, environment variables, API keys and secrets, model prompts and responses, raw tool-call payloads, workspace file contents, absolute filesystem paths, Git remote URLs, authentication material. |
| **Network** | **None.** There is no network call on this path. |

### CIFR — the completion incident bundle

| | |
|---|---|
| **What it is** | A **directory** built by re-reading five existing recorders' read APIs. It collects nothing new. |
| **Subject** | **Every retained capsule.** There is no task filter. |
| **Evidence** | The full causal barrier timeline, the state-writer provenance, the continuation events, the completion-authority stage, and the task-header selector input (the presentation evidence). |
| **Output** | `<globalStorage>/completion-incident-<timestamp>/`. |
| **Honesty** | A source that is unavailable is reported in the manifest as `unavailable` — never silently omitted. `summary.json` is a bundle-wide **overview** and never asserts a single incident's outcome; the per-incident conclusions live in `incident-summaries.json`. |
| **Network** | **None.** |

### AICE vs CIFR, in operator terms

| Question you are asking | AICE | CIFR |
|---|---|---|
| *What exactly happened in this incident, and what could not be established?* | **Yes** — `observed` / `notEstablished` / `coverage.json` | Partially — `incident-summaries.json` |
| *What did the extension decide, and in what order?* | Partially (it loses causal-timeline records) | **Yes** — the full timeline |
| *What did the user actually see?* | **No** | **Yes** — `header-selection.jsonl` |
| *Which background job blocked it?* | The blocking **ids** | The blocking ids |
| *Was the job still alive?* | **No** | **No** — needs the liveness command |
| *Did the provider start, finish or fail?* | **No** | **No** — needs the model behavior trace |
| *What was the exact build?* | **Yes** — `build-identity.json` | Only `extensionVersion` + `sourceCommit` |
| *Which task is this about?* | **Yes** — one incident | **No** — every capsule |
| *Is the evidence complete?* | `evidence.classification` + per-job coverage | `droppedRecords.evidenceLoss` + per-source status |

**The two artifacts are complementary, not redundant.** Neither is a superset of the other.
For a `Your turn` / `Paused` investigation you need **both**, plus 4–6 individual dumps.

---

## Symptom-oriented guide

Each entry gives the shortest currently valid capture procedure. Where no sufficient
procedure exists, it says so.

### Erroneous `Your turn`

**Sufficient procedure exists, but it is not one command.**

1. `Cline Debug: Dump Completion Incident Bundle` — the causal timeline (was completion
   authorised or held?), the state writers (who committed the phase?), and
   `header-selection.jsonl` (**what the header actually selected**).
2. `Cline Debug: Dump Background Job Liveness Authority` — were the blocking jobs still
   alive? (Not in any bundle.)
3. `Cline Debug: Dump Completion Continuation Upstream` and
   `Cline Debug: Dump Completion Continuation Delivery` — was a continuation scheduled,
   dispatched and accepted? (Not in any bundle; counter-only.)
4. `ClineMM: Report Task Problem` — the incident ZIP, if an incident was retained.

**What this can distinguish:** legitimate handoff vs premature terminal authority;
outstanding blocking work; a lost or failed continuation *if* you also ran the two
continuation commands.

**What it cannot distinguish:** provider termination (no provider evidence in any bundle)
and a stale presentation (no publication-revision recorder exists).

### Erroneous `Paused`

1. `Cline Debug: Dump Completion Incident Bundle` — the `completion_held` stage, the BCB
   decision predicates, the state writers' committed phase, and `header-selection.jsonl`.
2. `Cline Debug: Dump Lifecycle Clear` — was the task lifecycle cleared, and for what
   reason? (Counter-only; keeps only the **last** reason and carries **no task identity**.)
3. `Cline Debug: Dump Background Job Liveness Authority` — is background work still running?
4. `ClineMM: Report Task Problem` — if an incident was retained.

**What this can distinguish:** explicit pause vs legitimate resumable state vs premature
resumability authorization vs completion-barrier blockage, and whether the header selected
the phase you expect.

**What it cannot distinguish:** whether a *specific* cancellation caused the clear (the
lifecycle-clear recorder has no task identity and no timeline).

### Task marked complete with required work remaining

1. `Cline Debug: Dump Completion Incident Bundle` — `barrier-timeline.jsonl` and
   `completion-authority.jsonl` show whether completion was authorised or held.
2. `Cline Debug: Dump Background Owner Correlation` — the "done without completion" owner
   decision. (Not in any bundle.)
3. `Cline Debug: Dump Background Job Liveness Authority` — which jobs were live, terminal,
   held or consumed.
4. `ClineMM: Report Task Problem` — `coverage.json` gives a per-blocking-job verdict.

**This is the best-covered symptom in the current surface**, because the completion
barrier, the state writers and the continuation events are all in the bundle.

### Background jobs not expiring

1. `Cline Debug: Dump Background Job Liveness Authority` — the liveness verdicts **and**
   the provenance file.
2. `Cline Debug: Dump Background Owner Correlation` — the owner decision.
3. `Cline Debug: Dump Completion Incident Bundle` — the continuation events.

**No bundle contains background-liveness or background-owner evidence.** Steps 1 and 2 are
mandatory; there is no shortcut.

### Cancel or resume malfunction

1. `Cline Debug: Dump Cancel Liveness Diagnostic` — the cancel-liveness counters.
2. `Cline Debug: Dump Lifecycle Clear` — the clear reason.
3. `Cline Debug: Dump Completion Incident Bundle` — the causal timeline and the state
   writers.
4. `ClineMM: Report Task Problem` — the incident ZIP.

**Limitation:** the cancel-liveness and lifecycle-clear collectors are **counter-only** and
carry no task identity. They can tell you *that* a cancel was late or that a clear
happened; they cannot tell you *which task* it happened to. The bundle's state-writer
records are what carry the per-task attribution.

### Extension-host hotloop

1. `Cline Debug: Dump Extension Host Hotloop Diagnostic` — the counters.
2. `Cline Debug: Dump Latency Trace` — the latency events.

**Neither is in any bundle**, and neither carries a task identity. This symptom is only
diagnosable by running two extra commands, and the counters are session-scoped.

### Slow model or compaction behaviour

1. `Cline Debug: Dump Model Behavior Trace` — the provider-side behaviour.
2. `Cline Debug: Dump Latency Trace` — the latency events.

**This is the weakest-covered symptom.** The provider-request capture exists and is
enabled in dogfood, but it has **no registered dump command** and is not in any bundle, so
the provider domain is effectively operator-unreachable beyond the model behavior trace.
**No sufficient single-artifact procedure exists.**

---

## Privacy and retention

### Local storage

**All** diagnostic evidence is written to the local filesystem. There is:

- **no network transmission** on the incident export path — the export module contains no
  `fetch`, no `axios` and no `http(s)` URL, and this is asserted by an executable test;
- **no network transmission** on the bundle path — it is a local directory write;
- **no automatic upload** of any diagnostic artifact.

The only artifact that leaves the machine is the ZIP you explicitly choose to save and
attach somewhere yourself.

### Data sensitivity

What the diagnostics are designed to carry:

- causal **identities** (session id, task id, epoch, barrier id, coordinator instance id,
  extension-host instance id, writer id, job id);
- **verdicts and counters** (authorise / hold / fail, cardinality, liveness, coverage);
- **phase names and stage names**;
- **build identity** and its provenance verification status.

What they are designed **not** to carry:

| Excluded | Enforced by |
|---|---|
| Command bodies and command text | the AICE exporter's field selection |
| stdout / stderr | the AICE exporter's field selection |
| Environment variables | the AICE exporter's field selection |
| API keys and secrets | the AICE exporter's field selection |
| Model prompts and responses | the AICE exporter's field selection |
| Raw tool-call payloads | the AICE exporter's field selection |
| Workspace file contents | the AICE exporter's field selection |
| Absolute filesystem paths | the AICE exporter's field selection |
| Git remote URLs | the AICE exporter's field selection |
| Authentication material | the AICE exporter's field selection |

The bundle path is governed by its own contract: it carries identities, predicate values,
counts and phase names, and never prompt text, credentials, command output, tool arguments
or raw provider payloads.

**One caveat worth knowing:** the `model-behavior-trace` collector is model-*agnostic* by
design, and the `provider-request-capture` collector can carry provider payloads
(`DOGFOOD_PROVIDER_CAPTURE_MODE_DEFAULT` is `"full"` in dogfood). Neither is a member of
either aggregate export, so neither reaches an exported artifact — but both write to the
local disk.

### Redaction

Redaction is **field selection at export time**, not a post-hoc scrub. The exporter chooses
which fields become part of the artifact; the excluded values are never serialised in the
first place. The published exclusion list is in the ZIP's `manifest.json` under
`privacy.excluded`.

### Retention and eviction

| Store | Bound | Eviction |
|---|---|---|
| Retained incidents | **4** incidents | oldest-first |
| A single incident | **2 MiB** | an overrun is **refused explicitly**, not silently truncated |
| All incidents together | **12 MiB** | oldest-first |
| Reconciliation jobs per incident | **128** | bounded |
| Reconciliation attempts per job recorded | **32** | bounded |
| The exported ZIP | **8 MiB** | the write is refused if exceeded |
| The causal flight recorder | per-capsule and global record bounds, plus a capsule cap | oldest-first; **anomalous capsules are evicted last**; every eviction is **counted** and reported in the bundle manifest |
| The reconciliation diagnostic ring | **512** records | ring eviction with an explicit `CAPACITY_EXCEEDED` reason |

**Loss is reported, never hidden.** The bundle manifest carries `droppedRecords` with
`evictedCapsules`, `evictedRecords`, `checkpointTruncatedCapsules`,
`checkpointTruncatedRecords`, `failedCheckpoints` and an `evidenceLoss` flag. The incident
ZIP carries `coverage.json` with a per-blocking-job verdict in which every unobserved
value is `NOT_OBSERVED` — never inferred, never presented as a successful observation.

### Export behaviour

The export is **non-destructive**. Dumps never clear their recorders; the repo-wide
convention is "dump != clear". A failed export preserves everything that was captured —
verified by an executable control in which a write failure leaves the incident intact with
the same id and the same observation count.

### Explicit deletion

`ClineMM: Delete Retained Incident Reports` removes **every** retained incident, from
memory **and** from disk. It asks for confirmation first. It is **irreversible**.

The only other destructive operation is
`Cline Debug: Clear TaskHeader Selector Input Diagnostic`, which truncates that one
collector's file.

### Existing network transmission behaviour

**None**, for every diagnostic artifact described on this page. The diagnostic surface is
local-first by construction.

---

## Where everything is written

`<globalStorage>` below is the extension's global storage directory. On Linux and macOS
this is under the VS Code user-data directory; on Windows under `%APPDATA%\Code\User\
globalStorage\<publisher>.<extension>`. The **Output panel of the extension** logs the
absolute path of every artifact it writes.

| Artifact | Location |
|---|---|
| The incident ZIP | wherever you chose in the Save dialog |
| The incident store (retained incidents) | `<globalStorage>/completion-incidents/<incidentId>/incident.json` plus `index.json` |
| The completion incident bundle | `<globalStorage>/completion-incident-<timestamp>/` |
| Model behavior trace | `<globalStorage>/model-behavior-trace.jsonl` |
| SDK abort-cause snapshots | `<globalStorage>/sdk-abort-cause-snapshots.json` |
| Latency trace | `<globalStorage>/roundc-latency-trace.json` |
| Post-terminal authority | `<globalStorage>/post-terminal-authority-diagnostic-extension.jsonl` and `…-webview.jsonl` |
| Turn-state writer provenance | `<globalStorage>/turn-state-writer-provenance.jsonl` |
| BCB observation-unavailable capture | `<globalStorage>/bcb-observation-unavailable-capture.jsonl` |
| W carrier trace | `<globalStorage>/w-carrier-trace.jsonl` |
| Host ownership diagnostic | `<globalStorage>/host-ownership-diagnostic.jsonl` |
| Task-header selector input | `<globalStorage>/task-header-selector-input-capture.jsonl` |
| Background owner correlation | `<globalStorage>/background-owner-correlation.jsonl` |
| Background job liveness authority | `<globalStorage>/background-job-liveness-authority.jsonl` and `…-authority.provenance.json` |
| Continuation cardinality authority | `<globalStorage>/continuation-cardinality-authority.jsonl` and `…-authority.counters.json` |
| Elm authority counters | `<globalStorage>/completion-authority-elm-authority.counters.json` |
| Continuation delivery counters | `<globalStorage>/completion-continuation-delivery.counters.json` |
| Continuation upstream counters | `<globalStorage>/completion-continuation-upstream.counters.json` |
| Extension-host hotloop | `<globalStorage>/extension-host-hotloop-diagnostic.json` |
| Cancel liveness | `<globalStorage>/cancel-liveness-diagnostic.json` |
| Lifecycle clear | `<globalStorage>/lifecycle-clear.counters.json` |
| MYC prime live diagnostic | `<globalStorage>/myc-prime-live.counters.json` |

The shared file-backed storage (`~/.cline/data/`) holds the global state, the secrets, the
task history and the per-workspace state. It is separate from the diagnostic artifacts
above.

---

## Related documents

- The reconnaissance evidence behind this document:
  `docs/acts/ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01/`
  - `diagnostic-inventory.json` — the machine-readable inventory of every command and
    collector.
  - `activation-retention-matrix.md` — the activation ladder, the retention bounds and the
    executable negative-control results.
  - `evidence-coverage-matrix.md` — the AICE-versus-CIFR comparison and the thirteen-domain
    evidence coverage matrix.
  - `command-disposition.md` — the proposed consolidation of the Command Palette surface.
- The dogfood integration protocol:
  `docs/acts/ACT-CLINEMM-MAIN-INTEGRATION-AND-CLOSURE-PROTOCOL-V1-DOGFOOD01.md`.
