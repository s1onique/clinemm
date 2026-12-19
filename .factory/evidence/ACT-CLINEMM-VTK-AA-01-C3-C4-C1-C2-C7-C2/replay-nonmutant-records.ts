/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C2 — SCOPED CANONICAL REPLAY of the
 * actual fresh non-mutant records through the ACTUAL acceptance entrypoint,
 * plus rehashed contradiction/omission controls on OWNED COPIES.
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import {
	GateFailure,
	validateAa01NonMutantRecords,
	deriveAa01ExecutedCoverage,
	assertAa01ExecutedCoverage,
} from "../../../tools/formal-verification/gate/vtk-qualify"
import { AA01C3C4C1_NON_MUTANT_PROTECTIONS } from "../../../tools/formal-verification/verification/aa01c3c4c1.non-mutant-protections"

const HERE = dirname(fileURLToPath(import.meta.url))
const RUN_DIR = join(HERE, "w1-nonmutant-run2")
const SUBJECT = {
	head: "f9477707123c28924703d034d15abe3a491d7c93",
	tree: "f5ceb57e0bbc4513fdbc9c0b2e715bc0f4ce3abf",
}

const out: string[] = []
const rejections: string[] = []

const actual = validateAa01NonMutantRecords(RUN_DIR, SUBJECT)
out.push(`SCOPED_REPLAY_ACCEPTED records=${actual.records.length} run=${actual.runId} subject=${actual.subjectHead}/${actual.subjectTree}`)
out.push(`SCOPED_REPLAY_RECEIPT_SHA256=${actual.receiptSha256}`)
out.push(`SCOPED_REPLAY_DETAIL_SHA256=${actual.detailSha256}`)
for (const r of actual.records) {
	out.push(
		`SCOPED_REPLAY_RECORD ${r.protection} disposition=${r.disposition} families=${r.proofFamilies.join(",")} digest=${r.recordDigest} report=${r.rawReportSha256} event=${r.eventArtifactSha256}`,
	)
}
const coverage = deriveAa01ExecutedCoverage({ target: {} as never, concreteKills: [], nonMutantRecords: actual.records })
out.push(`SCOPED_REPLAY_CREDITED_FAMILIES=${coverage.creditedFamilies.join(",")}`)
out.push(`SCOPED_REPLAY_CREDITED_PROTECTIONS=${coverage.creditedProtections.join(",")}`)
out.push(`SCOPED_REPLAY_CREDITED_GUARDS=${coverage.creditedGuards.join(",")}`)
out.push(`SCOPED_REPLAY_CREDITED_EXCLUSIONS=${coverage.creditedExclusions.join(",")}`)
out.push(`SCOPED_REPLAY_MISSING_FAMILIES=${coverage.missingFamilies.join(",")}`)
out.push(`SCOPED_REPLAY_COVERAGE_DIGEST=${coverage.recordDigest}`)
try {
	assertAa01ExecutedCoverage(coverage)
	out.push("PARTIAL_EVIDENCE_ADJUDICATION=ACCEPTED(UNEXPECTED)")
} catch (e) {
	out.push(`PARTIAL_EVIDENCE_ADJUDICATION=REJECTED(${(e as GateFailure).boundary})`)
}
const copyDir = (label: string): string => {
	const d = mkdtempSync(join(tmpdir(), `aa01-c7c2-control-${label}-`))
	cpSync(RUN_DIR, d, { recursive: true })
	return d
}
const h = (b: Buffer | string): string => createHash("sha256").update(b).digest("hex")
const rewriteDetail = (dir: string, mutate: (lines: string[]) => string[]): void => {
	const p = join(dir, "non-mutant-detail.txt")
	const lines = mutate(readFileSync(p, "utf8").split("\n").filter((l) => l.length > 0))
	const bytes = Buffer.from(`${lines.join("\n")}\n`, "utf8")
	writeFileSync(p, bytes)
	const receiptPath = join(dir, "non-mutant-receipt.txt")
	const text = readFileSync(receiptPath, "utf8").replace(
		/AA01C3C4C1_NON_MUTANT_DETAIL_SHA256=[0-9a-f]{64}/,
		`AA01C3C4C1_NON_MUTANT_DETAIL_SHA256=${h(bytes)}`,
	)
	writeFileSync(receiptPath, text, "utf8")
}
const rebindFile = (dir: string, name: string, bytes: Buffer): void => {
	writeFileSync(join(dir, name), bytes)
	rewriteDetail(dir, (lines) =>
		lines.map((l) => (l.includes(`file=${name} `) ? l.replace(/sha256=[0-9a-f]{64}/, `sha256=${h(bytes)}`) : l)),
	)
}
const control = (label: string, expected: string, mutate: (dir: string) => void): void => {
	const d = copyDir(label)
	try {
		mutate(d)
		try {
			validateAa01NonMutantRecords(d, SUBJECT)
			out.push(`CONTROL_${label}=ACCEPTED(UNEXPECTED)`)
			rejections.push(`${label}:NONE:UNEXPECTED(${expected})`)
		} catch (e) {
			const g = e as GateFailure
			out.push(`CONTROL_${label}=REJECTED(${g.boundary})`)
			rejections.push(`${label}:${g.boundary}:${g.boundary === expected ? "EXPECTED" : `UNEXPECTED(${expected})`}`)
		}
	} finally {
		rmSync(d, { recursive: true, force: true })
	}
}
const jsonArtifact = (dir: string, name: string, mutate: (json: Record<string, unknown>) => void): void => {
	const json = JSON.parse(readFileSync(join(dir, name), "utf8")) as Record<string, unknown>
	mutate(json)
	rebindFile(dir, name, Buffer.from(`${JSON.stringify(json, null, "\t")}\n`, "utf8"))
}
const reportArtifact = (dir: string, name: string, mutate: (json: Record<string, unknown>) => void): void => {
	const json = JSON.parse(readFileSync(join(dir, name), "utf8")) as Record<string, unknown>
	mutate(json)
	rebindFile(dir, name, Buffer.from(`${JSON.stringify(json)}\n`, "utf8"))
}

