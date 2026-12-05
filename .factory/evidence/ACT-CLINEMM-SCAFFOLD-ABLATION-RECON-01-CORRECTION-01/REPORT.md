# ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — Closure report

**Predecessor:** `ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01` (FINAL_HEAD `c7d58dbf2262b573fe710219f2e25f36dcdf7d2f`)
**Purpose:** experimental instrument validity and authority closure. The predecessor's architecture findings, experimental seam, raw observations, invalid trials and canonical acceptance history are PRESERVED. The cross-model evaluation matrix was NOT started.

## 0. Terminal disposition

**`SCAFFOLD_EVAL_INSTRUMENT_QUALIFIED`**

The experimental instrument is qualified for use by the already-selected successor
`ACT-CLINEMM-CROSS-MODEL-SCAFFOLD-EVAL-01`, which this ACT **authorises but does not implement**.

The qualification rests on executable witnesses for every instrument obligation (F1–F6), on
conservation gates that were executed before any paid inference, and on four fresh matched trials —
one per workload/treatment cell — that all produced a verified success with the corrected instrument.

## 1. F1–F6 disposition

| Item | Disposition | Decisive executable result |
| --- | --- | --- |
| **F1** — WL-A grader full-contract correctness | **CORRECTED** | The four mandated ties are EXACT ties; the NEGATIVE ties (`-1.125`, `-2.625`) discriminate half-away-from-zero from `Math.round`'s half-toward-+∞. The corrected grader ACCEPTS a conforming implementation and REJECTS half-up, half-even, truncating and wrong-rendering ones. The predecessor grader ACCEPTED the half-up and the wrong-rendering implementations. |
| **F2** — Grader and environment authority | **CORRECTED, with a recorded host limitation** | Positive control: agent-authored code could reach the grader source, hidden answers, previous trials, credentials, the grader directory, processes and the network — all 7 ALLOWED. Restricted: all 7 DENIED (`ERR_ACCESS_DENIED`). macOS Seatbelt **cannot be applied on this host** (`sandbox_apply: Operation not permitted`); the Node permission model — already used by `sdk/packages/policy-host` — is the boundary actually established. |
| **F3** — Request authority | **CORRECTED** | `.system-prompt.used.txt` reclassified as a PRE_DISPATCH_CONFIGURED_PROMPT_ARTEFACT. The repository's EXISTING provider-request capture boundary, in `summary` mode, wrote exactly one capture correlated to the session/run/iteration, containing no raw payload, no prompt text, no credential and no reasoning content, and COUNTING reasoning blocks without storing them. |
| **F4** — Outcome classification | **CORRECTED** | 32 witnesses. An ABORTED execution with an accepted artefact is `RUNTIME_NOT_COMPLETED`, never `VERIFIED_SUCCESS`; resource exhaustion is retained as `RESOURCE_LIMIT_EXCEEDED`; provider and environment failures stay distinguishable; a grader error is `ARTIFACT_NOT_EVALUATED`, never a model-correctness failure; missing measurements stay `null`; missing/duplicated/malformed records are rejected WITH A REASON; tool executions are counted from ONE authoritative source. |
| **F5** — Trial provenance | **CORRECTED** | 13 witnesses. Every identity dimension is bound at execution time. The discriminating witness: after the recorded source CHANGED, the regenerated manifest STILL reports the historical digest and does not substitute the current identity. Generation is read-only with respect to trial directories. |
| **F6** — Export boundary | **NARROWED** | The unnecessary export `ACT_PROMPT_WITHOUT_EXECUTION_TRANSITION_CLAUSES` was REMOVED from `@cline/shared`'s public surface; the built package now exposes exactly ONE runtime symbol for the experiment. The export map was NOT widened. The remaining temporary export is documented with an explicit removal trigger. The incumbent arm is byte-identical to the production prompt. |

## 2. Actual executable witnesses and results

| Witness suite | Transcript | Result |
| --- | --- | --- |
| F1 grader contract + historical regrade | `F1/f1-grader-witnesses.txt`, `F1/regrade-historical.json` | **PASSED** — exact ties proved; discriminating set `["-1.125","-2.625"]`; corrected grader accepts conforming / rejects all nonconforming; predecessor grader accepted both the half-up and the wrong-rendering implementations; 12 historical trials examined, 4 flipped, 8 unchanged |
| F2 isolation + conservation | `F2/f2-isolation-witnesses.txt` | **PASSED** — 7/7 escapes reachable unrestricted, 7/7 denied under isolation; isolated grader = same verdicts as in-process; WL-B changes only `answer.txt`; WL-A scope exactly `src/money.mjs` |
| F3 request authority | `F3/f3-request-evidence.txt` | **PASSED** — one capture written and correlated; no raw payload / prompt text / credential / reasoning content; reasoning blocks counted (1), content never stored; digest join proves the capture reflects the DISPATCHED request |
| F4 outcome classification | `F4/f4-outcome-witnesses.txt` | **PASSED — 32 witnesses, 0 failures** |
| F5 trial provenance | `F5/f5-provenance-witnesses.txt` | **PASSED — 13 witnesses, 0 failures** |
| F6 export boundary | `F6/f6-export-boundary.txt` | **PASSED — 14 witnesses, 0 failures** |

