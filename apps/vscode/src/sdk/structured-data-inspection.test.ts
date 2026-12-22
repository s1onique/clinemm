/**
 * ACT-CLINEMM-AA-05-10-REPOSITORY-INSPECTION-WORKFLOW-QUALIFICATION-01
 *
 * REAL_PRODUCTION_SEAM / SYNTHETIC_REAL tests over INERT fixture data for the
 * pure bounded structured-data inspection kernel and its model-callable tool.
 *
 * These are NOT live-model observations and NOT incident captures: every
 * fixture below is an inert analogue. The tests establish that the delivered
 * operation produces the requested structural facts with independently
 * calculated expected values, and that every negative control is refused or
 * reported truthfully.
 */
import { describe, expect, it } from "vitest"
import {
	DEFAULT_STRUCTURED_INSPECTION_LIMITS,
	runStructuredDataInspection,
	type StructuredInspectionResult,
} from "./structured-data-inspection"
import {
	createStructuredDataInspectionTool,
	runStructuredDataInspectionToolRequest,
	STRUCTURED_DATA_INSPECTION_TOOL_NAME,
} from "./structured-data-inspection-tool"

/** Inert fixture: a small sidecar-shaped document (J04/J06/J07 analogue). */
const SIDECAR = JSON.stringify({
	schema_version: 1,
	act_id: "ACT-INERT-FIXTURE",
	rows: [
		{ id: "row.alpha", state: "PENDING", note: "a".repeat(80) },
		{ id: "row.beta", state: "STATIC_REVIEWED", note: "b".repeat(80) },
		{ id: "row.gamma", state: "PENDING", note: "c".repeat(80) },
	],
	epoch: { cohorts: { A: 3, B: 4 }, selectableProfiles: ["stable", "dogfood"] },
})

const idsOf = (result: StructuredInspectionResult): string[] =>
	(result.fields ?? []).map((field) => `${field.field}:${field.outcome}`)

describe("AA-05-10 structured data inspection — positive cases", () => {
	it("J04: shape reports the exact key count and the sorted key list", () => {
		const result = runStructuredDataInspection({
			operationId: "j04-shape",
			content: SIDECAR,
			mode: "shape",
		})
		expect(result.status).toBe("complete")
		expect(result.reason).toBe("none")
		expect(result.dataScope).toBe("caller_supplied_content_only")
		// Independently calculated: the fixture's root object has 4 keys.
		expect(result.shape?.kind).toBe("object")
		expect(result.shape?.keyCount).toBe(4)
		expect(result.shape?.keys).toEqual(["act_id", "epoch", "rows", "schema_version"])
	})

	it("J04: count reports the exact row count of a located array", () => {
		const result = runStructuredDataInspection({
			operationId: "j04-count",
			content: SIDECAR,
			mode: "count",
			location: ["rows"],
		})
		expect(result.status).toBe("complete")
		expect(result.count).toBe(3)
		expect(result.shape?.kind).toBe("array")
		expect(result.shape?.itemCount).toBe(3)
	})

	it("J06: excerpt of a located value is a bounded compact display", () => {
		const result = runStructuredDataInspection({
			operationId: "j06-excerpt",
			content: SIDECAR,
			mode: "excerpt",
			location: ["epoch"],
		})
		expect(result.status).toBe("complete")
		expect(result.truncated).toBe(false)
		expect(result.excerpt).toBe('{"cohorts":{"A":3,"B":4},"selectableProfiles":["stable","dogfood"]}')
	})

	it("J07: record returns the single exact match for one field value", () => {
		const result = runStructuredDataInspection({
			operationId: "j07-record",
			content: SIDECAR,
			mode: "record",
			location: ["rows"],
			match: { field: "id", value: "row.beta" },
		})
		expect(result.status).toBe("complete")
		expect(result.reason).toBe("none")
		expect(result.truncated).toBe(false)
		const record = JSON.parse(result.record as string) as Record<string, unknown>
		expect(record.id).toBe("row.beta")
		expect(record.state).toBe("STATIC_REVIEWED")
		// The matched record is the WHOLE record, not a summary: the note is complete.
		expect(record.note).toBe("b".repeat(80))
	})

	it("select returns exact dotted-path values and reports presence per field", () => {
		const result = runStructuredDataInspection({
			operationId: "select-fields",
			content: SIDECAR,
			mode: "select",
			fields: ["act_id", "epoch.cohorts.A", "epoch.selectableProfiles"],
		})
		expect(result.status).toBe("complete")
		expect(idsOf(result)).toEqual([
			"act_id:present",
			"epoch.cohorts.A:present",
			"epoch.selectableProfiles:present",
		])
		expect(result.fields?.[0].value).toBe('"ACT-INERT-FIXTURE"')
		expect(result.fields?.[1].value).toBe("3")
		expect(result.fields?.[2].value).toBe('["stable","dogfood"]')
	})

	it("is deterministic: the same request over the same content yields the same result", () => {
		const request = { operationId: "det", content: SIDECAR, mode: "shape" as const }
		expect(runStructuredDataInspection(request)).toEqual(runStructuredDataInspection(request))
	})
})

