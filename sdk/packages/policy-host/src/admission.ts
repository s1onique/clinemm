/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — trusted admission and identity.
 *
 * An admission is a BINDING between a policy and every identity it depends
 * on. The binding is established by an OPERATOR-CONTROLLED authority and it
 * is re-verified immediately before execution.
 *
 * ## The admission object is NOT authority
 *
 * A caller that hands the host an admission object proves nothing: the
 * object could have been written by the same party that wrote the policy.
 * Therefore the public API of this module NEVER accepts an admission object
 * from a caller. The host resolves the record itself from an
 * operator-controlled registry directory, and it re-derives the live
 * identities itself and compares them against the record.
 *
 * ## What an admission binds
 *
 *   - the EXACT policy source bytes (SHA-256 over the bytes, not a
 *     normalised form);
 *   - the workload / hook identity;
 *   - the contract version and the contract digest;
 *   - the evaluator implementation identity AND the evaluator executable
 *     artefact identity (the whole participating closure);
 *   - the enabled CEL functions and features;
 *   - the verification domain and the verifier identity;
 *   - the invariant contract identity;
 *   - the admission authority and the approval state.
 *
 * ## The trust anchor
 *
 * There is no cryptographic trust anchor in this repository (see
 * W0-REPOSITORY-AUTHORITY.md §8). The authority is therefore the
 * operator-controlled registry DIRECTORY: the host is given a path it does
 * not write to, and a record that is not in that directory is not an
 * admission. The registry's own integrity is the operator's responsibility,
 * and this module says so rather than pretending otherwise.
 */
import { createHash } from "node:crypto"
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { computeEvaluatorArtifactIdentity, type EvaluatorArtifactIdentity } from "./artifacts"
import { invariantContractIdentity, verificationDomainIdentity } from "./invariants"
import {
	productionInvariantContractIdentity,
	productionVerificationDomainIdentity,
} from "./production"
import {
	twlAllocationInvariantContractIdentity,
	twlAllocationVerificationDomainIdentity,
} from "./twl-allocation"
import { contractIdentity, type HookId } from "./transport"

/** The version of the admission record format this module understands. */
export const ADMISSION_RECORD_VERSION = "hep-admission-v1"

/** The CEL functions and features an admitted policy may use. */
export const ENABLED_CEL_FUNCTIONS = ["size", "startsWith", "endsWith", "contains", "matches", "in"] as const

export const ENABLED_CEL_FEATURES = ["lists", "strings", "booleans", "integer-arithmetic"] as const

/** The approval state of an admission record. */
export type ApprovalState = "approved" | "revoked" | "pending"

/** The identity of the party that approved the admission. */
export interface AdmissionAuthority {
	/** The authority's identifier, e.g. "operator". */
	readonly id: string
	/** A human-readable description of who or what approved this. */
	readonly description: string
}

/**
 * The admission record, as stored in the operator-controlled registry.
 *
 * The record is SELF-DESCRIBING and SELF-DIGESTED: `recordDigest` is the
 * SHA-256 of the canonical serialisation of every other field, so a record
 * whose content was altered after approval is detected.
 */
export interface AdmissionRecord {
	readonly recordVersion: string
	/** The exact policy source bytes, base64-encoded. */
	readonly policySourceBase64: string
	/** SHA-256 over the exact policy source bytes. */
	readonly policySourceSha256: string
	/** The hook / workload identity this policy is admitted for. */
	readonly hook: HookId
	/** The contract version the policy was admitted against. */
	readonly contractVersion: string
	/** The contract digest: hook@contractVersion#schemaDigest. */
	readonly contractDigest: string
	/** The evaluator implementation identity, e.g. `@marcbachmann/cel-js@8.0.0`. */
	readonly evaluatorImplementation: string
	/** The digest of the evaluator artefact closure. */
	readonly evaluatorArtifactDigest: string
	/** The CEL functions the policy is allowed to use. */
	readonly enabledFunctions: readonly string[]
	/** The CEL features the policy is allowed to use. */
	readonly enabledFeatures: readonly string[]
	/** The identity of the verification domain the policy was verified over. */
	readonly verificationDomain: string
	/** The identity of the verifier that verified it. */
	readonly verifierIdentity: string
	/** The identity of the invariant contract in force at approval. */
	readonly invariantContract: string
	/** The authority that approved this admission. */
	readonly authority: AdmissionAuthority
	/** The approval state. Only `approved` admits. */
	readonly approvalState: ApprovalState
	/** When the admission was approved (ISO-8601). */
	readonly approvedAt: string
	/** SHA-256 over the canonical serialisation of every other field. */
	readonly recordDigest: string
}