control("RP08_FABRICATED_DISPATCH_COUNT", "AA01_NON_MUTANT_EFFECT", (dir) => {
	jsonArtifact(dir, "nm-c7c2run2-rp08-event.json", (ev) => {
		const cases = ev.cases as Array<Record<string, unknown>>
		;(cases[0]!.counts as Record<string, unknown>).executorInvocations = 3
	})
})
control("RP08_OMITTED_NEGATIVE_CASE", "AA01_NON_MUTANT_EFFECT", (dir) => {
	jsonArtifact(dir, "nm-c7c2run2-rp08-event.json", (ev) => {
		ev.cases = (ev.cases as Array<Record<string, unknown>>).filter((c) => c.caseId !== "RP08-2")
	})
})
control("RP14_SWAPPED_FRESH_EFFECT", "AA01_NON_MUTANT_EFFECT", (dir) => {
	jsonArtifact(dir, "nm-c7c2run2-rp14-event.json", (ev) => {
		const c = (ev.cases as Array<Record<string, unknown>>).find((x) => x.caseId === "A09-12")!
		;(c.effects as Record<string, unknown>).freshBAdmissions = 0
	})
})
control("RP03_OMITTED_BARRIER_REFUSAL", "AA01_NON_MUTANT_EFFECT", (dir) => {
	jsonArtifact(dir, "nm-c7c2run2-rp03-event.json", (ev) => {
		const o = (ev.ordered_observations as Array<Record<string, unknown>>).find((x) => x.stage === "manager-outcome")!
		o.resultContainsRefusal = false
	})
})
control("RP03_OMITTED_HARD_DENY_CASE", "AA01_NON_MUTANT_REPORT", (dir) => {
	reportArtifact(dir, "nm-c7c2run2-rp03-report.json", (report) => {
		const tr = (report.testResults as Array<Record<string, unknown>>)[0]!
		const a = (tr.assertionResults as Array<Record<string, unknown>>).find((x) => String(x.title).startsWith("X04-4:"))!
		a.title = "SYN-RENAMED-X filler"
	})
})
control("RP14_SKIPPED_REQUIRED_CASE", "AA01_NON_MUTANT_REPORT", (dir) => {
	reportArtifact(dir, "nm-c7c2run2-rp14-report.json", (report) => {
		const tr = (report.testResults as Array<Record<string, unknown>>)[0]!
		const a = (tr.assertionResults as Array<Record<string, unknown>>).find((x) => String(x.title).startsWith("A09-10 "))!
		a.status = "skipped"
		report.numPendingTests = 1
		report.numPassedTests = (report.numPassedTests as number) - 1
	})
})
control("OMITTED_RP14_PROTECTION_RECORD", "AA01_NON_MUTANT_DETAIL", (dir) => {
	rewriteDetail(dir, (lines) => lines.filter((l) => !l.includes("RP-14-FRESH-OCCURRENCE-ADMISSIBLE")))
})
control("EXTRA_ILLEGAL_GUARD_FOR_RP01", "AA01_NON_MUTANT_DETAIL", (dir) => {
	rewriteDetail(dir, (lines) => [
		...lines,
		"PROTECTION RP-01-CONTEXT-LOSS DISPOSITION=VERIFIED_ACTUAL_GUARD FAMILIES=M01,M-CAUSAL",
	])
})
out.push(`CONTROLS=${rejections.length}`)
out.push(`CONTROLS_EXPECTED=${rejections.filter((r) => r.endsWith(":EXPECTED")).length}`)
out.push(`REGISTERED_PROTECTIONS=${AA01C3C4C1_NON_MUTANT_PROTECTIONS.map((s) => s.protection).join(",")}`)
process.stdout.write(`${out.join("\n")}\n`)
if (rejections.some((r) => !r.endsWith(":EXPECTED"))) process.exit(1)
