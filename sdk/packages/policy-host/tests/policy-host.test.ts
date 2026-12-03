/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — package unit suite.
 *
 * These are the PURE properties of the host: the ones that hold without
 * spawning a child process, and that therefore can be asserted cheaply and
 * deterministically on every run.
 *
 * The execution-boundary, admission and decision-ownership properties that
 * require a live evaluator child are witnessed by the executable witness
 * scripts under `scripts/`, whose results are the ACT's evidence.
 */
import { describe, expect, it } from "vitest"
import {
	computeRecordDigest,
	createAdmissionRecord,
	sourceDigest,
} from "../src/admission"
import { computeEvaluatorArtifactIdentity } from "../src/artifacts"
import {
	ENUMERATE_DOMAIN,
	INCUMBENT_DECISION,
	domainStateId,
	guardDecision,
	invariantContractIdentity,
	isMandatoryCompaction,
	verificationDomainIdentity,
} from "../src/invariants"
import { EXPECTED_DECISION } from "../src/host"
import { CONTRACT_VERSION, contractIdentity, schemaDigest } from "../src/transport"

const AUTHORITY = { id: "operator", description: "the repository operator" }
const VERIFIER = "hep-domain-verifier-v1"
const SOURCE = '"COMPACT"'

describe("the declared compaction domain", () => {
	it("is exactly the 16 combinations of the four booleans", () => {
		expect(ENUMERATE_DOMAIN).toHaveLength(16)
		expect(new Set(ENUMERATE_DOMAIN.map(domainStateId)).size).toBe(16)
	})

	it("has an independently authored expectation for every state", () => {
		for (const state of ENUMERATE_DOMAIN) {
			expect(EXPECTED_DECISION[domainStateId(state)]).toBeDefined()
		}
	})
})

describe("the protected invariant", () => {
	it("treats deferral as inadmissible when compaction is mandatory", () => {
		const state = {
			measurementAvailable: true,
			pressureHigh: true,
			experimentActive: false,
			atWorkBoundary: false,
		}
		expect(isMandatoryCompaction(state)).toBe(true)
		const verdict = guardDecision(state, "DEFER")
		expect(verdict.admissible).toBe(false)
		expect(verdict.reason).toBe("violates_mandatory_compaction_invariant")
	})

	it("permits deferral exactly while an experiment withholds the boundary", () => {
		const state = {
			measurementAvailable: true,
			pressureHigh: true,
			experimentActive: true,
			atWorkBoundary: false,
		}
		expect(isMandatoryCompaction(state)).toBe(false)
		expect(guardDecision(state, "DEFER").admissible).toBe(true)
	})

	it("refuses a well-typed but semantically invalid decision", () => {
		const state = {
			measurementAvailable: true,
			pressureHigh: true,
			experimentActive: false,
			atWorkBoundary: false,
		}
		const verdict = guardDecision(state, "COMPACT_NOW")
		expect(verdict.admissible).toBe(false)
		expect(verdict.reason).toContain("unknown_action")
	})

	it("has a stable identity", () => {
		expect(invariantContractIdentity()).toBe(invariantContractIdentity())
		expect(invariantContractIdentity()).toHaveLength(64)
		expect(verificationDomainIdentity()).toHaveLength(64)
	})
})

describe("the admission record", () => {
	it("is self-digesting", () => {
		const record = createAdmissionRecord({
			source: SOURCE,
			hook: "compaction",
			contractVersion: CONTRACT_VERSION,
			authority: AUTHORITY,
			verifierIdentity: VERIFIER,
		})
		const { recordDigest, ...content } = record
		expect(computeRecordDigest(content)).toBe(recordDigest)
	})

	it("changes its digest when any bound identity changes", () => {
		const base = createAdmissionRecord({
			source: SOURCE,
			hook: "compaction",
			contractVersion: CONTRACT_VERSION,
			authority: AUTHORITY,
			verifierIdentity: VERIFIER,
		})
		const other = createAdmissionRecord({
			source: SOURCE,
			hook: "compaction",
			contractVersion: CONTRACT_VERSION,
			authority: AUTHORITY,
			verifierIdentity: "someone-else",
		})
		expect(other.recordDigest).not.toBe(base.recordDigest)
	})

	it("binds the exact source bytes", () => {
		expect(sourceDigest(SOURCE)).not.toBe(sourceDigest(`${SOURCE} `))
	})
})

describe("the identities", () => {
	it("binds the contract version and the schema digest", () => {
		expect(contractIdentity("compaction")).toBe(
			`compaction@${CONTRACT_VERSION}#${schemaDigest()}`,
		)
		expect(contractIdentity("compaction", "other")).not.toBe(contractIdentity("compaction"))
	})

	it("covers the whole evaluator artefact closure, not an entry point alone", () => {
		const identity = computeEvaluatorArtifactIdentity()
		expect(identity.closureDigest).toHaveLength(64)
		expect(identity.closure.length).toBeGreaterThan(3)
		expect(identity.closure.some((entry) => entry.path === "worker.mjs")).toBe(true)
		expect(identity.closure.some((entry) => entry.path === "schemas.json")).toBe(true)
		expect(identity.closure.some((entry) => entry.path.startsWith("cel/"))).toBe(true)
	})
})

describe("the incumbent", () => {
	it("is owned by the host and is a valid decision", () => {
		expect(INCUMBENT_DECISION).toBe("USE_DEFAULT")
		expect(
			guardDecision(
				{ measurementAvailable: true, pressureHigh: true, experimentActive: false, atWorkBoundary: false },
				INCUMBENT_DECISION,
			).admissible,
		).toBe(true)
	})
})
