/**
 * ALM-05 C8 W3b — JOINED D/E/R/V/T CORRESPONDENCE RUN (fail-closed).
 *
 * ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01
 *
 * One executable producer that JOINS the three actual sources of comparable facts
 * and hands them to the INDEPENDENT comparator:
 *
 *   D — the ACTUAL verified-oracle stdout + exit code (never a pasted constant)
 *   E — the ACTUAL Elm authority source vs the ACTUAL production TS projection
 *   R/T — the ACTUAL witness observations file emitted by the real receiving and
 *         conservation witnesses (digest-bound, shape-validated, never invented)
 *
 * The run BINDS itself to the frozen input roster (sha256 over the exact committed
 * roster paths) and refuses to produce a verdict when any collector reports a
 * reason or when the independent comparator rejects the joined row set.
 *
 * Usage:
 *   bun tools/formal-verification/status/alm05.correspondence.joined-run.ts \
 *     --oracle-stdout <file> --oracle-exit <file> --observations <file> [--out <file>]
 *
 * Exit 0 ONLY for an accepted, zero-reason joined verdict.
 */
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { ALM05_CORRESPONDENCE_INPUT_ROSTER } from "../verification/alm05.correspondence.manifest.ts"
import {
	collectAlm05DCorrespondence,
	collectAlm05ECorrespondence,
	collectAlm05ObservedRows,
	parseAlm05ObservationArtifact,
	parseAlm05OracleExitEvidence,
	type Alm05CollectedRow,
} from "../verification/alm05.correspondence.collectors.ts"
import { validateAlm05Correspondence } from "./alm05.correspondence.validator.ts"
import { buildAlm05ExpectedIndex } from "./alm05.correspondence.validator.ts"
import { ALM05_CELL_RELATIONS } from "../verification/alm05.correspondence.manifest.ts"

const ELM_DOMAIN = "apps/vscode/elm/learn-decision-authority/src/Domain.elm"
const TS_TOOLS = "sdk/packages/shared/src/llms/tools.ts"

function argOf(argv: readonly string[], flag: string): string | undefined {
	const index = argv.indexOf(flag)
	if (index < 0) return undefined
	return argv[index + 1]
}

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

function readRepo(relativePath: string): string {
	return readFileSync(`${process.cwd()}/${relativePath}`, "utf8")
}

/** Bind the run to the ACTUAL committed input roster (path -> sha256). */
function bindInputRoster(): { readonly digest: string; readonly members: Record<string, string> } {
	const members: Record<string, string> = {}
	const parts: string[] = []
	for (const relativePath of ALM05_CORRESPONDENCE_INPUT_ROSTER) {
		const digest = sha256(readRepo(relativePath))
		members[relativePath] = digest
		parts.push(`${relativePath}:${digest}`)
	}
	// the E arm's production projection source is part of the bound input roster too
	for (const extra of [ELM_DOMAIN, TS_TOOLS]) {
		if (members[extra] !== undefined) continue
		const digest = sha256(readRepo(extra))
		members[extra] = digest
		parts.push(`${extra}:${digest}`)
	}
	return { digest: sha256(parts.join("\n")), members }
}

