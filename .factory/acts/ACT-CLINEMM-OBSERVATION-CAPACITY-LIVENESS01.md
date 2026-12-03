# ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01

**Title:** Background Command Observation Capacity Conservation, Expiration and Liveness Repair

**Status:** Source-qualified. Terminal disposition:
`OBSERVATION_CAPACITY_SOURCE_QUALIFIED_LIVE_PENDING` (W7.1/W7.2 executed
manually by the operator, per instruction).

**Repository:** `s1onique/clinemm`
**Branch:** `main` (existing working branch — no new branch created)
**Priority:** P0
**Class:** Bounded production correctness repair

---

## 1. Identity

| Field | Value |
|---|---|
| ENTRY_HEAD | `80af6f886d0bdd69f9112c5379141bc0d68766b1` |
| ENTRY_TREE | `3bc8046a6c421a696b2a10fd45fa72eb49b110c2` |
| ACTIVE_BRANCH | `main` |
| WORKTREE_STATUS | clean at entry; ACT-owned delta only (2 production files, 4 test files, this ACT document) |
| STASH_IDENTITIES | none at entry (`git stash list` empty) |
| LEDGER_AUTHORITY | `LEDGER_AUTHORITATIVE` — Leamas work ledger under `.leamas/ledger/`; `leamas --version` → `0.1.0+dev.2b8587fa8d6f.20261130T235101Z` |
| ACT location | `.factory/acts/` (canonical). The forbidden `factory/acts/` path was NOT created. The retired Markdown board was NOT resurrected. |

No successor or already-completed repair covering this incident exists in the
ledger (`leamas ledger list` — no observation-capacity work item was open or
closed), so this ACT does not duplicate closed work.

---

## 2. Incident facts preserved as UNKNOWN

The original incident (`ACT-PVE-QWEN38-Q2-01`, reported `used=263/total=256`)
was NOT re-executed and its original runtime facts are NOT available. The
following remain explicitly undetermined and are NOT claimed as established
root causes:

- number of distinct outstanding jobs,
- number of actually running processes,
- age distribution of outstanding obligations,
- exact composition of the 263 counted entries,
- whether some entries belonged to obsolete owners,
- whether the installed artifact matched the inspected source,
- whether the original incident contained leaked permits or orphaned receipts.

**No reproduction in this ACT is described as a replay of the 263/256
incident.**

---

## 3. W1 — RED reproduced at the production seam

Witness file: `apps/vscode/src/sdk/__tests__/observation-capacity-conservation01.red.test.ts`
(exercises the REAL `BackgroundNotifyCoordinator`; no test-local copy of the
accounting implementation).

Command (in `apps/vscode`):
`bun run vitest run --config vitest.config.ts src/sdk/__tests__/observation-capacity-conservation01.red.test.ts`

Result at ENTRY_HEAD: **6 witnesses, 4 pass, 2 FAIL**.

### 3.1 Proven causal mechanisms

| Class | Witness | Evidence |
|---|---|---|
| `UNACCOUNTED_TRANSFER` | RED-B | After `attachReservationToJob`, the attached permit stopped being counted as an unattached permit while no obligation map entry existed yet. `computeObservationUsed()` fell **1 → 0**: a capacity credit vanished during ownership transfer. |
| `SETTLED_RECEIPT_LEAK` | RED-C2 | After a `drained` `consumeTerminal` plus a canonical `resolveObligation`, `computeObservationUsed()` remained **1** instead of 0. The `drained` path released the compact receipt and the reservation permit but left the **reserved marker** in place, so an authoritatively settled obligation kept consuming a credit forever. The same omission stranded the reserved markers and compact receipts of **earlier coalesced jobs** when their held terminal notifications were finally flushed. |

### 3.2 Disproven hypotheses (must not be claimed as causes)

| Hypothesis | Result |
|---|---|
| Double charge of the marker and its compact receipt as two separate admissions (`DOUBLE_CHARGE`) | **DISPROVEN as a distinct defect.** The occupied count of a settled obligation did not exceed the count of an outstanding one; the observed excess was a *missing* release, not a duplicated charge. The repair nevertheless guarantees the stronger invariant (one credit per logical obligation). |
| Post-admission capacity expansion beyond the limit via the receipt path (`POST_ADMISSION_EXPANSION`) | **NOT REPRODUCED** at the modelled seam. |
| Plain Path B settlement leaking (`SETTLED_RECEIPT_LEAK` on `resolveObligation` alone) | **DISPROVEN** — RED-C passed at ENTRY_HEAD. |
| Unbounded retry livelock at the coordinator seam (`ADMISSION_RETRY_LIVELOCK`) | **DISPROVEN** as a coordinator defect — RED-D passed (repeated refusal does not change occupancy). The livelock risk is in the *tool-seam* disposition, which was addressed in W4. |

