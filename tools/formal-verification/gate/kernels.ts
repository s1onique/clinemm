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

import {
	budgetCaseKeys,
	classifierCaseKeys,
	compositionCaseKeys,
	decisionCaseKeys,
	editorAutoApprovalCaseKeys,
	vtk05CorrespondenceCaseKeys,
	bwa02CorrespondenceCaseKeys,
	vtk06ObservedSubjectCaseKeys,
	vtk06ReceiptGateCaseKeys,
	vtk07ExhaustiveCaseKeys,
	vtk07LongCaseKeys,
	vtk07PairsTriplesCaseKeys,
} from "./caseKeys";
import {
	AA01_MODEL_PATH,
	AA01_MODEL_SHA256,
	AA01_REQUIRED_ROW_IDS,
	AA01_ROSTER_ROW_IDS,
	AA01_ROSTER_SUITE_PATHS,
} from "../verification/aa01c3c4.roster";
import {
	AA01C3C4_PRODUCTION_MUTANT_FAMILIES,
	AA01C3C4_PRODUCTION_MUTANT_IDS,
} from "../verification/aa01c3c4.production-mutants.roster";

export interface OverlaySpec {
	/** Stable overlay identity used in receipts. */
	readonly id: string;
	/** Repository-relative overlay path. */
	readonly path: string;
	/** Repository-relative execution harness (proves nothing; enumerates only). */
	readonly harness: string;
	/** The file name the harness `include`s (the generated model). */
	readonly harnessInclude: string;
	/** Repository-relative production-side differential driver. */
	readonly differential: string;
	/** Optional CLI mode for the differential driver. */
	readonly differentialMode: string | null;
	/** Repository-relative committed frozen contract reference. */
	readonly frozenContract: string;
	/**
	 * ACT-CLINEMM-VTK-04 — the PRODUCTION SOURCE this overlay's executable spans
	 * and declaration closure are bound against.
	 *
	 * WHY IT IS PER OVERLAY. Until VTK-04 the gate carried ONE module-level
	 * `PRODUCTION_SOURCE`, so the qualified kernel population could only ever be
	 * a single production module. A second, INDEPENDENT production decision
	 * family therefore could not be registered at all. Making the source a
	 * manifest field is a REGISTRATION-capability correction, not a policy
	 * change: the incumbent overlays carry the incumbent path verbatim, so their
	 * binding behaviour is byte-identically conserved.
	 */
	readonly productionSource: string;
	/**
	 * ACT-CLINEMM-VTK-07 — ADDITIONAL PRODUCTION MODULES whose top-level
	 * declarations participate in this overlay's declaration closure.
	 *
	 * WHY IT EXISTS. `aggregateClassifications` (editor-path-authority.ts)
	 * references `EditTargetClassification`, which is DECLARED in the sibling
	 * production module `editor-auto-approval-policy.ts` (re-exported, not
	 * re-declared, by editor-path-authority.ts). The overlay must declare the
	 * type for the mechanical translation to produce the closed
	 * `datatype EditTargetClassification`, and the closure binder must bind
	 * that declaration STRUCTURALLY against the production declaration it
	 * reproduces. The alternative — silently not binding the referenced type —
	 * is exactly the fail-open direction the binder exists to refuse: a type
	 * whose alternatives changed would silently change the verified domain.
	 *
	 * CONSERVATION. `declarationSources` is OPTIONAL and absent on every
	 * incumbent overlay, so their closure binding is byte-identical to the
	 * incumbent behaviour. The executable-span byte comparison still reads ONE
	 * source (`productionSource`).
	 */
	readonly declarationSources?: readonly string[];
	/**
	 * The COMPLETE expected case population. For a sectioned harness each entry
	 * is one section; the population is asserted exactly, so a shrunk domain
	 * cannot pass by producing fewer rows.
	 *
	 * ACT-CLINEMM-VTK-03-C2 (W1.4): `inputFields` names how many comma-separated
	 * fields of a row form the CASE KEY for a FLAT stream (one that carries no
	 * `inputs|outputs` bar). The expected key set is constructed INDEPENDENTLY
	 * from the frozen domain below, so substituting one case identity while
	 * keeping the row count and the output agreement is detected.
	 */
	readonly populations: ReadonlyArray<{
		readonly section: string | null;
		readonly cases: number;
		/**
		 * The complete expected case identities, constructed from the frozen
		 * finite domain in `caseKeys.ts`. This is NOT read from either stream.
		 */
		readonly expectedKeys: () => readonly string[];
		/** Field count of a FLAT row's key half; `null` means "split on `|`". */
		readonly inputFields: number | null;
	}>;
	/**
	 * ACT-CLINEMM-VTK-03-C2 (W1.2): the EXACT declaration population the overlay
	 * must reproduce. Bound by deterministic TypeScript-AST comparison, so a
	 * member type swap, a `?` optionality swap or an OMITTED declaration is
	 * refused at SOURCE_BINDING.
	 */
	readonly expectedDeclarations: readonly string[];
}

export interface KernelSpec {
	/** Stable kernel identity used in receipts. */
	readonly kernelId: string;
	/** The production declaration whose executable span is bound byte-for-byte. */
	readonly symbol: string;
	/** The generated proof declaration that must be present AND verified. */
	readonly proofLemma: string;
	/** The overlay that carries this kernel. */
	readonly overlay: string;
	/** Exact expected `ensures` count of the frozen contract. */
	readonly expectedEnsures: number;
	/** Receipt scope. */
	readonly scope: string;
}

/** The ACTUAL production authority. Every kernel span is bound against it. */
export const PRODUCTION_SOURCE =
	"apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts";

/** The production consumer that must reach the verified decision core. */
export const PRODUCTION_CONSUMER =
	"apps/vscode/src/sdk/task-work-ledger/coordinator.ts";

/**
 * ACT-CLINEMM-VTK-04 — the SECOND, INDEPENDENT production decision family: the
 * host execution-policy authority for editor / apply_patch auto-approval.
 */
export const EDITOR_AUTO_APPROVAL_SOURCE =
	"apps/vscode/src/sdk/editor-auto-approval-policy.ts";

/** The production consumer of the editor auto-approval decision. */
export const EDITOR_AUTO_APPROVAL_ADAPTER =
	"apps/vscode/src/sdk/editor-path-authority.ts";

/** The request-level production caller that turns the decision into a disposition. */
export const EDITOR_AUTO_APPROVAL_CONSUMER =
	"apps/vscode/src/sdk/sdk-interaction-coordinator.ts";

/**
 * ACT-CLINEMM-VTK-04 — the PRODUCTION-AUTHORITY WITNESS, as DATA.
 *
 * One entry per production source, so registering a kernel from a different
 * production family does not require a new gate branch. Each entry asserts the
 * actual relationship the ACT must establish:
 *
 *   - `delegations`: an exported entry point in `source` must CONSUME the
 *     verified core (the verified function is the code production runs);
 *   - `consumers`: the named production consumer must MENTION the entry point
 *     that carries the decision (the decision is actually consumed);
 *   - `forbidVerificationSelector`: no verification selector may exist in the
 *     production source.
 *
 * The renewal entry is byte-identical in meaning to the incumbent hardcoded
 * check, so its qualified behaviour is conserved.
 */
export interface ProductionAuthoritySpec {
	readonly source: string;
	readonly delegations: ReadonlyArray<{
		readonly symbol: string;
		readonly consumes: readonly string[];
	}>;
	readonly consumers: ReadonlyArray<{
		readonly path: string;
		readonly mentions: readonly string[];
	}>;
	readonly forbidVerificationSelector: boolean;
}

export const PRODUCTION_AUTHORITY: ReadonlyArray<ProductionAuthoritySpec> = [
	{
		source: PRODUCTION_SOURCE,
		delegations: [
			{
				symbol: "classifyRenewalProgress",
				consumes: ["classifyRenewalProgressCore("],
			},
			{
				symbol: "decideTwlRenewal",
				consumes: ["decideRenewalCore(", "classifyRenewalProgress("],
			},
		],
		consumers: [{ path: PRODUCTION_CONSUMER, mentions: ["decideTwlRenewal("] }],
		forbidVerificationSelector: true,
	},
	{
		// VTK-04. `evaluateEditAutoApproval` is itself the production decision: it
		// delegates to no extracted core, so the witness is the REACHABILITY of the
		// decision by its production adapter and request-level consumer.
		source: EDITOR_AUTO_APPROVAL_SOURCE,
		delegations: [],
		consumers: [
			{
				path: EDITOR_AUTO_APPROVAL_ADAPTER,
				mentions: ["evaluateEditAutoApproval("],
			},
			{
				path: EDITOR_AUTO_APPROVAL_CONSUMER,
				mentions: ["evaluateEditAutoApprovalForRequest("],
			},
		],
		forbidVerificationSelector: true,
	},
	{
		// ACT-CLINEMM-VTK-07. `aggregateClassifications` is the verified
		// multi-target reduction; `evaluateEditAutoApprovalForRequest` (same
		// module) is the production composition entry that calls it and feeds
		// the aggregate to the VTK-04 policy decision. The consumer witness
		// records that the real coordinator consumes that request-level entry.
		source: "apps/vscode/src/sdk/editor-path-authority.ts",
		delegations: [],
		consumers: [
			{
				path: "apps/vscode/src/sdk/editor-path-authority.ts",
				mentions: ["aggregateClassifications(", "evaluateEditAutoApproval("],
			},
			{
				path: "apps/vscode/src/sdk/sdk-interaction-coordinator.ts",
				mentions: ["evaluateEditAutoApprovalForRequest("],
			},
		],
		forbidVerificationSelector: true,
	},
	{
		// VTK-06 C2. The production adapter `consumeLocalWorkingCopyQualification`
		// DELEGATES the decision to the two extracted pure kernels, and the real
		// consumers reach the adapter.
		source:
			"apps/vscode/src/sdk/task-work-ledger/local-working-copy-qualification.ts",
		delegations: [
			{
				symbol: "consumeLocalWorkingCopyQualification",
				consumes: [
					"classifyLocalReceiptGate(",
					"classifyObservedLocalSubject(",
				],
			},
		],
		consumers: [
			{
				path: "apps/vscode/src/sdk/task-work-ledger/local-qualification-authority.ts",
				mentions: ["consumeLocalWorkingCopyQualification("],
			},
			{
				path: "apps/vscode/src/sdk/task-work-ledger/obligation-verification-settlement.ts",
				mentions: ["consumeLocalWorkingCopyQualification("],
			},
		],
		forbidVerificationSelector: true,
	},
];

/** Executable conservation witness: frozen oracle versus the new production. */
export const CONSERVATION_DRIVER =
	"tools/formal-verification/verification/vtk03.conservation.ts";

/** Executable semantic-domain guard (incumbent, reused). */
export const DOMAIN_DRIVER =
	"tools/formal-verification/verification/numeric-domain.ts";

/**
 * ACT-CLINEMM-VTK-05-C4-CONTINUATION-03 — THE CONTAINMENT-AUTHORITY
 * CORRESPONDENCE QUALIFICATION, as DATA.
 *
 * WHY IT IS NOT AN `OVERLAYS` ENTRY. An overlay is the LemmaScript annotation
 * of a *translated* production declaration: the gate regenerates a Dafny model
 * from it and proves that model. The containment authority is the OTHER
 * direction — a committed, hand-authored STATE MACHINE whose lemmas are
 * verified directly, and whose EXECUTED functions are the verified functions.
 * Registering it as an overlay would require inventing a translated model for
 * it. It is therefore registered as its own bounded qualification step, reusing
 * the incumbent mechanics: the same `classifyVerification` validator, the same
 * fresh-artifact compilation discipline, the same exact-case-population
 * comparison, and the incumbent fixture execution path.
 *
 * THE FAIL-CLOSED CONTRACT. In qualification mode every one of the following is
 * a HARD FAILURE, never a skip: absent Dafny, an unsupported toolchain version,
 * a reference compilation failure, an execution failure, a timeout, an
 * unexecuted (skipped) production differential, and a differential that
 * compares zero cases.
 */
export interface CorrespondenceSpec {
	/** Stable identity used in receipts. */
	readonly id: string;
	/** The committed VERIFIED containment model. */
	readonly model: string;
	/** The EXECUTED reference harness that `include`s the model. */
	readonly reference: string;
	/** The file name the reference `include`s (the model copy in the work dir). */
	readonly referenceInclude: string;
	/** The incumbent test suite that executes the PRODUCTION side. */
	readonly productionSuite: string;
	/** The single test identity that performs the case-by-case comparison. */
	readonly productionTest: string;
	/** Exact expected case population. */
	readonly cases: number;
	/** Exact comma-separated field count of the output half of a row. */
	readonly outputFields: number;
	/** The output field value that authorizes a completion commit. */
	readonly completionEligibleValue: string;
	/** The output field value that withholds it. */
	readonly completionBlockedValue: string;
	/** The minimum Dafny MAJOR version the reference is qualified against. */
	readonly dafnyMajor: number;
	/** The production sources whose identity the receipt binds. */
	readonly productionSources: readonly string[];
	/**
	 * The DM01–DM03 containment controls (plus the identity / cardinality
	 * contracts they depend on). Each must verify ON ITS OWN, so an unrelated
	 * verified declaration cannot satisfy the control.
	 */
	readonly controls: readonly string[];
	/**
	 * The DECISION MUTATION controls (DM01–DM03). Each committed fixture carries
	 * the EXACT frozen contract of `lemma` and alters ONE transition; the gate
	 * requires a RECOGNIZED postcondition failure located INSIDE that lemma. A
	 * control that verifies — or that fails somewhere else — does not settle.
	 */
	readonly decisionControls: ReadonlyArray<{
		readonly id: string;
		readonly file: string;
		readonly lemma: string;
		readonly protectedProperty: string;
	}>;
	/** The exact case identities, constructed from the frozen domain ONLY. */
	readonly expectedKeys: () => readonly string[];
}

export const CORRESPONDENCE: CorrespondenceSpec = {
	id: "vtk05.containment-authority",
	model:
		"tools/formal-verification/verification/vtk05.background-delivery-authority.dfy",
	reference:
		"tools/formal-verification/verification/harness_vtk05_correspondence.dfy",
	referenceInclude: "vtk05.background-delivery-authority.dfy",
	productionSuite:
		"src/sdk/__tests__/containment-authority-integration.vtk05c4.test.ts",
	productionTest: "C4-W5-A",
	// 2 pgid recordings x 3 recovery evidence claims x 2 observation states.
	cases: 12,
	// containment, observation, verdict, completion, retirement cardinality.
	outputFields: 5,
	completionEligibleValue: "eligible",
	completionBlockedValue: "blocked",
	dafnyMajor: 4,
	productionSources: [
		"apps/vscode/src/sdk/background-notify-coordinator.ts",
		"apps/vscode/src/sdk/command-job-manager.ts",
		"apps/vscode/src/sdk/SdkController.ts",
		"apps/vscode/src/sdk/sdk-session-event-coordinator.ts",
	],
	controls: [
		// DM01 — observation settlement does not erase containment.
		"ObservationSettlementPreservesContainment",
		"ObservationSettlementAloneIsNotCompletion",
		// DM02 — only matching evidence of the ORIGINAL owned pgid retires.
		"MatchingRecoveryResolves",
		"StaleRecoveryIsRejected",
		"InsufficientEvidenceIsRejected",
		"DuplicateRecoveryIsNoop",
		// Identity conservation and effect cardinality.
		"ResolvedRequiresMatchingIdentity",
		// DM03 — completion ignores no unresolved containment.
		"CompletionRequiresResolvedContainment",
	],
	decisionControls: [
		{
			id: "DM01-SETTLEMENT-ERASES-CONTAINMENT",
			file: "tools/formal-verification/verification/mutants/dm01.settlement_erases_containment.dfy",
			lemma: "ObservationSettlementPreservesContainment",
			protectedProperty:
				"DM01 — observation settlement must not erase the containment requirement",
		},
		{
			id: "DM02-STALE-EVIDENCE-RESOLVES",
			file: "tools/formal-verification/verification/mutants/dm02.stale_evidence_resolves.dfy",
			lemma: "StaleRecoveryIsRejected",
			protectedProperty:
				"DM02 — evidence for a different process group must not retire the requirement",
		},
		{
			id: "DM03-COMPLETION-IGNORES-CONTAINMENT",
			file: "tools/formal-verification/verification/mutants/dm03.completion_ignores_containment.dfy",
			lemma: "CompletionRequiresResolvedContainment",
			protectedProperty:
				"DM03 — completion must not ignore an unresolved containment requirement",
		},
	],
	expectedKeys: vtk05CorrespondenceCaseKeys,
};

/**
 * ACT-CLINEMM-VTK-BWA-02-C2 — THE STRUCTURED MANAGED-COMMAND JOIN
 * CORRESPONDENCE QUALIFICATION, as DATA.
 *
 * A committed, hand-authored deterministic STATE MACHINE (the structured join
 * authority) whose SJ01–SJ09 lemmas are verified directly, and whose EXECUTED
 * functions are the verified functions. Registered as a bounded correspondence
 * qualification reusing the incumbent mechanics (classifyVerification, the
 * fresh-artifact reference compilation, the exact-case-population comparison,
 * and the incumbent fixture execution path).
 *
 * Domain: mode (2) x notify (2) x startRunning (2) x awaitOutcome (4) = 32.
 * The 7 decision controls are the inherited adversarial controls: implicit
 * yield, premature provider continuation, non-OK -> detach, wrong/stale
 * identity acceptance, deadline renewal, cross-invocation suppression and
 * double publication. Each must be REJECTED at the named lemma.
 */
export const BWA_CORRESPONDENCE: CorrespondenceSpec = {
	id: "bwa02.structured-join-authority",
	model:
		"tools/formal-verification/verification/bwa02.structured-join-authority.dfy",
	reference:
		"tools/formal-verification/verification/harness_bwa02_correspondence.dfy",
	referenceInclude: "bwa02.structured-join-authority.dfy",
	productionSuite:
		"src/sdk/__tests__/structured-command-join01.bwa02c2.correspondence.test.ts",
	productionTest: "BWA02-C2-CORRESPONDENCE",
	cases: 32,
	// ACT-CLINEMM-VTK-BWA-02-C3 (U02): field 3 is LOCAL continuation eligibility
	// (the model's EnablesContinuation), NOT runtime completion eligibility.
	// The inherited gate contract only requires BOTH values to be exercised.
	outputFields: 4,
	completionEligibleValue: "enabled",
	completionBlockedValue: "blocked",
	dafnyMajor: 4,
	productionSources: [
		"apps/vscode/src/sdk/structured-command-join-policy.ts",
		"apps/vscode/src/sdk/vscode-run-commands-tool.ts",
	],
	controls: [
		"SJ01_ModeAndIdentityConserved",
		"SJ01_TraceConserved",
		"SJ02_PendingExcludesContinuation",
		"SJ03_SoftThresholdNoDetach",
		"SJ03_NonOkAwaitNoDetach",
		"SJ04_DetachRequiresGuard",
		"SJ04_YieldPathConserved",
		"SJ05_ForeignIdentityInert",
		"SJ06_PublicationSingular",
		"SJ06_ContinuationSingular",
		"SJ06_TerminalAbsorptionRequiresIdentity",
		"SJ07_DeadlineNonExtension",
		"SJ07_TruthfulDispositionSplit",
		"SJ08_UnrelatedAuthorityConserved",
		"SJ08_CompactionPreservesIdentityAndMode",
		"SJ09_TerminalEnablesContinuation",
		"SJ09_InterruptionEnablesContinuation",
		"StepPreservesInvariant",
		"TracesPreserveInvariant",
	],
	decisionControls: [
		{
			id: "BWA-DM01-IMPLICIT-YIELD",
			file: "tools/formal-verification/verification/mutants/bwa02_m01.implicit_yield.dfy",
			lemma: "SJ03_SoftThresholdNoDetach",
			protectedProperty:
				"SJ03 — the soft wait threshold must not grant implicit detachment",
		},
		{
			id: "BWA-DM02-NONOK-DETACH",
			file: "tools/formal-verification/verification/mutants/bwa02_m02.nonok_detach.dfy",
			lemma: "SJ03_NonOkAwaitNoDetach",
			protectedProperty:
				"SJ03/SJ07 — a non-OK await must be a truthful unavailable disposition, not detachment/success",
		},
		{
			id: "BWA-DM03-PREMATURE-CONTINUATION",
			file: "tools/formal-verification/verification/mutants/bwa02_m03.premature_continuation.dfy",
			lemma: "SJ02_PendingExcludesContinuation",
			protectedProperty:
				"SJ02 — a pending admitted join must exclude continuation of that invocation",
		},
		{
			id: "BWA-DM04-WRONG-IDENTITY",
			file: "tools/formal-verification/verification/mutants/bwa02_m04.wrong_identity.dfy",
			lemma: "SJ05_ForeignIdentityInert",
			protectedProperty:
				"SJ05 — a wrong/stale identity must not settle the join",
		},
		{
			id: "BWA-DM05-DEADLINE-RENEWAL",
			file: "tools/formal-verification/verification/mutants/bwa02_m05.deadline_renewal.dfy",
			lemma: "SJ07_DeadlineNonExtension",
			protectedProperty:
				"SJ07 — no transition may extend the original execution deadline",
		},
		{
			id: "BWA-DM06-CROSS-INVOCATION-SUPPRESSION",
			file: "tools/formal-verification/verification/mutants/bwa02_m06.cross_invocation_suppression.dfy",
			lemma: "SJ08_UnrelatedAuthorityConserved",
			protectedProperty:
				"SJ08 — a transition must not disturb an unrelated invocation's authority",
		},
		{
			id: "BWA-DM07-DOUBLE-PUBLICATION",
			file: "tools/formal-verification/verification/mutants/bwa02_m07.double_publication.dfy",
			lemma: "SJ06_PublicationSingular",
			protectedProperty: "SJ06 — publication/resume authority must be singular",
		},
	],
	expectedKeys: bwa02CorrespondenceCaseKeys,
};

