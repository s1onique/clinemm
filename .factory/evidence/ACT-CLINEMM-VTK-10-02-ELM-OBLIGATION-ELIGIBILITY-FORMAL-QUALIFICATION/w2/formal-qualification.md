# W2 — Source-bound qualification: representation, Dafny proof, verification receipts

## Artifacts (ACT-local, development-only; no production source/runtime change)

    tools/formal-verification/verification/vtk10.elm-eligibility.adapter.ts
        bounded Elm->Dafny REPRESENTATION adapter for the exact closure ONLY:
        whole-file SHA-256 pins, per-declaration span hashes, bounded
        tokenizer/parser for the supported Elm subset, mechanical closure and
        record-projection checks (fail closed on drift), deterministic emission.
        `--check` re-generates byte-identically; `--manifest` prints identity.
    tools/formal-verification/verification/vtk10.elm-obligation-eligibility.model.dfy
        GENERATED representation model (sha256 ca213b9d21f80963caab1f8baf4f6577bd4b6c5d700fa307aa028b5adab8a693).
    tools/formal-verification/verification/vtk10.elm-obligation-eligibility.spec.dfy
        INDEPENDENTLY stated specification (SpecOpen/SpecTerminal/SpecLookup/
        SpecResolved/SpecAllDepsResolved/SpecEligible/SpecRefusal/
        SpecUnresolvedDeps), D-ADMITTED predicates, bridge lemmas, T1–T10,
        precedence witnesses, non-vacuity witnesses.

## Source-to-representation binding (three independent mechanisms — NOT a semantic-equivalence proof)

1. whole-file SHA-256 pins of the two source files;
2. per-declaration span SHA-256 hashes recorded in the generated model header;
3. a mechanical referenced-name closure check and a record-projection check
   (the adapter fails closed on CLOSURE_DRIFT / PROJECTION_DRIFT and refuses
   unsupported forms — see W4 S2–S4).

Explicit limit: the adapter establishes that the representation is a bounded,
pinned, mechanically-checked transcription of the SUPPORTED Elm forms. It does
NOT prove the absence of an unmodelled Elm semantic (e.g. evaluation-order or
laziness differences). Elm is strict and pure; the correspondence rules
exercised are listed verbatim in the generated model header (R-TYPE-NULLARY,
R-TYPE-STRING-ARG, R-IF-CHAIN, R-OP-OR-AND-EQ, R-NOT, R-LIST-EMPTY, R-APP,
R-FIELD, R-MAYBE-CASE, R-JUST-NOTHING, R-HEAD-OF-FILTER, R-LIST-FILTER,
R-LIST-ALL).

## Verification receipts (Dafny 4.11.0, unchanged pinned toolchain)

Command log: `w2/verification.log` (commands, versions, exits).

    dafny verify vtk10.elm-obligation-eligibility.model.dfy  ->  3 verified, 0 errors   exit 0
    dafny verify vtk10.elm-obligation-eligibility.spec.dfy   -> 53 verified, 0 errors   exit 0
    dafny verify vtk10.elm-obligation-eligibility.census.dfy ->  5 verified, 0 errors   exit 0

(The spec includes the model; the census includes the spec. The executable
decision function the theorems constrain is the generated one — there is no
separate handwritten runner of the same name.)

## Theorem map (all VERIFIED, universally quantified over D-KERNEL)

- T1  `T1_Eligibility_soundness`
- T2  `T2_Eligibility_completeness`
- T3  `T3_Identity_integrity`, `T3_Distinct_identities`, `SpecLookup_first_match`,
      `SpecLookup_Just_first`, `FindItem_is_SpecLookup`
- T4  `T4_Irrelevant_state_conservation`
- T5  `T5_Dependency_decision_invariant`, `T5_UnresolvedDeps_is_ordered_filter`,
      `AllDepsResolved_by_membership`
- T6  `T6_Terminal_state_set`, `T6_Resolved_iff_terminal_applicable`,
      `T6_Decomposed_never_resolves`
- T7  `T7_Missing_dependency_unresolved`
- T8  `T8_Total_decision`, `T8_Empty_dependencies` (totality of the recursive
      helpers carried by verified `decreases |dependencyIds|` / `decreases |xs|`)
- T9  `T9_Terminal_inapplicable_unresolved`,
      `T9_Applicability_change_breaks_eligibility`
- T10 `T10_Refusal_exact` + `T10_Precedence_suspended_wins`,
      `T10_Precedence_closed_over_dependency`,
      `T10_Precedence_blocked_over_dependency`,
      `T10_Blocked_without_blockers_falls_through`,
      `T10_Nonempty_blockers_irrelevant_outside_blocked`

Bridge lemmas: `UnresolvedDependencies_correspond`,
`UnresolvedDeps_empty_iff_allResolved`, `ExecResolved_iff_SpecResolved`,
`ExecFilterUnresolved_iff_not_SpecResolved`, `IsOpen_iff_SpecOpen`,
`Terminal_iff_SpecTerminal`, `ApplicabilityApplies_iff`.

Non-vacuity witnesses (concrete, evaluated by the verified functions):
`Nonvacuity_eligible_witness`, `Nonvacuity_decomposed_dependency_witness`,
`Nonvacuity_missing_reference_witness`, `Nonvacuity_blocked_witness`,
`Nonvacuity_suspended_witness`, `Nonvacuity_closed_state_witness`,
`Nonvacuity_inapplicable_dependency_witness`.

## Bounds, axioms and trust assumptions (disclosed)

- Unbounded inputs: collections are arbitrary finite `seq<...>`; all theorems are
  quantified over them (or proved by structural recursion) — no fixed-size
  truth table is used as a proof.
- No `axiom`, no `assume`, no `by method` shortcuts, no disabled verification;
  every precondition used in a theorem is satisfiable and the witness lemmas
  exhibit instances.
- Dafny/Z3 are trusted (pinned Dafny 4.11.0, Z3 4.16.0); the Elm compiler is
  NOT claimed semantically correct; no claim of formally established
  implementation refinement is made.
