/**
 * ACT-CLINEMM-TDP-04 — deterministic, read-only decomposition + attempt-economics
 * profiler CLI.
 *
 * Usage:
 *   bun scripts/tdp04/cli.ts <incident.zip-or-allocation.jsonl> [--record-index N] [--json]
 *
 * Reads a saved ClineMM incident ZIP (extracting ONLY the allocation-evidence
 * member in memory) or a standalone raw JSONL member, validates the shape and
 * schema versions, and emits a versioned decomposition profile.
 *
 * No model, provider, GUI, running extension, network or new telemetry.
 * Deterministic: identical bytes + options -> byte-identical JSON and report.
 */

import { readFileSync } from "node:fs"
import { profileRecord, type Provenance } from "../../apps/vscode/src/sdk/tdp04/profile"
import { readIncidentInput, type ReadResult } from "../../apps/vscode/src/sdk/tdp04/reader"
import { renderJson, renderReport } from "../../apps/vscode/src/sdk/tdp04/render"

interface CliOptions {
	readonly inputPath: string
	readonly recordIndex: number | null
	readonly json: boolean
}

function parseArgs(argv: readonly string[]): { options: CliOptions } | { error: string } {
	let inputPath: string | null = null
	let recordIndex: number | null = null
	let json = false
	for (let i = 0; i < argv.length; i += 1) {
		const arg = argv[i]
		if (arg === "--json") {
			json = true
		} else if (arg === "--record-index") {
			const next = argv[i + 1]
			if (next === undefined || !/^\d+$/.test(next)) return { error: "invalid_record_index_argument" }
			recordIndex = Number.parseInt(next, 10)
			i += 1
		} else if (arg.startsWith("--record-index=")) {
			const next = arg.slice("--record-index=".length)
			if (!/^\d+$/.test(next)) return { error: "invalid_record_index_argument" }
			recordIndex = Number.parseInt(next, 10)
		} else if (arg.startsWith("-")) {
			return { error: "unknown_option" }
		} else if (inputPath === null) {
			inputPath = arg
		} else {
			return { error: "too_many_positional_arguments" }
		}
	}
	if (inputPath === null) return { error: "missing_input_path" }
	return { options: { inputPath, recordIndex, json } }
}

function emitError(status: string, reason: string): never {
	// Deterministic, safe: reason codes only, never raw bytes or stack traces.
	process.stderr.write(`${JSON.stringify({ status, reason })}\n`)
	process.exit(1)
}

function lineageFromRecord(record: Record<string, unknown>): {
	capturedAt: string | null
	scope: { sessionId: string | null; taskId: string | null; observationEpoch: string | null }
	captureOrigin: string | null
	ledgerRevision: number | null
} {
	const identity = record.identity
	const scope: { sessionId: string | null; taskId: string | null; observationEpoch: string | null } = {
		sessionId: null,
		taskId: null,
		observationEpoch: null,
	}
	if (identity !== null && typeof identity === "object") {
		const id = identity as Record<string, unknown>
		if (typeof id.sessionId === "string") scope.sessionId = id.sessionId
		if (typeof id.taskId === "string") scope.taskId = id.taskId
	}
	const timeline = record.evolutionTimeline
	if (timeline !== null && typeof timeline === "object") {
		const s = (timeline as Record<string, unknown>).scope
		if (s !== null && typeof s === "object" && typeof (s as Record<string, unknown>).observationEpoch === "string") {
			scope.observationEpoch = (s as Record<string, unknown>).observationEpoch as string
		}
	}
	const committed = record.committed
	const ledgerRevision = committed !== null && typeof committed === "object" ? ((committed as Record<string, unknown>).ledgerRevision as number | undefined) ?? null : null
	const econ = record.attemptEconomics
	const capture = econ !== null && typeof econ === "object" ? ((econ as Record<string, unknown>).capture as Record<string, unknown> | undefined) : undefined
	const captureOrigin = capture && typeof capture.origin === "string" ? capture.origin : null
	const capturedAt = typeof record.capturedAt === "string" ? record.capturedAt : null
	return { capturedAt, scope, captureOrigin, ledgerRevision: typeof ledgerRevision === "number" ? ledgerRevision : null }
}

function main(): void {
	const parsed = parseArgs(process.argv.slice(2))
	if ("error" in parsed) emitError("cli_argument_error", parsed.error)
	const { options } = parsed as { options: CliOptions }
	const result: ReadResult = readIncidentInput(options.inputPath, (p) => readFileSync(p))
	if (result.status !== "ok") emitError(result.status, result.reason ?? "unknown")
	if (result.records.length === 0) emitError("input_parse_failed", "no_records_in_member")

	let index: number
	if (options.recordIndex !== null) {
		if (options.recordIndex < 0 || options.recordIndex >= result.records.length) {
			emitError("cli_argument_error", "record_index_out_of_range")
		}
		index = options.recordIndex
	} else if (result.records.length === 1) {
		index = 0
	} else {
		// Never silently choose latest; require explicit ordinal selection.
		emitError("ambiguous_record_selection", "multiple_records_require_record_index")
		index = 0
	}

	const record = result.records[index]
	const lineage = lineageFromRecord(record)
	const provenance: Provenance = {
		inputType: result.inputType ?? "jsonl",
		memberName: result.memberName,
		memberBytes: result.memberBytes,
		memberSha256: result.memberSha256,
		recordIndex: index,
		recordCount: result.records.length,
		recordSha256: result.recordSha256[index] ?? null,
		capturedAt: lineage.capturedAt,
		scope: lineage.scope,
		captureOrigin: lineage.captureOrigin,
		ledgerRevision: lineage.ledgerRevision,
	}
	const profile = profileRecord(record, provenance)
	if (options.json) {
		process.stdout.write(renderJson(profile))
	} else {
		process.stdout.write(renderReport(profile))
	}
}

main()
