# ACT-CLINEMM-MINIMAX-ORIGINAL-INCIDENT-01

**Short ID:** `MM-INC-01`
**Epic:** ClineMM Reasoning Governance
**Predecessors:** `MM-RG-01`, `MM-RG-01A`
**Authorization:** `C1: GO.`
**Execution mode:** Reconnaissance → historical evidence acquisition → classification → conditional bounded repair
**Terminal disposition:** `ORIGINAL_INCIDENT_CLASSIFIED`

**Production delta:** **NONE.** Exactly **one test file** changed (the W3
observability correction). No provider-adapter reasoning policy change, no new
permanent telemetry subsystem, no runtime/production mutation.

**Live provider requests:** **ZERO.** No private incident content was
retransmitted to any provider or destination.

---

## 0. Scope

Determine what actually happened during the reported MiniMax M3.1 Flash TWL
progress-bar implementation incident of **2026-12-03**, using the original
task's own production diagnostics. No synthetic effort matrix was repeated and
no assumption of intrinsic model overreasoning was made.

## 1. The subject (W0)

The incident was located in the primary ClineMM dogfood profile
(`~/.vscodium-clinemm2`), **not** in the debug-harness profile that holds the
predecessor ACT sessions.

| Field | Value |
|---|---|
| Task / session | `1796287654167_zp9tu` |
| Task title | `ACT-CLINEMM-TWL-HEADER-PROGRESS-01` — *AMENDMENT A — STRICT ELM ARCHITECTURE CONSERVATION* |
| Epoch | `2026-12-03T08:47:34.324Z` → `09:54:54.102Z` (65.2 min) |
| Agent / conversation / run | `agent_29f40e61…` / `conv_1796287654537_gd2t7d0` / `run_Ka_za2YK` |
| Model / provider | `MiniMax-M3.1-Flash` / `minimax` |
| Extension identity at incident time | `s1onique.clinemm` **4.1.26-2128a66ac** (`clineCoreVersion 0.2.0`) |
| Production source at incident | `31c1b59a614464e8951fe3f48c8f05a29cb791a1` |
| Persisted reasoning control | `enabled: true`, `effort: "low"` (written 48 s before the session started) |
| Work items | `root`, `twl-header-progress-projection`, `twl-header-progress-publication`, `twl-header-progress-qualification` |
| Termination | `COMPLETED_WITH_SUBMIT_AND_EXIT`, exit code 0 |

The transcript independently reproduces the reported screenshot's content
(`progress` 1,570 / `getStateToPostToWebview` 233 / `postStateToWebview` 102 /
`publishTaskWorkLedgerProjection` 72), so the subject is identified without
relying on the screenshot timestamp as an invocation identity.

ENTRY_HEAD `c8923d8dee683e7a7b6b4a110312319384b855b7`; `leamas ledger validate`
PASSED; the MM-RG-01 and MM-RG-01A evidence sets were re-verified byte-for-byte
(12/12 and 10/10 manifest checks OK).

## 2. The measurement (W1)

Acquisition used **only pre-existing production diagnostic surfaces**: 209
usage-observability records, 209 provider-request captures and the 458-message
session transcript, joined 1:1 with zero unjoined rows.

| Measure | Value |
|---|---|
| Provider invocations | **209** (209 distinct `modelRequestId`s) |
| **Retries / multi-attempt invocations** | **0** |
| Provider-reported reasoning tokens | **162,956** (186 invocations report them) |
| Observed reasoning UTF-8 bytes | **774,112** (correlation **0.9989** with the token counts) |
| Provider-reported output tokens | **214,316** |
| **Reasoning share of all output tokens** | **76.0 %** |
| Largest single invocation | 4,856 reasoning tokens = **2.98 %** of all reasoning |
| Invocations reaching an 8192 / 32768 output ceiling | **0** (max output 4,982) |
| Valid tool calls | **209** — exactly one per assistant turn |
| Context growth | 2 → 420 messages; max 623,421 estimated tokens; **no compaction event** |
| Ledger control surface | **27 of 209** tool calls (11.0 %); **16 `select`s for 4 items** (one re-selected 7×) |

## 3. The classification (W2)

