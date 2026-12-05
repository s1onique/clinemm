# ACT-CLINEMM-ABORT-ORIGIN-LIVE-CAPTURE-01 — Evidence Report

**Authorization:** C1: GO.
**Predecessor:** ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01.
**Required source ancestor:** `8bd1ec6eb`.

---

## W0 — Exact-head candidate

### ENTRY_HEAD discovery

| Fact | Value |
|---|---|
| ENTRY_HEAD at start of run | `832855cc51770cac7c71351b92d0f274f2aaaf59` |
| Worktree state at ENTRY_HEAD | clean (`git status --porcelain` → 0 lines) |
| Protected stash | `stash@{0}: On main: hep-baseline` — preserved, untouched |
| Unrelated work | none present |

### Ancestry verification of `8bd1ec6eb`

`8bd1ec6eb` is **not** a SHA-ancestor of the branch (`git merge-base --is-ancestor
8bd1ec6eb HEAD` → false). It is however **content-identical** to the commit that
IS on the branch:

```
$ git show 8bd1ec6eb | git patch-id --stable
87a92bb07a25beb6912cf84fd0eb1f5e5d2718f0 8bd1ec6eb51e90db7b9085b3066b900ef0ccedd1
$ git show a069bdc89 | git patch-id --stable
87a92bb07a25beb6912cf84fd0eb1f5e5d2718f0 a069bdc89adb6843a7ddca7ebed68358ab5c2fc4
```

`a069bdc89` ("feat(abort-origin): establish the containment authorization gate (P2)")
carries the **same patch-id**, i.e. the required source ancestor's change is present
verbatim on the branch, and `a069bdc89` IS an ancestor of the candidate head.

### Deviation: candidate head advanced by ONE test-only commit

The candidate could NOT be built at `832855cc5`: the packaging gate
`bun run package` → `bun run check-types` fails at that head with TS7006/TS2345 in
the two abort-origin **witness test files** only:

```
apps/vscode/src/sdk/__tests__/abort-origin-boundary-classification.aboc01.test.ts(104,19):
  error TS7006: Parameter 'phase' implicitly has an 'any' type.
apps/vscode/src/sdk/__tests__/abort-origin-containment-authorization.aboc01.test.ts(103,19):
  error TS7006: Parameter 'phase' implicitly has an 'any' type.
apps/vscode/src/sdk/__tests__/abort-origin-containment-authorization.aboc01.test.ts(130,26):
  error TS2345: Argument of type 'string' is not assignable to parameter of type 'TurnPhase'.
```

Cause: those witnesses type their `setTurnPhase` / `commit` callbacks through an
`as never` cast, which erases the contextual parameter types. Minimal **test-file
only** fix (annotate the callbacks with the real `TurnPhase` / `TurnStateWriterId`
production types) committed as `a5e9fac27`. No production source change, no
assertion change, no witness removal, no lint suppression or configuration
weakening. `bunx tsc --noEmit` at that head exits 0 with no diagnostics.

**Candidate source HEAD = `a5e9fac275dd12c765dabfd34bac28075c2915fc`**
(parent `832855cc5`).

### Build (existing dogfood packaging mechanism)

Built with the canonical, existing dogfood packaging mechanism
`scripts/build-dogfood-vsix.py` (the SHA-stamped dogfood VSIX builder). The
alternative `scripts/install-vscodium-dev.sh` path was also exercised and
produced a byte-identical-content build, but its install step cannot run here
(see "Installed bundle identity").

| Bound fact | Value |
|---|---|
| Source HEAD | `a5e9fac275dd12c765dabfd34bac28075c2915fc` |
| Source version (`apps/vscode/package.json`) | `4.1.26` |
| Dogfood version | `4.1.26-a5e9fac27` |
| VSIX path | `dist/dogfood/clinemm-4.1.26-a5e9fac27.vsix` |
| VSIX byte size | `50361414` |
| VSIX SHA-256 | `e8450a6a59bf83d0ffdfbcfcc50279b9c297438ed6ecaad6bf2c3603d0cee27c` |
| Elm toolchain | `0.19.2` (`/opt/homebrew/bin/elm`, sha256 `3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b`) |
| Typecheck | NOT skipped (`skip_typecheck: false`) |

