# DEC-01 — CORRECTION-01 (C1) — Delivery Report

**Item:** `c1-qualification-delivery`
**Terminal disposition:** `DECISION_EVIDENCE_SOURCE_QUALIFIED` (see §8 for the remaining unavailable links).

---

## 1. Reconciled source identities

| Label | Commit | Relationship |
| --- | --- | --- |
| claimed `ENTRY_HEAD` | `c8afddc065be69b7718a1244e3f7c40d022a2d7f` | **ancestor** of the subject — the genuine cycle entry |
| claimed `FINAL_HEAD` | `75c1c09cb763f6b283f75ef3fab7a8d369ea91c2` | **divergent sibling** — NOT an ancestor of HEAD, not contained by any branch |
| supplied `BASE` | `a4d4bbe4cbefc3d21f9268380af0be3ff3fe9d05` | the **immediate parent** of the subject |
| supplied `HEAD` | `9e414025fa615615c3c4d557c96b75d1f8da9249` | **the subject under correction** — equals the checkout HEAD |

`git merge-base --is-ancestor 75c1c09cb 9e414025f` → **NO**. `75c1c09cb` has
parent `c8afddc06`, so it branches directly off the claimed entry, skipping
the three FLA-02 commits that landed on the mainline. `git diff --stat
75c1c09cb 9e414025f` shows the two candidates differ ONLY by the three FLA-02
test files (1070 insertions) — the DEC-01 production code is identical.

**Therefore the reviewed subject is `9e414025f`, not `75c1c09cb`.** The
terminal report's `FINAL_HEAD` names a superseded, branch-local copy of the
same delivery. The intervening committed work (`171bf0854`, `64716d394`,
`a4d4bbe4c`) was **preserved untouched** — no rewrite, rebase, revert or
reorder.

The full reconciliation is recorded in
`.factory/acts/DEC-01-C1-source-identity.md`.

---

## 2. Decisive RED / GREEN evidence

### RED (the defects as found in the subject `9e414025f`)

| Defect | Location | RED observation |
| --- | --- | --- |
| D1 recovery conflation | `agent-runtime.ts` charge boundary | `recovery_injection` was emitted **at the accounting-charge boundary**; `injectionOutcome` / `modelRequestId` were declared in the record type but **never populated anywhere** — the type admitted a distinction the runtime never made. |
| D2 terminal conflation | `buildExecutionStagnationTerminalEvidence` | `stagnationTerminalEvaluation = "recovery_exhausted"` and `stagnationTerminalOutcome = "applied"` were emitted as **unconditional literals at the abort-REQUEST boundary**, before the run's terminal disposition was committed. |
| D3 causal joins | record type vs runtime | `roundSeq` / `nextRoundSeq` were **declared but never assigned** — the causal chain rested on chronology alone. |
| D4 export privacy | `projectStagnationDecisionHistory` | the nested `stopReason` accepted **ANY non-empty string up to 128 characters**. |
| D5 evidence conservation | projection + history | the effective policy fields were dropped; the byte bound was an unlabelled estimate; append failures were counted nowhere; the request identity was **silently dropped** by an identity rule that did not declare the key. |

### GREEN (the corrected subject)

| Gate | Command | Result |
| --- | --- | --- |
| agents focused suites | `bun run test` in `sdk/packages/agents` (5 DEC-01 suites) | **5 files passed, 16 tests passed** |
| vscode focused suites | `bunx vitest run` in `apps/vscode` (composition, privacy, incumbent export) | **3 files passed, 8 tests passed** |
| shared typecheck | `bun run --cwd sdk/packages/shared typecheck` | **clean** |
| agents typecheck | `bun run --cwd sdk/packages/agents typecheck` | **clean** |
| vscode typecheck | `bun run check-types` in `apps/vscode` | **clean** (0 `error TS`) |
| vscode lint | `bun run lint` in `apps/vscode` | **clean** (3922 files, no findings) |
| dogfood conservation | `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` | **OK** — 6 runtime capability switches inventoried; every one enabled in the dogfood profile or carrying an explicit, justified exclusion |

