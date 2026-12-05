# ClineMM feature map

The maintained verification map for ClineMM. It lists the user-facing features an agent may prove,
**how** to drive each one through an existing production seam, and **what observable result proves
it works** — plus a truthful per-feature qualification status.

This map is the **navigation** layer for [`../SKILL.md`](../SKILL.md); the skill is the workflow.
Neither invents machinery: every recipe names existing source entry points.

## Index

| Id | Feature | File | Qualification status |
|---|---|---|---|
| **F1** | Task and command-job lifecycle | [`f1-task-command-job-lifecycle.md`](f1-task-command-job-lifecycle.md) | `PRODUCTION_SEAM_QUALIFIED` (command-job boundary only) — see the file |
| **F2** | Flight Recorder incident evidence | [`f2-flight-recorder-incident-evidence.md`](f2-flight-recorder-incident-evidence.md) | `PRODUCTION_SEAM_QUALIFIED` (availability/identity boundary only) — see the file |
| **F3** | TWL progress and verification | [`f3-twl-progress-and-verification.md`](f3-twl-progress-and-verification.md) | `PRODUCTION_SEAM_QUALIFIED` (host-verification boundary only) — see the file |

Every status above is scoped to the boundary named in the feature file. **None of these three is
`LIVE_QUALIFIED`**: no UI surface and no live-provider boundary was exercised, because this
workspace has no GUI session and the operator's configured production model must not change.

The evidence behind these statuses is the pilot run recorded under
`docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-01/evidence/` (see each feature file for the exact
boundary it covers).

### Status vocabulary (do not reuse it loosely)

| Status | Meaning |
|---|---|
| `RECIPE_ONLY` | The recipe was inspected against real source. **Nothing was executed.** This is not a qualification. |
| `PRODUCTION_SEAM_QUALIFIED` | The recipe was executed through a real production boundary (real runtime/tools/kernel/filesystem), evidence was correlated and independently verified, and the negative witnesses passed. The **UI surface was not exercised**. Always scope the status to the boundary that was covered. |
| `LIVE_QUALIFIED` | The real application surface (including UI, where applicable) was exercised and its evidence independently verified. |
| `UNAVAILABLE` | The surface cannot be reached in the current environment; the file states the exact blocker and its reopen condition. |

A status may only be raised after the corresponding witnesses exist. Inspecting a recipe never
raises a status.

## Coverage rules

- One file per user-facing feature; the four required sections are **Purpose**, **How the user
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
