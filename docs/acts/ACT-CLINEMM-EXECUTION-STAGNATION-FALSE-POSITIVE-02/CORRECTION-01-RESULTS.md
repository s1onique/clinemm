# ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — CORRECTION-01 (C1) — RESULTS

**ENTRY_HEAD:** `20f8b9bea7eb744d5ca52eea7ce0df2cd67c3992`
**CODENAME:** ESFP-02-C01

## TERMINAL DISPOSITION: `ESFP02_ADJACENT_MUTATION_REPAIR_SOURCE_QUALIFIED`

The **historical** incident disposition remains `HALT_RED_NOT_REPRODUCED`.
**Historical incident causality remains unproven** and was not reconstructed.
This correction cycle repaired the **adjacent** defects that the delivered
mutation fact actually contained; it did not chase the historical incident.

One bounded correction cycle. No new standalone ACT.

## 1. What this correction repaired

The delivered mutation fact **confused content equality with workspace-state
equality**, and its reader **accepted the fact from any result**.

### P0-1 — Workspace mutation conservation

The fact was derived from a **content comparison alone**, so three
**successful** workspace mutations were classified as non-advancing:

| Operation | Predecessor's verdict | Correct verdict |
|---|---|---|
| Creation of an EMPTY file | `inspected` | `edited` |
| Deletion of an EMPTY file | `inspected` | `edited` |
| Content-preserving rename/move | `inspected` | `edited` |

**RED was observed first**, through the actual incumbent editor/apply_patch
executors, the actual tool envelopes and the actual host classifier, against
a **disposable on-disk workspace** (no `Map`-backed handler substitutes for
the filesystem):

```
× W1: creating an EMPTY file advances the workspace
× W2: deleting an EMPTY file advances the workspace
× W3: a content-preserving RENAME advances the workspace
✓ W4: a no-op edit that changes NOTHING is still NOT progress
```

**Repair.** `ToolMutationFact.contentChanged` became
`ToolMutationFact.workspaceChanged` — the verdict about the **workspace** —
plus an optional `destinationTransitioned` recording the destination's
**existence/path transition**. The three-outcome contract is explicit:

- `changed` — the writer VERIFIED that the workspace advanced;
- `unchanged` — the writer VERIFIED that it did not;
- **not established** — the fact is ABSENT, and absence is never read as
  "unchanged".

The **no-op edit rejection is preserved**: an in-place write to an existing
path reports `destinationTransitioned: false` and is decided by the content
comparison alone.

### P0-2 — Mutation fact authority

The predecessor read the fact from **any** result carrying a structurally
matching `mutation.contentChanged` boolean. Arbitrary tool output, JSON
prose, a malformed fact and an unsupported tool identity therefore all
gained **progress-classification authority**.

**Repair.** The fact is now read only for the **trusted producer paths**
(`TRUSTED_MUTATION_PRODUCERS = ["editor", "apply_patch"]`). The three
outcomes are distinguished:

- **Established changed workspace** — a trusted producer reported a verified
  advance → `edited`;
- **Established unchanged workspace** — a trusted producer reported a
  verified non-advance → `inspected`;
- **Change not established** — no trusted fact → the fact is absent and the
  **incumbent fallback applies unchanged**.

### P0-2 — Model-facing separation

**Finding (observed by reading the production path):** the fact **did** reach
model-visible results and provider requests. The chain was

```
definitions.ts envelope {query, result, success, mutation}
  → agent-runtime.ts  result = { output }
  → agent-runtime.ts  output: result.output            (tool-result part)
  → request-budget.ts content: toPersistedToolResultContent(part.output)
  → request-budget.ts JSON.stringify(output)
```

so the whole envelope — control-plane fact included — was serialized into
the provider-visible `tool_result` content.

**Repair.** `stripControlPlaneMutationFact()` is applied at the model-facing
boundary. It is a **pure structural** projection that removes only the
envelope's own `mutation` field; it never reads, parses or matches prose.
The classifier's authority is **unchanged**: it reads the **unstripped**
result before the strip happens.

## 2. P1 — Corrected load-bearing conservation witnesses

Only the **deficient** witnesses were corrected.

