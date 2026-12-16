/**
 * ACT-CLINEMM-VP-01 (W2/W4) — THE DECLARATIVE VERIFICATION PACK AND ITS STRICT
 * RESOLVER.
 *
 * WHY THIS MODULE EXISTS. The trusted executable predicate catalog was DATA
 * living inside TypeScript: a closed identity union, two hardcoded entries and
 * the ClineMM-specific marker paths they carry. The EXECUTION, EVIDENCE,
 * SETTLEMENT and COMPLETION mechanisms were already project-independent; only
 * the DEFINITIONS were not. This module separates them:
 *
 *   PROJECT-SPECIFIC VERIFICATION DEFINITIONS  -> a validated declarative pack
 *   PROJECT-INDEPENDENT VERIFICATION MECHANISM -> this resolver
 *
 * WHAT IT CANNOT DO — and this is deliberate:
 *   - it does not execute anything, authorize anything, or admit an obligation;
 *   - it does not read a pack from the workspace, the environment, a URL or a
 *     plugin. Trust comes from being part of the trusted host build: the caller
 *     passes the pack VALUES it already trusts;
 *   - it accepts no shell command string, no shell interpolation, no
 *     workspace-supplied executable, no environment injection and no dynamic
 *     plugin: `execution.argv` is a structured argument vector and
 *     `execution.runtime` names a HOST-RESOLVED runtime identity
 *     (`resolveVerificationRuntime`), never a path the pack supplies;
 *   - schema validity is NOT trust and NOT adequacy. A validated pack states
 *     what the host is willing to execute and what pins the meaning of the
 *     proposition; it does not establish that the declared oracle adequately
 *     verifies that proposition.
 *
 * VALIDATION IS STRICT AND NESTED (`additionalProperties: false` semantics at
 * every level). A rejected pack produces a NAMED refusal, never a partial
 * catalog: a mandatory set that cannot be completely admitted must not silently
 * contract into the members that happened to validate.
 */

import { createHash } from "node:crypto"

import type { TWLLocalAssuranceRequirement } from "./local-working-copy-qualification"

/** The one pack schema version this host understands. */
export const TWL_VERIFICATION_PACK_SCHEMA_VERSION = 1

/**
 * The runtime identities the host can actually resolve for itself. A pack may
 * NAME one of these; it may never supply an executable path.
 */
export const TWL_VERIFICATION_PACK_RUNTIMES = ["bun"] as const
export type TWLVerificationPackRuntime = (typeof TWL_VERIFICATION_PACK_RUNTIMES)[number]

/** The success criteria the incumbent producer can evaluate. */
export const TWL_VERIFICATION_PACK_SUCCESS_CRITERIA = ["exit_status_zero"] as const
export type TWLVerificationPackSuccessCriterion = (typeof TWL_VERIFICATION_PACK_SUCCESS_CRITERIA)[number]

/** The assurance classes the incumbent declaration boundary accepts. */
export const TWL_VERIFICATION_PACK_ASSURANCES = ["LOCAL_ENGINEERING_CHECK", "ISOLATED_COMMITTED_SUBJECT"] as const

/**
 * A deadline is BOUNDED on both sides: zero or negative is not a qualification,
 * and an unbounded check is not one either. One hour is the host ceiling.
 */
export const TWL_VERIFICATION_PACK_MAX_DEADLINE_MS = 3_600_000

/** One declared executable proposition, fully normalized. */
export interface TWLVerificationPackPredicate {
	readonly id: string
	readonly description: string
	readonly requiredAssurance: TWLLocalAssuranceRequirement
	/** Workspace-relative host artifacts that make this predicate applicable. */
	readonly applicableArtifacts: readonly string[]
	readonly runtime: TWLVerificationPackRuntime
	readonly argv: readonly string[]
	readonly cwdRelative: string
	readonly executionDeadlineMs: number
	readonly successCriterion: TWLVerificationPackSuccessCriterion
	/** The file whose BYTES define what "passes" means for this predicate. */
	readonly oracleRelativePath: string
	/** The host-declared closure of inputs that decide what is EVALUATED. */
	readonly verificationPolicyFiles: readonly string[]
	/** The engineering subject this predicate binds into its source identity. */
	readonly relevantPaths: readonly string[]
}

