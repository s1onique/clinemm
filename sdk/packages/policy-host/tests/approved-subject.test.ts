/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2) — the PACKAGED
 * APPROVAL AUTHORITY regression suite.
 *
 * The defect it closes: the package build MINTED the admission record from
 * whatever bytes were on disk, so changing the packaged CEL policy and
 * rebuilding produced a NEW APPROVED admission for the new bytes, with no
 * renewed operator approval.
 *
 * The repair: a FIXED operator-approved SUBJECT MANIFEST binds the exact
 * policy source, the evaluator closure, the hook contract, the
 * verification domain and invariant contract, and a successful verification
 * receipt. The build VERIFIES the live bytes against it and fails closed.
 *
 * These tests drive the REAL manifest, the REAL reviewed receipt and the
 * REAL live identities of the package's own bytes.
 */
import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import {
	readApprovedSubjectManifest,
	readApprovedSubjectReceipt,
	receiptIdentityOf,
	verifyApprovedSubject,
	type ApprovedSubjectLiveIdentities,
	type ApprovedSubjectManifest,
	type ApprovedSubjectReceipt,
} from "../src/approved-subject"
import {
	createAdmissionRecord,
	invariantContractIdentityFor,
	sourceDigest,
	verificationDomainIdentityFor,
} from "../src/admission"
import { computeEvaluatorArtifactIdentity } from "../src/artifacts"
import { CONTRACT_VERSION, contractIdentity } from "../src/transport"

const HERE = fileURLToPath(new URL("..", import.meta.url))
const HOOK = "compactionProduction" as const

/** The manifest and receipt the package ships. */
const MANIFEST_PATH = join(HERE, "policies", "compaction-shadow-v1.approved-subject.json")

const loadManifest = (): ApprovedSubjectManifest => {
	const read = readApprovedSubjectManifest(MANIFEST_PATH)
	expect(read.approved).toBe(true)
	expect(read.manifest).toBeDefined()
	return read.manifest as ApprovedSubjectManifest
}

const loadReceipt = (manifest: ApprovedSubjectManifest): ApprovedSubjectReceipt => {
	const read = readApprovedSubjectReceipt(join(HERE, manifest.verificationReceipt.path))
	expect(read.approved).toBe(true)
	expect(read.receipt).toBeDefined()
	return read.receipt as ApprovedSubjectReceipt
}

/**
 * The LIVE identities of the package's own bytes.
 *
 * They are derived from the source tree, which the build copies verbatim
 * into `dist`, so they are the identities the build verifies.
 */
const liveIdentities = (): ApprovedSubjectLiveIdentities => {
	const policySource = readFileSync(
		join(HERE, "policies", "compaction-shadow-v1.cel"),
		"utf8",
	)
	const artifact = computeEvaluatorArtifactIdentity({
		workerPath: join(HERE, "src", "worker.mjs"),
		schemaPath: join(HERE, "src", "schemas.json"),
		// ACT-HEP-TWL-EVALUATOR-IDENTITY-01: the live evaluator identity is
		// HOOK-BOUND, exactly as the build derives it, so this helper and the
		// build agree on the identity the manifest and receipt bind.
		hook: HOOK,
	})
	const manifest = loadManifest()
	// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2): the admission
	// record the LIVE bytes mint. It is the binding that covers the
	// manifest's verifier identity and approving authority together.
	const admission = createAdmissionRecord({
		source: policySource,
		hook: HOOK,
		contractVersion: CONTRACT_VERSION,
		authority: manifest.authority,
		verifierIdentity: manifest.verifierIdentity,
		approvalState: "approved",
		approvedAt: manifest.approvedAt,
		evaluatorArtifact: artifact,
	})
	return {
		policySourceSha256: sourceDigest(policySource),
		policySourceBytes: Buffer.byteLength(policySource, "utf8"),
		evaluatorImplementation: artifact.implementation,
		evaluatorClosureDigest: artifact.closureDigest,
		hookContractDigest: contractIdentity(HOOK, CONTRACT_VERSION),
		verificationDomain: verificationDomainIdentityFor(HOOK),
		invariantContract: invariantContractIdentityFor(HOOK),
		admissionRecordDigest: admission.recordDigest,
	}
}

