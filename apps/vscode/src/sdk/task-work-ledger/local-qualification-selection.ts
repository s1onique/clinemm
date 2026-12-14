/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01, W4) —
 * THE HOST-DECLARED CHECK THE OPERATOR CAN SELECT.
 *
 * `activation-policy.ts` resolves the operator's SELECTION (a closed catalog
 * identity, read from `CLINEMM_TWL_LOCAL_QUALIFICATION`). This module turns that
 * selection into the host-capability CHECK the attach seam consumes.
 *
 * WHY IT IS A SEPARATE MODULE: the policy module must stay free of producer
 * dependencies, and the producer module must stay free of policy. This is the
 * one place that composes them, and it composes nothing else.
 *
 * WHAT IT CANNOT DO:
 *   - it never reads an executable, argv, working directory or deadline from the
 *     environment: every field is HOST data from the catalog below;
 *   - it never establishes the task REQUIREMENT (that stays the operator's own
 *     `CLINEMM_TWL_EXECUTABLE_QUALIFICATION` mandate);
 *   - it returns `undefined` whenever the selected check cannot be declared at
 *     all (no Bun runtime on this host), which leaves the qualification unproven
 *     — the truthful state — rather than substituting another command.
 */

import { accessSync, constants, existsSync } from "node:fs"
import path from "node:path"

import { type FeatureProfile, toFeatureProfile } from "../dogfood-feature-profile"
import { resolveClineMmRuntimeProfile } from "../dogfood-runtime-profile"
import {
	readExecutableQualificationEnvironmentOverride,
	readLocalQualificationSelectionOverride,
	resolveLocalQualificationSelection,
	TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR,
} from "./activation-policy"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED, TWL_QUALIFICATION_NONE, type TWLQualificationRequirement } from "./contracts"
import {
	declareAuthorizedLocalCheck,
	type TWLAuthorizedLocalCheck,
	type TWLLocalAssuranceRequirement,
} from "./local-working-copy-qualification"

/** The contract the attach seam consumes. */
export interface TWLLocalQualificationContractSetting {
	readonly check: TWLAuthorizedLocalCheck
	readonly requiredAssurance: TWLLocalAssuranceRequirement
}

/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01-C1 (LQRA-01-C1,
 * AMENDMENT A1) — ONE HOST-OWNED CHECK CATALOG ENTRY.
 *
 * ClineMM is routinely used against repositories OTHER than ClineMM itself, so
 * an automatic qualification default must never run the ClineMM-specific
 * `repository-hygiene` check against an arbitrary repository. Applicability is
 * decided by the HOST-OWNED catalog: the artifacts that must be present for the
 * check to be meaningful in a workspace root.
 *
 * WHY THESE MARKERS AND NOT A TEST-DISCOVERY HEURISTIC: `applicableArtifacts`
 * names the check's OWN artifact (`factory/scripts/repository-hygiene.test.ts`,
 * which the check executes) and the ledger host module that defines it. Neither
 * `Makefile`, `package.json`, a `test` directory nor any other generic layout
 * signal authorizes a command here: a repository that merely looks testable gets
 * NO check and therefore NO automatic requirement.
 */
interface TWLLocalQualificationCatalogEntry {
	readonly checkId: typeof TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR
	readonly requiredAssurance: TWLLocalAssuranceRequirement
	/** Workspace-relative HOST artifacts that make this check applicable. */
	readonly applicableArtifacts: readonly string[]
	readonly argv: readonly string[]
	readonly cwdRelative: string
	readonly executionDeadlineMs: number
	readonly successCriterion: "exit_status_zero"
	readonly relevantPaths: readonly string[]
	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1-A1 (DEV-04-C1-A1,
	 * W2) — THE TRUSTED ORACLE OF THIS CHECK.
	 *
	 * The file whose BYTES define what "passes" means for this check. When the
	 * check is promoted to a host-authorized executable OBLIGATION
	 * (`executableObligation`), this digest is part of the authorized
	 * definition, so a substituted check can never qualify a subject. It is
	 * host catalog data: the environment can select an entry, never supply the
	 * expectation.
	 */
	readonly oracleRelativePath: string
}