describe("AA-05-10 structured data inspection — truthful negative outcomes", () => {
	it("malformed JSON is reported as malformed and yields no data", () => {
		const result = runStructuredDataInspection({
			operationId: "malformed",
			content: '{"act_id": "truncated',
			mode: "shape",
		})
		expect(result.status).toBe("malformed")
		expect(result.reason).toBe("malformed_json")
		expect(result.shape).toBeUndefined()
		expect(result.count).toBeUndefined()
		expect(result.emittedChars).toBe(0)
	})

	it("an absent location is missing, never an empty value", () => {
		const result = runStructuredDataInspection({
			operationId: "missing-location",
			content: SIDECAR,
			mode: "count",
			location: ["rows", 99],
		})
		expect(result.status).toBe("missing")
		expect(result.reason).toBe("location_not_found")
		expect(result.count).toBeUndefined()
	})

	it("an absent field is reported absent and the aggregate is missing", () => {
		const result = runStructuredDataInspection({
			operationId: "missing-field",
			content: SIDECAR,
			mode: "select",
			fields: ["act_id", "no.such.field"],
		})
		expect(result.status).toBe("missing")
		expect(result.reason).toBe("field_not_found")
		expect(idsOf(result)).toEqual(["act_id:present", "no.such.field:absent"])
		expect(result.fields?.[1].value).toBeUndefined()
	})

	it("an ambiguous record match is refused as ambiguous, never resolved to the first candidate", () => {
		const result = runStructuredDataInspection({
			operationId: "ambiguous",
			content: SIDECAR,
			mode: "record",
			location: ["rows"],
			match: { field: "state", value: "PENDING" },
		})
		expect(result.status).toBe("ambiguous")
		expect(result.reason).toBe("record_ambiguous")
		expect(result.record).toBeUndefined()
	})

	it("a non-matching record is missing, not empty", () => {
		const result = runStructuredDataInspection({
			operationId: "no-record",
			content: SIDECAR,
			mode: "record",
			location: ["rows"],
			match: { field: "id", value: "row.omega" },
		})
		expect(result.status).toBe("missing")
		expect(result.reason).toBe("record_not_found")
		expect(result.record).toBeUndefined()
	})
})

