# W3 — Causal discriminator (H1–H6)

**ACT:** `ACT-CLINEMM-TWL-EXECUTION-CONTINUITY-01` (`TWL-EC-01`)
**Method:** the discriminator is run **against the incident's own retained
production artifacts and the production seams**, not against a chronology. No
new telemetry subsystem was added; no provider request was made; no private
content was exported.

## 3.1 The discrimination tests, and what each one measured

| Test | What it separates | Result |
|---|---|---|
| T-A | Cost by **primary tool kind** — does the ledger-control surface carry the cost? | Reconnaissance 1697 mean / 66212 total; ledger-control 522 mean / 13577 total; session mean 876. **The control surface is cheaper than average.** |
| T-B | **Local** cost at a selection boundary — is there a spike *at* re-entry? | `select` turn 509, turn after 678, turn before 642, session 876. **No local spike in either direction.** |
| T-C | **Window-level** cost across the quantum-expiry boundary | 22–42 = 60440; the window opened by the re-selection at 43 = **2210** over 21 invocations. The re-entry opens the **cheapest** window of the incident. |
| T-D | **Repeated re-reading** in the ±2-turn window around a selection vs a control sample of 16 non-selection turns | 9.19 vs 8.81 file reads per window — **indistinguishable**. |
| T-E | **Deliberation subjects** (the MM-INC-01 re-derivation markers) per turn, selected vs control turns | after-select: `progress` 5.38/turn; control: 6.34/turn. **Re-selection turns re-derive LESS.** |
| T-F | **Reasoning vs context size** per segment | 1–42: **+0.782**; 43–63: +0.317; 64–105: **−0.352**; 106–209: +0.105; whole session: **−0.372**. Context growth is **not** a monotone driver. |
| T-G | Direct execution of the production renderer at two revisions of the same item | Instructions are **byte-identical apart from the mutation-token line**, and contain **no** continuation wording. |
| T-H | Direct execution of the production renderer with / without a checkpoint on the item | With a checkpoint the instruction renders the retained next action; without one it renders `Next action: none recorded; inspect the item and establish the next concrete step.` |
| T-I | Are the ledger's model-visible contributions persisted into the transcript? | Incident: **0** of 458; this live session: **0** of 169. The contributions are request-local appends and do not accumulate. |

## 3.2 Hypothesis dispositions

### H1 — "Quantum exhaustion unnecessarily restarts planning" → **REFUTED**

A restart of planning would show: (a) a cost spike at the re-selection turn or
immediately after it; (b) re-reading of the same files around the boundary; (c)
an increase in the re-deliberation subjects around the boundary; (d) a
model-visible instruction that asks for fresh planning.

T-A, T-B, T-C, T-D and T-E each contradict this directly, and T-G shows the
instruction is identical modulo the token. **The single cheapest turn of the
whole incident (invocation 43, 14 reasoning tokens) IS a re-selection**, and
the 21 invocations it opens cost 2210 tokens in total.

### H2 — "Re-selection adds redundant or contradictory execution-control instructions" → **SUPPORTED AS A SEAM FACT, REFUTED AS A COST DRIVER**

The seam fact is real and reproducible: **a re-selection produces an
instruction that is byte-identical to the pre-expiry one apart from the
mutation-token line** (T-G), so the model receives no distinct
"continue what you were doing" statement — it receives the same scope
statement again, with a new token. The instruction is also **not
contradictory**: the SCHEDULING NOTICE states that expiry is not completion
and that the same item may receive another quantum, and the ACTIVE OBJECTIVE
instruction is a projection of the now-current owner.

But as a **cost driver** H2 is refuted by T-B, T-C, T-D and T-E: the redundancy
does not buy expensive reasoning. A redundant 1200-character append on a turn
that already costs ~500–600 reasoning tokens is not the mechanism.

### H3 — "Existing implementation decisions are not preserved in a sufficiently authoritative form" → **SUPPORTED (mechanism), NOT ESTABLISHED AS THE COST DRIVER**

This is the **only hypothesis with a reproduced production defect**.

In the incident, all three scoped children ended with `checkpoint: null` and
`nextAction: null` in the durable snapshot; the **only** checkpoint in the
whole session was written on `root` at turn 187, at the very end. The
retention mechanism therefore never fired for the items that actually carried
the work, and each of the 12 repeat selections re-presented its item with
`Next action: none recorded; inspect the item and establish the next concrete step.`
— a **fresh-planning sentence at a continuation point** (T-H).

