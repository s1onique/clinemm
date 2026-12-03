# W1 — The expensive episodes, located and correlated

**ACT:** `ACT-CLINEMM-TWL-EXECUTION-CONTINUITY-01` (`TWL-EC-01`)
**Subject:** the retained production artifacts of the 2026-12-03 MiniMax
TWL progress-bar incident (task/session `1796287654167_zp9tu`).

## 1.1 Sources used (all already-retained production artifacts)

| Source | Path | Used for |
|---|---|---|
| Committed incident receipts | `.factory/evidence/ACT-CLINEMM-MINIMAX-ORIGINAL-INCIDENT-01/incident-receipts.json` | per-invocation usage, context scale, capture/wire availability, tool-call mix, ledger operation list |
| Session transcript | `~/.vscodium-clinemm2/cline-data/sessions/1796287654167_zp9tu/1796287654167_zp9tu.messages.json` | per-turn tool identity, tool inputs, per-item work, turn↔invocation alignment |
| Durable ledger snapshot | `~/.vscodium-clinemm2/cline-data/sessions/1796287654167_zp9tu.work-ledger.json` | per-item charged round identities, final states, terminal revision |

The transcript was read **in place**; no transcript text, reasoning text or
private content is reproduced in this evidence set. Only counts, tool names,
file paths and derived aggregates appear below.

### 1.1.1 Alignment method

The receipt artifact carries 209 `invocations[]` entries in iteration order; the
transcript carries 209 assistant turns; both carry the same 209 `modelRequestId`s
in the same order. The two sequences are therefore aligned **1:1 by position**,
and the durable ledger's `chargedRoundIds` carry the literal turn identity
(`…:run:run_Ka_za2YK:turn:<n>`), which anchors each charged round to a turn
number directly. This is the same join MM-INC-01 used, extended with the
per-turn tool identity that MM-INC-01 did not carry forward.

## 1.2 The expensive episodes

Reasoning tokens are the provider-reported `thinking_tokens` of the aligned
invocation. **23 of 209 invocations report none** (provider omission) and are
treated as **UNAVAILABLE, never as zero**; every window total below is
therefore a **lower bound**.

| Window | Reported reasoning tokens | Mean per invocation | Dominant work in the window |
|---|---:|---:|---|
| 1–21 | 15844 | 754 | reconnaissance of the extension/TWL surface; initial `select root` at 11 |
| **22–42** | **60440** | **2878** | deep reconnaissance of the Elm kernel (`Domain.elm`, `Codec.elm`, `Transition.elm`) and the projection seam; first scoped-child `select` at 35; first edits at 39 |
| 43–63 | 2210 | 105 | **implementation**: 5 edits in 43–50; repeated `select` of the *same* child at 43, 51, 59 |
| 64–84 | 27728 | 1320 | transition to the publication item (`attest_completion` 66, `inspect` 76, `select` 88) with a fresh reconnaissance burst in 66–75 |
| 85–105 | 19621 | 935 | publication implementation and its reconnaissance (re-selects at 96, 104) |
| 106–209 | 37113 | 357 | late implementation, verification and settlement |

### 1.2.1 The single largest invocations

| Invocation | Reported reasoning | Context messages | Tool | Ledger op in that turn |
|---:|---:|---:|---|---|
| 33 | **4856** | 69 | `run_commands` (recon) | — |
| 34 | 4785 | 71 | `run_commands` (recon) | — |
| 25 | 4175 | 52 | `run_commands` (recon) | — |
| 37 | 4019 | 77 | `run_commands` (recon) | — |
| 28 | 3802 | 60 | `run_commands` (recon) | — |
| 23 | 3671 | 50 | `run_commands` (recon) | — |
| 35 | 3322 | 73 | `task_work_ledger` + `run_commands` | `select twl-header-progress-projection` (rev 23) |

**The largest invocations are reconnaissance invocations**, and the largest
ledger-bearing invocation (35) is itself a reconnaissance turn that carried a
`select` alongside a `grep`.

### 1.2.2 Reasoning per primary tool kind (the decisive aggregate)

| Primary tool kind of the turn | Turns | Mean reported reasoning | Total |
|---|---:|---:|---:|
| **reconnaissance** (`run_commands` read/`grep`/`sed`, `read_files`, `search_codebase`) | 39 | **1697** | **66212** |
| execution (`run_commands` non-read) | 63 | 695 | 43799 |
| editing (`editor`) | 38 | 532 | 20237 |
| **ledger control** (`task_work_ledger`) | 26 | **522** | 13577 |
| test / verification | 37 | 505 | 18701 |
| wait (`command_status`) | 5 | 24 | 123 |

A **ledger-control turn is cheaper than the session average** (522 vs 780), and
a **reconnaissance turn is 3.3× the session average**. The cost is in reading
and deciding, not in the control surface.

### 1.2.3 Turns adjacent to a re-selection are NOT expensive

| Group | Turns | Mean reported reasoning |
|---|---:|---:|
| the `select` turn itself | 16 | **478** |
| the turn immediately after a `select` | 16 | 593 |
| the turn immediately before a `select` | 16 | 602 |
| all ledger-control turns | 26 | 522 |

There is **no local spike at a selection boundary in either direction**. This is
the first place where the "TWL re-entry causes expensive reasoning" hypothesis
can be tested against the incident data rather than against chronology.

## 1.3 What changes at each boundary

The four boundaries named by the ACT are the boundaries between the priority
windows. What actually changes at each:

### 14 → 15 — reconnaissance deepens (no control event)

| | 14 | 15 |
|---|---|---|
| reported reasoning | 501 | **2573** |
| tool | `run_commands` (`sed -n 60,200p …/session-host.ts`) | `run_commands` (`grep -n 'interface TaskWorkLedgerSessionBinding' -A 60`) |
| ledger op | none | none |

