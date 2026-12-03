# ACT-CLINEMM-TWL-EXECUTION-CONTINUITY-01

**Short ID:** `TWL-EC-01`
**Epic:** ClineMM Reasoning Governance
**Predecessor:** `MM-INC-01` (`ACT-CLINEMM-MINIMAX-ORIGINAL-INCIDENT-01`)
**Authorization:** `C1: GO.`
**Execution mode:** Historical evidence acquisition → production-seam reconnaissance → causal discriminator → conditional bounded repair (not authorised) → qualification
**Terminal disposition:** `EXECUTION_CONTINUITY_CONSERVED`
**ENTRY_HEAD:** `a428f08263651296805407ba2b4cad22401f3758`

**Production delta:** **NONE.** No tracked source file was added, modified or
deleted. No provider-adapter reasoning policy change, no new permanent
telemetry subsystem, no runtime/production mutation, no new state owner, no
synchronization effect, no execution lifecycle.

**Live provider requests:** **ZERO.** No private incident content was
retransmitted to any provider or destination.

---

## 0. Scope

Determine whether TWL **execution-quantum re-entry** unnecessarily causes
repeated planning and reasoning, using the original incident's own retained
production artifacts and the real production seams — and repair it only if a
specific execution-continuity defect is reproduced. No reasoning governor and
no compaction redesign.

## 1. The answer (W0–W3)

**The TWL execution-quantum re-entry does NOT cause repeated planning or
reasoning.** The expensive reasoning episodes of the 2026-12-03 MiniMax
incident are **reconnaissance-and-decision** episodes against an unfamiliar,
architecturally constrained codebase, and they occur **independently of** TWL
boundaries.

| Measurement | Value |
|---|---|
| Cost of the 21 invocations **before** the re-selection at 43 | 60440 reasoning tokens |
| Cost of the 21 invocations **opened by** that re-selection | **2210** |
| The re-selection turn itself (invocation 43) | **14** — the cheapest turn in the session |
| Mean reasoning, ledger-control turn | 522 (session mean 876) |
| Mean reasoning, reconnaissance turn | 1697 (3.3× the session mean) |
| Re-derivation markers per turn: after-a-select vs control | 5.38 vs 6.34 |
| File reads per ±2-turn window: around-a-select vs control | 9.19 vs 8.81 |

The **"nine"** — the recurring `expectedRevision` delta between re-selections —
is **contract arithmetic, not model behaviour**: exactly **8 charged rounds**
(quantum limit `initialQuantumLimit = 8`) **+ 1** (the select itself), measured
on every same-item re-selection in the incident.

## 2. The corrected interpretations (W0)

Recorded **additively**; the MM-RG-01, MM-RG-01A and MM-INC-01 evidence sets
are preserved **byte-for-byte** (12/12, 9/9 and 6/6 manifest entries `OK`).

209 invocations · **245 tool calls** · **27 TWL tool calls = 11.02 %** of all
tool calls · **16 selections, 12 repeat selections** · session epoch elapsed
**4039.778 s** · first-to-last usage observation interval **3911.149 s** ·
hypothetical 1024-token ceiling clips **73176** tokens across **60**
invocations · hypothetical 2048-token ceiling clips **30977** tokens across
**26** invocations — **SIMULATED clipping results, not achievable savings** ·
**TWL and context-composition causality remain unresolved** at W0.

`MM-RG-02` remains **NOT_AUTHORIZED**; only its **mathematical rejection
rationale** is superseded.

## 3. The hypotheses (W3)

| | Disposition |
|---|---|
| **H1** Quantum exhaustion restarts planning | **REFUTED** |
| **H2** Re-selection adds redundant/contradictory instructions | **SUPPORTED as a seam fact** (the instruction is token-identical across a re-selection), **REFUTED as a cost driver** |
| **H3** Implementation decisions are not preserved authoritatively | **SUPPORTED (mechanism)**, **NOT established as the cost driver** |
| **H4** Expensive reasoning is independent of TWL boundaries | **SUPPORTED (primary)** |
| **H5** Transcript repetition contributes to re-deliberation | **PARTIAL** — the ledger's own contributions are request-local and never accumulate; the model's own prior reasoning is plausible but not established |
| **H6** Necessary engineering/verification work accounts for the cost | **SUPPORTED for a large share** |

## 4. The repair decision (W4)

**No repair authorised; no production change.** The one reproduced defect
(a scoped item with no `checkpoint`/`nextAction` renders `Next action: none
recorded; inspect the item and establish the next concrete step.` at every
round, including immediately after a re-selection) is a **truthful projection**
of state the model never recorded — repairing it would require inventing a
next step, i.e. the "new state owner" this ACT forbids. The necessity
precondition also fails on the measurements: the defect fires precisely at the
**cheapest** turns of the session.

**Preserved:** the quantum contract (`initialQuantumLimit = 8`, **not**
increased), the selection requirement, TWL revision authority, round charging,
quantum-exhaustion semantics, verification and settlement requirements,
dependency constraints, checkpoint and restore behaviour, user cancellation and
intervention, and Qwen PCK / provider-message compatibility.

## 5. Qualification (W5)

Typecheck **PASS** (`bunx tsc --noEmit`, exit 0). All **35** task-work-ledger
suites **PASS** (**353** tests). The whole `apps/vscode/src/sdk/__tests__/` tree
reports 319 passed / 110 failed files — the **ENTRY_HEAD baseline**, proven
because the ACT changed no tracked file; the failures were confirmed to be
missing environment prerequisites (`@cline/shared` build, compiled Elm kernel,
generated protos), after which every TWL suite passes.

Measurement coverage and the missing usage (serialized wire effort, effective
output ceiling, per-invocation sub-timings, 23 unavailable reasoning
observations) are recorded in the exit report. **No performance improvement is
claimed**, because no production change was made and no before/after
comparison exists.

## 6. The successor decision

**Do not build a reasoning governor; do not reopen `MM-RG-02`.** There was no
continuity correction to make — the contract is conserved — and the
`MM-RG-02` precondition ("material overhead at **verified wire-level low
effort**") cannot be evaluated because wire-level effort is **UNAVAILABLE** for
the incident.

**What a successor should target:** *knowledge retention across work items* —
34 of 63 touched files were re-read across invocations and 54 of 301 tool
inputs were repeats, while the same items' established decisions were retained
only in the transcript and never checkpointed. **Not** the quantum, **not** the
selection cadence, **not** a reasoning-token governor.

**The one outstanding cheap measurement** (existing seams only): capture the
serialized wire effort and the effective output ceiling at the next natural
recurrence, so the `MM-RG-02` precondition becomes decidable on evidence
rather than on arithmetic.

## 7. Evidence

`.factory/evidence/ACT-CLINEMM-TWL-EXECUTION-CONTINUITY-01/` —
`recon.md` (W0), `w1-expensive-episodes.md` (W1), `w2-production-seam.md` (W2),
`w3-causal-discriminator.md` (W3), `w4-repair.md` (W4), `exit-report.md` (W5/W6),
plus `SHA256SUMS`.
