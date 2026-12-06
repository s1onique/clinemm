# ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 — W3 REPAIR REPORT

**ENTRY_HEAD:** `867d7682a878dd1e1afb1daaf7eb8490ddbd1a12`
**Authorized boundary:** the SCHEDULING PREDICATE (see W2 causality report §0).

---

## 1. The production delta

### 1.1 NEW — `apps/vscode/src/sdk/task-work-ledger/external-decision-quiescence.ts`

ONE decision function + ONE observation over EXISTING committed state.

| Export | Role |
|---|---|
| `TWL_EXTERNAL_DECISION_QUIESCENCE_PREFIX` | `"twl_external_decision_quiescence:"` — the stable, distinguishable stop-reason prefix |
| `readExternalDecisionQuiescenceEnvironmentOverride()` | `CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE` → `1`/`true` enables; every other non-blank value disables; absent/blank ⇒ disabled |
| `resolveExternalDecisionQuiescencePolicy()` | the EFFECTIVE policy; **DEFAULT OFF** |
| `decideExternalDecisionQuiescence(input)` | the pure decision: refuse only when the policy is enabled AND the ledger still OWES work AND every EFFECTIVE outstanding obligation is BLOCKED on a recorded external prerequisite |
| `observeExternalDecisionQuiescence(sessionId)` | reads COMMITTED state through the EXISTING `observeTaskWorkLedgerCompletionHoldDeadEnd` effective-obligation observation |

### 1.2 MODIFIED — `apps/vscode/src/sdk/task-work-ledger/before-model-composition.ts`

ONE block added to the `beforeModel` hook — the production model-visible
composition that runs BEFORE every model request. It consults the new predicate
and consumes a refusal through the EXISTING `AgentBeforeModelResult.stop`
authority (the same authority the control-plane bound uses), so the runtime's
own `applyStopControl` produces the run's terminal outcome.

**NOT changed:** the control-plane bound, the scheduling notice, the active
objective instruction, the hook composition contract, the idempotence marker.

### 1.3 NOT changed

- `apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts` — admission
  enforcement is untouched (W3.4).
- `apps/vscode/src/sdk/task-work-ledger/session-host.ts` — the ownership,
  allocation, blocker, continuation and completion-barrier machinery is
  untouched.
- `sdk/packages/agents/src/agent-runtime.ts` — the runtime and its abort-origin
  subsystem are untouched.
- The host phase / UI projection — untouched (W3.8: the UI remains a projection
  of authoritative host state; no UI change was authorized by evidence).
- No protocol field, no public API, no provider-specific behaviour.

---

## 2. THE AUTHORITY THE PREDICATE USES (and why)

The predicate uses the **effective obligation set** — the set of obligations the
model could still be asked to DISCHARGE — computed by the EXISTING
`observeTaskWorkLedgerCompletionHoldDeadEnd` (`session-host.ts:1741`). That
observation already applies the container rule: a DECOMPOSED CONTAINER is
excluded while its children are outstanding (a container's own condition
becomes dischargeable only once its children are dispositioned).

**Why not `selectContinuationTarget`?** An executable probe showed the
selector reports a DECOMPOSED CONTAINER as a continuable target: its PREFERENCE
rule prefers children, but its ELIGIBILITY rule does not exclude a container
whose children are outstanding. The observed probe output was:

```json
{"noSuccessorClass":"continuation_available","allOutstandingBlocked":true,
 "blockedItemIds":["dep"],"blockedPrerequisites":["op-approval"]}
```

so the ledger could never reach `no_admissible_successor` for a decomposed
ledger blocked on an external decision, and no scheduling authority could
establish the absence of runnable work.

**Why the container eligibility rule was NOT changed.** A first attempt applied
the container rule to `selectContinuationTarget`'s eligibility and broke the
incumbent control-plane-bound suite (17 failures). That change was REVERTED:
the incumbent scheduling authorities legitimately rely on the container being
selectable, and the ACT's non-goals forbid rewriting execution ownership.
The correct fix is to consult the authority that already computes the right
answer — the effective obligation set — rather than to change the selector.

**Why not `blockedCount` alone (W3.2):** a ledger whose root container is
`in_progress` while its only child is blocked has ONE blocked item and ONE
non-blocked container, yet the model can discharge NOTHING. The effective set
expresses that exactly; a raw count does not.

---

## 3. Configuration delta

One new EXISTING-STYLE switch, **default OFF**:

```bash
CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE=1
```

It mirrors the established TWL switches exactly
(`CLINEMM_TASK_WORK_LEDGER`, `CLINEMM_TWL_SEMANTIC_ATTESTATION`,
`CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL`, `CLINEMM_TWL_WORK_PLANE_ADMISSION`,
`CLINEMM_TWL_CONTROL_PLANE_BOUND`): no user-settings surface, no new
configuration system, no new protocol field.

With the switch DISABLED the composed `beforeModel` path is byte-identical —
no observation, no decision, no request change (witness TWLQ01-I).

---

## 4. Executed evidence (SYNTHETIC_REAL_PRODUCTION_SEAM)

```bash
cd apps/vscode
/opt/homebrew/bin/bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
  src/sdk/__tests__/twl-external-blocker-quiescence.twlq01.test.ts
```

**Result: 10 tests passed (10)**, 1 file passed, 63ms.