/** Executable PRODUCTION-ADAPTER normalization mutation campaign (W7). */
export const NORMALIZATION_DRIVER =
	"tools/formal-verification/verification/vtk03.normalization-mutants.ts";

/**
 * ACT-CLINEMM-VTK-07-C1-COMPOSITION-CLOSURE-01 — THE TARGET-SPECIFIC COMPOSITION
 * PROOF, as DATA.
 *
 * WHY IT IS NOT AN `OVERLAYS` ENTRY. An overlay is the LemmaScript annotation of
 * ONE translated production declaration; the gate regenerates that model and
 * verifies it. The composition proof is a different thing: it CONSUMES the two
 * already-verified generated models (the VTK-04 host execution-policy decision
 * and the VTK-07 multi-target aggregation reduction) and appends SHORT PROOF
 * LEMMAS the theorems T05–T09, T11, T12 are about. Registering it as an overlay
 * would mean inventing a third translated implementation, which the ACT
 * explicitly forbids.
 *
 * THE EXPLICIT SHARED-TYPE MAPPING. Both generated models declare
 * `datatype EditTargetClassification` with the SAME alternatives. The assembly
 * requires the two declarations to be BYTE-IDENTICAL and elides the duplicate
 * for the composed model, so a drift in either sibling declaration is refused
 * before any theorem is attempted.
 *
 * SOURCE IDENTITY. The member models are the REGENERATED models of this run
 * (`models[memberId]`), never a committed `.dfy` artifact.
 */
export interface CompositionSpec {
	/** Stable identity used in receipts. */
	readonly id: string;
	/** Member overlays (by id) whose regenerated models are composed. */
	readonly members: readonly string[];
	/** The single shared Dafny declaration that must be byte-identical in both members. */
	readonly sharedDeclarationPattern: string;
	/** Repository-relative committed lemma file appended to the composed model. */
	readonly lemmasFile: string;
	/**
	 * theorem ID -> the named lemmas that discharge it. EVERY lemma is verified
	 * ON ITS OWN with `--filter-symbol=<lemma>.`, so no lemma can ride on an
	 * unrelated helper and every expected theorem must have a verified lemma.
	 */
	readonly theorems: ReadonlyArray<{
		readonly theorem: string;
		readonly lemma: string;
	}>;
	/**
	 * The target declarations the composed model must carry: the two VERIFIED
	 * authorities and the composed decision. A composition over a copied or
	 * independently implemented authority is refused because the declarations
	 * are the two mechanically generated ones.
	 */
	readonly requiredDeclarations: readonly string[];
}

export const COMPOSITION: CompositionSpec = {
	id: "vtk07.composition",
	members: ["vtk04.editor-auto-approval", "vtk07.multi-target-authorization"],
	sharedDeclarationPattern: "^datatype EditTargetClassification = .*$",
	lemmasFile:
		"tools/formal-verification/verification/vtk07.composition-lemmas.dfy",
	theorems: [
		{ theorem: "T05", lemma: "T05_join_associative" },
		{ theorem: "T05", lemma: "T05_join_commutative" },
		{ theorem: "T05", lemma: "T05_join_idempotent" },
		{ theorem: "T06", lemma: "T06_concat_nonempty" },
		{ theorem: "T06", lemma: "T06_concat_empty_left" },
		{ theorem: "T06", lemma: "T06_concat_empty_right" },
		{ theorem: "T07", lemma: "T07_multiset_equal" },
		{ theorem: "T08", lemma: "T08_insert_existing" },
		{ theorem: "T08", lemma: "T08_repeat_sequence" },
		{ theorem: "T09", lemma: "T09_append_nonempty" },
		{ theorem: "T09", lemma: "T09_replace_greater" },
		{ theorem: "T11", lemma: "T11_empty_or_unavailable_asks" },
		{ theorem: "T12", lemma: "T12_composed_decision_exact" },
	],
	requiredDeclarations: [
		"aggregateClassifications",
		"evaluateEditAutoApproval",
		"ComposedDecision",
	],
};

/**
 * ACT-CLINEMM-VTK-07-C1 — the composition NEGATIVE controls. Each is submitted to
 * the SAME composition validators the ordinary run uses and must be rejected at
 * the named boundary, so missing or drifted composition evidence can never pass
 * because the standalone aggregation and VTK-04 proofs still verify.
 */
export const COMPOSITION_CHALLENGES: ReadonlyArray<IntegrityChallengeSpec> = [
	{ id: "MISSING_COMPOSITION_EVIDENCE", boundary: "COMPOSITION" },
	{ id: "SHARED_DECLARATION_DRIFT", boundary: "COMPOSITION" },
	{ id: "COMPOSITION_LEMMA_OMITTED", boundary: "COMPOSITION" },
	{ id: "COMPOSITION_THEOREM_WEAKENED", boundary: "COMPOSITION" },
	{ id: "COMPOSED_DECISION_WIRING_MUTATED", boundary: "COMPOSITION" },
	// ACT-CLINEMM-VTK-07-C3 — M09 extension: mandatory EXECUTABLE composition
	// evidence (Q04/Q05 campaign receipt AND Q06/Q07 witness suites) can never be
	// silently absent from the canonical unscoped qualification.
	{ id: "MISSING_EXECUTABLE_EVIDENCE", boundary: "COMPOSITION" },
];

export const OVERLAYS: ReadonlyArray<OverlaySpec> = [
	{
		id: "vtk02.renewal-budget",
		path: "tools/formal-verification/verification/vtk02.renewal-budget.annotated-source.ts",
		harness: "tools/formal-verification/verification/harness_sweep.dfy",
		harnessInclude: "kernel.dfy",
		differential: "tools/formal-verification/verification/differential.ts",
		differentialMode: null,
		frozenContract:
			"tools/formal-verification/verification/contracts/vtk02.contracts.frozen.txt",
		productionSource: PRODUCTION_SOURCE,
		populations: [
			{
				section: null,
				cases: 504,
				expectedKeys: budgetCaseKeys,
				inputFields: 4,
			},
		],
		expectedDeclarations: ["ProgressSensitiveRenewalPolicy"],
	},
	{
		id: "vtk03.renewal-decision-core",
		path: "tools/formal-verification/verification/vtk03.renewal-decision-core.annotated-source.ts",
		harness: "tools/formal-verification/verification/harness_vtk03.dfy",
		harnessInclude: "kernel.dfy",
		differential:
			"tools/formal-verification/verification/vtk03.differential.ts",
		differentialMode: null,
		frozenContract:
			"tools/formal-verification/verification/contracts/vtk03.contracts.frozen.txt",
		productionSource: PRODUCTION_SOURCE,
		populations: [
			{
				section: "#CLASSIFY",
				cases: 32,
				expectedKeys: classifierCaseKeys,
				inputFields: null,
			},
			{
				section: "#DECISION",
				cases: 40,
				expectedKeys: decisionCaseKeys,
				inputFields: null,
			},
			{
				section: "#COMPOSE",
				cases: 256,
				expectedKeys: compositionCaseKeys,
				inputFields: null,
			},
		],
		expectedDeclarations: [
			"TWLProgressClassification",
			"TWLRenewalDecision",
			"RenewalProgressFacts",
			"RenewalDecisionFacts",
		],
	},
	{
		/**
		 * ACT-CLINEMM-VTK-04 — the HOST EXECUTION-POLICY kernel.
		 *
		 * An INDEPENDENT, consequential production decision family: whether a
		 * write-shaped tool call (editor / apply_patch) EXECUTES WITHOUT explicit
		 * operator approval ("allow") or is DEFERRED to an explicit approval
		 * request ("ask"). Its production consumer is the real approval path
		 * (`evaluateEditAutoApprovalForRequest` -> `SdkInteractionCoordinator`).
		 */
		id: "vtk04.editor-auto-approval",
		path: "tools/formal-verification/verification/vtk04.editor-auto-approval.annotated-source.ts",
		harness:
			"tools/formal-verification/verification/harness_editor_approval.dfy",
		harnessInclude: "kernel.dfy",
		differential:
			"tools/formal-verification/verification/vtk04.differential.ts",
		differentialMode: null,
		frozenContract:
			"tools/formal-verification/verification/contracts/vtk04.contracts.frozen.txt",
		productionSource: EDITOR_AUTO_APPROVAL_SOURCE,
		// 2 (editFiles) x 2 (editFilesExternally) x 3 (classification) = 12.
		// `inputFields: null` because the stream is `inputs|outputs`: the case KEY is
		// the part before the bar, NEVER the first N comma-separated fields — the
		// output half contains no comma here, so a comma-based key would fuse the
		// key with the output (the VTK-04 RED this registration produced).
		populations: [
			{
				section: null,
				cases: 12,
				expectedKeys: editorAutoApprovalCaseKeys,
				inputFields: null,
			},
		],
		expectedDeclarations: [
			"EditTargetClassification",
			"EditApprovalContext",
			"EditApprovalDecision",
		],
	},
	{
		/**
		 * ACT-CLINEMM-VTK-07 — the MULTI-TARGET AGGREGATION authority.
		 *
		 * `aggregateClassifications` reduces the per-target classification facts
		 * of an editor / apply_patch request to the single aggregate consumed by
		 * `evaluateEditAutoApproval`. The verified model is a Dafny
		 * `seq<EditTargetClassification>` reduction, so the contract holds for
		 * ARBITRARY finite sequences (no length bound).
		 *
		 * `declarationSources` names the SIBLING production module that declares
		 * the referenced `EditTargetClassification` union; editor-path-authority.ts
		 * only re-exports it. The closure binder binds the type structurally
		 * against that production declaration.
		 */
		id: "vtk07.multi-target-authorization",
		path: "tools/formal-verification/verification/vtk07.multi-target-authorization.annotated-source.ts",
		harness: "tools/formal-verification/verification/harness_vtk07.dfy",
		harnessInclude: "kernel.dfy",
		differential:
			"tools/formal-verification/verification/vtk07.differential.ts",
		differentialMode: null,
		frozenContract:
			"tools/formal-verification/verification/contracts/vtk07.contracts.frozen.txt",
		productionSource: "apps/vscode/src/sdk/editor-path-authority.ts",
		declarationSources: ["apps/vscode/src/sdk/editor-auto-approval-policy.ts"],
		populations: [
			{
				section: "#PAIRS_TRIPLES",
				cases: 36,
				expectedKeys: vtk07PairsTriplesCaseKeys,
				inputFields: null,
			},
			{
				section: "#EXHAUSTIVE",
				cases: 9841,
				expectedKeys: vtk07ExhaustiveCaseKeys,
				inputFields: null,
			},
			{
				section: "#LONG",
				cases: 54,
				expectedKeys: vtk07LongCaseKeys,
				inputFields: null,
			},
		],
		expectedDeclarations: ["EditTargetClassification"],
	},
	{
		/**
		 * ACT-CLINEMM-VTK-06-C2 — the LOCAL RECEIPT CONSUMPTION decision core.
		 *
		 * The pure consequential decision(s) EXTRACTED from
		 * `consumeLocalWorkingCopyQualification`: the pre-observation receipt
		 * gate and the post-observation subject gate. The live source
		 * observation and the host capability lookups remain in the production
		 * adapter (`consumeLocalWorkingCopyQualification`), which delegates the
		 * decision to these kernels.
		 */
		id: "vtk06.local-receipt-consumption",
		path: "tools/formal-verification/verification/vtk06.local-receipt-consumption.annotated-source.ts",
		harness: "tools/formal-verification/verification/harness_vtk06.dfy",
		harnessInclude: "kernel.dfy",
		differential:
			"tools/formal-verification/verification/vtk06.differential.ts",
		differentialMode: null,
		frozenContract:
			"tools/formal-verification/verification/contracts/vtk06.contracts.frozen.txt",
		productionSource:
			"apps/vscode/src/sdk/task-work-ledger/local-working-copy-qualification.ts",
		populations: [
			{
				section: "#RECEIPT_GATE",
				cases: 16384,
				expectedKeys: vtk06ReceiptGateCaseKeys,
				inputFields: null,
			},
			{
				section: "#OBSERVED_SUBJECT",
				cases: 64,
				expectedKeys: vtk06ObservedSubjectCaseKeys,
				inputFields: null,
			},
		],
		expectedDeclarations: [
			"TWLLocalReceiptGateFacts",
			"TWLLocalReceiptGateDecision",
			"TWLLocalObservedSubjectFacts",
			"TWLLocalObservedSubjectDecision",
		],
	},
];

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
	{
		// ACT-CLINEMM-VTK-04 — the host execution-policy kernel.
		kernelId: "editor-auto-approval",
		symbol: "evaluateEditAutoApproval",
		proofLemma: "evaluateEditAutoApproval_ensures",
		overlay: "vtk04.editor-auto-approval",
		expectedEnsures: 4,
		scope: "EDITOR_AUTO_APPROVAL_PROOF_RECEIPT",
	},
	// ACT-CLINEMM-VTK-07 — the MULTI-TARGET AGGREGATION authority.
	{
		kernelId: "multi-target-aggregation",
		symbol: "aggregateClassifications",
		proofLemma: "aggregateClassifications_ensures",
		overlay: "vtk07.multi-target-authorization",
		expectedEnsures: 3,
		scope: "MULTI_TARGET_AGGREGATION_PROOF_RECEIPT",
	},
	{
		// ACT-CLINEMM-VTK-06-C2 — the PRE-OBSERVATION local receipt gate.
		kernelId: "local-receipt-gate",
		symbol: "classifyLocalReceiptGate",
		proofLemma: "classifyLocalReceiptGate_ensures",
		overlay: "vtk06.local-receipt-consumption",
		expectedEnsures: 12,
		scope: "LOCAL_RECEIPT_GATE_PROOF_RECEIPT",
	},
	{
		// ACT-CLINEMM-VTK-06-C2 — the POST-OBSERVATION subject gate.
		kernelId: "local-observed-subject",
		symbol: "classifyObservedLocalSubject",
		proofLemma: "classifyObservedLocalSubject_ensures",
		overlay: "vtk06.local-receipt-consumption",
		expectedEnsures: 6,
		scope: "LOCAL_OBSERVED_SUBJECT_PROOF_RECEIPT",
	},
];

/**
 * VTK-03 W7 — the MANDATORY semantic mutation campaign.
 *
 * A missing fixture is a FAILURE of the campaign, never a skip. `expectation`
 * is what the formal verifier must do: `REJECT` means the frozen contract must
 * fail at a relevant obligation; `ACCEPT` is the negative control that exists
 * only to show the contract is not rejecting every mutant.
 */
export interface SemanticMutationSpec {
	readonly id: string;
	/** Repository-relative fixture path. */
	readonly file: string;
	readonly protectedProperty: string;
	readonly expectation: "REJECT" | "ACCEPT";
	/**
	 * ACT-CLINEMM-VTK-03-C1: the generated proof declaration whose frozen
	 * obligation the mutant must actually FAIL. A rejection at any OTHER
	 * declaration is an unrelated proof failure and does not qualify.
	 */
	readonly expectedDeclaration: string;
	/** The overlay whose frozen contract the mutant is verified against. */
	readonly overlay: string;
	/**
	 * Which contract the fixture is verified against. `frozen` (the default) is
	 * the overlay's committed frozen reference, so a mutant can never weaken its
	 * own contract. `own` is reserved for a CONTROL that deliberately carries the
	 * OLDER, weaker contract: its expected acceptance is evidence about CONTRACT
	 * STRENGTH, never about the production code.
	 */
	readonly contractBinding?: "frozen" | "own";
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
	// ------------------------------------------------------------------------
	// ACT-CLINEMM-VTK-04 — the INDEPENDENT host execution-policy campaign.
	// Each mutant is mechanically translated from a fixture that carries the
	// EXACT frozen contract of `vtk04.editor-auto-approval`; only its executable
	// behaviour is altered, so the property it violates is the FROZEN one.
	// ------------------------------------------------------------------------
	{
		id: "E01-UNAVAILABLE-NOT-FAIL-CLOSED",
		file: "tools/formal-verification/verification/mutants/e01.unavailable_not_fail_closed.ts",
		protectedProperty:
			"HP04 unavailable evidence must not authorize (fail closed)",
		expectation: "REJECT",
		expectedDeclaration: "evaluateEditAutoApproval_ensures",
		overlay: "vtk04.editor-auto-approval",
	},
	{
		id: "E02-EDIT-TOGGLE-IGNORED",
		file: "tools/formal-verification/verification/mutants/e02.edit_toggle_ignored.ts",
		protectedProperty: "HP01 disabled-policy precedence (editFiles toggle)",
		expectation: "REJECT",
		expectedDeclaration: "evaluateEditAutoApproval_ensures",
		overlay: "vtk04.editor-auto-approval",
	},
	{
		id: "E03-EXTERNAL-AUTHORITY-INVERTED",
		file: "tools/formal-verification/verification/mutants/e03.external_authority_inverted.ts",
		protectedProperty: "HP05 approval authority must not exceed its scope",
		expectation: "REJECT",
		expectedDeclaration: "evaluateEditAutoApproval_ensures",
		overlay: "vtk04.editor-auto-approval",
	},
	{
		id: "E04-WRONG-DENIAL-REASON",
		file: "tools/formal-verification/verification/mutants/e04.wrong_denial_reason.ts",
		protectedProperty: "HP08 exact reason payload conservation",
		expectation: "REJECT",
		expectedDeclaration: "evaluateEditAutoApproval_ensures",
		overlay: "vtk04.editor-auto-approval",
	},
	// ------------------------------------------------------------------------
	// ACT-CLINEMM-VTK-06-C2 — the LOCAL RECEIPT CONSUMPTION mutation campaign.
	// Each fixture carries the EXACT frozen contract of the affected symbol and
	// alters ONE semantic condition; a REJECT must land as a postcondition
	// failure inside that symbol's `_ensures` lemma.
	// ------------------------------------------------------------------------
	{
		id: "M01-IGNORE-SUBJECT-MISMATCH",
		file: "tools/formal-verification/verification/mutants/vtk06_m01.ignore_subject_mismatch.ts",
		protectedProperty:
			"P02 mismatched current subjectDigest must not authorize (stale_source)",
		expectation: "REJECT",
		expectedDeclaration: "classifyObservedLocalSubject_ensures",
		overlay: "vtk06.local-receipt-consumption",
	},
	{
		id: "M02-IGNORE-DEFINITION-MISMATCH",
		file: "tools/formal-verification/verification/mutants/vtk06_m02.ignore_definition_mismatch.ts",
		protectedProperty:
			"P03 mismatched authorized definition identity must not authorize",
		expectation: "REJECT",
		expectedDeclaration: "classifyLocalReceiptGate_ensures",
		overlay: "vtk06.local-receipt-consumption",
	},
	{
		id: "M03-FAIL-OPEN-CAPABILITY",
		file: "tools/formal-verification/verification/mutants/vtk06_m03.fail_open_capability.ts",
		protectedProperty:
			"P03 missing required receipt capability must be denied (fail closed)",
		expectation: "REJECT",
		expectedDeclaration: "classifyLocalReceiptGate_ensures",
		overlay: "vtk06.local-receipt-consumption",
	},
	{
		id: "M04-REJECT-ALL",
		file: "tools/formal-verification/verification/mutants/vtk06_m04.reject_all.ts",
		protectedProperty:
			"P04 qualifying observable evidence must be accepted (non-vacuity)",
		expectation: "REJECT",
		expectedDeclaration: "classifyLocalReceiptGate_ensures",
		overlay: "vtk06.local-receipt-consumption",
	},
	{
		id: "M05-FIRST-FAILURE-PRECEDENCE",
		file: "tools/formal-verification/verification/mutants/vtk06_m05.wrong_precedence.ts",
		protectedProperty:
			"P01 first-failure precedence (capability before identity)",
		expectation: "REJECT",
		expectedDeclaration: "classifyLocalReceiptGate_ensures",
		overlay: "vtk06.local-receipt-consumption",
	},
	// ------------------------------------------------------------------------
	// ACT-CLINEMM-VTK-07 — the MULTI-TARGET AGGREGATION mutation campaign.
	// Each fixture carries the EXACT frozen contract of
	// `aggregateClassifications` and alters ONE semantic condition; a REJECT
	// must land as a postcondition failure inside its `_ensures` lemma.
	// ------------------------------------------------------------------------
	{
		id: "VTK07-M01-UNAVAILABLE-DOWNGRADED",
		file: "tools/formal-verification/verification/mutants/vtk07_m01.unavailable_downgraded.ts",
		protectedProperty: "T02 unavailable dominance (fail closed)",
		expectation: "REJECT",
		expectedDeclaration: "aggregateClassifications_ensures",
		overlay: "vtk07.multi-target-authorization",
	},
	{
		id: "VTK07-M02-OUTSIDE-DOMINATED-BY-INSIDE",
		file: "tools/formal-verification/verification/mutants/vtk07_m02.outside_dominated_by_inside.ts",
		protectedProperty: "T03 outside dominance over inside",
		expectation: "REJECT",
		expectedDeclaration: "aggregateClassifications_ensures",
		overlay: "vtk07.multi-target-authorization",
	},
	{
		id: "VTK07-M03-EARLY-OUTSIDE-HIDES-UNAVAILABLE",
		file: "tools/formal-verification/verification/mutants/vtk07_m03.early_outside_hides_unavailable.ts",
		protectedProperty:
			"T02/T07 order-independent dominance (no early exit hides unavailable)",
		expectation: "REJECT",
		expectedDeclaration: "aggregateClassifications_ensures",
		overlay: "vtk07.multi-target-authorization",
	},
	{
		id: "VTK07-M04-UNSAFE-EMPTY-FALLBACK",
		file: "tools/formal-verification/verification/mutants/vtk07_m04.unsafe_empty_fallback.ts",
		protectedProperty: "T10 empty population fails closed",
		expectation: "REJECT",
		expectedDeclaration: "aggregateClassifications_ensures",
		overlay: "vtk07.multi-target-authorization",
	},
	{
		id: "VTK07-M05-ALWAYS-UNAVAILABLE",
		file: "tools/formal-verification/verification/mutants/vtk07_m05.always_unavailable.ts",
		protectedProperty: "T04/T12 legitimate allowance (non-vacuity)",
		expectation: "REJECT",
		expectedDeclaration: "aggregateClassifications_ensures",
		overlay: "vtk07.multi-target-authorization",
	},
];

