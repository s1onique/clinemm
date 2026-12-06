# ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 — W4 EVIDENCE REPORT

**ENTRY_HEAD:** `867d7682a878dd1e1afb1daaf7eb8490ddbd1a12`
**Evidence class:** SYNTHETIC_REAL_PRODUCTION_SEAM (executed) + STRUCTURAL
(reachability) + INFERRED (historical chain) + UNAVAILABLE_FROM_TRACE
(historical intermediates).

All commands were run from `apps/vscode` with
`/opt/homebrew/bin/bun node_modules/vitest/vitest.mjs run --config vitest.config.ts …`.

---

## 1. The witness matrix (Q01–Q26)

Every row is an EXECUTED assertion, not prose. `TW` = the ACT's own witness file
`src/sdk/__tests__/twl-external-blocker-quiescence.twlq01.test.ts`.

| ID | Scenario | Required outcome | Witness | Observed |
|---|---|---|---|---|
| Q01 | Historical reproduced failure | RED before repair, GREEN after | TW-B (RED) / TW-H (GREEN) | RED: `beforeModel` did not refuse. GREEN: `stop: true`, reason `twl_external_decision_quiescence` |
| Q02 | Canonical external-input wait | correct host wait semantics | TW-H | refused at the model-request preparation boundary; the obligation stays `blocked`; status NOT terminal; `terminalReason` null |
| Q03 | Quiescent task | zero additional model requests | TW-H | the request is refused BEFORE dispatch, so no additional model request is issued |
| Q04 | Quiescent task | zero new model-driven work proposals | TW-A + TW-H | with the quantum ownerless the proposal is DENIED (`twl_work_plane_admission_denied`); the executor is never invoked |
| Q05 | Ownerless work proposal | denied; underlying execution count zero | TW-A | composed `beforeTool` returned `skip: true`; the executor was never invoked (count 0) |
| Q06 | External wait outstanding | no fabricated allocation | TW-H | `activeItemId` stays `null`; the predicate allocates nothing |
| Q07 | Required obligations blocked | no fabricated successful completion | TW-C | `attest_completion` on the blocked obligation refused; item stayed `blocked`; `evaluateCompletion()` not committed; status not terminal |
| Q08 | Valid operator approval | canonical continuation | TW-K | after `resolve_blocker` (the canonical model-callable path) the next request was ADMITTED again |
| Q09 | Operator refusal | no unauthorized execution | TW-C | the blocked obligation cannot be discharged at all; no execution occurred |
| Q10 | Unrelated operator message | does not satisfy protected approval | TW-N | resolving an UNRELATED prerequisite left the protected prerequisite recorded and the item `blocked`; the request was still refused |
| Q11 | Duplicate response | at most one effective decision consumption | TW-M | the first resolution committed; the DUPLICATE was refused and the committed revision did NOT advance |
| Q12 | Stale response | no authorization of successor decision | TW-M | the stale/duplicate resolution cannot grant further authority: the committed revision is unchanged |
| Q13 | Approval arrives during wait transition | no lost wakeup | TW-L | the decision arriving BEFORE the scheduler observed the wait is never re-observed as outstanding; the request was admitted |
| Q14 | Genuine runtime interruption | existing resumable semantics preserved | TW-F | `coordinator.cancel(...)` committed and the ledger became `terminal` — the refusal path does not intercept it |
| Q15 | Explicit cancellation while waiting | existing cancellation semantics preserved | TW-F | same witness; cancellation travels `explicit_abort_request`, never `beforeModel` |
| Q16 | Ordinary runnable task | existing inference/execution preserved | TW-I + TW-J | with the predicate DISABLED (default) the request is unchanged; with it ENABLED and an eligible obligation present the request is NOT refused |
| Q17 | Independent eligible obligation | eligibility preserved under existing wait scope | TW-E + TW-J | `selectContinuationTarget === CHILD`; `classifyNoContinuationTarget === "continuation_available"`; the probe was ADMITTED once the eligible item owned the quantum |
| Q18 | Internal dependency blocker | not misclassified as operator approval | TW-A/E | an eligible item with an unresolved dependency is excluded from the continuation candidates, so the ledger is NOT an external wait |
| Q19 | Background job outstanding | existing host continuation preserved | incumbent suites PASS | `background-command-terminal-continuation01.btcont01`, `background-completion-barrier01-correction0*.bcb01-c*` — see §3 |
| Q20 | Background terminal event during external wait | existing delivery semantics preserved; no unauthorized wake | incumbent suites PASS | same suites as Q19; the predicate reads only the committed ledger and never touches the background-notification path |
| Q21 | Deferred completion barrier | no regression | `task-work-ledger.completion-hold-dead-end01` (2 PASS) | the dead end still terminates truthfully with its policy enabled and still holds with it disabled |
| Q22 | Normal successful completion | existing completion semantics | `task-work-ledger.blocker-recovery01` (6 PASS) | the blocker-recovery journey still reaches `authorize_parent_completion` and a `completed` terminal |
| Q23 | Provider failure | existing provider failure classification | structural | the predicate lives in the `beforeModel` seam; provider errors travel the provider-error path and are never converted by it |
| Q24 | Genuine admission rejection unrelated to approval | existing rejection semantics | TW-A | the `twl_work_plane_admission_denied` denial is unchanged and remains a NONTERMINAL per-tool denial |
| Q25 | Existing ledger blocker recovery | remains functional | `task-work-ledger.blocker-recovery01` (6 PASS) + TW-K | `resolve_blocker` still restores normal eligibility |
| Q26 | Quantum accounting during quiescence | no additional charges attributable to nonexistent work | TW-G | an ownerless round records `{charged: false, reason: "no_active_item"}`; the COMMITTED revision is UNCHANGED |

