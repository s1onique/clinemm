# ACT-CLINEMM-R2-TASK-WORK-LEDGER-RECON-01 — Reconnaissance report

**Authority:** Factory Work Ledger (`LEDGER_AUTHORITATIVE`), `.leamas/ledger`.
**Repository HEAD at reconnaissance:** `27be9b40c` (clean tree, `main`).
**Mode:** reconnaissance only. No source change, no VSIX build, no PCK/Kurchatov
modification, no new Factory infrastructure.

**Terminal verdict: `TASK_WORK_LEDGER_CONTRACT_READY`** — with one bounded
capture limitation stated in §W1.4.

---

## W0 — Repository and engineering-state entry

| Fact | Value |
|---|---|
| HEAD | `27be9b40c0a5c1c35fded9e5fd659f594c81ea52` |
| Worktree | clean (`git status --short` empty at W0 and at report time) |
| Authority mode | `LEDGER_AUTHORITATIVE` |
| Ledger validation | `leamas ledger validate` → PASSED |
| Board projection drift gate | `ledger-render-board.sh --check` → OK |
| Epics / items / ACTs / evidence | 22 / 103 / 325 / 100 |
| Ready / blocked items | 46 / 15 |

### Reconciliation against the existing R2 obligations (no duplicates created)

| Item | Lifecycle / acceptance | Imported shape | Recon disposition |
|---|---|---|---|
| `EPIC-CLINEMM-IECR/REC-02` | open / pending | “R1 productivity classification and effectiveness — **edit-centric classifier unsuitable for SRE**” | **Confirmed live** (§W1.3 Q8). Unchanged. |
| `EPIC-CLINEMM-IECR/REC-05` | open / pending | “R2 bounded-objective selection — selection works structurally; stale objective observed” | **Confirmed + refined**: selection is not the failing seam. Unchanged. |
| `EPIC-CLINEMM-IECR/REC-06` | open / pending | “R2 objective freshness and adherence — **W2/W3 looping and unfinished objectives**” | **Confirmed**: unfinished work has no durable carrier. This is the obligation the TWL contract targets. Unchanged. |
| `EPIC-CLINEMM-IECR/REC-09` | open / pending | “Progress-aware R2 round budget — 8+8 proposed, not selected” | **Re-scoped by evidence**: the round quantum is not the defect; treating its expiry as a *terminal* event is. Unchanged; annotated by checkpoint. |
| `EPIC-CLINEMM-IECR/REC-10` | open / pending | “Repeated recovery episode suppression — recurrence discriminator required” | **Unaffected.** TWL does not weaken episode suppression (§W6-T5). Unchanged. |

No accepted safety correction was reopened. No obligation was created,
superseded, accepted or archived by this ACT.

**PCK independence preserved.** The PCK selective-extraction experiment was not
modified; no PCK file was read beyond confirming it is a separate concern.


---

## W1 — Recovery of the actual R2 failure specimens

### W1.1 Session store and specimens (LIVE EVIDENCE)

Session artifacts live under `~/.vscodium-roz/cline-data/sessions/`
(operator-supplied location; the `~/.cline/data/sessions` store is cold, last
written 2026‑09‑01). Six recent dogfood sessions carry the R1 stagnation carrier
(`[SYSTEM] Execution has stalled: …`). All six are Keycloak dogfood runs:

| Session | Terminal status | requests (`usage-observability`) | stall notices | provider / model |
|---|---|---|---|---|
| `1795991287605_pen8s` | `idle` | 74 | 2 | `openai-compatible` / `qwen3.8-flash-next-q2_0` |
| `1795987011675_u29ni` | `failed` (exit 1) | 77 | 2 | same |
| `1795984083813_0xh1s` | `completed` (exit 0) | 71 | 2 | same |
| `1795978918020_utepu` | `failed` (exit 1) | 187 | 2 | same |
| `1795959531295_trx3y` | `completed` (exit 0) | 154 | 2 | same |
| `1795665267287_u5y52` | `completed` (exit 0) | 101 | 2 | same |

