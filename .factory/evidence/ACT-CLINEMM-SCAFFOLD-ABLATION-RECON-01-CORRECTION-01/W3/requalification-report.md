# W3 — Bounded requalification of the corrected experimental instrument

**ACT:** `ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01`
**Predecessor:** `ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01` (FINAL_HEAD `c7d58dbf2262b573fe710219f2e25f36dcdf7d2f`)
**Purpose:** establish that the CORRECTED instrument works for BOTH workload fixtures and BOTH treatments, using the minimum number of fresh matched trials.

> **This sample claims NOTHING about model capability or workload-class superiority.** It is a
> requalification of the INSTRUMENT. Four trials (one per cell) cannot separate a treatment
> effect from a model effect, and this report does not attempt to.

## 1. Gates executed BEFORE any paid inference

| Gate | Command | Result |
| --- | --- | --- |
| Shared prompt conservation | `cd sdk/packages/shared && bun x vitest run --config vitest.config.ts src/prompt` | **4 files / 61 tests passed**, exit 0 |
| Shared typecheck | `cd sdk/packages/shared && bun run typecheck` | **exit 0** |
| Agents ablation witness | `cd sdk/packages/agents && bun x vitest run --config vitest.config.ts src/agent-runtime.scaffold-ablation01.test.ts` | **1 file / 5 tests passed**, exit 0 |
| Agents typecheck | `cd sdk/packages/agents && bun run typecheck` | **exit 0** |
| Core typecheck | `cd sdk/packages/core && bun run typecheck` | **48 diagnostics — IDENTICAL to the baseline** |

**The core typecheck baseline was measured, not assumed.** The 48 diagnostics were re-measured with
this correction's only production-source change (`sdk/packages/shared/src/index.ts`) stashed:
baseline = **48**, with the change = **48**. **Zero new diagnostics.** All 48 are in unrelated
pre-existing files (`src/extensions/**`, `src/runtime/command-policy/**`,
`src/runtime/orchestration/**`, `src/services/llms/**`,
`../shared/src/runtime/prefix-forensics-analyzer.ts`).

The grader and isolation witnesses (F1, F2) were executed and green BEFORE any inference.

## 2. Fresh trials — one per workload/treatment cell

Route: the predecessor's already-authorized `openrouter` / `minimax/minimax-m2.7` route.
Harness: `sdk/packages/core/scripts/scaffold-ablation-pilot-v2.ts`. Grader: `F2/grader-isolated.ts`.

| # | Cell | Trial identity | Runtime | Acceptance | Terminal | Elapsed | Tools | Iters | Cost (USD) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | wl-a / incumbent | `wl-a__incumbent__rep3` | COMPLETED | ACCEPTED | VERIFIED_SUCCESS | 15 031 ms | 9 | 9 | 0.045555 |
| 2 | wl-a / reduced | `wl-a__reduced-cognitive-scaffold__rep4` | COMPLETED | ACCEPTED | VERIFIED_SUCCESS | 24 151 ms | 14 | 14 | 0.082545 |
| 3 | wl-b / incumbent | `wl-b__incumbent__rep3` | COMPLETED | ACCEPTED | VERIFIED_SUCCESS | 30 494 ms | 5 | 6 | 0.045770 |
| 4 | wl-b / reduced | `wl-b__reduced-cognitive-scaffold__rep3` | COMPLETED | ACCEPTED | VERIFIED_SUCCESS | 13 545 ms | 4 | 5 | 0.023038 |

**All four workload/treatment cells produced a verified success with the corrected instrument.**

### 2.1 The two retained failures

