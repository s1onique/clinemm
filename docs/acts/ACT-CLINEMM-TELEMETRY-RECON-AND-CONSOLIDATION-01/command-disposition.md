# ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01 — W7: Diagnostic Command and Collector Disposition

**ENTRY_HEAD:** `2128a66ac45cacf49a2ccdae7a008dbdb748511f`
**Basis:** the W1 inventory (`diagnostic-inventory.json`), the W2 activation matrix, the W3/W5/W6
evidence coverage matrix, and the W4 executable specimens.

This is a **proposal**, not an implementation. No production command, collector or activation
setting is changed by this ACT.

---

## 1. Duplication classified at four levels

| Level | Question | Finding |
|---|---|---|
| **1. User-facing command duplication** | Do two palette entries do the same observable thing? | **NO.** All 28 diagnostic commands are individually callable and each writes a distinct artifact. The problem is **exposure**, not duplication. |
| **2. Exporter duplication** | Are there two aggregate export paths? | **YES, PARTIAL.** AICE and CIFR are two aggregate exporters, but they **partition** the collector set — neither subsumes the other. CIFR is not a superset of AICE, nor vice versa. The duplication is in the *selection + serialization* logic, not in the exporter set. |
| **3. Serialization and selection duplication** | Is the same record serialized twice into two different shapes? | **YES — DEMONSTRATED.** Four dump commands write records that the CIFR bundle **re-serializes verbatim** from the same recorder: `turn-state-writer-provenance`, `bcb-observation-unavailable-capture`, `task-header-selector-input-capture`, `continuation-cardinality-authority`. |
| **4. Collector and evidence duplication** | Do two collectors observe the same boundary? | **NO — DEMONSTRATED.** No two collectors observe the same production boundary. They observe *different* boundaries, *different* authority levels and *different* execution identities (e.g. `completion-authority-elm-authority` is counter-only and session-scoped, while `completion-incident-flight-recorder` is per-capsule and epoch-scoped). **No collector is proposed for deletion.** |

### 1.1 The demonstrably redundant commands

Exactly **four** commands are demonstrably redundant, and the redundancy is **provable from
the source**: each one's records are re-serialized into the CIFR bundle from the *same*
recorder read API.

| Command | Collector | Redundant with | Proof |
|---|---|---|---|
| `cline.debug.dumpTurnStateWriterProvenanceDiagnostic` | `turn-state-writer-provenance` | CIFR `turn-state-writers.jsonl` | `completion-incident-bundle-runtime.ts` reads `getTurnStateWriterProvenanceRecords()` — the identical array the individual dump serializes |
| `cline.debug.dumpBcbObservationUnavailableCapture` | `bcb-observation-unavailable-capture` | CIFR `continuation-events.jsonl` | the bundle reads `getBcbObservationUnavailableCaptureRecords()` |
| `cline.debug.dumpTaskHeaderSelectorInputDiagnostic` | `task-header-selector-input-capture` | CIFR `header-selection.jsonl` | the bundle reads `getTaskHeaderSelectorInputRecords()` |
| `cline.debug.dumpContinuationCardinalityAuthority` | `continuation-cardinality-authority` | CIFR `continuation-events.jsonl` | the bundle reads `getContinuationCardinalityAuthorityCaptureRecords()` |

**These four are redundant with the bundle, not with each other.** Removing them loses
nothing *provided* the canonical export keeps the CIFR membership. All four remain callable
as hidden compatibility aliases.

---

## 2. Disposition table — the 28 diagnostic commands

