# ACT-CLINEMM-FINALIZATION-COMPLETION-AUTHORITY-01 (FCA-01)

## Reconnaissance report — finalization / completion authority composition

| Field | Value |
| --- | --- |
| ACT | `ACT-CLINEMM-FINALIZATION-COMPLETION-AUTHORITY-01` (FCA-01) |
| Authorization | `GO_RECON_AND_CAUSAL_DISCRIMINATOR` |
| Entry HEAD | `5001ff7fdfc0bc962f5bac164c278fc8bafb9969` |
| Entry tree | `fe988e429ff9357effdc57db433f5d682e17fcec` |
| Branch | `main` |
| Mode | Reconnaissance and causal discrimination. **No production source was changed.** |
| Predecessor verdict | CSQ-01 `PASS_WITH_NONBLOCKING_RESIDUE`; `C1=GO_RECON_AND_CAUSAL_DISCRIMINATOR` |

---

## 1. Why this ACT exists

The CSQ-01 review recorded a recurring operator-visible failure shape and
explicitly refused to promote its explanation to fact:

```
Agent settles its obligations
    -> Execution allocation disappears
    -> Mandatory repository finalization remains
    -> Commit or verification command refused
    -> Agent cannot complete the actual engineering deliverable
```

with the disposition lines:

```
POST_SETTLEMENT_COMMAND_DENIAL=OBSERVED
HOST_QUALIFICATION_ADMISSION_CONFLICT=UNPROVEN
FINALIZATION_REPAIR_NECESSITY=RECON_REQUIRED
```

and an explicit instruction:

> **Do not begin with a new finalization state machine.** Recon first. Repair the
> actual seam, not the conceptual diagram.

FCA-01 therefore set out to answer one question: **which authority actually
refuses the finalization act, and on which production path?**

---

## 2. Verdict

```
FCA01=RECON_COMPLETE
PRODUCTION_SOURCE_CHANGED=NO

ADMISSION_BOUNDARY=beforeTool (model tool requests only)
HOST_COMPLETION_PATH_TRAVERSES_ADMISSION_BOUNDARY=NO
HOST_QUALIFICATION_ADMISSION_CONFLICT=DISPROVEN_FOR_PRODUCTION_HOST_PATH

POST_SETTLEMENT_COMMAND_DENIAL=OBSERVED_AND_CAUSALLY_EXPLAINED
FINALIZATION_REPAIR_NECESSITY=NARROWED_TO_ONE_OPEN_QUESTION
NEW_FINALIZATION_STATE_MACHINE_REQUIRED=NOT_SUPPORTED
BLANKET_POST_SETTLEMENT_EXEMPTION=FORECLOSED
```

The single most consequential result: **the host-owned completion and
qualification path is not gated by work-plane admission at all.** The review's
leading hypothesis — that host-owned qualification "must therefore be
unexecutable" at the completion seam — does **not** hold. This removes the
largest class of candidate repairs and, on its own, eliminates the argument for
new finalization authority.

---

## 3. Method

Two evidence classes were produced, and they are kept distinct throughout:

| Class | What was done |
| --- | --- |
| `SOURCE_ESTABLISHED` | Read the production seam by `file:function`: the admission module, its composition into the runtime hook bag, the host-owned completion gate, and the qualification executant. |
| `EXECUTED` | Delivered and ran a discriminator probe (`task-work-ledger.finalization-completion-authority01.fca01.test.ts`) that drives the **real** `decideWorkPlaneAdmission` and the **real** `taskWorkLedgerCompletionGate` against a **real** attached task-work ledger (real Elm kernel, real `proposeBreakdown` / `selectItem` / `withdraw` transitions). |

Not claimed anywhere in this report: a live end-to-end reproduction of the
original operator-facing incident, or any runtime coverage measurement.

---

## 4. The seam, named

| Role | Production seam |
| --- | --- |
| Admission decision | `apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts:459` — `decideWorkPlaneAdmission()` |
| Admission composition onto the runtime hook bag | `before-tool-admission.ts:554` — `composeTaskWorkLedgerBeforeTool()` |
| Denial prefix | `before-tool-admission.ts:154` — `TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX` |
| Host-owned completion entry | `apps/vscode/src/sdk/task-work-ledger/session-host.ts:2028` — `taskWorkLedgerCompletionGate()` |
| Host qualification execution | `session-host.ts` — `runAuthorizedQualificationIfRequired()` |
| Qualification executant | `apps/vscode/src/sdk/task-work-ledger/executable-qualification-producer.ts:535` — `input.manager.start(...)` (incumbent `CommandJobManager`) |
| Runtime wiring | `apps/vscode/src/sdk/cline-session-factory.ts:1921` — `completionPolicy.completionGate` |
| Binding lookup | `session-host.ts:1113` — `getTaskWorkLedgerBinding()` = `registry.get(sessionId)` |

