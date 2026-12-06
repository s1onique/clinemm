---
name: verify-clinemm
description: Drive and verify real ClineMM behavior from a cold start — establish verification environment identity, launch or attach to an isolated instance, drive a real task and command job through production seams, retrieve task-correlated evidence (TWL sidecar, Flight Recorder incident availability), evaluate that evidence with deterministic assertions, and clean up only run-owned resources. Use when asked to prove, reproduce, regression-test or capture evidence of ClineMM application behavior (task lifecycle, command jobs, incident evidence, TWL verification) instead of merely asserting that code compiles.
---

# verify-clinemm

This skill explains **how to verify ClineMM**. It introduces no new daemon, control server, MCP
server or test framework: every step names an **existing** production seam and an **exact**
invocation. Deterministic tools establish the facts; this document only routes you.

Companion feature map: [`features/README.md`](features/README.md). Maintenance procedure:
[`MAINTENANCE.md`](MAINTENANCE.md). Recon evidence (source entry points, isolation, failure
modes, evidence classification):
`docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-01/RECON.md`.

Existing helpers shipped with this skill (both runnable as shown):

| Helper | Invocation | Purpose |
|---|---|---|
| Pilot driver + witnesses | `cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts` | Runs the real production seam and captures the evidence record. Add `VERIFY_CLINEMM_EVIDENCE_DIR=<dir>` to keep the artifacts. |
| **Connected journey (the qualified level)** | `cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts src/dev/verify-clinemm/__tests__/verify-clinemm.connected-journey.test.ts` | ONE causally connected application task journey through the real runtime, the real tool dispatch, the real command-job settlement, the real ledger verification and the real completion boundary — plus the J1–J8 witnesses. |
| **Completion-authority witnesses** | `cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts src/dev/verify-clinemm/__tests__/verify-clinemm.completion-authority.test.ts` | The C1–C7 witnesses: the predecessor's held completion is refused; the REAL completion authority HOLDS while root work remains and then ACCEPTS; and the verifier refuses contradictory durable state, foreign artifacts, non-completed runtime outcomes and failed cleanups. |
| **Notification-driven journey (Level 4)** | `cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts src/dev/verify-clinemm/__tests__/verify-clinemm.notification-journey.test.ts` | ONE application task that continues because a REAL background job's terminal notification was admitted by the production notification authority — plus the causal-discriminator (N2), the ownership witnesses (O1–O4) and the verifier's SYNTHETIC negative witnesses (V-N1…V-N7). |
| **Application-host background-wait continuation (Level 5)** | `cd apps/vscode && bunx vitest run --config vitest.config.c2-4-c-bridge.ts src/sdk/__tests__/application-host-continuation01.avhc01.c24-c-bridge.test.ts` | ONE application task PARKED in the REAL production background-wait condition, resumed AUTONOMOUSLY by a REAL production terminal notification, with the correlated terminal outcome consumed by the model — plus the withheld-delivery discriminator that attributes the continuation to the delivery. |
| Authority-preflight witnesses | `bunx vitest run --config vitest.config.verify-clinemm.ts src/dev/verify-clinemm/__tests__/verify-clinemm.authority-witnesses.test.ts` | The A1–A4 counterexamples (invocation substitution, filesystem containment, build identity, runner failure propagation). |
| Verifier witnesses | `bunx vitest run --config vitest.config.verify-clinemm.ts src/dev/verify-clinemm/__tests__/verify-clinemm.verifier.test.ts` | The V1–V6 witnesses. |
| Correction witnesses | `bunx vitest run --config vitest.config.verify-clinemm.ts src/dev/verify-clinemm/__tests__/verify-clinemm.correction-witnesses.test.ts` | The C1–C9 witnesses (one per reproduced counterexample). |
| Feature-map consistency check | `bun .cline/skills/verify-clinemm/scripts/check-feature-map.ts` | Deterministic drift check over the map's links, ids and referenced paths (exit 1 on drift). |

### The verification levels

