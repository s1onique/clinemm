# ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 — Canonical Incident Capture Disclosure, Evidence Coverage and Omission Integrity

ACT=ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01
VERDICT=CAPTURE_DISCLOSURE_AND_COVERAGE_SOURCE_QUALIFIED_LIVE_PENDING
ENTRY_HEAD=df0c52aca4bc863745a756c80ea0ab4d9643069e
ENTRY_TREE=23511e95cbe54d53a6ae8fe0107d3bb739d60d3f
SUBJECT_HEAD=8e953e880c80baf485030e4ad450a72e3e128c87
SUBJECT_TREE=c9b195b3a7d7cea246b2a7d2719cf1ab74f372ea
BRANCH=main
NATIVE_QUALIFICATION=NOT EXECUTED (operator-owned; see §7)

## Mission

Make the canonical incident capture independently inspectable, truthfully
classified and complete with respect to the diagnostic evidence the runtime
can actually provide.

The operator must be able to capture an incident with one click, tell
durable persistence from partial evidence from capture failure, inspect the
reported capture gaps without collapsing the task header or losing the
acknowledgement, understand what evidence is missing and why, and export a
canonical archive that describes the same incident and capture subject the
UI showed.

The runtime must not present unavailable evidence as observed, absent events
as established record loss, unrelated retained records as evidence for the
selected task, a historical diagnostic snapshot as incident-exact live
evidence, or require a second diagnostic export mechanism.

## Repository and source identity

| Field | Value |
|---|---|
| Branch | `main` (existing working branch) |
| Entry head | `df0c52aca4bc863745a756c80ea0ab4d9643069e` |
| Qualified subject | `8e953e880c80baf485030e4ad450a72e3e128c87` |
| Subject tree | `c9b195b3a7d7cea246b2a7d2719cf1ab74f372ea` |
| Commits | `4f4519ca6` (UI), `f1bd67363` (selection/retention), `8e953e880` (capacity coverage) |

Every witness below was executed against the subject above; the working tree
was clean at that subject (`git status --short` empty).

## Production authority map

| Concern | Owner | Finding |
|---|---|---|
| Capture gap disclosure | `webview-ui/.../task-header/TaskHeader.tsx` | The disclosure was rendered INSIDE the task-header title element, which carries `onClick={toggleTaskExpanded}`. The capture button stopped propagation explicitly; the disclosure did not. Activating it bubbled into the header toggle, the header collapsed, and the disclosure subtree unmounted with it. |
| Acknowledgement ownership | `.../buttons/ReportTaskProblemButton.tsx` | The acknowledgement lived in the capture button's local React state, and that button is only mounted while the header is expanded — so a collapse destroyed the presentation of a durable incident. |
| Gap count authority | `src/core/controller/ui/reportTaskProblem.ts` | The count was rendered by the webview from a human-readable message. The host now supplies a narrowly additive `gap_count` on the capture response, derived from the canonical inventory. |
| Background-job selection | `src/sdk/incident-evidence-inventory.ts` | The liveness source was selected by `record.taskId === subject.taskId`, but no production producer of that source ever stamps a task id. |
| Omission reason | `src/sdk/incident-evidence-inventory.ts` | Both background sources reported the IDENTITY SCOPE as the REASON, overriding the canonical absence vocabulary. |
| Retention accounting | `src/sdk/background-job-liveness-authority.ts`, `background-owner-correlation.ts` | Both bounded rings evicted silently (`buffer.shift()` with no accounting). |
| Observation capacity | `src/sdk/observation-capacity-capture.ts` | The diagnostic existed only in the completion-incident bundle route — a different collector family and a different export. The canonical route never acquired it. |

## What changed