### 2.1 Conservation gates executed BEFORE any paid inference

| Gate | Result |
| --- | --- |
| `cd sdk/packages/shared && bun x vitest run --config vitest.config.ts src/prompt` | **4 files / 61 tests passed**, exit 0 |
| `cd sdk/packages/shared && bun run typecheck` | **exit 0** |
| `cd sdk/packages/agents && bun x vitest run --config vitest.config.ts src/agent-runtime.scaffold-ablation01.test.ts` | **1 file / 5 tests passed**, exit 0 |
| `cd sdk/packages/agents && bun run typecheck` | **exit 0** |
| `cd sdk/packages/core && bun run typecheck` | **48 diagnostics — IDENTICAL to the measured baseline** (baseline re-measured with this correction's only production-source change stashed: 48 vs 48 → **zero new diagnostics**) |
| `bun run verify:repository-hygiene` | **PASS: 16 122 tracked paths, 0 ephemeral root fixtures** |

## 3. Historical evidence whose interpretation has changed

**The predecessor's historical artefacts are PRESERVED. Their verdicts are NOT overwritten. A
separate regrade records the corrected interpretation** (`F1/regrade-historical.json`).

1. **The WL-A contract was AMBIGUOUS, and the retained implementations were NONCONFORMING to the
   intended contract.** The predecessor's TASK.md said only "rounded to two decimal places (to the
   nearest)" and never stated a tie policy, while the predecessor grader's own check name and the
   fixture's source comment both said "half away from zero". All four retained WL-A implementations
   used `Math.round(parsed * 100) / 100`, which is half toward +∞ and differs from the intended
   contract on the negative ties. **TASK.md now states the tie policy explicitly**; the grader
   enforces it. Correctness was NOT redefined to preserve the historical passes.
2. **Four historical WL-A verdicts flip** `VERIFIED_SUCCESS → VERIFIED_FAILURE`
   (`wl-a__incumbent__rep1`, `wl-a__incumbent__rep2`, `wl-a__reduced-cognitive-scaffold__rep1`,
   `wl-a__reduced-cognitive-scaffold__rep2`). The predecessor's headline "reduced arm 4/4, incumbent
   arm 3/4" therefore does not survive: under the corrected contract the WL-A arm was 0/4 in BOTH
   arms, and the successor's WL-A workload must be RE-BASELINED, not inherited.
3. **The predecessor's `.system-prompt.used.txt` label was overstated.** The predecessor manifest
   called it "modelVisiblePrompt"; it is a PRE_DISPATCH_CONFIGURED_PROMPT_ARTEFACT. The delivered
   request is evidenced by the provider-request capture, not by that file.
4. **The predecessor's timing prose is corrected.** `incumbent_overhead = +4.120` on WL-B means the
   incumbent arm took **approximately 5.120 TIMES the reduced arm's elapsed duration**
   (overhead = (incumbent − reduced) / reduced, so the ratio is 1 + 4.120 = 5.120). The predecessor
   described this as "4.1× slower", which understated the ratio. The underlying measurements are
   unchanged; only the interpretation was wrong.
5. **The predecessor's manifest generator mapped `accepted === true` to `VERIFIED_SUCCESS`
   irrespective of the runtime outcome.** Under the corrected classification an aborted execution can
   never become a success. No historical trial was actually aborted, so no historical verdict changes
   on this ground.

## 4. Exact experimental instrument identity

| Dimension | Value |
| --- | --- |
| Grader | `.factory/evidence/…-CORRECTION-01/F2/grader-isolated.ts` + `grader-isolated-probe.mjs`, sha256 `8869df95face…` (identical across all four fresh trials) |
| Contract-corrected in-process grader | `…-CORRECTION-01/F1/grader-v2.ts` |
| Harness | `sdk/packages/core/scripts/scaffold-ablation-pilot-v2.ts` |
| Outcome classifier | `sdk/packages/core/scripts/scaffold-ablation-outcome.ts` |
| Provenance module | `sdk/packages/core/scripts/scaffold-ablation-provenance.ts` (`scaffold-ablation-provenance-v1`) |
| Manifest generator | `sdk/packages/core/scripts/scaffold-ablation-manifest-v2.ts` |
| Treatment mechanism | `sdk/packages/shared/src/prompt/experimental/scaffold-ablation.ts` (default-off, one public runtime symbol) |
| Fixture (wl-a) tree sha256 | `871ec8739173b120…` |
| Fixture (wl-b) tree sha256 | `92e45cbc4bfbbce5…` |
| Configured prompt | incumbent 4 702 bytes (`6678eb77398a1906…` / `54a6f7935a563b9d…`), reduced 3 911 bytes (`391bdaa0ef4fb35f…` / `46e5185a399f80e4…`) |
| Model configuration | `openrouter` / `minimax/minimax-m2.7`, maxIterations 14, timeout 1 200 000 ms |
| Isolation boundary | Node permission model (`--permission`); the trial directory is the only readable root, writes go to a private scratch root, and there is no `--allow-net` and no `--allow-child-process` |

