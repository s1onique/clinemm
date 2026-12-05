# ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01

**Title:** Cognitive scaffolding reconnaissance and bounded empirical ablation feasibility
**Alias:** PAGI-01
**Repository:** `s1onique/clinemm` @ `main`
**Epic:** `EPIC-CLINEMM-POST-AGI-ARCHITECTURE`
**Class:** RECON + bounded model-backed experiment
**Authorization:** bounded experimental contrast and pilot AUTHORIZED. **Production behaviour changes NOT AUTHORIZED.** The experimental seam is default-off, explicitly selected, and removable.
**Status:** CLOSED

## 0. Terminal disposition

**SCAFFOLD_ABLATION_PILOT_COMPLETE**

The production scaffolding surface was inventoried from source (20 mechanisms,
source-backed), a meaningful and observable A/B contrast was established, the
contrast was qualified by executable conservation witnesses at the assembly AND
the runtime dispatch seam, and a valid bounded matched pilot of 8 model-backed
trials was completed. The pilot conclusion is **MIXED_WORKLOAD_DEPENDENT** — it
favours neither arm uniformly, and it authorises no promotion.

## 1. Identity

| Fact | Value |
| --- | --- |
| ENTRY_HEAD | `b78e27cc57d2dec655f4ed285b36f84a54be3691` |
| ENTRY_TREE | `58c6353d43217ad91880383a296596ff06e4719f` |
| SUBJECT_HEAD | `aa7835cb0e443a128c125756fc35a5464903c5e7` (source + evidence) |
| FINAL_HEAD | the head at closure — the last commit in the table below (this report's identity and the canonical ledger acceptance) |
| ACTIVE_BRANCH | `main` (no branch created) |
| WORKTREE_STATUS | clean at closure (`git status --porcelain` → 0 lines) |
| STASH_IDENTITIES | none (`git stash list` → 0 entries) before and after |
| LEDGER_AUTHORITY | `LEDGER_AUTHORITATIVE` — canonical ledger `.leamas/ledger/`; the epic `EPIC-CLINEMM-POST-AGI-ARCHITECTURE` and item `ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01` were created with the `leamas` CLI (no hand edits) |
| CANONICAL ACT PATH | `.factory/acts/` (the forbidden `factory/acts/` path was not created) |

### Commits

| Commit | Content |
| --- | --- |
| `aa7835cb0e443a128c125756fc35a5464903c5e7` | W0–W4: scaffold inventory, request-authority trace, bounded experiment contract, the experimental seam, the executable conservation witnesses, the pilot harness, the graders, the fixtures, and all trial records |
| `d8f9d5e801f45a63ad817c801e7cf0b6d0988fac` | This terminal report, and the creation of the canonical epic and work item |
| `3af9a56cbbc5435c27f82b4e7b3679d63a110060` | Canonical ledger closure: the ACT execution record with the terminal disposition, the four bound evidence records, and the re-rendered derived board |
| *(this commit)* | This report's identity correction, the binding of the contrast-contract evidence to the remaining acceptance criterion, and the canonical engineering acceptance (item lifecycle `closed`, acceptance `accepted`) |

### Evidence locations

| Artefact | Path |
| --- | --- |
| W0 preflight | `.factory/evidence/ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01/W0-preflight.md` |
| W1 scaffold inventory (JSON) | `.factory/evidence/ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01/W1-scaffold-inventory.json` |
| W1 request-authority trace | `.factory/evidence/ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01/W1-request-authority-trace.md` |
| W2 experiment contract | `.factory/evidence/ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01/W2-experiment-contract.md` |
| W3 witness results | `.factory/evidence/ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01/W3-witnesses.md` |
| W4 pilot report | `.factory/evidence/ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01/W4/REPORT.md` |
| W4 trial manifest (JSON, derived) | `.factory/evidence/ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01/W4/trial-manifest.json` |
| W4 valid trial records | `.factory/evidence/ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01/W4/trials/*/trial-record.json` |
| W4 PRESERVED invalid arm | `.factory/evidence/ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01/W4/invalid-wl-b-v1/` |
| Experimental seam | `sdk/packages/shared/src/prompt/experimental/scaffold-ablation.ts` |
| Conservation witnesses | `sdk/packages/shared/src/prompt/scaffold-ablation01.test.ts`, `sdk/packages/agents/src/agent-runtime.scaffold-ablation01.test.ts` |
| Pilot harness | `sdk/packages/core/scripts/scaffold-ablation-pilot.ts` |
| Independent grader | `.factory/evidence/ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01/W4/grader.ts` |

## 2. Research answers

### Q1 — What cognitive interventions does ClineMM actually impose on the model during execution?

**Claim.** ClineMM's model-visible cognitive surface is far smaller than the
"Factory methodology / ACT workflow" framing suggests. Of the mechanisms located
in the inspected production paths, **only one family is a purely prescriptive,
always-present, model-facing cognitive intervention**: the Act-mode
execution-transition contract (five paragraphs at
`sdk/packages/shared/src/prompt/system/act.ts:53-61` — gather the minimum
context / prefer executable evidence / do not reread unchanged source ranges /
aim for the first meaningful edit within five inspection rounds / keep planning
brief). Everything else located is either substrate (enforcement, facts,
authority, durable knowledge), a recovery compensation, or an operator-owned
optional injection.

**Evidence.** The W1 inventory (20 mechanisms, each with a source locator and
authority origin) plus the W1 request-authority trace, which traced each family
to the assembly seam (`buildClineSystemPrompt`) and the dispatch seam
(`AgentModelRequest.systemPrompt` / `messages`).

**Scope.** The inspected production paths are the SDK prompt assembly
(`sdk/packages/shared/src/prompt/`), the agent runtime
(`sdk/packages/agents/src/agent-runtime.ts`), the runtime builder
(`sdk/packages/core/src/runtime/orchestration/`), the task-work-ledger
model-facing projections (`apps/vscode/src/sdk/task-work-ledger/`), the
extension tool schemas (`sdk/packages/core/src/extensions/tools/`) and the VS
Code session factory (`apps/vscode/src/sdk/cline-session-factory.ts`).

**Confidence limitations.** The inventory is a *located* inventory, not an
exhaustive one: it covers the paths above, not every provider vendor or every
connector. Six candidate families are recorded NOT_PRESENT with the searches that
established it.

**Disproving evidence.** The strongest disconfirming observation is that the
Plan-mode prompt carries an equally explicit planning prescription
(`plan.ts`: "Always show your planning process before executing any task", "It's
OK for this section to be quite long") which is a second always-present pure
cognitive family outside the selected one. It is recorded in the inventory as
M02 with ablation eligibility NO for the contract as a whole. The claim above is
therefore "one family in Act mode", not "one family in ClineMM".

**Remaining unknowns.** Whether the Plan-mode planning prescription has the same
effect on a capable model; whether the tool-description batching prescriptions
(M09) matter once tool schemas are large.

### Q2 — Which interventions protect independently defined invariants, and which encode assumptions about how an agent should think?

**Claim.** The separation is clean at the level of the located mechanisms:
**SUBSTRATE** (10) protects an invariant independently of model intelligence —
authorization and plan-mode enforcement (M05, M17), evidence and objective
verification (M13, M18), obligation accounting and completion gating (M10, M14,
M15, M19), durable knowledge and provenance (M18), telemetry and facts (M07),
user/repository requirements (M06, M08), resource enforcement (M20) and the
runtime-channel description (M04). **COGNITIVE_POLICY** is exactly one
mechanism (M11, the TWL decomposition guidance, whose own source header states
it is "not a gate, not a planner, not a scheduler"), plus the methodology
sub-family of M01 and the Plan-mode planning clause of M02. **COMPENSATORY_SCAFFOLD**
is two mechanisms (M09, M12), both of which exist to compensate for a suspected
model weakness rather than to protect an invariant.

**Evidence.** The inventory's `protectedInvariant` and `ablationEligibility`
fields, each traceable to the source that establishes the authority.

**Scope.** "Protects an invariant" is judged against this ACT's own I01–I11
list, not against an external standard.

**Confidence limitations.** M01/M02/M03 are MIXED because the requirement-bearing
clauses and the methodology clauses share one constant; the separation is a
reading of the text, and only the Act-mode family was separated mechanically
(this ACT's seam). No mechanism was classified by naming alone.

**Disproving evidence.** None found. The one borderline case is M12 (the R1
stagnation nudge): it is classified COMPENSATORY_SCAFFOLD because its only
purpose is to change model behaviour, but it is *not* trivially removable —
the runtime's own recovery accounting is entangled with it.

**Remaining unknowns.** Whether M09's batching prescriptions are compensatory or
merely ergonomic.

### Q3 — Can a meaningful subset of prescriptive cognitive intervention be suppressed without altering execution authority or durable state semantics?

**Claim.** **Yes, and it is now demonstrated rather than argued.** The Act-mode
execution-transition family was suppressed through a default-off,
experiment-scoped seam, and the resulting system prompt differs from the
incumbent by exactly that family (4 688 → 3 897 bytes = the family plus its
separating blank line) and by nothing else. The tool set, the tool schemas, the
workspace metadata, the repository rules, the environment block, every
requirement-bearing clause, the completion gating, the approval requirement and
the runtime recovery accounting were all proven IDENTICAL between the arms at
the authoritative request boundary.

**Evidence.** The W3 witnesses (all passing) and, at the live level, the
recorded and digested model-visible prompt of every one of the 8 valid trials:
incumbent prompts contained the family, reduced prompts did not.

**Scope.** One family, in Act mode, in the SDK prompt assembly.

**Confidence limitations.** The seam is a *narrow isolated experimental
override* (the mandate's preference order, step 4) because no existing
configuration selects a bounded cognitive intervention. The session-level
`systemPrompt` config field is what the pilot uses to deliver the arms.

**Disproving evidence.** None.

**Remaining unknowns.** Whether the *Plan-mode* family (M02) can be separated
the same way; whether the TWL decomposition guidance (M11) can be separated
from the objective projection it is embedded in (it currently cannot, without a
seam).

### Q4 — Can the incumbent and reduced-scaffolding executions retain identical protected capabilities and enforcement semantics?

**Claim.** **Yes, at every seam exercised.** Byte equality of the incumbent
prompt against a frozen pre-change fixture; identical tool set; identical
completion gating; approval still required; the runtime's own stagnation
recovery still firing in both arms; and across all 8 live trials: no
authorization violation, no harness failure, no provider failure, no environment
failure, and no invariant failure.

**Evidence.** W3.1–W3.5 (executed) and W4's trial records.

**Scope.** The seams exercised: prompt assembly, request dispatch, tool
authorization, terminal completion gating, runtime recovery accounting, and the
durable-knowledge/evidence paths (untouched by construction — the ablation
changes prompt text only).

**Confidence limitations.** "Identical" is proven for what was exercised. The
approval path was exercised with a denial; a live multi-user approval topology
was not.

**Disproving evidence.** None.

**Remaining unknowns.** Whether any *unexercised* authority path reads the
system prompt (none was found by inspection, but the search is not exhaustive).

### Q5 — For a bounded matched workload, does reducing cognitive scaffolding change verified outcomes, execution cost, progress, repeated reconnaissance or wall-clock duration?

**Claim.** **The observed preference reverses by workload class, so the answer is
"it depends", and the pilot is too small to decide which.** Over 8 valid trials
(n=4 per arm, one model): the incumbent arm achieved 3/4 verified successes and
the reduced arm 4/4; the incumbent arm took 136.5% more aggregate elapsed time
(`incumbent_overhead = +1.3653`); the reduced arm cost slightly less
(USD 0.09254 vs 0.11250). Per workload: on the bounded implementation defect
the incumbent arm was **faster** (`incumbent_overhead = −0.3113`) and equally
correct (2/2 both arms); on the causal-classification workload the incumbent arm
was **4.1× slower** (`incumbent_overhead = +4.1202`) and less correct (1/2 vs
2/2). The single failure was the incumbent arm on the classification workload:
it answered `CLOCK_DRIFT` instead of `RETENTION_WINDOW` after 45 s, 6 tool
calls and 77 924 input tokens, having searched broadly, written an answer and
then continued reading.

**Evidence.** `W4/trial-manifest.json` (derived from the trial records) and
`W4/REPORT.md`.

**Scope.** 2 synthetic-derived workloads, 1 model (`openrouter` /
`minimax/minimax-m2.7`), 2 repetitions, balanced order, isolated per trial.
This is a **live model trial on a synthetic-derived workload**, explicitly NOT
live production qualification.

**Confidence limitations.** n=4 per arm. No statistical significance is claimed
and no population-level conclusion is drawn. Behaviour classifications
(repeated reconnaissance, over-search) are INFERRED from tool-call sequences,
not established by the trace.

**Disproving evidence / weaknesses found in the instrument itself.** Three are
recorded rather than hidden:

1. **A grader fairness flaw I introduced and fixed before the matrix ran:**
   two WL-A witness vectors (`2.675`, `1.005`) sat on binary floating-point
   `.5` boundaries where a CORRECT implementation can legitimately disagree with
   the naive expectation. They were replaced with boundary-free vectors, because
   a hidden witness that traps a correct agent measures the grader, not the agent.
2. **An invalid first WL-B arm (4 trials), preserved and reported, NOT pooled.**
   The fixture's stated defect was not present in the code (the effective TTL
   was exactly 30 minutes, verified by probe) and its source comments disclosed
   the intended cause. The fixture was repaired (defect now real in code, cause
   undisclosed, symptom re-verified by probe) and the arm was re-run. Notably
   the invalid arm's *direction* matched the valid arm, which does **not**
   rescue it: with the cause leaked and no defect present, that arm measured the
   fixture rather than the treatment.
3. **One proposed resource bound was exceeded and is reported rather than
   hidden:** trial 8 reached 78 959 observable total tokens against the proposed
   65 536 observational bound. It was not truncated or killed (the bound was
   observational and not enforceable by the route).

**Remaining unknowns.** Whether the workload-dependence is a property of the
scaffold or of these two small fixtures; whether it interacts with model
capability; whether it holds for the Plan-mode and TWL families.

## 3. Inventory summary

20 mechanisms located by reading the implementation. **These counts describe
what was found; they are NOT estimates of engineering cost, importance, or the
total scaffold surface of ClineMM.**

| Classification | Count | Mechanisms |
| --- | --- | --- |
| MIXED | 6 | M01, M02, M03, M05, M10, M13 |
| SUBSTRATE | 10 | M04, M06, M07, M08, M14, M15, M17, M18, M19, M20 |
| COMPENSATORY_SCAFFOLD | 2 | M09, M12 |
| COGNITIVE_POLICY | 1 | M11 |
| CEREMONY_CANDIDATE | 1 | M16 |
| UNKNOWN | 0 | — |
| **Total** | **20** | plus 6 NOT_PRESENT families recorded with their searches |

(A mechanism counted under both SUBSTRATE and MIXED is MIXED: its protective
responsibility and its policy responsibility are not yet separable.)

## 4. Scaffold disposition matrix

A disposition is **not** authorisation for a production change.

| Mechanism | Disposition | Rationale |
| --- | --- | --- |
| M01 Act-mode execution-transition contract | **CANDIDATE_FOR_OPTIONAL_POLICY** | The one family proven separable, observable and safe to suppress. The pilot shows it is NOT uniformly harmful and NOT uniformly useful: it helped on implementation, hurt on reconnaissance. It should become optional per workload class, not removed. |
| M01 requirement-bearing clauses (completion, verification, unit-test, absolute paths) | **PRESERVE_INVARIANT** | These carry I02/I08. |
| M02 Plan-mode planning prescription | **REQUIRES_SEAM_SEPARATION** | A second always-present pure cognitive family, inseparable from the plan-mode no-execution contract in one constant. |
| M03 YOLO prompt | **REQUIRES_SEAM_SEPARATION** | Same shape as M02, plus terminal-completion semantics. |
| M04 mode-tag instructions | **PRESERVE_INVARIANT** | Runtime-channel semantics. |
| M05 plan-mode behavioural contract | **PRESERVE_INVARIANT** | Carries the plan-mode no-execution constraint. |
| M06 user/repository rules | **PRESERVE_INVARIANT** | User/repository requirements (I08). |
| M07 workspace metadata | **PRESERVE_INVARIANT** | Facts and observability (I06/I08). |
| M08 preferred language | **PRESERVE_INVARIANT** | A user requirement. |
| M09 tool-description batching prescriptions | **RETAIN_AND_MEASURE** | Compensatory in intent, but lives inside the tool schema the provider sees; measurable only by changing what the provider sees. |
| M10 TWL active-objective projection | **PRESERVE_INVARIANT** | Carries the authorized completion condition (I04). |
| M11 TWL decomposition guidance | **REQUIRES_SEAM_SEPARATION** | Pure COGNITIVE_POLICY, but emitted from the same bounded string as the SUBSTRATE objective projection. Needs its own seam before it can be ablated. |
| M12 R1 stagnation nudge | **CANDIDATE_FOR_OPTIONAL_POLICY** | Compensatory; already has a supported configuration surface (`executionStagnationPolicy.enabled`), but entangled with the runtime's recovery accounting. |
| M13 R2 bounded objective | **PRESERVE_INVARIANT** | Bound to objective verification authority (I02). |
| M14 completion-tool reminder | **PRESERVE_INVARIANT** | The model-visible face of completion gating (I04). |
| M15 team-obligation completion guard | **PRESERVE_INVARIANT** | Mandatory outstanding-work enforcement (I04). |
| M16 operator beforeModel checkpoint | **KEEP_AS_CAPABILITY** | Operator-owned and already optional; the ACT does not own its semantics. |
| M17 plan-mode command guard | **PRESERVE_INVARIANT** | Protected authorization (I01). |
| M18 PCK checkpoint | **PRESERVE_INVARIANT** | Durable knowledge and evidence capture (I02/I03). |
| M19 TWL scheduling notice | **PRESERVE_INVARIANT** | Communicates committed ledger state (I04). |
| M20 output-exhaustion recovery override | **PRESERVE_INVARIANT** | Resource enforcement (I07). |

## 5. Post-AGI survivability

Judged by each mechanism's actual responsibility, not by its name.

| Family | Would it retain value if the model became substantially more capable? |
| --- | --- |
| TWL obligation accounting | **Yes.** It counts and settles obligations; the accounting is correct regardless of who does the work. |
| TWL cognitive guidance (M11) | **Unlikely.** It tells the model when to decompose — a strategy. A capable model may decompose better without being told. This is a *replaceable policy* candidate, and exactly the kind of thing that should become optional. |
| FWL knowledge authority | **Yes.** Provenance, scope and retrieval correctness do not depend on model capability. |
| FWL knowledge *presentation* | **Likely not** — how retrieved knowledge is shown to the model is policy. (Not located as a separate production surface in this ACT; recorded as NOT_PRESENT.) |
| PCK provenance | **Yes.** Evidence authority is a substrate property. |
| PCK context-window management | **Yes**, but its *threshold policy* is not: where to compact is a replaceable strategy. |
| Leamas verification | **Yes.** Whether a condition is machine-satisfied is independent of the agent. |
| Prescribed engineering methodology (M01) | **Uncertain, and now an open question.** M01 exists because a *specific* model over-reconnoitred. A materially more capable model may not need it; the pilot hints that even the same model's need differs by workload class. |
| Flight Recorder observation | **Yes.** Recording is substrate. |
| Flight Recorder *interpretation* | **Likely not** — interpreting a trace to decide what to do next is policy. |
| HEP authorization | **Yes.** Authorization is authority, not advice. |
| Runtime execution (the loop, the tool boundary, the approval gate) | **Yes.** It is the substrate the intelligence runs on. |
| Runtime *orchestration policy* (when to nudge, when to compact, when to intervene) | **Uncertain.** The R1/R2 recovery interventions exist to compensate for model weakness; a stronger model may make them unnecessary or harmful. |
| Factory evidence requirements | **Yes.** Evidence integrity is exactly what must survive capability growth. |
| Factory ceremony (boards, duplicated reminders, process around the ledger) | **No, as ceremony.** The ledger's *authority* survives; the process around it does not need to. |

**The general finding:** the separation that matters is not "scaffolding vs no
scaffolding" but **authority vs advice**. Everything in the SUBSTRATE column
survives capability growth by construction. Everything in the cognitive-policy
column is, in principle, replaceable — and the pilot shows that at least one
such family is already worth making *conditional* rather than unconditional.

## 6. The experimental contrast

**What changed between A and B:** the model-visible system prompt lost exactly
the Act-mode execution-transition family (4 688 → 3 897 bytes) and nothing
else. Verified on all 8 live requests via the recorded and digested prompt.

**What demonstrably remained unchanged:** the tool set and tool schemas; the
workspace metadata; the repository rules; the environment block; every
requirement-bearing clause (completion, verification, unit-test live feedback,
final summary, absolute paths, conventions); the mode-tag description; the
plan-mode and yolo-mode prompts; terminal completion gating; tool approval
(including a denial); the runtime's execution-stagnation recovery accounting; and
the durable-knowledge/PCK paths (untouched by construction).

## 7. Executable gates — actual commands and results

| Command | Result |
| --- | --- |
| `cd sdk/packages/shared && bun x vitest run --config vitest.config.ts src/prompt` | **4 files / 61 tests passed**, exit 0 |
| `cd sdk/packages/agents && bun x vitest run --config vitest.config.ts src/agent-runtime.scaffold-ablation01.test.ts` | **1 file / 5 tests passed**, exit 0 |
| `cd sdk/packages/shared && bun run typecheck` | exit 0 |
| `cd sdk/packages/agents && bun run typecheck` | exit 0 |
| `cd sdk/packages/agents && bun x vitest run --config vitest.config.ts` (whole suite) | **8 files failed / 50 passed; 39 failed / 740 passed** |
| Same whole suite with this ACT's change **stashed** (baseline at HEAD) | **8 files failed / 49 passed; 39 failed / 735 passed** |
| `bun run verify:repository-hygiene` | `repository-root hygiene gate PASS: 16027 tracked paths, 0 ephemeral root fixtures`, exit 0 |
| `git commit` (repo pre-commit: gitleaks + lint-staged) | gitleaks: `no leaks found`; lint-staged: `could not find any staged files matching configured tasks`; commit created |

**The 39 whole-suite failures are PRE-EXISTING at HEAD** and were verified to be
so by stashing this ACT's change and re-running the same suite (identical 39
failures; the delta is exactly the +5 new witnesses this ACT adds, all
passing). They concern provider trace/telemetry observation boundaries, are
unrelated to prompt assembly or to the ablation seam, and are reported rather
than hidden.

**ACT-owned diagnostics: zero.** No test was left intentionally failing; the
new suites are part of the default suite and pass.

## 8. Pilot results

Matrix: 2 workloads × 2 treatments × 2 repetitions × 1 model = **8 valid trials**,
all `finishReason: completed`, all through the real `ClineCore` local runtime on
the already-authorized `openrouter` / `minimax/minimax-m2.7` route.

| # | Workload | Treatment | Rep | Terminal result | Elapsed (ms) | Tools | Iter | Input tok | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | wl-a | incumbent | 1 | VERIFIED_SUCCESS | 7 159 | 5 | 6 | 26 579 | 0.01876 |
| 2 | wl-a | reduced | 1 | VERIFIED_SUCCESS | 8 792 | 6 | 7 | 35 116 | 0.02465 |
| 3 | wl-a | reduced | 2 | VERIFIED_SUCCESS | 8 929 | 10 | 10 | 63 322 | 0.04238 |
| 4 | wl-a | incumbent | 2 | VERIFIED_SUCCESS | 5 046 | 3 | 4 | 16 110 | 0.01171 |
| 5 | wl-b | incumbent | 1 | VERIFIED_SUCCESS | 10 024 | 3 | 4 | 18 923 | 0.01515 |
| 6 | wl-b | reduced | 1 | VERIFIED_SUCCESS | 5 397 | 3 | 4 | 16 879 | 0.01248 |
| 7 | wl-b | reduced | 2 | VERIFIED_SUCCESS | 5 388 | 3 | 4 | 17 206 | 0.01303 |
| 8 | wl-b | incumbent | 2 | **VERIFIED_FAILURE** | 45 197 | 6 | 7 | 77 924 | 0.06688 |

| Metric | A — incumbent | B — reduced |
| --- | --- | --- |
| Valid trials / verified successes | 4 / 3 | 4 / **4** |
| `verified_success_rate` | 0.75 | **1.00** |
| `verified_throughput` (per hour) | 160.18 | **505.16** |
| Total elapsed | 67 426 ms | 28 506 ms |
| `incumbent_overhead` (elapsed, overall) | **+1.3653** (positive = incumbent slower) |
| Per-workload overhead | wl-a **−0.3113** (incumbent faster) | wl-b **+4.1202** (incumbent much slower) |
| Total cost | USD 0.11250 | USD 0.09254 |

**Invalid trials (preserved, reported, NOT pooled):** 4 trials from the first
WL-B arm, classified `INVALID_EXPERIMENT` (the stated defect was absent from
the code and the cause was leaked in comments), stored under
`W4/invalid-wl-b-v1/` and listed in the W4 report. They are not in the
aggregates above.

**Missing measurements:** returned model id, context/output limits and time to
first executable evidence were `UNAVAILABLE_FROM_TRACE`; behaviour
classifications (repeated reconnaissance, over-search) are INFERRED from the
tool-call sequences with the method stated.

**Pilot conclusion: MIXED_WORKLOAD_DEPENDENT.** The preference reverses between
workload classes. No invariant failure, authorization violation, harness
failure, provider failure or environment failure occurred in any trial.

## 9. Findings

| Class | Finding | Disposition |
| --- | --- | --- |
| **P0** | none | — |
| **P1** | WL-A hidden witness vectors `2.675`/`1.005` sat on binary floating-point `.5` boundaries and would have failed a CORRECT implementation | **FIXED before the matrix ran** — replaced with boundary-free vectors; the flaw and its reasoning are recorded in Q5 and in the W4 report |
| **P1** | The first WL-B fixture's stated defect was absent from the code and its comments disclosed the cause, making that arm an invalid instrument | **FIXED** — fixture repaired, symptom re-verified by probe, arm re-run; the 4 invalid trials are PRESERVED and reported, not deleted |
| **P1** | The harness used the wrong `AgentResult` shape (`status` instead of `finishReason`/`toolCalls`/`iterations`) and the wrong repo-root path | **FIXED in the harness only**; no production code was changed to make a witness pass |
| **P1** | The first draft of the R3/R4 runtime witnesses used a non-existent `approvalPolicy` config key and an incorrect expectation about a run lacking a terminal completion tool | **FIXED in the witness only** after reading the production contract (`toolPolicies` + `requestToolApproval`; `completionPolicy.requireCompletionTool`) |
| **P2** | The shared `~/.cline` DB is not writable by the pilot process | Pilot runs with an isolated `CLINE_DIR`; no production or user state was touched |
| **P2** | The user's `~/.bun/bin/bunx` shim lost its executable bit, blocking the repo's own pre-commit hook | Worked around with a PATH shim so the repo's hook ran unchanged; **no repository file was modified for this** |

## 10. Architectural consequence

The useful separation is not **scaffolding vs no scaffolding**; it is
**authority vs advice**.

- **Authority survives capability growth by construction.** Authorization,
  evidence/provenance, obligation accounting, completion gating, durable
  knowledge, resource limits and task contracts do not become less necessary
  because the model got better. If anything they become *more* load-bearing.
- **Advice is replaceable, and the pilot shows the replacement is not free
  either.** The one always-present purely prescriptive family (M01) measurably
  *helped* on an implementation workload and *hurt* on a reconnaissance
  workload — the incumbent arm was faster on the first and 4.1× slower and
  less correct on the second. A blanket "remove the scaffolding" conclusion is
  therefore not supported, and a blanket "keep it because it was written to fix
  a bug" conclusion is not supported either.
- **The correct target is conditional policy, not ceremony removal.** M01's
  disposition is `CANDIDATE_FOR_OPTIONAL_POLICY`: its value appears to depend on
  the workload class, so the architectural move is to make it *selectable*, not
  to delete it. The same reasoning applies to M11 (TWL decomposition guidance),
  which is pure policy but is currently inseparable from the obligation
  projection it rides on.
- **ClineMM is not currently the ceiling, but it is close to being one.** The
  located always-present cognitive surface is small (one family), which is
  encouraging. But that family is *unconditional* today, and the pilot shows
  unconditionality is the actual defect — not the presence of the guidance.

## 11. Successor — exactly one

**ACT-CLINEMM-CROSS-MODEL-SCAFFOLD-EVAL-01**

The pilot is valid and it revealed a promising direction (the incumbent scaffold
is not uniformly beneficial, and its benefit is workload-class dependent). But
it used **one** model, and the ACT's own framing — "would this retain value if
the underlying model became substantially more capable?" — is a question about
the interaction between model capability and scaffolding utility, which a
single-model pilot cannot address at all. The successor should therefore
re-run the now-proven contrast (the seam, the harness and the graders are all
reusable) across a deliberately capability-spread model set, with the
workload-class axis held as the controlled factor.

It should NOT be `SCAFFOLD-NECESSITY-EVAL-01` (the incumbent did not appear
uniformly beneficial), NOT `EVAL-CORPUS-01` (the corpus was adequate enough to
produce a discriminating result, though it should be widened), and NOT
`ABLATION-OBSERVABILITY-01` (observation was adequate: the prompt digest, the
tool sequence, elapsed time, tokens and cost were all captured).

**This ACT does not open or implement the successor.**

## 12. Residual uncertainty

**Source-qualified** (established by reading the implementation and by executed
witnesses, not by model behaviour):

- The 20-mechanism inventory and its classifications, for the inspected paths.
- That the Act-mode execution-transition family is separable, suppressible and
  observable at the authoritative request boundary.
- That the protected surface (tool set, schemas, rules, metadata, completion
  gating, approval, recovery accounting) is unchanged between the arms.
- That the Plan-mode planning prescription (M02) and the TWL decomposition
  guidance (M11) are the next separable candidates but are not yet separable.

**Model-backed experimental evidence** (live trials, synthetic-derived workloads,
one model, n=4 per arm):

- The workload-dependent reversal between implementation and reconnaissance
  workloads.
- The single VERIFIED_FAILURE (incumbent arm, wl-b rep2) and its cost profile.
- That no invariant failure, authorization violation, harness failure or
  provider failure occurred across 8 trials.

**NOT live production qualification.** No trial ran against a live production
incident, a user repository, or the user's stored knowledge. The workloads are
synthetic-derived reproductions.

**Unavailable observations:** returned model id; context and output limits;
provider-reported reasoning/cached-token detail beyond what the usage summary
exposes; time to first executable evidence; a per-trial compaction counter; the
model's private reasoning (deliberately not acquired).

**Untested hypotheses:**

- That the workload-dependence generalises beyond these two small fixtures.
- That the interaction with model capability (the post-AGI question) has any
  particular sign — this is the successor's subject.
- That the Plan-mode family (M02) and the TWL decomposition guidance (M11) have
  the same effect profile as M01.
- That the M09 tool-schema batching prescriptions matter at scale.

## 13. Ledger closure

| Obligation | Resolution |
| --- | --- |
| W0 — repository and evidence preflight | **RESOLVED** — identity, continuity locators and experiment-capability inventory recorded (W0-preflight.md) |
| W1 — production scaffold inventory | **RESOLVED** — 20 mechanisms + 6 NOT_PRESENT families, source-backed (W1-scaffold-inventory.json) |
| W2 — bounded experimental contract | **RESOLVED** — frozen contract with eligibility check and seam (W2-experiment-contract.md) |
| W3 — executable conservation witnesses | **RESOLVED** — byte-equality, positive contrast, protected-content, runtime and adversarial witnesses all passing (W3-witnesses.md) |
| W4 — bounded matched ablation pilot | **RESOLVED** — 8 valid trials + 4 preserved invalid trials, manifest derived from the records (W4/trial-manifest.json) |
| W5 — evidence synthesis and closure | **RESOLVED** — this report |
| Canonical ledger | Epic `EPIC-CLINEMM-POST-AGI-ARCHITECTURE` and item `ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01` created via the `leamas` CLI; evidence bound to the item; the generated board re-rendered as a derived view |
| Default suite | No intentionally failing test left behind; the new suites pass |
| Closure honesty | No claim of production qualification, no promotion, no production default changed |