/**
 * The CLOSED catalog of host-declared local checks.
 *
 * Every field is host data. The operator's environment can only CHOOSE among
 * these entries — it can never supply an executable, an argv, a working
 * directory or a deadline.
 */
export const TWL_LOCAL_QUALIFICATION_CATALOG: readonly TWLLocalQualificationCatalogEntry[] = [
	{
		checkId: TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR,
		requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		applicableArtifacts: [
			"factory/scripts/repository-hygiene.test.ts",
			"apps/vscode/src/sdk/task-work-ledger/activation-policy.ts",
		],
		argv: ["test", "./factory/scripts/repository-hygiene.test.ts"],
		cwdRelative: "",
		executionDeadlineMs: 180_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["factory/scripts"],
		oracleRelativePath: "factory/scripts/repository-hygiene.test.ts",
	},
]

/** The Bun runtime this host can actually execute a repository gate with. */
export function resolveBunExecutable(): string | null {
	if (path.basename(process.execPath).toLowerCase().includes("bun")) return process.execPath
	for (const directory of (process.env.PATH ?? "").split(path.delimiter)) {
		if (directory.length === 0) continue
		const candidate = path.join(directory, process.platform === "win32" ? "bun.exe" : "bun")
		try {
			accessSync(candidate, constants.X_OK)
			return candidate
		} catch {
			// keep looking
		}
	}
	return null
}

/**
 * Whether one workspace root carries every HOST artifact the entry requires.
 *
 * A root that is blank, missing, or missing ANY marker is not applicable. That
 * is the fail-closed direction: no marker means no check and no automatic
 * requirement.
 */
function repositoryCarriesEntry(root: string | undefined, entry: TWLLocalQualificationCatalogEntry): boolean {
	if (typeof root !== "string") return false
	const trimmed = root.trim()
	if (trimmed.length === 0) return false
	for (const artifact of entry.applicableArtifacts) {
		if (!existsSync(path.join(trimmed, artifact))) return false
	}
	return true
}

/** The catalog entry applicable to the ACTUAL workspace, if any. */
export function findApplicableLocalQualificationCheck(
	workspaceRoots: readonly string[] | undefined,
): TWLLocalQualificationCatalogEntry | undefined {
	if (workspaceRoots === undefined || workspaceRoots.length === 0) return undefined
	for (const entry of TWL_LOCAL_QUALIFICATION_CATALOG) {
		for (const root of workspaceRoots) {
			if (repositoryCarriesEntry(root, entry)) return entry
		}
	}
	return undefined
}

/**
 * ACT-CLINEMM-DOGFOOD-ENGINEERING-CARRIER-ACTIVATION-01 (DECA-01, W1/W2) — THE
 * HOST-OWNED QUALIFIED DOGFOOD ENGINEERING SCOPE.
 *
 * WHY THIS EXISTS. The ledger CARRIER is the only carrier a task qualification
 * requirement can live in (EQI-03), so the carrier is what makes a task an
 * eligible engineering task. Before DECA-01 the carrier could be established in
 * exactly two ways: an explicit `CLINEMM_TASK_WORK_LEDGER` switch, or a
 * MODEL-SPECIFIC default (`MODEL_EXECUTION_DEFAULTS`, which today covers only
 * the MiniMax M3.1 Flash routings). An ordinary dogfood launch therefore
 * depended on which model the operator happened to be running — an incidental
 * identity deciding whether the qualified control plane exists at all.
 *
 * WHAT DECIDES THE SCOPE. Host data only, and NOTHING about the model:
 *
 *   1. the launcher-owned runtime profile must be `dogfood` (`stable` keeps the
 *      incumbent behaviour exactly — `stable_profile`), and
 *   2. the ACTUAL workspace must carry the host-owned engineering artifacts the
 *      closed check catalog declares (`repository_not_applicable` otherwise).
 *
 * WHY THE WORKSPACE AND NOT AN INTENT CLASSIFIER. The ACT forbids inventing an
 * LLM-based intent classifier, and ClineMM is routinely used against
 * repositories other than itself. The applicability signal is the SAME closed,
 * host-owned catalog the qualification check itself uses — its own artifact
 * (`factory/scripts/repository-hygiene.test.ts`) and the ledger host module that
 * defines it. No `Makefile`, `package.json`, `test` directory or other generic
 * layout signal authorizes anything here, so an unrelated repository is outside
 * the scope and receives no ClineMM-specific control plane, check or requirement.
 *
 * WHAT IT DOES NOT GRANT. It returns a SCOPE decision, never an authority: it
 * does not authorize semantic attestation, it does not create a qualification
 * requirement, it selects no check, it grants no sandbox permission and it makes
 * no resource grant. Those remain their own independent channels.
 */