| ID | Hypothesis | Disposition |
|---|---|---|
| **C1** | One invocation consumed excessive reasoning | **REFUTED** — largest was 2.98 % of total; top-5 = 13.3 % |
| **C2** | Several ordinary invocations produced cumulative repetitive reasoning | **SUPPORTED (primary)** |
| **C3** | Provider prefill or queue latency dominated | **NOT SUPPORTED** — 99.27 % of input cache-read; gap correlates 0.943 with that invocation's own output tokens |
| **C4** | Streaming / rendering delays distorted the duration | **NOT SUPPORTED, NOT EXCLUDED** — no sub-timings exist |
| **C5** | Retry or output exhaustion amplified the work | **REFUTED** — 0 retries; 0 invocations reached 8192 output tokens |
| **C6** | Harness prompting / accumulated context induced repeated deliberation | **SUPPORTED (contributing)** |
| **C7** | TWL work selection / execution-control contributed to repeated work | **SUPPORTED (contributing)** — 16 `select`s for 4 items; phase reasoning ratio 0.94 / 0.76 / 0.69 / 0.60 |
| **C8** | Missing or incorrect telemetry prevents classification | **PARTIAL** — 23 of 209 lack `thinking_tokens` (**provider omission**, recorded as UNAVAILABLE, never as zero); the raw wire body was not captured |

The repetition is **topical, not degenerate**: no two of the 186 reasoning blocks
exceed a 4-gram Jaccard similarity of 0.5, and every turn produced a valid tool
call. The model was re-deriving, not looping.

## 4. The observability correction (W3)

The four named MiniMax reasoning-metadata witnesses (D4/D4b/D4c/D5) were
reproduced **RED** at their actual failing seam and diagnosed to a **stale test
stub**, not a production defect: the `vi.mock("@cline/llms")` stub supplied
only `createGateway` while the runtime imports four names from it, so the run
aborted during request preparation and **never called `model.stream()`**
(probe: `STREAM_CALLS: 0`). The unrelated sibling suite carries the identical
stub, failed 6/9, and passed **9/9** with the same stub completed.

**RED (4 failed) → GREEN (4 passed).** Package conservation: 9 failed files /
43 failed tests → **8 failed files / 39 failed tests**, **+4 passed**, no other
test status change; the remaining 39 were measured as pre-existing at
ENTRY_HEAD and are out of scope.

W3 also **corrected a W1/W2 measurement error**: the incident's reasoning
UTF-8 bytes ARE observable in the session transcript's assistant `thinking`
blocks (774,112 bytes, correlation 0.9989), not only in the summary capture.

## 5. The replay decision (W4)

**NOT EXECUTED.** The ACT's own gate applies: *"If existing evidence is
sufficient, STOP acquisition and proceed to terminal classification. Do not
require replay merely because it was anticipated in a previous ACT."* The
incident was classified from the original artifacts; a synthetic replay could
not reproduce the C7 work-selection mechanism, and W4.1 releases the
experimental-harness corrections when the production capture path suffices.
**0 of 12** permitted outbound requests were used.

## 6. The successor decision (W6)

**`MM-RG-02` is NOT recommended.** Of its six required conditions, the decisive
one is the causal finding itself: repeated ordinary invocations dominate, so
W6's own rule applies — *"if repeated ordinary invocations dominate, investigate
TWL or harness prompting instead"*. C1 is refuted, so a per-invocation
reasoning cap would fire on at most 2.98 % of the cost. A reasoning-token
watchdog is **not** the repair this incident calls for.

The successor's primary target is **TWL work-selection re-entry** (16 `select`s
for 4 items; one re-selected 7×; 11.0 % of tool calls) and **transcript-growth
re-derivation** (420 messages, 20,017 re-presented reasoning blocks, no
compaction). Two measurements should be captured during the next natural
recurrence, using **existing** seams: the **serialized** wire effort and output
cap (`summarizeWireReasoning` / the `model_wire_reasoning` observer registry)
and the per-invocation first-event / actionable-output / terminal-event timings
(the model-behavior-trace boundary, whose reasoning-metadata projection is now
GREEN).

## 7. Evidence

Canonical location:
`.factory/evidence/ACT-CLINEMM-MINIMAX-ORIGINAL-INCIDENT-01/`

| File | Content |
|---|---|
| `recon.md` | W0 — authority, predecessor preservation, incident discovery, unavailable fields |
| `incident-receipts.json` | W1 — 209 per-invocation receipts + the field-availability map |
| `classification.md` | W2 — the C1–C8 dispositions with evidence and remaining uncertainty |
| `observability.md` | W3 — the RED→GREEN→conservation correction and root-cause determination |
| `replay.md` | W4 — why the conditional live replay was NOT executed |
| `exit-report.md` | W5/W6 — the terminal report and the successor decision |
| `SHA256SUMS` | SHA-256 of every artifact |

## 8. Terminal properties

| Property | Value |
|---|---|
| Terminal disposition | **`ORIGINAL_INCIDENT_CLASSIFIED`** |
| Production source delta | **NONE** |
| Files changed | **1** (a test file) |
| Outbound provider requests | **ZERO** |
| Private incident content retransmitted | **NONE** |
| Predecessor evidence | **PRESERVED byte-for-byte** |
| `MM-RG-02` | **NOT RECOMMENDED** |
| Successor direction | **TWL execution-control / work-selection re-entry + transcript-growth re-derivation** |
