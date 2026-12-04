/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2) — the FIXED
 * OPERATOR-APPROVED SUBJECT MANIFEST.
 *
 * ## The defect this closes
 *
 * The package build used to MINT the admission record from whatever bytes
 * happened to be on disk. Changing the packaged CEL policy and rebuilding
 * therefore produced a NEW APPROVED admission for the new bytes, with no
 * renewed operator approval and no verification of the change. Approval was
 * a function of the build, not of an operator's decision.
 *
 * ## The subject manifest
 *
 * A subject manifest is the OPERATOR's fixed statement about ONE approved
 * subject. It binds, together:
 *
 *   - the EXACT policy source (digest and size);
 *   - the evaluator implementation and its ARTEFACT CLOSURE digest;
 *   - the hook contract identity (hook, contract version, contract digest);
 *   - the verification domain and the invariant contract;
 *   - the SUCCESSFUL VERIFICATION RECEIPT that qualified the subject.
 *
 * The manifest is FIXED: it is an INPUT to the build, never an output of
 * it. The build VERIFIES the live bytes against it and fails closed on any
 * difference. Changing any approved component therefore requires an
 * explicit requalification and a renewed operator approval — which is a
 * change to the manifest and to the receipt it names.
 *
 * ## What this is NOT
 *
 * This is NOT adversarial same-user filesystem protection. The manifest and
 * the receipt live in the same tree as the policy, so a party who can edit
 * all of them can also edit the manifest. What it does establish is that
 * approval is a DELIBERATE, REVIEWED artefact rather than a build
 * side-effect, and that an unreviewed byte change cannot silently inherit
 * an existing approval.
 */
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import type { HookId } from "./transport"

/** The version of the approved-subject manifest this module understands. */
export const APPROVED_SUBJECT_MANIFEST_VERSION = "hep-approved-subject-v1"

/**
 * The operator's FIXED statement about one approved subject.
 *
 * Every field is a bound identity: the build compares each one against the
 * LIVE bytes it is about to ship.
 */
export interface ApprovedSubjectManifest {
	readonly manifestVersion: string
	/** The stable identifier of the approved subject. */
	readonly subjectId: string
	/** The hook the subject is approved for. */
	readonly hook: HookId
	/** The contract version the subject was approved against. */
	readonly contractVersion: string
	/** The EXACT approved policy source. */
	readonly policy: {
		/** The package-relative path of the approved policy. */
		readonly path: string
		/** SHA-256 over the exact policy source bytes. */
		readonly sourceSha256: string
		/** The size of the approved policy source, in bytes. */
		readonly sourceBytes: number
	}
	/** The approved evaluator implementation and its artefact closure. */
	readonly evaluator: {
		readonly implementation: string
		/** The digest over the WHOLE participating evaluator closure. */
		readonly closureDigest: string
	}
	/** The hook contract identity: `hook@contractVersion#schemaDigest`. */
	readonly hookContractDigest: string
	/** The verification domain the subject was verified over. */
	readonly verificationDomain: string
	/** The invariant contract in force at approval. */
	readonly invariantContract: string
	/** The verifier that verified the subject. */
	readonly verifierIdentity: string
	/** The successful verification receipt that qualified the subject. */
	readonly verificationReceipt: {
		/** The package-relative path of the receipt. */
		readonly path: string
		/** The receipt's own self-identity. */
		readonly receiptIdentity: string
	}
	/** The authority that approved the subject. */
	readonly authority: { readonly id: string; readonly description: string }
	/** When the subject was approved (ISO-8601). */
	readonly approvedAt: string
}

/**
 * The verification receipt the manifest names.
 *
 * Only the fields the subject manifest binds are read; the receipt is
 * otherwise the predecessor's evidence artefact, unchanged.
 */
export interface ApprovedSubjectReceipt {
	readonly receiptVersion?: string
	readonly status?: string
	readonly receiptIdentity?: string
	readonly policy?: { readonly sourceSha256?: string; readonly sourceBytes?: number }
	readonly identities?: {
		readonly hookContractIdentity?: string
		readonly evaluatorImplementation?: string
		readonly evaluatorClosureDigest?: string
		readonly verificationDomain?: string
		readonly invariantContract?: string
		readonly contractVersion?: string
	}
}

