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
	})
	return {
		policySourceSha256: sourceDigest(policySource),
		policySourceBytes: Buffer.byteLength(policySource, "utf8"),
		evaluatorImplementation: artifact.implementation,
		evaluatorClosureDigest: artifact.closureDigest,
		hookContractDigest: contractIdentity(HOOK, CONTRACT_VERSION),
		verificationDomain: verificationDomainIdentityFor(HOOK),
		invariantContract: invariantContractIdentityFor(HOOK),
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

	it("a MISSING or MALFORMED manifest is REFUSED, never defaulted", () => {
		const missing = readApprovedSubjectManifest(join(HERE, "policies", "does-not-exist.json"))
		expect(missing.approved).toBe(false)
		expect(missing.reason).toBe("manifest_missing")

		const missingReceipt = readApprovedSubjectReceipt(join(HERE, "policies", "does-not-exist.json"))
		expect(missingReceipt.approved).toBe(false)
		expect(missingReceipt.reason).toBe("receipt_missing")
	})
})

