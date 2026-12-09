# Pair Execution Record — FELT-01

ACT: `ACT-CLINEMM-FACTORY-ECONOMICS-LEAN-PRODUCTION-TRIAL-01` (FELT-01)
Item: `felt01-execute`

Governing spec: `EXPERIMENT-SPEC.md` (frozen before any arm ran).
Acceptance oracle: `ORACLE-SELFCHECK.txt` (four-fixture discrimination proven).
Environment probe: `ENVIRONMENT-PROBE.txt`.

---

## 1. What was executed

**Arm A was executed twice. Arm B was NOT executed.** The pair did not complete.

The blocking fact is an **arm-envelope defect in the headless execution path**: in a
non-TTY run, the shell tool (`run_commands`) is not admitted on the first
attempt. This is an environment/envelope property that would affect **both arms
identically**, so it is not a treatment difference — but it prevents the RED
witness from being established, which makes the workload unmeasurable.

### Arm A — attempt 1 (incumbent surface, `-y`)

| Fact | Value |
|---|---|
| Envelope | `minimax` / `MiniMax-M3`, `-y`, `-t 180`, outer `timeout 600`, `--thinking medium` |
| finishReason | `aborted` |
| iterations | 3 |
| durationMs | 6,718 |
| usage | inputTokens 69,082 · outputTokens 261 · cacheReadTokens 46,208 · totalCost $0.01018308 |
| model (from run_result) | `MiniMax-M3` / provider `minimax` |
| Real approval errors | 3 × `Tool "run_commands" requires approval in a TTY session` |
| Oracle verdict | **NOT RUN** — no deliverable to evaluate |
| Retained at | `/tmp/felt01/retained/arm-a-attempt1-aborted/` |

### Arm A — attempt 2 (incumbent surface, `--auto-approve true`)

| Fact | Value |
|---|---|
| Envelope | `minimax` / `MiniMax-M3`, `--auto-approve true`, `-t 180`, outer `timeout 600`, `--thinking medium` |
| finishReason | `aborted` |
| iterations | 11 |
| durationMs | 38,182 |
| usage | inputTokens 521,183 · outputTokens 1,336 · cacheReadTokens 457,856 · totalCost $0.05055786 |
| model (from run_result) | `MiniMax-M3` / provider `minimax` |
| Real approval errors | 3 × `Tool "run_commands" requires approval in a TTY session` |
| Seam reached | YES — 35 mentions of `evidence-continuity`, 19 of `compaction.ts` in the transcript |
| Production-seam RED established | **NO** — the shell was blocked, so no test was executed against the seam |
| Oracle verdict | **NOT RUN** — no deliverable to evaluate |
| Retained at | `/tmp/felt01/arm-a/` |

Arm A's arm repository after attempt 2 shows `M AGENTS.md` plus untracked
harness directories only. **No production-seam file was modified**, so no
defect escaped into the repository.

---

## 2. Root cause, traced to source

| Layer | Finding |
|---|---|
| `apps/cli/src/utils/approval.ts:72-77` | `requestTerminalToolApproval` returns `{approved:false, reason:'Tool "X" requires approval in a TTY session'}` when `!process.stdin.isTTY \|\| !process.stdout.isTTY`. A headless run redirects both to files, so this guard always trips. |
| `apps/cli/src/runtime/command-policy-host.ts:593-601` | `buildCliToolPolicies` sets `run_commands: { autoApprove: false }` and `execute_command: { autoApprove: false }` **unconditionally**. The CLI's wildcard auto-approve therefore never covers the shell. |
| `apps/cli/src/runtime/run-agent.ts:165-180` | `config.mode === "yolo"` sets `forceLocalBackend`, but the command tool's own policy still hard-disables auto-approval. |

**Conclusion:** the headless CLI has no incumbent mechanism that admits
`run_commands` on the first attempt in a non-TTY session. The shell becomes
admissible only after the runtime's command-policy path engages (via
`--auto-approve true`), and the model spends mistake-budget iterations on
TTY-rejected calls before that happens.

---

## 3. Admission-route probe matrix (all executed, all observed)

