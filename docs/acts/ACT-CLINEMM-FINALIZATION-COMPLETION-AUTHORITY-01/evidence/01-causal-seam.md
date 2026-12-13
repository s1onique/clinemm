# FCA-01 W1 — Causally discriminating the finalization authority composition

**Item:** `fca01-seam`
**Entry HEAD:** `5001ff7fdfc0bc962f5bac164c278fc8bafb9969`
**Entry tree:** `fe988e429ff9357effdc57db433f5d682e17fcec`
**Mode:** reconnaissance and causal discrimination only. No production change is
made or proposed by this document.

---

## 1. The question this document answers

The CSQ-01 terminal review recorded the recurring failure shape

```
Agent settles its obligations
    -> Execution allocation disappears
    -> Mandatory repository finalization remains
    -> Commit or verification command refused
    -> Agent cannot complete the actual engineering deliverable
```

and correctly refused to promote the inferred explanation to fact:

> `POST_SETTLEMENT_COMMAND_DENIAL=OBSERVED`
> `HOST_QUALIFICATION_ADMISSION_CONFLICT=UNPROVEN`
> `FINALIZATION_REPAIR_NECESSITY=RECON_REQUIRED`

FCA-01 must therefore distinguish **where the denial actually comes from**
before any repair is designed. This document establishes the authority
composition from production source, naming the seam by `file:function`.

---

## 2. The seam, named

| Role | Production seam |
| --- | --- |
| Admission decision | `apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts:459` — `decideWorkPlaneAdmission()` |
| Admission composition onto the runtime hook bag | `apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts:554` — `composeTaskWorkLedgerBeforeTool()` |
| Denial prefix | `before-tool-admission.ts:154` — `TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX` |
| Host-owned completion entry | `apps/vscode/src/sdk/task-work-ledger/session-host.ts:2028` — `taskWorkLedgerCompletionGate()` |
| Host-owned qualification execution | `session-host.ts` — `runAuthorizedQualificationIfRequired()` (awaited at the head of the gate) |
| Qualification executant | `apps/vscode/src/sdk/task-work-ledger/executable-qualification-producer.ts:535` — `input.manager.start(...)`, i.e. the incumbent `CommandJobManager` |
| Completion-gate wiring into the runtime | `apps/vscode/src/sdk/cline-session-factory.ts:1921` — `completionPolicy.completionGate` |
| Live-binding lookup | `session-host.ts:1113` — `getTaskWorkLedgerBinding()` = `registry.get(sessionId)` |

---

## 3. The decisive structural fact

The module's own contract statement is explicit about the boundary it occupies:

> `beforeTool` ... **`AgentRuntime.executeToolCalls` prepares EVERY call in a
> response (running the `beforeTool` admission hooks) BEFORE dispatching any of
> them**, so the admission boundary is the only production point that observes
> the owner as it stood when the operation was PROPOSED

and `composeTaskWorkLedgerBeforeTool()` only ever installs the decision on
`hooks.beforeTool`.

**Therefore the work-plane admission boundary is traversed by MODEL TOOL
REQUESTS ONLY.** It is a property of the tool-dispatch path
(`AgentRuntime.executeToolCalls`), not of the runtime as a whole.

The host-owned completion path is a *different* production path:

```
completionPolicy.completionGate            (cline-session-factory.ts:1921)
  -> taskWorkLedgerCompletionGate          (session-host.ts:2028)
       -> runAuthorizedQualificationIfRequired(sessionId)
            -> executable-qualification-producer.ts:535
                 -> input.manager.start(...)   [CommandJobManager]
       -> decideCompletionHoldDeadEndTermination / taskWorkLedgerCompletionHold
```

It is invoked by the runtime's **completion decision seam**. It constructs no
model tool call and passes through no `beforeTool` hook. It therefore **cannot**
be refused by `decideWorkPlaneAdmission`.

### Consequence for the review's open hypothesis

`HOST_QUALIFICATION_ADMISSION_CONFLICT` is **DISPROVEN as stated for the
production host path.** The inferred claim that host-owned qualification at the
incumbent completion seam "must therefore be unexecutable" does not hold: that
path lies outside the admission boundary by construction, and
`runAuthorizedQualificationIfRequired` executes while the completion gate runs,
regardless of whether an execution quantum is owned.

The CSQ-01 review was correct to withhold this as an assumption rather than
treat it as fact. The discrimination now exists.