describe("AA-05-10 structured data inspection — effect containment and budgets", () => {
	it("refuses any request that tries to name a resource or carry authority", () => {
		const forbidden = [
			{ path: "/etc/passwd" },
			{ filePath: "factory/inventories/x.json" },
			{ uri: "file:///tmp/x.json" },
			{ ref: "result:other-task" },
			{ root: "/" },
			{ approvedRoots: ["/"] },
			{ taskId: "other-task" },
			{ ownerId: "other-owner" },
			{ grantEpoch: 9 },
			{ command: "python3 -c import json" },
			{ expression: "this.rows.length" },
			{ exec: "ls" },
		]
		for (const extra of forbidden) {
			const result = runStructuredDataInspectionToolRequest({
				operationId: "forbidden-field",
				content: SIDECAR,
				mode: "shape",
				...extra,
			})
			expect(result.status, JSON.stringify(extra)).toBe("refused")
			expect(result.reason, JSON.stringify(extra)).toBe("request_invalid")
			expect(result.shape, JSON.stringify(extra)).toBeUndefined()
			expect(result.emittedChars, JSON.stringify(extra)).toBe(0)
		}
	})

	it("refuses an unknown mode and an empty content", () => {
		const unknownMode = runStructuredDataInspectionToolRequest({
			operationId: "bad-mode",
			content: SIDECAR,
			mode: "eval",
		})
		expect(unknownMode.status).toBe("refused")
		expect(unknownMode.reason).toBe("request_invalid")

		const empty = runStructuredDataInspection({
			operationId: "empty",
			content: "",
			mode: "shape",
		})
		expect(empty.status).toBe("refused")
		expect(empty.reason).toBe("content_empty")
	})

	it("honours the input budget and never parses over-budget content", () => {
		const result = runStructuredDataInspection(
			{ operationId: "over-input", content: `[${"1,".repeat(40)}1]`, mode: "count" },
			{ ...DEFAULT_STRUCTURED_INSPECTION_LIMITS, maxInputChars: 32 },
		)
		expect(result.status).toBe("refused")
		expect(result.reason).toBe("content_over_budget")
		expect(result.count).toBeUndefined()
	})

	it("bounds the display and reports truncation honestly", () => {
		const result = runStructuredDataInspection(
			{ operationId: "bounded", content: SIDECAR, mode: "excerpt", location: ["rows", 0, "note"] },
			{ ...DEFAULT_STRUCTURED_INSPECTION_LIMITS, maxOutputChars: 24 },
		)
		expect(result.status).toBe("truncated")
		expect(result.truncated).toBe(true)
		expect((result.excerpt as string).length).toBeLessThanOrEqual(24)
		expect(result.emittedChars).toBeLessThanOrEqual(24)
	})

	it("bounds a shape key list honestly for a wide object", () => {
		const wide = JSON.stringify(Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`k${String(i).padStart(3, "0")}`, i])))
		const result = runStructuredDataInspection({ operationId: "wide", content: wide, mode: "shape" })
		expect(result.shape?.keyCount).toBe(200)
		expect(result.shape?.keys?.length).toBe(128)
		expect(result.shape?.keysTruncated).toBe(true)
		expect(result.status).toBe("truncated")
		expect(result.truncated).toBe(true)
	})

	it("emits no digest and cannot be mistaken for file integrity verification", () => {
		const result = runStructuredDataInspection({ operationId: "op-no-verifier", content: SIDECAR, mode: "shape" })
		const serialized = JSON.stringify(result)
		expect(serialized).not.toMatch(/sha256|sha1|digest|hash|checksum/i)
		expect(result.dataScope).toBe("caller_supplied_content_only")
	})

	it("exposes the tool through the real tool registry with a strict schema", async () => {
		const tool = createStructuredDataInspectionTool()
		expect(tool.name).toBe(STRUCTURED_DATA_INSPECTION_TOOL_NAME)
		expect(tool.validateInput?.({ operationId: "x", content: "{}", mode: "shape" })).toBeUndefined()
		expect(tool.validateInput?.({ operationId: "x", content: "{}", mode: "shape", path: "/etc/passwd" })).toBeDefined()
		const executed = (await tool.execute(
			{ operationId: "via-tool", content: SIDECAR, mode: "count", location: ["rows"] },
			{ agentId: "aa0510-test", iteration: 0 } as never,
		)) as StructuredInspectionResult
		expect(executed.status).toBe("complete")
		expect(executed.count).toBe(3)
	})
})

