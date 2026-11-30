# ACT-CLINEMM-TWL-LIVE-ACTIVATION-DISCRIMINATOR-01

WORKSTREAM: TWL-09A
PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
AUTHORITY: native FWL

## Terminal disposition

`PASS_PRODUCTION_ACTIVATION_REPAIRED`

A real production defect was reproduced at the ordinary fresh-ACT activation
boundary, the causal discriminator was isolated, and one bounded repair was
applied at that boundary. REC-06 acceptance remains **pending**: it requires
installed-extension behavioral qualification, which needs a new VSIX.

## W0 -> W1 — entry and identity

| Fact | Value |
| --- | --- |
| `ENTRY_HEAD` | `394d6eed0e558cfabb15910e3824674fbbe6adf2` (tracked tree clean, branch `main`) |
| `DOGFOOD_SOURCE_HEAD` | `0f97c42bafed03c8bbe910e1053d6b343f4c8f23` |
| Installed extension | `s1onique.clinemm@4.1.26-0f97c42ba` |
| TWL kernel digest (installed = repo) | `9d714565b104ca982842152f548e45851778e4d1ecb070ca108b54de850688b5` |
| Kernel digest after repair | unchanged (repair touches no Elm source) |

Intervening commits `0f97c42ba..394d6eed0` were inspected: they relocate ACT
documents into `.factory/acts/`, add the canonical ACT-path authority, adjust
ledger evidence identity fields and `AGENTS.md`. **No production source changed**
between the dogfood source head and the entry head, so the installed artifact and
this source tree run the same activation code (H8 refuted for this ACT).

## W2 — real production activation trace

1. **Session identity allocation** — `sdk-task-start-coordinator.ts`
   `config.sessionId?.trim() || createSessionId()` (the config build produces no
   id for a fresh task).
