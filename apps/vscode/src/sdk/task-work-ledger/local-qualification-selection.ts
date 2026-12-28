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

import { createHash } from "node:crypto"
import { accessSync, constants, existsSync, readFileSync } from "node:fs"
import path from "node:path"

import { type FeatureProfile, toFeatureProfile } from "../dogfood-feature-profile"
import { resolveClineMmRuntimeProfile } from "../dogfood-runtime-profile"
import {
	readExecutableQualificationEnvironmentOverride,
	readLocalQualificationSelectionOverride,
	resolveLocalQualificationSelection,
	TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR,
	TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR,
} from "./activation-policy"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED, TWL_QUALIFICATION_NONE, type TWLQualificationRequirement } from "./contracts"
import {
	declareAuthorizedLocalCheck,
	type TWLAuthorizedLocalCheck,
	type TWLAuthorizedOracleIdentity,
	type TWLLocalAssuranceRequirement,
} from "./local-working-copy-qualification"
import {
	policyClosureConservedExactly,
	type TWLOperatorAuthorizedPredicateIdentity,
} from "./operator-authorized-verification-pack"
import { isEngineeringTaskApplicability, type TWLTaskApplicabilityDecision } from "./task-applicability"
import {
	composeTrustedVerificationCatalog,
	TWL_RESERVED_SELECTION_IDENTITIES,
	type TWLTrustedVerificationCatalog,
	type TWLTrustedVerificationCatalogEntry,
} from "./trusted-verification-catalog"
import type { TWLVerificationPackRuntime } from "./verification-pack"
import CLINEMM_VERIFICATION_PACK from "./verification-packs/clinemm.verification-pack.json"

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
/**
 * ACT-CLINEMM-DEV-02B-02 (W1.2) — THE CLOSED SET OF HOST CATALOG IDENTITIES.
 *
 * Every member names ONE substantive engineering proposition the host knows how
 * to evaluate. The union is CLOSED: adding a member is a durable host-authority
 * change, and the ONLY way an identity enters it is a new catalog entry below
 * with its own authorized executable, argument vector, working directory,
 * deadline, subject scope and trusted oracle.
 */
export const TWL_LOCAL_QUALIFICATION_CATALOG_IDS = [
	TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR,
	TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR,
] as const

export type TWLLocalQualificationCatalogCheckId = (typeof TWL_LOCAL_QUALIFICATION_CATALOG_IDS)[number]

interface TWLLocalQualificationCatalogEntry {
	readonly checkId: TWLLocalQualificationCatalogCheckId
	/** The proposition this identity declares (upstream pack `description`). */
	readonly description: string
	readonly requiredAssurance: TWLLocalAssuranceRequirement
	/** Workspace-relative HOST artifacts that make this check applicable. */
	readonly applicableArtifacts: readonly string[]
	/** The HOST-RESOLVED runtime identity this predicate names (never a path). */
	readonly runtime: TWLVerificationPackRuntime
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
	/**
	 * ACT-CLINEMM-DEV-02C-02 (F94, W2.3) — THE HOST-DECLARED POLICY CLOSURE.
	 *
	 * The oracle pins what the invocation MEANS; these files decide what it
	 * EVALUATES. Both are host catalog data, both are bound to the obligation and
	 * both are re-verified against their live bytes before every execution, so a
	 * committed change to either can never be settled under the previous
	 * authorization.
	 */
	readonly verificationPolicyFiles: readonly string[]
}

/**
 * ACT-CLINEMM-VP-01 (W3/W3.2) — THE BUILT-IN PACK IS THE ONE AUTHORITATIVE
 * DEFINITION OF EACH MIGRATED PREDICATE.
 *
 * These entries used to be a hardcoded TypeScript literal. They are now a
 * COMPATIBILITY ADAPTER over the declarative, strictly validated built-in pack
 * (`./verification-packs/clinemm.verification-pack.json`), which is included in
 * the trusted extension build. There is exactly ONE authoritative definition per
 * predicate — the pack — and no second hardcoded production catalog survives.
 *
 * WHY A LOAD-TIME THROW. A built-in pack that cannot be validated is a defect in
 * the trusted HOST BUILD, not an operator condition: degrading to an empty or a
 * partial catalog would silently remove a mandatory capability, which is exactly
 * the contraction the ACT forbids. The failure is therefore loud, at module load,
 * and the permanent witness population proves the shipped pack is accepted.
 */
