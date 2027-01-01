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
	ALM05_MUTATION_OBLIGATIONS,
	ALM05_ORACLE_SUBKEYS,
} from "../verification/alm05.composed.campaign.ts"
import {
	ALM05_CELL_RELATIONS,
	ALM05_D_EXPECTED_FIELDS,
} from "../verification/alm05.correspondence.manifest.ts"
import {
	buildAlm05ExpectedIndex,
	buildAlm05RelationCoverage,
} from "./alm05.correspondence.validator.ts"
import { validateAlm05ReceiptContent } from "./alm05.composed.content.ts"

const MODEL_SOURCE = readFileSync(
	`${process.cwd()}/tools/formal-verification/verification/alm05.typed-policy-refusal.dfy`,
	"utf8",
)

/** First `ensures` clause of the lemma an obligation names (independent mapping). */
function firstEnsuresOf(lemmaName: string): string {
	const lines = MODEL_SOURCE.split(/\r?\n/)
	const start = lines.findIndex((line) => new RegExp(`^lemma\\s+${lemmaName}\\b`).test(line))
	if (start < 0) return ""
	for (let i = start + 1; i < lines.length; i += 1) {
		if (/^(lemma|function|predicate|datatype|class|method)\s+/.test(lines[i]!)) break
		const match = /^\s*(ensures\b.*)$/.exec(lines[i]!)
		if (match !== null) return match[1]!.trim().replace(/\s+/g, " ")
	}
	return ""
}

function mutantLog(id: string, obligation: string, ensures: string): string {
	return [
		`# ALM-05 C9 original mutant ${id} (${obligation})`,
		`# dafny verify ${id}.dfy`,
		"# exit=4",
		"",
		`${id}.dfy(433,0): Error: a postcondition could not be proved on this return path`,
		"    |",
		"433 | {",
		"    | ^",
		"",
		`${id}.dfy(431,31): Related location: this is the postcondition that could not be proved`,
		"    |",
		`431 |   ${ensures}`,
		"    |   ^^",
		"",
		"Dafny program verifier finished with 30 verified, 1 errors",
		"",
	].join("\n")
}

function oracleRows(): string {
	return `${ALM05_ORACLE_SUBKEYS.map((key) => {
		const fields = ALM05_D_EXPECTED_FIELDS[key as keyof typeof ALM05_D_EXPECTED_FIELDS]
		return `${key}\t${fields.join("\t")}`
	}).join("\n")}\n`
}

function comparatorArtifact(): string {
	const cells = buildAlm05ExpectedIndex().map((cell) => {
		const cellId = `${cell.arm}:${cell.key}`
		return {
			arm: cell.arm,
			key: cell.key,
			equal: true,
			relation: ALM05_CELL_RELATIONS[cellId],
		}
	})
	return `${JSON.stringify(
		{
			accepted: true,
			reasons: [],
			sourceDigest: "0".repeat(64),
			cellCount: cells.length,
			comparableCount: buildAlm05RelationCoverage().comparableRelations,
			mismatchCount: 0,
			comparisons: cells,
		},
		null,
		2,
	)}\n`
}

function positiveArtifacts(): Record<string, string> {
	const artifacts: Record<string, string> = {
		"model.verify.log": "Dafny program verifier finished with 33 verified, 0 errors\n",
		"model.audit.log": "Dafny auditor completed with 0 findings\n",
		"oracle.verify.log": "Dafny program verifier finished with 1 verified, 0 errors\n",
		"oracle.audit.log": "Dafny auditor completed with 0 findings\n",
		"restore.verify.log": "Dafny program verifier finished with 33 verified, 0 errors\n",
		"restore.audit.log": "Dafny auditor completed with 0 findings\n",
		"summary-model-verify-audit.json": "{}\n",
		"oracle.stdout.log": oracleRows(),
		"oracle.stderr.log": "",
		"summary-oracle-generation.json": "{}\n",
		"summary-mutant-roster.json": "{}\n",
		"summary-correspondence-witness.json": "{}\n",
		"correspondence-comparator.json": comparatorArtifact(),
		"summary-adverse-controls.json": "{}\n",
	}
	for (const id of ALM05_MUTATION_IDS) {
		const obligation = ALM05_MUTATION_OBLIGATIONS[id]!
		artifacts[`mutant.${id}.log`] = mutantLog(id, obligation, firstEnsuresOf(obligation))
	}
	for (const id of ALM05_ADVERSE_CONTROL_IDS) {
		artifacts[`adverse.${id}.log`] = `REFUSED cause=intended (${id}, intended=ALM05_ADVERSE)\n`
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
			intendedObligation: ALM05_MUTATION_OBLIGATIONS[id],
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
		readModelSource: () => MODEL_SOURCE,
	})
}

