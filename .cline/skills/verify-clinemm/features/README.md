# ClineMM feature map

The maintained verification map for ClineMM. It lists the user-facing features an agent may prove,
**how** to drive each one through an existing production seam, and **what observable result proves
it works** — plus a truthful per-feature qualification status.

This map is the **navigation** layer for [`../SKILL.md`](../SKILL.md); the skill is the workflow.
Neither invents machinery: every recipe names existing source entry points.

## Index

| Id | Feature | File | Qualification status | Evidence class |
|---|---|---|---|---|
| **F1** | Task and command-job lifecycle | [`f1-task-command-job-lifecycle.md`](f1-task-command-job-lifecycle.md) | `REAL_PRODUCTION_SEAM` — command-job boundary only | `REAL_PRODUCTION_SEAM` |
| **F2** | Flight Recorder incident evidence | [`f2-flight-recorder-incident-evidence.md`](f2-flight-recorder-incident-evidence.md) | `REAL_PRODUCTION_SEAM` — availability/identity boundary only | `REAL_PRODUCTION_SEAM` |
| **F3** | TWL progress and verification | [`f3-twl-progress-and-verification.md`](f3-twl-progress-and-verification.md) | `REAL_PRODUCTION_SEAM` — host-verification boundary only | `REAL_PRODUCTION_SEAM` |

Every status above is scoped to the boundary named in the feature file. **None of these three is
`LIVE_QUALIFIED`**: no UI surface and no live-provider boundary was exercised, because this
workspace has no GUI session and the operator's configured production model must not change.

The evidence behind these statuses is the pilot run recorded under
`docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-01/evidence/` (the predecessor run) and
`docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-01-CORRECTION-01/evidence/` (the corrected
run). Each feature file names the exact boundary it covers.

### Status vocabulary (do not reuse it loosely)

| Status | Meaning |
|---|---|
| `RECIPE_ONLY` | The recipe was inspected against real source. **Nothing was executed.** This is not a qualification. |
| `REAL_PRODUCTION_SEAM` | The recipe was executed through a real production boundary (real runtime/tools/kernel/filesystem), the captured evidence was correlated and **independently verified by a verifier whose expectations are derived outside the evidence record**, and the negative witnesses passed. The **UI surface was not exercised**. Always scope the status to the boundary that was covered. |
| `LIVE_QUALIFIED` | The real application surface (including UI, where applicable) was exercised and its evidence independently verified. |

A status may only be raised after the corresponding witnesses exist. Inspecting a recipe never
raises a status.

### Evidence classes (do not reuse them loosely)

Every artifact produced by this skill carries one of these classes. The class says **what kind
of observation the artifact is** — never how convenient it is.

| Class | Meaning | Typical artifact |
|---|---|---|
| `STRUCTURAL` | Documentation, a recipe, a map, a check. It describes the system; it observes nothing. | `SKILL.md`, this map, `MAINTENANCE.md`, the consistency check |
| `REAL_PRODUCTION_SEAM` | A recorded observation of a REAL production boundary, captured by the driver and judged by the independent verifier. | The pilot evidence record, the preserved durable TWL snapshot, the produced artifact |
| `SYNTHETIC` | A deliberately mutated fixture used to prove the verifier REFUSES something. It is a counterexample, never an observation of the product. | The V4 / C1–C3 / C8 counterexample fixtures |
| `NOT_EXECUTED` | A boundary that was **not** exercised at all. It is recorded as a gap, never as evidence. | The model-driven application lifecycle, the GUI surfaces, the live-provider boundary |

The canonical Leamas ledger vocabulary for evidence classes is narrower
(`structural`, `live_qualification`, `review`). The mapping used when registering evidence is:

| Class here | Leamas class | Rationale |
|---|---|---|
| `STRUCTURAL` | `structural` | The artifact is documentation, not an observation. |
| `REAL_PRODUCTION_SEAM` | `live_qualification` | The artifact IS a recorded observation of a real production boundary. |
| `SYNTHETIC` | `review` | The artifact is a counterexample fixture used for review; it is not a qualification. |
| `NOT_EXECUTED` | *(not registered)* | A gap is not evidence. It is named in the report and in the feature file, never registered as an artifact. |

### Boundaries that are explicitly NOT_EXECUTED

These are named here so no reader can mistake an exercised seam for an exercised journey.

| Boundary | Status | Why | Exact reopen condition |
|---|---|---|---|
| Model-driven task submission (`AgentRuntime` → `run_commands` tool dispatch) | `REAL_PRODUCTION_SEAM` | The connected journey drives the REAL `AgentRuntime` with a deterministic scripted model — the only replaced boundary — dispatching the REAL `run_commands` tool. | — |
| The causally connected application task journey (one task that submits a command through the model and continues) | `REAL_PRODUCTION_SEAM` | ONE task submits a command through the model, consumes its terminal outcome through the ordinary tool protocol, settles the obligation through the real host verifier and is completed by the REAL application completion authority. | — |
| **Authoritative application completion** (the completion authority HOLDS while work remains, then ACCEPTS) | `REAL_PRODUCTION_SEAM` | The production completion gate is installed at the runtime's real decision seam; the hold is witnessed at the model boundary, the remaining semantic obligation is settled through the authorized model-callable protocol, and the durable terminal disposition (`completed` / `parent_completion_authorized`) is committed. | — |
| **Notification-driven continuation** (a task continues because a notification announces a terminal event) | `REAL_PRODUCTION_SEAM` | ONE task ran a REAL background command, genuinely WAITED while it was active, and then continued because the REAL `BackgroundNotifyCoordinator` admitted the job's terminal notification and the production wake prompt actually reached the model — with a withheld-delivery control run that isolates the delivery as the cause. The durable terminal disposition (`completed` / `parent_completion_authorized`) was committed by the REAL completion authority. | The live `sdkHost.send` leg into a running extension host. |
| Webview / chat-row presentation | `NOT_EXECUTED` | No GUI session in this workspace. A screenshot would not establish host state in any case. | A GUI-capable session where the debug harness can attach to VS Code. |
| Live model provider | `NOT_EXECUTED` | The operator's configured production model must not change. | An authorized operator change of the configured model. |

## Coverage rules

- One file per user-facing feature; the required sections are **Purpose**, **How the user
  reaches it**, **Driving it**, **Expected observable behavior**, **Invariants**, **Evidence
  sources**, **Known limitations**, **Qualification status**.
- If the seed data lacks a precondition a journey needs, the journey reports a **failure with the
  reason**; the recipe is never weakened to make it pass.
- A proof that drives one convenient entry point is incomplete when the map lists other entry
  points. Say which ones a given run covered.

## Not in this map (yet)

The map is a seed, not a catalogue. The surfaces deliberately **not** mapped yet, and why:

| Surface | Why it is absent |
|---|---|
| Webview task-header telemetry strip | Presentation-layer only; the host authority is mapped through F3. |
| MCP server configuration / OAuth | Requires operator credentials and a shared MCP session; the ACT forbids changing the operator's configured environment. |
| Checkpointing / git restore | Touches the operator's worktree; out of scope for a verification pilot. |
| Model-provider selection | The operator's configured production model must not change. |