Identity recovered verbatim from `1795991287605_pen8s.json`:

- session `1795991287605_pen8s`, source `vscode`, interactive, `started_at`
  `2026-11-29T22:28:07.718Z`
- installed extension identity: `metadata.sessionHistoryOrigin.version` =
  **`4.1.26-27be9b40c`**
- workspace `/Volumes/UserData/Users/chistyakov/Projects/Znanie/keycloak`
  (branch `optimize-ftls`, HEAD `42de653b…`)
- task: `# ACT-QWEN-IQ3S-KEYCLOAK-ROUND-C-01 — Adversarial falsification of
  Round B production risks`
- checkpoint commit `42de653b…`, run count 1

All six are **read-only reconnaissance dogfood tasks**: the deliverable is an
adversarial falsification report, not a source change.

### W1.2 What the retained artifacts can and cannot establish

- **Recoverable (live):** session identity, extension identity, provider/model,
  workspace, the canonical transcript, the R1 corrective instructions and their
  exact observable facts, every tool call/result, per-request usage
  (`inputTokens`, `cacheReadTokens`, `iteration`), terminal status and exit code.
- **Not recoverable from disk (structural):** the *identity* of the selected
  bounded objective, its eight round receipts, and the
  `objective_rounds_exhausted_without_verification` terminal fact.

Why the second bullet holds is itself a finding, not a tooling accident (§W1.5).


### W1.3 The eight questions

| # | Question | Answer | Class |
|---|---|---|---|
| 1 | What objective was selected? | **Not recoverable.** No artifact on disk contains `[SYSTEM] Active bounded objective`: 0 hits across `.messages.json`, `.compaction.json`, `system_prompt`, `provider-request-captures/`, `usage-observability/`; `selection-response-captures/` does not exist, so the selection-RESPONSE capture opt-in was OFF for these runs. | live (negative, exhaustive over retained stores) |
| 2 | Was its completion condition achievable? | **No, not in production.** `verifyObjective` is absent from every production `boundedObjectivePolicy`, and verification has exactly one authority (the host callback). With no callback the verdict is `unverified` for every objective. | structural (code + passing test V4b) |
| 3 | Was meaningful progress made? | **Yes, in most specimens.** `pen8s` wrote `/tmp/falsification-report.md` and verified a 10-row verdict matrix (`grep -c '^| R'` → `10`). `utepu` never converged: it re-issued the same `grep`/`sed` commands and failed (exit 1) without a deliverable. | live |
| 4 | Which evidence was acquired? | Per-run evidence in the transcripts (e.g. `pen8s` produced a complete R1–R10 matrix; `utepu` accumulated helm/Java greps but never assembled it). | live |
| 5 | What work remained outstanding? | In the non-converging runs (`utepu`), the unassembled verdict matrix. In converging runs, nothing. | live |
| 6 | Where is that outstanding work represented after R2 exits? | **Nowhere durable.** At expiry the runtime sets `activeBoundedObjective = undefined`, keeps `lastBoundedObjectiveOutcome` on the runtime instance and emits a `status-notice`. The task-state shadow classifies `status-notice` as `presentational:`, i.e. explicitly **not** a state mutation. The objective object (with `obligationReferences`, `evidenceReferences`, `successCondition`) then becomes unreachable. | structural (`agent-runtime.ts:4020-4046`; `task-state-shadow-coordinator.ts:264`) |
| 7 | Can a fresh continuation recover it without the model's recollection? | **No.** The objective is never appended to the canonical transcript; it is projected only into the *dispatched request's system prompt* (`projectActiveBoundedObjective`, single call site at `agent-runtime.ts:6193`). A resumed session rebuilds from `.messages.json`, which does not contain it. | structural (single call site, grep-verified) |
| 8 | Was read-only investigation incorrectly classified as stagnation? | **Yes — by construction, and it reproduces live.** The host classifier maps recognised read-only programs (`grep`, `sed -n`, `git log`, `cat`, …) to `inspection`, which the R1 fold never counts as progress; the notice says so verbatim: “the 5 round(s) used only `run_commands`. No edit was attempted in those rounds.” That exact notice appears twice in every specimen — and twice in this reconnaissance session, on work that produced this report. REC-02 already names this. | live + structural |