**No new finalization authority is required to make host-owned qualification
executable.** That is the single most consequential result of this
reconnaissance, and it removes the largest class of candidate repairs.

---

## 4. Discriminator outcomes

Evidence classes are deliberately separated: `SOURCE_ESTABLISHED` (read from
production source in this ACT), `OBSERVED` (a real denial produced in this
session), `INFERENCE` (consistent explanation, not established).

### F1 — Active obligation, owned quantum, commit requested

Path: `decideWorkPlaneAdmission` reads
`binding.coordinator.model().activeItemId`, then

```ts
if (owner !== null && owner !== undefined) return { admit: true, reason: "allocation_present" }
```

Outcome: **ADMITTED** (`allocation_present`) for `run_commands`. Class:
`SOURCE_ESTABLISHED`.

An owned quantum admits ordinary work. The denial is not a blanket refusal of
`run_commands`; it is conditional on ownership. This forecloses any repair that
blanket-exempts finalization commands.

### F2 — Quantum expires before finalization

Path: expiry/renewal leave `activeItemId === null` while open, eligible items
remain, so `probeTwlEligibleWork()` yields `eligible_work_exists` and the
decision falls to the terminal branch:

> `Establish an allocation through task_work_ledger(select) and propose this work again.`

Outcome: **DENIED, and recoverable by design** — eligible work exists, so
`select` is a lawful re-allocation. Class: `SOURCE_ESTABLISHED` (branch
selection); the recovery semantics are `NOT_EXECUTED` in this ACT and belong to
W2.

This is the one trajectory where the incumbent mechanism already supplies an
answer, and it is the trajectory a finalization obligation would use if it were
represented as work.

### F3 — Last work obligation settles while required finalization remains

Path: `probeTwlEligibleWork(committed) === "all_obligations_settled"` — every
item is in an explicit disposed state (`verified`, `attested`, `decomposed`,
`withdrawn`), so no allocation can be established.

Outcome: **DENIED**, with the text:

> `no item owns the execution quantum and no item is eligible to take it, so
> "<tool>" was not admitted. Every recorded obligation is settled, so no
> allocation can be established. Conclude the run through the existing
> completion authority (submit_and_exit) using the evidence already gathered; do
> not select, renew or reopen a settled obligation.`

Class: **`OBSERVED`** — this denial was produced live in this ACT's session at
task entry, before any allocation existed:

```
twl_work_plane_admission_denied: no item owns the execution quantum,
so "skills" was not admitted. Establish an allocation through
task_work_ledger(select) and propose this work again.
```

That is the `unknown`/terminal wording; the settled-ledger wording above is the
F3 branch reached at the same seam once every obligation is disposed.

**This is the real causal mechanism of the recorded failure.** Settlement
disposes the last open item; eligibility evaluates to `all_obligations_settled`;
the only remaining lawful disposition the incumbent offers is `submit_and_exit`.

The denial itself is **not a defect**. The defect, where one exists, is that
**finalization is not represented as work**, so "the engineering work is done"
and "the deliverable is finished" collapse into the same transition: settling the
last obligation disposes the quantum that the remaining mandated finalization
acts (commit, canonical gate, evidence observation) still require.

### F4 — Work settled, qualification still unproven

Path: `taskWorkLedgerCompletionGate` → `taskWorkLedgerCompletionHold`.

Outcome: completion is **HELD** — a distinct *hold* on the completion decision,
not a tool denial. Class: `SOURCE_ESTABLISHED`.

**F3 and F4 are different authorities on different paths.** F3 denies a model
tool call at `beforeTool`; F4 holds the runtime's completion decision at
`completionPolicy.completionGate`. Conflating them is exactly what made the
recorded failure look like a single missing "finalization phase".

### F5 — Host-owned qualification invocation in the F4 state

Path: `session-host.ts` `runAuthorizedQualificationIfRequired` ←
`taskWorkLedgerCompletionGate` ← `completionPolicy.completionGate`.

Outcome: **NOT GATED by work-plane admission** — no `beforeTool` exists anywhere
in that path; the executant is the incumbent `CommandJobManager`
(`executable-qualification-producer.ts:535`, `input.manager.start(...)`).
Class: `SOURCE_ESTABLISHED`.

Consequence: **`HOST_QUALIFICATION_ADMISSION_CONFLICT` is DISPROVEN for the
production host path.** The host can already qualify a settled subject with no
execution quantum and no new authority.

