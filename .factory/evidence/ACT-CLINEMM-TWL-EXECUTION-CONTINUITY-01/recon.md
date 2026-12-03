# W0 — Conservation and evidence correction

**ACT:** `ACT-CLINEMM-TWL-EXECUTION-CONTINUITY-01` (`TWL-EC-01`)
**Predecessor:** `MM-INC-01` (`ACT-CLINEMM-MINIMAX-ORIGINAL-INCIDENT-01`)
**ENTRY_HEAD:** `a428f08263651296805407ba2b4cad22401f3758`

## 0.1 Repository authority

| Check | Command | Result |
|---|---|---|
| ENTRY_HEAD | `git rev-parse HEAD` | `a428f08263651296805407ba2b4cad22401f3758` |
| Working tree | `git status --porcelain=v1` | **clean** |
| Canonical ledger authority | `leamas ledger validate` | **PASSED** |
| Canonical ACT directory | `.factory/acts/` | present; the forbidden `factory/acts/` path is absent |

The canonical ACT directory is `.factory/acts/`. This ACT's canonical evidence
directory is `.factory/evidence/ACT-CLINEMM-TWL-EXECUTION-CONTINUITY-01/`.

## 0.2 Predecessor evidence preservation (byte-for-byte)

All three predecessor evidence sets were re-verified against their own frozen
`SHA256SUMS` manifests with `shasum -a 256 -c`. **No predecessor artifact was
modified; every entry reports `OK` and there are zero failures.**

| Predecessor set | Manifest entries | `OK` | Failures |
|---|---:|---:|---:|
| `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01/` (MM-RG-01) | 12 | **12** | 0 |
| `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A/` (MM-RG-01A) | 9 | **9** | 0 |
| `.factory/evidence/ACT-CLINEMM-MINIMAX-ORIGINAL-INCIDENT-01/` (MM-INC-01) | 6 | **6** | 0 |

The MM-RG-01A manifest contains 9 entries (`corrected-comparison.json`,
`conservation.md`, `w1-aggregation-correction.md`,
`w1-red-green-transcript.txt`, `measurement-authority.md`,
`causal-scope-correction.md`, `request-accounting.md`, `w4-ledger-records.md`,
`w4-verification.md`); all 9 verify `OK`.

The canonical ledger records for the predecessors
(`.leamas/ledger/evidence/MM-RG-01*.json`, `MM-RG-01A-*.json`,
`MM-INC-01-*.json`, `.leamas/ledger/decisions/MM-INC-01-MM-RG-02-NOT-RECOMMENDED.json`)
are present and untouched.

## 0.3 Additive corrected interpretations

The following figures are recorded **additively**. They do not modify, retract or
restate any MM-INC-01 artifact; the MM-INC-01 evidence set above is preserved
byte-for-byte and its terminal classification `ORIGINAL_INCIDENT_CLASSIFIED` is
unchanged. Every number below was recomputed directly from the retained
production artifact
`.factory/evidence/ACT-CLINEMM-MINIMAX-ORIGINAL-INCIDENT-01/incident-receipts.json`
(`subject`, `progress`, `workItem`, `aggregate`, `invocations`).

### 0.3.1 Invocation and tool-call counts

| Measure | Value | Derivation from the retained receipts |
|---|---:|---|
| Provider invocations | **209** | `invocations[]` length; also `aggregate.invocationCount` |
| Valid tool calls | **245** | `progress.validToolCallsTotal` |
| TWL control tool calls (`task_work_ledger`) | **27** | `progress.toolCallCounts.task_work_ledger` |
| TWL share of all tool calls | **11.02 %** | 27 / 245 = 0.110204… |

The 245 total is the sum of the per-tool counts
(156 + 46 + 27 + 9 + 5 + 1 + 1). It exceeds the 209 assistant turns
(`progress.assistantMessagesWithToolUse` = 209) because **36 turns issued two
`tool_use` blocks in parallel** and 173 issued one (173 + 2·36 = **245**). The
245 is therefore a count of **tool calls**, not of turns, and there are no
phantom or duplicated calls. The MM-INC-01 report's "27 of 209 tool calls
(11.0 %)" figure divided the TWL count by the **turn** count; the corrected
denominator is the **tool-call** count, 245, giving **11.02 %**. Both figures
describe the same 27 TWL calls; only the denominator changes.

### 0.3.2 Selection counts