The mechanism itself is **sound and available** (T-H): a checkpointed item
renders its retained next action, and the checkpoint intent is advertised in
the instruction's mandatory intents line. The defect is that nothing makes the
model *use* it at a continuation boundary.

**Why this is not the cost driver of the incident:** T-B/T-C/T-D/T-E show the
re-selection turns and their neighbourhood are the **cheapest** part of the
session. A defect that fires precisely at the cheap turns cannot explain the
expensive turns. The defect is real, but its causal weight in *this* incident
is unproven.

### H4 — "Expensive reasoning occurs independently of TWL boundaries and reflects unresolved engineering uncertainty" → **SUPPORTED (primary)**

Every discriminator that does not involve the ledger points the same way:

- the largest invocations (4856, 4785, 4175, 4019, 3802, 3671) are **all
  reconnaissance turns** on unfamiliar production sources (`Domain.elm`,
  `Codec.elm`, `session-host.ts`, `SdkController.ts`);
- boundary 14→15 carries **no control event at all** — the step from 501 to
  2573 reasoning tokens is the model moving into the TWL session binding;
- T-F shows context growth is not a monotone driver (−0.352 over 64–105,
  −0.372 session-wide), so the transcript-growth explanation is **not**
  sufficient on its own;
- the reconnaissance was **productive**: 27 % of reconnaissance turns are
  followed by an edit within 6 turns, and the edits that follow are the
  production files the reconnaissance read.

### H5 — "Repeated reasoning content in the provider-visible transcript materially contributes to re-deliberation" → **PARTIAL**

Two distinct things must be separated:

- **The ledger's own instructions**: they are **request-local appends that
  never persist** (T-I). They cannot accumulate, and they cannot be the
  mechanism. This part of H5 is **REFUTED**.
- **The model's own prior reasoning**: 186 `thinking` blocks and a 420-message
  transcript with no compaction event do re-enter the context, and within the
  1–42 segment reasoning does correlate with context size (+0.782). But the
  correlation **reverses sign** later (−0.352 over 64–105), and the *whole*
  transcript was re-presented on every one of the 209 requests, so it cannot
  explain a *segment-local* step change. This part of H5 is **PLAUSIBLE but
  NOT ESTABLISHED**.

### H6 — "Necessary engineering or verification work accounts for the observed cost" → **SUPPORTED (for a large share)**

44 reconnaissance turns read 63 distinct production files; 34 of them were
touched in more than one invocation; the most-revisited path
(`SdkController.ts`, 13 invocations) is the **publication seam** that the
*publication* work item legitimately had to understand. The task was a strict
architectural-conservation mandate ("zero new reducers, zero new state
machines, Elm remains the sole authority"), which requires reading the Elm
kernel before writing the projection. 46 of 209 turns were `editor` turns and
37 were test turns, all cheap.

H6 does not account for the *whole* cost, because 54 of 301 tool inputs (17.9 %)
were repeats and 34 files were re-read across invocations. The residual
repetition is partly legitimate cross-item re-reading and partly the
decision-uncertainty component of H4.

## 3.3 The discriminator's verdict

| | Reading |
|---|---|
| The **quantum re-entry** mechanism | **Refuted** as an amplifier (H1, and H2's cost half). The re-entry cadence is *contract arithmetic* (8 rounds + 1 select = 9), not model behaviour, and the re-selection neighbourhood is the cheapest part of the incident. |
| The **control surface** | Not the cost (T-A). 27 of 245 tool calls, cheaper per turn than average. |
| The **cost** | Concentrated in reconnaissance and decision turns (H4), largely necessary engineering work against an unfamiliar, architecturally-constrained codebase (H6), with a transcript-repetition contribution that is plausible but not established (H5). |
| The **one reproduced defect** | Retained decisions are not carried into the continuation instruction unless the model checkpoints (H3). Real, bounded, and **not** the amplifier in this incident. |

**No hypothesis in this set establishes that TWL execution-quantum re-entry
causes the expensive reasoning episodes.**

## 3.4 Instrumentation decision

**No diagnostic extension was added.** Every measurement above came from
surfaces that already existed at ENTRY_HEAD: the committed incident receipts,
the session transcript, the durable ledger snapshot, and direct execution of
the production renderer. The two seams the ACT named as candidates for
additional capture (the serialized wire effort and the invocation
sub-timings) remain **unmeasured for this incident** because the incident's
provider-request captures were written in `summary` mode with no raw wire body
— a **capture-mode** limitation of the incident, not a reason to add a new
subsystem now. No DEFAULT_OFF flag, no removable diagnostic and no new
instrumentation was introduced, so the "default-off and semantically inert"
requirement is satisfied vacuously.