2. **Task objective propagation** — the task text is `prompt` in the coordinator;
   `buildStartSessionInput()` deliberately returns `prompt: undefined`
   ("start() should return immediately… the prompt is sent separately via
   `core.send()`").
3. **Effective mode selection** — `StateManager.get().getGlobalSettingsKey("mode")`
   read inside `VscodeSessionHost.prepareStartSessionInput`.
4. **Early factory attachment decision** — `buildSessionConfig()` ->
   `resolveTaskWorkLedgerAttachment({ sessionId: undefined, prompt, mode })` ->
   for a fresh ACT session `{ attached: false, pending: true }`; R2 bounded
   objective is suppressed, no ledger is bound yet (correct by design).
5. **Start-input normalization** — `buildStartSessionInput()` ->
   `normalizeClineCoreStartInput()`.
6. **VS Code host attachment** — `VscodeSessionHost.prepareStartSessionInput()`
   calls `attachTaskWorkLedgerForStartedSession({ sessionId, objective:
   inputWithRemoteConfig.prompt ?? null, mode })` **before** the tool set is
   built.
7. **Registry ownership** — `openTaskWorkLedgerBinding()` (single-flight,
   session-keyed registry).
8. **Durable snapshot + initialization marker** —
   `<CLINE_DIR>/data/sessions/<sessionId>.work-ledger.json` and
   `.work-ledger.init.json` via `SidecarTWLSnapshotStore`.
9. **Extra-tool registration** — `createVscodeExtraTools()` pushes
   `createTaskWorkLedgerTool(binding)` only when
   `getTaskWorkLedgerBinding(sessionId)` resolves.
10. **Effective completion policy** — `completionPolicy: { completionGate:
    taskWorkLedgerCompletionGate }`; holds unless the Elm kernel authorizes.
11. **First ordinary provider request** — dispatched by `send()`, i.e. AFTER
    the boundary above.

## W3 — live symptom, storage location resolved

`resolveSessionDataDir()` resolves to `CLINE_SESSION_DATA_DIR` ->
`CLINE_DATA_DIR/sessions` -> `<CLINE_DIR>/data/sessions` (verified executably in
the new test: `resolves the durable ledger under <CLINE_DIR>/data/sessions`).
That is inside `~/.cline`, which W0 already searched.

**H7 is therefore refuted as the sole explanation.** The absence of
`*.work-ledger*` files is not a wrong-directory search: the ledger was never
created. `ACTIVATION_CONFIRMED_STORAGE_LOCATION` is not the disposition.


## W4 — executable causal discriminator

Reproduced by driving the REAL production seams (no manual TWL attach before the
boundary under investigation):

* `buildStartSessionInput()` -> `prompt === undefined` (structural precondition);
* `attachTaskWorkLedgerForStartedSession({ objective: startInput.prompt ?? null })`
  — exactly the call and argument the host makes;
* `createVscodeExtraTools(...)` for the model-visible tool surface;
* `taskWorkLedgerCompletionGate(...)` for the completion authority;
* real `SidecarTWLSnapshotStore` paths on a real filesystem.

RED (candidate fix reverted — `RED-witness-candidate-fix-reverted.txt`):

```
x initializes a durable ledger, registers the tool and does not hold completion
AssertionError: expected null not to be null
Tests  2 failed | 4 passed (6)
```

### Isolated failure

**H2 — objective absent at the identity boundary, producing
`requested_without_objective`.**

`attachTaskWorkLedgerForStartedSession` receives
`objective: inputWithRemoteConfig.prompt ?? null`, and on the ordinary fresh-ACT
path that value is **structurally always `null`** because
`buildStartSessionInput()` never forwards the task text as the SDK `prompt`.
With `requested = true` and `expected = false`, the seam takes the
`!expected && objective.length === 0` branch:

* no binding, no `<session>.work-ledger.json`, no initialization marker;
* `requirement.set(sessionId, { required: true, reason: "requested_without_objective" })`;
* therefore no `task_work_ledger` tool (registration is binding-gated), and
* the completion gate holds for the reason `requested_without_objective`
  (fail-closed, never fail-open).

Hypotheses ruled out by the same evidence: H1 (identity IS present — the
requested id is threaded into the start input), H3 (mode is `act`; PLAN is
covered by a control), H4 (no early binding is created, `pending` suppresses R2
only), H5 (tool registration is correctly binding-gated), H6 (single-flight
registry + take-once handoff), H7 (see W3), H8 (see W1).

## W5 — bounded repair

Two production files, no new initializer, ledger, lifecycle machine or
verification authority; the Elm transition authority and the completion gate are
untouched.

1. `apps/vscode/src/sdk/task-work-ledger/session-host.ts`
   * `registerTaskWorkLedgerObjective(sessionId, objective)` — host-only,
     in-memory, bounded (64 entries, insertion-order eviction), never persisted,
     never model-visible. Same discipline as the existing
     `AdjudicationTaskContractStore` (peek at config build, consume exactly once
     at session-id allocation).
   * `attachTaskWorkLedgerForStartedSession` consumes the handoff **at entry**
     (take-once, so no early return can leave a stale objective for a later
     activation) and uses it only when the explicit `objective` is empty.
2. `apps/vscode/src/sdk/sdk-task-start-coordinator.ts`
   * immediately after the authoritative `taskSessionId` allocation, and only
     when the operator opted in (`isTaskWorkLedgerEnabled()`), registers the
     task text. Ordinary (TWL-off) sessions carry no ledger state at all.

Nothing else changed: `buildStartSessionInput` still does not forward `prompt`
(start() must stay non-blocking), the sidecar schema is unchanged, and the
identity boundary remains the only opener of a ledger.

### Necessity

Reverting **only** the one-line objective fallback
(`... || handedOffObjective || ""`) turns the targeted tests RED and leaves the
four conservation controls GREEN
(`RED-witness-candidate-fix-reverted.txt`). Restoring it turns the suite GREEN
(`GREEN-witness.txt`).

## W6 — bounded conservation controls

| Control | Evidence |
| --- | --- |
| TWL disabled -> incumbent behaviour preserved (no sidecar, no tool, gate `undefined`) | `preserves incumbent behaviour when TWL is not opted in` |
| Fresh ACT + TWL enabled -> durable authority + model-visible tool | `initializes a durable ledger, registers the tool and does not hold completion` |
| Semantic opt-in -> `semantic_attestation_authorized` | same test, step 6 |
| Semantic opt-out -> strict `host_verification_only` | `keeps the strict host-only policy...` |
| PLAN mode preserved (no binding, no sidecar, no hold) | `never attaches a ledger in PLAN mode` |
| Objective genuinely absent -> fail-closed hold `requested_without_objective` | `records the fail-closed reason...` |
| Storage resolution | `resolves the durable ledger under <CLINE_DIR>/data/sessions` |
| Existing durable TWL session, opt-in removed -> restore, no silent withdrawal | `task-work-ledger.production-lifecycle-closure.test.ts` |
| Missing/corrupt required ledger -> no fail-open | same suite (marker-without-snapshot, corrupt snapshot) |
| Repeated attachment / replay -> no duplicate initialization or charge | same suite (replay and restore identities) |
| Full TWL suite sweep | `TWL-suites.txt` — 11 files / 114 tests passed |
| Typecheck (`protos` + `tsc` + compat + webview `tsc`) | `typecheck.txt` — exit 0 |
| Elm kernel unchanged | `source-identity.txt` digest |

Pre-existing, unrelated Vitest failures in `cline-session-factory.test.ts` (46)
and `vscode-session-host.test.ts` (13) were confirmed identical at clean
`ENTRY_HEAD` with the repair stashed — they are not caused by this ACT and were
not "fixed" here.

## W7 — handoff

* Source identity, RED/GREEN witnesses, suite and typecheck receipts, and the
  kernel digest are in this directory (`source-identity.txt`).
* A **new VSIX is required** before installed-extension qualification, because
  production source changed.
* No temporary diagnostic instrumentation was added to production; the
  discriminator lives permanently as a focused regression test
  (`apps/vscode/src/sdk/__tests__/task-work-ledger.fresh-activation-discriminator.test.ts`).
* REC-06 acceptance stays **pending** until actual installed-extension
  behavioral qualification.