function main(): number {
	const argv = process.argv.slice(2)
	const oracleStdoutPath = argOf(argv, "--oracle-stdout")
	const oracleExitPath = argOf(argv, "--oracle-exit")
	const observationsPath = argOf(argv, "--observations")
	const outPath = argOf(argv, "--out")
	const runId = argOf(argv, "--run-id")
	const expectedSourceDigest = argOf(argv, "--expected-source-digest")
	if (
		oracleStdoutPath === undefined ||
		oracleExitPath === undefined ||
		observationsPath === undefined ||
		runId === undefined ||
		expectedSourceDigest === undefined
	) {
		process.stderr.write(
			"usage: --oracle-stdout <file> --oracle-exit <file> --observations <file> --run-id <id> --expected-source-digest <sha256> [--out <file>]\n",
		)
		return 2
	}

	const sourceDigest = bindInputRoster()
	const reasons: string[] = []

	// R1: the run must match the roster digest frozen BEFORE the producers ran.
	if (sourceDigest.digest !== expectedSourceDigest) {
		reasons.push(`input_roster_drift:${expectedSourceDigest}->${sourceDigest.digest}`)
	}

	const oracleStdoutRaw = readFileSync(oracleStdoutPath, "utf8")
	const oracleExitRaw = readFileSync(oracleExitPath, "utf8")
	const observationsRaw = readFileSync(observationsPath, "utf8")
	const artifactDigests = {
		oracleStdoutSha256: sha256(oracleStdoutRaw),
		oracleExitSha256: sha256(oracleExitRaw),
		observationsSha256: sha256(observationsRaw),
	}

	const exitEvidence = parseAlm05OracleExitEvidence(oracleExitRaw)
	if (exitEvidence.reason !== undefined) reasons.push(exitEvidence.reason)
	const dResult = collectAlm05DCorrespondence({
		oracleStdout: oracleStdoutRaw,
		exitCode: exitEvidence.exitCode ?? -1,
		sourceDigest: sourceDigest.digest,
	})
	const eResult = collectAlm05ECorrespondence({
		elmSource: readRepo(ELM_DOMAIN),
		tsPolicySource: readRepo(TS_TOOLS),
		sourceDigest: sourceDigest.digest,
	})

	const artifact = parseAlm05ObservationArtifact(observationsRaw)
	const rtResult = collectAlm05ObservedRows({
		observations: artifact.observations,
		expected: { sourceDigest: sourceDigest.digest, runId },
	})

	const rows: Alm05CollectedRow[] = [...dResult.rows, ...eResult.rows, ...rtResult.rows]
	const verdict = validateAlm05Correspondence({ rows, sourceDigest: sourceDigest.digest })

	reasons.push(...artifact.reasons, ...dResult.reasons, ...eResult.reasons, ...rtResult.reasons, ...verdict.reasons)

	// C10/W1d — OBSERVATION-DERIVED per-cell disposition (no substring inference,
	// no expectation-derived absent rows). One entry per required cell, derived
	// from the ACTUAL joined rows and the EXACT verdict reasons.
	const acceptedAll = verdict.accepted && reasons.length === 0
	const expectedCells = buildAlm05ExpectedIndex().map((cell) => `${cell.arm}:${cell.key}`)
	const observedKeys = new Set(rows.map((row) => `${row.arm}:${row.key}`))
	const cellReason = new Map<string, string>()
	for (const reason of reasons) {
		for (const cellId of expectedCells) {
			if (reason.endsWith(`:${cellId}`) || reason.includes(`:${cellId}:`) || reason.includes(`:${cellId}<-`)) {
				if (!cellReason.has(cellId)) cellReason.set(cellId, reason)
			}
		}
	}
	const cells = buildAlm05ExpectedIndex().map((cell) => {
		const cellId = `${cell.arm}:${cell.key}`
		const relation = ALM05_CELL_RELATIONS[cellId]
		const observed = observedKeys.has(cellId)
		const reason = cellReason.get(cellId)
		let disposition: string
		if (relation === "capture_insufficient") disposition = "capture_insufficient"
		else if (reason !== undefined) disposition = "mismatch"
		else if (!observed) disposition = "missing"
		else disposition = acceptedAll ? "validated" : "unvalidated"
		return { arm: cell.arm, key: cell.key, relation, observed, disposition }
	})
	const validatedSemanticCount = cells.filter(
		(c) => c.disposition === "validated" && c.relation === "semantic_equality",
	).length
	const validatedStructuralCount = cells.filter(
		(c) => c.disposition === "validated" && c.relation === "structural_applicability",
	).length
	const captureInsufficientCount = cells.filter((c) => c.disposition === "capture_insufficient").length
	const missingCount = cells.filter((c) => c.disposition === "missing").length
	const mismatchCount = cells.filter((c) => c.disposition === "mismatch").length

	const report = {
		schema: "ALM05_JOINED_CORRESPONDENCE_RUN",
		version: "2.0.0",
		sourceDigest: sourceDigest.digest,
		invocation: { runId, expectedSourceDigest },
		artifacts: artifactDigests,
		inputRoster: sourceDigest.members,
		rowCounts: { D: dResult.rows.length, E: eResult.rows.length, RT: rtResult.rows.length },
		// C9/R2: CELLS and RELATIONS are reported separately. `cellCount` is the
		// frozen denominator (13 D + 1 E + 21 R + 1 T = 36) and is NOT a count of
		// validated equivalences; `comparableCount` excludes every cell whose
		// declared relation is capture-insufficient.
		cellCount: verdict.cellCount,
		comparableCount: verdict.comparableCount,
		// C10/W1d — SEPARATE, unambiguous counts: the frozen required population,
		// the declared comparable (non-capture-insufficient) population, what was
		// ACTUALLY observed, and what was actually validated (by relation kind).
		requiredCellCount: cells.length,
		declaredComparableCount: verdict.comparableCount,
		observedCellCount: cells.filter((c) => c.observed).length,
		validatedSemanticCount,
		validatedStructuralCount,
		captureInsufficientCount,
		missingCount,
		unvalidatedCount: cells.filter((c) => c.disposition === "unvalidated").length,
		mismatchedCellCount: mismatchCount,
		cells,
		relations: verdict.relations,
		mismatchCount: reasons.length,
		accepted: acceptedAll,
		reasons,
	}
	if (outPath !== undefined) writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, "utf8")
	process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
	return report.accepted ? 0 : 1
}

process.exit(main())
