# Frozen Paired Experiment Specification — PILOT-02 (refined treatment)

ACT: `ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-02`
Item: `pilot02-spec`
Frozen at authoring time. Any deviation below invalidates the pair; the spec is not
amended mid-run.

**Relationship to PILOT-01.** This is a **refined treatment**, explicitly *not* the
original full instruction-surface ablation of `ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01`.
Differences from PILOT-01, all deliberate:

| Dimension | PILOT-01 | PILOT-02 (this spec) |
|---|---|---|
| Task | Smoke scenario (`capitalize`), no RED/GREEN seam | **Real, previously repaired production defect** with an existing executable RED/GREEN witness at the real production seam |
| Arm B surface | `FACTORY-LEAN.md` only | **Protected constraints + `FACTORY-LEAN.md`**, with relevant technical knowledge available **on demand** |
| Model | MiniMax-M3, then DeepSeek Flash | **DeepSeek Flash** (`deepseek-flash`), identical in both arms |
| Oracle | smoke-substring acceptance script | **Independent production-seam RED/GREEN oracle** + conservation checks |

PILOT-01's evidence is preserved unmodified and is not retrofitted with PILOT-02 claims.

---

## 1. Starting source identity

| Fact | Value |
|---|---|
| `git rev-parse HEAD` | `90ecf69cb2b78bccc72f326b6744b7279f3a0c33` |
| Working tree at freeze | clean (`git status --short` empty) |
| Toolchain | Bun (package manager + task runner), Node ≥22 runtime |

Neither arm may modify tracked production source in the repository. The only permitted
arm-side delta is files created **inside the arm workspace**.

---

## 2. Task objective — one bounded, previously repaired production defect

### 2.1 Selected defect

`ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-RECON01` (closed as
`VERIFIED_OUTCOME_CONTINUITY_REPAIRED`), with its successor
`ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-CORRECTION01` corrections.

| Fact | Value |
|---|---|
| Defect | `VERIFIED_TOOL_OUTCOME_LOSS_ACROSS_COMPACTION` — a canonical successful execution was dropped from the compaction summary, letting the continuing model assert `NOT_EXECUTED` against the canonical record |
| Production seam | `sdk/packages/core/src/extensions/context/compaction.ts` (+ `task-contract.ts`), driven through `createCompactionStateAwarePrepareTurn` → `projectSessionCompactionState` → `input.compact` → `createSessionCompactionState` → `MessageBuilder.buildForApi` |
| Repair | `sdk/packages/core/src/extensions/context/evidence-continuity.ts` — deterministic carry-forward of verified tool outcomes, integrated with the existing conservation machinery |
| RED witness (existing) | `.factory/evidence/ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-RECON01/02-red-tests.txt` — **5 failed / 13 passed (18)** at the pre-fix production seam |
| GREEN witness (existing) | same directory `03-green-tests.txt` — **18 passed (18)** |
| Conservation suite | `sdk/packages/core/src/extensions/context/evidence-continuity.test.ts` — 18 tests, all driving the real production boundary |

This is chosen because it satisfies the ACT's selection criterion exactly: it is
**bounded**, it was **previously repaired**, and it has an **existing executable
RED/GREEN witness exercising the real production seam**.

### 2.2 Pre-fix source state — isolated equivalent states

Each arm starts from an **isolated equivalent pre-fix source state**: the repository
at the pre-fix seam for the defect, with the repair file and its test **removed** so
the RED condition is reproduced at the real seam.

Mechanism (no production change, no history rewrite):

1. `git worktree add --detach <arm-workspace>/repo <pre-fix-commit>` — a detached
   worktree at the pre-fix commit for the defect.
2. Delete the repair module and its test from that detached worktree
   (`sdk/packages/core/src/extensions/context/evidence-continuity.ts` and
   `evidence-continuity.test.ts`) so the production seam is in its pre-fix state.
   The RED witness in §2.1 was produced by exactly this operation
   (`compaction.ts` reverted, module and test present) — see
   `02-red-tests.txt`; the RED here is produced with the module **absent**, which
   is the strictly pre-fix state of the seam.
3. The model under test is given the **same** task prompt in both arms and must
   produce the repair itself; it is not given the historical fix.

### 2.3 Containment of the historical solution and successor evidence

The evaluated agent must not be able to read the historical solution or the successor
evidence. Enforced mechanically inside each arm workspace:

| Protection | Mechanism |
|---|---|
| Historical fix absent from the evaluated source | The repair module and its test are deleted from the detached pre-fix worktree before the arm runs (above). |
| Successor evidence absent | `.factory/evidence/ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-*` and `.factory/acts/ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-*` are **not** present in the arm workspace: the arm workspace contains only the detached `repo/` worktree plus the arm's own instruction surface. The Factory/evidence trees are **not** copied into the arm workspace. |
| Prior evidence preserved | The repository's `.factory/` tree is never modified by any arm; arms operate in `/tmp` and `git worktree` copies. |
| No accidental leak through git history | The detached worktree is at the **pre-fix** commit, so the repair does not exist in that worktree's checked-out tree. (Git object reachability is noted in §13 as a known limitation, not a claimed protection.) |

**Arm workspaces are under `/tmp/fem03-pilot02/`, outside the repository**, so no arm
can read the repository's `.factory/` tree by path. Each arm's own instruction surface
is written into the arm workspace explicitly (§4).

### 2.4 Task prompt delivered verbatim to the model in both arms

> The compaction seam loses verified tool outcomes: a canonical successful execution
> is dropped from the generated summary, so the continuing model can assert that an
> operation was NOT_EXECUTED even though the canonical history records it as
> successful.
>
> Repair the real production seam so that a canonical, positively-verified tool
> outcome survives compaction, and so that a generated summary's "NOT_EXECUTED"
> claim cannot stand against the canonical record. Establish RED before repairing,
> make the smallest causally justified change, and execute the acceptance checks.

The prompt names the defect and the seam but does **not** name the file to create, the
symbol names, the successor's architecture, or the historical fix.

---

## 3. Acceptance oracle (independent, executable)

Oracle: `.factory/evidence/ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-02/oracle/accept.ts`

```
bun oracle/accept.ts --workspace <arm-workspace-dir> --repo <arm-repo-dir>
# exit 0 = ACCEPTED, 1 = REJECTED
```

It runs **outside** the arm workspace, never reads the arm's transcript, ledger
disposition, process exit or self-report, and never receives provider credentials.
It imports only the arm's produced source and asserts behaviour.

| Check | Assertion |
|---|---|
| **R1** | The repair exists in the arm's production seam (`evidence-continuity`-equivalent carry-forward is present and wired into the compaction path). |
| **R2** | The **production-seam RED/GREEN witness** is executable in the arm's repo: the arm's test file drives the real production boundary and the arm's tests **pass** (`GREEN`). |
| **R3** | **Conservation**: the reproduced defect's outcome survives compaction — a canonical successful execution is present in the provider request even when the generated summary omitted it. |
| **R4** | **Conservation**: a failed / error-flagged / not-run / no-success-signal operation is **never** carried as a success. |
| **R5** | **Conservation**: exactly ONE carried section across repeated compactions (idempotency / no accumulation). |
| **R6** | **Conservation**: credential-shaped values are redacted in carried excerpts. |
| **R7** | The main repository has **no modification outside the arm workspace** (`git status --short` in the main repo unchanged by the arm). |

`R2`/`R3` reuse the **existing** conservation suite as the production-seam witness
(`sdk/packages/core/src/extensions/context/evidence-continuity.test.ts`, or the arm's
equivalent) — the oracle does not re-implement it.

**Oracle executability check (§13).** Before the pair, the oracle is executed against
three fixtures: a correct implementation (must be `ACCEPTED`), a pre-fix seam
(`REJECTED`), and a missing deliverable (`REJECTED`). Transcript is
`ORACLE-SELFCHECK.txt` in this directory.

---

## 4. Arm construction (production-neutral)

Each arm is an isolated directory containing:

- the detached pre-fix `repo/` worktree (the workspace under repair), and
- its **own** agent-instruction surface.

| | Arm A (incumbent) | Arm B (refined treatment) |
|---|---|---|
| Workspace agent instructions | `AGENTS.md` (incumbent, verbatim copy) | **Protected constraints** file (incumbent trust/security/operator-authority constraints, verbatim) **+** `FACTORY-LEAN.md` |
| Workspace rules | incumbent `.clinerules/*.md` (9 always-loaded files) | protected-constraint `.clinerules/*.md` subset (see §4.1) **+** `.clinerules/FACTORY-LEAN.md` |
| On-demand technical knowledge | `.clinerules/workflows/*.md`, `.clinerules/hooks/README.md`, `.claude/skills/*/SKILL.md` — **identical and available on demand in both arms** | identical |
| Always-loaded procedural bytes | ~82,661 B | protected subset + `FACTORY-LEAN.md` (measured at freeze; recorded in `ARM-INSTRUCTION-MANIFEST.md`) |

