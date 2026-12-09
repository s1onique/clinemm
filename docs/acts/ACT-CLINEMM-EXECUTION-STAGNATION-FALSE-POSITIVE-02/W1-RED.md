# ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — W1 RED AND CAUSAL DISCRIMINATION

**ENTRY_HEAD:** `8915d3130d6c92dd7ddfaddb81cf6bcd1cf5ecf2`
**WITNESS:** `sdk/packages/core/src/extensions/tools/execution-stagnation-incident-shaped.esfp02.test.ts`

## 0. The decisive ancestry fact

`git --no-pager diff --stat 5b8e036df HEAD` over the four stagnation surfaces
(`shared/agents/execution-stagnation.ts`, `agents/agent-runtime.ts`,
`core/extensions/tools/execution-progress-classifier.ts`,
`apps/vscode/src/sdk/cline-session-factory.ts`) is **EMPTY**.

The two commits between the incident source and HEAD (`8915d3130` DPRC-01,
`1ad8a5f98` dogfood provider-request capture) touched **no** stagnation surface.
**Therefore the incident source's behaviour for this mechanism IS HEAD's behaviour
for this mechanism.** A reproduction attempt against HEAD is a reproduction attempt
against the incident source.

## 1. What is real in the witness

| Seam | Real? | Source |
|---|---|---|
| `AgentRuntime` | **REAL** | `@cline/agents` |
| Host progress classifier | **REAL** | `createHostExecutionProgressClassifier()` — the exact module `apps/vscode/src/sdk/cline-session-factory.ts:1978` installs at `classifyToolCall` |
| Terminal stop authority | **REAL** | `decideExecutionStagnationTermination()` — the exact module the session factory installs at `terminalAuthority` |
| Production policy | **REAL VALUES** | 5 / 2 / 4, read from `PRODUCTION_EXECUTION_STAGNATION_POLICY` (`cline-session-factory.ts:1097-1102`) |
| Mutation tool envelope | **PRODUCTION SHAPE** | `editor` input `{path, old_text, new_text}`, result `{query, result, success}` (`definitions.ts:1085-1133`) |
| Command batch envelope | **PRODUCTION SHAPE** | one `ToolOperationResult` per command, each with its own `success` polarity |
| Model transport | SYNTHETIC | deterministic scripted model |

**Nothing about productivity is supplied by the witness.** Every verdict is read
back from the production seam's own terminal-authority observation, which the
runtime builds from its own `classifyExecutionRound()`.

## 2. THE OBSERVED PRODUCTION BEHAVIOUR

### PROBE 1 — THE INCIDENT-SHAPED TRAJECTORY (24 rounds)

Shape: 8 verified forward file mutations with verified readback, interleaved
successful inspection commands, one rejected search, a subsequent successful
command and file read, outstanding TWL work.

```
status=completed  terminations=[]
edited/streak=0 | inspected/streak=1 | inspected/streak=2 | edited/streak=0 | ...
```

**THE INCIDENT-SHAPED RED DID NOT REPRODUCE.** The run was NOT terminated. Every
mutation round was classified `edited` and reset the streak to 0; the streak
never reached the production threshold of 5; the recovery allowance was never
spent; the terminal authority never fired.

### PROBE 4 — GENUINE STAGNATION (inspections only, 32 rounds)

```
status=aborted  terminations=["execution_stagnation_recovery_exhausted"]
inspected/streak=1 .. inspected/streak=4 | injected (streak=0, ep=1, run=1)
  .. inspected/streak=4 | injected (streak=0, ep=2, run=2)
  .. inspected/streak=5 (reach=false) -> TERMINATED
```

**Genuine stagnation IS correctly detected and terminated**, with the expected
episode structure: two corrective instructions at the threshold, then the
exhaustion branch.

## 3. THE SIX REQUIRED DISCRIMINATORS

