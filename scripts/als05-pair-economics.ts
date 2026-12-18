#!/usr/bin/env bun
/**
 * ACT-CLINEMM-ALS-05 — read-only paired-economics aggregation helper.
 *
 * Turns per-run observations (already extracted by the operator from incumbent
 * receipts: provider-request capture metadata, task-history token counters,
 * transcript tool events and measured wall time) into:
 *
 *   --format rows    the frozen W4 TSV table (null -> UNAVAILABLE)
 *   --format deltas  paired B-A absolute/percentage deltas + paired-difference
 *                    sums and medians
 *
 * It is READ-ONLY over its input file: it never calls a provider, never reads
 * credentials, never mutates state and never invents a value. Missing metrics
 * stay null/UNAVAILABLE with an explicit reason.
 *
 * Usage:
 *   bun scripts/als05-pair-economics.ts --input <measurements.json> --format rows
 *   bun scripts/als05-pair-economics.ts --input <measurements.json> --format deltas
 */
import { readFileSync } from "node:fs"

export type Arm = "A" | "B"
export type RunStatus = "completed" | "failed" | "timeout" | "incomplete"
export type Correctness = "PASS" | "FAIL" | "NOT_EVALUATED"

export interface RunObservation {
	pair_id: string
	arm: Arm
	task_id: string
	task_type?: string | null
	order?: string | null
	status: RunStatus
	correctness: Correctness
	provider_requests: number | null
	input_tokens: number | null
	output_tokens: number | null
	cache_read_tokens: number | null
	cache_write_tokens: number | null
	tool_calls_total: number | null
	text_search_read_calls: number | null
	code_intelligence_calls: number | null
	code_intelligence_status?: string | null
	elapsed_ms: number | null
	receipt_ids?: string | null
	unavailable_reason?: string | null
}

export const ROW_COLUMNS = [
	"pair_id",
	"arm",
	"task_id",
	"task_type",
	"order",
	"status",
	"correctness",
	"provider_requests",
	"input_tokens",
	"output_tokens",
	"cache_read_tokens",
	"cache_write_tokens",
	"total_comparable_tokens",
	"tool_calls_total",
	"text_search_read_calls",
	"code_intelligence_calls",
	"code_intelligence_status",
	"elapsed_ms",
	"receipt_ids",
	"unavailable_reason",
] as const

const DELTA_METRICS = [
	"provider_requests",
	"input_tokens",
	"output_tokens",
	"total_comparable_tokens",
	"cache_read_tokens",
	"cache_write_tokens",
	"tool_calls_total",
	"code_intelligence_calls",
	"elapsed_ms",
] as const

export type DeltaMetric = (typeof DELTA_METRICS)[number]

const STATUSES: readonly RunStatus[] = ["completed", "failed", "timeout", "incomplete"]
const CORRECTNESS: readonly Correctness[] = ["PASS", "FAIL", "NOT_EVALUATED"]

function nullableNumber(value: unknown, field: string): number | null {
	if (value === null || value === undefined) return null
	if (typeof value !== "number" || !Number.isFinite(value)) {
		throw new Error(`measurement field ${field} must be a finite number or null`)
	}
	return value
}

function nullableString(value: unknown): string | null {
	return typeof value === "string" && value.length > 0 ? value : null
}

/** Validate an observations array fail-closed. Unknown arm/status is rejected. */
export function validateObservations(value: unknown): RunObservation[] {
	if (!Array.isArray(value)) throw new Error("observations JSON must be an array")
	return value.map((raw, index) => {
		if (typeof raw !== "object" || raw === null) throw new Error(`row ${index} is not an object`)
		const row = raw as Record<string, unknown>
		const arm = row.arm
		if (arm !== "A" && arm !== "B") throw new Error(`row ${index}: arm must be A or B`)
		const status = row.status
		if (typeof status !== "string" || !STATUSES.includes(status as RunStatus)) {
			throw new Error(`row ${index}: invalid status`)
		}
		const correctness = row.correctness
		if (typeof correctness !== "string" || !CORRECTNESS.includes(correctness as Correctness)) {
			throw new Error(`row ${index}: invalid correctness`)
		}
		if (typeof row.pair_id !== "string" || row.pair_id.length === 0) {
			throw new Error(`row ${index}: pair_id is required`)
		}
		if (typeof row.task_id !== "string" || row.task_id.length === 0) {
			throw new Error(`row ${index}: task_id is required`)
		}
		return {
			pair_id: row.pair_id,
			arm,
			task_id: row.task_id,
			task_type: nullableString(row.task_type),
			order: nullableString(row.order),
			status: status as RunStatus,
			correctness: correctness as Correctness,
			provider_requests: nullableNumber(row.provider_requests, "provider_requests"),
			input_tokens: nullableNumber(row.input_tokens, "input_tokens"),
			output_tokens: nullableNumber(row.output_tokens, "output_tokens"),
			cache_read_tokens: nullableNumber(row.cache_read_tokens, "cache_read_tokens"),
			cache_write_tokens: nullableNumber(row.cache_write_tokens, "cache_write_tokens"),
			tool_calls_total: nullableNumber(row.tool_calls_total, "tool_calls_total"),
			text_search_read_calls: nullableNumber(row.text_search_read_calls, "text_search_read_calls"),
			code_intelligence_calls: nullableNumber(row.code_intelligence_calls, "code_intelligence_calls"),
			code_intelligence_status: nullableString(row.code_intelligence_status),
			elapsed_ms: nullableNumber(row.elapsed_ms, "elapsed_ms"),
			receipt_ids: nullableString(row.receipt_ids),
			unavailable_reason: nullableString(row.unavailable_reason),
		}
	})
}

