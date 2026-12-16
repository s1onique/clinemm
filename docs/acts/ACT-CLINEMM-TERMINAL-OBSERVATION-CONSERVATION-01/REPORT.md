# ACT-CLINEMM-TERMINAL-OBSERVATION-CONSERVATION-01 (TOC-01) — REPORT

```text
ACT_ID=ACT-CLINEMM-TERMINAL-OBSERVATION-CONSERVATION-01
SHORT_ID=TOC-01
MODE=CAUSAL_REPRODUCTION_AND_BOUNDED_REPAIR
TERMINAL_DISPOSITION=HALT_RED_NOT_REPRODUCED

ENTRY_HEAD=4208e436a7bc71a5c45cea2fd9a4587d64be2a17
ENTRY_TREE=abd422f31317cd6614a108a47ed99ca7dcc45b74
CURRENT_BRANCH=main
REPOSITORY_ROOT=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
PROTECTED_STASH_IDENTITIES=stash@{0} ("On main: SEP01-baseline-vscode") — preserved, NOT applied
ENTRY_TRACKED_DIRT=none (git status --short produced no entries for tracked paths)

PUSHED=false
VSIX_BUILT=false
GUI_DOGFOOD_EXECUTED=false
PRODUCTION_SOURCE_CHANGED=false
```

ENTRY_HEAD is **identical** to the incident subject head named by the ACT
(`INCIDENT_SUBJECT_HEAD=4208e436…`). No reset or checkout was performed; the
work therefore started on exactly the subject the incident was recorded against.

## 1. Question asked

> Once an owned background job has reached an authoritative terminal state and
> its required terminal result has been consumed through the supported
> observation mechanism, does that result keep blocking completion because it
> represents unsuccessful execution, unavailable exit-code information, repeated
> observation, or stale reconciliation state?

## 2. W1 — production seam (source map, no speculation)

| Boundary | Actual source owner | Authoritative input | Authoritative output | Existing witnesses |
|---|---|---|---|---|
| Job terminal-state ownership | `apps/vscode/src/sdk/command-job-manager.ts` | `start()/status()/awaitTerminal()/cancel()` | `state`, `exitCode`, `signal`, `deadlineRemainingMs` | `command-job-manager.*.test.ts`, BJCC-07 |
| Terminal-result availability | `BackgroundNotifyCoordinator.terminalReceipts` / `capacityDroppedReceipts` / `heldTerminalResults` | `consumeTerminal`, `recordTerminalDisposition` | receipt / held entry | HTEC-01, BOCR-01, CHRP-01 |
| Outstanding-result derivation | `BackgroundNotifyCoordinator.unconsumedTerminalCountForOwner` (:3697), `unconsumedOwnedTerminalJobIdsForOwner` (:3736) | marker map + held set + non-notify map | count / jobId list | BCB-01, BJCC-07 |
| Terminal-result observation | `command-status-tool.ts` (Path B :1121-1163, Path C′ :1189-1214) | manager snapshot | `{ok, jobId, state, exitCode…}` | BJCC-02/C1, TANC-01 |
| Logical consumption | `recordDeferredCanonicalObservation` (:6645) → `commitDeferredCanonicalObservations` (:6771) → `resolveObligation` / `consumeNonNotifyTerminalObservation` (:4017) | committed tool result handoff | settled obligation | TANC-01-A2, BJCC-07 |
| Completion-hold calculation | `task-work-ledger/session-host.ts` (`taskWorkLedgerCompletionHold`, :2692-2740) | `ownedOutstandingTerminalObservations(sessionId)` provider | hold string / `undefined` | BJCC-02, BJCC-07, TCE-01 |
| Submission acceptance | agent runtime completion gate + BCB barrier (`sdk-session-event-coordinator.ts`) | C9 attempt + obligations | C10 commit or hold | H03 completion-authority contract |
| Terminal publication | `setTurnPhase("completed")` / `message-translator.ts` completion row | C10 commit | authoritative completion row | TCD-01, TRCR-01 |
| Work-plane closure | `task-work-ledger/before-tool-admission.ts` | settled ledger | ordinary execution denied | FCA-02, CTC-01 |

Key structural facts established from source (not inferred from narration):

1. Observation is **not** delivery. `deferCanonicalObservationSettlement` records
   the decision inputs against the runtime invocation id; the settlement runs only
   at the committed tool-result handoff. Production wires both halves on the same
   condition (`vscode-session-host.ts:958-980` + `vscode-runtime-builder.ts`).
2. Authentication of a committed observation (`committedResultCarriesObservation`,
   :627) requires `ok === true`, the exact `jobId`, and `state === committedJobState`.
   It does **not** consult `exitCode`, so an unsuccessful execution outcome cannot
   by itself defeat consumption.
3. `allOutstanding` is authenticated through its own discriminator
   (`allOutstanding === true`) with one supported nesting level, and each nested
   entry is authenticated by the same identity/state predicate.