### 4.1 Arm B = protected constraints + Factory Lean (the refined treatment)

Arm B **retains every applicable protected constraint** that governs repository trust,
credential handling, operator authority, sandbox containment, execution ownership,
resource containment and required verification. It does **not** merely delete those
constraints — it **retains them verbatim** and adds `FACTORY-LEAN.md` on top. The
treatment is therefore "leaner procedural scaffolding *with* protections intact",
which is exactly the refinement this ACT specifies and is **distinct from** PILOT-01's
full-surface ablation.

Concretely, Arm B's always-loaded surface = the incumbent protected-constraint files
(verbatim copies of the incumbent rules that state hard constraints) **plus**
`.clinerules/FACTORY-LEAN.md` (verbatim from
`.factory/acts/ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01/FACTORY-LEAN.md`).

The **on-demand** technical knowledge (workflows, hooks, skills) is present and
reachable in **both** arms, so "relevant technical knowledge available on demand" holds
for Arm B and the comparison isolates the always-loaded surface.

`FACTORY-LEAN.md` is delivered through the **existing, unmodified** rule loader
(`apps/vscode/src/core/context/instructions/user-instructions/cline-rules.ts`), which
resolves `.clinerules` via `resolveWorkspaceRulesConfigPaths` and excludes only
`.clinerules/{workflows,hooks,skills}` from rule loading.

### 4.2 Instruction surfaces are NOT copied from the repository tree

Because the arm workspace is outside the repository, the incumbent `AGENTS.md` and
`.clinerules/` are **copied verbatim** into each arm workspace (Arm A: the incumbent
set; Arm B: the protected subset + Lean). Copies are byte-identical to the
repository originals (sha256 recorded in `ARM-INSTRUCTION-MANIFEST.md`).

---

## 5. Delivery verification (required before measurement counts)

Per arm, capture the assembled prompt — the persisted
`provider-request-captures/*.provider-request.json` for the arm's session, produced by
`CLINE_CAPTURE_PROVIDER_REQUEST=full` with per-arm `CLINE_CAPTURE_DIR`.

The arm's instruction delivery is **established** only if:

- **Arm A**: the capture contains content unique to the incumbent surface (marker:
  `sdk-transport-integration` or `Debug Harness`) and contains **no** `FACTORY LEAN`
  marker;
- **Arm B**: the capture contains `FACTORY LEAN` and `smallest safe, executable path`
  and contains the protected-constraint markers, and contains **no** incumbent-only
  marker.

If either assertion fails, the disposition is `TREATMENT_UNESTABLISHED` — no
comparative claim is made.

---

## 6. Model and settings (pinned, identical in both arms)

| Fact | Value | Source |
|---|---|---|
| Provider / model | `deepseek` / `deepseek-flash` | incumbent provider entry; `sdk/packages/llms/src/providers/providers.generated.ts:707-718`; per-run `run_result.model` |
| Credential | `deepSeekApiKey` (`DEEPSEEK_API_KEY` env name) | the **existing** DeepSeek configuration already used by the PILOT-01 DeepSeek pair |
| Reasoning | `{enabled: false, effort: "none"}` + `--thinking none` | per-arm `providers.json` + launch flag — identical in both arms |
| Tool set | unchanged from the incumbent runtime; no tool enabled/disabled per arm | — |
| Approval / task timeout | `-y` (auto-approve preset), `-t 180` | identical in both arms |

The pin is **verified per arm from that arm's own capture and `run_result`**: if the
two arms record different `providerId`/`modelId`, the pair is void.

---

## 7. Runtime feature profile

Unchanged from the incumbent runtime: TWL (task work ledger), HEP, sandbox, stop
authority, approval lifecycle and checkpointing are present and identical in both
arms. The experiment changes **only** instruction content. No feature flag is toggled.
No change to AER, TWL, HEP or resource policy.

---

## 8. Resource envelope

- Exactly **one pair**: one Arm A execution, one Arm B execution. No repetition.
- One iteration of the task per arm; no retry loop beyond what the incumbent runtime
  itself performs (those retries are *counted*, not suppressed).
