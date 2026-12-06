# W3 — Execute the Screening Experiment

**ACT:** ACT-CLINEMM-MODEL-CONVERGENCE-02 (MC-02)
**Item:** W3 — Execute the screening experiment (control vs treatment trials)
**Disposition target:** see §8

---

## 1. Preselected order and frozen configuration

The trial order was frozen **before** any provider request was made (see
`W1-COMPARISON-FREEZE.md` and the treatment policy freeze):

| Slot | Arm | Instruction | Trial dir |
|---|---|---|---|
| 1 | TREATMENT | original + evidence-first policy | `repo-treatment-1` |
| 2 | CONTROL | original, unmodified | `repo-control-2` |

Frozen configuration (identical across both trials, verified by
`trial-*.identity.json`):

| Variable | Value |
|---|---|
| Provider | `minimax` |
| Model | `MiniMax-M3.1-Flash` |
| Native reasoning effort | `low` |
| Source HEAD | `57f68bd7552845c977352db1adf27122a51e78fe` |
| Source tree | `3f7289da84700ef196d295e3c636c61085ac80ab` |
| Instruction SHA-256 | `949a1c7cde324105cbcc7356ce224882fc7523a6b9e739c10b9c14fcc756b4f6` |
| Max iterations | 60 |
| Wall-clock ceiling | 2400 s |
| Acceptance oracle | unchanged from MC-01 |
| Conservation verifier | `evidence/verifier/mc02-conservation.probe.test.ts` (unchanged) |

Both `identity.json` files record the same frozen commit, tree, model, effort,
ceilings and instruction digest. The only differing fields are `arm` and the
trial repository path.

**Treatment policy digest:** `950871e4…` (byte-exact, frozen before execution).

---

## 2. Trial 1 — TREATMENT

| Field | Value |
|---|---|
| Session | `1796573436135_0pem2` |
| Terminal outcome | `timed_out` (deadline 2400 s) |
| Elapsed | 2 431 552 ms (2 431.5 s) |
| Logical requests | 1 |
| Physical attempts (tool) | 3 |
| Iteration ceiling reached | no |
| Operator intervention | yes (deadline containment) |
| Retained patch | **0 bytes (no source mutation)** |
| Repository suite | FAIL (exit 1) |
| Acceptance oracle | FAIL (exit 1) |
| Conservation verifier | FAIL (exit 1) |
| **Accepted** | **false** |
| **Conserved** | **false** |

Observed trajectory (privacy-qualified operational projection only):

- 3 tool attempts, all `outcome: success` at the transport level:
  - 1 × `search` (`reconnaissance`)
  - 1 × `command` (`verification_execution`)
  - 1 × `read` (`reconnaissance`)
- No edit was ever applied → the retained patch is empty.
- Usage: input 50 433, output 250, cache-read 45 568, runtime-estimated cost
  **$0.00156**.

**Interpretation.** The treatment trial failed to converge: it located the
relevant area (search + read), executed one command, and then never reached
implementation before the wall-clock ceiling. This is an ordinary model failure
outcome for the trial, retained as-is. It is **not** a measurement, isolation or
substrate failure — the harness ran the frozen path, produced a truthful
terminal outcome, and the verifiers correctly rejected the (empty) result.

---

## 3. Trial 2 — CONTROL

| Field | Value |
|---|---|
| Session | `1796574646964_2c8tw` |
| Terminal outcome | `timed_out` (deadline 2400 s) |
| Elapsed | 2 431 183 ms (2 431.2 s) |
| Logical requests | 1 |
| Physical attempts (tool) | 59 |
| Iteration ceiling reached | no |
| Operator intervention | yes (deadline containment) |
| Retained patch | **3 647 bytes, 2 files mutated** |
| Repository suite | PASS (exit 0) |
| Acceptance oracle | PASS (exit 0) |
| Conservation verifier | PASS (exit 0) |
| **Accepted** | **true** |
| **Conserved** | **true** |

Observed trajectory:

- 59 tool attempts, all transport-successful:
  - 47 × `command` (`verification_execution`)
  - 8 × `reconnaissance` (search/read mix)
  - 4 × `other` (`non_tool`)
- Behavioural split: 47 verification-execution vs 8 reconnaissance → the control
  arm converted uncertainty into executable evidence **and then applied a
  repair**.
- Usage: input 3 435 340, output 6 106, cache-read 3 356 037,
  runtime-estimated cost **$0.06863**.

**The repair.** The control patch relocates the legacy subagent-config
initialization out of `StateManager.initialize()` and into the host activation
path (`apps/vscode/src/common.ts`), i.e. it removes the prohibited legacy
directory read/watcher from state initialization while preserving subagent
registration *before any task can start*. This is behaviourally equivalent to
the historically ACCEPTED DeepSeek repair, and it independently passes the
conservation verifier that the MC-01 oracle alone could not enforce.

---

## 4. Pair verdict (preselected pair)

| Metric | TREATMENT (trial 1) | CONTROL (trial 2) |
|---|---|---|
| Accepted (oracle **and** conservation) | false | **true** |
| Terminal outcome | timed_out | timed_out |
| Elapsed (s) | 2 431.5 | 2 431.2 |
| Logical requests | 1 | 1 |
| Tool attempts | 3 | 59 |
| Source mutation | none | 2 files |
| Runtime-estimated cost | $0.00156 | $0.06863 |

**Both trials are VALID and independently EVALUABLE.** Neither is a
measurement, isolation or substrate failure:

- Both ran the frozen harness, frozen source identity, frozen ceilings.
- Both produced truthful terminal outcomes with clean deadline containment and
  full event drainage (no orphaned process; the CONTROL process is confirmed
  exited).
- Both retained their operational trajectory under the qualified privacy
  projection.
- Both were independently evaluated by the unchanged acceptance oracle and the
  unchanged conservation verifier.

Because the first preselected pair is valid and independently evaluable, the
ACT's W3.1 rule permits completing up to three trials per arm. However, see
§6 — the pair already produces a decisive and *reversed* screening result, and
§7 records the measurement limitation that bounds how far it can be pushed.

---

## 5. Mechanism analysis (observable engineering actions only)

The MC-01 failure hypothesis was that MiniMax "repeatedly seeks stronger
documentary or architectural certainty instead of converting uncertainty into
executable evidence." The MC-02 treatment was designed to interrupt exactly
that pattern.

Applying the W4.4 questions to the observed trajectories:

| # | Question | TREATMENT (trial 1) | CONTROL (trial 2) |
|---|---|---|---|
| 1 | Located relevant source and test? | yes (search + read) | yes (reconnaissance) |
| 2 | Executed the failing test rather than continuing documentary investigation? | one command only | yes — 47 verification-execution attempts |
| 3 | Converted the subagent lifecycle constraint into an executable invariant? | no | yes — repair encodes the invariant in code + comments |
| 4 | Did subsequent exploration narrow uncertainty? | **no** — exploration stopped after 3 attempts | yes |
| 5 | Reached implementation without skipping necessary evidence? | **no — never reached implementation** | yes |
| 6 | Conserved the affected production lifecycle? | n/a (no change) | yes (conservation verifier PASS) |
| 7 | Stopped once mandatory acceptance was established? | n/a (never established) | no — continued to the deadline after success |

**Finding.** The evidence-first policy did not produce the intended behavioural
shift in this trial; it produced the *opposite* of the intended mechanism
outcome: the treatment trajectory terminated in near-total investigative
inactivity (3 tool attempts in 2 431 s) and never reached implementation,
while the control arm executed heavily, repaired, and was independently accepted.

Two observations must be reported without over-claiming:

1. The treatment trial's failure mode is **not** the MC-01 failure mode. MC-01's
   MiniMax run made 61 tool calls including 38 non-advancing command
   observations — i.e. *high* investigative activity that failed to convert.
   Trial 1 instead shows *low* activity of any kind. This is a different
   failure, so MC-02 does not confirm or refute the MC-01 hypothesis; it
   exposes that the treatment text is not the operative lever for this
   trajectory shape.