| File | Δ | Purpose |
|---|---|---|
| `webview-ui/.../task-header/IncidentCaptureStatus.tsx` | NEW | Compact incident-state indicator + details panel, rendered OUTSIDE the toggling title element (structural independence). |
| `webview-ui/.../task-header/incidentCaptureAcknowledgementStore.ts` | NEW | Bounded (20 entries), task-scoped, session-scoped acknowledgement store with a request identity. |
| `webview-ui/.../task-header/incidentCaptureAcknowledgementText.ts` | NEW | The explicit status mapping and the compact label. |
| `webview-ui/.../buttons/ReportTaskProblemButton.tsx` | MODIFIED | The acknowledgement leaves local state; the in-flight flag becomes per observed task. |
| `webview-ui/.../task-header/TaskHeader.tsx` | MODIFIED | The status component is placed outside the toggling ancestor. |
| `proto/cline/ui.proto` | MODIFIED | Narrowly additive, backward-compatible `gap_count` on the capture response. |
| `src/core/controller/ui/reportTaskProblem.ts` | MODIFIED | Supplies the structured gap count from the canonical inventory. |
| `src/sdk/background-job-liveness-authority.ts` | MODIFIED | Counts ring evictions (accounting only; the bound is unchanged). |
| `src/sdk/background-owner-correlation.ts` | MODIFIED | Counts ring evictions (accounting only; the bound is unchanged). |
| `src/sdk/incident-evidence-inventory.ts` | MODIFIED | Owner-session selection for the liveness source; canonical omission reasons; the eviction dimension; the observation-capacity source. |
| `src/sdk/incident-gap-report.ts` | MODIFIED | Carries the eviction dimension into the gap report. |
| `src/sdk/incident-sealed-evidence.ts` | MODIFIED | Carries the eviction dimension into the sealed entry. |
| `src/sdk/observation-capacity-capture.ts` | NEW | Captures the capacity diagnostic once, at the capture boundary, from the live coordinator. |
| `src/sdk/incident-evidence-seal.ts` | MODIFIED | Threads the captured capacity into the seal. |
| `src/sdk/manual-incident-capture.ts` | MODIFIED | Captures the capacity at the manual capture boundary. |
| `src/sdk/automatic-incident-capture.ts` | MODIFIED | Captures the capacity at the automatic capture boundary and carries it on the incident. |
| `src/sdk/automatic-incident-export.ts` | MODIFIED | Adds the fixed capacity member to the archive member set. |
| `src/sdk/automatic-incident-export-runtime.ts` | MODIFIED | Exports the CAPTURED capacity and states its availability explicitly. |
| `webview-ui/.../buttons/ReportTaskProblemButton.tel05.test.tsx` | NEW | 12 UI witnesses (U01–U12). |
| `src/sdk/__tests__/tel05-selection-truth.test.ts` | NEW | 17 evidence-selection witnesses (E01–E10). |
| `src/sdk/__tests__/tel05-observation-capacity-coverage.test.ts` | NEW | 8 canonical-archive witnesses (A01–A08). |

## Proven defects and repairs

### D1 — SELECTOR_IDENTITY_DEFECT (the mechanism behind "256 retained, 0 selected")

The background-job liveness source was selected by
`typeof record.taskId === "string" && record.taskId === subject.taskId`.
**No production producer of that source ever stamps a task id**: every
`command-job-manager.ts` call site stamps `taskId: null` (the manager does
not own the task identity) and the remaining record shapes carry no `taskId`
field at all. The predicate therefore excluded **every production record of
every task**.

The producer's real identity is the **owner session** (`ownerSessionId`, and
`sessionId` on the cancellation record), so the selection now binds by owner
session: a record naming a task must name the subject's task (and a differing
owner session is a different execution of it); a record naming no task is
bound by its owner session and requires a proven subject session; a record
with no identity at all is never selected. Task isolation, session isolation
and the absence of a proven session are all preserved.

### D2 — OMISSION_REASON_DEFECT

Both background sources passed an unconditional identity-scope sentence
("the records carry no epoch, so they are task-level observations") as the
`reason`, which **overrode** the canonical truthful derivation in `entry()`.
That sentence explains nothing about why zero records were selected. The
reason is now the canonical vocabulary the seal and the gap report already
understand — `no_matching_records` (the source retained records belonging to
other subjects), `no_records` (it retained nothing), `not_armed` (positively
disabled) — and the scope remains reported on its own `identityScope` field.
The gap count and the TEL-04 omission rule are unchanged: no gap was
suppressed to produce a green capture.

### D3 — RETENTION_HISTORY_UNAVAILABLE

Both bounded rings evicted silently, so a capture could neither establish NOR
exclude a task-specific record loss: "the subject produced no record" and
"the subject's record was evicted" were indistinguishable. The rings now
count their evictions and publish that count on the inventory entry, the
sealed entry and `evidence-index.json`. The count is **global to the ring**:
an evicted record's identity is gone, so it never establishes a task-specific
loss — it only separates a legitimate absence from an unknown one. The
retention bounds (256 liveness / 64 correlation) are unchanged and no
recorder was introduced.

### D4 — CAPACITY_COVERAGE_DIVERGENCE

The observation-capacity diagnostic existed only in the completion-incident
bundle route — a different collector family and a different export. The
canonical route **never acquired it at all**: there was no inventory source, no
archive member and no `evidence-index.json` entry. The divergence is at the
**acquisition**, not the export.

The diagnostic is now captured **once, at the capture boundary**, by reusing
the existing live-coordinator accessor (no duplicated snapshot logic, no new
recorder, dump command or incident store). The manual route seals the
captured copy with the rest of its evidence; the automatic route (deliberately
unsealed) carries the same copy on the incident, exactly as the TWL allocation
telemetry does, so both routes share one inventory. The export never queries
the live coordinator. The snapshot carries no task identity, so it is
**host-scoped contextual evidence**: never a subject-scoped omission, and
never a change to the gap count.

