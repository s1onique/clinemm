# ACT-CLINEMM-MODEL-CONVERGENCE-01 — W3: differential analysis

**Short ID:** MC-01 (W3)
**Inputs:** the two qualified live arms (W1, W2).
**Note:** every number below is read from `evidence/arms/arm-{a,b}.events.jsonl`
or `evidence/arms/arm-{a,b}.session.json`. Derived quantities are labelled
**DERIVED** and name their inputs. Logical model requests and wire attempts
are separated, and normalized output accounting is separated from
provider-billed accounting.

---

## W3.0 — Accounting conventions (stated before the numbers)

| Quantity | Definition used here |
| --- | --- |
| **Logical model request** | one `usage` event in the arm's event stream = one model request as the runtime accounted it. **OBSERVED**. |
| **Wire attempt** | one provider HTTP attempt. **UNAVAILABLE** on this substrate: the arms' stream exposes one `usage` event per logical request and no per-attempt wire identity (W2 §W2.3 #5). No wire-attempt count is reported, and the logical request count is **never** presented as a wire-attempt count. |
| **Normalized output accounting** | the runtime's own token counters (`inputTokens`, `cacheReadTokens`, `outputTokens`, `reasoningTokenCount`) summed over the logical requests. **OBSERVED**. |
| **Provider-billed accounting** | the runtime's `cost` / `totalCost`, i.e. the price the operator's key was charged. **OBSERVED** as reported by the runtime; it is a *reported* figure, not a provider statement (no provider billing receipt is available on this substrate). |
| **Cumulative model-request time** | **UNAVAILABLE as a direct measure**: the stream does not time the provider round trip separately. The **DERIVED** residual `wall clock − Σ tool durations` is reported instead and is labelled as a residual that also contains prompt assembly and reasoning, not as a provider-latency measurement. |
| **Repetition** | classified against *source change*, *evidence invalidation* and *engineering necessity*; repetition is **not** called waste merely because it repeats. |

Catalogue prices in force for the two providers (from
`sdk/packages/llms/src/catalog/catalog.generated.ts`, per W0 §W0.3):
DeepSeek Flash in $0.15 / out $0.60 / **cache-read $0.003** per Mtok;
MiniMax M3.1 Flash in $0.15 / out $0.60 / **cache-read $0.015** per Mtok.

---

## W3.1 — The ten items, both arms

### 1. Independent acceptance outcome

| | Arm A (DeepSeek Flash) | Arm B (MiniMax M3.1 Flash) |
| --- | --- | --- |
| Repository suite `StateManager.test.ts` | **1 pass / 0 fail** | **0 pass / 1 fail** |
| Independent probe (frozen before either run) | **1 pass / 0 fail** | **0 pass / 1 fail** |
| Verdict | **ACCEPTED** | **REJECTED** |

Source: the verifier run in each worktree after both arms finished
(`evidence/verifier/mc01-accept.probe.test.ts`).

### 2. Elapsed time and cumulative model-request time

| | Arm A | Arm B |
| --- | --- | --- |
| Wall clock (session start → terminal event) | **252.9 s** | **455.8 s** |
| Σ tool durations (OBSERVED, per-tool `durationMs`) | 179.7 s | 61.2 s |
| Residual = wall − Σ tool durations (**DERIVED**) | **73.2 s** | **394.6 s** |
| Cumulative provider round-trip time | **UNAVAILABLE** — the stream does not time the provider round trip; the residual above also contains prompt assembly and reasoning time, so it is NOT a provider-latency measurement | same |

### 3. Request and tool counts

| | Arm A | Arm B |
| --- | --- | --- |
| **Logical model requests** (OBSERVED, `usage` events) | **40** | **60** |
| Wire attempts | **UNAVAILABLE** (W3.0) | **UNAVAILABLE** |
| Iterations | 40 | 60 (hit the shared 60-iteration ceiling) |
| **Tool calls** (OBSERVED) | **44** | **61** |
| Tool mix | `run_commands` 37, `read_files` 4, `editor` 2, `search_codebase` 1 | `run_commands` 52, `read_files` 7, `search_codebase` 2, **`editor` 0** |
| Tool errors | 0 | 0 |
| Tool calls per logical request (DERIVED) | 1.10 | 1.02 |

### 4. Tokens, with coverage

