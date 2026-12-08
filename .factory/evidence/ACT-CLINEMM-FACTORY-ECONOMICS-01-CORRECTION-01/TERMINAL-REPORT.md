# ACT-CLINEMM-FACTORY-ECONOMICS-01-CORRECTION-01 — Terminal Report

**Disposition: `ECONOMIC_AMPLIFICATION_BASELINE_PARTIAL`**

Entry HEAD (runtime-discovered): `99dd0a82c8d2123441d4f901f99fd027650a0ab7`

Delivery: the corrected analyzer, the W2 probe and the evidence in this directory are
committed together; the exact delivered source HEAD is the commit that contains this file
(`git log -1 --format=%H -- .factory/evidence/ACT-CLINEMM-FACTORY-ECONOMICS-01-CORRECTION-01/TERMINAL-REPORT.md`),
which is `61dc27a58` for the analyzers/baseline/probe delivery. Repository state at delivery:
clean working tree.

The original FEM-01 evidence under `.factory/evidence/ACT-CLINEMM-FACTORY-ECONOMICS-01/` is
**untouched**. Its baseline is accepted as evidence of **recorded estimated expenditure**,
never as evidence of proven avoidable expenditure.

---

## 1. The mission question, answered

> Does repeated command or governance execution against unchanged relevant state materially
> contribute to the highest-cost historical sessions?

**No — not materially.** Across the same twelve cost-ranked executions ($81.254019 estimated),
only **113 repetition occurrences are `PROVEN_REDUNDANT`**, occupying **38 distinct assistant
turns** and **$0.5540502** of estimated spend: **0.68%** of the selected spend. Every one of
them is the model **re-polling a job that had already reported its terminal state** (up to 12
identical terminal polls of a single job id).

The candidate class is separately bounded at **$2.93144914 over 170 turns (3.6%, upper
bound)** and is dominated by polls of **still-running** jobs — which is how waiting is
implemented, and is therefore deliberately **excluded** from the avoidable bound.

Ten of the twelve sessions contain **zero** proven redundancy. The failed session
(`1796495264234_zu6tv`, $4.325163) contains 5 repeats, **0** proven and 1 candidate ($0.020):
**its expense is not explained by amplification.**

---

## 2. W0 — the bounded semantic corrections installed

Corrected in place in `factory/scripts/economics/factory-economics.ts` (no rewrite, no new
subsystem, no production change):

1. **Numerical fingerprint matching renamed and demoted to heuristic correlation.**
   `attemptIdentityKey` → `attemptFingerprintKey`; `messageIdentityKey` → `messageFingerprintKey`.
   Ambiguity is detected on **both sides** — several attempts sharing a fingerprint (attempt
   side) *and* several messages sharing one (message side). An ambiguous attempt receives no
   message index and can never acquire an activity attribution.
2. **Correlation quality is a separate reporting axis** (`CORRELATION_QUALITIES`:
   `AUTHORITATIVE` / `HEURISTIC_UNIQUE` / `HEURISTIC_AMBIGUOUS` / `UNMATCHED`) with the six
   required outcomes reported separately (`CORRELATION_OUTCOMES`), including
   `matchedButUnknownActivity` and `matchedGenuinelyMixed` as declared **sub-counts** of
   correlated attempts.
3. **`COMMAND_EXECUTION_PROXY`** replaces the command-derived `verification` class, with the
   disclosure carried in the payload (`methodology.commandExecutionProxy`): a recorded command
   call proves a command ran and says nothing about whether it verified anything.
4. **Threshold-based gap measurement renamed**: `NON_INFERENCE_GAP_THRESHOLD_MS` →
   `INTER_ATTEMPT_GAP_THRESHOLD_MS`; `nonInferenceGapMs/Share` →
   `interAttemptGapAboveThresholdMs/Share`, with an in-payload statement that this is a
   threshold over inter-attempt gaps and **not** measured non-inference duration.
5. **`quantum.roundsUsed` semantics established before any round is reported**: it is the
   **CURRENT quantum's** counter and the kernel resets it to 0 on every quantum expiry
   (`apps/vscode/src/sdk/task-work-ledger/session-host.ts`). The baseline therefore reports
   `currentQuantumRoundsUsed` / `currentQuantumRoundsUsedSum` and
   **`cumulativeChargedRounds: null`** with a declared unavailable reason — the counter is
   never presented as a cumulative total.