Full analysis: `evidence/01-causal-seam.md`.

---

## 5. The decisive discrimination

The admission module occupies exactly one hook:

> `beforeTool` ... **`AgentRuntime.executeToolCalls` prepares EVERY call in a
> response (running the `beforeTool` admission hooks) BEFORE dispatching any of
> them**

and `composeTaskWorkLedgerBeforeTool()` installs its decision **only** on
`hooks.beforeTool`. The boundary is therefore a property of the **model
tool-dispatch path**, not of the runtime.

The host-owned completion path is a different path and contains no `beforeTool`:

```
completionPolicy.completionGate            (cline-session-factory.ts:1921)
  -> taskWorkLedgerCompletionGate          (session-host.ts:2028)
       -> runAuthorizedQualificationIfRequired(sessionId)
            -> executable-qualification-producer.ts:535 -> CommandJobManager.start(...)
       -> decideCompletionHoldDeadEndTermination / taskWorkLedgerCompletionHold
```

This was then **executed**, not merely read: in the F4/F5/F6 witness the model
tool path is DENIED with the admission prefix, while `taskWorkLedgerCompletionGate`
on the same session in the same settled state resolves, returns a decision that
does **not** contain the admission prefix, and requires no admitted tool
execution to do so.

**`HOST_QUALIFICATION_ADMISSION_CONFLICT` = DISPROVEN for the production host
path.**

---

## 6. Required discriminators — actual results

| ID | Trajectory | Required observation | Actual result | Class |
| --- | --- | --- | --- | --- |
| F1 | Active obligation, owned quantum, finalization command requested | Incumbent admission | **ADMITTED** — `{admit:true, reason:"allocation_present"}` for `run_commands` | `EXECUTED` + `SOURCE_ESTABLISHED` |
| F2 | Quantum unowned while eligible work exists | Existing recovery semantics | **DENIED** with the lawful instruction `Establish an allocation through task_work_ledger(select)`; eligibility probe = `eligible_work_exists` | `EXECUTED` |
| F3 | Last obligation settles while required finalization remains | Actual authority loss | **DENIED** — `Every recorded obligation is settled ... submit_and_exit`; `submit_and_exit` itself remains **ADMITTED** (`independent_authority:completion_settlement`) | `EXECUTED` + `OBSERVED` live in-session |
| F4 | Work settled, qualification still unproven | Actual completion-hold state | The decision is a **HOLD** on `completionPolicy.completionGate` — a distinct authority from F3's tool denial | `EXECUTED` + `SOURCE_ESTABLISHED` |
| F5 | Host-owned qualification invocation in F4 | Real admission outcome | **NOT GATED** — the host path runs; its decision never carries the admission prefix | `EXECUTED` |
| F6 | Applicable result already recorded before settlement | Can completion consume it without further execution | Completion decision is reached **without any admitted tool execution**; the stricter "recorded applicable qualification consumed" case is **NOT** witnessed | `EXECUTED` (narrower than asked) |
| F7 | Fully terminal task requests arbitrary mutation | Refusal conserved | The seam **passes through** — `{admit:true, reason:"no_binding"}`. Terminal refusal is **not owned here** | `EXECUTED` + `SOURCE_ESTABLISHED` |
| F8 | Required finalization operation fails | Truthful non-success outcome | **NOT_EXECUTED** — no bounded finalization operation exists at this seam to fail | `it.todo` (declared, not asserted) |

The probe's own output: `Tests 5 passed | 1 todo (6)`. The `1 todo` is F8 and is
reported as a **gap**, not as coverage.

---

## 7. What is established, and what is not

### Established

1. **The admission boundary is model-tool-request-only.** `beforeTool` is
   populated exclusively by `composeTaskWorkLedgerBeforeTool`, which is what
   `AgentRuntime.executeToolCalls` invokes.
2. **The host-owned completion and qualification path does not traverse it.**
   Established by reading the path and confirmed by execution (F5).
3. **Admission is ownership-conditional, not tool-conditional** (F1). A repair
   that blanket-exempts finalization commands is therefore mis-aimed.
4. **The recorded failure mechanism is F3**: settling the last obligation
   disposes the quantum, eligibility becomes `all_obligations_settled`, and the
   only remaining lawful disposition offered is `submit_and_exit`. The denial
   text is correct; the gap is that finalization is not **represented as work**.
