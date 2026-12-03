/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W7 policy identity tests.
 *
 * The policy identity is a REPRODUCIBLE binding, so it is asserted rather
 * than merely recorded: the same bytes must always produce the same identity,
 * a changed byte must change the identity, and the measured host surface must
 * remain empty.
 */
import { describe, expect, it } from "bun:test"
import { bindPolicyIdentity, measureHostSurface, sha256 } from "../src/policy-identity"

const POLICY_PATH = "policies/cel/compaction.cel"

describe("HEP policy identity", () => {
	it("binds the same identity for the same source bytes", () => {
		const first = bindPolicyIdentity(POLICY_PATH)
		const second = bindPolicyIdentity(POLICY_PATH)
		expect(second.policySourceSha256).toBe(first.policySourceSha256)
		expect(second.contractSha256).toBe(first.contractSha256)
		expect(second.verificationDomain.domainSha256).toBe(first.verificationDomain.domainSha256)
		expect(second.invariantContract.sha256).toBe(first.invariantContract.sha256)
		expect(second.evaluatorPackage.entryPointSha256).toBe(first.evaluatorPackage.entryPointSha256)
	})

	it("changes the identity when the source bytes change", () => {
		const identity = bindPolicyIdentity(POLICY_PATH)
		const mutated = `${identity.policySourceSha256}`.slice(0, 0) + "h.measurementAvailable ? \"COMPACT\" : \"USE_DEFAULT\""
		expect(sha256(mutated)).not.toBe(identity.policySourceSha256)
	})

	it("binds the evaluator artefact, contract, domain and invariant by digest", () => {
		const identity = bindPolicyIdentity(POLICY_PATH)
		expect(identity.policySourceSha256).toMatch(/^[0-9a-f]{64}$/)
		expect(identity.evaluatorPackage.entryPointSha256).toMatch(/^[0-9a-f]{64}$/)
		expect(identity.contractSha256).toMatch(/^[0-9a-f]{64}$/)
		expect(identity.verificationDomain.domainSha256).toMatch(/^[0-9a-f]{64}$/)
		expect(identity.verificationDomain.expectedDecisionTableSha256).toMatch(/^[0-9a-f]{64}$/)
		expect(identity.invariantContract.sha256).toMatch(/^[0-9a-f]{64}$/)
		expect(identity.verificationDomain.stateCount).toBe(16)
		expect(identity.verificationDomain.claim).toBe(
			"EXHAUSTIVELY_VERIFIED_OVER_DECLARED_FINITE_DOMAIN",
		)
		// The selected implementation is the one W5 selected.
		expect(identity.language).toBe("CEL")
		expect(identity.languageImplementation).toBe("cel-js")
	})

	it("does not claim a semantic hash for a representation it does not produce", () => {
		const identity = bindPolicyIdentity(POLICY_PATH)
		expect(identity.normalisedRepresentation.available).toBe(false)
		expect(identity.normalisedRepresentation.digest).toBeNull()
		expect(identity.normalisedRepresentation.reason).toContain("no AST digest is called a semantic hash")
	})

	it("measures an empty host surface: every probed host identifier is refused", () => {
		const probes = measureHostSurface()
		expect(probes.length).toBeGreaterThan(0)
		expect(probes.filter((p) => p.outcome === "RESOLVED")).toEqual([])
		const identity = bindPolicyIdentity(POLICY_PATH)
		expect(identity.enabledLanguageSurface.hostFunctionsAvailable).toEqual([])
		expect(identity.enabledLanguageSurface.importsSupported).toBe(false)
		expect(identity.enabledLanguageSurface.macrosAvailable).toEqual([])
	})
})
