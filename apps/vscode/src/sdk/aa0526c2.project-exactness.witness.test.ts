/**
 * ACT-CLINEMM-AA-05-26-C2-PROJECT-EXACTNESS-AND-CORRESPONDENCE-CLOSURE-01
 *
 * REAL_PRODUCTION_SEAM / SYNTHETIC_REAL witness over the ACTUAL registered
 * `inspect_json` tool (createStructuredDataInspectionTool().execute) with INERT
 * caller-held JSON. It is NOT a live-model observation and NOT a new corpus row.
 *
 * Why this exists: the C1 witness computed `keyedExact` with a TEST-SIDE
 * predicate over `unexpectedKeyCount`, and the production `project` result
 * carried no authoritative exactness verdict, silently coerced numeric/boolean
 * keys with String(...) and could not express field completeness. This witness
 * reads the AUTHORITATIVE production fields `scanComplete` / `rosterExact` /
 * `fieldsComplete` / `exactProjection` literally from the tool response.
 */
import * as fs from "node:fs"
import { describe, expect, it } from "vitest"
import { DEFAULT_STRUCTURED_INSPECTION_LIMITS, type StructuredInspectionResult } from "./structured-data-inspection"
import { createStructuredDataInspectionTool, STRUCTURED_DATA_INSPECTION_TOOL_NAME } from "./structured-data-inspection-tool"

type Limits = Partial<typeof DEFAULT_STRUCTURED_INSPECTION_LIMITS>

/** Dispatch the ACTUAL registered tool execute entry point with inert input. */
async function projectStrict(
	input: Record<string, unknown>,
	limits?: Limits,
): Promise<StructuredInspectionResult & Record<string, unknown>> {
	const tool = createStructuredDataInspectionTool(
		limits === undefined ? undefined : { limits: { ...DEFAULT_STRUCTURED_INSPECTION_LIMITS, ...limits } },
	)
	return (await tool.execute(input, { agentId: "aa0526c2", iteration: 0 } as never)) as StructuredInspectionResult &
		Record<string, unknown>
}

function projectRequest(
	rows: unknown,
	expectedKeys: string[],
	fields: string[],
	extra: Record<string, unknown> = {},
): Record<string, unknown> {
	return {
		operationId: "aa0526c2",
		content: JSON.stringify(rows),
		mode: "project",
		keyField: "id",
		expectedKeys,
		fields,
		...extra,
	}
}

const V = ["value"]

