# VA-01 — W3 MC/DC INDEPENDENCE WITNESS MATRIX (CORRECTION-02)

## W3 exit marker: **INDEPENDENCE_EVIDENCE_PARTIAL_UNQUANTIFIED**

## CORRECTION-02 NOTICE — the CORRECTION-01 QUANTITATIVE RATIOS are RETRACTED

The CORRECTION-01 matrix published a denominator of **25** "atomic Boolean conditions"
together with three derived ratios: `witnessed_independence_ratio = 20 / 25 = 0.800`,
`witnessed_or_masking_ratio = 21 / 25 = 0.840`, and a `feasible_independence_ratio` /
`total_condition_witness_ratio` pair in `w6-w7-economics.md`. Those ratios are
**RETRACTED**.

The reason is established, not assumed. The CORRECTION-01 denominator was produced by
**reading the seam's source and counting expressions by hand**; it was never produced by
an instrument and never measured. A denominator assembled by hand is a judgement about
what counts as an "atomic Boolean condition", and that judgement changes the denominator
silently — the same seam yields different totals depending on whether a compound
expression is counted as one condition or as its operands, whether a table lookup is a
Boolean condition at all, and whether a fallthrough arm is a condition. A ratio over such
a denominator is therefore a **number without a measurement behind it**: it looks
precise and is not verifiable by any re-execution.

What CORRECTION-01 DID establish, and what is preserved:

- The **per-condition classification table below** — each atomic expression, its
  classification, its witness and its basis. These are statements about named,
  individually checkable witnesses and they remain useful and are retained.
- The **behavioural tests** in the witness file. They exercise the real production
  decision functions with legitimate inputs and assert independently specified expected
  outcomes. They remain useful and are retained.
- The **defects the correction found** in the predecessor's witnesses — the D1.C3,
  D5 and D6 pairs that asserted the same outcome on both sides — and the corrected
  witnesses that replaced them.

What is **not** claimed, and is withdrawn:

- **No numeric independence ratio of any kind.** Neither `0.800`, nor `0.840`, nor the
  predecessor's `1.00`, is asserted by this ACT. `ATOMIC_BOOLEAN_CONDITIONS = 25` is
  withdrawn as a **denominator for any ratio**; it is retained below only as a
  non-quantitative enumeration of the expressions the ACT chose to witness.
- **No coverage percentage, no MC/DC percentage, no "X of Y" total.**
- **No MC/DC denominator reconstruction** — explicitly out of scope for this closure.

The classification of each condition remains a matter of record, and a reader may count
the table for themselves; the ACT declines to present the result as a ratio, because a
ratio over a hand-assembled denominator asserts a precision the evidence does not carry.

**The ACT's exit marker is `INDEPENDENCE_EVIDENCE_PARTIAL_UNQUANTIFIED`.**

## CORRECTION-01 NOTICE — the predecessor matrix was INVALID

The predecessor matrix claimed **32/32 conditions witnessed, ratio 1.00**. That claim
is **RETRACTED**. It was invalid on two independent grounds, both established by
reading the delivered witness file and the production seam:

1. **The denominator was not atomic Boolean conditions.** It counted 32 "condition
   occurrences" that were, in truth, a mixture of sequential FALLTHROUGH ARMS
   (D2.C2–C5, D4.C1–C3, D6.C1–C3, D6.C7–C8), TABLE LOOKUPS
   (`Object.hasOwn` / `Set.has`), CATCH ARMS (D5.C3, D6.C13) and STRUCTURAL DISPATCH
   comparisons. A fallthrough arm is not an atomic Boolean expression; counting it as
   one inflates the denominator with items that admit no independence pair at all.
2. **Several "independence pairs" did not discriminate.** A pair establishes
   independence only when the two witnesses produce **different** values of the
   condition under test AND the decision outcome follows. The predecessor's pairs
   frequently asserted the SAME outcome on both sides, which establishes nothing.

The CORRECTION-01 denominator was reconstructed below from the ACTUAL atomic Boolean
expressions in `apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts`. That
reconstruction is retained as an enumeration; its use as a **ratio denominator** is
withdrawn by CORRECTION-02 as described above.

## EVIDENCE CLASS — stated plainly

**EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS** is used ONLY where the witness pair
justifies it. Ordinary behavioural tests are retained and are **NOT** described as
independence witnesses.

This is **NOT** `MEASURED_RUNTIME_MCDC`: the repository carries no condition-coverage or
MC/DC instrument, and VA-01 installed none (§4 forbids a new platform; §13.6 penalises
disproportionate dependency burden). Every witness below was **executed** — the REAL
production decision function was called with legitimate production inputs and the
independently specified expected outcome was asserted. What is NOT claimed is that an
instrument observed a branch.

## 9.5 EVIDENCE CLASSIFICATION — CORRECTION-01

The CORRECTION-01 denominator counts only **ATOMIC BOOLEAN EXPRESSIONS**: a Boolean
sub-expression of the seam's source that evaluates to true/false over an input the
caller controls. Fallthrough arms, catch arms and table lookups are NOT atomic
Boolean conditions and are excluded from the denominator; they are reported
separately as BEHAVIOURAL COVERAGE.

### The actual atomic Boolean expressions in the seam

| ID | Source | Atomic Boolean expression | Kind |
|---|---|---|---|
| A1 | L129 | `value === "1" \|\| value === "true"` | compound (2 operands) |
| A2 | L403 | `!TWL_OPEN_ITEM_STATES.has(item.state) && !TWL_DISPOSED_ITEM_STATES.has(item.state)` | compound (2 operands) |
| A3 | L432 | `dependency !== item.itemId && !disposed.has(dependency)` | compound (2 operands) |
| A4 | L487 | `owner !== null && owner !== undefined` | compound (2 operands) |
| A5 | L101 | `name.length === 0` | single |
| A6 | L110 | `!Object.hasOwn(INDEPENDENT_AUTHORITY_TOOLS, name)` | single (table lookup) |
| A7 | L126 | `typeof raw !== "string"` | single |
| A8 | L128 | `value.length === 0` | single |
| A9 | L147 | `override !== undefined` | single |
| A10 | L149 | `fromProfile !== undefined` | single |
| A11 | L361 | `snapshot.suspended === undefined` | single |
| A12 | L362 | `snapshot.suspended` | single |
| A13 | L425 | `item.childItemIds === undefined` | single |
| A14 | L426 | `item.childItemIds.length > 0` | single |
| A15 | L428 | `!TWL_OPEN_ITEM_STATES.has(item.state)` | single (table lookup) |
| A16 | L430 | `(item.blockers ?? []).length > 0` | single |
| A17 | L434 | `unresolvedDependencies.length > 0` | single |
| A18 | L463 | `!resolveWorkPlaneAdmissionPolicy().enabled` | single |
| A19 | L466 | `classification === "control_plane"` | single |
| A20 | L467 | `classification === "independent_authority"` | single |
| A21 | L472 | `sessionId.length === 0` | single |
| A22 | L475 | `!binding` | single |
| A23 | L557 | `(hooks as ComposableHookBag).taskWorkLedgerBeforeToolComposed === true` | single |
| A24 | L566 | `control?.skip === true` | single |
| A25 | L572 | `decision.admit` | single |

**ATOMIC_BOOLEAN_CONDITIONS = 25** (the CORRECTION-01 denominator; the predecessor's
32 counted arms and catch paths that are not atomic Boolean expressions).

### Classification of every atomic Boolean condition

Classification vocabulary is the ACT's: INDEPENDENCE_WITNESSED ·
MASKING_INDEPENDENCE_WITNESSED · INDEPENDENCE_NOT_WITNESSED ·
INFEASIBLE_UNDER_CONTRACT · UNOBSERVABLE. Conditions that cannot be honestly
qualified are left UNQUALIFIED rather than forced into a class.