/** Why an approved subject was refused. The values are NOT interchangeable. */
export type ApprovedSubjectRejectionReason =
	| "manifest_missing"
	| "manifest_malformed"
	| "receipt_missing"
	| "receipt_malformed"
	| "receipt_not_verified"
	| "receipt_identity_mismatch"
	| "receipt_binding_mismatch"
	| "policy_source_mismatch"
	| "evaluator_implementation_mismatch"
	| "evaluator_closure_mismatch"
	| "hook_contract_mismatch"
	| "verification_domain_mismatch"
	| "invariant_contract_mismatch"

export interface ApprovedSubjectVerdict {
	/** TRUE only when the live subject IS the approved subject. */
	readonly approved: boolean
	readonly reason?: ApprovedSubjectRejectionReason
	readonly detail?: string
}

/**
 * The LIVE identities of the bytes a build is about to ship.
 *
 * They are derived from the bytes themselves, never from the manifest.
 */
export interface ApprovedSubjectLiveIdentities {
	readonly policySourceSha256: string
	readonly policySourceBytes: number
	readonly evaluatorImplementation: string
	readonly evaluatorClosureDigest: string
	readonly hookContractDigest: string
	readonly verificationDomain: string
	readonly invariantContract: string
}

/** SHA-256 over the given text, as lowercase hex. */
export const subjectDigest = (text: string): string =>
	createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex")

/**
 * The self-identity of a verification receipt.
 *
 * It is the SHA-256 over the receipt's own canonical body, excluding the
 * identity field itself — the same rule the receipt's producer used.
 */
export const receiptIdentityOf = (receipt: ApprovedSubjectReceipt): string => {
	const { receiptIdentity: _stated, ...body } = receipt
	return subjectDigest(JSON.stringify(body, null, 2))
}

/**
 * Read and parse an approved-subject manifest.
 *
 * A missing or malformed manifest is REFUSED, never defaulted: there is no
 * "no manifest means anything goes" path.
 */
export const readApprovedSubjectManifest = (
	path: string,
): ApprovedSubjectVerdict & { manifest?: ApprovedSubjectManifest } => {
	let raw: string
	try {
		raw = readFileSync(path, "utf8")
	} catch {
		return { approved: false, reason: "manifest_missing", detail: `the manifest ${path} could not be read` }
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(raw)
	} catch {
		return { approved: false, reason: "manifest_malformed", detail: `the manifest ${path} is not JSON` }
	}
	const manifest = parsed as ApprovedSubjectManifest
	if (manifest?.manifestVersion !== APPROVED_SUBJECT_MANIFEST_VERSION) {
		return {
			approved: false,
			reason: "manifest_malformed",
			detail: `the manifest version is ${String(manifest?.manifestVersion)}, expected ${APPROVED_SUBJECT_MANIFEST_VERSION}`,
		}
	}
	if (
		typeof manifest.policy?.sourceSha256 !== "string" ||
		typeof manifest.evaluator?.closureDigest !== "string" ||
		typeof manifest.hookContractDigest !== "string" ||
		typeof manifest.verificationDomain !== "string" ||
		typeof manifest.invariantContract !== "string" ||
		typeof manifest.verificationReceipt?.receiptIdentity !== "string"
	) {
		return { approved: false, reason: "manifest_malformed", detail: "the manifest does not carry every bound identity" }
	}
	return { approved: true, manifest }
}

/**
 * Read and parse a verification receipt.
 *
 * A missing or malformed receipt is REFUSED: an unverifiable subject is
 * not an approved subject.
 */
export const readApprovedSubjectReceipt = (
	path: string,
): ApprovedSubjectVerdict & { receipt?: ApprovedSubjectReceipt } => {
	let raw: string
	try {
		raw = readFileSync(path, "utf8")
	} catch {
		return { approved: false, reason: "receipt_missing", detail: `the verification receipt ${path} could not be read` }
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(raw)
	} catch {
		return { approved: false, reason: "receipt_malformed", detail: `the verification receipt ${path} is not JSON` }
	}
	const receipt = parsed as ApprovedSubjectReceipt
	if (typeof receipt !== "object" || receipt === null || typeof receipt.status !== "string") {
		return { approved: false, reason: "receipt_malformed", detail: "the verification receipt does not carry a status" }
	}
	return { approved: true, receipt }
}

/**
 * Verify the LIVE subject against the fixed operator-approved manifest.
 *
 * The manifest is the approval; the live identities are the candidate. A
 * candidate that differs from the approval in ANY bound component is
 * refused, and the build then mints nothing.
 */