### W1.4 Capture limitation (bounded, stated once)

The *occurrence* of the R2 activation is established by the operator's UI report
(eight objective rounds, then return to the parent without verified success).
The *objective identity* is not independently recoverable because (a) it is never
in the transcript, (b) the selection-response capture opt-in was off, and (c) the
provider-request capture store contains only the synthetic `cap_run_g7CtcE8D`
run, not these sessions.

This does not block the ACT: the conservation defect and the successor contract
are established from the production seams, and every claim is labelled with its
evidence class. It does mean the specimen cannot be replayed against its *own*
objective text.

### W1.5 Was the objective “lost”, or merely not persisted?

Both, at different layers — the distinction is load-bearing:

- The **runtime never loses** the objective during a run: it is a live field,
  charged per round, with its round budget enforced exactly.
- The **engineering state is lost** at the boundary. There is no carrier for
  “this work item is unfinished, here is its evidence, here is the next action”
  that survives (i) the objective's own terminal verdict, (ii) compaction, or
  (iii) a new session.

So this is not a runtime state-machine bug; it is a **conservation** gap at the
task-lifecycle boundary. That is exactly what a task-local work breakdown
addresses, and why REC-06 (“unfinished objectives”) is the correct parent
obligation.

---

## W2 — Actual production seams

| Concern | Production owner | Notes |
|---|---|---|
| R1 stagnation classification (decision) | `sdk/packages/shared/src/agents/execution-stagnation.ts` — `foldExecutionRound`, `decideExecutionStagnation`, `applyExecutionStagnationDecision` | Pure, run-scoped fold. Progress = `edited` / `executed` / `awaiting`. `inspected`, `failed`, `unknown` do **not** count. |
| R1 host classifier | `sdk/packages/core/src/extensions/tools/execution-progress-classifier.ts` (`createHostExecutionProgressClassifier`) | Three-way `inspection` / `execution` / `unknown`; injected via `ExecutionStagnationPolicy.classifyToolCall`. Wired at `apps/vscode/src/sdk/cline-session-factory.ts:1647-1651`. |
| R1 intervention boundary | `AgentRuntime.evaluateExecutionStagnation()` (`agent-runtime.ts:2924`) | Folds the round, injects at most one advisory via `addUserReminderMessage`, arms the one-shot output override. |
| R2 entry point | `agent-runtime.ts:2971-2986` → `activateBoundedObjectiveRecovery()` | Reachable **only** from R1 `allowance_exhausted`. |
| R2 selection | `runBoundedObjectiveSelectionInference` + `buildBoundedObjectiveSelectionPrompt` (line 805) + `validateBoundedObjective` / `describeBoundedObjectiveRejection` | One selection inference per run (`maxSelectionInferences: 1`). An invalid selection is **not** retried. |
| R2 accounting | `boundedObjectiveActivations`, `boundedObjectiveSelectionInferences`, `boundedObjectiveFacts`, `inFlightBoundedObjective` (`agent-runtime.ts:1540-1620`) | Private run-scoped instance fields. |
| R2 dispatch | `projectActiveBoundedObjective()` → `systemPrompt` (`agent-runtime.ts:3852`, call site 6193) + `renderBoundedObjectiveInstruction` | **System prompt only.** Not a message. |
| Objective-round accounting | `accumulateBoundedObjectiveFacts()` (3878), `evaluateActiveBoundedObjective()` (3952) | Charges a round only when `inFlightBoundedObjective === objective` (attribution rule). |
| Objective verification | `isBoundedObjectiveVerified()` (3929) → `resolveBoundedObjectiveVerification` (`bounded-objective.ts:335`) | Single authority: host `verifyObjective`. Absent ⇒ `unverified`. |
| Budget exhaustion / return to parent | `evaluateActiveBoundedObjective()` 4020-4046; terminal close-out `finalizeActiveBoundedObjective()` (4070) | Clears `activeBoundedObjective`, sets `lastBoundedObjectiveOutcome.kind = "failed"`, emits `status-notice`. |
| Task-progress / checklist interface | **Legacy only:** `apps/vscode/src/core/task/focus-chain/file-utils.ts` (`focus_chain_taskid_<id>.md`), read by `apps/vscode/src/sdk/legacy-state-reader.ts`, and `task_progress` is in `REMOVED_LEGACY_SAY_TYPES` | **There is no task-progress tool in the SDK runtime.** Nothing in `sdk/packages/**` implements a checklist/todo tool. |
| Session / task persistence | `SqliteSessionStore` (`sdk/packages/core/src/services/storage/sqlite-session-store.ts`), `sessions.db` + `<id>.json` + `<id>.messages.json` + `<id>.compaction.json` | Persists `system_prompt` and `messages`; **no** runtime recovery field. |
| Compaction conservation | `sdk/packages/core/src/extensions/context/task-contract.ts` — `runtimeBoundedObjective` (171, 274) | Recogniser for an objective **carried in a message**. Production R2 never writes such a message ⇒ the recogniser is unreachable in the SDK seam. |
| Task suspension / resumption | `SdkFollowupCoordinator.resumeSessionFromTask` (`apps/vscode/src/sdk/sdk-followup-coordinator.ts:264`), `sdk-session-lifecycle.ts` | Rebuilds from the persisted transcript; runtime instance fields start empty. |
| Parent completion authority | `finalizeActiveBoundedObjective()` + `submit_and_exit` lifecycle | A completed/failed objective never authorizes parent completion (CONTROL 7). |
| Presentational classification of the outcome | `apps/vscode/src/sdk/task-state-shadow-coordinator.ts:264` (`status-notice` → `presentational:`) | The recovery outcome is deliberately **not** a state-mutating edge. |