/** One validated pack. `packVersion` is descriptive provenance, never authority. */
export interface TWLVerificationPack {
	readonly schemaVersion: typeof TWL_VERIFICATION_PACK_SCHEMA_VERSION
	readonly packId: string
	readonly packVersion: string
	readonly predicates: readonly TWLVerificationPackPredicate[]
}

/** Why a pack (or a catalog) was refused. Every member names a DIFFERENT fact. */
export type TWLVerificationPackRefusalReason =
	| "not_an_object"
	| "unsupported_schema_version"
	| "missing_field"
	| "unknown_field"
	| "invalid_pack_identity"
	| "invalid_predicate_identity"
	| "duplicate_predicate_identity"
	| "duplicate_pack_identity"
	| "conflicting_pack_identity"
	| "invalid_execution_deadline"
	| "unsupported_runtime"
	| "unsupported_success_criterion"
	| "invalid_assurance_requirement"
	| "unsafe_path"
	| "invalid_argv"
	| "ambiguous_policy_declaration"

/** The result of validating one pack value. */
export type TWLVerificationPackResolution =
	| { readonly kind: "accepted"; readonly pack: TWLVerificationPack }
	| { readonly kind: "refused"; readonly reason: TWLVerificationPackRefusalReason; readonly detail: string }

/** The result of resolving a trusted pack population into a predicate catalog. */
export type TWLVerificationCatalogResolution =
	| {
			readonly kind: "resolved"
			readonly packs: readonly TWLVerificationPack[]
			/** EVERY predicate of EVERY pack, in DECLARED PACK AND PREDICATE ORDER. */
			readonly predicates: readonly TWLVerificationPackPredicate[]
	  }
	| { readonly kind: "refused"; readonly reason: TWLVerificationPackRefusalReason; readonly detail: string }

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

function refused(reason: TWLVerificationPackRefusalReason, detail: string): TWLVerificationPackResolution {
	return { kind: "refused", reason, detail }
}

const PACK_FIELDS: ReadonlySet<string> = new Set(["schemaVersion", "packId", "packVersion", "predicates"])
const PREDICATE_FIELDS: ReadonlySet<string> = new Set([
	"id",
	"description",
	"requiredAssurance",
	"applicability",
	"execution",
	"successCriterion",
	"oracleRelativePath",
	"verificationPolicyFiles",
	"relevantPaths",
])
const APPLICABILITY_FIELDS: ReadonlySet<string> = new Set(["artifacts"])
const EXECUTION_FIELDS: ReadonlySet<string> = new Set(["runtime", "argv", "cwdRelative", "executionDeadlineMs"])

/** The first field of `value` that the closed field set does not declare. */
function unknownField(value: Record<string, unknown>, allowed: ReadonlySet<string>): string | undefined {
	for (const key of Object.keys(value)) {
		if (!allowed.has(key)) return key
	}
	return undefined
}

/**
 * Whether a declared pack path is unusable as a workspace-relative identity.
 *
 * LEXICAL containment only — the CALLER is responsible for ACTUAL filesystem
 * containment at the boundary where it resolves the path, which is exactly how
 * the incumbent `authorizedFileIdentity` behaves (it resolves the candidate and
 * refuses anything outside the admitted working copy, so a symlink escape is
 * not accepted there either). A path that is absolute, carries a drive letter,
 * uses backslashes (an ambiguous second separator), carries a `.`/`..`/empty
 * segment, or carries a NUL is refused HERE.
 */