| Artefact | Classification | Why |
| --- | --- | --- |
| `trials/wl-a__reduced-cognitive-scaffold__rep3/` | **INCOMPLETE_EXECUTION** — retained, NOT pooled | The run was interrupted before it wrote a trial record. It has no verdict and is excluded from the matrix with the reason `MISSING_TRIAL_RECORD`. Its provider-request captures are preserved. |
| `trials/wl-a__incumbent__rep3/` (recorded verdict) | **ARTIFACT_NOT_EVALUATED** — an INSTRUMENT failure, preserved | The first attempt revealed a defect in the v2 harness: the grader was launched with the literal name `"bun"`, which is not on `PATH` in every environment, so the grader process never started. The model execution had completed and its artefacts were preserved. The harness was fixed to launch the grader with `process.execPath`. The trial's **recorded verdict was left untouched** (`ARTIFACT_NOT_EVALUATED`) and the artefacts were **regraded offline with the corrected grader — with NO new model inference** (`W3/requalification-regrade.json`). The corrected verdict is `VERIFIED_SUCCESS`; the recorded verdict is preserved and reported alongside it. |

This is the F4 classification working as designed: a grader that cannot launch is an **instrument**
outcome, never a model-correctness outcome, and it is never silently converted into a success.

## 3. Exact experimental instrument identity (recorded at execution time)

| Dimension | Value |
| --- | --- |
| Grader | `F2/grader-isolated.ts`, sha256 `8869df95face…` (identical across all four trials) |
| Harness | `sdk/packages/core/scripts/scaffold-ablation-pilot-v2.ts` (sha recorded in each trial record) |
| Fixture (wl-a) | tree sha256 `871ec8739173b120…` |
| Fixture (wl-b) | tree sha256 `92e45cbc4bfbbce5…` |
| Configured prompt (incumbent) | sha256 `6678eb77398a1906…` / `54a6f7935a563b9d…` (wl-a / wl-b), 4 702 bytes |
| Configured prompt (reduced) | sha256 `391bdaa0ef4fb35f…` / `46e5185a399f80e4…` (wl-a / wl-b), 3 911 bytes |
| Model configuration | `openrouter` / `minimax/minimax-m2.7`, maxIterations 14, timeout 1 200 000 ms |
| Sessions | `1796463593846_o5tx8`, `1796463709298_e5vs9`, `1796463762318_9faa7`, `1796463821510_fgvgy` |

The manifest at `W3/trial-manifest.json` **consumes** these recorded identities. The F5 witness
proved it does not re-hash the current source to describe a historical trial.

## 4. Request authority (F3)

Each trial directory carries its own `.provider-request-captures/` directory, produced by the
repository's EXISTING provider-request capture boundary in `summary` mode. The captures are
correlated to the trial's session/run/iteration, contain digests and sizes only, and contain no
prompt text, no credential and no reasoning content. `.system-prompt.used.txt` is classified as a
**PRE_DISPATCH_CONFIGURED_PROMPT_ARTEFACT** — what the harness configured, not proof of delivery.

## 5. What this sample does and does not establish

**Establishes (instrument validity):**
- The corrected grader accepts a conforming implementation and rejects nonconforming ones **under
  isolation** (F1 + F2).
- The isolated grader returns the SAME verdicts as the in-process grader (F2 W7): isolation changes
  the authority, not the correctness.
- Runtime outcome and artefact acceptance remain separate; an aborted or resource-exhausted
  execution cannot become a verified success (F4).
- The trial provenance binds every identity dimension at execution time, and the manifest consumes
  the recorded identities (F5).
- The treatment mechanism remains default-off, byte-identical to production in the incumbent arm,
  and removable (F6).

**Does NOT establish:**
- Any model-capability claim, and any workload-class superiority claim. Four trials, one model,
  one repetition per cell.
- Any production qualification. The workloads remain synthetic-derived.
- The predecessor's pilot conclusions: those were computed under the contract F1 found ambiguous,
  and are superseded by `F1/regrade-historical.json`, which records **4 WL-A trials flipping
  VERIFIED_SUCCESS → VERIFIED_FAILURE**.

## 6. Artefacts

| Artefact | Path |
| --- | --- |
| Trial manifest (v2) | `W3/trial-manifest.json` |
| Regrade with the isolated grader | `W3/requalification-regrade.json`, `W3/requalification-regrade.txt` |
| Regrade script | `W3/regrade-with-isolated-grader.ts` |
| Trial directories (4 valid + 1 incomplete, retained) | `W3/trials/` |
| Per-trial provider-request captures | `W3/trials/*/.provider-request-captures/` |
