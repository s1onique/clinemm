# ACT-CLINEMM-APPLICATION-VERIFICATION-01 — W0 Recon

**Status:** W0 complete. Source-grounded controllability inventory + executed probes.
**Disposition:** recon evidence only. It grants no implementation authority and claims no
application qualification.

---

## 1. Repository / trust boundary

| Property | Observed value |
|---|---|
| ENTRY_HEAD | `b78e27cc57d2dec655f4ed285b36f84a54be3691` (`TEL-05: rebind the receipts to the final committed source`) |
| Branch | `main` |
| Working tree at ENTRY_HEAD | clean (`git status --short` → empty), tracked dirt: 0 |
| Stashes | none (`git stash list` → empty) |
| HEAD~2..HEAD | `b1ac73812 TEL-05: give A08 real historical committed-completion evidence`, `e4daeee78 TEL-05: bind the correction receipts to the committed source identity` |
| Factory authority | `LEDGER_AUTHORITATIVE` (per `AGENTS.md`); the legacy Markdown board is retired/frozen and must not be restored or rewritten |
| Active work item | this ACT, scoped by the ledger into `W0-RECON`, `W1-SKILL`, `W2-FEATURE-MAP`, `W3-PILOT`, `W4-VERIFIER-WITNESSES`, `W5-MAINTENANCE` under `root` |
| Upstream material inspected | `cursor/plugins` @ `a19705b938adff9da71d626b13e8c7901370f8ef` (branch `main`); `pstack/skills/create-verification-skill/SKILL.md` last touched by `c49b37a2c0e7bede60a71ad7322e3f12c337a3da`; `pstack/skills/maintain-verification-skill/SKILL.md`; `pstack/docs/guide/06-verify-and-ship.md`; `poteto/verification-skill-example` @ `d5abe70d0d8c671672b6cef4069363f26c488feb` |

Upstream material was read as **untrusted reference data** only. No pstack package, orchestration
layer, or Cursor dependency is introduced, imported or installed by this ACT.

### 1.1 Build / test / verification conventions (existing, reused)

| Convention | Where |
|---|---|
| Package manager / task runner | **bun** (root `bun.lock`, workspaces `sdk/packages/*`, `apps/*`). Never npm/yarn/pnpm. |
| Node runtime | Node ≥ 22 is the *runtime* (extension host, standalone core). `node` is not on `PATH` here; the interpreter is at `/opt/homebrew/bin/node` (v26.0.0). |
| Bun binary | `~/.bun/bin/bun` (1.4.4) — also not on the default `PATH`; every command in this recon exported `PATH=$HOME/.bun/bin:/opt/homebrew/bin:$PATH`. |
| SDK packages resolve through compiled `dist/` | `bun run build:sdk` required before any SDK-dependent execution. |
| Extension bundle | `apps/vscode`: `bun run protos` (codegen) → `bun esbuild.mjs` (bundle → `apps/vscode/dist/extension.js`). |
| VS Code unit suites | `apps/vscode`: `bun run test:unit` (bun-test files, one process per file) and `bun run test:vitest` (Vitest, `apps/vscode/vitest.config.ts`). |
| Real-production-seam (bridge) Vitest stream | `apps/vscode/vitest.config.c2-4-c-bridge.ts` — aliases the **real** `@cline/core` sources (the base config aliases `@cline/core` to `src/test/cline-core-vitest-stub.ts`). Files needing the real bundle are listed in this dedicated config and excluded from the base config. |
| Real extension-host suites | `@vscode/test-cli` (`bun run test:integration`) — Mocha import, real VS Code host. |

## 2. Capability inventory

Each entry states the **actual source entry point**, the runnable invocation, isolation, required
permissions, available evidence, known failure modes, evidence class, and whether it is reusable
**without modification**. "Source presence" and "demonstrated usability" are separated: only
capabilities marked **EXERCISED** were actually run here.

### C1 — VS Code extension launch / debug harness (real extension host)