function pathIsUnsafe(value: string): boolean {
	if (value.length === 0) return true
	if (value.includes("\0")) return true
	if (value.startsWith("/")) return true
	if (value.includes("\\")) return true
	if (/^[A-Za-z]:/.test(value)) return true
	for (const segment of value.split("/")) {
		if (segment.length === 0 || segment === "." || segment === "..") return true
	}
	return false
}

function readPathArray(
	value: unknown,
	field: string,
):
	| { readonly kind: "ok"; readonly paths: readonly string[] }
	| { readonly kind: "refused"; readonly resolution: TWLVerificationPackResolution } {
	if (!Array.isArray(value)) {
		return {
			kind: "refused",
			resolution: refused("missing_field", `"${field}" must be an array of workspace-relative paths`),
		}
	}
	if (value.length === 0) {
		return { kind: "refused", resolution: refused("missing_field", `"${field}" must declare at least one path`) }
	}
	const paths: string[] = []
	for (const entry of value) {
		if (typeof entry !== "string") {
			return { kind: "refused", resolution: refused("unsafe_path", `"${field}" carries a non-string member`) }
		}
		if (pathIsUnsafe(entry)) {
			return {
				kind: "refused",
				resolution: refused("unsafe_path", `"${field}" declares the unusable workspace-relative path "${entry}"`),
			}
		}
		paths.push(entry)
	}
	return { kind: "ok", paths }
}

