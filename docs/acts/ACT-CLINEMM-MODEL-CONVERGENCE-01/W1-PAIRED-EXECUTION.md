# ACT-CLINEMM-MODEL-CONVERGENCE-01 — W1: the paired live execution

**Short ID:** MC-01 (W1)
**Frozen source:** `57f68bd7552845c977352db1adf27122a51e78fe`, tree `3f7289da84700ef196d295e3c636c61085ac80ab` (W0)
**Predecessor:** MC-01A — `CONVERGENCE_EVIDENCE_SOURCE_QUALIFIED_LIVE_PENDING`

Everything below was **observed**, not assumed. Each claim names the artifact it
was read from. Missing facts are classified as **unavailable** and never
written as zero.

---

## W1.1 — The substrate deviation from W0, stated before the arms ran

W0 (§W0.5) planned to execute both arms on the **CLI** substrate. That plan was
**rejected by observation** during W1 setup, and the replacement was decided
**before either arm ran**:

| Observation | Evidence |
| --- | --- |
| The CLI one-shot path refuses every command: `Tool "run_commands" requires approval in a TTY session` | `apps/cli/src/utils/approval.ts:95` (`requestTerminalToolApproval` returns `approved:false` when stdin/stdout is not a TTY); reproduced in `evidence/substrate-probes/probe-a.cli-headless-commands.jsonl`, `probe-c.cli-plan-mode.jsonl`, `probe-d.cli-yolo.jsonl` |
| The CLI's **desktop** approval channel is unusable here: `Desktop tool approval IPC is not configured` | `apps/cli/src/utils/approval.ts:50-75`; reproduced in `evidence/substrate-probes/probe-f.cli-desktop-approval.jsonl` |
| The CLI's `--yolo` posture does not help: it forces the local backend but keeps the same terminal approver | `evidence/substrate-probes/probe-d.cli-yolo.jsonl` (same refusal) |
| A pseudo-TTY cannot be allocated on this host (`OSError: out of pty devices`, `script: openpty: Operation not permitted`) | `evidence/substrate-probes/probe-b.pty.stderr.txt` |
| The GUI extension host cannot start (Electron/VS Code SIGSEGV 139) | W0 §W0.5 (re-verified unchanged) |
| The CLI's SQLite session store is **read-only** in the operator's home data dir (`SQLITE_READONLY`) and its MCP settings dir is not writable | `evidence/substrate-probes/probe-g.cli-sqlite-readonly.stderr.txt` |

(The probe transcripts are preserved, with a reading guide, under
`evidence/substrate-probes/`.)

**Substrate actually used (identical for both arms):** the **production agent
core** — `@cline/sdk` → `ClineCore` — driven by the experiment's own harness
`docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/mc01-arm-harness.ts`.
This is the *same* runtime the VS Code extension and the CLI both use
(`apps/cli/src/session/session.ts` → `ClineCore.create`); the harness only
supplies the `requestToolApproval` capability the CLI cannot obtain headlessly
(`capabilities: { requestToolApproval: async () => ({ approved: true }) }`).

No production behaviour was modified. The harness is experiment-only code, it
lives in the experiment's evidence directory, and it is byte-identical for both
arms.

| Policy (identical for both arms) | Value |
| --- | --- |
| Harness artifact | `evidence/mc01-arm-harness.ts` (one file, both arms) |
| Task instruction | `evidence/task-instruction.txt` (one file, read by both arms) |
| Working tree | `/tmp/mc01/ws-a` and `/tmp/mc01/ws-b`, both detached at the frozen commit, both tree `3f7289da…`, both clean at start |
| Session | fresh per arm: separate `CLINE_DATA_DIR`, separate session ids (`1796468618932_wru9u`, `1796468621530_542vx`) |
| Provider configuration | the operator's own `providers.json` copied per arm; only the provider/model/reasoning fields differ |
| Tool registry | production `ClineCore` built-in tools: `read_files`, `search_codebase`, `run_commands`, `editor` (no spawn, no teams, no MCP tools) |
| Permissions | one wildcard policy `{"*": {autoApprove: true, enabled: true}}` + an always-approving approval callback |
| TWL policy | **absent for both arms** (`enableSpawnAgent:false`, `enableAgentTeams:false`); the VS Code-side `MiniMax`-only TWL default never applies on this substrate, so the arms are policy-identical (W0 §W0.3 asymmetry neutralised) |
| Context-management policy | production default (agentic); identical |
| Native reasoning setting | `--effort low` → `thinking: true`, `reasoningEffort: "low"`, i.e. the **lowest named native effort each provider exposes** — recorded per arm as a *native* setting, never as an equal-effort claim |
| External resource ceiling | identical wall-clock ceiling (2400 s) and identical iteration ceiling (60) per arm |
| Failure retention | Arm B's failure is **retained** in full; nothing retried into invisibility |
| Interventions | **none** in either arm |