The results are bound to the committed subject recorded in §7 — not to an
unbound or invalid gate summary.

---

## 3. Archive-derived causal interpretation

The primary GREEN witness executes the deterministic trajectory through
**REAL AgentRuntime → actual decision and accounting boundaries → recovery
request assembly → actual terminal outcome → incumbent MBT capture →
incumbent incident ZIP writer → decompressed exported artifact → independent
causal interpretation**, and **reads back the actual archive** (read with
the system `unzip`), never the in-memory payload.

The reader answers the DEC-01 causal questions **using only exported facts**,
and every link is resolved by an **explicit identity reference** carried by
the export — never by chronology:

| Question | Exported fact that answers it |
| --- | --- |
| Which policy did the evaluator consume? | `stagnationUnproductiveRoundThreshold` / `stagnationMaxRecoveryInstructions` / `stagnationMaxTotalRecoveryInstructions` |
| Was there a REAL recovery charge, and what caused it? | `recovery_charge` records, each with `roundSeq` → the `recovery_evaluation` that admitted it, and that evaluation's `roundSeq` → the `round_observation` whose verdict produced it; each also carries a DISTINCT run-unique `recoveryAttemptRef` |
| Did the instruction actually reach an assembled request? | `recovery_injection` records with `injectionOutcome: "injected"`, `chargeSeq` → the charge, the SAME `recoveryAttemptRef`, and the real `modelRequestId` |
| Was progress accepted after the recovery? | `progress_acceptance` records whose `roundSeq` resolves to a `round_observation` carrying the SAME verdict |
| Was a nonzero run allowance retained across an episode reset? | a `round_observation` with transition `episode_reset_run_preserved`: `episodeInstructionsAfter = 0`, `runInstructionsBefore = runInstructionsAfter`, `runInstructionsAfter ≥ 1` |
| Did the recovery really exhaust, and was the stop applied? | `terminal_evaluation` (`recovery_exhausted`) joined by `terminalEvaluationSeq` to the `terminal_application` (`applied`) |

**The truncated-history variant** uses a 400-round productive trajectory
followed by 40 genuine stagnation rounds, so the REAL runtime's history
really overflows. It proves that the missing evidence **remains unknown**:
the truncation is disclosed, the **evicted range is named**
(`droppedFromSeq` / `droppedToSeq`), the missing evidence is reported as
missing (never inferred away), and a link whose predecessor was EVICTED
resolves to **unknown** rather than a fabricated join.

---

## 4. Actual coverage and remaining unavailable links

### Covered, with an executable witness

* Recovery evaluation → accounting charge → assembled request → terminal
  evaluation → requested stop → applied outcome, all joined **by identity**.
* Consumed tool classification → round verdict → accepted progress → accounting.
* The unrelated-stop-reason path (a REAL non-stagnation controlled stop
  through the production observation-capacity authority — not a negative
  control): the stagnation evaluation is reported **unavailable** and no
  stagnation fact is attributed to a foreign decision.
* The sensitive-text projection path (a short arbitrary sentinel is DROPPED).
* The capture-failure path (the incumbent throwing-sink witness: the failure
  is isolated from the trajectory).
* Multiple runs on the SAME runtime (the history is run-scoped; the sequence
  numbering restarts).
* Actual runtime history overflow (long productive trajectory, then genuine
  stagnation).

### Remaining unavailable links — stated honestly

1. **Execution epoch at the AgentRuntime boundary.** The AgentRuntime
   exposes no authoritative host-side execution-epoch mapping, so no epoch
   is claimed. This link remains **explicitly unavailable**; it was not
   invented.
2. **The applied outcome for a hook-raised stop** (authority
   `runtime_hook`). That path's disposition is not committed by the run
   loop's terminal boundary in the same way, so it reports the requested
   outcome at the request boundary rather than a committed one.