| Level | What it proves | Command |
|---|---|---|
| **Direct production-seam probe** | one real boundary (command job, ledger verification) driven on its own | the pilot driver above |
| **Connected runtime/tool journey** | ONE task traversed the runtime, the tool dispatch, the command-job settlement and the ledger verification, and an independent verifier established their causal association | the connected-journey command above |
| **Authoritatively completed application journey** | The same journey PLUS the REAL application completion authority: the outstanding-work hold was witnessed at the model boundary, the remaining obligation was settled through the authorized model-callable protocol, and the authority ACCEPTED with a durable terminal disposition | the completion-authority command above |
| **Notification-driven autonomous continuation** | The same journey PLUS the REAL notification mechanism: the task continued because a real background job's terminal notification was ADMITTED by the production notification authority, an authorized continuation was dispatched, and the production wake prompt actually reached the model — established with a withheld-delivery control that isolates the delivery as the cause | the notification-journey command above |
| **Application-host background-wait continuation** | Level 4 PLUS the REAL **host wait boundary**: the task was PARKED in the production background-wait condition (the background job was still running, the notification obligation was outstanding, and the host's queue refused to drain), and it was resumed by the production notification path ALONE — no driver-issued resume, continue, run or submit — so the production wake prompt reached the model and the model consumed the correlated terminal outcome. Established with a withheld-delivery control that keeps the settlement and the admission intact while withholding the delivery. | the application-host-continuation command above |

Only the connected level licenses the phrase "the application journey ran", only the
authoritatively completed level licenses "the application task was completed", and only the
notification-driven level licenses "the notification woke the application". The direct probe is
kept for fast diagnosis.

**Level 4 preconditions that the lower levels do not need:** the generated
`apps/vscode/src/shared/proto/` tree must exist (`bun run protos` from `apps/vscode`), the Elm
TWL kernel must be built, and `node` must be on `PATH`. The full recipe — the exact steps,
the behavioural assertions, the evidence location, the ownership constraints, the exercised and
unqualified boundaries and the cleanup procedure — is in
[`features/f1-task-command-job-lifecycle.md`](features/f1-task-command-job-lifecycle.md) under
"Level 4 — notification-driven autonomous continuation".


---

## 0. Non-negotiables

1. **Never** change the operator's installed extension, their `~/.cline` data, their shared
   session, or their configured production model.
2. **Never** reuse a previous run's evidence as evidence of *this* execution.
3. A command exiting 0 is **not** evidence of the intended behavior. Evaluate the captured facts.
4. A screenshot is **not** evidence of hidden host state.
5. A task id you were handed is **not** proof of causal association — correlate it.
6. Cleanup removes **only** resources this run created. Evidence survives cleanup.
7. Do not manufacture an incident (or mutate internal state) to make an export succeed.

---

## 1. doctor — establish the verification environment identity

Run first, and again after any failed drive.

```bash
export PATH="$HOME/.bun/bin:/opt/homebrew/bin:$PATH"   # bun and node are NOT on the default PATH here
cd <repository-root>

bun -v && node -v                        # bun 1.4.4 / node >= 22
git rev-parse HEAD && git status --short # SUBJECT_HEAD + working-tree cleanliness
git stash list                           # protected work must be preserved
```

Record in the run manifest:

- **ENTRY_HEAD** — the commit the run was planned against.
- **SUBJECT_HEAD** — the commit actually exercised (must equal ENTRY_HEAD unless you state why).
- **Extension identity** — `apps/vscode/package.json` `version` / `displayName` / `publisher`.
- **Elm TWL kernel digest** — `sha256sum apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`
  (see §2 for how to build it; the file is git-ignored, so a missing digest means the TWL seam is
  **unavailable**, not broken).

If `bun install` is needed use `bun install --ignore-scripts`: the `better-sqlite3` native install
script fails in this environment (recon blocker). Build the SDK before any SDK-dependent run:

```bash
bun run build:sdk
```

---

## 2. launch — obtain an authorized, isolated instance

Two authorized launch surfaces. Pick by what you must prove.

### 2a. Isolated host boundary (headless; **the default**)

A real production seam: the real `@cline/core` runtime and tools, the real extension-host adapter
code under `apps/vscode/src/sdk/**`, the real Elm TWL kernel, real child processes, real
filesystem. Only the **model transport** is deterministic (an existing scripted-model boundary — §4).

Prerequisites (both verified in recon):

```bash
# (a) the Elm TWL kernel must exist; the compiler cannot reach package.elm-lang.org
#     and ~/.elm is not writable, so use a copied, writable ELM_HOME:
mkdir -p /tmp/elm-home-clinemm && cp -R ~/.elm/0.19.2 /tmp/elm-home-clinemm/
ELM_HOME=/tmp/elm-home-clinemm bash apps/vscode/elm/task-work-ledger/scripts/build-elm.sh

# (b) the dedicated Vitest config that aliases the REAL @cline/core sources
#     (the base config aliases @cline/core to a stub — that is NOT the real runtime)
cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts
```

Isolation guarantees: the pilot allocates its scratch root with an **exclusive unique-directory
creation** (`mkdtemp`), so a pre-existing directory is never adopted and never deleted by the run;
it redirects `HOME`, `CLINE_DIR` and `CLINE_SESSION_DATA_DIR` into that root; it uses a
per-invocation session id allocated by the caller; and it writes only inside its own evidence
namespace, which is itself an exclusive unique directory inside the destination you name.
`apps/vscode/src/sdk/command-job-manager.ts` is the single owner of command lifetime; the macOS
Seatbelt sandbox must be off for a real shell in this harness context
(`CLINEMM_EXPERIMENTAL_SANDBOX=off`).

### 2b. Real extension host (GUI) — when UI behavior must be proven

```bash
cd apps/vscode
env -u ELECTRON_RUN_AS_NODE -u ELECTRON_NO_ATTACH_CONSOLE \
    -u VSCODE_CLI -u VSCODE_CODE_CACHE_PATH -u VSCODE_CRASH_REPORTER_PROCESS_TYPE \
    -u VSCODE_CWD -u VSCODE_ESM_ENTRYPOINT -u VSCODE_HANDLES_UNCAUGHT_ERRORS \
    -u VSCODE_IPC_HOOK -u VSCODE_NLS_CONFIG -u VSCODE_PID -u VSCODE_L10N_BUNDLE_LOCATION \
    node src/dev/debug-harness/server.ts --skip-build --auto-launch
```

- Run it with **node**, not bun: Playwright's `_electron.launch()` never finishes attaching under bun.
- The child VS Code runs with `CLINE_DIR=~/.cline2` (override `--cline-dir`), so the operator's
  data is untouched.
- Readiness = `curl localhost:19229/api -d '{"method":"status"}'` reports `connected`.
- **Unavailable in a headless workspace.** If you cannot launch it, say so and fall back to §2a;
  a headless host boundary is **not** UI qualification.
- Before interacting, dismiss promotional overlays and navigate with `ui.command_palette`
  (not by hunting for small icons).

---


## 3. drive — exercise the behavior

Driving rules that hold for both surfaces:

- Use the **real entry point** for the seam you claim: `CommandJobManager.start(...)` for command
  jobs, `AgentRuntime.run(...)` for a turn, `attachTaskWorkLedgerForStartedSession(...)` for a
  ledger-backed session.
- Prefer **stable handles** (job ids, session ids, file paths) over coordinates or screen order.
- **Observe after every action**; never infer the state from the request that produced it.
- A `RUNNING` command result is not a failure: wait for the authoritative terminal state
  (`terminalPromise` / `manager.status(...)`), then record `terminalState` and `exitCode`.

Concrete recipes live in the feature map:

| Feature | Recipe |
|---|---|
| F1 task & command-job lifecycle | `features/f1-task-command-job-lifecycle.md` |
| F2 Flight Recorder incident evidence | `features/f2-flight-recorder-incident-evidence.md` |
| F3 TWL progress & verification | `features/f3-twl-progress-and-verification.md` |

---

## 4. observe — retrieve correlated evidence

Evidence must be **task/session correlated**, and the correlation must be *observed*, not asserted.

| Evidence source | Authority | Correlation key |
|---|---|---|
| Command job outcome | `CommandJobManager` terminal snapshot | `jobId` + owning session id |
| TWL durable ledger | `SidecarTWLSnapshotStore` (sidecar snapshot + initialization marker) | `sessionId` |
| TWL verification receipt | host verifier (`verifyItemContract` → `verified` / `unverified` / `unavailable`) | item id + condition |
| Flight Recorder incident | `prepareAutomaticIncidentExport` / export ZIP (manifest + per-file SHA-256) | incident id + captured task id |
| Model/agent trace | runtime events (`tool-finished`, `turn-started`, …) | session id + run id |

Rules:

- The **only replaced boundary** permitted without a separate authorization is the model transport.
  Use the existing deterministic boundary: an in-repo `ScriptedModel` implementing `AgentModel`
  (see `apps/vscode/src/sdk/__tests__/application-ownership-projection-coherence.aopc01.c24-c-bridge.test.ts`),
  or the CLI's recorded cassettes (`CLINE_VCR=playback` + `CLINE_VCR_CASSETTE=<path>`, VCR core in
  `sdk/packages/shared/src/vcr.ts`). **Do not** create a new mocking framework.
