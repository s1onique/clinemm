# ClineMM Diagnostics — Operator Reference

**Status:** describes the **actual current behaviour** of ClineMM's diagnostic surface after
the TEL-02 flight-recorder consolidation **and its CORRECTION-01** (the complete manual
seal, strict incident identity, and a functional operator path).

This document is the canonical operator reference for capturing diagnostic evidence from
ClineMM.

> **Read this first.** One click captures and preserves an incident; one further action
> exposes or exports it. The bug button **does** capture: it seals the applicable
> observations, persists them, and tells you truthfully what happened. See
> [Quick start](#quick-start) and
> [What the bug button actually does](#what-the-bug-button-actually-does).

---

## Contents

- [Quick start](#quick-start)
- [What the bug button actually does](#what-the-bug-button-actually-does)
- [What the manual seal contains](#what-the-manual-seal-contains)
- [Diagnostic catalog](#diagnostic-catalog)
- [Dogfood mode](#dogfood-mode)
- [Incident exports](#incident-exports)
- [Symptom-oriented guide](#symptom-oriented-guide)
- [Privacy and retention](#privacy-and-retention)
- [Where everything is written](#where-everything-is-written)
- [Remaining unobservable boundaries](#remaining-unobservable-boundaries)

---

## Quick start

### Reporting a broken task

1. **Press the bug button** in the task header (the bug icon), or run
   `ClineMM: Capture Task Incident` from the Command Palette.
2. **The incident is captured and persisted.** There is **no preview dialog and no Save
   dialog** on this path — the click preserves the evidence. The button then tells you
   truthfully what happened:
   - `Capture retained (<incidentId>)` — the incident is durable on disk.
   - `Capture retained with gaps (<incidentId>)` — durable, but some diagnostic sources had
     no records for this subject.
   - `Capture failed: <reason>` — the evidence is **not** durable. Nothing is claimed that
     did not happen.
3. **Verify it was retained.** Run `ClineMM: Open Diagnostics` and pick **Latest retained
   incident**. The entry shows the incident id, the subject, the trigger and the phase.
   **Latest** is the **chronologically newest** retained incident.
4. **Act on it.** Selecting an incident offers its actions **immediately** — *Export this
   incident*, *Reveal its retained location*, *Inspect its retained evidence* and *Copy its
   privacy-safe summary* — without reopening the menu. *Export this incident* writes the
   single canonical **ZIP** to a destination you choose.
5. **Provide the artifact** for investigation.

The same menu reaches the **specialized traces** and the **activation settings** as real
submenus: every legacy diagnostic command is invoked from there, so nothing in this page
requires a hidden Command Palette entry.

**A manual report never depends on a prior automatic incident.** You do not need the
extension to have detected a completion hold first: your click seals whatever evidence the
armed collectors hold for the subject you were looking at.

### What to capture BEFORE you resume, cancel or reload

The evidence is in-memory until it is persisted, and several collectors are reset by a
reload. **Before you resume, cancel, switch tasks or reload the extension, run these
commands:**

Every legacy dump command below is **hidden from the Command Palette**. It is reached
through the **diagnostics submenu**, which invokes the existing registered command:

`ClineMM: Open Diagnostics` → **Specialized traces** → pick the trace.

| Order | Where | What it collects | Why |
|---|---|---|---|
| 1 | Specialized traces → *Completion incident bundle* | The causal timeline, the state writers, the continuation events and the presentation records. | This is the **richest** artifact, and the only one containing the **presentation** evidence. |
| 2 | Specialized traces → *Background job liveness authority* | Which background jobs were live, terminal, held or consumed. | Not in any bundle. |
| 3 | Specialized traces → *Background owner correlation* | The owner decision at the "done without completion" boundary. | Not in any bundle. |
| 4 | Specialized traces → *Completion continuation delivery* | Whether a continuation was scheduled, dispatched and accepted. | Not in any bundle. |
| 5 | Specialized traces → *Completion continuation upstream* | The upstream discriminator counters (U0..U11). | Not in any bundle. |
| 6 | Specialized traces → *Model behavior trace* | The provider-side behaviour. | The only provider-side evidence reachable by an operator. |
| 7 | Specialized traces → *Lifecycle clear* | Whether and why the task lifecycle was cleared. | Not in any bundle. |
| 8 | `ClineMM: Capture Task Incident` | Captures and persists the incident for the subject you were looking at. | **Do it FIRST** — it is the one step that preserves the incident itself. |
| 9 | `ClineMM: Open Diagnostics` → the incident → *Export this incident* | The canonical incident ZIP. | Do it **last**, because it is the only step that can fail for lack of evidence. |

> **The incident is now one command; the full reconstruction is still several.** The
> reconciliation of the bundle and the individual dumps remains manual. That is the central
> limitation of the current diagnostic surface.

### Where to find the resulting artifacts

All artifacts are written **locally**, under the extension's global storage directory.
Nothing is uploaded. See [Where everything is written](#where-everything-is-written).

- The **ZIP** goes wherever you chose in the Save dialog.
- The **bundle** and every **individual dump** go into the global storage directory.

### How to tell whether evidence was actually collected

> **The retained incidents survive a restart.** The diagnostics menu lists the incidents
> that are **persisted** as well as the ones held in memory, so an incident captured
> before a restart is still selectable — and exportable — afterwards.

This matters, because **an empty file is not proof of a successful capture**.

| Artifact | How to tell |
|---|---|
| CIFR bundle | Open `manifest.json`. It carries `recorderCoverage.flightRecorderEnabled` and, for every source, a `status` of `available` or `unavailable` plus a `recordCount`. An `unavailable` source with `recordCount: 0` means **enabled but empty** — a real, honest distinction. |
| AICE ZIP | Open `summary.json`. It carries `observed` and `notEstablished` lists and an `evidence.classification`. A classification of `CAPTURE_INSUFFICIENT` means the incident was captured but **could not establish** the causal question. |
| AICE ZIP — per source | Open `evidence-index.json`. It carries, for **every** inventoried collector, the availability, the identity scope, the record / selected / excluded counts and the reason. A source marked `DISABLED` could not have produced a record; `ENABLED_NO_EVENTS` was armed and produced none. |
| BCB observation-unavailable dump | The extension logs `enabled=` and `recordsAtDump=` before writing the file. |
| Most other individual dumps | **No annotation.** An empty JSONL is indistinguishable from a disabled collector. Do not read emptiness as a finding — read `evidence-index.json` instead. |
| Counter-only dumps | **No annotation.** A counter of `0` is indistinguishable from a collector that was never armed. |

---

## What the bug button actually does

The bug button in the task header is `ReportTaskProblemButton`
(`apps/vscode/webview-ui/src/components/chat/task-header/buttons/ReportTaskProblemButton.tsx`).
It sends a **narrow, diagnostic-only request** to the extension host carrying the subject the
operator was looking at **at click time**.

**The full chain:**

```
bug button (webview)
  -> UiServiceClient.reportTaskProblem({ observedTaskId })   [the CLICK-TIME subject; no path]
  -> reportTaskProblem(controller)                            [src/core/controller/ui/reportTaskProblem.ts]
  -> captureManualIncident({ operatorObservedTaskId, hostResolvedTaskId, persist })
       -> sealManualEvidence(subject)                         [COPIES the COMPLETE canonical inventory NOW]
       -> captureManualIncident -> retain in memory           [the SAME bounded snapshot]
       -> persistAutomaticIncident(...)                       [bounded local store]
  -> ReportTaskProblemResponse { status, incidentId, message }
```

**Four facts an operator must know:**

1. **It captures; it does not export.** The click seals a **copy** of the applicable
   observations, retains the incident and persists it. The export is a **separate, later**
   action (`ClineMM: Open Diagnostics` → *Export selected incident*).
2. **The subject is the one you were looking at.** The request carries the click-time
   subject. The host resolves its own active task independently; if the two **disagree** the
   mismatch is **preserved and reported** — the evidence is scoped against the subject you
   observed and the incident records `subjectMismatch`. The host never silently substitutes
   its current task for yours.
3. **The evidence is frozen at the capture boundary.** The sealed copy is taken **before**
   any dialog. A later recorder mutation, eviction or reload cannot change what the retained
   incident contains. The seal is a per-collector copy in the extension-host realm, **not** a
   cross-realm atomic snapshot, and it says so. See
   [What the manual seal contains](#what-the-manual-seal-contains).
4. **The acknowledgement is truthful and visible.** `persisted`, `partial_capture` and
   `persistence_failed` are distinct. Durable capture is acknowledged **only after**
   persistence succeeds; a failure says the capture is **not** durable and keeps the
   in-memory evidence without claiming otherwise. The acknowledgement is rendered as
   **visible text** next to the button — it does not need a hover — it names the
   **captured incident id**, and it is bound to the task it describes, so an older task's
   success is never shown as the current task's outcome.

A manual report is an **operator observation**. It does not assert that a completion hold
happened, it does not fabricate a barrier id or a blocking-job identity, and it never
depends on a prior automatic incident.

**What the ZIP contains:** `manifest.json`, `summary.json`, `coverage.json`,
`build-identity.json`, `containment-provenance.json`, `completion-timeline.jsonl`,
`phase-writers.jsonl`, `continuation-summary.json`, `reconciliation-timeline.jsonl`,
`evidence-index.json`, twelve per-source `evidence-*.jsonl` members, and `README.txt`.

**What it does NOT contain:** the raw provider request payloads. The provider-domain
evidence is **explicitly excluded**, with the reason stated in `evidence-index.json`. The
safe model-behaviour metadata **is** included. See
[Privacy and retention](#privacy-and-retention).

---

## What the manual seal contains

A **manual** incident (your click, or `ClineMM: Capture Task Incident`) freezes the
**complete canonical evidence inventory** at the capture boundary. The seal is derived
from the same inventory the export uses, so there is exactly **one** projection of a
collector and the two can never disagree.

**What the seal carries, for every canonical collector:**

| Element | What it is |
|---|---|
| Applicable records | The privacy-safe projection of the records that belong to the subject:only the fields each source's contract allows. |
| Acquisition time | When each source was read (per source, and for the inventory as a whole). |
| Activation observation | Whether that collector was **armed** at the acquisition boundary — reported separately from the availability. |
| Identity authority | The scope the evidence actually carries: `EXACT_SUBJECT`, `TASK_SCOPED`, `SESSION_SCOPED`, `HOST_SCOPED` or `IDENTITY_UNBOUND`. |
| Selected and excluded counts | How many records belonged to the subject, and how many the selection boundary excluded. |
| Known evidence loss | Whether the collector reported eviction or truncation. |
| Explicit exclusions and unavailable sources | Every source that produced no record is present with **why** — never silently absent, and never reconstructed at export time. |

**What a manual export does with it:** it reads the **retained** snapshot. It does not
consult a live recorder to populate the incident's evidence, so a record written after the
capture cannot change the artifact, and a source that was not acquired stays explicitly
unavailable.

### The automatic live-join exception

An **automatic** incident (one opened by a lifecycle boundary) is deliberately **NOT**
sealed. Its causal continuation evidence is captured *after* the incident opens, so the
export reflects the current state of the owner-matched recorders. That is the existing
automatic semantics and this correction does not change it: **the manual path is sealed,
the automatic path is live-joined.** The two are different evidence contracts and the
documentation states which is which.

### The TWL allocation telemetry member

`evidence-twl-allocation.jsonl` carries the **Task Work Ledger's** allocation accounting
for the incident's task. It is the authoritative statement of what the ledger's committed
state was at the **capture boundary**.

| Element | What it is |
|---|---|
| Committed ledger revision and schema | The exact committed state the record was projected from. The record is bound to it. |
| Allocation coverage | `tracked`, `partial` or `unavailable` — **never** a silent default. |
| Committed expiries and renewals | The committed quantum boundaries. A **committed expiry is not an explicit yield**: the two are separate namespaces, and both are reported. |
| Explicit yields | The EXPLICIT yields, in their own namespace. |
| Per-item breakdown | Per item: the charged rounds, the expiries, the renewals and the explicit yields. |
| Terminal telemetry projection | The **existing** ledger telemetry footer, carried verbatim. |
| Runtime ownerless rounds and delivery observations | The **unique** ownerless rounds and the **deliveries** the host saw, as separate numbers. |
| Runtime observation window | `binding_lifetime` — these are host-local counters over the binding's lifetime, never a task-lifetime count. |
| Ownerless-round classification caveat | The known caveat travels with the record. |

**Unavailable is never zero.** A ledger whose durable state predates the allocation
counters has an **unknown** allocation history: its counters are reported as `null` with
the coverage `unavailable`, and a ledger restored from a pre-counter state reports
`partial` — exact from the restore onward, with the earlier history unknown. An unknown
history is never rendered as a measured zero.

**The export never re-acquires it.** The record is captured with the incident and carried
in the durable artifact, so a later export shows the accounting that was **captured**, not
the ledger's state at export time. A ledger belonging to a **different** task or session is
never presented as the subject's evidence: the index reports the exclusion and says why.

---

## Diagnostic catalog

Every diagnostic mechanism that exists today. "Activation" is the condition under which the
collector records anything.

### Command Palette — diagnostic commands

**Exactly TWO primary diagnostic commands are visible in the Command Palette:**

| Command | What it does |
|---|---|
| `ClineMM: Capture Task Incident` | Captures and persists a manual incident for the active task. **No dialog.** |
| `ClineMM: Open Diagnostics` | Opens the native Quick Pick: latest retained incident, browse, the actions of a selected incident (export, reveal, inspect, copy), the specialized traces, the activation settings, and the explicit deletion. |

Every other diagnostic command below is **hidden from the Command Palette but still
registered and programmatically callable** with its original id, artifact semantics and
return value. Nothing was deleted, and no unrelated command was hidden.

**They are also reachable from the operator path.** `ClineMM: Open Diagnostics` opens a
**Specialized traces** submenu (the legacy trace dumps) and an **Activation settings**
submenu (the legacy toggles, each with its effective activation status). Both invoke the
**existing registered commands** — no new command was introduced — so no instruction on
this page requires an invisible Command Palette entry.

| Mechanism | Captures | Activation | Access | Output | Limitations |
|---|---|---|---|---|---|
| `ClineMM: Report Task Problem` | the retained incident + joined source rings | always (capture is always armed) | programmatic only (palette-hidden); the task-header bug button now **captures** | ZIP at a chosen path | Exports an existing retained incident; the bug button itself performs the capture |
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
| The automatic incident capture seam | An incident is created when the extension detects a completion hold or an equivalent lifecycle event. It is **live-joined** at export time: its causal continuation evidence is captured *after* the incident opens, so the export reflects the current state of the owner-matched recorders. |
| The manual operator capture | An incident is created by your click on the bug button / `ClineMM: Capture Task Incident`, with **no** prior automatic incident. Its evidence is **sealed (frozen) at the capture boundary**: the **complete canonical inventory** is acquired then, and a later recorder mutation, eviction or reload cannot change what the retained incident contains. Its export reads that retained snapshot. |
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
| **What it is** | A single **ZIP** built from one retained incident plus the selected source evidence. A **manual** incident contributes its **sealed** (frozen) copy; an **automatic** incident contributes the live, owner-matched join. |
| **When it is created** | The incident is created by a **capture** — automatically by the capture seam, or by your click on the bug button / `ClineMM: Capture Task Incident`. The export is a separate, later operation. |
| **Does clicking the bug button capture?** | **Yes.** It captures and persists; it does not export. |
| **Subject** | The subject you were looking at at click time. A disagreement with the host's active task is **preserved and reported** in the incident. |
| **Evidence** | The incident's own causal identity, stage/outcome verdicts, blocking-set identity, per-job coverage verdicts, the reconciliation timeline (detailed mode), the selected source evidence (`evidence-*.jsonl` plus `evidence-index.json`), the containment provenance and the build identity. |
| **Output** | A ZIP at a path the operator chooses. |
| **Privacy** | An explicit 10-item exclusion list is published in `manifest.json`: command bodies, stdout/stderr, environment variables, API keys and secrets, model prompts and responses, raw tool-call payloads, workspace file contents, absolute filesystem paths, Git remote URLs, authentication material. The raw provider request payloads are additionally **excluded by disposition** in `evidence-index.json`. |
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

**Sufficient procedure exists, and it now starts with one click.**

1. **Click the bug button** (or `ClineMM: Capture Task Incident`) — the incident is captured and
   persisted, with the subject you were looking at.
2. `ClineMM: Open Diagnostics` → **Export selected incident** — the canonical ZIP, including
   the sealed evidence and `evidence-index.json`.
3. `Cline Debug: Dump Completion Incident Bundle` — the causal timeline (was completion
   authorised or held?), the state writers (who committed the phase?), and
   `header-selection.jsonl` (**what the header actually selected**).
4. `Cline Debug: Dump Background Job Liveness Authority` — were the blocking jobs still
   alive? (Not in any bundle.)
5. `Cline Debug: Dump Completion Continuation Upstream` and
   `Cline Debug: Dump Completion Continuation Delivery` — was a continuation scheduled,
   dispatched and accepted? (Counter-only; contextual in the ZIP.)

**What this can distinguish:** legitimate handoff vs premature terminal authority;
outstanding blocking work; a lost or failed continuation *if* you also ran the two
continuation commands.

**What it cannot distinguish:** provider termination (the raw provider payloads are
excluded by the privacy contract) and a stale presentation (no publication-revision
recorder exists).

### Erroneous `Paused`

1. **Click the bug button** (or `ClineMM: Capture Task Incident`) — captured and persisted.
2. `ClineMM: Open Diagnostics` → **Export selected incident** — the canonical ZIP.
3. `Cline Debug: Dump Completion Incident Bundle` — the `completion_held` stage, the BCB
   decision predicates, the state writers' committed phase, and `header-selection.jsonl`.
4. `Cline Debug: Dump Lifecycle Clear` — was the task lifecycle cleared, and for what
   reason? (Counter-only; keeps only the **last** reason and carries **no task identity**.)
5. `Cline Debug: Dump Background Job Liveness Authority` — is background work still running?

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

The **sealed** snapshot taken at capture time obeys the same contract: it is produced by an
explicit per-source field allowlist, and a value-bearing slot (a phase, a session status, a
capture kind, an origin) is validated against its **closed set** and dropped when it is
outside it. A sealed snapshot is never a less-protected intermediate artifact.

### Exact subject versus contextual evidence

The canonical ZIP reports **availability** and **identity scope** **independently**, per
source, in `evidence-index.json`:

| Identity scope | Meaning | Sources |
|---|---|---|
| `EXACT_SUBJECT` | Bound to this incident by session + task + **epoch** (the epoch must match exactly). | completion incident flight recorder, turn-state writer provenance, BCB observation-unavailable capture, host-ownership diagnostic, post-terminal authority diagnostic |
| `TASK_SCOPED` | Bound to the same task, but the source carries **no epoch**, so it is a task-level observation and never incident-exact. | continuation-cardinality authority, model behavior trace, background-owner correlation, background-job liveness authority |
| `SESSION_SCOPED` / `HOST_SCOPED` | Counters that carry no task identity at all. **Contextual only** — no per-task attribution is manufactured for them. | Elm authority counters, completion-continuation delivery and upstream counters, CCARD counters, cancel-liveness, RoundC latency trace, lifecycle-clear, extension-host hotloop |
| `IDENTITY_UNBOUND` | The source carries **no identity**, so its records cannot satisfy exact-subject coverage. | task-header selector input |

**Availability** is reported the same way: `AVAILABLE`, `ENABLED_NO_EVENTS`, `DISABLED`,
`EVICTED`, `NOT_APPLICABLE`, `CAPTURE_FAILED`, `LIVE_UNOBSERVABLE`.

**Availability and arming are two different facts**, and the index reports both. The
availability follows the evidence that belongs to **this subject**:

| Situation | Reported |
|---|---|
| The collector holds records for this subject | `AVAILABLE`, with the selected count |
| The collector holds records, but **none of them belong to this subject** | `ENABLED_NO_EVENTS` with the reason `no_matching_records` — the absence of **matching** evidence is stated, not hidden behind a non-empty ring |
| The collector holds nothing at all and was armed | `ENABLED_NO_EVENTS` with the reason `no_records` |
| The collector was **not armed** and holds nothing | `DISABLED` with the reason `not_armed` |

A collector that is **disarmed now** but still holds records it produced while it was
armed reports those records as available evidence — the arming state is carried
separately, so a disarmed collector is never reported as if it could never have produced
anything. Unknown values stay unknown: a collector that is enabled at export time is
never claimed to have been enabled throughout the incident.

### Excluded evidence

| Source | Disposition | Reason |
|---|---|---|
| Provider request capture (raw payloads) | **excluded** | The raw provider request payloads (prompts, model responses, provider metadata) are excluded from the canonical incident ZIP by the privacy contract. The **safe model-behaviour metadata is included**. |
| Host-ownership and post-terminal-authority **records** | included, but only when those collectors are **armed** | They stay opt-in; see [Remaining unobservable boundaries](#remaining-unobservable-boundaries). |

### Retention and eviction

| Store | Bound | Eviction |
|---|---|---|
| Retained incidents | **4** incidents **in total, across the manual and the automatic stores together** | oldest-first |
| A single incident | **2 MiB** | the **oldest** retained records are dropped first and the number dropped is **reported explicitly** (`loss.incidentSnapshotTruncations`); a truncated snapshot never claims durable completeness |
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
memory **and** from disk. It asks for confirmation first. It is **irreversible**. The same
action is available in the diagnostics menu (**Delete retained incidents**), and it clears
the manual store, the automatic store and the durable store — the on-disk artifacts **and**
the durable index — so nothing stays reachable after it reports success.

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

## Remaining unobservable boundaries

These are **real gaps in what the current surface can show**. They are stated here rather
than papered over, and the canonical ZIP states each of them in `evidence-index.json`.

| Boundary | Why it is still a gap | What closes it |
|---|---|---|
| **Provider-domain termination** | The raw provider request payloads are excluded from the canonical incident ZIP by the privacy contract. The **safe** model-behaviour metadata (events, evidence boundaries, numeric facts) **is** included, but it cannot carry the provider's own prompt or response. | An opt-in, explicitly-confirmed provider-domain capture — outside the standard ZIP. |
| **Host-ownership and post-terminal-authority records** | Both collectors stay **opt-in**. Their arming is re-derived from the workspace toggle (and, for post-terminal authority, the `CLINEMM_PTAD` opt-in) on every state post, so a default arming would override the operator's own toggle. When they are not armed, the ZIP reports them `DISABLED` with the reason. | Arm the collector (its toggle) before the incident. The gap is then visible as `AVAILABLE` instead of `DISABLED`. |
| **The captured epoch of a manual report** | A manual click seals the evidence that exists **now**. It does not assert which execution epoch produced it, so the manual incident's epoch is `UNOBSERVED`. The evidence is **retained** under its weaker, truthful scope (`TASK_SCOPED`) rather than discarded — it is never labelled `EXACT_SUBJECT`. | An automatic lifecycle incident, which carries the authoritative epoch. |
| **A cross-realm atomic snapshot** | The seal copies each collector ring independently in the extension-host realm. Two rings can therefore disagree by a few milliseconds. The boundary is stated in the sealed payload itself. | Nothing in the current architecture; it is a stated property, not a defect. |
| **The lifecycle cause itself** | The capture preserves **what was observed**. It does not establish *why* a lifecycle invariant was violated, and no capture of any kind can. | The causal qualification work (TEL-03), which is a separate investigation. |

---

## Related documents

- **Historical evidence (TEL-01).** The reconnaissance evidence behind this document is
  preserved as historical evidence, unchanged:
  `docs/acts/ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01/`
  - `diagnostic-inventory.json` — the machine-readable inventory of every command and
    collector.
  - `activation-retention-matrix.md` — the activation ladder, the retention bounds and the
    executable negative-control results.
  - `evidence-coverage-matrix.md` — the AICE-versus-CIFR comparison and the thirteen-domain
    evidence coverage matrix.
  - `command-disposition.md` — the proposed consolidation of the Command Palette surface.

  Its statements about the bug button (that it could not capture) described the
  **pre-consolidation** behaviour and are **historical**, not current. This page is the
  current behaviour.
- The dogfood integration protocol:
  `docs/acts/ACT-CLINEMM-MAIN-INTEGRATION-AND-CLOSURE-PROTOCOL-V1-DOGFOOD01.md`.