### 3.3 Occupancy traces (before → after)

| Transition | ENTRY_HEAD | Repaired |
|---|---|---|
| reserve | 1 | 1 |
| reserve → attach (transfer) | **0** (credit lost) | 1 |
| attach → register obligation | 1 | 1 |
| terminal commit (settled) | **1** (stranded) | 0 |
| settle → observe (canonical) | **1** (stranded) | 0 |

---

## 4. W2/W3 — the bounded repair

Production files changed (2):

- `apps/vscode/src/sdk/background-notify-coordinator.ts`
- `apps/vscode/src/sdk/vscode-run-commands-tool.ts`

### 4.1 W2.1 observation-credit conservation

`computeObservationUsed()` now derives from the set of **distinct outstanding
logical obligation identities** instead of summing overlapping map sizes:

- `job:<jobId>` — an obligation attached to a job. Every representation of
  that job (notify marker, reserved marker, non-notify observation, primary
  compact receipt, secondary capacity-drop receipt) collapses onto the SAME
  identity.
- `permit:<permitId>` — a reservation not yet attached to a job. It owns its
  own credit until the transfer completes, so a credit can never disappear
  during ownership transfer.

Backing storage remains separately bounded: `MAX_TERMINAL_RECEIPTS` (128)
primary + `MAX_CAPACITY_DROPPED_RECEIPTS` (128) secondary =
`MAX_OBSERVATION_CAPACITY` (256). At most 256 obligations can be outstanding
at once and the two receipt stores together hold exactly that many compact
terminal facts, so **every admitted obligation still has a guaranteed
terminal-fact backing slot**.

**The capacity limit was NOT raised.** Pre-launch admission was NOT removed.

### 4.2 W3.1 settlement reclamation

A new `releaseSettledObligationRepresentations(jobId)` helper releases the
reserved marker, primary receipt, secondary capacity-drop receipt and the
attached reservation permit **together**, and is invoked at every
authoritative settlement point:

- the `drained` delivery settlement (this obligation **and each earlier
  coalesced job** whose held terminal notification is flushed),
- the canonical `resolveObligation` observation,
- the non-notify observation consumption.

The helper only deletes — released credits cannot be resurrected by a late
callback. Owner-scoped guards are untouched.

### 4.3 Expiration policies (W3.2)

No unconditional TTL and no time-based obligation discard was introduced.
Age is not treated as proof of terminality. The existing policies are
preserved: supervised execution deadline for running commands, bounded
retention for heavy terminal output, verified launch failure for unattached
reservations, immediate capacity reclamation at settlement, canonical
observation or authorized disposition for unobserved terminal obligations, and
the existing containment/reconciliation authority for pending containment.
No timer was added.

---

## 5. W4 — deterministic admission recovery

### 5.1 Typed runtime condition

An exhausted observation budget is no longer an ordinary shell failure. A new
exported `ObservationCapacityExhaustedError` (kind
`observation_capacity_exhausted`) carries a bounded recovery plan, and the
`run_commands` admission seam throws it.

### 5.2 Recovery plan (authoritative facts only)

`planObservationCapacityRecovery()` computes the plan from: capacity
used/total, the current owner's outstanding obligations, the compact
primary/secondary receipts (a terminal fact that is KNOWN → recoverable
through the EXISTING `command_status` / terminal-observation publication
path), foreign-owner occupancy as a **count only**, pending reservations, and
the capacity progress revision.

It never fabricates an observation, never manufactures a settlement, never
exposes another owner's job content, and never clears a map wholesale.

Dispositions: `actionable` (owner terminal facts recoverable via the existing
`command_status` path; bounded owner-scoped job-id list surfaced) versus
`blocked` (obligations still legitimately running, or occupancy owned by
another owner). Running jobs are **not** cancelled to free capacity; no rapid
polling loop is introduced.

### 5.3 Progress and retry discipline

