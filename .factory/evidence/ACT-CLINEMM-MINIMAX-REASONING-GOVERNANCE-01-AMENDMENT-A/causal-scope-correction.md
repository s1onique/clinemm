# W3 — Causal-scope correction

**Work item:** `W3-CAUSAL-SCOPE`
**Additional live provider requests:** **ZERO**
**Production source delta:** **NONE**
**Frozen evidence:** read-only, byte-for-byte preserved.

## 1. Why this correction exists

The predecessor ACT drew causal conclusions from its live experiment that its
own evidence does not support. The conclusions were not false; they were
**over-scoped**: they were generalised from a SYNTHETIC, CONTROLLED setting to
the ORIGINAL live incident, which was never reproduced.

This correction narrows the claims to what the evidence actually establishes.
It does NOT overturn the native-effort qualification, which stands.

## 2. The corrected hypothesis dispositions

| Hypothesis | Predecessor outcome | **Corrected outcome** |
|---|---|---|
| H1 incorrect effort serialization | REFUTED | **REFUTED** (unchanged) |
| H2 loss of reasoning configuration | REFUTED | **REFUTED** (unchanged) |
| H3 unsupported / ineffective native controls | REFUTED | **REFUTED** (unchanged) |
| H4 intrinsic excessive reasoning despite correct controls | NOT SUPPORTED | **NOT SUPPORTED** (unchanged) |
| **H5 harness prompting / accumulated context inducing excessive reasoning** | **REFUTED** | **UNRESOLVED_FOR_ORIGINAL_INCIDENT** |
| H6 output-budget exhaustion / recovery amplification | NOT OBSERVED | **NOT OBSERVED** (unchanged) |

### H5 — why the predecessor's REFUTED does not hold

The predecessor's basis was: *"At 46k synthetic tokens the symptom still does
not appear at low effort; the effect is effort-driven, not context-driven."*

That inference does not follow. The experiment varied **synthetic context
length**, and concluded about **accumulated conversation**. These are not the
same quantity:

- **Synthetic context length is not transcript equivalence.** The context-scale
  probe padded the prompt with deterministic synthetic "prior session log"
  lines (`buildContextPadding`). The reported incident involved an ACCUMULATED
  REAL conversation: a real prompt, real prior turns, real tool results, real
  assistant reasoning, at a real point in a real session. A synthetic filler
  of the same token count carries none of that structure, none of that
  salience, and none of the model's own prior reasoning. The probe therefore
  varied a proxy for context SIZE while the hypothesis is about the CONTENT
  and SHAPE of an accumulated transcript.
- The refutation was further undermined by the measurement defect corrected in
  W2: the stream-timing observations that would have supported a
  context-driven latency claim were `BUFFERED_STREAM_OBSERVATION`.

**H5 is therefore `UNRESOLVED_FOR_ORIGINAL_INCIDENT`.** The original incident
is neither reproduced nor excluded.

## 3. The recorded scope limitations

### 3.1 The output ceiling was not the incumbent's

The live gateway experiment used a **common 32768 output ceiling** across
every arm (`COMMON_MAX_OUTPUT_TOKENS = 32_768`), so that a deliberately small
ceiling would not manufacture output exhaustion on the higher-effort arms and
bias the comparison. That is a sound experimental control.

But it means the live runs were **not** the incumbent request as the incumbent
actually issues it: the incumbent's production **LOW** default output ceiling
is **8192**. The experiment therefore qualified the native effort control at a
**4× larger output allowance** than the incumbent uses. Any conclusion that
depends on the output ceiling being the incumbent's is out of scope. The
ceiling difference was disclosed in the predecessor evidence; it is restated
here because it bounds the causal scope.

### 3.2 The dogfood extension was not the qualification subject

The **installed dogfood extension** was version `4.1.26-2128a66ac` (commit
`2128a66ac`), an **ANCESTOR** of the ACT's ENTRY_HEAD
`31c1b59a614464e8951fe3f48c8f05a29cb791a1`. The source-level qualification
subject was the ACT's SUBJECT_HEAD `2b416aa1dae48a342d5cd2215eb9405d9bcb1a10`.

The dogfood profile supplied the **credential and the persisted configuration**
(the route, the model id, the persisted `effort: "low"`). It was **not** the
build under test. Consequently:

- The live runs exercised the **installed extension's** request path, not the
  qualified source's request path.
- The **wire** qualification (which is source-level, at SUBJECT_HEAD) is the
  load-bearing evidence for the serialization claims; the live arm comparison
  is corroborating evidence measured on a nearby but different build.

### 3.3 Post-compaction production-path propagation was not exercised

The predecessor recorded the post-compaction inference as `NOT_APPLICABLE` at
the qualified seam, on the source-grounded basis that compaction is
implemented in `@cline/core` and not in the `@cline/llms` request path, and
that the reasoning projection is re-established by the same
`provider-settings.ts` → gateway boundary on every request.

That reasoning is sound **for the seam that was qualified**. But it does not
establish that the reasoning configuration survives the **production
compaction path** end to end: the post-compaction production-path propagation
was **not directly exercised**. It is a source-grounded inference, not an
observation.

### 3.4 Absence of a serialized numeric budget is not proof of provider non-support

The predecessor observed that ClineMM emits **no** `thinking.budget_tokens`
and no `thinking.type: "enabled"` for this route, and concluded that the
numeric-budget discriminator was `NOT_APPLICABLE` because the incumbent does
not rely on one.

The first half is an observation about **what this client serializes**. The
second half is an observation about **what this client relies on**. Neither
one is an observation about **what the provider supports**. The absence of a
serialized numeric budget is **not proof of provider non-support**; it means
the question was never asked of the endpoint in this experiment.