/** Why an admission was refused. The values are NOT interchangeable. */
export type AdmissionRejectionReason =
	| "no_admission_record"
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): the registry itself is
	 * not in a trustworthy state, so nothing in it is admitted.
	 *
	 * A corrupted record file is refused rather than SKIPPED. Skipping it
	 * would let a mangled revocation disappear: the operator's intent to
	 * withdraw a policy would fail OPEN.
	 */
	| "registry_corrupt"
	| "record_digest_mismatch"
	| "not_approved"
	| "hook_mismatch"
	| "contract_mismatch"
	| "evaluator_implementation_mismatch"
	| "evaluator_artifact_mismatch"
	| "enabled_functions_mismatch"
	| "enabled_features_mismatch"
	| "verification_domain_mismatch"
	| "verifier_mismatch"
	| "invariant_contract_mismatch"
	| "source_substitution"

export interface AdmissionVerdict {
	readonly admitted: boolean
	readonly reason?: AdmissionRejectionReason
	readonly detail?: string
	/** The record that was resolved, when one was found. */
	readonly record?: AdmissionRecord
}

/** The registry the host reads its admissions from. */
export interface AdmissionRegistry {
	/** The operator-controlled directory. */
	readonly root: string
	/** The authority the host recognises for records in this registry. */
	readonly authority: AdmissionAuthority
	/** The verifier identity the host recognises. */
	readonly verifierIdentity: string
}

/** Canonical serialisation of a record, over every field but the digest. */
export const canonicalRecordBytes = (record: Omit<AdmissionRecord, "recordDigest">): Buffer =>
	Buffer.from(
		JSON.stringify({
			recordVersion: record.recordVersion,
			policySourceBase64: record.policySourceBase64,
			policySourceSha256: record.policySourceSha256,
			hook: record.hook,
			contractVersion: record.contractVersion,
			contractDigest: record.contractDigest,
			evaluatorImplementation: record.evaluatorImplementation,
			evaluatorArtifactDigest: record.evaluatorArtifactDigest,
			enabledFunctions: [...record.enabledFunctions].sort(),
			enabledFeatures: [...record.enabledFeatures].sort(),
			verificationDomain: record.verificationDomain,
			verifierIdentity: record.verifierIdentity,
			invariantContract: record.invariantContract,
			authority: { id: record.authority.id, description: record.authority.description },
			approvalState: record.approvalState,
			approvedAt: record.approvedAt,
		}),
		"utf8",
	)

/** The self-digest of a record's content. */
export const computeRecordDigest = (record: Omit<AdmissionRecord, "recordDigest">): string =>
	createHash("sha256").update(canonicalRecordBytes(record)).digest("hex")

/** SHA-256 over the exact policy source bytes. */
export const sourceDigest = (source: string): string =>
	createHash("sha256").update(Buffer.from(source, "utf8")).digest("hex")

const sameSet = (a: readonly string[], b: readonly string[]): boolean => {
	if (a.length !== b.length) return false
	const left = [...a].sort()
	const right = [...b].sort()
	return left.every((value, index) => value === right[index])
}

/**
 * Build an admission record for a policy.
 *
 * This is the OPERATOR's tool, not the host's. The host never calls it to
 * admit a policy at runtime; it is exported so that an operator-side
 * approval flow can mint records with the same canonical form the host
 * verifies.
 */