## Witnesses and qualification receipts

All commands were run against the qualified subject
`8e953e880c80baf485030e4ad450a72e3e128c87` with a clean working tree.

### UI witnesses (U01–U12) — `webview-ui/.../buttons/ReportTaskProblemButton.tel05.test.tsx`

12/12 pass. The suite drives the REAL `TaskHeader` composition, the REAL
`ReportTaskProblemButton` and the REAL `IncidentCaptureStatus`, and activates
the disclosure as a pointer and with the keyboard, so the ancestor
task-header toggle is exercised exactly as in production.

| ID | Required | Result |
|---|---|---|
| U01 | Details open; task header unchanged | PASS |
| U02 | Enter opens the details independently | PASS |
| U03 | Space opens the details independently | PASS |
| U04 | Collapse issues no capture and no header toggle | PASS |
| U05 | Acknowledgement conserved across collapse/reopen | PASS |
| U06 | A capture pending during a collapse is still acknowledged | PASS |
| U07 | No cross-task acknowledgement | PASS |
| U08 | An out-of-order response cannot overwrite the newer authority | PASS |
| U09 | A twenty-gap report stays compact | PASS |
| U10 | An unknown host status never claims persistence | PASS |
| U11 | A complete retained capture shows the compact label | PASS |
| U12 | The disclosure exposes an accurate expanded state | PASS |

### Evidence-selection witnesses (E01–E10) — `src/sdk/__tests__/tel05-selection-truth.test.ts`

17/17 pass. The suite drives the REAL recorder rings, the REAL canonical
inventory, the REAL manual capture and seal, and the REAL coverage authority.

### Canonical-archive witnesses (A01–A08) — `src/sdk/__tests__/tel05-observation-capacity-coverage.test.ts`

8/8 pass. The suite traverses **capture → persistence → export** with a REAL
`BackgroundNotifyCoordinator`, and verifies the manifest integrity of every
emitted member.

### Focused gate set

| Gate | Result |
|---|---|
| `bun x vitest run --config vitest.config.ts` (10 ACT + predecessor SDK suites) | 118 passed, 6 failed (pre-existing, see below) |
| `bun run test -- src/components/chat/task-header/` (webview) | 276 passed / 276, 19 files |
| `bun x tsc --noEmit` (host) | no error in any ACT-owned file |
| `bun x tsc --noEmit` (webview) | clean |
| `bun x biome check` (all ACT-owned files) | clean |

### Baseline classification (pre-existing failures)

`src/sdk/__tests__/flight-recorder-consolidation01.tel03-w2-qualification.test.ts`
has **6 failures**, all in the TWL ledger's committed-history expectations
(`'unavailable'` vs `'tracked'`, `'unavailable'` vs `'partial'`, `null` vs `1`
counts). These are **pre-existing and unrelated** to this ACT: the identical
`6 failed | 6 passed` result was reproduced on the committed tree with this
ACT's working-tree changes stashed. That suite's own fixed-member-set
assertion (`keeps the fixed member set and the bounded archive`) **passes**
with the new capacity member.

The only other host diagnostics are pre-existing zod typing errors in
`src/sdk/control-seam/control-seam-proxy.ts` and `src/services/mcp/McpHub.ts`,
neither touched by this ACT.

## Terminal disposition

**CAPTURE_DISCLOSURE_AND_COVERAGE_SOURCE_QUALIFIED_LIVE_PENDING**

The UI repair, the proven telemetry corrections, the canonical export coverage,
the identity conservation and the focused source gates all pass. Native
installed-runtime qualification was not executed (packaging and installation
are operator-owned), so no LIVE verdict is claimed.

## Required answers

**Why did Capture gaps fail to expand?**
The disclosure was rendered inside the task-header title element, which
carries the ancestor `onClick={toggleTaskExpanded}`. The capture button
stopped propagation explicitly; the disclosure did not. Activating it
therefore bubbled into the header toggle: the header collapsed and the
disclosure subtree unmounted with it, so the operator saw a disclosure that
never visibly expanded while the verbose acknowledgement consumed the toolbar
width.

**Can disclosure activation still collapse the task header?**
No. The indicator and the details panel moved to `IncidentCaptureStatus`,
which `TaskHeader` renders OUTSIDE the toggling ancestor — structural
independence rather than an accumulating propagation exception. U01–U04
witness pointer, Enter and Space activation and collapse.

**Does a persisted capture acknowledgement survive header collapse?**
Yes. The acknowledgement moved out of the capture button's local state (the
button is only mounted while the header is expanded) into a bounded,
task-scoped, session-scoped store. U05 and U06 witness it.

**Can a late capture response be displayed under another task?**
No. The store is keyed by the task observed AT CLICK TIME and carries the
request identity, so a response for task A is never shown under task B, and
an older response can never overwrite a newer capture. U07 and U08 witness it.

