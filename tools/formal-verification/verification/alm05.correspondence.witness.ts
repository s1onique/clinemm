/**
 * ALM-05 typed policy refusal — CORRESPONDENCE-WITNESS phase child (C9/R4).
 *
 * ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01
 *
 * Executes the ACTUAL joined D/E/R/V/T correspondence CLI over the artifacts of
 * this invocation root and derives the per-cell comparison list from its
 * verdict — never from a summary. Fails closed when any required input is
 * absent (a missing observations artifact is NOT a passing phase).
 *
 * Writes into the invocation root:
 *   correspondence-comparator.json     accepted + per-cell comparisons
 *   summary-correspondence-witness.json the invocation facts
 * Exit 0 only for an accepted, zero-reason joined verdict.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { ALM05_CORRESPONDENCE_INPUT_ROSTER } from "./alm05.correspondence.manifest.ts"
import {
	buildAlm05RelationCoverage,
} from "../status/alm05.correspondence.validator.ts"

const ELM_DOMAIN = "apps/vscode/elm/learn-decision-authority/src/Domain.elm"
const TS_TOOLS = "sdk/packages/shared/src/llms/tools.ts"

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

/** Same roster digest the joined-run binds itself to (frozen before the child). */
function rosterDigest(repoRoot: string): string {
	const parts: string[] = []
	const seen = new Set<string>()
	const add = (relativePath: string) => {
		if (seen.has(relativePath)) return
		seen.add(relativePath)
		const digest = sha256(readFileSync(join(repoRoot, relativePath), "utf8"))
		parts.push(`${relativePath}:${digest}`)
	}
	for (const relativePath of ALM05_CORRESPONDENCE_INPUT_ROSTER) add(relativePath)
	for (const extra of [ELM_DOMAIN, TS_TOOLS]) add(extra)
	return sha256(parts.join("\n"))
}

function argOf(argv: readonly string[], flag: string): string | undefined {
	const index = argv.indexOf(flag)
	if (index < 0) return undefined
	return argv[index + 1]
}

function main(): number {
	const argv = process.argv.slice(2)
	const invocationRoot = argOf(argv, "--invocation-root")
	const runId = argOf(argv, "--run-id")
	if (invocationRoot === undefined || runId === undefined) {
		process.stderr.write("usage: --invocation-root <dir> --run-id <id>\n")
		return 2
	}
	const repoRoot = process.cwd()
	const oracleStdout = join(invocationRoot, "oracle.stdout.log")
	const oracleExit = join(invocationRoot, "oracle.exit")
	const observations = join(invocationRoot, "observations.jsonl")
	const comparatorPath = join(invocationRoot, "correspondence-comparator.json")
	const summaryPath = join(invocationRoot, "summary-correspondence-witness.json")
	for (const required of [oracleStdout, oracleExit, observations]) {
		if (!existsSync(required)) {
			writeFileSync(
				summaryPath,
				JSON.stringify({ accepted: false, cause: `missing_input:${required}`, runId }, null, 2),
				"utf8",
			)
			process.stderr.write(`alm05_correspondence_witness: missing input ${required}\n`)
			return 1
		}
	}
	const expectedSourceDigest = rosterDigest(repoRoot)
	const child = spawnSync(
		process.execPath,
		[
			"tools/formal-verification/status/alm05.correspondence.joined-run.ts",
			"--oracle-stdout",
			oracleStdout,
			"--oracle-exit",
			oracleExit,
			"--observations",
			observations,
			"--run-id",
			runId,
			"--expected-source-digest",
			expectedSourceDigest,
			"--out",
			comparatorPath,
		],
		{ cwd: repoRoot, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
	)
	if (child.status === null) {
		process.stderr.write(`alm05_correspondence_witness: child not executed: ${String(child.error)}\n`)
		return 1
	}
	if (!existsSync(comparatorPath)) {
		writeFileSync(
			summaryPath,
			JSON.stringify({ accepted: false, cause: "comparator_absent", runId }, null, 2),
			"utf8",
		)
		return 1
	}
	const report = JSON.parse(readFileSync(comparatorPath, "utf8")) as Record<string, unknown>
	const reasons = Array.isArray(report.reasons) ? (report.reasons as string[]) : []
	const accepted = report.accepted === true && reasons.length === 0 && child.status === 0
	// C10/W1d — OBSERVATION-DERIVED per-cell verdicts. The joined run reports one
	// disposition per required cell derived from the ACTUAL joined rows and the
	// exact verdict reasons; equality is NEVER inferred from a substring of a
	// reason string, and a global failure can never project a positive cell.
	const reportCells = Array.isArray(report.cells)
		? (report.cells as Record<string, unknown>[])
		: []
	if (reportCells.length === 0) {
		writeFileSync(
			comparatorPath,
			`${JSON.stringify({
				accepted: false,
				reasons: ["cell_dispositions_absent"],
				sourceDigest: report.sourceDigest,
				comparisons: [],
			}, null, 2)}\n`,
			"utf8",
		)
		writeFileSync(
			summaryPath,
			`${JSON.stringify({ accepted: false, cause: "cell_dispositions_absent", runId }, null, 2)}\n`,
			"utf8",
		)
		return 1
	}
	const comparisons = reportCells.map((cell) => ({
		arm: String(cell.arm),
		key: String(cell.key),
		relation: String(cell.relation),
		equal: cell.disposition === "validated",
	}))
	const coverage = buildAlm05RelationCoverage()
	writeFileSync(
		comparatorPath,
		`${JSON.stringify(
			{
				accepted,
				sourceDigest: report.sourceDigest,
				cellCount: comparisons.length,
				comparableCount: coverage.comparableRelations,
				mismatchCount: comparisons.filter((c) => !c.equal).length,
				reasons,
				comparisons,
			},
			null,
			2,
		)}\n`,
		"utf8",
	)
	writeFileSync(
		summaryPath,
		`${JSON.stringify(
			{
				accepted,
				runId,
				expectedSourceDigest,
				childExit: child.status,
				comparisonCount: comparisons.length,
				mismatchCount: comparisons.filter((c) => !c.equal).length,
			},
			null,
			2,
		)}\n`,
		"utf8",
	)
	return accepted ? 0 : 1
}

if (import.meta.main) {
	process.exit(main())
}
