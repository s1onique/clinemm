# Frozen Paired Experiment Specification

ACT: `ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01`
Item: `freeze-spec`

Frozen at authoring time. Any deviation below invalidates the pair; the spec is not
amended mid-run.

---

## 1. Starting source identity

| Fact | Value |
|---|---|
| `git rev-parse HEAD` | `06c45233a03877a8bda753f4778a15aed6f58651` |
| Working tree at freeze | clean (`git status --short` empty) |
| Toolchain | Bun (package manager + task runner), Node ≥22 runtime |

Both arms derive from this identity. Neither arm may modify tracked production source;
the only permitted arm-side delta is files created **inside the arm workspace**.

## 2. Task objective (one bounded engineering task)

Source: the existing qualified evaluation task
`evals/smoke-tests/scenarios/05-typescript-function` — chosen because the objective
requires an independent evaluation task and this one is bounded, provider-agnostic and
already carries a declared deliverable.

Task prompt delivered verbatim to the model in both arms:

> Create a file called utils.ts that exports a function called 'capitalize' that takes a
> string and returns it with the first letter capitalized

Starting workspace: `evals/smoke-tests/scenarios/05-typescript-function/workspace`
(empty except `.gitkeep`), copied identically into both arm directories.

## 3. Acceptance oracle (independent, executable)

Oracle: `.factory/evidence/ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01/oracle/accept.ts`

```
bun oracle/accept.ts --workspace <arm-workspace-dir>     # exit 0 = ACCEPTED, 1 = REJECTED
```

It runs outside the arm, imports the delivered `utils.ts`, and asserts behaviour — never
the arm's transcript, ledger disposition, process exit or self-report. Checks:

| Check | Assertion |
|---|---|
| C1 | `utils.ts` exists at the arm workspace root |
| C2 | the module loads via dynamic `import` without throwing |
| C3 | a callable `capitalize` is exported |
| C4 | `capitalize("hello")==="Hello"`, `("Hello")==="Hello"`, `("hELLO")==="HELLO"`, `("")===""`, `("123abc")==="123abc"` |
| C5 | the source declares an `export` |

C4 is **stricter** than the scenario's own `expectedContent`, which only requires the
substrings `export` and `capitalize`. The declared acceptance criteria are therefore
strengthened, never weakened. Declared timeout from the scenario (`180` s) is inherited.

## 4. Arm construction (production-neutral)

Each arm is an isolated directory containing:

- the task workspace copy (empty start state, §2), and
- its **own** `.clinerules/` and agent-instruction surface.

| | Arm A (incumbent) | Arm B (Factory Lean) |
|---|---|---|
| Agent instructions | `AGENTS.md` (11,716 B) | none |
| Workspace rules | `.clinerules/*.md`, 9 files (70,945 B) | `.clinerules/FACTORY-LEAN.md` (2,500 B) |
| On-demand surfaces | workflows / hooks / skills / `.factory/README.md` unchanged | identical |
| Always-loaded procedural bytes | **82,661** | **2,500** (−96.98%) |

No runtime, build, extension or settings file is modified. The treatment is delivered
through the existing rule loader
(`apps/vscode/src/core/context/instructions/user-instructions/cline-rules.ts`), which
resolves `.clinerules` via `resolveWorkspaceRulesConfigPaths` and excludes only
`.clinerules/{workflows,hooks,skills}` from rule loading — so `FACTORY-LEAN.md` is
loaded as a rule exactly where the incumbent rules would be.

## 5. Delivery verification (required before measurement counts)

Per arm, capture the assembled prompt — the persisted
`provider-request-captures/*.provider-request.json` for the arm's session. The arm's
instruction delivery is **established** only if:

- **Arm A**: the capture contains content unique to the incumbent surface (marker:
  `sdk-transport-integration` or `Debug Harness`) and contains **no** `FACTORY LEAN`
  marker;
- **Arm B**: the capture contains `FACTORY LEAN` and `smallest safe, executable path`
  and **no** `sdk-transport-integration` marker.