3. **The append-failure counter in a non-zero state.** The runtime's append
   path does not fail, so the failure branch is established by construction
   and by the disclosure contract rather than by an executed failure. The
   count is disclosed as `0` in the executed witnesses.
4. **The truncated-history variant's unresolvable-charge count.** The
   retained window still contains every evaluation the retained charges
   reference, so the witness proves the evicted range is named and the
   missing evidence is reported missing, rather than asserting that
   retained charges are unresolvable.

---

## 5. Semantic neutrality

The capture is **observational**: it never writes to any counter the
decision consumes, never alters the recovery accounting, the instruction
text, the scheduling or the request content.

The incumbent neutrality witness (agents suite, Witness G) remains green and
is the binding evidence: the **same** deterministic trajectory run three
ways — capture ENABLED, capture DISABLED, and capture FAILING (the sink
throws on every observation) — produces an **IDENTICAL**
production-observable fingerprint over

* the tool outcomes,
* the assembled request count,
* the recovery instructions the model actually received,
* the run's terminal disposition.

The only permitted difference is the telemetry evidence itself.

The correction added **no** new authority, **no** new capture mode and
**no** second telemetry subsystem: the applied outcome rides the incumbent
abort-observation channel, the decision history rides the incumbent
recorder, and the export rides the incumbent projection.

---

## 6. Actual measured capture / export volume

Measured by the composition witness against the REAL produced archive
(the numbers are from the executed witness, not an estimate):

| Trajectory | Exported ZIP size | Decompressed `evidence-model-behavior-trace.jsonl` |
| --- | --- | --- |
| Primary GREEN (recovery + progress + exhaustion) | **16 789 bytes** | **65 116 bytes** |
| Truncated-history variant (400 productive + 40 stagnant rounds) | **55 646 bytes** | **981 145 bytes** |

The history's own retained volume is reported by the runtime as
`stagnationDecisionHistoryRetainedBytes` together with
`stagnationDecisionHistoryRetainedBytesIsEstimate: true` — the byte bound
is enforced against the **same** estimate that is reported, so the
byte-bound claim and the measured volume cannot disagree, and no reader can
mistake the estimate for an exact byte count.

**Timing evidence available:** the focused agents suites complete in
~1.0 s (16 tests), the focused vscode suites in ~3.2 s (8 tests), of which
the two composition witnesses are ~380 ms and ~360 ms respectively. No new
benchmark framework was introduced, and no benchmark numbers are claimed
beyond these observed wall-clock times.

---

## 7. Exact committed source identity

The bounded correction was committed as:

```
7e646869cf0cb2b308839bb61f209c8aeb260b76
ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1): correct the evidence-conservation defects
```

| Property | Value |
| --- | --- |
| **Exact final HEAD** | `7e646869cf0cb2b308839bb61f209c8aeb260b76` |
| Parent (the reviewed subject) | `9e414025fa615615c3c4d557c96b75d1f8da9249` |
| Delta | 13 files changed, 3 289 insertions(+), 41 deletions(-) |
| Working tree after commit | clean — `git status --short` empty |

Every gate result in §2 was **re-executed against this committed subject**
(not against an unbound pre-commit working tree): the agents focused suites
(5 files / 16 tests, 1.16 s) and the vscode focused suites (3 files / 8
tests, 3.29 s) both PASS against `7e646869c`.

**Protected stash conservation:** both protected stashes are present and
untouched by this cycle — `stash@{0}: On main: daf01-wip` and
`stash@{1}: WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02…`.
Neither was checked out, applied, diffed against, popped or dropped; they
were only ever listed. The commit's own pre-commit tooling created and
removed its own temporary stash (`5b16672c6`) and left no residue.

**Unexpected tracked dirt:** none. The only tracked modifications present
at the start of this cycle were this correction's own in-flight edits; no
third-party or unrelated tracked change was found, and none was cleaned
away, stashed or silently discarded.
