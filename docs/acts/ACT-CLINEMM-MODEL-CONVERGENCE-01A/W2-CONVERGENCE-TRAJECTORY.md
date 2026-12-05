# ACT-CLINEMM-MODEL-CONVERGENCE-01A — W2: the recovered convergence trajectory

**Subject:** incident `manual-incident-mxa2l3z0-1-3cux01`, task `1796452877387_95ljn`, epoch 2.
**Artifact:** `evidence/normalized-trajectory.json` (built by `scripts/mc01a/build-convergence-trajectory.py`).

## The correlation is INFERRED_HIGH_CONFIDENCE, not exact

**Classification: `INFERRED_HIGH_CONFIDENCE`.** The join is by **ordinal +
timestamp adjacency**, not by a shared key: the trace's `modelRequestId` was
discarded at the export projection (W1), so it cannot be the join key here.
The exported trace member carries no invocation identity at all — this is
verified, not assumed, by
`join.the_historical_join_is_not_key_based` in
`scripts/mc01a/qualify-normalized-trajectory.py`, which reads the retained
member and finds no `modelRequestId` on any record.

The join is nonetheless **falsifiable**, and its bounds are stated as
*measured*:

- pairing the k-th `model_request_start` with the k-th usage observation is
  **order-consistent for 137/137 pairs (0 violations)**;
- every usage observation timestamp falls at or after its request's start;
- every usage observation lands inside its own request window. The distance
  from the request's finish to its usage observation is **measured**: median
  **4 ms**, maximum **25 ms** (`join.the_usage_lag_is_measured_not_assumed`).
  It is *not* claimed to be within 4 ms — the earlier 4 ms figure was the
  median and the document stated it as a bound;
- the 142 `tool_start` timestamps are monotonic and pair 1:1 with the 142 transcript `tool_use` blocks.

**What this classification is not.** It is not an exact causal identity: a
key-based join was impossible for this incident, so the pairing rests on
ordering and timing. It is also not the join the *corrected* export
boundary produces — after W1 the invocation identity is exported, so a
**future** export of this same session joins by key. The historical
trajectory remains the ordinal/timestamp join, and it is labelled as such.

**Missing data remains unavailable, never zero.** Where a value was not observed
(e.g. `reasoningTokenCount` absent on 29 of 137 records) the trajectory carries `null`, not `0`.

## The trajectory reproduces every figure the ACT states

| ACT figure | Recovered | Phases |
|---|---|---|
| 137 observed model requests | **137** | — |
| 31 requests before the first observed edit | **31** | `pre_first_edit` |
| (between) | **36** | `edit_phase` |
| 70 requests after the final observed edit attempt | **70** | `post_final_edit` |
| 4 edit failures | **4** | request ordinals 34, 56, 58, 66 |
| 1 request containing two wire attempts | **1** | request ordinal 31 |
| compaction boundary | **1** (diagnostics + completed) | request ordinal 11 |

### Phase profile

The tool mix is stated in the **closed categories** the retained artifact
actually carries. The per-tool-name breakdown is NOT retained evidence: the
transcript the builder read lives outside this evidence directory, so a
per-name count cannot be re-verified from what is retained here.

| Phase | Requests | Tool mix (closed category) | Output tokens | Cache-read tokens | Requests with no tool |
|---|---|---|---|---|---|
| `pre_first_edit` | 31 | 24 command, 9 read, 3 other, 1 search | 3 576 | 2 219 008 | 3 |
| `edit_phase` | 36 | 18 other, 9 read, 8 command, 1 write | 8 210 | 6 521 600 | 0 |
| `post_final_edit` | 70 | 59 command, 10 other | 24 365 | 19 444 224 | 1 |

### The 20 longest model requests (by output tokens)

15 of the 20 longest are in `post_final_edit`; 5 are in `edit_phase`; none is in
`pre_first_edit`. The largest (ordinal 77) emitted 2 660 output tokens for a single
`run_commands` call.
`reasoningTokenCount` is `null` on **3 of the 20** (ordinals 72, 135, 56) and on **29 of the 137
records overall** — recorded as unavailable, never zero.

### The reasoning-token total is a LOWER BOUND

