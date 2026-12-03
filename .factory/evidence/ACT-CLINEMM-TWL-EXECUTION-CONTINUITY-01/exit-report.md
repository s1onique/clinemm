# ACT-CLINEMM-TWL-EXECUTION-CONTINUITY-01 — Exit Report

**Short ID:** `TWL-EC-01`
**Predecessor:** `MM-INC-01` (`ACT-CLINEMM-MINIMAX-ORIGINAL-INCIDENT-01`)
**Authorization:** `C1: GO`
**ENTRY_HEAD:** `a428f08263651296805407ba2b4cad22401f3758`
**Reasoning governor:** NOT_AUTHORIZED (unchanged — no governor was built)

## 1. Terminal disposition

# `EXECUTION_CONTINUITY_CONSERVED`

**The TWL execution-quantum re-entry does NOT cause repeated planning or
reasoning.** The quantum contract is correct, is preserved unchanged, and the
12 repeat selections are its *arithmetic*, not a defect. The expensive
reasoning episodes of the incident are **reconnaissance-and-decision**
episodes against an unfamiliar, architecturally constrained codebase — they
occur **independently of** TWL boundaries, and the ledger-control surface is
**cheaper per turn than the session average**.

No repair was authorized (W4's necessity precondition failed), and no
production source was changed.

### 1.1 The decisive numbers

| Measurement | Value |
|---|---|
| Cost of the 21 invocations **before** the re-selection at 43 | 60440 reasoning tokens |
| Cost of the 21 invocations **opened by** that re-selection | **2210** reasoning tokens |
| Cost of the re-selection turn itself (invocation 43) | **14** reasoning tokens — the cheapest turn in the session |
| Mean reasoning on a ledger-control turn | 522 (session mean 876) |
| Mean reasoning on a reconnaissance turn | 1697 (3.3× the session mean) |
| Re-derivation markers per turn, after-a-select vs control | 5.38 vs 6.34 (re-selection turns re-derive **less**) |
| File reads per ±2-turn window, around-a-select vs control | 9.19 vs 8.81 (indistinguishable) |

## 2. The findings, in order

1. **The "nine" is contract arithmetic, not model behaviour.** Every
   same-item re-selection is separated by exactly **8 charged rounds** and one
   selection: 8 (quantum limit `initialQuantumLimit = 8`) + 1 (the select
   itself) = **9**. The durable revision advances per round charge; the
   engineering token is re-based onto it at each engineering commit. The
   cadence is **required by the existing quantum contract** and is preserved.

2. **The expensive episodes are reconnaissance.** The six largest invocations
   (4856, 4785, 4175, 4019, 3802, 3671) are **all** reconnaissance turns on
   `Domain.elm`, `Codec.elm`, `session-host.ts` and `SdkController.ts`.
   Boundary 14→15 — the largest step change in the priority windows — carries
   **no control event at all**.

3. **TWL causality is refuted as the amplifier.** H1 REFUTED; H2 supported
   only as a seam fact and refuted as a cost driver; H4 SUPPORTED (primary);
   H6 SUPPORTED for a large share; H5 PARTIAL (the ledger's own instructions
   are request-local and never accumulate; the model's own prior reasoning is
   plausible but not established).

4. **One real, bounded defect exists and it is NOT the amplifier.** A scoped
   item with no `checkpoint`/`nextAction` renders `Next action: none recorded;
   inspect the item and establish the next concrete step.` at every round,
   including immediately after a re-selection — a fresh-planning sentence at a
   continuation point. The retention mechanism itself works (verified by
   direct execution of the production renderer, with and without a
   checkpoint), and the model simply never checkpointed the items that carried
   the work. This is a **model-behaviour** observation, not a host-side
   execution-continuity defect, and repairing it would require inventing a
   next step the model never recorded — the "new state owner" this ACT
   forbids.

## 3. W5 — Qualification

### 3.1 Tests and typecheck (all executed at this ACT's tree)

| Check | Command | Result |
|---|---|---|
| Typecheck (extension host) | `bunx tsc --noEmit` in `apps/vscode` | **PASS** (exit 0, no diagnostics) |
| TWL suites (the subject) | `vitest run src/sdk/__tests__/task-work-ledger*.test.ts` | **35 files passed, 353 tests passed** |
| Active-objective delivery, runtime scheduling authority, production lifecycle closure | `vitest run` (the three named files) | **3 files passed, 46 tests passed** |
| Activation authority, fresh-activation discriminator, producer-consumer handoff | `vitest run` | **3 files passed, 16 tests passed** |
| Whole `apps/vscode/src/sdk/__tests__/` tree | `vitest run` | 433 files: **319 passed, 110 failed, 4 skipped**; 4163 tests: **3699 passed, 423 failed, 41 skipped** |

**The 110 failing files are the ENTRY_HEAD baseline, not a regression of this
ACT.** Proof: the ACT changed **no tracked source file** — `git status
--porcelain=v1 --untracked-files=no` is **empty** at every point — so the
baseline was measured on the identical source tree. The failures were
independently confirmed to be **environment prerequisites**, not defects:
`@cline/shared` unbuilt (fixed by `bun run build:sdk`), the compiled Elm
kernel absent (`build-elm.sh` → `vendor/task-work-ledger.js`, sha256
`fe11f1c6a486e897cd49b9787d59bf4306df02c402238d9c0ae6c86f7f251e97`), and
generated protos absent (`bun run protos`). After those three prerequisites
were built, **every one of the task-work-ledger suites passes**.

One unrelated tracked file
(`.factory/evidence/act-seatbelt-yolo-approval-friction-recon01/inventory.summary.md`)
is **regenerated with a fresh timestamp** by a seatbelt test in the suite. It
was **reverted** each time; the working tree is clean apart from this ACT's own
untracked evidence directory.

### 3.2 Production change and artifact identity

**Production source delta: NONE.** No tracked file was added, modified or
deleted by this ACT; the only new files are under
`.factory/evidence/ACT-CLINEMM-TWL-EXECUTION-CONTINUITY-01/`. Exact-head
source identity is therefore `a428f08263651296805407ba2b4cad22401f3758`
(ENTRY_HEAD, unchanged), and no extension artifact was built or shipped.

### 3.3 Measurements (coverage and missing usage)

All measurements are **historical**, derived from the incident's retained
production artifacts; there is no new live measurement because no production
change was made.

| Metric (per accepted work item) | Value | Basis |
|---|---:|---|
| Accepted work items | **4** | 3 scoped children `verified` + `root` `attested` |
| Elapsed time per accepted item | **1009.9 s** | 4039.778 s ÷ 4 |
| Model invocations per accepted item | **52.25** | 209 ÷ 4 |
| Tool calls per accepted item | **61.25** | 245 ÷ 4 |
| Reasoning tokens per accepted item | **40739** (lower bound) | 162956 ÷ 4 |
| TWL control calls per accepted item | **6.75** | 27 ÷ 4 |
| Repeat selections per accepted item | **3.00** | 12 ÷ 4 |
| Actual executable acceptance | **4 of 4** | durable ledger final states |

Per-item detail (turn span, charged rounds, reasoning, elapsed):

| Item | Turns | Charged rounds | Reasoning | Elapsed |
|---|---|---:|---:|---:|
| `root` | 4–190 | 22 | 159368 | 3682.7 s |
| `twl-header-progress-projection` | 28–66 | 39 | 45170 | 965.0 s |
| `twl-header-progress-publication` | 70–139 | 67 | 49636 | 1074.8 s |
| `twl-header-progress-qualification` | 141–183 | 40 | 23871 | 604.6 s |

**Missing usage (recorded as UNAVAILABLE, never as zero):**

- **Serialized wire effort** and the **effective output ceiling** — the
  incident's provider-request captures were written in `summary` mode with no
  raw wire body. This is the same gap MM-INC-01 recorded, and it remains the
  one condition that keeps a wire-level low-effort claim unverified.
- **Reasoning tokens for 23 of 209 invocations** — provider omission
  (`thinking_tokens` absent). Every reasoning total above is therefore a
  **lower bound**.
- **Per-invocation first-event / actionable-output / terminal-event
  sub-timings** — never captured for this incident.
- **A post-repair comparison** — impossible: no production change was made, so
  no before/after measurement exists and none is claimed.

## 4. Conservation

| Property | Value |
|---|---|
| Production source delta | **NONE** |
| Quantum contract | **PRESERVED** (`initialQuantumLimit = 8`, not increased) |
| Selection requirement | **PRESERVED** (re-selection after expiry still mandatory) |
| TWL revision authority | **PRESERVED** (one engineering token) |
| Round charging | **PRESERVED** |
| Quantum exhaustion semantics | **PRESERVED** (unfinished work returned to the parent; never a verdict) |
| Verification and settlement requirements | **PRESERVED** |
| Dependency constraints | **PRESERVED** |
| Checkpoint and restore behaviour | **PRESERVED** |
| User cancellation and intervention | **PRESERVED** |
| Qwen PCK / provider message compatibility | **PRESERVED** (no provider-message change) |
| New state owner / synchronization effect / execution lifecycle | **NONE** |
| Outbound provider requests | **ZERO** |
| Private incident content retransmitted | **NONE** |
| MM-RG-01 / MM-RG-01A / MM-INC-01 evidence | **PRESERVED byte-for-byte** (12/12, 9/9, 6/6 manifest entries `OK`) |
| Predecessor ACT reopened | **NO** |
| New telemetry subsystem | **NONE** |
| Files created | 6 (this evidence set) |
| Tracked files changed | **0** |

## 5. The successor decision

**Do NOT build a reasoning governor, and do NOT reopen `MM-RG-02`.**

The ACT's own success test is explicit: *"If continuity correction removes
expensive reasoning episodes, retain native low effort and close the governor
proposal."* There was **no continuity correction to make** — the continuity
contract is conserved — and the expensive episodes were never continuity
episodes. The other branch — *"if material reasoning overhead persists at
**verified wire-level low effort**, reconsider MM-RG-02 as a bounded
experiment"* — **cannot be evaluated**: wire-level effort for the incident is
**UNAVAILABLE**, so the precondition is not met and `MM-RG-02` remains
**NOT_AUTHORIZED**.

The historical threshold simulation is used here **only to select candidate
experimental ceilings**, exactly as the ACT directs, and **never** as evidence
of achievable savings:

| Candidate ceiling | Tokens that would be clipped | Invocations affected |
|---:|---:|---:|
| 1024 | 73176 | 60 |
| 2048 | 30977 | 26 |

**What a successor should actually target** — the finding this ACT produced:
**knowledge retention across work items**, i.e. how an established decision
reaches the next work item. The concrete evidence is that **34 of 63 touched
files were re-read across invocations** and **54 of 301 tool inputs were
repeats**, while the *same* items' established decisions were retained only in
the transcript and were never checkpointed. The target is **not** the quantum,
**not** the selection cadence, and **not** a reasoning-token governor.

**The one cheap, high-value measurement still outstanding** (using existing
seams only, no new subsystem): capture the **serialized wire effort and the
effective output ceiling** at the next natural recurrence, so a wire-level
low-effort claim becomes decidable and the `MM-RG-02` precondition can be
evaluated on evidence rather than on arithmetic.

## 6. Evidence index

| File | Content |
|---|---|
| `recon.md` | W0 — authority, predecessor preservation, the corrected interpretations (245 tool calls, 11.02 %, 12 repeat selections, 4039.778 s, 3911.149 s, the two simulated clipping results), MM-RG-02 status |
| `w1-expensive-episodes.md` | W1 — the expensive episodes located, the four boundaries, the cost regimes, the repeated-work measurement |
| `w2-production-seam.md` | W2 — the six production seams, the measured cause of the "nine", the six re-entry events and their model-visible instructions, the conservation table |
| `w3-causal-discriminator.md` | W3 — the nine discrimination tests and the H1–H6 dispositions, the instrumentation decision |
| `w4-repair.md` | W4 — why no RED was written, why necessity fails, the verbatim production probe, what is preserved, the successor target |
| `exit-report.md` | W5/W6 — this terminal report and the successor decision |