6. **Four independent outcome axes** (`executionStatus`, `exitCode`, `ledgerDisposition`,
   `verifiedEngineeringOutcome`) plus a composite `terminalDisposition` with explicit
   precedence. `exitCode === 0` no longer produces `"completed"`.
7. **Input counts reconciled and rejected records disclosed**; **missing usage quantities are
   counted and excluded** from every sum instead of being coerced to an observed zero.
8. **Cost and attempt conservation preserved and made explicit**: `attemptsConserved`,
   `crossCheck.conserved`, `cost.partial`, `cost.attemptsWithObservedCost`.

### Focused witnesses (9 executable, all passing)

`factory/scripts/economics/factory-economics.test.ts` — 9 pass / 0 fail / 101 assertions,
including the four required witnesses: **ambiguous fingerprint collisions on both sides**,
**cancelled-but-zero-exit**, **missing usage**, **genuine mixed activity** — plus the retained
original accounting/conservation, retry-overlay, missing-capture, rejection and
classification witnesses.

---

## 3. W1 — telemetry sufficiency of the INCUMBENT surfaces

| # | Surface family | Class | Basis |
|---|---|---|---|
| 1 | Command invocation + terminal result identity | **already observable** | `<sid>.messages.json` joins `tool_use{id,input.commands}` to `tool_result{tool_use_id,name,content,is_error}` **exactly** by `tool_use_id` (2323 tool_use vs 2335 tool_result in the top session) |
| 2 | Command status observation | **already observable** | `command_status{input.jobId,waitMs}` → `[{ok,jobId,state,elapsedMs,deadlineRemainingMs,stdout,stderr}]`; `jobId` is an exact repeated-observation identity (502 polls in one session) |
| 3 | Model request + physical attempt identity | **heuristic only** | `usage-observability` records provider/model/session/`modelRequestId`/`iteration`/usage and **no response-message identity**, so attempt→message→tool attribution is the fingerprint correlation |
| 4 | Flight Recorder tool lifecycle events | **unavailable from this capture** | the recorder persists into completion-incident bundles; **no incident bundle exists anywhere** in the cline-data tree |
| 5 | TWL allocation / renewal / progress / receipt | **already observable** (per item) | `work-ledger.json`: `status{kind,disposition,reason}`, `revision`, `lastTransitionId`, `completionPolicy`, `allocationTracking`, `allocationHistoryComplete`, `quantum`, and per-item `state`/`attestations`/`receipts`/`chargedRoundIds`/`renewalCount`/`expiryCount`/`yieldCount` |
| 6 | Completion + continuation provenance | **already observable** | ledger `status.reason` + item lifecycle + continuation/system text in the message stream |

Two W0 disclosures were **too strong and were corrected in place** as a direct result of this
inspection: command text/results *are* persisted (exact `tool_use_id` join — what is missing is
the charged-attempt link), and per-item renewal/expiry counters *are* persisted (what is
missing is a cumulative session total and an event timeline). **Nothing was inferred to need
instrumentation merely because FEM-01 did not consume it.**

---

## 4. W2 — the offline amplification probe

Executable artifact: `factory/scripts/economics/amplification-probe.ts`.
Machine evidence: `w2-amplification-probe.json`. Same twelve sessions, same cost-ranked rule.

**1220 repetition verdicts** across the cohort:

| class | occurrences |
|---|---|
| `DISTINCT_PRODUCTIVE` | 143 |
| `REPEATED_WITH_NEW_EVIDENCE` | 628 |
| `REPEATED_WITHOUT_OBSERVED_PROGRESS` | 333 (candidate, **not** waste) |
| `PROVEN_REDUNDANT` | 113 |
| `UNKNOWN` | 3 |

Method, and why each class is defensible:

- `tool_use` blocks are joined to their `tool_result` **exactly** by `tool_use_id`, so command
  text, job id and recorded outcome need no inference.
- every repeat is judged against what changed **between** the two calls: a successful
  `editor` mutation, a changed ledger result, or a changed recorded output. Any of those makes
  the repeat `UNKNOWN` (3 cases), never waste.
- polls: `elapsedMs` / `deadlineRemainingMs` are stripped from the signature, so a poll can
  differ in text and still say exactly the same thing. A poll of a **still-running** job is the
  waiting mechanism and can never be `PROVEN_REDUNDANT`; only a **repeat of an already-terminal
  observation** can.
- only **read-only observation** groups can be `PROVEN_REDUNDANT`; a build or a test has an
  execution effect, so at most it is candidate non-progress.