describe("AA-05-26-C2 — frozen exactness case roster (authoritative production verdict)", () => {
	it("registers inspect_json with the exact closed name", () => {
		expect(createStructuredDataInspectionTool().name).toBe(STRUCTURED_DATA_INSPECTION_TOOL_NAME)
	})

	type Row = {
		name: string
		rows: unknown
		expected: string[]
		fields?: string[]
		limits?: Limits
		scanComplete: boolean
		rosterExact: boolean
		fieldsComplete: boolean
		exactProjection: boolean
	}
	const CASES: Row[] = [
		{
			name: "exact positive, nonempty declared roster",
			rows: [{ id: "A", value: "ok" }],
			expected: ["A"],
			scanComplete: true,
			rosterExact: true,
			fieldsComplete: true,
			exactProjection: true,
		},
		{
			name: "unexpected key, requested row/fields intact",
			rows: [
				{ id: "A", value: "ok" },
				{ id: "B", value: "unexpected" },
			],
			expected: ["A"],
			scanComplete: true,
			rosterExact: false,
			fieldsComplete: true,
			exactProjection: false,
		},
		{
			name: "unkeyed/non-object row, requested row/fields intact",
			rows: [{ id: "A", value: "ok" }, {}],
			expected: ["A"],
			scanComplete: true,
			rosterExact: false,
			fieldsComplete: true,
			exactProjection: false,
		},
		{
			name: "expected row missing",
			rows: [{ id: "A", value: "ok" }],
			expected: ["A", "MISSING"],
			scanComplete: true,
			rosterExact: false,
			fieldsComplete: false,
			exactProjection: false,
		},
		{
			name: "duplicate expected row",
			rows: [
				{ id: "A", value: "1" },
				{ id: "A", value: "2" },
			],
			expected: ["A"],
			scanComplete: true,
			rosterExact: false,
			fieldsComplete: false,
			exactProjection: false,
		},
		{
			name: 'numeric 1 only vs expected "1"',
			rows: [{ id: 1, value: "ok" }],
			expected: ["1"],
			scanComplete: true,
			rosterExact: false,
			fieldsComplete: false,
			exactProjection: false,
		},
		{
			name: 'boolean true only vs expected "true"',
			rows: [{ id: true, value: "ok" }],
			expected: ["true"],
			scanComplete: true,
			rosterExact: false,
			fieldsComplete: false,
			exactProjection: false,
		},
		{
			name: 'both literal "1" and numeric 1, string row intact',
			rows: [
				{ id: "1", value: "ok" },
				{ id: 1, value: "coerced" },
			],
			expected: ["1"],
			scanComplete: true,
			rosterExact: false,
			fieldsComplete: true,
			exactProjection: false,
		},
		{
			name: 'both literal "true" and boolean true, string row intact',
			rows: [
				{ id: "true", value: "ok" },
				{ id: true, value: "coerced" },
			],
			expected: ["true"],
			scanComplete: true,
			rosterExact: false,
			fieldsComplete: true,
			exactProjection: false,
		},
		{
			name: 'literal strings "1", "true" (no other rows)',
			rows: [
				{ id: "1", value: "one" },
				{ id: "true", value: "yes" },
			],
			expected: ["1", "true"],
			scanComplete: true,
			rosterExact: true,
			fieldsComplete: true,
			exactProjection: true,
		},
		{
			name: "missing field on uniquely keyed row",
			rows: [{ id: "A" }],
			expected: ["A"],
			scanComplete: true,
			rosterExact: true,
			fieldsComplete: false,
			exactProjection: false,
		},
		{
			name: "present null/false/0/empty string fields",
			rows: [
				{ id: "N", v: null },
				{ id: "F", v: false },
				{ id: "Z", v: 0 },
				{ id: "E", v: "" },
			],
			expected: ["N", "F", "Z", "E"],
			fields: ["v"],
			scanComplete: true,
			rosterExact: true,
			fieldsComplete: true,
			exactProjection: true,
		},
		{
			name: "fully visited exact roster, value display truncated",
			rows: [{ id: "A", value: "x".repeat(200) }],
			expected: ["A"],
			limits: { maxOutputChars: 40 },
			scanComplete: true,
			rosterExact: true,
			fieldsComplete: false,
			exactProjection: false,
		},
		{
			name: "empty array, explicitly empty roster",
			rows: [],
			expected: [],
			scanComplete: true,
			rosterExact: true,
			fieldsComplete: true,
			exactProjection: true,
		},
		{
			name: "nonempty array, explicitly empty roster",
			rows: [{ id: "A", value: "ok" }],
			expected: [],
			scanComplete: true,
			rosterExact: false,
			fieldsComplete: true,
			exactProjection: false,
		},
		{
			name: "partial scan, duplicate beyond bound",
			rows: [
				{ id: "A", value: "1" },
				{ id: "A", value: "2" },
			],
			expected: ["A"],
			limits: { maxRecordScan: 1 },
			scanComplete: false,
			rosterExact: false,
			fieldsComplete: false,
			exactProjection: false,
		},
	]

	for (const c of CASES) {
		it(`frozen case: ${c.name}`, async () => {
			const result = await projectStrict(projectRequest(c.rows, c.expected, c.fields ?? V), c.limits)
			expect(result.scanComplete, "scanComplete").toBe(c.scanComplete)
			expect(result.rosterExact, "rosterExact").toBe(c.rosterExact)
			expect(result.fieldsComplete, "fieldsComplete").toBe(c.fieldsComplete)
			expect(result.exactProjection, "exactProjection").toBe(c.exactProjection)
		})
	}

	it("same data reordered preserves all four exactness facts and keyed values", async () => {
		const forward = await projectStrict(
			projectRequest(
				[
					{ id: "A", value: "a" },
					{ id: "B", value: "b" },
				],
				["A", "B"],
				V,
			),
		)
		const reverse = await projectStrict(
			projectRequest(
				[
					{ id: "B", value: "b" },
					{ id: "A", value: "a" },
				],
				["A", "B"],
				V,
			),
		)
		for (const r of [forward, reverse]) {
			expect(r.scanComplete).toBe(true)
			expect(r.rosterExact).toBe(true)
			expect(r.fieldsComplete).toBe(true)
			expect(r.exactProjection).toBe(true)
		}
		const keyed = (r: StructuredInspectionResult) =>
			Object.fromEntries((r.projectedRows ?? []).map((row) => [row.key, row.fields?.[0]?.value]))
		expect(keyed(forward)).toEqual({ A: '"a"', B: '"b"' })
		expect(keyed(reverse)).toEqual({ A: '"a"', B: '"b"' })
	})

	it("independent non-CQ report family, complete => exact", async () => {
		const result = await projectStrict({
			operationId: "non-cq",
			content: JSON.stringify({
				targets: [
					{ targetId: "eu-west", outcome: "PASS", replicas: 3 },
					{ targetId: "us-east", outcome: "FAIL", replicas: 0 },
				],
			}),
			mode: "project",
			location: ["targets"],
			keyField: "targetId",
			expectedKeys: ["eu-west", "us-east"],
			fields: ["outcome", "replicas"],
		})
		expect(result.scanComplete).toBe(true)
		expect(result.rosterExact).toBe(true)
		expect(result.fieldsComplete).toBe(true)
		expect(result.exactProjection).toBe(true)
	})
})