4. Every settlement path is owner-fenced by the coordinator's own
   `(sessionId, taskId)` triple check; a foreign observer settles nothing.


## 3. W2 — executable reproduction attempt (the primary gate)

### 3.1 Harness reused (W1.3)

`apps/vscode/src/sdk/__tests__/post-settlement-completion-liveness.bjcc07.c24-c-bridge.test.ts`
is an incumbent production-seam harness: REAL `CommandJobManager` subprocess, REAL
`BackgroundNotifyCoordinator`, REAL compiled Elm TWL kernel, REAL TWL hold, REAL
`command_status` tool, REAL `AgentRuntime.onToolResultCommitted` wired exactly as
`vscode-session-host.ts:971-980` wires it. It was REUSED, not rebuilt.

Baseline at ENTRY_HEAD: **6/6 PASS** (arms: cleanly cancelled; `containment_failed`;
expired deadline; reconciliation; returned-but-uncommitted must-not-settle;
foreign-owner conservation).

### 3.2 New incident-shaped witness

`apps/vscode/src/sdk/__tests__/terminal-observation-conservation01.toc01.w1.test.ts`

The fixture produces the **incident's own terminal shape** with a portable,
deterministic command (no dependence on a macOS sandbox permission error):

```text
/bin/sh -c 'sleep 0.2; echo "zsh:1: nice(5) failed: operation not permitted" >&2; exit 5'
```

`waitBudgetMs: 0` guarantees `start.state === "running"`, so the production
non-notify observation debt is established at the RUNNING handoff exactly as
`vscode-run-commands-tool.ts:2149-2194` requires. The authoritative terminal
snapshot is `state: "exited"`, `exitCode: 5`.

### 3.3 Results (suite exit code 0 — `/tmp/toc01-w1-g2.log`)

| Arm | Scenario | Contract asserted | Result |
|---|---|---|---|
| A | unsuccessful `exited` result, observed `{jobId, waitMs:0}` | consumed; hold released | **PASS** (`settledByCommit=1`, `ownedOutstanding=[]`, hold `undefined`) |
| B | same result, observed `{allOutstanding:true}` | equivalent consumption (T14) | **PASS** |
| C | same result, observed `{jobId, awaitTerminal:true}` | equivalent consumption (T14) | **PASS** |
| F | terminal but UNCONSUMED result (negative control) | hold RETAINED | **PASS** |
| G | notify-owned result already in `heldTerminalResults`, then observed | observed identity stops holding | **PASS** |

Arm F is the harness-validity control: it proves the barrier is genuinely
exercised (a terminal-but-unconsumed result keeps the hold, and a bare
`manager.status()` consumes nothing). Arm G refutes the held-notify hypothesis:
`resolveObligation` already clears the held entry for the observed identity.

### 3.4 W2 gate

```text
RED_REPRODUCED=false
REAL_PRODUCTION_SEAM_EXERCISED=true
POSITIVE_CONTROL_VALID=true
NEGATIVE_CONTROL_VALID=true
=> HALT_RED_NOT_REPRODUCED
```

Per ACT §W2.5 the failing cases were **not** left in the suite: every preserved arm
is GREEN and is kept as the NOT_REPRODUCED conservation witness (it fails if a
future change breaks any of these behaviours). No production behaviour was changed
to chase a leading hypothesis (`PRODUCTION_REPAIR_BEFORE_RED=FORBIDDEN` honoured).

## 4. Why this is CAPTURE-LIMITED, not a clean "no defect"

The ACT's own §1.1 lists what the transcript does not establish, and this
investigation could confirm each gap:

| Needed for a causally valid witness | State |
|---|---|
| Raw terminal observation receipts (the actual `command_status` payloads) | **ABSENT** |
| The offending job's notify flag (`notifyOnCompletion` true/false) | **NOT ESTABLISHED** |
| Whether any consuming observation occurred AFTER authoritative terminality | **NOT ESTABLISHED** |
| Authoritative consumption state (deferred record present? commit handoff fired?) | **NOT ESTABLISHED** |
| BCB / Elm state at the moment of the repeated holds | **NOT ESTABLISHED** |
| The exact terminal representation (numeric exit code present?) | **NOT ESTABLISHED** |

The witness reproduces the incident's *reported* shape faithfully and shows that
shape is already conserved. It cannot assert the incident's *actual* configuration,
so no first divergent boundary can be established and no repair can be causally
justified.

## 5. Non-goals honoured

No new architecture, no new public protocol field, no new environment flag, no
second completion authority, no work-plane reopening, no `nice(5)` sandbox change,
no blanket background-job reset, no retry amplification, no timer/sleep, and no
prompt-only repair. `VP-03` Q3 authorization identity conservation is untouched
(no production source changed). No VSIX was built or installed; nothing was pushed.