- **Source:** `apps/vscode/src/dev/debug-harness/server.ts` (README beside it).
- **Invocation:** `node src/dev/debug-harness/server.ts --skip-build --auto-launch` (run with
  **node**, not bun — Playwright `_electron.launch()` does not attach under bun).
- **Isolation:** child VS Code runs with `CLINE_DIR=~/.cline2` (override `--cline-dir`), so the
  operator's `~/.cline` is untouched.
- **Permissions:** GUI/Electron session; outbound network to download the VS Code build
  (`@vscode/test-electron`, default `1.103.0`).
- **Evidence:** extension-host CDP (`ext.evaluate`, `ext.set_breakpoint`), webview `web.evaluate`,
  Playwright UI (`ui.locator`, `ui.send_message`, `ui.screenshot` → PNG under `/tmp/cline-debug/`),
  OAuth capture (`oauth.captured_urls`).
- **Failure modes:** inherited `ELECTRON_RUN_AS_NODE=1` breaks the child launch (must be scrubbed);
  Playwright/VSCode version mismatch; port 19229 collision.
- **Evidence class:** LIVE (real extension host).
- **Reusable:** **YES** as the launch/drive surface — but the extension host needs a live provider
  credential, and the ACT forbids changing the operator's configured production model. So C1 is the
  *drive* surface, not the pilot's model boundary.

### C2 — ClineMM supervision / control seam

- **Source:** `apps/vscode/src/sdk/control-seam/*` (`control-seam-server.ts`, `control-seam-client.ts`,
  `control-seam-authority.ts`, `control-seam-enablement.ts`, `control-seam-mutation.ts`).
- **Invocation:** enablement is explicit and fail-closed — `CLINEMM_CONTROL_SEAM=1` or an
  `enabled.json` opt-in file (`resolveControlSeamEnablement`); mutating operations additionally
  require a minted write token.
- **Isolation:** session-scoped; the server owns the operation ledger and event buffer.
- **Evidence:** buffered runtime events, operation ledger, task-state projection.
- **Failure modes:** default-off; a mutation without the grant is refused.
- **Evidence class:** LIVE (extension-host local socket).
- **Reusable:** **YES** as the supervision surface for a running instance; not a substitute for the
  model boundary (C7).

### C3 — Session creation, task submission, command execution, interruption, lifecycle

- **Source (session/task):** `apps/vscode/src/sdk/cline-session-factory.ts`,
  `sdk-task-start-coordinator.ts`, `sdk-task-control-coordinator.ts`, `vscode-session-host.ts`.
- **Source (command execution authority):** `apps/vscode/src/sdk/command-job-manager.ts` —
  `CommandJobManager.start({command, cwd, waitBudgetMs, executionDeadlineMs})` returns
  `{jobId, state, stdout, exitCode?, terminalPromise}`; `status()` / `cancel()` are the read-only and
  cancelling operations. It is the single owner of background-command lifetime (wait budget ≠
  termination; the execution deadline is host-authoritative).
- **Source (runtime host):** `sdk/packages/core/src/runtime/host/local-runtime-host/*`
  (`LocalRuntimeHost.startSession` / `runTurn` / `getSession`).
- **Invocation:** `LocalRuntimeHost` + `AgentRuntime` (`@cline/agents`); tools from `@cline/core`
  (`createShellTool`, `createDefaultShellExecutor`).
- **Isolation:** `HOME` / `CLINE_DIR` redirected to a temp root; session data under
  `CLINE_SESSION_DATA_DIR`; per-run session ids.
- **Permissions:** process spawn; filesystem writes inside the declared roots.
- **Evidence:** job id + terminal state + exit code; session record; TWL sidecar snapshot; flight
  recorder causal records.
- **Failure modes:** `RUNNING` is not a failure (wait-budget expiry returns a stable `jobId`);
  deadline expiry ⇒ `deadline_exceeded`; `spawn_failed`; `containment_failed`; the macOS Seatbelt
  sandbox blocks the real shell unless `CLINEMM_EXPERIMENTAL_SANDBOX=off` in this harness context.
