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
| Meaningful reconnaissance | DIFFERENT each round | continues, within a BOUNDED novelty allowance |
| Genuine loop | REPEATED each round | bounded terminal stop |
| Continually novel but IRRELEVANT | DIFFERENT each round | bounded terminal stop — the novelty allowance is exhausted and the streak then climbs |

The discriminator is the OBSERVATION, not the ARGUMENT and not the OUTPUT
SIZE. A read of a different path that returns the same bytes does NOT advance;
a re-read that returns different bytes DOES.

### The BOUNDED NOVELTY ALLOWANCE (SEP-01-C01)

The SEP-01 advance was **UNBOUNDED**: a round whose observations were all new
RESET the streak, so a trajectory that read unrelated content forever produced
a new digest every round, discharged the streak every round, and never
reached the threshold. The recovery allowance was never spent because the
streak never became eligible.

SEP-01-C01 bounds it. A novelty advance is a **BOUNDED GRACE**, not an
unlimited exemption:

- the episode's finite novelty allowance is derived from the incumbent
  threshold (`resolveObservationNoveltyAllowance(policy)` =
  `unproductiveRoundThreshold`);
- once the allowance is spent, a novel round is charged to the streak like
  any other unproductive round, so the threshold becomes reachable;
- the allowance is replenished ONLY by the same events that replenish the
  episode's instruction allowance (a corrective injection, or qualified
  progress resolving the episode), so the **run-scoped recovery ceiling still
  bounds the total number of graces a run can ever obtain**;
- the novelty event that benefits from a grace is exactly the event that
  spends it, so the bound is **not automatically renewed** by the same event.

### Conservation

| Property | Verdict |
|---|---|
| Genuine stagnation contained | CONSERVED (B01) |
| Episode lifecycle | CONSERVED — an advance resolves the streak; a productive round resolves the episode |
| Episode allowance (2) | CONSERVED, unchanged |
| Run ceiling (4) | CONSERVED, never replenished |
| Threshold (5) | UNCHANGED |
| Novelty allowance | NEW, BOUNDED and finite; replenished only at the incumbent episode-recovery boundaries |
| Observation history | BOUNDED by an explicit retention window (32 distinct identities), deduplicated, cleared at the episode resolution boundary |
| Terminal authority | CONSERVED — same predicate, same `applyStopControl` path, same reason |
| Operator cancellation / runtime shutdown | UNTOUCHED |
| Independent resource budgets | UNTOUCHED |
| Anti-gaming — novel ARGUMENTS | CONSERVED (E01) |
| Anti-gaming — UNTRUSTED producer | CONSERVED (E04/E07) |
| Anti-gaming — novel OUTPUTS | **NOT UNBOUNDED — bounded by the novelty allowance (SEP-01-C01)**; the SEP-01 claim that novel outputs could not buy continuation was OVERBROAD and is corrected here |

### Structural overhead

`ADDITIONAL_MODEL_REQUESTS=0`, `ADDITIONAL_NETWORK_REQUESTS=0`,
`ADDITIONAL_PERSISTENT_SERVICES=0`, `ADDITIONAL_EXTERNAL_DEPENDENCIES=0`,
`ADDITIONAL_PUBLIC_PROTOCOL_FIELDS=0`, `TEMPORARY_DIAGNOSTICS_REMAINING=0`.
The only new state is a BOUNDED per-round / per-episode identity list and a
BOUNDED counter. No environment variable, feature flag or diagnostic gate was
introduced.

## 6. Verification

Observed in the SEP-01-C01 correction cycle. The baseline figures are the
**isolated ENTRY_HEAD** measurements taken in a detached worktree at
`ded96bbb035182b3be976ff56961d06817c9fb6c`, so every comparison below is
like-for-like against the same environment and dependency tree.

