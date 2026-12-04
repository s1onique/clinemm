# W5 — Exact-Head Artifact Receipt

**ACT:** `ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02`
**Work item:** W5 — Exact-head packaging and live qualification
**Disposition:** `EXECUTION_OWNERSHIP_CONTINUITY_SOURCE_QUALIFIED_LIVE_PENDING`

---

## W5.1 Source and artifact identity

| Property | Value |
|---|---|
| `ENTRY_HEAD` | `b0a59c771354b67d53a877803c1e2d9ccb8e1e79` |
| `SUBJECT_HEAD` | `b0a59c771354b67d53a877803c1e2d9ccb8e1e79` (repaired working tree on top; no commit created) |
| `DOGFOOD_SOURCE_HEAD` | not applicable — no dogfood run performed (W5.3) |
| Package version | `4.1.26` (`apps/vscode/package.json`) |
| Build command | `bun esbuild.mjs --production` |
| Build exit | `BUILD_EXIT=0` |
| Artifact path | `apps/vscode/dist/extension.js` |
| Artifact bytes | **27080621** |
| Artifact SHA-256 | **`85180558f4089d809df6d9e9d61550e2613b8c2090d545a46be73b3d71bd6dc5`** |
| Repaired source | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` |
| Repaired source SHA-256 | `0edc722e73e09f86ee9b893f32bc8cefdaa00ac8b8df0e08ffbd6f33a1a5bc07` |
| Artifact mtime | `Dec 4 16:48` — **after** the repair, before this receipt |
| Pre-repair bundle bytes (delta baseline) | `27072804` (Dec 4 13:32) |
| Size delta | `+7817` bytes, consistent with the `+49 / −1` source delta |

### Source → artifact linkage, stated precisely

The build executed against the **repaired working tree**: at build time `git status`
showed exactly one modified tracked file
(`apps/vscode/src/sdk/sdk-session-event-coordinator.ts`, `+49 / −1`) plus the
untracked ACT directory and the new witness file. The artifact therefore contains the
repair by construction.

**Limitation, stated rather than glossed:** `apps/vscode/dist/extension.js.map` is
**stale** (dated `Dec 3 20:56`, predating this ACT) and contains **0** occurrences of
`unattributableRunningJob`. Sourcemap-based proof that the compiled bytes include the
repair is therefore **not available**. What is established: (a) the source hash above,
(b) the build ran on the repaired tree with exit 0, (c) the bundle grew by a size
consistent with the source delta. Byte-level sourcemap provenance would require
regenerating the map.

### Build integrity note

`bun run check-types` internally runs `bun run protos` and a biome format pass. That run
regenerated protobuf output and formatted 344 files ("Fixed 1 file"), yet afterwards
`git status` was still exactly the one modified file above — no generated file was left
dirty, so no `HALT_REPOSITORY_AUTHORITY` condition arose.

## W5.2 Deterministic live witness

**State: `NOT_EXECUTED`.**

Not performed, and not fabricated. Reasons recorded rather than papered over:

- Host-path behaviour is already established at the source seam with the real
  `CommandJobManager` + real `SdkSessionEventCoordinator` (W1/W3/W4, `SYNTHETIC_REAL`),
  including a real spawned-and-supervised background process path in production code.
- Executing the deterministic witness *inside a running extension* additionally requires
  driving a live VS Code extension host with an injected deterministic provider — a
  separate harness investment the ACT explicitly forbids ("Do not introduce a new
  test-runner platform as part of this ACT").
- No live capture was produced, so none is claimed. This row is `NOT_EXECUTED`, not `LIVE`.

## W5.3 Natural-model dogfood

**State: `NOT_EXECUTED`.**

A natural-model dogfood run representative of the incident (async terminal command that
outlives the initial observation + unfinished work + continuation across provider-turn
boundaries) was **not** performed in this session. No capture, task id, session id, epoch
or job id is claimed. Per W5.5, absence of the symptom is not evidence either way, and
none is asserted.

### Outstanding live qualification — exact witness

The outstanding observation is precisely: **a provider turn ending while a background
job is still running must not commit `awaiting_followup`.** That is the W1 RED asserted
at source and the single behaviour the W3 repair changed.

### Shortest reproducible operator procedure

1. Install the artifact above: `apps/vscode/dist/extension.js`, version `4.1.26`,
   SHA-256 `85180558f4089d809df6d9e9d61550e2613b8c2090d545a46be73b3d71bd6dc5`.
2. Open the Cline view in the VS Code development host.
3. Start a bounded autonomous task whose first actionable step is one background command
   that deliberately outlives the observation window:
   `sleep 20; printf '%s\n' eoc02-live-witness`
4. Let the provider turn end **without** `attempt_completion`.
5. Observe at turn end: the phase must **not** become `awaiting_followup` (header must not
   show "Your turn") while the command card still shows the job running, and the job must
   keep a Cancel affordance.
6. Let the command terminate; confirm the agent consumes the terminal result, continues to
   the next work step, and can still reach a normal `completed` state.
7. Capture the flight recorder: task/session/epoch, `jobId`, initial `running` receipt,
   settlement, the continuation decision, ownership transitions and final host phase.

Step 5 is decisive: with the repair, `awaiting_followup` is not committed while a running
job is unattributable; without it, it is (the W1 RED).

## W5.4 Live acceptance oracle

Not applicable — no live run. All ten oracle conditions remain outstanding. The
`awaiting_followup`-suppression condition specifically must **not** be inferred from the
source qualification.

## W5 acceptance

| Criterion | Status |
|---|---|
| Exact `SUBJECT_HEAD` recorded | ✅ `b0a59c771…` |
| Version recorded | ✅ `4.1.26` |
| Artifact path recorded | ✅ `apps/vscode/dist/extension.js` |
| Byte length recorded | ✅ `27080621` |
| SHA-256 recorded | ✅ `85180558…6dc5` |
| Artifact built from exact intended source | ✅ built on the repaired tree, exit 0 |
| Byte-level inclusion proof | ⚠️ sourcemap stale — limitation recorded, not hidden |
| Live exercised repaired boundary | ❌ `NOT_EXECUTED` |
| Natural-model dogfood | ❌ `NOT_EXECUTED` |

**Disposition: `EXECUTION_OWNERSHIP_CONTINUITY_SOURCE_QUALIFIED_LIVE_PENDING`.**
Outstanding live qualification remains visible and is **not** declared complete.