- turn cost is attributed only where the numerical fingerprint is unique on both sides; 13
  unattributed turns are **counted, not zeroed**, and the candidate cost total is explicitly
  marked incomplete.

Per-session shape:

| session | command repeats | job polls | ledger repeats | proven | candidate | proven $ | candidate $ |
|---|---|---|---|---|---|---|---|
| 1796565898843_8rc28 | 531 | 502 | 20 | 113 | 297 | $0.554050 | $2.165395 |
| 1796537490278_cg9xv | 20 | 0 | 5 | 0 | 1 | $0 | $0.020271 |
| 1796590700956_s3qh4 | 9 | 1 | 10 | 0 | 1 | $0 | $0.028541 |
| 1796533808263_qste1 | 14 | 8 | 0 | 0 | 5 | $0 | $0.116445 |
| 1796687007803_mr74v | 10 | 23 | 3 | 0 | 24 | $0 | $0.524026 |
| 1796495264234_zu6tv (failed) | 5 | 0 | 0 | 0 | 1 | $0 | $0.020054 |
| other six | 6–15 | 0–4 | 0–4 | 0 | 0–2 | $0 | $0–$0.029 |

**Discrimination result — the point of the ACT:** of the 531 repeated-command verdicts in the
highest-cost session, **every one** carried new or changed recorded output. Repeated command
text did not equate to redundancy even once. The redundancy that *is* provable lives in
terminal job-status re-observation, not in re-running commands or re-invoking governance.

---

## 5. Corrected economic claims

| original FEM-01 claim | status after CORRECTION-01 |
|---|---|
| "**verification**-class rounds dominate spend: 57.1% / $46.40" | **reworded**: `COMMAND_EXECUTION_PROXY` = 57.1% / $46.395358. It is spend on **turns that invoked a command**, not on verification. Whether any of it verified anything is not in the capture. |
| "12 selected executions … includes 1 `failed`" with per-session outcome `completed` | **corrected**: two of the twelve are `execution:cancelled` — including the **largest** session ($32.893423), which the original reported as `completed` because `exitCode === 0`. Exit code is a process status, never an engineering verdict. |
| "36 charged TWL rounds" | **corrected**: 36 is the sum of twelve **CURRENT-quantum** counters, each of which resets to 0 on quantum expiry. `cumulativeChargedRounds` is **unavailable**, not 36. |
| "matched by payload identity / ambiguous 0 / unmatched" | **corrected**: `authoritative=0`, `heuristicUnique=4470`, `ambiguous=0`, `unmatched=62`, plus the six required outcomes (`matchedButUnknownActivity=343`, `matchedGenuinelyMixed=211`). Every historical match is a **heuristic** match; none is authoritative. |
| "~49.9% / ~74.6% **non-inference** time" | **reworded**: `interAttemptGapShare` over a 60 s threshold — a threshold sum over inter-attempt gaps, **not** measured non-inference duration and not attributable to tool execution, operator latency or waiting. |
| "cost is a catalog-priced estimate" | **retained and strengthened**: `costComplete` / `cost.partial` / `attemptsWithObservedCost` are explicit; a missing cost is excluded and counted, never balanced with a zero. |
| conservation | **retained and expanded**: `costConserved=true` AND `attemptsConserved=true` (4532 charged of 4532), `correlationTotals.conserved=true`. |

Input reconciliation in the corrected baseline: **8678** record files = **8674** parsed + **4**
rejected; **8674** parsed = **4532** analysed + **4142** outside selection;
`reconciles=true`. Missingness: `complete=true`, 0 missing usage quantities, 0 sessions with
missing messages, 0 with missing ledgers.

---

## 6. Ranked candidate economic interventions

