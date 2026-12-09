# ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — RESULTS

**CODENAME:** SEP-01
**ENTRY_HEAD:** `a4d4bbe4cbefc3d21f9268380af0be3ff3fe9d05` (branch `main`)
**HISTORICAL_SOURCE_IDENTITY:** `72ead6a9599a42f4140f72d8c2cf030fd32a1b60` (extension `4.1.26-72ead6a95`, build provenance VERIFIED)

## TERMINAL DISPOSITION: `STAGNATION_EPISTEMIC_PROGRESS_SOURCE_QUALIFIED`

The runtime now distinguishes a bounded, ADVANCING reconnaissance from a
REPEATED one. The incident-shaped RED is GREEN, and genuine stagnation
remains bounded and contained with the same canonical stop reason.

## 1. The incident

| Fact | Value |
|---|---|
| Bundle | `clinemm-incident-manual-incident-mxg6mwql-1-f0chp4.zip` |
| Bundle SHA-256 | `b08d7de200834241524d4586a3e9f1b1ac1bebf9c3693f1540f55c08c7b2bc02` **VERIFIED** |
| Session / Run | `1796823933659_yak1n` / `run_ipnZHkmf` |
| Provider / Model | `minimax` / `MiniMax-M3` |
| Epoch | 4 |
| Abort | `abortOrigin: runtime_controlled_stop`, `stopAuthority: terminal_authority`, `stopReason: execution_stagnation_recovery_exhausted` |

The abort's OWN decision facts: `stagnationUnproductiveRounds: 5`,
`stagnationEpisodeInstructionsInjected: 2`, `stagnationRunInstructionsInjected: 2`,
`stagnationLastRoundProductivity: "inspected"`,
`stagnationAuthorizedInterventionReachable: false`.

The recovered trajectory: **31 tool calls, 19 model requests, ALL 31 argument
fingerprints DISTINCT, 29 successful and 2 errored, ZERO identical-fingerprint
repetitions** — 9 `read`, 9 `search`, 8 `other`, 4 `command`. The incident was
interrupted during **pure source reconnaissance**: it carried NO mutation.

**INCIDENT_EXACTNESS:** the bundle's per-round productivity verdicts, per-round
streak/episode state, recovery-injection accounting, tool ARGUMENTS (only
fingerprints) and tool OUTPUT CONTENT (only sizes) are all absent. The bundle
self-classifies `evidence.classification: CAPTURE_INSUFFICIENT`. The
behavioural verdict is established by the production-seam witness; the
historical attribution is not, and is not reconstructed.

## 2. The production seam

| Boundary | Seam |
|---|---|
| Fact producer | `AgentRuntime.observeExecutionRoundToolCall` (`agents/agent-runtime.ts`) |
| Host classifier | `createHostExecutionProgressClassifier` (`core/extensions/tools/execution-progress-classifier.ts`) — the module the VS Code session factory installs at `classifyToolCall` |
| Round classifier | `AgentRuntime.classifyExecutionRound` — `edited \| awaiting \| executed \| failed \| idle \| inspected` |
| Episode/streak owner | `foldExecutionRound` (`shared/agents/execution-stagnation.ts`) |
| Recovery admission | `decideExecutionStagnation` + `applyExecutionStagnationDecision` |
| Exhaustion predicate | `decideExecutionStagnationTermination` — the pure shared decision |
| Terminal stop writer | `consultTerminalAuthorityAtToolContinuation` → `applyStopControl` → `ControlledStopError` → `aborted` |

**The actual semantics of `inspected`:** the FALLBACK verdict of
`classifyExecutionRound` — "the round had tool calls but produced no
successful edit, no successful execution, no failure and no legitimate wait".
It is NOT progress, NOT neutral and NOT failure. `foldExecutionRound`
discharged the streak only for `edited | executed | awaiting`, so an
`inspected` round was charged to the streak — whether or not it had
established anything.

## 3. RED reproduction (W2)

The incident-shaped witness drives the REAL `AgentRuntime`, the REAL host
classifier, the REAL terminal predicate and the PRODUCTION policy values
(5 / 2 / 4) through a deterministic scripted model.

**BEFORE the repair:**

| Probe | Observed |
|---|---|
| Incident shape, commands as inspections | `aborted`, `["execution_stagnation_recovery_exhausted"]`, 20 model requests |
| Incident shape, commands as executions | `aborted`, `["execution_stagnation_recovery_exhausted"]`, 20 model requests |
| Genuine stagnation control | `aborted`, `["execution_stagnation_recovery_exhausted"]`, 15 model requests |

The stop reproduced under BOTH trace-ambiguous readings of the `run_commands`
classification, and the decision facts matched the incident record exactly
(streak 5, episode 2, run 2, last round `inspected`).

**The mechanism was the SAME for the legitimate reconnaissance and for the
genuine loop**: the runtime had no verdict for "an inspection that ADVANCED
the objective".

## 4. The four causal corrections

1. **THE OBSERVATION FACT** (`core/extensions/tools/executors/observation-fact.ts`,
   `types.ts`, `definitions.ts`, `executors/file-read.ts`, `executors/search.ts`).
   The production read/search tools report an OPAQUE observation digest on an
   ADDITIVE channel, mirroring the incumbent verified-mutation-fact pattern
   exactly. Only the TRUSTED producers may assert it; the fact is read BY DATA
   SHAPE; ABSENCE means "not established", never "unchanged".

2. **THE PER-INSPECTION COMPARISON** (`shared/agents/execution-stagnation.ts`).
   A round discharges the streak only when EVERY observation identity it
   produced is NEW relative to the episode's accumulated evidence. Comparing
   against the preceding round's set ALONE was unsound: a multi-tool round's
   identity set alternates, so a repeated inspection always read as "new".