| Witness | Correction |
|---|---|
| Actual rejected search | `C5` now asserts the **rejected** search is actually rejected and is **not** progress (the predecessor's title said "a FAILED tool" while the witness exercised a rejected search). |
| Actual same-round mixed outcomes | `C5b` **added**: ONE `run_commands` batch with a failed entry next to a successful entry; the mixed round reads `inspected`, so the failed entry did **not** erase the successful one. |
| Recovery instruction genuinely injected before productive progress | `C4b` **added**: the corrective instruction **rides on the request that produces the productive round**, and is absent from every earlier request. |
| Nonzero run allowance retained after episode reset | `C02` now asserts the run allowance stays **nonzero** across the episode reset, and never regresses to zero once spent. |
| Both recovery budgets exhausted, correct attribution semantics | `C02b` **added**: with **both** budgets spent, the attribution is the **current predicate** with its **fixed precedence** — the episode allowance is reported because it is tested **first**. **No historical ordering is claimed.** |
| Actual executor-to-envelope-to-classifier composition | `W5` **added**: the REAL executor, the REAL envelope and the REAL classifier exercised **together, in production order**. |

**The repeated no-op oscillation witness was renamed truthfully.** `C6` is now
"REPEATED IDENTICAL no-op mutations advance nothing". The predecessor's
"OSCILLATING mutations" title described a different trajectory: an
**A → B → A** oscillation alternates between two **distinct** states, so
each write *does* advance the content while the file never converges. The
witness now states explicitly that this is **not** an A → B → A oscillation
and that **A → B → A detection is not authorized by this correction** — the
runtime has no filesystem-history subsystem, so it cannot observe that a
content value was seen before.

**No genuine filesystem execution is claimed for `Map`-based handlers.** The
new mutation witnesses run against a **disposable directory on disk**; a file
the witness asserts exists really exists, and a file it asserts deleted
really is deleted.

## 3. P1 — Telemetry truthfulness

The useful **terminal decision snapshot is retained**. Two claims were
corrected, because the runtime does **not** retain the history that would
support them.

| Predecessor field | Corrected field | Why |
|---|---|---|
| `stagnationProgressReset` — "the accepted progress **CLEARED** the streak" | `stagnationStreakEmptyAtDecision` + `stagnationEpisodeAllowanceUndischargedAtDecision` | A **current-state predicate**, not a historical reset **event**. |
| `stagnationExhaustedBy` — "the limit that **actually ran out**", "whichever bound **first**" | `stagnationCurrentlyExhaustedBy` + `stagnationExhaustionPredicatePrecedence` | The predicate is a **current** comparison with a **fixed precedence**; the runtime does not retain the ordering history. |

The predicate precedence is now **explicit**, so a consumer cannot read a
precedence artifact as a historical ordering. Consumers updated:
`apps/vscode/src/sdk/incident-evidence-mbt-facts.ts` (allowlist + closed
vocabulary) and the decision-evidence witness.

## 4. DEC-01 — the remaining causal-history gaps (INPUTS, not implemented here)

The following gaps are **recorded as inputs to DEC-01**. The entire DEC-01
ACT is **not** implemented here.

1. **No per-round verdict history.** The runtime keeps the **current**
   counters, not the per-round productivity verdicts. A past decision cannot
   be made attributable when the archive holds no per-round verdicts.
2. **No reset-event history.** Whether the **last accepted progress** reset
   the streak cannot be distinguished from "the streak was empty when the
   decision was taken for an unrelated reason".
3. **No budget-ordering history.** Which recovery budget bound **first** in
   wall-clock terms is not observable; only the current exhaustion and the
   predicate precedence are.
4. **No cross-write content history.** An A → B → A trajectory cannot be
   detected from a single-write fact, because a single-write fact cannot
   observe that a content value was seen before. Detecting it requires a
   cross-write history, which this correction deliberately does **not**
   introduce.

## 5. Verification

The binding used is the **exact HEAD** plus the **observed command output**,
not a gate-summary binding. The delivery report carries the observed
output.

**Prohibitions respected:** no threshold change, no automatic resume, no
HEP/TWL change, no new stagnation policy, no VSIX packaging, no GUI
dogfood.

## 6. Remaining uncertainty

- The **historical** incident's per-round productivity verdicts and its
  recovery-injection accounting are **NOT** in the captured archive. The
  behavioural verdict here is established by the production-seam witnesses;
  the historical attribution is **not**, and was **not** reconstructed.
- The decision facts make a **future** decision diagnosable; they cannot
  make a **past** decision attributable when the archive holds no per-round
  verdicts.
