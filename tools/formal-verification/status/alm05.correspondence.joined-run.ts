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
	type Alm05CollectedRow,
	type Alm05CorrespondenceObservation,
} from "../verification/alm05.correspondence.collectors.ts"
import { validateAlm05Correspondence } from "./alm05.correspondence.validator.ts"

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
	if (oracleStdoutPath === undefined || oracleExitPath === undefined || observationsPath === undefined) {
		process.stderr.write(
			"usage: --oracle-stdout <file> --oracle-exit <file> --observations <file> [--out <file>]\n",
		)
		return 2
	}

	const sourceDigest = bindInputRoster()

	const exitCode = Number.parseInt(readFileSync(oracleExitPath, "utf8").trim(), 10)
	const dResult = collectAlm05DCorrespondence({
		oracleStdout: readFileSync(oracleStdoutPath, "utf8"),
		exitCode: Number.isFinite(exitCode) ? exitCode : -1,
		sourceDigest: sourceDigest.digest,
	})
	const eResult = collectAlm05ECorrespondence({
		elmSource: readRepo(ELM_DOMAIN),
		tsPolicySource: readRepo(TS_TOOLS),
		sourceDigest: sourceDigest.digest,
	})

	let observations: Alm05CorrespondenceObservation[] = []
	let observationsReason: string | undefined
	try {
		const parsed: unknown = JSON.parse(readFileSync(observationsPath, "utf8"))
		if (!Array.isArray(parsed)) observationsReason = "observations_not_array"
		else observations = parsed as Alm05CorrespondenceObservation[]
	} catch {
		observationsReason = "observations_unreadable"
	}
	const rtResult = collectAlm05ObservedRows({ observations, sourceDigest: sourceDigest.digest })

	const rows: Alm05CollectedRow[] = [...dResult.rows, ...eResult.rows, ...rtResult.rows]
	const verdict = validateAlm05Correspondence({ rows, sourceDigest: sourceDigest.digest })

	const reasons = [
		...(observationsReason !== undefined ? [observationsReason] : []),
		...dResult.reasons,
		...eResult.reasons,
		...rtResult.reasons,
		...verdict.reasons,
	]

	const report = {
		schema: "ALM05_JOINED_CORRESPONDENCE_RUN",
		version: "1.0.0",
		sourceDigest: sourceDigest.digest,
		inputRoster: sourceDigest.members,
		rowCounts: { D: dResult.rows.length, E: eResult.rows.length, RT: rtResult.rows.length },
		comparableCount: verdict.comparableCount,
		accepted: verdict.accepted && reasons.length === 0,
		reasons,
	}
	if (outPath !== undefined) writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, "utf8")
	process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
	return report.accepted ? 0 : 1
}

process.exit(main())