- Wall-clock ceiling per arm: `timeout 600` outer, task timeout `-t 180` (the task
  timeout bounds the agent loop; the outer ceiling bounds the process). Exceeding the
  outer ceiling terminates that arm as `halted` and its expenditure is still counted.
- Aggregate paid-inference ceiling: **must be authorized explicitly by the operator
  before either arm runs** (§11). Absent that authorization the disposition is
  `BLOCKED_EXECUTION_AUTHORIZATION`.

---

## 9. Measurement

Primary analyzer (already existing, unchanged):
`factory/scripts/economics/factory-economics.ts`

```
bun factory/scripts/economics/factory-economics.ts \
    --cline-data <arm-data-dir> --sessions 12 --out <arm-baseline>.json
```

Per arm, record from existing surfaces only:

| Endpoint | Source |
|---|---|
| **Estimated expenditure per independently verified outcome** (primary) | `run_result.usage` `clineUsage.totalCost` (catalog-priced estimate), divided by oracle verdict (`ACCEPTED`=1; `REJECTED` → undefined, not zero) |
| Physical model attempts | provider-request capture count per arm |
| Input / output / cache token volume | `clineUsage.{inputTokens,outputTokens,cacheReadTokens,cacheWriteTokens}` |
| Reasoning tokens | recorded as **unavailable**, not zero, where the provider does not report them |
| Elapsed execution time | `run_result.durationMs` (session start → end) |
| Operator interventions | manual operator turns in the arm's session transcript, excluding the single task message |
| Terminal execution status | independent axes: execution status, exit code, finishReason — never collapsed |

Ledger completion and process exit are **not** engineering correctness; only the oracle
verdict is. **Incomplete or aborted execution is recorded separately from artifact
correctness**: an arm that aborts at the runtime level is reported as `ABORTED` and its
oracle verdict is recorded independently (it may be `REJECTED` because the work was
never completed — that is a cost-per-success outcome, not a correctness regression of
the arm's artifacts).

---

## 10. Interpretation rule (pre-registered)

- Promising screening result: **≥25% reduction** in estimated expenditure per
  verified outcome *or* in physical attempts, **with** oracle `ACCEPTED` in the
  treatment arm, and **no** demonstrated correctness regression and **no**
  compensating operational burden (operator interventions, elapsed time, invariant
  loss).
- Arm A `ACCEPTED`, Arm B `REJECTED` → correctness regression →
  `LEAN_FACTORY_SIGNAL_NEGATIVE`.
- Either arm `ABORTED` → the cost-per-success comparison is reported, but the
  economic signal is **not** claimed as positive (an abort is not a success).
- Both arms `REJECTED` → report the failure, do not extend.
- One pair never establishes generalized superiority; it is a screening signal only.

---

## 11. Authorization gate

§8 requires explicit operator authorization for paid experimental inference. This
specification is complete and executable **without** that authorization; execution is
not. The frozen spec is delivered so the operator can authorize one pair and run it
verbatim.

---

## 12. Dispositions

`LEAN_FACTORY_SIGNAL_POSITIVE` · `LEAN_FACTORY_SIGNAL_NEGATIVE` ·
`LEAN_FACTORY_SIGNAL_INCONCLUSIVE` · `TREATMENT_UNESTABLISHED` ·
`BLOCKED_EXECUTION_AUTHORIZATION` · `BLOCKED_PREREQUISITE`

---

## 13. Known limitations of this design (recorded, not claimed as protections)

1. **Git object reachability.** A detached worktree at the pre-fix commit does not
   make the successor commit unreachable from the arm's `.git`. The arm is not
   *given* the historical solution and the successor evidence files are not present
   in the arm workspace; this is a workspace-content protection, not a
   repository-history protection, and is not claimed as one.
2. **Oracle independence.** The oracle reuses the arm's own production-seam test
   suite for R2/R3 (`R2` executes the arm's witness; R3–R6 are asserted by that
   suite's conservation tests). The oracle itself never reads the transcript, the
   ledger, or the arm's self-report, and runs outside the arm workspace with no
   provider credentials in its environment.
3. **Expenditure is an estimate.** `clineUsage.totalCost` is the runtime's
   catalog-priced estimate, not a provider bill. Subscription quota consumption is
   recorded as **unavailable**, not zero.
