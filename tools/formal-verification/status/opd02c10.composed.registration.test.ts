/**
 * ACT-CLINEMM-OPD-02-C10 — native registration contract and rejection corpus.
 *
 * LOCAL STRUCTURAL CONTROLS ONLY. Every receipt in this file is a SYNTHETIC
 * test fixture. A positive fixture proves the SCHEMA and the LOGIC of the
 * parser; it is NOT a qualification and it never publishes an accepted index
 * entry. Nothing here asserts CURRENT.
 */
import { createHash } from "node:crypto"
import { describe, expect, it } from "bun:test"
import { buildRegistrations, OPD02_C10_SUBJECT_ID } from "./registrations.ts"
import {
	composedProofClosureMatches,
	composedProofFamilyFor,
} from "./composed-proof-family.ts"
import {
	OPD02_C10_COMPOSED_BINDING_KIND,
	parseOpd02C10ComposedReceipt,
} from "./opd02c10.composed.receipt.ts"
import {
	OPD02_C10_COMPOSED_EVIDENCE_ROOT,
	OPD02_C10_COMPOSED_EXECUTION_OWNER_ACT_ID,
	OPD02_C10_COMPOSED_PHASE_ROSTER,
	OPD02_C10_COMPOSED_RECEIPT_SCHEMA,
	OPD02_C10_COMPOSED_RECEIPT_SCHEMA_VERSION,
	OPD02_C10_COMPOSED_SCOPE,
	OPD02_C10_COMPOSED_SOURCE_INPUTS,
	OPD02_C10_FINAL_PHASE_ID,
} from "../verification/opd02c10.composed.roster.ts"
import type {
	ComposedProofEvidenceView,
	ComposedProofParseOptions,
	ComposedProofProvenance,
} from "./composed-proof-family.ts"

const sha = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")

/** Synthetic evidence view: every committed input has a deterministic digest. */
function fixtureEvidence(overrides: Record<string, string> = {}): ComposedProofEvidenceView {
	const files: Record<string, string> = {}
	for (const spec of OPD02_C10_COMPOSED_SOURCE_INPUTS) files[spec.path] = `input:${spec.path}`
	for (let i = 0; i < 10; i += 1) {
		files[`${OPD02_C10_COMPOSED_EVIDENCE_ROOT}/artefact-${i}.txt`] = `artefact-${i}`
	}
	Object.assign(files, overrides)
	return {
		readText: (p: string) => files[p] ?? null,
		sha256: (p: string) => (files[p] === undefined ? null : sha(files[p])),
	}
}

const provenance: ComposedProofProvenance = {
	resolveTree: () => "0".repeat(40),
	readBlobSha256: () => null,
	readBlobText: () => null,
}

function fixtureOptions(evidence: ComposedProofEvidenceView): ComposedProofParseOptions {
	return {
		evidence,
		provenance,
		expectedExecutionOwnerAct: OPD02_C10_COMPOSED_EXECUTION_OWNER_ACT_ID,
		expectedExecutionSubject: null,
		confinedEvidenceRoot: OPD02_C10_COMPOSED_EVIDENCE_ROOT,
	}
}

