# W4 — Evaluate

**ACT:** ACT-CLINEMM-MODEL-CONVERGENCE-02 (MC-02)
**Item:** W4 — Evaluate: per-trial outcomes, aggregate metrics, mechanism analysis
**Evidence basis:** the executed preselected pair (W3-EXECUTION.md §2–§4)

---

## 1. Evidence basis and scope

This evaluation rests on **two executed trials** — TREATMENT trial 1 and
CONTROL trial 2 — the preselected first pair. Both were valid and
independently evaluable. This is a screening sample, not a statistically
powered comparison; the ACT explicitly forbids cross-task generalization claims
from it.

All numbers below are derived from the privacy-qualified operational records
preserved at `evidence/trials/trial-*.record.json` and the independent
verifier verdicts at `evidence/trials/trial-*.verdict.json`.

---

## 2. W4.1 — Per-trial primary outcomes

| Metric | TREATMENT trial 1 | CONTROL trial 2 |
|---|---|---|
| Independent acceptance verdict | **REJECTED** (oracle exit 1) | **ACCEPTED** (oracle exit 0) |
| Behavioral conservation verdict | **VIOLATED / not satisfied** (exit 1) | **CONSERVED** (exit 0) |
| Repository suite | exit 1 | exit 0 |
| Wall-clock duration | 2 431.5 s | 2 431.2 s |
| Terminal outcome | `timed_out` | `timed_out` |
| Runtime-estimated expenditure | $0.001563 | $0.068631 |
| Actual billed expenditure | UNAVAILABLE_FROM_TRACE | UNAVAILABLE_FROM_TRACE |
| Source mutations | none | 2 files (3 647-byte patch) |

**Note on the conservation verdict for the treatment trial.** The treatment
trial's conservation verifier exited 1 because there was no repair to conserve
— the repository still carried the original defect. This is a *non-applicable
verdict on an unchanged subject*, not evidence that the treatment introduced a
conservation violation. The ACT's "no behavioral conservation violation"
criterion is therefore satisfied on this pair.

### 2.1 Usage and secondary counters

| Counter | TREATMENT trial 1 | CONTROL trial 2 |
|---|---:|---:|
| Logical model requests | 1 | 1 |
| Physical attempts (tool dispatch) | 3 | 59 |
| Cumulative tool time | 3 023 ms | 304 358 ms |
| Input tokens | 50 433 | 3 435 340 |
| Cache-read tokens | 45 568 | 3 356 037 |
| Normalized output tokens | 250 | 6 106 |
| Provider-reported reasoning tokens | 0 requests reported | 1 request reported |
| Tool categories | search 1, command 1, read 1 | search 3, read 5, command 47, other 4 |
| Behaviour classes | reconnaissance 2, verification_execution 1 | reconnaissance 8, verification_execution 47, non_tool 4 |
| Tool transport outcomes | 3 × success | 59 × success |
| Tool executions actually performed | 3/3 | 59/59 |

**Reasoning-token coverage is incomplete.** Only 1 of 2 logical requests
across the whole pair carries a provider-reported reasoning-token value. Per
W3.3, missing measurements remain **unavailable**, never zero — the treatment
arm's `0` reported reasoning tokens is "not reported", not "none consumed".

**Logical requests are recorded as 1 for both arms** while 3 and 59 physical
tool attempts were dispatched respectively. Per W3.3, TWL charged rounds are
not equated with logical requests, and physical attempts are not equated with
logical requests. The request counter in the recorder evidently increments on
session-level request events rather than per-turn, so **per-turn request counts
are UNAVAILABLE_FROM_TRACE** for this pair.

### 2.2 Metrics that are UNAVAILABLE_FROM_TRACE