export type TWLDogfoodEngineeringScopeSource =
	/** Dogfood profile AND the actual workspace carries the host-owned artifacts. */
	| "dogfood_applicable_workspace"
	/** The stable profile never establishes the carrier automatically. */
	| "stable_profile"
	/** Dogfood profile, but this workspace carries no host-owned engineering artifact. */
	| "repository_not_applicable"

/** One resolved scope decision, with its provenance. */
export interface TWLDogfoodEngineeringScopeDecision {
	readonly eligible: boolean
	readonly source: TWLDogfoodEngineeringScopeSource
}

/** The trusted host inputs for the scope decision. */
export interface TWLDogfoodEngineeringScopeInput {
	/** The ACTUAL workspace roots of this activation. */
	readonly workspaceRoots?: readonly string[] | undefined
	/** The active feature profile; resolved from the runtime-profile authority when omitted. */
	readonly profile?: FeatureProfile | undefined
	/** The environment to read; `process.env` when omitted. */
	readonly env?: NodeJS.ProcessEnv | undefined
}

/**
 * Resolve the qualified dogfood engineering scope for one activation.
 *
 * Pure apart from two read-only filesystem probes and the read-only profile
 * read. It NEVER reads a provider id, a model id or a model default, which is
 * what makes the resulting carrier model-independent.
 */
export function resolveDogfoodEngineeringScope(input: TWLDogfoodEngineeringScopeInput = {}): TWLDogfoodEngineeringScopeDecision {
	const env = input.env ?? process.env
	const profile = input.profile ?? toFeatureProfile(resolveClineMmRuntimeProfile(env))
	if (profile !== "dogfood") return { eligible: false, source: "stable_profile" }
	if (findApplicableLocalQualificationCheck(input.workspaceRoots) === undefined) {
		return { eligible: false, source: "repository_not_applicable" }
	}
	return { eligible: true, source: "dogfood_applicable_workspace" }
}

/** Declare the host-authorised check contract for one applicable entry. */
function declareContract(entry: TWLLocalQualificationCatalogEntry): TWLLocalQualificationContractSetting | undefined {
	const executable = resolveBunExecutable()
	// NO BUN RUNTIME IS NOT A SUBSTITUTION OPPORTUNITY: the selected check cannot
	// be declared, so no contract exists and the qualification stays unproven.
	if (executable === null) return undefined
	return {
		check: declareAuthorizedLocalCheck({
			checkId: entry.checkId,
			executable,
			argv: [...entry.argv],
			cwdRelative: entry.cwdRelative,
			executionDeadlineMs: entry.executionDeadlineMs,
			successCriterion: entry.successCriterion,
			relevantPaths: [...entry.relevantPaths],
		}),
		requiredAssurance: entry.requiredAssurance,
	}
}

/**
 * Resolve the HOST-AUTHORIZED local qualification contract the operator
 * selected, or `undefined` when nothing was selected or nothing can be declared.
 *
 * PRESERVED for the incumbent explicit-only caller: it reads the OPERATOR's
 * selection alone and applies NO profile default. LQRA-01-C1/A1's default
 * activation is composed by `resolveLocalQualificationActivation`, which is the
 * production attach path's single decision.
 */
export function resolveAuthorizedLocalQualificationContract(
	env: NodeJS.ProcessEnv = process.env,
): TWLLocalQualificationContractSetting | undefined {
	if (resolveLocalQualificationSelection(env).selection === "none") return undefined
	const entry = TWL_LOCAL_QUALIFICATION_CATALOG.find(
		(candidate) => candidate.checkId === TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR,
	)
	return entry === undefined ? undefined : declareContract(entry)
}