/**
 * Comparable token total: input + output ONLY, and ONLY when both are present
 * and additive for the provider. Cache fields stay separate columns because
 * providers define them differently; they are never silently folded in.
 */
export function totalComparableTokens(row: RunObservation): number | null {
	if (row.input_tokens === null || row.output_tokens === null) return null
	return row.input_tokens + row.output_tokens
}

function cell(value: string | number | null | undefined): string {
	return value === null || value === undefined || value === "" ? "UNAVAILABLE" : String(value)
}

/** Render the frozen W4 TSV. A null metric renders as explicit UNAVAILABLE. */
export function renderRows(rows: readonly RunObservation[]): string {
	const lines = [ROW_COLUMNS.join("\t")]
	for (const row of rows) {
		lines.push(
			[
				cell(row.pair_id),
				cell(row.arm),
				cell(row.task_id),
				cell(row.task_type),
				cell(row.order),
				cell(row.status),
				cell(row.correctness),
				cell(row.provider_requests),
				cell(row.input_tokens),
				cell(row.output_tokens),
				cell(row.cache_read_tokens),
				cell(row.cache_write_tokens),
				cell(totalComparableTokens(row)),
				cell(row.tool_calls_total),
				cell(row.text_search_read_calls),
				cell(row.code_intelligence_calls),
				cell(row.code_intelligence_status),
				cell(row.elapsed_ms),
				cell(row.receipt_ids),
				cell(row.unavailable_reason),
			].join("\t"),
		)
	}
	return `${lines.join("\n")}\n`
}

function metricValue(row: RunObservation, metric: DeltaMetric): number | null {
	if (metric === "total_comparable_tokens") return totalComparableTokens(row)
	return row[metric]
}

export function median(values: readonly number[]): number | null {
	if (values.length === 0) return null
	const sorted = [...values].sort((a, b) => a - b)
	const mid = Math.floor(sorted.length / 2)
	return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

export interface PairDelta {
	pair_id: string
	task_id: string
	comparable: boolean
	reason?: string
	absolute: Partial<Record<DeltaMetric, number | null>>
	percent: Partial<Record<DeltaMetric, number | null>>
}

export interface DeltaSummary {
	pairs: PairDelta[]
	aggregate: Partial<
		Record<
			DeltaMetric,
			{ comparable_pairs: number; sum_absolute_delta: number; median_absolute_delta: number | null }
		>
	>
}

/**
 * Paired B-A deltas. A pair is comparable ONLY when both arms are present and
 * the metric is non-null in both. Percentage is null when baseline A is 0.
 */
export function computePairedDeltas(rows: readonly RunObservation[]): DeltaSummary {
	const byPair = new Map<string, { A?: RunObservation; B?: RunObservation }>()
	for (const row of rows) {
		const entry = byPair.get(row.pair_id) ?? {}
		if (entry[row.arm] !== undefined) {
			throw new Error(`duplicate arm ${row.arm} for pair ${row.pair_id}`)
		}
		entry[row.arm] = row
		byPair.set(row.pair_id, entry)
	}
	const pairs: PairDelta[] = []
	const absoluteValues = new Map<DeltaMetric, number[]>()
	for (const [pair_id, arms] of byPair) {
		const task_id = arms.A?.task_id ?? arms.B?.task_id ?? ""
		if (!arms.A || !arms.B) {
			pairs.push({
				pair_id,
				task_id,
				comparable: false,
				reason: `missing arm ${arms.A ? "B" : "A"}`,
				absolute: {},
				percent: {},
			})
			continue
		}
		const absolute: Partial<Record<DeltaMetric, number | null>> = {}
		const percent: Partial<Record<DeltaMetric, number | null>> = {}
		let anyComparable = false
		for (const metric of DELTA_METRICS) {
			const a = metricValue(arms.A, metric)
			const b = metricValue(arms.B, metric)
			if (a === null || b === null) {
				absolute[metric] = null
				percent[metric] = null
				continue
			}
			anyComparable = true
			absolute[metric] = b - a
			percent[metric] = a === 0 ? null : ((b - a) / a) * 100
			const list = absoluteValues.get(metric) ?? []
			list.push(b - a)
			absoluteValues.set(metric, list)
		}
		pairs.push({
			pair_id,
			task_id,
			comparable: anyComparable,
			...(anyComparable ? {} : { reason: "no metric available in both arms" }),
			absolute,
			percent,
		})
	}
	const aggregate: DeltaSummary["aggregate"] = {}
	for (const metric of DELTA_METRICS) {
		const values = absoluteValues.get(metric) ?? []
		if (values.length === 0) continue
		aggregate[metric] = {
			comparable_pairs: values.length,
			sum_absolute_delta: values.reduce((acc, value) => acc + value, 0),
			median_absolute_delta: median(values),
		}
	}
	return { pairs, aggregate }
}

function main(argv: readonly string[]): number {
	let input: string | undefined
	let format: string | undefined
	for (let index = 0; index < argv.length; index += 1) {
		if (argv[index] === "--input") input = argv[++index]
		else if (argv[index] === "--format") format = argv[++index]
	}
	if (!input || !format || (format !== "rows" && format !== "deltas")) {
		console.error("usage: als05-pair-economics.ts --input <measurements.json> --format rows|deltas")
		return 2
	}
	try {
		const rows = validateObservations(JSON.parse(readFileSync(input, "utf8")))
		if (format === "rows") {
			process.stdout.write(renderRows(rows))
		} else {
			process.stdout.write(`${JSON.stringify(computePairedDeltas(rows), null, 2)}\n`)
		}
		return 0
	} catch (error) {
		console.error(`als05-pair-economics: ${(error as Error).message}`)
		return 2
	}
}

if (import.meta.main) {
	process.exit(main(process.argv.slice(2)))
}
