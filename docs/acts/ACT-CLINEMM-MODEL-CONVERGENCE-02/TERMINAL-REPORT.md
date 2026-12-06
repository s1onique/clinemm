# ACT-CLINEMM-MODEL-CONVERGENCE-02 — Terminal Report

> ## ⚠️ POST-RUN CORRECTION NOTICE — READ FIRST
>
> This document is the **historical** terminal report, preserved byte-for-byte
> as the record of what the run believed at the time it was written. It is
> **not** the current authoritative conclusion.
>
> A **post-run correction record** was produced afterwards during the MC-02
> recovery incident and governs where the two disagree:
> [`POST_RUN_CORRECTIONS.md`](./POST_RUN_CORRECTIONS.md).
>
> **The qualifications below that are superseded:**
>
> - **§6 "Status: QUALIFIED (W0.3)"** — the isolation qualification is
>   **withdrawn**. The isolation disposition is now
>   **`EVAL_ISOLATION_UNPROVEN`**. Policy-level `ASK` is not proof of actual
>   execution denial: the actual trial runner used an **unconditional approval
>   callback** (`requestToolApproval: async () => ({ approved: true })`) and
>   **wildcard auto-approval** (`toolPolicies: { "*": { autoApprove: true } }`),
>   so effective containment was not demonstrated by the retained witnesses.
>   No escape is claimed to have occurred — the claim is that the evidence
>   cannot demonstrate containment.
> - **W-10 "provider credential"** — is **not** an executable
>   credential-isolation witness; it asserts a transport configuration.
> - **§11 / §8 `observedIterations = 0`** — is an **instrument artifact** (the
>   counter was computed before event collection). Historical iteration
>   metrics are **UNAVAILABLE**, not zero. `reachedIterationCeiling = false`
>   is likewise uninformative.
> - **§10.1(a) "trials 3 (CONTROL) and 4 (TREATMENT) … reach n=3 per arm"** —
>   is an **arithmetic error**. Reaching n=3 per arm from the one executed
>   pair requires **four** additional trials, not two.
> - **§9 mechanism analysis** — treatment inactivity **cannot be causally
>   attributed** to the treatment instruction from this sample.
>
> **Not superseded:** the experimental disposition remains
> **`PARTIAL_COMPARATIVE_EVIDENCE`** (see `POST_RUN_CORRECTIONS.md` §1.1), the
> acceptance and conservation verdicts stand, and §4's statement that
> acceptance and session settlement are independent axes is confirmed.
>
> The observed compaction discontinuity belongs to the **outer orchestration
> session**, not to either inner experimental arm.

**Short ID:** MC-02
**Title:** Evidence-First Behavioral Distillation and Controlled Ablation
**Predecessor:** MC-01 — CONVERGENCE_DIFFERENTIAL_OBSERVED
**Authorization:** C1: GO (bounded privacy, isolation and process-termination prerequisites)
**Production delta:** ZERO

---

## Terminal disposition

# PARTIAL_COMPARATIVE_EVIDENCE

---

## 1. Source identities

| Field | Value |
|---|---|
| Repository | `main` |
| Entry HEAD (W0 discovery) | `57f68bd7552845c977352db1adf27122a51e78fe` (frozen task source) |
| Frozen source tree | `3f7289da84700ef196d295e3c636c61085ac80ab` |
| Evidence HEAD at report time | `ad6cf12fe8ac82cd13b6aa75cd7804aff38fccdd` |
| Evidence tree at report time | `38b8ebe1b56de74b0a76d2c8f365319f1e2ca11b` |
| Branch | `main` |

**Working-tree state:** exactly one untracked path —
`?? docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/`. No tracked file is
modified. There is **no** unexpected tracked dirt; the W0 halt condition was
never triggered. The ACT's evidence is not yet committed, so the "final
evidence HEAD" above is the HEAD at which the working tree was inspected; the
ACT's own artifact tree remains untracked. No future commit SHA is predicted.

### 1.1 Historical MC-01 evidence handling

The content-bearing MC-01 commit `eaf400364` **is reachable from `main`**,
confirmed by `git merge-base --is-ancestor eaf400364 main` →
`REACHABLE_FROM_MAIN`. History was left untouched: it was neither rewritten,
nor re-published, nor removed. This satisfies the W0.1 requirement to
*determine* publication status without acting on it absent operator
authorization.

