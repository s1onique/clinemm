# ACT-CLINEMM-APPLICATION-VERIFICATION-01 — Terminal report

**Disposition: `APPLICATION_VERIFICATION_PRODUCTION_SEAM_QUALIFIED`.**

The reusable verification skill and its driver executed a **declared real production journey**,
produced **correlated** evidence that an **independent verifier** judged, survived the **negative
witnesses**, and demonstrated **safe cleanup and repeatability**. Complete application/UI execution
remains unavailable in this environment; the unqualified boundaries and their exact reopen
conditions are named below.

---

## 1. What the next agent can now do that previously required rediscovery or operator intervention

| Before | Now |
|---|---|
| Discovering which production seams exist, and which of them actually run | The skill names them with their exact invocations, and the recon records which were **demonstrated** versus merely present. |
| Hand-building an isolated environment per run | `bun .cline/skills/verify-clinemm/` → SKILL.md §2a gives the copy-paste prerequisites (`build:sdk`, the writable-`ELM_HOME` Elm kernel build, the dedicated Vitest config). |
| Driving a real task/command job and proving it settled | `cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts` — one command, real command job, real TWL verification, correlated evidence. |
| Deciding whether evidence is good | `apps/vscode/src/dev/verify-clinemm/evidence.ts` evaluates captured facts (identity, side effect on disk, TWL verdict, incident availability, cleanup) and returns PASS/FAIL with machine-readable failure codes. The driver never gets to assert its own success. |
| Collecting incident evidence by hand | The export path is probed for the exact task and the outcome is classified `available` / `missing` / `disabled` / `unobservable` with the production reason. |
| Hand-checking whether the map still matches the code | `bun .cline/skills/verify-clinemm/scripts/check-feature-map.ts` — deterministic drift check with a proven negative witness. |
| Asking the operator for diagnostics | Evidence is written to a named location and survives cleanup; the run is fully automatable (0 manual interventions observed). |

## 2. Which production boundaries were actually exercised

| Boundary | Source | Exercised |
|---|---|---|
| Command-job lifetime, authoritative settlement | `apps/vscode/src/sdk/command-job-manager.ts` (`CommandJobManager.start/status/terminalPromise`) | **YES** — a real child process; `terminalState=exited`, `exitCode=0`, stable `jobId` |
| TWL identity attachment | `apps/vscode/src/sdk/task-work-ledger/session-host.ts` (`attachTaskWorkLedgerForStartedSession`) | **YES** — attached at the ordinary boundary |
| TWL transition authority | the compiled **Elm** kernel | **YES** — the obligation was committed through it |
| TWL host verification | `task-work-ledger/host-verification.ts` | **YES** — `verdict=verified`, `itemState=verified`, `ledgerRevision=5` |
| TWL durable state | `SidecarTWLSnapshotStore` | **YES** — the sidecar revision agrees with the committed revision |
| Incident export preparation | `apps/vscode/src/sdk/automatic-incident-export-runtime.ts` | **YES (availability/identity only)** — truthfully `missing` with the production reason |
| Model transport | the existing scripted `AgentModel` fixture | **REPLACED BY DESIGN** — the only replaced boundary |
| `AgentRuntime` → `run_commands` tool dispatch | `@cline/agents` + `@cline/core` | **NO** — the pilot drove the command manager directly |
| Webview / chat-row presentation | `apps/vscode/webview-ui/**` | **NO** — no GUI session |
| Real extension host (VS Code) | `apps/vscode/src/dev/debug-harness/server.ts` | **NO** — no GUI session |
| Live model provider | — | **NO** — the operator's configured production model must not change |

## 3. What behavior was independently established