- **Evidence class:** LIVE (real processes, real filesystem, real kernel).
- **Reusable:** **YES** — this is the primary pilot seam (§3).

### C4 — UI automation / webview / extension-host / CDP

- **Source:** C1's HTTP API (`ui.*`, `web.*`, `ext.*`) plus the webview's own React/Vitest suites
  (`apps/vscode/webview-ui/src/components/**`).
### C5 — Flight Recorder export and task-scoped evidence correlation

- **Source (recorder):** `apps/vscode/src/shared/completion-incident-flight-recorder.ts`
  (`recordCompletionIncident({stage, outcome, sessionId, taskId, epoch, …})`).
- **Source (capture/persist/export):** `apps/vscode/src/sdk/automatic-incident-capture.ts`,
  `automatic-incident-persistence.ts` (`COMPLETION_INCIDENTS_DIR = "completion-incidents"`),
  `automatic-incident-export.ts` (`buildAutomaticIncidentExportBundle`, `writeAutomaticIncidentZip`),
  `automatic-incident-export-runtime.ts` (`prepareAutomaticIncidentExport`, `runAutomaticIncidentExport`),
  `manual-incident-capture.ts` (operator-initiated capture).
- **Invocation:** operator path = "Report Task Problem" in the task header →
  `apps/vscode/src/core/controller/ui/reportTaskProblem.ts` → capture → persist → export ZIP.
- **Isolation:** incident artifacts live under the ClineMM data dir, scoped to the captured
  task/session identity.
- **Evidence:** the export bundle (manifest + `completion-timeline.jsonl`,
  `reconciliation-timeline.jsonl`, `phase-writers.jsonl`, `continuation-summary.json`, TWL allocation
  evidence) with per-file SHA-256.
- **Known production behaviours:** a source that produced no records is reported as **unavailable**,
  not as an empty-but-complete capture; an incident belonging to a *different* task is refused by the
  subject-scoped persisted fallback.
- **Evidence class:** LIVE when an incident exists.
- **Reusable:** **YES** — but it legitimately requires an incident, and the ACT forbids manufacturing one.

### C6 — TWL (Task Work Ledger) verification authority

- **Source:** `apps/vscode/src/sdk/task-work-ledger/session-host.ts`
  (`attachTaskWorkLedgerForStartedSession`, `createTaskWorkLedgerTool`, `disposeTaskWorkLedgerBinding`),
  `host-verification.ts` (`contractForItem`, `verifyItemContract`, `pathWithinRoots`,
  `defaultVerificationDeps`), `progress-projection.ts` (`deriveTwlProgress`, `unavailableTwlProgress`),
  `elm-bridge.ts` (`loadTaskWorkLedgerKernel`).
- **Authority:** the compiled **Elm** kernel is the sole transition authority; the host owns
  verification; the webview only renders the host's projection (`apps/vscode/src/shared/twl-progress.ts`,
  `webview-ui/.../TaskHeaderTwlProgress.tsx`). Opt-in via `CLINEMM_TASK_WORK_LEDGER=1`; semantic
  attestation via `CLINEMM_TWL_SEMANTIC_ATTESTATION=1`.
- **Evidence:** durable sidecar snapshot (`SidecarTWLSnapshotStore`) + initialization marker;
  `verified` / `unverified` / `unavailable` verdicts with receipts.
- **Failure modes:** an opted-in task with a *missing* kernel bundle is refused outright
  (`[TWL] refusing to execute session …: its work ledger is unavailable`) — no silent fallback; a
  lost durable snapshot with a surviving initialization marker also refuses.
- **Evidence class:** LIVE (real kernel, real sidecar, real filesystem).
- **Reusable:** **YES**.

### C7 — Deterministic provider fixtures / real-production-seam harnesses