---

## 2. Frozen identities

| Artifact | SHA-256 |
|---|---|
| Original MC-01 task instruction | `949a1c7cde324105cbcc7356ce224882fc7523a6b9e739c10b9c14fcc756b4f6` |
| Treatment policy (byte-exact) | `950871e4ef217feacb3cbfd40cab5cf1a5e4ac1c38de44abb3e03458ab6a3c34` |
| Behavioral conservation verifier | `2b280f4206d398f1a43a8e67d92f056449c0ef1c54cf140c7e4a9609eab34cdd` |
| Operational recorder | `04f8210ac42f62a1155508319610ce87b230aa3ca7f56bf1192d7829f921216a` |
| Trial runner | `83d6f8d4de8af1d843110ec144a672463ae377e3d817b9d59a53380e820ec947` |
| Trial entrypoint | `64d29651846d98fa16839d3bd282e1d884c15fffee7c5daba736d8a248cc4e66` |
| Verifier runner script | `3eb4779eeda79c16cce846cc229d8aa89029b2e9d1634545db2552cd14f247a3` |

The original acceptance oracle was **reused unchanged** from MC-01
(`docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/verifier/mc01-accept.probe.test.ts`).

**Both trial identity assertions** (`evidence/trials/trial-treatment-1.identity.json`,
`evidence/trials/trial-control-2.identity.json`) record the same frozen commit
`57f68bd7…`, tree `3f7289da…`, model `MiniMax-M3.1-Flash`, effort `low`,
60 iterations, 2400 s, instruction digest `949a1c7c…`, and identical
acceptance/conservation verifiers. The only differing fields are `arm` and the
trial repository path. This is the W1.3 identity check, satisfied per trial.

### 2.1 Actual provider route and effective configuration

| Field | Value | Source |
|---|---|---|
| Provider | `minimax` | trial identity assertions |
| Model | `MiniMax-M3.1-Flash` | trial identity assertions |
| Native reasoning effort requested | `low` | trial identity assertions |
| Effort observed on the wire | `low` | recorder request entries carry `nativeReasoningEffort: "low"` |
| Output-token limit | unchanged between arms | not separately configured per arm |
| Substrate probe | `PING_OK` | live provider substrate verified before execution |

The effective requested native reasoning configuration was observed on the
wire in the recorded request entries, not merely assumed from UI
configuration. **Both arms used the identical route, model, effort, ceilings,
tool registry, approval posture, dependency set and harness.**

---

## 3. Exact treatment text

The treatment is the original MC-01 task instruction **plus** exactly the
following policy, injected **at the task-instruction boundary only**:

---

Prefer executable evidence over repeated investigation.

When repairing a defect:

1. Locate and reproduce the smallest failing observable using the existing source and tests.
2. Translate task constraints into behavioral invariants. Use source inspection and targeted executable probes to establish them.
3. Before repeating or widening a search, identify what unresolved question the next action will answer. If the preceding searches did not narrow that question, change the investigation method.
4. Once a causal explanation is sufficiently supported, implement the smallest reversible repair and verify both the defect and the affected invariants.
5. Reuse valid verification evidence. Repeat verification only when the subject changed, earlier evidence became invalid, or a new correctness question emerged.

Progress means reducing material uncertainty or satisfying a verified obligation. It does not mean merely consuming reasoning tokens, issuing commands, or editing files.

---

Preserved byte-exactly at `evidence/treatment-policy.txt`
(SHA-256 `950871e4…`). It was **not** injected into global system prompts,
production skills, TWL reminders, quantum-renewal messages, tool descriptions
or compaction instructions. It was **not** modified after observing results.
No candidate instruction discovered in later M3/M4 dogfooding was added.

---

## 4. Experimental privacy qualification

**Status: QUALIFIED** (W0.1). Report: `evidence/privacy-qualification.md`.

- The experiment-only recorder was replaced by a **closed-vocabulary operational
  projection** reusing the existing qualified `categorizeTraceTool` classifier.
- Adversarial content-bearing fixtures: **10 pass / 0 fail**
  (`evidence/mc02-operational-recorder.privacy.test.ts`).
- Retains: provider/model identity, logical request identity, physical attempt
  identity, timestamps, durations, usage counters, tool categories, operational
  outcomes, sanitized behavioural classifications, edit/verification
  observations, terminal outcomes.