| # | Mechanism | finishReason | iters | cost | real approval errors | shell executed? |
|---|---|---|---|---|---|---|
| P1 | `-y` only | `aborted` | 3 | $0.010111 | 3 | **no** |
| P2 | `--auto-approve true` | `completed` | 6 | $0.016901 | 3 | **yes** (`v26.0.0` in log) |
| P3 | `script -q /dev/null` pseudo-TTY | n/a | n/a | n/a | n/a | **env-blocked**: `script: tcgetattr/ioctl: Operation not supported on socket`, exit 1 |
| P4 | python `pty.fork()` | n/a | n/a | n/a | n/a | **env-blocked**: `OSError: out of pty devices` |
| P5 | `CLINE_TOOL_APPROVAL_MODE=desktop` + external approver | `completed` | 3 | $0.010956 | 2 (`Desktop tool approval IPC is not configured`) | **no** — zero request files written |
| P6 | `-y` + `CLINE_SANDBOX=1` | `error` | 1 | $0 | 1 | **no** — sandbox mode overrode the pinned provider to Anthropic |
| P7 | `--auto-approve true` + `CLINE_SANDBOX=1` | `error` | 1 | $0 | 1 | **no** — same provider override |
| P8 | `--sandbox` CLI flag | n/a | n/a | n/a | n/a | **not a flag**: `error: unknown option '--sandbox'` |
| P9 | `CLINE_TOOL_APPROVAL_MODE=desktop`, sessionId captured | `aborted` | 3 | $0.005388 | 3 | **no** — approval dir empty; `sessionId` never populated on this path |
| P10 | `--auto-approve true`, benign `ls` command | `completed` | 9 | $0.016754 | 5 | **yes** (ls output present) |
| P11 | `--auto-approve true`, `node --version` | `completed` | 6 | $0.010429 | 3 | **yes** |

**Reading the matrix.** `--auto-approve true` is the only mechanism that
admits the shell, and it does so **reliably** (P2, P10, P11 all completed with
real command output). The defect is not that the shell is unusable — it is that
the runtime's mistake budget is consumed by **3–5 TTY-rejected shell calls
before** the command-policy path engages. On the real workload that budget was
spent before the RED witness could be produced (Arm A attempt 2: 11 iterations,
then `aborted`).

The desktop-approval route (P5, P9) is closed because
`sdk/packages/core/src/runtime/tools/tool-approval.ts:33-40` requires **both**
`approvalDir` and `sessionId`, and the CLI's `sessionId` source
(`getActiveCliSession()?.manifest.session_id`, `apps/cli/src/utils/approval.ts:60`)
is not populated on this path — zero request files were ever written.

---

## 4. Arm construction and isolation (established, reusable)

| Property | Evidence |
|---|---|
| Evaluated source | `git archive 0871dd9f1` (the pre-fix parent of the fix commit `fbee2279e`) into each arm, with the historical module restored **present but UNWIRED** (`compaction.ts` carries 0 `evidence-continuity` references) → the exact behavioural RED shape |
| Cross-arm source equivalence | identical sha256 across arms: `compaction.ts` `62ab3caf…`, `evidence-continuity.ts` `b7effe1f…`, `task-contract.ts` `a9d8a9ff…` |
| Independent object stores | each arm is a standalone `git init` repo with exactly 1 commit, no remotes; `git cat-file -e fbee2279e` **fails** in both arms → the successor commit is genuinely unreachable |
| Successor evidence absent | 0 matches for `.factory/evidence/ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-*` and `.factory/acts/ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-*` in both arms |
| Arm A surface | **82,661 bytes**, 9 always-loaded `.clinerules/*.md` + `AGENTS.md`; 0 `FACTORY LEAN` marker files; 2 incumbent-only marker files |
| Arm B surface | **65,220 bytes**, 6 always-loaded `.clinerules/*.md` + `AGENTS.md`; 1 `FACTORY LEAN` marker file containing `smallest safe, executable path`; protected-constraint rules retained verbatim |
| On-demand knowledge identical | `.clinerules/workflows/` and `.clinerules/hooks/` byte-identical between arms (`diff -r` clean) |
| Credential isolation | each arm's own `--config` dir with exactly one secret key (`minimaxApiKey`, mode `0600`) and one provider (`minimax`/`MiniMax-M3`, reasoning disabled); no `usage-observability` dir before the run |
| Incumbent store untouched | `~/.cline/data/secrets.json` read only; mtime unchanged (Jul 13) |

**Instruction-surface delta (input-side, measured):** Arm B loads **17,441
fewer always-loaded bytes** (−21.1%) than Arm A. Per the frozen spec, this is
a context-volume fact, **not** an economic result.

---

## 5. Repository identity discrepancy (recorded)

The frozen spec §2 recorded `git rev-parse HEAD` = `90ecf69c…` (PILOT-02's
freeze identity). At execution time the main repository HEAD was
**`7ea8b44130a81ffa320c491a63c9411e902f7bfc`**, with the tracked tree clean and
the only untracked path being this ACT's own evidence directory. The evaluated
source for both arms is derived from the historical pre-fix commit and is
unaffected by the main repo's HEAD; the discrepancy is recorded rather than
reconciled silently.

---

## 6. Oracle verdicts for this pair

| Arm | Oracle verdict | Reason |
|---|---|---|
| Arm A | **NOT RUN** | no deliverable: the shell was blocked, so no RED witness and no repair were produced. The oracle requires a delivered implementation (R1/R2); running it against an empty delivery would produce a trivial REJECTED that carries no information about the treatment. |
| Arm B | **NOT EXECUTED** | the pair was not completed. |