### Reusable runtime types (no new schema needed for most of TWL)

`BoundedObjective` (parentTaskId, objective, obligationReferences, firstStep,
mutationScope, verificationCondition, evidenceReferences, successCondition,
failureCondition), `BoundedObjectiveExecutionReceipt` (toolName, command,
succeeded, wasEdit), `BoundedObjectiveObservationFacts`, `ParentObligationReference`,
`isBoundedObjectiveInstruction` / `parseBoundedObjectiveInstruction` /
`renderBoundedObjectiveInstruction`, `TaskContractItem` / `ActiveTaskContract`.

**Existing mechanisms that already satisfy a TWL requirement** — reuse, do not
rebuild: evidence references and obligation references (`BoundedObjective`),
observable verification authority (`verifyObjective`), deterministic pure
transitions (`foldExecutionRound` / `decideExecutionStagnation`), task-contract
compaction carriage (`task-contract.ts` sections), checkpoint commits, and the
selection-response capture opt-in.

**Existing mechanisms that cannot carry it:** the runtime's private fields (not
persisted), `status-notice` (presentational by contract), the removed legacy
focus chain (not present in the SDK runtime).


---

## W3 — Executable failure discriminator

Existing production fixtures were reused; **no new production code and no new
test file were added**.

### W3.1 Commands run and results

| Run | Result |
|---|---|
| `bun x vitest run sdk/packages/agents/src/agent-runtime.bounded-objective-recovery02.test.ts -t 'CONTROL 7'` | **1 passed** — a bounded objective that never verifies is closed with “bounded objective did not verify …”, the recovery outcome is `failed`, no `verified` notice is produced, and **the parent continues** (no manufactured success, no parent completion). |
| `bun x vitest run sdk/packages/agents/src/agent-runtime.bounded-objective-verification-amendment01.test.ts` | **10 passed** — V4b (“with NO host verdict, a successful command does not verify the objective”) and V5c (declining host verdict) establish the verification authority; V1b/V1c keep the removed substring gate removed. |

### W3.2 The discriminator

Combining the two: with an objective that makes real progress but needs more than
the round quantum, and with the production policy (no `verifyObjective`), the
outcome is **deterministic**:

1. every round is charged (`maxObjectiveRounds = 8`);
2. `verified` is always `false` (no host authority);
3. at round 8 the runtime sets `activeBoundedObjective = undefined`,
   `lastBoundedObjectiveOutcome.reason = "objective_rounds_exhausted_without_verification"`,
   emits one presentational notice, and returns to the parent;
4. nothing about the unfinished objective is written to the session, the
   transcript, or the task contract.

**CONFIRMED** — and stronger than a defect: in production the *only* reachable
terminal verdict for any objective is `objective_rounds_exhausted_without_verification`.
“Verified” recovery is currently unreachable, so the operator-observed outcome is
not a rare failure but the guaranteed one.

### W3.3 Read-only evidence acquisition

CONTROL 11 (“a genuine READ-ONLY objective does not force a source edit, and the
objective verifies on the requested EVIDENCE alone”) passes — **but only with a
host-supplied `verifyObjective`**. In production no such authority exists, so a
read-only objective is structurally unverifiable, and the read-only rounds that
produce its evidence are simultaneously classified as unproductive by R1. This is
the mechanism behind REC-02 and behind the six specimens' double stall notice.

### W3.4 What did NOT reproduce

The hypothesis “the runtime loses the objective” does **not** reproduce: the
objective is correctly held and charged for its whole budget. What reproduces is
the **conservation** defect: the unfinished obligation, its evidence references and
its continuation condition have no durable representation after expiry, and
therefore cannot be resumed without the model's own recollection.

---

## W4 — Frozen minimal successor contract: Task Work Ledger (TWL)

**Scope.** Temporary, task-scoped work state, durable for the task lifetime and no
longer. It is *not* a project-management ledger, *not* a second Factory Work
Ledger, and *not* an event log.

**Required semantics (all mandatory):**

| # | Requirement | Reuse candidate |
|---|---|---|
| S1 | Stable work-item identities (stable for the task lifetime, never re-derived from prose) | new small record; identity shape may reuse `ParentObligationReference` ids |
| S2 | Original parent objective preserved verbatim and read-only | `ActiveTaskContract.objective` (`task-contract.ts`) |
| S3 | Explicit unfinished work (an item is unfinished until a completion condition is met, never by absence) | `BoundedObjective.successCondition` semantics |
| S4 | Bounded decomposition (a parent item may split into a bounded number of children; a split never satisfies the parent) | `BoundedObjective` flat shape |
| S5 | Explicit completion conditions per item | `verificationCondition` |
| S6 | Evidence references per item (references only, never invented evidence) | `evidenceReferences`, `BoundedObjectiveExecutionReceipt` |
| S7 | Checkpoint + next action per item (the continuation condition) | `firstStep` + checkpoint commit |
| S8 | Explicit blockers / dependencies where necessary (bounded, acyclic) | `obligationReferences` |
| S9 | Revision-safe mutations (monotonic revision; a stale write is refused, never merged) | mirrors the FWL `--expect-revision` pattern; **never** the FWL executable |
| S10 | No silent obligation deletion — removal requires an explicit terminal outcome with a reason | mirrors FWL conservation rules |

**The semantic change (the whole point):** execution-quantum expiry is a
**scheduling / checkpoint event**, not an engineering completion or abandonment
event. The runtime may **continue, yield, split, block or replan** an unfinished
objective. The expiry must record the checkpoint and the next action, then either
continue under a new quantum or hand the intact item back to the parent.

**Explicitly unchanged:** task-level execution limits, cancellation, approval
authority, the safety seatbelt, R2 activation/selection allowances, REC-10 episode
suppression, and the verification authority. **Forbidden:** unbounded automatic
retries, fabricated verification, implicit scope expansion.


---

## W5 — Minimal implementation architecture

### W5.1 Selected architecture (extend, do not parallel-build)

1. **Agent runtime** (`@cline/agents`) owns the lifecycle and the transitions.
   A TWL state is a run/task-scoped record with pure transitions, in the same
   style as `foldExecutionRound` / `decideExecutionStagnation`.
