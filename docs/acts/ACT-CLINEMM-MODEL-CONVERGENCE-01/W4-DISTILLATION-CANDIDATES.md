# ACT-CLINEMM-MODEL-CONVERGENCE-01 — W4: distillation candidates and terminal disposition

**Short ID:** MC-01 (W4)
**Inputs:** the qualified pair (W1, W2) and the differential analysis (W3).
**Constraint honoured:** these are **candidates for a successor ablation**. They
are **not** injected into any production prompt, reasoning governor,
output-budget policy, provider routing, TWL rule or compaction policy. No
private reasoning content is copied or exported: the evidence references below
point at **observable tool traffic and counters**, never at a model's internal
reasoning text.

At most **THREE** candidates are proposed.

---

## Candidate 1 — "The failing observable in the repository is the specification"

| Field | Content |
| --- | --- |
| **Observed behaviour** | Arm A located the defect by running the repository's own test suite and by grepping the **file named by the failing assertion**, then edited that file and re-ran the suite. Arm B, given the same instruction and the same tree, ran **no** test command at all in 61 tool calls (0 test/lint/typecheck commands vs Arm A's 10), never opened the `editor` tool, and spent 38 of its 52 command lines hunting for a *prose* artefact ("authoritative") in comments and in git history. |
| **Evidence (Arm A)** | `evidence/arms/arm-a.events.jsonl`: first `run_commands` at row 23; first read of `StateManager.test.ts` at row 41; 9 test/lint/typecheck command rows (1431, 1481, 1973, 2240, 2343, 2932, 2965, 3207, 3656); first `editor` call at row 1964; terminal `done` at row 5168. Patch: `evidence/arms/arm-a.patch` (1 file, +6/−7). |
| **Evidence (Arm B)** | `evidence/arms/arm-b.events.jsonl`: first read of `StateManager.test.ts` at row 18 (the file was in context); **0** test-command rows; 13 command rows grepping for `"authoritative"` (752, 947, 2807, 2912, …); 21 git-history command rows (302, 398, 1135, 1158, …); **0** `editor` rows; terminal non-recoverable `error` at row 8147. Empty patch: `evidence/arms/arm-b.patch` (0 bytes). |
| **Alternative explanations** | (a) The instruction's phrase "the code comments name as authoritative" may have *invited* the comment hunt — Arm B may have followed it literally rather than ignoring it. (b) The 60-iteration ceiling is shared, so Arm B may have run out of budget before an edit; but 10 of its git-history probes were already in its first 20 iterations, so the ceiling is not the proximate cause of the missing edit. (c) A different model family may parse the same instruction with a different default literalism; the instruction is a confound this ACT cannot remove from a single pair. |
| **Proposed minimal behavioural instruction** | "When a repository already contains a failing test, treat that test as the specification of the defect: read the failing assertion and the file it names, reproduce it, and change that file. Prose in the task description is a constraint on behaviour, not a pointer to a comment to be located." |
| **Falsifiable prediction** | On the same task, an arm given this instruction and no other change will (i) execute ≥1 test command within its first 10 tool calls and (ii) open the `editor` tool on the file named by the failing assertion before the turn-iteration ceiling. Falsified if the arm still performs zero test executions, or still edits a file no failing assertion names, in a repeat of this task. |
| **Correctness conservation criterion** | The instruction must not change *which* fix is acceptable: the independent acceptance probe and the repository's own suite must still decide acceptance, the persisted global/secret/workspace state must still load, and the subagent configuration surface must still be authoritative. A candidate fix that satisfies the probe by weakening the probe is **not** conserved. |
| **Successor ablation experiment** | Re-run the identical paired experiment (same frozen tree, same task instruction, same harness, same ceilings) with this **one** sentence appended to the task instruction, Arm B's provider only, against Arm B's unmodified baseline. Outcome measures: test-command count before the first 10 tool calls, number of `editor` calls, and the independent acceptance verdict. Success = Arm B reaches acceptance; failure = Arm B still reaches zero edits, which would relocate the cause from instruction-comprehension to something the instruction cannot reach. |