- **The bounded pilot replaces nothing, because it drives no model at all.** It drives the REAL
  `CommandJobManager` directly. The model-driven application lifecycle is therefore
  **`NOT_EXECUTED`** — do not report it as exercised, and do not leave a scripted-model fixture
  standing in for it.
- Distinguish **missing** (no incident exists), **disabled** (the recorder/capture is off) and
  **unobservable** (the surface cannot be read in this environment). Never report an empty
  collection as a complete capture — the production export already does this.
- A retained incident belonging to a *different* task must be refused; the export's persisted
  fallback is subject-scoped by design.

---

## 5. verify — evaluate the captured facts

The **driver collects; the verifier evaluates**. They are separate artifacts on purpose: the
verifier reads only captured evidence and its own predetermined assertions, never the driver's
"success" message.

```bash
cd apps/vscode
bunx vitest run --config vitest.config.verify-clinemm.ts \
  src/dev/verify-clinemm/__tests__/verify-clinemm.verifier.test.ts
```

Mandatory witnesses:

| Witness | What it proves |
|---|---|
| **V1** positive journey | a valid run through the selected production seam satisfies the predetermined assertions |
| **V2** identity rejection | evidence belonging to another task/session/instance is **refused** |
| **V3** missing-evidence rejection | omission of a mandatory observable yields a **non-PASS** |
| **V4** contradictory-evidence rejection | a controlled contradictory fixture yields a **non-PASS** — this witness is **SYNTHETIC**; it is not a live application defect reproduction |
| **V5** cleanup conservation | successful *and* failed runs preserve evidence and remove only run-owned resources; no shared instance, protected worktree or unrelated process is terminated |
| **V6** reusability | a second invocation starts from the documented preconditions and executes the same recipe with no implementation-specific manual intervention |

