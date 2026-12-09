# ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — OPERATOR LIVE-QUALIFICATION HANDOFF

**STATUS:** `NOT_EXECUTED_OPERATOR_HANDOFF`

Live qualification is NOT part of source qualification. The source is
qualified; the LIVE behaviour must be observed by the operator on a manually
built and installed artifact.

```
VSIX_BUILD=NOT_EXECUTED_OPERATOR_OWNED
VSIX_PACKAGING=NOT_EXECUTED_OPERATOR_OWNED
GUI_DOGFOOD=NOT_EXECUTED_OPERATOR_OWNED
LIVE_QUALIFICATION=NOT_EXECUTED_OPERATOR_HANDOFF
```

## 1. Build the artifact (operator-owned)

```
bun run vscode:prepublish          # the canonical source-qualification gate
# then the operator's normal VSIX packaging step
```

Record the LIVE identity with the incumbent provenance mechanism:

```
DOGFOOD_SOURCE_HEAD=
EXTENSION_VERSION=
ARTIFACT_PATH=
ARTIFACT_BYTES=
ARTIFACT_SHA256=
INSTALLED_VERSION=
RUNTIME_INSTANCE_ID=
```

The source-qualified ACT must NOT invent these values.

## 2. The legitimate reconnaissance witness

Run a bounded task that requires genuine source reconnaissance — a suitable
continuation of `ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE`, or an
equivalent segment.

Observe:

| Observation | Expected |
|---|---|
| Progress through the previously problematic inspection sequence | the run CONTINUES while each inspection establishes a NEW observation, up to the finite novelty allowance for the current attempt |
| Recovery interventions | at most the incumbent allowance (episode 2 / run ceiling 4) |
| An unjustified stagnation stop | **MUST NOT occur** |
| Reaching the intended executable evidence boundary | the run REACHES it |
| Independent limits | remain effective (a productive run can still exhaust a resource budget) |

**Classification discipline.** If the task continues without reaching the
historical decision condition, classify it as
`LIVE_CONTROL_QUALIFIED_INCIDENT_PENDING` — NOT as a qualified incident.
Do not claim the historical failure was eliminated merely because a different
workload completed.

**And do not read continued execution as evidence of progress.** The run
continuing means only that each inspection established a NEW observation
within the finite allowance for the current attempt. It does NOT mean the
reconnaissance was advancing toward the objective — that judgement is not
observable and is not claimed. If the live workload keeps producing new but
irrelevant content, the bounded terminal stop is the expected outcome, not a
regression.

## 3. The genuine-stagnation control

Use a safe, bounded controlled workload that exhibits genuine repetitive
execution — the same inspection repeated, or the same command re-issued.

Confirm that the modified mechanism retains bounded stop behaviour:

```
stopAuthority=terminal_authority
stopReason=execution_stagnation_recovery_exhausted
```

Prefer an existing operator-approved harness or lab control. Do not
deliberately waste an unbounded live provider budget.

## 4. What to capture

The incumbent model-behaviour trace already discloses the decision facts. For
the terminal stop, confirm these fields:

```
stagnationUnproductiveRounds
stagnationEpisodeInstructionsInjected
stagnationRunInstructionsInjected
stagnationLastRoundProductivity
stagnationAuthorizedInterventionReachable
```

No new observability is required. Do NOT add a second stagnation flight
recorder.

## 5. Live outcome classifications

```
LIVE_QUALIFIED
LIVE_CONTROL_QUALIFIED_INCIDENT_PENDING
LIVE_CAPTURE_INSUFFICIENT
LIVE_REGRESSION_OBSERVED
NOT_EXECUTED_OPERATOR_HANDOFF
```

## 6. The live discriminator, stated plainly

The runtime now distinguishes these two cases by the OBSERVATION, not by the
argument and not by activity:

| Live behaviour | Runtime reading |
|---|---|
| Each inspection returns genuinely NEW content | a NOVELTY GRACE — the streak discharges, the run continues, until the finite novelty allowance for the current attempt is spent |
| Each inspection returns the SAME content | repetition — the streak climbs, the run reaches the bounded stop |

A live reconnaissance that keeps re-reading the SAME unchanged files is
correctly charged to the stagnation streak and WILL reach the bounded stop.
That is not a regression — it is the incumbent contract applied faithfully.
The distinction is whether the inspection ESTABLISHED anything.

**A novel observation is NOT semantic progress, and the operator must not
read it as such.** The runtime can see only that the observation DIFFERS, not
that it is USEFUL, RELEVANT or ADVANCING toward the objective. A live
inspection that returns new content therefore buys a **finite grace within
the current attempt**, not a claim of progress. The grace is replenished by a
corrective injection and by an incumbent productive transition, and the
run-wide instruction ceiling bounds the corrective injections — and so
transitively the number of attempts and graces — not the number of productive
transitions.

**Therefore a live reconnaissance that keeps producing genuinely NEW but
IRRELEVANT content MUST also reach the bounded terminal stop**, once the
finite novelty allowance is spent. The operator must classify that outcome as
the incumbent contract applied faithfully, NOT as a regression and NOT as
evidence that the reconnaissance was going anywhere.

The historical incident's causality remains **UNPROVEN**: the live
observation establishes the behaviour, not the history.