## 5. Fresh trial results (executed)

| Cell | Trial identity | Runtime | Acceptance | Terminal | Elapsed | Tools | Iters | Cost (USD) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| wl-a / incumbent | `wl-a__incumbent__rep3` | COMPLETED | ACCEPTED | VERIFIED_SUCCESS | 15 031 ms | 9 | 9 | 0.045555 |
| wl-a / reduced | `wl-a__reduced-cognitive-scaffold__rep4` | COMPLETED | ACCEPTED | VERIFIED_SUCCESS | 24 151 ms | 14 | 14 | 0.082545 |
| wl-b / incumbent | `wl-b__incumbent__rep3` | COMPLETED | ACCEPTED | VERIFIED_SUCCESS | 30 494 ms | 5 | 6 | 0.045770 |
| wl-b / reduced | `wl-b__reduced-cognitive-scaffold__rep3` | COMPLETED | ACCEPTED | VERIFIED_SUCCESS | 13 545 ms | 4 | 5 | 0.023038 |

**All four cells produced a verified success with the corrected instrument.** Two failures are
retained and NOT pooled: an interrupted wl-a reduced trial with no trial record (excluded with
`MISSING_TRIAL_RECORD`), and the wl-a incumbent trial whose RECORDED verdict remains the instrument
failure `ARTIFACT_NOT_EVALUATED` (its grader could not launch because the harness used a literal
runtime name absent from `PATH`); its preserved artefacts were regraded offline with the corrected
grader and **no new model inference**, giving `VERIFIED_SUCCESS`, with the recorded verdict preserved
alongside it.

**This sample supports NO model-capability and NO workload-superiority claim.** It qualifies the
instrument only.

## 6. Remaining uncertainty

**Source-qualified** (established by reading the implementation and by executed witnesses):
- The grader contract, its tie policy, its behavioural coverage, and its isolation from
  agent-authored code.
- The separation of runtime outcome from artefact acceptance, and the matrix-admission rules.
- The trial provenance and the manifest's identity consumption.
- The default-off, removable, experiment-scoped nature of the treatment mechanism.

**Model-backed (live trials, synthetic-derived workloads, one model, one repetition per cell):**
- That the corrected instrument produces a verified success on BOTH fixtures in BOTH treatments.
- Nothing about model capability, treatment effect size, or workload-class dependence.

**NOT established, and explicitly out of scope here:**
- Any production qualification. The workloads remain synthetic-derived reproductions.
- The predecessor's pilot conclusions, which are superseded where §3 changes their interpretation.

**Unavailable observations (unchanged):** returned model id; context/output limits; provider-reported
reasoning/cached-token detail beyond the usage summary; time to first executable evidence; a
per-trial compaction counter; the model's private reasoning (deliberately not acquired — F3 proves
the capture boundary never stores it).

**Known environment limitation:** the repository's OS-level sandbox (macOS Seatbelt) **cannot be
applied on this host** (`sandbox_apply: Operation not permitted`), so the isolation boundary that was
proven here is the Node permission model, not an OS capability boundary. On a host where Seatbelt
applies, the same grader can be run under the stronger boundary; that upgrade is a successor-side
decision, not a blocker for the instrument's validity.

## 7. Non-blocking residue

- **Whitespace residue — NON-BLOCKING.** `F1/f1-grader-witnesses.txt` carries 9 lines with trailing
  whitespace (column alignment in the witness tables) and each trial's `.system-prompt.used.txt`
  carries 1. These are raw captures and transcripts. **They were NOT modified for cosmetic
  hygiene.**
- **Digest residue — NON-BLOCKING.** The predecessor's recorded grader/harness digests still
  describe the predecessor's files, which remain unmodified; the corrected instrument's digests are
  recorded separately in the fresh trial provenance. **No historical digest was rewritten.**
- The 48 core typecheck diagnostics are pre-existing (baseline measured, not assumed) and are not
  this ACT's to repair.

## 8. Successor — exactly one, authorised, NOT implemented here

**`ACT-CLINEMM-CROSS-MODEL-SCAFFOLD-EVAL-01`** is AUTHORISED by this closure.

It inherits the corrected instrument in §4 and must observe three constraints carried forward from
this correction:
1. **Re-baseline the WL-A workload** against the corrected contract before comparing arms; the
   predecessor's WL-A verdicts do not transfer.
2. **Read the WL-B timing as a ratio**: `incumbent_overhead = +x` means `1 + x` TIMES the reduced
   arm's elapsed duration.
3. **Keep the F1–F6 instrument invariants**: the isolated grader, the separated runtime outcome and
   artefact acceptance, the execution-time provenance, and the recorded-identity manifest.

**This ACT does not open or implement the successor.**