/**
 * The verification domain of a hook.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W2): the production hook is
 * verified over the PRODUCTION domain (the real seam's observables), and
 * the predecessor's synthetic hook keeps its own domain. The two are never
 * interchanged.
 */
export const verificationDomainIdentityFor = (hook: HookId): string =>
	hook === "compactionProduction"
		? productionVerificationDomainIdentity()
		: hook === "twlAllocationProduction"
			? twlAllocationVerificationDomainIdentity()
			: verificationDomainIdentity()

/**
 * The invariant contract of a hook.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W2): the production hook's
 * invariant is the PRODUCTION invariant (no policy can defer a mandatory
 * production compaction), not the synthetic predecessor's.
 *
 * ACT-CLINEMM-HEP-TWL-HOOK-GUARD-01: the TWL allocation hook's invariant
 * is the TWL ADVISORY invariant (every admissible candidate is an
 * advisory, and no advisory can carry authority), not either compaction
 * contract's.
 *
 * The dispatch is by the EXACT hook identity. The predecessor's two-way
 * branch bound every hook that was not `compactionProduction` to the
 * SYNTHETIC compaction invariant, so the TWL allocation hook was admitted
 * under an invariant contract that did not describe it.
 */
export const invariantContractIdentityFor = (hook: HookId): string =>
	hook === "compactionProduction"
		? productionInvariantContractIdentity()
		: hook === "twlAllocationProduction"
			? twlAllocationInvariantContractIdentity()
			: invariantContractIdentity()

export const createAdmissionRecord = (input: {
	source: string
	hook: HookId
	contractVersion: string
	authority: AdmissionAuthority
	verifierIdentity: string
	approvalState?: ApprovalState
	approvedAt?: string
	evaluatorArtifact?: EvaluatorArtifactIdentity
}): AdmissionRecord => {
	const artifact =
		input.evaluatorArtifact ??
		computeEvaluatorArtifactIdentity({
			// ACT-HEP-TWL-EVALUATOR-IDENTITY-01: a minted record binds the
			// evaluator identity of the hook it is FOR, so the record and
			// the host that verifies it derive the SAME hook-bound identity.
			hook: input.hook,
		})
	const withoutDigest: Omit<AdmissionRecord, "recordDigest"> = {
		recordVersion: ADMISSION_RECORD_VERSION,
		policySourceBase64: Buffer.from(input.source, "utf8").toString("base64"),
		policySourceSha256: sourceDigest(input.source),
		hook: input.hook,
		contractVersion: input.contractVersion,
		contractDigest: contractIdentity(input.hook, input.contractVersion),
		evaluatorImplementation: artifact.implementation,
		evaluatorArtifactDigest: artifact.closureDigest,
		enabledFunctions: [...ENABLED_CEL_FUNCTIONS],
		enabledFeatures: [...ENABLED_CEL_FEATURES],
		verificationDomain: verificationDomainIdentityFor(input.hook),
		verifierIdentity: input.verifierIdentity,
		invariantContract: invariantContractIdentityFor(input.hook),
		authority: input.authority,
		approvalState: input.approvalState ?? "approved",
		approvedAt: input.approvedAt ?? new Date(0).toISOString(),
	}
	return { ...withoutDigest, recordDigest: computeRecordDigest(withoutDigest) }
}

/**
 * Validate the SHAPE of one admission record at runtime.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): the record is validated
 * before it is trusted, so a file that parses as JSON but does not have the
 * shape of a record is a CORRUPTED record rather than a record with
 * missing fields.
 */