function toCatalogEntry(predicate: TWLTrustedVerificationCatalogEntry): TWLLocalQualificationCatalogEntry {
	// THE PACK IDENTITY IS THE CLOSED CATALOG IDENTITY. No pack namespace prefix
	// is added, so every committed receipt, definition digest and durable
	// authorization keeps exactly the identity it already had.
	//
	// ACT-CLINEMM-VP-02 (W1.2) — THIS IS NOW UNREACHABLE BY CONSTRUCTION. The
	// built-in composition declares the closed union as its ADMITTED IDENTITIES,
	// so an identity outside it refuses the WHOLE composition before this mapping
	// runs. The check is retained as a defensive invariant for the narrow type.
	if (!TWL_LOCAL_QUALIFICATION_CATALOG_IDS.includes(predicate.checkId as TWLLocalQualificationCatalogCheckId)) {
		throw new Error(
			`the trusted built-in verification pack declares "${predicate.checkId}", which is not a host catalog identity`,
		)
	}
	return Object.freeze({
		checkId: predicate.checkId as TWLLocalQualificationCatalogCheckId,
		description: predicate.description,
		requiredAssurance: predicate.requiredAssurance,
		applicableArtifacts: predicate.applicableArtifacts,
		runtime: predicate.runtime,
		argv: predicate.argv,
		cwdRelative: predicate.cwdRelative,
		executionDeadlineMs: predicate.executionDeadlineMs,
		successCriterion: predicate.successCriterion,
		relevantPaths: predicate.relevantPaths,
		oracleRelativePath: predicate.oracleRelativePath,
		verificationPolicyFiles: predicate.verificationPolicyFiles,
	})
}

/** The built-in pack population of THIS trusted host build (exactly one pack). */
const BUILTIN_VERIFICATION_PACKS: readonly unknown[] = [CLINEMM_VERIFICATION_PACK]

/**
 * ACT-CLINEMM-VP-02 (W1.2) — THE BUILT-IN CLINEMM COMPOSITION.
 *
 * Three facts are declared HERE, by the host build, and by nothing else:
 *
 *   INJECTED POPULATION  — the trusted pack VALUES of this build;
 *   ADMITTED IDENTITIES  — the closed union, so the incumbent identities are
 *                          still the only ones an incumbent caller can observe;
 *   REQUIRED IDENTITIES  — the SAME closed union. A shipped pack that is
 *                          individually valid but OMITS an incumbent identity
 *                          (say `extension-typecheck`) is now REFUSED instead of
 *                          silently shrinking the mandatory capability set.
 *                          This obligation exists ONLY here: an independent
 *                          catalog is never required to carry a ClineMM identity.
 */
const BUILTIN_CATALOG_COMPOSITION = composeTrustedVerificationCatalog({
	packs: BUILTIN_VERIFICATION_PACKS,
	admittedIdentities: TWL_LOCAL_QUALIFICATION_CATALOG_IDS,
	requiredIdentities: TWL_LOCAL_QUALIFICATION_CATALOG_IDS,
})

if (BUILTIN_CATALOG_COMPOSITION.kind !== "composed") {
	throw new Error(
		`the trusted built-in verification pack was refused: ${BUILTIN_CATALOG_COMPOSITION.reason}: ${BUILTIN_CATALOG_COMPOSITION.detail}`,
	)
}

/**
 * The built-in composed catalog, exposed so a witness can read the SAME object
 * the production adapter consumes.
 */
export const TWL_BUILTIN_TRUSTED_VERIFICATION_CATALOG: TWLTrustedVerificationCatalog = BUILTIN_CATALOG_COMPOSITION.catalog

/**
 * The CLOSED catalog of host-declared local checks, in DECLARED PACK ORDER.
 *
 * Every field is host data. The operator's environment can only CHOOSE among
 * these entries — it can never supply an executable, an argv, a working
 * directory or a deadline.
 */
export const TWL_LOCAL_QUALIFICATION_CATALOG: readonly TWLLocalQualificationCatalogEntry[] =
	TWL_BUILTIN_TRUSTED_VERIFICATION_CATALOG.entries.map(toCatalogEntry)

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
 * ACT-CLINEMM-VP-01 (W2.4/W4) — THE HOST-SIDE RUNTIME RESOLVER.
 *
 * A pack NAMES a runtime identity; it never supplies an executable. This is the
 * only place an identity becomes a path, and it is HOST code: the workspace, the
 * environment and the pack cannot widen the set. `null` means the runtime this
 * host was asked for is not available, which refuses the declaration (the
 * truthful unproven state) rather than substituting another command.
 */