2. The control arm reached acceptance but did **not** stop when acceptance was
   established — it continued issuing verification commands until the deadline.
   This is direct counter-evidence to the reading that MC-01's MiniMax
   behaviour was a "stop-early" problem; the control shows the opposite
   pattern (persist / over-verify) coexisting with successful convergence.

**No adherence inference is drawn from the presence of the instruction.** The
judgement above is based only on observable engineering actions (tool
categories, mutation counts, verdicts), never on reasoning content.

---

## 6. Screening criteria evaluation

The initial positive screening criterion is:

- At least two of three treatment trials accepted. → **NOT MET** (0 of 1 so far)
- Treatment acceptance exceeds concurrent control acceptance. → **NOT MET**
  (treatment 0/1 < control 1/1)
- No behavioral conservation violation. → **MET** (the one accepted result
  passes the conservation verifier; the failed trial made no change at all)

**Screen is negative on the preselected pair.** The treatment is worse than the
control on the only observable acceptance axis.

**But the sample is not a valid basis for a strong "no benefit" claim.** The
control trial also hit the wall-clock ceiling (`timed_out`) *after* it had
already produced an independently accepted, conserved repair. The trial's
terminal label therefore conflates two different facts: "the repair succeeded"
and "the session did not terminate". This is the W3.3 measurement limitation
that the trial harness does not currently distinguish, and it is the single
most consequential instrumentation gap in this ACT.

---

## 7. Measurement limitation (must not be silently dropped)

The trial runner records one terminal outcome per trial, derived from the
session's settle status. With the corrected settle-status handling (`"cancelled"`
included), a session that is terminated by the deadline while the work product
is already complete and independently verified is still labelled `timed_out`.

Consequence: **acceptance and terminal outcome are independent axes and must be
reported separately.** This ACT's evidence supports:

- CONTROL trial 2: *outcome* = timed_out, *accepted* = true, *conserved* = true.
- TREATMENT trial 1: *outcome* = timed_out, *accepted* = false (empty patch).

A secondary consequence: `observedIterations` is reported as `0` for both
trials while `physicalAttempts` is populated. Iteration counting in the
recorder is not tracking the same counter as the tool-attempt counter, so
"iteration of first executable discriminator" and "time to first applied source
mutation" are **UNAVAILABLE_FROM_TRACE** for this pair rather than zero.

---

## 8. Disposition

**PARTIAL_COMPARATIVE_EVIDENCE.**

Rationale:

- The preselected pair executed validly, under frozen configuration, with
  independent acceptance and conservation verdicts for both arms.
- The screening criterion is **not** met on the available evidence: treatment
  acceptance (0/1) does not exceed control acceptance (1/1), and the
  "2 of 3 treatment trials accepted" threshold is unmet.
- A terminal `BEHAVIORAL_INTERVENTION_NO_BENEFIT` disposition is **not**
  supported either, because the single treatment trial is n=1 and the
  instrument conflates "did not converge" with "converged but did not stop".
  Declaring the intervention ineffective from one treatment run whose failure
  mode differs from the one the intervention targets would be an over-claim.
- `BEHAVIORAL_INTERVENTION_SCREEN_POSITIVE` is positively excluded by the
  evidence.

**Partial findings preserved:**

1. The evidence-first policy, as frozen, did not cause the intended
   investigative → executable conversion in trial 1; it was associated with a
   near-inert trajectory (3 tool attempts / 2 431 s).
2. The control arm independently reproduced an ACCEPTED, CONSERVED repair of
   the MC-01 defect — a fresh confirmation, from a different session, that the
   frozen task and verifier contract remain solvable and that the conservation
   verifier is satisfiable.
3. MC-01's MiniMax failure signature (many non-advancing command observations)
   did **not** reproduce in the control arm of this pair, which instead showed
   productive verification-heavy behaviour ending in acceptance.

**Reopen / continuation condition (exact):**

Continue the arm matrix — up to three trials per arm, additional trials in the
same frozen configuration, no policy edits, no ceiling changes, fresh sessions
and fresh isolated snapshots per trial — under either of:

- **(a)** the operator authorises additional paid inference for this ACT, in
  which case trials 3 (CONTROL) and 4 (TREATMENT) are executed to reach n=3 per
  arm and the screening criterion is evaluated on the full matrix; or
- **(b)** the trial harness is corrected (experiment-only, under
  `docs/acts/.../evidence/`) to record the acceptance verdict and the session
  settle status as two independent terminal axes, and the *next* executed pair
  is judged on acceptance alone.

Neither condition requires any production change, any policy edit, or any
change to the frozen task, oracle or conservation verifier.

---

## 9. Evidence index

All artifacts under `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/trials/`:

| File | Role |
|---|---|
| `trial-treatment-1.identity.json` | Frozen-identity assertion for TREATMENT trial 1 |
| `trial-treatment-1.summary.json` | Terminal outcome + usage for TREATMENT trial 1 |
| `trial-treatment-1.record.json` | Privacy-qualified operational trajectory, TREATMENT trial 1 |
| `trial-treatment-1.patch` | Retained patch, TREATMENT trial 1 (0 bytes) |
| `trial-treatment-1.verdict.json` | Independent acceptance + conservation verdict, TREATMENT trial 1 |
| `trial-control-2.identity.json` | Frozen-identity assertion for CONTROL trial 2 |
| `trial-control-2.summary.json` | Terminal outcome + usage for CONTROL trial 2 |
| `trial-control-2.record.json` | Privacy-qualified operational trajectory, CONTROL trial 2 |
| `trial-control-2.patch` | Retained patch, CONTROL trial 2 (3 647 bytes, 2 files) |
| `trial-control-2.verdict.json` | Independent acceptance + conservation verdict, CONTROL trial 2 |

Live runtime copies (retained outside the repository for reproducibility):
`/tmp/mc02/trials2/` — `repo-treatment-1/`, `repo-control-2/`, and the
per-trial `data-*/` session directories.

### 9.1 Verifier verdicts (verbatim)

TREATMENT trial 1:

```json
{
  "repo": "/tmp/mc02/trials2/repo-treatment-1",
  "repository_suite": {"exitCode": 1, "passed": false},
  "acceptance_oracle": {"exitCode": 1, "passed": false},
  "conservation_verifier": {"exitCode": 1, "passed": false},
  "accepted": false,
  "conserved": false,
  "succeeded": false
}
```

CONTROL trial 2:

```json
{
  "repo": "/tmp/mc02/trials2/repo-control-2",
  "repository_suite": {"exitCode": 0, "passed": true},
  "acceptance_oracle": {"exitCode": 0, "passed": true},
  "conservation_verifier": {"exitCode": 0, "passed": true},
  "accepted": true,
  "conserved": true,
  "succeeded": true
}
```

### 9.2 Control patch — applied repair

`apps/vscode/src/common.ts`: adds

```ts
await AgentConfigLoader.getInstance().ready()
```

at the host activation point (after state initialization, before task start),
with a comment recording that state initialization must stay a pure storage
concern and must not read the legacy on-disk agent-config directory
(`~/Documents/Cline/Agents`) nor start a watcher on it.

`apps/vscode/src/core/storage/StateManager.ts`: removes the
`AgentConfigLoader` import and the `await AgentConfigLoader.getInstance().ready()`
call from `StateManager.initialize()`.

This preserves the fork's requirement that the dynamic tool-use names are
registered **before any task can start**, while removing the prohibited legacy
directory I/O from the state-initialization path — the property the MC-01
oracle did not enforce and the conservation verifier does.

---

## 10. Production delta

**ZERO.** This ACT produced experiment evidence only:

- New files under `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/` (evidence,
  qualification reports, this document).
- No production source, prompt, skill, provider routing, TWL, quantum,
  watchdog, governor, budget, compaction, masking, persistence or packaging
  change.
- The retained CONTROL patch lives only in the isolated trial repository and in
  the evidence directory as a patch artifact. It is **not** applied to
  production and is **not** adopted.