describe("ALM-05 C9 W5/R4b — content-derived receipt validation", () => {
	it("POSITIVE (SYNTHETIC contract-shaped fixture): only the manifest-declared capture-insufficient cells refuse", () => {
		const result = validate(positiveArtifacts())
		const codes = result.reasons.map((r) => r.code)
		// The expected capture-insufficient SET is DERIVED from the FROZEN manifest,
		// never hardcoded: a hardcoded count goes stale the moment a cell's relation is
		// legitimately re-established (C11 re-established E:Q05, R:Q06b, R:Q09 and
		// R:Q14). Every reason must still be the manifest's OWN capture_insufficient
		// declaration and nothing else, and the emitted cell set must match exactly.
		const expectedInsufficientCells = Object.entries(ALM05_CELL_RELATIONS)
			.filter(([, kind]) => kind === "capture_insufficient")
			.map(([cell]) => cell)
			.sort()
		const emittedInsufficientCells = result.reasons
			.filter((r) => r.code === "ALM05_CONTENT_CORRESPONDENCE_CAPTURE_INSUFFICIENT")
			.map((r) => r.detail ?? "")
			.sort()
		expect(codes.every((c) => c === "ALM05_CONTENT_CORRESPONDENCE_CAPTURE_INSUFFICIENT")).toBe(true)
		expect(emittedInsufficientCells).toEqual(expectedInsufficientCells)
		expect(codes.length).toBe(expectedInsufficientCells.length)
		expect(result.accepted).toBe(false)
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
		artifacts["mutant.M03.log"] = [
			"# ALM-05 C9 original mutant M03 (ClosedRefusalDecode)",
			"# dafny verify M03.dfy",
			"# exit=4",
			"",
			"Dafny program verifier finished with 33 verified, 0 errors",
			"",
		].join("\n")
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_MUTANT_SURVIVED")
	})

	it("a mutant killed by a SYNTAX error is NOT a semantic kill", () => {
		const artifacts = positiveArtifacts()
		artifacts["mutant.M04.log"] = [
			"# ALM-05 C9 original mutant M04 (ResultClassDistinct)",
			"# dafny verify M04.dfy",
			"# exit=4",
			"",
			"M04.dfy(10,2): Error: syntax error",
			"Dafny program verifier finished with 30 verified, 1 errors",
			"",
		].join("\n")
		expect(validate(artifacts).reasons.map((r) => r.code)).toContain("ALM05_CONTENT_MUTANT_NOT_SEMANTIC")
	})

	it("a mutant killed by an unrelated cause is refused (wrong cause)", () => {
		const artifacts = positiveArtifacts()
		artifacts["mutant.M14.log"] = [
			"# ALM-05 C9 original mutant M14 (PresentationClassConserved)",
			"# dafny verify M14.dfy",
			"# exit=4",
			"",
			"M14.dfy(100,0): Error: assertion might not hold",
			"Dafny program verifier finished with 30 verified, 1 errors",
			"",
		].join("\n")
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
		const comparator = JSON.parse(artifacts["correspondence-comparator.json"]!) as {
			comparisons: { arm: string; key: string; equal: boolean; relation: string }[]
		}
		comparator.comparisons[0]!.equal = false
		artifacts["correspondence-comparator.json"] = `${JSON.stringify(comparator)}\n`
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

	it("the ACTUAL committed C8 oracle stdout artifact satisfies the strict oracle derivation", () => {
		const rows = readFileSync(
			`${process.cwd()}/.factory/evidence/ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01/w5/oracle-rows-py.txt`,
			"utf8",
		)
		const artifacts = positiveArtifacts()
		artifacts["oracle.stdout.log"] = rows
		const result = validate(artifacts)
		expect(result.derived.oracleEmitted.length).toBe(13)
		const oracleCodes = result.reasons.filter((r) => r.code.includes("ORACLE"))
		expect(oracleCodes).toEqual([])
	})
})

// ACT-CLINEMM-ALM-05-C10 — W1a: the four C9-P0-01 content-validation holes and
// the adjacent strict-contract controls. Each is a single-cause mutation of the
// SYNTHETIC strict fixture.
describe("ALM-05 C10 W1a — strict content validation exactness (C9-P0-01)", () => {
	function codesOf(artifacts: Record<string, string>): string[] {
		return validate(artifacts).reasons.map((r) => r.code)
	}

	it("C9-P0-01(i): a comparator with only 2 of the 36 cells is refused", () => {
		const artifacts = positiveArtifacts()
		const comparator = JSON.parse(artifacts["correspondence-comparator.json"]!) as {
			comparisons: unknown[]
		}
		comparator.comparisons = comparator.comparisons.slice(0, 2)
		artifacts["correspondence-comparator.json"] = `${JSON.stringify(comparator)}\n`
		const codes = codesOf(artifacts)
		expect(codes).toContain("ALM05_CONTENT_CORRESPONDENCE_CELL_ABSENT")
	})

	it("C9-P0-01(ii): a foreign singleton cell R:Q99 is refused", () => {
		const artifacts = positiveArtifacts()
		const comparator = JSON.parse(artifacts["correspondence-comparator.json"]!) as {
			comparisons: unknown[]
		}
		comparator.comparisons = [{ arm: "R", key: "Q99", equal: true, relation: "semantic_equality" }]
		artifacts["correspondence-comparator.json"] = `${JSON.stringify(comparator)}\n`
		expect(codesOf(artifacts)).toContain("ALM05_CONTENT_CORRESPONDENCE_FOREIGN_CELL")
	})

	it("C9-P0-01(iii): a duplicated cell is refused", () => {
		const artifacts = positiveArtifacts()
		const comparator = JSON.parse(artifacts["correspondence-comparator.json"]!) as {
			comparisons: { arm: string; key: string; equal: boolean; relation: string }[]
		}
		comparator.comparisons.push({ ...comparator.comparisons[0]! })
		artifacts["correspondence-comparator.json"] = `${JSON.stringify(comparator)}\n`
		expect(codesOf(artifacts)).toContain("ALM05_CONTENT_CORRESPONDENCE_DUPLICATE_CELL")
	})

	it("C9-P0-01(iv): an UNRELATED postcondition is not the intended obligation", () => {
		const artifacts = positiveArtifacts()
		// M14 must fail the PresentationClassConserved postcondition; a different
		// lemma's ensures clause is an unrelated declaration.
		artifacts["mutant.M14.log"] = mutantLog(
			"M14",
			"PresentationClassConserved",
			firstEnsuresOf("ToolFailurePresentationConserved"),
		)
		expect(codesOf(artifacts)).toContain("ALM05_CONTENT_MUTANT_WRONG_DECLARATION")
	})

	it("a comparator asserting a different relation kind than the manifest is refused", () => {
		const artifacts = positiveArtifacts()
		const comparator = JSON.parse(artifacts["correspondence-comparator.json"]!) as {
			comparisons: { arm: string; key: string; equal: boolean; relation: string }[]
		}
		const first = comparator.comparisons[0]!
		first.relation = first.relation === "semantic_equality" ? "structural_applicability" : "semantic_equality"
		artifacts["correspondence-comparator.json"] = `${JSON.stringify(comparator)}\n`
		expect(codesOf(artifacts)).toContain("ALM05_CONTENT_CORRESPONDENCE_RELATION_UNBOUND")
	})

	it("a manifest-declared capture-insufficient cell (E:Q05) can never be accepted", () => {
		const codes = codesOf(positiveArtifacts())
		expect(codes).toContain("ALM05_CONTENT_CORRESPONDENCE_CAPTURE_INSUFFICIENT")
	})

	it("a comparator carrying an unexplained reason is refused", () => {
		const artifacts = positiveArtifacts()
		const comparator = JSON.parse(artifacts["correspondence-comparator.json"]!) as {
			reasons: string[]
		}
		comparator.reasons = ["global_failure"]
		artifacts["correspondence-comparator.json"] = `${JSON.stringify(comparator)}\n`
		expect(codesOf(artifacts)).toContain("ALM05_CONTENT_CORRESPONDENCE_UNEXPLAINED_REASON")
	})
})