export const verifyApprovedSubject = (
	manifest: ApprovedSubjectManifest,
	receipt: ApprovedSubjectReceipt,
	live: ApprovedSubjectLiveIdentities,
): ApprovedSubjectVerdict => {
	// 1. The receipt must be a SUCCESSFUL verification receipt.
	if (receipt.status !== "VERIFIED") {
		return {
			approved: false,
			reason: "receipt_not_verified",
			detail: `the verification receipt status is ${String(receipt.status)}`,
		}
	}
	// 2. The receipt must be INTACT: its content must match its own
	//    identity, so a receipt cannot be edited after verification.
	if (receipt.receiptIdentity !== receiptIdentityOf(receipt)) {
		return {
			approved: false,
			reason: "receipt_identity_mismatch",
			detail: "the receipt content does not match its own identity",
		}
	}
	// 3. The manifest must name THIS receipt.
	if (manifest.verificationReceipt.receiptIdentity !== receipt.receiptIdentity) {
		return {
			approved: false,
			reason: "receipt_identity_mismatch",
			detail: `the manifest names receipt ${manifest.verificationReceipt.receiptIdentity.slice(0, 12)}, the receipt is ${String(receipt.receiptIdentity).slice(0, 12)}`,
		}
	}
	// 4. The receipt must bind the SAME identities the manifest binds.
	const receiptIdentities = receipt.identities
	const receiptBindingMismatch =
		(receipt.policy?.sourceSha256 !== undefined && receipt.policy.sourceSha256 !== manifest.policy.sourceSha256) ||
		(receiptIdentities?.hookContractIdentity !== undefined &&
			receiptIdentities.hookContractIdentity !== manifest.hookContractDigest) ||
		(receiptIdentities?.evaluatorClosureDigest !== undefined &&
			receiptIdentities.evaluatorClosureDigest !== manifest.evaluator.closureDigest) ||
		(receiptIdentities?.verificationDomain !== undefined &&
			receiptIdentities.verificationDomain !== manifest.verificationDomain) ||
		(receiptIdentities?.invariantContract !== undefined &&
			receiptIdentities.invariantContract !== manifest.invariantContract) ||
		(receiptIdentities?.contractVersion !== undefined &&
			receiptIdentities.contractVersion !== manifest.contractVersion)
	if (receiptBindingMismatch) {
		return {
			approved: false,
			reason: "receipt_binding_mismatch",
			detail: "the verification receipt binds identities that differ from the approved subject manifest",
		}
	}
	// 5. The LIVE bytes must be the approved bytes, component by component.
	if (live.policySourceSha256 !== manifest.policy.sourceSha256) {
		return {
			approved: false,
			reason: "policy_source_mismatch",
			detail: `the live policy is ${live.policySourceSha256.slice(0, 12)}, the approved policy is ${manifest.policy.sourceSha256.slice(0, 12)}`,
		}
	}
	if (live.policySourceBytes !== manifest.policy.sourceBytes) {
		return {
			approved: false,
			reason: "policy_source_mismatch",
			detail: `the live policy is ${live.policySourceBytes} bytes, the approved policy is ${manifest.policy.sourceBytes} bytes`,
		}
	}
	if (live.evaluatorImplementation !== manifest.evaluator.implementation) {
		return {
			approved: false,
			reason: "evaluator_implementation_mismatch",
			detail: `the live evaluator is ${live.evaluatorImplementation}, the approved evaluator is ${manifest.evaluator.implementation}`,
		}
	}
	if (live.evaluatorClosureDigest !== manifest.evaluator.closureDigest) {
		return {
			approved: false,
			reason: "evaluator_closure_mismatch",
			detail: `the live evaluator closure is ${live.evaluatorClosureDigest.slice(0, 12)}, the approved closure is ${manifest.evaluator.closureDigest.slice(0, 12)}`,
		}
	}
	if (live.hookContractDigest !== manifest.hookContractDigest) {
		return {
			approved: false,
			reason: "hook_contract_mismatch",
			detail: `the live hook contract is ${live.hookContractDigest.slice(0, 12)}, the approved one is ${manifest.hookContractDigest.slice(0, 12)}`,
		}
	}
	if (live.verificationDomain !== manifest.verificationDomain) {
		return {
			approved: false,
			reason: "verification_domain_mismatch",
			detail: `the live verification domain is ${live.verificationDomain.slice(0, 12)}, the approved one is ${manifest.verificationDomain.slice(0, 12)}`,
		}
	}
	if (live.invariantContract !== manifest.invariantContract) {
		return {
			approved: false,
			reason: "invariant_contract_mismatch",
			detail: `the live invariant contract is ${live.invariantContract.slice(0, 12)}, the approved one is ${manifest.invariantContract.slice(0, 12)}`,
		}
	}
	return { approved: true }
}