| # | Intervention | Observed expenditure | Proven avoidable | Confidence | Impl. size | Existing workstream | Smallest useful next action |
|---|---|---|---|---|---|---|---|
| 1 | **Terminal job re-observation** — tell the model a job already finished instead of letting it re-poll | 502 polls / $2.17 in one session | **$0.554050 over 38 turns — PROVEN (0.68%)** | **High**: exact `jobId`, byte-identical terminal signature, fully cost-attributed | Tiny: terminal marker on the existing `command_status` result | `ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01` | Make a terminal `command_status` say "already terminal — do not poll again", then re-run this probe unchanged |
| 2 | **Poll-loop context re-transmission** — each poll re-sends ~282 k tokens to learn "still running" | 333 candidate verdicts / 170 turns / **$2.931449 (3.6% upper bound)** | **$0** — waiting is legitimate, not proven waste | Medium on cost (attribution incomplete), **low on avoidability** | Small: longer default wait / fewer polls | terminal-continuation liveness work | Measure cost-per-poll vs `waitMs` from the existing capture before changing any default |
| 3 | **Turn-level cost attribution** (`assistantMessageId` on the usage record) | 12.4% of selected spend unattributable: `unknown` 8.9% ($7.211594) + `mixed` 3.5% ($2.853862) | **$0** — measurement, not waste | High | One optional field in an existing writer | FEM-01 successor | Deferred — see §7 |
| 4 | **Command-turn count itself** (`COMMAND_EXECUTION_PROXY`, 57.1%) | $46.395358 / 2393 turns, 712:1 input:output | **$0 proven** | Low on avoidability — this ACT found the repeats productive | Large: behavioural | `ACT-CLINEMM-MODEL-CONVERGENCE-02` (MC-02) | Do not act on FEM-01 evidence alone |

Ranking key: proven dollars first, then confidence. **No intervention is recommended on the
strength of this ACT except #1**, the only one with proven avoidable expenditure.

---

## 7. The one load-bearing telemetry gap

**`assistantMessageId` on the `usage-observability` record** — the attempt→response-message
identity.

It is load-bearing because *every* per-turn economic claim in this ACT rests on a **heuristic**
fingerprint join (`authoritative=0`), and 12.4% of the selected spend cannot be attributed to
any turn at all. Without it, the next decision (whether cheapening a turn is worth a production
change) cannot be bounded more tightly than "somewhere between the proven $0.55 and the
candidate $2.93". It is one optional field in an already-existing writer, needs no new
subsystem, and the analyzer already treats its absence as heuristic.

Everything else the next decision needs is **already persisted** (§3): command identity,
command repetition, job-observation repetition and ledger progress need no new
instrumentation. **No production telemetry extension was implemented in this ACT.**

---

## 8. Executable qualification

| requirement | evidence |
|---|---|
| attempt and cost conservation | `attemptsConserved=true` (4532 charged of 4532), `conserved=true` ($81.254019 session sum == activity sum), `correlationTotals.conserved=true` |
| explicit missingness | `usageCompleteness.complete=true` with every counter reported; missing usage witnessed synthetically; unavailable metrics declared with reasons |
| ambiguity preservation | synthetic witness proves both-side collision detection and that an ambiguous attempt is never attributed; the real corpus reports `ambiguous=0` on an explicit axis instead of hiding it |
| no fabricated engineering success | `verifiedEngineeringOutcome=UNKNOWN` for all twelve; the largest session is `execution:cancelled`, not `completed` |
| no production behaviour delta | neither artifact imports a production module; the delta is additive files under `factory/scripts/economics/` and `.factory/evidence/…CORRECTION-01/` only |
| real vs synthetic separated | REAL: `corrected-baseline.json`, `corrected-baseline-table.md`, `w2-amplification-probe.json`, `synthetic-and-real-summary.txt` (labelled by source path). SYNTHETIC: `factory-economics.test.ts` fixtures and `synthetic-test-output.txt` |

### Reproduction

```bash
bun factory/scripts/economics/factory-economics.ts --out <baseline>.json   # corrected baseline
bun factory/scripts/economics/amplification-probe.ts  --out <probe>.json   # W2 probe
bun test factory/scripts/economics/                                        # 9 witnesses
```

---

## 9. Recommended successor (one, not initiated)

**`ACT-CLINEMM-DURABLE-JOB-OBSERVATION-02-TERMINAL-REPORT`** — make a `command_status` response
for an already-terminal job state that fact explicitly, then re-run this probe unchanged over
the next twelve sessions and require: proven redundancy → 0, `attemptsConserved` and
`conserved` still true, and no rise in estimated cost per attempt. This is the only follow-up
justified by proven dollars ($0.554050), and it reuses the analyzer and probe delivered here
verbatim.

---

## Constraints honoured

No production runtime change. No new recorder, ledger, policy engine, supervisor or dashboard.
No paid model experiments. No 12+12 telemetry A/B. No speculative instrumentation. No VSIX
packaging, extension installation or GUI launch. No protected stash modification. No recursive
review or unrelated cleanup. Original FEM-01 evidence preserved byte-for-byte.