**Note on Q03/Q04:** both are measured at the authoritative quiescence boundary
(the model-request preparation seam), not by a wall-clock timeout. The witness
asserts the REFUSAL at the scheduling boundary and the denial at the admission
boundary, so "no additional model request" and "no new model-driven work
proposal" are established at their production seams.

**Note on Q19–Q21:** the ACT does not rebuild the background-continuation and
completion-barrier fixtures (W4.2: "Reuse existing witnesses where they
establish the exact invariant"); the incumbent suites are the witnesses.

---

## 2. Adversarial ordering (W4.3)

Deterministic ordering via the committed ledger, never a sleep duration.

| Ordering | Witness | Observed |
|---|---|---|
| approval → wait registration | TW-L | no lost wakeup: the resolved decision is never re-observed as outstanding |
| wait registration → approval | TW-K | the wait is observed; after the canonical decision the request is admitted again |
| approval → duplicate approval | TW-M | at most ONE effective consumption; the duplicate is refused and the revision does not advance |
| old decision → successor decision → old approval | TW-M | a stale/duplicate resolution cannot grant authority; only the NAMED, RECORDED prerequisites are removed |
| background terminal event → external wait | incumbent suites | the background path is untouched; the predicate reads only the committed ledger |
| external wait → background terminal event | incumbent suites | same |
| wait registration → runtime failure | TW-F | a genuine failure/cancellation is not converted into an external wait |

**Safety and liveness:** no unauthorized execution (TW-N, TW-M), no repeated
execution (TW-M), no permanent continuation loop (the predicate is a pure
function of committed state and admits whenever the state is unknown).

**The lost-wakeup race (W3.6):** the predicate is a pure function of COMMITTED
ledger state read at the request boundary. A decision that commits before the
boundary is visible to it; a decision that commits after it is handled by the
canonical continuation, which re-reads the committed state. The predicate
introduces NO polling and NO second scheduling authority: it is evaluated once
per request, from the same committed model the ledger tool itself reads.

---

## 3. Canonical gate results (exact)

### 3.1 Focused witness (mandatory)

```
bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
  src/sdk/__tests__/twl-external-blocker-quiescence.twlq01.test.ts
→ Test Files 1 passed (1) | Tests 13 passed (13)
```

### 3.2 Relevant TWL / ownership / continuation / abort-origin / barrier suites

| Suite | Result |
|---|---|
| `task-work-ledger.blocker-recovery01` | 6 PASS |
| `task-work-ledger.completion-hold-dead-end01` | 2 PASS |
| `task-work-ledger.completion-hold-dead-end02.effective-obligation` | 4 PASS |
| `task-work-ledger.completion-hold-dead-end03.consumption` | 5 PASS |
| `task-work-ledger.completion-control-loop01` | 2 PASS |
| `task-work-ledger.control-plane-bound.policy` | 4 PASS |
| `task-work-ledger.control-plane-bound01-correction01` | 5 PASS |
| `task-work-ledger.control-plane-bound01-correction01.cpb-conservation02` | 2 PASS |
| `task-work-ledger.failed-verification-ownership-recovery` | 10 PASS |
| `task-work-ledger.fvor01.observation-identity` | 5 PASS |
| `task-work-ledger.allocation-advisory01` | 19 PASS |
| `abort-origin-boundary-classification.aboc01` | 2 PASS |
| `abort-origin-export-boundary-carry.aboc01` | 5 PASS |
| `twl-external-blocker-quiescence.twlq01` | 13 PASS |

### 3.3 Typecheck

```
bunx tsc --noEmit -p tsconfig.json
```
ZERO diagnostics for the three ACT-owned files
(`external-decision-quiescence.ts`, `before-model-composition.ts`,
`twl-external-blocker-quiescence.twlq01.test.ts`).

The whole-project typecheck reports 3 PRE-EXISTING diagnostics, identical at the
untouched HEAD: `task-work-ledger.allocation-shadow01.test.ts:367`, `:387` and
`hep-twl-allocation-shadow.ts:1170` — `Type '"twlAllocationProduction"' is not
assignable to type 'HookId'`. Unrelated to this ACT; demonstrated by re-running
the same command with the ACT change stashed.

### 3.4 Lint and format

```
bunx biome lint   --config-path ./biome.jsonc --no-errors-on-unmatched \
  --files-ignore-unknown=true --diagnostic-level=error <3 ACT files>
→ Checked 3 files. No fixes applied.  (0 errors)

bunx biome format --config-path ./biome.jsonc --no-errors-on-unmatched \
  --files-ignore-unknown=true --diagnostic-level=error --semicolons=as-needed <3 ACT files>
→ Checked 3 files. No fixes applied.  (0 errors)
```

(The formatter initially reported 3 deviations in the ACT's own files; they were
corrected with the repository's own `biome format --write` and now re-verify
clean.)

### 3.5 Whole-suite comparison (regression gate)

The full base-config vitest suite was run twice: once WITH the ACT's change and
once with ONLY the ACT's composition change STASHED (the untouched HEAD).

| Run | Test files | Tests |
|---|---|---|
| WITH the ACT repair | 123 failed / 581 passed / 8 skipped (712) | **381 failed** / 7158 passed / 62 skipped (7601) |
| BASELINE (ACT change stashed) | 123 failed / 581 passed / 8 skipped (712) | **383 failed** / 7156 passed / 62 skipped (7601) |

**The SAME 123 files fail in both runs, and the repair run has TWO FEWER failing
tests than the baseline.** No suite that passes at the untouched HEAD fails with
the repair applied. The pre-existing failures dominate the base suite and are
NOT ACT-owned.

The pre-existing failures relevant to this ACT's subject area were individually
baselined (stashing ONLY the ACT change and re-running the same suite):

| Suite | With the ACT change | At the untouched HEAD | Verdict |
|---|---|---|---|
| `task-work-ledger.control-plane-bound01` | 8 failed / 0 passed | 8 failed / 0 passed | PRE-EXISTING |
| `task-work-ledger.progress-sensitive-renewal01` | 9 failed / 1 passed | 9 failed / 1 passed | PRE-EXISTING |
| `task-work-ledger.allocation-execution-coupling01` | 2 failed / 2 passed | 2 failed / 2 passed | PRE-EXISTING |
| `task-work-ledger.completion-hold-dead-end05.host-lifecycle` | 2 failed / 3 passed | 2 failed / 3 passed | PRE-EXISTING |

---

## 4. Restart and restoration (W4.4)

The existing canonical external-input mechanism (the ledger's blocked-obligation
state) is DURABLE: the ledger is a file-backed durable store
(`SidecarTWLSnapshotStore`), so a pending external decision survives a host
restart. The predicate reads that durable committed state, so after a restart
the same external wait is still observed and the runtime is still quiescent.

**No executed restart witness was produced in this ACT**, so restart durability
is documented from the EXISTING storage architecture and is NOT claimed as
qualified. No persistence architecture was introduced.

---

## 5. Temporary diagnostics

NONE. No diagnostic instrumentation was added to production code. Every
observation used by the witness is read from an EXISTING production authority
(`activeItemId`, `committedRevision`, the composed `beforeTool` decision, the
composed `beforeModel` decision). No counter, field, event or log was added.