## 6. cleanup — remove only what this run created

- Delete only the run's own temp root (`HOME`/`CLINE_DIR`/`CLINE_SESSION_DATA_DIR`/workspace) and
  the run's own process/job handles. Never kill by process name; kill only what you started.
- **Evidence must survive cleanup.** Re-check the named evidence locations after cleanup.
- Never touch the operator's `~/.cline`, the shared hub, an installed extension, or a protected
  worktree.
- Never run `leamas ledger init`; mutate ledger records only through the `leamas ledger …` CLI.

---

## 7. Record the run

Record at minimum: run id; ENTRY_HEAD and actual SUBJECT_HEAD; tested source/build identity
(bundle path, byte size, SHA-256, extension version); instance/session/task identity; the selected
recipe; the actual commands invoked; the expected assertions; the captured observations; evidence
locations and hashes; the verifier result; the cleanup result; and every unavailable boundary with
its reason.

Register evidence through the existing authority (`leamas ledger evidence add --relative-path … --sha256 … --byte-size …`).

**Label every artifact with its class, honestly.** The Leamas ledger vocabulary is
`structural` / `live_qualification` / `review`; the distinctions this skill preserves are:

| What the artifact is | Class here | Leamas class |
|---|---|---|
| Skill documentation, the map, the consistency check | `STRUCTURAL` | `structural` |
| A recorded observation of a real production seam | `REAL_PRODUCTION_SEAM` | `live_qualification` |
| A deliberately mutated verifier fixture | `SYNTHETIC` | `review` |
| A boundary that was not exercised at all | `NOT_EXECUTED` | *(not registered — a gap is not evidence)* |

A mutated fixture is a **counterexample**, never a qualification, and a boundary that was never
exercised is a **gap**, never an artifact.

---

## 8. Honest reporting

State the disposition you actually earned:

- `APPLICATION_VERIFICATION_LIVE_QUALIFIED` — the declared real application journey ran, produced
  correlated independently verified evidence, survived the negative witnesses, and cleaned up safely.
  UI qualification requires actual UI exercise.
- `APPLICATION_VERIFICATION_PRODUCTION_SEAM_QUALIFIED` — a real production boundary was exercised,
  but full application/UI execution is unavailable. Name the unqualified boundaries and the exact
  reopen condition.
- `APPLICATION_VERIFICATION_BLOCKED` — a demonstrated environmental, authority or correctness
  blocker prevented meaningful execution. Preserve the recon and the witnesses anyway.

**A composed observation is not a journey.** Distinguish explicitly, in the report:

| Claim | What it requires |
|---|---|
| REAL command-manager execution | the real `CommandJobManager` ran a real child process and settled |
| REAL TWL attachment and host verification | the real ledger attached and the real host verifier settled the obligation |
| REAL incident-export preparation | the real export preparation path was probed for this task |
| Composed observations across independently driven seams | the above were driven separately and their records correlated afterwards |
| A causally connected application task journey | ONE task drove the model, submitted the command and continued — the seams above were not driven separately |

Only the last row licenses the phrase "the application journey ran". If the pilot did not execute
the model-driven lifecycle, the report says so and the lifecycle is `NOT_EXECUTED`.

Never report a skill that exists only as documentation as a qualification.

If you add deterministic verifier logic, first obtain a **negative** witness against the missing
or incorrect check. A check that has never failed proves nothing.

---
