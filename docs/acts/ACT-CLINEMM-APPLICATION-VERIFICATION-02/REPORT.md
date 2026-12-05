# ACT-CLINEMM-APPLICATION-VERIFICATION-02 — terminal report

**Terminal disposition: `APPLICATION_VERIFICATION_CONNECTED_JOURNEY_QUALIFIED`**

Subject head: `1eb02054f34dac23ab78d480982bacb3b7c19baf` (the implementation and the
qualification runner), qualified and published at `9d2aed5ecd7ad8e8efb87ed67c78185493b6575d`.

Evidence class: **SYNTHETIC_REAL** — the model transport is deterministic; every other
boundary is the real production one.

## 1. Did the same-logical-ID substitution counterexample reproduce?

**Yes — it reproduced against the predecessor verifier (commit `286ad51b7`) and was closed.**

Two invocations of the SAME logical run (identical run id, session id and task id) into the
SAME evidence destination were mutually substitutable: the predecessor verifier returned
`PASS` for the sibling's evidence (`RED_PROBE_RESULT=PASS`, preserved in
`evidence/w0-a1-red-predecessor.log`). The repair introduced a **caller-allocated
invocation identity** and a **per-invocation evidence namespace**, both established before
the drive, and the verifier refuses foreign-invocation records — including individually
substituted command artifacts and durable TWL snapshots (witnesses A1.1–A1.3).

## 2. Which actual connected production boundaries executed?

One task traversed, in this order:

1. the REAL TWL identity boundary (`attachTaskWorkLedgerForStartedSession`, no test-only grant);
2. the REAL `AgentRuntime` dispatching the REAL tools;
3. the model-callable ledger protocol (`createTaskWorkLedgerTool`): inspect → propose the
   artifact obligation → select it → request the verification;
4. the PRODUCTION `run_commands` tool (`createVscodeRunCommandsTool`), which owns the
   production shell executor and the REAL `CommandJobManager`;
5. the REAL `CommandJobManager` job, whose wait budget expired so the model received a
   `RUNNING` envelope with a job id;
6. the PRODUCTION `command_status` tool (`createCommandStatusTool`) — the deferred terminal
   observation — which observed that same job id settle;
7. the REAL Elm kernel committing the obligation;
8. the REAL host verifier settling it;
9. the REAL durable sidecar state (`SidecarTWLSnapshotStore`);
10. the REAL completion authority (`taskWorkLedgerCompletionHold`).

The driver never calls `CommandJobManager.start()` or the TWL coordinator to manufacture
state.

## 3. What established their causal association?

Existing correlation fields, read from their authorities — never invented:

- the **tool-call id** the runtime stamped on each call, observed through the tool's own
  `execute` context;
- the **job id** the production `run_commands` tool returned, and the **job id** the
  production `command_status` tool was asked about (they must be the same);
- the **terminal state and exit code** the authoritative status observation reported;
- the **ledger item id**, the **committed revision** and the **verification receipt**;
- the **durable revision and item state** re-read from the preserved sidecar snapshot;
- the **invocation identity** and the **invocation evidence namespace**, both caller-allocated;
- the **run-unique artifact marker** (`AV2-<invocationId>`), which an earlier artifact cannot
  carry.

The independent verifier (`verifyConnectedJourneyEvidence`) refuses a record in which the
job ids, the tool-call identities, the artifact's namespace, the receipt or the durable state
do not line up. A successful process exit alone certifies nothing.

## 4. Did the application complete correctly?

Yes. The command settled as `exited` with exit code `0`; the obligation was settled by the
REAL host verifier (`verdict=verified`, `itemState=verified`, one receipt); the durable
sidecar agreed with the committed revision and the item state; the application reached a
terminal state; and the run removed only its own scratch root, kept its evidence and
restored every environment variable it had modified.

## 5. What can the next agent now verify without operator intervention?

```bash
cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts \
  src/dev/verify-clinemm/__tests__/verify-clinemm.connected-journey.test.ts
```

That single command drives ONE causally connected application task journey through the real
runtime, the real tool dispatch, the real command-job settlement, the real ledger
verification and the real completion boundary, and judges the captured record with an
independent verifier (witnesses J1–J8). The authority-preflight witnesses are:

```bash
cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts \
  src/dev/verify-clinemm/__tests__/verify-clinemm.authority-witnesses.test.ts
```

The direct production-seam probe remains available for fast diagnosis.

## 6. What remains unqualified?

- the **live-provider** boundary (the model transport was deterministic);
- the **GUI** presentation (the rendered chat-row terminal pill, the rendered TWL progress
  row) — headless runs cannot establish them;
- the model's autonomous decision quality and the actual provider's behaviour;
- the **Flight Recorder** incident export (not exercised here).

## 7. What is the smallest useful next extension?

Extend the SAME connected journey with the **notification-driven continuation**: a command
whose terminal settlement arrives through the background-notify coordinator's wake, so the
`RUNNING → wake → continuation` path is qualified by the connected verifier rather than by
the direct `command_status` observation. The identity fields the verifier would need
(job id, tool-call id, owner triple) already exist in that seam.

## Qualification receipt

Gates (from `qualification-manifest.json`, produced by the qualification runner against the
committed subject):

| Gate | Exit |
|---|---|
| feature-map-consistency | 0 |
| verify-clinemm-suite (52 witnesses) | 0 |
| connected-journey-witnesses (J1–J8) | 0 |
| authority-preflight-witnesses (A1–A4) | 0 |
| connected-production-bridge-witnesses | 0 |
| typescript-typecheck | 0 |

`failedMandatory=false`, runner exit `0`. The evidence inventory
(`evidence-inventory.json`) carries 69 preserved artifacts, each with its byte size and
SHA-256, and re-verifies against the bytes on disk with **0 mismatches**. The canonical
Leamas validation passes.