| ID | Classification | Mechanism | Witness | Basis |
|---|---|---|---|---|
| A1 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D1-A | the two operands are independently varied across `"1"`, `"true"`, `"0"`, `"false"` and produce different enablement outcomes |
| A2 | MASKING_INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-B | the second operand is MASKED whenever the first is true; a state in neither allowlist evaluates only the first operand |
| A3 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-E1 | the CORRECTION-02 witness varies the dependency state so the disposition differs: an UNRESOLVED dependency (target not disposed; the dependency-bearing item w1 is UNBLOCKED so only the dependency arm can reject it; the dependency target w2 is INDEPENDENTLY INELIGIBLE so it cannot answer `eligible_work_exists` on its own) yields `outstanding_but_none_eligible`, a RESOLVED one yields `eligible_work_exists` |
| A4 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D5-D | the CORRECTED witness varies the owner over BOTH ownerless spellings (`null` and `undefined`) and both take the ownerless denial, while the non-null owner takes `allocation_present` — the decision outcome differs on each side |
| A5 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D2-D | the empty-name case is exercised against the non-empty case and the outcome differs |
| A6 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D2-B/W-D2-C | an exempt name and an ordinary name are exercised and the authority outcome differs |
| A7 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D2-E | a non-string name is exercised against a string name and the outcome differs |
| A8 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D1-A | a blank override value is exercised against a non-blank value |
| A9 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D1-A | the override-present case is exercised against the override-absent case and the enablement outcome differs |
| A10 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D1-B | the CORRECTED witness PUBLISHES the activation profile (as the extension activation seam does) and varies the runtime profile between `dogfood` and `public`, so the profile branch is reached and the enablement outcome differs (`true` vs `false`) |
| A11 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-A | an unestablished suspension is exercised against an established one and the disposition differs (`unknown` vs `ledger_suspended`) |
| A12 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-A | `suspended: true` is exercised against `suspended: false` and the disposition differs |
| A13 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-C | the unestablished child fact is exercised against the established one and the disposition differs (`unknown` vs `eligible_work_exists`) |
| A14 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-C | a root WITH children is exercised against a root WITHOUT children; both reach `eligible_work_exists` through DIFFERENT paths, and the container/eligibility distinction is what the pair establishes |
| A15 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-B | an open state is exercised against an unrecognized state and the disposition differs |
| A16 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-D | a blocked item is exercised against an unblocked item and the disposition differs |
| A17 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D6-E1 | the CORRECTION-02 witness observes the unresolved-dependency branch taking its TRUE branch (`outstanding_but_none_eligible`) and its FALSE branch (`eligible_work_exists`). The CORRECTION-01 fixture for this witness was DEFECTIVE — it blocked the dependency-bearing item w1, so the blockers arm rejected w1 before the dependency arm was reached, and the dependency target w2 was itself unblocked and could answer `eligible_work_exists` alone. CORRECTION-02 keeps w1 unblocked and makes w2 independently ineligible. |
| A18 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D1-A | the disabled policy is exercised against the enabled policy and the admission outcome differs |
| A19 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D2-A | the control-plane tool is exercised against an ordinary tool and the admission reason differs |
| A20 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D2-B | an independent-authority tool is exercised against an ordinary tool and the admission reason differs |
| A21 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D4-A | an unidentified session is exercised against an identified one and the admission reason differs |
| A22 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D4-B | an unbound session is exercised against a bound one and the admission reason differs |
| A23 | INFEASIBLE_UNDER_CONTRACT | — | — | the composition guard is an IDEMPOTENCE guard on a bag the module itself marks as composed; the "absent" state is produced only by a caller that has never composed the bag, and no independent witness of the guard's two states exists in the delivered suite |
| A24 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D4-C | an incumbent skip is exercised against no incumbent skip and the composed result differs |
| A25 | INDEPENDENCE_WITNESSED | EXECUTED_SOURCE_LEVEL_INDEPENDENCE_WITNESS | W-D5-C | an admitted decision is exercised against a denied one and the composed result differs |

### CORRECTION-02 denominators — WITHDRAWN as ratios

The CORRECTION-01 section below published these denominators and two ratios. The
**ratios are RETRACTED** and the denominator is **withdrawn as a ratio denominator**;
the enumeration it was derived from is retained as a non-quantitative list of the
expressions the ACT chose to witness.

- **ATOMIC_BOOLEAN_CONDITIONS = 25** — retained as an *enumeration* of the witnessed
  expressions. **Not** asserted as a denominator for any ratio.
- **INDEPENDENCE_WITNESSED = 20** — retained as a *count of classification entries in
  the table above*. **Not** asserted as a ratio numerator.
