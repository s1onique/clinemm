import { describe, expect, it } from "bun:test"
import {
	ROW_COLUMNS,
	computePairedDeltas,
	median,
	renderRows,
	totalComparableTokens,
	validateObservations,
	type RunObservation,
} from "../als05-pair-economics"

function row(overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
	return {
		pair_id: "P01",
		arm: "A",
		task_id: "DEF-1",
		task_type: "definition",
		order: "A->B",
		status: "completed",
		correctness: "PASS",
		provider_requests: 10,
		input_tokens: 1000,
		output_tokens: 200,
		cache_read_tokens: null,
		cache_write_tokens: null,
		tool_calls_total: 4,
		text_search_read_calls: 3,
		code_intelligence_calls: null,
		code_intelligence_status: null,
		elapsed_ms: 50000,
		receipt_ids: "r1,r2",
		unavailable_reason: null,
		...overrides,
	}
}

describe("ACT-CLINEMM-ALS-05 aggregation helper", () => {
	it("renders the frozen header and zero rows (preparation state, no fabricated rows)", () => {
		const tsv = renderRows([])
		expect(tsv).toBe(`${ROW_COLUMNS.join("\t")}\n`)
		expect(tsv.split("\n").length).toBe(2)
	})

	it("renders null metrics as explicit UNAVAILABLE and preserves the reason", () => {
		const [parsed] = validateObservations([row({ provider_requests: null, unavailable_reason: "capture off" })])
		const tsv = renderRows([parsed!])
		const cells = tsv.trim().split("\n")[1]!.split("\t")
		expect(cells[ROW_COLUMNS.indexOf("provider_requests")]).toBe("UNAVAILABLE")
		expect(cells[ROW_COLUMNS.indexOf("unavailable_reason")]).toBe("capture off")
	})

	it("total comparable tokens is input+output only when both are present", () => {
		const [both] = validateObservations([row()])
		expect(totalComparableTokens(both!)).toBe(1200)
		const [missingOutput] = validateObservations([row({ output_tokens: null })])
		expect(totalComparableTokens(missingOutput!)).toBeNull()
	})

	it("computes B-A absolute and percentage deltas, sums and medians", () => {
		const rows = validateObservations([
			row({ pair_id: "P01", arm: "A", provider_requests: 10, input_tokens: 1000, output_tokens: 200 }),
			row({ pair_id: "P01", arm: "B", provider_requests: 8, input_tokens: 800, output_tokens: 200 }),
			row({ pair_id: "P02", arm: "A", provider_requests: 20, input_tokens: 2000, output_tokens: 400 }),
			row({ pair_id: "P02", arm: "B", provider_requests: 18, input_tokens: 1000, output_tokens: 400 }),
		])
		const summary = computePairedDeltas(rows)
		expect(summary.pairs).toHaveLength(2)
		expect(summary.pairs[0]!.absolute.provider_requests).toBe(-2)
		expect(summary.pairs[0]!.percent.provider_requests).toBeCloseTo(-20)
		expect(summary.pairs[1]!.absolute.total_comparable_tokens).toBe(-1000)
		expect(summary.aggregate.provider_requests).toEqual({
			comparable_pairs: 2,
			sum_absolute_delta: -4,
			median_absolute_delta: -2,
		})
	})

	it("excludes a pair with a missing arm and reports the reason", () => {
		const rows = validateObservations([row({ pair_id: "P03", arm: "A" })])
		const summary = computePairedDeltas(rows)
		expect(summary.pairs[0]!.comparable).toBe(false)
		expect(summary.pairs[0]!.reason).toBe("missing arm B")
		expect(summary.aggregate.provider_requests).toBeUndefined()
	})

	it("does not divide by zero when baseline is zero", () => {
		const rows = validateObservations([
			row({ pair_id: "P04", arm: "A", provider_requests: 0 }),
			row({ pair_id: "P04", arm: "B", provider_requests: 2 }),
		])
		const summary = computePairedDeltas(rows)
		expect(summary.pairs[0]!.absolute.provider_requests).toBe(2)
		expect(summary.pairs[0]!.percent.provider_requests).toBeNull()
	})

	it("rejects unknown arm and malformed input fail-closed", () => {
		expect(() => validateObservations({})).toThrow()
		expect(() => validateObservations([row({ arm: "C" })])).toThrow(`row 0: arm must be A or B`)
		expect(() => validateObservations([row({ status: "unknown" })])).toThrow(`row 0: invalid status`)
		expect(() => validateObservations([row({ input_tokens: "many" })])).toThrow()
	})

	it("median handles odd/even and empty input", () => {
		expect(median([])).toBeNull()
		expect(median([3])).toBe(3)
		expect(median([1, 2, 3])).toBe(2)
		expect(median([1, 2, 3, 4])).toBe(2.5)
	})

	it("is deterministic for identical cold input", () => {
		const rows = validateObservations([row()])
		expect(renderRows(rows)).toBe(renderRows(validateObservations([row()])))
	})

	it("type-level: RunObservation is structurally available", () => {
		const sample: RunObservation = validateObservations([row()])[0]!
		expect(sample.pair_id).toBe("P01")
	})
})