/** Validate ONE predicate definition, strictly and completely. */
function validatePredicate(
	value: unknown,
	index: number,
):
	| { readonly kind: "ok"; readonly predicate: TWLVerificationPackPredicate }
	| { readonly kind: "refused"; readonly resolution: TWLVerificationPackResolution } {
	const fail = (reason: TWLVerificationPackRefusalReason, detail: string) => ({
		kind: "refused" as const,
		resolution: refused(reason, `predicate[${index}]: ${detail}`),
	})
	if (!isPlainObject(value)) return fail("not_an_object", "a predicate definition must be an object")

	const unknownPredicateField = unknownField(value, PREDICATE_FIELDS)
	if (unknownPredicateField !== undefined) return fail("unknown_field", `unknown predicate field "${unknownPredicateField}"`)

	const id = value.id
	if (typeof id !== "string" || id.trim().length === 0) {
		return fail("invalid_predicate_identity", `"id" must be a non-empty predicate identity`)
	}
	// An identity carrying a separator or whitespace would be ambiguous in the
	// operator's comma-separated selection, so it is refused rather than trimmed.
	if (id !== id.trim() || /[\s,]/.test(id)) {
		return fail("invalid_predicate_identity", `"${id}" is not a single unambiguous predicate identity`)
	}

	const description = value.description
	if (typeof description !== "string" || description.trim().length === 0) {
		return fail("missing_field", `"description" must state the proposition of "${id}"`)
	}

	const requiredAssurance = value.requiredAssurance
	if (
		typeof requiredAssurance !== "string" ||
		!(TWL_VERIFICATION_PACK_ASSURANCES as readonly string[]).includes(requiredAssurance)
	) {
		return fail(
			"invalid_assurance_requirement",
			`"requiredAssurance" of "${id}" must be one of ${TWL_VERIFICATION_PACK_ASSURANCES.join(", ")}`,
		)
	}

	const applicability = value.applicability
	if (!isPlainObject(applicability)) return fail("missing_field", `"applicability" of "${id}" must be an object`)
	const unknownApplicabilityField = unknownField(applicability, APPLICABILITY_FIELDS)
	if (unknownApplicabilityField !== undefined) {
		return fail("unknown_field", `unknown applicability field "${unknownApplicabilityField}"`)
	}
	const artifacts = readPathArray(applicability.artifacts, "applicability.artifacts")
	if (artifacts.kind === "refused") return { kind: "refused", resolution: artifacts.resolution }

	const execution = value.execution
	if (!isPlainObject(execution)) return fail("missing_field", `"execution" of "${id}" must be an object`)
	const unknownExecutionField = unknownField(execution, EXECUTION_FIELDS)
	if (unknownExecutionField !== undefined) return fail("unknown_field", `unknown execution field "${unknownExecutionField}"`)

	const runtime = execution.runtime
	if (typeof runtime !== "string" || !(TWL_VERIFICATION_PACK_RUNTIMES as readonly string[]).includes(runtime)) {
		return fail(
			"unsupported_runtime",
			`"execution.runtime" of "${id}" must be a host-resolved runtime identity (${TWL_VERIFICATION_PACK_RUNTIMES.join(", ")})`,
		)
	}

	const argv = execution.argv
	if (!Array.isArray(argv) || argv.length === 0) {
		return fail("invalid_argv", `"execution.argv" of "${id}" must be a non-empty structured argument vector`)
	}
	const argvValues: string[] = []
	for (const element of argv) {
		if (typeof element !== "string" || element.length === 0) {
			return fail("invalid_argv", `"execution.argv" of "${id}" must carry non-empty string arguments only`)
		}
		// A structured vector carries no command STRING: a control character here
		// would reintroduce the shell-interpolation shape the ACT forbids.
		if (/[\0\r\n]/.test(element)) {
			return fail("invalid_argv", `"execution.argv" of "${id}" carries a control character in an argument`)
		}
		argvValues.push(element)
	}

	const cwdRelative = execution.cwdRelative
	if (typeof cwdRelative !== "string") {
		return fail("unsafe_path", `"execution.cwdRelative" of "${id}" must be a workspace-relative directory`)
	}
	// `""` is the incumbent representation of the workspace root itself.
	if (cwdRelative !== "" && pathIsUnsafe(cwdRelative)) {
		return fail("unsafe_path", `"execution.cwdRelative" of "${id}" declares the unusable path "${cwdRelative}"`)
	}

	const executionDeadlineMs = execution.executionDeadlineMs
	if (
		typeof executionDeadlineMs !== "number" ||
		!Number.isInteger(executionDeadlineMs) ||
		executionDeadlineMs <= 0 ||
		executionDeadlineMs > TWL_VERIFICATION_PACK_MAX_DEADLINE_MS
	) {
		return fail(
			"invalid_execution_deadline",
			`"execution.executionDeadlineMs" of "${id}" must be a positive integer no greater than ${TWL_VERIFICATION_PACK_MAX_DEADLINE_MS}`,
		)
	}

	const successCriterion = value.successCriterion
	if (
		typeof successCriterion !== "string" ||
		!(TWL_VERIFICATION_PACK_SUCCESS_CRITERIA as readonly string[]).includes(successCriterion)
	) {
		return fail(
			"unsupported_success_criterion",
			`"successCriterion" of "${id}" must be one of ${TWL_VERIFICATION_PACK_SUCCESS_CRITERIA.join(", ")}`,
		)
	}

	const oracleRelativePath = value.oracleRelativePath
	if (typeof oracleRelativePath !== "string" || oracleRelativePath.length === 0) {
		return fail("missing_field", `"oracleRelativePath" of "${id}" must name the trusted oracle`)
	}
	if (pathIsUnsafe(oracleRelativePath)) {
		return fail("unsafe_path", `"oracleRelativePath" of "${id}" declares the unusable path "${oracleRelativePath}"`)
	}

	const policy = readPathArray(value.verificationPolicyFiles, "verificationPolicyFiles")
	if (policy.kind === "refused") return { kind: "refused", resolution: policy.resolution }
	if (new Set(policy.paths).size !== policy.paths.length) {
		return fail("ambiguous_policy_declaration", `"verificationPolicyFiles" of "${id}" names a file more than once`)
	}
	// The oracle pins what the invocation MEANS; the closure pins what it
	// EVALUATES. A closure that omits the oracle would let the dispatch be
	// replaced while the authorized definition digest stayed byte-identical.
	if (!policy.paths.includes(oracleRelativePath)) {
		return fail(
			"ambiguous_policy_declaration",
			`"verificationPolicyFiles" of "${id}" must include the oracle "${oracleRelativePath}" it pins`,
		)
	}

	const relevant = readPathArray(value.relevantPaths, "relevantPaths")
	if (relevant.kind === "refused") return { kind: "refused", resolution: relevant.resolution }

	return {
		kind: "ok",
		predicate: Object.freeze({
			id,
			description,
			requiredAssurance: requiredAssurance as TWLLocalAssuranceRequirement,
			applicableArtifacts: Object.freeze([...artifacts.paths]),
			runtime: runtime as TWLVerificationPackRuntime,
			argv: Object.freeze([...argvValues]),
			cwdRelative,
			executionDeadlineMs,
			successCriterion: successCriterion as TWLVerificationPackSuccessCriterion,
			oracleRelativePath,
			verificationPolicyFiles: Object.freeze([...policy.paths]),
			relevantPaths: Object.freeze([...relevant.paths]),
		}),
	}
}