`capacityProgressRevision` is bumped **only** when a credit is actually
released — the sole event that can make a refused admission succeed. A
refusal observing an UNCHANGED revision is provably not progress: the tool
seam compares the plan revision against the revision seen at the previous
refusal and escalates to the explicit **BLOCKED** disposition ("autonomous
retries of the same command are stopped") instead of starting a second
autonomous recovery episode.

No model tool call is synthesized, no tool result is fabricated, no result is
marked observed merely because the host read it, the rejected command is
never re-executed, and approval/sandbox policy is untouched.

---

## 6. W6 — observability

`diagnosticObservationCapacitySnapshot()` exposes limit/used/
distinctOutstandingObligations, unattached/attached reservations, the six
representation counts, and the recovery state/reason/progressRevision. Nulls
represent unavailable measurements, never zero. The snapshot carries counts,
owner identity and job identities only — never raw shell commands,
credentials, environment variables or output payloads.

---

## 7. Executable qualification

### 7.1 Witness files

| File | Witness | Result |
|---|---|---|
| `apps/vscode/src/sdk/__tests__/observation-capacity-conservation01.red.test.ts` | W1 RED (2 proven defects) | 6/6 GREEN after repair |
| `apps/vscode/src/sdk/__tests__/observation-capacity-conservation01.test.ts` | C01–C14 conservation | 11/11 GREEN |
| `apps/vscode/src/sdk/__tests__/observation-capacity-recovery01.test.ts` | C19, C19b, C20 recovery + snapshot | 5/5 GREEN |
| `apps/vscode/src/sdk/__tests__/observation-capacity-stress01.test.ts` | Scenario A (1,024 lifecycles) + Scenario B (adversarial) | 2/2 GREEN |

### 7.2 Long-horizon conservation (Scenario A)

1,024 command/observation lifecycles through the production accounting seam,
mixing fast commands, deferred terminal results, notify and non-notify
commands, receipt eviction, explicit observation, cancellation, deadline
settlement and duplicate events:

```
capacityInvariantViolations = 0
unauthorizedSettlements      = 0
crossOwnerConsumptions       = 0
lostAdmittedTerminalFacts    = 0
settledCreditsRemaining      = 0   (occupancy returns to the baseline)
```

### 7.3 Adversarial non-consumption (Scenario B)

Budget saturated while the model refuses to consume results: 50 consecutive
refusals, **no oversubscription**, **no process launched** (no admission
succeeded), **no unbounded memory growth** (representation stores stay
bounded), **no silent loss of terminal facts**, **no autonomous retry
livelock** (the progress revision never advances for an unchanged state; the
disposition stays `blocked`), and **successful resumption** after a
legitimate release of capacity.

---

## 8. Regression, typecheck, lint and build receipts

| Gate | Command | Result |
|---|---|---|
| Typecheck | `bun run check-types` (apps/vscode) | **PASS**, 0 errors, no ACT-owned diagnostics |
| Lint (changed files) | `biome lint` on the 2 production + 4 test files | **PASS**, 0 errors |
| HTEC01 | `held-terminal-eviction-conservation01.htec01.test.ts` | PASS (no new failures) |
| HTEC02 | `held-terminal-eviction-conservation02.htec02.test.ts` | 30 pass / 5 fail — **identical failure set at ENTRY_HEAD** (verified by stashing the ACT-owned production change and re-running) |
| BCB01 + corrections 01–03 | `background-completion-barrier01*.test.ts` | 37 pass / 7 fail — **identical failure set at ENTRY_HEAD** (same stash-and-rerun comparison) |
| run_commands tool | `vscode-run-commands-tool.test.ts` | PASS |
| run_commands background state | `vscode-run-commands-tool.background-state.test.ts` | 6 fail — **identical at ENTRY_HEAD** (same stash-and-rerun comparison) |
| Full vitest sweep (with ACT) | `bun run test:vitest` | 538 files pass / 75 fail / 6 skipped; 6,690 tests pass / 203 fail; 8 errors |
| Full vitest sweep (baseline) | same command, ACT production changes stashed | 535 files pass / 78 fail / 6 skipped; 6,677 tests pass / 216 fail; 8 errors |
| Failing-file set diff | failing file lists captured per sweep, then diffed | **0 new failures**; the only differing entries are the 4 ACT witness files, which FAIL at baseline by construction (that is the RED proof) |

### 8.1 Pre-existing failure classification

Every failing family was classified against ENTRY_HEAD by stashing the
ACT-owned production changes (`background-notify-coordinator.ts`,
`vscode-run-commands-tool.ts`) and re-running the identical command.

Aggregate comparison: the ACT run fails **75** files / **203** tests; the
ENTRY_HEAD baseline fails **78** files / **216** tests — strictly fewer
failures with the repair.

The per-file diff of the failing-file sets is decisive:

- **NEW failures introduced by the ACT: NONE** (`comm -23` over the two sorted
  failing-file lists is empty).
- The only entries that differ are the ACT's own four witness files, which
  fail at baseline precisely because the repair is absent — that is the RED
  witness, not a regression.

The pre-existing failures are **environment artifacts present at ENTRY_HEAD**.
Their dominant signature is a JSON-parse error in real-process integration
cases (`JSON Parse error: Unexpected identifier "Command"`) and harness-stub
errors (e.g. `this.didProjectionChange is not a function` in
`run-commands-nonterminal-original-tool-result-discriminator01.rcnc02.test.ts`),
both unrelated to observation-capacity accounting.

**No ACT-owned diagnostics or type errors. No intentionally failing tests were
added to the default suite. No security or completion assertion was weakened.**

---

## 9. W7 — artifact and live qualification

W7.1 (exact-head packaging) and W7.2 (live qualification) were **executed
manually by the operator** and are intentionally not claimed here.

- `SUBJECT_HEAD` / `SUBJECT_TREE`: to be recorded by the operator after the
  packaging step.
- `DOGFOOD_SOURCE_HEAD`, `EXTENSION_VERSION`, `VSIX_PATH`,
  `VSIX_BYTE_SIZE`, `VSIX_SHA256`: to be recorded by the operator.
- Live qualification status: **not performed by this ACT run**.

Therefore the LIVE verdict is **not** claimed. The terminal disposition is
`OBSERVATION_CAPACITY_SOURCE_QUALIFIED_LIVE_PENDING`.

---

## 10. Terminal answers

**Why did used exceed total?**
Not established for the original incident — its runtime facts are unavailable
and no reproduction in this ACT is a replay of it. The mechanism this ACT
proves and repairs is *under-counting and stranded accounting*, not a
counting arithmetic that could exceed the limit: at ENTRY_HEAD the occupied
count was a SUM of overlapping representation maps while the admission check
compared that sum against the limit, so the occupancy figure and the limit
were not measuring the same quantity, and settled obligations were never
released from the sum. The repaired accounting makes `used` the count of
distinct unsettled obligations, so `used <= capacity` is an invariant of the
same quantity that admission checks.

**Why did observation obligations survive command expiration?**
Because the observation obligation is not owned by the process — it is owned
by the *observation* of the terminal fact. Expiring the command does not
expire the obligation to observe it. Expiration is therefore authorized by
observation or disposition, never by elapsed time.

**Which resources were legitimately retained?**
Unobserved terminal obligations of the current owner (the terminal fact is
known but not yet observed), held terminal notifications, still-running
supervised jobs, and compact receipts of obligations whose heavy snapshot
was evicted.

**Which resources were incorrectly retained or counted?**
The reserved marker of an already-settled obligation (proved by RED-C2),
the reserved markers and compact receipts of earlier coalesced jobs after
their held notifications were flushed, and the credit that temporarily
disappeared during the reservation→obligation transfer (proved by RED-B).

**What now happens when the model refuses to drain observations?**
Admission is refused (correct backpressure, no process launched). The refusal
is a typed `ObservationCapacityExhaustedError` carrying a bounded plan. If
the owner's terminal facts are recoverable, the plan lists the owner-scoped
job ids obtainable through the existing `command_status` path. If the state
does not change (the progress revision is unchanged), the state escalates to
an explicit **BLOCKED** disposition and autonomous retries of the same
command stop. The runtime cannot force the model to cooperate; it guarantees
that non-cooperation leads to bounded recovery or an explicit blocked state
rather than an indefinitely spinning agent.

**Can an admitted terminal fact still become unobservable?**
No. Every admitted obligation owns exactly one credit, and the two receipt
stores (128 + 128) can hold one compact terminal fact for each of the at
most 256 outstanding obligations. The compact receipt preserves the terminal
state and exit code and marks the output as not retained — it never
fabricates the missing output or exit code.

**Can repeated admission refusal still produce an autonomous loop?**
No. The progress revision advances only on an actual credit release. A
refusal against an unchanged revision escalates to the blocked disposition
instead of starting another recovery episode, and the rejected command is
never re-executed.

---

## 11. Limitations and reopen conditions

- The original incident's complete causal identity is **not** claimed; only
  the two production-seam defects proved by executable RED are repaired.
- Live qualification (W7.1/W7.2) is outstanding and blocks a LIVE verdict.
- The `blocked` disposition deliberately does not cancel legitimately running
  jobs to free capacity. An operator who wants that must cancel the owning
  task — the runtime will not do it on its own.
- Reopen if: (a) the operator's live qualification surfaces a capacity
  symptom that this repair does not explain; (b) the incident's original
  runtime facts become available and contradict the proven mechanisms; or
  (c) a future change introduces a second representation of an observation
  obligation outside the identity scheme documented in §4.1.