describe("AA-05-26-C2 — typed key identity, counts, presence, order, truncation", () => {
	it("numeric/boolean keys are unkeyed and never fabricate a match or duplicate", async () => {
		const numeric = await projectStrict(projectRequest([{ id: 1, value: "ok" }], ["1"], V))
		expect(numeric.projectedRows).toEqual([{ key: "1", status: "absent", matchCount: 0 }])
		expect(numeric.unkeyedRowCount).toBe(1)
		expect(numeric.rosterExact).toBe(false)
		expect(numeric.exactProjection).toBe(false)

		// A numeric twin next to the real string row cannot create a false duplicate.
		const twin = await projectStrict(
			projectRequest(
				[
					{ id: "1", value: "string-row" },
					{ id: 1, value: "numeric-row" },
				],
				["1"],
				V,
			),
		)
		expect(twin.projectedRows?.[0]).toMatchObject({ key: "1", status: "present", matchCount: 1 })
		expect(twin.projectedRows?.[0]?.fields?.[0]).toMatchObject({ field: "value", outcome: "present" })
		expect(twin.unkeyedRowCount).toBe(1)
		expect(twin.rosterExact).toBe(false)
		expect(twin.fieldsComplete).toBe(true)

		const boolean = await projectStrict(projectRequest([{ id: true, value: "ok" }], ["true"], V))
		expect(boolean.projectedRows).toEqual([{ key: "true", status: "absent", matchCount: 0 }])
		expect(boolean.unkeyedRowCount).toBe(1)
	})

	it("own-key / null / literal empty-string key controls", async () => {
		// Inherited (non-own) key never matches; null key is unkeyed.
		const proto = await projectStrict(projectRequest([{ id: null, value: "ok" }, { value: "no-key" }], ["toString"], V))
		expect(proto.unkeyedRowCount).toBe(2)
		expect(proto.rosterExact).toBe(false)
		for (const row of proto.projectedRows ?? []) {
			expect(row.status).toBe("absent")
			expect(row.matchCount).toBe(0)
		}

		// Literal empty string is a legitimate string key.
		const emptyKey = await projectStrict(projectRequest([{ id: "", value: "ok" }], [""], V))
		expect(emptyKey.projectedRows).toEqual([
			{ key: "", status: "present", matchCount: 1, fields: [{ field: "value", outcome: "present", value: '"ok"' }] },
		])
		expect(emptyKey.rosterExact).toBe(true)
		expect(emptyKey.fieldsComplete).toBe(true)
		expect(emptyKey.exactProjection).toBe(true)
	})

	it("missing field vs present null/false/0/empty string are distinct", async () => {
		const missing = await projectStrict(projectRequest([{ id: "A" }], ["A"], V))
		expect(missing.projectedRows?.[0]?.fields).toEqual([{ field: "value", outcome: "absent" }])
		expect(missing.fieldsComplete).toBe(false)
		expect(missing.status).toBe("missing")
		expect(missing.reason).toBe("field_not_found")

		const nullPresent = await projectStrict(projectRequest([{ id: "A", value: null }], ["A"], V))
		expect(nullPresent.projectedRows?.[0]?.fields).toEqual([{ field: "value", outcome: "present", value: "null" }])
		expect(nullPresent.fieldsComplete).toBe(true)

		const falsy = await projectStrict(
			projectRequest(
				[
					{ id: "Z", v: 0 },
					{ id: "E", v: "" },
					{ id: "F", v: false },
				],
				["Z", "E", "F"],
				["v"],
			),
		)
		expect(falsy.fieldsComplete).toBe(true)
		expect(falsy.exactProjection).toBe(true)
		const byKey = Object.fromEntries((falsy.projectedRows ?? []).map((r) => [r.key, r.fields?.[0]]))
		expect(byKey.Z).toMatchObject({ outcome: "present", value: "0" })
		expect(byKey.E).toMatchObject({ outcome: "present", value: '""' })
		expect(byKey.F).toMatchObject({ outcome: "present", value: "false" })
	})

	it("declared key order, per-key match counts and unexpected/unkeyed counts are preserved", async () => {
		const result = await projectStrict(
			projectRequest(
				[{ id: "B", value: "b" }, { id: "A", value: "a" }, { id: "EXTRA", value: "x" }, {}],
				["A", "B", "C"],
				V,
			),
		)
		expect((result.projectedRows ?? []).map((r) => r.key)).toEqual(["A", "B", "C"])
		const byKey = Object.fromEntries((result.projectedRows ?? []).map((r) => [r.key, r]))
		expect(byKey.A.matchCount).toBe(1)
		expect(byKey.B.matchCount).toBe(1)
		expect(byKey.C.status).toBe("absent")
		expect(byKey.C.matchCount).toBe(0)
		expect(result.unexpectedKeys).toEqual(["EXTRA"])
		expect(result.unexpectedKeyCount).toBe(1)
		expect(result.unkeyedRowCount).toBe(1)
		expect(result.rosterExact).toBe(false)
		expect(result.exactProjection).toBe(false)
	})

	it("exact field path selection and truthful value truncation", async () => {
		const nested = await projectStrict(projectRequest([{ id: "A", nested: { deep: "VALUE" } }], ["A"], ["nested.deep"]))
		expect(nested.projectedRows?.[0]?.fields).toEqual([{ field: "nested.deep", outcome: "present", value: '"VALUE"' }])

		const truncated = await projectStrict(projectRequest([{ id: "A", value: "x".repeat(200) }], ["A"], V), {
			maxOutputChars: 40,
		})
		expect(truncated.fieldsComplete).toBe(false)
		expect(truncated.exactProjection).toBe(false)
		const field = truncated.projectedRows?.[0]?.fields?.[0]
		expect(field?.valueTruncated).toBe(true)
		expect((field?.value ?? "").length).toBeLessThanOrEqual(40)
	})

	it("output-budget rejection AFTER a completed scan retains the observed scan fact", async () => {
		// Per-field value fits the per-field budget (not truncated) but the sum
		// exceeds maxOutputChars, so the display is withheld AFTER a full scan.
		const result = await projectStrict(
			projectRequest(
				[
					{ id: "A", value: "a".repeat(30) },
					{ id: "B", value: "b".repeat(30) },
				],
				["A", "B"],
				V,
			),
			{ maxOutputChars: 40 },
		)
		expect(result.status).toBe("unsupported")
		expect(result.reason).toBe("output_budget_exceeded")
		expect(result.scanComplete).toBe(true)
		expect(result.exactProjection).toBe(false)
	})

	it("bounded diagnostic display: unexpectedKeys is capped but the count is exact", async () => {
		const rows = Array.from({ length: 140 }, (_, i) => ({ id: `K${String(i).padStart(3, "0")}`, value: "v" }))
		const result = await projectStrict(projectRequest(rows, ["NOPE"], V))
		expect(result.unexpectedKeyCount).toBe(140)
		expect((result.unexpectedKeys ?? []).length).toBe(128)
		expect(result.rosterExact).toBe(false)
	})
})