| # | Command | Disposition | Palette after | Reason |
|---|---|---|---|---|
| 1 | `cline.reportTaskProblem` | **ALIAS** | hidden | Becomes `ClineMM: Capture Task Incident`. The ID must stay callable for the webview bug button and for the AICE01 G13 compatibility test. |
| 2 | `cline.debug.dumpCompletionIncidentBundle` | **MERGE_EXPORT** | hidden | Its five recorder memberships become members of the canonical export. The ID must stay callable (AICE01 G17 asserts it). |
| 3 | `cline.debug.dumpTurnStateWriterProvenanceDiagnostic` | **MERGE_EXPORT** | hidden | Demonstrably redundant with the CIFR membership (§1.1). |
| 4 | `cline.debug.dumpBcbObservationUnavailableCapture` | **MERGE_EXPORT** | hidden | Demonstrably redundant with the CIFR membership (§1.1). |
| 5 | `cline.debug.dumpTaskHeaderSelectorInputDiagnostic` | **MERGE_EXPORT** | hidden | Demonstrably redundant with the CIFR membership (§1.1). |
| 6 | `cline.debug.dumpContinuationCardinalityAuthority` | **MERGE_EXPORT** | hidden | Demonstrably redundant with the CIFR membership (§1.1). |
| 7 | `cline.debug.dumpBackgroundJobLivenessAuthority` | **MERGE_EXPORT** | hidden | **Unique** evidence (background liveness + provenance). Not in any exporter. Its *collector* is preserved; only the separate command is folded into the canonical export. |
| 8 | `cline.debug.dumpBackgroundOwnerCorrelation` | **MERGE_EXPORT** | hidden | **Unique** evidence (the Q5 done-without-completion owner decision). Same treatment as #7. |
| 9 | `cline.debug.dumpCompletionContinuationDelivery` | **MERGE_EXPORT** | hidden | **Unique** counter-only evidence. Same treatment. |
| 10 | `cline.debug.dumpCompletionContinuationUpstream` | **MERGE_EXPORT** | hidden | **Unique** counter-only evidence (U0..U11). Same treatment. |
| 11 | `cline.debug.dumpCompletionAuthorityElmAuthority` | **MERGE_EXPORT** | hidden | **Unique** counter-only evidence. Same treatment. |
| 12 | `cline.debug.dumpExtensionHostHotloopDiagnostic` | **MERGE_EXPORT** | hidden | **Unique** counter-only evidence. Same treatment. |
| 13 | `cline.debug.dumpCancelLivenessDiagnostic` | **MERGE_EXPORT** | hidden | **Unique** counter-only evidence. Same treatment. |
| 14 | `cline.debug.dumpLifecycleClear` | **MERGE_EXPORT** | hidden | **Unique** counter-only evidence. Same treatment. |
| 15 | `cline.debug.dumpModelBehaviorTrace` | **MERGE_EXPORT** | hidden | **Unique** — it is the **only** operator-reachable provider evidence. Same treatment; the collector is preserved. |
| 16 | `cline.debug.dumpRoundcLatencyTrace` | **MERGE_EXPORT** | hidden | **Unique** — the only performance/latency evidence. Same treatment. |
| 17 | `cline.debug.dumpPostTerminalAuthorityDiagnostic` | **MERGE_EXPORT** | hidden | **Unique** — the only collector spanning the extension AND webview boundaries. Same treatment. |
| 18 | `cline.debug.dumpHostOwnershipDiagnostic` | **MERGE_EXPORT** | hidden | **Unique** — the only host-ownership evidence. Same treatment. **See the activation caveat below.** |
| 19 | `cline.debug.dumpMycPrimeLiveDiagnostic` | **EXPERIMENTAL** | hidden | MYC-prime-specific, not a lifecycle-causality domain. Retained outside the standard operator workflow. |
| 20 | `cline.debug.dumpWCarrierTrace` | **EXPERIMENTAL** | hidden | The module documents its own `REMOVAL_TRIGGER`; it is a temporary carrier diagnostic. Retained outside the standard operator workflow. |
| 21 | `cline.debug.clearTaskHeaderSelectorInputDiagnostic` | **KEEP** | under Open Diagnostics | **Unique** — the only explicit, operator-initiated evidence destruction. |
| 22 | `cline.debug.toggleDetailedLocalDiagnostics` | **ALIAS** | hidden | Becomes an activation setting inside `ClineMM: Open Diagnostics`. |
| 23 | `cline.debug.toggleModelBehaviorTrace` | **KEEP** | under Open Diagnostics | Unique activation control. |
| 24 | `cline.debug.toggleTurnStateWriterProvenanceDiagnostic` | **KEEP** | under Open Diagnostics | Unique activation control. |
| 25 | `cline.debug.toggleBcbObservationUnavailableCapture` | **KEEP** | under Open Diagnostics | Unique activation control. |
| 26 | `cline.debug.togglePostTerminalAuthorityDiagnostic` | **KEEP** | under Open Diagnostics | Unique activation control. |
| 27 | `cline.debug.toggleHostOwnershipDiagnostic` | **KEEP** | under Open Diagnostics | Unique activation control. |
| 28 | `cline.deleteRetainedIncidents` | **ALIAS** | under Open Diagnostics | Becomes the explicit-deletion action inside `ClineMM: Open Diagnostics`. The ID must stay callable. |