The reported reasoning total of the run is **201 028 reasoning tokens**, and it is a
**lower bound**: it is the sum over the **108** requests whose provider-reported reasoning
count was observable, while **29** observations are unavailable and are recorded as absent
(`null`), never as zero. The true total is therefore **≥ 201 028**. This is verified by
`reasoning.the_total_is_a_lower_bound_with_the_unavailable_observations_counted`, which
reconciles the trajectory sum against the retained usage receipts and asserts both the
total and the unavailable count.

### The two-wire-attempt request (ordinal 31)

`model_wire_reasoning` attempt 1 at 06:49:50.950, attempt 2 at 06:50:28.816 (37.9 s later),
`model_request_finish` at 06:50:56.069. The request itself is the one that produced the
**first observed edit** (`edit_attempt` at 06:49:50.870, 63 ms before the request start).
The second wire attempt is the provider's retry of the same request; the usage observation for
this request reports `observedAttemptCount: 1` with `usageScope: "physical-attempt"`.
This is the ONLY request in the run with more than one wire attempt, and it is the request
that opened the edit phase.

### The compaction boundary (request ordinal 11)

`compaction_diagnostics` (seq 121) then `compaction_completed` (seq 122) at 06:43:27.710/.713,
inside request ordinal 11 — the request that began at 06:42:50.261, spent **37.4 s**,
emitted **1 output token** and **8 191 reasoning tokens**, and ran **no tool**.
The usage observation for that request reports `output_tokens: 8192` (the wire ceiling) against
`clineUsage.outputTokens: 1` — i.e. the request exhausted the output budget on reasoning and
returned nothing usable. The **next** request (ordinal 12) shows the compaction's effect:
input tokens drop from **97 470 → 43 958** and cache-read from **96 256 → 28 416**.
The compaction boundary is therefore causally visible in the usage series, and the
pre-compaction request is identifiable as the one that produced no tool and no text.

**Ordinal 11 is the ONLY compaction boundary, and it must not be conflated with the other
output-exhaustion requests.** Three requests in the run share the exhaustion signature
(`outputTokens <= 1` with `reasoningTokenCount == 8191`): ordinals **11, 25 and 28**. Only
ordinal 11 is followed by a compaction; the successor requests of ordinals 25 and 28 show
**no** context reduction (111 123 → 111 520 and 121 206 → 121 277 input tokens), i.e. their
contexts grew. The distinguishing, evidence-backed criterion for the compaction boundary is
therefore the **context drop in the following request**, not the exhaustion signature alone
(`exhaustion.only_the_compaction_boundary_is_followed_by_a_context_drop`).

### The three output-exhaustion observations are separate from the original incident

The three observations above are facts of **this** trajectory session: every one of the
137 requests was observed on **2026-12-05** (session `1796452877387_95ljn`, incident
`manual-incident-mxa2l3z0-1-3cux01`). They are **not** observations of the original
**2026-12-03** incident (`ACT-CLINEMM-MINIMAX-ORIGINAL-INCIDENT-01`, epoch
`2026-12-03T08:47:34.324Z` → `09:54:54.102Z`), which is a different session on a
different date with its own receipts. The separation is verified mechanically by
`exhaustion.the_three_observations_are_recorded_separately_from_the_2026_12_03_incident`,
which asserts the exhaustion ordinals are exactly `{11, 25, 28}` **and** that the
trajectory's observation dates are exactly `{2026-12-05}` — the `2026-12-03` date never
appears in this trajectory.

Consequence: the three output-exhaustion requests are **evidence about this session**, and
they carry **no** claim about the original 2026-12-03 incident's behaviour. Any comparison
across the two dates is a comparison of two separately-evidenced sessions, and the shared
signature is a property of the observed runs, not a demonstrated invariant of the model.

### The four edit failures and their recovery

Every failure is the same structural category: the editor reported
**"No replacement performed: text not found"** — a stale-context replacement, i.e. the model
re-issued a replacement against content it had read before a prior edit had changed it.
Recovery is uniform and immediate: each failing request is followed by a request that
re-reads the file (`read_files`) or re-checks state (`run_commands`) before the next attempt.

| Failing ordinal | Followed by | Next edit attempt |
|---|---|---|
| 34 | 35 read_files | ordinal 43 |
| 56 | 57 run_commands | ordinal 58 (fails again) |
| 58 | 59 run_commands | ordinal 66 (fails again) |
| 66 | 67 run_commands | ordinal 68+ (succeeds) |