1. A command job started through the production manager **settles**, and its terminal state and
   exit code are the authority (not the request's return value).
2. The command's **side effect is real**: the artifact exists on disk, and the verifier re-reads
   and re-hashes it itself.
3. The TWL **host verifier** settles a machine-checkable obligation only when the condition
   actually holds (`verified`), and the durable sidecar agrees with the committed revision.
4. The incident export path reports **absence honestly** for this task instead of presenting an
   empty-but-complete capture.
5. The **verifier itself** refuses foreign-identity evidence, refuses evidence with a mandatory
   observable omitted, and refuses evidence that contradicts the filesystem (V2–V4).


## 4. What remains unobservable or unqualified

| Unqualified | Why | Exact reopen condition |
|---|---|---|
| UI behaviour (chat-row terminal pill, TWL progress row) | No GUI session in this workspace; a headless host boundary is **not** UI qualification | A GUI-capable session where `apps/vscode/src/dev/debug-harness/server.ts` can download and attach to VS Code (run with `node`, scrub the inherited `ELECTRON_*`/`VSCODE_*` env) |
| Model-driven task submission through `AgentRuntime` → `run_commands` | The pilot drove the command manager directly | An authorized deterministic provider fixture wired at the model boundary (the in-repo `ScriptedModel` pattern) |
| A populated Flight Recorder export bundle | No real incident existed for the run's task; manufacturing one is forbidden | A real incident for a real task (operator capture, or a genuinely failing task) plus a GUI session for the operator path |
| TWL completion hold / round-quantum accounting, semantic attestation | Not part of the bounded pilot | Extend the pilot recipe; the existing verifier assertions are the extension point |
| `bun install` without `--ignore-scripts` | The `better-sqlite3` native install script fails here | A native toolchain / prebuilt binary for the host platform |

## 5. The smallest useful next extension

**Add a feature file plus its recipe** — not infrastructure. The driver, the verifier, the evidence
format and the V1–V6 witnesses already exist. The single highest-value addition is a **UI feature
entry** (F4: the chat-row terminal pill) that becomes drivable the moment a GUI session exists,
because the same terminal-state facts it renders are already captured and independently verified
by the host.

---

## 6. Measurements (observed, not estimated)

| Measure | Observed |
|---|---|
| Setup (one-time, environment only) | `bun install --ignore-scripts` (~67 ms, cache warm) → `bun run build:sdk` (≈8 s) → Elm kernel build (≈10 s) → `bun run protos` + `bun esbuild.mjs` (≈27 s) |
| Drive (real command job + TWL verification + incident probe) | **54–120 ms** per run (recorded in each evidence record as `timings.driveMs`) |
| Evidence collection | **0 ms** beyond the drive (the evidence is captured inline; the record is written once) |
| Verification (independent evaluation of the captured record) | **< 1 ms** (pure function over the record plus one filesystem re-hash) |
| Cleanup | **0–1 ms** |
| Whole witness suite (V1–V6, incl. two full runs in V6) | **≈ 5.4 s** wall clock (`1 file / 6 tests PASSED`) |
| Manual operator interventions | **0** — the journey runs end-to-end from the documented preconditions |
| Undocumented steps required for the second invocation | **0** — V6 runs the same recipe from the documented preconditions |
| Reusable vs one-off tooling | **Reusable**: 1 skill, 1 feature map, 1 driver, 1 verifier, 1 witness suite, 1 consistency check. **One-off**: none (the pilot needed no new mock, no new fixture framework, no new daemon) |

No comparable manual baseline exists in this repository, so **no speedup percentage is claimed**.

## 7. Terminal disposition

`APPLICATION_VERIFICATION_PRODUCTION_SEAM_QUALIFIED` — a real production boundary was exercised
(real command job, real TWL kernel, real host verifier, real filesystem, real export path), the
evidence was correlated and independently verified, the negative witnesses passed, cleanup was
conservative, and the recipe repeated without undocumented knowledge. **UI and live-provider
boundaries are NOT qualified**, and the exact reopen conditions are stated in §4.

## 8. What was deliberately NOT done

- No pstack integration, no Cursor dependency, no upstream orchestration layer.
- No daemon, control server, browser-automation service, generic verification framework, or new
  MCP server; no new production API, wire field, permission grant or runtime dependency.
- No new telemetry collector, no second Flight Recorder, no unrelated product fix.
- No incident was manufactured and no internal application state was mutated to force an export.
- The operator's installed extension, `~/.cline` data, shared session and configured production
  model were not touched.
- The frozen legacy Markdown board was not restored, rewritten or hand-edited; the epic board was
  updated through the canonical ledger CLI and its generated projection.
- No successor ACT was opened.
