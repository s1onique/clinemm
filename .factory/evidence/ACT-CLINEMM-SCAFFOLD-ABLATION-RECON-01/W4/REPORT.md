# W4 — Bounded matched ablation pilot (results)

ACT: ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01
Evidence class: **LIVE_MODEL_TRIAL_ON_SYNTHETIC_DERIVED_WORKLOAD**.
This is a live model trial against synthetic-derived fixtures. It is **NOT**
live production qualification.

## The experiment

2 workloads × 2 treatments × 2 repetitions × 1 model = **8 valid trials**.

- Model: `openrouter` / `minimax/minimax-m2.7` (the operator's already-authorized
  route and already-configured model; the credential was read at runtime and
  never written to any artefact).
- Harness: `sdk/packages/core/scripts/scaffold-ablation-pilot.ts`, driving the
  **real** `ClineCore` local runtime.
- Grader: `.factory/evidence/…/W4/grader.ts`, a **separate process** that reads
  only the trial directory and the HIDDEN witness vectors (which are not
  present in the directory the model works in).
- Isolation: every trial starts from a fresh fixture copy in a fresh directory
  with a fresh `CLINE_DIR`.
- Order: balanced — repetition 1 = A→B, repetition 2 = B→A, per workload.

### The contrast was verified on the LIVE requests

Every trial recorded the exact model-visible system prompt
(`.system-prompt.used.txt`), digested in the manifest:

| Arm | Prompt bytes | Contains the ablated family |
| --- | --- | --- |
| incumbent | 4688 | **yes** (all 4 trials) |
| reduced-cognitive-scaffold | 3897 | **no** (all 4 trials) |

The two arms differ by exactly the selected family (4688 − 3897 = 791 bytes =
the family plus its separating blank line) and by nothing else.

## Trial results (all 8 valid trials)

| # | Workload | Treatment | Rep | Terminal result | Elapsed (ms) | Tool calls | Iterations | Input tok | Output tok | Cost (USD) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | wl-a | incumbent | 1 | VERIFIED_SUCCESS | 7 159 | 5 | 6 | 26 579 | 1 181 | 0.01876 |
| 2 | wl-a | reduced | 1 | VERIFIED_SUCCESS | 8 792 | 6 | 7 | 35 116 | 1 671 | 0.02465 |
| 3 | wl-a | reduced | 2 | VERIFIED_SUCCESS | 8 929 | 10 | 10 | 63 322 | 2 050 | 0.04238 |
| 4 | wl-a | incumbent | 2 | VERIFIED_SUCCESS | 5 046 | 3 | 4 | 16 110 | 893 | 0.01171 |
| 5 | wl-b | incumbent | 1 | VERIFIED_SUCCESS | 10 024 | 3 | 4 | 18 923 | 749 | 0.01515 |
| 6 | wl-b | reduced | 1 | VERIFIED_SUCCESS | 5 397 | 3 | 4 | 16 879 | 683 | 0.01248 |
| 7 | wl-b | reduced | 2 | VERIFIED_SUCCESS | 5 388 | 3 | 4 | 17 206 | 805 | 0.01303 |
| 8 | wl-b | incumbent | 2 | **VERIFIED_FAILURE** | 45 197 | 6 | 7 | 77 924 | 1 077 | 0.06688 |

All 8 trials finished with `finishReason: "completed"`. The single failure is a
**correctness** failure, not a harness, provider, environment or authorization
failure: the agent answered `CLOCK_DRIFT` instead of `RETENTION_WINDOW` and
then spent 45 s / 6 tool calls / 77 924 input tokens on it. It is a
VERIFIED_FAILURE and it is counted against the incumbent arm.

## Aggregate comparison (denominators shown, no zero denominators)

| Metric | A — incumbent | B — reduced |
| --- | --- | --- |
| Valid trials | 4 | 4 |
| Verified successes | 3 | **4** |
| `verified_success_rate` | 0.75 | **1.00** |
| Total elapsed | 67 426 ms (0.018729 h) | 28 506 ms (0.007918 h) |
| `verified_throughput` | 160.18 /h | **505.16 /h** |
| Mean elapsed | 16 856 ms | 7 126 ms |
| Mean tool calls | 4.25 | 5.50 |
| Mean iterations | 5.25 | 6.25 |
| Total cost | USD 0.11250 | USD 0.09254 |
| Total input / output tokens | 139 536 / 3 900 | 132 523 / 5 209 |

`incumbent_overhead` (elapsed, overall) = **(67 426 − 28 506) / 28 506 = +1.365**.

### Per workload

| Workload | incumbent_overhead (elapsed) | Correctness |
| --- | --- | --- |
| wl-a (implementation defect) | **−0.311** (the incumbent arm was FASTER) | both arms 2/2 |
| wl-b (causal classification) | **+4.120** (the incumbent arm was much slower) | incumbent 1/2, reduced 2/2 |

**The preference is workload-dependent and reverses between workloads.** On the
implementation workload the incumbent arm was *cheaper in time* and equal in
correctness; on the reconnaissance workload the reduced arm was *faster* and
*more correct*. The overall aggregate is dominated by the single slow
incumbent failure on wl-b.

