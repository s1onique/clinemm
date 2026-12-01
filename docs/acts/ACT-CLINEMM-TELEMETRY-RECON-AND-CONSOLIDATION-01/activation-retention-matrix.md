# ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01 — W2: Activation and Retention Matrix

**ENTRY_HEAD:** `2128a66ac45cacf49a2ccdae7a008dbdb748511f` (branch `main`)
**Scope:** the diagnostic activation ladder, the retention/eviction boundaries, and the
operator's ability to distinguish the *absence* of evidence from its *loss*.

This document describes **actual current behaviour**. It is derived from the ENTRY_HEAD
source and corroborated by the executable witness
(`apps/vscode/src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts`).

---

## 1. The activation ladder

Every diagnostic capability passes through seven distinct gates. A capability that is
merely *implemented* is not *enabled*; a capability that is *enabled* is not necessarily
*receiving events*; and *receiving events* is not *retained*, *selected*, *exported* or
*reachable by the operator*.

| # | Gate | Question it answers |
|---|---|---|
| 1 | **IMPLEMENTED** | Does the recorder exist in the source tree? |
| 2 | **REGISTERED** | Is there a command / RPC / capture call wired to it? |
| 3 | **ENABLED** | Is the seam armed at runtime? |
| 4 | **RECEIVING** | Do relevant production events actually arrive at it? |
| 5 | **RETAINING** | Are the events kept (and not immediately evicted)? |
| 6 | **SELECTED** | Does the exporter pick those events for the subject? |
| 7 | **REACHABLE** | Can the operator obtain the exported artifact? |

The matrix below marks each collector against all seven gates.

Legend: `Y` = gate satisfied; `N` = gate not satisfied; `PARTIAL` = satisfied only for a
subset of the relevant events; `n/a` = gate not applicable to this collector.

---

## 2. Collector activation matrix

| Collector | 1 Impl | 2 Reg | 3 Enabled (public) | 3 Enabled (dogfood) | 4 Receiving | 5 Retaining | 6 Selected by AICE | 6 Selected by CIFR | 7 Reachable | Reachable artifact |
|---|---|---|---|---|---|---|---|---|---|---|
| `automatic-incident-capture` | Y | Y | **Y (minimal)** | **Y (detailed)** | PARTIAL | Y | **Y** | n/a | Y | AICE ZIP |
| `reconciliation-diagnostic-capture` | Y | Y | N (opt-in only) | Y | PARTIAL | Y | **Y (detailed only)** | n/a | Y | AICE ZIP |
| `automatic-incident-containment-provenance` | Y | Y | Y | Y | PARTIAL | Y | **Y** | n/a | Y | AICE ZIP |
| `completion-incident-flight-recorder` | Y | Y | N | Y | PARTIAL | Y | n/a | **Y** | Y | CIFR bundle |
| `turn-state-writer-provenance` | Y | Y | N | PARTIAL | PARTIAL | Y | **Y** | **Y** | Y | AICE + CIFR + individual |
| `bcb-observation-unavailable-capture` | Y | Y | N | Y | PARTIAL | Y | n/a | **Y** | Y | CIFR + individual |
| `continuation-cardinality-authority` | Y | Y | N | Y | PARTIAL | Y | n/a | **Y** | Y | CIFR + individual |
| `task-header-selector-input-capture` | Y | Y | N | Y | PARTIAL | Y | n/a | **Y** | Y | CIFR + individual |
| `completion-authority-elm-authority` | Y | Y | **Y** | Y | PARTIAL | Y (counters) | n/a | n/a | Y | individual only |
| `completion-continuation-delivery` | Y | Y | N | Y | PARTIAL | Y (counters) | n/a | n/a | Y | individual only |
| `completion-continuation-upstream` | Y | Y | N | Y | PARTIAL | Y (counters) | n/a | n/a | Y | individual only |
| `background-owner-correlation` | Y | Y | N | Y | PARTIAL | Y | n/a | n/a | Y | individual only |
| `background-job-liveness-authority` | Y | Y | N | Y | PARTIAL | Y | n/a | n/a | Y | individual only |
| `model-behavior-trace` | Y | Y | N | Y | PARTIAL | Y | n/a | n/a | Y | individual only |
| `roundc-latency-trace` | Y | Y | N | Y | PARTIAL | Y | n/a | n/a | Y | individual only |
| `w-carrier-trace` | Y | Y | N | Y | PARTIAL | Y | n/a | n/a | Y | individual only |
| `extension-host-hotloop-diagnostic` | Y | Y | N | Y | PARTIAL | Y (counters) | n/a | n/a | Y | individual only |
| `cancel-liveness-diagnostic` | Y | Y | N | Y | PARTIAL | Y (counters) | n/a | n/a | Y | individual only |
| `lifecycle-clear-recorder` | Y | Y | N | Y | PARTIAL | Y (last reason) | n/a | n/a | Y | individual only |
| `myc-prime-live-diag` | Y | Y | N | Y | PARTIAL | Y (counters) | n/a | n/a | Y | individual only |
| `host-ownership-diagnostic` | Y | Y | N | **N** | n/a | Y | n/a | n/a | Y | individual only |
| `post-terminal-authority-diagnostic` | Y | Y | N | **N** | n/a | Y | n/a | n/a | Y | individual only |
| `provider-request-capture` | Y | **N** | N | Y | PARTIAL | Y (cleanup-on) | n/a | n/a | **N** | no dump command |