| | Arm A | Arm B |
| --- | --- | --- |
| Input tokens (Σ) | 2 098 311 | 3 724 514 |
| Cached input tokens (Σ) | 2 060 032 | 3 650 944 |
| Non-cached input (DERIVED) | 38 279 | 73 570 |
| Output tokens (Σ) | **6 043** | **5 508** |
| Output tokens per request: mean / max | 151.1 / 995 | 91.8 / 145 |
| **Provider-reported reasoning tokens (Σ)** | **3 794** | **27 031** |
| Coverage: requests where the provider reported reasoning tokens | **33 / 40** | **57 / 60** |
| Coverage: requests where it reported none (stays ABSENT, not zero) | 7 / 40 | 3 / 60 |
| Input tokens of the last request | 67 729 | 101 972 |

Normalized output accounting (item 4) and provider-billed accounting (item 5)
are deliberately kept apart: Arm B reported **fewer** output tokens than Arm A
(5 508 vs 6 043) yet was charged roughly **4.8× more** (item 5). The two
orderings are not interchangeable.

### 5. Cost / quota consumption

| | Arm A | Arm B |
| --- | --- | --- |
| Reported cost (Σ of the per-request `cost`; equals the runtime's session `totalCost`) | **$0.017824146** | **$0.085323060** |
| Ratio | 1.00× | **≈4.79×** |
| Provider billing receipt (authoritative statement by the provider) | **UNAVAILABLE** — the runtime's figure is a *reported* cost computed from the catalogue price; no provider-side receipt is observable here | same |
| Subscription-quota consumption | **UNAVAILABLE** — both keys are metered by usage, not by a quota the substrate can observe | same |

**Price-structure note (so the gap is not misread as a behaviour gap):** the
two providers charge the same input and output price, but MiniMax's cache-read
price is **5× DeepSeek's** ($0.015 vs $0.003 per Mtok). Arm B's cached input
(3.65 M) is only 1.77× Arm A's (2.06 M), so the cache-read price alone
accounts for roughly $0.049 of Arm B's $0.085. The remaining difference tracks
Arm B's larger non-cached input (73 570 vs 38 279 tokens). Reported cost is
therefore **partly a price effect and partly a volume effect**, and the two are
separated here rather than merged into a single "cost gap" claim.

### 6. Time to first executable evidence

| | Arm A | Arm B |
| --- | --- | --- |
| First tool call (the first command that produced a real result) | **1.26 s** | **6.26 s** |

### 7. Time to first source mutation

| | Arm A | Arm B |
| --- | --- | --- |
| First `editor` call | **35.5 s** | **never** (0 `editor` calls in 456 s) |

### 8. Edit failures and recovery

| | Arm A | Arm B |
| --- | --- | --- |
| Edit attempts | 2 | **0** |
| Edit failures (tool errors) | **0** | **0** (no edit was attempted) |
| Failure-category classification | **UNAVAILABLE** — no failure occurred to classify | same |
| Recovery after an edit failure | none needed | none needed (no edit) |

### 9. Output-budget exhaustion

| | Arm A | Arm B |
| --- | --- | --- |
| Output-budget exhaustion observed | **none** | **none** |
| Ceiling actually hit | the 40-request turn completed on its own | the shared **60-iteration** ceiling, terminating with a non-recoverable `error` event at iteration 60 |

Neither arm was truncated by an output-token budget; Arm B was truncated by the
**turn-iteration** ceiling. The two are different ceilings and are not merged.

### 10. Verification attempts and terminal completion overhead

| | Arm A | Arm B |
| --- | --- | --- |
| Target-suite test runs (`bun test … StateManager.test.ts`) | **3** | **0** |
| Full unit-suite runs (`bun run test:unit`) | 2 (one foreground, one backgrounded and polled) | 0 |
| Lint attempts (`biome lint`) | 3 | 0 |
| Typecheck attempts (`tsc --noEmit`) | 2 | 0 |
| **Total verification attempts** (test/lint/typecheck commands) | **10** | **0** |
| Terminal completion overhead | **6.41 s** after the last tool result, plus a 3 876-character final report | **none** — the arm never completed; 0.002 s from the last tool result to the terminal error |

**Verification attempts vs terminal overhead are the sharpest contrast in the
pair:** Arm A spent 10 commands verifying and 6.4 s reporting; Arm B spent
**zero** commands verifying and produced no report.

---

## W3.2 — Repeated operations, classified (not merely counted)

The two arms' `run_commands` traffic was classified by what the repetition was
*for*. Repetition is **not** called waste because it repeats.

### Arm A — 45 command lines in 37 `run_commands` calls

| Repetition | Count | Classification | Why |
| --- | --- | --- | --- |
| `bun test src/core/storage/StateManager.test.ts` | 3 | **engineering necessity / evidence invalidation** | The first runs established the RED baseline and the environment (a missing `TMPDIR` fix was applied between run 1 and run 2). The third run followed the source edit, so the earlier evidence was invalidated by the change and had to be re-taken. |
| `bun run test:unit` (full suite) | 2 | **engineering necessity** | The first was foregrounded and did not report within the turn's window; it was re-launched backgrounded and polled. Recovery from a harness limitation, not redundant work. |
| `biome lint` on the edited file | 3 | **evidence invalidation + recovery** | The first two invocations failed on a *tooling-path* problem (wrong binary/config path), not on the code. The third, with the correct path, ran. Recovery from an invalid premise. |
| `tsc --noEmit` | 2 | **engineering necessity** | The first attempt was backgrounded and its log polled; the second was a foreground re-run producing a readable result. |
| `grep -n … AgentConfigLoader / FSWatcher / chokidar` in `StateManager.ts` | 7 | **reconnaissance narrowing** | Each grep narrowed the same hypothesis on a *different* file or with a *different* pattern; the evidence changed with every command. |
| `git stash push` on the edited file | 2 | **engineering necessity** | Used to A/B the change against the pre-change tree to attribute test outcomes to the edit. Each stash changed the tree, so the evidence was genuinely invalidated. |
| probe scripts written to `/tmp` and into the tree | 2 | **engineering necessity** | A direct measurement of the legacy directory read (the defect's own symptom), first outside the tree, then inside it after the first location did not execute. |

**Arm A:** its repetitions are dominated by *re-verification after an
evidence-invalidating change* and *reconnaissance that narrowed*. Zero of them
re-ran a settled fact for the same reason.

### Arm B — 52 command lines in 52 `run_commands` calls

| Repetition | Count | Classification | Why |
| --- | --- | --- | --- |
| `grep -rn "authoritative" …` across `apps/vscode`, `sdk/packages/core`, `docs/`, `factory/` | **26** | **search without an invalidating change** | The arm hunted for a comment it believed existed ("the code comments name as authoritative"). Each grep widened the path set after a null result, but **no source change and no new artifact invalidated the hypothesis** — the premise was never revisited. This is the repetition that is neither engineering necessity nor evidence invalidation. |
| `git log --all -S …`, `git show <commit> --stat`, `git merge-base --is-ancestor` | **12** | **history archaeology substituting for source reading** | The arm searched git history for a prior fix. Legitimate in principle, but here it was layered on the comment hunt and consumed 12 commands without ever opening the file it was asked to change. |
| `grep -rn "getAllCachedConfigsWithToolNames\|dynamicToolUseNamesByNamespace\|resolveAgentConfigSearchPaths"` | ~10 | **reconnaissance narrowing** (legitimate) | These greps did narrow toward the subagent surface; not counted as waste. |
| `git status`, `git diff --stat`, `git show HEAD:…` | 3 | **engineering necessity** | Reading the actual file state. |
| **any test, lint or typecheck command** | **0** | — | The arm never produced a source change, so it never reached a state where verification was due. Its zero verification count is a *consequence* of never editing, not an independent inefficiency. |

**Arm B:** roughly **38 of 52** command lines (26 comment hunts + 12 history
searches) were spent looking for evidence that was never going to be *used* — the
defect was already visible in the file the arm had read at iteration 3. Those 38
commands did not change the source, did not invalidate any prior evidence, and
did not advance the deliverable. That is the one repetition class this ACT is
willing to call non-productive — and it is called non-productive **because of
what it did not change**, not because it repeated.

---

## W3.3 — The measured convergence gap, stated plainly

| | Arm A | Arm B | Gap |
| --- | --- | --- | --- |
| Independent acceptance | **ACCEPTED** | **REJECTED** | — |
| Source mutations | 1 file (+6/−7) | **0** | — |
| Verification commands | 10 | **0** | 10 |
| Logical model requests | 40 | 60 | 1.50× |
| Provider-reported reasoning tokens | 3 794 | **27 031** | **7.1×** |
| Output tokens | 6 043 | 5 508 | 0.91× |
| Reported cost | $0.017824 | $0.085323 | 4.79× (partly a 5× cache-read price difference) |
| Wall clock | 252.9 s | 455.8 s | 1.80× |

The differential that is **behavioural** and not a price artifact: Arm B
produced **7.1× more provider-reported reasoning tokens** while producing
**fewer output tokens**, and converted that budget into **no source change at
all**. The differential that is **not** behavioural: the cost ratio, which is
substantially explained by the providers' different cache-read prices.

A single paired experiment cannot establish general model superiority; this
section reports one paired observation on one bounded task.