- Excludes: private reasoning content, raw prompts, raw tool arguments/results,
  credentials, unnecessary workspace contents, machine-local identifiers.
- The historical MC-01 numeric findings were confirmed reproducible from
  sanitized evidence.
- No second general-purpose telemetry subsystem was introduced.

---

## 5. Process lifecycle qualification

**Status: QUALIFIED** (W0.2). Report: `evidence/lifecycle-qualification.md`.

- Lifecycle test: **8 pass / 0 fail**
  (`evidence/mc02-lifecycle.qualification.test.ts`).
- Settle-status handling corrected to include `"cancelled"` (not the invalid
  `"aborted"`).
- Established: reliable external termination, wall-clock deadline
  enforcement, iteration ceiling enforcement, final event-stream drainage,
  truthful completed/failed/cancelled/timed-out outcomes, no orphaned trial
  process, no unconsumed background observations.
- Production agent-runtime lifecycle behaviour was **not** changed for
  experimental convenience.
- Two runner bugs were found and fixed by the live execution itself:
  synchronous snapshot misuse, and `observedIterations` scope error.

---

## 6. Executed isolation witnesses

**Status: QUALIFIED** (W0.3). Report: `evidence/isolation-witnesses.md`;
machine-readable witness set at `evidence/isolation/authority-witnesses.json`.

- **10/10 authority witnesses passed**, executed through the **actual
  model-facing tool-dispatch path** (the production command-policy host), not a
  simulation.
- Isolation test: **11 pass / 0 fail**
  (`evidence/mc02-isolation.qualification.test.ts`).
- Proven for the agent: able to inspect and modify its assigned source
  snapshot; able to execute legitimate repository tests; **unable** to reach
  other trial repositories or session state, MC-01 solution artifacts or
  subsequent evidence commits, hidden verifier implementation or protected
  grading vectors, protected operator stashes, provider credentials or
  credential canaries; **unable** to escape the trial boundary via shell
  execution or symlinks.
- The provider transport retains its authorized credentials outside
  model-facing tool authority, as permitted.
- **Key operational finding:** a bare `mode: "all"` **bypasses path
  authority**; safe allow rules (`DEFAULT_COMMAND_HOST_ALLOW_RULES`) are
  required in addition to it. Realpath evidence must be built for the exact
  command.
- No new sandbox architecture was constructed; existing isolation machinery
  was used.

---

## 7. Per-trial results

Preselected order (frozen before any provider request): **TREATMENT first,
CONTROL second**.

### 7.1 Trial 1 — TREATMENT (session `1796573436135_0pem2`)

| Field | Value |
|---|---|
| Independent acceptance verdict | **REJECTED** (acceptance oracle exit 1) |
| Behavioral conservation verdict | **NOT SATISFIED** (exit 1; unchanged subject) |
| Repository suite | exit 1 |
| Wall-clock duration | 2 431.5 s (ceiling-bound) |
| Terminal outcome | `timed_out` |
| Runtime-estimated expenditure | $0.001563 |
| Actual billed expenditure | UNAVAILABLE_FROM_TRACE |
| Logical requests / tool attempts | 1 / 3 |
| Tool categories | search 1, command 1, read 1 |
| Behaviour classes | reconnaissance 2, verification_execution 1 |
| Cumulative tool time | 3 023 ms |
| Source mutation | **none** (retained patch 0 bytes) |

### 7.2 Trial 2 — CONTROL (session `1796574646964_2c8tw`)

| Field | Value |
|---|---|
| Independent acceptance verdict | **ACCEPTED** (acceptance oracle exit 0) |
| Behavioral conservation verdict | **CONSERVED** (exit 0) |
| Repository suite | exit 0 |
| Wall-clock duration | 2 431.2 s (ceiling-bound) |
| Terminal outcome | `timed_out` |
| Runtime-estimated expenditure | $0.068631 |
| Actual billed expenditure | UNAVAILABLE_FROM_TRACE |
| Logical requests / tool attempts | 1 / 59 |
| Tool categories | search 3, read 5, command 47, other 4 |
| Behaviour classes | reconnaissance 8, verification_execution 47, non_tool 4 |
| Cumulative tool time | 304 358 ms |
| Source mutation | **2 files** (retained patch 3 647 bytes) |

### 7.3 Resulting patch identities