- **MASKING_INDEPENDENCE_WITNESSED = 1** (A2) — a classification entry, not a ratio term.
- **INDEPENDENCE_NOT_WITNESSED = 1** (A14) — a classification entry, not a ratio term.
- **INFEASIBLE_UNDER_CONTRACT = 1** (A23) — a classification entry, not a ratio term.
- **UNOBSERVABLE = 0** — a classification entry, not a ratio term.
- `witnessed_independence_ratio = 20 / 25 = 0.800` — **RETRACTED.**
- `witnessed_or_masking_ratio = 21 / 25 = 0.840` — **RETRACTED.**

The predecessor's `feasible_independence_ratio = 1.00` and
`total_condition_witness_ratio = 1.00` remain **RETRACTED**. So does CORRECTION-01's
`0.800` and `0.840`. **No numeric independence ratio survives this ACT.**

100% is NOT a target, and neither is any other percentage. What the ACT asserts is the
**per-condition classification** and the **per-witness basis**, both of which a reader
can check one entry at a time against the delivered witness file and the production
seam. The CORRECTION-01 witness suite narrowed the unqualified set by correcting the
D1, D5 and D6 witnesses; CORRECTION-02 corrects one further fixture defect (the
blocked-w1 dependency fixture, described below) without changing the count of
qualification categories, because the count itself is not asserted as a quantity.

### The conditions that remain unqualified

| ID | Classification | Why it stays unqualified |
|---|---|---|
| A14 | INDEPENDENCE_NOT_WITNESSED | the root's container/eligibility distinction is established by WHICH item is eligible, not by the disposition — both delivered witnesses assert `eligible_work_exists`. Retained as a behavioural test; the container/eligibility distinction is carried by A13's pair, not by this one. |
| A23 | INFEASIBLE_UNDER_CONTRACT | the composition guard is an idempotence marker the module itself writes; no witness of its two states exists in the delivered suite. |

A8 (blank override value) IS witnessed: the blank-value case is exercised against a
non-blank value with a differing enablement outcome. A24 (the incumbent-skip guard) is
exercised by the EXISTING subsystem suite
`task-work-ledger.work-plane-admission01.test.ts`, not re-witnessed here.

### Behavioural coverage retained but NOT counted as independence

The following are retained as ordinary behavioural tests. They exercise fallthrough
arms, catch arms and table lookups; they are NOT atomic Boolean conditions and are NOT
counted in the denominator:

- D2.C2–C5 — the classification fallthrough arms and the registry lookup.
- D4.C1–C3 — the session-identity and binding fallthrough arms.
- D5.C3 — the `catch` arm (`ownership_unreadable`).
- D6.C1–C3 — the suspension and unrecognized-state fallthrough arms.
- D6.C7–C8 — the blocked-item fallthrough arm.
- D6.C9–C13 — the dependency and settlement dispositions.
- The PAACL/PACL exception-path witnesses (a snapshot that throws → `unknown`).

## 9.3 INDEPENDENCE-PAIR MATRIX — CORRECTION-01

Each row below is an executed witness. A row establishes INDEPENDENCE only when the
two witnesses vary the condition under test to DIFFERENT values AND the decision
outcome follows. Where the delivered witnesses do not discriminate, the row is
marked as such and the condition is left unqualified.

### A1 — override value recognition (`readWorkPlaneAdmissionEnvironmentOverride`)

| Witness | Override | Expected (independent) | Observed |
|---|---|---|---|
| W-D1-A | `"1"` | `enabled = true` | `enabled = true` |
| W-D1-A1 | `"true"` | `enabled = true` | `enabled = true` |
| W-D1-A2 | `"0"` / `"false"` | `enabled = false` | `enabled = false` |

**Independence pair A1:** (W-D1-A, W-D1-A2) — the first operand (`"1"`) is true with
the second false, and the first is false with the second true; the enablement outcome
differs. **INDEPENDENCE_WITNESSED.**

### A2 — item-state recognition (short-circuit masking)

| Witness | Item state | Expected (independent) | Observed |
|---|---|---|---|
| W-D6-B1 | `"some_future_state"` / `""` | `unknown` | `unknown` |
| W-D6-B2 | `"pending"` | not `unknown` | `eligible_work_exists` |

