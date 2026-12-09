# ACT-CLINEMM-VERIFICATION-AMPLIFICATION-01 (VA-01) — W1 FROZEN CANDIDATE DECISION RECORD

## Identity

- ACT: `ACT-CLINEMM-VERIFICATION-AMPLIFICATION-01`
- W1 exit marker: **PRODUCTION_SEAM_SELECTED**
- ENTRY_HEAD: `eb2a18039133ebee95650628e169177327e03871`
- Branch: `main`
- Working tree at entry: clean (`git status --short` empty) — **no unexpected tracked dirt**
- Protected stashes observed, NOT modified: `stash@{0}: daf01-wip`, `stash@{1}: ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02`
- Pre-existing prunable worktrees observed (NOT ours, NOT touched): `/private/tmp/mc01/ws-a`, `/private/tmp/mc01/ws-b`
- Selected production source SHA-256 (`before-tool-admission.ts`):
  `f7d879d39593b2528df60c5919dd6b40cc7f9d3a03037c10b6032d103233200b`

---

## SELECTED SUBSYSTEM

**Task Work Ledger (TWL) — work-plane EXECUTION ADMISSION** at the
`beforeTool` admission boundary.

## SOURCE PATH AND SYMBOL

`apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts` (585 lines)

| Symbol | Line | Role |
|---|---:|---|
| `classifyToolAdmissionAuthority(toolName)` | 99 | tool-name → admission class |
| `independentAuthorityForTool(toolName)` | 108 | exempt-tool authority identity |
| `readWorkPlaneAdmissionEnvironmentOverride()` | 124 | explicit operator override |
| `resolveWorkPlaneAdmissionPolicy()` | 134 | effective policy (override → dogfood profile → default OFF) |
| `TWL_OPEN_ITEM_STATES` | 175 | wire OPEN states allowlist |
| `TWL_DISPOSED_ITEM_STATES` | 198 | wire DISPOSED states allowlist |
| `TWL_ROOT_ITEM_ID` | 242 | root-item identity |
| `probeTwlEligibleWork(snapshot)` | 330 | eligible-work probe (4-way + unknown classification) |
| `decideWorkPlaneAdmission(input)` | 459 | **THE ADMISSION DECISION** |
| `composeTaskWorkLedgerBeforeTool(hooks)` | 555 | production hook composition |

## EXACT PRODUCTION CALL PATH

```
cline-session-factory.ts:94   import { composeTaskWorkLedgerBeforeTool }
cline-session-factory.ts:1839  const agentHooks = composeTaskWorkLedgerBeforeTool(
                                    composeTaskWorkLedgerBeforeModel(...))

sdk-session-config-builder.ts:13/163  composeTaskWorkLedgerBeforeTool(...)

AgentRuntime.executeToolCalls
  → hooks.beforeTool(context)                     [runtime runs the hook chain BEFORE dispatch]
    → composeTaskWorkLedgerBeforeTool.beforeTool
      → decideWorkPlaneAdmission({ sessionId, toolName })
        → resolveWorkPlaneAdmissionPolicy()       [D1]
        → classifyToolAdmissionAuthority(name)     [D2]
        → independentAuthorityForTool(name)       [D3]
        → getTaskWorkLedgerBinding(sessionId)     [D4]
        → binding.coordinator.model()             [D5 — committed ledger read]
        → probeTwlEligibleWork(committed)         [D6]
      → { skip: true, reason } (nonterminal per-call denial; `stop` deliberately NOT set)
```

**Real production seam:** the admission decision is taken by the REAL production hook
composition applied by the REAL session config builder, at the REAL `AgentRuntime`
`beforeTool` boundary. A denial sets this call's `skipReason`, never dispatches the
executor, and never stops the runtime.

**Downstream consumer of the decision:** `AgentRuntime.executeToolCalls` dispatch
suppression + the denial reason string surfaced to the model as `skipReason`.

## WHY THIS SEAM MATTERS

The material consequence of an incorrect decision is **unauthorized execution**:

- A **false denial** revokes execution authority the repair does not own — it breaks a
  live session (the host-interaction, cancellation and completion authorities are
  exempt precisely so that denying them cannot revoke authority).
- A **false admission** lets an ordinary work-plane tool run while the execution
  quantum is ownerless — the exact condition the boundary exists to prevent.

It is the seam where a deterministic policy kernel governs a nondeterministic agent,
and it has the properties VA-01 §7.2 requires:

| Criterion | Evidence |
|---|---|
| Clear correctness invariant | "Ordinary work must not receive NEW execution admission while no item owns the execution quantum and no item is eligible to take it." |
| Deterministic / controllable | Pure decision over committed ledger state + a data-driven exempt-tool registry; no network, no provider, no GUI. |
| Reachable through a real production call path | `composeTaskWorkLedgerBeforeTool` is applied by `cline-session-factory.ts:1839` and `sdk-session-config-builder.ts:163`; `decideWorkPlaneAdmission` is invoked from the composed `beforeTool` hook. |
| Several independently meaningful decision conditions | 6 selected decisions (D1–D6), ≥11 atomic condition occurrences. |
| Existing executable test harness | `apps/vscode/src/sdk/__tests__/task-work-ledger.work-plane-admission01.test.ts` (643 lines) and `post-attestation-completion-liveness01.pacl01.test.ts`. |
| Low test latency | Focused vitest invocation on an existing config. |
| No external providers / GUI / network | Confirmed by inspection: the decision reads only in-process committed state. |
| Material consequences if incorrect | Unauthorized execution or broken session (both above). |
| Safely mutable in isolation | Pure TS module, no side effects at import; mutating one boolean expression is a one-line patch. |