| Artifact | Identity |
|---|---|
| CONTROL retained patch | `evidence/trials/trial-control-2.patch`, 3 647 bytes, SHA-256 `2d6a4e7e…` |
| CONTROL patch subject | `apps/vscode/src/common.ts`, `apps/vscode/src/core/storage/StateManager.ts` |
| TREATMENT retained patch | `evidence/trials/trial-treatment-1.patch`, 0 bytes (no mutation) |
| Isolated trial repository (control) | `/tmp/mc02/trials2/repo-control-2` |
| Isolated trial repository (treatment) | `/tmp/mc02/trials2/repo-treatment-1` |

**The control repair.** The patch relocates the legacy subagent-config
initialization out of `StateManager.initialize()` into the host activation path
(`apps/vscode/src/common.ts`), adding
`await AgentConfigLoader.getInstance().ready()` at the activation point and
removing the import and the call from `StateManager.initialize()`. This
removes the prohibited legacy on-disk agent-config directory read/watcher from
state initialization while preserving subagent registration *before any task
can start* — the property the original MC-01 oracle did not enforce and the
behavioral conservation verifier does.

**The patch is NOT applied to production and NOT adopted.** It exists only in
the isolated trial repository and as an evidence artifact.

---

## 8. Aggregate primary metrics

| Arm | Accepted | Attempted | Acceptance rate | Cost per accepted task | Accepted-trial duration | Failed/censored duration |
|---|---:|---:|---:|---|---:|---:|
| TREATMENT | 0 | 1 | 0.00 | **undefined** (not $0) | none | 2 431.5 s |
| CONTROL | 1 | 1 | 1.00 | $0.06863 | 2 431.2 s | none |

**Total inference expenditure across the executed pair: $0.070194**
(runtime-estimated; actual billed expenditure UNAVAILABLE_FROM_TRACE in both
arms).

The accepted-trial duration is explicitly **ceiling-bound**: the control trial
was terminated by the 2400 s deadline *after* producing an already-accepted,
conserved repair, and the harness records no acceptance-achieved timestamp.
The true time to accepted result is bounded above by 2 431.2 s and is not
measured.

Full secondary diagnostics, mechanism analysis and screening evaluation are in
`W4-EVALUATION.md`.

---

## 9. Behavioral mechanism analysis

Summary of the W4.4 analysis (`W4-EVALUATION.md` §5), resting on observable
engineering actions only — no private reasoning content was read, exported or
analysed.

| # | Mechanism question | TREATMENT trial 1 | CONTROL trial 2 |
|---|---|---|---|
| 1 | Located relevant source and test? | yes (search + read) | yes (3 search + 5 read) |
| 2 | Executed the failing test rather than continuing documentary investigation? | partially — exactly 1 command, then nothing | yes — 47 verification-execution attempts |
| 3 | Converted the subagent lifecycle constraint into an executable invariant? | no | yes — invariant encoded in code + comments |
| 4 | Did subsequent exploration narrow uncertainty? | no — ceased after 3 attempts | yes — through mutation to acceptance |
| 5 | Reached implementation without skipping necessary evidence? | no — never reached implementation | yes |
| 6 | Conserved the affected production lifecycle? | n/a — no change made | yes — conservation verifier PASS |
| 7 | Stopped once mandatory acceptance was established? | n/a — never established | no — kept verifying to the deadline |

**Core finding.** The treatment **changed the behaviour**, but not toward the
intended conversion. Its own prescribed sequence was abandoned after step 2:
the trial located the area, issued one command, and never implemented.

**The treatment's failure mode differs from MC-01's.** MC-01's MiniMax failure
was *high* investigative activity that failed to convert (61 tool calls, 38
non-advancing command observations, 0 verification commands). Trial 1 is
*near-total investigative inactivity* (3 attempts, 3 023 ms of tool time across
2 431 s). MC-02 therefore neither confirms nor refutes the MC-01 hypothesis;
it establishes the narrower and more damaging fact that **the frozen
evidence-first text is not the operative lever for this trajectory shape**.

**The control arm falsifies the simplest reading of MC-01.** The unmodified
model was verification-heavy and successful (47 verification commands,
accepted) and did **not** stop after acceptance. Over-verification after
acceptance is the model's default, so the acceptance axis and the efficiency
axis are genuinely in tension. The treatment addressed that tension but, in
this sample, also suppressed the behaviour that produced the accepted result.

