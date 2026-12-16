# ACT-CLINEMM-VTK-01 - terminal report

## A. Identity
ACT_ID=ACT-CLINEMM-VTK-01-TYPESCRIPT-FORMAL-VERIFICATION-FEASIBILITY
TERMINAL_DISPOSITION=D2_VTK_FORMAL_VERIFICATION_FEASIBLE_WITH_CORRESPONDENCE_RESIDUE
ENTRY_HEAD=48d2d9651d05bfc302c80717158fd3bb2eba253f
SELECTED_KERNEL=vtk01.renewal-budget
SOURCE_PATH=apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts
SOURCE_SYMBOL=renewalBudget
SOURCE_SHA256=d7aa82177847d9903c5b8751556a4d963dcb9765f26be695dfb0c0b168739cc9
PROTECTED_STATE_CONSERVED=YES (stashes untouched; a stray `npm init` that dirtied
package.json was reverted and HEAD/tree re-verified identical to ENTRY)

## B. Toolchain
LEMMASCRIPT_VERSION=0.6.21   DAFNY_VERSION=4.11.0   SOLVER=Boogie/Z3 bundled
TOOLCHAIN_POSITIVE_CONTROL=VERIFIED
TOOLCHAIN_NEGATIVE_CONTROL=REJECTED
STALE_BINDING=STALE_BINDING_REJECTED
TOOLCHAIN_LIMITATIONS=all-or-nothing file translation; unsupported `try`, `Set.has`,
`Number.isFinite`, nullish narrowing, lambda default bindings, dynamic env lookup;
ghost-only emission (the formal model is not executable)

## C. Formal verification
DECLARATIONS_VERIFIED=3
VERIFICATION_ERRORS=0
VERIFICATION_TIMEOUTS=0
UNAPPROVED_LOAD_BEARING_ASSUMPTIONS=0
FORMAL_VERIFICATION_STATUS=VERIFIED
Properties P1-P5 all VERIFIED with zero assumptions (see verification-results.json).

## D. Semantic correspondence
EXECUTABLE_AST_CONSERVATION=True
GENERATED_MODEL_REPRODUCIBILITY=deterministic (identical digest on regeneration)
NUMERIC_SEMANTICS_QUALIFIED=PARTIAL - integer inputs only; Math.floor elided
DIFFERENTIAL_WITNESS_RESULT=UNAVAILABLE - the model is not executable; recorded, not substituted
CORRESPONDENCE_CLASSIFICATION=MECHANICALLY_TRANSLATED_DOMAIN_UNQUALIFIED
ESTABLISHED_ASSURANCE_LEVEL=V3 (source-linked proof + explicit semantic-domain
qualification; V4 refinement NOT established)

## E. Adversarial qualification
M01=FORMAL_VERIFICATION_REJECTED  M02=FORMAL_VERIFICATION_REJECTED  M03=SOURCE_BINDING_REJECTED  M04=CONTRACT_INTEGRITY_REJECTED
M05=CONTRACT_INTEGRITY_REJECTED  M06=NON_VACUITY_WITNESS_REJECTED  M07=PROOF_INTEGRITY_REJECTED  M08=VERIFICATION_COVERAGE_REJECTED
M09=GENERATED_IMPLEMENTATION_INTEGRITY_REJECTED  M10=SEMANTIC_DOMAIN_REJECTED
All ten rejected on their intended discriminating boundary: semantic failures by
Dafny, integrity failures by the gate. A digest mismatch is never reported as a
proof failure.

## F. Practical cost
PRODUCTION_KERNEL_LOC=5
ANNOTATION_LOC=6
HANDWRITTEN_PROOF_LOC=0 (no manual proof additions were required)
VERIFICATION_DURATION=0.94s
MAINTENANCE_EXPERIMENT=behaviour-preserving rename: regeneration OK, verification OK,
audit clean, NO manual proof repair required
TOOLCHAIN_ADAPTATION_REQUIRED=NO

## G. Production conservation
PRODUCTION_BEHAVIOR_DELTA=0   PUBLIC_API_DELTA=0
PRODUCTION_TEST_RESULT=PASS (exit 0)
ACT_OWNED_REGRESSIONS=0   NEW_RUNTIME_DEPENDENCIES=0   NEW_RUNTIME_AUTHORITIES=0
VISIX_BUILT=NO   DOGFOOD_RUN=NO

## H. Recommendation
RECOMMENDED_APPROACH=A (TypeScript-first mechanical verification) - but SCOPED, not adopted
STRONGEST_RESULT=a real production kernel was mechanically source-linked and proved
with five independent properties, zero assumptions, and a qualification gate that
discriminates ten mutation classes
MOST CONSEQUENTIAL LIMITATION=the pinned translator rejects every SUBSTANTIAL
work-plane policy kernel (obligation selection, completion eligibility, allocation
advisory); the verifiable profile is narrow and the emitted model is not executable,
so no differential witness exists
TRUSTED_COMPUTING_BASE=see semantic-domain.json
NEXT_BOUNDED_EXPERIMENT=VTK-02: qualify a translator subset that emits EXECUTABLE
Dafny (so a differential witness exists) and covers `try`/`Set`/`Number.isFinite`,
re-screened against probeTwlEligibleWork as the target kernel