## APPLICABLE INVARIANTS

| ID | Invariant |
|---|---|
| INV-1 | An ordinary work-plane tool MUST NOT receive new execution admission while the quantum is ownerless AND no item is eligible. |
| INV-2 | An exempt tool (control plane / independent authority) MUST be admitted regardless of allocation state — denial would revoke authority this seam does not own. |
| INV-3 | An unreadable, unbound, unidentified or policy-disabled state MUST NOT deny (fail-open: the repair must never break a session). |
| INV-4 | A denial MUST be nonterminal: it must skip ONE call, never stop the run. |
| INV-5 | The denial text MUST NOT issue a false completion instruction. "Every obligation settled" is the ONLY state that may recommend concluding through the completion authority. |
| INV-6 | A suspended ledger MUST NOT be classified as settled or disposed. |
| INV-7 | An unknown/unrecognized item state MUST NOT be classified as disposed. |

## SELECTED DECISIONS (frozen — bounded scope)

| ID | Decision | Symbol | Line | Why selected |
|---|---|---|---|---|
| **D1** | Policy enablement | `resolveWorkPlaneAdmissionPolicy()` | 134 | Operator override precedence; default OFF. A mutation here flips the whole boundary. |
| **D2** | Tool admission classification | `classifyToolAdmissionAuthority()` | 99 | Data-driven registry; the "ordinary work" default carries the whole enforcement. |
| **D3** | Exempt-tool authority identity | `independentAuthorityForTool()` | 108 | Denial-reason correctness (INV-2). |
| **D4** | Session identity / binding presence | `decideWorkPlaneAdmission()` | 472, 475 | Fail-open boundary (INV-3). |
| **D5** | Committed owner presence | `decideWorkPlaneAdmission()` | 487 | The core "ownerless" determination. |
| **D6** | Eligible-work probe classification | `probeTwlEligibleWork()` | 330 | 5-way classification incl. `unknown`; drives the reason classification (INV-5/6/7). |

## EXPECTED OBSERVABILITY

The decision is observable as the returned `TwlWorkPlaneAdmissionDecision`:

- `admit: boolean`
- `reason: string` — a stable machine-checkable discriminator (`policy_disabled`,
  `control_plane`, `independent_authority:<authority>`, `no_session_identity`,
  `no_binding`, `ownership_unreadable`, `allocation_present`) or, for a denial,
  the stable prefix `twl_work_plane_admission_denied:` followed by state-specific text.

Externally observable production behaviour beyond the return value:

- the denial sets `skip: true` + `reason` on the composed `beforeTool` result, so the
  tool executor is **not entered**;
- the incumbent `beforeTool` result is preserved (never overridden);
- a hook failure never throws (fail-open).

## KNOWN LIMITATIONS

- Dispatch-time allocation identity is NOT qualified by this seam (a mixed response can
  dispatch under a different owner than the admission saw).
- Control-plane expenditure is NOT bounded by this seam.
- The probe is a **host-side proxy** over committed fields that mirrors the Elm
  kernel's `eligibilityRefusal`; the kernel remains the only transition authority.
- The probe answers `unknown` when the committed shape is not established; `unknown`
  is deliberately not covered by an independence witness that asserts a specific
  disposition beyond "not classified as disposed".
- `decideWorkPlaneAdmission` is a decision function, not a dispatcher: a *false
  admission* is observable as "admitted", not as "the tool ran". The production-seam
  test (`task-work-ledger.work-plane-admission01.test.ts`) already establishes the
  executor-entry cardinality separately; VA-01 will reuse that harness.

## REASONS FOR EXCLUDING OTHER CANDIDATES

| Candidate | Reason for exclusion |
|---|---|
| Observation capacity admission | No distinct host-side admission predicate was found in the TWL production tree at ENTRY_HEAD; the observable "capacity" facts (receipt credits, renewal budget) live in `renewal-policy.ts`, whose decision is a *budget* derivation rather than an admission predicate. |
| Abort recovery eligibility | The abort-origin boundary lives behind the runtime's abort seam and its own ACT suite; the decision surface is entangled with abort/recovery authority, which would exceed the bounded "one decision surface" scope. |
| Logical request admission | Not identified as a discrete host-side predicate in the TWL production tree at ENTRY_HEAD. |
| Execution stagnation classification | `execution-stagnation-settlement.ts` is a terminal settlement disposition with an established, recently-corrected test surface (ESTS-01 CORRECTION-01) — a higher risk of colliding with in-flight ACT work. |
| TWL transition eligibility | The authoritative eligibility predicate lives in the **compiled Elm kernel** (`Transition.elm`), not in TypeScript; mutating it would not be a TypeScript mutation and the ACT prefers a TypeScript seam with available tooling. |
| Completion arbitration | Completion arbitration is the incumbent **settlement authority** and is entangled with the semantic-attestation authority boundary; a mutation challenge there risks authorizing a completion, which exceeds the bounded scope. |

**Replacement candidate held in reserve (at most one):**
`apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts` ->
`renewalCoverageForItem()` (TypeScript, pure, 2-3 conditions, existing test surface).
Not needed unless the selected seam proves unsuitable during W2-W4.

---

## FROZEN BOUNDED SCOPE SUMMARY

- Production subsystem: **1**
- Primary production seam: **1** (`before-tool-admission.ts`)
- Selected Boolean decisions: **6** (D1-D6)
- Target atomic condition occurrences: **~11-16**
- Target meaningful mutation challenges: **6-12**
- Main implementation language: **TypeScript**
- Production semantic delta permitted: **ZERO**