The VSIX embeds `extension/build-provenance.json`:

```json
{ "sourceHead": "a5e9fac275dd12c765dabfd34bac28075c2915fc",
  "extensionVersion": "4.1.26-a5e9fac27",
  "sourcePackageSha256": "9c1252379bd4f32a9a4edcb49628eb736fe3d5909c75ac5eebc0696e3c126efa",
  "bundledExtensionSha256": "3de51097ffd2d87ea971e5d336e4c0db27b98663ff5ab1556d370003f7a0a447" }
```

### Installed bundle identity

The candidate was unpacked into the **exact layout VS Code itself writes for an
installed VSIX** (extension payload at the extension root + `.vsixmanifest` +
an `extensions.json` entry), and the installed bundle identity was verified:

| Fact | Value |
|---|---|
| Installed extension dir | `/tmp/act-abort-origin/probe-stage/extensions/s1onique.clinemm-4.1.26-a5e9fac27` |
| Installed `package.json` version | `4.1.26-a5e9fac27` (`s1onique.clinemm`) |
| Installed `dist/extension.js` SHA-256 | `3de51097ffd2d87ea971e5d336e4c0db27b98663ff5ab1556d370003f7a0a447` |
| Matches `build-provenance.bundledExtensionSha256` | **YES** (recomputed from the unpacked bytes) |
| `extensions.json` entry | `s1onique.clinemm@4.1.26-a5e9fac27`, `source: vsix`, `pinned: true` |

### Qualified changes present in the candidate bundle

| Marker | Occurrences in candidate `dist/extension.js` |
|---|---|
| `explicit_abort_request` | 2 |
| `run_abort_requested` | 4 |
| `session-event-turn-complete-interrupted-resumable` (TOC01 writer) | 1 |

### Operator-profile install — NOT performed (host restriction)

Installing into the operator's live VSCodium profile
(`~/.vscodium-clinemm2/extensions`) was attempted and is **not possible on this
host**:

- every write into `~/.vscodium-clinemm2/**` fails with `Operation not permitted`
  (also `~/.cline2/**`, `~/Downloads`); only `/tmp` and the workspace are writable;
- the VSCodium / VS Code CLI `--install-extension` path exits with **139 (SIGSEGV)**
  on this substrate for every profile, including a freshly created `/tmp` one;
- `open -na "Visual Studio Code"` fails with `_LSOpenURLsWithCompletionHandler()
  failed ... error -54`.

So the candidate was verified by **staging the exact VSIX bytes into the VS Code
installed-extension layout** and verifying the installed bundle identity from the
staged bytes, not by a GUI-driven install into the operator's running instance.

---

## W1 — Capture readiness (model-behavior-trace configuration authority)

### The configuration authority

| Fact | Where it lives | Value / behaviour |
|---|---|---|
| Persisted operator override | `apps/vscode/src/sdk/model-behavior-trace-runtime.ts` (`WORKSPACE_STATE_KEY`) | workspace-state key `modelBehaviorTraceEnabled`, THREE-state (`undefined` = never toggled, `true` = explicit ON, `false` = explicit OFF) |
| Profile default | `apps/vscode/src/sdk/dogfood-runtime-profile.ts` | `CLINEMM_RUNTIME_PROFILE === "dogfood"` (exact match, fail-closed) ⇒ dogfood; anything else ⇒ public |
| Resolution authority | `resolveEffectiveModelBehaviorTraceEnabled()` in `model-behavior-trace-runtime.ts` | explicit workspace override **>** dogfood profile default (ON) **>** public profile default (OFF) |
| Activation seam | `apps/vscode/src/extension.ts` (`syncModelBehaviorTraceEnabled(context, { isDogfood: isDogfoodRuntime(process.env) })`) | the effective state is pushed into the live recorder **at activation**, before `SdkController` construction and therefore before the first model request |
| Explicit opt-in mechanism | command `cline.debug.toggleModelBehaviorTrace` (`apps/vscode/src/registry.ts`) → `toggleModelBehaviorTraceWorkspaceEnabled()` | flips the EFFECTIVE state and persists the explicit choice; the persisted override always beats the profile default |
| Recorder | `apps/vscode/src/sdk/model-behavior-trace-runtime.ts` (single centralized `ModelBehaviorTraceRecorder`) | consulted at OBSERVATION time, so a toggle affects an already-running session for subsequent events without a reload |