| Measure | Value | Derivation |
|---|---:|---|
| `select` operations | **16** | `workItem.ledgerOperations[]`, operation `select` |
| Distinct items selected | **4** | `workItem.distinctItemsSelected` — `root`, `twl-header-progress-projection`, `twl-header-progress-publication`, `twl-header-progress-qualification` |
| **Repeat selections** | **12** | 16 − 4 distinct first-selections |

"Repeat selection" = any `select` whose target had already been selected
earlier in the session. This is a **count of selection events**, not a count of
distinct items, and it is not a claim that any of them was unnecessary — that
determination is the subject of W2/W3.

The full selection sequence with its expected revisions is retained in
`workItem.transitions[]` and is reproduced with its per-invocation
correspondence in W1.

### 0.3.3 Elapsed time

| Measure | Value | Derivation |
|---|---:|---|
| Session epoch elapsed time | **4039.778 s** | `subject.sessionEpoch.endedAt` − `startedAt` (2026-12-03T08:47:34.324Z → 09:54:54.102Z) |
| First-to-last usage observation interval | **3911.149 s** | `invocations[].observedAt` max − min |
| Trailing gap (last observation → session end) | **122.7 s** | `termination.secondsFromLastObservedUsageToSessionEnd` |

The two elapsed measures differ by **128.629 s**, which is the tail of the
session that produced no further usage observation (submission, cleanup and
final ledger settlement).

### 0.3.4 Simulated reasoning-ceiling clipping — **SIMULATION, NOT SAVINGS**

These are **hypothetical clipping results computed over the historical reported
token counts**. They are **not achievable savings**, not a forecast, and not an
endorsement of any ceiling. A ceiling can only clip what a provider actually
emits; where the model stops early, no tokens are clipped.

| Hypothetical ceiling | Reported tokens that WOULD be clipped | Invocations affected |
|---:|---:|---:|
| 1024 tokens | **73176** | **60** |
| 2048 tokens | **30977** | **26** |

Derivation (186 invocations report `providerReportedThinkingTokens`; 23 report
`UNAVAILABLE` and are **not** treated as zero): for each ceiling `c`, the clipped
total is `Σ max(0, t − c)` over the 186 reporting invocations, and the affected
count is `|{t : t > c}|`.

The 1024-token ceiling is also what the MM-INC-01 evidence itself disqualifies
as a per-invocation mechanism: the **largest single invocation in the whole
incident was 4,856 reasoning tokens (2.98 % of all reasoning)**, so a
per-invocation cap can only ever reach the *aggregate* through a budget, which
is a different mechanism from a reasoning governor.

### 0.3.5 Causality status

**TWL causality and context-composition causality both remain UNRESOLVED.**
MM-INC-01 classified the incident as cumulative (C2 primary; C6 transcript-growth
re-derivation and C7 TWL work-selection re-entry *contributing*), which is a
**correlation at the phase level**, not a demonstrated causal mechanism. Nothing
in this ACT's W0 changes that status; W1–W3 are the work that either
discriminates between the competing mechanisms or records that the retained
evidence cannot discriminate.

### 0.3.6 MM-RG-02 status

`MM-RG-02` remains **NOT_AUTHORIZED**. It is not reopened and no governor was
built. However, the **mathematical rejection rationale** recorded in
`MM-INC-01-MM-RG-02-NOT-RECOMMENDED` (which rested on the claim that a
per-invocation cap could reach at most 2.98 % of the aggregate cost, and that
aggregate excess is therefore not addressable by limiting reasoning) is
**superseded** by the §0.3.4 simulation: clipping a 1024-token ceiling would
have addressed 73,176 reported tokens across 60 invocations, and a 2048-token
ceiling 30,977 tokens across 26 invocations. The supersession is of the
**arithmetic rationale only** — it is NOT an authorization, NOT a claim that the
savings are achievable, and NOT a change of the NOT_AUTHORIZED disposition.

## 0.4 Non-export discipline

No private transcript, no raw reasoning text and no complete provider request
body is written to this evidence set. All figures are derived from the already
aggregated, already-committed MM-INC-01 receipt artifact, which contains no
reasoning text (only counts and identifiers). The MM-INC-01 evidence set is
referenced, never copied.

## 0.5 W0 conservation summary

| Property | Value |
|---|---|
| Predecessor evidence modified | **NONE** (12/12, 9/9, 6/6 manifest entries `OK`) |
| Predecessor ACT reopened | **NO** |
| New telemetry subsystem | **NONE** |
| Production source delta at W0 | **NONE** |
| Outbound provider requests | **ZERO** |
| Private content retransmitted | **NONE** |
| MM-RG-02 | **still NOT_AUTHORIZED**; arithmetic rationale superseded |