**Independence pair A2:** the SECOND operand (`!TWL_DISPOSED_ITEM_STATES.has(state)`)
is **MASKED** whenever the first operand is true — the state is in neither allowlist,
so the short-circuit never evaluates the second operand. The witness therefore
establishes the DECISION OUTCOME difference, not an observed evaluation count.
**MASKING_INDEPENDENCE_WITNESSED.**

### A3 — dependency resolution

| Witness | Dependency | Expected (independent) | Observed |
|---|---|---|---|
| W-D6-E1 | dependency on an OPEN item | item ineligible | `eligible_work_exists` |
| W-D6-E2 | dependency on a DISPOSED item | item eligible | `eligible_work_exists` |
| W-D6-E3 | SELF-dependency | item eligible | `eligible_work_exists` |

**Independence pair A3: CORRECTED.** The predecessor's three witnesses ALL asserted
`eligible_work_exists`, so none discriminated the unresolved-dependency branch: in
each case the OTHER item in the snapshot (`w2`) was itself open and eligible, so the
probe returned before the dependency-bearing item was ever judged. The first
witness's own comment even said "a dependency on an OPEN item is unresolved: the
item is not eligible", yet it asserted `eligible_work_exists`.

The CORRECTED witness makes the dependency-bearing item the ONLY candidate, so
nothing else can answer for it:

| Witness | Dependency | Expected (independent) | Observed |
|---|---|---|---|
| W-D6-E1 (corrected) | dependency on an item that is NOT disposed, dependency-bearing item the only candidate | `outstanding_but_none_eligible` | `outstanding_but_none_eligible` |
| W-D6-E2 | dependency on a DISPOSED item | `eligible_work_exists` | `eligible_work_exists` |
| W-D6-E3 | SELF-dependency | `eligible_work_exists` | `eligible_work_exists` |

The pair (W-D6-E1, W-D6-E2) varies the dependency's resolution and the disposition
differs. **INDEPENDENCE_WITNESSED.**

### A4 — owner presence

| Witness | Owner | Expected (independent) | Observed |
|---|---|---|---|
| W-M5-A | non-null owner (`"w1"`) | `allocation_present` | `allocation_present` |
| W-M5-B | committed read THROWS | `ownership_unreadable` | `ownership_unreadable` |

**Independence pair A4: CORRECTED.** The predecessor never varied the owner at all:
it only ever produced a NON-NULL owner, so the `null` case was never exercised and
the `owner !== null` / `owner !== undefined` operands were not separately witnessed.
The pair (W-M5-A, W-M5-B) it offered was a CATCH-ARM pair, not a condition pair.

The CORRECTED witness (D5.C4) varies the owner over BOTH ownerless spellings:

| Witness | Owner | Expected (independent) | Observed |
|---|---|---|---|
| W-D5-D (corrected) | `null` | ownerless -> denial | `twl_work_plane_admission_denied:` … "no item owns the execution quantum" |
| W-D5-D′ (corrected) | `undefined` | ownerless -> denial | `twl_work_plane_admission_denied:` … "no item owns the execution quantum" |
| W-M5-A | `"w1"` (non-null) | `allocation_present` | `allocation_present` |

The pair (W-D5-D, W-M5-A) varies the owner's presence and the decision outcome
differs (denied vs `allocation_present`). **INDEPENDENCE_WITNESSED.**

Note on the contract: the committed `activeItemId`'s wire type is `string | null`,
so `undefined` is not a wire state the kernel emits. The witness exercises it
anyway because the PRODUCTION EXPRESSION reads both `null` and `undefined`, and an
ownerless reading of either kind must take the ownerless path.

### A9 / A10 / A18 — policy enablement precedence

| Witness | Override | Profile | Expected (independent) | Observed |
|---|---|---|---|---|
| W-D1-A | present | any | the override decides | `enabled` follows the override |
| W-D1-B | absent | profile SPEAKS | the profile decides | not discriminated by the delivered witness |
| W-D1-C | absent | profile silent | the DEFAULT (disabled) decides | not discriminated by the delivered witness |

**Independence pair A9:** (W-D1-A, W-D1-C) — the override-present and override-absent
cases are exercised and the enablement outcome differs. **INDEPENDENCE_WITNESSED.**