/**
 * VTK-03 W1.5 — the INTEGRITY challenge families. Each is submitted to the SAME
 * validation function the ordinary qualification run uses, and each must be
 * rejected at the named boundary with a non-zero status. Constructing a mutation
 * is never evidence of rejection.
 */
export interface IntegrityChallengeSpec {
	readonly id: string;
	readonly boundary: string;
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
];

/**
 * ACT-CLINEMM-VTK-03-C2 (W1.1) — THE INTENDED OUT-OF-DOMAIN FIXTURES.
 *
 * These are the EXACT fixture identities the executed numeric-domain guard must
 * reject. The acceptance predicate requires EVERY identity below to appear in
 * the driver's `REJECTED (...)` stream, so "the driver rejected something" and
 * "the driver rejected the intended fixture" are no longer the same claim.
 */
export const DOMAIN_EXPECTED_REJECTIONS: readonly string[] = [
	"1,1,1.5",
	"1,1,9007199254740991",
	"1,0,Infinity",
	"NaN,1,0",
	"1,1,-Infinity",
	"1.9,1,0",
	"9007199254740991,2,1",
];

/**
 * ACT-CLINEMM-VTK-03-C2 (W1.3) — the MANDATORY normalization campaign population.
 * The acceptance predicate requires the executed identity set to EQUAL this set,
 * so a campaign that silently executes fewer mutants cannot settle.
 */
export const NORMALIZATION_MUTATIONS: ReadonlyArray<{ readonly id: string }> = [
	{ id: "N01-COMMITTED-RENEWALS-ALWAYS-ZERO" },
	{ id: "N02-EXHAUSTION-COMPARISON-REVERSED" },
	{ id: "N03-GRACE-BOUNDARY-INCLUSIVE" },
];

/**
 * ACT-CLINEMM-VTK-03-C2 (W1.5.2) — the HISTORICAL v1 frozen contract.
 *
 * The over-allocation control (`overallocation.v1.ts`) exists ONLY to demonstrate
 * that the v1 INEQUALITY contract admits a million-renewal over-allocation. Its
 * expected acceptance is therefore evidence about CONTRACT STRENGTH, and it is
 * valid only while the control carries EXACTLY this historical v1 block. Bound
 * here as data so the control cannot silently drift to a different contract.
 */
export const HISTORICAL_V1_CONTRACT: ReadonlyMap<string, readonly string[]> =
	new Map([
		[
			"renewalBudget",
			[
				"//@ verify",
				"//@ ensures \\result >= 0",
				"//@ ensures \\result >= Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress))",
				"//@ ensures \\result >= Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress)) + Math.max(0, Math.floor(policy.strategyRecoveryAttempts))",
				"//@ ensures receiptCredits <= 0 ==> \\result === Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress)) + Math.max(0, Math.floor(policy.strategyRecoveryAttempts))",
				"//@ ensures receiptCredits >= 1 ==> \\result >= Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress)) + 2 * Math.max(0, Math.floor(policy.strategyRecoveryAttempts))",
			],
		],
	]);

/**
 * ACT-CLINEMM-VTK-07-C2-EXECUTABLE-COMPOSITION-QUALIFICATION-01 — FROZEN
 * THEOREM CONTRACTS of the composition lemmas (signature + requires/ensures
 * clauses, whitespace-normalized) and the ComposedDecision definition.
 *
 * The C1 manifest checked lemma NAMES and verification counts only: a same-name
 * lemma with a WEAKENED contract would still verify. This frozen binding is the
 * bounded, target-specific strength check; the same-name weakened-contract
 * negative control is COMPOSITION_THEOREM_WEAKENED.
 */
export const COMPOSITION_THEOREM_CONTRACTS = [
	{
		theorem: "T05",
		lemma: "T05_join_associative",
		clauses: [
			"lemma T05_join_associative(a: EditTargetClassification, b: EditTargetClassification, c: EditTargetClassification)",
			"ensures Join(Join(a, b), c) == Join(a, Join(b, c))",
		],
	},
	{
		theorem: "T05",
		lemma: "T05_join_commutative",
		clauses: [
			"lemma T05_join_commutative(a: EditTargetClassification, b: EditTargetClassification)",
			"ensures Join(a, b) == Join(b, a)",
		],
	},
	{
		theorem: "T05",
		lemma: "T05_join_idempotent",
		clauses: [
			"lemma T05_join_idempotent(a: EditTargetClassification)",
			"ensures Join(a, a) == a",
		],
	},
	{
		theorem: "T06",
		lemma: "T06_concat_nonempty",
		clauses: [
			"lemma T06_concat_nonempty(a: seq<EditTargetClassification>, b: seq<EditTargetClassification>)",
			"requires |a| > 0 && |b| > 0",
			"ensures aggregateClassifications(a + b) == Join(aggregateClassifications(a), aggregateClassifications(b))",
		],
	},
	{
		theorem: "T06",
		lemma: "T06_concat_empty_left",
		clauses: [
			"lemma T06_concat_empty_left(b: seq<EditTargetClassification>)",
			"requires |b| > 0",
			"ensures aggregateClassifications([] + b) == aggregateClassifications(b)",
			"ensures Join(aggregateClassifications([]), aggregateClassifications(b)) == EditTargetClassification.unavailable",
		],
	},
	{
		theorem: "T06",
		lemma: "T06_concat_empty_right",
		clauses: [
			"lemma T06_concat_empty_right(a: seq<EditTargetClassification>)",
			"requires |a| > 0",
			"ensures aggregateClassifications(a + []) == aggregateClassifications(a)",
			"ensures Join(aggregateClassifications(a), aggregateClassifications([])) == EditTargetClassification.unavailable",
		],
	},
	{
		theorem: "T07",
		lemma: "T07_multiset_equal",
		clauses: [
			"lemma T07_multiset_equal(s: seq<EditTargetClassification>, t: seq<EditTargetClassification>)",
			"requires multiset(s) == multiset(t)",
			"ensures aggregateClassifications(s) == aggregateClassifications(t)",
		],
	},
	{
		theorem: "T08",
		lemma: "T08_insert_existing",
		clauses: [
			"lemma T08_insert_existing(s: seq<EditTargetClassification>, c: EditTargetClassification, i: int)",
			"requires 0 <= i <= |s|",
			"requires c in s",
			"ensures aggregateClassifications(s[..i] + [c] + s[i..]) == aggregateClassifications(s)",
		],
	},
	{
		theorem: "T08",
		lemma: "T08_repeat_sequence",
		clauses: [
			"lemma T08_repeat_sequence(s: seq<EditTargetClassification>)",
			"ensures aggregateClassifications(s + s) == aggregateClassifications(s)",
		],
	},
	{
		theorem: "T09",
		lemma: "T09_append_nonempty",
		clauses: [
			"lemma T09_append_nonempty(s: seq<EditTargetClassification>, c: EditTargetClassification)",
			"requires |s| > 0",
			"ensures Rank(aggregateClassifications(s + [c])) >= Rank(aggregateClassifications(s))",
		],
	},
	{
		theorem: "T09",
		lemma: "T09_replace_greater",
		clauses: [
			"lemma T09_replace_greater(s: seq<EditTargetClassification>, i: int, c: EditTargetClassification)",
			"requires 0 <= i < |s|",
			"requires Rank(c) > Rank(s[i])",
			"ensures Rank(aggregateClassifications(s[i := c])) >= Rank(aggregateClassifications(s))",
		],
	},
	{
		theorem: "T11",
		lemma: "T11_empty_or_unavailable_asks",
		clauses: [
			"lemma T11_empty_or_unavailable_asks(editFiles: bool, editFilesExternally: bool, cs: seq<EditTargetClassification>)",
			"requires |cs| == 0 || EditTargetClassification.unavailable in cs",
			"ensures ComposedDecision(editFiles, editFilesExternally, cs).ask?",
			'ensures ComposedDecision(editFiles, editFilesExternally, cs).reason == "editor: target classification unavailable (fail closed)"',
			"ensures !ComposedDecision(editFiles, editFilesExternally, cs).allow?",
		],
	},
	{
		theorem: "T12",
		lemma: "T12_composed_decision_exact",
		clauses: [
			"lemma T12_composed_decision_exact(editFiles: bool, editFilesExternally: bool, cs: seq<EditTargetClassification>)",
			"ensures",
			"(ComposedDecision(editFiles, editFilesExternally, cs).allow?) <==>",
			"(|cs| > 0 && !(EditTargetClassification.unavailable in cs) && editFiles &&",
			"(!(EditTargetClassification.outside in cs) || editFilesExternally))",
			"ensures",
			"(ComposedDecision(editFiles, editFilesExternally, cs).ask? &&",
			'ComposedDecision(editFiles, editFilesExternally, cs).reason == "editor: target classification unavailable (fail closed)")',
			"<==> (|cs| == 0 || EditTargetClassification.unavailable in cs)",
			"ensures",
			"(ComposedDecision(editFiles, editFilesExternally, cs).ask? &&",
			'ComposedDecision(editFiles, editFilesExternally, cs).reason == "editor: editFiles toggle is off")',
			"<==> (!(|cs| == 0 || EditTargetClassification.unavailable in cs) && !editFiles)",
			"ensures",
			"(ComposedDecision(editFiles, editFilesExternally, cs).ask? &&",
			'ComposedDecision(editFiles, editFilesExternally, cs).reason == "editor: target is outside the workspace and editFilesExternally is off")',
			"<==> (|cs| > 0 && !(EditTargetClassification.unavailable in cs) &&",
			"(EditTargetClassification.outside in cs) && editFiles && !editFilesExternally)",
		],
	},
] as const;
export const COMPOSITION_COMPOSED_DECISION =
	"function ComposedDecision(editFiles: bool, editFilesExternally: bool, cs: seq<EditTargetClassification>): EditApprovalDecision\n{\n  evaluateEditAutoApproval(EditApprovalContext(editFiles, editFilesExternally, aggregateClassifications(cs)))\n}";

/**
 * ACT-CLINEMM-VTK-07-C3-CANONICAL-EVIDENCE-INTEGRATION-01 — FROZEN Q06/Q07
 * EXECUTABLE EVIDENCE ROSTER.
 *
 * The C2 executable witness suites (Q06 production-seam P01–P12 and Q07
 * reachable boundary fixtures) were executed OUTSIDE the canonical gate: no
 * unscoped PASS required them, so their omission was invisible to the
 * qualification verdict. This frozen roster binds EACH required test identity
 * (suite path + exact Vitest `fullName`) so the gate can require their EXECUTION
 * and refuse a missing, truncated, duplicated, skipped, wrong-suite or stale
 * result. A roster change is a genuine source-based correction, never a silent
 * tolerance.
 */
export interface ExecutableEvidenceSuiteSpec {
	/** Family identity used in receipts and challenges. */
	readonly id: "Q06" | "Q07";
	/** Repository-relative Vitest suite path (the evidence source). */
	readonly suite: string;
	/** EXACT Vitest `fullName` identities that must execute and pass. */
	readonly expected: readonly string[];
}

const Q06_WITNESS_PREFIX =
	"ACT-CLINEMM-VTK-07-C2 Q06 — P01..P12 production-seam witnesses ";
const Q07_WITNESS_PREFIX =
	"ACT-CLINEMM-VTK-07-C2 Q07 — reachable malformed/missing/unknown/sparse/exception/empty boundaries ";

export const EXECUTABLE_EVIDENCE: ReadonlyArray<ExecutableEvidenceSuiteSpec> = [
	{
		id: "Q06",
		suite:
			"apps/vscode/src/sdk/__tests__/editor-effective-destination-approval.vtk07-c2-production-seam.qual.test.ts",
		expected: [
			`${Q06_WITNESS_PREFIX}P01: one inside target, legitimate auto-approval (editor, editFiles=true)`,
			`${Q06_WITNESS_PREFIX}P02: multiple inside targets, legitimate allowance conserved (apply_patch)`,
			`${Q06_WITNESS_PREFIX}P03: inside + outside, BOTH orders, exact policy disposition`,
			`${Q06_WITNESS_PREFIX}P04: inside + unavailable, BOTH orders, no auto-approval (even with external=true)`,
			`${Q06_WITNESS_PREFIX}P05: inside/outside/unavailable with unavailable FIRST/MIDDLE/LAST`,
			`${Q06_WITNESS_PREFIX}P06: ALL unavailable`,
			`${Q06_WITNESS_PREFIX}P07: empty population or actual admission rejection (fail closed)`,
			`${Q06_WITNESS_PREFIX}P08: duplicated/reordered targets, exact applicable outcome conserved`,
			`${Q06_WITNESS_PREFIX}P09: all-inside with editFiles disabled, NO bypass`,
			`${Q06_WITNESS_PREFIX}P10: actual classification failure/unavailable producer boundary`,
			`${Q06_WITNESS_PREFIX}P11: legitimate outside allowance with external permission, without unavailable override`,
			`${Q06_WITNESS_PREFIX}P12: enumeration/normalization exclusion boundary needed for the admitted domain`,
		],
	},
	{
		id: "Q07",
		suite:
			"apps/vscode/src/sdk/__tests__/editor-effective-destination-approval.vtk07-c2-q07-boundaries.qual.test.ts",
		expected: [
			`${Q07_WITNESS_PREFIX}EMPTY population: editor with no/blank/invalid \`path\` fails closed`,
			`${Q07_WITNESS_PREFIX}MALFORMED request shape: non-object / primitive inputs are rejected (empty population)`,
			`${Q07_WITNESS_PREFIX}EMPTY / MALFORMED apply_patch text: no admitted targets => fail closed`,
			`${Q07_WITNESS_PREFIX}UNKNOWN tool name / legacy edit-tool names are excluded from the admitted surface`,
			`${Q07_WITNESS_PREFIX}EXCEPTION boundary: uncanonicalizable workspace root => classifier unavailable => fail closed`,
			`${Q07_WITNESS_PREFIX}UNAVAILABLE producer boundary: real dangling symlink => unavailable => fail closed`,
			`${Q07_WITNESS_PREFIX}SPARSE apply_patch: a single admitted target among malformed markers still classifies it`,
			`${Q07_WITNESS_PREFIX}object-shaped apply_patch input: the \`input\` string field is the admitted carrier`,
		],
	},
];

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-RID-C2 — VTK-RID TARGET REGISTRATION (recovery attribution).
//
// VTK-RID is not an `lsc`-translated TypeScript overlay: its verified artifact
// is a hand-written Dafny model (byte-conserved, 230 verified) whose executable
// correspondence to the REAL TypeScript production seams is established by
// three EXTERNAL gates, each of which owns its own generated receipt. The
// incumbent gate registers the target here so the selector can resolve it,
// binds the exact model / production-seam identities, and requires the
// executed receipts of the external gates (fail-closed when absent or stale).
// ---------------------------------------------------------------------------

export interface RidSeamSpec {
	readonly path: string;
	readonly symbols: readonly string[];
}

export interface RidExternalGateSpec {
	readonly gateId: string;
	readonly gate: string;
	/**
	 * ACT-CLINEMM-VTK-RID-C3 — RECEIPT BASENAME produced by the gate inside the
	 * INVOCATION-OWNED output directory. It is never resolved against a
	 * historical evidence tree: the canonical gate executes the gate fresh with
	 * an explicit destination and validates the receipt this invocation wrote.
	 */
	readonly receiptName: string;
	/** EXACT `KEY=VALUE` lines that must be present, parsed as exact key/value. */
	readonly markers: readonly string[];
	/** Exact keys that must NEVER appear in a PASS receipt. */
	readonly forbiddenKeys?: readonly string[];
}

export interface RidTargetSpec {
	readonly targetId: string;
	readonly model: string;
	readonly modelSha256: string;
	readonly expectedVerified: number;
	readonly forbidTokens: readonly string[];
	readonly productionSeams: readonly RidSeamSpec[];
	readonly externalGates: readonly RidExternalGateSpec[];
	readonly mutationIds: readonly string[];
	readonly mutationArmCount: number;
	readonly mutationRunner: string;
	readonly regressionSuites: readonly string[];
	/**
	 * ACT-CLINEMM-VTK-RID-C3 — IDENTITY BINDING. Every file whose identity the
	 * execution must bind (model, harness, runner, classifier, gate, registry,
	 * production dependencies). The regression suites are bound in addition.
	 */
	readonly bindingFiles: readonly string[];
	/** Expected `GROUP_<id>` roster in the correspondence receipt. */
	readonly correspondenceGroups: readonly string[];
	/** Expected real seam-suite lines in the correspondence receipt. */
	readonly correspondenceSeams: readonly string[];
}