A fifth edit-shaped failure is visible in the transcript but NOT in the trace:
the model called `edit_files`, a tool that does not exist in this runtime — the host rejected it
before execution with `AI_NoSuchToolError`. It is not an `edit_failure` because the executor
never ran; it is an **unavailable-tool call**, and it is the only such call in the run.

## Work attribution: what the evidence supports, and what it does not

The retained evidence supports the **shape** of the run — the phase partition, the
request counts, the token volumes, the closed tool categories, the four edit failures and
the compaction boundary. It does **not** support a verdict about which work was
*necessary* and which was *avoidable*.

**Why the verdict is withheld.** The retained artifacts carry the closed tool CATEGORY
and the token numbers. They do **not** carry the command bodies, the tool arguments or
the task text: the transcript the trajectory builder read lives outside this evidence
directory, and the ledger receipt retained here states only its round accounting. So the
"6-requirement visual correction" objective, the per-command breakdown of the
post-edit phase, and the failure recovery narrative are all readings that **cannot be
re-verified from the retained evidence**.

**What is therefore asserted, and what is not.**

| Claim | Status |
|---|---|
| The run has 137 model requests, split 31 / 36 / 70 across the three phases | **OBSERVED** — reconciles with the retained rows |
| The four edit failures fall on ordinals 34, 56, 58, 66 | **OBSERVED** — from the retained trace member |
| The compaction boundary is ordinal 11, and only ordinal 11 is followed by a context drop | **OBSERVED** — from the retained usage series |
| The three output-exhaustion requests are ordinals 11, 25, 28 | **OBSERVED** — from the retained usage series |
| The post-edit phase is "necessary verification" | **NOT ESTABLISHED** — an attribution, not an observation |
| The repeated stale-context replacements were "avoidable" | **NOT ESTABLISHED** — the repeat is observed; its avoidability is a judgement about the model's intent, which the retained evidence does not carry |
| The `edit_files` call was a "hallucination" | **NOT ESTABLISHED** — the retained trace shows the call was rejected, but the reason for the model issuing it is not retained |

The `accounting.no_post_edit_work_is_classified_as_necessary_without_evidence` check
enforces this in the artifact: **no row of the trajectory carries a necessity or
avoidability judgement**, because the retained evidence does not support one. The
tool-level detail (which command ran in which phase) is reported as the closed
category only.

**The 118 charged TWL rounds.** The ledger receipt records 118 charged rounds and
states explicitly that these are *"runtime round charges (scheduling accounting), not
provider requests, model adherence or useful engineering work"*. They are therefore
**not** evidence of model behaviour in either direction, and they are excluded from
every attribution above.

**Consequence for this ACT.** The convergence evidence qualifies the **evidence
source**, not the model's efficiency. No behavioural verdict — necessary, avoidable, or
otherwise — is issued here, and none is implied by the phase structure. The first
ordinary paired-model experiment is where such a comparison can be made, on a session
whose export carries the invocation identity.

## What remains unavailable (never zero)

- **Reasoning effort** — `PROVIDER_UNAVAILABLE` (the provider warns "unsupported reasoning metadata"
  for minimax / MiniMax-M3.1-Flash; absent from all 137 `effective_model_config` payloads).
- **Per-request causal identity (`modelRequestId`) inside the exported trace** —
  `AVAILABLE_NOT_EXPORTED`; the trajectory's join is ordinal+timestamp, not key-based.
  The export boundary has since been corrected, so a **future** export of this session
  carries the invocation identity and joins by key; this incident's own archive cannot
  be re-exported, so its join stays `INFERRED_HIGH_CONFIDENCE`.
- **Raw prompt / response content** — `REDACTED_BY_POLICY`; never staged.
- **The `edit_failure` category and the tool/edit/compaction payloads** — `AVAILABLE_NOT_EXPORTED`;
  the failure category above is recovered from the retained transcript's tool result, not from the trace.
- **Per-request reasoning token count on 29 of 137 records** — unavailable (`null`); the reported
  total of 201 028 is a lower bound.
- **The task objective and the per-command breakdown of each phase** — not retained evidence:
  the transcript the builder read lives outside this evidence directory, so no claim about what
  the work *was* is asserted here.