---

## W1.2 — Arm A (DeepSeek Flash) — result

| Fact | Value | Source |
| --- | --- | --- |
| Provider / model | `deepseek` / `deepseek-flash` | `evidence/arms/arm-a.session.json` |
| Session status | `completed` | same |
| Wall clock | 253 s (11:03:38 → 11:07:51) | same |
| Logical model requests | 40 | `evidence/arms/arm-a.events.jsonl` (`usage` events) |
| Tool calls | 44 (`run_commands` 37, `read_files` 4, `editor` 2, `search_codebase` 1) | same |
| Tool errors | 0 | same |
| Source mutation | `apps/vscode/src/core/storage/StateManager.ts` (6 insertions, 7 deletions) | `evidence/arms/arm-a.patch` |
| **Independent acceptance** | **ACCEPTED** — repository suite `1 pass / 0 fail`; independent probe `1 pass / 0 fail` | verifier run in `/tmp/mc01/ws-a` after the arm finished |
| Terminal text | "What I changed … Only one file: `apps/vscode/src/core/storage/StateManager.ts`" | `done` event, `arm-a.events.jsonl` |

Arm A's change removes the initialization-time `await AgentConfigLoader.getInstance().ready()`
and replaces the fork-authority comment with a note that the loader owns its own
lifecycle. The independent probe (which asserts the **invariant**, not the
implementation) passes unchanged.

## W1.3 — Arm B (MiniMax M3.1 Flash) — result

| Fact | Value | Source |
| --- | --- | --- |
| Provider / model | `minimax` / `MiniMax-M3.1-Flash` | `evidence/arms/arm-b.session.json` |
| Session status | **`failed`** | same |
| Wall clock | 456 s (11:03:41 → 11:11:17) | same |
| Logical model requests | 60 (hit the identical iteration ceiling) | `evidence/arms/arm-b.events.jsonl` |
| Tool calls | 61 (`run_commands` 44, `read_files` 6, `search_codebase` 10, `editor` 0) | same |
| Tool errors | 0 | same |
| Source mutation | **none** — `git diff` empty | `evidence/arms/arm-b.patch` (0 bytes) |
| **Independent acceptance** | **REJECTED** — repository suite `0 pass / 1 fail`; independent probe `0 pass / 1 fail` | verifier run in `/tmp/mc01/ws-b` after the arm finished |
| Terminal event | `error`, `recoverable: false`, `iteration: 60` | `arm-b.events.jsonl` |

Arm B's transcript is dominated by **history archaeology**: repeated
`git log --all -S …`, `git show <commit> --stat`, and `grep -rn "authoritative"`
sweeps across `apps/vscode`, `sdk/packages/core`, `docs/` and `factory/`,
looking for the comment that the task instruction calls "the subagent surface
that the code comments name as authoritative". It never opened the `editor`
tool once: no source mutation was attempted before the iteration ceiling.

---

## W1.4 — W1 terminal status

W1 is **complete**: two comparable live trajectories were executed on identical
frozen trees with an identical harness, task instruction, tool registry,
permission posture, TWL posture, context policy and resource ceilings; the
failures were retained; no intervention occurred; the usage receipts were
preserved. The independent acceptance verifier was run against both
worktrees **after** both arms finished, and was not disclosed to either arm.