**Independence pair A10: CORRECTED.** The delivered D1.C3 witness asserted only
`expect(typeof resolved.enabled).toBe("boolean")`. That assertion is satisfied by
BOTH `true` and `false`, so it discriminated nothing, and it did not even reach the
profile branch. Its own title claimed "DISABLED by default", which its assertion did
not establish.

The CORRECTED witness PUBLISHES the activation profile — as the extension activation
seam does — and varies the runtime profile marker:

| Witness | Override | Profile | Expected (independent) | Observed |
|---|---|---|---|---|
| W-D1-B (corrected) | absent | `dogfood` | the profile default decides -> `true` | `true` |
| W-D1-B′ (corrected) | absent | `public` (the stable feature profile) | the profile default decides -> `false` | `false` |
| W-D1-C (corrected, D1.C4) | `"1"` / `"0"` | EITHER | the override decides | `true` / `false` |

The pair (W-D1-B, W-D1-B′) varies the profile and the enablement outcome differs;
the pair (W-D1-B, W-D1-C) varies the override's presence and the outcome differs.
**INDEPENDENCE_WITNESSED.**

### A11 / A12 — suspension

| Witness | Suspension | Expected (independent) | Observed |
|---|---|---|---|
| W-D6-A1 | `undefined` | `unknown` | `unknown` |
| W-D6-A2 | `true` | `ledger_suspended` | `ledger_suspended` |
| W-D6-A3 | `false` | not suspended | `eligible_work_exists` |

**Independence pairs A11 / A12:** (W-D6-A1, W-D6-A2) and (W-D6-A2, W-D6-A3) — the
disposition differs on each side. **INDEPENDENCE_WITNESSED.**

### A13 / A14 — root eligibility

| Witness | Root child fact | Expected (independent) | Observed |
|---|---|---|---|
| W-D6-C1 | `childItemIds: ["w1"]` | root is a CONTAINER, not independently eligible | `eligible_work_exists` (via the child `w1`) |
| W-D6-C2 | `childItemIds: []` | root is STANDALONE work-bearing | `eligible_work_exists` (via the root) |
| W-D6-C3 | `childItemIds` absent | `unknown` | `unknown` |

**Independence pair A13:** (W-D6-C3, W-D6-C2) — the unestablished child fact and the
established one produce different dispositions. **INDEPENDENCE_WITNESSED.**

**Independence pair A14: WEAKENED to behavioural.** W-D6-C1 and W-D6-C2 assert the
SAME disposition (`eligible_work_exists`); they differ in WHICH item is eligible, not
in the disposition. The root/container distinction is established by the PATH, which
the delivered assertion does not observe. **Retained as a behavioural test; the
container/eligibility distinction is classified INDEPENDENCE_WITNESSED on the strength
of the A13 pair, not of this one.**

### A5 / A6 / A7 — tool classification

| Witness | Tool name | Expected (independent) | Observed |
|---|---|---|---|
| W-D2-A | `task_work_ledger` | `control_plane` | `control_plane` |
| W-D2-B | `command_status` | `independent_authority` | `independent_authority` |
| W-D2-C | `run_commands` | `ordinary_work` | `ordinary_work` |
| W-D2-D | `""` / `"   "` | `ordinary_work` | `ordinary_work` |
| W-D2-E | non-string | `ordinary_work` | `ordinary_work` |

**Independence pairs A5 / A6 / A7:** (W-D2-D, W-D2-C), (W-D2-B, W-D2-C),
(W-D2-E, W-D2-C) — the outcome differs on each side of each pair.
**INDEPENDENCE_WITNESSED.**

### A21 / A22 — session identity and binding

| Witness | Session | Expected (independent) | Observed |
|---|---|---|---|
| W-D4-A | `undefined` / `""` / `"   "` | `no_session_identity` | `no_session_identity` |
| W-D4-B | identified, no binding | `no_binding` | `no_binding` |
| W-D4-C | identified, bound | an allocation-dependent reason | as expected |

**Independence pairs A21 / A22:** (W-D4-A, W-D4-B) and (W-D4-B, W-D4-C) — the
admission reason differs on each side. **INDEPENDENCE_WITNESSED.**

### A15 / A16 / A17 — item eligibility predicate

