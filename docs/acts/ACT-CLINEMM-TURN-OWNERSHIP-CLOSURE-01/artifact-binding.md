# ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 — W7 / A9 Artifact Binding

**Purpose:** bind the qualification candidate to its EXACT source, and record the
live-qualification outcome for both incident paths.

---

## 1. Exact-head candidate binding

| Fact | Value |
|---|---|
| Source HEAD | `faf9ad9e2086413b1fc6c14c0aa33ba6b320451a` |
| Source tree | `6ef2a4a83c35d8274d2aa29823139acf558853b2` |
| Working tree at build time | CLEAN (`git status --short` empty) |
| Extension version | `4.1.26` (`apps/vscode/package.json`; `extension.vsixmanifest` `Version="4.1.26"`) |
| Candidate path | `dist/clinemm-4.1.26-faf9ad9e.vsix` |
| Candidate size | `50,322,081` bytes |
| Candidate SHA-256 | `349b8d4b54f4b493a23a3cadcf597f7a28bfd5af3659fe672769e1f6982601d6` |
| Bundled `extension/dist/extension.js` SHA-256 | `93d6ad99c8b04246483752feb1ba9f2519601ce63bf3165ed85ed6b8b47ea8db` |
| Installed directory | `/tmp/toc01-vscode-exts/s1onique.clinemm-4.1.26/` |
| Installed `dist/extension.js` SHA-256 | `93d6ad99c8b04246483752feb1ba9f2519601ce63bf3165ed85ed6b8b47ea8db` (IDENTICAL to the packaged bundle) |

**Binding proof.** The installed extension's bundle SHA-256 is byte-identical to
the SHA-256 of the bundle inside the candidate VSIX, and the candidate was
built from a CLEAN tree at the recorded HEAD. The shipped artifact is therefore
provably the code at `faf9ad9e`, not a stale or dirty-tree build.

**Reproduction commands.**

```bash
# exact source
git rev-parse HEAD                       # faf9ad9e2086413b1fc6c14c0aa33ba6b320451a
git status --short                       # (empty)

# build the candidate at that HEAD
cd apps/vscode
PATH=/opt/homebrew/bin:$PATH bun node_modules/@vscode/vsce/vsce package \
  --no-dependencies --allow-package-secrets \
  --out ../../dist/clinemm-4.1.26-faf9ad9e.vsix

# bind + install
shasum -a 256 ../../dist/clinemm-4.1.26-faf9ad9e.vsix
'/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code' \
  --extensions-dir /tmp/toc01-vscode-exts \
  --install-extension ../../dist/clinemm-4.1.26-faf9ad9e.vsix
```