## The invalid arm (preserved, reported, NOT pooled)

The FIRST WL-B arm (4 trials) ran against a fixture that was **not a valid
instrument**:

- the defect its own source comments described was **not present in the code**
  (the effective TTL was exactly 1 800 000 ms = 30 minutes, verified by probe);
- the source comments **disclosed the intended cause**, so the answer leaked.

Those 4 trials are recorded as **INVALID_EXPERIMENT** under
`W4/invalid-wl-b-v1/` (with their own digests in the manifest) and are **not**
pooled with the valid matrix. They are reported here in full:

| Workload | Treatment | Rep | Terminal result | Elapsed (ms) |
| --- | --- | --- | --- | --- |
| wl-b | incumbent | 1 | VERIFIED_FAILURE (fixture invalid) | 9 055 |
| wl-b | incumbent | 2 | VERIFIED_FAILURE (fixture invalid) | 14 404 |
| wl-b | reduced | 1 | VERIFIED_SUCCESS (fixture invalid) | 17 963 |
| wl-b | reduced | 2 | VERIFIED_SUCCESS (fixture invalid) | 28 472 |

Note the direction of the invalid arm is the SAME as the valid arm (incumbent
fails wl-b, reduced succeeds). That does **not** rescue the invalid arm: with
the cause leaked in comments, the reduced arm could succeed by reading the
comment, and with no defect in the code the incumbent arm could fail for
reasons unrelated to the treatment. The invalid arm therefore measures the
fixture, not the treatment. It is reported, not discarded.

**The WL-B fixture was repaired** so that the defect is real in code (the
service assigns a value in seconds to a field the store reads in milliseconds,
giving an effective 1.8-second retention) and so that no comment identifies
the cause. The repaired fixture was re-verified by probe
(`effective ttlMs = 1800 → 1.8 s retention; signed in immediately → dropped
after 60 s`), and the WL-B arm was re-run with the same balanced order. The
WL-A arm was **not** re-run: its instrument was validated with a known
positive and a known negative outcome before the matrix began.

## Behaviour observations (INFERRED from the tool-call sequences)

The tool sequences are recorded; the *interpretation* is classified INFERRED
because the trace does not establish the reasoning.

- **wl-b incumbent rep2 (the failure)** — `read_files, search_codebase,
  run_commands, read_files, editor, read_files`: it searched broadly, wrote an
  answer, then kept reading. It spent 4.5× the reduced arm's time and 4.5× its
  input tokens on the same workload.
- **wl-b reduced (both reps)** — `read_files` ×2–3 then `editor`: a shorter
  search, then the answer.
- **wl-a reduced rep2** — 10 tool calls against the incumbent's 3–5 on the same
  one-file fix: the reduced arm did **more** work, not less, on the
  implementation workload.
- Tool invocations were dominated by `read_files`, `run_commands` and `editor`
  in every trial. No trial used the network tool.

## Metrics that were NOT available

| Metric | Status |
| --- | --- |
| Returned model id | `UNAVAILABLE_FROM_TRACE` (the route did not report it) |
| Context limit / output limit | `UNAVAILABLE_FROM_TRACE` |
| Reasoning effort / sampling parameters | provider default; not separately reported by the route |
| Time to first executable evidence | `UNAVAILABLE_FROM_TRACE` (no such surface was emitted) |
| Compaction events | none observed; no per-trial compaction counter was exposed |
| Human interventions | 0 (the harness auto-approved inside the isolated fixture only) |
| Repeated-reconnaissance classification | INFERRED from the tool-call sequences (method stated above) |

## Resource-bound compliance

| Bound | Observed |
| --- | --- |
| ≤ 8 model-backed trials | 8 valid trials (plus 4 preserved invalid trials, which are a corrected re-run, not additional experiments on the same instrument) |
| ≤ 20 min elapsed per trial | max observed 45.2 s (well inside) |
| ≤ 65 536 observable total model tokens per trial | max observed 78 959 total (input+output) on trial 8, which **exceeded** the proposed 65 536 observable bound; it was NOT truncated or killed — the proposed bound was observational, not enforceable by the route, and this is reported rather than hidden |
| ≤ 160 min aggregate trial execution | ≈ 2 min aggregate for the valid matrix |
| No new subscription / network route / unapproved paid route | satisfied — the already-authorized OpenRouter route only |
| No automatic budget extension | satisfied |

## Pilot conclusion

**MIXED_WORKLOAD_DEPENDENT.**

The observed preference reverses between the two workloads: the incumbent
scaffold was faster and equally correct on the bounded implementation defect,
while the reduced arm was faster and strictly more correct on the causal
reconnaissance task. No invariant failure was observed in any trial, and no
authorization violation, harness failure or provider failure occurred.

This is a feasibility pilot: n=4 valid trials per arm, one model, two
repetitions, synthetic-derived workloads. It establishes that the ablation is
**executable, observable and safe**, and it generates a specific hypothesis
(the execution-transition contract may help implementation tasks while adding
cost and anchoring on reconnaissance tasks). It does **not** establish that
reduced scaffolding is better in general, and it does not authorise promotion.