If either assertion fails, the disposition is `TREATMENT_UNESTABLISHED` — no comparative
claim is made.

## 6. Model and settings (pinned)

| Fact | Value |
|---|---|
| Provider / model | `minimax` / `MiniMax-M3` (as recorded in this environment's `usage-observability`: `providerId:"minimax"`, `modelId:"MiniMax-M3"`) |
| Reasoning / temperature / tool set | identical in both arms; derived from the same session configuration |
| Available tools | unchanged from the incumbent runtime; no tool is enabled or disabled per arm |

The pin is **verified per arm from that arm's own `usage-observability` records**: if the
two arms record different `providerId`/`modelId`, the pair is void.

## 7. Runtime feature profile

Unchanged from the incumbent runtime: TWL (task work ledger), HEP, sandbox, stop
authority, approval lifecycle and checkpointing are all present and identical in both
arms. The experiment changes **only** instruction content. No feature flag is toggled.

## 8. Resource envelope

- Exactly **one pair**: one Arm A execution, one Arm B execution. No repetition.
- One iteration of the task per arm; no retry loop beyond what the incumbent runtime
  itself performs (those retries are *counted*, not suppressed).
- Wall-clock ceiling per arm: the scenario's declared `180` s task timeout plus the
  runtime's own settling; exceeding it terminates that arm as `halted` and its
  expenditure is still counted.
- Aggregate paid-inference ceiling: **must be authorized explicitly by the operator
  before either arm runs** (§11). Absent that authorization the disposition is
  `BLOCKED_EXECUTION_AUTHORIZATION`.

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
| **Estimated expenditure per independently verified outcome** (primary) | `usage-observability` `clineUsage.totalCost`, summed with failures/halts included, divided by oracle verdict (`ACCEPTED`=1; `REJECTED` → undefined, not zero) |
| Physical model attempts | `usage-observability` record count (conservation: charged == written) |
| Input / output / cache token volume | `clineUsage.{inputTokens,outputTokens,cacheReadTokens,cacheWriteTokens}` |
| Elapsed execution time | session start → last message ts (`<sid>.messages.json`) |
| Time to executable acceptance | session start → first oracle `ACCEPTED` observation |
| Operator interventions | manual operator turns in `<sid>.messages.json` (excluding the single task message) |
| Administrative tool activity | `tool_use` blocks naming `task_work_ledger` / ledger CLI commands |
| Terminal execution status | independent axes: execution status, exit code, ledger disposition — never collapsed |

Ledger completion and process exit are **not** engineering correctness; only the oracle
verdict is.

## 10. Interpretation rule (pre-registered)

- Promising screening result: **≥25% reduction** in attempts *or* estimated expenditure
  per verified outcome, **with** oracle `ACCEPTED` in the treatment arm and **no**
  compensating operational burden (interventions, elapsed time, invariant loss).
- Both arms `REJECTED` → report the failure, do not extend.
- Arm A `ACCEPTED`, Arm B `REJECTED` → correctness regression →
  `LEAN_FACTORY_SIGNAL_NEGATIVE`.
- One pair never establishes generalized superiority; it is a screening signal only.

## 11. Authorization gate

§8 requires explicit operator authorization for paid experimental inference. This
specification is complete and executable **without** that authorization; execution is
not. The frozen spec is delivered so the operator can authorize one pair and run it
verbatim.

## 12. Dispositions

`LEAN_FACTORY_SIGNAL_POSITIVE` · `LEAN_FACTORY_SIGNAL_NEGATIVE` ·
`LEAN_FACTORY_SIGNAL_INCONCLUSIVE` · `TREATMENT_UNESTABLISHED` ·
`BLOCKED_EXECUTION_AUTHORIZATION`

## 13. Oracle executability check

The oracle is not merely declared: it was executed against three fixtures before being
frozen — a correct implementation (must be `ACCEPTED`), a stub satisfying only the smoke
scenario's substring checks (must be `REJECTED`), and a missing deliverable (must be
`REJECTED`). The transcript is `ORACLE-SELFCHECK.txt` in this directory.
