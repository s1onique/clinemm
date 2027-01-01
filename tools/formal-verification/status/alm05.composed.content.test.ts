// ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01
//
// W5/R4b — CONTENT-DERIVED RECEIPT VALIDATION CONTROLS.
//
// A SYNTHETIC contract-shaped receipt + artifact map is the positive base (NOT
// native evidence). Each negative is an INDEPENDENT single-cause mutation whose
// artifact is DIGEST-CORRECT but whose CONTENT does not support the claim, so
// the content validator must refuse for its intended cause.
import { describe, expect, it } from "bun:test"
import { readFileSync } from "node:fs"
import {
	ALM05_ADVERSE_CONTROL_IDS,
	ALM05_COMPOSED_PHASE_ROSTER,
	ALM05_MUTATION_IDS,
	ALM05_ORACLE_SUBKEYS,
} from "../verification/alm05.composed.campaign.ts"
import { validateAlm05ReceiptContent } from "./alm05.composed.content.ts"

function positiveArtifacts(): Record<string, string> {
	const artifacts: Record<string, string> = {
		"model.verify.log": "Dafny program verifier finished with 33 verified, 0 errors\n",
		"model.audit.log": "Dafny auditor found 0 findings\n",
		"oracle.verify.log": "Dafny program verifier finished with 1 verified, 0 errors\n",
		"oracle.audit.log": "Dafny auditor found 0 findings\n",
		"restore.verify.log": "Dafny program verifier finished with 33 verified, 0 errors\n",
		"restore.audit.log": "Dafny auditor found 0 findings\n",
		"summary-model-verify-audit.json": "{}\n",
		"oracle.stdout.log": `${ALM05_ORACLE_SUBKEYS.map((k) => `${k}\tUNKNOWN\tnot_admitted`).join("\n")}\n`,
		"oracle.stderr.log": "",
		"summary-oracle-generation.json": "{}\n",
		"summary-mutant-roster.json": "{}\n",
		"summary-correspondence-witness.json": "{}\n",
		"correspondence-comparator.json": `${JSON.stringify({
			accepted: true,
			comparisons: [
				{ arm: "D", key: "Q01", equal: true },
				{ arm: "R", key: "Q01", equal: true },
			],
		})}\n`,
		"summary-adverse-controls.json": "{}\n",
	}
	for (const id of ALM05_MUTATION_IDS) {
		artifacts[`mutant.${id}.log`] = `Error: postcondition might not hold at ${id}.dfy(1,0)\n`
	}
	for (const id of ALM05_ADVERSE_CONTROL_IDS) {
		artifacts[`adverse.${id}.log`] = `REFUSED cause=intended (${id})\n`
	}
	return artifacts
}

function phaseArtifactNames(phaseId: string, all: string[]): string[] {
	if (phaseId === "MODEL_VERIFY_AUDIT") {
		return all.filter((n) => n.endsWith(".log") && /^(model|oracle|restore)\./.test(n))
	}
	if (phaseId === "ORACLE_GENERATION") return all.filter((n) => /^oracle\.std(out|err)\.log$/.test(n))
	if (phaseId === "MUTANT_ROSTER") return all.filter((n) => n.startsWith("mutant."))
	if (phaseId === "CORRESPONDENCE_WITNESS") return all.filter((n) => n.startsWith("correspondence"))
	return all.filter((n) => n.startsWith("adverse."))
}

function positiveReceipt(): Record<string, unknown> {
	const all = Object.keys(positiveArtifacts())
	return {
		phases: ALM05_COMPOSED_PHASE_ROSTER.map((phaseId) => ({
			phaseId,
			status: "PASS",
			exit: 0,
			artifacts: phaseArtifactNames(phaseId, all).map((path) => ({ path, sha256: "0".repeat(64) })),
		})),
		oracle: { subkeys: ALM05_ORACLE_SUBKEYS.map((key) => ({ key, emitted: true })) },
		mutations: ALM05_MUTATION_IDS.map((id) => ({
			id,
			intendedObligation: "x",
			killed: true,
			cause: "postcondition",
			restored: true,
		})),
		adverseControls: ALM05_ADVERSE_CONTROL_IDS.map((id) => ({ id, refused: true, cause: "intended" })),
	}
}

function validate(artifacts: Record<string, string>, receipt = positiveReceipt()) {
	return validateAlm05ReceiptContent({
		receipt,
		readArtifact: (name) => (name in artifacts ? (artifacts[name] as string) : null),
	})
}