/** Build a structurally complete synthetic receipt (NON-QUALIFYING fixture). */
function fixtureReceipt(evidence: ComposedProofEvidenceView): Record<string, unknown> {
	const recordedInputs: Record<string, string> = {}
	for (const spec of OPD02_C10_COMPOSED_SOURCE_INPUTS) {
		recordedInputs[spec.path] = evidence.sha256(spec.path) ?? "ABSENT"
	}
	const artefactKeys = [
		"correspondence.observedRaw",
		"correspondence.expectedPolicyRaw",
		"correspondence.expectedTransportRaw",
		"drift.receipt",
		"proof.verifyReceipt",
		"proof.auditReceipt",
		"proofMutants.receipt",
		"executable.receipt",
		"ctx.ownerReceipt",
		"native.gateReceipt",
	]
	const recordedPhases: Record<string, string> = {
		"correspondence.policyRows": "56",
		"correspondence.policyFields": "137",
		"correspondence.strictRows": "19",
		"correspondence.semanticRows": "12",
		"correspondence.wrapperRows": "9",
		"correspondence.additiveRows": "28",
		"drift.arms": "14",
		"proofMutants.killed": "12",
		"adverse.rejected": "21",
		"executable.classes": "10",
		"correspondence.rawPairComplete": "true",
	}
	for (const key of artefactKeys) {
		const path = `${OPD02_C10_COMPOSED_EVIDENCE_ROOT}/artefact-0.txt`
		const text = evidence.readText(path) as string
		recordedPhases[`${key}.path`] = path
		recordedPhases[`${key}.sha256`] = sha(text)
		recordedPhases[`${key}.bytes`] = String(Buffer.byteLength(text, "utf8"))
	}
	for (const key of [
		"correspondence.admitted",
		"correspondence.postDispatchReverifyClean",
		"drift.allPass",
		"drift.restoredGreen",
		"proof.everyFileVerified",
		"proof.everyFileAudited",
		"proof.assumptionClosureClean",
		"proofMutants.baselineClean",
		"proofMutants.hashesRestored",
		"executable.baselineGreen",
		"executable.hashesRestored",
		"ctx.ownerAdmitted",
		"native.scopedPass",
		"native.a02Admitted",
		"native.afvFresh",
	]) {
		recordedPhases[key] = "true"
	}
	return {
		schema: OPD02_C10_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: OPD02_C10_COMPOSED_RECEIPT_SCHEMA_VERSION,
		subjectId: OPD02_C10_SUBJECT_ID,
		scope: OPD02_C10_COMPOSED_SCOPE,
		executionOwnerAct: OPD02_C10_COMPOSED_EXECUTION_OWNER_ACT_ID,
		executionSubject: { commit: "a".repeat(40), tree: "b".repeat(40) },
		invocationRoot: `${OPD02_C10_COMPOSED_EVIDENCE_ROOT}/native`,
		phases: OPD02_C10_COMPOSED_PHASE_ROSTER.map((id) => ({ id, exit: 0 })),
		finalPhase: { id: OPD02_C10_FINAL_PHASE_ID, exit: 0 },
		verdict: "PASS",
		recordedInputs,
		recordedTools: { dafny: "4.11.0" },
		recordedPinnedEnv: { node: "v22.22.3" },
		recordedPhases,
	}
}

describe("OPD02 C10 native registration", () => {
	it("enrolls exactly one typed composed subject with the ordered roster", () => {
		const enrolled = buildRegistrations().filter((r) => r.subjectId === OPD02_C10_SUBJECT_ID)
		expect(enrolled.length).toBe(1)
		const reg = enrolled[0] as unknown as {
			kind: string
			declaredScope: string
			historical: { disposition: string }
			binding: Record<string, unknown>
		}
		expect(reg.kind).toBe("ACT_LOCAL_QUALIFICATION")
		expect(reg.declaredScope).toBe(OPD02_C10_COMPOSED_SCOPE)
		expect(reg.historical.disposition).toBe("NOT_QUALIFIED")
		expect(reg.binding.kind).toBe(OPD02_C10_COMPOSED_BINDING_KIND)
		expect(reg.binding.requiredPhases).toEqual([...OPD02_C10_COMPOSED_PHASE_ROSTER])
		expect(reg.binding.finalPhaseId).toBe(OPD02_C10_FINAL_PHASE_ID)
		expect(reg.binding.executionOwnerAct).toBe(OPD02_C10_COMPOSED_EXECUTION_OWNER_ACT_ID)
		expect(reg.binding.confinedEvidenceRoot).toBe(OPD02_C10_COMPOSED_EVIDENCE_ROOT)
	})

	it("resolves the adapter and closes the declared closure exactly", () => {
		expect(composedProofFamilyFor(OPD02_C10_COMPOSED_BINDING_KIND)).not.toBeNull()
		const reg = buildRegistrations().filter(
			(r) => r.subjectId === OPD02_C10_SUBJECT_ID,
		)[0] as unknown as {
			kind: string
			subjectId: string
			declaredScope: string
			binding: Record<string, unknown>
		}
		expect(
			composedProofClosureMatches(
				{ subjectId: reg.subjectId, kind: reg.kind, declaredScope: reg.declaredScope },
				reg.binding as never,
			),
		).toBe(true)
	})
})