export const VTK_RID_TARGET: RidTargetSpec = {
	targetId: "vtk-rid-recovery-attribution",
	model:
		"tools/formal-verification/verification/vtk_rid.recovery-attribution.dfy",
	modelSha256:
		"ef09bed8c72dddae7a4c36455b718bf4a335d084d4cb581bb076c5f888c769d6",
	expectedVerified: 230,
	forbidTokens: [
		"assume",
		"axiom",
		"{:verify false}",
		"{:axiom}",
		"decreases *",
		"extern",
	],
	productionSeams: [
		{
			path: "sdk/packages/core/src/runtime/config/agent-message-codec.ts",
			symbols: [
				"providerMessagesForModelRequest",
				"runtimeOwnedAttributionMetadata",
			],
		},
		{
			path: "sdk/packages/shared/src/llms/request-budget.ts",
			symbols: ["toProviderVisibleMessages"],
		},
	],
	externalGates: [
		{
			gateId: "formal-verify",
			gate: "tools/formal-verification/verification/vtk_rid.formal-verify.ts",
			receiptName: "formal-verify-receipt.txt",
			markers: [
				"VTK_RID_FORMAL_VERIFY=PASS",
				"ERRORS=0",
				"TIMEOUTS=0",
				"AUDIT_FINDINGS=0",
				"NO_BYPASS_STATIC_SCAN=CLEAN",
				"HARNESS_EXPECTED_EQUALITY=EXACT",
				"HARNESS_NEGATIVE_CONTROL=DETECTED",
			],
			forbiddenKeys: ["FAILURE"],
		},
		{
			gateId: "mutation-campaign",
			gate: "tools/formal-verification/verification/vtk_rid.mutants.ts",
			receiptName: "mutation-campaign-receipt.txt",
			markers: [
				"VTK_RID_MUTATION_CAMPAIGN=PASS",
				"MUTATION_ID_COUNT=8/8",
				"MUTATION_ARM_COUNT=9/9",
				"POSITIVE_BEFORE=CLEAN",
				"POSITIVE_AFTER=CLEAN",
				"F04_CLASSIFIER_RED=9-fail-captured",
				"F04_CLASSIFIER_GREEN=20-pass",
				"M02A_ARM=EXPECTED_SEMANTIC_REJECTION",
				"M02B_HISTORICAL_ARM=EXPECTED_SEMANTIC_REJECTION",
			],
			forbiddenKeys: ["FAILURE"],
		},
		{
			gateId: "correspondence",
			gate: "tools/formal-verification/verification/vtk_rid.correspondence.ts",
			receiptName: "correspondence-receipt.txt",
			markers: [
				"VTK_RID_CORRESPONDENCE=PASS",
				"F03_UNICODE_MATRIX=PASS",
				"COMPARATOR_NEGATIVE_CONTROL=DETECTED",
			],
			forbiddenKeys: ["FAILURE", "MISMATCH"],
		},
	],
	mutationIds: ["M01", "M02", "M03", "M04", "M05", "M06", "M07", "M08"],
	mutationArmCount: 9,
	mutationRunner: "tools/formal-verification/verification/vtk_rid.mutants.ts",
	regressionSuites: [
		"sdk/packages/core/src/runtime/orchestration/recovery-delivery-authority.rid02.test.ts",
		"sdk/packages/core/src/runtime/orchestration/recovery-delivery-authority.rid02.c1.test.ts",
		"sdk/packages/core/src/runtime/orchestration/recovery-delivery-authority.rid02.c1.host.test.ts",
		"sdk/packages/core/src/runtime/orchestration/recovery-delivery-authority.rid02.c1.matrix.test.ts",
		"sdk/packages/core/src/runtime/orchestration/recovery-delivery-authority.rid02.c1.runtime.test.ts",
		"sdk/packages/core/src/extensions/context/compaction.execution-stagnation-delivery01.test.ts",
		"sdk/packages/agents/src/agent-runtime.stagnation-recovery-attempt-identity.sra01c1.test.ts",
		"sdk/packages/agents/src/agent-runtime.stagnation-recovery-accounting.sra01c1.test.ts",
	],
	// ACT-CLINEMM-VTK-RID-C3 — IDENTITY BINDING: model harness + runners +
	// classifier + canonical gate + registry + the production dependencies the
	// correspondence gate actually exercises (codec/projection, MessageBuilder,
	// orchestrator installed hook, compaction/budget, observer/runtime).
	bindingFiles: [
		"tools/formal-verification/verification/vtk_rid.execution-harness.dfy",
		"tools/formal-verification/verification/vtk_rid.formal-verify.ts",
		"tools/formal-verification/verification/vtk_rid.mutants.ts",
		"tools/formal-verification/verification/vtk_rid.correspondence.ts",
		"tools/formal-verification/verification/vtk_rid.mutation-classifier.ts",
		"tools/formal-verification/verification/vtk_rid.evidence-out.ts",
		"tools/formal-verification/gate/vtk-qualify.ts",
		"tools/formal-verification/gate/kernels.ts",
		"sdk/packages/core/src/runtime/config/agent-message-codec.ts",
		"sdk/packages/shared/src/llms/request-budget.ts",
		"sdk/packages/core/src/session/services/message-builder.ts",
		"sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts",
		"sdk/packages/core/src/extensions/context/agentic-compaction.ts",
		"sdk/packages/core/src/extensions/context/compaction-shared.ts",
		"sdk/packages/agents/src/agent-runtime.ts",
	],
	correspondenceGroups: [
		"CP01",
		"CP02",
		"CP03",
		"CP04",
		"CP04-F03",
		"CP05",
		"CP06",
		"CP08",
		"CP10",
	],
	correspondenceSeams: [
		"CP06_CP09_CODEC_HOST_RUNTIME",
		"CP07_RETENTION_COMPACTION",
		"CP09_OBSERVER_ATTEMPT_IDENTITY",
	],
};

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VE-BRQ-04-B-C2 (W1) — BRQ CANONICAL TARGET REGISTRATION.
//
// The baseline-relative qualification (EPIC-CLINEMM-VE-BRQ) carries TWO
// EXECUTABLE, INDEPENDENT relations that must both be established:
//
//   1. the FROZEN Dafny semantic model
//      (brq02.baseline-relative-qualification.dfy — 127 verified / 0 errors,
//      81 executed model rows + negative control), and
//   2. the PRODUCTION pure-decision correspondence
//      (brq04a.correspondence.ts executing baseline-relative-decision.ts —
//      81/81 exact oracle rows + negative control).
//
// Both relations are owned by ACT-local verification scripts which emit their
// own FRESH, invocation-owned receipt with explicit identity markers. This
// registration lets the canonical selector resolve the target, binds the exact
// model / harness / production-decision / oracle identities, and requires the
// FRESH executed receipts of BOTH relations — fail-closed when absent, stale or
// identity-mismatched. Direct-run of the scripts is NOT canonical membership;
// this entry makes the canonical route (`qualify.sh --target <id>`) own them.
// ---------------------------------------------------------------------------
export interface BrqExternalGateSpec {
	readonly gateId: "formal-verify" | "correspondence";
	readonly gate: string;
	readonly receiptName: string;
	/** EXACT `KEY=VALUE` lines that must be present, parsed as exact key/value. */
	readonly markers: readonly string[];
	/** Exact keys that must NEVER appear in a PASS receipt. */
	readonly forbiddenKeys?: readonly string[];
}

export interface BrqTargetSpec {
	readonly targetId: string;
	readonly model: string;
	readonly modelSha256: string;
	readonly harness: string;
	readonly harnessSha256: string;
	readonly decisionModule: string;
	readonly decisionSha256: string;
	readonly oracle: string;
	readonly oracleSha256: string;
	readonly expectedVerified: number;
	readonly expectedModelRows: number;
	readonly expectedCorrespondenceRows: number;
	readonly externalGates: readonly BrqExternalGateSpec[];
	readonly bindingFiles: readonly string[];
}

// The frozen BRQ identities. Declared ONCE so the markers below and the target
// record cannot drift apart.
const BRQ_TARGET_MODEL_SHA =
	"7ae0539e52e68c453c89c118adbea8c32d5bc7cb0e75687a8e0a0b616a98a1c8";
const BRQ_TARGET_HARNESS_SHA =
	"f6b06482bf7b331bb5d90afe060776a21405a050e42f1df15c73415f6bed04a5";
const BRQ_TARGET_DECISION_SHA =
	"cc4496babf2824dafa4e1b2a2c53982b6b318a2f67a34cd8ba03f963d3a2367e";
const BRQ_TARGET_ORACLE_SHA =
	"d3ed6960fe0a7e69c991309487832dba78cfea97e0cb3ca00eb3396b6a721507";
const BRQ_TARGET_VERIFIED = 127;
const BRQ_TARGET_MODEL_ROWS = 81;
const BRQ_TARGET_CORRESPONDENCE_ROWS = 81;