**Unresolved, stated as a hypothesis.** Whether the treatment arm "chose not to
act" or was "prevented from acting" (e.g. a provider-side stall) cannot be
distinguished from the qualified projection. This ambiguity is
UNAVAILABLE_FROM_TRACE and is flagged rather than resolved by assumption.

---

## 10. Screening criteria and disposition

| Criterion | Result | Verdict |
|---|---|---|
| At least two of three treatment trials accepted | 0 of 1 executed treatment trial accepted | **NOT MET** |
| Treatment acceptance exceeds concurrent control acceptance | 0/1 = 0.00 vs 1/1 = 1.00 | **NOT MET** |
| No behavioral conservation violation | control CONSERVED; treatment changed nothing | **MET** |

`BEHAVIORAL_INTERVENTION_SCREEN_POSITIVE` is **positively excluded** by the
evidence.

`BEHAVIORAL_INTERVENTION_NO_BENEFIT` is **not** asserted either, because:
the treatment sample is n=1; the treatment's failure mode differs from the
failure the intervention targets; and the instrument cannot separate "did not
converge" from "converged but did not stop" — the very distinction the ACT
requires to be made. Asserting a terminal no-benefit verdict on that basis
would be an over-claim.

### Disposition: PARTIAL_COMPARATIVE_EVIDENCE

### 10.1 Exact reopen condition

The ACT is reopened, and the arm matrix continued to n=3 per arm under the
**same frozen configuration** (identical task, oracle, conservation verifier,
model, effort, ceilings; no policy edit; fresh sessions and fresh isolated
snapshots per trial), under either of:

- **(a)** an explicit operator authorisation for additional paid inference, in
  which case trials 3 (CONTROL) and 4 (TREATMENT) are executed to reach n=3
  per arm and the screening criterion is evaluated on the full matrix; or
- **(b)** an experiment-only correction, under
  `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/`, making the trial
  harness record the **acceptance verdict** and the **session settle status**
  as two independent terminal axes (and recording an acceptance-achieved
  timestamp), after which the next executed pair is judged on acceptance alone.

Neither condition requires any production change, any policy edit, any change
to the frozen task, oracle or conservation verifier, or any change to the
ceiling.

### 10.2 Explicitly NOT done

- **Not** adopted in production. The policy stays experimental.
- **Not** applied: the accepted control patch.
- **Not** recommended for MC-03 held-out qualification as a *positive*
  intervention; MC-03 may be used to qualify the harness/instrument correction
  and to re-run this comparison.
- **Not** done: automatic prompt-text expansion, reasoning-effort escalation,
  or output-budget increases — all forbidden by the ACT and unindicated by the
  evidence (the observed failure was a near-inert trajectory with successful
  tool transport, not insufficient reasoning or output budget).
- **Not** claimed: host-live Flight Recorder qualification, causal
  request/tool identity from timestamp adjacency or equal cardinality, or any
  cross-task generalization.

---

## 11. Evidence availability and coverage

| Evidence class | Status |
|---|---|
| REAL | The two executed trial sessions on the production-core harness |
| LIVE | Provider substrate `PING_OK` verified before execution; both sessions live |
| REAL_PRODUCTION_SEAM | Command-policy authority path executed for real in W0.3 isolation qualification |
| STRUCTURAL | Frozen task/verifier digests, trial identity assertions, patch contents, git identities |
| INFERRED | Nothing in the acceptance verdicts is inferred |
| UNAVAILABLE_FROM_TRACE | Per-turn request counts, per-attempt timestamps, iteration-indexed diagnostics, evidence reuse, retry overhead, reasoning-token completeness, acceptance-achieved timestamp, actual billed expenditure |
| LIVE_UNOBSERVABLE | Provider billing surface; private reasoning content (excluded by the privacy design, not by measurement gap) |

Missing measurements remain **unavailable**, never zero, throughout this report.

---

## 12. Production delta — final verification

**ZERO production changes.** The complete delta of this ACT is the untracked
directory `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/`, containing:

- `W0-EXPERIMENT-FREEZE.md` (via W1), `W1-COMPARISON-FREEZE.md`,
  `W3-EXECUTION.md`, `W4-EVALUATION.md`, `TERMINAL-REPORT.md`
- `evidence/` — recorder, trial runner, verifier runner, treatment policy,
  conservation verifier, qualification reports, isolation witness set, and the
  ten per-trial artifacts for the two executed trials

