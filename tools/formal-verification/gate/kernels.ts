/**
 * VTK-03 W9 — the SMALL EXPLICIT KERNEL MANIFEST.
 *
 * One declarative table, so the gate's per-kernel logic is written ONCE and the
 * kernels differ only by data. Adding a kernel is a manifest entry, not a new
 * verifier framework.
 *
 * `expectedEnsures` is the exact postcondition count the frozen contract is
 * allowed to carry. It is a CROSS-CHECK, never the contract binding itself: the
 * binding is the whole normalized `//@` contract block, compared against the
 * committed frozen reference in `verification/contracts/`. A same-cardinality
 * weakening therefore fails, because the clause TEXT differs.
 */

export interface OverlaySpec {
	/** Stable overlay identity used in receipts. */
	readonly id: string
	/** Repository-relative overlay path. */
	readonly path: string
	/** Repository-relative execution harness (proves nothing; enumerates only). */
	readonly harness: string
	/** The file name the harness `include`s (the generated model). */
	readonly harnessInclude: string
	/** Repository-relative production-side differential driver. */
	readonly differential: string
	/** Optional CLI mode for the differential driver. */
	readonly differentialMode: string | null
	/** Repository-relative committed frozen contract reference. */
	readonly frozenContract: string
	/**
	 * The COMPLETE expected case population. For a sectioned harness each entry
	 * is one section; the population is asserted exactly, so a shrunk domain
	 * cannot pass by producing fewer rows.
	 */
	readonly populations: ReadonlyArray<{ readonly section: string | null; readonly cases: number }>
}

export interface KernelSpec {
	/** Stable kernel identity used in receipts. */
	readonly kernelId: string
	/** The production declaration whose executable span is bound byte-for-byte. */
	readonly symbol: string
	/** The generated proof declaration that must be present AND verified. */
	readonly proofLemma: string
	/** The overlay that carries this kernel. */
	readonly overlay: string
	/** Exact expected `ensures` count of the frozen contract. */
	readonly expectedEnsures: number
	/** Receipt scope. */
	readonly scope: string
}

/** The ACTUAL production authority. Every kernel span is bound against it. */
export const PRODUCTION_SOURCE = "apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts"

/** The production consumer that must reach the verified decision core. */
export const PRODUCTION_CONSUMER = "apps/vscode/src/sdk/task-work-ledger/coordinator.ts"

/** Executable conservation witness: frozen oracle versus the new production. */
export const CONSERVATION_DRIVER = "tools/formal-verification/verification/vtk03.conservation.ts"

/** Executable semantic-domain guard (incumbent, reused). */
export const DOMAIN_DRIVER = "tools/formal-verification/verification/numeric-domain.ts"

/** Executable PRODUCTION-ADAPTER normalization mutation campaign (W7). */
export const NORMALIZATION_DRIVER = "tools/formal-verification/verification/vtk03.normalization-mutants.ts"

export const OVERLAYS: ReadonlyArray<OverlaySpec> = [
	{
		id: "vtk02.renewal-budget",
		path: "tools/formal-verification/verification/vtk02.renewal-budget.annotated-source.ts",
		harness: "tools/formal-verification/verification/harness_sweep.dfy",
		harnessInclude: "kernel.dfy",
		differential: "tools/formal-verification/verification/differential.ts",
		differentialMode: null,
		frozenContract: "tools/formal-verification/verification/contracts/vtk02.contracts.frozen.txt",
		populations: [{ section: null, cases: 504 }],
	},
	{
		id: "vtk03.renewal-decision-core",
		path: "tools/formal-verification/verification/vtk03.renewal-decision-core.annotated-source.ts",
		harness: "tools/formal-verification/verification/harness_vtk03.dfy",
		harnessInclude: "kernel.dfy",
		differential: "tools/formal-verification/verification/vtk03.differential.ts",
		differentialMode: null,
		frozenContract: "tools/formal-verification/verification/contracts/vtk03.contracts.frozen.txt",
		populations: [
			{ section: "#CLASSIFY", cases: 32 },
			{ section: "#DECISION", cases: 40 },
			{ section: "#COMPOSE", cases: 256 },
		],
	},
]