describe("AA-05-26-C2 — negative controls are never exact", () => {
	it("malformed JSON, wrong array shape, duplicate requested key, non-string requested key, resource-shaped input", async () => {
		const malformed = await projectStrict({ ...projectRequest([], ["A"], V), content: "{not json" })
		expect(malformed.status).toBe("malformed")
		expect(malformed.exactProjection).toBe(false)

		// Location resolves to a non-array.
		const notArray = await projectStrict({
			operationId: "x",
			content: JSON.stringify({ a: { id: "A", value: "ok" } }),
			mode: "project",
			location: ["a"],
			keyField: "id",
			expectedKeys: ["A"],
			fields: V,
		})
		expect(notArray.status).toBe("unsupported")
		expect(notArray.exactProjection).toBe(false)

		// Duplicate requested key => refused request_invalid.
		const dupReq = await projectStrict(projectRequest([{ id: "A", value: "ok" }], ["A", "A"], V))
		expect(dupReq.status).toBe("refused")
		expect(dupReq.reason).toBe("request_invalid")
		expect(dupReq.exactProjection).toBe(false)

		// Non-string requested key rejected by the strict schema => generic refused envelope.
		const nonStringKey = await projectStrict({
			operationId: "x",
			content: JSON.stringify([{ id: "A", value: "ok" }]),
			mode: "project",
			keyField: "id",
			expectedKeys: [1],
			fields: V,
		})
		expect(nonStringKey.status).toBe("refused")
		expect(nonStringKey.reason).toBe("request_invalid")
		expect(nonStringKey.exactProjection).toBeUndefined()

		// Resource-shaped input rejected by the strict schema => generic refused envelope.
		const resource = await projectStrict(projectRequest([{ id: "A", value: "ok" }], ["A"], V, { path: "/etc/passwd" }))
		expect(resource.status).toBe("refused")
		expect(resource.reason).toBe("request_invalid")
		expect(resource.exactProjection).toBeUndefined()
	})

	it("an extra/unkeyed row does NOT force a non-complete status but is explicitly non-exact", async () => {
		const extra = await projectStrict(
			projectRequest(
				[
					{ id: "A", value: "ok" },
					{ id: "B", value: "extra" },
				],
				["A"],
				V,
			),
		)
		expect(extra.status).toBe("complete")
		expect(extra.rosterExact).toBe(false)
		expect(extra.exactProjection).toBe(false)
	})
})