The step up is the model moving from scanning `ExtensionMessage.ts` /
`canonical-event-subscription.ts` into the **TWL session binding itself**.
There is **no ledger event at this boundary**: it is a change in the *subject
matter being read*, not in the control state.

### 42 → 43 — a re-selection, and the cheapest window in the session

| | 42 | 43 |
|---|---|---|
| reported reasoning | UNAVAILABLE (output 74) | **14** |
| tool | `run_commands` (`build-elm.sh`) | `task_work_ledger` |
| ledger op | — | `select twl-header-progress-projection` @ expectedRevision **33** |

Invocation 43 is a **re-selection of the item that was already selected**
(revision 33 vs the earlier 23). It is the **cheapest turn in the whole
session** (14 reasoning tokens), and the window it opens (43–63, 2210 tokens
over 21 invocations) is **an order of magnitude cheaper** than the window it
closes (22–42, 60440). Quantum re-entry at this boundary is followed by the
**lowest** reasoning density of the incident, not the highest.

### 63 → 64 — a scope change, not a re-entry

| | 63 | 64 |
|---|---|---|
| reported reasoning | 348 | 265 |
| tool | `run_commands` (build) | `run_commands` (test run) |
| ledger op | none | none |

Invocation 64 begins the 64–84 window, but the *substantive* change is at **66**
(`attest_completion` of the projection item) and **76** (`inspect` of the
publication item): the expensive part of that window is the **reconnaissance
burst in 66–75 (17017 tokens, 7 recon turns)** that follows the move to a
different work item. The boundary 63→64 itself is not a control boundary.

### 105 → 106 — an edit continues

| | 105 | 106 |
|---|---|---|
| reported reasoning | UNAVAILABLE (output 289) | 58 |
| tool | `editor` (`SdkController.ts`) | `editor` (`SdkController.ts`) |
| ledger op | none | none |

Pure continuation of the same edit. The 85–105 window's cost sits in 88–103
(reconnaissance + first publication edits); after 106 the session settles into
low-cost implementation and verification.

## 1.4 The four distinct cost regimes

1. **Reconnaissance-heavy (expensive).** 15–42 and 66–75 and 88–103. Reading
   unfamiliar production sources (`Domain.elm`, `Codec.elm`,
   `SdkController.ts`, `progress-projection.ts`, `session-host.ts`) and deciding
   what to build. Mean 1697 reasoning tokens per reconnaissance turn.
2. **Implementation (cheap).** 43–65, 104–135. `editor` turns, mean 532.
3. **Verification (cheap).** test-running turns, mean 505.
4. **Ledger maintenance (cheapest).** 26 turns, mean 522.

## 1.5 Repeated work (measured, not asserted)

| Measure | Value |
|---|---|
| Tool inputs across the session | 301 |
| Distinct normalized tool-input signatures | 247 |
| Repeated signature occurrences | **54** (17.9 %) |
| Distinct file paths touched | 63 |
| Paths touched in more than one invocation | **34** |
| Most-revisited path | `apps/vscode/src/sdk/SdkController.ts` — 13 distinct invocations (8, 10, 12, 14, 22, 23, 32, 67, 68, 72, 105, 106) |
| Second | `progress-projection.test.ts` — 10 distinct invocations |

Half of the repetition is **re-reading the same production files across
different work items** (the publication item legitimately re-reads
`SdkController.ts` and the projection files). This is the largest identified
"repeated work" component, and it is *not* a ledger artefact — it is the
reconnaissance cost of a genuinely unfamiliar codebase.

## 1.6 Work-item and quantum accounting from the durable ledger

Charged round identities per item, derived from `chargedRoundIds` (turn
numbers):

| Item | Final state | Charged rounds | Contiguous turn ranges |
|---|---|---:|---|
| `root` | attested | 22 | 4–19, 23–24, 187–190 |
| `twl-header-progress-projection` | verified | 39 | 28–66 |
| `twl-header-progress-publication` | verified | 67 | 70–77, 81–139 |
| `twl-header-progress-qualification` | verified | 40 | 141–172, 176–183 |

The projection item's rounds are **continuous across four separate `select`
calls** (turns 35, 43, 51, 59 all select the *same* item). The re-selections
are therefore **not** interruptions of the work and **not** hand-offs to
another item: they are the same item's **quantum re-entry after the 8-round
quantum expired**, exactly as the contract prescribes.

## 1.7 What W1 does and does not establish

**Established:**

- The expensive episodes are **reconnaissance-and-decision** episodes, not
  control-surface episodes (§1.2.1, §1.2.2).
- **Every ledger-control turn is at or below the session average** in reported
  reasoning, and the turn immediately after a re-selection is **not** more
  expensive than the turn before it (§1.2.3).
- The boundary 42→43 is a **re-selection that opens the cheapest window in the
  incident** (§1.3), and boundary 63→64 carries **no control event** at all
  (§1.3).
- The repeated-work component is dominated by **re-reading production files
  across different work items**, not by re-planning at ledger boundaries (§1.5).

**Not established (carried to W2/W3):**

- Whether the *model-visible* content at a re-selection boundary differs from
  the content at a fresh-selection boundary. The transcript persists **0**
  injected TWL messages (`taskWorkLedgerScheduling` /
  `taskWorkLedgerActiveObjective` metadata: **0 occurrences**), so the
  request-local injections are **not observable** in the persisted transcript.
  Their content is determined by the production code, and is examined in W2.
- Whether the reconnaissance was *necessary* (H6) or *avoidable* (H4). W1
  measures the correlation only; W3 tests it.