5. **F4 is a different authority from F3** — a completion *hold*, not a tool
   denial. Treating them as one missing "finalization phase" is the conceptual
   error the review warned about.
6. **This seam does not own terminal refusal** (F7): with no live binding it
   admits everything.

### Not established (and not assumed)

- **Whether an existing bounded host-owned finalization operation already
  exists.** This is the single decisive open question for the successor.
- The empirical disposal lifecycle of a binding at terminal (read as
  `registry.get`, not executed).
- Any live end-to-end reproduction of the original operator-facing incident.
- F8 (no finalization operation exists to fail) and the strict form of F6
  (consumption of an *applicable recorded qualification result*).

### Explicitly NOT claimed

- That a new lifecycle phase, finalization state machine or scheduler phase is
  required. **Nothing inspected supports it; §5 argues against it.**
- That host-owned qualification requires supplementary authority.
- That the work-plane admission denial is itself a defect.

---

## 8. Successor direction (seam-anchored, not diagram-anchored)

| Candidate repair | Status after FCA-01 |
| --- | --- |
| New finalization lifecycle phase / state machine | **NOT SUPPORTED.** F3 and F4 are different authorities on different paths; host qualification is already ungated. |
| Blanket post-settlement exemption for finalization commands | **FORECLOSED.** F1 shows admission is ownership-conditional, and F7 shows the seam is *already* permissive outside a live binding — an exemption adds nothing where it is needed and weakens containment where it is not. |
| New authority for host-owned qualification | **FORECLOSED.** F5 disproves the conflict. |
| Represent the remaining mandated finalization as **work the ledger can allocate**, or let an existing bounded host-owned operation carry it | **CONSISTENT with every observation.** |

`FINALIZATION_REPAIR_NECESSITY` therefore remains `RECON_REQUIRED`, but it is now
**narrowed from a family of questions to exactly one**:

> **Does an existing bounded host-owned finalization operation already exist?**
>
> - **If yes** — the repair is a wiring/contract change that lets the completion
>   contract require it. No new authority, no new phase.
> - **If no** — the candidate is to stop disposing the execution quantum before
>   the deliverable is actually final (i.e. make finalization representable as
>   work), which is a ledger-contract question, not a scheduler question.

Either branch must be decided by evidence, not by preference. Neither is
authorized by this ACT.

---

## 9. Evidence inventory

| Artifact | Establishes |
| --- | --- |
| `docs/acts/ACT-CLINEMM-FINALIZATION-COMPLETION-AUTHORITY-01/evidence/01-causal-seam.md` | The named seam, the structural discrimination, and all `SOURCE_ESTABLISHED` findings. |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.finalization-completion-authority01.fca01.test.ts` | The `EXECUTED` discriminators F1, F2, F3, F4/F5/F6, F7; F8 declared as `it.todo`. |
| Probe run | `cd apps/vscode && ~/.bun/bin/bun x vitest run src/sdk/__tests__/task-work-ledger.finalization-completion-authority01.fca01.test.ts` → `Tests 5 passed \| 1 todo (6)`. |
| This session | The live `twl_work_plane_admission_denied` at task entry, i.e. F3 observed outside the test harness. |

---

## 10. Limitations (honest classification)

- **`EXECUTED` here means** the real production functions ran against a real
  attached ledger in-process. It does **not** mean a live operator-facing
  end-to-end reproduction, and no runtime coverage measurement is claimed.
- **F8 is uncovered by design of this ACT**, not by oversight: the trajectory
  requires a bounded finalization operation, which is precisely what is missing.
  Declaring it `it.todo` keeps the gap visible in the gate output.
- **F6 is witnessed in its weaker form.** Consuming an *applicable recorded
  qualification result* was not provisioned; only "the completion decision is
  reached with no admitted tool execution" was established.
- **No production source changed.** Any repair direction in §8 is a
  recommendation for a successor ACT, not an authorization to implement.
- CSQ-02 remains **not authorized**. No EQI correction is commissioned.

---

## 11. Disposition

```
FCA01=RECON_COMPLETE
PRODUCTION_DELTA=DOCUMENTATION_AND_TEST_ONLY
HOST_QUALIFICATION_ADMISSION_CONFLICT=DISPROVEN_FOR_PRODUCTION_HOST_PATH
FINALIZATION_REPAIR_NECESSITY=RECON_REQUIRED (one open question)
NEW_FINALIZATION_AUTHORITY=NOT_SUPPORTED
NEXT=determine whether an existing bounded host-owned finalization operation exists
```