describe("OPD02 C10 receipt rejection corpus", () => {
	const evidence = fixtureEvidence()
	const base = (): Record<string, unknown> => fixtureReceipt(evidence)
	const parse = (mutate: (r: Record<string, unknown>) => void): string => {
		const r = base()
		mutate(r)
		return (
			parseOpd02C10ComposedReceipt(JSON.stringify(r), fixtureOptions(evidence)).parseError ??
			"ACCEPTED"
		)
	}
	const phases = (r: Record<string, unknown>): Record<string, string> =>
		r.recordedPhases as Record<string, string>

	it("refuses a malformed body", () => {
		expect(parseOpd02C10ComposedReceipt("not json", fixtureOptions(evidence)).parseError).toBe(
			"OPD02C10_RECEIPT_MALFORMED",
		)
	})
	it("refuses a wrong schema / version / subject / scope / owner", () => {
		expect(parse((r) => (r.schema = "OTHER"))).toBe("OPD02C10_RECEIPT_SCHEMA_MISMATCH")
		expect(parse((r) => (r.schemaVersion = "9.9.9"))).toBe(
			"OPD02C10_RECEIPT_SCHEMA_VERSION_MISMATCH",
		)
		expect(parse((r) => (r.subjectId = "other.subject"))).toBe("OPD02C10_RECEIPT_SUBJECT_MISMATCH")
		expect(parse((r) => (r.scope = "OTHER_SCOPE"))).toBe("OPD02C10_RECEIPT_SCOPE_MISMATCH")
		expect(parse((r) => (r.executionOwnerAct = "ACT-OTHER"))).toBe(
			"OPD02C10_RECEIPT_OWNER_MISMATCH",
		)
	})
	it("refuses missing or mismatched subject provenance", () => {
		expect(parse((r) => (r.executionSubject = { commit: "x", tree: "y" }))).toBe(
			"OPD02C10_RECEIPT_SUBJECT_PROVENANCE_MISSING",
		)
		const mismatched = parseOpd02C10ComposedReceipt(JSON.stringify(base()), {
			...fixtureOptions(evidence),
			expectedExecutionSubject: { commit: "c".repeat(40), tree: "d".repeat(40) },
		})
		expect(mismatched.parseError).toBe("OPD02C10_RECEIPT_SUBJECT_PROVENANCE_MISMATCH")
	})
	it("refuses a foreign or escaping invocation root", () => {
		expect(parse((r) => (r.invocationRoot = ".factory/evidence/ACT-OTHER/native"))).toBe(
			"OPD02C10_INVOCATION_ROOT_OUTSIDE_ACT_EVIDENCE_ROOT",
		)
		expect(
			parse((r) => (r.invocationRoot = `${OPD02_C10_COMPOSED_EVIDENCE_ROOT}/../escape`)),
		).toBe("OPD02C10_INVOCATION_ROOT_OUTSIDE_ACT_EVIDENCE_ROOT")
		expect(parse((r) => delete r.invocationRoot)).toBe("OPD02C10_INVOCATION_ROOT_MISSING")
	})
	it("refuses an omitted, duplicated, extra, reordered or unclean phase", () => {
		expect(parse((r) => (r.phases = (r.phases as unknown[]).slice(0, 7)))).toBe(
			"OPD02C10_RECEIPT_PHASE_ROSTER_MISMATCH",
		)
		expect(
			parse((r) => (r.phases = [...(r.phases as unknown[]), { id: "EXTRA", exit: 0 }])),
		).toBe("OPD02C10_RECEIPT_PHASE_ROSTER_MISMATCH")
		expect(
			parse((r) => {
				const p = [...(r.phases as { id: string; exit: number }[])]
				p[1] = { ...p[0]!, exit: 0 }
				r.phases = p
			}),
		).toBe("OPD02C10_RECEIPT_PHASE_ORDER_MISMATCH")
		expect(
			parse((r) => {
				const p = [...(r.phases as { id: string; exit: number }[])]
				p[3] = { ...p[3]!, exit: 3 }
				r.phases = p
			}),
		).toBe("OPD02C10_RECEIPT_PHASE_NOT_CLEAN")
	})
	it("refuses a wrong final phase or a non-PASS verdict", () => {
		expect(parse((r) => (r.finalPhase = { id: "OTHER", exit: 0 }))).toBe(
			"OPD02C10_RECEIPT_FINAL_PHASE_NOT_CLEAN",
		)
		expect(parse((r) => (r.verdict = "GREEN"))).toBe("OPD02C10_RECEIPT_VERDICT_NOT_PASS")
	})
	it("refuses an omitted or mismatched committed input digest", () => {
		const first = OPD02_C10_COMPOSED_SOURCE_INPUTS[0]!.path
		expect(parse((r) => delete (r.recordedInputs as Record<string, string>)[first])).toBe(
			"OPD02C10_RECEIPT_INPUT_DIGEST_INVALID",
		)
		expect(
			parse((r) => ((r.recordedInputs as Record<string, string>)[first] = "f".repeat(64))),
		).toBe("OPD02C10_RECEIPT_INPUT_DIGEST_MISMATCH")
	})
	it("refuses a COHERENT REHASH whose digest cannot match the real artefact bytes", () => {
		const r = base()
		;phases(r)["native.gateReceipt.sha256"] = "e".repeat(64)
		const out = parseOpd02C10ComposedReceipt(JSON.stringify(r), fixtureOptions(evidence))
		expect(out.acceptanceValid).toBe(false)
		expect(out.acceptanceReasons[0]?.code).toBe("OPD02C10_ARTEFACT_DIGEST_MISMATCH")
	})
	it("refuses a 49-only / summary-shaped receipt even with the counters present", () => {
		const r = base()
		delete phases(r)["correspondence.rawPairComplete"]
		const out = parseOpd02C10ComposedReceipt(JSON.stringify(r), fixtureOptions(evidence))
		expect(out.acceptanceValid).toBe(false)
		expect(
			out.acceptanceReasons.some((x) => x.code === "OPD02C10_STRICT_RAW_PAIR_INCOMPLETE"),
		).toBe(true)
	})
	it("refuses a false GREEN: a required counter that does not equal the frozen roster", () => {
		for (const [key, wrong] of [
			["correspondence.policyFields", "49"],
			["correspondence.strictRows", "0"],
			["correspondence.semanticRows", "8"],
			["drift.arms", "16"],
			["proofMutants.killed", "11"],
			["adverse.rejected", "20"],
			["executable.classes", "9"],
		] as const) {
			const r = base()
			phases(r)[key] = wrong
			const out = parseOpd02C10ComposedReceipt(JSON.stringify(r), fixtureOptions(evidence))
			expect(out.acceptanceValid).toBe(false)
			expect(out.acceptanceReasons[0]?.code).toBe("OPD02C10_PHASE_COUNT_MISMATCH")
		}
	})
	it("refuses missing proof / audit / mutation / restore / CTX / native predicates", () => {
		for (const key of [
			"proof.everyFileVerified",
			"proof.everyFileAudited",
			"proof.assumptionClosureClean",
			"proofMutants.hashesRestored",
			"executable.hashesRestored",
			"executable.baselineGreen",
			"ctx.ownerAdmitted",
			"native.scopedPass",
			"native.a02Admitted",
			"native.afvFresh",
		] as const) {
			const r = base()
			delete phases(r)[key]
			const out = parseOpd02C10ComposedReceipt(JSON.stringify(r), fixtureOptions(evidence))
			expect(out.acceptanceValid).toBe(false)
			expect(out.acceptanceReasons[0]?.code).toBe("OPD02C10_PHASE_PREDICATE_NOT_CLEAN")
		}
	})
	it("refuses an absent confined artefact for the CTX owner receipt", () => {
		const r = base()
		phases(r)["ctx.ownerReceipt.path"] = `${OPD02_C10_COMPOSED_EVIDENCE_ROOT}/absent.json`
		const out = parseOpd02C10ComposedReceipt(JSON.stringify(r), fixtureOptions(evidence))
		expect(out.acceptanceValid).toBe(false)
		expect(out.acceptanceReasons[0]?.code).toBe("OPD02C10_ARTEFACT_NOT_IN_SNAPSHOT")
	})
	it("accepts ONE structurally complete NON-QUALIFYING synthetic fixture only", () => {
		const out = parseOpd02C10ComposedReceipt(JSON.stringify(base()), fixtureOptions(evidence))
		expect(out.parseError).toBeNull()
		expect(out.acceptanceValid).toBe(true)
		expect(out.scopeExclusions).toEqual(["OPD02_C10_BOUNDED_SOURCE_QUALIFICATION_ONLY"])
		// The parser never returns a tool path, never mints an acceptance id and
		// never asserts CURRENT: this fixture is schema/logic coverage only.
		expect(out.recordedToolPath).toBeNull()
	})
})