**Why were zero background-owner correlation records selected?**
The correlation producer stamps a real task id, and its task-scoped selector
was already correct. The historical report showed **0 retained** records for
this source, so the truthful classification is `LEGITIMATE_NO_EVENTS`: the
source was armed and the Q5 boundary produced no correlation decision. What
made the historical report unreadable was the reason text, not the
selection: it named the identity scope instead of the absence.

**Why were zero of 256 background-job liveness records selected?**
The selector required a string `taskId` equal to the subject's, but **no
production producer of that source ever stamps a task id** — every
`command-job-manager.ts` call site stamps `taskId: null` and the remaining
record shapes carry none. The predicate therefore excluded every production
record of every task, so the 256 retained records could not be selected by
ANY task. The producer's real identity is the owner session, and the
selection now binds by it. The historical build's retained-record identities
and retention history were not available, so this proves the mechanism in
the current code rather than re-verifying that specific historical result.

**Was task-specific record loss established?**
No, and none is claimed. The rings evicted silently, so the runtime could
neither establish nor exclude a task-specific loss. The rings now count
their evictions and publish that count; because an evicted record's identity
is gone, the count never establishes a task-specific loss — it only
separates a legitimate absence from an unknown one.

**Does the displayed omission reason describe the actual known cause?**
Now yes: `no_matching_records` (records retained, none belonging to this
subject), `no_records` (nothing retained) or `not_armed` (positively
disabled). Previously it was the identity scope, which explained nothing.

**Why was observation-capacity.json absent from the canonical archive?**
Because the canonical route never acquired the diagnostic at all. The
exporter existed only in the completion-incident bundle route — a different
collector family and a different export. There was no inventory source, no
archive member and no `evidence-index.json` entry. The divergence was at the
acquisition, not the export.

**Is observation-capacity evidence now acquired at capture time rather than
reconstructed during export?**
Yes. It is captured once at the capture boundary and sealed with the rest of
the evidence (manual route) or carried on the incident (automatic route). The
export never queries the live coordinator.

**Can a disposed or foreign coordinator supply stale evidence?**
No. The accessor observes the live coordinator only, with no historical
latest-snapshot fallback and no foreign coordinator substitution. A disposed
coordinator yields explicit unavailability. A02 and A03 witness it.

**Does the acknowledgement agree with the canonical evidence index?**
Yes. The gap count is produced by the host from the same inventory the
archive carries, and it is delivered as a structured field rather than
parsed out of a message. A07 and E10 witness it.

**Does the exported archive conserve the original sealed evidence?**
Yes. A04 (a capacity change after sealing does not reach the export), A05 (a
durably restored incident exports the same evidence) and A06 (every
manifest-bound member's bytes and SHA-256 verify) witness it.

## Native dogfood handoff (operator-owned)

1. Build the VSIX from `8e953e880c80baf485030e4ad450a72e3e128c87` and record
   the artifact identity and installed version.
2. Complete an ordinary command-heavy task.
3. Capture an incident from its task header.
4. Open and close the capture details using the pointer AND the keyboard
   (Enter, Space); confirm the task header does not collapse.
5. Collapse and reopen the task header; confirm the acknowledgement survives.
6. Switch tasks; confirm the acknowledgement stays with its own task.
7. Export the canonical incident archive.
8. Inspect the gap classifications (`no_matching_records` / `no_records` /
   `not_armed`) and the observation-capacity coverage in
   `evidence-index.json`.
9. Verify the manifest integrity of every member.
10. Where practical, include a real completion-hold/continuation workload.

Do not deliberately manufacture production infrastructure failures.

## Limitations and reopen conditions

- **Native browser qualification is pending.** The UI witnesses are DOM-level
  (jsdom + @testing-library) with the real component composition and real
  event activation. Native event propagation and visual layout are deferred to
  the operator's installed-runtime qualification above. Reopen if the
  installed build shows a disclosure that fails to expand, a clipped panel, or
  a header that still toggles on disclosure activation.
- **The historical causal explanation is not re-verified.** The original
  incident's retained-record identities and retention history were not
  available, so D1/D3 prove the mechanism in the current code, not the exact
  cause of that specific 256/0 observation. Reopen only if the original
  archive becomes available and contradicts the D1 analysis.
- **The eviction count is ring-global by construction.** An evicted record's
  identity is gone, so the runtime can publish THAT an eviction occurred but
  never WHICH subject it belonged to. A future requirement to attribute an
  eviction to a task would need per-subject retention accounting — a
  recorder-shape change, deliberately out of scope here.
- **Pre-existing failures remain.** The 6 TWL ledger history failures in
  `flight-recorder-consolidation01.tel03-w2-qualification.test.ts` are
  unrelated to this ACT and are owned by the TWL allocation work.