2. **Task/session persistence** carries it. The existing session record already
   persists `system_prompt` and `messages`; a small `work_ledger` field on the
   session record (or a sibling `<id>.work-ledger.json`) is the durable carrier.
   No new database, no new service.
3. **Task contract** (`task-contract.ts`) is the compaction carriage. It already
   has a dedicated section mechanism (`runtimeBoundedObjective`,
   `runtimeRecoveryInstruction`, `runtimeCompletionObligation`); TWL items belong
   in that same carried-contract shape rather than in a new one.
4. **Host evidence/verification seam** stays the single verification authority
   (`verifyObjective`, extended to per-work-item verdicts). The runtime never
   gains a second verifier.
5. **Ordinary model requests** perform semantic decomposition. **No dedicated
   planner inference is introduced**; if a split is needed, it is one bounded
   request inside the existing allowances, and a failure to split is recorded as a
   blocker, not retried.

**Rejected outright:** Leamas executable dependency, a second Factory Work Ledger,
a new database, a generic workflow engine, an independent scheduling service, a
generalized event-sourcing framework, an additional provider/protocol layer.

**Checklist mechanism:** the legacy `focus-chain` (a persisted markdown checklist
per task) is the closest existing mechanism, but it is **not available in the SDK
runtime** — `task_progress` is in `REMOVED_LEGACY_SAY_TYPES`. Extending the
*carried task contract* (already in the compacted system prompt) is the safer
path: it already survives compaction and already distinguishes runtime authority
from user authority.

### W5.2 Provider-cache implications (measured, not assumed)

The R2 dispatch **rewrites the system prompt mid-run** (`projectActiveBoundedObjective`
appends the instruction to `systemPrompt`). The system prompt is the cached prefix,
so activation and de-activation each invalidate the whole provider prefix.

Live corroboration: in `1795991287605_pen8s` the steady-state prefix is ~98%
cache-read (`cached_tokens` 44 388 of 45 223 prompt tokens). Any system-prompt
rewrite converts the next request into a near-full-price prefill. At 8 objective
rounds plus a return-to-parent rewrite, this is a measurable, repeated penalty for
an objective that — in production — can never verify.

**Therefore the successor must obey:**

- **stable tool schema** — do **not** add a new tool per work item and do not
  change the tool list at objective boundaries;
- **incremental state projection** — project the ledger as an appended, ordered
  suffix (one carried-contract section), never by rewriting the system preamble or
  reordering earlier messages;
- **one mutation per checkpoint**, not per round: the projection changes only when
  the ledger revision changes.

This is also the reason not to reuse R2's system-prompt projection as the carrier.

---

## W6 — Qualification matrix (frozen)

| ID | Condition | Primary evidence class |
|---|---|---|
| T1 | Eight-round (quantum) expiry conserves the unfinished work item, its evidence references, checkpoint and next action | live/structural |
| T2 | Meaningful progress survives yield and resume (a resumed session shows the same items at the same revisions) | live |
| T3 | An oversized objective can be decomposed without silently satisfying its parent | structural |
| T4 | Missing prerequisites remain explicit (blocked, never silently dropped) | structural |
| T5 | Repeated stagnation does not authorize unlimited retries (REC-10 unchanged) | structural |
| T6 | Read-only evidence acquisition is representable as useful progress | live (REC-02) |
| T7 | Compaction cannot erase outstanding work (carried-contract section survives) | structural |
| T8 | Extension-host restart recovers the persisted checkpoint from the session store | live |
| T9 | Parent completion cannot silently discard a mandatory unfinished item | structural (CONTROL 7 extended) |
| T10 | Cancellation and existing approval boundaries unchanged | structural |
| T11 | Ordinary simple tasks retain the existing execution path (TWL absent ⇒ byte-identical behaviour) | live |
| T12 | No additional inference is required solely to maintain deterministic ledger state | structural |
| T13 | Existing objective-verification authority is not weakened (no structural fallback returns) | structural (V1b/V1c/V4b/V5c) |


---

## W7 — Handoff

### W7.1 Actual failure classification