**No command is proposed for `REMOVE`.** Every command either carries unique evidence or is
preserved as a hidden compatibility alias.

## 2.1 Activation caveat on #18 (`host-ownership-diagnostic`)

`host-ownership-diagnostic` is the **only** collector for the HOST OWNERSHIP domain, and it
is **OFF in dogfood** (workspace-toggle only, never profile-armed). Folding its dump into
the canonical export does **not** make the domain observable. The successor ACT must
either arm the collector in dogfood or record the domain as `LIVE_UNOBSERVABLE`. The same
applies to `post-terminal-authority-diagnostic`. Both are recorded as `INVESTIGATE` in
§3, and this activation decision is a **successor decision**, not a reconnaissance
conclusion.

---

## 3. Disposition table — the 23 collectors

| # | Collector | Disposition | Reason |
|---|---|---|---|
| 1 | `automatic-incident-capture` | **KEEP** | The only always-armed incident store; the substrate of the canonical export. |
| 2 | `reconciliation-diagnostic-capture` | **KEEP** | Unique: the original PGID + per-attempt verdicts + exhaustion reason. |
| 3 | `automatic-incident-containment-provenance` | **KEEP** | Unique: the protected containment store joined on exact blocking job ids. |
| 4 | `completion-incident-flight-recorder` | **KEEP** | Unique: the causal timeline with counted evictions. |
| 5 | `turn-state-writer-provenance` | **KEEP** | Unique: the state-authority / state-commitment boundary. |
| 6 | `bcb-observation-unavailable-capture` | **KEEP** | Unique: the completion-barrier decision predicates. |
| 7 | `continuation-cardinality-authority` | **KEEP** | Unique: the continuation-authority boundary. |
| 8 | `task-header-selector-input-capture` | **KEEP** | Unique: the **only** publication / presentation boundary. |
| 9 | `completion-authority-elm-authority` | **KEEP** | Unique: the Elm authority kernel counters. |
| 10 | `completion-continuation-delivery` | **KEEP** | Unique: the delivery-outcome counters. |
| 11 | `completion-continuation-upstream` | **KEEP** | Unique: the upstream discriminator counters (U0..U11). |
| 12 | `background-owner-correlation` | **KEEP** | Unique: the owner decision boundary. |
| 13 | `background-job-liveness-authority` | **KEEP** | Unique: the liveness authority boundary. |
| 14 | `model-behavior-trace` | **KEEP** | Unique: the only operator-reachable provider evidence. |
| 15 | `roundc-latency-trace` | **KEEP** | Unique: the performance evidence. |
| 16 | `w-carrier-trace` | **EXPERIMENTAL** | Temporary diagnostic with its own REMOVAL_TRIGGER. |
| 17 | `extension-host-hotloop-diagnostic` | **KEEP** | Unique: the extension-host event-loop counters. |
| 18 | `cancel-liveness-diagnostic` | **KEEP** | Unique: the cancel-liveness counters. |
| 19 | `lifecycle-clear-recorder` | **KEEP** | Unique: the lifecycle-clear reason. |
| 20 | `myc-prime-live-diag` | **EXPERIMENTAL** | MYC-specific, outside the lifecycle-causality scope. |
| 21 | `host-ownership-diagnostic` | **INVESTIGATE** | The only HOST OWNERSHIP collector, but **OFF in dogfood** and identity-less. Its activation default must be decided by the successor ACT. |
| 22 | `post-terminal-authority-diagnostic` | **INVESTIGATE** | The only collector spanning BOTH the extension and webview boundaries, but **OFF in dogfood**. Same decision required. |
| 23 | `provider-request-capture` | **INVESTIGATE** | Enabled in dogfood but with **no registered dump command**; the domain is enabled yet unreachable. Its retention policy (cleanup-on) and reachability must be decided by the successor ACT. |