| Witness | Establishes | Observed |
|---|---|---|
| TWLQ01-A | The incident shape is reachable; the ownerless probe is DENIED | `activeItemId === null`; composed `beforeTool` returned `skip: true` with `twl_work_plane_admission_denied` |
| TWLQ01-B | **THE RED** (pre-repair behaviour, policy disabled) | `beforeModel` did NOT refuse; no external-decision instruction was carried |
| TWLQ01-C | The ledger fabricates nothing | `attest_completion` on the blocked obligation refused; item stayed `blocked`; `evaluateCompletion()` not committed; status not terminal |
| TWLQ01-E | **D3** — an independently eligible obligation is not an external wait | `selectContinuationTarget === CHILD`; `classifyNoContinuationTarget === "continuation_available"`; the probe was ADMITTED once the eligible item owned the quantum |
| TWLQ01-F | **D6/D7** — cancellation is not swallowed | `coordinator.cancel(...)` committed; status `terminal` while a decision was outstanding |
| TWLQ01-G | **Q26** — ownerless rounds are not charged | `{charged: false, reason: "no_active_item"}`; committed revision UNCHANGED |
| **TWLQ01-H** | **THE GREEN** | with the predicate ENABLED, `beforeModel` returned `stop: true` with reason `twl_external_decision_quiescence`; the obligation stayed `blocked`; status NOT terminal; `terminalReason` null |
| TWLQ01-I | **Conservation — default OFF** | no refusal, no injected instruction: the default path is unchanged |
| TWLQ01-J | **Conservation — independent work** | with the predicate ENABLED and an eligible obligation present, the request was NOT refused |
| TWLQ01-K | **Liveness** | after the operator's decision arrived through the canonical `resolve_blocker` path, the next request was admitted again |

---

## 5. Causal conservation (W4.6)

The RED and the GREEN differ ONLY by the presence of the eligibility
consultation at the `beforeModel` seam:

- **RED arm** — the predicate's consultation is absent (or the switch is
  disabled): the request proceeds unmodified and another inference is
  scheduled. Witness TWLQ01-B.
- **GREEN arm** — the consultation is present and the switch is enabled: the
  request is refused with the `twl_external_decision_quiescence` prefix.
  Witness TWLQ01-H.

**TWL admission remains enforced in BOTH arms:** witness TWLQ01-A observes the
real `twl_work_plane_admission_denied` denial and a zero underlying tool
execution count, in the same suite as the GREEN assertion.

**Unrelated execution paths remain functional:** the blocker-recovery,
completion-hold-dead-end, failed-verification-ownership-recovery,
observation-identity, control-plane-bound-correction and control-plane-bound
conservation suites all PASS with the repair applied.

---

## 6. Baseline failures (pre-existing, NOT ACT-owned)

Established by stashing ONLY the ACT's composition change and re-running the
same suites at the untouched HEAD:

| Suite | With the ACT change | At the untouched HEAD (baseline) | Verdict |
|---|---|---|---|
| `task-work-ledger.control-plane-bound01.test.ts` | 8 failed / 0 passed | **8 failed / 0 passed** | PRE-EXISTING |
| `task-work-ledger.progress-sensitive-renewal01.test.ts` | 9 failed / 1 passed | **9 failed / 1 passed** | PRE-EXISTING |

Both suites fail IDENTICALLY at the untouched HEAD, so neither failure is
attributable to this ACT. The failing assertions are unrelated to the
scheduling predicate (e.g. `expected [ 'w1', ... ] to include 'w2'` — a
sibling-allocation expectation in the renewal policy).

---

## 7. W3.7 — cancellation and failure conservation

The refusal travels `beforeModel` → `AgentBeforeModelResult.stop` →
`applyStopControl`. It therefore CANNOT swallow:

- explicit cancellation — `AgentRuntime.abort(reason, "explicit_abort_request")`
  is a different origin (witness TWLQ01-F);
- runtime failure / provider errors — they travel the provider-error path;
- retry exhaustion — the completion-gate path is untouched;
- ledger persistence failure — the observation returns `null` and ADMITS the
  invocation;
- background terminal events — the background notification path is untouched.

A suspended or terminal ledger yields `null` from the observation, so the
invocation is admitted.

---

## 8. Not repaired (recorded, deliberately)

1. **The terminal translation of the controlled stop.** The historical
   `runtime_controlled_stop` → `resumable` → UI `Paused` translation remains.
   It is CORRECT for a genuine interruption and must be preserved (W3.7,
   Q14/Q15). With the repair in place the run stops at the same seam with a
   DISTINGUISHABLE reason prefix (`twl_external_decision_quiescence:`), so the
   two causes are now separable by reason — but the host PHASE projection was
   NOT changed, because no executed evidence established the projection itself
   to be defective (W3.8).
2. **A first-class "external operator decision" ledger concept.** The
   predicate recognizes an external decision through the EXISTING blocked
   obligation vocabulary. It does NOT introduce a blocker KIND, a pending
   decision registry, or an operator-approval service — all of which the ACT's
   non-goals forbid and which would require protocol expansion.
3. **The historical `runtime_controlled_stop` producer.** Six `applyStopControl`
   call sites remain; the historical one cannot be identified with certainty
   (the incident archive bundle is absent from the repository).

---

## 9. Temporary diagnostics

NONE. No diagnostic instrumentation was added. The witness counts
(`activeItemId`, committed revision, admission decision, model-request count)
are all read from EXISTING production authorities; no counter, field or event
was added to production code.