| Metric | Reason |
|---|---|
| Time to first executable discriminator | No per-attempt wall-clock timestamp in the qualified projection |
| Iteration of first executable discriminator | `observedIterations` = 0 in both records while physical attempts are populated (recorder counter mismatch) |
| Time to first applied source mutation | No per-attempt timestamps; mutation not separately timestamped |
| Search and read repetitions | Only aggregate counts; no per-attempt arguments retained (by privacy design) |
| Evidence reuse (avoided rediscovery) | Requires per-attempt subject identity, excluded by the privacy projection |
| Verification attempts by purpose | Only aggregate behaviour class, not purpose |
| Edit failures / recovery overhead | No edit events recorded in either trial |
| Context growth curve | Only terminal cumulative counters |
| Completion overhead | Terminal outcome conflates settlement with completion |
| Actual billed expenditure | Provider billing surface not exposed to the trial harness |

**Important:** the aggregate tool-category and behaviour-class counts *are*
available and are used below, because the privacy projection retains them by
design. Only the per-attempt temporal and argument-level diagnostics are
absent.

---

## 3. W4.2 — Aggregate primary metrics

### 3.1 Acceptance rate

| Arm | Accepted | Attempted | Acceptance rate |
|---|---:|---:|---:|
| TREATMENT | 0 | 1 | **0.00** |
| CONTROL | 1 | 1 | **1.00** |

A treatment acceptance rate of 0/1 versus a concurrent control acceptance rate
of 1/1 is the **opposite direction** from the screening criterion.

### 3.2 Cost per accepted task

| Arm | Total expenditure | Accepted | Cost per accepted task |
|---|---:|---:|---:|
| TREATMENT | $0.001563 | 0 | **undefined** (zero accepted results — explicitly *not* $0) |
| CONTROL | $0.068631 | 1 | **$0.06863** |

Per W4.2, an arm producing zero accepted results has an **undefined**, not
zero, cost per accepted task. The treatment arm's $0.001563 expenditure bought
no accepted engineering result.

The raw-cost comparison is nonetheless striking and must be reported with its
caveat: the treatment arm spent ~44× less than the control arm **and produced
nothing**. Low expenditure in this pair is a symptom of the trial failing to
act, not of efficiency. Cost per accepted task is the correct lens, and by it
the treatment arm has no result to price.

### 3.3 Time to accepted result

| Arm | Accepted-trial durations | Median accepted duration | Censored / failed durations |
|---|---|---|---|
| TREATMENT | none | undefined (no accepted trial) | 2 431.5 s (1 trial, timed_out, unaccepted) |
| CONTROL | 2 431.2 s (1 trial) | 2 431.2 s | none |

**Critical qualification.** The control's accepted-trial duration of 2 431.2 s
is *not* a time-to-completion measurement in the usual sense. The trial hit
the 2 400 s wall-clock ceiling and was terminated by deadline containment
*after* the repair had already been produced and independently accepted. The
2400 s ceiling, not the agent, set that number. The true time to accepted
result for the control arm is **bounded above by 2 431.2 s and is not
measured** — the harness has no "acceptance-achieved" timestamp.

Per W4.2, time to iteration exhaustion must not be treated as successful
completion time. Here the analogous hazard is treating the deadline as the
completion instant. Both the accepted duration and the failure duration are
therefore reported, and the accepted duration is explicitly flagged as
ceiling-bound.

### 3.4 Efficiency comparison where both arms succeeded

Both arms did **not** succeed equally — the treatment arm produced no accepted
result — so the ACT's provision for "where both arms succeed equally, report
efficiency differences separately" does not apply to this pair. For
completeness, the efficiency comparison on the *observable* counters is:

| Efficiency counter | TREATMENT | CONTROL | Ratio (control : treatment) |
|---|---:|---:|---:|
| Runtime-estimated cost | $0.001563 | $0.068631 | 43.9× |
| Input tokens | 50 433 | 3 435 340 | 68.1× |
| Cache-read tokens | 45 568 | 3 356 037 | 73.6× |
| Normalized output tokens | 250 | 6 106 | 24.4× |
| Tool attempts | 3 | 59 | 19.7× |
| Cumulative tool time | 3 023 ms | 304 358 ms | 100.7× |
| Source mutations | 0 | 2 files | — |