/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01-C1 (LQRA-01-C1,
 * AMENDMENT A1) — WHERE THE ACTIVATION DECISION CAME FROM.
 *
 * The union is CLOSED and every member names a DIFFERENT reason, so an
 * observation of "not required" can never hide WHY.
 */
export type TWLLocalQualificationActivationSource =
	/** The operator explicitly disabled the qualification requirement. */
	| "explicit_operator_disable"
	/** The operator explicitly opted OUT of a local selection. */
	| "explicit_operator_opt_out"
	/** The operator explicitly selected the catalog check for this session. */
	| "explicit_operator_selection"
	/** The dogfood profile's default for an eligible ClineMM engineering task. */
	| "dogfood_profile_default"
	/** The stable profile's default: never automatic. */
	| "stable_profile_default"
	/** The dogfood profile applied, but the workspace has no applicable check. */
	| "repository_not_applicable"
	/** The dogfood profile applied, but this is not an eligible engineering task. */
	| "task_not_eligible"
	/** The dogfood default could not declare the check, so it imposed nothing. */
	| "check_not_declarable"

/** The composed activation decision: the REQUIREMENT and the CHECK travel together. */
export interface TWLLocalQualificationActivation {
	/** The task-level requirement to COMMIT at the identity boundary. */
	readonly requirement: TWLQualificationRequirement
	/** The authorized local check contract, when one could be declared. */
	readonly contract?: TWLLocalQualificationContractSetting
	/** Why this decision was taken. */
	readonly source: TWLLocalQualificationActivationSource
	/** A human-readable disclosure of the decision. */
	readonly detail: string
}

/** The trusted host inputs for composing the activation. */
export interface TWLLocalQualificationActivationInput {
	/** The ACTUAL workspace roots of this activation. */
	readonly workspaceRoots?: readonly string[] | undefined
	/**
	 * Whether the HOST established that THIS task is an eligible engineering
	 * task — i.e. the task work ledger is the committed carrier of its
	 * engineering state, the only carrier a qualification requirement can live
	 * in (EQI-03). A conversational task has no such carrier, so its incumbent
	 * behaviour is preserved exactly.
	 */
	readonly engineeringTaskEligible: boolean
	/** The active feature profile; resolved from the runtime-profile authority when omitted. */
	readonly profile?: FeatureProfile | undefined
	/** The environment to read; `process.env` when omitted. */
	readonly env?: NodeJS.ProcessEnv | undefined
}

/** The requirement the OPERATOR's own mandate establishes, with no default applied. */
function operatorRequirement(env: NodeJS.ProcessEnv): TWLQualificationRequirement {
	return readExecutableQualificationEnvironmentOverride(env) === true
		? TWL_QUALIFICATION_EXECUTABLE_REQUIRED
		: TWL_QUALIFICATION_NONE
}