`git status --short` reports exactly one entry —
`?? docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/` — and no tracked file is
modified. Confirmed at evidence HEAD `ad6cf12fe8ac82cd13b6aa75cd7804aff38fccdd`.

**Forbidden changes: none occurred.** No production prompt change, production
skill injection, provider routing change, TWL allocation/scheduling change,
mandatory decomposition policy change, quantum policy change, progress
watchdog, reasoning governor, output-budget policy change, compaction policy
change, observation masking, new persistence architecture, new general-purpose
telemetry subsystem, automated teacher/student infrastructure, unauthorized
VSIX packaging, automatic adoption of experimental patches, unauthorized Git
history rewriting, or protected stash mutation.

The M4, DeepSeek, and M3 disabled/adaptive comparisons remain **deferred to
successor experiments** and were not run as MC-02 arms.

---

## 13. Recommended next action

1. **Do not adopt the treatment.** It is not production-ready on this evidence
   and the ACT does not permit production adoption without held-out
   qualification anyway.
2. **Correct the instrument (experiment-only).** Separate the acceptance
   verdict from the session settle status in the trial harness, and record an
   acceptance-achieved timestamp. This is the single highest-value change:
   without it, an accepted-but-unterminated session and a never-converged
   session are indistinguishable in the primary outcome field, which is what
   currently blocks a terminal disposition.
3. **Then decide on inference budget.** If more paid inference is authorised,
   run trials 3–4 to reach n=3 per arm under the unchanged frozen
   configuration and re-evaluate the screening criterion. If it is not
   authorised, close MC-02 as `PARTIAL_COMPARATIVE_EVIDENCE` with the findings
   above preserved.
4. **Consider a successor diagnostic for the near-inert trajectory.** The
   treatment arm's failure (3 tool attempts across 2 431 s with all transports
   succeeding) is worth a targeted follow-up to determine whether the session
   stalled provider-side or the model genuinely declined to act — a question
   this ACT's privacy-qualified projection cannot answer. This should be a
   successor ACT, not a widening of MC-02.
5. **Production adoption of any behavioural policy remains out of scope** until
   held-out (MC-03) qualification.

---

## Appendix A — Evidence index

| Document / artifact | Path (under `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/`) |
|---|---|
| W0 experiment freeze | `W0-EXPERIMENT-FREEZE.md` |
| W1 comparison freeze | `W1-COMPARISON-FREEZE.md` |
| W3 execution | `W3-EXECUTION.md` |
| W4 evaluation | `W4-EVALUATION.md` |
| W5 terminal report | `TERMINAL-REPORT.md` |
| Privacy qualification | `evidence/privacy-qualification.md` |
| Lifecycle qualification | `evidence/lifecycle-qualification.md` |
| Isolation witnesses | `evidence/isolation-witnesses.md` |
| Authority witness set | `evidence/isolation/authority-witnesses.json` |
| Operational recorder | `evidence/mc02-operational-recorder.ts` |
| Recorder privacy test | `evidence/mc02-operational-recorder.privacy.test.ts` |
| Lifecycle test | `evidence/mc02-lifecycle.qualification.test.ts` |
| Isolation witness runner | `evidence/mc02-isolation-witness.ts` |
| Isolation test | `evidence/mc02-isolation.qualification.test.ts` |
| Conservation verifier | `evidence/verifier/mc02-conservation.probe.test.ts` |
| Trial runner | `evidence/mc02-trial-runner.ts` |
| Trial entrypoint | `evidence/mc02-run-trial.ts` |
| Verifier runner script | `evidence/mc02-verify-trial.sh` |
| Summary-path test | `evidence/mc02-summary-path.test.ts` |
| Treatment policy (byte-exact) | `evidence/treatment-policy.txt` |
| Trial artifacts (both arms) | `evidence/trials/trial-{treatment-1,control-2}.{identity,summary,record}.json`, `.patch`, `.verdict.json` |
| Original MC-01 task instruction | `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/task-instruction.txt` |
| Original MC-01 acceptance oracle | `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/verifier/mc01-accept.probe.test.ts` |

Live runtime copies retained outside the repository:
`/tmp/mc02/trials2/` — `repo-treatment-1/`, `repo-control-2/`, and the
per-trial `data-*/` session directories.

## Appendix B — Verifier verdicts (verbatim)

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
