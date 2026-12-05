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