**Note on the build tooling.** `node`/`npm` are not on the default `PATH` in
this environment (they live under `/opt/homebrew/bin`), so `vsce` is invoked
through the repo's bun runtime with `/opt/homebrew/bin` prepended to `PATH`
(`vsce`'s `vscode:prepublish` hook shells out to `npm`). `vsce` also writes the
archive next to `package.json` (`apps/vscode/clinemm-4.1.26.vsix`) in addition
to the `--out` path; the copy at the `--out` path is the bound artifact and is
byte-identical to it.

**One repair-author-introduced defect found during this step (and fixed).**
The first `vsce` attempt failed in its `lint` step with
`src/sdk/__tests__/containment-process-fixture.a2.test.ts:57:8
lint/correctness/noUnusedImports` — an unused import in the A2 fixture that I
had authored. It was removed, `bun run lint` then reported `Checked 2336 files
in 7s. No fixes applied.` with **exit 0**, and the packaging succeeded on the
next attempt. Recorded here because the candidate must be built from a
lint-clean tree.

## 2. Live qualification outcome

### 2.1 What the substrate allows and what it does not

| Attempt | Result |
|---|---|
| GUI live dogfood (the debug harness launching the branded VS Code, `--auto-launch`, `--skip-build`, on a free port 19230) | **FAILED — the Electron process died with `signal=SIGSEGV` (`<process did exit: exitCode=null, signal=SIGSEGV>`); the harness reported `running: false`, `extCdpConnected: false`.** This is the SAME substrate limitation the sibling TCRR01 harness documents ("the branded VS Code AND the harness-downloaded VS Code both die with SIGSEGV under the Seatbelt profile"). It is an ENVIRONMENT limitation, not a property of this candidate. |
| Live-EQUIVALENT qualification against the **INSTALLED exact-head VSIX** | **PASSED — exit 0, `ALL CHECKS PASSED`.** This is the strongest qualification this substrate permits, and it follows the established precedent of the sibling `live-installed-vsix-qualification.tcrr01.mjs`. |
| End-to-end agentic run (a real model request being interrupted) | **NOT POSSIBLE** — no provider credential is configured (`ANTHROPIC_API_KEY`, `CLINE_API_KEY`, `OPENROUTER_API_KEY` are all unset) and the only local model is `qwen2.5:0.5b`, which cannot drive a real tool-using autonomous turn. |

### 2.2 The packaged-artifact qualification that was executed

Driver: `apps/vscode/src/dev/debug-harness/live-turn-ownership-qualification.toc01.mjs`

```bash
node apps/vscode/src/dev/debug-harness/live-turn-ownership-qualification.toc01.mjs
# [toc01-live] PASS: exactly one installed clinemm extension
# [toc01-live] PASS: installed extension has dist/extension.js
# [toc01-live] PASS: installed bundle contains the interrupted-run writer identity
# [toc01-live] installed extension: s1onique.clinemm@4.1.26
# [toc01-live] packaged bundle: 27097381 bytes; classes: {"coordinator":"yMr","translatorState":"rwt","tracker":"MMr","minter":"oHe","translator":"YOi"}
# [toc01-live] PASS: the packaged bundle published its classes
# [toc01-live] L1 writes: [{"phase":"resumable","writerId":"session-event-turn-complete-interrupted-resumable"}]
# [toc01-live] PASS: L1: the interrupted turn NEVER commits the user-owned awaiting_followup
# [toc01-live] PASS: L1: the interrupted turn commits the truthful resumable stop through the interrupted writer
# [toc01-live] L2 writes: [{"phase":"awaiting_followup","writerId":"session-event-turn-complete-resumable-straggler-preserve"}]
# [toc01-live] PASS: L2: a genuine user-owned yield STILL commits awaiting_followup through the straggler writer
# [toc01-live] ALL CHECKS PASSED
# exit 0
```

**What this evidence class is (CORRECTION-01).** This is **packaged-artifact
SYNTHETIC_REAL** evidence: the bytes under test are the installed candidate's
own shipped bytes and the shipped classes are driven directly, but the run is
**scripted** — no provider is invoked and no real runtime interruption occurs.
It is **NOT** provider-driven LIVE execution, and it is **NOT** the GUI
dogfood. That is why the aggregate disposition remains
`..._SOURCE_QUALIFIED_LIVE_PENDING`.

* The bytes under test are the **installed candidate's own bytes**: the driver
  reads `dist/extension.js` from
  `/tmp/toc01-vscode-exts/s1onique.clinemm-4.1.26/`, whose SHA-256 is
  byte-identical to the bundle inside the bound VSIX
  (`93d6ad99c8b04246483752feb1ba9f2519601ce63bf3165ed85ed6b8b47ea8db`).
* The **SHIPPED** classes are driven: the coordinator (`yMr`), the translator
  state (`rwt`), the turn-state tracker (`MMr`) and the minter (`oHe`) are
  resolved out of the packaged bundle itself, and the **SHIPPED translator**
  (`YOi`) performs the classification. No production class is re-implemented
  and no test double stands in for the classification.
* The only modification to the bundle is a one-line **APPENDED** shim that
  publishes the bundle-internal classes on `globalThis` so the driver can
  reach them — the same technique, and the same caveat, as the sibling
  TCRR01 harness.

**The two qualified boundary transitions.**

* **L1 — the repaired boundary (incident 1, the false "Your turn").** An
  INTERRUPTED turn (`done` with reason `"aborted"`) in the SHIPPED coordinator
  commits **exactly one** phase: `resumable`, through the shipped writer
  `session-event-turn-complete-interrupted-resumable`. The user-owned
  `awaiting_followup` is committed **zero** times. The LIVE defect — a runtime
  interruption being handed to the operator as "Your turn" — is therefore
  closed **in the shipped artifact**.
* **L2 — the genuine handoff (the conservation control).** A genuine
  user-owned yield (`done` with reason `"completed"`) in the SHIPPED
  coordinator STILL commits `awaiting_followup` through the shipped writer
  `session-event-turn-complete-resumable-straggler-preserve`. The repair did
  not break the legitimate handoff.

### 2.3 Per-path dispositions

| Incident path | Disposition | Basis |
|---|---|---|
| **awaiting_followup** (incident 1, `manual-incident-mxa5rjcl-1-9ikgbj`) | `SOURCE_QUALIFIED` + **packaged-artifact SYNTHETIC_REAL qualification against the installed exact-head candidate** | RED reproduced at the production seam and ablated back to RED with the repair reverted; GREEN after the repair; the repaired boundary is witnessed in the SHIPPED, INSTALLED bytes (L1) and the genuine handoff is preserved there (L2). The full GUI dogfood remains **live-pending** because the GUI cannot start on this substrate (SIGSEGV) and no provider credential is configured. **CORRECTION-01:** the historical site A vs B attribution is **UNRESOLVED** (see §2.4.3); the current-source RED/GREEN result for **both** sites is preserved. |
| **containment-failure** (incident 2, `manual-incident-mxa64du6-1-ia321v`) | `CONTAINMENT_SAFETY_STOP_CONSERVED` / RED-B `NOT_REPRODUCED` | The RED-B witness exercises the REAL containment-failure phase writer and passes 4/4: the containment-failure writer commits the truthful `resumable` stop, the committed writer identity distinguishes the containment-blocked stop from an intentional operator pause, the containment verdict takes precedence over the interruption classification, and exactly ONE phase write is committed with no further phase. Per ACT A3, a legitimate containment safety stop is NOT a defect merely because execution does not resume. The real-process topologies are separately established by the A2 fixture (7/7 GREEN). **CORRECTION-01 precision:** the RED-B witness asserts the PHASE-WRITE outcome; it does **not** observe a resume DISPATCH channel and does **not** exercise an operator-initiated MANUAL RESUME (matrix row PA11 is therefore NOT COVERED). |

### 2.4 Aggregate ACT disposition

```
AUTONOMOUS_TURN_OWNERSHIP_AND_CONTAINMENT_RECOVERY_SOURCE_QUALIFIED_LIVE_PENDING
```

**The disposition is preserved unchanged by CORRECTION-01.** The installed-bundle
qualification (L1/L2) is **packaged-artifact SYNTHETIC_REAL** evidence: it
drives the SHIPPED classes out of the installed candidate's own
`dist/extension.js` bytes with a scripted event, but it is **NOT**
provider-driven LIVE execution — no model request is issued and no real
runtime interruption occurs. It is the strongest qualification the substrate
permits, and it is labelled exactly for what it is.

**Why not `..._LIVE_QUALIFIED`:** the ACT requires the live run to exercise the
repaired boundary **in the installed candidate**. The repaired boundary IS
witnessed in the installed candidate's shipped bytes (L1/L2 above), but the
GUI-driven dogfood — a real task, a real asynchronous command outliving a tool
response, and a real runtime interruption — could not be performed on this
substrate (Electron `SIGSEGV`) and no provider credential is configured. The
honest disposition therefore records the source gates and the
installed-candidate qualification as passed, and the GUI live dogfood as
**live-pending**.

### 2.4.1 CORRECTION-01 — the qualification driver is now FAIL-CLOSED

The driver `apps/vscode/src/dev/debug-harness/live-turn-ownership-qualification.toc01.mjs`
previously returned from `main()` on a failed precondition, which meant the
process still exited **0** — a failed precondition was indistinguishable from
a pass. The driver now distinguishes **preconditions** (the qualification did
not run) from **assertions** (the qualification ran and failed):

* A failed precondition terminates the process immediately with a **nonzero**
  exit status (`precondition()` → `process.exit(1)`).
* Failed assertions are still collected and reported, and the process still
  exits **nonzero** at the end.

Executed witnesses (all with the installed candidate of §1):

| Witness | Invocation | Observed | Exit |
|---|---|---|---|
| **Negative — missing extension** | `TOC01_EXT_DIR=/tmp/toc01-neg-ext` (empty dir) | `FAIL (precondition): exactly one installed clinemm extension {"found":0}` | **1** |
| **Negative — missing bundle** | `TOC01_EXT_DIR=/tmp/toc01-neg-bundle` (extension dir without `dist/extension.js`) | `FAIL (precondition): installed extension has dist/extension.js` | **1** |
| **Positive — installed candidate** | default (`/tmp/toc01-vscode-exts`) | `ALL CHECKS PASSED` (L1 + L2 as in §2.2) | **0** |

Before CORRECTION-01, both negative witnesses would have exited **0**. They now
fail closed.

### 2.4.2 CORRECTION-01 — nonblocking tooling residue: the Leamas gate-summary binding

The historical Leamas gate-summary binding (`.factory/gate-summary.json` /
`.factory/gate-summary.leamas.json`) is **INVALID / UNBOUND**. It is recorded
here as **nonblocking tooling residue**:

| Fact | Value |
|---|---|
| Residue | The Leamas gate-summary binding is invalid/unbound — it does not bind to the gate results of this ACT. |
| Blocking? | **NO.** It is a packaging/metadata artifact, not executable gate evidence. |
| Why it does not block | The authoritative evidence for every gate in this ACT is the **command exit code** of the command that produced it (§3), re-executed in §2.4.1 for the qualification driver. |
| Action | **LEAVE ALONE.** It was NOT repaired and NOT rewritten by this ACT, consistent with the established repository convention for this residue. No new gate summary was written for this ACT. |

### 2.4.3 CORRECTION-01 — the historical site attribution is UNRESOLVED

The historical attribution of incident A to **site A** versus **site B** is
**UNRESOLVED**, because the counter family cited for it
(`markerPresent` / `markerMissing`) observes
`this.deferredCompletionBarrier` — the **BCB** barrier — and NOT the Q5
`this.deferredContinuation` marker it was claimed to observe. Full detail and
the preserved current-source RED/GREEN result for **both** sites:
`causality-report.md` CORRECTION-01 §0.

This does not change the aggregate disposition: the repair, its scope and both
current-source RED/GREEN results are unchanged.

### 2.5 What remains outstanding

1. The GUI live dogfood (real task + async command outliving the tool response
   + runtime interruption), on a substrate where Electron can start and with a
   configured provider credential.
2. **Abort ORIGIN classification** — still unclassified at this boundary. The
   repair deliberately publishes a truthful stopped state and authorizes **no**
   automatic resume, because an explicit operator cancellation and an internal
   runtime interruption must not produce the same recovery behaviour.
3. The operator-visible presentation nuance: the `resumable` phase projects to
   the task-header label "Paused", so a containment-blocked execution and an
   intentional operator pause share a user-visible label even though the host
   authority distinguishes them by writer identity. This is an A6 (operator-state
   truthfulness) presentation question, NOT a RED-B defect, and repairing it
   would need either a new wire field or a task-header-only override — both
   outside this ACT's authorized scope.

---

## 3. Source gates recorded alongside the binding

| Gate | Exit | Result |
|---|---|---|
| `bun run check-types` (protos + `tsc --noEmit` + compat project + webview `tsc`) | **0** | clean |
| `bun run lint` (biome) | **0** | `Checked 2336 files in 7s. No fixes applied.` |
| Witness `turn-ownership-closure01.red-a.test.ts` | **0** | `4 passed (4)` |
| Witness `turn-ownership-closure01.red-b.test.ts` | **0** | `4 passed (4)` |
| Matrix `turn-ownership-closure01.matrix.test.ts` | **0** | `16 passed (16)` |
| Real-process fixture `containment-process-fixture.a2.test.ts` | **0** | `7 passed (7)` |
| Contract suite `turn-phase-contract01.tpc01.test.ts` | **0** | `64 passed (64)` (includes G0 writer→phase totality and G1 union completeness) |
| Translator suites (3 files) | **0** | `199 passed (199)` |
| Combined gate (8 files) | **0** | `290 passed (290)` |

**Pre-existing failures, proven pre-existing and NOT masked:** the broad
`src/sdk/` sweep reports 410 failures; the baseline (the same suites with only
the four production files stashed) reproduces them identically, and
`command-job-manager.test.ts` fails 18/20 at BASELINE with `spawn_failed`
because the experimental Seatbelt sandbox substrate is unavailable in this
environment (the A2 fixture disables it and passes 7/7).