3. **THE EPISODE-SCOPED EVIDENCE** (`seenObservationIds`). The accumulated
   identities are the EPISODE's evidence. They are PRESERVED across an
   observation advance — an advance does not un-observe anything — and cleared
   only when a PRODUCTIVE round resolves the episode. Clearing them on every
   advance made the streak OSCILLATE and genuine stagnation was never
   contained.

4. **ONE FOLD PER LOGICAL ROUND** (`agents/agent-runtime.ts`). The runtime
   consults the stagnation authority at BOTH the tool-result continuation
   boundary AND the terminal path of a response. Both belong to the SAME
   logical round, so the round was folded TWICE; the duplicate fold carried no
   evidence (the round facts had already been reset) and re-incremented the
   streak. The guard suppresses the duplicate fold and is cleared with the
   round facts.

## 5. GREEN and conservation (W5)

Witness: `sdk/packages/core/src/extensions/tools/execution-stagnation-incident-shaped.sep01.test.ts`
— 5 tests, all passing.

| Probe | Witness family | Observed |
|---|---|---|
| Incident shape, commands as inspections | A02 | `completed`, no termination, 32 model requests |
| Incident shape, commands as executions | A02 | `completed`, no termination, 32 model requests |
| Genuine stagnation control | B01 | `aborted`, `["execution_stagnation_recovery_exhausted"]`, 17 model requests |
| Novel ARGUMENTS, identical observations | E01 | `aborted`, `["execution_stagnation_recovery_exhausted"]`, 15 model requests |
| UNTRUSTED producer asserting a fact | E04/E07 | `aborted`, `["execution_stagnation_recovery_exhausted"]`, 15 model requests |

The genuine-stagnation arm, the novel-argument arm and the untrusted-producer
arm all reach the SAME bounded terminal stop with the SAME canonical reason.
Only the advancing reconnaissance continues.

### The discriminator

| Arm | Observation identity per round | Outcome |
|---|---|---|
| Meaningful reconnaissance | DIFFERENT each round | continues |
| Genuine loop | REPEATED each round | bounded terminal stop |

The discriminator is the OBSERVATION, not the ARGUMENT and not the OUTPUT
SIZE. A read of a different path that returns the same bytes does NOT advance;
a re-read that returns different bytes DOES.

### Conservation

| Property | Verdict |
|---|---|
| Genuine stagnation contained | CONSERVED (B01) |
| Episode lifecycle | CONSERVED — an advance resolves the streak; a productive round resolves the episode |
| Episode allowance (2) | CONSERVED, unchanged |
| Run ceiling (4) | CONSERVED, never replenished |
| Threshold (5) | UNCHANGED |
| Terminal authority | CONSERVED — same predicate, same `applyStopControl` path, same reason |
| Operator cancellation / runtime shutdown | UNTOUCHED |
| Independent resource budgets | UNTOUCHED |
| Anti-gaming (novel args, novel outputs, untrusted producers) | CONSERVED (E01, E02, E04, E07) |

### Structural overhead

`ADDITIONAL_MODEL_REQUESTS=0`, `ADDITIONAL_NETWORK_REQUESTS=0`,
`ADDITIONAL_PERSISTENT_SERVICES=0`, `ADDITIONAL_EXTERNAL_DEPENDENCIES=0`,
`ADDITIONAL_PUBLIC_PROTOCOL_FIELDS=0`, `TEMPORARY_DIAGNOSTICS_REMAINING=0`.
The only new state is a BOUNDED per-round / per-episode identity list. No
environment variable, feature flag or diagnostic gate was introduced.

## 6. Verification

| Gate | Result |
|---|---|
| SEP-01 witness | 5 tests PASSING |
| Incumbent core stagnation suites (8) | 70 tests PASSING |
| shared package | 777 tests PASSING |
| core `src/extensions/tools/` | 860 passed, 4 failed — **all 4 proven pre-existing at ENTRY_HEAD** |
| agents package | 848 passed, 47 failed — **identical 13 files / 47 tests at ENTRY_HEAD** |
| apps/vscode stagnation suites | 4 suites / 33 tests PASSING; 1 suite cannot load (`@cline-internal/core` missing) — **identical at ENTRY_HEAD** |
| Typecheck (shared, agents, core) | clean for every changed file |
| Biome lint (changed files) | clean; the 2 remaining infos are pre-existing at HEAD |
| `check-dogfood-feature-conservation.ts` | OK — 6 switches inventoried |

**PREEXISTING_BASELINE_DIAGNOSTICS:** 4 (core tools) + 47 (agents) + 1
(load-failure) + 95 apps/vscode files.
**ACT_INTRODUCED_DIAGNOSTICS:** 0.
**RESOLVED_BASELINE_DIAGNOSTICS:** 1 — the first repair put the observation
fact INTO the read/search result envelopes, which broke the incumbent
tool-definition suite's exact deep-equality contract (4 failures). The fact
now travels on the incumbent's ADDITIVE channel and that suite is back to
87/87.

## 7. Remaining uncertainty

- The **historical** attribution is not established: the capture holds no
  per-round productivity verdicts and no recovery-injection accounting. The
  repair is justified by the independently reproduced production behaviour,
  not by a reconstructed history.
- The discriminator recognises a NEW observation, not a USEFUL one. A round
  that produced genuinely new but irrelevant content is treated as an advance.
  The runtime does not decide usefulness, and this ACT does not introduce a
  semantic oracle.
- A trajectory that reads the SAME files but whose content CHANGED between
  reads is an advance — that is the intended semantics (the observation
  genuinely changed), and it is bounded by the run ceiling.