**No collector is proposed for `MERGE_COLLECTOR`.** Semantic equivalence between any two
collectors was **not** proven for any pair — as §1.4 states, they observe different
boundaries. `MERGE_COLLECTOR` is therefore not used at all.

---

## 4. Before / after command inventory

### 4.1 Before (ENTRY_HEAD)

| Surface | Count |
|---|---|
| Total contributed commands | 47 |
| Non-diagnostic commands | 19 |
| **Diagnostic commands visible in the Command Palette** | **28** |
| Diagnostic dump commands | 19 |
| Diagnostic toggle commands | 6 |
| Diagnostic clear commands | 1 |
| Diagnostic incident-operator commands | 2 |
| Aggregate exporters | 2 |
| Individual collector dumps needed for a full-symptom report | **1 to 19** |

### 4.2 After (proposed)

| Surface | Count |
|---|---|
| Total contributed commands | 47 + 2 (the two new top-level entries) |
| Non-diagnostic commands | 19 |
| **Diagnostic commands visible in the Command Palette** | **2** |
| `ClineMM: Capture Task Incident` | 1 |
| `ClineMM: Open Diagnostics` | 1 |
| Hidden compatibility aliases (callable, not in the palette) | 28 |
| Aggregate exporters | 1 (canonical) + 1 (CIFR retained as the canonical export's membership source) |
| Individual collector dumps needed for a full-symptom report | **1** |

### 4.3 The two new top-level entries

**`ClineMM: Capture Task Incident`** — the one-click path from the task header.

- Delegates to the existing `cline.reportTaskProblem` command ID.
- **Must capture before it opens any dialog.** The current flow resolves the subject
  *after* the confirmation and Save dialogs, which is the window in which the mutable
  active-task reference can change (deficiency D-2).
- Must create an incident when none is retained. The current flow cannot
  (deficiency D-3).
- Must not depend on the in-memory store surviving a lifecycle change (deficiency D-1).

**`ClineMM: Open Diagnostics`** — a single entry point exposing five groups:

1. **Retained incidents** — the bounded, local list of retained incidents, with their
   subject identity, trigger and captured-at time.
2. **General diagnostics** — the canonical export of the incident-scoped evidence.
3. **Specialized traces** — the provider, delivery, upstream, background-owner,
   background-liveness, elm-authority, hotloop, cancel-liveness, lifecycle-clear,
   latency, host-ownership and post-terminal traces (currently 11 separate commands).
4. **Activation settings** — the current toggle state of each diagnostic, the detailed
   local-diagnostics depth, and the runtime profile.
5. **Explicit deletion** — the retained-incident deletion, plus the
   task-header-selector-input clear.

### 4.4 Hidden compatibility aliases — the existing VS Code mechanism

VS Code already supports hiding a contributed command from the Command Palette while
keeping its ID callable, via a `menus.commandPalette` entry with a false `when` clause.
This is the **existing** contribution mechanism — no new capability is required:

```json
"menus": {
  "commandPalette": [
    { "command": "cline.debug.dumpBackgroundJobLivenessAuthority", "when": "false" }
  ]
}
```

The alias remains invocable by `vscode.commands.executeCommand`, by the webview, and by
the existing executable tests (AICE01 G13 and G17 assert two specific IDs remain
contributed and registered).

**No command ID is removed.** The before/after change is entirely about *palette exposure*.