| # | Candidate cause | Probe | Observed | Verdict |
|---|---|---|---|---|
| 1 | Progress misclassification | 1, 9 | Verified forward mutations → `edited`; a failed tool does not erase a concurrent success (`edited/streak=0 \| inspected/streak=1 \| inspected/streak=2 \| edited/streak=0`) | **NOT REPRODUCED** for verified mutations |
| 2 | Missing progress delivery | 9 | A rejected search in the middle of the trajectory did not suppress the surrounding `edited` rounds | **NOT REPRODUCED** |
| 3 | Incorrect counter reset | 5 | `runAllowances=[0,0,...,0]` across 24 rounds of alternating productive/non-productive — the run-scoped ceiling is never replenished and stays monotone | **NOT REPRODUCED** |
| 4 | Stale recovery exhaustion state | 6 | A productive phase followed by a stagnant phase terminated only after a **fresh** threshold climb, not on the first unproductive round | **NOT REPRODUCED** |
| 5 | Incorrect progress-window semantics | 7 | `streaks=[0,1,0,1,0,1,...]` — the streak is strictly CONSECUTIVE, not a sliding window | **NOT REPRODUCED** |
| 6 | Legitimate stagnation despite apparent physical mutations | 2, 3, 8 | A **no-op** edit and **oscillating** mutations are classified `edited` and reset the streak; the oscillating trajectory ends `completed`, never terminated | **THE OPPOSITE DEFECT IS PRESENT** — see §4 |

## 4. THE SUBSTANTIVE FINDING: the defect is EVASION, not a false positive

PROBES 2, 3 and 8 establish a real, reproducible behaviour that is the MIRROR
IMAGE of the incident the ACT describes:

- **PROBE 2** — a **NO-OP** mutation (`old_text === new_text`, so the file's
  content does not change) is classified `edited` and RESETS the stagnation
  streak.
- **PROBE 3 / PROBE 8** — **OSCILLATING** mutations (the file's content keeps
  returning to a previous value and never converges) are each classified `edited`
  and each RESET the streak. A 32-round oscillating trajectory ends
  `status=completed` with `terminations=[]` — it is **never** terminated.

The mechanism is `classifyToolCallProductivity()`
(`sdk/packages/agents/src/agent-runtime.ts:5166-5216`): a tool call is an
`edit` when its INPUT has the edit SHAPE, and the round is `edited` when the
call did not report an error. The production tool result carries **no
pre/post content comparison**, so the classifier cannot distinguish a verified
forward mutation from a no-op or an oscillation.

**This is NOT the defect the ACT asks about.** The ACT asks why a *producing*
run was terminated. This behaviour *prevents* termination. Repairing it would
make the mechanism STRICTER, and it is therefore **out of the bounded scope of
ESFP-02's W2** unless it is shown to be the cause of the incident — which the
evidence does not support.

## 5. DISPOSITION

**`HALT_RED_NOT_REPRODUCED`.**

The incident-shaped RED does not reproduce an unjustified
`execution_stagnation_recovery_exhausted` decision through the actual evaluator
and terminal authority, on the incident source or on HEAD (they are identical
on every stagnation surface). None of the six candidate causes reproduces.

**NO behaviour is modified.** Repairing a hypothesis that the evidence does not
support is exactly what the ACT forbids.

The one real, reproducible behaviour found — that a no-op or oscillating
mutation is laundered into progress — is recorded here as an **INCIDENT-ADJACENT
FINDING** with its evidence, and is explicitly **NOT** repaired under this ACT:
it is the opposite defect class, its repair would tighten the mechanism rather
than fix a false positive, and doing so would exceed the bounded scope.

## 6. REMAINING UNCERTAINTY

- The historical incident's per-round productivity verdicts and its
  recovery-injection accounting are **NOT** in the captured archive. The
  behavioural verdict here is established by the production-seam witness; the
  historical attribution is not, and is not reconstructed.
- The witness's tool handlers are synthetic, but they carry the PRODUCTION
  input and result envelopes. The model transport is synthetic. The runtime,
  the host classifier, the terminal decision and the policy values are real.
- The oscillation/no-op finding is established at the production seam but its
  **historical** contribution to the incident is unknown.