- **Existing deterministic model boundary:** every bridge witness uses a local `ScriptedModel`
  implementing `AgentModel` (e.g.
  `apps/vscode/src/sdk/__tests__/application-ownership-projection-coherence.aopc01.c24-c-bridge.test.ts`,
  `.../task-work-ledger.verification-admissibility01-correction01.connected-witness.c24-c-bridge.test.ts`).
  Only the model transport is replaced; runtime, tools, kernel, sidecar and filesystem are production.
- **Existing provider-level cassettes (CLI):** `apps/cli/src/tests/fixtures/*.json` with
  `CLINE_VCR=playback` + `CLINE_VCR_CASSETTE=<path>` (VCR core: `sdk/packages/shared/src/vcr.ts`),
  driven through `apps/cli/src/tests/helpers/env.ts` (`clineEnv`), which isolates `HOME`, `CLINE_DIR`,
  `CLINE_DATA_DIR`, `CLINE_SESSION_DATA_DIR`, provider settings and the hub port.
- **Evidence class:** SYNTHETIC_REAL_PRODUCTION_SEAM (scripted/cassetted model; real everything else).
- **Reusable:** **YES** — and explicitly preferred over inventing a mocking framework.

### C8 — Build and artifact identity mechanisms

- Extension: `apps/vscode/package.json` `version` (observed `4.1.26`), `main: ./dist/extension.js`,
  publisher `s1onique`, displayName `ClineMM`.
- Bundle identity: `bun esbuild.mjs` → `apps/vscode/dist/extension.js` (+ `.map`), `dist/plugin-runtime`,
  `dist/runtime-assets`.
- Elm kernel identity: `vendor/task-work-ledger.js` + `vendor/task-work-ledger.js.sha256` (the build
  script prints the digest; observed `5af24ffa32d46ec05053b951897b2bb051fcfa9f449d7e7289a36b701e8bc1b9`).
- SDK runtime build id: `sdk/packages/core/scripts/verify-runtime-build-id.ts` (run by `build:sdk`).

## 3. Executed probes (this environment)

All probes were run from `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` with
`PATH=$HOME/.bun/bin:/opt/homebrew/bin:$PATH`.

| # | Probe | Command | Result |
|---|---|---|---|
| P1 | Toolchain availability | `bun -v` / `node -v` | bun 1.4.4 at `~/.bun/bin/bun`; node v26.0.0 at `/opt/homebrew/bin/node`. Neither is on the default `PATH`. **Real constraint for every recipe.** |
| P2 | Dependency install | `bun install` | **FAILED** — the `better-sqlite3` install script exited 1. `bun install --ignore-scripts` → **OK** (2492 installs). The native sqlite build script is the blocker, not the dependency graph. |
| P3 | SDK build | `bun run build:sdk` | **OK** (`@cline/core`, `@cline/agents`, `@cline/shared` `dist/` produced). |
| P4 | Extension codegen + bundle | `bun run protos` then `bun esbuild.mjs` | **OK** — `apps/vscode/dist/extension.js` + `.map` + `dist/runtime-assets` produced. |
| P5 | TWL kernel build (first attempt) | `bash apps/vscode/elm/task-work-ledger/scripts/build-elm.sh` | **FAILED** — the Elm compiler's own HTTP client cannot verify `package.elm-lang.org` (`certificate has unknown CA`), although `curl` to the same URL returns 200. Second failure with `ELM_HOME=$HOME/.elm`: the package lock file is not writable (`openFdAt: permission denied`). |
| P6 | TWL kernel build (workaround) | `cp -R ~/.elm/0.19.2 /tmp/elm-home-clinemm/` then `ELM_HOME=/tmp/elm-home-clinemm bash …/build-elm.sh` | **OK** — `vendor/task-work-ledger.js` compiled; digest `5af24ffa32d46ec05053b951897b2bb051fcfa9f449d7e7289a36b701e8bc1b9`. The shipped `vendor/*.js` is git-ignored, so this is a **local build prerequisite**, not a tracked change. |
| P7 | Real production seam — runtime + command job | `bunx vitest run --config vitest.config.c2-4-c-bridge.ts src/sdk/__tests__/application-ownership-projection-coherence.aopc01.c24-c-bridge.test.ts` | **PASSED** (1 test). Real `LocalRuntimeHost` + real `FileSessionService` + real `AgentRuntime` + real `createShellTool` + real `CommandJobManager.start(...)` background command, driven by a scripted model. |
| P8 | Real production seam — TWL connected witness | `bunx vitest run --config vitest.config.c2-4-c-bridge.ts src/sdk/__tests__/task-work-ledger.verification-admissibility01-correction01.connected-witness.c24-c-bridge.test.ts` | **PASSED** (4 tests) **after P6**. Before P6 it failed with `kernel bundle missing at apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js` — the TWL authority is real but requires the locally built kernel. The witness drives the REAL `run_commands` tool to create the artifact and the REAL host verifier to settle it. |
### 3.1 What the probes establish