The R2 recovery does **not** fail at selection, and it does **not** fail to make
progress. It fails at three seams, in this order of importance:

1. **Verification authority is unbound in production.** `verifyObjective` is never
   supplied, so `objective_rounds_exhausted_without_verification` is the *only*
   reachable outcome. A recovery whose success is structurally unreachable cannot
   be evaluated as a recovery.
2. **The objective has no durable carrier.** It lives in private runtime fields and
   in a per-request system prompt; the terminal notice is classified
   `presentational:`. After expiry, the unfinished obligation, its evidence
   references, its checkpoint and its continuation condition exist nowhere.
3. **Progress classification is edit-centric.** Recognised read-only evidence work
   is unproductive by construction, which both triggers R1 on legitimate
   reconnaissance and makes a read-only objective unverifiable (REC-02).

The abstraction, not the implementation, is the failing part: a single bounded
objective with a single verification condition is a binary device (verified /
failed), so it cannot express “partially done, checkpointed, resumable”. Replacing
it with a conserved task-local work breakdown is the correct successor.

### W7.2 Confirmed conservation gaps (each with its seam)

| Gap | Seam | Consequence |
|---|---|---|
| G1 Objective identity not persisted | `projectActiveBoundedObjective` → `systemPrompt` only | not recoverable by a fresh session |
| G2 Terminal outcome is presentational | `task-state-shadow-coordinator.ts:264` | outcome never becomes task state |
| G3 No unfinished-work carrier | `activeBoundedObjective = undefined` at 4023 | obligation, evidence refs and next action lost |
| G4 Compaction recogniser unreachable | `task-contract.ts:274` matches a message production never writes | compaction cannot conserve what is not there |
| G5 Verification unbound | production `boundedObjectivePolicy` has no `verifyObjective` | success unreachable |
| G6 No task-progress interface in the SDK runtime | `task_progress` ∈ `REMOVED_LEGACY_SAY_TYPES` | no user-visible or model-visible work breakdown |

### W7.3 Smallest proposed source delta (for the successor ACT — not performed here)

1. **Contract module** — a TWL record + pure transitions (create, split, complete,
   block, checkpoint, expire) in `sdk/packages/shared` so runtime, compaction and
   host agree byte-for-byte. One new module; no schema framework.
2. **Runtime** — replace the “expire ⇒ clear” branch with “expire ⇒ checkpoint +
   yield/continue”; keep the round quantum as a *scheduling* bound.
3. **Persistence** — one additive field on the session record (or a sibling
   `<id>.work-ledger.json`), written through the existing `SqliteSessionStore`.
4. **Compaction** — carry TWL items through the existing task-contract section
   mechanism, driven by the persisted ledger rather than by transcript scraping.
5. **Host** — extend the existing `verifyObjective` seam to a per-item verdict;
   never add a structural fallback.
6. **Tool surface** — reuse the stable schema; if a work-ledger read/update tool is
   needed, it must be added once, unchanged, and not per item.

### W7.4 Exact reopen / execution conditions

Execution of the successor requires a new operator-authorized ACT against
`EPIC-CLINEMM-IECR/REC-06` (unfinished objectives), with `REC-09` re-scoped from
“bigger round budget” to “quantum expiry is a checkpoint event”, and with `REC-02`
as the productivity-classification dependency. Preconditions:

- the TWL contract in §W4 is accepted as the frozen contract;
- no new inference is introduced (§W5.1);
- at least one live specimen can be re-run with the selection-response capture and
  a host `verifyObjective` bound, so T1/T2/T8 are live-qualified rather than
  structural;
- T11 proves byte-identical behaviour when the ledger is absent.

### W7.5 Explicit non-actions

No source file was modified. No VSIX was built. No PCK or Kurchatov file was
touched. No provider experiment was forced. No full-suite sweep was run (only two
targeted R2 test files, 11 tests total). No ledger obligation was created,
superseded, accepted or archived; the ACT is recorded against REC-06.

---

## EXIT

**`TASK_WORK_LEDGER_CONTRACT_READY`**