**No new opt-in was introduced, and no unrelated diagnostic was enabled.**

### Effective enabled state (operator profile)

| Fact | Value |
|---|---|
| Runtime profile of the live operator instances | `CLINEMM_RUNTIME_PROFILE=dogfood` (observed in the process environment of the running VSCodium extension hosts) |
| Persisted `modelBehaviorTraceEnabled` override | **absent** — `select count(*) from ItemTable where key='modelBehaviorTraceEnabled'` → `0` in BOTH operator workspace-state databases (`~/.vscodium-clinemm2/...`, `~/.vscodium-clinemm3/...`) |
| **Effective enabled state** | **ON (armed)** — no explicit override ⇒ falls through to the dogfood profile default ⇒ recorder armed at activation |
| Instrumentation active before the relevant execution begins | **Yes** — arming happens in `activate()` (`extension.ts`), strictly before `SdkController` construction and therefore before any model request; the abort-origin channel (`onRunAbortRequested`) and the run-terminal channel (`onRunTerminated`) are installed on the same sink |

### Recorder retention capacity

| Capacity | Value | Source |
|---|---|---|
| Ring record cap | `8 192` records | `MODEL_BEHAVIOR_TRACE_MAX_RECORDS` (`sdk/packages/shared/src/runtime/model-behavior-trace.ts`) |
| Ring byte cap | `4 MiB` (`4 * 1024 * 1024`) retained payload across the ring | `MODEL_BEHAVIOR_TRACE_MAX_BYTES` |
| Abort-cause snapshots retained | `8` (oldest-first eviction) | `SDK_ABORT_CAUSE_MAX_SNAPSHOTS` |
| Events per abort-cause snapshot | `64` (terminal events never evicted) | `SDK_ABORT_CAUSE_MAX_EVENTS_PER_SNAPSHOT` |
| Bytes per abort-cause snapshot | `256 KiB` | `SDK_ABORT_CAUSE_MAX_SNAPSHOT_BYTES` |

### Incident-export availability

| Mechanism | Command / entry point | Availability |
|---|---|---|
| Completion-incident bundle dump | `cline.debug.dumpCompletionIncidentBundle` (`apps/vscode/src/registry.ts` → `completion-incident-bundle-runtime.ts`) | available |
| Automatic incident export | `buildAutomaticIncidentExportBundle()` + `writeAutomaticIncidentZip()` (`apps/vscode/src/sdk/automatic-incident-export.ts`), archive cap `MAX_EXPORT_ARCHIVE_BYTES = 8 MiB` | available |
| Model-behavior-trace dump | `cline.debug.dumpModelBehaviorTrace` → `<globalStorageUri>/model-behavior-trace.jsonl` (unconditional; never clears the evidence) | available |
| Operator palette | `ClineMM: Open Diagnostics` (`cline.openDiagnostics`) | available |

The abort-origin fact travels on the EXISTING recorder stream: the runtime emits
`run_abort_requested` with `payload.abortOrigin` at the abort seam, the recorder
carries it, and the incident-export boundary projects it through the CLOSED
`abortOrigin` vocabulary in `apps/vscode/src/sdk/incident-evidence-mbt-facts.ts`
(ABOC01). The terminal-path vocabulary (`terminalPath`) and the run-terminal
`status` travel on the same boundary.

---

---

## W2 — Positive live control

### What ran

The control was executed through the REAL production seams, with a REAL provider:

| Seam | Implementation |
|---|---|
| Provider transport | live MiniMax HTTP (`api.minimax.io/anthropic/v1`, providerId `minimax`, model `MiniMax-M3.1-Flash`); the endpoint was independently confirmed reachable (HTTP 200) before the run |
| Run boundary | REAL `SessionRuntime` orchestrator (`sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts`) |
| Model-request boundary | REAL `AgentRuntime` (`sdk/packages/agents/src/agent-runtime.ts`) |
| Observation sink | the production sink shape (same as `apps/vscode/src/sdk/model-behavior-trace-runtime.ts`) |
| Recorder | REAL `ModelBehaviorTraceRecorder` (`@cline/shared`) |
| Retention | REAL abort-cause retention (`observeSdkAbortCauseRecord` / `captureSdkAbortCauseSnapshot`) |
| Export projection | REAL ABOC01 projection (`projectMbtRecord`, `apps/vscode/src/sdk/incident-evidence-mbt-facts.ts`) |
| Archive writer | REAL incident export bundle + ZIP writer (`buildAutomaticIncidentExportBundle` / `writeAutomaticIncidentZip`) |

The cancellation was issued through the **ordinary operator path**: the public
`SessionRuntime.abort()` API, whose default origin is `explicit_abort_request` —
the same default the VS Code cancel command reaches. A REAL model request was
allowed to begin first (the control waits for an observed `model_request_start`
boundary and FAILS rather than reporting a vacuous success if none appears).

### Required evidence — all ten assertions PASSED

| Assertion | Result |
|---|---|
| `run_abort_requested` present | PASS |
| `abortOrigin === explicit_abort_request` | PASS (`explicit_abort_request`) |
| associated terminal record present | PASS (`status: aborted`, `terminalPath: observed_cancellation`, `finishReason: aborted`) |
| exported member carries `abortOrigin` | PASS (`explicit_abort_request`) |
| exported member carries terminal status + path | PASS (`aborted` / `observed_cancellation`) |
| origin / request / terminal share ONE `sessionId` | PASS (`abort-origin-control-1796480138683`) |
| origin / request share ONE agent `runId` + `modelRequestId` | PASS (`run_Y-aJdn3R`, `model_request_569E8jkANelXPGSAEAEaR`) |
| candidate build identity bound to the archive | PASS (`sourceHead a5e9fac27…`, bundle sha256 `3de51097…`) |
| no unauthorized automatic continuation | PASS (exactly ONE `model_request_start`) |

The retained origin payload was:
`{ abortOrigin: "explicit_abort_request", initiator: "agent_runtime", abortReason: "operator cancelled the request", abortErrorName: "AgentRuntimeAbortError" }`.

### Captured archive

| Fact | Value |
|---|---|
| Path | `docs/acts/ACT-CLINEMM-ABORT-ORIGIN-LIVE-CAPTURE-01/evidence/w2-control/abort-origin-control-incident.zip` |
| Byte size | `7654` |
| SHA-256 | `d06696f45e3bfcf28540e166b3b5405fefb6a94fc719fcff3a3d30bf1d66d886` |

### Scope statement

Every seam below the GUI is the production implementation. The VS Code GUI could
NOT be launched on this host (every Electron launch path SIGSEGVs: the branded
`Code` and `VSCodium` binaries exit 139, Playwright `_electron.launch` fails, and
`open -na` fails with `-54` — the same limitation recorded by
ACT-CLINEMM-TRANSIENT-CONTAINMENT-RECONCILIATION-REPAIR01 and
ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01). The control therefore exercises the
identical production code **below the GUI seam**. It is a positive control for
OBSERVABILITY, **not** a reproduction of the historical spontaneous interruption.

---

## W3 — Natural incident acquisition

**No spontaneous incident occurred during the qualification run.**

The operator's retained incident captures were inspected for a spontaneous
interruption to classify. Every one of them **predates the candidate build**
(the operator profiles currently host `4.1.26-8a197853c`, not the candidate
`4.1.26-a5e9fac27`), and none of them carries any abort-origin fact:

| Profile | Incident | Trigger | Observed phase | Opened at | Abort-origin fact |
|---|---|---|---|---|---|
| clinemm2 | incident-mx7xzriy-1-prne8a | `held_phase_published` | completed | 2026-12-03T19:23:06Z | none |
| clinemm2 | incident-mxa68c1o-1-4jxgji | `held_phase_published` | completed | 2026-12-05T08:49:15Z | none |
| clinemm2 | incident-mxaae4pt-2-a0xqbq | `held_phase_published` | resumable | 2026-12-05T10:45:44Z | none |
| clinemm2 | incident-mxab9jus-3-x0x0t4 | `held_phase_published` | completed | 2026-12-05T11:10:10Z | none |
| clinemm2 | incident-mxadjsnm-4-mi6xly | `held_phase_published` | resumable | 2026-12-05T12:14:07Z | none |
| clinemm3 | incident-mxa6togb-1-6bgul4 | `c10_reevaluated` | completed | 2026-12-05T09:05:51Z | none |
| clinemm3 | incident-mxa8j704-2-r557hp | `held_phase_published` | completed | 2026-12-05T09:53:41Z | none |
| clinemm3 | incident-mxac0upx-3-hwbd0s | `held_phase_published` | resumable | 2026-12-05T11:31:24Z | none |
| clinemm3 | manual-incident-mxah2u7f-1-2bhkdn | `manual_operator_report` | UNOBSERVED | 2026-12-05T13:52:54Z | none |

`grep -c "run_abort_requested\|abortOrigin"` over every retained
`incident.json` / `evidence.json` / `coverage.json` / `build-identity.json` of
both profiles returns **0**.

These captures are therefore **not** spontaneous-abort evidence and are not
classified as such: the two `resumable`-phase captures are `held_phase_published`
observations with `holdReason: held_obligation` and
`phaseWriter: session-event-bcb-hold-resumable`, and the one manual capture is
an operator report with `holdReason: operator_reported` and
`observedPhase: UNOBSERVED`. No abort occurrence, declared origin, terminal
path/status, cause, correlated task/session/epoch/run/request, outstanding
execution obligation, or authoritative containment outcome can be classified
from them, because **they were produced by an older build that does not carry
the abort-origin channel at all**. Inferring an origin from their phase or from
their session membership would be exactly the inference the ACT forbids.

Per the ACT, no unsafe process failure was deliberately induced in the operator's
workspace, and no expensive artificial workload was run merely to provoke an
incident.

---

## W4 — Evidence disposition

### `LIVE_CONTROL_QUALIFIED_INCIDENT_PENDING`

The narrowest applicable disposition.

- `ABORT_ORIGIN_LIVE_CAPTURE_QUALIFIED` is **not** claimed: it requires the
  spontaneous incident to have been captured and classified, and no spontaneous
  incident occurred during the qualification run.
- `LIVE_CAPTURE_INSUFFICIENT` is **not** claimed: the live capture itself
  SUCCEEDED — the W2 control produced and verified every required abort-origin
  fact.
- `BLOCKED_GUI_SUBSTRATE` / `BLOCKED_PROVIDER_CONFIGURATION` are **not** claimed:
  neither the GUI nor the provider blocked the qualification; the provider was
  live and the control ran through the production seams below the GUI.

The qualified facts are therefore:

1. The candidate contains the qualified TOC01 interruption classification and the
   ABOC01 incident-export changes (`explicit_abort_request` ×2,
   `run_abort_requested` ×4, `session-event-turn-complete-interrupted-resumable`
   ×1 in the candidate bundle).
2. Abort-origin evidence **survives the real provider-driven execution and the
   real incident capture path**: the origin was declared at the real abort seam,
   retained by the real recorder and real retention layer, and carried through
   the real ABOC01 export projection into the real incident archive, correlated to
   its request and terminal record.
3. The **specific cause of the historical spontaneous interruption remains
   unavailable** — no spontaneous incident occurred during the qualification run,
   and the origin of such an incident (as opposed to the origin of a deliberate
   operator cancellation) has not yet been observed.

### Captured archive path and SHA-256

| Fact | Value |
|---|---|
| Archive | `docs/acts/ACT-CLINEMM-ABORT-ORIGIN-LIVE-CAPTURE-01/evidence/w2-control/abort-origin-control-incident.zip` |
| SHA-256 | `d06696f45e3bfcf28540e166b3b5405fefb6a94fc719fcff3a3d30bf1d66d886` |
| Byte size | `7654` |

### Closure

One candidate build (`4.1.26-a5e9fac27`, VSIX sha256
`e8450a6a59bf83d0ffdfbcfcc50279b9c297438ed6ecaad6bf2c3603d0cee27c`), one live
positive control, one compact evidence report. Factory execution stops here:
normal operator dogfood resumes with the capture profile armed, until a
spontaneous incident supplies new causal evidence.
