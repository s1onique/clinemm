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
import { assembleProvenance, resolveRecordIndex } from "../../apps/vscode/src/sdk/tdp04/adapter"
import { profileRecord } from "../../apps/vscode/src/sdk/tdp04/profile"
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

function main(): void {
	const parsed = parseArgs(process.argv.slice(2))
	if ("error" in parsed) emitError("cli_argument_error", parsed.error)
	const { options } = parsed as { options: CliOptions }
	const result: ReadResult = readIncidentInput(options.inputPath, (p) => readFileSync(p))
	if (result.status !== "ok") emitError(result.status, result.reason ?? "unknown")

	// ACT-CLINEMM-TDP-04-UI: record selection and provenance assembly now live
	// in the ONE shared adapter the host action also consumes. Every reason
	// code and every provenance field is byte-identical to the qualified CLI.
	const selection = resolveRecordIndex(result, options.recordIndex)
	if (!selection.ok) emitError(selection.status, selection.reason)
	const index = selection.index

	const record = result.records[index]
	const provenance = assembleProvenance(result, index)
	const profile = profileRecord(record, provenance)
	if (options.json) {
		process.stdout.write(renderJson(profile))
	} else {
		process.stdout.write(renderReport(profile))
	}
}

main()