const VERIFICATION_RUNTIME_RESOLVERS: Readonly<Record<TWLVerificationPackRuntime, () => string | null>> = {
	bun: resolveBunExecutable,
}

/** The executable path for one declared runtime identity, or `null` (refusal). */
export function resolveVerificationRuntime(runtime: TWLVerificationPackRuntime): string | null {
	return VERIFICATION_RUNTIME_RESOLVERS[runtime]()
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

/**
 * ACT-CLINEMM-VP-02 (W1.2) — the SAME applicability read over a GENERIC entry.
 *
 * Both entry shapes declare `applicableArtifacts`, so the rule is identical by
 * data shape rather than duplicated by identity: no marker, no check.
 */
function repositoryCarriesTrustedEntry(root: string | undefined, entry: TWLTrustedVerificationCatalogEntry): boolean {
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
 * ACT-CLINEMM-DEV-02B-02 (W1.5/W3.1) — EVERY catalog entry applicable to this
 * workspace, in CATALOG ORDER.
 *
 * WHY THIS EXISTS. `findApplicableLocalQualificationCheck` (conserved above,
 * unchanged) answers "the ONE check this workspace carries" and stops at the
 * first match. That singular answer is correct for the incumbent single-check
 * activation and is preserved exactly, but it cannot express a TRUSTED SET: with
 * two applicable entries it silently reports the first and hides the second.
 * Expanding the catalog alone therefore does NOT establish plural activation —
 * this function is the explicit answer to "which entries does the subject
 * actually carry".
 *
 * It is a pure applicability read. It authorizes nothing: selection, mandate and
 * commitment remain three separate decisions (W3.2).
 */
export function findApplicableLocalQualificationChecks(
	workspaceRoots: readonly string[] | undefined,
): readonly TWLLocalQualificationCatalogEntry[] {
	if (workspaceRoots === undefined || workspaceRoots.length === 0) return []
	const applicable: TWLLocalQualificationCatalogEntry[] = []
	for (const entry of TWL_LOCAL_QUALIFICATION_CATALOG) {
		if (workspaceRoots.some((root) => repositoryCarriesEntry(root, entry))) applicable.push(entry)
	}
	return applicable
}

/**
 * ACT-CLINEMM-VP-02 (W1.2) — THE GENERIC APPLICABILITY READ.
 *
 * The incumbent reader above is bound to the built-in catalog by construction;
 * this one answers the SAME question over a catalog the HOST injected. It is a
 * pure read and authorizes nothing, exactly like its incumbent sibling.
 *
 * A workspace with no marker, or any root missing ANY declared artifact, is not
 * applicable — the fail-closed direction is unchanged.
 */
export function findApplicableChecksInCatalog(
	catalog: TWLTrustedVerificationCatalog,
	workspaceRoots: readonly string[] | undefined,
): readonly TWLTrustedVerificationCatalogEntry[] {
	if (workspaceRoots === undefined || workspaceRoots.length === 0) return []
	const applicable: TWLTrustedVerificationCatalogEntry[] = []
	for (const entry of catalog.entries) {
		if (workspaceRoots.some((root) => repositoryCarriesTrustedEntry(root, entry))) applicable.push(entry)
	}
	return applicable
}

/** The root that actually carries one injected-catalog entry, if any. */
export function applicableRootForCheckInCatalog(
	workspaceRoots: readonly string[] | undefined,
	entry: TWLTrustedVerificationCatalogEntry,
): string | undefined {
	for (const root of workspaceRoots ?? []) {
		if (repositoryCarriesTrustedEntry(root, entry)) return root
	}
	return undefined
}

/**
 * ACT-CLINEMM-VP-02-C1 (W3) — THE TASK-LEVEL CONTRACT FOR AN ARBITRARY ADMITTED
 * ENTRY.
 *
 * Measured defect: a host-injected independent catalog could authorize mandatory
 * executable OBLIGATIONS, but no composition could declare the TASK-LEVEL
 * contract for one of its identities, because every contract declaration was
 * bound to the builtin closed catalog's entry type. Two genuine receipts then
 * left `TASK_QUALIFICATION` permanently unproven, so an independent project
 * could never reach qualified completion.
 *
 * The declaration is the SAME one the incumbent attach path uses
 * (`declareContract`): same shape, same oracle identity, same policy closure,
 * same refusal directions. Only the ENTRY it accepts is generalized — by DATA
 * SHAPE rather than by identity — so nothing is widened: the oracle must still
 * be readable inside the admitted working copy, the policy closure must still
 * resolve, and the runtime must still exist. An entry the workspace does not
 * carry, or whose expectation cannot be read, declares NOTHING.
 */
export function declareAuthorizedLocalQualificationContractForCatalogEntry(
	entry: TWLTrustedVerificationCatalogEntry,
	workspaceRoots: readonly string[] | undefined,
	approvedIdentity?: TWLOperatorAuthorizedPredicateIdentity,
): TWLLocalQualificationContractSetting | undefined {
	const root = applicableRootForCheckInCatalog(workspaceRoots, entry)
	if (root === undefined) return undefined
	return declareContract(entry, root, approvedIdentity)
}

/**
 * ACT-CLINEMM-DEV-02B-02 (W3.2/W3.3) — WHAT THE OPERATOR'S SELECTION ACTUALLY
 * SAYS, as one of FOUR distinct facts.
 *
 * The four are NOT interchangeable, and the predecessor conflated three of them
 * into `"none"`:
 *
 *   - `absent`            — nothing was selected. The incumbent composition
 *                            decides (the single applicable catalog entry).
 *   - `explicit_opt_out`  — the operator explicitly declined a local selection
 *                            (`0` / `off` / `false`, or any unrecognised single
 *                            token, which is the incumbent `readLocalQualificationSelectionOverride`
 *                            reading and is CONSERVED). Nothing is imposed.
 *   - `malformed`         — the value names a set that cannot be conserved: an
 *                            empty member, an UNKNOWN capability identity, or a
 *                            DUPLICATE one. Refusing is the fail-closed answer:
 *                            a malformed mandatory set must never silently
 *                            contract into the members that happened to parse.
 *   - `selected`          — a lawful, de-duplicated, catalog-ordered set.
 *
 * The accepted syntax is the incumbent variable with a comma-separated list of
 * closed catalog identities (`apps/vscode/src/sdk/task-work-ledger/activation-policy.ts`):
 *
 *   CLINEMM_TWL_LOCAL_QUALIFICATION=repository-hygiene,extension-typecheck
 *
 * A single identity keeps EXACTLY its incumbent meaning. The operator still
 * cannot supply an executable, an argument vector, a working directory or a
 * deadline: they may only NAME catalog entries.
 */
export type TWLLocalQualificationCapabilitySelection =
	| { readonly kind: "absent" }
	| { readonly kind: "explicit_opt_out"; readonly detail: string }
	| { readonly kind: "malformed"; readonly detail: string }
	| { readonly kind: "selected"; readonly checkIds: readonly TWLLocalQualificationCatalogCheckId[] }

/**
 * The falsy tokens the incumbent feature vocabulary already uses.
 *
 * ACT-CLINEMM-VP-02 (W1.3) — SINGLE-SOURCED. This is the SAME set the trusted
 * catalog composition uses to refuse an unaddressable predicate identity, so the
 * reader and the composer can never disagree about which identities exist.
 */
const SELECTION_FALSY_TOKENS: ReadonlySet<string> = new Set<string>(TWL_RESERVED_SELECTION_IDENTITIES)

/** Read the operator's capability SET selection, classified (never guessed). */
export function readLocalQualificationCapabilitySelection(
	env: NodeJS.ProcessEnv = process.env,
): TWLLocalQualificationCapabilitySelection {
	const raw = env.CLINEMM_TWL_LOCAL_QUALIFICATION
	if (typeof raw !== "string") return { kind: "absent" }
	const value = raw.trim().toLowerCase()
	if (value.length === 0) return { kind: "absent" }
	if (SELECTION_FALSY_TOKENS.has(value)) {
		return { kind: "explicit_opt_out", detail: "the operator explicitly opted out of a local qualification check" }
	}
	const declared = value.split(",").map((token) => token.trim())
	if (declared.some((token) => token.length === 0)) {
		return {
			kind: "malformed",
			detail: `the capability selection "${value}" carries an empty member, so the trusted set cannot be conserved`,
		}
	}
	const seen = new Set<TWLLocalQualificationCatalogCheckId>()
	for (const token of declared) {
		if (!TWL_LOCAL_QUALIFICATION_CATALOG_IDS.includes(token as TWLLocalQualificationCatalogCheckId)) {
			return {
				kind: "malformed",
				detail: `the capability selection names "${token}", which is not a host catalog identity, so the trusted set cannot be authorized`,
			}
		}
		const id = token as TWLLocalQualificationCatalogCheckId
		if (seen.has(id)) {
			return {
				kind: "malformed",
				detail: `the capability selection names "${id}" more than once, so the trusted set is ambiguous`,
			}
		}
		seen.add(id)
	}
	// CANONICAL ORDER: the selection is a SET, so two orderings of the same
	// identities must resolve to the same committed authorization set.
	const checkIds = TWL_LOCAL_QUALIFICATION_CATALOG_IDS.filter((id) => seen.has(id))
	return { kind: "selected", checkIds }
}

/**
 * ACT-CLINEMM-VP-02 (W1.2) — THE GENERIC CAPABILITY-SET READER.
 *
 * SAME classification, SAME normalization, SAME canonical ordering as the
 * incumbent reader above — the only difference is WHICH identities exist. It
 * answers over the ADMITTED CATALOG the host injected, so a fixture pack's own
 * identities are selectable through the real product selection path.
 *
 * This is where SELECTION_IDENTITY_UNAMBIGUITY is enforced: an identity is
 * compared AFTER the incumbent normalization, and the reserved selector values
 * (`0`, `off`, `false`) are classified as the incumbent OPT-OUT before any
 * identity is even considered — so an identity cannot shadow an opt-out.
 */
export type TWLTrustedCapabilitySelection =
	| { readonly kind: "absent" }
	| { readonly kind: "explicit_opt_out"; readonly detail: string }
	| { readonly kind: "malformed"; readonly detail: string }
	| { readonly kind: "selected"; readonly checkIds: readonly string[] }

/** Read the operator's capability SET selection over an INJECTED catalog. */
export function readCapabilitySelectionInCatalog(
	catalog: TWLTrustedVerificationCatalog,
	env: NodeJS.ProcessEnv = process.env,
): TWLTrustedCapabilitySelection {
	const raw = env.CLINEMM_TWL_LOCAL_QUALIFICATION
	if (typeof raw !== "string") return { kind: "absent" }
	const value = raw.trim().toLowerCase()
	if (value.length === 0) return { kind: "absent" }
	if (SELECTION_FALSY_TOKENS.has(value)) {
		return { kind: "explicit_opt_out", detail: "the operator explicitly opted out of a local qualification check" }
	}
	const declared = value.split(",").map((token) => token.trim())
	if (declared.some((token) => token.length === 0)) {
		return {
			kind: "malformed",
			detail: `the capability selection "${value}" carries an empty member, so the trusted set cannot be conserved`,
		}
	}
	const admitted = new Set(catalog.identities)
	const seen = new Set<string>()
	for (const token of declared) {
		if (!admitted.has(token)) {
			return {
				kind: "malformed",
				detail: `the capability selection names "${token}", which is not an identity of the admitted verification catalog, so the trusted set cannot be authorized`,
			}
		}
		if (seen.has(token)) {
			return {
				kind: "malformed",
				detail: `the capability selection names "${token}" more than once, so the trusted set is ambiguous`,
			}
		}
		seen.add(token)
	}
	return { kind: "selected", checkIds: catalog.identities.filter((id) => seen.has(id)) }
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

/**
 * ACT-CLINEMM-DEV-02C-03 (F115, W2.2) — THE LIVE IDENTITY OF ONE DECLARED POLICY
 * INPUT, read by the HOST at the declaration boundary.
 *
 * The catalog declares WHICH files define what this check evaluates. This reads
 * their bytes NOW, from the working copy the host already admitted, with lexical
 * containment, so the definition digest binds the authorized policy instead of
 * whatever the workspace happens to contain at verification time.
 *
 * `null` is a refusal, never an empty identity: an expectation the host cannot
 * read (absent, unreadable, absolute, or outside the working copy) is not an
 * authorization.
 */
function authorizedFileIdentity(workspaceRoot: string, relativePath: string): TWLAuthorizedOracleIdentity | null {
	const normalized = relativePath.replace(/\\/g, "/")
	if (normalized.length === 0 || path.isAbsolute(normalized)) return null
	const root = path.resolve(workspaceRoot)
	const candidate = path.resolve(root, normalized)
	const relative = path.relative(root, candidate)
	if (relative.startsWith("..") || path.isAbsolute(relative)) return null
	try {
		// THE PRODUCER'S OWN IDENTITY FORMAT: `digestWorkspaceFile` emits BARE HEX,
		// so a prefixed digest would never match and every execution would be
		// refused as `oracle_not_authorized`.
		return { relativePath: normalized, digest: createHash("sha256").update(readFileSync(candidate)).digest("hex") }
	} catch {
		return null
	}
}

/** The workspace root that actually carries this entry, if any. */
function applicableRootFor(
	workspaceRoots: readonly string[] | undefined,
	entry: TWLLocalQualificationCatalogEntry,
): string | undefined {
	for (const root of workspaceRoots ?? []) {
		if (repositoryCarriesEntry(root, entry)) return root
	}
	return undefined
}

/**
 * Declare the host-authorised check contract for one applicable entry.
 *
 * ACT-CLINEMM-DEV-02C-03 (F115, W2.2) — THE TASK-LEVEL PATH CARRIES THE SAME
 * AUTHORIZED POLICY AS THE INDIVIDUAL OBLIGATION PATH.
 *
 * Before this correction the declaration bound only the check's SHAPE
 * (executable, argv, cwd, deadline, success criterion, subject paths). The
 * catalog's own `oracleRelativePath` and `verificationPolicyFiles` — the inputs
 * that decide what the invocation MEANS and what it EVALUATES — were dropped on
 * this path, so the definition digest did not cover them and the producer's live
 * re-hash loop had nothing to compare. Measured: a committed compiler-policy
 * narrowing settled the TASK-LEVEL qualification as a genuine `pass` under a
 * definition digest identical to the authorized one.
 *
 * `workspaceRoot` is supplied by the caller from the root that actually carries
 * the entry. When it is absent (the legacy explicit-only caller, which has no
 * roots and is not on the production attach path) the incumbent single-file
 * behaviour is conserved EXACTLY — no oracle and no closure is declared, so
 * every incumbent digest is unchanged.
 */
function declareContract(
	entry: TWLTrustedVerificationCatalogEntry,
	workspaceRoot?: string,
	approvedIdentity?: TWLOperatorAuthorizedPredicateIdentity,
): TWLLocalQualificationContractSetting | undefined {
	const executable = resolveVerificationRuntime(entry.runtime)
	// NO BUN RUNTIME IS NOT A SUBSTITUTION OPPORTUNITY: the selected check cannot
	// be declared, so no contract exists and the qualification stays unproven.
	if (executable === null) return undefined

	let authorizedOracle: TWLAuthorizedOracleIdentity | undefined
	let authorizedPolicyFiles: readonly TWLAuthorizedOracleIdentity[] | undefined
	if (workspaceRoot !== undefined) {
		// ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3) — WITH AN OPERATOR APPROVAL
		// THE DECLARED IDENTITY IS THE APPROVED ONE, AND ONLY IF THE CURRENT
		// BYTES ARE THOSE BYTES.
		//
		// The incumbent read below answers "what do the current bytes hash to?",
		// which is exactly what makes a substituted oracle or policy file
		// self-authorizing on the TASK-LEVEL handoff. When an approval reached
		// this declaration the question becomes "are the current bytes the
		// approved bytes?", and any disagreement declares NOTHING so the
		// qualification can never pass against substituted bytes.
		if (approvedIdentity !== undefined) {
			if (approvedIdentity.predicateId.trim() !== entry.checkId) return undefined
			const approvedOracle = approvedIdentity.oracle.relativePath.replace(/\\/g, "/")
			if (approvedOracle !== entry.oracleRelativePath.replace(/\\/g, "/")) return undefined
			const liveOracle = authorizedFileIdentity(workspaceRoot, approvedOracle)
			if (liveOracle === null || liveOracle.digest !== approvedIdentity.oracle.digest) return undefined
			authorizedOracle = { relativePath: approvedOracle, digest: approvedIdentity.oracle.digest }
			const approvedClosure = approvedIdentity.verificationPolicyFiles.map((file) => ({
				relativePath: file.relativePath.replace(/\\/g, "/"),
				digest: file.digest,
			}))
			const declaredClosure = entry.verificationPolicyFiles.map((file) => file.replace(/\\/g, "/"))
			// ACT-CLINEMM-VP-03-C1-CONTINUATION-03 (W1.2) — THE SINGULAR TASK-LEVEL
			// DECLARATION USES THE SAME CONSERVATION RULE as the resolver and the
			// plural obligation composition. Capacity and membership alone let an
			// approved closure that lost a required member and gained a duplicate
			// declare this contract, which is exactly the weaker proposition
			// carrying the authorized one's name.
			if (!policyClosureConservedExactly(approvedIdentity.verificationPolicyFiles, entry.verificationPolicyFiles)) {
				return undefined
			}
			const closure: TWLAuthorizedOracleIdentity[] = []
			for (const file of approvedClosure) {
				const live = authorizedFileIdentity(workspaceRoot, file.relativePath)
				if (live === null || live.digest !== file.digest) return undefined
				closure.push({ relativePath: file.relativePath, digest: file.digest })
			}
			authorizedPolicyFiles = closure
		} else {
			const oracle = authorizedFileIdentity(workspaceRoot, entry.oracleRelativePath)
			// An unreadable expectation is NOT an authorization, and declaring a
			// narrower policy would be a weaker proposition carrying this one's name.
			if (oracle === null) return undefined
			authorizedOracle = oracle
			const closure: TWLAuthorizedOracleIdentity[] = []
			for (const declared of entry.verificationPolicyFiles) {
				const identity = authorizedFileIdentity(workspaceRoot, declared)
				if (identity === null) return undefined
				closure.push(identity)
			}
			authorizedPolicyFiles = closure
		}
	}

	return {
		check: declareAuthorizedLocalCheck({
			checkId: entry.checkId,
			executable,
			argv: [...entry.argv],
			cwdRelative: entry.cwdRelative,
			executionDeadlineMs: entry.executionDeadlineMs,
			successCriterion: entry.successCriterion,
			relevantPaths: [...entry.relevantPaths],
			...(authorizedOracle === undefined ? {} : { authorizedOracle }),
			...(authorizedPolicyFiles === undefined ? {} : { authorizedPolicyFiles }),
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
	/**
	 * ACT-CLINEMM-TWL-TAC-01-C1 (C01) — AN EXPLICIT OR COMMITTED QUALIFICATION
	 * REQUIREMENT MEETS A TASK SCOPE THAT PROHIBITS MACHINE WORK.
	 *
	 * The requirement is CONSERVED (it is not waived by task scope) and NO
	 * engineering check is scheduled, so the activation surfaces a truthful
	 * operator-level hold instead of running prohibited verification.
	 */
	| "task_scope_conflict"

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
	/**
	 * ACT-CLINEMM-TWL-TAC-01-C1 (C01) — THE TRUSTED, HOST-BOUND TASK APPLICABILITY
	 * DECISION.
	 *
	 * `engineeringTaskEligible` above conflated the LEDGER CARRIER with the TASK
	 * DECISION: the one production caller passed
	 * `sessionExecutionPolicy.taskWorkLedger.enabled`, so an enabled carrier was
	 * read as positive engineering applicability and every ordinary conversational
	 * task was provisioned a mandatory engineering check. This typed decision is
	 * the ONE authority for task applicability, and it is consumed by BOTH the
	 * local singular composition and the product singular/plural compositions.
	 *
	 * OPTIONAL on purpose: when it is ABSENT every incumbent caller keeps its
	 * behaviour EXACTLY (the legacy `engineeringTaskEligible` boolean is still
	 * honoured, so no existing fixture changes meaning). The production attach
	 * caller ALWAYS supplies it, so the real session path can never fall back to
	 * the legacy boolean.
	 */
	readonly taskApplicability?: TWLTaskApplicabilityDecision | undefined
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
 * ACT-CLINEMM-TWL-TAC-01-C1 (C01) — THE TASK-SCOPE REFUSAL.
 *
 * A task whose scope is not positive engineering applicability never receives an
 * engineering check. The two cases are kept strictly apart:
 *
 *   - NO explicit requirement — nothing is imposed, and the disclosure names the
 *     task scope (`task_not_eligible`);
 *   - an EXPLICIT requirement IS in force (`CLINEMM_TWL_EXECUTABLE_QUALIFICATION=1`)
 *     — the requirement is CONSERVED (task scope may never waive the operator's
 *     own mandate) and NO check is scheduled, so the activation is a truthful
 *     `task_scope_conflict` that the incumbent completion gate turns into a hold.
 *     No prohibited verification is executed and no qualified success is
 *     produced.
 */
function refuseEngineeringCheckForTaskScope(
	decision: TWLTaskApplicabilityDecision,
	env: NodeJS.ProcessEnv,
): TWLLocalQualificationActivation {
	const requirement = operatorRequirement(env)
	if (requirement === TWL_QUALIFICATION_EXECUTABLE_REQUIRED) {
		return {
			requirement,
			source: "task_scope_conflict",
			detail: `the operator mandated executable qualification, but the task scope ${decision.kind} does not authorize engineering work: the requirement is conserved and no engineering check is scheduled, so the task cannot be qualified and completion is withheld for operator resolution`,
		}
	}
	return {
		requirement: TWL_QUALIFICATION_NONE,
		source: decision.kind === "ENGINEERING" ? "task_not_eligible" : "task_not_eligible",
		detail: `the task scope ${decision.kind} is not positive engineering applicability, so no engineering check is imposed`,
	}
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

	// ACT-CLINEMM-TWL-TAC-01-C1 (C01) — A SELECTION IS NOT TASK AUTHORITY.
	//
	// The task applicability decision is the ONLY authority for whether THIS task
	// owes engineering evidence. When the caller supplies it and it is not
	// positive engineering applicability, NO engineering check is composed — not
	// by the dogfood profile default and NOT by an explicit selection either.
	// Measured before this repair: an explicit `repository-hygiene,extension-typecheck`
	// selection bound a task-level contract for a task the host had itself
	// declared ineligible (local-qualification-selection.ts branch 2 ignored
	// `engineeringTaskEligible` entirely).
	//
	// An EXPLICIT or COMMITTED requirement is conserved, never waived: it is
	// surfaced as `task_scope_conflict` and the completion gate then holds on an
	// unqualified task, which is the incumbent truthful operator-level disposition.
	// The requirement is therefore never erased and no prohibited verification is
	// scheduled.
	if (input.taskApplicability !== undefined && !isEngineeringTaskApplicability(input.taskApplicability)) {
		return refuseEngineeringCheckForTaskScope(input.taskApplicability, env)
	}

	// 2. An explicit local selection / opt-out is an operator act and is respected.
	const explicitSelection = readLocalQualificationSelectionOverride(env)
	// ACT-CLINEMM-DEV-02C-03 (W4.3) — A LAWFUL CAPABILITY **SET** IS NOT AN OPTOUT.
	//
	// The PLURAL executable-obligation composition reads the operator's selection
	// through the classified set reader, which accepts a comma-separated catalog
	// set. This singular decision read only the SINGULAR override, which returns
	// `none` for anything that is not the one legacy identity — so a lawful
	// `repository-hygiene,extension-typecheck` selection was reported as an
	// explicit OPT-OUT. Measured: the session committed TWO mandatory executable
	// obligations, committed the task-level REQUIREMENT, and declared NO
	// task-level contract at all, so task qualification could never be satisfied
	// and the incumbent completion gate could only hold.
	//
	// The set branch binds ONE task-level check — the FIRST selected entry the
	// ACTUAL workspace carries, in CLOSED CATALOG ORDER — through the same
	// `declareContract` boundary and the same incumbent consumer. It adds no
	// second producer and no second policy representation, and it authorizes
	// nothing: execution, the receipt and the completion decision stay with the
	// incumbent producer and the kernel.
	if (explicitSelection !== TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR) {
		const capabilitySelection = readLocalQualificationCapabilitySelection(env)
		if (capabilitySelection.kind === "selected") {
			const selectedEntry = TWL_LOCAL_QUALIFICATION_CATALOG.find(
				(entry) =>
					capabilitySelection.checkIds.includes(entry.checkId) &&
					applicableRootFor(input.workspaceRoots, entry) !== undefined,
			)
			const selectedRoot = selectedEntry === undefined ? undefined : applicableRootFor(input.workspaceRoots, selectedEntry)
			const selectedContract =
				selectedEntry === undefined || selectedRoot === undefined
					? undefined
					: declareContract(selectedEntry, selectedRoot)
			return {
				requirement: operatorRequirement(env),
				...(selectedContract === undefined ? {} : { contract: selectedContract }),
				source: "explicit_operator_selection",
				detail:
					selectedContract === undefined
						? "the operator selected a capability set whose checks this workspace cannot declare; the requirement stays the operator's own mandate and completion stays unqualified"
						: "the operator explicitly selected a host-authorized capability set; the task-level contract binds the first selected check this workspace actually carries",
			}
		}
	}
	if (explicitSelection === "none") {
		return {
			requirement: TWL_QUALIFICATION_NONE,
			source: "explicit_operator_opt_out",
			detail: "the operator explicitly opted out of a local qualification check",
		}
	}
	if (explicitSelection === TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR) {
		const selectedEntry = findApplicableLocalQualificationCheck(input.workspaceRoots)
		const selectedContract =
			selectedEntry === undefined
				? undefined
				: declareContract(selectedEntry, applicableRootFor(input.workspaceRoots, selectedEntry))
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
	const defaultContract = declareContract(defaultEntry, applicableRootFor(input.workspaceRoots, defaultEntry))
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