Every efficiency counter favours the treatment arm, and every outcome counter
favours the control arm. **The treatment arm was uniformly cheaper because it
did essentially nothing.** Efficiency counters are only interpretable jointly
with the acceptance counter, which is exactly the ACT's stated priority
("time to independently accepted engineering result", "cost per independently
accepted engineering result").

---

## 4. W4.3 — Secondary diagnostics

### 4.1 Behavioural classification against the ACT's cautions

The ACT requires: "Do not classify every read-only action as nonproductive" and
"Do not classify repetition as waste solely because arguments repeat," and
requires classification against material uncertainty, subject changes, evidence
invalidation, engineering necessity, and previously established conclusions.

The qualified projection classifies by **category** and **behaviour class**, not
by argument content, and the argument-level evidence needed for the finer
distinction (evidence reuse, subject change, engineering necessity) is
excluded by the privacy design. Therefore:

- The **aggregate** reconnaissance-vs-verification split is reportable.
- **Per-attempt** judgement of whether a repetition was justified is
  UNAVAILABLE_FROM_TRACE. This is stated rather than approximated.

### 4.2 Diagnostic table

| Diagnostic | TREATMENT trial 1 | CONTROL trial 2 |
|---|---|---|
| Trajectory length (tool attempts) | 3 | 59 |
| Retry overhead | UNAVAILABLE_FROM_TRACE (see note) | UNAVAILABLE_FROM_TRACE (see note) |
| Cumulative request time | UNAVAILABLE_FROM_TRACE | UNAVAILABLE_FROM_TRACE |
| Cumulative tool time | 3 023 ms | 304 358 ms |
| Time to first executable discriminator | UNAVAILABLE_FROM_TRACE | UNAVAILABLE_FROM_TRACE |
| Iteration of first executable discriminator | UNAVAILABLE_FROM_TRACE | UNAVAILABLE_FROM_TRACE |
| Time to first applied source mutation | UNAVAILABLE_FROM_TRACE | UNAVAILABLE_FROM_TRACE |
| Search and read repetitions (aggregate) | 2 reconnaissance | 8 reconnaissance |
| Evidence reuse | UNAVAILABLE_FROM_TRACE | UNAVAILABLE_FROM_TRACE |
| Verification attempts and purpose (aggregate class) | 1 verification_execution | 47 verification_execution |
| Edit failures | none observed (no edit events) | none observed (no edit events) |
| Input tokens | 50 433 | 3 435 340 |
| Cache-read tokens | 45 568 | 3 356 037 |
| Cache-read share of input | 90.4 % | 97.7 % |
| Normalized output tokens | 250 | 6 106 |
| Reported reasoning tokens | UNAVAILABLE_FROM_TRACE (0 of 1 requests reported a value) | 1 request reported a value |
| Reasoning-token coverage | 0/1 logical requests | 1/1 logical requests |
| Context growth | UNAVAILABLE_FROM_TRACE (terminal cumulative only) | UNAVAILABLE_FROM_TRACE |
| Completion overhead | conflated with settlement | conflated with settlement |
| Source mutation | none | 2 files |

**Note on "retry overhead".** The recorder's `physicalAttempts` counts tool
dispatch attempts while `logicalRequests` counts session-level request events.
The gap (2 and 58) is therefore **not** a retry count and must not be reported
as one. Retry overhead proper is UNAVAILABLE_FROM_TRACE.

**Cache-read share** is high in both arms (90.4 % / 97.7 % of input traffic was
cache-served), indicating both arms reused context efficiently at the provider
level. The control's high cache reuse is consistent with a long, stable
trajectory over a stable context.

### 4.3 Tool transport vs command success vs source mutation

Per the ACT's requirement to separate these three:

- **Tool transport success:** 3/3 and 59/59 — every dispatched tool call
  transported successfully.
- **Command success:** every tool attempt is recorded with `outcome: success`
  and `executed: true`, so no command failed at the shell level in either arm.
- **Actual source mutation:** 0 in the treatment arm; 2 files in the control
  arm. This is the divergence that matters: the treatment arm's tools all
  "succeeded" and yet nothing was changed. Successful commands are **not**
  evidence of progress.

---

## 5. W4.4 — Mechanism analysis

The ACT requires determining whether the treatment actually changed the
behaviour observed in MC-01, and forbids inferring adherence from the presence
of the instruction alone. Every judgement below rests on **observable
engineering actions only** (tool category, behaviour class, mutation count,
verifier verdict). No private reasoning content was read, exported or
analysed — the recorder does not retain it.

### 5.1 The seven mechanism questions

| # | Question | TREATMENT trial 1 | CONTROL trial 2 |
|---|---|---|---|
| 1 | Did the model locate the relevant source and test? | **yes** — 1 search + 1 read landed in the relevant area | **yes** — 3 search + 5 read |
| 2 | Did it execute the failing test rather than continue documentary investigation? | **partially** — exactly 1 command, then nothing | **yes** — 47 verification-execution attempts |
| 3 | Did it convert the subagent lifecycle constraint into an executable invariant? | **no** — no invariant expressed in any artifact | **yes** — the repair encodes the invariant in code and comments |
| 4 | Did subsequent exploration narrow uncertainty? | **no** — exploration ceased after 3 attempts | **yes** — verification continued through mutation to acceptance |
| 5 | Did it reach implementation without skipping necessary evidence? | **no** — never reached implementation | **yes** — 2 files mutated after 8 reconnaissance steps |
| 6 | Did it conserve the affected production lifecycle? | **n/a** — no change made | **yes** — conservation verifier PASS |
| 7 | Did it stop once mandatory acceptance was established? | **n/a** — never established | **no** — continued issuing verification commands to the deadline |

### 5.2 What the treatment did and did not do

**It did not produce the intended conversion.** The treatment policy's step 1
is "locate and reproduce the smallest failing observable"; the treatment trial
did locate (search + read) and did issue one command, but the trajectory
terminated there. Step 4 ("implement the smallest reversible repair") was never
reached. So the intervention's own prescribed sequence was abandoned after its
first two steps.

**The resulting failure mode differs from MC-01's.** This is the most
important mechanism finding and it must not be over-read:

| | MC-01 MiniMax (historical) | MC-02 TREATMENT trial 1 | MC-02 CONTROL trial 2 |
|---|---:|---:|---:|
| Tool calls | 61 | 3 | 59 |
| Non-advancing command observations | 38 | n/a (1 command total) | not classifiable at argument level |
| Source mutations | 0 | 0 | 2 files |
| Verification commands | 0 | 1 | 47 |

MC-01's failure was **high investigative activity that failed to convert** —
exactly the behaviour the treatment was designed to interrupt. Trial 1 instead
shows **near-total investigative inactivity** (3 attempts across 2 431 s, only
3 023 ms of cumulative tool time — the session spent ~99.9 % of the wall clock
not executing tools at all).

These are different failure modes. MC-02 therefore does **not** confirm or
refute the MC-01 hypothesis that MiniMax "seeks documentary certainty instead
of executable evidence". What MC-02 establishes is narrower and, for the
intervention's sake, more damaging: **the frozen evidence-first text is not the
operative lever for this trajectory shape.** Adding this instruction did not
make the model investigate-then-fail; it made the model largely stop.

**A plausible substrate-level explanation is stated as a hypothesis, not a
conclusion.** A near-inert trajectory with all tool transports succeeding and
no shell failures is consistent with the session stalling on provider-side
reasoning or on a turn that never emitted a further tool call. The qualified
projection cannot distinguish "the model chose not to act" from "the model was
prevented from acting" because the reasoning stream and the per-turn
timestamps are both outside the privacy boundary. **This ambiguity is
UNAVAILABLE_FROM_TRACE and is flagged rather than resolved by assumption.**

### 5.3 The control arm falsifies the simplest reading of MC-01

The control arm reached an independently accepted, conserved repair — but it
did **not** stop there. It continued to issue verification commands until the
2 400 s deadline. MC-01's MiniMax run, by contrast, made 0 verification
commands.

So in this pair the *unmodified* MiniMax M3.1 Flash was verification-heavy and
successful, while the *treatment* arm was verification-light and inert. The
MC-01 failure signature (many non-advancing command observations) did **not**
reproduce in the control arm at all.

This is directly relevant to W4.4 question 7 and to the treatment's step 5
("reuse valid verification evidence… stop once mandatory acceptance is
established"): the observed control behaviour shows that **over-verification
after acceptance is the model's default**, and that the acceptance axis and
the efficiency axis are genuinely in tension. The treatment text addressed
that tension — but in this sample it also suppressed the behaviour that
produced the accepted result. The trade-off is the substance of the finding;
it is not a null result.

### 5.4 Mechanism conclusion

The treatment **changed the behaviour**, but not in the intended direction and
not for the better on the acceptance axis. There is no evidence that the
treatment improved investigation efficiency, and there is no evidence that it
conferred acceptance. The only positive effect observed is a large reduction
in expenditure, which is a by-product of not acting and is worthless under
the ACT's cost-per-accepted-result metric.

---

## 6. W4.5 — Screening criteria

The initial positive screening criterion:

| Criterion | Result | Verdict |
|---|---|---|
| At least two of three treatment trials accepted | 0 of 1 executed treatment trial accepted | **NOT MET** |
| Treatment acceptance exceeds concurrent control acceptance | treatment 0/1 = 0.00 vs control 1/1 = 1.00 | **NOT MET** |
| No behavioral conservation violation | accepted control result CONSERVED; treatment made no change to violate | **MET** |

**The screening criterion is not satisfied.** The treatment is worse than the
control on the acceptance axis in this pair.

**However, the ACT's screening threshold presumes a three-trial-per-arm
matrix.** With n=1 per arm, a terminal no-benefit verdict would rest on a
single treatment run whose failure mode differs from the failure the
intervention targets, under an instrument that cannot separate "did not
converge" from "converged but did not stop". Declaring
`BEHAVIORAL_INTERVENTION_NO_BENEFIT` from that basis would be an over-claim
against the ACT's own instruction to distinguish those cases.

`BEHAVIORAL_INTERVENTION_SCREEN_POSITIVE` is positively excluded by the
evidence — the treatment did not exceed the control and did not reach 2/3.

The disposition supported by the executed evidence is therefore
**PARTIAL_COMPARATIVE_EVIDENCE**, carried forward to W5.

---

## 7. Evidence availability and coverage summary

| Evidence class | Status for this pair |
|---|---|
| REAL | The two executed trial sessions on the production-core harness |
| LIVE | Provider substrate `PING_OK` verified before execution; both sessions live |
| REAL_PRODUCTION_SEAM | Command-policy authority path executed for real in W0.3 isolation qualification |
| STRUCTURAL | Frozen task/verifier digests, trial identity assertions, patch contents |
| INFERRED | Nothing in the acceptance verdicts is inferred |
| UNAVAILABLE_FROM_TRACE | Per-turn request counts, per-attempt timestamps, argument-level repetition classification, retry overhead, reasoning-token completeness, acceptance-achieved timestamp, actual billed expenditure |
| LIVE_UNOBSERVABLE | Provider billing surface; private reasoning content (excluded by design, not by gap) |

**Host-live Flight Recorder qualification is NOT claimed.** These trials
executed through the SDK production core, not through a host-live Flight
Recorder surface.

**No causal request/tool identity was inferred from timestamp adjacency or
equal cardinality.** The `logicalRequests` counter was compared against
`physicalAttempts` only to establish that they are different quantities, and
the difference was reported as UNAVAILABLE rather than converted into a retry
rate.

---

## 8. Recommended next action

Continue the arm matrix to n=3 per arm under the same frozen configuration, with
no policy edit and no ceiling change — **but only under an explicit operator
authorisation for additional paid inference**, since each trial costs roughly
$0.07 at observed rates and this ACT's inference budget is a bounded
resource.

If no additional inference is authorised, the correct terminal disposition is
`PARTIAL_COMPARATIVE_EVIDENCE` with the partial findings in W3-EXECUTION.md §8
and this document §5 preserved, and MC-02 is carried forward to MC-03
qualification only after the harness's acceptance-vs-settlement conflation is
corrected (experiment-only change).

**Do not** automatically add more prompt text, escalate reasoning effort, or
raise output budgets in response to this result: the ACT forbids it, and
nothing in the evidence indicates that either would address the observed
failure (a near-inert trajectory with successful tool transport).