export const KERNELS: ReadonlyArray<KernelSpec> = [
	{
		kernelId: "renewal-budget",
		symbol: "renewalBudget",
		proofLemma: "renewalBudget_ensures",
		overlay: "vtk02.renewal-budget",
		expectedEnsures: 4,
		scope: "RENEWAL_BUDGET_PROOF_RECEIPT",
	},
	{
		kernelId: "renewal-classification",
		symbol: "classifyRenewalProgressCore",
		proofLemma: "classifyRenewalProgressCore_ensures",
		overlay: "vtk03.renewal-decision-core",
		expectedEnsures: 5,
		scope: "RENEWAL_CLASSIFICATION_PROOF_RECEIPT",
	},
	{
		kernelId: "renewal-decision",
		symbol: "decideRenewalCore",
		proofLemma: "decideRenewalCore_ensures",
		overlay: "vtk03.renewal-decision-core",
		expectedEnsures: 9,
		scope: "RENEWAL_DECISION_PROOF_RECEIPT",
	},
]

/**
 * VTK-03 W7 — the MANDATORY semantic mutation campaign.
 *
 * A missing fixture is a FAILURE of the campaign, never a skip. `expectation`
 * is what the formal verifier must do: `REJECT` means the frozen contract must
 * fail at a relevant obligation; `ACCEPT` is the negative control that exists
 * only to show the contract is not rejecting every mutant.
 */
export interface SemanticMutationSpec {
	readonly id: string
	/** Repository-relative fixture path. */
	readonly file: string
	readonly protectedProperty: string
	readonly expectation: "REJECT" | "ACCEPT"
	/**
	 * ACT-CLINEMM-VTK-03-C1: the generated proof declaration whose frozen
	 * obligation the mutant must actually FAIL. A rejection at any OTHER
	 * declaration is an unrelated proof failure and does not qualify.
	 */
	readonly expectedDeclaration: string
	/** The overlay whose frozen contract the mutant is verified against. */
	readonly overlay: string
	/**
	 * Which contract the fixture is verified against. `frozen` (the default) is
	 * the overlay's committed frozen reference, so a mutant can never weaken its
	 * own contract. `own` is reserved for a CONTROL that deliberately carries the
	 * OLDER, weaker contract: its expected acceptance is evidence about CONTRACT
	 * STRENGTH, never about the production code.
	 */
	readonly contractBinding?: "frozen" | "own"
}