### 2.1 Consequences of the matrix

1. **No collector is a member of BOTH exporters.** AICE and CIFR partition the collector
   set. Every diagnostic command the operator runs by hand covers a collector that
   **neither** aggregate export contains.
2. **In dogfood mode, 21 of the 23 collectors are enabled.** The two exceptions are
   `host-ownership-diagnostic` and `post-terminal-authority-diagnostic`, both of which are
   workspace-toggle only and are **never** armed by the dogfood profile. A third
   collector, `provider-request-capture`, is enabled in dogfood but has **no registered
   dump command**, so the provider domain is enabled yet operator-unreachable.
3. **The operator must currently run between 1 and 19 separate commands** to obtain the
   full picture for one symptom, then correlate the results by hand.
4. **`automatic-incident-capture` is the only collector armed in the public build.** The
   public build therefore has a working incident path but **no** corroborating evidence:
   its incident summary classifies itself `CAPTURE_INSUFFICIENT` when the corroborating
   domains are unavailable.

---

## 3. Activation precedence

| Collector | Precedence chain (highest first) |
|---|---|
| `automatic-incident-capture` | always armed; **depth** = `detailed` if dogfood OR user opt-in, else `minimal` |
| `reconciliation-diagnostic-capture` | dogfood OR user opt-in (AICE01-CORRECTION01 P1-2) |
| `turn-state-writer-provenance` | env `CLINEMM_DIAG_TURNSTATE_WRITER_PROVENANCE` > workspace toggle > dogfood profile |
| `task-header-selector-input-capture` | env `CLINEMM_DIAG_TASKHEADER_SELECTOR_INPUT_V1` > dogfood profile |
| `w-carrier-trace` | env `CLINEMM_W_TRACE` > dogfood profile |
| `myc-prime-live-diag` | env `CLINEMM_MYC_PRIME_DIAG` > dogfood profile |
| `model-behavior-trace` | workspace toggle > dogfood profile |
| `bcb-observation-unavailable-capture` | workspace toggle > dogfood profile |
| `host-ownership-diagnostic` | workspace toggle only (default off) |
| `post-terminal-authority-diagnostic` | workspace toggle only (default off) |
| `extension-host-hotloop-diagnostic` | env `CLINEMM_DIAG_HOTLOOP_DIAGNOSTIC` / `CLINEMM_DIAG_HOTLOOP_QUEUE_LOG` > dogfood profile |
| all other dogfood-only collectors | dogfood profile only (no env, no workspace override) |

**Runtime profile resolution** (`apps/vscode/src/sdk/dogfood-runtime-profile.ts`):
`CLINEMM_RUNTIME_PROFILE=dogfood` -> dogfood; unset / empty / **anything else** -> public.
The resolver is **fail-closed**: an unexpected value never enables a diagnostic.

### 3.1 Runtime-change semantics

| Change | Effect on existing evidence | Effect on future evidence |
|---|---|---|
| Toggle a collector OFF | **Preserved** (the toggle message states this explicitly) | No longer recorded |
| Toggle a collector ON | - | Recorded from the next event |
| Toggle detailed local diagnostics | **Preserved** | Depth changes for future captures only |
| Extension-host restart / reload | Persisted incidents restored via `restoreAutomaticIncidents()`; a corrupt artifact is reported and skipped | Ring collectors reset (in-memory) |
| Task switch | Incidents are retained across the switch (bounded to 4) | - |
| Task lifecycle clear | The in-memory incident is dropped (see §6, control "task lifecycle change") | - |

---

## 4. Retention and eviction boundaries

### 4.1 The automatic incident store (AICE)

| Bound | Value | Source |
|---|---|---|
| Retained incidents | **4** | `MAX_RETAINED_ANOMALOUS_INCIDENTS` |
| Per-incident bytes | **2 MiB** | `MAX_INCIDENT_BYTES` |
| Total incident bytes | **12 MiB** | `MAX_TOTAL_INCIDENT_BYTES` |
| Reconciliation jobs per incident | **128** | `MAX_RECONCILIATION_JOBS_PER_INCIDENT` |
| Reconciliation attempts per job recorded | **32** | `MAX_RECONCILIATION_ATTEMPTS_PER_JOB_RECORDED` |
| Export archive bytes | **8 MiB** | `MAX_EXPORT_ARCHIVE_BYTES` |