| Gate | Result |
|---|---|
| SEP-01-C01 novelty-bound witness | 5 tests PASSING |
| SEP-01-C01 history-bound witness | 6 tests PASSING |
| SEP-01-C01 failure-precedence witness | 10 tests PASSING |
| SEP-01-C01 batching witness (real production tools) | 8 tests PASSING |
| SEP-01-C01 round-fold qualification witness | 6 tests PASSING |
| SEP-01 incident-shaped witness (both variants + 3 controls) | 5 tests PASSING |
| Incumbent core stagnation suites (6) | 59 tests PASSING |
| shared package (full) | 798 passed, 6 skipped — **0 failed** |
| core package (full) | 6982 passed, 142 failed — **the failing FILE SET is byte-identical to the isolated ENTRY_HEAD baseline (32 files)** |
| agents package (full) | 854 passed, 47 failed — **13 files / 47 tests, identical to the isolated ENTRY_HEAD baseline** |
| Typecheck — shared, agents | **clean** |
| Typecheck — core | 41 unique pre-existing errors — **no new error introduced by this correction** (the isolated baseline measured 42) |
| Biome lint (repository-wide canonical scope) | 5 errors — **identical to the isolated ENTRY_HEAD baseline**; all 5 are in `apps/cli/` files this correction does not touch |
| Biome lint (the 9 changed/added files) | **clean — 0 errors, 0 warnings** |
| `check-dogfood-feature-conservation.ts` | OK — no new runtime capability switch introduced |

**BASELINE_ISOLATION_METHOD:** the ENTRY_HEAD baseline was measured in a
detached git worktree at the exact entry commit, with the same installed
dependency tree, so the comparison is against the same environment rather
than against a remembered number.

**PREEXISTING_BASELINE_DIAGNOSTICS:** 142 (core) + 47 (agents).
**ACT_INTRODUCED_DIAGNOSTICS:** 0 — the failing-file sets are identical to the
isolated ENTRY_HEAD baseline in both packages.

**RESOLVED_BASELINE_DIAGNOSTICS:** 2 — the first SEP-01 repair put the
observation fact INTO the read/search result envelopes, which broke the
incumbent tool-definition suite's exact deep-equality contract. The fact now
travels on the incumbent's ADDITIVE channel and that suite is back to 87/87.
SEP-01-C01 additionally found that the search executor's **ripgrep fast path
returned without reporting its observation fact**, so with ripgrep available
(the production default) the search tool established NO observation at all;
the fast path now reports the same opaque digest of the capped result.

## 7. Remaining uncertainty

- The **historical** attribution is not established: the capture holds no
  per-round productivity verdicts and no recovery-injection accounting. The
  repair is justified by the independently reproduced production behaviour,
  not by a reconstructed history. **The historical incident's root cause is
  NOT proven**; the reproduction establishes the behaviour, not the history.
- The discriminator recognises a NEW observation, not a USEFUL one. A round
  that produced genuinely new but irrelevant content is treated as an advance
  **up to the bounded novelty allowance**. The runtime does not decide
  usefulness, and this ACT does not introduce a semantic oracle. **Semantic
  usefulness remains unobservable without additional evidence**, and no claim
  of usefulness is made from digest inequality.
- A trajectory that reads the SAME files but whose content CHANGED between
  reads is an advance — that is the intended semantics (the observation
  genuinely changed), and it is bounded by the run ceiling and by the bounded
  novelty allowance.
- The observation history is bounded by an explicit retention window. When the
  window overflows, the OLDEST identity is evicted, so a repetition older
  than the window may be missed. Eviction can never create novelty
  authority: the grace counter is independent of the history's cardinality.

## 8. The evidence classes, stated precisely (SEP-01-C01)

| Claim | Class | Established by |
|---|---|---|
| A round whose observation digest was previously unseen is recognised as distinct from one already seen | **VERIFIED OBSERVATION NOVELTY** | the digest comparison at the production seam |
| Novelty alone grants only a BOUNDED grace; a continually novel but irrelevant sequence cannot evade stagnation enforcement indefinitely | **BOUNDED NOVELTY ALLOWANCE** | the SEP-01-C01 novelty-bound witness (RED: `injections=0` over 200 novel rounds; GREEN: the threshold is reached and the run ceiling is consumed) |
| A round that produced a successful edit, a successful execution or a legitimate wait resolves the episode and resets the streak | **ESTABLISHED PROGRESS** | the incumbent productive-verdict witnesses, unchanged |
| Whether an observation was USEFUL, RELEVANT or ADVANCING toward the objective | **UNOBSERVABLE** | no evidence exists and none is claimed; digest inequality does not establish it |