/**
 * Validate ONE declarative pack value.
 *
 * Every nested structure is validated; every unknown field is refused; every
 * refusal names the exact fact rejected. Nothing is coerced: a number written as
 * a string is not a deadline, and an identity written twice is not a set.
 */
export function validateVerificationPack(value: unknown): TWLVerificationPackResolution {
	if (!isPlainObject(value)) return refused("not_an_object", "a verification pack must be an object")

	const unknownPackField = unknownField(value, PACK_FIELDS)
	if (unknownPackField !== undefined) return refused("unknown_field", `unknown pack field "${unknownPackField}"`)

	const schemaVersion = value.schemaVersion
	if (typeof schemaVersion !== "number" || schemaVersion !== TWL_VERIFICATION_PACK_SCHEMA_VERSION) {
		return refused(
			"unsupported_schema_version",
			`schemaVersion ${JSON.stringify(schemaVersion)} is not the supported version ${TWL_VERIFICATION_PACK_SCHEMA_VERSION}`,
		)
	}

	const packId = value.packId
	if (typeof packId !== "string" || packId.trim().length === 0 || packId !== packId.trim()) {
		return refused("invalid_pack_identity", `"packId" must be a non-empty pack identity`)
	}

	const packVersion = value.packVersion
	if (typeof packVersion !== "string" || packVersion.trim().length === 0 || packVersion !== packVersion.trim()) {
		return refused("invalid_pack_identity", `"packVersion" of "${packId}" must be non-empty descriptive metadata`)
	}

	const predicates = value.predicates
	if (!Array.isArray(predicates)) {
		return refused("missing_field", `"predicates" of "${packId}" must be an array of predicate definitions`)
	}
	if (predicates.length === 0) {
		return refused("missing_field", `"predicates" of "${packId}" must declare at least one predicate`)
	}

	const resolved: TWLVerificationPackPredicate[] = []
	const seen = new Set<string>()
	for (let index = 0; index < predicates.length; index += 1) {
		const result = validatePredicate(predicates[index], index)
		if (result.kind === "refused") return result.resolution
		const predicate = result.predicate
		if (seen.has(predicate.id)) {
			return refused(
				"duplicate_predicate_identity",
				`pack "${packId}" declares the predicate identity "${predicate.id}" more than once`,
			)
		}
		seen.add(predicate.id)
		resolved.push(predicate)
	}

	return {
		kind: "accepted",
		pack: Object.freeze({
			schemaVersion: TWL_VERIFICATION_PACK_SCHEMA_VERSION,
			packId,
			packVersion,
			predicates: Object.freeze([...resolved]),
		}),
	}
}

/**
 * The stable content identity of one validated pack.
 *
 * HOST-SIDE PROVENANCE ONLY. It is never part of an authorized definition
 * digest, an oracle identity, a receipt or a wire message: the authority of a
 * migrated predicate is exactly the authority it had before, and adding pack
 * metadata to the incumbent digest would silently invalidate every committed
 * authorization.
 */