// ---------------------------------------------------------------------------
// W2b — correspondence: emit canonical PRODUCTION rows read literally from the
// actual registered tool's execute entry point. The four assessment booleans are
// read directly from the response (never recomputed). Only lossless canonical
// encoding + field-order normalization happens here.
// ---------------------------------------------------------------------------

function pickupProjectRow(key: string, result: Record<string, unknown>): string {
	const r = result as Record<string, any>
	const fields: string[] = []
	const typedBool = (v: unknown) => (typeof v === "boolean" ? String(v) : `<<NONBOOL:${typeof v}>>`)
	const akeys = ["scanComplete", "rosterExact", "fieldsComplete", "exactProjection"]
	const present = akeys.filter((k) => k in r)
	if (present.length === 4) {
		fields.push(`assessment.scanComplete=${typedBool(r.scanComplete)}`)
		fields.push(`assessment.rosterExact=${typedBool(r.rosterExact)}`)
		fields.push(`assessment.fieldsComplete=${typedBool(r.fieldsComplete)}`)
		fields.push(`assessment.exactProjection=${typedBool(r.exactProjection)}`)
	} else if (present.length === 0) {
		fields.push("assessment=absent")
	} else {
		fields.push("assessment=MALFORMED")
	}
	fields.push(`status=${String(r.status)}`)
	fields.push(`reason=${String(r.reason)}`)
	fields.push(`truncated=${typedBool(r.truncated)}`)
	if (Array.isArray(r.projectedRows)) {
		fields.push(`keyOrder=${r.projectedRows.map((x: any) => x.key).join(",")}`)
		for (const row of r.projectedRows) {
			fields.push(`${row.key}.status=${String(row.status)}`)
			fields.push(`${row.key}.matchCount=${String(row.matchCount)}`)
			if (Array.isArray(row.fields)) {
				for (const f of row.fields) {
					fields.push(`${row.key}.${f.field}.outcome=${String(f.outcome)}`)
					if (f.outcome === "present") {
						const val = f.value
						fields.push(`${row.key}.${f.field}.value=${typeof val === "string" ? val : "<<NONSTRING>>"}`)
						if (f.valueTruncated === true) {
							fields.push(`${row.key}.${f.field}.valueTruncated=true`)
						}
					}
				}
			}
		}
	}
	if ("unexpectedKeyCount" in r) fields.push(`unexpectedKeyCount=${String(r.unexpectedKeyCount)}`)
	if ("unkeyedRowCount" in r) fields.push(`unkeyedRowCount=${String(r.unkeyedRowCount)}`)
	return `AA0526C2_ROW|${key}|${fields.join("|")}`
}