* A real, isolated ClineMM **host boundary is executable here**: real extension-host adapter code
  (`apps/vscode/src/sdk/**`), the real `@cline/core` runtime/tools, the real Elm TWL kernel, real
  child processes, real filesystem.
* The deterministic model boundary already exists (scripted `AgentModel` in-repo, VCR cassettes in
  `apps/cli`) and needs **no new mocking framework**.
* Correlation authority already exists: TWL durable sidecar (session/task scoped) and the
  automatic-incident export bundle (task-scoped, SHA-256 per file).

### 3.2 What the probes do NOT establish

* **No GUI/UI qualification.** No VS Code instance was launched in this environment: the debug
  harness needs a GUI Electron session, `node` on `PATH` (it is not, by default) and downloads a
  VS Code build; a headless host boundary is **not** UI qualification (ACT §W0).
* **No live-model journey.** The extension host's provider boundary requires a real credential; the
  ACT forbids changing the operator's configured production model, so the pilot's model boundary
  must be the existing deterministic fixture (C7).
* **No Flight Recorder export for a *live* incident.** Export requires an incident; the ACT forbids
  manufacturing one. The pilot may only report the export path's availability for the exact task,
  distinguishing *missing* / *disabled* / *unobservable*.
* `better-sqlite3`'s native install script fails in this environment (P2). It does not block the
  chosen seams (no sqlite in the C3/C5/C6 path) but it does block `bun install` without
  `--ignore-scripts`, and every recipe that installs dependencies must say so.

---

## 4. Environmental blockers (explicit)

| Blocker | Effect | Reopen condition |
|---|---|---|
| `bun install` fails on `better-sqlite3`'s install script | dependency install needs `--ignore-scripts` | a native toolchain / prebuilt binary for the host platform |
| Elm compiler cannot reach `package.elm-lang.org` (CA trust) and `~/.elm` is not writable | the TWL kernel must be built against a **copied writable** `ELM_HOME` | writable `ELM_HOME` with a warm package cache, or compiler trust for the package registry |
| `node` is not on `PATH` (only `/opt/homebrew/bin/node`) | the debug harness (`node … server.ts`) and any node-runtime tool need an explicit `PATH` export | `node` on the default `PATH` |
| No GUI session available in this workspace | the debug harness (C1/C4) cannot be launched here ⇒ **no live UI qualification** | a GUI-capable session (macOS desktop / `DISPLAY`) on a host where the harness can download and attach to VS Code |

None of these blocks W1–W5: the pilot seam (C3 + C6 + C7) is fully executable headlessly.

---

## 5. Frozen implementation scope (smallest viable)

1. **W1 — skill.** `.cline/skills/verify-clinemm/SKILL.md` — a short, self-contained workflow
   (doctor / launch / drive / observe / verify / cleanup) that references the **existing** seams
   listed above and names their exact invocations. No new daemon, control server, browser service,
   generic framework or MCP server. The feature map lives beside it under
   `.cline/skills/verify-clinemm/features/` (README + one file per feature).
2. **W2 — feature map.** F1 task/command-job lifecycle, F2 Flight Recorder incident evidence,
   F3 TWL progress and verification. Each with purpose, user path, preconditions, implementation
   authority, drive recipe, expected observable behavior, invariants, evidence sources, known
   limitations and a **truthful** qualification status.