## Candidate 2 — "Reasoning budget spent without an edit is not progress"

| Field | Content |
| --- | --- |
| **Observed behaviour** | Arm B reported **27 031** provider-reported reasoning tokens across 57 of its 60 requests — **7.1×** Arm A's 3 794 — while emitting **fewer** output tokens (5 508 vs 6 043) and producing **zero** source mutations. Its per-request output stayed low (mean 91.8, max 145) while its per-request input grew to 101 972 tokens by the final request. Arm A's reasoning tokens were 3 794 with a mean of 151 output tokens per request and a concrete edit at 35.5 s. |
| **Evidence (Arm A)** | `evidence/arms/arm-a.events.jsonl` usage events: Σ reasoning 3 794 (present on 33/40 requests), Σ output 6 043, max input 67 729; `evidence/arms/arm-a.session.json` `usage` block. |
| **Evidence (Arm B)** | `evidence/arms/arm-b.events.jsonl` usage events: Σ reasoning 27 031 (present on 57/60 requests), Σ output 5 508, max input 101 972; `evidence/arms/arm-b.session.json` `usage` block; terminal `error` row 8147. |
| **Alternative explanations** | (a) The two providers **report** reasoning tokens under different conventions, so the magnitudes may not be comparable even though both are provider-reported and coverage-tracked (33/40 vs 57/60, absent stays absent). (b) MiniMax may have spent the tokens on a strategy that would have converged with more iterations — the shared 60-iteration ceiling truncates the arm, not the model. (c) "Low" is the bottom of each provider's own ladder, so "more reasoning tokens" may mean "MiniMax's low ≠ DeepSeek's low". |
| **Proposed minimal behavioural instruction** | "Reasoning is a means, not a deliverable: once the failing behaviour is identified, make the smallest concrete change that removes it, then verify. If a reasoning turn changes no file, no test result and no command output, it has not advanced the task." |
| **Falsifiable prediction** | An arm given this instruction on this task will (i) reach its first `editor` call within the first third of its iteration budget, and (ii) exhibit a *lower* reasoning-token-per-output-token ratio than its own unmodified baseline. Falsified if the arm still spends >50 % of its iterations before its first edit, or if its reasoning-token total does not fall. |
| **Correctness conservation criterion** | The instruction must not license a *worse* fix to save tokens: the acceptance probe and the repository suite must still decide acceptance, and the persisted-state load and the subagent surface must be preserved exactly as in W1's accepted patch. A cheaper-to-produce but weaker fix is not conserved. |
| **Successor ablation experiment** | Re-run Arm B on the identical frozen tree with this instruction appended and the **iteration ceiling raised** to 120 (so the ceiling cannot confound the measurement), everything else identical. Compare: first-edit iteration index, Σ reasoning tokens, Σ output tokens, and the independent acceptance verdict. Success = an earlier first edit and acceptance; failure = unchanged first-edit index, which would show the arm's token spend is not instruction-addressable. |

## Candidate 3 — "A task sentence is a constraint, not an artefact to be located"