describe("W2b correspondence — production rows from the real registered tool", () => {
	it("emits AA0526C2 production rows from the actual execute entry point", async () => {
		const rows: string[] = []
		const push = async (key: string, input: Record<string, unknown>, limits?: Limits) => {
			const result = (await projectStrict(input, limits)) as Record<string, unknown>
			rows.push(pickupProjectRow(key, result))
		}

		await push("C.pos.nonempty", projectRequest([{ id: "A", value: "ok" }], ["A"], V))
		await push(
			"C.pos.reordered",
			projectRequest(
				[
					{ id: "B", value: "b" },
					{ id: "A", value: "a" },
				],
				["A", "B"],
				V,
			),
		)
		await push(
			"C.extra.key",
			projectRequest(
				[
					{ id: "A", value: "ok" },
					{ id: "B", value: "unexpected" },
				],
				["A"],
				V,
			),
		)
		await push("C.unkeyed.row", projectRequest([{ id: "A", value: "ok" }, {}], ["A"], V))
		await push("C.expected.missing", projectRequest([{ id: "A", value: "ok" }], ["A", "MISSING"], V))
		await push(
			"C.duplicate.expected",
			projectRequest(
				[
					{ id: "A", value: "1" },
					{ id: "A", value: "2" },
				],
				["A"],
				V,
			),
		)
		await push("C.numeric.only", projectRequest([{ id: 1, value: "ok" }], ["1"], V))
		await push("C.boolean.only", projectRequest([{ id: true, value: "ok" }], ["true"], V))
		await push(
			"C.one.and.numeric",
			projectRequest(
				[
					{ id: "1", value: "ok" },
					{ id: 1, value: "coerced" },
				],
				["1"],
				V,
			),
		)
		await push(
			"C.true.and.boolean",
			projectRequest(
				[
					{ id: "true", value: "ok" },
					{ id: true, value: "coerced" },
				],
				["true"],
				V,
			),
		)
		await push(
			"C.literal.one.true",
			projectRequest(
				[
					{ id: "1", value: "one" },
					{ id: "true", value: "yes" },
				],
				["1", "true"],
				V,
			),
		)
		await push("C.missing.field", projectRequest([{ id: "A" }], ["A"], V))
		await push(
			"C.present.falsy",
			projectRequest(
				[
					{ id: "N", v: null },
					{ id: "F", v: false },
					{ id: "Z", v: 0 },
					{ id: "E", v: "" },
				],
				["N", "F", "Z", "E"],
				["v"],
			),
		)
		await push("C.display.truncated", projectRequest([{ id: "A", value: "x".repeat(200) }], ["A"], V), { maxOutputChars: 40 })
		await push("C.empty.array.empty.roster", projectRequest([], [], V))
		await push("C.nonempty.array.empty.roster", projectRequest([{ id: "A", value: "ok" }], [], V))
		await push("C.noncq.complete", {
			operationId: "aa0526c2",
			content: JSON.stringify({
				targets: [
					{ targetId: "eu-west", outcome: "PASS", replicas: 3 },
					{ targetId: "us-east", outcome: "FAIL", replicas: 0 },
				],
			}),
			mode: "project",
			location: ["targets"],
			keyField: "targetId",
			expectedKeys: ["eu-west", "us-east"],
			fields: ["outcome", "replicas"],
		})
		await push(
			"C.partial.scan",
			projectRequest(
				[
					{ id: "A", value: "1" },
					{ id: "A", value: "2" },
				],
				["A"],
				V,
			),
			{ maxRecordScan: 1 },
		)
		await push("N.malformed.json", { ...projectRequest([], ["A"], V), content: "{not json" })
		await push("N.wrong.shape", {
			operationId: "aa0526c2",
			content: JSON.stringify({ a: { id: "A", value: "ok" } }),
			mode: "project",
			location: ["a"],
			keyField: "id",
			expectedKeys: ["A"],
			fields: V,
		})
		await push("N.duplicate.requested.key", projectRequest([{ id: "A", value: "ok" }], ["A", "A"], V))
		await push("N.nonstring.requested.key", {
			operationId: "aa0526c2",
			content: JSON.stringify([{ id: "A", value: "ok" }]),
			mode: "project",
			keyField: "id",
			expectedKeys: [1],
			fields: V,
		})
		await push("N.resource.shaped", projectRequest([{ id: "A", value: "ok" }], ["A"], V, { path: "/etc/passwd" }))
		await push(
			"N.budget.after.scan",
			projectRequest(
				[
					{ id: "A", value: "a".repeat(30) },
					{ id: "B", value: "b".repeat(30) },
				],
				["A", "B"],
				V,
			),
			{ maxOutputChars: 40 },
		)

		expect(rows.length).toBe(24)
		const outPath = process.env.AA0526C2_OUT
		if (outPath) fs.writeFileSync(outPath, `${rows.join("\n")}\n`)
	})
})