## 4. What REMAINS accepted

| Item | Disposition |
|---|---|
| **The native-effort qualification** | **ACCEPTED.** The native MiniMax M3.1 Flash reasoning effort is correctly serialized at the FINAL wire for every supported effort (REAL_PRODUCTION_SEAM); an explicit `None` is rejected before transport and an unspecified effort omits the control; the effort survives the successor-after-tool-result and the retry path; the endpoint honours the ladder live and monotonically. These are **source-level structural** and **live** results that Amendment A does not disturb. |
| **MM-RG-02 (a reasoning governor)** | **NOT_AUTHORIZED.** The evidence does not justify it, and the corrected scope does not strengthen the case for it: at the incumbent's configured effort the qualified path shows no material residual reasoning overhead. |
| **The original performance symptom** | **NOT_REPRODUCED.** On either synthetic fixture, at any context scale, at every effort. The symptom was not reproduced — and, per §2, it was also not excluded for the original incident. |

## 5. The retraction list

The following predecessor claims are **RETRACTED** as over-scoped. They are
withdrawn as claims; the underlying observations are preserved in the frozen
receipts and remain usable within the corrected scope.

| # | Retracted claim | Where it appeared | Why |
|---|---|---|---|
| R1 | "H5 harness prompting / accumulated context inducing excessive reasoning — **REFUTED**" | `exit-report.md` §4; `.factory/acts/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01.md` hypothesis table | A synthetic context-length probe cannot refute a hypothesis about an accumulated real transcript (§2) |
| R2 | "the effect is **effort-driven, not context-driven**" | `exit-report.md` §4 (H5 basis) | Same defect as R1; the experiment did not vary the quantity the hypothesis is about |
| R3 | "Time to first valid tool call on the simple fixture was ~1200 ms at low versus 7060 ms at max" and "median time to first valid tool call low 1734 ms, max 2996 ms", presented as incremental stream latency | `exit-report.md` §1 Q5 and §1 Q7 | These are `BUFFERED_STREAM_OBSERVATION` (W2): the body was drained before the consumer saw it |
| R4 | "the primary metric (elapsed time per accepted fixture) is lowest at medium (**512.67 ms**), then low (725.17 ms), then max (817.00 ms)" and the `primary_metric_value` table | `exit-report.md` §1 Q7; `comparison.json` | The metric divided a MEDIAN by a COUNT; the corrected values are D 3204.83, A 4687.67, B 4258.00, C 3329.00, E 4786.17, A/C pooled 4348 (W1) |
| R5 | "Provider-reported reasoning tokens on the architectural fixture F2: **low 39–74, medium 77–160, max 118–332**" as per-arm totals | `exit-report.md` §1 Q5, §1 Q7, §4 H3; the ACT record; the ledger acceptance basis | The aggregation reported only the FIRST non-zero observation of each run and discarded the rest (arm A/F2/rep2 is 74 **and** 30 = 104; arm E/F2/rep2 is 118 **and** 124 = 242). The corrected accounting sums the observations and reports coverage (W1) |
| R6 | "executable acceptance: low **8/8 accepted**, medium 6/6, max 6/6, omitted 5/6" presented as executable correctness | `exit-report.md` §1 Q7, §2 | The F2 verdicts are `STRUCTURAL_FIXTURE_ACCEPTANCE`: a regex conservation checker over written source that is never compiled or executed (W2) |
| R7 | "**68** live provider requests" as the total request account of the experiment | `exit-report.md` §2; the ACT record; the ledger acceptance basis | 68 is the **qualified** subtotal (52 primary + 12 context-scale + 4 exact-head). The **total observed** account is **88**, including the 20 retained pilot requests (W4) |
| R8 | "The reported excessive-reasoning performance symptom was **NOT reproduced** on either fixture **at any context scale**", read as settling H5 | `exit-report.md` §3 D5, §4 | NOT_REPRODUCED stands for the fixtures tested; it does not settle the original incident (R1) |
| R9 | "H4 ... is 100% correct" / "100% executable correctness" | `exit-report.md` §1 Q11, §4 H4 | Depends on the F2 verdict class (R6) |

### What is NOT retracted

The following stand unchanged and are not in dispute:

- The route, the model id, and the persisted incumbent configuration.
- The native-effort wire serialization at the FINAL body, for every supported
  effort, at the qualified source head.
- The rejection of an explicit `None` before transport and the omission of an
  unspecified effort.
- The successor-after-tool-result and retry path conservation.
- The live monotone ladder on the qualified path.
- The conservation of the neighbouring providers (Qwen, DeepSeek, non-M3.1
  MiniMax) and of the compaction / retry-cardinality behaviour.
- The **NOT_REPRODUCED** status of the original performance symptom on the
  fixtures that were actually run.

## 6. The standing qualification of the native effort

**The native-effort qualification remains accepted.** Amendment A corrects the
**computation** of the aggregates and the **scope** of the causal claims; it
does not disturb the structural wire qualification, the live ladder, or the
neighbouring-provider conservation.

**MM-RG-02 remains NOT_AUTHORIZED.** A reasoning watchdog or governor would
add machinery for a defect that the corrected evidence still does not
establish.

**The original-incident evidence continuation remains GO.** The only remaining
way to settle H4/H5 against the real transcript is a bounded continuation
that captures the incident session's actual prompt and accumulated
conversation and re-runs the comparison at the persisted `low` effort — and,
per W2, that continuation must use the corrected harness boundaries before any
timing-sensitive measurement is taken from it.

## 7. Gates

| Gate | Result |
|---|---|
| Additional provider requests | **0** |
| Production source delta | **NONE** |
| Frozen evidence | preserved byte-for-byte (12/12 `OK` against the predecessor `SHA256SUMS`) |