export const validateAdmissionRecordShape = (value: unknown): string | undefined => {
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		return "the record is not a JSON object"
	}
	const record = value as Record<string, unknown>
	const stringField = (name: string): string | undefined =>
		typeof record[name] === "string" ? undefined : `the field ${name} is not a string`
	const stringArrayField = (name: string): string | undefined => {
		const field = record[name]
		if (!Array.isArray(field)) return `the field ${name} is not an array`
		return field.every((entry) => typeof entry === "string")
			? undefined
			: `the field ${name} contains a non-string entry`
	}
	const requiredStrings = [
		"recordVersion",
		"policySourceBase64",
		"policySourceSha256",
		"hook",
		"contractVersion",
		"contractDigest",
		"evaluatorImplementation",
		"evaluatorArtifactDigest",
		"verificationDomain",
		"verifierIdentity",
		"invariantContract",
		"approvalState",
		"approvedAt",
		"recordDigest",
	]
	for (const name of requiredStrings) {
		const problem = stringField(name)
		if (problem) return problem
	}
	const arrays = stringArrayField("enabledFunctions") ?? stringArrayField("enabledFeatures")
	if (arrays) return arrays
	const authority = record.authority
	if (typeof authority !== "object" || authority === null) return "the field authority is not an object"
	const authorityRecord = authority as Record<string, unknown>
	if (typeof authorityRecord.id !== "string") return "the field authority.id is not a string"
	if (typeof authorityRecord.description !== "string") return "the field authority.description is not a string"
	if (!["approved", "revoked", "pending"].includes(record.approvalState as string)) {
		return "the field approvalState is not a known approval state"
	}
	return undefined
}

/**
 * The result of scanning the operator-controlled registry.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): the corrupted entries are
 * reported, never silently dropped.
 */
export interface AdmissionRegistryScan {
	readonly records: readonly AdmissionRecord[]
	readonly corrupted: readonly { readonly file: string; readonly reason: string }[]
}

/**
 * Scan every record file in the operator-controlled registry.
 *
 * A record that cannot be parsed, or that does not have the shape of a
 * record, is CORRUPTED registry state. It is reported rather than skipped,
 * so the host can fail CLOSED: skipping a mangled record would let a
 * mangled REVOCATION fail open.
 */
export const scanAdmissionRegistry = (registry: AdmissionRegistry): AdmissionRegistryScan => {
	if (!existsSync(registry.root)) return { records: [], corrupted: [] }
	const records: AdmissionRecord[] = []
	const corrupted: { file: string; reason: string }[] = []
	for (const name of readdirSync(registry.root).sort()) {
		if (!name.endsWith(".json")) continue
		const path = join(registry.root, name)
		let parsed: unknown
		try {
			parsed = JSON.parse(readFileSync(path, "utf8"))
		} catch (error) {
			corrupted.push({ file: name, reason: `the record could not be parsed: ${String(error)}` })
			continue
		}
		const shapeProblem = validateAdmissionRecordShape(parsed)
		if (shapeProblem) {
			corrupted.push({ file: name, reason: shapeProblem })
			continue
		}
		records.push(parsed as AdmissionRecord)
	}
	return { records, corrupted }
}

/**
 * Read every admission record from the operator-controlled registry.
 *
 * The registry is READ-ONLY from the host's point of view: the host never
 * writes here.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): the corrupted entries are
 * NOT hidden from the caller. `verifyAdmission` refuses the whole registry
 * when it finds any, so a corrupted record can never fail open.
 */
export const readAdmissionRegistry = (registry: AdmissionRegistry): readonly AdmissionRecord[] =>
	scanAdmissionRegistry(registry).records

/**
 * Resolve EVERY admission record for a policy's source bytes.
 *
 * The lookup is by the SHA-256 of the EXACT source bytes. There is no
 * "nearest match" and no normalisation: if the bytes differ, there is no
 * record.
 *
 * ALL matching records are returned, not just the first. That matters: if an
 * approved record and a revoked record both exist for the same source, the
 * host must see the revoked one. Returning only the first would let an
 * old approval survive a later revocation — a revocation bypass.
 */
export const loadAdmissionRecords = (
	registry: AdmissionRegistry,
	source: string,
	hook: HookId,
): AdmissionRecord[] => {
	const digest = sourceDigest(source)
	return readAdmissionRegistry(registry).filter(
		(record) => record.policySourceSha256 === digest && record.hook === hook,
	)
}