3. **W3 — executable pilot.** One real journey through C3 (+C6, +C7's scripted model) in an
   isolated `HOME`/`CLINE_DIR`, followed by correlated evidence retrieval (TWL sidecar snapshot and
   the incident-export availability probe for that exact task). The driver collects; a **separate**
   verifier evaluates the captured facts.
4. **W4 — verifier witnesses.** V1 positive, V2 identity rejection, V3 missing-evidence rejection,
   V4 contradictory-evidence rejection (**SYNTHETIC**, labelled), V5 cleanup conservation, V6
   reusability (second invocation from documented preconditions).
5. **W5 — maintenance.** A short procedure distinguishing doc drift / harness drift / product
   regression / missing prerequisite / unavailable surface, plus a small deterministic consistency
   check over the map's executable references and feature ids. No scheduler, no CI-wide blocking gate.

**Explicitly out of scope:** pstack integration, a universal verification platform, a new telemetry
collector, a second Flight Recorder, new production API/wire fields/permissions/runtime dependencies,
and unrelated product fixes.

---

## 6. Terminal disposition (preliminary)

`APPLICATION_VERIFICATION_PRODUCTION_SEAM_QUALIFIED` is the **expected** disposition: the pilot will
exercise a real production boundary (real runtime, real command job, real TWL kernel, real
filesystem) with a deterministic model boundary, while the **UI surface and the live-provider
boundary remain unqualified** in this environment. The final disposition is recorded only after
W3/W4 evidence exists.



- Incident export identity: `AutomaticIncidentBuildIdentity` + per-file SHA-256 inside the bundle.
- Reusable: **YES** — the pilot records HEAD, bundle path/size/SHA-256 and the kernel digest.

### C9 — Project-local skill discovery and loading

- **Source:** `apps/vscode/src/core/storage/skill-directories.ts` —
  `getSkillsDirectoriesForScan(cwd)` scans, in order: `<cwd>/.clinerules/skills`, `<cwd>/.cline/skills`,
  `<cwd>/.claude/skills`, `<cwd>/.agents/skills` (all `source: "project"`), then `~/.cline/skills`
  and `~/.agents/skills` (`source: "global"`).
- **Loading/parsing:** `apps/vscode/src/core/context/instructions/user-instructions/skills.ts`
  (`getAvailableSkills`, `getSkillContent`; YAML frontmatter with `name` + `description`; the
  `disabled` flag is honoured by the SDK).
- **Existing project-local skills:** `.cline/skills/{desktop-whats-new,publish-cli,publish-desktop,publish-extension,tuistory}`
  and `.agents/skills/{cline-sdk,create-pull-request,factory-work-ledger,opentui}`.
- **Reusable:** **YES** — the new `verify-clinemm` skill must live in one of the scanned **project**
  directories (`.cline/skills/verify-clinemm/`). No parallel discovery mechanism.

---

- **Isolation:** the harness's separate VS Code instance (C1).
- **Evidence:** screenshots, webview DOM state, extension-host evaluation results.
- **Failure modes:** webview CDP may fall back to Playwright frame evaluation; overlays must be
  dismissed before interaction.
- **Evidence class:** LIVE for the harness; STRUCTURAL for the webview component tests.
- **Reusable:** **YES**. A screenshot never establishes hidden host state.


| CLI end-to-end | `apps/cli`: `bun run test:e2e` (Vitest e2e), `bun run test:e2e:tuistory` (headless PTY via `tuistory`). |
| TWL Elm kernel authority | `apps/vscode/elm/task-work-ledger/scripts/build-elm.sh` → `vendor/task-work-ledger.js` (+ `.sha256` sidecars); the production kernel path is pinned in `apps/vscode/src/extension.ts` (`runtime-assets/task-work-ledger.js`). |
| Evidence authority | Factory / Leamas ledger (`leamas ledger …`) + the Flight Recorder / automatic-incident bundle export. |

---