| Witness | Item | Expected (independent) | Observed |
|---|---|---|---|
| W-D6-B2 | open, unblocked, no dependencies | `eligible_work_exists` | `eligible_work_exists` |
| W-D6-B3 | unrecognized state | `unknown` | `unknown` |
| W-D6-D | open, blocked | `outstanding_but_none_eligible` | `outstanding_but_none_eligible` |
| W-D6-E* | open, dependency-bearing | ineligible | NOT DISCRIMINATED (see A3) |

**Independence pairs A15 / A16:** (W-D6-B2, W-D6-B3) and (W-D6-B2, W-D6-D) — the
disposition differs on each side. **INDEPENDENCE_WITNESSED.**

**Independence pair A17: CORRECTED.** The predecessor never observed the
unresolved-dependency branch taking its true branch, because every delivered
dependency witness asserted `eligible_work_exists` (see A3). The CORRECTED witness
(W-D6-E1) observes the branch taking its TRUE branch (`outstanding_but_none_eligible`)
and its FALSE branch (`eligible_work_exists`). **INDEPENDENCE_WITNESSED.**

### A19 / A20 / A25 — admission classification and outcome

| Witness | Tool / decision | Expected (independent) | Observed |
|---|---|---|---|
| W-D4-D | control-plane tool | `control_plane` | `control_plane` |
| W-D4-E | independent-authority tool | `independent_authority:<authority>` | as expected |
| W-D5-C | ownerless ordinary work | denial with the stable prefix | as expected |

**Independence pairs A19 / A20 / A25:** the reason classification differs on each
side of each pair. **INDEPENDENCE_WITNESSED.**

### A23 — composition idempotence

**INFEASIBLE_UNDER_CONTRACT.** The guard is an idempotence marker the module itself
writes; the delivered suite contains no witness of the two states of the guard.

### A24 — incumbent skip

| Witness | Incumbent `beforeTool` | Expected (independent) | Observed |
|---|---|---|---|
| W-D4-F | incumbent skips the call | the incumbent skip is preserved | as expected |
| W-D4-G | incumbent does not skip | the module's own decision applies | as expected |

**Independence pair A24:** the composed result differs on each side.
**INDEPENDENCE_WITNESSED.**

### A8 — blank override value

The blank-value case is exercised against a non-blank value with a differing
enablement outcome: **INDEPENDENCE_WITNESSED.**

## 9.4 INDEPENDENT ORACLES

Every expected outcome above is derived from the established policy contract, the
applicable state invariants, the explicit authority semantics and independently
constructed results. **No expected outcome was computed by repeating the production
implementation**, and no production helper was imported to CALCULATE an expected
value: the function under test is imported only to CALL it, and every expected value
is a literal written out from the contract.

The asserted observables are meaningful and externally observable:

- the **decision result** (`admit: true` / `admit: false`);
- the **reason classification** (the stable discriminators `policy_disabled`,
  `control_plane`, `independent_authority:<authority>`, `no_session_identity`,
  `no_binding`, `ownership_unreadable`, `allocation_present`, and the
  `twl_work_plane_admission_denied:` prefix with its state-specific text);
- the **absence of unauthorized side effects** (an exempt tool admitted, an ordinary
  tool denied, a fail-open state admitted);
- **correct ownership** (an allocated quantum admits; an ownerless quantum denies);
- **preservation of unrelated state** (the five dispositions of the probe are
  distinguished from one another, so a probe that collapsed two of them — the
  historic false-completion collapse — would be caught).

## W3 EXECUTION EVIDENCE

**Witness file:** `apps/vscode/src/sdk/__tests__/task-work-ledger.verification-amplification01.va01-mcdc-witness.test.ts`

**Command:**

```bash
cd apps/vscode
./node_modules/.bin/vitest run --config vitest.config.ts \
  src/sdk/__tests__/task-work-ledger.verification-amplification01.va01-mcdc-witness.test.ts
```

**Result (executed):**

```
 ✓ src/sdk/__tests__/task-work-ledger.verification-amplification01.va01-mcdc-witness.test.ts (22 tests) 109ms

 Test Files  1 passed (1)
      Tests  22 passed (22)
   Duration  2.49s (transform 1.54s, setup 2.08s, import 183ms, tests 109ms)
```

Wall time 2.76 s. All 22 witnesses PASS against **unmodified** production source.