describe("ALM-05 C9 W5/R4b — content-derived receipt validation", () => {
	it("POSITIVE (SYNTHETIC contract-shaped fixture): the content supports the claims", () => {
		const result = validate(positiveArtifacts())
		expect(result.reasons).toEqual([])
		expect(result.accepted).toBe(true)
		expect(result.derived.oracleEmitted.length).toBe(13)
		expect(result.derived.mutantKills.length).toBe(14)
		expect(result.derived.adverseRefusals.length).toBe(16)
	})

	it("a DIGEST-CORRECT but failing verify log is refused (errors != 0)", () => {
		const artifacts = positiveArtifacts()
		artifacts["model.verify.log"] = "Dafny program verifier finished with 33 verified, 2 errors\n"
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_VERIFY_ERRORS")
	})

	it("a verify log without a Dafny summary is refused (no silent pass)", () => {
		const artifacts = positiveArtifacts()
		artifacts["model.verify.log"] = "all good, trust me\n"
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_VERIFY_SUMMARY_ABSENT")
	})

	it("an audit log with findings is refused", () => {
		const artifacts = positiveArtifacts()
		artifacts["oracle.audit.log"] = "Dafny auditor found 3 findings\n"
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_AUDIT_FINDINGS")
	})

	it("an EMPTY artifact is refused", () => {
		const artifacts = positiveArtifacts()
		artifacts["model.audit.log"] = "  \n"
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_ARTIFACT_EMPTY")
	})

	it("an unreadable artifact is refused", () => {
		const artifacts = positiveArtifacts()
		delete artifacts["model.verify.log"]
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_ARTIFACT_UNREADABLE")
	})

	it("a MISSING oracle subkey row is refused from the artifact content", () => {
		const artifacts = positiveArtifacts()
		artifacts["oracle.stdout.log"] = artifacts["oracle.stdout.log"]!
			.split("\n")
			.filter((line) => !line.startsWith("Q05_unknown_reason"))
			.join("\n")
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_ORACLE_SUBKEY_ABSENT")
	})

	it("a FOREIGN oracle row is refused from the artifact content", () => {
		const artifacts = positiveArtifacts()
		artifacts["oracle.stdout.log"] = `${artifacts["oracle.stdout.log"]}Q99_foreign\tUNKNOWN\n`
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_ORACLE_FOREIGN_ROW")
	})

	it("a duplicate oracle row is refused from the artifact content", () => {
		const artifacts = positiveArtifacts()
		artifacts["oracle.stdout.log"] = `${artifacts["oracle.stdout.log"]}Q01_host_pre_dispatch_refusal\tUNKNOWN\n`
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_ORACLE_SUBKEY_DUPLICATE")
	})

	it("a SURVIVED mutant (no error line) is refused", () => {
		const artifacts = positiveArtifacts()
		artifacts["mutant.M03.log"] = "Dafny program verifier finished with 33 verified, 0 errors\n"
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_MUTANT_SURVIVED")
	})

	it("a mutant killed by a SYNTAX error is NOT a semantic kill", () => {
		const artifacts = positiveArtifacts()
		artifacts["mutant.M04.log"] = "Error: syntax error at M04.dfy(10,2)\n"
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_MUTANT_NOT_SEMANTIC")
	})

	it("a mutant killed by an unrelated cause is refused (wrong cause)", () => {
		const artifacts = positiveArtifacts()
		artifacts["mutant.M14.log"] = "Error: assertion might not hold at M14.dfy(100,0)\n"
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_MUTANT_WRONG_CAUSE")
	})

	it("an adverse control that did NOT refuse is refused", () => {
		const artifacts = positiveArtifacts()
		artifacts["adverse.absent-phase.log"] = "ACCEPTED cause=none\n"
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_ADVERSE_NOT_REFUSED")
	})

	it("an adverse control refusing for the wrong cause is refused", () => {
		const artifacts = positiveArtifacts()
		artifacts["adverse.absent-phase.log"] = "REFUSED cause=incidental\n"
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_ADVERSE_WRONG_CAUSE")
	})

	it("a correspondence comparator reporting a mismatch is refused", () => {
		const artifacts = positiveArtifacts()
		artifacts["correspondence-comparator.json"] = `${JSON.stringify({
			accepted: true,
			comparisons: [{ arm: "R", key: "Q01", equal: false }],
		})}\n`
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_CORRESPONDENCE_MISMATCH")
	})

	it("a count-only correspondence claim (no comparison list) is refused", () => {
		const artifacts = positiveArtifacts()
		artifacts["correspondence-comparator.json"] = `${JSON.stringify({ accepted: true, comparableCount: 36 })}\n`
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain(
			"ALM05_CONTENT_CORRESPONDENCE_COMPARISON_LIST_ABSENT",
		)
	})

	it("a receipt CLAIMING oracle emission the artifact content does not support is refused", () => {
		const artifacts = positiveArtifacts()
		artifacts["oracle.stdout.log"] = "no rows here\n"
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_ORACLE_CLAIM_MISMATCH")
	})

	it("a receipt claiming all mutants killed when a log shows survival is refused", () => {
		const artifacts = positiveArtifacts()
		artifacts["mutant.M09.log"] = "Dafny program verifier finished with 33 verified, 0 errors\n"
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_MUTATION_CLAIM_MISMATCH")
	})

	it("a receipt omitting a required phase is refused", () => {
		const receipt = positiveReceipt()
		receipt.phases = (receipt.phases as unknown[]).filter(
			(raw) => (raw as Record<string, unknown>).phaseId !== "ADVERSE_CONTROLS",
		)
		expect(validate(positiveArtifacts(), receipt).reasons.map((r) => r.code)).toContain(
			"ALM05_CONTENT_PHASE_ABSENT",
		)
	})

	it("the ACTUAL committed C8 oracle stdout artifact satisfies the oracle content derivation", () => {
		const rows = readFileSync(
			`${process.cwd()}/.factory/evidence/ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01/w5/oracle-rows-py.txt`,
			"utf8",
		)
		const artifacts = positiveArtifacts()
		artifacts["oracle.stdout.log"] = rows
		const result = validate(artifacts)
		expect(result.derived.oracleEmitted.length).toBe(13)
		expect(result.reasons).toEqual([])
	})
})