/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01-C1 (LQRA-01-C1,
 * AMENDMENT A1) — COMPOSE THE REQUIREMENT **AND** THE CHECK.
 *
 * QAS-01 deliberately separates CAPABILITY, SELECTION and the MANDATORY
 * REQUIREMENT, so enabling only the check selector would be insufficient: the
 * host must also COMMIT the requirement. This is the ONE production composition
 * that does both, from the incumbent policy switches and the incumbent dogfood
 * feature profile — never from a new configuration framework.
 *
 * PRECEDENCE (frozen; every explicit operator act wins over a profile default):
 *
 *   1. `CLINEMM_TWL_EXECUTABLE_QUALIFICATION=0` — an explicit DISABLE of the
 *      requirement. Nothing is composed, in any profile.
 *   2. An explicit local selection override:
 *        - the catalog identity -> that check, when the ACTUAL workspace carries
 *          it. The REQUIREMENT stays the operator's own mandate (LQRA-01/W4
 *          established that and it is conserved); only the check is bound.
 *        - anything else (`none`) -> an explicit OPT-OUT: no automatic
 *          requirement and no automatic check.
 *   3. No explicit selection -> the PROFILE default:
 *        - stable -> never automatic (STABLE_DEFAULT_CHANGED=NO);
 *        - dogfood + eligible engineering task + applicable workspace ->
 *          REQUIREMENT **AND** check, automatically;
 *        - dogfood + non-applicable workspace -> no check and NO automatic
 *          requirement (a ClineMM-specific check is never run against an
 *          arbitrary repository);
 *        - dogfood + non-engineering task -> incumbent behaviour preserved.
 *
 * FAIL CLOSED IS AN EXPLICIT-MANDATE PROPERTY, NOT A DEFAULT PROPERTY. An
 * EXPLICIT requirement with no applicable check is never silently downgraded:
 * the requirement stays in force and the absence of a contract leaves completion
 * unqualified (the incumbent truthful outcome). An AUTOMATIC default that could
 * not declare its check imposes NO requirement, because a default must never
 * make ordinary completion impossible — and that is DISCLOSED here as
 * `check_not_declarable` rather than reported as a satisfied requirement.
 *
 * This function NEVER produces a qualification: it composes the requirement and
 * the authorized check. Execution, the receipt and the completion decision stay
 * with the incumbent producer and completion gate.
 */
export function resolveLocalQualificationActivation(
	input: TWLLocalQualificationActivationInput,
): TWLLocalQualificationActivation {
	const env = input.env ?? process.env
	const profile = input.profile ?? toFeatureProfile(resolveClineMmRuntimeProfile(env))

	// 1. An explicit operator DISABLE of the requirement wins over every default.
	if (readExecutableQualificationEnvironmentOverride(env) === false) {
		return {
			requirement: TWL_QUALIFICATION_NONE,
			source: "explicit_operator_disable",
			detail: "the operator explicitly disabled the executable-qualification requirement",
		}
	}

	// 2. An explicit local selection / opt-out is an operator act and is respected.
	const explicitSelection = readLocalQualificationSelectionOverride(env)
	if (explicitSelection === "none") {
		return {
			requirement: TWL_QUALIFICATION_NONE,
			source: "explicit_operator_opt_out",
			detail: "the operator explicitly opted out of a local qualification check",
		}
	}
	if (explicitSelection === TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR) {
		const selectedEntry = findApplicableLocalQualificationCheck(input.workspaceRoots)
		const selectedContract = selectedEntry === undefined ? undefined : declareContract(selectedEntry)
		return {
			requirement: operatorRequirement(env),
			...(selectedContract === undefined ? {} : { contract: selectedContract }),
			source: "explicit_operator_selection",
			detail:
				selectedContract === undefined
					? "the operator selected a host check this workspace cannot declare; the requirement stays the operator's own mandate and completion stays unqualified"
					: "the operator explicitly selected the host-authorized local check for this workspace",
		}
	}

	// 3. No explicit selection: the PROFILE default decides.
	if (profile !== "dogfood") {
		return {
			requirement: operatorRequirement(env),
			source: "stable_profile_default",
			detail: "the stable profile never activates local qualification automatically",
		}
	}
	if (!input.engineeringTaskEligible) {
		return {
			requirement: operatorRequirement(env),
			source: "task_not_eligible",
			detail: "this activation is not an eligible engineering task, so the dogfood default preserves incumbent behaviour",
		}
	}
	const defaultEntry = findApplicableLocalQualificationCheck(input.workspaceRoots)
	if (defaultEntry === undefined) {
		return {
			requirement: operatorRequirement(env),
			source: "repository_not_applicable",
			detail: "the workspace carries no host-authorized applicable check, so no ClineMM-specific check is imposed",
		}
	}
	const defaultContract = declareContract(defaultEntry)
	if (defaultContract === undefined) {
		return {
			requirement: operatorRequirement(env),
			source: "check_not_declarable",
			detail: "the host could not declare the applicable check, so the dogfood default imposed no requirement",
		}
	}
	return {
		requirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		contract: defaultContract,
		source: "dogfood_profile_default",
		detail: "the dogfood profile commits mandatory local qualification and binds the host-authorized check for this eligible ClineMM engineering task",
	}
}