export const VTK_BRQ_TARGET: BrqTargetSpec = {
	targetId: "brq-baseline-relative-qualification",
	model:
		"tools/formal-verification/verification/brq02.baseline-relative-qualification.dfy",
	modelSha256: BRQ_TARGET_MODEL_SHA,
	harness: "tools/formal-verification/verification/brq02.execution-harness.dfy",
	harnessSha256: BRQ_TARGET_HARNESS_SHA,
	decisionModule:
		"apps/vscode/src/sdk/task-work-ledger/baseline-relative-decision.ts",
	decisionSha256: BRQ_TARGET_DECISION_SHA,
	oracle: "tools/formal-verification/verification/brq02.formal-verify.ts",
	oracleSha256: BRQ_TARGET_ORACLE_SHA,
	expectedVerified: BRQ_TARGET_VERIFIED,
	expectedModelRows: BRQ_TARGET_MODEL_ROWS,
	expectedCorrespondenceRows: BRQ_TARGET_CORRESPONDENCE_ROWS,
	externalGates: [
		{
			gateId: "formal-verify",
			gate: "tools/formal-verification/verification/brq02.formal-verify.ts",
			receiptName: "brq02-formal-verify-receipt.txt",
			markers: [
				"BRQ02_FORMAL_VERIFY=PASS",
				`MODEL_SHA256=${BRQ_TARGET_MODEL_SHA}`,
				`HARNESS_SHA256=${BRQ_TARGET_HARNESS_SHA}`,
				`VERIFIED=${BRQ_TARGET_VERIFIED}`,
				"ERRORS=0",
				`EXECUTED_ROWS=${BRQ_TARGET_MODEL_ROWS}`,
				"HARNESS_EXPECTED_EQUALITY=EXACT",
				"HARNESS_NEGATIVE_CONTROL=DETECTED",
			],
			forbiddenKeys: ["FAILURE"],
		},
		{
			gateId: "correspondence",
			gate: "tools/formal-verification/verification/brq04a.correspondence.ts",
			receiptName: "brq04a-correspondence-receipt.txt",
			markers: [
				"BRQ04A_CORRESPONDENCE=PASS",
				`PRODUCTION_SHA256=${BRQ_TARGET_DECISION_SHA}`,
				`ORACLE_SHA256=${BRQ_TARGET_ORACLE_SHA}`,
				`ROWS_MATCHED=${BRQ_TARGET_CORRESPONDENCE_ROWS}`,
				"ROW_MISMATCHES=0",
				"NEGATIVE_CONTROL=DETECTED",
			],
			forbiddenKeys: ["FAILURE"],
		},
	],
	bindingFiles: [
		"tools/formal-verification/verification/brq02.baseline-relative-qualification.dfy",
		"tools/formal-verification/verification/brq02.execution-harness.dfy",
		"tools/formal-verification/verification/brq02.formal-verify.ts",
		"tools/formal-verification/verification/brq04a.correspondence.ts",
		"apps/vscode/src/sdk/task-work-ledger/baseline-relative-decision.ts",
		"tools/formal-verification/gate/vtk-qualify.ts",
		"tools/formal-verification/gate/kernels.ts",
	],
};

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-TOCA-01-C4 — VTK-TOCA TARGET REGISTRATION (terminal authority
// composition). VTK-TOCA is not an `lsc`-translated TypeScript overlay: its
// verified artifact is a hand-written Dafny model (byte-conserved, 130
// verified) whose executable correspondence to the REAL production terminal-
// authority seams is established by three EXTERNAL gates, each of which owns
// its own fresh, invocation-owned receipt. The incumbent gate registers the
// target here so the selector can resolve it, binds the exact model / harness /
// bridge identities, and requires the FRESH executed receipts of the external
// gates (fail-closed when absent, partial, stale or identity-mismatched).
// ---------------------------------------------------------------------------

export interface TocaExternalGateSpec {
	readonly gateId: "formal-verify" | "mutation-campaign" | "correspondence";
	readonly gate: string;
	readonly receiptName: string;
	/** EXACT `KEY=VALUE` lines that must be present, parsed as exact key/value. */
	readonly markers: readonly string[];
	/** Exact keys that must NEVER appear in a PASS receipt. */
	readonly forbiddenKeys?: readonly string[];
}

export interface TocaTargetSpec {
	readonly targetId: string;
	readonly model: string;
	readonly modelSha256: string;
	readonly harness: string;
	readonly harnessSha256: string;
	readonly expectedVerified: number;
	readonly expectedRows: number;
	readonly forbidTokens: readonly string[];
	readonly externalGates: readonly TocaExternalGateSpec[];
	readonly mutationIds: readonly string[];
	readonly mutationRunner: string;
	readonly bridge: string;
	readonly bridgeConfig: string;
	readonly bindingFiles: readonly string[];
	readonly scenarioIds: readonly string[];
	readonly stepCount: number;
	readonly controlsDetected: string;
	readonly gateControlsDetected: string;
	readonly expectedTestsPassed: number;
}

// The frozen VTK-TOCA identities. Declared ONCE so the markers below and the
// target record cannot drift apart.
const VTK_TOCA_TARGET_MODEL_SHA =
	"fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f";
const VTK_TOCA_TARGET_HARNESS_SHA =
	"0619be4c3f4249ea202f9f81164f0758e42366e8a8ca1fac9884402d710b12ad";
const VTK_TOCA_TARGET_VERIFIED = 130;
const VTK_TOCA_TARGET_ROWS = 35;
/** The EXACT ordered VTK-TOCA correspondence scenario roster. */
export const VTK_TOCA_BRIDGE_FILES: readonly string[] = [
	"apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c2.bridge.test.ts",
	"apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c01.generation-fence.bridge.test.ts",
	"apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c03.intervention-publication.bridge.test.ts",
	"apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c06.observation-pressure.bridge.test.ts",
	"apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c07.containment-reconciliation.bridge.test.ts",
	"apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c08.recovery-allowance.bridge.test.ts",
	"apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c09.commit-authorization.bridge.test.ts",
	"apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c09.elm-hold-reasons.bridge.test.ts",
	"apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c10.composed-trace.bridge.test.ts",
	"apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c11.canonical-ownership.bridge.test.ts",
	"apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c4.c12.no-autonomous-restoration.bridge.test.ts",
];
export const VTK_TOCA_SCENARIO_IDS: readonly string[] = [
	"SCN_RECEIPT_PATH",
	"SCN_SNAPSHOT_PATH",
	"SCN_RECEIPT_FOREIGN",
	"SCN_RECEIPT_WRONG_EVIDENCE",
	"SCN_RECEIPT_DUPLICATE",
	"SCN_UNRELATED_DEBT_CONSERVED",
	"SCN_RECEIPT_STALE_RECEIPT",
	"SCN_RECEIPT_EVIDENCE_MISMATCH",
	"SCN_C01_GENERATION_FENCE",
	"SCN_C03_INTERVENTION_PUBLICATION",
	"SCN_C03_NEW_EPISODE_ADMITS",
	"SCN_C06_PRESSURE_RESERVATIONS",
	"SCN_C07_CONTAINMENT_RECONCILIATION",
	"SCN_C08_RECOVERY_ALLOWANCE",
	"SCN_C09_ELM_HOLD_REASONS",
	"SCN_C09_NO_HOLD_POSITIVE",
	"SCN_C09_PROMPT_RETIREMENT",
	"SCN_C09_COMMIT_AUTHORIZATION",
	"SCN_C09_PUBLICATION_AUTHORITY",
	"SCN_C10_COMPOSED_TRACE",
	"SCN_C11_CANONICAL_OWNERSHIP",
	"SCN_C12_NO_AUTONOMOUS_RESTORATION",
];
const VTK_TOCA_STEP_COUNT = 162;
const VTK_TOCA_TEST_COUNT = 18;

export const VTK_TOCA_TARGET: TocaTargetSpec = {
	targetId: "vtk-toca-terminal-authority",
	model:
		"tools/formal-verification/verification/vtk_toca.terminal-authority.dfy",
	modelSha256: VTK_TOCA_TARGET_MODEL_SHA,
	harness:
		"tools/formal-verification/verification/vtk_toca.execution-harness.dfy",
	harnessSha256: VTK_TOCA_TARGET_HARNESS_SHA,
	expectedVerified: VTK_TOCA_TARGET_VERIFIED,
	expectedRows: VTK_TOCA_TARGET_ROWS,
	forbidTokens: [
		"assume",
		"axiom",
		"{:verify false}",
		"{:axiom}",
		"decreases *",
	],
	externalGates: [
		{
			gateId: "formal-verify",
			gate: "tools/formal-verification/verification/vtk_toca.formal-verify.ts",
			receiptName: "formal-verify-receipt.txt",
			markers: [
				"VTK_TOCA_FORMAL_VERIFY=PASS",
				"ERRORS=0",
				"TIMEOUTS=0",
				"AUDIT_FINDINGS=0",
				"NO_BYPASS_STATIC_SCAN=CLEAN",
				"HARNESS_EXPECTED_EQUALITY=EXACT",
				"SEMANTIC_PAIR_SENSITIVITY=ALL_DIFFER",
				"DAFNY_VERSION=4.11.0",
				`MODEL_SHA256=${VTK_TOCA_TARGET_MODEL_SHA}`,
				`HARNESS_SHA256=${VTK_TOCA_TARGET_HARNESS_SHA}`,
				`VERIFIED=${VTK_TOCA_TARGET_VERIFIED}`,
				`EXECUTED_ROWS=${VTK_TOCA_TARGET_ROWS}`,
				"GATE=tools/formal-verification/verification/vtk_toca.formal-verify.ts",
			],
			forbiddenKeys: ["FAILURE"],
		},
		{
			gateId: "mutation-campaign",
			gate: "tools/formal-verification/verification/vtk_toca.mutants.ts",
			receiptName: "mutants-receipt.txt",
			markers: [
				"VTK_TOCA_MUTANTS=PASS",
				"MODEL_MUTANTS_KILLED=10/10",
				"M11_PROJECTION_COMPARATOR=DETECTED",
				"M12_NON_VACUITY=DETECTED",
				"M13_STALE_MISMATCHED_RECEIPT=REJECTED",
				`MODEL_SHA256=${VTK_TOCA_TARGET_MODEL_SHA}`,
			],
			forbiddenKeys: ["FAILURE"],
		},
		{
			gateId: "correspondence",
			gate: "tools/formal-verification/verification/vtk_toca.correspondence.ts",
			receiptName: "correspondence-receipt.txt",
			markers: [
				"VTK_TOCA_CORRESPONDENCE=PASS",
				`MODEL_SHA256=${VTK_TOCA_TARGET_MODEL_SHA}`,
				`SCENARIO_COUNT=${VTK_TOCA_SCENARIO_IDS.length}`,
				`SCENARIO_IDS=${VTK_TOCA_SCENARIO_IDS.join(",")}`,
				`STEP_COUNT=${VTK_TOCA_STEP_COUNT}`,
				"EXACT_ORDERED_EQUALITY=EXACT",
				`SCENARIOS_VERIFIED=${VTK_TOCA_SCENARIO_IDS.length}`,
				"CONTROLS_DETECTED=7/7",
				"GATE_CONTROLS_DETECTED=7/7",
				"VITEST_EXIT=0",
				`BRIDGE_COUNT=${VTK_TOCA_BRIDGE_FILES.length}`,
				`TEST_FILES_PASSED=${VTK_TOCA_BRIDGE_FILES.length}`,
				`TESTS_PASSED=${VTK_TOCA_TEST_COUNT}`,
				"EVIDENCE_CLASS=REAL_PRODUCTION_SEAM",
				"GATE=tools/formal-verification/verification/vtk_toca.correspondence.ts",
			],
			forbiddenKeys: ["FAILURE"],
		},
	],
	mutationIds: [
		"M01",
		"M02",
		"M03",
		"M04",
		"M05",
		"M06",
		"M07",
		"M08",
		"M09",
		"M10",
		"M11",
		"M12",
		"M13",
	],
	mutationRunner: "tools/formal-verification/verification/vtk_toca.mutants.ts",
	bridge:
		"apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c2.bridge.test.ts",
	bridgeConfig: "apps/vscode/vitest.config.toca-correspondence.ts",
	bindingFiles: [
		"tools/formal-verification/verification/vtk_toca.terminal-authority.dfy",
		"tools/formal-verification/verification/vtk_toca.execution-harness.dfy",
		"tools/formal-verification/verification/vtk_toca.comparator.ts",
		"tools/formal-verification/verification/vtk_toca.evidence-out.ts",
		"tools/formal-verification/verification/vtk_toca.formal-verify.ts",
		"tools/formal-verification/verification/vtk_toca.mutants.ts",
		"tools/formal-verification/verification/vtk_toca.correspondence.ts",
		"tools/formal-verification/verification/vtk_toca.correspondence.roster.ts",
		"tools/formal-verification/verification/vtk_toca.correspondence.vitest.ts",
		...VTK_TOCA_BRIDGE_FILES,
		"apps/vscode/vitest.config.toca-correspondence.ts",
		"tools/formal-verification/gate/vtk-qualify.ts",
		"tools/formal-verification/gate/kernels.ts",
	],
	scenarioIds: VTK_TOCA_SCENARIO_IDS,
	stepCount: VTK_TOCA_STEP_COUNT,
	controlsDetected: "7/7",
	gateControlsDetected: "7/7",
	expectedTestsPassed: VTK_TOCA_TEST_COUNT,
};

// ---------------------------------------------------------------------------
// ACT-CLINEMM-EAC-TOCA-C5-C3-C4 — CANONICAL REGISTRATION of the COMMITTED-HANDOFF
// SETTLEMENT target (`toca.committed-handoff-settlement`).
//
// The verified artifact is the REFINED V2 hand-written Dafny state-machine model
// `vtk_toca.committed-handoff-settlement.dfy` (147 verified, 0 errors). It is NOT
// an `lsc`-translated TypeScript overlay and it has NO compiled execution
// harness: its production correspondence is established by an independent
// correspondence producer over the REAL composed production seam (the C1
// committed-handoff witness), and its negative controls by the mutation
// campaign. Registration is fail-closed: the target declares the EXACT required
// L/R row roster, the model identity, the required external gates, and the
// binding files; a missing required gate producer or a receipt that does not
// carry the exact markers is a failure, never a skip.
// ---------------------------------------------------------------------------

export interface TocaHandoffRequiredRowSpec {
	readonly rowId: string;
	readonly declarations: readonly string[];
}

export interface TocaHandoffExternalGateSpec {
	readonly gateId: "formal-verify" | "correspondence" | "mutation-campaign";
	readonly gate: string;
	readonly receiptName: string;
	/** EXACT `KEY=VALUE` lines that must be present, parsed as exact key/value. */
	readonly markers: readonly string[];
	/** Exact keys that must NEVER appear in a PASS receipt. */
	readonly forbiddenKeys?: readonly string[];
	/** The mandatory rows this gate is the SOLE executable evidence for. */
	readonly carriesRows: readonly string[];
}

export interface TocaCommittedHandoffTargetSpec {
	readonly targetId: string;
	readonly model: string;
	readonly modelSha256: string;
	readonly expectedVerified: number;
	readonly forbidTokens: readonly string[];
	readonly requiredRows: readonly TocaHandoffRequiredRowSpec[];
	readonly externalGates: readonly TocaHandoffExternalGateSpec[];
	readonly requiredExternalGateIds: readonly string[];
	readonly mutationIds: readonly string[];
	readonly mutationRunner: string;
	readonly correspondenceDriver: string;
	readonly bridge: string;
	readonly bridgeConfig: string;
	readonly witnessTypecheckProject: string;
	readonly bindingFiles: readonly string[];
}

/** Frozen V2 model identity — synchronized with the accepted R04 model correction at c7e68b88e. */
export const TOCA_HANDOFF_MODEL_SHA =
	"c9b8ec06fdb4a19551278ac799b94d03df8f32ad2fc5196b91a282c7198dd17d";
export const TOCA_HANDOFF_VERIFIED = 147;
export const TOCA_HANDOFF_MODEL =
	"tools/formal-verification/verification/vtk_toca.committed-handoff-settlement.dfy";
export const TOCA_HANDOFF_FORMAL_GATE =
	"tools/formal-verification/verification/vtk_toca.committed-handoff.formal-verify.ts";
export const TOCA_HANDOFF_CORRESPONDENCE_GATE =
	"tools/formal-verification/verification/vtk_toca.committed-handoff.correspondence.ts";
export const TOCA_HANDOFF_MUTANTS_GATE =
	"tools/formal-verification/verification/vtk_toca.committed-handoff.mutants.ts";
export const TOCA_HANDOFF_BRIDGE =
	"apps/vscode/src/sdk/__tests__/committed-handoff-c5c3-c1.composed.witness.test.ts";
export const TOCA_HANDOFF_BRIDGE_CONFIG = "apps/vscode/vitest.config.c5c3c1.ts";
export const TOCA_HANDOFF_TYPECHECK_PROJECT =
	"apps/vscode/tsconfig.c5c3c1.json";

/**
 * The EXACT frozen required-row declaration roster. Every named declaration must
 * be present ONCE in the model and the file must positively verify. The gate
 * binds the receipt's per-row counts against THIS roster; the producer imports
 * it, so registry and producer cannot drift.
 */
export const TOCA_HANDOFF_REQUIRED_ROWS: readonly TocaHandoffRequiredRowSpec[] =
	[
		{
			rowId: "L01",
			declarations: [
				"L01_DeliveredIdentityConserved",
				"L01_NoInventedHook",
				"L01_ForwardingDropDeliversAbsent",
				"L01_AbsentDeliveryBlocksDischarge",
				"L01_DropStageBehavesAsDropout",
				"L01_EligibleHandoffDischarges",
			],
		},
		{
			rowId: "L02",
			declarations: [
				"L02_EvictNeverDischarges",
				"L02_EvictConservesObligation",
				"L02_RegisterAtCapacityEvictsOldest",
				"L02_DuplicateRegistrationAccumulates",
			],
		},
		{
			rowId: "L03",
			declarations: [
				"L03_ConsumptionIdempotent",
				"L03_ForeignOwnerNotAuthenticated",
				"L03_StaleRunNotAuthenticated",
				"L03_DischargedIdentityPreserved",
			],
		},
		{
			rowId: "L04",
			declarations: [
				"L04_RunChangeMonotonic",
				"L04_SuccessorRunChangeConserves",
				"L04_OwnerChangeFencesPredecessor",
				"L04_StalePredecessorCannotDischarge",
				"L04_StalePredecessorCommitDoesNotDischarge",
				"L04_RequestIsNotProgress",
				"L04_RegistrationNeverDischarges",
			],
		},
		{
			rowId: "L05",
			declarations: [
				"L05_RegisterConservesExhaustion",
				"L05_CommitConservesExhaustion",
				"L05_EvictConservesExhaustion",
				"L05_RunChangeConservesExhaustion",
				"L05_OwnerChangeConservesExhaustion",
				"L05_PauseConservesExhaustion",
				"L05_HoldConservesExhaustion",
				"L05_ErrorConservesExhaustion",
				"L05_RequestConservesExhaustion",
				"L05_PublishConservesExhaustion",
				"L05_NoProgressNeverErasesExhaustion",
				"L05_DispatchConservesExhaustion",
				"L05_NewEpisodeConservesExhaustion",
				"L05_OnlyAuthorizedInterventionClearsExhaustion",
				"L05_AuthorizedInterventionSupersedes",
				"L05_PauseRetainsExhaustionAndNoFalseSuccess",
				"L05_BlockedPublishNotFalseComplete",
			],
		},
		{
			rowId: "L06",
			declarations: [
				"L06_NoProgressDecreasesBudget",
				"L06_BudgetZeroBecomesExhausted",
				"L06_RegistrationDoesNotReplenishBudget",
				"L06_AutonomousStepNeverIncreasesBudget",
				"L06_DispatchRequiresAdmission",
				"L06_ExhaustedStopsAutonomy",
				"L06_BoundedAutonomousNoProgress",
			],
		},
		{
			rowId: "L07",
			declarations: [
				"L07_AtMostOnePublication",
				"L07_NoInventionWithoutRequest",
				"L07_BlockedByOwnerScopedObligation",
				"L07_StaleEpisodeCannotPublish",
				"L07_PublishIdempotent",
				"L07_PublishRespectsRequestAndBarrier",
				"L07_ForeignObligationDoesNotBlock",
			],
		},
		{
			rowId: "L08",
			declarations: [
				"L08_ErrorNotAuthenticated",
				"L08_MissingFactNotAuthenticated",
				"L08_ToolMismatchNotAuthenticated",
				"L08_WrongJobPayloadNotAuthenticated",
				"L08_NotOwedNotAuthenticated",
				"L08_ForeignObligationOwnerNotAuthenticated",
				"L08_UnrelatedObligationConserved",
				"L08_ForeignObligationConservedOnCommit",
				"L08_DischargeRequiresOwnedObligation",
			],
		},
		{
			rowId: "R01",
			declarations: ["R01_SuccessorSettlesStalePredecessorRejected"],
		},
		{ rowId: "R02", declarations: ["R02_ForeignKConservedLocalPublishesOnce"] },
		{ rowId: "R03", declarations: ["R03_WrongPayloadCannotDischarge"] },
		{
			rowId: "R04",
			declarations: ["R04_CapacityEvictsOldestAndReobservationSettles"],
		},
		{
			rowId: "R05",
			declarations: ["R05_AutonomyExhaustsNoResetAuthorizedIntervention"],
		},
		{
			rowId: "R06",
			declarations: ["R06_PauseRetainsExhaustionLateFactAndIntervention"],
		},
		{
			rowId: "R07",
			declarations: ["R07_DuplicateImpossibleStaleRejectedNewEpisodeIdentity"],
		},
	];

/** The EXACT ordered required-row identity roster (derived from the roster itself). */
export const REQUIRED_ROW_IDS: readonly string[] =
	TOCA_HANDOFF_REQUIRED_ROWS.map((r) => r.rowId);
/** The EXACT required declaration count of the roster. */
export const REQUIRED_DECLARATION_COUNT: number =
	TOCA_HANDOFF_REQUIRED_ROWS.reduce((n, r) => n + r.declarations.length, 0);
/** The EXACT model-mutation roster (W3: M01–M08). */
export const TOCA_HANDOFF_MUTANT_IDS: readonly string[] = [
	"M01",
	"M02",
	"M03",
	"M04",
	"M05",
	"M06",
	"M07",
	"M08",
];
/** The EXACT gate negative-control roster (W3: G01–G04). */
export const TOCA_HANDOFF_GATE_CONTROLS: readonly string[] = [
	"G01_OMITTED_TARGET_OR_THEOREM",
	"G02_STALE_SOURCE_MODEL_RECEIPT",
	"G03_MISSING_CASE_OR_EMPTY_VERIFICATION",
	"G04_WEAKENED_CONTRACT_OR_FAILING_PRODUCER",
];

// ---------------------------------------------------------------------------
// ACT-CLINEMM-EAC-TOCA-C5-C3-C5 — THE AUTHORITATIVE CORRESPONDENCE ROW ROSTER.
//
// ONE mandatory production-correspondence row per original contract obligation
// (L01–L08, R01–R07, D01–D09, Q03/Q04–Q08). The roster is the ACCEPTANCE
// CONTRACT of the `correspondence` producer: the parent validator binds the
// receipt's `ROWS_ESTABLISHED` against THIS roster, and the producer derives
// every verdict from FRESH executed witness results (never a static string).
//
// `cases` names the EXACT composed-witness test identities whose ASSERTIONS are
// the evidence for the row. An EMPTY `cases` list means no production witness
// exists for that obligation yet: the producer reports the row NOT_ESTABLISHED
// and the gate fails closed by name. `scope: "PARTIAL"` admits that the named
// cases exercise only PART of the obligation; a PARTIAL row can never be
// admitted as a final target PASS.
// ---------------------------------------------------------------------------

export interface TocaHandoffCorrespondenceRowSpec {
	readonly rowId: string;
	readonly obligation: string;
	readonly cases: readonly string[];
	readonly scope: "COMPLETE" | "PARTIAL" | "UNWITNESSED";
}

/** EXACT composed-witness test identities (must match the executed Vitest titles). */
export const TOCA_HANDOFF_CASE_SAME_RUN =
	"C01-C07: same-run composed witness — commit delivers the handoff, discharges J and admits exactly one completion";
export const TOCA_HANDOFF_CASE_CONTINUATION =
	"incident-shaped continuation: hold -> delivered continuation -> status commit -> settlement -> one completion";
export const TOCA_HANDOFF_CASE_NEGATIVE =
	"C08-C12: negative handoff authentication — wrong tool/error/foreign payload cannot discharge J; a re-observed valid commit settles J exactly once";

/**
 * ACT-CLINEMM-EAC-TOCA-C5-C3-C6 — the NEWLY EXECUTED composed-witness identities.
 *
 * Every identity below is the EXACT `title` reported by the canonical composed
 * witness (`committed-handoff-c5c3-c1.composed.witness.test.ts`) in a FRESH
 * Vitest JSON report, and is present VERBATIM in the bridge source (the gate's
 * `bridgeSource.includes(case)` control). A title that is only produced by
 * `%s` interpolation is NOT a bindable identity here: the canonical producer
 * matches on the executed title, so the witness declares the capture-boundary
 * cases with LITERAL titles.
 */
export const TOCA_HANDOFF_CASE_L04_R01 =
	"L04/R01: authorized successor run settles the predecessor-owned terminal job J while a stale predecessor commitment cannot, and exactly one authoritative completion is published";
export const TOCA_HANDOFF_CASE_L02_R04 =
	"L02/R04: bounded deferred-invocation eviction releases exactly the oldest registration without consuming J, and a real re-observation under a new invocation settles J exactly once";
export const TOCA_HANDOFF_CASE_L05_R06 =
	"L05/R06: bounded no-progress exhaustion — the real production recovery authority spends its budget over redundant terminal observations, reaches its bounded exhaustion condition and publishes no completion";
export const TOCA_HANDOFF_CASE_L05_R06_LATE =
	"L05/R06-late: an authentic terminal-fact handoff retained at bounded recovery exhaustion is settled late through the real production commit boundary exactly once, without replenishing recovery authority or restarting autonomous provider dispatch";
export const TOCA_HANDOFF_CASE_L05_L06_R05 =
	"L05/L06/R05: authorized operator intervention after bounded recovery exhaustion — exhaustion preserves the owed obligation, redundant internal events change nothing, an ordinary autonomous continuation is REFUSED with zero dispatches and conserved recovery authority (converted counterexample), and the real operator Resume boundary re-establishes fresh recovery authority and permitted dispatch";
export const TOCA_HANDOFF_CASE_L05_L06_R05_QUEUED =
	"L05/L06/R05-queued: an autonomous continuation QUEUED BEFORE exhaustion and replayed by the host's own drain AFTER exhaustion is refused at admission with zero provider dispatches and conserved recovery authority";
export const TOCA_HANDOFF_CASE_SESSION_RUNTIME_LIFECYCLE =
	"W1/W3 REAL SessionRuntime lifecycle: exhaustion stays authoritative after activeRuntime release — autonomous continuations yield zero provider dispatches, queued replay is refused, repeated refusals conserve authority, operator Resume and authorized activation remain functional";
export const TOCA_HANDOFF_CASE_SESSION_RUNTIME_QUEUED =
	"W1/W3 REAL SessionRuntime queued-before-exhaustion replay: a continuation queued before exhaustion and replayed by the host drain after activeRuntime release is refused with zero provider dispatches and conserved recovery authority";
export const TOCA_HANDOFF_CASE_L07_R07_ISOLATION =
	"L07/R07 lifetime isolation: retained exhaustion survives teardown and repeated autonomous admission attempts, is superseded only by an authorized successor activation, is NOT inherited by an unrelated session on the same host, owner-scoped obligations and deferred registrations stay isolated, and late stale events fabricate neither settlement nor completion";
export const TOCA_HANDOFF_CASE_L07_R07_STALE_ACTIVATION =
	"L07/R07 stale continuation of an older activation: a stale A-continuation cannot renew B's exhausted recovery authority or acquire B's authorization — queued-during-B replay and post-B resubmission are both refused with zero provider dispatches and conserved accounting";
export const TOCA_HANDOFF_CASE_CAPTURE_BOUNDARY_UNAVAILABLE =
	"L07/R07 capture boundary (unavailable): an APPLIED terminal exhaustion decision stays conserved across runtime teardown even when executionStagnationDecisionSnapshot() is unavailable / capture_failed / throws";
export const TOCA_HANDOFF_CASE_CAPTURE_BOUNDARY_CAPTURE_FAILED =
	"L07/R07 capture boundary (capture_failed): an APPLIED terminal exhaustion decision stays conserved across runtime teardown even when executionStagnationDecisionSnapshot() is unavailable / capture_failed / throws";
export const TOCA_HANDOFF_CASE_CAPTURE_BOUNDARY_THROWS =
	"L07/R07 capture boundary (throws): an APPLIED terminal exhaustion decision stays conserved across runtime teardown even when executionStagnationDecisionSnapshot() is unavailable / capture_failed / throws";

/**
 * ACT-CLINEMM-EAC-TOCA-C5-C3-C6 correspondence closure — the D01/D03/Q08
 * composed-witness identities. Each is the EXACT executed title of the
 * canonical composed witness and is present VERBATIM in the bridge source.
 */
export const TOCA_HANDOFF_CASE_D01_TERMINAL_TAXONOMY =
	"D01 terminal taxonomy: real command-job lifecycle outcomes — successful exit, nonzero exit, cancellation, running job, unknown job identity and unretained terminal job are classified truthfully, and only an eligible owned terminal observation discharges the owed obligation";
export const TOCA_HANDOFF_CASE_D03_NEGATIVE_AUTHENTICATION =
	"D03 negative authentication: a missing terminal fact, a wrong invocation identity, an aborted handoff and a dropped committed-result callback cannot discharge J or publish an authoritative completion, while the valid authenticated commitment remains a positive control settling J exactly once";
export const TOCA_HANDOFF_CASE_Q08_PRODUCTION_PREDICATES =
	"Q08 production predicates: the real notify, wake-dispatch, outstanding-obligation, unknown-job and containment predicates of the composed authorities classify the terminal taxonomy truthfully and conserve every obligation";

/**
 * ACT-CLINEMM-EAC-TOCA-C5-C3-C6 D05/D06/Q07 correspondence closure — the
 * composed-witness identities. Each is the EXACT executed title of the
 * canonical composed witness
 * (`committed-handoff-c5c3-c1.composed.witness.test.ts`) and is present
 * VERBATIM in the bridge source.
 */
export const TOCA_HANDOFF_CASE_D05_DUPLICATE_MIXED_JOBS =
	"D05 duplicate registration and mixed jobs: two real owned terminal jobs J and K plus a foreign obligation F — duplicate deferred registration under the SAME invocation identity accumulates through the real registration authority, the invocation cardinality and bounded retention are exact, no obligation is discharged before an admissible commitment, and committing an authenticated observation for J leaves K and F owed";
export const TOCA_HANDOFF_CASE_D06_PARALLEL_BATCH_ORDERING =
	"D06 parallel/batch ordering: one real provider dispatch emits a multi-call tool batch that the real runtime executes and commits at its own commitment boundary — both commitment orders, duplicate and invalid delivery, and a held completion proposal are discriminated";
export const TOCA_HANDOFF_CASE_Q07_COMPOSED_CONSERVATION =
	"Q07 composed conservation: exact affected obligation sets after every settlement, foreign obligation conservation, completion held until every eligible local obligation is discharged, exactly one authoritative completion publication, no runtime relaunch or recovery-authority renewal, and dispatch/tool-call/settlement counts distinguished";

/**
 * ACT-CLINEMM-EAC-TOCA-C5-C3-C6 R06 correspondence closure — the composed-witness
 * identity of the ACTUAL PRODUCTION PAUSE LIFECYCLE witness. It is the EXACT
 * executed title of the canonical composed witness
 * (`committed-handoff-c5c3-c1.composed.witness.test.ts`) and is present
 * VERBATIM in the bridge source.
 */
export const TOCA_HANDOFF_CASE_R06_PAUSE_LIFECYCLE =
	"R06 pause lifecycle: through the real SessionRuntime an owned outstanding terminal obligation J survives genuine bounded recovery exhaustion, the actual production pause transition (interrupted-run resumable writer) conserves the exhaustion reason and recovery authority, deferred registrations stay retained across the pause boundary, an admissible late terminal commitment settles J exactly once without renewing exhausted recovery authority, genuine authorized Resume remains functional, and no false or duplicate authoritative completion is published";

const SAME_RUN = TOCA_HANDOFF_CASE_SAME_RUN;
const CONTINUATION = TOCA_HANDOFF_CASE_CONTINUATION;
const NEGATIVE = TOCA_HANDOFF_CASE_NEGATIVE;
const L04_R01 = TOCA_HANDOFF_CASE_L04_R01;
const L02_R04 = TOCA_HANDOFF_CASE_L02_R04;
const L05_R06 = TOCA_HANDOFF_CASE_L05_R06;
const L05_R06_LATE = TOCA_HANDOFF_CASE_L05_R06_LATE;
const L05_L06_R05 = TOCA_HANDOFF_CASE_L05_L06_R05;
const L05_L06_R05_QUEUED = TOCA_HANDOFF_CASE_L05_L06_R05_QUEUED;
const SR_LIFECYCLE = TOCA_HANDOFF_CASE_SESSION_RUNTIME_LIFECYCLE;
const SR_QUEUED = TOCA_HANDOFF_CASE_SESSION_RUNTIME_QUEUED;
const L07_R07_ISOLATION = TOCA_HANDOFF_CASE_L07_R07_ISOLATION;
const L07_R07_STALE = TOCA_HANDOFF_CASE_L07_R07_STALE_ACTIVATION;
const CAPTURE_UNAVAILABLE = TOCA_HANDOFF_CASE_CAPTURE_BOUNDARY_UNAVAILABLE;
const CAPTURE_CAPTURE_FAILED =
	TOCA_HANDOFF_CASE_CAPTURE_BOUNDARY_CAPTURE_FAILED;
const CAPTURE_THROWS = TOCA_HANDOFF_CASE_CAPTURE_BOUNDARY_THROWS;
const D01_TERMINAL_TAXONOMY = TOCA_HANDOFF_CASE_D01_TERMINAL_TAXONOMY;
const D03_NEGATIVE_AUTHENTICATION =
	TOCA_HANDOFF_CASE_D03_NEGATIVE_AUTHENTICATION;
const Q08_PRODUCTION_PREDICATES = TOCA_HANDOFF_CASE_Q08_PRODUCTION_PREDICATES;
const D05_DUPLICATE_MIXED_JOBS = TOCA_HANDOFF_CASE_D05_DUPLICATE_MIXED_JOBS;
const D06_PARALLEL_BATCH_ORDERING =
	TOCA_HANDOFF_CASE_D06_PARALLEL_BATCH_ORDERING;
const Q07_COMPOSED_CONSERVATION = TOCA_HANDOFF_CASE_Q07_COMPOSED_CONSERVATION;
const R06_PAUSE_LIFECYCLE = TOCA_HANDOFF_CASE_R06_PAUSE_LIFECYCLE;

export const TOCA_HANDOFF_CORRESPONDENCE_ROWS: readonly TocaHandoffCorrespondenceRowSpec[] =
	[
		{
			rowId: "L01",
			obligation: "transport + conditional settlement of a delivered handoff",
			cases: [SAME_RUN],
			scope: "COMPLETE",
		},
		{
			rowId: "L02",
			obligation: "eviction conservation and reachability",
			cases: [L02_R04],
			scope: "COMPLETE",
		},
		{
			rowId: "L03",
			obligation: "identity + idempotent consumption",
			cases: [NEGATIVE, L02_R04],
			scope: "COMPLETE",
		},
		{
			rowId: "L04",
			obligation: "successor fencing and progress",
			cases: [L04_R01],
			scope: "COMPLETE",
		},
		{
			rowId: "L05",
			obligation: "exhaustion truthfulness",
			cases: [
				L05_R06,
				L05_R06_LATE,
				L05_L06_R05,
				SR_LIFECYCLE,
				L07_R07_ISOLATION,
				CAPTURE_UNAVAILABLE,
				CAPTURE_CAPTURE_FAILED,
				CAPTURE_THROWS,
			],
			scope: "COMPLETE",
		},
		{
			rowId: "L06",
			obligation: "bounded autonomous no-progress under explicit premises",
			cases: [
				L05_R06,
				L05_L06_R05,
				L05_L06_R05_QUEUED,
				SR_LIFECYCLE,
				SR_QUEUED,
			],
			scope: "COMPLETE",
		},
		{
			rowId: "L07",
			obligation: "singular reachable eligible publication",
			cases: [SAME_RUN, CONTINUATION, L05_R06_LATE],
			scope: "COMPLETE",
		},
		{
			rowId: "L08",
			obligation:
				"fail-closed invalid evidence + unrelated obligations conserved",
			cases: [NEGATIVE, L02_R04, L04_R01],
			scope: "COMPLETE",
		},
		{
			rowId: "R01",
			obligation: "authorized successor settles J; stale predecessor rejected",
			cases: [L04_R01],
			scope: "COMPLETE",
		},
		{
			rowId: "R02",
			obligation: "foreign obligation K conserved while local J settles",
			cases: [SAME_RUN, L02_R04, L04_R01],
			scope: "COMPLETE",
		},
		{
			rowId: "R03",
			obligation: "wrong job payload cannot settle the owed job",
			cases: [NEGATIVE],
			scope: "COMPLETE",
		},
		{
			rowId: "R04",
			obligation:
				"capacity eviction, re-observation and exactly-one settlement",
			cases: [L02_R04],
			scope: "COMPLETE",
		},
		{
			rowId: "R05",
			obligation: "bounded autonomy, no budget reset, authorized intervention",
			cases: [
				L05_R06,
				L05_L06_R05,
				L05_L06_R05_QUEUED,
				SR_LIFECYCLE,
				SR_QUEUED,
			],
			scope: "COMPLETE",
		},
		{
			rowId: "R06",
			obligation: "pause retains exhaustion, late fact and intervention",
			cases: [R06_PAUSE_LIFECYCLE, L05_R06_LATE, L05_L06_R05],
			scope: "COMPLETE",
		},
		{
			rowId: "R07",
			obligation: "duplicate impossible, stale rejected, new episode identity",
			cases: [L07_R07_ISOLATION, L07_R07_STALE, L05_R06_LATE],
			scope: "COMPLETE",
		},
		{
			rowId: "D01",
			obligation:
				"owned terminal vs running/unknown/unretained, nonzero and cancelled",
			cases: [D01_TERMINAL_TAXONOMY, SAME_RUN, SR_LIFECYCLE],
			scope: "COMPLETE",
		},
		{
			rowId: "D02",
			obligation: "registered/not committed vs valid handoff",
			cases: [SAME_RUN],
			scope: "COMPLETE",
		},
		{
			rowId: "D03",
			obligation:
				"dropped callback (admitted ablation) + C08-C12 negative cases + missing fact/wrong invocation/aborted",
			cases: [D03_NEGATIVE_AUTHENTICATION, NEGATIVE],
			scope: "COMPLETE",
		},
		{
			rowId: "D04",
			obligation:
				"same-run and successor authority, stale predecessor stop/fencing",
			cases: [SAME_RUN, L04_R01],
			scope: "COMPLETE",
		},
		{
			rowId: "D05",
			obligation: "capacity, duplicates, mixed jobs, eviction/re-observation",
			cases: [D05_DUPLICATE_MIXED_JOBS, L02_R04, NEGATIVE],
			scope: "COMPLETE",
		},
		{
			rowId: "D06",
			obligation:
				"sequential status->completion admitted; parallel/batch ordering remaining",
			cases: [D06_PARALLEL_BATCH_ORDERING, SAME_RUN, CONTINUATION],
			scope: "COMPLETE",
		},
		{
			rowId: "D07",
			obligation:
				"actual progress vs redundant registration; exhaustion, late fact, budget, final phase",
			cases: [L05_R06, L05_R06_LATE, L05_L06_R05, SR_LIFECYCLE],
			scope: "COMPLETE",
		},
		{
			rowId: "D08",
			obligation:
				"owner/session/task/epoch/job/invocation, stale/duplicate events, exact affected set",
			cases: [L07_R07_ISOLATION, L07_R07_STALE],
			scope: "COMPLETE",
		},
		{
			rowId: "D09",
			obligation: "autonomous re-entry vs authorized intervention/new episode",
			cases: [
				SR_LIFECYCLE,
				SR_QUEUED,
				L05_L06_R05,
				L05_L06_R05_QUEUED,
				L07_R07_STALE,
			],
			scope: "COMPLETE",
		},
		{
			rowId: "Q03",
			obligation:
				"actual held completion, real commit/discharge and one authoritative publication",
			cases: [SAME_RUN, CONTINUATION, NEGATIVE, L05_R06_LATE],
			scope: "COMPLETE",
		},
		{
			rowId: "Q04",
			obligation:
				"L01-L03 formal + production, callback identity, idempotency, bounded eviction/re-observation",
			cases: [SAME_RUN, NEGATIVE, L02_R04],
			scope: "COMPLETE",
		},
		{
			rowId: "Q05",
			obligation:
				"L04-L06 formal + production, successor fencing, truthful exhaustion, independent intervention authority",
			cases: [L04_R01, L05_R06, L05_L06_R05, SR_LIFECYCLE],
			scope: "COMPLETE",
		},
		{
			rowId: "Q06",
			obligation:
				"L07-L08 formal + production, singular publication and fail-closed invalid evidence",
			cases: [SAME_RUN, NEGATIVE, L05_R06_LATE, L07_R07_ISOLATION],
			scope: "COMPLETE",
		},
		{
			rowId: "Q07",
			obligation:
				"actual multi-job/mixed owner and parallel-batch conservation; no foreign discharge or relaunch",
			cases: [Q07_COMPOSED_CONSERVATION, NEGATIVE, L02_R04, L07_R07_ISOLATION],
			scope: "COMPLETE",
		},
		{
			rowId: "Q08",
			obligation:
				"truthful terminal success/nonzero/cancel/running/unknown/unretained; notify, outstanding, unknown, containment predicates",
			cases: [Q08_PRODUCTION_PREDICATES, SAME_RUN, SR_LIFECYCLE],
			scope: "COMPLETE",
		},
	] as const;

/** EXACT ordered required correspondence row identity roster (derived from the roster). */
export const TOCA_HANDOFF_CORRESPONDENCE_ROW_IDS: readonly string[] =
	TOCA_HANDOFF_CORRESPONDENCE_ROWS.map((r) => r.rowId);

export const TOCA_COMMITTED_HANDOFF_TARGET: TocaCommittedHandoffTargetSpec = {
	targetId: "toca.committed-handoff-settlement",
	model: TOCA_HANDOFF_MODEL,
	modelSha256: TOCA_HANDOFF_MODEL_SHA,
	expectedVerified: TOCA_HANDOFF_VERIFIED,
	forbidTokens: [
		"assume",
		"axiom",
		"{:verify false}",
		"{:axiom}",
		"decreases *",
	],
	requiredRows: TOCA_HANDOFF_REQUIRED_ROWS,
	externalGates: [
		{
			gateId: "formal-verify",
			gate: TOCA_HANDOFF_FORMAL_GATE,
			receiptName: "formal-verify-receipt.txt",
			carriesRows: REQUIRED_ROW_IDS,
			markers: [
				"VTK_TOCA_HANDOFF_FORMAL_VERIFY=PASS",
				"ERRORS=0",
				"TIMEOUTS=0",
				"AUDIT_FINDINGS=0",
				"NO_BYPASS_STATIC_SCAN=CLEAN",
				"DAFNY_VERSION=4.11.0",
				`MODEL_SHA256=${TOCA_HANDOFF_MODEL_SHA}`,
				`VERIFIED=${TOCA_HANDOFF_VERIFIED}`,
				`REQUIRED_DECLARATIONS=${REQUIRED_DECLARATION_COUNT}`,
				"REQUIRED_ROWS_L01_L08=8/8",
				"REQUIRED_ROWS_R01_R07=7/7",
				"CONTROL_OMITTED_REQUIRED_DECLARATION=DETECTED",
				`GATE=${TOCA_HANDOFF_FORMAL_GATE}`,
			],
			forbiddenKeys: ["FAILURE"],
		},
		{
			gateId: "correspondence",
			gate: TOCA_HANDOFF_CORRESPONDENCE_GATE,
			receiptName: "correspondence-receipt.txt",
			carriesRows: TOCA_HANDOFF_CORRESPONDENCE_ROW_IDS,
			markers: [
				"VTK_TOCA_HANDOFF_CORRESPONDENCE=PASS",
				`MODEL_SHA256=${TOCA_HANDOFF_MODEL_SHA}`,
				"BRIDGE_EXIT=0",
				"TYPECHECK_EXIT=0",
				"WITNESS_IN_PROGRAM=YES",
				"EVIDENCE_CLASS=REAL_PRODUCTION_SEAM",
				`GATE=${TOCA_HANDOFF_CORRESPONDENCE_GATE}`,
			],
			forbiddenKeys: ["FAILURE"],
		},
		{
			gateId: "mutation-campaign",
			gate: TOCA_HANDOFF_MUTANTS_GATE,
			receiptName: "mutants-receipt.txt",
			carriesRows: [
				"M01",
				"M02",
				"M03",
				"M04",
				"M05",
				"M06",
				"M07",
				"M08",
				"G01",
				"G02",
				"G03",
				"G04",
			],
			markers: [
				"VTK_TOCA_HANDOFF_MUTANTS=PASS",
				`MODEL_SHA256=${TOCA_HANDOFF_MODEL_SHA}`,
				`MUTANT_IDS=${TOCA_HANDOFF_MUTANT_IDS.join(",")}`,
				"MUTANTS_KILLED=8/8",
				`GATE_CONTROLS_DETECTED=${TOCA_HANDOFF_GATE_CONTROLS.length}/4`,
				`GATE=${TOCA_HANDOFF_MUTANTS_GATE}`,
			],
			forbiddenKeys: ["FAILURE"],
		},
	],
	requiredExternalGateIds: [
		"formal-verify",
		"correspondence",
		"mutation-campaign",
	],
	mutationIds: [...TOCA_HANDOFF_MUTANT_IDS],
	mutationRunner: TOCA_HANDOFF_MUTANTS_GATE,
	correspondenceDriver: TOCA_HANDOFF_CORRESPONDENCE_GATE,
	bridge: TOCA_HANDOFF_BRIDGE,
	bridgeConfig: TOCA_HANDOFF_BRIDGE_CONFIG,
	witnessTypecheckProject: TOCA_HANDOFF_TYPECHECK_PROJECT,
	bindingFiles: [
		TOCA_HANDOFF_MODEL,
		TOCA_HANDOFF_FORMAL_GATE,
		TOCA_HANDOFF_BRIDGE,
		TOCA_HANDOFF_BRIDGE_CONFIG,
		TOCA_HANDOFF_TYPECHECK_PROJECT,
		"tools/formal-verification/gate/vtk-qualify.ts",
		"tools/formal-verification/gate/kernels.ts",
	],
};

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-08-C7 W1 — REGISTERED COMPOSITE VTK-08 TARGET.
//
// The canonical `--target vtk-08-completion-admission` registration. The target
// is a COMPOSITE: one frozen Dafny model (the UNCHANGED C5 completion-admission
// model), the real-seam CP correspondence witness roster, and BOTH mutation
// layers (model layer and production-mapping layer). Every layer is an EXTERNAL
// producer that the gate executes FRESH; nothing in the roster can be satisfied
// by a self-declared PASS, an unbound receipt or a historical transcript.
// ---------------------------------------------------------------------------

export type Vtk08ExternalGateId =
	| "witness-correspondence"
	| "model-mutation"
	| "production-mutation";

export interface Vtk08WitnessSuiteSpec {
	/** Repo-relative witness test file. */
	readonly suite: string;
	/** The EXACT case identity tokens this suite must establish (leading title token). */
	readonly requiredCaseIds: readonly string[];
}

export interface Vtk08ExternalGateSpec {
	readonly gateId: Vtk08ExternalGateId;
	/** Repo-relative producer the gate invokes FRESH. */
	readonly gate: string;
	readonly receiptName: string;
	/** Environment variable the gate sets so the producer writes into the fresh run dir. */
	readonly evidenceEnv: string;
	/** EXACT `KEY=VALUE` lines that must be present. */
	readonly markers: readonly string[];
	readonly forbiddenKeys?: readonly string[];
}

export interface Vtk08TargetSpec {
	readonly targetId: string;
	readonly model: string;
	readonly modelSha256: string;
	readonly expectedVerified: number;
	readonly dafnyVersion: string;
	readonly forbidTokens: readonly string[];
	readonly witnessSuites: readonly Vtk08WitnessSuiteSpec[];
	readonly requiredExternalGateIds: readonly Vtk08ExternalGateId[];
	readonly externalGates: readonly Vtk08ExternalGateSpec[];
	readonly modelMutantIds: readonly string[];
	readonly productionMutantIds: readonly string[];
	readonly bindingFiles: readonly string[];
}

/** Frozen C5 completion-admission model identity (unchanged by this ACT). */
export const VTK08_MODEL_SHA =
	"d620d6ab5bfc2f29e916d746e0976a895352b13dc740ae8102721c94e243e0c6";
export const VTK08_MODEL =
	"tools/formal-verification/verification/vtk08c5.completion-admission-qualification.dfy";
export const VTK08_VERIFIED = 67;
export const VTK08_DAFNY_VERSION = "4.11.0";
export const VTK08C7_WITNESS_GATE =
	"tools/formal-verification/verification/vtk08c7.witness-correspondence.ts";
export const VTK08C7_MODEL_MUTANTS_GATE =
	"tools/formal-verification/verification/vtk08c7.model-mutants.ts";
export const VTK08C7_PRODUCTION_MUTANTS_GATE =
	"tools/formal-verification/verification/vtk08c7.production-mutants.ts";

/** The EXACT committed witness roster (C2/C3/C4/C6 applicable cases). */
export const VTK08_WITNESS_SUITES: readonly Vtk08WitnessSuiteSpec[] = [
	{
		suite:
			"apps/vscode/src/sdk/__tests__/vtk08c2.mandatory-work-authority.discriminator.test.ts",
		requiredCaseIds: ["A01", "A02", "A03", "A04"],
	},
	{
		suite:
			"apps/vscode/src/sdk/__tests__/vtk08c3.cross-authority.composition.witness.test.ts",
		requiredCaseIds: ["A05-W", "A05-O", "A05-Autonomy"],
	},
	{
		suite:
			"apps/vscode/src/sdk/__tests__/vtk08c4.authentic-handoff.production-authority.witness.test.ts",
		requiredCaseIds: [
			"HJ01",
			"HJ02",
			"HJ03",
			"OP04",
			"OP04b",
			"OP01",
			"OP02",
			"OP03",
			"F01",
			"F02",
			"F03",
		],
	},
	{
		suite:
			"apps/vscode/src/sdk/__tests__/vtk08c6.adversarial-correspondence.witness.test.ts",
		requiredCaseIds: [
			"B01",
			"B03",
			"B02/CP09",
			"CP04",
			"CP04b",
			"CP08",
			"CP10",
			"CP10b",
			"CP10c",
			"CP11a",
			"CP11b",
			"CP11c",
			"CP11d",
			"CP11e",
			"CP11f",
		],
	},
];

/** The EXACT model-layer mutation roster (M01-M08, 9 variants: M04a/M04b). */
export const VTK08_MODEL_MUTANT_IDS: readonly string[] = [
	"M01",
	"M02",
	"M03",
	"M04a",
	"M04b",
	"M05",
	"M06",
	"M07",
	"M08",
];

/**
 * The EXACT production-mapping mutation roster: the eight M01-M08 families PLUS
 * the explicitly registered independently isolated per-job variant
 * `M07-per-job` (CP11e), which removes ONLY the launched-job
 * dispatch-requested/ack-pending disjunct and preserves every other guard.
 */
export const VTK08_PRODUCTION_MUTANT_IDS: readonly string[] = [
	"M01",
	"M02",
	"M03",
	"M04",
	"M05",
	"M06",
	"M07",
	"M07-per-job",
	"M08",
];

export const VTK_08_COMPLETION_ADMISSION_TARGET: Vtk08TargetSpec = {
	targetId: "vtk-08-completion-admission",
	model: VTK08_MODEL,
	modelSha256: VTK08_MODEL_SHA,
	expectedVerified: VTK08_VERIFIED,
	dafnyVersion: VTK08_DAFNY_VERSION,
	forbidTokens: [
		"assume",
		"axiom",
		"{:verify false}",
		"{:axiom}",
		"decreases *",
	],
	witnessSuites: VTK08_WITNESS_SUITES,
	requiredExternalGateIds: [
		"witness-correspondence",
		"model-mutation",
		"production-mutation",
	],
	externalGates: [
		{
			gateId: "witness-correspondence",
			gate: VTK08C7_WITNESS_GATE,
			receiptName: "witness-correspondence-receipt.txt",
			evidenceEnv: "VTK08_EVIDENCE_OUT",
			markers: [
				"VTK08C7_WITNESS_CORRESPONDENCE=PASS",
				"VTK08C7_WITNESS_REQUIRED_FAILED=0",
			],
			forbiddenKeys: ["FAILURE"],
		},
		{
			gateId: "model-mutation",
			gate: VTK08C7_MODEL_MUTANTS_GATE,
			receiptName: "model-mutants-receipt.txt",
			evidenceEnv: "VTK08_EVIDENCE_OUT",
			markers: [
				"VTK08C7_MODEL_MUTATION_LAYER=PASS",
				`VTK08C7_MODEL_MUTANT_IDS=${VTK08_MODEL_MUTANT_IDS.join(",")}`,
				`VTK08C7_MODEL_MUTANTS_KILLED=${VTK08_MODEL_MUTANT_IDS.length}/${VTK08_MODEL_MUTANT_IDS.length}`,
				"VTK08C7_MODEL_BASELINE=PASS",
				"VTK08C7_MODEL_RESTORED_BASELINE=PASS",
			],
			forbiddenKeys: ["FAILURE"],
		},
		{
			gateId: "production-mutation",
			gate: VTK08C7_PRODUCTION_MUTANTS_GATE,
			receiptName: "production-mutants-receipt.txt",
			evidenceEnv: "VTK08_EVIDENCE_OUT",
			markers: [
				"VTK08C7_PRODUCTION_MUTATION_LAYER=PASS",
				`VTK08C7_PRODUCTION_MUTANT_IDS=${VTK08_PRODUCTION_MUTANT_IDS.join(",")}`,
				`VTK08C7_PRODUCTION_MUTANTS_KILLED=${VTK08_PRODUCTION_MUTANT_IDS.length}/${VTK08_PRODUCTION_MUTANT_IDS.length}`,
				"VTK08C7_PRODUCTION_RESTORED_POSITIVE=PASS",
			],
			forbiddenKeys: ["FAILURE"],
		},
	],
	modelMutantIds: VTK08_MODEL_MUTANT_IDS,
	productionMutantIds: VTK08_PRODUCTION_MUTANT_IDS,
	bindingFiles: [
		VTK08_MODEL,
		VTK08C7_WITNESS_GATE,
		VTK08C7_MODEL_MUTANTS_GATE,
		VTK08C7_PRODUCTION_MUTANTS_GATE,
		"tools/formal-verification/gate/vtk-qualify.ts",
		"tools/formal-verification/gate/kernels.ts",
		"tools/formal-verification/verification/vtk08c6.model-mutants.ts",
	],
};

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-09-C1-PUBLICATION-FENCING-CANONICAL-QUALIFICATION-01
// REGISTERED PUBLICATION-FENCING TARGET (minimal target registration).
//
// A composite target (reusing the incumbent Vtk08TargetSpec shape and the
// incumbent generic machinery): one frozen, hand-authored Dafny model of the
// publication-fencing authority + its read fence, a real-seam witness roster,
// and BOTH mutation layers (model + production). Every external layer is an
// incumbent producer the gate executes FRESH into an invocation-owned dir.
// ---------------------------------------------------------------------------

export const VTK09_MODEL =
	"tools/formal-verification/verification/vtk09.publication-fence.dfy";
export const VTK09_MODEL_SHA =
	"6f1ff73de6eb1790a3e3ed2ad2295f9f206852214b4055fa5ca9ec623d61145d";
export const VTK09_VERIFIED = 59;
export const VTK09_DAFNY_VERSION = "4.11.0";
export const VTK09C1_CORRESPONDENCE_GATE =
	"tools/formal-verification/verification/vtk09c1.correspondence.ts";
export const VTK09C1_MODEL_MUTANTS_GATE =
	"tools/formal-verification/verification/vtk09c1.model-mutants.ts";
export const VTK09C1_PRODUCTION_MUTANTS_GATE =
	"tools/formal-verification/verification/vtk09c1.production-mutants.ts";
export const VTK09_DIFFERENTIAL =
	"tools/formal-verification/verification/vtk09.differential.ts";

export const VTK09_WITNESS_SUITES: readonly Vtk08WitnessSuiteSpec[] = [
	{
		suite: "apps/vscode/src/sdk/__tests__/vtk09c1.lifecycle.witness.test.ts",
		requiredCaseIds: [
			"VTK09C1-F01",
			"VTK09C1-F02",
			"VTK09C1-F03",
			"VTK09C1-F04",
			"VTK09C1-F05",
			"VTK09C1-F06",
			"VTK09C1-F07",
			"VTK09C1-F08",
			"VTK09C1-F09",
			"VTK09C1-F10",
			"VTK09C1-F11",
		],
	},
	{
		suite:
			"apps/vscode/src/sdk/__tests__/vtk09c2.superseded-identity.witness.test.ts",
		requiredCaseIds: [
			"VTK09C2-P01",
			"VTK09C2-P02",
			"VTK09C2-P03",
			"VTK09C2-P04",
			"VTK09C2-P05",
			"VTK09C2-P06",
			"VTK09C2-P07",
		],
	},
];

/** Model-layer mutation roster (surgical edits to the frozen model). */
export const VTK09_MODEL_MUTANT_IDS: readonly string[] = [
	"M01",
	"M02",
	"M04",
	"M05_READFENCE",
	"M06_INVALIDATE",
	"M07_CONSERVE",
	"M08_ACCEPTALL",
	"M09_OWNERSHIP_NO_BUMP",
	"M10_INVALIDATE_NOOP",
];

/**
 * Production-mutation SPECS (real source injection into the production
 * publication/read-fence authority and the real ownership-epoch transition).
 *
 * ACT-CLINEMM-VTK-09-C2-C1-QUALIFICATION-INTEGRITY-CLOSURE-01 (I01): this is the
 * ONE declarative registry of the production mutant roster. Each registered
 * variant names the production FILE it mutates, the exact anchored edit, and the
 * ONE witness CASE that must fail for a kill. The producer
 * (`vtk09c1.production-mutants.ts`) injects FROM this table and the gate's
 * production-detail validator checks the emitted detail AGAINST this table, so
 * the independently admitted expectation and the executed roster cannot drift.
 */
export interface Vtk09ProductionMutantSpec {
	readonly id: string;
	/** Repo-relative production subject the anchored edit is applied to. */
	readonly file: string;
	readonly defect: string;
	/** EXACT production text to replace; must occur exactly once. */
	readonly from: string;
	readonly to: string;
	/** The registered witness CASE id that must fail for a KILL. */
	readonly designatedCase: string;
	/** Registered witness suite carrying the designated case (defaults to suites[0]). */
	readonly suite?: string;
}

const VTK09_PTS = "apps/vscode/src/sdk/published-task-state.ts";
const VTK09_CSA = "apps/vscode/src/sdk/control-seam/control-seam-authority.ts";
const VTK09_CTRL = "apps/vscode/src/sdk/SdkController.ts";

export const VTK09_PRODUCTION_MUTANT_SPECS: readonly Vtk09ProductionMutantSpec[] =
	[
		{
			id: "P01_EPOCH_FENCE_REMOVED",
			file: VTK09_PTS,
			defect: "lower-epoch fence removed",
			from: "\t\t\tif (record.epoch < current.epoch) {\n\t\t\t\treturn false\n\t\t\t}\n\t\t\tconst sameIdentity",
			to: "\t\t\tconst sameIdentity",
			designatedCase: "VTK09C1-F02",
		},
		{
			id: "P02_NEST_IDENTITY",
			file: VTK09_PTS,
			defect: "parent defect restored (epoch fence nested in identity scope)",
			from: "\t\t\tif (record.epoch < current.epoch) {\n\t\t\t\treturn false\n\t\t\t}",
			to: "\t\t\tif (current.sessionId === record.sessionId && current.taskId === record.taskId && record.epoch < current.epoch) {\n\t\t\t\treturn false\n\t\t\t}",
			designatedCase: "VTK09C1-F02",
		},
		{
			id: "P03_REVERSE_ORDER",
			file: VTK09_PTS,
			defect: "same-epoch ordering reversed",
			from: "record.epoch === current.epoch && record.stateVersion <= current.stateVersion",
			to: "record.epoch === current.epoch && record.stateVersion >= current.stateVersion",
			designatedCase: "VTK09C1-F05",
		},
		{
			id: "P04_CONSERVE_BROKEN",
			file: VTK09_PTS,
			defect: "stale rejection mutates the conserved record",
			from: "\t\t\tif (record.epoch < current.epoch) {\n\t\t\t\treturn false\n\t\t\t}",
			to: "\t\t\tif (record.epoch < current.epoch) {\n\t\t\t\tthis.record = freezeRecord(record)\n\t\t\t\treturn false\n\t\t\t}",
			designatedCase: "VTK09C1-F02",
		},
		{
			id: "P05_READFENCE_IDENTITY",
			file: VTK09_CSA,
			defect: "read fence drops the session identity check",
			from: "\tif (!activeSessionId || published.sessionId !== activeSessionId) {\n\t\treturn undefined\n\t}",
			to: "",
			designatedCase: "VTK09C1-F09",
		},
		{
			id: "P06_READFENCE_EPOCH",
			file: VTK09_CSA,
			defect: "read fence drops the epoch check",
			from: "\tif (currentEpoch === undefined || published.epoch !== currentEpoch) {\n\t\treturn undefined\n\t}",
			to: "\tif (currentEpoch === undefined) {\n\t\treturn undefined\n\t}",
			designatedCase: "VTK09C1-F09",
		},
		{
			id: "P07_REJECT_ALL",
			file: VTK09_PTS,
			defect: "every publication is rejected (non-vacuity removed)",
			from: "\t\tthis.record = freezeRecord(record)\n\t\treturn true",
			to: "\t\treturn false",
			designatedCase: "VTK09C1-F01",
		},
		{
			id: "P08_PROVENANCE_CORRUPT",
			file: VTK09_PTS,
			defect: "accepted provenance payload corrupted (seq shifted)",
			from: "\t\tprojection: Object.freeze({ ...record.projection }),",
			to: "\t\tprojection: Object.freeze({ ...record.projection, seq: record.projection.seq + 1 }),",
			designatedCase: "VTK09C1-F08",
		},
		{
			id: "P09_OWNERSHIP_EPOCH_ADVANCE_REMOVED",
			file: VTK09_CTRL,
			defect:
				"real ownership transition no longer advances the epoch (bumpEpoch removed from resetMessageTranslatorAndFence)",
			from: "\t\tthis.messageTranslatorState.getMinter().bumpEpoch()\n\t\t// ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01: an epoch transition",
			to: "\t\t// ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01: an epoch transition",
			designatedCase: "VTK09C2-P02",
			suite:
				"apps/vscode/src/sdk/__tests__/vtk09c2.superseded-identity.witness.test.ts",
		},
	];

/** Production-mutation roster (derived from the SPECS above: one registry). */
export const VTK09_PRODUCTION_MUTANT_IDS: readonly string[] =
	VTK09_PRODUCTION_MUTANT_SPECS.map((s) => s.id);

export const VTK_09_PUBLICATION_FENCING_TARGET: Vtk08TargetSpec = {
	targetId: "vtk-09-publication-fencing",
	model: VTK09_MODEL,
	modelSha256: VTK09_MODEL_SHA,
	expectedVerified: VTK09_VERIFIED,
	dafnyVersion: VTK09_DAFNY_VERSION,
	forbidTokens: [
		"assume",
		"axiom",
		"{:verify false}",
		"{:axiom}",
		"decreases *",
	],
	witnessSuites: VTK09_WITNESS_SUITES,
	requiredExternalGateIds: [
		"correspondence",
		"model-mutation",
		"production-mutation",
	],
	externalGates: [
		{
			gateId: "correspondence",
			gate: VTK09C1_CORRESPONDENCE_GATE,
			receiptName: "correspondence-receipt.txt",
			evidenceEnv: "VTK09_EVIDENCE_OUT",
			markers: [
				"VTK09C1_CORRESPONDENCE=PASS",
				`VTK09C1_MODEL_SHA256=${VTK09_MODEL_SHA}`,
				"VTK09C1_CARTESIAN_ROWS=6561",
				"VTK09C1_CARTESIAN_UNIQUE=6561",
				"VTK09C1_CARTESIAN_MATCHED=6561",
				"VTK09C1_EMPTY_INIT_ROWS=81",
				"VTK09C1_INVALIDATE_SEED_ROWS=6561",
				"VTK09C1_READ_FENCE_ROWS=2187",
				"VTK09C1_TRACE_ROWS=13",
				"VTK09C1_NEGATIVE_CONTROL=REJECTED",
				"VTK09C2_LIFECYCLE_ROWS=400",
				"VTK09C2_LIFECYCLE_UNIQUE=400",
				"VTK09C2_LIFECYCLE_MATCHED=400",
				"VTK09C2_LIFECYCLE_NEGATIVE_CONTROL=REJECTED",
				"VTK09C1_POST_STATE_MATCHED=YES",
				"VTK09C1_WITNESS_REQUIRED_FAILED=0",
			],
			forbiddenKeys: ["FAILURE"],
		},
		{
			gateId: "model-mutation",
			gate: VTK09C1_MODEL_MUTANTS_GATE,
			receiptName: "model-mutants-receipt.txt",
			evidenceEnv: "VTK09_EVIDENCE_OUT",
			markers: [
				"VTK09C1_MODEL_MUTATION_LAYER=PASS",
				`VTK09C1_MODEL_MUTANT_IDS=${VTK09_MODEL_MUTANT_IDS.join(",")}`,
				`VTK09C1_MODEL_MUTANTS_KILLED=${VTK09_MODEL_MUTANT_IDS.length}/${VTK09_MODEL_MUTANT_IDS.length}`,
				"VTK09C1_MODEL_BASELINE=PASS",
				"VTK09C1_MODEL_RESTORED_BASELINE=PASS",
			],
			forbiddenKeys: ["FAILURE"],
		},
		{
			gateId: "production-mutation",
			gate: VTK09C1_PRODUCTION_MUTANTS_GATE,
			receiptName: "production-mutants-receipt.txt",
			evidenceEnv: "VTK09_EVIDENCE_OUT",
			markers: [
				"VTK09C1_PRODUCTION_MUTATION_LAYER=PASS",
				`VTK09C1_PRODUCTION_MUTANT_IDS=${VTK09_PRODUCTION_MUTANT_IDS.join(",")}`,
				`VTK09C1_PRODUCTION_MUTANTS_KILLED=${VTK09_PRODUCTION_MUTANT_IDS.length}/${VTK09_PRODUCTION_MUTANT_IDS.length}`,
				"VTK09C1_PRODUCTION_BASELINE=PASS",
				"VTK09C1_PRODUCTION_RESTORED_POSITIVE=PASS",
			],
			forbiddenKeys: ["FAILURE"],
		},
	],
	modelMutantIds: VTK09_MODEL_MUTANT_IDS,
	productionMutantIds: VTK09_PRODUCTION_MUTANT_IDS,
	// ACT-CLINEMM-VTK-09-C2-C1-QUALIFICATION-INTEGRITY-CLOSURE-01 (W2): the bound
	// identity roster carries the production declarations that SUPPLY the admitted
	// lifecycle premises the C2 witness relies on — not only the committed-subject
	// custody. The real ownership-epoch transition lives in `SdkController.ts`
	// (`resetMessageTranslatorAndFence` -> `bumpEpoch`) and the epoch it advances
	// lives in `message-id-minter.ts`; the snapshot carrier, capture ingress and
	// read fence are in `published-task-state.ts` / `control-seam-authority.ts`.
	// A semantic drift in any of them changes this bound identity and forces
	// explicit reconciliation before a later qualification may reuse the result.
	bindingFiles: [
		VTK09_MODEL,
		VTK09_DIFFERENTIAL,
		VTK09C1_CORRESPONDENCE_GATE,
		VTK09C1_MODEL_MUTANTS_GATE,
		VTK09C1_PRODUCTION_MUTANTS_GATE,
		"apps/vscode/src/sdk/published-task-state.ts",
		"apps/vscode/src/sdk/control-seam/control-seam-authority.ts",
		"apps/vscode/src/sdk/SdkController.ts",
		"apps/vscode/src/sdk/message-id-minter.ts",
		"apps/vscode/src/sdk/__tests__/vtk09c1.lifecycle.witness.test.ts",
		"apps/vscode/src/sdk/__tests__/vtk09c2.superseded-identity.witness.test.ts",
		"tools/formal-verification/gate/vtk-qualify.ts",
		"tools/formal-verification/gate/kernels.ts",
	],
};
// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-AA-01-C3-C4 — REGISTERED CONSUMER AUTO-APPROVAL AUTHORITY
// TARGET (`--target vtk-aa-01-auto-approval-authority`).
//
// The target is a COMPOSITE: one frozen Dafny model (the AA01–AA10 contract +
// trace invariant), the consolidated P01–P16 + auxiliary-control production
// correspondence, BOTH mutation layers (proof-layer and concrete production
// layer), and a fresh proof/audit/non-vacuity producer. Every layer is an
// EXTERNAL producer the gate executes FRESH into an invocation-owned directory;
// nothing in the roster can be satisfied by a self-declared PASS, an unbound
// receipt, a historical transcript, or a count-only attestation.
// ---------------------------------------------------------------------------

export type VtkAaExternalGateId =
	| "formal-verify"
	| "proof-mutation"
	| "correspondence"
	| "production-mutation";

export interface VtkAaExternalGateSpec {
	readonly gateId: VtkAaExternalGateId;
	readonly gate: string;
	readonly receiptName: string;
	readonly evidenceEnv: string;
	readonly markers: readonly string[];
	readonly forbiddenKeys?: readonly string[];
}

export interface VtkAaTargetSpec {
	readonly targetId: string;
	readonly model: string;
	readonly modelSha256: string;
	readonly expectedVerified: number;
	readonly dafnyVersion: string;
	readonly requiredLemmas: number;
	readonly requiredWitnesses: number;
	readonly forbidTokens: readonly string[];
	readonly requiredExternalGateIds: readonly VtkAaExternalGateId[];
	readonly externalGates: readonly VtkAaExternalGateSpec[];
	readonly proofMutantIds: readonly string[];
	readonly productionMutantIds: readonly string[];
	readonly requiredRowIds: readonly string[];
	readonly rosterRowIds: readonly string[];
	readonly bindingFiles: readonly string[];
}

export const AA01_MODEL = AA01_MODEL_PATH;
export const AA01_MODEL_SHA = AA01_MODEL_SHA256;
export const AA01_VERIFIED = 106;
export const AA01_DAFNY_VERSION = "4.11.0";
export const AA01_REQUIRED_LEMMAS = 73;
export const AA01_REQUIRED_WITNESSES = 18;
export const AA01_FORMAL_VERIFY_GATE =
	"tools/formal-verification/verification/aa01.formal-verify.ts";
export const AA01_PROOF_MUTANTS_GATE =
	"tools/formal-verification/verification/aa01.mutants.ts";
export const AA01_CORRESPONDENCE_GATE =
	"tools/formal-verification/verification/aa01c3c4.correspondence.ts";
export const AA01_PRODUCTION_MUTANTS_GATE =
	"tools/formal-verification/verification/aa01c3c4.production-mutants.ts";
export const AA01_ROSTER_PATH =
	"tools/formal-verification/verification/aa01c3c4.roster.ts";
export const AA01_PRODUCTION_ROSTER_PATH =
	"tools/formal-verification/verification/aa01c3c4.production-mutants.roster.ts";

/** Exact proof-layer mutation roster (M01–M20, M20b, M21). */
export const AA01_PROOF_MUTANT_IDS: readonly string[] = [
	"M01",
	"M02",
	"M03",
	"M04",
	"M05",
	"M06",
	"M07",
	"M08",
	"M09",
	"M10",
	"M11",
	"M12",
	"M13",
	"M14",
	"M15",
	"M16",
	"M17",
	"M18",
	"M19",
	"M20",
	"M20b",
	"M21",
];

export const AA01_PRODUCTION_MUTANT_IDS: readonly string[] =
	AA01C3C4_PRODUCTION_MUTANT_IDS;

export const AA01_EXTERNAL_GATES: readonly VtkAaExternalGateSpec[] = [
	{
		gateId: "formal-verify",
		gate: AA01_FORMAL_VERIFY_GATE,
		receiptName: "formal-verify-receipt.txt",
		evidenceEnv: "AA01_EVIDENCE_OUT",
		markers: [
			"AA01_FORMAL_VERIFY=PASS",
			`AA01_GATE=${AA01_FORMAL_VERIFY_GATE}`,
			`AA01_MODEL_SHA256=${AA01_MODEL_SHA}`,
			`AA01_DAFNY_VERSION=${AA01_DAFNY_VERSION}`,
			"AA01_VERIFY_EXIT=0",
			`AA01_VERIFIED=${AA01_VERIFIED}`,
			"AA01_ERRORS=0",
			"AA01_TIMEOUTS=0",
			"AA01_AUDIT_EXIT=0",
			"AA01_AUDIT_FINDINGS=0",
			"AA01_NO_BYPASS_STATIC_SCAN=CLEAN",
			`AA01_REQUIRED_LEMMAS=${AA01_REQUIRED_LEMMAS}`,
			"AA01_MISSING_LEMMAS=0",
			`AA01_REQUIRED_WITNESSES=${AA01_REQUIRED_WITNESSES}`,
			"AA01_MISSING_WITNESSES=0",
		],
		forbiddenKeys: ["FAILURE"],
	},
	{
		gateId: "proof-mutation",
		gate: AA01_PROOF_MUTANTS_GATE,
		receiptName: "proof-mutants-receipt.txt",
		evidenceEnv: "AA01_EVIDENCE_OUT",
		markers: [
			"AA01_PROOF_MUTATION_LAYER=PASS",
			`AA01_PROOF_GATE=${AA01_PROOF_MUTANTS_GATE}`,
			`AA01_PROOF_MODEL_SHA256=${AA01_MODEL_SHA}`,
			`AA01_PROOF_DAFNY_VERSION=${AA01_DAFNY_VERSION}`,
			`AA01_PROOF_MUTANT_IDS=${AA01_PROOF_MUTANT_IDS.join(",")}`,
			`AA01_PROOF_MUTANTS_KILLED=${AA01_PROOF_MUTANT_IDS.length}/${AA01_PROOF_MUTANT_IDS.length}`,
			`AA01_PROOF_BASELINE_VERIFIED=${AA01_VERIFIED}`,
			"AA01_PROOF_BASELINE_ERRORS=0",
			"AA01_PROOF_RESTORATION=PASS",
			`AA01_PROOF_RESTORED_SHA256=${AA01_MODEL_SHA}`,
		],
		forbiddenKeys: ["FAILURE"],
	},
	{
		gateId: "correspondence",
		gate: AA01_CORRESPONDENCE_GATE,
		receiptName: "correspondence-receipt.txt",
		evidenceEnv: "AA01C3C4_EVIDENCE_OUT",
		markers: [
			"AA01C3C4_CORRESPONDENCE=PASS",
			`AA01C3C4_MODEL_SHA256=${AA01_MODEL_SHA}`,
			`AA01C3C4_GATE=${AA01_CORRESPONDENCE_GATE}`,
			"AA01C3C4_VITEST_DEFAULT_EXIT=0",
			"AA01C3C4_VITEST_QUEUE_EXIT=0",
			"AA01C3C4_TESTS_FAILED=0",
			"AA01C3C4_TESTS_SKIPPED=0",
			"AA01C3C4_PAIRED_PROJECTION_EXIT=0",
			"AA01C3C4_PAIRED_PROJECTION=QUALIFIED",
			`AA01C3C4_REQUIRED_ROW_IDS=${[...AA01_REQUIRED_ROW_IDS].sort().join(",")}`,
			`AA01C3C4_REQUIRED_PASSED=${AA01_REQUIRED_ROW_IDS.length}/${AA01_REQUIRED_ROW_IDS.length}`,
			`AA01C3C4_ROW_TOTAL=${AA01_ROSTER_ROW_IDS.length}`,
		],
		forbiddenKeys: ["FAILURE"],
	},
	{
		gateId: "production-mutation",
		gate: AA01_PRODUCTION_MUTANTS_GATE,
		receiptName: "production-mutants-receipt.txt",
		evidenceEnv: "AA01C3C4_EVIDENCE_OUT",
		markers: [
			"AA01C3C4_PRODUCTION_MUTATION_LAYER=PASS",
			`AA01C3C4_PM_GATE=${AA01_PRODUCTION_MUTANTS_GATE}`,
			`AA01C3C4_PM_MODEL_SHA256=${AA01_MODEL_SHA}`,
			`AA01C3C4_PRODUCTION_MUTANT_IDS=${AA01C3C4_PRODUCTION_MUTANT_IDS.join(",")}`,
			`AA01C3C4_PRODUCTION_MUTANTS_KILLED=${AA01C3C4_PRODUCTION_MUTANT_IDS.length}/${AA01C3C4_PRODUCTION_MUTANT_IDS.length}`,
			`AA01C3C4_PRODUCTION_MUTANT_FAMILIES=${AA01C3C4_PRODUCTION_MUTANT_FAMILIES.join(",")}`,
		],
		forbiddenKeys: ["FAILURE"],
	},
];

export const VTK_AA_01_TARGET: VtkAaTargetSpec = {
	targetId: "vtk-aa-01-auto-approval-authority",
	model: AA01_MODEL,
	modelSha256: AA01_MODEL_SHA,
	expectedVerified: AA01_VERIFIED,
	dafnyVersion: AA01_DAFNY_VERSION,
	requiredLemmas: AA01_REQUIRED_LEMMAS,
	requiredWitnesses: AA01_REQUIRED_WITNESSES,
	forbidTokens: [
		"assume",
		"axiom",
		"{:verify false}",
		"{:axiom}",
		"decreases *",
	],
	requiredExternalGateIds: [
		"formal-verify",
		"proof-mutation",
		"correspondence",
		"production-mutation",
	],
	externalGates: AA01_EXTERNAL_GATES,
	proofMutantIds: AA01_PROOF_MUTANT_IDS,
	productionMutantIds: AA01_PRODUCTION_MUTANT_IDS,
	requiredRowIds: AA01_REQUIRED_ROW_IDS,
	rosterRowIds: AA01_ROSTER_ROW_IDS,
	bindingFiles: [
		AA01_MODEL,
		AA01_FORMAL_VERIFY_GATE,
		AA01_PROOF_MUTANTS_GATE,
		AA01_CORRESPONDENCE_GATE,
		AA01_PRODUCTION_MUTANTS_GATE,
		AA01_ROSTER_PATH,
		AA01_PRODUCTION_ROSTER_PATH,
		...AA01_ROSTER_SUITE_PATHS,
		"apps/vscode/src/sdk/sdk-tool-policies.ts",
		"apps/vscode/src/sdk/sdk-interaction-coordinator.ts",
		"apps/vscode/src/sdk/approval-request-identity.ts",
		"tools/formal-verification/gate/vtk-qualify.ts",
		"tools/formal-verification/gate/kernels.ts",
	],
};

// ---------------------------------------------------------------------------
// ACT-CLINEMM-OPD-01-C5 — CANONICAL REGISTRATION of the OPD BACKEND target
// (`opd01-canonical-adversarial-gate`).
//
// The OPD backend is NOT an `lsc`-translated TypeScript overlay: its verified
// artifacts are TWO committed hand-written Dafny state-machine models (C3-C3
// `opd01c3c3.terminal-application-authority.dfy` 70 verified, and C8
// `opd01c3c8.terminal-admission-atomicity.dfy` 32 verified). The native gate
// verifies BOTH models + audits BOTH + rejects the 13 semantic mutants ONCE,
// then runs the versioned successor CORRESPONDENCE driver (which statically
// imports the compiled @cline dist) AFTER a fresh AFV receipt on the committed
// subject. The logical OPD kernel verdict is the AND of every one of those
// layers — one authoritative target, not a direct manual runner.
//
// Registration is fail-closed: a missing layer, a missing/tampered manifest, a
// stale artifact, a missing/duplicate/skipped/substituted witness or a failed
// child exit is a FAILURE, never a skip or a silent pass.
// ---------------------------------------------------------------------------

export interface OpdModelSpec {
	/** Stable identity used in receipts. */
	readonly id: string;
	/** Repository-relative committed Dafny model. */
	readonly path: string;
	/** Frozen SHA-256 of the model (source-bound; the certified artifact). */
	readonly sha256: string;
	/** Frozen exact verified-declaration count. */
	readonly expectedVerified: number;
}

export interface OpdExternalGateSpec {
	readonly gateId: "correspondence";
	readonly gate: string;
	readonly receiptName: string;
	/** EXACT `KEY=VALUE` lines that must be present, parsed as exact key/value. */
	readonly markers: readonly string[];
	/** Exact keys that must NEVER appear in a PASS receipt. */
	readonly forbiddenKeys?: readonly string[];
}

export interface OpdTargetSpec {
	readonly targetId: string;
	/** The two frozen Dafny models that MUST both verify (never one-includes-other). */
	readonly models: readonly OpdModelSpec[];
	/** The independent resolver oracle (shared by CORP rows). */
	readonly oracle: string;
	readonly oracleSha256: string;
	/** The versioned successor correspondence driver (imports compiled dist). */
	readonly driver: string;
	/** The frozen exact 33-witness roster + validator. */
	readonly roster: string;
	/** The shared A02 source-admission validator (no dist import). */
	readonly admission: string;
	/** The versioned source-bound manifest. */
	readonly manifest: string;
	/** The dedicated Vitest route whose AFV freshness is admitted pre-import. */
	readonly afvRoute: string;
	/** The AFV specifier set (selected compiled @cline artifacts). */
	readonly afvSpecifiers: readonly string[];
	/** The 13 semantic mutant ids (C3-C3 M1–M10 + C8 M1–M3). */
	readonly mutantIds: readonly string[];
	/** Repository-relative mutant directory. */
	readonly mutantDir: string;
	/** Static no-bypass tokens forbidden in both models. */
	readonly forbidTokens: readonly string[];
	/** Expected CORP independent-oracle row cardinality (cross-check only). */
	readonly expectedCorpRows: number;
	/** Expected production-seam witness cardinality (33). */
	readonly expectedSeamWitnesses: number;
	readonly externalGates: readonly OpdExternalGateSpec[];
	readonly bindingFiles: readonly string[];
}

const OPD_HERE = "tools/formal-verification/verification";
const OPD_MODEL_C3C3_SHA =
	"f0cda86b215235009b44e621540452b50eea60f7c4f5626d30a3299e201dddcd";
const OPD_MODEL_C8_SHA =
	"f3eee91e0e6e3257877b444287dc6c32e2a7c3b6b569897c1274bd1e3cbf6905";
const OPD_ORACLE_SHA =
	"25cbe6ac5300dd6a2ac6c6029de0b4a572ddabd46dd2edd939da73b68142219d";
const OPD_MODEL_C3C3_VERIFIED = 70;
const OPD_MODEL_C8_VERIFIED = 32;
// ACT-CLINEMM-OPD-01-A02-SOURCE-ADMISSION-SUCCESSOR-QUALIFICATION-01 — the
// successor model (P1-P6) is verified fresh alongside the two frozen predecessor
// models; its frozen sha256 and exact verification count are bound here.
const OPD_MODEL_C5C5_SHA =
	"bb4a4dc39c1f40053a193c6b2dfa5d4ef8a6d01b47968c656d7ffaedd3a672d9";
const OPD_MODEL_C5C5_VERIFIED = 61;
// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 — the C13 closure is registered
// alongside the incumbent models WITHOUT replacing any of them. The frozen C10
// composed-owner-lifecycle model and the VERSIONED C13 successor harness
// (opd01c9c1c13.harness.dfy, which re-includes C10 byte-exact and emits the ten
// corrected C11 rows) are bound here by their current SHA-256 and the exact
// verified-declaration counts observed on the qualified subject (22 and 9).
// Qualification-only target metadata; no production surface.
const OPD_MODEL_C10_SHA =
	"090c498e09bf0ec175b692254f8d3b7c305086ad5274050bcc6cd4d53d8a263f";
const OPD_MODEL_C10_VERIFIED = 22;
const OPD_MODEL_C13_SHA =
	"6a8ded5598f80036a5ea3c5caba663d068a073b439dc19b0898a8a0fd59e8cc4";
const OPD_MODEL_C13_VERIFIED = 9;
export const OPD_CORP_ROW_COUNT = 27;
export const OPD_SEAM_WITNESS_COUNT = 33;
export const OPD_C5C5_ROW_COUNT = 21;
export const OPD_C5C5_CONTROL_COUNT = 8;
export const OPD_MUTANT_IDS: readonly string[] = [
	"c3c3_m1",
	"c3c3_m2",
	"c3c3_m3",
	"c3c3_m4",
	"c3c3_m5",
	"c3c3_m6",
	"c3c3_m7",
	"c3c3_m8",
	"c3c3_m9",
	"c3c3_m10",
	"c8_m1",
	"c8_m2",
	"c8_m3",
	"c5c5_m1",
	"c5c5_m2",
	"c5c5_m3",
	"c5c5_m4",
	"c5c5_m5",
	"c5c5_m6",
	"c5c5_m7",
	"c5c5_m8",
	"c5c5_m9",
	"c5c5_m10",
	"c5c5_m11",
	"c5c5_m12",
];
// ACT-CLINEMM-OPD-01-A02-SOURCE-ADMISSION-SUCCESSOR-QUALIFICATION-01 — versioned
// successor manifest. The C5-C1 … C5-C4 manifests are preserved byte-exact. The
// C5-C5 successor binds the genuine OPD-owned production delta (C8-C1 + C8-C1-C1
// in sdk-session-event-coordinator.ts), the NEW dependency module those bytes
// consume (terminal-occurrence-attribution.ts), the successor proof/harness
// (model, oracle, driver) and the 12 successor semantic mutants.
export const OPD_MANIFEST = `${OPD_HERE}/opd01c5c5.correspondence.manifest.json`;
export const OPD_IDENTITY_SETS = `${OPD_HERE}/opd01c5.identity-sets.ts`;
export const OPD_DRIVER = `${OPD_HERE}/opd01c5.formal-verify.ts`;
export const OPD_ROSTER = `${OPD_HERE}/opd01c5.witness.roster.ts`;
export const OPD_ADMISSION = `${OPD_HERE}/opd01c5.source-admission.ts`;
export const OPD_AFV_ROUTE = "apps/vscode/vitest.config.opd01c3c9.ts";

export const OPD_TARGET: OpdTargetSpec = {
	targetId: "opd01-canonical-adversarial-gate",
	models: [
		{
			id: "c3c3",
			path: `${OPD_HERE}/opd01c3c3.terminal-application-authority.dfy`,
			sha256: OPD_MODEL_C3C3_SHA,
			expectedVerified: OPD_MODEL_C3C3_VERIFIED,
		},
		{
			id: "c8",
			path: `${OPD_HERE}/opd01c3c8.terminal-admission-atomicity.dfy`,
			sha256: OPD_MODEL_C8_SHA,
			expectedVerified: OPD_MODEL_C8_VERIFIED,
		},
		{
			id: "c5c5",
			path: `${OPD_HERE}/opd01c5c5.source-admission-successor.dfy`,
			sha256: OPD_MODEL_C5C5_SHA,
			expectedVerified: OPD_MODEL_C5C5_VERIFIED,
		},
		// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 — the C13 closure. Both are
		// verified fresh by the gate with their pinned counts (22 / 9); the
		// successor harness re-includes C10 byte-exact. The incumbent c3c3, c8
		// and c5c5 entries above are preserved unchanged.
		{
			id: "c10",
			path: `${OPD_HERE}/opd01c9c1c10.composed-owner-lifecycle.dfy`,
			sha256: OPD_MODEL_C10_SHA,
			expectedVerified: OPD_MODEL_C10_VERIFIED,
		},
		{
			id: "c13",
			path: `${OPD_HERE}/opd01c9c1c13.harness.dfy`,
			sha256: OPD_MODEL_C13_SHA,
			expectedVerified: OPD_MODEL_C13_VERIFIED,
		},
	],
	oracle: `${OPD_HERE}/opd01c3c3.oracle.ts`,
	oracleSha256: OPD_ORACLE_SHA,
	driver: OPD_DRIVER,
	roster: OPD_ROSTER,
	admission: OPD_ADMISSION,
	manifest: OPD_MANIFEST,
	afvRoute: OPD_AFV_ROUTE,
	afvSpecifiers: [
		"@cline/shared",
		"@cline/llms",
		"@cline/agents",
		"@cline/core",
	],
	mutantIds: OPD_MUTANT_IDS,
	mutantDir: `${OPD_HERE}/mutants`,
	forbidTokens: [
		"assume",
		"axiom",
		"{:verify false}",
		"{:axiom}",
		"decreases *",
	],
	expectedCorpRows: OPD_CORP_ROW_COUNT,
	expectedSeamWitnesses: OPD_SEAM_WITNESS_COUNT,
	externalGates: [
		{
			gateId: "correspondence",
			gate: OPD_DRIVER,
			receiptName: "opd-correspondence-receipt.txt",
			markers: [
				"OPD_C5_CORRESPONDENCE=PASS",
				"A02_MISMATCHES=0",
				"A02_MALFORMED=0",
				"A02_MISSING=0",
				"A02_EXTRA=0",
				"A02_DUPLICATE=0",
				"CORP_RESULT=PASS",
				`CORP_ROWS_EXPECTED=${OPD_CORP_ROW_COUNT}`,
				`CORP_ROWS_PASSED=${OPD_CORP_ROW_COUNT}`,
				"SEAM_RESULT=PASS",
				`SEAM_WITNESSES_EXPECTED=${OPD_SEAM_WITNESS_COUNT}`,
				`SEAM_WITNESSES_MATCHED=${OPD_SEAM_WITNESS_COUNT}`,
				"SEAM_VITEST_EXIT=0",
				// ACT-CLINEMM-OPD-01-A02-SOURCE-ADMISSION-SUCCESSOR-QUALIFICATION-01 —
				// the successor correspondence rows (expected from the verified model,
				// observed at the real production seams) and its perturbation controls.
				"C5C5_RESULT=PASS",
				"C5C5_ROWS_RESULT=PASS",
				`C5C5_ROWS_EXPECTED=${OPD_C5C5_ROW_COUNT}`,
				`C5C5_ROWS_PASSED=${OPD_C5C5_ROW_COUNT}`,
				"C5C5_CONTROLS_RESULT=PASS",
				`C5C5_CONTROLS_EXPECTED=${OPD_C5C5_CONTROL_COUNT}`,
				`C5C5_CONTROLS_REJECTED=${OPD_C5C5_CONTROL_COUNT}`,
				`GATE=${OPD_DRIVER}`,
			],
			forbiddenKeys: ["FAILURE"],
		},
	],
	bindingFiles: [
		`${OPD_HERE}/opd01c3c3.terminal-application-authority.dfy`,
		`${OPD_HERE}/opd01c3c8.terminal-admission-atomicity.dfy`,
		`${OPD_HERE}/opd01c5c5.source-admission-successor.dfy`,
		`${OPD_HERE}/opd01c5c5.oracle.ts`,
		`${OPD_HERE}/opd01c5c5.correspondence.ts`,
		`${OPD_HERE}/opd01c3c3.oracle.ts`,
		OPD_DRIVER,
		OPD_ROSTER,
		OPD_ADMISSION,
		OPD_IDENTITY_SETS,
		OPD_MANIFEST,
		"apps/vscode/src/sdk/__tests__/opd01c3c9.frozen-subject-correspondence.test.ts",
		"tools/formal-verification/gate/vtk-qualify.ts",
		"tools/formal-verification/gate/kernels.ts",
	],
};

// ACT-CLINEMM-OPD-02-C7 W4 — ADDITIVE VERSIONED SUCCESSOR TARGET.
//
// `OPD_TARGET` above is preserved BYTE-EXACT: it still binds the frozen C5-C5
// manifest, which on the current committed subject is RED with nine integrated
// production-delta mismatches (adjudicated in the C7 w4 mismatch map). This
// successor target binds the CURRENT committed bytes through the C7 successor
// manifest + successor admission and — crucially — uses the SHARED W1b trusted
// dispatcher (`opd02c7.trusted-invocation.ts`) through its native phase driver
// as its external gate, so a native run actually EXECUTES the same qualifying
// invocation rather than reading a recorded local GREEN or calling the older
// C4 route.
export const OPD_C7_TARGET: OpdTargetSpec = {
	targetId: "opd02c7-canonical-adversarial-gate",
	// The five frozen models stay byte-exact and are still verified/audited.
	models: OPD_TARGET.models,
	oracle: OPD_TARGET.oracle,
	oracleSha256: OPD_TARGET.oracleSha256,
	driver: `${OPD_HERE}/opd02c7.native-phase.ts`,
	roster: `${OPD_HERE}/opd02c7.conserved-roster.ts`,
	admission: `${OPD_HERE}/opd02c7.source-admission.ts`,
	manifest: `${OPD_HERE}/opd02c7.correspondence.manifest.json`,
	afvRoute: OPD_AFV_ROUTE,
	afvSpecifiers: OPD_TARGET.afvSpecifiers,
	mutantIds: OPD_TARGET.mutantIds,
	mutantDir: OPD_TARGET.mutantDir,
	forbidTokens: OPD_TARGET.forbidTokens,
	expectedCorpRows: OPD_CORP_ROW_COUNT,
	expectedSeamWitnesses: OPD_SEAM_WITNESS_COUNT,
	externalGates: [
		// ACT-CLINEMM-OPD-02-C7 W4 — WHY THE FROZEN C5C5 CORRESPONDENCE GATE IS NOT
		// REQUIRED HERE (observed, not assumed). Running the real native gate with
		// the retained incumbent gate produced `CORP_ROWS_FAILED: B01b, B01i, B01q,
		// D02b`: the frozen corpus expects the PRE-OPD-02 pause semantics
		// (`execution_stagnation_exhausted` borrowable from an applied terminal plus
		// a writer). The integrated OPD-02 typed pause authority (commit 519eba85c)
		// deliberately makes absent / duplicated / foreign request evidence yield the
		// specific `no_matching_applied_terminal` diagnosis fault, which the
		// incumbent production suite asserts outright
		// (opd02.w3-conservation-matrix.test.ts F5/F6). Those four rows are therefore
		// SUPERSEDED PREDECESSOR EXPECTATIONS, not a new defect — full adjudication:
		// `.factory/evidence/ACT-CLINEMM-OPD-02-C7-.../w4/c5c5-four-row-adjudication.md`.
		// The inherited gate is preserved byte-exact in OPD_TARGET and stays
		// reachable; the successor correspondence authority is the SHARED W1b
		// dispatcher executed by the C7 native phase below.
		{
			gateId: "c7-native-phase",
			gate: `${OPD_HERE}/opd02c7.native-phase.ts`,
			receiptName: "opd02c7-native-phase-receipt.txt",
			markers: [
				"OPD_C7_NATIVE_PHASE=PASS",
				"OPD_C7_VERDICT=ADMITTED_GREEN",
				"OPD_C7_QUALIFYING=true",
				"OPD_C7_COMPARE_DISPATCHES=1",
				"OPD_C7_OBSERVED_ACQUISITIONS=1",
				"OPD_C7_FAILURES=0",
			],
			forbiddenKeys: ["OPD_C7_FAILURE"],
		},
	],
	bindingFiles: [
		...OPD_TARGET.bindingFiles,
		`${OPD_HERE}/opd02c7.trusted-invocation.ts`,
		`${OPD_HERE}/opd02c7.native-phase.ts`,
		`${OPD_HERE}/opd02c7.source-admission.ts`,
		`${OPD_HERE}/opd02c7.correspondence.manifest.json`,
		`${OPD_HERE}/opd02c7.conserved-roster.ts`,
	],
};