Eviction: **oldest-first incident eviction** beyond 4 retained incidents. A byte-cap
overrun is refused explicitly rather than silently truncated. A dump never clears.

On-disk location: `<globalStorageUri>/completion-incidents/<incidentId>/incident.json`
plus an `index.json`.

### 4.2 The completion incident flight recorder (CIFR)

Per-capsule record bound **and** a global record bound, plus a global capsule cap.
Eviction order is **oldest-first**; **ANOMALOUS capsules are evicted LAST**. Every
eviction is **counted** (`evictedCapsules` / `evictedRecords`) and reported in the CIFR
`manifest.json` under `droppedRecords`. Checkpoint truncation is reported separately as
`checkpointTruncatedCapsules` / `checkpointTruncatedRecords`.

**Consequence:** a truncated capture is never presented as a complete capture.

### 4.3 The reconciliation diagnostic ring

`DEFAULT_RING_CAPACITY = 512` records, with an explicit `CAPACITY_EXCEEDED` reason.

### 4.4 The bounded ring collectors

Most remaining collectors use a bounded ring whose exact numeric bound was **not
established at ENTRY_HEAD** for every collector; the inventory records those as `UNKNOWN`
rather than inventing a value. Where the bound IS surfaced to the operator it is surfaced
honestly:

| Collector | How truncation is surfaced |
|---|---|
| `model-behavior-trace` | `truncated` flag + `droppedCount` in the dump result |
| `roundc-latency-trace` | a `truncation.truncated` block carried verbatim in the artifact |
| `bcb-observation-unavailable-capture` | `enabled=` and `recordsAtDump=` annotation in the operator message |
| `completion-incident-flight-recorder` | counted evictions in the CIFR manifest |

---

## 5. Can the operator distinguish an empty dump from a disabled collector?

This is the load-bearing honesty question of the ACT. The answer is **collector-specific**
and, for most collectors, **NO**.

| Collector | Distinguishable? | Mechanism |
|---|---|---|
| `bcb-observation-unavailable-capture` | **YES** | The dump handler reports `enabled=` and `recordsAtDump=` before writing the file. |
| `completion-incident-flight-recorder` | **YES** | The CIFR manifest reports `recorderCoverage.flightRecorderEnabled` **and** a per-source `status: available \| unavailable` with `recordCount`. |
| `model-behavior-trace` | PARTIAL | The message reports `NO_CAPTURE`; the FILE carries no enabled annotation. |
| `w-carrier-trace` | PARTIAL | The message distinguishes an empty buffer; the FILE carries no enabled annotation. |
| `turn-state-writer-provenance` | **NO** | An empty JSONL is written with no annotation. |
| `task-header-selector-input-capture` | **NO** | An empty JSONL is written with no annotation. |
| `continuation-cardinality-authority` | PARTIAL | The ring file and the counters file are separate, so an empty ring beside live counters is distinguishable. |
| `background-owner-correlation` | **NO** | An empty JSONL is written with no annotation. |
| `background-job-liveness-authority` | **NO** | An empty JSONL is written with no annotation. |
| all counter-only collectors | **NO** | A counter of `0` is indistinguishable from a collector that was never armed. |
| `host-ownership-diagnostic` | **NO** | - |
| `post-terminal-authority-diagnostic` | **NO** | - |

**Verified executable witness:** the control *"enabled but empty collector"* in
`apps/vscode/src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts` proves that the
CIFR manifest reports `flightRecorderEnabled: true` with `recordCount: 0` and a per-source
`status: "unavailable"` - i.e. an empty capture is explicitly distinguishable from a
disabled one **for the CIFR sources**. The same control proves that the AICE store
simultaneously reports **no incident at all** (`no_incident`), which is a *different* and
distinguishable outcome.

**Conclusion:** for the 12 collectors that produce a bare file with no annotation, a file
being created is **not** evidence that the collector was enabled. The ACT's warning -
"do not classify an empty dump as successful evidence collection merely because a file was
created" - is a **real, live** risk on 12 of the 23 collectors.

---

## 6. Executable negative-control results (W4.3)

All controls are executed in
`apps/vscode/src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts`.
Evidence class: `SYNTHETIC_REAL` (synthetic stimulus through real production seams).