/**
 * Resolve the effective admission record for a policy's source bytes.
 *
 * When several records match, the effective one is the FIRST APPROVED,
 * AUTHORISED record whose content is intact. A revoked, pending, foreign or
 * tampered record does not become the effective record, but it does NOT hide
 * the fact that it exists: `verifyAdmission` inspects every matching record.
 */
export const loadAdmissionRecord = (
	registry: AdmissionRegistry,
	source: string,
	hook: HookId,
): AdmissionRecord | undefined => {
	const matching = loadAdmissionRecords(registry, source, hook)
	return matching.find((record) => {
		const { recordDigest, ...content } = record
		return (
			record.approvalState === "approved" &&
			record.authority.id === registry.authority.id &&
			computeRecordDigest(content) === recordDigest
		)
	})
}

/**
 * Verify an admission against the LIVE identities.
 *
 * This is the check the host performs immediately before execution. Every
 * bound identity is re-derived by the host from the bytes that are actually
 * about to run, and compared against the record. A record that disagrees
 * with reality is refused.
 *
 * The `live` parameter carries the identities the host computed. They are
 * passed in rather than recomputed here so that a witness can substitute an
 * identity to simulate a contract change or an evaluator substitution — the
 * comparison itself is identical in both cases.
 */
export const verifyAdmission = (
	registry: AdmissionRegistry,
	source: string,
	hook: HookId,
	live: {
		contractVersion: string
		contractDigest: string
		evaluatorImplementation: string
		evaluatorArtifactDigest: string
		enabledFunctions: readonly string[]
		enabledFeatures: readonly string[]
		verificationDomain: string
		verifierIdentity: string
		invariantContract: string
	},
): AdmissionVerdict => {
	// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): FAIL CLOSED on a
	// corrupted registry. A record file that cannot be parsed, or that does
	// not have the shape of a record, means the registry is not a
	// trustworthy statement space. Skipping such a file would let a
	// mangled REVOCATION fail open, so the whole registry is refused.
	const scan = scanAdmissionRegistry(registry)
	if (scan.corrupted.length > 0) {
		return {
			admitted: false,
			reason: "registry_corrupt",
			detail: scan.corrupted
				.map((entry) => `${entry.file}: ${entry.reason}`)
				.join("; "),
		}
	}
	const matching = loadAdmissionRecords(registry, source, hook)
	if (matching.length === 0) {
		return {
			admitted: false,
			reason: "no_admission_record",
			detail: `no approved record for source ${sourceDigest(source).slice(0, 12)} on hook ${hook}`,
		}
	}

	// The registry is the operator's statement space about these exact
	// bytes. The host requires that every statement in it about those bytes
	// is coherent: any record that is tampered, revoked, pending, or
	// approved by an authority the host does not recognise REFUSES the
	// policy. Checking only the first match would let a later revocation be
	// masked by an older approval — a revocation bypass.
	let record: AdmissionRecord | undefined
	for (const candidate of matching) {
		// 1. The record must be internally intact.
		const { recordDigest, ...content } = candidate
		if (computeRecordDigest(content) !== recordDigest) {
			return {
				admitted: false,
				reason: "record_digest_mismatch",
				detail: "a record's content does not match its own digest",
				record: candidate,
			}
		}
		// 2. The record must be APPROVED and not revoked.
		if (candidate.approvalState !== "approved") {
			return {
				admitted: false,
				reason: "not_approved",
				detail: `approval state is ${candidate.approvalState}`,
				record: candidate,
			}
		}
		// 3. The authority that approved it must be the one the host
		//    recognises.
		if (candidate.authority.id !== registry.authority.id) {
			return {
				admitted: false,
				reason: "not_approved",
				detail: `approved by ${candidate.authority.id}, recognised authority is ${registry.authority.id}`,
				record: candidate,
			}
		}
		record = candidate
	}
	if (!record) {
		return {
			admitted: false,
			reason: "no_admission_record",
			detail: "no coherent record for these bytes",
		}
	}

	// 4. The record must be for THIS hook.
	if (record.hook !== hook) {
		return { admitted: false, reason: "hook_mismatch", detail: record.hook, record }
	}

	// 5. The contract version and digest must match the live ones.
	if (record.contractVersion !== live.contractVersion || record.contractDigest !== live.contractDigest) {
		return {
			admitted: false,
			reason: "contract_mismatch",
			detail: `record ${record.contractDigest}, live ${live.contractDigest}`,
			record,
		}
	}

	// 6. The evaluator implementation must match.
	if (record.evaluatorImplementation !== live.evaluatorImplementation) {
		return {
			admitted: false,
			reason: "evaluator_implementation_mismatch",
			detail: `record ${record.evaluatorImplementation}, live ${live.evaluatorImplementation}`,
			record,
		}
	}

	// 7. The evaluator ARTEFACT closure must match. This is what catches an
	//    evaluator substitution: swapping the implementation's bytes changes
	//    the closure digest even though the version string is unchanged.
	if (record.evaluatorArtifactDigest !== live.evaluatorArtifactDigest) {
		return {
			admitted: false,
			reason: "evaluator_artifact_mismatch",
			detail: `record ${record.evaluatorArtifactDigest.slice(0, 12)}, live ${live.evaluatorArtifactDigest.slice(0, 12)}`,
			record,
		}
	}

	// 8. The enabled function and feature sets must match the host's.
	if (!sameSet(record.enabledFunctions, live.enabledFunctions)) {
		return {
			admitted: false,
			reason: "enabled_functions_mismatch",
			detail: `record [${record.enabledFunctions.join(",")}], live [${live.enabledFunctions.join(",")}]`,
			record,
		}
	}
	if (!sameSet(record.enabledFeatures, live.enabledFeatures)) {
		return {
			admitted: false,
			reason: "enabled_features_mismatch",
			detail: `record [${record.enabledFeatures.join(",")}], live [${live.enabledFeatures.join(",")}]`,
			record,
		}
	}

	// 9. The verification domain and verifier identity must match.
	if (record.verificationDomain !== live.verificationDomain) {
		return {
			admitted: false,
			reason: "verification_domain_mismatch",
			detail: `record ${record.verificationDomain.slice(0, 12)}, live ${live.verificationDomain.slice(0, 12)}`,
			record,
		}
	}
	if (record.verifierIdentity !== live.verifierIdentity) {
		return {
			admitted: false,
			reason: "verifier_mismatch",
			detail: `record ${record.verifierIdentity}, live ${live.verifierIdentity}`,
			record,
		}
	}

	// 10. The invariant contract must match.
	if (record.invariantContract !== live.invariantContract) {
		return {
			admitted: false,
			reason: "invariant_contract_mismatch",
			detail: `record ${record.invariantContract.slice(0, 12)}, live ${live.invariantContract.slice(0, 12)}`,
			record,
		}
	}

	// 11. The bytes the record admitted must be the bytes about to run.
	const recordedSource = Buffer.from(record.policySourceBase64, "base64").toString("utf8")
	if (recordedSource !== source) {
		return {
			admitted: false,
			reason: "source_substitution",
			detail: "the source bytes differ from the bytes the record admitted",
			record,
		}
	}

	return { admitted: true, record }
}

/**
 * Admit a policy, resolving its admission from the operator-controlled
 * registry.
 *
 * The caller supplies SOURCE BYTES and a hook. It cannot supply an
 * admission object: an admission object supplied by an arbitrary caller is
 * not authority.
 */
export const admitPolicy = (
	registry: AdmissionRegistry,
	source: string,
	hook: HookId,
	live: Parameters<typeof verifyAdmission>[3],
): AdmissionVerdict => verifyAdmission(registry, source, hook, live)