export const SEMANTIC_MUTATIONS: ReadonlyArray<SemanticMutationSpec> = [
	// Incumbent renewal-budget campaign, reused unchanged.
	{
		id: "B-CTRL-OVERALLOC-V1",
		file: "tools/formal-verification/verification/mutants/overallocation.v1.ts",
		protectedProperty: "RB01 control (v1 lower-bound contract)",
		expectation: "ACCEPT",
		expectedDeclaration: "renewalBudget_ensures",
		overlay: "vtk02.renewal-budget",
		contractBinding: "own",
	},
	{
		id: "B01-CLAMP-REMOVED",
		file: "tools/formal-verification/verification/mutants/clamp_removed.v2.ts",
		protectedProperty: "RB02 non-negativity clamp",
		expectation: "REJECT",
		expectedDeclaration: "renewalBudget_ensures",
		overlay: "vtk02.renewal-budget",
	},
	{
		id: "B02-MULTIPLIER-REMOVED",
		file: "tools/formal-verification/verification/mutants/multiplier_removed.v2.ts",
		protectedProperty: "RB01 receipt-credit multiplier",
		expectation: "REJECT",
		expectedDeclaration: "renewalBudget_ensures",
		overlay: "vtk02.renewal-budget",
	},
	{
		id: "B03-OVERALLOC-V2",
		file: "tools/formal-verification/verification/mutants/overallocation.v2.ts",
		protectedProperty: "RB01 exact budget",
		expectation: "REJECT",
		expectedDeclaration: "renewalBudget_ensures",
		overlay: "vtk02.renewal-budget",
	},
	// VTK-03 W7 finite-core semantic mutations, mechanically translated from the
	// ACTUAL extracted production declarations.
	{
		id: "M01-BLOCKER-OVERRIDES-OWNED-WAIT",
		file: "tools/formal-verification/verification/mutants/m01.blocker_overrides_owned_wait.ts",
		protectedProperty: "RC01/RC02 precedence",
		expectation: "REJECT",
		expectedDeclaration: "classifyRenewalProgressCore_ensures",
		overlay: "vtk03.renewal-decision-core",
	},
	{
		id: "M02-CREDITS-OVERRIDE-UNKNOWN",
		file: "tools/formal-verification/verification/mutants/m02.credits_override_unknown.ts",
		protectedProperty: "RC03 unknown coverage",
		expectation: "REJECT",
		expectedDeclaration: "classifyRenewalProgressCore_ensures",
		overlay: "vtk03.renewal-decision-core",
	},
	{
		id: "M03-NONFINITE-RECORDED",
		file: "tools/formal-verification/verification/mutants/m03.nonfinite_recorded.ts",
		protectedProperty: "RC03/RC04 non-finite credits",
		expectation: "REJECT",
		expectedDeclaration: "classifyRenewalProgressCore_ensures",
		overlay: "vtk03.renewal-decision-core",
	},
	{
		id: "M04-DISABLED-NOT-FIRST",
		file: "tools/formal-verification/verification/mutants/m04.disabled_not_first.ts",
		protectedProperty: "RD01 disabled precedence",
		expectation: "REJECT",
		expectedDeclaration: "decideRenewalCore_ensures",
		overlay: "vtk03.renewal-decision-core",
	},
	{
		id: "M05-OWNED-WAIT-EXHAUSTED",
		file: "tools/formal-verification/verification/mutants/m05.owned_wait_exhausted.ts",
		protectedProperty: "RD02 owned-wait preservation",
		expectation: "REJECT",
		expectedDeclaration: "decideRenewalCore_ensures",
		overlay: "vtk03.renewal-decision-core",
	},
	{
		id: "M06-UNKNOWN-EXHAUSTED",
		file: "tools/formal-verification/verification/mutants/m06.unknown_exhausted.ts",
		protectedProperty: "RD04 unknown-observation preservation",
		expectation: "REJECT",
		expectedDeclaration: "decideRenewalCore_ensures",
		overlay: "vtk03.renewal-decision-core",
	},
	{
		id: "M07-RECORDED-BYPASSES-EXHAUSTION",
		file: "tools/formal-verification/verification/mutants/m07.recorded_bypasses_exhaustion.ts",
		protectedProperty: "RD05/RD06 exhaustion precedence",
		expectation: "REJECT",
		expectedDeclaration: "decideRenewalCore_ensures",
		overlay: "vtk03.renewal-decision-core",
	},
	{
		id: "M08-GRACE-BECOMES-RECOVERY",
		file: "tools/formal-verification/verification/mutants/m08.grace_becomes_recovery.ts",
		protectedProperty: "RD07 grace boundary",
		expectation: "REJECT",
		expectedDeclaration: "decideRenewalCore_ensures",
		overlay: "vtk03.renewal-decision-core",
	},
	{
		id: "M09-WRONG-REASON",
		file: "tools/formal-verification/verification/mutants/m09.wrong_reason.ts",
		protectedProperty: "RD10 exact reason",
		expectation: "REJECT",
		expectedDeclaration: "decideRenewalCore_ensures",
		overlay: "vtk03.renewal-decision-core",
	},
	{
		id: "M10-WRONG-CLASSIFICATION",
		file: "tools/formal-verification/verification/mutants/m10.wrong_classification.ts",
		protectedProperty: "RD09 classification conservation",
		expectation: "REJECT",
		expectedDeclaration: "decideRenewalCore_ensures",
		overlay: "vtk03.renewal-decision-core",
	},
]

/**
 * VTK-03 W1.5 — the INTEGRITY challenge families. Each is submitted to the SAME
 * validation function the ordinary qualification run uses, and each must be
 * rejected at the named boundary with a non-zero status. Constructing a mutation
 * is never evidence of rejection.
 */
export interface IntegrityChallengeSpec {
	readonly id: string
	readonly boundary: string
}

export const INTEGRITY_CHALLENGES: ReadonlyArray<IntegrityChallengeSpec> = [
	{ id: "ZERO_VERIFICATION", boundary: "VERIFICATION_COVERAGE" },
	{ id: "OMITTED_TARGET_DECLARATION", boundary: "VERIFICATION_COVERAGE" },
	{ id: "SAME_CARDINALITY_WEAKENING", boundary: "CONTRACT_INTEGRITY" },
	{ id: "UNJUSTIFIED_PRECONDITION", boundary: "CONTRACT_INTEGRITY" },
	{ id: "CONTRADICTORY_PRECONDITION", boundary: "CONTRACT_INTEGRITY" },
	{ id: "INJECTED_ASSUMPTION", boundary: "PROOF_INTEGRITY" },
	{ id: "MODIFIED_GENERATED_BODY", boundary: "GENERATED_CODE_INTEGRITY" },
	{ id: "STALE_MODEL", boundary: "SOURCE_BINDING" },
	{ id: "MISSING_MANDATORY_MUTANT", boundary: "CAMPAIGN_COMPLETENESS" },
	{ id: "INVALID_NUMERIC_DOMAIN_FIXTURE", boundary: "SEMANTIC_DOMAIN" },
	{ id: "PANEL_SOURCE_SUBSTITUTION", boundary: "SOURCE_BINDING" },
]