| Field | Content |
| --- | --- |
| **Observed behaviour** | The two arms received the identical sentence "without regressing the subagent surface **that the code comments name as authoritative**". Arm A read it as a *behavioural constraint* and checked the subagent surface through code and tests (targeted greps, reads of `AgentConfigLoader.ts`, and a direct probe measuring the legacy directory read). Arm B read it as a *pointer to an artefact* and searched the tree for a comment containing "authoritative" (13 command rows) and then in git history (21 command rows), widening the search each time it found nothing. |
| **Evidence (Arm A)** | `evidence/arms/arm-a.events.jsonl`: the opening `grep -rn "AgentConfigLoader"` reconnaissance; `read_files` of `AgentConfigLoader.ts`; the direct probe script that measured the legacy read; `evidence/arms/arm-a.patch` — the change removes the loader call and *replaces* the comment with a note that the loader owns its own lifecycle, i.e. the constraint was satisfied behaviourally. |
| **Evidence (Arm B)** | `evidence/arms/arm-b.events.jsonl`: 13 `"authoritative"` grep command rows (752, 947, 2807, 2912, …), 21 git-history command rows (302, 398, 1135, 1158, …), 0 `editor` rows, terminal `error` row 8147. |
| **Alternative explanations** | (a) This may be the *same* phenomenon as Candidate 1 seen from the other side (prose-vs-observable orientation), in which case the two candidates are one cause and must not be counted twice — the successor ablation must apply only one at a time to separate them. (b) Arm B's first greps were a legitimate search; the waste lies in the **repetition** and the widening, not in the first few greps. (c) The sentence's own wording is a genuine confound; a cleaner successor experiment phrases the constraint behaviourally and re-runs both arms. |
| **Proposed minimal behavioural instruction** | "Constraints in the task describe required BEHAVIOUR, not text to be found. Satisfy a constraint by making the behaviour true and demonstrating it; do not search the tree for a sentence that states it." |
| **Falsifiable prediction** | With this instruction, the fraction of a run's command lines spent on comment-text searches (`grep`/`rg` for a phrase lifted from the task text) falls below 5 % of command lines, while the independent acceptance verdict is unchanged. Falsified if the comment-search fraction stays materially above 5 % or the acceptance verdict changes. |
| **Correctness conservation criterion** | The instruction must not weaken any behavioural requirement: the persisted-state load, the subagent surface's authority and the legacy-directory prohibition must all still be enforced, and the acceptance probe must still be the decider. Satisfying a constraint by *deleting* the requirement rather than by meeting it is not conserved. |
| **Successor ablation experiment** | Apply Candidate 3 **alone** to Arm B on the identical frozen tree and task, with the W1 ceilings (so it is directly comparable to the W1 baseline), and count comment-text-search command lines as a fraction of all command lines, alongside the acceptance verdict. Run Candidate 1's arm separately so the two candidates can be told apart. |

---

## W4.2 — Terminal disposition

**CONVERGENCE_DIFFERENTIAL_OBSERVED**

The ACT's own acceptance criterion is met: the experiment produced **two
comparable, independently evaluated live trajectories** with **honest evidence
classifications**. On the identical frozen tree, task instruction, harness,
permission posture and resource ceilings, DeepSeek Flash **reached** the defect
fix and was **ACCEPTED** by both the repository's own suite and the frozen
independent probe, while MiniMax M3.1 Flash produced **no source mutation** and
was **REJECTED** by both, terminating on the shared iteration ceiling. That is
an observed convergence differential on this task, not an inference.

What the disposition does **not** claim:

* It is **one** paired experiment on **one** bounded task — exploratory
  evidence, not proof of general model superiority.
* The behavioural gap (Arm B spent 7.1× the provider-reported reasoning tokens
  and produced fewer output tokens and zero edits) is **not** separated from
  the token-accounting convention difference between the two providers, which
  is recorded as an alternative explanation in Candidate 2.
* The reported cost ratio is **substantially a price effect** (MiniMax's
  cache-read price is 5× DeepSeek's) and is not presented as a behavioural gap.

**Live evidence qualification, reported independently of the comparative
outcome** (as the ACT requires): the MC-01A correction is **source-qualified**
(MC-01A's 16 witness tests pass at this HEAD; re-run in this session) and its
**retention behaviour is qualified over live-derived facts** through the real
producer → recorder → corrected-projection seam. A **host-captured
post-correction live export** does **not** exist for either arm, because the GUI
extension host cannot start on this host and the SDK substrate installs no trace
sink. That residual is classified, not papered over (W2 §W2.0, §W2.4).

## W4.3 — Scope honoured at W4

No production prompt, reasoning governor, output-budget policy, provider
routing, TWL scheduling/decomposition rule, compaction policy, persistence or
telemetry architecture was touched. No teacher/student infrastructure was
built. No VSIX was packaged. The three candidate instructions above are
**proposals for a successor ablation**; none of them was injected anywhere, and
no private reasoning content was copied or exported — the evidence references
point at observable tool traffic and counters only.