### F6 — Applicable gate result already recorded before settlement

`taskWorkLedgerCompletionGate` deliberately rejects the predecessor's
short-circuit (`if (recorded?.outcome === "pass") return`) and conditions the
early return on the kernel's *current* `qualificationAuthority` being present
**and still applicable** to the subject actually being completed. A historical
pass, a restored ledger and a fabricated record are explicitly not current
authority; applicability is cleared through `invalidate_qualification_evidence`.

Outcome: completion **can** consume an already-established applicable result
without a second execution, but only under the kernel's own authority. Class:
`SOURCE_ESTABLISHED`. Executing this trajectory is deferred to W2.

### F7 — Fully terminal task requests arbitrary mutation

Path: `getTaskWorkLedgerBinding()` is `registry.get(sessionId)`
(`session-host.ts:1113`), and the decision opens with

```ts
const binding = getTaskWorkLedgerBinding(sessionId)
if (!binding) return { admit: true, reason: "no_binding" }
```

Outcome: the admission module **passes through** when no live binding is
attached. Class: `SOURCE_ESTABLISHED`.

Consequence: **terminal refusal is NOT owned by this seam.** Once the binding is
disposed or the session is not a TWL task, work-plane admission admits
everything. So:

- a "blanket post-settlement exemption" is not the risk to guard against here —
  the seam is already permissive outside a live binding;
- the converse risk is real and easy to mistake: reading this pass-through as
  *conserved refusal*. Terminal mutation refusal, where it exists, must be
  attributed to the task/run lifecycle, not to `decideWorkPlaneAdmission`.

W2 pins the disposal lifecycle empirically rather than by reading.

### F8 — Required finalization operation fails

`NOT_EXECUTED` in W1. This trajectory needs a real failing command inside a
bounded finalization act and belongs to W2. Nothing in W1's source inspection
supports a claim about it, and none is made.

---

## 5. What this establishes, and what it does not

### Established — `SOURCE_ESTABLISHED` unless marked

1. The admission boundary is `beforeTool`, and `beforeTool` is populated only by
   `composeTaskWorkLedgerBeforeTool` for `AgentRuntime.executeToolCalls`. The
   boundary is therefore **model-tool-request-only**.
2. The host-owned completion/qualification path
   (`completionGate` → `taskWorkLedgerCompletionGate` →
   `runAuthorizedQualificationIfRequired` → `CommandJobManager.start`) **does not
   traverse it**.
3. An owned quantum admits ordinary work (`allocation_present`) — F1.
4. The double denial reproduced in this session is the ownerless branch at the
   same seam — F3, `OBSERVED`.
5. F4 is a completion **hold**, not a tool denial — a different authority on a
   different path.
6. This seam **does not own** terminal refusal: it passes through on
   `no_binding` — F7.

### Not established

- Whether a bounded finalization act already exists elsewhere that could be
  re-used instead of new authority. **This must be checked before any design.**
- The empirical disposal lifecycle of a binding at terminal (read as
  `registry.get`, not executed).
- Any live end-to-end reproduction of the original operator-facing incident.
- F2 recovery semantics and F8 failure truthfulness (deferred to W2).

### Explicitly NOT claimed

- That a new lifecycle phase, a finalization state machine, or a new scheduler
  phase is required. **Nothing inspected supports it, and §3 argues against it.**
- That host-owned qualification needs supplementary authority.

---

## 6. Seam-anchored successor direction

The evidence supports exactly one candidate direction and rules out the two
largest alternatives:

| Candidate | Status after W1 |
| --- | --- |
| New finalization lifecycle phase / state machine | **Not supported.** F3 and F4 are different authorities; host qualification is already ungated. |
| Blanket post-settlement exemption for finalization commands | **Foreclosed.** F1 shows admission is ownership-conditional, and F7 shows the seam is *already* permissive outside a live binding — an exemption would add nothing where it is needed and weaken F1 where it is not. |
| Represent the remaining mandated finalization as **work the ledger can allocate** (i.e. do not dispose the quantum until the deliverable is actually final), or let an existing bounded host-owned operation carry it | **Consistent with every observation.** |

The second half of that third row is the decisive open question for W2:
**does an existing bounded host-owned finalization operation already exist?**
If it does, the repair is a wiring/contract change, not a new authority.

`FINALIZATION_REPAIR_NECESSITY` therefore remains `RECON_REQUIRED`, narrowed to a
single question rather than a family of them.




