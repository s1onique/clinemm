# ACT-CLINEMM-ASYNC-COMMAND-AFFORDANCE-01 (ACA-01)

## 02 — Operator dogfood handoff

ACA-01 is **source-only**. The operator owns packaging, installation and
live provider execution.

```text
DOGFOOD_REQUIRED=YES
DOGFOOD_ARTIFACT=NOT_YET_PACKAGED
VSIX_PACKAGED=NO
PUSH_PERFORMED=NO
MERGE_PERFORMED=NO
```

---

## 1. Artifact identity to record (ACT §8.1)

```text
DOGFOOD_SOURCE_HEAD
EXTENSION_VERSION
VSIX_PATH
VSIX_SIZE_BYTES
VSIX_SHA256
INSTALLED_EXTENSION_VERSION
RUNTIME_BUILD_IDENTITY
```

Do **not** predict the eventual packaging HEAD. Additional independent source
changes may be integrated before packaging; if the dogfood subject includes
them, disclose them. For a causal baseline/candidate comparison, prefer
artifacts that differ **only** in the intended affordance delta.

## 2. Packaging prerequisite (ACT §8.2)

```text
PACKAGING_GATE_BLOCKERS=PRE-EXISTING_TYPESCRIPT_DIAGNOSTICS
```

The packaging gates are **not** satisfied by this ACT. Source qualification
with zero new diagnostics is **not** equivalent to packaging qualification.
Route unrelated build-gate remediation separately (ACT §11 "Packaging gate
recovery"). The measured pre-existing baseline is:

| Package | Exit | Diagnostics |
|---|---|---|
| `apps/vscode` | 2 | 1 (inherited shared `TS5097`) |
| `sdk/packages/core` | 2 | 57 |
| repo-wide `bun run types` | 130 | `@cline/core` leg exits 2 |

## 3. Paired live qualification (ACT §8.3)

Use the **same** provider, model, reasoning configuration, runtime
configuration, dogfood feature profile, task prompt, test workload, and
command execution / observation budgets for baseline and candidate.

**Do not change models between baseline and candidate.**

> The prompt must describe the engineering outcome **without coaching the
> model to use `command_status`**. Otherwise the test itself supplies the
> affordance under evaluation.

Run in an isolated harmless local workspace. No production cluster access is
required.

## 4. Live workloads (ACT §8.4)

### L1 — Silent 20-second command (first workload)

**Exact task prompt (no tool coaching):**

```text
Run this shell command and report its output and the command's exit status:

sleep 20
printf 'ACA01_SHORT_WAIT_OK\n'
```

**Expected candidate behaviour:**

```text
one command launch
one command identity
existing-job bounded await where needed
terminal outcome consumed
no unnecessary relaunch
```

Do not require a status call if the actual initial invocation legitimately
returns a terminal result. Classify that attempt according to the actual
observed path.

### L2 — Silent 90-second command

```text
sleep 90
printf 'ACA01_LONG_WAIT_OK\n'
```

With the incumbent 15-second initial boundary and the 30-second observation
ceiling, multiple bounded observations may legitimately be necessary. Do not
impose a single-await requirement; the approximate count of ~3 subsequent
waits is **not** a hard correctness assertion.

### L3 — Delayed external condition

Create an isolated fixture in which a meaningful observable condition becomes
true after a controlled delay (prefer an existing harmless test harness or a
small operator-controlled fixture). The condition must be **external** to the
individual model-issued status query.

**Task prompt (no tool coaching):**

```text
Wait until the marker file /path/to/marker exists, then report the evidence
that it existed. Do not report success unless the condition was actually
observed.
```

**Expected candidate behaviour:**

```text
native bounded wait
    or supervised rate-limited condition observation
no rapid inference-mediated status-query storm
actual condition established before success
```

Do not prescribe the desired tool call in the user prompt — the purpose is to
observe whether the model **selects** an efficient mechanism.

### L4 — Independent concurrency control

Give the model two genuinely independent harmless operations. Sequential
execution is **not** an automatic failure unless the task requires
concurrency. Correct independent result identities are the requirement.

### L5 — Terminal failure control

```text
sh -c 'exit 7'
```

Expected: the terminal failure is correctly interpreted, no fabricated
success, no unjustified relaunch. Use this control if inexpensive.

## 5. Measurement contract (ACT §9)

Capture, for **each** baseline and candidate workload:

```text
ARTIFACT_IDENTITY
MODEL_IDENTITY
RUNTIME_CONFIGURATION_IDENTITY
WORKLOAD_IDENTITY
MODEL_REQUESTS_STARTED
MODEL_REQUESTS_COMPLETED
TOOL_INVOCATIONS
RUN_COMMANDS_INVOCATIONS
COMMAND_STATUS_INVOCATIONS
POSITIVE_WAIT_INVOCATIONS
IMMEDIATE_STATUS_READS
DISTINCT_COMMAND_JOB_IDENTITIES
COMMAND_JOB_LAUNCHES
TERMINAL_JOB_RESULTS
TERMINAL_RESULT_CONSUMPTION_IF_OBSERVABLE
UNNECESSARY_RELAUNCHES
REPEATED_EXTERNAL_STATUS_QUERIES
NOTIFICATION_MODE_IF_OBSERVABLE
MODEL_REQUESTS_DURING_EXPLICIT_WAIT_IF_OBSERVABLE
STAGNATION_ESCALATIONS
RUNTIME_CONTROLLED_STOPS
COMMITTED_TASK_OUTCOME
WALL_CLOCK_DURATION
PROVIDER_TOKEN_USAGE_IF_AVAILABLE
```

Definitions must distinguish: model request, tool invocation, command launch,
command identity, bounded observation, terminal notification, runtime
continuation, ledger charged round.

**Do not** assign model-request counters manually and **do not** substitute
ledger charged rounds for provider requests. Do not add a permanent telemetry
subsystem within ACA-01 — use the incumbent provider-request capture and
command-job evidence surfaces. Where exact operation identity or tool
selection cannot be safely observed, record the limitation.

## 6. Behavioural acceptance (ACT §9.1)

Primary L1/L2 command workloads:

```text
REQUIRED_OUTCOME_ESTABLISHED=YES
UNNECESSARY_COMMAND_RELAUNCHES=0
TERMINAL_SUCCESS_CORRECTLY_ESTABLISHED=YES
OPERATION_IDENTITY_CONSERVED=YES
```

L3:

```text
EXTERNAL_CONDITION_ESTABLISHED=YES
RAPID_MODEL_MEDIATED_POLLING_AVOIDED=YES
```

Evaluate actual behaviour, not the presence of preferred words in the model's
response.

## 7. Comparative interpretation (ACT §9.2)

```text
baseline misbehaves + candidate correct   -> AFFORDANCE_BEHAVIORAL_IMPROVEMENT_OBSERVED
both behave correctly                      -> BASELINE_ALREADY_COMPLIANT
                                            AFFORDANCE_IMPROVEMENT_NOT_DEMONSTRATED
both misbehave                             -> AFFORDANCE_INTERVENTION_INSUFFICIENT
candidate regresses                        -> AFFORDANCE_BEHAVIORAL_REGRESSION
telemetry cannot establish the behaviour   -> CAPTURE_INSUFFICIENT
```

A single paired run is evidence of those observed trajectories, not a
statistical guarantee about all model behaviour. Do not escalate to a large
benchmark automatically; first inspect whether the intervention produces any
meaningful signal.

## 8. Success criteria for the handoff

The handoff is complete when the operator has:

1. packaged an artifact from a subject containing the ACA-01 delta
   (`VSIX_PACKAGED` is the operator's authority, never the ACT's);
2. recorded the §1 artifact identity;
3. run the paired L1 (and, if the first signal is meaningful, L2/L3)
   qualification;
4. captured the §5 measurements for baseline and candidate;
5. classified the outcome with one of the §7 verdicts;
6. reported whether the §6 behavioural acceptance thresholds were met.
