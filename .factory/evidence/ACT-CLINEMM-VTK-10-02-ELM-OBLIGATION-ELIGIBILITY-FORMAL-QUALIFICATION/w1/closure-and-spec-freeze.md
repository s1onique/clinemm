# W1 — Frozen subject, declaration closure and specification delta

Frozen source root: `apps/vscode/elm/task-work-ledger/` (pins in `w0`, all MATCH).

## Authority declaration closure (MEASURED, not asserted)

Roots: `Transition.eligibilityRefusal`, `Transition.isEligible`.
Mechanically measured closure produced by `vtk10.elm-eligibility.adapter.ts`
(printed in the generated model header and in `--manifest`):

    [applicabilityApplies, eligibilityRefusal, findItem, hasTerminalDisposition,
     isEligible, isOpen, unresolvedDependencies]

Reference edges (measured):
    eligibilityRefusal -> isOpen, unresolvedDependencies
    unresolvedDependencies -> findItem, hasTerminalDisposition, applicabilityApplies
    isEligible -> eligibilityRefusal
    isOpen / findItem / hasTerminalDisposition / applicabilityApplies -> (none)

Sibling in the same authority pool that is NOT reachable from the roots:
`Domain.dependenciesSatisfied` (kept in the model as an explicit non-closure
sibling; the adapter fails closed if it ever becomes reachable).

Observed record fields (the declared projection — the adapter fails closed on
any other field): `itemId, state, dependencies, blockers,
qualificationApplicability, items, suspended`.
Therefore the candidate's OWN `itemId` and `qualificationApplicability`, its
`title`, `parentItemId`, receipts, etc. are provably irrelevant to the decision
(Elm is pure and has no reflection).

Consumers (boundary, NOT part of the mathematical core):
- `Transition.selectItem` — the refusal-to-label mapping and independent guards:
  `RefusedBlocked|RefusedDependency -> UnresolvedBlockers`,
  `RefusedSuspended|RefusedClosedState -> ItemNotEligible`
  (`unresolved_blockers:<id>` / `item_not_eligible:<id>` at the host label).
  A selected item can be eligible yet still refused by independent guards
  (unknown item, stale revision, duplicate active execution, active-slot conflict).
- breakdown ownership handoff — consults `isEligible` on descendants (composed
  consumer claim NOT made in this ACT; L3 asserts the select consumer only).
- `Codec.violationLabel` — representation boundary.

## Domains

- **D-KERNEL**: every `(Model, WorkItem)` pair of the formal representation.
  Item identities need NOT be unique and dependency references need NOT resolve;
  the candidate need not occur in `items`. All T1–T10 hold here.
- **D-ADMITTED**: production-admitted subset, STATED only (`UniqueItemIds`,
  `ReferenceValid`, `DAdmitted` in the spec file). No theorem relies on it.
  A missing-reference committed production model is NOT claimed admissible; T7
  is a pure-kernel defensive statement.

## Specification delta (additive clarifications resolved from the predecessor review)

1. **Applicability is mandatory** — `SpecResolved(m, d)` requires the located
   item to be terminal AND `Applicable`. `T9_Terminal_inapplicable_unresolved`
   and `T9_Applicability_change_breaks_eligibility`; exercised at L1
   (`D.*.NotApplicable`, `T.two.*_inapplicable`) and at L3 (`L3-B`).
2. **Two domains** — D-KERNEL vs D-ADMITTED as above; duplicate item ids keep the
   actual FIRST-MATCH lookup (declared `SpecLookup`, characterised by
   `SpecLookup_first_match`; L1 `I.dup_id.*` pin first-match behaviour).
   Duplicate dependency EDGES are distinct from duplicate item identities (T5 vs T3).
3. **Representation** — the formal model uses `seq<WorkItem>` (ordered) for
   `items` and `seq<string>` for dependencies; `findItem` is first-match
   recursion; `unresolvedDependencies` is an ORDER- AND MULTIPLICITY-PRESERVING
   filter (never a set). No theorem asserts list equality across reorderings.
4. **Exact refusal precedence** — the complete decision relation
   (`SpecRefusal`, four ordered guards + `Nothing`) is stated and proved exactly
   (T10), including overlapping-condition witnesses; the external label merging
   is NOT sufficient for internal reason correspondence, which is why T10/L1/L2
   carry it and L3 explicitly does not.

## Requirements -> source -> proof -> witness matrix

| Contract item | Source (pinned) | Proof | Executable witness |
| --- | --- | --- | --- |
| T1 soundness | eligibilityRefusal, isOpen, unresolvedDependencies | `T1_Eligibility_soundness` | L1 `D.*`, `T.*`; L2; L3-A |
| T2 completeness | same | `T2_Eligibility_completeness` | L1 `S.*`, `E.*` |
| T3 identity | findItem (head-of-filter) | `T3_Identity_integrity`, `T3_Distinct_identities` | L1 `I.*`; L3 (unknown id) |
| T4 conservation | projected fields only | `T4_Irrelevant_state_conservation` | L1 `C.*` |
| T5 order/duplicates | unresolvedDependencies filter | `T5_Dependency_decision_invariant`, `T5_UnresolvedDeps_is_ordered_filter` | L1 `E.*`, `T.two.both_unresolved(.reversed)` |
| T6 Decomposed / terminal set | hasTerminalDisposition | `T6_Terminal_state_set`, `T6_Resolved_iff_terminal_applicable`, `T6_Decomposed_never_resolves` | L1 `D.Decomposed.*`; predecessor V5 |
| T7 missing reference | findItem Nothing branch | `T7_Missing_dependency_unresolved` | L1 `M.*` (pure layer only) |
| T8 totality/determinism | all functions + decreases | `T8_Total_decision`, `T8_Empty_dependencies` | L1 `S.*` (empty deps) |
| T9 applicability | applicabilityApplies | `T9_*` | L1 `D.*.NotApplicable`; L3-B |
| T10 exact precedence | eligibilityRefusal if-chain | `T10_Refusal_exact` + 5 precedence lemmas | L1 `B.*`, `X.*`; L3-C (label projection) |