| Control | Observed behaviour | Verdict |
|---|---|---|
| **Different task** | `status: "no_incident"`; message `"No retained incident matches the current task. Select one of the retained incidents."`; **no file written**. The foreign task's evidence is **excluded**, and the message is *distinguishable* from the "no incident at all" variant. | **PASS** |
| **Same task, different epoch** | The task-scoped lookup returns the **LATEST** epoch (`epoch + 1`), never an older epoch. | **PASS** - no fabricated exact-epoch attribution, but see §7. |
| **Delayed export** | The subject `incidentId` is **stable** across a delayed re-export while no newer incident exists. | **PASS** (bounded - see §7) |
| **Disabled collector** | The capture seam is a no-op: **no incident exists** -> `no_incident`. Meanwhile the CIFR recorder still carries the record, so the absence is attributable to the *seam*, not to the whole surface. | **PASS** |
| **Enabled but empty collector** | CIFR manifest: `flightRecorderEnabled: true`, `recordCount: 0`, per-source `status: "unavailable"`. | **PASS** (for CIFR sources only - see §5) |
| **Export failure** | A genuine write failure (parent path is a regular file -> `ENOTDIR`) yields `status: "failed"`, an error is reported, **no** file is created - and the **captured incident survives intact** (same `incidentId`, same observation count). | **PASS** - export is non-destructive |
| **Task lifecycle change** | After the in-memory store is cleared, the export yields `status: "no_incident"` - **even though the persisted on-disk artifact may still exist**. | **COUNTEREXAMPLE** - see §7 |

---

## 7. Localized evidence deficiencies

| ID | Severity | Deficiency | Evidence |
|---|---|---|---|
| **D-1** | **P1** | The export resolves its subject through the **in-memory** incident store (`getAutomaticIncidentForTask`), not the persisted store. A cleared in-memory store makes the retained on-disk incident **unreachable** through the operator path, so "availability independent of subsequent task lifecycle changes" is **NOT** satisfied today. | W4.3 control "task lifecycle change" |
| **D-2** | **P1** | The export subject is the **mutable active task** (`controller.task?.taskId`), not the task the operator was *observing*. A task switch between the click and the resolution can change the exported subject. | Source: `apps/vscode/src/core/controller/ui/reportTaskProblem.ts:66` and `apps/vscode/src/extension.ts:1528` |
| **D-3** | **P1** | Manual reporting **never captures**. With no retained incident the flow reports `no_incident` and writes nothing. The operator's "report a broken task" action cannot bootstrap evidence. | W4.2 |
| **D-4** | **P1** | AICE and CIFR **partition** the collector set. Neither aggregate export contains the provider, continuation-delivery, continuation-upstream, background-owner, background-liveness, host-ownership, hotloop, cancel-liveness, lifecycle-clear or performance evidence. | W4.4 `domainComparison`; §2.1 |
| **D-5** | **P1** | The **presentation** and **publication** domains are reachable only through CIFR, and only because `task-header-selector-input-capture` is a CIFR member. They are absent from the AICE ZIP entirely. | W4.4 specimen: AICE has no header-selection member; CIFR does |
| **D-6** | **P1** | CIFR applies **no task filter**: the bundle carries records for *every* retained capsule, including foreign tasks. A bundle for one symptom can therefore contain another task's evidence, and only `incident-summaries.json` separates them. | W4.4: `foreignTaskRecordCount: 1` alongside `subjectRecordCount: 2` |
| **D-7** | **P2** | AICE's `completion-timeline.jsonl` carried **1** record where CIFR's `barrier-timeline.jsonl` carried **3** for the same subject. The aggregate incident export **loses** causal-timeline records relative to the bundle. | W4.4 specimen `recordCounts` |
| **D-8** | **P2** | 12 of 23 collectors write a bare file with no enabled/empty annotation, so an empty dump is not attributable. | §5 |
| **D-9** | **P2** | `provider-request-capture` is enabled in dogfood but has **no registered dump command**, so the provider domain is not operator-reachable at all. | §2 matrix |
| **D-10** | **P2** | `cline.debug.clearTaskHeaderSelectorInputDiagnostic` is the only destructive diagnostic command; it is the sole exception to the repo-wide "dump != clear" contract. | `apps/vscode/src/extension.ts:1739` |

---

## 8. What the operator must do today

For one symptom, the current operator workflow is:

1. Press the bug button (or run `cline.reportTaskProblem`) -> an **AICE ZIP**, but only if an
   automatic incident was already retained.
2. Run `cline.debug.dumpCompletionIncidentBundle` -> a **CIFR bundle** with the causal
   timeline, the state writers, the continuation events and the presentation records.
3. Run between **1 and 19 further individual dump commands**, depending on the symptom,
   for the provider, delivery, background, ownership, performance and lifecycle domains.
4. Correlate the artifacts **by hand**.

No artifact contains all of this. The reconciliation of the individual artifacts is the
operator's job, and it is exactly the work the task-header bug button is supposed to
remove.