export function verificationPackIdentity(pack: TWLVerificationPack): string {
	const canonical = JSON.stringify({
		schemaVersion: pack.schemaVersion,
		packId: pack.packId,
		packVersion: pack.packVersion,
		predicates: pack.predicates.map((predicate) => ({
			id: predicate.id,
			description: predicate.description,
			requiredAssurance: predicate.requiredAssurance,
			applicableArtifacts: predicate.applicableArtifacts,
			runtime: predicate.runtime,
			argv: predicate.argv,
			cwdRelative: predicate.cwdRelative,
			executionDeadlineMs: predicate.executionDeadlineMs,
			successCriterion: predicate.successCriterion,
			oracleRelativePath: predicate.oracleRelativePath,
			verificationPolicyFiles: predicate.verificationPolicyFiles,
			relevantPaths: predicate.relevantPaths,
		})),
	})
	return createHash("sha256").update(canonical).digest("hex")
}

/**
 * Resolve a TRUSTED pack population into one generic predicate catalog.
 *
 * The population is passed IN — there is no mutable process-global registry, so
 * a caller decides exactly which packs are trusted for its composition. A
 * production caller passes the packs that are part of the trusted host build; a
 * fixture passes its explicitly trusted fixture pack.
 *
 * Resolution is ALL OR NOTHING: one refused pack refuses the catalog, because a
 * mandatory set that cannot be completely admitted must never activate a
 * reduced set.
 *
 * Identity collisions are REFUSED, never last-writer-wins: a second pack that
 * reuses a trusted `packId` (byte-identical or not) and a predicate identity
 * already owned by another pack both refuse the whole population, so a
 * conflicting definition can never REPLACE an incumbent one.
 */
export function resolveVerificationCatalog(packs: readonly unknown[]): TWLVerificationCatalogResolution {
	if (!Array.isArray(packs) || packs.length === 0) {
		return { kind: "refused", reason: "missing_field", detail: "a catalog requires at least one trusted pack" }
	}
	const accepted: TWLVerificationPack[] = []
	const packIdentities = new Map<string, string>()
	const predicateOwners = new Map<string, string>()
	for (let index = 0; index < packs.length; index += 1) {
		const resolution = validateVerificationPack(packs[index])
		if (resolution.kind === "refused") {
			return { kind: "refused", reason: resolution.reason, detail: `pack[${index}]: ${resolution.detail}` }
		}
		const pack = resolution.pack
		const identity = verificationPackIdentity(pack)
		const prior = packIdentities.get(pack.packId)
		if (prior !== undefined) {
			return prior === identity
				? {
						kind: "refused",
						reason: "duplicate_pack_identity",
						detail: `the trusted pack identity "${pack.packId}" is declared more than once`,
					}
				: {
						kind: "refused",
						reason: "conflicting_pack_identity",
						detail: `the trusted pack identity "${pack.packId}" is declared twice with DIFFERENT content`,
					}
		}
		packIdentities.set(pack.packId, identity)
		for (const predicate of pack.predicates) {
			const owner = predicateOwners.get(predicate.id)
			if (owner !== undefined) {
				return {
					kind: "refused",
					reason: owner === pack.packId ? "duplicate_predicate_identity" : "conflicting_pack_identity",
					detail:
						owner === pack.packId
							? `pack "${pack.packId}" declares the predicate identity "${predicate.id}" more than once`
							: `the predicate identity "${predicate.id}" is already owned by pack "${owner}" and cannot be redefined by pack "${pack.packId}"`,
				}
			}
			predicateOwners.set(predicate.id, pack.packId)
		}
		accepted.push(pack)
	}
	const predicates: TWLVerificationPackPredicate[] = []
	for (const pack of accepted) predicates.push(...pack.predicates)
	return { kind: "resolved", packs: Object.freeze([...accepted]), predicates: Object.freeze(predicates) }
}