describe("ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2) — packaged approval authority", () => {
	it("the SHIPPED manifest, receipt and live bytes are mutually consistent", () => {
		const manifest = loadManifest()
		const receipt = loadReceipt(manifest)

		// The receipt is a SUCCESSFUL verification receipt and it is INTACT.
		expect(receipt.status).toBe("VERIFIED")
		expect(receipt.receiptIdentity).toBe(receiptIdentityOf(receipt))

		// The manifest names THIS receipt.
		expect(manifest.verificationReceipt.receiptIdentity).toBe(receipt.receiptIdentity)

		// The LIVE bytes ARE the approved bytes.
		const verdict = verifyApprovedSubject(manifest, receipt, liveIdentities())
		expect(verdict.approved).toBe(true)
		expect(verdict.reason).toBeUndefined()
	})

	it("a CHANGED packaged policy is REFUSED — it cannot inherit the existing approval", () => {
		const manifest = loadManifest()
		const receipt = loadReceipt(manifest)
		const live = liveIdentities()

		// The defect: the build used to mint a fresh APPROVED admission for
		// these changed bytes. The verification now REFUSES them.
		const changed = { ...live, policySourceSha256: "0".repeat(64) }
		const verdict = verifyApprovedSubject(manifest, receipt, changed)
		expect(verdict.approved).toBe(false)
		expect(verdict.reason).toBe("policy_source_mismatch")
	})

	it("EVERY bound component must match — changing any one requires requalification", () => {
		const manifest = loadManifest()
		const receipt = loadReceipt(manifest)
		const live = liveIdentities()

		const cases: readonly {
			readonly name: string
			readonly mutate: (ids: ApprovedSubjectLiveIdentities) => ApprovedSubjectLiveIdentities
			readonly reason: string
		}[] = [
			{
				name: "policy source size",
				mutate: (ids) => ({ ...ids, policySourceBytes: ids.policySourceBytes + 1 }),
				reason: "policy_source_mismatch",
			},
			{
				name: "evaluator implementation",
				mutate: (ids) => ({ ...ids, evaluatorImplementation: "@marcbachmann/cel-js@0.0.0" }),
				reason: "evaluator_implementation_mismatch",
			},
			{
				name: "evaluator closure",
				mutate: (ids) => ({ ...ids, evaluatorClosureDigest: "1".repeat(64) }),
				reason: "evaluator_closure_mismatch",
			},
			{
				name: "hook contract",
				mutate: (ids) => ({ ...ids, hookContractDigest: "2".repeat(64) }),
				reason: "hook_contract_mismatch",
			},
			{
				name: "verification domain",
				mutate: (ids) => ({ ...ids, verificationDomain: "3".repeat(64) }),
				reason: "verification_domain_mismatch",
			},
			{
				name: "invariant contract",
				mutate: (ids) => ({ ...ids, invariantContract: "4".repeat(64) }),
				reason: "invariant_contract_mismatch",
			},
		]

		for (const entry of cases) {
			const verdict = verifyApprovedSubject(manifest, receipt, entry.mutate(live))
			expect(verdict.approved, entry.name).toBe(false)
			expect(verdict.reason, entry.name).toBe(entry.reason)
		}
	})

	it("a FAILED or TAMPERED verification receipt is REFUSED", () => {
		const manifest = loadManifest()
		const receipt = loadReceipt(manifest)
		const live = liveIdentities()

		// A receipt that did not verify successfully approves nothing.
		const failed = verifyApprovedSubject(manifest, { ...receipt, status: "FAILED" }, live)
		expect(failed.approved).toBe(false)
		expect(failed.reason).toBe("receipt_not_verified")

		// A receipt whose CONTENT was edited after verification is refused:
		// its own identity no longer matches its body.
		const tampered = verifyApprovedSubject(
			manifest,
			{ ...receipt, policy: { ...receipt.policy, sourceSha256: "5".repeat(64) } },
			live,
		)
		expect(tampered.approved).toBe(false)
		expect(tampered.reason).toBe("receipt_identity_mismatch")
	})

	it("a receipt that OMITS a mandatory binding is REFUSED, not silently accepted", () => {
		const manifest = loadManifest()
		const receipt = loadReceipt(manifest)
		const live = liveIdentities()

		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2): the
		// predecessor compared a receipt binding ONLY when it was
		// defined, so a receipt that said NOTHING about a bound
		// component passed. Every omission below must now be REFUSED.
		const omissions: readonly {
			readonly name: string
			readonly omit: (r: ApprovedSubjectReceipt) => ApprovedSubjectReceipt
		}[] = [
			{
				name: "policy.sourceSha256",
				omit: (r) => ({ ...r, policy: { sourceBytes: r.policy?.sourceBytes } }),
			},
			{
				name: "policy.sourceBytes",
				omit: (r) => ({ ...r, policy: { sourceSha256: r.policy?.sourceSha256 } }),
			},
			{
				name: "identities.evaluatorImplementation",
				omit: (r) => ({
					...r,
					identities: { ...r.identities, evaluatorImplementation: undefined },
				}),
			},
			{
				name: "identities.evaluatorClosureDigest",
				omit: (r) => ({
					...r,
					identities: { ...r.identities, evaluatorClosureDigest: undefined },
				}),
			},
			{
				name: "identities.verificationDomain",
				omit: (r) => ({
					...r,
					identities: { ...r.identities, verificationDomain: undefined },
				}),
			},
			{
				name: "identities.invariantContract",
				omit: (r) => ({
					...r,
					identities: { ...r.identities, invariantContract: undefined },
				}),
			},
			{
				name: "identities.contractVersion",
				omit: (r) => ({
					...r,
					identities: { ...r.identities, contractVersion: undefined },
				}),
			},
			{
				name: "approval.authority.id",
				omit: (r) => ({ ...r, approval: { ...r.approval, authority: undefined } }),
			},
			{
				name: "approval.approvalState",
				omit: (r) => ({ ...r, approval: { ...r.approval, approvalState: undefined } }),
			},
			{
				name: "approval.admissionRecordDigest",
				omit: (r) => ({ ...r, approval: { ...r.approval, admissionRecordDigest: undefined } }),
			},
		]

		for (const entry of omissions) {
			const omitted = entry.omit(receipt)
			// The receipt is re-digested so the omission is the ONLY defect:
			// the receipt stays intact, and it is the BINDING that is missing.
			const resealed = { ...omitted, receiptIdentity: receiptIdentityOf(omitted) }
			const sealedManifest = {
				...manifest,
				verificationReceipt: { ...manifest.verificationReceipt, receiptIdentity: resealed.receiptIdentity },
			}
			const verdict = verifyApprovedSubject(sealedManifest, resealed, live)
			expect(verdict.approved, entry.name).toBe(false)
			expect(verdict.reason, entry.name).toBe("receipt_binding_missing")
			expect(verdict.detail, entry.name).toContain(entry.name)
		}
	})

	it("a receipt that binds a DIFFERENT authority or admission record is REFUSED", () => {
		const manifest = loadManifest()
		const receipt = loadReceipt(manifest)
		const live = liveIdentities()

		const foreignAuthority = {
			...receipt,
			approval: {
				...receipt.approval,
				authority: { id: "somebody-else", description: "not the approving authority" },
			},
		}
		const authorityVerdict = verifyApprovedSubject(
			{ ...manifest, verificationReceipt: { ...manifest.verificationReceipt, receiptIdentity: receiptIdentityOf(foreignAuthority) } },
			{ ...foreignAuthority, receiptIdentity: receiptIdentityOf(foreignAuthority) },
			live,
		)
		expect(authorityVerdict.approved).toBe(false)
		expect(authorityVerdict.reason).toBe("receipt_binding_mismatch")

		const foreignAdmission = {
			...receipt,
			approval: { ...receipt.approval, admissionRecordDigest: "9".repeat(64) },
		}
		const admissionVerdict = verifyApprovedSubject(
			{ ...manifest, verificationReceipt: { ...manifest.verificationReceipt, receiptIdentity: receiptIdentityOf(foreignAdmission) } },
			{ ...foreignAdmission, receiptIdentity: receiptIdentityOf(foreignAdmission) },
			live,
		)
		expect(admissionVerdict.approved).toBe(false)
		expect(admissionVerdict.reason).toBe("receipt_binding_mismatch")
	})

	it("a MISSING or MALFORMED manifest is REFUSED, never defaulted", () => {
		const missing = readApprovedSubjectManifest(join(HERE, "policies", "does-not-exist.json"))
		expect(missing.approved).toBe(false)
		expect(missing.reason).toBe("manifest_missing")

		const missingReceipt = readApprovedSubjectReceipt(join(HERE, "policies", "does-not-exist.json"))
		expect(missingReceipt.approved).toBe(false)
		expect(missingReceipt.reason).toBe("receipt_missing")
	})
})