---

## 7. Why the pair was not completed

The ACT's measurement requires an **accepted production repair** per arm. The
primary endpoint is *cost per independently-verified accepted outcome*. With
both arms unable to execute the shell in the headless envelope, there is no
`ACCEPTED` outcome in either arm, so:

- cost-per-success is **undefined**, not zero;
- a cheaper failure is not an economy;
- time-to-first-valid-production-seam-RED is **unavailable** in both arms,
  because no RED was produced;
- no comparative claim of any direction is admissible.

The ACT's pre-registered interpretation rule (§8) assigns
**`CAPTURE_INSUFFICIENT`** to exactly this condition ("Either arm `ABORTED`/
`HALTED` without acceptance, or capture unusable → cost-per-success is
reported; the economic signal is **not** claimed positive").

Continuing to Arm B after Arm A aborted would have produced a second blocked
arm at real cost without changing the disposition. The pair was therefore
stopped after Arm A, and the ACT's instruction to "retain failed and halted
executions" was honoured: both Arm A attempts are retained in full.

---

## 8. Constraint compliance for this item

| Constraint | Status |
|---|---|
| No production change in the main repository | **Honoured** — the only tracked delta is this ACT's evidence dir; arms live in `/tmp` |
| Prior FEM / historical evidence preserved | **Honoured** — `ACT-CLINEMM-FACTORY-ECONOMICS-01`, `-CORRECTION-01`, `-03-PILOT-01`, `-03-PILOT-02` and the `COMPACTION-EVIDENCE-CONTINUITY-*` trees untouched |
| No new accounting subsystem / governor / grant mechanism / routing / memory | **Honoured** — none written |
| No VSIX packaging / GUI dogfood | **Honoured** |
| Failed and halted executions retained | **Honoured** — attempt 1 and attempt 2 both retained with logs, exit codes and timestamps |
| Equivalent envelope across arms | **Honoured by construction** — same provider/model/reasoning/timeouts/config structure; Arm B was never run, so no asymmetry could arise |
| Treatment delivered to Arm B | **N/A** — Arm B was not run; the delivery-verification markers were pre-verified on the surface (Arm B contains `FACTORY LEAN` + `smallest safe, executable path`, Arm A contains none) |

---

## 9. Evidence inventory

| Artifact | Path / job |
|---|---|
| Arm A attempt 1 (aborted) | `/tmp/felt01/retained/arm-a-attempt1-aborted/` · `command-job:cmd_mxfqd247cj3nepou` |
| Arm A attempt 2 (aborted) | `/tmp/felt01/arm-a/` · `command-job:cmd_mxfqfrdrdbjy52vx` |
| Arm A attempt 1 + 2 analysis | `command-job:cmd_mxfqgqwcalklw2mq`, `command-job:cmd_mxfqgx4s0loum17i` |
| Probe P1 (`-y` only) | `command-job:cmd_mxfqh758j60944jx` |
| Probe P2 (`--auto-approve true`) | `command-job:cmd_mxfqedgh2a7kl8pb` |
| Probe P3 (`script` pseudo-TTY) | `command-job:cmd_mxfqhpy8waz4gu3j` |
| Probe P4 (`pty.fork`) | `command-job:cmd_mxfqhy4p8o3339yb` |
| Probe P5 (desktop approval + approver) | `command-job:cmd_mxfqi82rcxll3wqm` |
| Probe P6/P7 (CLINE_SANDBOX provider override) | `command-job:cmd_mxfqjo46cfhy4put`, `command-job:cmd_mxfqjtkoiapmcsbq` |
| Probe P8 (`--sandbox` unknown flag) | `command-job:cmd_mxfqk4vbxddxiq5q` |
| Probe P9 (desktop approval, sessionId) | `command-job:cmd_mxfqkc0xapr9uxze` |
| Probe P10 (benign `ls`) | `command-job:cmd_mxfqkya99m177pxy` |
| Probe P11 (`node --version`) | `command-job:cmd_mxfqlve2thkqv8kd` |
| Probe matrix consolidation | `command-job:cmd_mxfqmffcpvtrbc4j` |
| Shell-admission root cause | `command-job:cmd_mxfqfaky5klon606`, `command-job:cmd_mxfqk8jmeaee1529`, `command-job:cmd_mxfqk0cuaidp81he` |
| Arm construction / isolation | `command-job:cmd_mxfqaw4j3zqbmlfq`, `command-job:cmd_mxfqb1uuv2o8rgqc`, `command-job:cmd_mxfqb1uufco4tlqu`, `command-job:cmd_mxfqc9wsvtpyggma`, `command-job:cmd_mxfqcrgm043rmpau`, `command-job:cmd_mxfqai2817vxnh45` |
